// De dónde salió cada precio y para qué se puede usar. Una sola tabla: quien ejecuta, mide, copia o envía pregunta aquí. Lo que no está escrito no se puede.
//   ver · valuar tu patrimonio · ejecutar órdenes del Portafolio Norte · laboratorio · sincronizar entre tus dispositivos · respaldar · salir a un servicio externo
const SI = l => Object.freeze(Object.fromEntries(l.map(k => [k, true])));
export const USOS = ['ver', 'valuar', 'ejecutar', 'laboratorio', 'sincronizar', 'respaldar', 'salir'];
export const ORIGENES = Object.freeze({
  escrito: { nombre: 'Lo escribiste tú', usos: SI(['ver', 'valuar', 'ejecutar', 'laboratorio', 'sincronizar', 'respaldar']) },
  corregido: { nombre: 'Lo corregiste tú', usos: SI(['ver', 'valuar', 'ejecutar', 'laboratorio', 'sincronizar', 'respaldar']) },
  sinFecha: { nombre: 'Lo escribiste tú, pero no consta cuándo', usos: SI(['ver', 'valuar', 'laboratorio', 'sincronizar', 'respaldar']) },
  operacion: { nombre: 'Sale de una operación tuya', usos: SI(['ver', 'valuar', 'laboratorio', 'sincronizar', 'respaldar']) },
  foto: { nombre: 'Estaba en un cierre guardado', usos: SI(['ver', 'valuar', 'laboratorio', 'sincronizar', 'respaldar']) },
  recolector: { nombre: 'Lo trajo el recolector', usos: SI(['ver', 'valuar', 'ejecutar', 'laboratorio']) }, // vive en cada aparato; copiarlo depende de las condiciones del proveedor
  congelado: { nombre: 'Quedó fijo al ejecutar una orden de Norte', usos: SI(['ver', 'valuar', 'sincronizar', 'respaldar']) },
  historico: { nombre: 'Serie descargada después, solo para experimentos', usos: SI(['laboratorio']) },
  simulado: { nombre: 'Inventado, solo para experimentos', usos: SI(['laboratorio']) },
  desconocido: { nombre: 'No se sabe de dónde salió', usos: SI([]) },
});
// Origen de una fila de un historial. Nadie lo declara: se deduce de cómo llegó. Lo que viene de una simulación lo es entero, diga lo que diga la fila
export function origenDe(r, h = null) {
  if (h?.simulacion) return r?.s === 'recolector' && r.rc ? 'historico' : 'simulado'; if (!r || !(r.p > 0)) return 'desconocido'; if (r.s === 'recolector') return r.rc && r.f && r.rec ? 'recolector' : 'desconocido';
  if (r.s === 'congelado') return 'congelado'; if (r.s === 'foto') return 'foto'; if (['operacion', 'alta'].includes(r.s)) return 'operacion'; if (!['cierre', 'manual', 'actual'].includes(r.s)) return 'desconocido'; return r.dudoso || !r.k ? 'sinFecha' : r.s === 'manual' ? 'corregido' : 'escrito';
}
// condiciones: lo que permite el proveedor { guardar, sincronizar, respaldar }, leído de sus términos. Solo puede ampliar lo que la tabla deja a su criterio: las copias de lo que trajo el recolector
export function puede(origen, uso, condiciones = null) { const o = Object.hasOwn(ORIGENES, origen) ? ORIGENES[origen] : null; if (!o || !USOS.includes(uso)) return false; if (o.usos[uso]) return true; return origen === 'recolector' && ['sincronizar', 'respaldar'].includes(uso) && condiciones?.guardar === true && condiciones[uso] === true; }
// Resumen de un historial, para explicarlo: cuántos precios hay de cada origen por inversión
export function resumen(h) { const o = {}; for (const [k, l] of [...Object.entries(h.precios), ['$', h.dolar]]) { const c = {}; for (const x of l || []) for (const r of x.v || [x]) { const q = origenDe(r, h); c[q] = (c[q] || 0) + 1; } o[k] = c; } return o; }
// De qué inversión tuya es un instrumento público. claves: { 'VOO.SIC': 'VOO' }. Lo que dijiste manda: si tu VOO es VOO.SIC, el VOO de Estados Unidos es otro instrumento y no cuenta (null). Dos a la misma inversión se rechaza
export function dueno(claves = {}) { const ya = new Map(); for (const [id, k] of Object.entries(claves)) { if (ya.has(k)) throw new Error(`${ya.get(k)} y ${id} no pueden ser la misma inversión (${k}).`); ya.set(k, id); } return id => (Object.hasOwn(claves, id) ? claves[id] : ya.has(id) ? null : id); }
