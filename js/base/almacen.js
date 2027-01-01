// Puerto de almacenamiento. Cualquier lugar donde guardar sirve si sabe: pon(k, registro), dame(k), lista(prefijo), borra(k).
// lugar: 'local' si nunca sale del aparato. Sin decirlo se trata como externo: pasa por presupuesto y privacidad (puertos.js).
// Encima van las reglas, iguales para todos: nada sin origen, nada que su proveedor no permita guardar y nada vencido.
// Un plazo mal escrito no es 'para siempre': es sin permiso
export const diasValidos = d => d === undefined || d === Infinity || (typeof d === 'number' && Number.isFinite(d) && d > 0);
const permisoDe = (permisos, origenes) => origenes.reduce((a, o) => { const q = permisos(o) || {}, p = diasValidos(q.dias) ? q : {}, d = p.dias ?? Infinity; return { guardar: a.guardar && p.guardar === true, sincronizar: a.sincronizar && p.guardar === true && p.sincronizar === true, dias: Math.min(a.dias, d) }; }, { guardar: true, sincronizar: true, dias: Infinity });
export function memoria() { const m = new Map(), c = x => JSON.parse(JSON.stringify(x)); return { id: 'memoria', lugar: 'local', condiciones: 'leídas', async pon(k, r) { m.set(k, c(r)); }, async dame(k) { return m.has(k) ? c(m.get(k)) : null; }, async lista(p = '') { return [...m.keys()].filter(k => k.startsWith(p)).sort(); }, async borra(k) { return m.delete(k); } }; }

// permisos(origen) => { guardar, sincronizar, dias }. Sin permiso escrito no se guarda
export function conReglas(crudo, { permisos, reloj = Date.now }) {
  // El error del almacén puede traer una dirección o una clave: sale sin su mensaje
  const op = f => async (...x) => { try { return await crudo[f](...x); } catch (e) { throw Object.assign(new Error('almacen'), { tipo: e?.propio ? e.tipo : 'almacen' }); } }, a = { id: crudo.id, pon: op('pon'), dame: op('dame'), lista: op('lista'), borra: op('borra') };
  const vence = (r, origenes) => { const d = permisoDe(permisos, origenes).dias; return d !== Infinity && reloj() >= r.at + d * 864e5; }, lee = async k => { const r = await a.dame(k); if (!r || !Array.isArray(r.origenes) || !r.origenes.length || !Number.isFinite(r.at)) return null; if (vence(r, r.origenes) || !permisoDe(permisos, r.origenes).guardar) { await a.borra(k).catch(() => {}); return null; } return r; }; // si cambia el permiso, deja de servir lo ya guardado
  return {
    id: a.id,
    // origen: uno o varios. Lo calculado con varios sigue la regla más estricta. at: cuándo se recibió, para no estirar el plazo al volver a guardar
    async pon(k, v, origen, { at = reloj() } = {}) { const l = [...new Set([].concat(origen ?? []))]; if (!k || !l.length) return { ok: false, por: 'sinOrigen' }; const p = permisoDe(permisos, l); if (!p.guardar) return { ok: false, por: 'noPermitido' }; const r = { v, origenes: l, at: Math.min(at, reloj()) }; if (vence(r, l)) return { ok: false, por: 'vencido' }; try { await a.pon(k, r); } catch (e) { return { ok: false, por: e.tipo }; } return { ok: true }; },
    async dame(k) { return (await lee(k))?.v ?? null; }, async detalle(k) { return lee(k); },
    async lista(p = '') { const o = []; for (const k of await a.lista(p)) if (await lee(k)) o.push(k); return o; },
    async borraOrigen(origen) { let n = 0; for (const k of await a.lista('')) { const r = await a.dame(k); if (r?.origenes.includes(origen)) { await a.borra(k); n++; } } return n; },
    // Lo único que puede entrar a la sincronización o a un respaldo
    async paraCopiar() { const o = {}; for (const k of await a.lista('')) { const r = await lee(k); if (r && permisoDe(permisos, r.origenes).sincronizar) o[k] = r; } return o; },
    async limpia() { let n = 0; for (const k of await a.lista('')) if (!(await lee(k))) n++; return n; }
  };
}
// Cambiar de almacén sin perder nada: copia, comprueba y solo entonces dice que está listo. No borra el anterior
export async function muda(de, a) { const ks = await de.lista(''); for (const k of ks) await a.pon(k, await de.dame(k)); const mal = []; for (const k of ks) if (JSON.stringify(await a.dame(k)) !== JSON.stringify(await de.dame(k))) mal.push(k); return { ok: !mal.length, copiados: ks.length - mal.length, mal }; }
