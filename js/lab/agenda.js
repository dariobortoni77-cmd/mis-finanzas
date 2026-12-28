// Agenda del Radar: qué revisión toca hoy. No programa tareas ni usa la red: alguien la llama con los datos ya guardados.
// Diaria: vigila. Por acontecimiento: investiga a fondo lo que se movió. Semanal: compara. Mensual: ideas de ingreso y negocio.
// Si pasaron días sin correr, una sola revisión cubre todo el hueco; correrla dos veces el mismo día no repite nada.
import { days } from '../mercado/instrumentos.js';
import { watch, research, VIGILA } from './vigilancia.js';
import { scan } from './radar.js';
import { view } from './datos.js';
import { reviewHeld } from './cartera.js';
import { compara } from './critica.js';
import { delMes } from './negocios.js';
export const RITMO = { diaria: 'Vigilancia diaria', fondo: 'Investigación por acontecimiento', semanal: 'Comparación profunda', mensual: 'Ideas de ingreso y negocio' };
export const nueva = () => ({ diaria: null, semanal: null, mensual: null, cola: [], vistos: [] });
const lunes = d => { const x = new Date(d + 'T00:00:00Z'), k = (x.getUTCDay() + 6) % 7; return new Date(x - k * 864e5).toISOString().slice(0, 10); };
export function toca(e, hoy) { return { diaria: !e.diaria || e.diaria < hoy, fondo: e.cola.length > 0, semanal: !e.semanal || lunes(e.semanal) < lunes(hoy), mensual: !e.mensual || e.mensual.slice(0, 7) < hoy.slice(0, 7) }; }
// Devuelve { estado, salida }: el estado de entrada no cambia. avisa: solo si algo es importante
export function corre(ix, e0, { hoy, follow = [], held = [], funds = {}, limits = {}, past = [], evidence = {}, negocios = null, amount = 0, max = VIGILA.deep.v } = {}) {
  const e = JSON.parse(JSON.stringify(e0)), t = toca(e, hoy), out = { hoy, hizo: [], vigilancia: null, investigadas: [], semanal: null, mensual: null, avisos: [] }, sigue = [...new Map([...held.map(h => ({ key: h.key, name: h.name })), ...follow].map(f => [f.key, f])).values()], quien = k => ix.st.members.find(m => m.key === k) || held.find(h => h.key === k) || sigue.find(f => f.key === k);
  if (e.diaria && hoy < e.diaria) return { estado: e, salida: { ...out, why: 'La fecha es anterior a la última revisión: no se hace nada.' } };
  if (t.diaria) { const desde = e.diaria || new Date(Date.parse(hoy) - 864e5).toISOString().slice(0, 10), w = out.vigilancia = watch(ix, { since: desde, date: hoy, follow: sigue }), vistos = new Set(e.vistos), nuevos = w.events.filter(x => !vistos.has(x.id)); w.events = nuevos; w.quiet = !nuevos.length; for (const x of nuevos) { if (x.level === 'importante') out.avisos.push(x); if (x.deep) { const c = e.cola.find(q => q.key === x.key); c ? c.why.push({ kind: x.kind, t: x.t }) : e.cola.push({ key: x.key, name: x.name, since: desde, why: [{ kind: x.kind, t: x.t }] }); } } e.vistos = [...e.vistos, ...nuevos.map(x => x.id)].slice(-600); e.diaria = hoy; out.hizo.push('diaria'); }
  // La cola no se pierde: lo que hoy no cabe espera a mañana. Primero lo que ya tienes, porque ahí hay dinero
  if (e.cola.length) { const tengo = new Set(held.map(h => h.key)); e.cola.sort((a, b) => tengo.has(b.key) - tengo.has(a.key) || (a.since < b.since ? -1 : a.since > b.since ? 1 : a.key < b.key ? -1 : 1)); for (const q of e.cola.splice(0, max)) { const m = quien(q.key); if (m) out.investigadas.push(research(ix, m, { since: q.since, date: hoy, why: q.why, evidence: evidence[q.key] || [] })); } out.hizo.push('fondo'); }
  if (t.semanal) { const v = view(ix, hoy), sc = scan(v, { past, evidence }); out.semanal = { scan: sc, comparacion: compara(v, sc, { held, funds }), cartera: held.length ? reviewHeld(ix, held, hoy, { funds, limits, sc, amount }) : null, pausa: sc.stale || null }; e.semanal = hoy; out.hizo.push('semanal'); }
  if (t.mensual && negocios) { out.mensual = delMes(negocios.perfil, { mes: hoy.slice(0, 7), ...negocios }); e.mensual = hoy; out.hizo.push('mensual'); }
  return { estado: e, salida: out };
}
export const hueco = (e, hoy) => (e.diaria ? days(e.diaria, hoy) : null);
