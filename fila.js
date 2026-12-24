// Fila "Mandar para o Claude do computador" (pedido do dono, 24/12/2026).
// A pessoa conta o erro no site, com foto se quiser. O computador do dono olha a fila, corrige, testa e responde. Publicar so com o ok dele, no computador.
// Cada pedido e um arquivo /dados/f-<codigo>, criptografado com a senha do cofre. Terminou: saem as fotos e o que foi junto, fica so a conversa, por 60 dias.
// O computador entra por /pc com uma chave que nasce de duas variaveis do servidor (COFRE_ABERTO e SENHA_HASH). O navegador nunca recebe a segunda, entao quem so abre a pagina nao responde pelo computador.
'use strict';
const fs = require('fs'), path = require('path'), { createHash, randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } = require('crypto');
const sha = t => createHash('sha256').update(t), LIDA = 60 * 864e5, PRESO = 3 * 3600e3, MAX = 40e6, ABERTOS = 40, DEPOIS = ['publicado', 'nao'];
const chavePC = env => sha('fila do computador|' + env.COFRE_ABERTO + '|' + env.SENHA_HASH).digest('hex');

function monta({ DADOS, grava, solta, fim, recebe, passou, ipDe, dono }) { // dono(req): entrou com a senha e tem o segredo do cofre
  const chave = sha('leitura|' + sha('cofre grava|' + process.env.COFRE_ABERTO).digest('hex')).digest(), pc = Buffer.from(chavePC(process.env)), json = { 'Content-Type': 'application/json' }, l = new Map(); let viu = 0;
  const arq = id => path.join(DADOS, 'f-' + id), abre = id => { const b = fs.readFileSync(arq(id)), d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); };
  const resumo = x => ({ ini: x.ini, mod: x.mod, s: x.s, diz: x.diz, onde: x.onde, conv: x.conv, fotos: x.fotos.length, junto: !!x.junto, de: x.de, r: x.r, vd: x.vd }); // de: duvida sobre um movel. r: a resposta do computador para ela. vd: o que a pessoa fez com a resposta
  const guarda = (id, x) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave, iv), t = Buffer.concat([c.update(JSON.stringify(x), 'utf8'), c.final()]), e = grava(arq(id), Buffer.concat([iv, c.getAuthTag(), t])); if (!e) l.set(id, resumo(x)); return e; };
  for (const f of fs.readdirSync(DADOS)) if (/^f-[0-9a-f]{20}$/.test(f)) try { l.set(f.slice(2), resumo(abre(f.slice(2)))); } catch (e) { console.error('fila', e.code || e.name); }
  const limpa = () => { for (const [id, x] of l) if ((DEPOIS.includes(x.s) || x.vd) && Date.now() - x.mod > LIDA) { try { solta(arq(id)); l.delete(id); } catch (e) { console.error('fila', e.code); } } }; limpa(); setInterval(limpa, 6 * 3600e3).unref();
  const lista = () => [...l].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.ini - a.ini), tx = (v, n) => typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, n) : '';
  const manda = res => fim(res, 200, JSON.stringify({ viu, l: lista() }), json), corpoJ = c => { try { const d = JSON.parse(c.toString('utf8')); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; } catch { return null; } };
  const muda = (id, f) => { const x = abre(id); f(x); x.mod = Date.now(); x.conv = x.conv.slice(-40); if (DEPOIS.includes(x.s) || x.s === 'respondida') { x.fotos = []; x.junto = ''; } return guarda(id, x); };

  function site(req, res, id) {
    if (!dono(req)) return fim(res, passou('o ' + ipDe(req)) ? 429 : 403);
    if (req.method === 'GET') return id ? fim(res, 405) : manda(res);
    if (id && !l.has(id)) return fim(res, 404);
    if (req.method === 'DELETE' && id) { if (l.get(id).s === 'corrigindo' && Date.now() - l.get(id).mod < PRESO) return fim(res, 409); try { solta(arq(id)); l.delete(id); return manda(res); } catch (e) { console.error('fila', e.code); return fim(res, 500); } }
    if (req.method !== 'POST') return fim(res, 405); if (passou('f ' + ipDe(req), 40)) return fim(res, 429);
    recebe(req, res, corpo => {
      const d = corpoJ(corpo); if (!d) return fim(res, 400);
      if (id && d.vd) { const x = l.get(id); if (!['certo', 'errado', 'deixou', 'lida', 'desfez'].includes(d.vd)) return fim(res, 400); if (!x) return fim(res, 404); if (!x.de || ['recebido', 'corrigindo', 'duvida'].includes(x.s)) return fim(res, 409); try { const e = muda(id, x => { if (d.vd === 'desfez') delete x.vd; else x.vd = d.vd; }); return e ? fim(res, e) : manda(res); } catch (e) { console.error('fila', e.code || e.name); return fim(res, 500); } }
      const diz = tx(d.diz, 4000); if (diz.length < 5) return fim(res, 422);
      try {
        if (id) { if (!l.has(id)) return fim(res, 404); if (l.get(id).s === 'corrigindo') return fim(res, 409); const e = muda(id, x => { x.conv.push({ q: Date.now(), de: 'dono', t: diz }); x.s = 'recebido'; delete x.r; delete x.vd; }); return e ? fim(res, e) : manda(res); } // resposta a uma duvida, ou "ainda nao ficou certo"
        const fotos = Array.isArray(d.fotos) ? d.fotos : []; if (fotos.length > 6 || fotos.some(f => typeof f !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(f))) return fim(res, 415); if (lista().filter(x => !DEPOIS.includes(x.s) && !x.vd).length >= ABERTOS) return fim(res, 507);
        const q = d.de && typeof d.de === 'object' && /^[\w-]{4,40}$/.test(d.de.c) ? { o: tx(d.de.o, 60), c: d.de.c, v: tx(d.de.v, 60), n: tx(d.de.n, 90), ds: (Array.isArray(d.de.ds) ? d.de.ds : []).filter(i => /^[\w-]{1,40}$/.test(i)).slice(0, 40) } : undefined;
        const t = Date.now(), e = guarda(randomBytes(10).toString('hex'), { ini: t, mod: t, s: 'recebido', diz, onde: tx(d.onde, 600), junto: tx(d.junto, 12e6), fotos, de: q, conv: [] }); if (!e) console.log('fila: pedido novo'); return e ? fim(res, e) : manda(res);
      } catch (e) { console.error('fila', e.code || e.name); fim(res, 500); }
    }, id ? 20000 : MAX);
  }

  function computador(req, res, id) {
    const k = Buffer.from(String(req.headers['x-pc'] || '')); if (k.length !== pc.length || !timingSafeEqual(k, pc)) return fim(res, passou('pc ' + ipDe(req), 30) ? 429 : 403);
    if (req.method === 'GET' && !id) { viu = Date.now(); return manda(res); } if (!id || !l.has(id)) return fim(res, 404);
    if (req.method === 'GET') try { return fim(res, 200, JSON.stringify(abre(id)), json); } catch (e) { console.error('fila', e.code || e.name); return fim(res, 500); }
    if (req.method !== 'POST') return fim(res, 405);
    recebe(req, res, corpo => {
      const d = corpoJ(corpo), diz = d ? tx(d.diz, 3000) : '';
      if (d && d.s === 'respondida') { // resposta de uma duvida sobre um movel: so texto, ou texto e o movel corrigido. Nao espera o conserto que estiver andando, e nada muda no site sem a pessoa aceitar
        const x = l.get(id), mv = d.movel, lt = (v, n, k) => (Array.isArray(v) ? v : []).slice(0, n).map(t => tx(t, k)).filter(Boolean); if (!diz || mv && (typeof mv !== 'object' || Array.isArray(mv) || JSON.stringify(mv).length > 2e4)) return fim(res, 400); if (!x) return fim(res, 404); viu = Date.now(); if (!x.de || !['recebido', 'corrigindo'].includes(x.s) || d.viu && d.viu !== x.mod) return fim(res, 409);
        try { const e = muda(id, x => { x.s = 'respondida'; x.conv.push({ q: Date.now(), de: 'claude', t: diz }); x.r = { resposta: diz, leitura: mv ? 'errada' : 'certa', mudou: lt(d.mudou, 20, 300), movel: mv || undefined, perguntas: (Array.isArray(d.perguntas) ? d.perguntas : []).slice(0, 3).map(p => ({ texto: tx(p && p.texto, 200), opcoes: lt(p && p.opcoes, 4, 80) })).filter(p => p.texto && p.opcoes.length > 1) }; }); return e ? fim(res, e) : fim(res, 204); } catch (e) { console.error('fila', e.code || e.name); return fim(res, 500); }
      }
      if (!d || !['corrigindo', 'duvida', 'pronto', 'publicado', 'nao'].includes(d.s) || d.s !== 'corrigindo' && !diz) return fim(res, 400); if (!l.has(id)) return fim(res, 404);
      const agora = l.get(id), parado = x => x.s === 'corrigindo' && Date.now() - x.mod >= PRESO; viu = Date.now();
      if (d.s === 'corrigindo' && ([...l.values()].some(x => x.s === 'corrigindo' && !parado(x)) || agora.s !== 'recebido' && !parado(agora))) return fim(res, 409); // um conserto por vez, e ninguem pega o que ja foi pego
      if (d.s === 'publicado' ? agora.s !== 'pronto' : d.s !== 'corrigindo' && agora.s !== 'corrigindo') return fim(res, 409); // a pessoa escreveu mais alguma coisa: nao passa por cima
      try { const e = muda(id, x => { x.s = d.s; if (diz) x.conv.push({ q: Date.now(), de: 'claude', t: diz }); }); return e ? fim(res, e) : fim(res, 204); } catch (e) { console.error('fila', e.code || e.name); fim(res, 500); }
    }, 80000);
  }
  return { site, computador };
}
module.exports = { monta, chavePC };
