// Recolector de cierres. Corre una vez al día, fuera del iPhone. No sabe qué tienes ni cuánto: recibe un catálogo público fijo.
// lote: el módulo del contrato «norte-precios» (js/base/lote.js). Se recibe por parámetro; aquí no se repite ninguna de sus reglas.
// puerto: { trae({ que, id, desde, dia }) } → la puerta de datos de la base (puertos.js), con UN proveedor. Ahí se revisa el original, si está ajustado y la hora de llegada.
// fuente: { prepara(fecha) → { crudo, hora? } } una consulta por día para todo el mercado. El adaptador del puerto lee de ahí.
// almacen: { lee(ruta), rutas(cadena), agrega(ruta, renglon, huella), recorta(ruta, renglones) }
import * as D from './calendario.js';
export const ATRAS = 30, REVISA = 14, REINTENTA = 7, DESFASE = 10 * 6e4, RAZONES = [5 / 4, 4 / 3, 3 / 2, 5 / 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 100], division = (a, b) => { const r = Math.max(a / b, b / a); return RAZONES.some(q => Math.abs(r / q - 1) < .004 + .01 / Math.min(a, b)); };
// Lo que puede decir la puerta cuando sí preguntó. Cualquier otra cosa (tarifa sin revisar, cupo, apagado) significa que no preguntó
const DATO = new Set(['vacio', 'formato', 'ambiguo', 'incompleto', 'viejo', 'provisional']), HOY = Number.MAX_SAFE_INTEGER;
export const ruta = (lote, x) => `precios/${lote.cadena(x)}/${x.cerrado.slice(0, 7)}.jsonl`;
// Lee una cadena completa y la comprueba. Un último renglón cortado es un apagón a medio escribir: se quita y se vuelve a pedir. Cualquier otro daño detiene todo: no se escribe encima
export async function abre({ lote, cadena, almacen }) {
  const avisos = [], lotes = [], rutas = await almacen.rutas(cadena); let cabeza = null, ant = null; for (let i = 0; i < rutas.length; i++) { const l = (await almacen.lee(rutas[i])).filter(x => x !== ''); let bien = 0; for (let j = 0; j < l.length; j++) {
    let x; try { x = JSON.parse(l[j]); } catch { if (i === rutas.length - 1 && j === l.length - 1) { await almacen.recorta(rutas[i], bien); avisos.push('La última escritura quedó a medias. Se quitó y se vuelve a pedir.'); break; } throw Object.assign(new Error('archivo'), { tipo: 'archivo', por: 'ilegible', ruta: rutas[i], en: j }); }
    const e = lote.revisa(x, { cabeza, ahora: HOY }); if (e.length || lote.cadena(x) !== cadena) throw Object.assign(new Error('archivo'), { tipo: 'archivo', por: e.join() || 'cadena', ruta: rutas[i], en: j }); lotes.push(x); ant = x; cabeza = lote.cabezaDe(x); bien++;
  } } return { lotes, cabeza, ultimo: ant, avisos };
}
export function recolector({ lote, nombre = 'rc1', prov, mercado = 'EU', instrumentos, puerto, fuente, almacen, reloj, sha, inicio, duerme = async () => {}, entre = 12e3 }) {
  const cadena = lote.cadena({ recolector: nombre, tipo: 'diario', f: prov }), iso = () => new Date(reloj()).toISOString(), k = (id, d) => `${id}|${d}`;
  return { cadena, async corre({ revisa = false } = {}) {
    const a = await abre({ lote, cadena, almacen }), avisos = a.avisos, ya = new Map(), sin = new Map(); let cabeza = a.cabeza, escritos = 0; for (const l of a.lotes) { for (const f of l.filas) ya.set(k(f.id, f.d), f); for (const x of l.sin) sin.set(k(x.id, x.d), x.por); }
    if (cabeza && reloj() <= Date.parse(cabeza.cerrado)) return { ok: false, por: 'reloj', avisos: [...avisos, 'El reloj va atrás de lo último guardado: no se escribe nada.'], dias: [] };
    const fin = D.terminado(reloj()), desde = [inicio, D.suma(fin, -ATRAS)].sort().at(-1), dias = [], alguno = d => instrumentos.some(i => ya.has(k(i.id, d)));
    // Se pide lo que falta. Un hueco suelto se insiste 7 días; un día sin respuesta, 30; un día en que no abrió, solo en la revisión semanal
    const pide = D.rango(desde, fin).filter(d => D.habil(d) && ((D.abre(mercado, d) && sin.get(k('*', d)) !== 'cerrado' && instrumentos.some(i => !ya.has(k(i.id, d)) && (d > D.suma(fin, -REINTENTA) || !sin.has(k(i.id, d))))) || (revisa && d > D.suma(fin, -REVISA))));
    const escribe = async (crudo, filas, s) => { const x = lote.arma({ recolector: nombre, tipo: 'diario', f: prov, cabeza, cerrado: iso(), crudo, filas, sin: s }); if (!(await almacen.agrega(ruta(lote, x), JSON.stringify(x), cabeza?.huella ?? null))) { avisos.push('Otra corrida escribió al mismo tiempo. Esta no guarda nada más.'); return false; } cabeza = lote.cabezaDe(x); escritos++; for (const f of filas) ya.set(k(f.id, f.d), f); for (const z of s) sin.set(k(z.id, z.d), z.por); return true; }, nuevo = s => s.filter(x => sin.get(k(x.id, x.d)) !== x.por);
    let fallas = 0, primera = true, para = null; const caidos = []; for (const d of pide) {
      if (!primera) await duerme(entre); primera = false; let o; try { o = await fuente.prepara(d); } catch (e) { dias.push({ d, por: e?.tipo || 'caido' }); if (!alguno(d)) caidos.push({ id: '*', d, por: 'sin_respuesta' }); if (++fallas >= 3) { avisos.push('Falló tres veces seguidas. Lo que falta se pide en la siguiente corrida.'); break; } continue; } fallas = 0;
      if (o.hora != null && Math.abs(Date.parse(o.hora) - reloj()) > DESFASE) { para = 'reloj'; avisos.push('La hora de este equipo no coincide con la del proveedor: no se guarda nada.'); break; }
      const llegan = [], s = []; for (const i of instrumentos) { const r = await puerto.trae({ que: i.que, id: i.id, desde: d, dia: d }), no = r.estado === 'apagado' ? 'apagado' : r.intentos.find(z => z.por && !DATO.has(z.por))?.por; if (no) { para = no; break; } const f = r.filas.find(f => f.fecha === d && !f.reservas.some(z => z.startsWith('No se encontró'))); if (f) llegan.push(f); else s.push({ id: i.id, d, por: r.filas.length || r.estado === 'en_conflicto' || r.intentos.some(z => z.por === 'formato') ? 'dudoso' : 'hueco' }); }
      if (para) { avisos.push(`La puerta de datos no dejó preguntar: ${para}.`); dias.push({ d, por: para }); break; }
      const q = lote.deFilas(llegan, { ultima: (id, dia) => ya.get(k(id, dia)) }), falta = [...s, ...q.sin].filter(x => { const tengo = ya.has(k(x.id, x.d)); if (tengo && x.por === 'dudoso') avisos.push(`${x.id} ${x.d}: la revisión trajo algo que no se entiende. Se conserva lo anterior.`); return !tengo; });
      // Tras una división, hay proveedores que reescriben todo lo anterior ya dividido. Guardarlo como corrección solo en los días que se revisan partiría la serie. Si lo guardado sigue al día previo y lo nuevo no, no es una corrección
      const reescrito = f => { const u = ya.get(k(f.id, f.d)); if (!u || u.c !== f.c || !division(f.p, u.p)) return false; for (let i = 1; i <= 10; i++) { const p = ya.get(k(f.id, D.suma(f.d, -i))); if (p && p.c === f.c) return Math.abs(Math.log(u.p / p.p)) < Math.abs(Math.log(f.p / p.p)); } return true; }; const raros = q.filas.filter(reescrito); if (raros.length) { q.filas = q.filas.filter(f => !raros.includes(f)); for (const f of raros) avisos.push(`${f.id} ${f.d}: el proveedor cambió ${ya.get(k(f.id, f.d)).p} por ${f.p}. Parece una división aplicada hacia atrás: se conserva lo que se recibió ese día.`); }
      // Nadie trajo nada: o falló el proveedor o el mercado no abrió. Solo se da por cerrado cuando un día posterior sí llegó
      const nada = !q.filas.length && !alguno(d) && falta.every(x => x.por === 'hueco'), v = nuevo(!nada ? falta : D.abre(mercado, d) ? [{ id: '*', d, por: [...ya.values()].some(f => f.d > d) ? 'cerrado' : 'sin_respuesta' }] : []);
      dias.push({ d, filas: q.filas.length, sin: falta.length }); if ((q.filas.length || v.length) && !(await escribe(sha(typeof o.crudo === 'string' ? o.crudo : JSON.stringify(o.crudo)), q.filas, v))) return { ok: false, por: 'otro', avisos, dias };
    }
    if (para) return { ok: false, por: para, avisos, dias, cabeza }; const c = nuevo(caidos);
    // Un lote aunque no haya nada nuevo: así se distingue "no hubo precios" de "el recolector no corrió"
    if ((c.length || !escritos) && !(await escribe(null, [], c))) return { ok: false, por: 'otro', avisos, dias }; return { ok: !dias.some(x => x.por), por: dias.find(x => x.por)?.por ?? null, avisos, dias, cabeza };
  } };
}
