// Dónde vive en el aparato el archivo de precios del recolector (base/archivo.js): IndexedDB, cifrado con la llave de tu bóveda. No se sincroniza ni va en el respaldo normal.
// Cada registro se cifra junto con su nombre: uno no se puede hacer pasar por otro. Todavía no lo usa ninguna pantalla.
import * as V from './vault.js';
const DB = 'mf-precios-v1';
const abre = () => new Promise((ok, mal) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
const con = async (modo, f) => { const db = await abre(); try { return await new Promise((ok, mal) => { const t = db.transaction('p', modo), q = f(t.objectStore('p')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { db.close(); } };
export const almacen = dek => ({
  id: 'precios-local', lugar: 'local', condiciones: 'leídas',
  async pon(k, r) { const caja = await V.encryptJSON(dek, r, 'precio:' + k); await con('readwrite', o => o.put(caja, k)); },
  // Lo que no se puede abrir (dañado, o de otra bóveda) cuenta como que no está
  async dame(k) { const c = await con('readonly', o => o.get(k)); if (!c) return null; try { return await V.decryptJSON(dek, c, 'precio:' + k); } catch (e) { return null; } },
  async lista(p = '') { return (await con('readonly', o => o.getAllKeys())).filter(k => k.startsWith(p)).sort(); },
  async borra(k) { await con('readwrite', o => o.delete(k)); }
});
export const borraTodo = () => con('readwrite', o => o.clear());
