// Fotos de comprobantes. Se guardan cifradas con la llave de tu bóveda y solo en este dispositivo: no se sincronizan ni van en el respaldo normal. Tienen el suyo (fotos-respaldo.js).
import * as V from './vault.js';
const LADO = 1600;
const abre = () => new Promise((ok, mal) => { const q = indexedDB.open(opciones.db, 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
const con = async (modo, f) => { const db = await abre(); try { return await new Promise((ok, mal) => { const t = db.transaction('f', modo), q = f(t.objectStore('f')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { db.close(); } };
export async function reduce(file) {
  const url = URL.createObjectURL(file); try { const im = new Image(); await new Promise((ok, mal) => { im.onload = ok; im.onerror = () => mal(new Error('imagen')); im.src = url; });
    const k = Math.min(1, LADO / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .72)); if (!b) throw new Error('imagen'); return new Uint8Array(await b.arrayBuffer()); } finally { URL.revokeObjectURL(url); }
}
// binario: 44% menos espacio. APAGADO: una versión anterior no puede abrir esas fotos. Esta ya lee las dos formas
export const opciones = { binario: false, db: 'mf-fotos-v1' };
export async function pon(dek, id, bytes) { const caja = opciones.binario ? { v: 2, b: await V.cifraBytes(dek, bytes, 'foto:' + id) } : await V.encryptJSON(dek, { d: V.b64(bytes) }, 'foto:' + id); await con('readwrite', o => o.put(caja, id)); }
export async function guarda(dek, file, id) { await pon(dek, id, await reduce(file)); return id; }
// null: está en otro dispositivo
export async function bytes(dek, id) { const c = await con('readonly', o => o.get(id)); return !c ? null : c.v === 2 ? V.abreBytes(dek, c.b, 'foto:' + id) : V.unb64((await V.decryptJSON(dek, c, 'foto:' + id)).d); }
export async function lee(dek, id) { const b = await bytes(dek, id); return b && new Blob([b], { type: 'image/jpeg' }); }
export const ids = () => con('readonly', o => o.getAllKeys());
export const borra = id => con('readwrite', o => o.delete(id));
export const borraTodo = () => { try { localStorage.removeItem('mf-fotos-copia'); } catch (e) { /* sin almacenamiento */ } return con('readwrite', o => o.clear()); };
