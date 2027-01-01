// Lo que necesita el aparato del archivo del recolector, sin abrirlo entero: solo tus inversiones y las que Norte sigue, desde la fecha que hace falta. Todo se decide aquí, en el aparato; el archivo es público y no se entera de qué pediste.
import * as C from '../core.js';
import * as P from '../motores/precios.js';
import { DOLAR as USDMXN } from './lote.js';
import { oficial } from './historiales.js';
export const ANIOS = 2;
// claves: { 'ID-PUBLICO': 'TU-CLAVE' } cuando no se llaman igual
export function necesita(s, { claves = {}, asOf = C.todayStr() } = {}) {
  const al = new Map(Object.entries(claves).map(([id, k]) => [k, id])), t = P.seguidas(s, asOf); for (const x of C.liveTx(s)) if (x.ticker && x.ticker !== C.CASH_USD) t.add(x.ticker); for (const e of s.wealth?.journal || []) if (e.type === 'norte_inicio') for (const p of e.posiciones || []) t.add(p.ticker); t.delete(P.DOLAR);
  // Dos años cubren un año de evaluación y su comparación; si Norte empezó antes, desde entonces
  const antes = C.addDays(asOf, -365 * ANIOS), ini = (s.wealth?.journal || []).filter(e => e.type === 'norte_inicio').map(e => C.addDays(e.date, -35)).sort()[0]; return { ids: [...new Set([...t].map(k => al.get(k) || k))].sort().concat(USDMXN), desde: ini && ini < antes ? ini : antes };
}
// Tu historial y el oficial del recolector, juntos. Es lo que se pasa a norte.actualiza o a consulta.abre
export async function paraNorte(s, archivo, { claves = {}, fuentes = [], asOf = C.todayStr() } = {}) { const q = necesita(s, { claves, asOf }), o = await oficial(archivo, { ...q, claves, fuentes }); return { ...o, h: P.une(P.historial(s), o.h), ...q }; }
