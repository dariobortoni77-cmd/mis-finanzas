// Fotos de comprobantes. Se guardan cifradas con la llave de tu bóveda y solo en este dispositivo: no se sincronizan ni van en el respaldo.
import * as V from './vault.js';
const DB = 'mf-fotos-v1', LADO = 1600;
const abre = () => new Promise((ok, mal) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
const con = async (modo, f) => { const db = await abre(); try { return await new Promise((ok, mal) => { const t = db.transaction('f', modo), q = f(t.objectStore('f')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { db.close(); } };
export async function reduce(file) {
  const url = URL.createObjectURL(file); try { const im = new Image(); await new Promise((ok, mal) => { im.onload = ok; im.onerror = () => mal(new Error('imagen')); im.src = url; });
    const k = Math.min(1, LADO / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .72)); if (!b) throw new Error('imagen'); return new Uint8Array(await b.arrayBuffer()); } finally { URL.revokeObjectURL(url); }
}
export async function guarda(dek, file, id) { const caja = await V.encryptJSON(dek, { d: V.b64(await reduce(file)) }, 'foto:' + id); await con('readwrite', o => o.put(caja, id)); return id; }
// null: está en otro dispositivo
export async function lee(dek, id) { const caja = await con('readonly', o => o.get(id)); if (!caja) return null; const x = await V.decryptJSON(dek, caja, 'foto:' + id); return new Blob([V.unb64(x.d)], { type: 'image/jpeg' }); }
export const borra = id => con('readwrite', o => o.delete(id));
export const borraTodo = () => con('readwrite', o => o.clear());
