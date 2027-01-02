// Tu situación y cómo cambia. Cada cambio lleva la fecha desde la que vale y se agrega al diario: lo anterior no se reescribe ni se vuelve a calcular.
// Norte no cambia tus límites, metas ni pagos por esto: te dice qué conviene revisar.
import * as C from '../core.js';
import { opera, historial, deshecho } from '../situacion/cambios.js';
export const CAMPOS = {
  etapa: { nombre: 'Etapa', op: { estudio: 'Estudio', estudio_trabajo: 'Estudio y trabajo', empleo: 'Empleo', independiente: 'Trabajo por mi cuenta', negocio: 'Vivo de mi negocio', sin_trabajo: 'Sin trabajo por ahora', retiro: 'Retiro' } },
  ingreso: { nombre: 'Tu ingreso', op: { fijo: 'Casi igual cada mes', variable: 'Cambia mucho', apoyo: 'Me apoyan', ninguno: 'No tengo ahora' } },
  vivienda: { nombre: 'Dónde vives', op: { familia: 'Con familia', renta: 'Rento', hipoteca: 'La estoy pagando', propia: 'Es mía' } },
  dependientes: { nombre: 'Personas que dependen de ti', num: [0, 20] }, horizonte: { nombre: 'Años antes de usar lo invertido', num: [0, 60] },
  prioridades: { nombre: 'Qué va primero', lista: { ingreso_pasivo: 'Ingreso pasivo sostenible', crecer: 'Crecer a largo plazo', proteger: 'Proteger capital y liquidez', ingresos: 'Más fuentes de ingreso', oportunidades: 'Encontrar oportunidades', disfrutar: 'Disfrutar una parte', futuro: 'Preparar la siguiente etapa' } }
};
const DIA = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && C.ymd(C.parseD(d)) === d, vivos = s => historial(s, 'situacion_cambia').filter(e => !deshecho(s, e.id)).sort((a, b) => a.datos.desde.localeCompare(b.datos.desde) || a.at - b.at || (a.id < b.id ? -1 : 1));
function malo(k, v) { const c = CAMPOS[k]; if (!c) return `No se reconoce: ${k}.`; if (v == null) return null; if (c.op) return Object.hasOwn(c.op, v) ? null : `${c.nombre}: elige una opción.`; if (c.num) return Number.isInteger(v) && v >= c.num[0] && v <= c.num[1] ? null : `${c.nombre}: escribe un número entre ${c.num[0]} y ${c.num[1]}.`; return Array.isArray(v) && new Set(v).size === v.length && v.every(x => Object.hasOwn(c.lista, x)) ? null : `${c.nombre}: revisa la lista.`; }
// La situación que valía un día. Un cambio con fecha futura (terminar la carrera, mudarte) queda programado y no cuenta hasta entonces
export function vigente(s, asOf = C.todayStr()) { const o = {}; for (const e of vivos(s)) if (e.datos.desde <= asOf) for (const [k, v] of Object.entries(e.datos.cambios)) if (v == null) delete o[k]; else o[k] = v; return o; }
export const porVenir = (s, asOf = C.todayStr()) => vivos(s).filter(e => e.datos.desde > asOf).map(e => ({ id: e.id, ...e.datos }));
export const cambiosDe = s => vivos(s).map(e => ({ id: e.id, at: e.at, porque: e.porque, ...e.datos })).reverse();
export function cambia(s, dev, { desde = C.todayStr(), cambios, motivo = '' }, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; if (!DIA(desde)) return { errs: ['Esa fecha no existe.'] }; const errs = Object.entries(cambios || {}).map(([k, v]) => malo(k, v)).filter(Boolean); if (errs.length) return { errs }; const hoy = vigente(s, desde), c = Object.fromEntries(Object.entries(cambios || {}).filter(([k, v]) => JSON.stringify(hoy[k] ?? null) !== JSON.stringify(v ?? null))); if (!Object.keys(c).length) return { errs: ['No cambiaste nada.'] };
  const antes = Object.fromEntries(Object.keys(c).map(k => [k, hoy[k] ?? null])), r = opera(s, dev, { accion: 'situacion_cambia', porque: String(motivo).trim().slice(0, 120) || `Cambió: ${Object.keys(c).map(k => CAMPOS[k].nombre.toLowerCase()).join(', ')}`, datos: { desde, cambios: c, antes }, siempre: true }, () => ({})); return { ...r, revisar: revisar(c) };
}
// Qué se apoya en lo que cambió. Solo lo señala
const TOCA = { etapa: ['fijos', 'fondo', 'limites'], ingreso: ['fijos', 'fondo', 'limites'], vivienda: ['fijos', 'fondo'], dependientes: ['fondo', 'limites'], horizonte: ['limites'], prioridades: ['metas'] };
export const REVISA = { fijos: 'Tus ingresos y gastos que se repiten', fondo: 'Cuánto quieres en tu fondo de emergencia', limites: 'Tus límites de riesgo', metas: 'Tus metas' };
export const revisar = cambios => [...new Set(Object.keys(cambios).flatMap(k => TOCA[k] || []))];
// Sigue pendiente hasta que lo cambies o digas que así está bien. Algo que ya revisaste antes del cambio no cuenta
export function pendientes(s, asOf = C.todayStr()) {
  const visto = new Map(); for (const e of historial(s, 'situacion_revisada')) if (!deshecho(s, e.id)) visto.set(e.datos.que, Math.max(visto.get(e.datos.que) || 0, e.at)); const ult = l => Math.max(0, ...l.map(x => x.upd || x.at || 0)), hizo = { fijos: ult(s.recurring), fondo: ult((s.wealth?.plans || []).filter(p => p.kind === 'emergencia')), limites: ult(s.wealth?.limits || []), metas: ult(s.goals) }, out = new Map(), l = vivos(s), primera = new Set();
  for (const e of l) { if (e.datos.desde > asOf) continue; const c = Object.entries(e.datos.cambios).filter(([k]) => e.datos.antes?.[k] != null || primera.has(k)); for (const k of Object.keys(e.datos.cambios)) primera.add(k); /* contarle a Norte tu situación por primera vez no es un cambio */ const at = Math.max(e.at, C.parseD(e.datos.desde).getTime()); for (const q of revisar(Object.fromEntries(c))) if (Math.max(visto.get(q) || 0, hizo[q]) < at) out.set(q, { que: q, texto: REVISA[q], desde: e.datos.desde, porque: e.porque }); } return [...out.values()];
}
export const revisado = (s, dev, que, { confirmado = false } = {}) => (!confirmado ? { errs: ['Falta tu confirmación.'] } : !REVISA[que] ? { errs: ['No se reconoce.'] } : opera(s, dev, { accion: 'situacion_revisada', porque: `Revisaste: ${REVISA[que].toLowerCase()}`, datos: { que }, siempre: true }, () => ({})));
