// Web Push (RFC 8291 + VAPID RFC 8292) solo con WebCrypto. El texto es siempre genérico.
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const de64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const txt = s => new TextEncoder().encode(s);
const une = (...p) => { const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { r.set(x, i); i += x.length; } return r; };
const hkdf = async (sal, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits(
  { name: 'HKDF', hash: 'SHA-256', salt: sal, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));

export async function cifra(sus, mensaje) {
  const ua = de64(sus.keys.p256dh), auth = de64(sus.keys.auth);
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const pub = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secreto = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, par.privateKey, 256));
  const ikm = await hkdf(auth, secreto, une(txt('WebPush: info\0'), ua, as), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, txt('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(sal, ikm, txt('Content-Encoding: nonce\0'), 12);
  const llave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, une(txt(mensaje), new Uint8Array([2]))));
  return une(sal, new Uint8Array([0, 0, 16, 0, 65]), as, ct);
}

export async function vapid(endpoint, jwk, contacto) {
  const cab = b64(txt('{"typ":"JWT","alg":"ES256"}'));
  const cue = b64(txt(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: contacto })));
  const k = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const f = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, txt(`${cab}.${cue}`));
  return `vapid t=${cab}.${cue}.${b64(f)}, k=${b64(une(new Uint8Array([4]), de64(jwk.x), de64(jwk.y)))}`;
}

export async function avisa(sus, jwk, contacto, mensaje) {
  return fetch(sus.endpoint, { method: 'POST', body: await cifra(sus, mensaje),
    headers: { TTL: '43200', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: await vapid(sus.endpoint, jwk, contacto) } });
}
