// Se agregaría a sw.js. SIEMPRE muestra algo: iOS cancela la suscripción tras tres avisos recibidos sin mostrarse.
self.addEventListener('push', e => {
  let n = {}; try { n = e.data?.json()?.notification || {}; } catch { /* mensaje ilegible: se muestra el texto genérico */ }
  const ruta = String(n.navigate || './'); e.waitUntil(self.registration.showNotification(n.title || 'Norte', { body: n.body || 'Hay una novedad por revisar.', lang: 'es-MX', tag: n.tag || 'norte', icon: './icons/icon-192.png', data: { ruta } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); let u; try { u = new URL(e.notification.data?.ruta || './', self.registration.scope); } catch { u = new URL(self.registration.scope); } if (!u.href.startsWith(self.registration.scope)) u = new URL(self.registration.scope); // nunca abre un sitio ajeno
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus().then(() => c.navigate?.(u.href)) : self.clients.openWindow(u.href); }));
});
