// Conexiones permitidas. Toda llamada de red de la app pasa por aquí.
// Para una integración futura (cotizaciones, tipo de cambio, noticias, IA) hay que
// agregar su host AQUÍ y en la política de seguridad (connect-src) de index.html.
// Así nada se conecta a un servicio nuevo sin un cambio explícito y revisado.
export const ALLOWED_HOSTS = ['api.github.com'];
export function guardedFetch(url, opts) {
  const u = new URL(url, location.href);
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.includes(u.hostname)) return Promise.reject(new Error(`Conexión bloqueada: ${u.hostname} no está autorizado.`));
  return fetch(u.href, { credentials: 'omit', referrerPolicy: 'no-referrer', ...opts });
}
