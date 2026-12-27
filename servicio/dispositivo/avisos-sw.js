// Lo carga sw.js. SIEMPRE muestra algo: iOS cancela la suscripción tras tres avisos recibidos sin mostrarse.
// Si registraste un pago sin conexión, el recordatorio viejo puede llegar: Norte dejó anotado aquí que ya cambió y se muestra otro texto.
const anulado = tag => new Promise(ok => { setTimeout(() => ok(false), 1500); try { const r = indexedDB.open('norte', 1); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = () => ok(false); r.onsuccess = () => { const d = r.result, q = d.transaction('a').objectStore('a').get('anulados'); q.onsuccess = () => { try { ok(JSON.parse(new TextDecoder().decode(q.result)).includes(tag)); } catch { ok(false); } d.close(); }; q.onerror = () => { ok(false); d.close(); }; }; } catch { ok(false); } });
self.addEventListener('push', e => {
  let n = {}; try { n = e.data?.json()?.notification || {}; } catch { /* mensaje ilegible: se muestra el texto genérico */ }
  const ruta = String(n.navigate || './'); e.waitUntil(anulado(n.tag).then(si => self.registration.showNotification(n.title || 'Norte', { body: si ? 'Un pago cambió y este recordatorio ya no aplica.' : n.body || 'Hay una novedad por revisar.', lang: 'es-MX', tag: n.tag || 'norte', icon: './icons/icon-192.png', data: { ruta } })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); let u; try { u = new URL(e.notification.data?.ruta || './', self.registration.scope); } catch { u = new URL(self.registration.scope); } if (!u.href.startsWith(self.registration.scope)) u = new URL(self.registration.scope); // nunca abre un sitio ajeno
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus().then(() => c.navigate?.(u.href)) : self.clients.openWindow(u.href); }));
});
