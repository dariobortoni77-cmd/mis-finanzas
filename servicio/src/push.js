// Avisos web cifrados (RFC 8291) y firmados (RFC 8292) con la criptografía del propio motor. Sin dependencias.
export const CLARO = 700; // tamaño único de todos los avisos
const u8 = x => new Uint8Array(x), txt = s => new TextEncoder().encode(s), S = crypto.subtle;
export const b64u = b => btoa(String.fromCharCode(...u8(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const de64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const une = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };
const jwk = (pub, d) => ({ kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ...(d ? { d: typeof d === 'string' ? d : b64u(d) } : {}), ext: true });
async function hkdf(salt, ikm, info, n) { const k = await S.importKey('raw', ikm, 'HKDF', false, ['deriveBits']); return u8(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8)); }

export async function llavesNuevas() { const k = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); return { publica: b64u(await S.exportKey('raw', k.publicKey)), privada: (await S.exportKey('jwk', k.privateKey)).d }; }

// fijo = { publica, privada, sal } solo se usa para comprobar el ejemplo oficial; normalmente es aleatorio por aviso
// total: rellena hasta ese tamaño, para que todos los sobres midan igual
export async function cifra(sus, mensaje, fijo, total = 0) {
  const ua = de64u(sus.keys.p256dh), auth = de64u(sus.keys.auth); let as, priv;
  if (fijo) { as = de64u(fijo.publica); priv = await S.importKey('jwk', jwk(as, fijo.privada), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); }
  else { const k = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); as = u8(await S.exportKey('raw', k.publicKey)); priv = k.privateKey; }
  const sal = fijo ? de64u(fijo.sal) : crypto.getRandomValues(new Uint8Array(16)), suPub = await S.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const comun = u8(await S.deriveBits({ name: 'ECDH', public: suPub }, priv, 256)), ikm = await hkdf(auth, comun, une(txt('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(sal, ikm, txt('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, txt('Content-Encoding: nonce\0'), 12);
  const ct = u8(await S.encrypt({ name: 'AES-GCM', iv: nonce }, await S.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), (m => { const n = une(m, u8([2])); if (total && n.length > total + 1) throw new Error('mensaje demasiado largo'); return total ? une(n, u8(total + 1 - n.length)) : n; })(typeof mensaje === 'string' ? txt(mensaje) : mensaje)));
  return une(sal, u8([0, 0, 16, 0, 65]), as, ct); // tamaño de registro 4096
}
export async function firma(endpoint, llaves, contacto, ahora) {
  const h = b64u(txt('{"typ":"JWT","alg":"ES256"}')), c = b64u(txt(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: contacto })));
  const k = await S.importKey('jwk', jwk(de64u(llaves.publica), llaves.privada), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${h}.${c}.${b64u(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, txt(`${h}.${c}`)))}, k=${llaves.publica}`;
}

// Solo servicios de avisos conocidos: así nadie puede usar una suscripción falsa para hacer que el servidor llame a otro lado
const SERVICIOS = [/^[a-z0-9-]+\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/];
export function revisaSuscripcion(x) {
  const extra = Object.keys(x || {}).filter(k => !['endpoint', 'keys', 'expirationTime'].includes(k)); if (extra.length) return 'Campo no permitido';
  try { const u = new URL(x.endpoint); if (u.protocol !== 'https:' || u.port || u.username || !SERVICIOS.some(r => r.test(u.hostname)) || x.endpoint.length > 1000) return 'Servicio de avisos no permitido'; if (de64u(x.keys.p256dh).length !== 65 || de64u(x.keys.p256dh)[0] !== 4 || de64u(x.keys.auth).length !== 16) return 'Llaves no válidas'; } catch { return 'Suscripción no válida'; }
  return null;
}

export const llaveValida = sus => S.importKey('raw', de64u(sus.keys.p256dh), { name: 'ECDH', namedCurve: 'P-256' }, false, []).then(() => true, () => false); // ¿es un punto real de la curva?

// Formato declarativo: iOS 18.4 o posterior lo muestra aunque falle el código del dispositivo; en versiones anteriores lo lee avisos-sw.js
// propio: el dispositivo puede cambiarlo antes de mostrarlo (un pago ya registrado sin conexión). Si su código falla, sale tal cual
export const mensaje = ({ id, titulo, cuerpo, ruta, propio }) => JSON.stringify({ web_push: 8030, ...(propio ? { mutable: true } : {}), notification: { title: titulo, body: cuerpo, lang: 'es-MX', navigate: ruta, tag: id, silent: false } });

// → 'ok' | 'baja' (borrar suscripción) | 'luego' (reintentar) | 'clave' | 'rechazado'
export async function envia(sus, aviso, { llaves, contacto, ahora, fetch, vida = 6 * 3600 }) {
  const cuerpo = aviso.sellado ? de64u(aviso.sellado) : await cifra(sus, mensaje(aviso), null, CLARO); let r; const tema = b64u(await S.digest('SHA-256', txt(aviso.id))).slice(0, 24); // Apple ve tamaño y etiqueta: iguales para todos, sin describir el aviso
 
  try { r = await fetch(sus.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), body: cuerpo, headers: { Authorization: await firma(sus.endpoint, llaves, contacto, ahora), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/notification+json', TTL: String(vida), Urgency: aviso.urgente ? 'high' : 'normal', Topic: tema } }); } catch { return { res: 'luego' }; }
  await r.body?.cancel(); const s = r.status;
  if (s >= 200 && s < 300) return { res: 'ok' }; if (s === 404 || s === 410) return { res: 'baja' };
  if (s === 429 || s >= 500) return { res: 'luego', espera: (+r.headers.get('retry-after') || 0) * 1000 }; return { res: s === 401 || s === 403 ? 'clave' : 'rechazado', s };
}
