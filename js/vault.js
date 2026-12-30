// Cifrado local y de respaldos con Web Crypto (estándar del navegador, sin dependencias).
//
// Esquema:
//  - Una llave maestra aleatoria de 256 bits (DEK) cifra los datos con AES-GCM.
//  - La DEK se guarda "envuelta" (cifrada) por cada método de desbloqueo:
//      pass: llave derivada de tu contraseña con PBKDF2-SHA256 (600,000 iteraciones)
//      pin:  igual, con un PIN (más débil; opcional)
//      prf:  secreto que entrega una passkey con Face ID (extensión WebAuthn PRF), vía HKDF
//  - Cambiar o agregar un método solo vuelve a envolver la DEK: los datos no se re-cifran.
const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
export const ITER = 600000;
export const b64 = bytes => { let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0));
export const rand = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

async function aesKey(raw, usages = ['encrypt', 'decrypt']) { return subtle().importKey('raw', raw, 'AES-GCM', false, usages); }
async function pbkdf2(secret, salt, iter = ITER) {
  const base = await subtle().importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 256));
}
async function hkdf(secretBytes, info) {
  const base = await subtle().importKey('raw', secretBytes, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, 256));
}
async function seal(keyRaw, bytes, aad = '') {
  const iv = rand(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, await aesKey(keyRaw), bytes);
  return { iv: b64(iv), ct: b64(ct) };
}
async function open(keyRaw, box, aad = '') {
  return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: enc.encode(aad) }, await aesKey(keyRaw), unb64(box.ct)));
}

// Para archivos grandes (fotos): bytes en vez de texto. Los primeros 12 son el vector; "name" se autentica igual
export async function cifraBytes(keyRaw, bytes, name) { const iv = rand(12), ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, await aesKey(keyRaw), bytes)), o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return o; }
export async function abreBytes(keyRaw, bytes, name) { return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: enc.encode(name) }, await aesKey(keyRaw), bytes.subarray(12))); }
export const llaveDe = (password, salt, iter = ITER) => pbkdf2(password, salt, iter), VUELTAS = ITER;

// ---------- Bóveda local ----------
export class BadSecret extends Error { constructor(m = 'Contraseña incorrecta.') { super(m); this.code = 'bad'; } }

export async function createVault(password) {
  const dek = rand(32);
  const vault = { v: 1, created: Date.now(), lockAfter: 1, wraps: [] };
  await addPasswordWrap(vault, dek, password, 'pass');
  return { vault, dek };
}
export async function addPasswordWrap(vault, dek, secret, type = 'pass') {
  const salt = rand(16), kek = await pbkdf2(secret, salt);
  const box = await seal(kek, dek, 'dek');
  vault.wraps = vault.wraps.filter(w => w.type !== type);
  vault.wraps.push({ type, salt: b64(salt), iter: ITER, ...box, at: Date.now() });
}
export async function unlockWithSecret(vault, secret, type = 'pass') {
  const w = vault.wraps.find(x => x.type === type);
  if (!w) throw new BadSecret('Ese método no está configurado.');
  try { return await open(await pbkdf2(secret, unb64(w.salt), w.iter), w, 'dek'); }
  catch (e) { throw new BadSecret(type === 'pin' ? 'PIN incorrecto.' : 'Contraseña incorrecta.'); }
}
// Face ID: el secreto PRF (32 bytes) solo lo entrega la passkey tras verificarte
export async function addPrfWrap(vault, dek, prfSecret, credId, prfSalt) {
  const box = await seal(await hkdf(prfSecret, 'mis-finanzas/prf'), dek, 'dek');
  vault.wraps = vault.wraps.filter(w => w.type !== 'prf');
  vault.wraps.push({ type: 'prf', credId, prfSalt, ...box, at: Date.now() });
}
export async function unlockWithPrf(vault, prfSecret) {
  const w = vault.wraps.find(x => x.type === 'prf');
  try { return await open(await hkdf(prfSecret, 'mis-finanzas/prf'), w, 'dek'); }
  catch (e) { throw new BadSecret('No se pudo desbloquear con Face ID.'); }
}
export const removeWrap = (vault, type) => { vault.wraps = vault.wraps.filter(w => w.type !== type); };
export const hasWrap = (vault, type) => !!vault?.wraps?.some(w => w.type === type);

// Datos cifrados con la DEK; "name" se autentica para que no se puedan intercambiar blobs
// comprime: ocupa casi siete veces menos en el teléfono. APAGADO: una versión anterior no puede abrir lo comprimido. Esta abre los dos.
export const opciones = { comprime: false };
const pasa = async (b, f) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(f)).arrayBuffer());
export async function encryptJSON(dek, obj, name, { z = opciones.comprime } = {}) {
  const t = enc.encode(typeof obj === 'string' ? obj : JSON.stringify(obj)); if (!z || typeof CompressionStream === 'undefined') return seal(dek, t, name);
  return { ...(await seal(dek, await pasa(t, new CompressionStream('gzip')), name + ':gzip')), z: 'gzip' };
}
export async function decryptJSON(dek, box, name) { return JSON.parse(dec.decode(box.z === 'gzip' ? await pasa(await open(dek, box, name + ':gzip'), new DecompressionStream('gzip')) : await open(dek, box, name))); }

// ---------- Respaldos cifrados ----------
export const BACKUP_FORMAT = 'mis-finanzas-respaldo';
const CHECK = 'mis-finanzas:ok';
export async function makeBackup(state, password) {
  const texto = JSON.stringify({ state }), salt = rand(16), key = await pbkdf2(password, salt); // se copia antes de esperar: una sincronización puede cambiar el estado mientras tanto
  const body = await seal(key, enc.encode(texto), 'backup');
  const chk = await seal(key, enc.encode(CHECK), 'check');
  return JSON.stringify({ format: BACKUP_FORMAT, v: 2, created: new Date().toISOString(), kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: ITER, salt: b64(salt) }, chk, ...body });
}
export class BackupError extends Error { constructor(code, m) { super(m); this.code = code; } }
export const validState = d => !!d && typeof d === 'object' && Array.isArray(d.tx) && Array.isArray(d.accounts) && d.tx.every(t => t && typeof t.id === 'string' && typeof t.kind === 'string');
// Devuelve { kind: 'encrypted' | 'legacy' } sin descifrar, o lanza 'corrupt'
export function inspectBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new BackupError('corrupt', 'El archivo está dañado o no es un respaldo.'); }
  if (d && d.format === BACKUP_FORMAT) {
    if (!d.kdf?.salt || !d.iv || !d.ct || !d.chk) throw new BackupError('corrupt', 'El respaldo está incompleto o dañado.');
    return { kind: 'encrypted', data: d };
  }
  if (validState(d)) return { kind: 'legacy', data: d };
  throw new BackupError('corrupt', 'Ese archivo no es un respaldo válido.');
}
// Descifra y valida. Nunca toca los datos actuales: quien llama decide si reemplazar.
export async function readBackup(text, password) {
  const info = inspectBackup(text);
  if (info.kind === 'legacy') return info.data;
  const d = info.data;
  const key = await pbkdf2(password, unb64(d.kdf.salt), d.kdf.iter || ITER);
  try { await open(key, d.chk, 'check'); } catch (e) { throw new BackupError('pass', 'Contraseña incorrecta.'); }
  let out;
  try { out = JSON.parse(dec.decode(await open(key, d, 'backup'))); } catch (e) { throw new BackupError('corrupt', 'La contraseña es correcta, pero el archivo está dañado.'); }
  if (!validState(out?.state)) throw new BackupError('corrupt', 'El respaldo no contiene datos válidos.');
  return out.state;
}
