// Serve a pagina e guarda os moveis que o navegador ja mandou criptografados.
// O servidor nunca recebe a chave: ela so existe no navegador de quem salvou e no QR da etiqueta.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { createHash } = require('crypto');
const APP = path.join(__dirname, 'app'), DADOS = process.env.PASTA_DADOS;
if (!DADOS) throw new Error('Defina PASTA_DADOS');
const LIMITE = 64 * 1024, TOTAL = 400 * 1024 * 1024, POR_IP = 300, MARCAS_POR_IP = 2000, MAX_MARCAS = 5000, JANELA = 10 * 60 * 1000;
fs.mkdirSync(DADOS, { recursive: true });
let usado = fs.readdirSync(DADOS).reduce((s, f) => { try { return s + fs.statSync(path.join(DADOS, f)).size; } catch { return s; } }, 0);

const TIPOS = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8' }; // o .js e so o sw.js, que guarda a pagina no aparelho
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

// ---------- senha da pagina ----------
// SENHA_HASH (sal:resumo) e a senha do primeiro acesso, que so serve para criar a definitiva. A definitiva fica em /dados/acesso.json, tambem so em resumo.
// Esqueceu a senha: trocar SENHA_HASH por outra. O que estava em acesso.json deixa de valer e a pagina pede para criar de novo.
// Sem a variavel, a pagina abre sem senha (testes e computador do dono). Variavel escrita errada fecha a porta, nunca abre.
// Os QR impressos usam /m/, que tem chave propria e continua aberto.
const cripto = require('crypto'), PORTA = !!process.env.SENHA_HASH, HASH0 = /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(process.env.SENHA_HASH || '') ? process.env.SENHA_HASH : '', ARQ_A = path.join(DADOS, 'acesso.json'), DURA = 90 * 24 * 3600e3;
let acesso = { de: HASH0, h: '', s: {} }, contando = 0;
if (PORTA) try { const a = JSON.parse(fs.readFileSync(ARQ_A, 'utf8')); if (a && a.de === HASH0 && typeof a.h === 'string' && a.s && typeof a.s === 'object') acesso = a; } catch (e) { if (e.code !== 'ENOENT') console.error('acesso', e.message); }
const guardaA = () => { fs.writeFileSync(ARQ_A + '.novo', JSON.stringify(acesso), { mode: 0o600 }); fs.renameSync(ARQ_A + '.novo', ARQ_A); };
const resumoS = (senha, sal) => new Promise((ok, nao) => cripto.scrypt(senha, Buffer.from(sal, 'hex'), 32, { N: 16384, r: 8, p: 1 }, (e, d) => e ? nao(e) : ok(d)));
const confereS = async (senha, h) => { if (!h) return false; const [sal, r] = h.split(':'); return cripto.timingSafeEqual(await resumoS(senha, sal), Buffer.from(r, 'hex')); };
const biscoito = req => { const m = /(?:^|;\s*)mob=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || ''); return m ? createHash('sha256').update(m[1]).digest('hex') : ''; };
const sessao = req => { const k = biscoito(req); return !!k && Object.hasOwn(acesso.s, k) && acesso.s[k] > Date.now(); }, entrou = req => !PORTA || !!acesso.h && sessao(req); // com a senha do primeiro acesso ainda nao se ve nada
const novaS = req => { const v = cripto.randomBytes(32).toString('hex'); acesso.s = Object.fromEntries(Object.entries(acesso.s).filter(([, t]) => t > Date.now()).slice(-199)); acesso.s[createHash('sha256').update(v).digest('hex')] = Date.now() + DURA; return `mob=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DURA / 1000}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`; };
function entrada(req, res, url) {
  const json = { 'Content-Type': 'application/json' }, diz = (dentro, trocar, cab = {}) => fim(res, 200, JSON.stringify({ porta: true, dentro, trocar }), { ...json, ...cab });
  if (!PORTA) return fim(res, 404);
  if (url === '/entrar' && req.method === 'GET') return diz(entrou(req), sessao(req) && !acesso.h);
  if (req.method !== 'POST') return fim(res, 405);
  if (url === '/sair') { const k = biscoito(req); if (k && Object.hasOwn(acesso.s, k)) { delete acesso.s[k]; try { guardaA(); } catch (e) { console.error('acesso', e.code); return fim(res, 500); } } return fim(res, 204, '', { 'Set-Cookie': 'mob=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' }); }
  if (url === '/senha' && !sessao(req)) return fim(res, 401);
  if (passou('e ' + ipDe(req), 15) || passou('e', 300)) return fim(res, 429); // por aparelho e no total
  recebe(req, res, async corpo => {
    let d; try { d = JSON.parse(corpo.toString('utf8')); } catch { return fim(res, 400); }
    const tx = v => typeof v === 'string' && v.length <= 200 ? v.trim() : '';
    if (contando >= 4) return fim(res, 503); contando++;
    try {
      const vale = acesso.h || HASH0, certa = v => confereS(v, vale);
      if (url === '/entrar') { if (!d || !tx(d.senha) || !await certa(tx(d.senha))) return fim(res, 403); if (vale !== (acesso.h || HASH0)) return fim(res, 403); const b = novaS(req); guardaA(); return diz(!!acesso.h, !acesso.h, { 'Set-Cookie': b }); }
      const nova = d ? tx(d.nova) : ''; if (acesso.h && !await certa(tx(d && d.atual))) return fim(res, 403); // no primeiro acesso a sessao ja provou a senha
      if (nova.length < 8 || new Set(nova.toLowerCase()).size < 4 || /^(?:0?123456789?0?|12345678|87654321|mobcortes\d{0,4}|senha\d{0,6}|password\d*|qwerty\w*)$/i.test(nova) || await confereS(nova, HASH0)) return fim(res, 422);
      const sal = cripto.randomBytes(16).toString('hex'), h = sal + ':' + (await resumoS(nova, sal)).toString('hex'); if (vale !== (acesso.h || HASH0) || !sessao(req)) return fim(res, 401); // outro aparelho trocou no meio
      const antes = acesso; acesso = { de: HASH0, h, s: {} }; const b = novaS(req); try { guardaA(); } catch (e) { acesso = antes; throw e; } return diz(true, false, { 'Set-Cookie': b }); // os outros aparelhos saem
    } catch (e) { console.error('acesso', e.code || e.name); if (!res.headersSent) fim(res, 500); } finally { contando--; }
  }, 2048);
}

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
// COFRE_ABERTO = o segredo do cofre. Com ele, quem entrou com a senha da pagina ve e edita os orcamentos (senha unica pedida pelo dono em 24/12/2026). Sem SENHA_HASH, qualquer visitante ve.
const ABERTO = COFRE && /^[0-9a-f]{64}$/.test(process.env.COFRE_ABERTO || '') ? process.env.COFRE_ABERTO : '', COPIAS = 15;
function copiaDoDia(nome) { // guarda como o orcamento estava antes da primeira mudanca do dia: com a pagina aberta, alguem pode apagar ou estragar
  const arq = path.join(DADOS, nome), dia = arq + '.' + new Date().toISOString().slice(0, 10);
  if (!fs.existsSync(arq) || fs.existsSync(dia)) return;
  fs.copyFileSync(arq, dia); usado += fs.statSync(dia).size;
  const l = fs.readdirSync(DADOS).filter(f => f.startsWith(nome + '.2')).sort();
  for (const f of l.slice(0, -COPIAS)) { const v = path.join(DADOS, f); usado -= fs.statSync(v).size; fs.unlinkSync(v); }
}
function cofre(req, res, gav, item) {
  const orcs = gavetas[gav], nome = gav + '-' + item, pj = req.headers['x-projeto'];
  const senha = String(req.headers['x-senha'] || '');
  if (!COFRE || !/^[0-9a-f]{64}$/.test(senha) || createHash('sha256').update(senha).digest('hex') !== COFRE) return fim(res, passou('o ' + ipDe(req)) ? 429 : 403);
  if (!item) return req.method === 'GET' ? fim(res, 200, JSON.stringify([...orcs]), { 'Content-Type': 'application/json' }) : fim(res, 405);
  const arq = path.join(DADOS, nome), velha = () => (orcs.get(item) || '') !== String(req.headers['x-base'] || '');
  if (req.method === 'GET') return fs.readFile(arq, (e, d) => e ? fim(res, e.code === 'ENOENT' ? 404 : 500) : fim(res, 200, d, { 'Content-Type': 'application/octet-stream' }));
  if (req.method === 'DELETE') {
    if (!orcs.has(item)) return fim(res, 204);
    if (velha()) return fim(res, 409);
    try { copiaDoDia(nome); fs.renameSync(arq, arq + '.excluido'); orcs.delete(item); if (gav === 'o' && projetos) projetos.saiu(item, !!req.headers['x-fica']); return fim(res, 204); } catch (e) { console.error('cofre', e.code); return fim(res, 500); }
  }
  if (req.method !== 'PUT') return fim(res, 405);
  recebe(req, res, corpo => {
    if (corpo.length < 29) return fim(res, 400);
    if (velha()) return fim(res, 409);
    if (!orcs.has(item) && orcs.size >= MAX_ORC) return fim(res, 507);
    try { copiaDoDia(nome); } catch (e) { console.error('copia', e.code); return fim(res, 500); }
    const e = grava(arq, corpo); if (!e) { orcs.set(item, corpo.subarray(0, 12).toString('hex')); if (gav === 'o' && pj && projetos) projetos.usos(item, String(pj).split(',').filter(x => /^[0-9a-f]{20}$/.test(x)).slice(0, 20)); }
    fim(res, e || 204);
  }, GRANDE);
}

// ---------- leitura do projeto do arquiteto (PDF, foto, planilha desconhecida) ----------
// So atende quem tem o segredo do cofre. O projeto original fica guardado, criptografado, enquanto a leitura ou o orcamento existir (projetos.js; GUARDA_PROJETO=0 desliga). Quando a pessoa diz que a leitura esta errada, vai tambem para e-*.
// O resultado fica 7 dias em /dados/l-<codigo>, criptografado com a senha do cofre, que so chega com o pedido: a leitura paga nao se perde e aparece em qualquer aparelho do dono (24/12/2026).
// Cada leitura gasta credito do dono: ha limite de leituras e de dolares por dia (LEITURAS_DIA, DOLAR_DIA), guardado em /dados/leituras.json, e limite na conta da Anthropic.
let leitor = null; try { leitor = require('./leitor'); } catch (e) { console.error('leitura desligada:', e.code); } // sem a biblioteca, so a leitura para; etiquetas e orcamentos continuam
const LER = !!process.env.ANTHROPIC_API_KEY && !!COFRE && !!leitor, LEITURAS_DIA = +process.env.LEITURAS_DIA || 20, MAX_LER = 45 * 1024 * 1024, leituras = new Map(); let recebendo = 0; const ARQ_L = path.join(DADOS, 'leituras.json'), DOLAR_DIA = +process.env.DOLAR_DIA || 5; let lidas = { dia: '', n: 0, us: 0 }; try { const j = JSON.parse(fs.readFileSync(ARQ_L, 'utf8')); if (j && typeof j.dia === 'string') lidas = { dia: j.dia, n: +j.n || 0, us: +j.us || 0 }; } catch {} const anotaL = () => { try { fs.writeFileSync(ARQ_L + '.novo', JSON.stringify(lidas)); fs.renameSync(ARQ_L + '.novo', ARQ_L); } catch (e) { console.error('leituras', e.code); } }; // o limite sobrevive a reinicio e publicacao
const { randomBytes, createCipheriv, createDecipheriv } = require('crypto'), hojeL = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), restam = () => lidas.dia !== hojeL() ? LEITURAS_DIA : lidas.us >= DOLAR_DIA ? 0 : Math.max(0, LEITURAS_DIA - lidas.n); // dia de Belem
const soltaA = a => { const n = fs.statSync(a).size; fs.unlinkSync(a); usado -= n; };
const SEMANA = 7 * 864e5, arqL = id => path.join(DADOS, 'l-' + id), chaveL = senha => createHash('sha256').update('leitura|' + senha).digest(); let abriuL = false;
function guardaL(id, l, chave, g = 'l-') { // e-: erro que a pessoa mostrou, com a foto, para corrigir a causa (sem prazo)
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave, iv), t = Buffer.concat([c.update(JSON.stringify(l), 'utf8'), c.final()]);
  const e = grava(path.join(DADOS, g + id), Buffer.concat([iv, c.getAuthTag(), t])); if (e) console.error('guardar leitura', e); // sem disco, continua na memoria
}
function abreL(chave) { // depois de reiniciar: traz as guardadas. A que estava no meio se perdeu, e isso e dito
  if (abriuL) return; abriuL = true;
  for (const f of fs.readdirSync(DADOS)) { const id = (/^l-([0-9a-f]{20})$/.exec(f) || [])[1]; if (!id || leituras.has(id)) continue;
    try { const b = fs.readFileSync(arqL(id)), d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); const l = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); if (!l.fim) { l.fim = Date.now(); l.r = { ok: false, motivo: 'sumiu' }; } leituras.set(id, l); } catch (e) { console.error('leitura guardada', e.code || e.name); } }
}
// Memoria da IA: /dados/m-erros, criptografada. Entra quando a pessoa diz "Agora está certo", ou quando ela ensina. t: texto; e: codigo do erro que ensinou
let memoria = null;
const abreE = (f, chave) => { const b = fs.readFileSync(path.join(DADOS, f)), d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); };
function licaoDe(x) { // de um erro corrigido, a licao em uma linha
  const p = x.r && x.r.projeto, mudou = x.tudo ? (p && p.geral || []).filter(t => /^corrigido:/i.test(t)).map(t => String(t).replace(/^corrigido:\s*/i, '')) : x.r && x.r.um && x.r.um.mudou || [], diz = String((x.tudo || x.so || {}).diz || '').replace(/\s+/g, ' ').trim(); if (!diz && !mudou.length) return '';
  return `${x.tudo ? 'Projeto inteiro' : { alto: 'Armário alto ou roupeiro', balcao: 'Balcão', aereo: 'Aéreo', gaveteiro: 'Gaveteiro', rack: 'Rack', nicho: 'Nicho', painel: 'Painel' }[x.so.movel.tipo] || 'Móvel'}. ${diz ? `A pessoa disse: "${diz.slice(0, 300)}". ` : ''}${mudou.length ? 'O que estava errado: ' + mudou.slice(0, 5).map(t => String(t).slice(0, 160)).join(' ') : ''}`.trim().slice(0, 900);
}
function abreM(chave) {
  if (memoria) return memoria; let l;
  if (fs.existsSync(path.join(DADOS, 'm-erros'))) try { l = abreE('m-erros', chave); } catch (e) { console.error('memoria', e.code || e.name); return []; } // nao abriu: nunca gravar por cima
  else { l = []; for (const f of fs.readdirSync(DADOS)) if (/^e-[0-9a-f]{20}$/.test(f)) try { const x = abreE(f, chave), t = x.v === 'certo' && licaoDe(x); if (t) l.push({ id: f.slice(2), e: 1, dia: x.ini, t }); } catch (e) { console.error('memoria', e.code || e.name); } l.sort((a, b) => b.dia - a.dia); } // a primeira vez aprende com o que ja foi corrigido
  return memoria = l;
}
const guardaM = chave => { memoria = memoria.slice(0, 200); guardaL('erros', memoria, chave, 'm-'); };
function vaiM(chave) { // o que cabe no pedido: o que ela ensinou primeiro, depois o mais novo
  let n = 0; const l = abreM(chave); return [...l.filter(x => !x.e), ...l.filter(x => x.e)].slice(0, 60).filter(x => (n += x.t.length) < 14000).map(x => x.t);
}
const MAX_E = +process.env.MAX_ERROS || 60e6, RESERVA = 100 * 1024 * 1024; // os arquivos dos erros nunca tomam o lugar dos orcamentos
function guardaE(id, x, chave) { // passou do teto: saem as fotos e o PDF dos mais antigos; o que a pessoa disse e o que mudou ficam
  if (x.fotos.length && usado > TOTAL - RESERVA) x = { ...x, fotos: [], tipos: [] }; guardaL(id, x, chave, 'e-'); if (!x.fotos.length) return;
  try { const l = fs.readdirSync(DADOS).filter(f => /^e-[0-9a-f]{20}$/.test(f)).map(f => { const s = fs.statSync(path.join(DADOS, f)); return { f, n: s.size, t: s.mtimeMs }; }).sort((a, b) => a.t - b.t); let soma = l.reduce((s, x) => s + x.n, 0);
    for (const v of l) { if (soma <= MAX_E) break; if (v.f === 'e-' + id || v.n < 1e5) continue; const d = abreE(v.f, chave); guardaL(v.f.slice(2), { ...d, fotos: [], tipos: [] }, chave, 'e-'); soma -= v.n; } } catch (e) { console.error('limpar erros', e.code || e.name); }
}
function limpaL() { // passou de 7 dias
  for (const [k, l] of leituras) if (l.fim && Date.now() - l.ini > SEMANA) leituras.delete(k);
  for (const f of fs.readdirSync(DADOS)) if (/^l-[0-9a-f]{20}$/.test(f) && !leituras.has(f.slice(2))) try { const a = path.join(DADOS, f), s = fs.statSync(a); if (abriuL || Date.now() - s.mtimeMs > SEMANA) { fs.unlinkSync(a); usado -= s.size; } } catch (e) { console.error('limpar leitura', e.code); }
}
// O projeto original e as duvidas por movel (dono, 24/12/2026). Ver projetos.js e duvidas.js.
const projetos = LER || fs.existsSync(path.join(DADOS, 'projetos.json')) ? require('./projetos').monta({ DADOS, grava, solta: soltaA, cabe: n => usado + n <= TOTAL - RESERVA }) : null, vivaL = (id, ini) => { const l = leituras.get(id); return abriuL ? !!l && !l.usada && Date.now() - l.ini < SEMANA : Date.now() - ini < SEMANA; };
const andaL = () => [...leituras.values()].filter(l => !l.fim).length + recebendo, gastoHoje = () => lidas.dia === hojeL() ? lidas.us || 0 : 0, viraDia = () => { if (lidas.dia !== hojeL()) lidas = { dia: hojeL(), n: 0, us: 0 }; };
const duvidas = LER ? require('./duvidas').monta({ DADOS, grava, solta: soltaA, leitor, projetos, memoria: vaiM, erro: guardaE, cabeUs: (est, n) => { const outras = 1.5 * andaL() + .3 * n; return outras ? gastoHoje() + outras + est <= DOLAR_DIA : gastoHoje() < DOLAR_DIA; }, soma: (us, q, r, ms) => { viraDia(); lidas.us = Math.round((lidas.us + us) * 100) / 100; anotaL(); console.log(q, r.ok ? 'ok' : r.motivo, 'US$', us, Math.round(ms / 1000) + 's'); } }) : null;
function poeAjustes(l, d) { // o que a pessoa mudou na conferencia, movel por movel: vale o que chegou por ultimo
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 400; const m = d.m && typeof d.m === 'object' && !Array.isArray(d.m) ? Object.entries(d.m) : []; if (m.length > 400 || m.some(([k, v]) => !/^[\w-]{4,40}$/.test(k) || !v || typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 6e4)) return 415;
  const a = l.aj || (l.aj = { n: 0, m: {} }); a.n++; for (const [k, v] of m) a.m[k] = v; if (d.led === 0 || d.led === 1) a.led = d.led; if (Array.isArray(d.pg) && JSON.stringify(d.pg).length < 2e4) a.pg = d.pg.slice(0, 60); return 0;
}
function pedeDuvida(j, chave, res) { // so com "de": pergunta ou correcao de um movel, que espera a vez na fila
  const s = j.so, m = s.movel, d = s.de, t = require('./duvidas').tx, json = { 'Content-Type': 'application/json' }; if (!m || typeof m !== 'object' || Array.isArray(m) || JSON.stringify(m).length > 2e4 || !/^[\w-]{4,40}$/.test(d.c) || !Array.isArray(j.a) || j.a.length > 4 || j.a.some(b => typeof b !== 'string')) return fim(res, 415);
  const fotos = j.a.map(b => Buffer.from(b, 'base64')); if (fotos.some(b => b.length < 20 || !/^image\//.test(tipoDe(b)))) return fim(res, 415);
  const so = { movel: m, desenho: t(s.desenho, 4000), diz: t(s.diz, 1500), duv: s.duv ? 1 : undefined }; if (!fotos.length && !(so.duv && so.diz.length > 2)) return fim(res, 415);
  const f = s.proj && projetos.ficha(s.proj.id), q = f && Array.isArray(s.proj.f) ? s.proj.f.filter(x => Array.isArray(x) && f.a[x[0]] && f.a[x[0]].s && x[1] >= 1 && x[1] <= f.a[x[0]].f && Number.isInteger(x[1])).slice(0, 6) : [], proj = f ? { id: s.proj.id, f: q.length ? q.map(x => [x[0], x[1]]) : undefined } : undefined, est = .2 + (f && !q.length ? .03 * f.a.reduce((n, a) => n + a.f, 0) : 0);
  const r = duvidas.poe(so, j.a, { o: t(d.o, 60), c: d.c, v: t(d.v, 60), n: t(d.n, 90), ds: (Array.isArray(d.ds) ? d.ds : []).slice(0, 40).filter(x => /^[\w-]{1,40}$/.test(x)) }, proj, est); return r.e ? fim(res, r.e) : fim(res, r.ja ? 200 : 202, JSON.stringify(r), json);
}
setInterval(() => { limpaL(); if (duvidas) duvidas.limpa(); if (projetos) projetos.limpa(vivaL); }, 3600e3).unref();
const tipoDe = b => b.subarray(0, 1024).includes('%PDF-') ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : b.includes(0) ? '' : 'text/plain'; // pelo conteudo, nao pelo nome
const folhasDe = a => { if (a.tipo !== 'application/pdf') return 1; let n = 0; for (const k of ['/Type /Page', '/Type/Page']) for (let i = a.dados.indexOf(k); i >= 0; i = a.dados.indexOf(k, i + 1)) if (!/[a-z]/i.test(String.fromCharCode(a.dados[i + k.length]))) n++; return n || Math.max(1, Math.round(a.dados.length / 8e5)); }; // so para a previsao de tempo
function leitura(req, res, id, sub) {
  const json = { 'Content-Type': 'application/json' }, senha = String(req.headers['x-senha'] || '');
  if (!LER) return fim(res, 404); if (!/^[0-9a-f]{64}$/.test(senha) || createHash('sha256').update(senha).digest('hex') !== COFRE) return fim(res, passou('o ' + ipDe(req)) ? 429 : 403);
  const chave = chaveL(senha); abreL(chave); duvidas.entra(chave);
  if (sub === 'projeto') return !/^[0-9a-f]{20}$/.test(id) ? fim(res, 404) : req.method !== 'DELETE' ? fim(res, 405) : fim(res, 200, JSON.stringify({ usam: projetos.apaga(id, /^[0-9a-f]{20}$/.test(req.headers['x-item'] || '') ? req.headers['x-item'] : '') }), json);
  if (sub === 'ajustes') { const l = leituras.get(id); if (!l || !l.fim || l.usada || l.so) return fim(res, 404); return req.method !== 'POST' ? fim(res, 405) : recebe(req, res, corpo => { let d; try { d = JSON.parse(corpo.toString('utf8')); } catch { return fim(res, 400); } const e = poeAjustes(l, d); if (e) return fim(res, e); guardaL(id, l, chave); fim(res, 200, JSON.stringify({ n: l.aj.n }), json); }, 3e6); }
  if (id === 'duvidas') return req.method === 'GET' ? fim(res, 200, JSON.stringify({ l: duvidas.lista(), us: gastoHoje(), max: DOLAR_DIA }), json) : fim(res, 405);
  if (id === 'projetos') return req.method === 'GET' ? fim(res, 200, JSON.stringify({ liga: projetos.liga, l: projetos.lista(chave) }), json) : fim(res, 405);
  if (id && duvidas.tem(id)) { if (req.method === 'GET') return fim(res, 200, JSON.stringify(duvidas.ve(id)), json); if (req.method === 'DELETE') return fim(res, duvidas.apaga(id)); }
  if (id === 'todas') return req.method === 'GET' ? fim(res, 200, JSON.stringify([...leituras].filter(([, l]) => !l.so && !l.trocada && Date.now() - l.ini < SEMANA).sort((a, b) => b[1].ini - a[1].ini).map(([k, l]) => ({ id: k, ini: l.ini, fim: l.fim, nome: l.nome, para: l.para, troca: l.troca, velha: l.velha, tudo: l.tudo, antes: l.antes, usada: !!l.usada, ok: !!(l.r && l.r.ok), motivo: l.r && l.r.motivo, n: l.r && l.r.ok ? l.r.projeto.moveis.length : 0, aj: l.aj ? l.aj.n : 0 }))), json) : fim(res, 405);
  if (id === 'memoria') {
    if (req.method === 'GET') return fim(res, 200, JSON.stringify({ l: abreM(chave), fixas: leitor.FIXAS }), json); if (req.method !== 'POST') return fim(res, 405);
    return recebe(req, res, corpo => { let j; try { j = JSON.parse(corpo.toString('utf8')); } catch {} abreM(chave); if (!j || !memoria) return fim(res, j ? 500 : 400); const t = String(j.poe || '').replace(/\s+/g, ' ').trim().slice(0, 500);
      if (t.length > 4) { if (!memoria.some(x => x.t === t)) memoria.unshift({ id: randomBytes(10).toString('hex'), dia: Date.now(), t }); } else if (/^[0-9a-f]{20}$/.test(j.tira)) memoria = memoria.filter(x => x.id !== j.tira); else return fim(res, 400); guardaM(chave); fim(res, 200, JSON.stringify({ l: memoria }), json); }, 4000);
  }
  if (req.method === 'DELETE' && id) { // virou orcamento ou foi jogada fora: fica so a marca, para os outros aparelhos saberem
    const l = leituras.get(id); if (!l) return fim(res, 204); if (!l.fim) return fim(res, 409); Object.assign(l, { usada: 1, nome: '', para: '', aj: undefined, r: { ok: false, motivo: 'usada' } }); if (req.headers['x-virou']) projetos.virou(id); else projetos.joga(id); guardaL(id, l, chave); return fim(res, 204);
  }
  if (req.method === 'GET') { if (!id) return fim(res, 200, JSON.stringify({ restam: restam() }), json); const l = leituras.get(id); return l ? fim(res, 200, JSON.stringify(l.fim ? { ...l.r, aj: l.aj, semP: l.semP } : { lendo: Math.round((Date.now() - l.ini) / 1000), folhas: l.folhas, moveis: l.moveis }), json) : fim(res, 404); }
  if (req.method === 'POST' && id) return recebe(req, res, corpo => { // o que a pessoa achou do conserto
    let v; try { v = JSON.parse(corpo.toString('utf8')).v; } catch {} if (v === 'volta') { const l = leituras.get(id), n = l && l.trocada && leituras.get(l.trocada); if (!l || !l.trocada) return fim(res, 404); if (n && !n.usada) { n.trocada = id; guardaL(l.trocada, n, chave); } delete l.trocada; guardaL(id, l, chave); return fim(res, 204); } // a leitura de antes volta a valer, em todos os aparelhos
    const duv = duvidas.tem(id); if (![...(duv ? ['lida', 'desfez', 'denovo'] : []), 'certo', 'errado', 'deixou', 'montagem'].includes(v)) return fim(res, 400); if (duv) { const e = duvidas.diz(id, v); if (e !== 204 || ['lida', 'desfez', 'denovo'].includes(v) || !fs.existsSync(path.join(DADOS, 'e-' + id))) return fim(res, e); }
    try { const x = abreE('e-' + id, chave); x.v = v; abreM(chave); guardaL(id, x, chave, 'e-'); if (memoria) { const t = v === 'certo' && licaoDe(x), n = memoria.length; memoria = memoria.filter(m => m.id !== id); if (t) memoria.unshift({ id, e: 1, dia: Date.now(), t }); if (t || memoria.length !== n) guardaM(chave); } fim(res, 204); } catch (e) { fim(res, e.code === 'ENOENT' ? 404 : 500); }
  }, 1000);
  if (req.method !== 'POST') return fim(res, 405);
  if (req.headers['x-duvida']) return recebe(req, res, corpo => { let j; try { j = JSON.parse(corpo.toString('utf8')); } catch { return fim(res, 400); } if (!j || !j.so || !j.so.de) return fim(res, 415); pedeDuvida(j, chave, res); }, 24e6); // nao recusa a segunda: espera a vez na fila
  if (!restam()) return fim(res, 429); const andando = andaL(); if (andando >= 2 || andando && (lidas.dia === hojeL() ? lidas.us : 0) + 1.5 * andando >= DOLAR_DIA) return fim(res, 503); // perto do teto do dia, uma de cada vez
  recebendo++; let solta = () => { solta = () => {}; recebendo--; }; res.on('close', () => solta()); // conta tambem o que ainda esta subindo
  recebe(req, res, corpo => {
    let arqs, nome = '', para = '', so = null, tudo = null, nomes = [], velho = null; try { arqs = JSON.parse(corpo.toString('utf8')); if (arqs && Array.isArray(arqs.nomes)) nomes = arqs.nomes.slice(0, 10).map(n => String(n).slice(0, 120)); if (arqs && arqs.tudo && projetos.tem(arqs.proj)) velho = projetos.le(arqs.proj, chave); if (arqs && Array.isArray(arqs.a)) { nome = String(arqs.nome || '').slice(0, 200); para = String(arqs.para || '').slice(0, 40); if (arqs.so) { const s = arqs.so, m = s.movel; if (!m || typeof m !== 'object' || Array.isArray(m) || JSON.stringify(m).length > 2e4) return fim(res, 415); so = { movel: m, desenho: String(s.desenho || '').slice(0, 4000), diz: String(s.diz || '').slice(0, 600) }; }
      else if (arqs.tudo) { const s = arqs.tudo; if (!Array.isArray(s.antes) || s.antes.length > 300 || JSON.stringify(s.antes).length > 2e5) return fim(res, 415); tudo = { antes: s.antes, diz: String(s.diz || '').slice(0, 1500), velha: /^[0-9a-f]{20}$/.test(s.velha) ? s.velha : '', troca: s.troca ? 1 : undefined }; } arqs = arqs.a; } if (!Array.isArray(arqs) || arqs.length > 10 || arqs.some(b => typeof b !== 'string')) return fim(res, 415); arqs = arqs.map(b => { const dados = Buffer.from(b, 'base64'); return { dados, tipo: tipoDe(dados) }; }); arqs.forEach((a, k) => { a.nome = nomes[k] || (arqs.length === 1 ? nome : ''); }); if (velho) arqs = [...velho, ...arqs]; } catch { return fim(res, 400); } // le de novo com o projeto que ja estava guardado
    if (!arqs.length || arqs.length > (so ? 4 : 10) || arqs.some(a => !a.tipo || a.dados.length < 20 || a.tipo === 'text/plain' && a.dados.length > 1e6)) return fim(res, 415);
    if (!restam()) return fim(res, 429); if (lidas.dia !== hojeL()) lidas = { dia: hojeL(), n: 0, us: 0 }; if (!so) lidas.n++; anotaL(); // a releitura de um movel conta so no teto de dolares
    const cod = randomBytes(10).toString('hex'), l = { ini: Date.now(), fim: 0, r: null, nome, para, so: so ? 1 : undefined, ...(tudo ? { tudo: 1, troca: tudo.troca, velha: tudo.velha, antes: tudo.antes.length } : {}), folhas: arqs.reduce((s, a) => s + folhasDe(a), 0), moveis: 0 }; leituras.set(cod, l); if (!so) l.semP = projetos.guarda(cod, chave, arqs) || undefined; guardaL(cod, l, chave);
    leitor.leProjeto(arqs, n => { l.moveis = n; }, so, tudo, vaiM(chave)).catch(e => { console.error('leitura', e.status || '', e.name); return { ok: false, motivo: e.status === 401 || e.status === 403 ? 'chave' : e.status === 400 && /credit|spend/i.test(e.message) ? 'credito' : e.status === 400 || e.status === 413 ? 'arquivo' : 'fora' }; }).then(r => { l.r = r; l.fim = Date.now(); guardaL(cod, l, chave); if (so) guardaE(cod, { ini: l.ini, so, fotos: arqs.map(a => a.dados.toString('base64')), r }, chave);
      if (tudo) { const v = leituras.get(tudo.velha), certa = r.ok && r.projeto.moveis.length; if (certa && v && !v.usada) { v.trocada = cod; guardaL(tudo.velha, v, chave); } const cabe = arqs.reduce((s, a) => s + a.dados.length, 0) < 12e6; guardaE(cod, { ini: l.ini, tudo: { antes: tudo.antes, diz: tudo.diz }, tipos: arqs.map(a => a.tipo), fotos: cabe ? arqs.map(a => a.dados.toString('base64')) : [], r }, chave); } // a de antes sai da lista, mas da para voltar
      lidas.us = Math.round(((lidas.us || 0) + (r.custo || 0)) * 100) / 100; anotaL(); console.log(so ? 'releitura' : 'leitura', r.ok ? 'ok' : r.motivo, 'US$', r.custo || 0, Math.round((l.fim - l.ini) / 1000) + 's'); });
    fim(res, 202, JSON.stringify({ id: cod }), json);
  }, MAX_LER);
}

// ---------- fila para o Claude do computador ----------
// So existe com a senha da pagina ligada: no computador do dono (sem SENHA_HASH) um pedido ficaria parado, porque a tarefa olha a fila do site.
const confereDono = req => { const s = String(req.headers['x-senha'] || ''); return /^[0-9a-f]{64}$/.test(s) && createHash('sha256').update(s).digest('hex') === COFRE; };
const fila = PORTA && HASH0 && ABERTO ? require('./fila').monta({ DADOS, grava, fim, recebe, passou, ipDe, dono: confereDono, solta: a => { const n = fs.statSync(a).size; fs.unlinkSync(a); usado -= n; } }) : null;

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/saude') return fim(res, 200, 'ok');
  if (url === '/entrar' || url === '/sair' || url === '/senha') return entrada(req, res, url);
  const pc = /^\/(pc|fila)(?:\/([0-9a-f]{20}))?$/.exec(url);
  if (pc) return !fila ? fim(res, 404) : pc[1] === 'pc' ? fila.computador(req, res, pc[2]) : entrou(req) ? fila.site(req, res, pc[2]) : fim(res, 401);
  if (/^\/(?:o|j|ler)(?:\/|$)/.test(url) && !entrou(req)) return fim(res, 401); // orcamentos, projetos salvos e leitura: so com a senha
  if (url === '/o/aberto') return ABERTO ? fim(res, 200, JSON.stringify({ s: ABERTO }), { 'Content-Type': 'application/json' }) : fim(res, 204);
  const ler = /^\/ler(?:\/([0-9a-f]{20}|todas|memoria|duvidas|projetos)(?:\/(projeto|ajustes))?)?$/.exec(url);
  if (ler) return leitura(req, res, ler[1], ler[2]);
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
servidor.requestTimeout = 300000; // PDF grande pelo celular demora a subir
servidor.listen(process.env.PORT || 8080, () => console.log('no ar;', arquivos.size, 'arquivos;', usado, 'bytes guardados'));
process.on('SIGTERM', () => servidor.close(() => process.exit(0)));
