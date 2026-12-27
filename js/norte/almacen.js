// Copia local de datos públicos y de lo que falta enviar (IndexedDB). Aquí no hay finanzas: precios de todo el mercado, sobres cifrados y fechas anuladas.
// Si el navegador la borra o no la permite, Norte la vuelve a bajar.
export function almacen(nombre = 'norte', idb = globalThis.indexedDB) {
  const m = new Map(); let p = null; const db = () => (p ||= new Promise((ok, no) => { const r = idb.open(nombre, 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); p = null; }; ok(r.result); }; r.onerror = r.onblocked = () => no(r.error || new Error('bloqueada')); }).catch(e => { p = null; throw e; }));
  const tx = async (modo, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('a', modo), q = f(t.objectStore('a')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
  return { async lee(k) { try { return await tx('readonly', s => s.get(k)); } catch { return m.get(k); } }, async pon(k, b) { try { await tx('readwrite', s => s.put(b, k)); m.delete(k); } catch { m.set(k, b); } },
    async borra(pre, salvo) { for (const k of m.keys()) if (k.startsWith(pre) && k !== salvo) m.delete(k); try { await tx('readwrite', s => { const c = s.openKeyCursor(IDBKeyRange.bound(pre, pre + '\uffff')); c.onsuccess = () => { const x = c.result; if (!x) return; if (x.key !== salvo) s.delete(x.key); x.continue(); }; }); } catch { /* sin base local */ } } };
}
