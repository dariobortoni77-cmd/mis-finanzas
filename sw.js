// Funciona sin internet: guarda una copia de la app y la usa cuando no hay conexión.
const CACHE = 'mf-v21-norte27';
const FILES = ['./', './index.html', './css/app.css', './js/app.js', './js/ocultar.js', './js/core.js', './js/campos.js', './js/choques.js', './js/cierre-datos.js', './js/confianza.js', './js/situacion/cortes.js', './js/impacto.js', './js/detector.js', './js/preferencias.js', './js/fijos.js', './js/parser.js', './js/insights.js', './js/rendimientos.js', './js/optimizador.js', './js/patrimonio-ui.js', './js/capas.js', './js/riesgo.js', './js/decisiones.js', './js/diario.js', './js/decisiones-ui.js', './js/reparto.js', './js/tiempo.js', './js/camino.js', './js/pasivos.js', './js/motor.js', './js/distribucion.js', './js/obligaciones.js', './js/liquidez.js', './js/estrategia.js', './js/simuladores.js', './js/ingresos.js', './js/acelera.js', './js/categorias.js', './js/registro.js', './js/registro-ui.js', './js/pendientes.js', './js/parecidos.js', './js/captura.js', './js/estado-cuenta.js', './js/captura-entrega.js', './js/comprobantes.js', './js/paso.js', './js/avisos.js', './js/dobles.js', './js/unir-tx.js', './js/avisos-ui.js', './js/conservado.js', './js/cierre.js', './js/crecimiento-ui.js', './js/tolerancia.js', './js/guia-ui.js', './js/tarjetas.js', './js/cuentas.js', './js/dinero.js', './js/catalogo.js', './js/productos-ui.js', './data/tarjetas-banxico.json', './js/sync.js', './js/inbox.js', './js/importer.js', './js/vault.js', './js/net.js', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './js/fotos-respaldo.js', './js/fotos-respaldo-ui.js', './js/compacto.js', './js/precios-escritos.js', './js/motores/registro.js'];
// Abrir Norte pedía a internet permiso para cada archivo, uno por uno. Ahora pregunta una sola vez si esta sigue siendo la versión publicada:
// si lo es, o no hay conexión, usa lo guardado; si no lo es, baja todo de la red como siempre, y la versión nueva entra en esa misma apertura.
// El primer día de cada versión sigue revisando todo, por si algún archivo se guardó a medio publicar. Al publicar SIEMPRE cambia CACHE
const DIA = 864e5, DESDE = './desde-cuando', ESPERA = 3000; let dicho = null, cuando = 0;
async function vigente() {
  const c = await caches.open(CACHE), d = await c.match(DESDE), at = d ? +await d.text() : 0; if (!at) { await c.put(DESDE, new Response(String(Date.now()))); return false; } if (Date.now() - at < DIA) return false;
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ESPERA);
  try { const r = await fetch('./sw.js', { cache: 'no-cache', signal: stop.signal }); return !r.ok || (await r.text()).includes(`'${CACHE}'`); } catch (e) { return true; } finally { clearTimeout(t); }
}
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => caches.open(CACHE)).then(c => c.put(DESDE, new Response(String(Date.now()))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
const deRed = q => fetch(q.url, { cache: 'no-cache' }).then(r => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then(c => c.put(q, copy)); return r; });
const guardado = q => caches.open(CACHE).then(c => c.match(q, { ignoreSearch: true }));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  if (q.mode === 'navigate' || !dicho || Date.now() - cuando > 6e4) { cuando = Date.now(); dicho = vigente().catch(() => false); }
  e.respondWith(dicho.then(si => (si ? guardado(q).then(r => r || deRed(q)) : deRed(q))).catch(() => guardado(q).then(r => r || caches.match('./index.html'))));
});
