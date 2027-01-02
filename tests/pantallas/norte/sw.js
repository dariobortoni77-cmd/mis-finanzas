// Copia de la prueba para usarla sin internet. Su alcance es solo esta carpeta: no toca el trabajador de la app ni sus copias
const COPIA = 'norte-prueba-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('norte-prueba-') && k !== COPIA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (Array.isArray(e.data?.guarda)) e.waitUntil(caches.open(COPIA).then(c => Promise.all(e.data.guarda.filter(u => new URL(u).origin === location.origin).map(u => c.add(u).catch(() => null)))).then(() => e.ports[0]?.postMessage('listo'))); });
self.addEventListener('fetch', e => { const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return; e.respondWith(fetch(q).then(r => { if (r.ok) { const k = r.clone(); caches.open(COPIA).then(c => c.put(q, k)); } return r; }).catch(() => caches.match(q, { ignoreSearch: true }).then(r => r || (q.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).href) : Response.error())))); });
