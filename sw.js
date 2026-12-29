// Funciona sin internet: primero intenta la red (para recibir actualizaciones)
// y si no hay conexión usa la copia guardada.
const CACHE = 'mf-v16-crece';
const FILES = ['./', './index.html', './css/app.css', './js/app.js', './js/core.js', './js/cierre-datos.js', './js/cierre.js', './js/conservado.js', './js/paso.js', './js/uso.js', './js/confianza.js', './js/impacto.js', './js/detector.js', './js/preferencias.js', './js/conciliacion.js', './js/estado-cuenta.js', './js/lector-pdf.js', './js/fijos.js', './js/parser.js', './js/insights.js', './js/rendimientos.js', './js/optimizador.js', './js/patrimonio-ui.js', './js/capas.js', './js/riesgo.js', './js/decisiones.js', './js/diario.js', './js/decisiones-ui.js', './js/reparto.js', './js/tiempo.js', './js/camino.js', './js/pasivos.js', './js/motor.js', './js/distribucion.js', './js/estrategia.js', './js/simuladores.js', './js/ingresos.js', './js/crecimiento-ui.js', './js/tolerancia.js', './js/guia-ui.js', './js/tarjetas.js', './js/cuentas.js', './js/dinero.js', './js/catalogo.js', './js/productos-ui.js', './data/tarjetas-banxico.json', './js/sync.js', './js/inbox.js', './js/importer.js', './js/vault.js', './js/net.js', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
