// Descubrir tu tolerancia al riesgo practicando, sin dinero real.
// Cuatro caídas que sí ocurrieron (índice S&P 500, promedio mensual en dólares, sin dividendos; serie pública
// de Robert Shiller, 100 = el punto más alto) y un caso ficticio que nunca se recupera, porque no todo regresa.
// Durante la práctica no se dice cuál es cuál. No calcula probabilidades ni predice nada.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as G from './riesgo.js';
const { r2, todayStr } = C;
export const EPISODES = [
  { id: 'puntocom', name: 'Burbuja tecnológica', from: '2000-08', real: true, path: [100, 98.8, 93.6, 92.8, 89.6, 89.9, 87.9, 79.8, 80.1, 85.5, 83.4, 81.1, 79.3, 70.3, 72.5, 76, 77.1, 76.8, 74.1, 77.7, 74.9, 72.7, 68.3, 60.8, 61.4, 58.4, 57.5, 61.3, 60.5, 60.3, 56.3, 57, 59.9, 63, 66.5, 66.8, 66.6, 68.6, 69.9, 70.7, 72.7, 76.2, 77, 75.7, 76.3, 74.2, 76.3, 74.4, 73.3, 75.2, 75.2, 78.7, 80.7, 79.5, 80.8, 80.4, 78.4, 79.3, 80.9, 82.3, 82.4, 82.5, 80.2, 83.3, 85, 86.1, 85.9, 87.1, 87.7, 86.8, 84.4, 84.8, 86.6, 88.7, 91.8, 93.5, 95.4, 95.9, 97.3, 94.7, 98.5, 101.7] },
  { id: 'crisis', name: 'Crisis financiera', from: '2007-10', real: true, path: [100, 95, 96.1, 89.5, 88, 85.5, 89, 91.1, 87.1, 81.7, 83.2, 79, 62.9, 57.4, 57, 56.2, 52.3, 49.2, 55.1, 58.6, 60.2, 60.8, 65.6, 67.8, 69.3, 70.7, 72.1, 73, 70.7, 74.8, 77.8, 73.1, 70.4, 70.1, 70.6, 72.9, 76.1, 77.9, 80.6, 83.3, 85.8, 84.7, 86.5, 86.9, 83.6, 86.1, 77, 76.2, 78.4, 79.7, 80.8, 84.5, 87.8, 90.2, 90, 87.1, 86, 88.3, 91.2, 93.7, 93.4, 90.6, 92.4, 96.2, 98.2, 100.7] },
  { id: 'pandemia', name: 'Pandemia', from: '2020-01', real: true, path: [100, 100, 80.9, 84.3, 89.1, 94.7, 97.8, 103.5] },
  { id: 'inflacion', name: 'Alza de tasas', from: '2021-12', real: true, path: [100, 97.8, 94.9, 93.9, 93.9, 86.4, 83.4, 83.7, 89, 82.4, 79.7, 83.8, 83.7, 84.7, 87.3, 84.9, 88.2, 88.7, 93, 96.4, 95.3, 94.3, 91.3, 95.4, 100.2] },
  { id: 'empresa', name: 'Empresa que no se recupera (caso ficticio)', from: null, real: false, path: [100, 94, 86, 88, 77, 69, 72, 60, 51, 55, 44, 38, 41, 33, 29, 31, 27, 24, 26, 23, 25, 22, 21, 23, 20] }
];
export const ACTIONS = { espero: 'Esperar', compro: 'Comprar más', parte: 'Vender la mitad', vendo: 'Vender todo' };
export const byId = id => EPISODES.find(e => e.id === id);
// Momentos en que se pregunta: cada nueva caída importante, y una espera larga sin recuperarse
export function stops(e) {
  const out = []; let low = 0;
  e.path.forEach((v, i) => { const d = 100 - v; if (i === e.path.length - 1) return; if (d >= low + 10 && d >= 10) { out.push(i); low = d; } });
  const bottom = e.path.indexOf(Math.min(...e.path)); if (!out.includes(bottom) && bottom < e.path.length - 1 && 100 - e.path[bottom] - (out.length ? 100 - e.path[out.at(-1)] : 0) > 3) out.push(bottom);
  const wait = out.at(-1) + 12; if (wait < e.path.length - 6 && e.path[wait] < 95) out.push(wait);
  return out.sort((a, b) => a - b);
}
// Orden distinto en cada práctica, para no adivinar cuál se recupera
export function shuffle(seed) { const l = EPISODES.map(e => e.id); let x = (seed >>> 0) || 1; for (let i = l.length - 1; i > 0; i--) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const j = x % (i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }
// Reproduce tus decisiones. acts: { [mes]: 'espero' | 'compro' | 'parte' | 'vendo' }. "Comprar más" agrega 10% de lo que pusiste
export function play(e, amount, acts = {}) {
  let units = amount / 100, cash = 0, put = amount; const rows = [];
  e.path.forEach((v, i) => {
    const a = acts[i], before = r2(units * v + cash);
    if (a === 'vendo') { cash += units * v; units = 0; } else if (a === 'parte') { cash += units * v / 2; units /= 2; } else if (a === 'compro') { const x = amount * 0.1; units += x / v; put += x; }
    rows.push({ m: i, value: r2(units * v + cash), before, put: r2(put), loss: r2(put - (a === 'compro' ? amount * 0.1 : 0) - before) });
  });
  const end = rows.at(-1); return { rows, end: end.value, put: end.put, result: r2(end.value - end.put), hold: r2(amount * e.path.at(-1) / 100 - amount), months: e.path.length - 1 };
}
// Rango de tolerancia, en pesos: la mayor caída que aguantaste sin vender y la menor en la que vendiste
export function read(amount, games) {
  const rows = games.map(g => { const e = byId(g.id), p = play(e, amount, g.acts), asked = Object.keys(g.acts).map(Number).sort((a, b) => a - b), sold = asked.find(i => ['vendo', 'parte'].includes(g.acts[i]));
    const kept = asked.filter(i => (sold == null || i < sold)).map(i => p.rows[i].loss); return { id: g.id, name: e.name, real: e.real, held: kept.length ? Math.max(0, ...kept) : 0, broke: sold == null ? null : p.rows[sold].loss, all: sold != null && g.acts[sold] === 'vendo', end: p.result, hold: p.hold, months: p.months, bottom: r2(amount * (100 - Math.min(...e.path)) / 100) }; });
  const broke = rows.map(r => r.broke).filter(x => x != null), least = broke.length ? Math.min(...broke) : null, held = Math.max(0, ...rows.map(r => r.held));
  // La referencia prudente es la mayor pérdida aguantada que quede por debajo de la primera venta
  const asked = games.flatMap(g => { const e = byId(g.id), p = play(e, amount, g.acts); return Object.keys(g.acts).map(i => p.rows[i].loss); }), safe = least == null ? null : Math.max(0, ...asked.filter(x => x < least - 0.01));
  return { amount, rows, held: r2(held), broke: least, safe: safe == null ? null : r2(safe), mixed: least != null && held > least + 0.01, complete: rows.length === EPISODES.length };
}
// Resultados guardados (los últimos 5): solo montos de práctica
export const results = s => R.cfg(s, 'tolerancia') || [];
export const saveResult = (s, t) => R.setCfg(s, 'tolerancia', [{ date: todayStr(), amount: t.amount, held: t.held, broke: t.broke, safe: t.safe, mixed: t.mixed, rows: t.rows.map(r => ({ id: r.id, broke: r.broke, held: r.held })) }, ...results(s)].slice(0, 5));
// Lleva el resultado al borrador de tus límites. No aprueba nada; null si no hay una referencia
export function draftTolerance(s, t) {
  const v = t.safe; if (v == null || !(v > 0)) return null;
  const act = G.activeLimits(s), d = R.cfg(s, 'riskDraft') || { v: { ...(act?.values || {}) }, a: { ...(act?.answers || {}) } };
  R.setCfg(s, 'riskDraft', { v: { ...d.v, lossTotal: v }, a: { ...d.a, testLoss: t.broke, reaction: t.rows.some(r => r.all) ? 'vendo' : 'parte' } }); return v;
}
