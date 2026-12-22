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

const recebe = (req, res, pronto) => { // junta o corpo do pedido, ate o limite
  if (+req.headers['content-length'] > LIMITE) return fim(res, 413, '', { Connection: 'close' });
  const partes = []; let tam = 0;
  req.on('data', c => { tam += c.length; if (tam > LIMITE) { if (!res.headersSent) fim(res, 413, '', { Connection: 'close' }); req.destroy(); } else partes.push(c); });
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

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/saude') return fim(res, 200, 'ok');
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
servidor.requestTimeout = 20000;
servidor.listen(process.env.PORT || 8080, () => console.log('no ar;', arquivos.size, 'arquivos;', usado, 'bytes guardados'));
process.on('SIGTERM', () => servidor.close(() => process.exit(0)));
