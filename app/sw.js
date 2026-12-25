// Guarda a pagina neste aparelho para o QR abrir na obra sem internet (25/12/2026).
// Com internet vale sempre a pagina nova: a guardada so entra quando a rede falha ou demora mais de 4 segundos. Os moveis passam aqui criptografados, como vem do servidor.
const PAG = 'pagina-v1', MOV = 'moveis-v1', LIMITE = 80;
self.addEventListener('install', e => { e.waitUntil(caches.open(PAG).then(c => c.addAll(['./', 'logos/mobcortes_branco.svg', 'logos/mobcortes.svg'])).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== PAG && k !== MOV).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function guarda(nome, chave, r) {
  if (!r.ok) return; const c = await caches.open(nome); await c.put(chave, r);
  if (nome === MOV) { const l = await c.keys(); for (const k of l.slice(0, Math.max(0, l.length - LIMITE))) await c.delete(k); }
}
async function rede(e, nome, chave, pressa) {
  const vai = fetch(e.request).then(r => { e.waitUntil(guarda(nome, chave, r.clone()).catch(() => {})); return r; }), tem = () => caches.open(nome).then(c => c.match(chave));
  vai.catch(() => {});
  try { const r = await (pressa ? Promise.race([vai, new Promise((_, nao) => setTimeout(() => nao(new Error('demora')), 4000))]) : vai); if (r.status < 500) return r; return await tem() || r; }
  catch { return await tem() || vai; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const raiz = new URL('./', self.registration.scope).pathname;
  if (u.pathname === raiz) e.respondWith(rede(e, PAG, raiz, true));
  else if (/\/m\/[0-9a-f]{20}$/.test(u.pathname)) e.respondWith(rede(e, MOV, u.pathname, true));
  else if (/\/logos\/[\w.-]+$/.test(u.pathname)) e.respondWith(rede(e, PAG, u.pathname, true));
}); // o resto (senha, orcamentos, conferencia) nunca passa por aqui
