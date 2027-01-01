// Dónde quedan los lotes. Dos formas: en memoria (pruebas) y en archivos. agrega solo escribe si la cabeza sigue siendo la esperada.
const cad = r => r.split('/').slice(1, -1).join('/'), ultima = l => { for (let i = l.length - 1; i >= 0; i--) if (l[i] !== '') try { return JSON.parse(l[i]).huella; } catch { return 'ilegible'; } return null; };
// corta: para simular un apagón a medio escribir. Recibe el renglón y devuelve cuántos caracteres alcanzaron a quedar
export function memoria({ corta = null } = {}) {
  const m = new Map(), de = c => [...m.keys()].filter(k => k.startsWith(`precios/${c}/`)).sort();
  return { m, async rutas(c) { return de(c); }, async lee(r) { return [...(m.get(r) || [])]; }, async recorta(r, n) { m.set(r, m.get(r).filter(x => x !== '').slice(0, n)); if (!n) m.delete(r); },
    async agrega(r, x, cabeza) { const u = de(cad(r)).at(-1); if ((u ? ultima(m.get(u)) : null) !== cabeza) return false; if (!m.has(r)) m.set(r, []); const n = corta?.(x); if (n != null) { m.get(r).push(x.slice(0, n)); throw Object.assign(new Error('apagón'), { tipo: 'apagon' }); } m.get(r).push(x); return true; },
    async borra(c) { for (const k of de(c)) m.delete(k); } };
}
// fs: node:fs/promises. Cada renglón se asegura en disco antes de dar el siguiente paso
export function archivos(fs, raiz) {
  const de = async c => { try { return (await fs.readdir(`${raiz}/precios/${c}`)).filter(f => /^\d{4}-\d\d\.jsonl$/.test(f)).sort().map(f => `precios/${c}/${f}`); } catch { return []; } }, lee = async r => { try { return (await fs.readFile(`${raiz}/${r}`, 'utf8')).split('\n'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
  return { rutas: de, lee, async recorta(r, n) { const t = (await lee(r)).filter(x => x !== '').slice(0, n); await fs.writeFile(`${raiz}/${r}.nuevo`, t.map(x => x + '\n').join('')); await fs.rename(`${raiz}/${r}.nuevo`, `${raiz}/${r}`); if (!n) await fs.rm(`${raiz}/${r}`); },
    async agrega(r, x, cabeza) { const u = (await de(cad(r))).at(-1); if ((u ? ultima(await lee(u)) : null) !== cabeza) return false; await fs.mkdir(`${raiz}/${r.slice(0, r.lastIndexOf('/'))}`, { recursive: true }); const f = await fs.open(`${raiz}/${r}`, 'a'); try { await f.appendFile(x + '\n'); await f.sync(); } finally { await f.close(); } return true; },
    async borra(c) { await fs.rm(`${raiz}/precios/${c}`, { recursive: true, force: true }); } };
}
