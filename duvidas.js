// Duvidas por movel (dono, 24/12/2026): a pessoa pergunta sobre um item, segue nos outros, e a resposta fica guardada aqui ate ela voltar, em qualquer aparelho.
// Cada duvida e um arquivo /dados/d-<codigo>, criptografado como as leituras; as fotos ficam em dx-<codigo> so ate a resposta chegar. Duas andam por vez e o resto espera na fila, dentro do limite de dolares do dia.
// Resposta paga nunca se perde: fica ate a pessoa dizer o que fez com ela, e mais 60 dias.
'use strict';
const fs = require('fs'), path = require('path'), { createHash, randomBytes, createCipheriv, createDecipheriv } = require('crypto');
const GUARDA = 60 * 864e5, MAX_D = 400, tx = (v, n) => String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, n);

function monta({ DADOS, grava, solta, leitor, projetos, cabeUs, soma, memoria, erro }) { // cabeUs(custo previsto, quantas duvidas andando): cabe no limite do dia
  const l = new Map(), arq = (id, g = 'd-') => path.join(DADOS, g + id); let chave = null, andando = 0;
  const poe = (id, x, g) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave, iv), t = Buffer.concat([c.update(JSON.stringify(x), 'utf8'), c.final()]); return grava(arq(id, g), Buffer.concat([iv, c.getAuthTag(), t])); };
  const abre = (id, g) => { const b = fs.readFileSync(arq(id, g)), d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); };
  const some = (id, g) => { try { solta(arq(id, g)); } catch (e) { if (e.code !== 'ENOENT') console.error('duvida', e.code); } }, guarda = (id, x) => { const e = poe(id, x); if (e) console.error('duvida', e); }; // sem disco, continua na memoria
  function entra(k) { // a chave so chega com o primeiro pedido: ai a fila que ficou parada volta a andar
    if (chave) return; chave = k;
    for (const f of fs.readdirSync(DADOS)) { const id = (/^d-([0-9a-f]{20})$/.exec(f) || [])[1]; if (!id) continue; try { const x = abre(id); if (x.vd && Date.now() - (x.vq || x.ini) > GUARDA) { some(id); some(id, 'dx-'); continue; } if (x.s === 'ia') { x.s = x.vez > 1 ? 'ok' : 'fila'; if (x.s === 'ok') { x.fim = Date.now(); x.r = { ok: false, motivo: 'sumiu' }; } } l.set(id, x); } catch (e) { console.error('duvida', e.code || e.name); } } // o servidor reiniciou no meio: tenta mais uma vez
    anda();
  }
  function anda() {
    while (andando < 2) { const p = [...l].filter(([, x]) => x.s === 'fila').sort((a, b) => a[1].ini - b[1].ini)[0]; if (!p) return; const [id, x] = p; if (!cabeUs(x.est || .2, andando)) { x.esp = 'dia'; return; } delete x.esp; roda(id, x); }
  }
  async function roda(id, x) {
    andando++; x.s = 'ia'; x.vez = (x.vez || 0) + 1; guarda(id, x); const t0 = Date.now(); let r, fotos = [];
    try {
      if (x.nf) fotos = abre(id, 'dx-').map(b => { const dados = Buffer.from(b, 'base64'); return { dados, tipo: tipoF(dados) }; }); let arqs = fotos;
      if (x.proj) { if (projetos.tem(x.proj.id)) arqs = [...fotos, ...projetos.folhas(x.proj.id, chave, x.proj.f)]; else x.semP = 1; }
      r = await leitor.leProjeto(arqs, () => {}, { ...x.so, folhas: x.proj && !x.semP ? x.proj.f ? 'parte' : 'tudo' : '' }, null, memoria(chave));
    } catch (e) { console.error('duvida', e.status || '', e.name); r = { ok: false, motivo: e.status === 401 || e.status === 403 ? 'chave' : e.status === 400 && /credit|spend/i.test(e.message) ? 'credito' : e.status === 400 || e.status === 413 ? 'arquivo' : 'fora' }; }
    x.r = r; x.fim = Date.now(); x.s = 'ok'; guarda(id, x); if (r.ok) { some(id, 'dx-'); if (!x.so.duv || r.um.leitura === 'errada') erro(id, { ini: x.ini, so: x.so, fotos: fotos.map(a => a.dados.toString('base64')), r }, chave); } soma(r.custo || 0, x.so.duv ? 'duvida' : 'releitura', r, x.fim - t0); andando--; anda();
  }
  const tipoF = b => b.subarray(0, 1024).includes('%PDF-') ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : 'image/webp';
  setInterval(() => { if (chave) anda(); }, 60000).unref();
  return {
    entra, anda, andando: () => andando, tem: id => l.has(id),
    poe(so, fotos, de, proj, est) { // -> { id, ja } ou { e: codigo do erro }
      const h = createHash('sha256').update(JSON.stringify([de.c, de.v, so.movel, so.diz, !!so.duv, proj])); for (const f of fotos) h.update(f); const m = h.digest('hex').slice(0, 24);
      const igual = [...l].find(([, x]) => x.h === m && !(x.r && !x.r.ok)); if (igual) return { id: igual[0], ja: 1 }; // mesma pergunta sobre a mesma versao do movel: a resposta ja foi paga
      const junta = so.duv && !fotos.length && [...l].find(([, x]) => x.s === 'fila' && x.so.duv && !x.nf && x.de.c === de.c && x.de.v === de.v && JSON.stringify(x.proj) === JSON.stringify(proj) && x.so.diz.length + so.diz.length < 1800); if (junta) { const x = junta[1]; x.so.diz += '\n' + so.diz; x.q.push(so.diz); x.de.ds = [...new Set([...x.de.ds, ...de.ds])]; x.h = ''; guarda(junta[0], x); return { id: junta[0], junto: 1 }; } // ainda na fila: uma ida so responde as duas
      if ([...l.values()].filter(x => !x.vd).length >= MAX_D) return { e: 507 }; const id = randomBytes(10).toString('hex'), x = { ini: Date.now(), fim: 0, s: 'fila', de, q: [so.diz], so, h: m, nf: fotos.length, proj, est, r: null }; if (fotos.length && poe(id, fotos, 'dx-')) return { e: 507 }; if (poe(id, x)) { some(id, 'dx-'); return { e: 507 }; } l.set(id, x); anda(); return { id };
    },
    lista: () => [...l].sort((a, b) => b[1].ini - a[1].ini).map(([id, x]) => ({ id, ini: x.ini, fim: x.fim, s: x.s, esp: x.esp, de: x.de, q: x.q, duv: x.so.duv, nf: x.nf, semP: x.semP, custo: x.r && x.r.custo, vd: x.vd, r: x.r && (x.r.ok ? { ok: true, leitura: x.r.um.leitura, mudou: x.r.um.mudou, resposta: x.r.um.resposta, perguntas: x.r.um.perguntas } : { ok: false, motivo: x.r.motivo }) })),
    ve: id => { const x = l.get(id); return x.s === 'ok' ? x.r : { lendo: Math.round((Date.now() - x.ini) / 1000), s: x.s, esp: x.esp, folhas: 1, moveis: 0 }; },
    diz(id, v) { const x = l.get(id); if (v === 'denovo') { if (x.s !== 'ok' || x.r.ok) return 409; Object.assign(x, { s: 'fila', r: null, fim: 0, vez: 0 }); guarda(id, x); anda(); return 204; } if (x.s !== 'ok') return 409; if (v === 'desfez') delete x.vd; else x.vd = v; x.vq = Date.now(); guarda(id, x); return 204; },
    apaga(id) { const x = l.get(id); if (x.s === 'ia') return 409; l.delete(id); some(id); some(id, 'dx-'); return 204; },
    limpa() { for (const [id, x] of l) if (x.vd && Date.now() - (x.vq || x.ini) > GUARDA) { l.delete(id); some(id); some(id, 'dx-'); } }
  };
}
module.exports = { monta, tx };
