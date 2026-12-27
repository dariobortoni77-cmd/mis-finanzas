// Permiso y suscripción. Llamar solo desde un botón: iOS exige un toque y no vuelve a preguntar si se rechaza.
const de64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export function puedeAvisar(w = globalThis) {
  const inst = w.navigator?.standalone === true || w.matchMedia?.('(display-mode: standalone)').matches, ios = /iPhone|iPad/.test(w.navigator?.userAgent || '');
  if (ios && !inst) return { ok: false, why: 'Primero agrega Norte a tu pantalla de inicio y ábrela desde ahí.' }; if (!('PushManager' in w) || !('Notification' in w)) return { ok: false, why: 'Este dispositivo no admite avisos. En iPhone se necesita iOS 16.4 o posterior.' };
  if (w.Notification.permission === 'denied') return { ok: false, why: 'Los avisos están apagados en Ajustes > Notificaciones.' }; return { ok: true };
}
export async function activa({ llave, manda, w = globalThis }) { // llave: pública del servidor; manda(json) la entrega al servicio
  const p = puedeAvisar(w); if (!p.ok) return p; if (await w.Notification.requestPermission() !== 'granted') return { ok: false, why: 'No diste permiso para avisos.' };
  const reg = await w.navigator.serviceWorker.ready, k = de64u(llave); let s = await reg.pushManager.getSubscription(); const misma = s?.options?.applicationServerKey && [...new Uint8Array(s.options.applicationServerKey)].join() === [...k].join();
  if (s && !misma) { await s.unsubscribe(); s = null; } s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); const j = s.toJSON ? s.toJSON() : s; await manda({ endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } }); return { ok: true };
}
// Al abrir la app: iOS puede retirar la suscripción sin avisar. Si había permiso y ya no hay suscripción, se renueva sola.
export async function olvida(w = globalThis) { const s = await (await w.navigator.serviceWorker.ready).pushManager.getSubscription(); return s ? s.unsubscribe() : true; }
export async function renueva(x) { const w = x.w || globalThis; return w.Notification?.permission === 'granted' ? activa(x) : { ok: false }; }
