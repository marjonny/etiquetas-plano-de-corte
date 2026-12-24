// O projeto original (PDF, foto ou lista) guardado no site, para tirar duvida de um movel sem anexar de novo (autorizado pelo dono, 24/12/2026).
// Fica em /dados/p-<codigo>, criptografado como as leituras. A lista /dados/projetos.json nao tem nome nenhum aberto: so codigos, tamanhos e quantas folhas.
// Vive enquanto a leitura vive (7 dias) ou enquanto existe um orcamento que nasceu dela. Orcamento copiado conta como mais um dono. GUARDA_PROJETO=0 desliga.
'use strict';
const fs = require('fs'), path = require('path'), { createHash, randomBytes, createCipheriv, createDecipheriv } = require('crypto'), { separa, quantas } = require('./folhas');
const LIGA = process.env.GUARDA_PROJETO !== '0', MAX_P = +process.env.MAX_PROJETOS || 120e6, SEMANA = 7 * 864e5, DIA = 864e5;
const fecha = (b, chave) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave, iv), t = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), t]); }, abre = (b, chave) => { const d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); };

function monta({ DADOS, grava, solta, cabe }) { // cabe(n): sobra lugar sem encostar na reserva dos orcamentos
  const LISTA = path.join(DADOS, 'projetos.json'), arq = a => path.join(DADOS, 'p-' + a); let l = {}, boa = true;
  try { const j = JSON.parse(fs.readFileSync(LISTA, 'utf8')); if (j && typeof j === 'object') l = j; } catch (e) { if (e.code !== 'ENOENT') { boa = false; console.error('projetos', e.message); } } // lista estragada: nao apaga nada
  const anota = () => { const e = grava(LISTA, Buffer.from(JSON.stringify(l))); if (e) console.error('projetos', e); return !e; };
  function tira(id) { const a = l[id] && l[id].arq; delete l[id]; if (a && !Object.values(l).some(x => x.arq === a)) try { solta(arq(a)); } catch (e) { if (e.code !== 'ENOENT') console.error('projetos', e.code); } }
  return {
    liga: LIGA,
    guarda(id, chave, arqs) { // [{ nome, tipo, dados }] -> '' guardou; 'desligado' ou 'cheio'
      if (!LIGA) return 'desligado'; if (!boa) return 'cheio';
      const h = createHash('sha256').update(chave); for (const a of arqs) h.update(a.tipo).update(a.dados); const cod = h.digest('hex').slice(0, 20), tem = Object.values(l).find(x => x.arq === cod); let n = tem ? tem.n : 0; // o mesmo arquivo lido duas vezes ocupa um lugar so
      if (!tem) { const cab = Buffer.from(JSON.stringify(arqs.map(a => ({ nome: a.nome, tipo: a.tipo, n: a.dados.length })))), t = Buffer.alloc(4); t.writeUInt32LE(cab.length); const b = fecha(Buffer.concat([t, cab, ...arqs.map(a => a.dados)]), chave), soma = [...new Map(Object.values(l).map(x => [x.arq, x.n])).values()].reduce((s, x) => s + x, 0); n = b.length; if (soma + n > MAX_P || !cabe(n) || grava(arq(cod), b)) return 'cheio'; }
      l[id] = { ini: Date.now(), arq: cod, n, a: tem ? tem.a : arqs.map(a => { const q = a.tipo === 'application/pdf' ? quantas(a.dados) : 1; return { t: a.tipo, f: q || Math.max(1, (a.dados.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length), s: a.tipo === 'application/pdf' && !q ? 0 : 1 }; }), x: fecha(Buffer.from(JSON.stringify(arqs.map(a => a.nome))), chave).toString('base64'), uso: [] };
      if (anota()) return ''; tira(id); return 'cheio';
    },
    tem: id => Object.hasOwn(l, id), ficha: id => Object.hasOwn(l, id) ? l[id] : null,
    le(id, chave) { const b = abre(fs.readFileSync(arq(l[id].arq)), chave), n = b.readUInt32LE(0); let i = 4 + n; return JSON.parse(b.subarray(4, i).toString('utf8')).map(a => { const dados = b.subarray(i, i + a.n); i += a.n; return { nome: a.nome, tipo: a.tipo, dados }; }); },
    folhas(id, chave, f) { // f: [[arquivo, folha]] -> so elas (e as listas em texto); sem f, ou se nao der para separar, tudo
      const t = this.le(id, chave); if (!f || !f.length) return t; const r = []; t.forEach((a, k) => { const q = [...new Set(f.filter(x => x[0] === k).map(x => x[1]))]; if (a.tipo === 'text/plain') r.push(a); else if (q.length) { const b = a.tipo === 'application/pdf' ? separa(a.dados, q) : a.dados; r.push(b ? { ...a, dados: b } : a); } }); return r.some(a => a.tipo !== 'text/plain') ? r : t;
    },
    lista: chave => Object.entries(l).map(([id, x]) => { let nomes = []; try { nomes = JSON.parse(abre(Buffer.from(x.x, 'base64'), chave).toString('utf8')); } catch {} return { id, ini: x.ini, uso: x.uso.length, a: x.a.map((a, k) => ({ ...a, n: nomes[k] || '' })) }; }),
    usos(item, ids) { let m = 0; for (const [id, x] of Object.entries(l)) { const quer = ids.includes(id), tem = x.uso.includes(item); if (quer && !tem) { x.uso.push(item); delete x.solto; m = 1; } else if (!quer && tem) { x.uso = x.uso.filter(i => i !== item); if (!x.uso.length) x.solto = Date.now(); m = 1; } } if (m) anota(); }, // o orcamento foi salvo e diz de que projetos ele nasceu
    saiu(item, fica) { let m = 0; for (const [id, x] of Object.entries(l)) if (x.uso.includes(item)) { x.uso = x.uso.filter(i => i !== item); if (!x.uso.length) { if (fica) x.solto = Date.now(); else tira(id); } m = 1; } if (m) anota(); }, // orcamento apagado de vez. fica: uma copia dele ainda vai subir
    virou(id) { if (l[id]) { l[id].virou = Date.now(); anota(); } }, // virou orcamento: espera o orcamento chegar
    joga(id) { if (l[id] && !l[id].uso.length) { tira(id); anota(); } },
    apaga(id, item) { if (!l[id]) return 0; if (item) { l[id].uso = l[id].uso.filter(i => i !== item); if (l[id].uso.length) { anota(); return l[id].uso.length; } } tira(id); anota(); return 0; }, // quantos orcamentos ainda usam
    limpa(viva) { if (!boa) return; let m = 0; const t = Date.now(); for (const [id, x] of Object.entries(l)) if (!x.uso.length && !viva(id, x.ini) && !(x.virou && t - x.virou < SEMANA) && !(x.solto && t - x.solto < DIA)) { tira(id); m = 1; } if (m) anota(); const usa = new Set(Object.values(l).map(x => 'p-' + x.arq)); for (const f of fs.readdirSync(DADOS)) if (/^p-[0-9a-f]{20}$/.test(f) && !usa.has(f)) try { if (t - fs.statSync(path.join(DADOS, f)).mtimeMs > DIA) solta(path.join(DADOS, f)); } catch (e) { console.error('projetos', e.code); } }
  };
}
module.exports = { monta };
