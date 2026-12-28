// Un día completo del Radar. La vigilancia diaria, la cola de investigaciones y la revisión semanal ya viven en vigilancia.js (runDay):
// aquí solo se les suma la crítica de las ideas, la revisión de lo que tienes y, una vez al mes, las ideas de ingreso.
// No programa tareas ni usa la red. Cuándo se ejecuta lo decide el servicio; aquí se decide qué se revisa y por qué.
import { start, runDay } from './vigilancia.js';
import { view } from './datos.js';
import { reviewHeld } from './cartera.js';
import { compara } from './critica.js';
import { delMes } from './negocios.js';
export const RITMO = { day: 'Vigilancia diaria', research: 'Investigación por acontecimiento', week: 'Comparación profunda', ideas: 'Ideas de ingreso y negocio' };
export const nuevo = (fecha, held = []) => ({ ...start(fecha, held), lastIdeas: null, vistas: [] });
export function dia(ix, lab, st, date, { funds = {}, limits = {}, amount = 0, perfil = null, ...opt } = {}) {
  if (date < st.lastDay) return { date, hizo: [], why: 'La fecha es anterior a la última revisión: no se hace nada.' };
  const o = runDay(ix, lab, st, date, opt), out = { ...o, critica: null, cartera: null, ideas: null };
  if (o.week) { out.critica = compara(view(ix, date), o.week.scan, { held: st.held, funds }); if (st.held?.some(h => h.value > 0)) out.cartera = reviewHeld(ix, st.held, date, { funds, limits, sc: o.week.scan, amount }); }
  if (perfil && (!st.lastIdeas || date.slice(0, 7) > st.lastIdeas)) { out.ideas = delMes({ ...perfil, vistas: [...new Set([...(perfil.vistas || []), ...st.vistas])] }, { mes: date.slice(0, 7) }); if (!out.ideas.falta.length) { st.lastIdeas = date.slice(0, 7); st.vistas = out.ideas.vistas; } }
  out.hizo = [o.day && 'day', o.research.length && 'research', o.week && 'week', out.ideas && 'ideas'].filter(Boolean); return out;
}
