// Separa folhas de um PDF, sem biblioteca: a duvida de um movel leva para a IA so a folha dele, e nao o projeto inteiro (24/12/2026).
// Copia para um PDF novo a folha pedida e tudo o que ela usa (texto, imagem, letra). O que nao der para abrir (senha, arquivo quebrado) devolve null, e quem chamou usa o arquivo inteiro.
'use strict';
const zlib = require('zlib');
const bra = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0, fimT = c => bra(c) || c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
function lex(s, i = 0) { // nome "/X", numero, { s: texto }, { r: objeto }, lista, dicionario ou { o: palavra }
  const ref = /\s+\d+\s+R(?![A-Za-z0-9*])/y, L = { get i() { return i; }, le(f = 0) {
    for (;;) { while (i < s.length && bra(s.charCodeAt(i))) i++; if (s[i] !== '%') break; while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; }
    if (i >= s.length || f > 60) return undefined; const c = s[i];
    if (c === '/') { let j = i + 1; while (j < s.length && !fimT(s.charCodeAt(j))) j++; const n = s.slice(i, j).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); i = j; return n; }
    if (c === '(') { let t = '', n = 1; i++; while (i < s.length) { const k = s[i++]; if (k === '\\') { const o = /[0-7]{1,3}/y; o.lastIndex = i; const m = o.exec(s); if (m) { t += String.fromCharCode(parseInt(m[0], 8) & 255); i += m[0].length; } else { const q = s[i++]; if (q === '\r') { if (s[i] === '\n') i++; } else if (q !== '\n') t += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[q] || q; } continue; } if (k === '(') n++; if (k === ')' && !--n) break; t += k; } return { s: t }; }
    if (c === '<' && s[i + 1] === '<') { i += 2; const d = Object.create(null); for (;;) { const k = L.le(f + 1); if (k === undefined || k && k.f) return d; const v = L.le(f + 1); if (v === undefined || v && v.f) return d; if (typeof k === 'string') d[k] = v; } }
    if (c === '>' && s[i + 1] === '>') { i += 2; return { f: 1 }; }
    if (c === '<') { let j = s.indexOf('>', i); if (j < 0) j = s.length; let h = s.slice(i + 1, j).replace(/[^0-9a-f]/gi, ''); if (h.length % 2) h += '0'; i = j + 1; return { s: Buffer.from(h, 'hex').toString('latin1') }; }
    if (c === '[') { i++; const l = []; for (;;) { const v = L.le(f + 1); if (v === undefined || v && v.f) return l; l.push(v); } }
    if (c === ']') { i++; return { f: 1 }; } if (c === ')' || c === '>' || c === '{' || c === '}') { i++; return { o: c }; }
    let j = i; while (j < s.length && !fimT(s.charCodeAt(j))) j++; const t = s.slice(i, j); i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) { if (/^\d+$/.test(t)) { ref.lastIndex = i; if (ref.test(s)) { i = ref.lastIndex; return { r: +t }; } } return +t; } return { o: t };
  } }; return L;
}
const ehDic = v => !!v && typeof v === 'object' && !Array.isArray(v) && v.r === undefined && v.s === undefined && v.o === undefined && v.f === undefined;
function prediz(b, d) { // so o que as tabelas de objetos usam
  const col = d['/Columns'] || 1; if (!(d['/Predictor'] >= 10)) return b; const w = col * Math.max(1, d['/Colors'] || 1), h = Math.floor(b.length / (w + 1)), o = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) { const t = b[y * (w + 1)]; if (t > 2) throw new Error('filtro'); for (let x = 0; x < w; x++) o[y * w + x] = b[y * (w + 1) + 1 + x] + (t === 1 ? x ? o[y * w + x - 1] : 0 : t === 2 && y ? o[(y - 1) * w + x] : 0); } return o;
}
function abre(b) {
  const s = b.toString('latin1'); if (!s.slice(0, 1024).includes('%PDF-')) throw new Error('arquivo'); if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(s)) throw new Error('senha');
  const pos = new Map(), objs = new Map(); for (const m of s.matchAll(/(?:^|\s)(\d{1,8})\s+\d{1,5}\s+obj\b/g)) pos.set(+m[1], m.index + m[0].length);
  const P = { le(n) {
    if (objs.has(n)) return objs.get(n); objs.set(n, undefined); if (!pos.has(n)) return undefined; const L = lex(s, pos.get(n)); let v = L.le();
    if (ehDic(v)) { const m = /\s*stream(\r\n|\n|\r)?/y; m.lastIndex = L.i; if (m.exec(s)) { const ini = m.lastIndex, t = P.v(v['/Length']); let fim = typeof t === 'number' ? ini + t : -1; if (fim < 0 || !/^\s*endstream/.test(s.slice(fim, fim + 24))) { fim = s.indexOf('endstream', ini); if (fim < 0) fim = s.length; } v = { d: v, b: b.subarray(ini, fim), corpo: 1 }; } }
    objs.set(n, v); return v;
  }, v(x) { for (let k = 0; x && x.r !== undefined && k < 20; k++) x = P.le(x.r); return x; }, d(x) { x = P.v(x); return x && x.corpo ? x.d : ehDic(x) ? x : Object.create(null); } };
  for (const n of [...pos.keys()].sort((x, y) => pos.get(x) - pos.get(y))) { const v = P.le(n); if (!v || !v.corpo || v.d['/Type'] !== '/ObjStm') continue; // objetos guardados dentro de outro
    const F = P.v(v.d['/Filter']), nome = Array.isArray(F) ? P.v(F[0]) : F; if (nome && nome !== '/FlateDecode' || Array.isArray(F) && F.length > 1) throw new Error('filtro'); const D = P.v(v.d['/DecodeParms']);
    const t = (nome ? prediz(zlib.inflateSync(v.b, { finishFlush: zlib.constants.Z_SYNC_FLUSH }), P.d(Array.isArray(D) ? D[0] : D)) : v.b).toString('latin1'), L = lex(t), N = P.v(v.d['/N']) || 0, ini = P.v(v.d['/First']) || 0, c = []; for (let k = 0; k < N; k++) c.push([L.le(), L.le()]); for (const [id, o] of c) if (!pos.has(id)) objs.set(id, lex(t, ini + o).le()); }
  const raiz = [...s.matchAll(/\/Root\s+(\d+)\s+\d+\s+R/g)].map(m => +m[1]).reverse().find(n => P.d({ r: n })['/Pages']); if (raiz === undefined) throw new Error('arquivo'); P.raiz = P.d({ r: raiz }); P.folhas = []; const ja = new Set();
  const anda = (x, h) => { const id = x && x.r; if (id !== undefined) { if (ja.has(id)) return; ja.add(id); } const d = P.d(x), n = { ...h }; for (const k of ['/Resources', '/MediaBox', '/CropBox', '/Rotate']) if (d[k] !== undefined) n[k] = d[k]; const K = P.v(d['/Kids']); if (Array.isArray(K)) K.forEach(y => anda(y, n)); else if (d['/Type'] === '/Page' || d['/Contents']) { for (const k of ['/Contents', '/UserUnit', '/Group']) if (d[k] !== undefined) n[k] = d[k]; P.folhas.push(n); } };
  anda(P.raiz['/Pages'], {}); if (!P.folhas.length) throw new Error('arquivo'); return P;
}
function monta(P, quais) {
  const novo = new Map(), fila = [], partes = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')], lugar = []; let tam = partes[0].length, n = 2 + quais.length;
  const num = v => Number.isInteger(v) ? String(v) : v.toFixed(6).replace(/\.?0+$/, '') || '0', nome = v => '/' + v.slice(1).replace(/[^!-~]|[#()<>[\]{}/%]/g, c => '#' + c.charCodeAt(0).toString(16).padStart(2, '0'));
  const diz = v => v == null ? 'null' : typeof v === 'number' ? num(v) : typeof v === 'string' ? nome(v) : Array.isArray(v) ? `[${v.map(diz).join(' ')}]` : v.r !== undefined ? (novo.has(v.r) || (novo.set(v.r, ++n), fila.push(v.r)), novo.get(v.r) + ' 0 R') : v.s !== undefined ? `<${Buffer.from(v.s, 'latin1').toString('hex')}>` : v.o !== undefined ? /^(true|false|null)$/.test(v.o) ? v.o : 'null' : `<<${Object.keys(v).map(k => `${nome(k)} ${diz(v[k])}`).join(' ')}>>`;
  const poe = (id, ...l) => { lugar[id] = tam; for (const x of [`${id} 0 obj\n`, ...l, '\nendobj\n']) { const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1'); partes.push(b); tam += b.length; } };
  const oc = P.raiz['/OCProperties']; poe(1, `<</Type /Catalog /Pages 2 0 R${oc !== undefined ? ' /OCProperties ' + diz(oc) : ''}>>`); poe(2, `<</Type /Pages /Count ${quais.length} /Kids [${quais.map((_, k) => `${3 + k} 0 R`).join(' ')}]>>`); // as camadas escondidas continuam escondidas
  quais.forEach((q, k) => { const f = P.folhas[q - 1]; poe(3 + k, `<</Type /Page /Parent 2 0 R ${Object.keys(f).map(c => `${c} ${diz(f[c])}`).join(' ')}>>`); });
  while (fila.length) { const r = fila.shift(), v = P.le(r); if (v && v.corpo) poe(novo.get(r), diz({ ...v.d, '/Length': v.b.length }).replace(/>>$/, '>>\nstream\n'), v.b, '\nendstream'); else poe(novo.get(r), diz(v)); }
  const x = tam; return Buffer.concat([...partes, Buffer.from(`xref\n0 ${n + 1}\n0000000000 65535 f \n${Array.from({ length: n }, (_, k) => String(lugar[k + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n + 1} /Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`, 'latin1')]);
}
function separa(b, quais) { try { const P = abre(b); return quais.length && quais.every(q => Number.isInteger(q) && q >= 1 && q <= P.folhas.length) ? monta(P, quais) : null; } catch { return null; } }
function quantas(b) { try { const P = abre(b); monta(P, [1]); return P.folhas.length; } catch { return 0; } } // 0 = nao da para separar
module.exports = { separa, quantas };
