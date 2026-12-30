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
// Ingresos: solo los que se repiten definen un mes bajo, un mes típico y tu ingreso principal. Los de una sola vez van aparte.
// Compras a meses: mientras las pagas cuentan por mensualidad (duties); las ya terminadas, repartidas en sus meses.
export function record(s, asOf = todayStr(), n = 12) {
  const live = C.liveTx(s), own = live.filter(t => ['gasto', 'ingreso'].includes(t.kind) && t.date <= asOf && C.esMio(s, t)), first = own.map(t => t.date).sort()[0], rows = [], once = C.extraIncome(s, asOf), ended = {};
  // Lo devuelto de una compra a meses se quita de sus propias mensualidades, no del mes en que te lo regresaron
  const hoy = { ...s, tx: live.filter(t => t.date <= asOf) }, plan = {}, dePlan = t => (plan[t.acc] ||= C.planMsi(hoy, t.acc)), aMeses = new Map();
  for (const t of own) if (t.kind === 'gasto' && t.msi > 1) { const a = s.accounts.find(x => x.id === t.acc), l = a ? C.msiSchedule(a, t) : [], queda = l.length ? 1 - (dePlan(t).vuelto.get(t.id) || 0) / t.amt : 0; if (queda > 1e-6 && l.at(-1).cut <= C.nextCut(a, asOf)) for (const x of l) { const m = monthOf(x.cut); (ended[m] ||= []).push({ cat: t.cat, amt: r2(x.amt * queda), n: C.esNec(s, t) }); } }
  for (const r of live) if (r.kind === 'reembolso' && r.date <= asOf && s.accounts.find(a => a.id === r.acc)?.type === 'credito') { const v = dePlan(r).deMsi.get(r.id); if (v) aMeses.set(r, v); }
  if (first) {
    // El primer mes solo cuenta si se registró desde el principio
    const from = +first.slice(8) <= 3 ? monthOf(first) : nextMonth(monthOf(first));
    for (let ym = prevMonth(monthOf(asOf)), i = 0; i < n && ym >= from; i++, ym = prevMonth(ym)) {
      const m = C.monthStats(s, ym), by = { ...m.byCat }, inc = { ...m.incByCat }; let extra = 0, nec = m.need;
      for (const t of m.txs) if (t.msi > 1) { by[t.cat] -= t.amt; if (C.esNec(s, t)) nec -= t.amt; }
      for (const [t, v] of aMeses) if (monthOf(t.date) === ym) { by[t.cat] = (by[t.cat] || 0) + v; if (C.esNec(s, t)) nec += v; }
      for (const x of ended[ym] || []) { by[x.cat] = (by[x.cat] || 0) + x.amt; if (x.n) nec += x.amt; }
      for (const t of own) if (once.has(t.id) && monthOf(t.date) === ym && inc[t.cat] > 0 && (C.blockOf(s, t.acc) !== 'patrimonio' || /^Negocio|Sueldo|Apoyo/.test(t.cat || ''))) { inc[t.cat] = r2(inc[t.cat] - t.amt); extra = r2(extra + t.amt); }
      const all = sum(Object.values(by)), need = r2(nec);
      rows.unshift({ ym, income: r2(m.income - extra), extra, direct: m.direct, need, fun: r2(all - need), expense: all, by: inc, empty: !m.income && !m.expense });
    }
  }
  const l = rows.filter(r => !r.empty), inc = l.map(r => r.income), src = {}, seen = {};
  for (const r of l) for (const [k, v] of Object.entries(r.by)) if (v > 0) { src[k] = r2((src[k] || 0) + v / l.length); seen[k] = (seen[k] || 0) + 1; }
  const sources = Object.entries(src).map(([name, avg]) => ({ name, avg: r2(avg), months: seen[name] })).sort((a, b) => b.avg - a.avg);
  // Si la mitad de los meses o más no recibes nada, la mediana es cero y no describe tu ingreso: se usa el promedio y se dice
  const avg = l.length ? r2(sum(inc) / l.length) : 0, mid = median(inc), odd = l.length > 0 && !(mid > 0) && avg > 0;
  return {
    months: l.length, empty: rows.length - l.length, rows: l, sources,
    // Ingreso principal: el mayor de los que llegan en la mayoría de los meses; si ninguno llega así, el mayor
    main: sources.find(x => x.months > l.length / 2) || sources[0] || null,
    income: l.length ? { low: Math.min(...inc), mid: odd ? avg : mid, high: Math.max(...inc), avg, irregular: odd } : null, zero: inc.filter(x => !(x > 0)).length,
    guess: once.guess, extra: sum(l, r => r.extra), extraGuessed: own.some(t => once.has(t.id) && t.once == null), direct: median(l.map(r => r.direct)) || 0,
    need: median(l.map(r => r.need)), needHigh: l.length ? Math.max(...l.map(r => r.need)) : null, fun: median(l.map(r => pos(r.fun))), funLow: l.length ? pos(Math.min(...l.map(r => r.fun))) : null,
    // Gasto más grande que registraste: referencia para imaginar un imprevisto
    biggest: own.filter(t => t.kind === 'gasto' && t.date > addDays(asOf, -365)).sort((a, b) => b.amt - a.amt)[0] || null
  };
}
// Promedio mensual de tus ingresos y gastos fijos dados de alta. Uno que empieza después del próximo mes todavía no cuenta
export function fixed(s, kind, asOf = todayStr()) {
  const l = s.recurring.filter(r => !r.del && r.active && C.esMio(s, r) && r.kind === kind && !(r.start > addDays(asOf, 31)));
  return l.length ? sum(l, r => r.amt * C.occurrences({ ...r, start: null }, addDays(asOf, 1), addDays(asOf, 365)).length / 12) : null;
}
const monthsTo = (d, asOf) => Math.max(1, Math.ceil(diffDays(asOf, d) / 30.4));
// Mensualidades sin intereses que siguen, mes por mes (la próxima ya está en tus tarjetas por pagar)
function msiAhead(s, asOf) {
  const list = [], next = [];
  for (const a of s.accounts) if (a.type === 'credito' && !C.delNegocio(a)) { /* archivarla no cancela sus mensualidades */ const c = C.cardStatus(s, a.id, asOf); let queda = a.msiPrev?.length ? Infinity /* las de antes de la app se cuentan como las escribiste */ : Math.min(pos(c.debt), pos(c.msiLater)) /* si pagaste por adelantado, nunca más de lo que debes */; c.upcoming.filter(u => u.cut > c.nextCut).forEach((u, i) => { const x = r2(Math.min(queda, u.amt)); queda = r2(queda - x); if (!(x > 0)) return; next[i] = r2((next[i] || 0) + x); if (!i) list.push({ name: `Mensualidades de ${a.name}`, amt: x }); }); }
  return { list, next };
}
// Lo que ya debes cada mes, aparte de lo indispensable
export function duties(s, asOf = todayStr(), lay = K.layers(s, asOf)) {
  const { list: l, next } = msiAhead(s, asOf), end = addDays(asOf, 31);
  // La renta y demás fijos indispensables ya están en tus gastos indispensables: aquí solo cuentan los otros
  const extra = sum(C.available(s, asOf).pend.filter(p => p.r.kind === 'gasto' && (s.catClass[p.r.cat] !== 'n' || C.monthOf(p.date) < C.monthOf(asOf))), p => p.amt);
  for (const x of lay.short.filter(x => x.purpose === 'compromiso')) {
    const c = lay.commits.find(q => q.name === x.name), n = c && c.date > end ? monthsTo(c.date, asOf) : 1, miss = !c && x.name === K.PENDING ? Math.min(x.missing, extra) : x.missing;
    if (miss > 0) l.push({ name: x.name, amt: r2(miss / n), months: n, once: true });
  }
  return { list: l, next, total: sum(l, x => x.amt), monthly: sum(l.filter(x => !x.once), x => x.amt) };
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
export const prefs = s => { const p = R.cfg(s, 'reparto') || {}, order = (p.order || []).filter(k => GOALS[k]); return { order: order.length === Object.keys(GOALS).length ? order : null, pace: p.pace > 0 ? p.pace : null, opp: p.opp > 0 ? p.opp : null, years: p.years > 0 ? p.years : null, paceFrom: p.paceFrom || null, yearsFrom: p.yearsFrom || null }; };
const monthNo = d => +d.slice(0, 4) * 12 + +d.slice(5, 7);
// Meses que quedan de un plazo, contando este. 0 = el plazo ya pasó
const monthsLeft = (from, months, asOf) => Math.max(0, monthNo(from || asOf) + Math.round(months) - monthNo(asOf));
// Un plazo corre desde el día en que lo elegiste; solo vuelve a empezar si lo cambias o si ya venció
export function setPrefs(s, p) {
  const q = prefs(s), n = { ...q, ...p }, T = todayStr(), start = (v, old, from, k) => (!(v > 0) ? null : v === old && from && monthsLeft(from, v * k, T) > 0 ? from : T);
  return R.setCfg(s, 'reparto', { ...n, paceFrom: start(n.pace, q.pace, q.paceFrom, 1), yearsFrom: start(n.years, q.years, q.yearsFrom, 12) });
}
// Lo que ya hiciste este mes: apartado para tu fondo u oportunidades, y lo demás que pasaste a ahorro o inversión
function doneNow(s, m, asOf) {
  const ym = monthOf(asOf), f = {}; let saved = pos(m.saved), invested = m.investedNet, cash = pos(m.income);
  for (const p of K.plans(s)) { const x = C.freshOf(p, ym), b = C.blockOf(s, p.acc); if (!(x > 0)) continue; const v = r2(Math.min(x, b === 'ahorro' ? saved : b === 'patrimonio' ? invested : cash)); if (b === 'ahorro') saved = r2(saved - v); else if (b === 'patrimonio') invested = r2(invested - v); else cash = r2(cash - v); f[p.kind] = r2((f[p.kind] || 0) + v); }
  return { emergencias: f.emergencia || 0, oportunidades: f.oportunidad || 0, saved, invested, income: m.income, savedAll: m.saved, investedAll: m.investedNet };
}

// ---------- Situación ----------
export function situation(s, asOf = todayStr()) {
  const h = record(s, asOf), lay = K.layers(s, asOf), act = G.activeLimits(s), L = act?.values || {}, p = prefs(s), du = duties(s, asOf, lay), missing = [];
  const fi = fixed(s, 'ingreso', asOf), fe = fixed(s, 'gasto', asOf);
  const unsure = h.income && !(h.income.high > 0) && h.extraGuessed && !(fi > 0);
  const income = unsure ? null : h.income && (h.income.high > 0 || !(fi > 0)) ? { ...h.income, from: 'historial' } : fi > 0 ? { low: fi, mid: fi, high: fi, avg: fi, irregular: false, from: 'fijos' } : null;
  // Lo indispensable: lo mayor entre lo que declaraste y lo que se ve en tus registros
  const need = Math.max(L.essential || 0, h.need || 0, h.months ? 0 : fe || 0) || null;
  const em = G.emergency(s, L, lay), target = R.cfg(s, 'target') || null;
  if (unsure) missing.push('Falta confirmar tus ingresos: los que registraste parecen de una sola vez. Ábrelos en Movimientos y marca los que se repiten.');
  else if (!income) missing.push('Tus ingresos: registra lo que recibes o da de alta un ingreso fijo.');
  else if (h.months < MIN_MONTHS) missing.push(`Historial: ${h.months ? `llevas ${h.months} ${h.months === 1 ? 'mes completo' : 'meses completos'}` : 'aún no hay un mes completo'}. Con ${MIN_MONTHS} se empieza a ver qué es normal y con ${GOOD_MONTHS} aparecen los gastos ocasionales.`);
  else if (h.months < GOOD_MONTHS) missing.push(`Historial: llevas ${h.months} meses completos. Con ${GOOD_MONTHS} aparecen los gastos ocasionales.`);
  if (h.empty) missing.push(`Hay ${h.empty} ${h.empty === 1 ? 'mes sin registros' : 'meses sin registros'}: no se cuentan como meses de ingreso cero.`);
  if (need == null) missing.push('Tus gastos indispensables.');
  if (income && !(fi > 0) && h.guess?.length) missing.push(`Se tomó ${h.guess.map(c => `"${c}"`).join(' y ')} como tu ingreso habitual porque es lo único que registraste este año. Si fue de una sola vez, ábrelo en Movimientos y márcalo.`);
  if (!unsure && h.extraGuessed && h.extra > 0) missing.push(`Se tomaron ${$(h.extra)} como ingresos de una sola vez y no cuentan como parte de tu mes. Si alguno se repite, ábrelo en Movimientos y márcalo.`);
  // El fondo se calcula con lo que declaraste: si en la realidad gastas más, alcanza para menos meses
  const under = h.months >= MIN_MONTHS && L.essential > 0 && h.need > L.essential * 1.01 ? { declared: L.essential, seen: h.need, target: r2(h.need * (L.emergencyMonths || 0)) } : null;
  if (under) missing.push(`En tus límites pusiste ${$(under.declared)} de gastos indispensables, pero un mes típico tuyo es de ${$(under.seen)}. Con ese gasto tu fondo tendría que ser de ${$(under.target)}.`);
  const loose = sum(lay.rows.filter(r => r.block === 'ahorro' && r.purpose === 'libre'), r => r.amt);
  if (em.missing > 0 && loose > 0) missing.push(`Tienes ${$(loose)} en ahorro sin destino. Si son de tu fondo de emergencia, asígnalos en "Tu dinero": mientras no lo hagas, se seguirá pidiendo completo.`);
  if (em.target == null) missing.push('Tu fondo de emergencia: elige un escenario y apruébalo en tus límites.');
  if (!p.order) missing.push('Qué es primero para ti: ordena tus objetivos.');
  if (!target || !p.years) missing.push('Cuánto patrimonio quieres tener y en cuántos años: sin eso no se sabe cuánto hace falta invertir.');
  if (!p.opp) missing.push('Cuánto efectivo quieres tener listo para oportunidades.');
  const state = !income || need == null ? 'sin_datos' : h.months >= GOOD_MONTHS && em.target != null && p.order ? 'completo' : 'provisional';
  return { asOf, h, lay, act, income, need, needFrom: need == null ? null : need === L.essential ? 'declarado' : h.months ? 'historial' : 'fijos', duties: du, em, under, done: doneNow(s, C.monthStats(s, monthOf(asOf)), asOf), prefs: p, target, state, missing, fixedIn: fi, fixedOut: fe };
}
// Cuánto pide cada objetivo este mes. null = sin meta definida; no se inventa
// credit: lo que ya cubrirían tus rendimientos, para no pedirlo dos veces
function asks(s, z, credit = {}) {
  const { em, lay, prefs: p, target, h, done } = z, left = p.pace ? monthsLeft(p.paceFrom, p.pace, z.asOf) : 0, n = Math.max(1, left), out = {};
  const when = p.pace ? (left > 1 ? `, repartidos en los ${left} meses que quedan` : left === 1 ? ': este mes se cumple tu plazo' : ': el plazo que elegiste ya pasó') : '';
  // Lo de este mes incluye lo que ya apartaste: así el resto de los meses no cambia por ir cumpliendo
  const part = (lack, k) => r2((pos(r2(lack - (credit[k] || 0))) + done[k]) / n), help = k => (credit[k] ? ` ${$(credit[k])} saldrían de tus rendimientos.` : '');
  out.emergencias = em.target == null ? { need: null, undefined: true, why: 'Falta elegir tu escenario de emergencia.' } : { need: part(em.missing, 'emergencias'), why: em.missing > 0 ? `Te faltan ${$(em.missing)}${when || ': lo antes posible'}.${help('emergencias')}` : z.under ? 'Cubre lo que declaraste, pero gastas más que eso.' : 'Ya está completo.' };
  // Solo cuenta lo que de verdad está en tu ahorro y no es de tu fondo
  const gs = s.goals.filter(g => !g.del && !K.plans(s, 'emergencia').some(e => e.goal === g.id)).map(g => ({ g, has: Math.min(g.saved || 0, lay.goals.find(q => q.id === g.id)?.covered || 0) })).filter(x => x.g.cost > x.has).map(({ g, has }) => ({ name: g.name, short: r2((g.saved || 0) - has), amt: r2((g.cost - has) / monthsTo(g.date > z.asOf ? g.date : z.asOf, z.asOf)) }));
  out.metas = { need: sum(gs, g => g.amt), list: gs, why: gs.length ? `${gs.map(g => `${g.name} ${$(g.amt)}`).join(' · ')}, para llegar a tiempo.${gs.some(g => g.short > 0) ? ' Parte de lo que anotaste no está en tu ahorro o ya es de tu fondo.' : ''}` : 'No tienes metas pendientes.' };
  const gap = target ? pos(r2(target - lay.patrimonio)) : null, yl = p.years ? Math.max(1, monthsLeft(p.yearsFrom, p.years * 12, z.asOf)) : 0, inside = sum(lay.rows.filter(r => r.block === 'patrimonio' && r.purpose === 'emergencia'), r => r.amt);
  out.crecimiento = gap != null && p.years ? { need: gap ? r2((gap + done.invested) / yl) : 0, why: gap ? `Te faltan ${$(gap)} para tu meta y quedan ${yl >= 24 ? `${Math.round(yl / 12 * 10) / 10} años` : yl === 1 ? '1 mes' : `${yl} meses`}, sin contar rendimientos.${inside ? ` Tu patrimonio incluye ${$(inside)} de tu fondo.` : ''}${h.direct ? ` Unos ${$(h.direct)} suelen llegar directo ahí.` : ''}` : 'Ya llegaste a tu meta de patrimonio.' } : { need: null, why: 'Falta una meta con plazo para saber cuánto.' };
  const lack = p.opp ? pos(r2(p.opp - lay.by.oportunidad)) : null;
  out.oportunidades = lack == null ? { need: null, undefined: true, why: 'No has dicho cuánto quieres tener listo.' } : { need: part(lack, 'oportunidades'), why: lack ? `Te faltan ${$(lack)} de ${$(p.opp)}${when}.${help('oportunidades')}` : 'Ya está completo.' };
  out.disfrutar = h.months ? { need: h.fun, why: `Es lo que sueles gastar en lo no indispensable${h.months < MIN_MONTHS ? ', con muy poco historial' : ''}.` } : { need: null, why: 'Aún no se sabe cuánto sueles gastar en ti.' };
  return out;
}
// Reparte un ingreso en orden. La suma siempre es exactamente el ingreso
export function allocate(z, need, income, order) {
  const did = z.done || {}; let saved = did.saved || 0, left = r2(income); const rows = [], take = x => { const v = r2(Math.min(pos(left), x)); left = r2(left - v); return v; };
  const e = take(z.need), d = take(z.duties.total), short = r2(z.need + z.duties.total - e - d);
  for (const k of order) { const q = need[k]; rows.push({ key: k, label: GOALS[k], need: q.need, amt: q.need == null ? 0 : take(q.need), why: q.why }); }
  // Lo que queda: si aún no defines tu fondo de emergencia, ahí primero. Si no, al primer objetivo de tu lista
  // que no tiene un tope; si todos lo tienen, lo decides tú
  if (left > 0) { const open = rows.find(r => r.key === 'emergencias' && r.need == null) || rows.find(r => r.need == null && !need[r.key].undefined); if (open) { open.amt = left; open.rest = true; left = 0; } }
  // Lo que ya hiciste este mes se descuenta: lo pasado a ahorro sin etiqueta cuenta primero para tu fondo y luego para tus metas
  const cut = (k, x) => { const r = rows.find(q => q.key === k), v = r2(Math.min(r.amt, x)); r.done = r2((r.done || 0) + v); r.left = r2(r.amt - r.done); return v; };
  for (const r of rows) { r.done = 0; r.left = r.amt; }
  cut('emergencias', did.emergencias || 0); { const r = rows.find(q => q.key === 'emergencias'), v = r2(Math.min(r.left, saved)); r.done = r2(r.done + v); r.left = r2(r.left - v); saved = r2(saved - v); }
  cut('metas', saved); cut('crecimiento', did.invested || 0); cut('oportunidades', did.oportunidades || 0);
  return { income: r2(income), essential: e, duties: d, short, rows, by: Object.fromEntries(rows.map(r => [r.key, r.amt])), todo: Object.fromEntries(rows.map(r => [r.key, r.left])), rest: left };
}
export function plan(s, asOf = todayStr()) {
  const z = situation(s, asOf); if (z.state === 'sin_datos') return { ...z, options: [], mine: null };
  // Primero los rendimientos: lo que ellos cubran, tu ingreso ya no lo pide
  const yields = yieldsPlan(s, z, z.prefs.order), got = k => yields.rows?.find(r => r.key === k)?.amt || 0;
  const need = asks(s, z, { emergencias: got('emergencias'), oportunidades: got('oportunidades') }), make = (id, name, order) => ({ id, name, order, low: allocate(z, need, z.income.low, order), mid: allocate(z, need, z.income.mid, order) });
  const options = PRESETS.map(p => make(p.id, p.name, p.order)), mine = z.prefs.order ? make('mio', 'Según tu orden', z.prefs.order) : null;
  return { ...z, need_: need, options, mine, yields };
}
// Rendimientos: primero lo que tu capital necesita para no perder valor; luego, tu orden
export function yieldsPlan(s, z, order) {
  const d = R.distributable(s, z.asOf), r = R.reinvestNeed(s, z.asOf);
  if (d.available == null) return { available: null, why: d.missing[0] };
  const out = { available: d.available, keep: null, rows: [], why: null, included: !!r.included };
  if (r.need == null) return { ...out, why: r.why };
  let left = d.available; const take = x => { const v = r2(Math.min(left, x)); left = r2(left - v); return v; };
  out.keep = take(r.need); if (!order) return { ...out, left, why: 'Ordena tus objetivos para repartir el resto.' };
  const lack = { emergencias: z.em.missing, oportunidades: z.prefs.opp ? pos(r2(z.prefs.opp - z.lay.by.oportunidad)) : null }, credit = {}, grow = () => { const n = asks(s, z, credit); return n.crecimiento.need == null ? left : pos(r2(n.crecimiento.need - allocate(z, n, z.income.mid, order).by.crecimiento)); };
  // Lo que ya está en tu patrimonio no se "invierte otra vez": crecer significa dejarlo ahí
  for (const k of order) if (left > 0 && k !== 'metas') {
    // Sin fondo de emergencia definido no se sabe si sobra: no se propone gastar ni invertir lo que va después
    if (k === 'emergencias' && lack.emergencias == null) { out.why = 'Primero define tu fondo de emergencia: sin él no se sabe si estos rendimientos te sobran.'; break; }
    const v = k === 'disfrutar' ? take(left) : k === 'crecimiento' ? take(grow()) : lack[k] == null ? 0 : take(lack[k]); if (v > 0) { out.rows.push({ key: k, amt: v }); credit[k] = v; } }
  out.left = left; return out;
}

// ---------- Fondo de emergencia por escenarios ----------
// x: { need, months, unexpected, extraCost, incomeAfter } — lo que no escribas se marca como faltante
export const DURATIONS = [3, 6, 9, 12];
export function emergencyCases(s, x = {}, asOf = todayStr()) {
  const z = situation(s, asOf), { h } = z, need = x.need > 0 ? x.need : z.need, du = z.duties.monthly, next = z.duties.next, inc = z.income?.mid ?? null, main = h.main, one = x.unexpected > 0 ? x.unexpected : 0, has = z.em.has, cases = [];
  if (!(need > 0)) return { z, need: null, cases, has, missing: ['Tus gastos indispensables al mes.'] };
  const base = r2(need + du), month = (gap, k) => pos(r2(gap - du + (next[k] || 0))), cost = (gap, m) => { let t = 0; for (let k = 0; k < m; k++) t += month(gap, k); return r2(t); };
  // Cuánto durarías: mes por mes, porque las mensualidades se van acabando
  const lasts = (gap, cash) => { if (cash < 0) return 0; if (!(month(gap, 0) > 0) && !(month(gap, next.length) > 0)) return null; let left = cash; for (let k = 0; k < 600; k++) { const c = month(gap, k); if (c > left) return k + left / c; left -= c; if (!c && k > next.length) return null; } return 600; };
  const add = (id, name, gap, once, why, lack = null) => cases.push({ id, name, gap: lack ? null : r2(pos(gap)), once: once || 0, why, lack, at: lack ? [] : DURATIONS.map(m => ({ m, amt: r2(cost(gap, m) + (once || 0)) })), lasts: lack ? null : lasts(gap, r2(has - (once || 0))) });
  if (main && h.sources.length) { const left = pos(r2(sum(h.sources, x => x.avg) - main.avg)); add('parcial', 'Pierdes tu ingreso principal', base - left, 0, h.sources.length > 1 ? `Dejas de recibir "${main.name}" (${$(main.avg)} al mes en promedio) y te quedan unos ${$(left)}.` : `"${main.name}" es tu única fuente registrada: perderla equivale a quedarte sin ingresos.`); }
  else add('parcial', 'Pierdes tu ingreso principal', 0, 0, '', 'Falta registrar de dónde vienen tus ingresos.');
  add('total', 'Te quedas sin ingresos', base, 0, `Pagarías ${$(need)} de gastos indispensables${du ? ` y ${$(du)} de mensualidades mientras duren` : ''} cada mes.`);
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
