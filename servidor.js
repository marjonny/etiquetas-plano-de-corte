// Serve a pagina e guarda os moveis que o navegador ja mandou criptografados.
// O servidor nunca recebe a chave: ela so existe no navegador de quem salvou e no QR da etiqueta.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { createHash } = require('crypto');
const APP = path.join(__dirname, 'app'), DADOS = process.env.PASTA_DADOS;
if (!DADOS) throw new Error('Defina PASTA_DADOS');
const LIMITE = 64 * 1024, TOTAL = 400 * 1024 * 1024, POR_IP = 300, MARCAS_POR_IP = 2000, MAX_MARCAS = 5000, JANELA = 10 * 60 * 1000;
fs.mkdirSync(DADOS, { recursive: true });
let usado = fs.readdirSync(DADOS).reduce((s, f) => { try { return s + fs.statSync(path.join(DADOS, f)).size; } catch { return s; } }, 0);

const TIPOS = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const arquivos = new Map(); // so o que esta em app/ sai daqui
const inclui = (dir, url) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { if (f.isDirectory()) { inclui(path.join(dir, f.name), url + f.name + '/'); continue; }
  const corpo = fs.readFileSync(path.join(dir, f.name)), tipo = TIPOS[path.extname(f.name)]; if (!tipo) continue;
  arquivos.set(url + (f.name === 'index.html' ? '' : f.name), { corpo, gz: zlib.gzipSync(corpo), tipo, etag: '"' + createHash('sha256').update(corpo).digest('hex').slice(0, 20) + '"' }); } };
inclui(APP, '/');

const vezes = new Map();
setInterval(() => vezes.clear(), JANELA).unref();
const passou = (ip, max = POR_IP) => { const n = (vezes.get(ip) || 0) + 1; vezes.set(ip, n); return n > max; };
const ipDe = req => req.headers['x-real-ip'] || req.socket.remoteAddress;
const SEG = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Strict-Transport-Security': 'max-age=31536000' };
const fim = (res, cod, corpo = '', cab = {}) => { res.writeHead(cod, { ...SEG, 'Cache-Control': 'no-store', ...cab }); res.end(corpo); };

const recebe = (req, res, pronto, limite = LIMITE) => { // junta o corpo do pedido, ate o limite
  if (+req.headers['content-length'] > limite) return fim(res, 413, '', { Connection: 'close' });
  const partes = []; let tam = 0;
  req.on('data', c => { tam += c.length; if (tam > limite) { if (!res.headersSent) fim(res, 413, '', { Connection: 'close' }); req.destroy(); } else partes.push(c); });
  req.on('end', () => { if (!res.headersSent) pronto(Buffer.concat(partes)); });
};
const grava = (arq, corpo) => { // 0 = gravou; senao, o codigo do erro
  let antes = 0; try { antes = fs.statSync(arq).size; } catch {}
  if (usado - antes + corpo.length > TOTAL) return 507;
  const tmp = arq + '.' + process.hrtime.bigint();
  try { fs.writeFileSync(tmp, corpo); fs.renameSync(tmp, arq); usado += corpo.length - antes; return 0; }
  catch (e) { console.error('gravar', e.code); try { fs.unlinkSync(tmp); } catch {} return 500; }
};

// ---------- conferencia das pecas ----------
// Arquivo <codigo>.c: { s: resumo da senha, m: [marcas] }. A marca e um codigo embaralhado; so quem tem a chave do QR sabe de que peca e.
// A senha nasce da chave do QR, que o servidor nao conhece: vale a de quem marcou primeiro (precisa do codigo do movel, que so esta na etiqueta).
// Le, junta e grava sem pausa no meio, entao dois celulares ao mesmo tempo nao apagam a marca um do outro.
function conferencia(req, res, cod) {
  const arq = path.join(DADOS, cod), json = { 'Content-Type': 'application/json' };
  const le = () => { try { return JSON.parse(fs.readFileSync(arq + '.c', 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  if (req.method !== 'GET' && req.method !== 'POST') return fim(res, 405);
  if (!fs.existsSync(arq)) return fim(res, 404);
  if (req.method === 'GET') { try { const c = le(); return fim(res, 200, JSON.stringify(c ? c.m : []), json); } catch (e) { console.error('conferencia', e.message); return fim(res, 500); } }
  const senha = String(req.headers['x-senha'] || '');
  if (!/^[0-9a-f]{64}$/.test(senha)) return fim(res, 403);
  if (passou('c ' + ipDe(req), MARCAS_POR_IP)) return fim(res, 429);
  recebe(req, res, corpo => {
    let muda; try { muda = Object.entries(JSON.parse(corpo.toString('utf8'))); } catch { return fim(res, 400); }
    if (!muda.length || !muda.every(([k, v]) => /^[0-9a-f]{18}$/.test(k) && (v === 0 || v === 1))) return fim(res, 400);
    try {
      const s = createHash('sha256').update(senha).digest('hex'), c = le() || { s, m: [] };
      if (c.s !== s) return fim(res, 403);
      const m = new Set(c.m);
      for (const [k, v] of muda) if (v) m.add(k); else m.delete(k);
      if (m.size > MAX_MARCAS) return fim(res, 413);
      const e = grava(arq + '.c', JSON.stringify({ s, m: [...m] }));
      if (e) fim(res, e); else fim(res, 200, JSON.stringify([...m]), json);
    } catch (e) { console.error('conferencia', e.message); fim(res, 500); }
  });
}

// ---------- cofre dos orcamentos ----------
// Um cofre so, o do dono: COFRE e o resumo da senha dele. Sem a senha certa nao grava, nao le e nem ve o que existe.
// Os orcamentos chegam criptografados; a chave de leitura fica no link particular e nunca vem para ca. Arquivo o-<codigo>.
// A versao de cada um sao os 12 primeiros bytes, sorteados a cada gravacao: quem mexeu em cima de uma versao velha recebe 409.
const COFRE = /^[0-9a-f]{64}$/.test(process.env.COFRE || '') ? process.env.COFRE : '', GRANDE = 8 * 1024 * 1024, MAX_ORC = 500, gavetas = { o: new Map(), j: new Map() }; // o = orcamentos, j = projetos que alguem mandou salvar online
if (COFRE) for (const f of fs.readdirSync(DADOS)) if (/^[oj]-[0-9a-f]{20}$/.test(f)) { const d = fs.openSync(path.join(DADOS, f)), b = Buffer.alloc(12); fs.readSync(d, b, 0, 12, 0); fs.closeSync(d); gavetas[f[0]].set(f.slice(2), b.toString('hex')); }
// COFRE_ABERTO = o segredo do cofre. Com ele, qualquer visitante ve e edita os orcamentos (decisao do dono, 23/12/2026, ate existir senha). Para fechar: tirar a variavel e trocar o segredo.
const ABERTO = COFRE && /^[0-9a-f]{64}$/.test(process.env.COFRE_ABERTO || '') ? process.env.COFRE_ABERTO : '', COPIAS = 15;
function copiaDoDia(nome) { // guarda como o orcamento estava antes da primeira mudanca do dia: com a pagina aberta, alguem pode apagar ou estragar
  const arq = path.join(DADOS, nome), dia = arq + '.' + new Date().toISOString().slice(0, 10);
  if (!fs.existsSync(arq) || fs.existsSync(dia)) return;
  fs.copyFileSync(arq, dia); usado += fs.statSync(dia).size;
  const l = fs.readdirSync(DADOS).filter(f => f.startsWith(nome + '.2')).sort();
  for (const f of l.slice(0, -COPIAS)) { const v = path.join(DADOS, f); usado -= fs.statSync(v).size; fs.unlinkSync(v); }
}
function cofre(req, res, gav, item) {
  const orcs = gavetas[gav], nome = gav + '-' + item;
  const senha = String(req.headers['x-senha'] || '');
  if (!COFRE || !/^[0-9a-f]{64}$/.test(senha) || createHash('sha256').update(senha).digest('hex') !== COFRE) return fim(res, passou('o ' + ipDe(req)) ? 429 : 403);
  if (!item) return req.method === 'GET' ? fim(res, 200, JSON.stringify([...orcs]), { 'Content-Type': 'application/json' }) : fim(res, 405);
  const arq = path.join(DADOS, nome), velha = () => (orcs.get(item) || '') !== String(req.headers['x-base'] || '');
  if (req.method === 'GET') return fs.readFile(arq, (e, d) => e ? fim(res, e.code === 'ENOENT' ? 404 : 500) : fim(res, 200, d, { 'Content-Type': 'application/octet-stream' }));
  if (req.method === 'DELETE') {
    if (!orcs.has(item)) return fim(res, 204);
    if (velha()) return fim(res, 409);
    try { copiaDoDia(nome); fs.renameSync(arq, arq + '.excluido'); orcs.delete(item); return fim(res, 204); } catch (e) { console.error('cofre', e.code); return fim(res, 500); }
  }
  if (req.method !== 'PUT') return fim(res, 405);
  recebe(req, res, corpo => {
    if (corpo.length < 29) return fim(res, 400);
    if (velha()) return fim(res, 409);
    if (!orcs.has(item) && orcs.size >= MAX_ORC) return fim(res, 507);
    try { copiaDoDia(nome); } catch (e) { console.error('copia', e.code); return fim(res, 500); }
    const e = grava(arq, corpo); if (!e) orcs.set(item, corpo.subarray(0, 12).toString('hex'));
    fim(res, e || 204);
  }, GRANDE);
}

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/saude') return fim(res, 200, 'ok');
  if (url === '/o/aberto') return ABERTO ? fim(res, 200, JSON.stringify({ s: ABERTO }), { 'Content-Type': 'application/json' }) : fim(res, 204);
  const orc = /^\/([oj])(?:\/([0-9a-f]{20}))?$/.exec(url);
  if (orc) return cofre(req, res, orc[1], orc[2]);
  const conf = /^\/m\/([0-9a-f]{20})\/c$/.exec(url);
  if (conf) return conferencia(req, res, conf[1]);
  const m = /^\/m\/([0-9a-f]{20})$/.exec(url);
  if (m) {
    const arq = path.join(DADOS, m[1]);
    if (req.method === 'GET') return fs.readFile(arq, (e, d) => e ? fim(res, e.code === 'ENOENT' ? 404 : 500) : fim(res, 200, d, { 'Content-Type': 'application/octet-stream' }));
    if (req.method !== 'PUT') return fim(res, 405);
    // o codigo do movel e o resumo da senha de gravacao: so quem criou consegue trocar
    const senha = String(req.headers['x-senha'] || '');
    if (!/^[0-9a-f]{64}$/.test(senha) || createHash('sha256').update(senha).digest('hex').slice(0, 20) !== m[1]) return fim(res, 403);
    if (passou(ipDe(req))) return fim(res, 429);
    recebe(req, res, corpo => {
      if (corpo.length < 29) return fim(res, 400);
      const e = grava(arq, corpo); fim(res, e || 204);
    });
    return;
  }
  const a = arquivos.get(url);
  if (!a) return fim(res, 404, 'Página não encontrada', { 'Content-Type': 'text/plain; charset=utf-8' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return fim(res, 405);
  const cab = { 'Content-Type': a.tipo, ETag: a.etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' };
  if ((req.headers['if-none-match'] || '').replace(/^W\//, '') === a.etag) return fim(res, 304, '', cab);
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  fim(res, 200, req.method === 'HEAD' ? '' : gz ? a.gz : a.corpo, gz ? { ...cab, 'Content-Encoding': 'gzip' } : cab);
});
servidor.requestTimeout = 60000;
servidor.listen(process.env.PORT || 8080, () => console.log('no ar;', arquivos.size, 'arquivos;', usado, 'bytes guardados'));
process.on('SIGTERM', () => servidor.close(() => process.exit(0)));
