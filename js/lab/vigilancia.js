// Vigilancia. Cuatro ritmos separados, para mirar todos los días sin recomendar todos los días:
//  · Cada día: precios y acontecimientos de lo que se sigue. Solo avisa si algo se sale de lo normal. Casi siempre dirá "sin novedades".
//  · Cuando un aviso lo justifica: investigación a fondo de esa empresa, comparando con lo que se sabía antes.
//  · Cada semana: revisión de oportunidades de todo el mercado (radar.js).
//  · Cada tres meses: evaluación del desempeño (evaluacion.js). La vigilancia nunca la consulta: no sabe si va ganando o perdiendo.
import { view, shift, days, median } from './datos.js';
import { sheet, metrics, bn } from './ficha.js';
import { scan, universe } from './radar.js';
import { valuesOf } from './reglas.js';
import * as Re from './registro.js';
import * as E from './evaluacion.js';
import { INDEX } from './mundo.js';
const n1 = n => (Math.round(n * 10) / 10).toString().replace('-', '−'), pc = n => (n > 0 ? '+' : '') + n1(n * 100) + '%', sd = l => { const m = l.reduce((t, x) => t + x, 0) / l.length; return Math.sqrt(l.reduce((t, x) => t + (x - m) ** 2, 0) / (l.length - 1)); };

export const VIGILA = {
  z: { v: 4, label: 'Cuántas veces mayor que su variación normal debe ser un movimiento', why: 'Con 4, el puro azar casi nunca avisa. Cada empresa se compara consigo misma y sin contar lo que se movió todo el mercado.' },
  base: { v: 120, label: 'Sesiones para conocer su variación normal', why: 'Unos seis meses: suficiente para medir, sin arrastrar una época distinta.' },
  cut: { v: .1, label: 'Baja del dividendo que cuenta como recorte', why: 'Cambios menores suelen ser redondeo o tipo de cambio.' },
  late: { v: 1.6, label: 'Veces su intervalo normal sin pagar dividendo', why: 'Un pago puede moverse unas semanas; más que eso es una omisión posible.' },
  lost: { v: 7, label: 'Días sin precio para avisar', why: 'Más que cualquier puente. Puede ser una suspensión o una falla de la fuente.' },
  deep: { v: 3, label: 'Investigaciones a fondo por día', why: 'Protege el gasto. Las demás esperan su turno, no se pierden.' },
};
const val = o => ({ ...Object.fromEntries(Object.entries(VIGILA).map(([k, x]) => [k, x.v])), ...o });

// Movimiento desde la última revisión, sin el del mercado y medido contra su propia variación
function move(v, key, since, r, bench = null) {
  const s = v.recent(key, r.base + 90), cut = s.findIndex(x => x.date > since); if (cut < 0) return null; const n = s.length - cut; if (cut < 61) return null;
  const b = bench && new Map(bench.map(x => [x.date, x.value])), ret = (i, j) => { const a = Math.log(s[j].value / s[i].value); return b ? b.get(s[i].date) && b.get(s[j].date) ? a - Math.log(b.get(s[j].date) / b.get(s[i].date)) : null : a; };
  const past = []; for (let i = Math.max(1, cut - r.base); i < cut; i++) { const x = ret(i - 1, i); if (x != null) past.push(x); } if (past.length < 60) return null;
  const x = ret(cut - 1, s.length - 1), k = sd(past); return x == null || !(k > 0) ? null : { total: s.at(-1).value / s[cut - 1].value - 1, own: Math.exp(x) - 1, z: x / (k * Math.sqrt(n)), n, date: s.at(-1).date };
}
const MACRO = { fix: ['El dólar', v => `${n1(v)} pesos`, true], cetes28: ['La tasa de CETES', v => `${v}%`, false] };
function macroMove(ix, v0, v1, id, r) { // cambio contra los cambios normales de los últimos dos años
  const a = v0.macro(id), b = v1.macro(id), s = ix.macro(id); if (!a || !b || a.date === b.date) return null; const [, , rel] = MACRO[id], f = (x, y) => (rel ? Math.log(y / x) : y - x), i1 = s.d.indexOf(b.date), i0 = s.d.indexOf(a.date), past = []; for (let i = Math.max(1, i0 - (rel ? 500 : 104)); i <= i0; i++) past.push(f(s.v[i - 1], s.v[i])); if (past.length < 50) return null;
  const k = sd(past); return k > 0 && Math.abs(f(a.value, b.value)) / (k * Math.sqrt(i1 - i0)) >= r.z ? { from: a.value, to: b.value, date: b.date } : null;
}

// follow: [{ key, name, need? }]. need: precio que le faltaba según la última revisión semanal.
// Todo sale de comparar lo que se sabía en "since" con lo que se sabe en "date": si se corre dos veces, no repite avisos.
export function watch(ix, { since, date, follow, rules = {} }) {
  const r = val(rules), v0 = view(ix, since), v1 = view(ix, date), out = [], add = (f, kind, t, o = {}) => out.push({ id: [f?.key || 'mercado', kind, o.at || date].join('|'), key: f?.key || null, name: f?.name || 'Mercado', kind, t, at: o.at || date, deep: !!o.deep && !!f, level: o.level || 'nota', src: o.src || null });
  const bench = v1.recent(INDEX, r.base + 91), idx = move(v1, INDEX, since, r), blind = follow.filter(f => !v1.price(f.key, r.lost) && !v1.gone(f.key)).length;
  if (idx && Math.abs(idx.z) >= r.z) add(null, 'mercado', `El S&P 500 se movió ${pc(idx.total)}, mucho más de lo normal.`, { at: idx.date, level: 'importante' });
  for (const id in MACRO) { const m = macroMove(ix, v0, v1, id, r); if (m) add(null, id, `${MACRO[id][0]} pasó de ${MACRO[id][1](m.from)} a ${MACRO[id][1](m.to)}.`, { at: m.date, level: 'importante' }); }
  // Si a muchas les falta el precio, falló la fuente: un aviso, no cien
  const down = follow.length >= 5 && blind / follow.length > .2; if (down) add(null, 'fuente', `Faltan los precios de ${blind} de ${follow.length} empresas. La vigilancia de hoy está incompleta.`, { level: 'importante' });
  for (const f of follow) {
    const gone = v1.gone(f.key); if (gone) { if (!v0.gone(f.key)) add(f, 'salida', gone.why === 'compra' ? 'Salió de la bolsa porque la compraron.' : 'Dejó de cotizar.', { at: gone.date, level: 'importante' }); continue; }
    const k0 = v0.facts(f.key), k1 = v1.facts(f.key), src = { filed: k1.filed, end: k1.end };
    if (k1.filed > (k0.filed || '')) {
      const bad = k1.restated.filter(x => x.val < x.first && x.filed > since); if (bad.length) add(f, 'correccion', 'Corrigió a la baja cifras que ya había publicado.', { at: k1.filed, level: 'importante', deep: true, src });
      if (k1.end > k0.end) add(f, 'reporte', `Publicó resultados al ${k1.end}.`, { at: k1.filed, deep: true, src });
    } else if (k1.end && days(k1.end, date) > valuesOf().maxAge && days(k1.end, since) <= valuesOf().maxAge) add(f, 'atraso', `No ha publicado resultados desde los del ${k1.end}.`, { level: 'importante' });
    for (const s of v1.splits(f.key)) if (s.date > since) add(f, 'split', `Dividió sus acciones: ${s.to} por cada ${s.from}. El valor no cambia.`, { at: s.date });
    const D = v1.divs(f.key).map(d => ({ ...d, now: v1.splits(f.key).filter(s => s.date > d.ex).reduce((a, s) => a * s.from / s.to, d.amount) })), d1 = D.at(-1), d0 = D.at(-2);
    if (d1?.ex > since && d0 && d1.now < d0.now * (1 - r.cut) && (d1.type || '') === (d0.type || '')) add(f, 'dividendo', `Bajó su dividendo ${n1((1 - d1.now / d0.now) * 100)}%.`, { at: d1.ex, level: 'importante', deep: true });
    if (D.length >= 5) { const gap = median(D.slice(-5).slice(1).map((d, i) => days(D.slice(-5)[i].ex, d.ex))) * r.late; if (days(d1.ex, date) > gap && days(d1.ex, since) <= gap) add(f, 'sin_dividendo', 'Parece que no pagó su dividendo habitual.', { level: 'importante', deep: true }); }
    const p = v1.price(f.key, r.lost); if (!p) { if (v0.price(f.key, r.lost) && !down) add(f, 'sin_precio', 'Lleva más de una semana sin precio: puede estar suspendida o fallar la fuente.', { level: 'importante' }); continue; }
    const m = move(v1, f.key, since, r, bench); if (m && Math.abs(m.z) >= r.z) add(f, 'precio', `Se movió ${pc(m.total)}${m.n > 1 ? ` en ${m.n} sesiones` : ''}, mucho más de lo normal para ella.`, { at: m.date, level: 'importante', deep: true });
    if (f.need) { const need = v1.splits(f.key).filter(s => s.date > f.since).reduce((a, s) => a * s.from / s.to, f.need), before = v1.priceAt(f.key, since); if (before > need && p.value <= need) add(f, 'umbral', 'Su precio ya cumple la condición que le faltaba en la última revisión.', { at: p.date, deep: true }); }
  }
  const rank = e => (e.level === 'importante' ? 0 : 1); out.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
  return { since, date, checked: follow.length, events: out, quiet: !out.length, incomplete: down };
}

// ---------- Investigación a fondo ----------
// Solo cuentas: qué cambió desde la fecha anterior, a favor y en contra, y qué falta. No concluye "compra" ni "vende".
const ROWS = [['growth1', 'Crecimiento de ventas, 12 meses', x => pc(x), 1, .02], ['op', 'Margen de operación', x => pc(x), 1, .01], ['roic', 'Rendimiento del capital', x => pc(x), 1, .015], ['fcf', 'Flujo de efectivo libre', bn, 1, null], ['lev', 'Años de utilidad para pagar su deuda', x => (x === Infinity ? 'No gana para pagarla' : n1(x)), -1, .3], ['mult', 'Veces su utilidad de operación', n1, 0, 1]];
export function research(ix, member, { since, date, why = [], evidence = [], sect = null }) {
  const v0 = view(ix, since), v1 = view(ix, date), S = sect || universe(v1).sect, a = metrics(v0, member.key).m, s = sheet(v1, member, { sector: S[member.sector] || {}, evidence }), b = s.m, changed = [];
  for (const [k, label, f, good, min] of ROWS) { if (a[k] == null || b[k] == null || a[k] === b[k]) continue; const d = b[k] - a[k]; if (!(Math.abs(d) >= (min ?? Math.abs(a[k]) * .15))) continue; changed.push({ k, label, from: f(a[k]), to: f(b[k]), side: good ? (d > 0) === (good > 0) ? 'favor' : 'contra' : 'neutral' }); }
  const pro = changed.filter(c => c.side === 'favor').length, con = changed.filter(c => c.side === 'contra').length;
  return { key: member.key, name: member.name, sector: member.sector, since, date, why, changed, balance: !changed.length ? 'sin_cambio' : pro && con ? 'mixto' : con ? 'empeora' : pro ? 'mejora' : 'sin_cambio', pro: s.pro.slice(0, 4), con: s.con.slice(0, 4), missing: s.missing, uncertainty: s.uncertainty, sheet: s, note: pro + con ? null : why.some(w => w.kind === 'precio') ? 'Sus números publicados no explican el movimiento. La causa puede estar en una noticia que esta fuente no trae.' : null };
}
export const BALANCE = { mejora: 'Sus números mejoraron', empeora: 'Sus números empeoraron', mixto: 'Unas cosas mejoraron y otras no', sin_cambio: 'Nada importante cambió en sus números' };

// ---------- Ritmos ----------
const monday = d => shift(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)), quarter = d => d.slice(0, 4) + Math.floor((+d.slice(5, 7) - 1) / 3);
export const start = (date, held = []) => ({ lastDay: date, lastWeek: null, lastMonth: null, lastEval: date, queue: [], held, follow: held.map(h => ({ key: h.key, name: h.name, since: h.since || date, held: true })) });
// Solo hacia adelante: si el reloj regresa, no se repite una revisión ya hecha
export function due(state, date) { return { day: date > state.lastDay, week: !state.lastWeek || monday(date) > monday(state.lastWeek), evaluation: quarter(date) > quarter(state.lastEval) }; }
// Lo que se sigue: lo que tienes, las ideas abiertas en el portafolio virtual y las que esperan un mejor precio.
// Las que ya se avisaron salen en "repeated": siguen en la lista mientras les falte algo, con el precio recalculado en cada revisión.
export function followList(lab, sc, date, horizon = 365, held = []) {
  const m = new Map(); for (const h of held) m.set(h.key, { key: h.key, name: h.name, since: h.since, held: true });
  for (const i of Re.ideas(lab)) if (!m.has(i.key) && (i.strategy === 'compuesta' && i.group === 'hoy' && days(i.date, date) <= horizon || i.group === 'propia' && i.key)) m.set(i.key, { key: i.key, name: i.name, since: i.date });
  const put = (i, need, first) => { const o = m.get(i.key); if (!o) m.set(i.key, { key: i.key, name: i.name, since: sc.date, ...(first ? { first } : {}), ...(need ? { need } : {}) }); else if (o.held && need) Object.assign(o, { need, since: sc.date }); }, r = sc?.strategies.compuesta;
  for (const i of r?.vigilar || []) put(i, i.why.length === 1 && i.why[0].price || null, sc.date);
  for (const i of r?.repeated || []) if (i.group === 'vigilar' && i.now === 'vigilar') put(i, i.need, i.since);
  return [...m.values()];
}
// Las que gustan pero están caras: cuánto les falta, desde cuándo se esperan. Sin precio recalculado no se inventa uno.
export function waiting(v, follow) { return follow.filter(f => f.need).map(f => { const need = v.splits(f.key).filter(s => s.date > f.since).reduce((a, s) => a * s.from / s.to, f.need), p = v.price(f.key), filed = v.facts(f.key).filed; return { key: f.key, name: f.name, first: f.first || f.since, need, price: p?.value ?? null, gap: p ? Math.max(0, 1 - need / p.value) : null, ready: !!p && p.value <= need, old: filed > f.since }; }).sort((a, b) => (a.gap ?? 9) - (b.gap ?? 9)); }
// Un día de trabajo. Cada parte devuelve null si no tocaba: así se ve qué se hizo y qué no.
export function runDay(ix, lab, state, date, { evidence = null, rules = {} } = {}) {
  const d = due(state, date), r = val(rules), out = { date, day: null, research: [], waiting: 0, week: null, evaluation: null }; if (!d.day && !d.week) return out;
  const v = view(ix, date), members = new Map(v.members().map(m => [m.key, m])); let sect = null;
  if (d.day) {
    const w = out.day = watch(ix, { since: state.lastDay, date, follow: state.follow, rules }); for (const e of w.events) if (e.deep) { const q = state.queue.find(x => x.key === e.key); if (q) q.why.push(e); else state.queue.push({ key: e.key, since: state.lastDay, why: [e] }); }
    if (w.events.length) Re.logWatch(lab, date, w);
    state.queue = state.queue.filter(q => members.has(q.key)).sort((a, b) => (a.why.some(e => e.level === 'importante') ? 0 : 1) - (b.why.some(e => e.level === 'importante') ? 0 : 1) || a.since.localeCompare(b.since));
    for (const q of state.queue.splice(0, r.deep)) { sect ||= universe(v).sect; out.research.push(research(ix, members.get(q.key), { since: q.since, date, why: q.why, evidence: evidence?.(v, q.key) || [], sect })); } out.waiting = state.queue.length; state.lastDay = date;
  }
  if (d.week) {
    const ev = evidence ? Object.fromEntries([...members.keys()].map(k => [k, evidence(v, k)])) : {}, month = date.slice(0, 7) !== state.lastMonth, sc = scan(v, { past: Re.past(lab, date), evidence: ev, quick: !month });
    if (!month) sc.ranks = {}; // el orden completo y las comparaciones al azar se guardan una vez al mes: basta para evaluarlo y no llena el teléfono
    const s = Re.saveScan(lab, sc); state.lastWeek = date; if (month && !sc.stale) state.lastMonth = date.slice(0, 7); state.follow = followList(lab, sc, date, 365, state.held || []); out.week = { scan: sc, saved: s.ideas };
  }
  if (d.evaluation) { out.evaluation = { order: E.judgeOrder(lab, ix, date), ideas: E.judge(lab, ix, date) }; state.lastEval = date; }
  return out;
}

// ---------- Experimental ----------
// Mientras no esté validado y autorizado (cambios.js), el radar solo alimenta el portafolio virtual y sus textos no pueden pedir una acción.
// Quita de un texto los precios a los que "convendría": en modo experimental podrían leerse como una orden de compra
export const plain = (w, live = false) => (live || w.price == null ? w.change : 'Que cueste menos frente a lo que gana, o que gane más.');
