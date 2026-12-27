// Reparto del dinero y escenarios de emergencia. Solo calcula: no mueve dinero, no cambia saldos
// ni metas, y no usa porcentajes. Cada monto sale de algo tuyo: lo que gastas, lo que debes,
// lo que quieres juntar y el orden que elegiste.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
const { r2, todayStr, addDays, diffDays, monthOf, prevMonth, nextMonth } = C;
const pos = n => Math.max(0, n), sum = (a, f = x => x) => r2(a.reduce((x, y) => x + f(y), 0));
const median = l => { if (!l.length) return null; const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return r2(a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2); };
const $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// Meses completos necesarios. Son criterios de esta app, no reglas del mercado: con menos de 3 no se ve
// si un mes fue normal; con menos de 6 todavía faltan los pagos que llegan de vez en cuando.
export const MIN_MONTHS = 3, GOOD_MONTHS = 6;

// ---------- Tu historial ----------
export function record(s, asOf = todayStr(), n = 12) {
  const own = C.liveTx(s).filter(t => ['gasto', 'ingreso'].includes(t.kind) && t.date <= asOf), first = own.map(t => t.date).sort()[0], rows = [];
  if (first) {
    // El primer mes solo cuenta si se registró desde el principio
    const from = +first.slice(8) <= 3 ? monthOf(first) : nextMonth(monthOf(first));
    for (let ym = prevMonth(monthOf(asOf)), i = 0; i < n && ym >= from; i++, ym = prevMonth(ym)) {
      const m = C.monthStats(s, ym), need = sum(Object.entries(m.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1]);
      rows.unshift({ ym, income: m.income, need, fun: r2(m.expense - need), expense: m.expense, by: m.incByCat, empty: !m.income && !m.expense });
    }
  }
  const l = rows.filter(r => !r.empty), inc = l.map(r => r.income), src = {};
  for (const r of l) for (const [k, v] of Object.entries(r.by)) src[k] = r2((src[k] || 0) + v / l.length);
  const sources = Object.entries(src).map(([name, avg]) => ({ name, avg: r2(avg) })).sort((a, b) => b.avg - a.avg);
  return {
    months: l.length, empty: rows.length - l.length, rows: l, sources,
    income: l.length ? { low: Math.min(...inc), mid: median(inc), high: Math.max(...inc) } : null, zero: inc.filter(x => !(x > 0)).length,
    need: median(l.map(r => r.need)), needHigh: l.length ? Math.max(...l.map(r => r.need)) : null, fun: median(l.map(r => pos(r.fun))), funLow: l.length ? pos(Math.min(...l.map(r => r.fun))) : null,
    // Gasto más grande que registraste: referencia para imaginar un imprevisto
    biggest: own.filter(t => t.kind === 'gasto' && t.date > addDays(asOf, -365)).sort((a, b) => b.amt - a.amt)[0] || null
  };
}
// Promedio mensual de tus ingresos y gastos fijos dados de alta
export function fixed(s, kind, asOf = todayStr()) {
  const l = s.recurring.filter(r => !r.del && r.active && r.kind === kind);
  return l.length ? sum(l, r => r.amt * C.occurrences({ ...r, start: null }, addDays(asOf, 1), addDays(asOf, 365)).length / 12) : null;
}
const monthsTo = (d, asOf) => Math.max(1, Math.ceil(diffDays(asOf, d) / 30.4));
// Lo que ya debes cada mes, aparte de lo indispensable
export function duties(s, asOf = todayStr(), lay = K.layers(s, asOf)) {
  const l = [], end = addDays(asOf, 31);
  for (const a of s.accounts) if (a.type === 'credito' && !a.archived) { const c = C.cardStatus(s, a.id, asOf), m = sum(c.upcoming.filter(u => u.cut > c.nextCut && u.cut <= addDays(c.nextCut, 31)), u => u.amt); if (m > 0) l.push({ name: `Mensualidades de ${a.name}`, amt: m }); }
  for (const x of lay.short.filter(x => x.purpose === 'compromiso')) { const c = lay.commits.find(q => q.name === x.name), n = c && c.date > end ? monthsTo(c.date, asOf) : 1; l.push({ name: x.name, amt: r2(x.missing / n), months: n, once: true }); }
  return { list: l, total: sum(l, x => x.amt), monthly: sum(l.filter(x => !x.once), x => x.amt) };
}

// ---------- Preferencias (las eliges tú; nada viene elegido) ----------
export const GOALS = {
  emergencias: 'Completar mi fondo de emergencia',
  metas: 'Mis metas con fecha',
  crecimiento: 'Hacer crecer mi patrimonio',
  oportunidades: 'Tener efectivo para oportunidades',
  disfrutar: 'Disfrutar mi dinero hoy'
};
export const PRESETS = [
  { id: 'seguridad', name: 'Primero la seguridad', order: ['emergencias', 'metas', 'oportunidades', 'crecimiento', 'disfrutar'] },
  { id: 'crecer', name: 'Primero crecer', order: ['emergencias', 'crecimiento', 'metas', 'oportunidades', 'disfrutar'] },
  { id: 'hoy', name: 'Mantener tu vida actual', order: ['disfrutar', 'emergencias', 'metas', 'crecimiento', 'oportunidades'] }
];
export const prefs = s => { const p = R.cfg(s, 'reparto') || {}, order = (p.order || []).filter(k => GOALS[k]); return { order: order.length === Object.keys(GOALS).length ? order : null, pace: p.pace > 0 ? p.pace : null, opp: p.opp > 0 ? p.opp : null, years: p.years > 0 ? p.years : null }; };
export const setPrefs = (s, p) => R.setCfg(s, 'reparto', { ...prefs(s), ...p });

// ---------- Situación ----------
export function situation(s, asOf = todayStr()) {
  const h = record(s, asOf), lay = K.layers(s, asOf), act = G.activeLimits(s), L = act?.values || {}, p = prefs(s), du = duties(s, asOf, lay), missing = [];
  const fi = fixed(s, 'ingreso', asOf), fe = fixed(s, 'gasto', asOf);
  const income = h.income ? { ...h.income, from: 'historial' } : fi > 0 ? { low: fi, mid: fi, high: fi, from: 'fijos' } : null;
  // Lo indispensable: lo mayor entre lo que declaraste y lo que se ve en tus registros
  const need = Math.max(L.essential || 0, h.need || 0, h.months ? 0 : fe || 0) || null;
  const em = G.emergency(s, L, lay), target = R.cfg(s, 'target') || null;
  if (!income) missing.push('Tus ingresos: registra lo que recibes o da de alta un ingreso fijo.');
  else if (h.months < MIN_MONTHS) missing.push(`Historial: ${h.months ? `llevas ${h.months} ${h.months === 1 ? 'mes completo' : 'meses completos'}` : 'aún no hay un mes completo'}. Con ${MIN_MONTHS} se empieza a ver qué es normal y con ${GOOD_MONTHS} aparecen los gastos ocasionales.`);
  else if (h.months < GOOD_MONTHS) missing.push(`Historial: llevas ${h.months} meses completos. Con ${GOOD_MONTHS} aparecen los gastos ocasionales.`);
  if (h.empty) missing.push(`Hay ${h.empty} ${h.empty === 1 ? 'mes sin registros' : 'meses sin registros'}: no se cuentan como meses de ingreso cero.`);
  if (need == null) missing.push('Tus gastos indispensables.');
  if (em.target == null) missing.push('Tu fondo de emergencia: elige un escenario y apruébalo en tus límites.');
  if (!p.order) missing.push('Qué es primero para ti: ordena tus objetivos.');
  if (!target || !p.years) missing.push('Cuánto patrimonio quieres tener y en cuántos años: sin eso no se sabe cuánto hace falta invertir.');
  if (!p.opp) missing.push('Cuánto efectivo quieres tener listo para oportunidades.');
  const state = !income || need == null ? 'sin_datos' : h.months >= GOOD_MONTHS && em.target != null && p.order ? 'completo' : 'provisional';
  return { asOf, h, lay, act, income, need, needFrom: need == null ? null : need === L.essential ? 'declarado' : h.months ? 'historial' : 'fijos', duties: du, em, prefs: p, target, state, missing, fixedIn: fi, fixedOut: fe };
}
// Cuánto pide cada objetivo este mes. null = sin meta definida; no se inventa
function asks(s, z) {
  const { em, lay, prefs: p, target, h } = z, pace = p.pace, per = x => (pace ? r2(Math.min(x, x / pace)) : x), out = {};
  out.emergencias = em.target == null ? { need: null, undefined: true, why: 'Falta elegir tu escenario de emergencia.' } : { need: per(em.missing), why: em.missing > 0 ? `Te faltan ${$(em.missing)}${pace ? `, repartidos en ${pace} meses` : ': lo antes posible'}.` : 'Ya está completo.' };
  const gs = s.goals.filter(g => !g.del && g.cost > (g.saved || 0) && !K.plans(s, 'emergencia').some(e => e.goal === g.id)).map(g => ({ name: g.name, amt: r2((g.cost - (g.saved || 0)) / monthsTo(g.date > z.asOf ? g.date : z.asOf, z.asOf)) }));
  out.metas = { need: sum(gs, g => g.amt), list: gs, why: gs.length ? `${gs.map(g => `${g.name} ${$(g.amt)}`).join(' · ')}, para llegar a tiempo.` : 'No tienes metas pendientes.' };
  const gap = target ? pos(r2(target - lay.patrimonio)) : null;
  out.crecimiento = gap != null && p.years ? { need: r2(gap / (p.years * 12)), why: gap ? `Te faltan ${$(gap)} para tu meta en ${p.years} ${p.years === 1 ? 'año' : 'años'}, sin contar rendimientos.` : 'Ya llegaste a tu meta de patrimonio.' } : { need: null, why: 'Falta una meta con plazo para saber cuánto.' };
  const has = lay.by.oportunidad, lack = p.opp ? pos(r2(p.opp - has)) : null;
  out.oportunidades = lack == null ? { need: null, undefined: true, why: 'No has dicho cuánto quieres tener listo.' } : { need: per(lack), why: lack ? `Te faltan ${$(lack)} de ${$(p.opp)}${pace ? `, repartidos en ${pace} meses` : ''}.` : 'Ya está completo.' };
  out.disfrutar = h.months ? { need: h.fun, why: `Es lo que sueles gastar en lo no indispensable${h.months < MIN_MONTHS ? ', con muy poco historial' : ''}.` } : { need: null, why: 'Aún no se sabe cuánto sueles gastar en ti.' };
  return out;
}
// Reparte un ingreso en orden. La suma siempre es exactamente el ingreso
export function allocate(z, need, income, order) {
  let left = r2(income); const rows = [], take = x => { const v = r2(Math.min(pos(left), x)); left = r2(left - v); return v; };
  const e = take(z.need), d = take(z.duties.total), short = r2(z.need + z.duties.total - e - d);
  for (const k of order) { const q = need[k]; rows.push({ key: k, label: GOALS[k], need: q.need, amt: q.need == null ? 0 : take(q.need), why: q.why }); }
  // Lo que queda: si aún no defines tu fondo de emergencia, ahí primero. Si no, al primer objetivo de tu lista
  // que no tiene un tope; si todos lo tienen, lo decides tú
  if (left > 0) { const open = rows.find(r => r.key === 'emergencias' && r.need == null) || rows.find(r => r.need == null && !need[r.key].undefined); if (open) { open.amt = left; open.rest = true; left = 0; } }
  return { income: r2(income), essential: e, duties: d, short, rows, by: Object.fromEntries(rows.map(r => [r.key, r.amt])), rest: left };
}
export function plan(s, asOf = todayStr()) {
  const z = situation(s, asOf); if (z.state === 'sin_datos') return { ...z, options: [], mine: null };
  const need = asks(s, z), make = (id, name, order) => ({ id, name, order, low: allocate(z, need, z.income.low, order), mid: allocate(z, need, z.income.mid, order) });
  const options = PRESETS.map(p => make(p.id, p.name, p.order)), mine = z.prefs.order ? make('mio', 'Según tu orden', z.prefs.order) : null, m = C.monthStats(s, monthOf(asOf));
  return { ...z, need_: need, options, mine, done: { saved: m.saved, invested: m.invested, income: m.income }, yields: yieldsPlan(s, z, need, z.prefs.order) };
}
// Rendimientos: primero lo que tu capital necesita para no perder valor; luego, tu orden
export function yieldsPlan(s, z, need, order) {
  const d = R.distributable(s, z.asOf), r = R.reinvestNeed(s, z.asOf);
  if (d.available == null) return { available: null, why: d.missing[0] };
  const out = { available: d.available, keep: null, rows: [], why: null, included: !!r.included };
  if (r.need == null) return { ...out, why: r.why };
  let left = d.available; const take = x => { const v = r2(Math.min(left, x)); left = r2(left - v); return v; };
  out.keep = take(r.need); if (!order) return { ...out, left, why: 'Ordena tus objetivos para repartir el resto.' };
  const lack = { emergencias: z.em.missing, oportunidades: z.prefs.opp ? pos(r2(z.prefs.opp - z.lay.by.oportunidad)) : null, crecimiento: z.target ? pos(r2(z.target - z.lay.patrimonio)) : null };
  // Lo que ya está en tu patrimonio no se "invierte otra vez": crecer significa dejarlo ahí
  for (const k of order) if (left > 0 && k !== 'metas') {
    // Sin fondo de emergencia definido no se sabe si sobra: no se propone gastar ni invertir lo que va después
    if (k === 'emergencias' && lack.emergencias == null) { out.why = 'Primero define tu fondo de emergencia: sin él no se sabe si estos rendimientos te sobran.'; break; }
    const v = k === 'disfrutar' ? take(left) : k === 'crecimiento' ? take(need.crecimiento.need == null ? left : pos(r2(need.crecimiento.need - allocate(z, need, z.income.mid, order).by.crecimiento))) : lack[k] == null ? 0 : take(lack[k]); if (v > 0) out.rows.push({ key: k, amt: v }); }
  out.left = left; return out;
}

// ---------- Fondo de emergencia por escenarios ----------
// x: { need, months, unexpected, extraCost, incomeAfter } — lo que no escribas se marca como faltante
export const DURATIONS = [3, 6, 9, 12];
export function emergencyCases(s, x = {}, asOf = todayStr()) {
  const z = situation(s, asOf), { h } = z, need = x.need > 0 ? x.need : z.need, du = z.duties.monthly, inc = z.income?.mid ?? null, main = h.sources[0] || null, one = x.unexpected > 0 ? x.unexpected : 0, has = z.em.has, cases = [];
  if (!(need > 0)) return { z, need: null, cases, has, missing: ['Tus gastos indispensables al mes.'] };
  const base = r2(need + du), add = (id, name, gap, once, why, lack = null) => cases.push({ id, name, gap: lack ? null : r2(pos(gap)), once: once || 0, why, lack, at: lack ? [] : DURATIONS.map(m => ({ m, amt: r2(pos(gap) * m + (once || 0)) })), lasts: lack ? null : has < (once || 0) ? 0 : pos(gap) > 0 ? pos(has - (once || 0)) / gap : null });
  if (main && h.sources.length) { const left = pos(r2(sum(h.sources, x => x.avg) - main.avg)); add('parcial', 'Pierdes tu ingreso principal', base - left, 0, h.sources.length > 1 ? `Dejas de recibir "${main.name}" (${$(main.avg)} al mes en promedio) y te quedan unos ${$(left)}.` : `"${main.name}" es tu única fuente registrada: perderla equivale a quedarte sin ingresos.`); }
  else add('parcial', 'Pierdes tu ingreso principal', 0, 0, '', 'Falta registrar de dónde vienen tus ingresos.');
  add('total', 'Te quedas sin ingresos', base, 0, `Pagarías ${$(need)} de gastos indispensables${du ? ` y ${$(du)} de mensualidades` : ''} cada mes.`);
  if (h.months >= 2) add('malos', 'Se repite tu peor mes de ingresos', base - h.income.low, 0, `Tu mes más bajo registrado fue de ${$(h.income.low)}.`); else add('malos', 'Se repite tu peor mes de ingresos', 0, 0, '', 'Faltan al menos 2 meses completos de registros.');
  if (one) add('imprevisto', 'Sin ingresos y además un gasto imprevisto', base, one, `Lo anterior más ${$(one)} de una sola vez.`); else add('imprevisto', 'Sin ingresos y además un gasto imprevisto', 0, 0, '', 'Escribe cuánto costaría un imprevisto para ti.');
  const change = x.extraCost > 0 || x.incomeAfter != null; if (change) { const after = x.incomeAfter ?? inc ?? 0; add('cambio', 'Cambian tus circunstancias', base + (x.extraCost || 0) - after, one, `Gastarías ${$(r2(need + (x.extraCost || 0)))} indispensables y recibirías ${$(after)} al mes.`); } else add('cambio', 'Cambian tus circunstancias', 0, 0, '', 'Escribe cuánto más gastarías o cuánto recibirías.');
  return { z, need, duties: du, has, cases, missing: [] };
}
// Convierte un escenario en meses de gastos indispensables, que es como se aprueba en tus límites
export const asMonths = (need, amt) => (need > 0 ? Math.ceil(r2(amt / need) * 2) / 2 : null);
// Deja el escenario en el borrador de tus límites. No aprueba nada
export function draftEmergency(s, need, amt) {
  const act = G.activeLimits(s), d = R.cfg(s, 'riskDraft') || { v: { ...(act?.values || {}) }, a: { ...(act?.answers || {}) } }, months = asMonths(need, amt);
  R.setCfg(s, 'riskDraft', { v: { ...d.v, essential: r2(need), emergencyMonths: months }, a: { ...d.a } }); return months;
}
