// Serve a pagina e guarda os moveis que o navegador ja mandou criptografados.
// O servidor nunca recebe a chave: ela so existe no navegador de quem salvou e no QR da etiqueta.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { createHash } = require('crypto');
const APP = path.join(__dirname, 'app'), DADOS = process.env.PASTA_DADOS;
if (!DADOS) throw new Error('Defina PASTA_DADOS');
const LIMITE = 64 * 1024, TOTAL = 400 * 1024 * 1024, POR_IP = 300, JANELA = 10 * 60 * 1000;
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
const passou = ip => { const n = (vezes.get(ip) || 0) + 1; vezes.set(ip, n); return n > POR_IP; };
const SEG = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Strict-Transport-Security': 'max-age=31536000' };
const fim = (res, cod, corpo = '', cab = {}) => { res.writeHead(cod, { ...SEG, 'Cache-Control': 'no-store', ...cab }); res.end(corpo); };

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/saude') return fim(res, 200, 'ok');
  const m = /^\/m\/([0-9a-f]{20})$/.exec(url);
  if (m) {
    const arq = path.join(DADOS, m[1]);
    if (req.method === 'GET') return fs.readFile(arq, (e, d) => e ? fim(res, e.code === 'ENOENT' ? 404 : 500) : fim(res, 200, d, { 'Content-Type': 'application/octet-stream' }));
    if (req.method !== 'PUT') return fim(res, 405);
    // o codigo do movel e o resumo da senha de gravacao: so quem criou consegue trocar
    const senha = String(req.headers['x-senha'] || '');
    if (!/^[0-9a-f]{64}$/.test(senha) || createHash('sha256').update(senha).digest('hex').slice(0, 20) !== m[1]) return fim(res, 403);
    if (passou(req.headers['x-real-ip'] || req.socket.remoteAddress)) return fim(res, 429);
    if (+req.headers['content-length'] > LIMITE) return fim(res, 413, '', { Connection: 'close' });
    const partes = []; let tam = 0;
    req.on('data', c => { tam += c.length; if (tam > LIMITE) { if (!res.headersSent) fim(res, 413, '', { Connection: 'close' }); req.destroy(); } else partes.push(c); });
    req.on('end', () => {
      if (res.headersSent) return;
      if (tam < 29) return fim(res, 400);
      let antes = 0; try { antes = fs.statSync(arq).size; } catch {}
      if (usado - antes + tam > TOTAL) return fim(res, 507);
      const tmp = arq + '.' + process.hrtime.bigint();
      try { fs.writeFileSync(tmp, Buffer.concat(partes)); fs.renameSync(tmp, arq); usado += tam - antes; fim(res, 204); }
      catch (e) { console.error('gravar', e.code); try { fs.unlinkSync(tmp); } catch {} fim(res, 500); }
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
