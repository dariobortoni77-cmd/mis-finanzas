// Portafolio virtual. Cada idea entra con el mismo dinero ficticio al cierre de la sesión SIGUIENTE a la que se detectó, con comisión, diferencial,
// dólar, dividendos e impuestos estimados. Las cuentas de cada posición las hace N3 (mercado/rendimiento.js).
import { view, shift, days, r2 } from './datos.js';
import { instrument } from '../mercado/instrumentos.js';
import { position, cetes as cetesOf, measure } from '../mercado/rendimiento.js';
import { sha256 } from '../diario.js';
import { INDEX } from './mundo.js';
import { COSTOS } from './reglas.js';
export const BENCH = { sp: 'ETF del S&P 500', cetes: 'CETES', origen: 'Dejar el dinero donde estaba' };
const seriesOf = (ix, key) => ix.series(key) || { d: [], v: [] }, low = (d, x) => { let a = 0, b = d.length; while (a < b) { const m = (a + b) >> 1; if (d[m] < x) a = m + 1; else b = m; } return a; }; // primer lugar con fecha >= x
const fixAt = (ix, d) => { const s = ix.macro('fix'), n = low(s.d, shift(d, 1)); return n && days(s.d[n - 1], d) <= 7 ? s.v[n - 1] : null; };

// Una inversión de "date" a "to". asOf: hasta dónde hay datos. Nunca mira después de asOf.
export function trade(ix, { key, date, to, amt = 10000, asOf, costs = COSTOS, exit = true }) {
  const s = seriesOf(ix, key), i = low(s.d, shift(date, 1)), [symbol, market] = key.split(':'), end = to < asOf ? to : asOf, none = (status, why) => ({ status, why, key, amt });
  const ev = ix.st.events[key] || {}, gone = ev.gone && ev.gone.date <= end ? ev.gone : null;
  if (i >= s.d.length || s.d[i] > end || days(date, s.d[i]) > 10) return days(date, end) > 10 || i >= s.d.length && gone ? none('sin_entrada', 'No hubo precio para entrar en los 10 días siguientes.') : none('espera', 'Entra al cierre de la siguiente sesión.');
  const start = s.d[i], f0 = market === 'US' ? fixAt(ix, start) : 1; if (!f0) return none('sin_entrada', 'Faltó el tipo de cambio del día de entrada.');
  let j = low(s.d, shift(end, 1)) - 1, last = s.d[j], priced = s.d[j], price = s.v[j], close = end, status = to <= asOf ? 'cerrada' : 'abierta', range = null;
  const splits = (ev.splits || []).filter(x => x.date > start && x.date <= end), cost = costs.fee * (1 + costs.iva) + costs.spread / 2;
  if (gone) { close = gone.date; status = 'salio'; if (gone.value != null) { price = gone.value; priced = close; } else { range = { best: price }; price = 0; status = 'sin_resolver'; } } // sin saber cuánto se recuperó, cuenta como pérdida total
  else if (days(last, end) > 10) {
    const all = seriesOf(ix, INDEX), n = low(all.d, shift(end, 1)); if (key === INDEX || !n || days(all.d[n - 1], end) > 10) return none('sin_dato', 'Faltan los precios recientes de todo el mercado.'); // falló la fuente, no la empresa
    range = { best: price }; price = 0; close = last; status = 'sin_resolver'; }
  const f1 = market === 'US' ? fixAt(ix, close) : 1; if (!f1) return none('sin_dato', 'Falta el tipo de cambio de cierre.');
  const qty = amt / (s.v[i] * f0 * (1 + cost)), fee = qty * s.v[i] * cost, at = d => splits.filter(x => x.date <= d).reduce((q, x) => q * x.to / x.from, qty);
  const divs = (ev.dividends || []).filter(x => x.ex > start && x.ex <= close).map(x => ({ type: 'dividendo', date: x.ex, gross: at(shift(x.ex, -1)) * x.amount, tax: at(shift(x.ex, -1)) * x.amount * costs.div, fx: market === 'US' ? fixAt(ix, x.ex) || f0 : 1 }));
  const { ins } = instrument({ symbol, market, kind: 'accion' }), calc = px => {
    const p = position(ins, [{ type: 'compra', date: start, qty, price: s.v[i], fee, fx: f0 }, ...divs], { splits, price: Math.max(px, 1e-9), priceDate: priced, asOf: close, fix: { [close]: f1 } }); if (!p.ok) return p;
    const out = exit && status !== 'sin_resolver' ? p.value * (status === 'salio' ? 0 : cost) : 0, tax = exit ? Math.max(0, p.value - out - amt) * costs.gain : 0;
    return { ...p, exitCost: out, gainTax: tax, final: p.net - out - tax };
  };
  const p = calc(price); if (!p.ok) return none('sin_dato', p.why);
  const out = { status, key, amt, start, end: close, days: days(start, close), entry: s.v[i], price, fx0: f0, fx1: f1, qty, ret: p.final / amt, net: r2(p.final), parts: { precio: p.asset, dolar: p.fx, dividendos: p.divs, impuestos: r2(-p.tax - p.gainTax), comisiones: r2(-p.fees - p.exitCost) } };
  if (range) { const b = calc(range.best); out.best = b.ok ? b.final / amt : null; out.why = 'No se sabe cuánto se recuperó. Cuenta como pérdida total hasta confirmarlo.'; }
  return out;
}
// CETES con el mismo dinero y las mismas fechas, menos la retención estimada
export function cetes(ix, from, to, costs = COSTOS) {
  const memo = ix.cetesMemo ||= new Map(), k = from + to + costs.isr; if (memo.has(k)) return memo.get(k);
  const s = ix.macro('cetes28'), a = low(s.d, shift(from, -30)), b = low(s.d, shift(to, 1)), o = {}; for (let i = a; i < b; i++) o[s.d[i]] = s.v[i];
  const c = days(from, to) > 0 ? cetesOf(o, from, to) : { value: 0 }, r = c ? c.value - costs.isr * days(from, to) / 365 : null; memo.set(k, r); return r;
}
const rateFor = (rate, n) => (1 + rate / 100) ** (n / 365) - 1;

// Resultado de una idea a un plazo, contra las tres alternativas en las mismas fechas
export function outcome(ix, idea, { asOf, horizon = 365, amt = 10000, costs = COSTOS, originRate = 0 } = {}) {
  if (idea.kind === 'tasa') {
    const to = shift(idea.date, Math.min(horizon, idea.days)), end = to < asOf ? to : asOf, n = days(idea.date, end), ret = rateFor(idea.toRate, n), was = rateFor(idea.fromRate, n);
    return { status: to <= asOf ? 'cerrada' : 'abierta', amt: idea.amt, start: idea.date, end, days: n, ret, net: r2(idea.amt * ret), bench: { sp: null, cetes: cetes(ix, idea.date, end, costs), origen: was }, vs: { sp: null, cetes: null, origen: ret - was }, extra: r2(idea.amt * (ret - was)) };
  }
  const to = shift(idea.date, horizon), t = trade(ix, { key: idea.key, date: idea.date, to, amt, asOf, costs }); if (t.ret == null) return { ...t, bench: {}, vs: {} };
  // Si salió de la bolsa antes del plazo, las alternativas siguen corriendo hasta el plazo; lo recuperado se queda en efectivo
  const end = to < asOf ? to : asOf, sp = trade(ix, { key: INDEX, date: idea.date, to: end, amt, asOf, costs }), bench = { sp: sp.ret ?? null, cetes: cetes(ix, t.start, end, costs), origen: rateFor(idea.originRate ?? originRate, days(t.start, end)) };
  return { ...t, bench, vs: Object.fromEntries(Object.entries(bench).map(([k, b]) => [k, b == null ? null : t.ret - b])) };
}

// Valor diario en pesos de una posición (con dividendos netos, antes de costos de salida): para caídas y variación
export function curve(ix, { key, date, to, amt = 10000, asOf, costs = COSTOS }) {
  const t = trade(ix, { key, date, to, amt, asOf, costs, exit: false }); if (!t.start) return { t, list: [] };
  const s = seriesOf(ix, key), ev = ix.st.events[key] || {}, list = [], F = ix.macro('fix'); let q = t.qty, cash = 0, fi = low(F.d, t.start), f = t.fx0;
  const sp = new Map((ev.splits || []).map(x => [x.date, x])), dv = new Map((ev.dividends || []).map(x => [x.ex, x]));
  for (let i = low(s.d, t.start); i < s.d.length && s.d[i] <= t.end; i++) {
    const d = s.d[i]; while (fi < F.d.length && F.d[fi] <= d) f = F.v[fi++];
    if (d > t.start) { const x = dv.get(d); if (x) cash += q * x.amount * (1 - costs.div) * f; const y = sp.get(d); if (y) q *= y.to / y.from; }
    list.push({ date: d, value: q * s.v[i] * f + cash });
  }
  if (['salio', 'sin_resolver'].includes(t.status) && list.length) { const e = list.at(-1), v = q * t.price * t.fx1 + cash; if (e.date === t.end) e.value = v; else list.push({ date: t.end, value: v }); }
  return { t, list };
}
export function risk(list) { // el valor puede llegar a cero: caída del 100%
  if (list.length < 2) return { drop: null, vol: null, why: 'Hay muy pocos días.' }; let top = list[0].value, drop = 0, from = list[0].date, worst = null; for (const x of list) { if (x.value > top) { top = x.value; from = x.date; } const y = x.value / top - 1; if (y < drop) { drop = y; worst = { from, to: x.date }; } }
  const m = list.every(x => x.value > 0) ? measure(list, days(list[0].date, list.at(-1).date) + 1) : { ok: false }; return { drop, worst, vol: m.ok ? m.vol ?? null : null, why: m.ok ? m.limits?.at(-1) : null };
}

// Un portafolio completo: cupos iguales, sin deuda, el efectivo gana CETES. Lo que no cupo se cuenta, no se esconde.
export function fund(ix, list, { start, asOf, capital = 100000, slots = 10, horizon = 365, costs = COSTOS }) {
  const D = seriesOf(ix, INDEX).d, a = low(D, start), b = low(D, shift(asOf, 1)), queue = [...list].filter(i => i.key).sort((x, y) => x.date.localeCompare(y.date) || (sha256(x.id || x.key) < sha256(y.id || y.key) ? -1 : 1)); // el orden de entrada no depende de la calificación
  let cash = capital, held = [], qi = 0, skipped = 0, entered = 0, paid = 0; const out = [], R = ix.macro('cetes28'); let prev = null;
  for (let i = a; i < b; i++) {
    const d = D[i]; if (prev) { const k = low(R.d, shift(d, 1)), r = k ? R.v[k - 1] : 0; cash *= 1 + Math.max(0, r / 100 - costs.isr) * days(prev, d) / 365; } prev = d;
    for (const h of held) while (h.n < h.list.length && h.list[h.n].date <= d) h.now = h.list[h.n++].value;
    for (const h of held.filter(h => h.end <= d)) { cash += h.amt * (1 + h.ret); held = held.filter(x => x !== h); }
    while (qi < queue.length && queue[qi].date < d) {
      const q = queue[qi++], worth = cash + held.reduce((t, h) => t + h.now, 0), amt = Math.min(cash, worth / slots); if (held.length >= slots || amt < worth / slots * .5) { skipped++; continue; }
      const o = { key: q.key, date: q.date, to: shift(q.date, horizon), amt, asOf, costs }, t = trade(ix, o); if (!t.start) { skipped++; continue; }
      const c = curve(ix, o); entered++; cash -= amt; held.push({ key: q.key, amt, list: c.list, n: 0, now: amt, ret: t.ret, end: ['abierta', 'espera'].includes(t.status) ? '9999' : t.end }); const h = held.at(-1); while (h.n < h.list.length && h.list[h.n].date <= d) h.now = h.list[h.n++].value;
    }
    out.push({ date: d, value: cash + held.reduce((t, h) => t + h.now, 0) });
  }
  return { list: out, entered, skipped, open: held.length, ret: out.length ? out.at(-1).value / capital - 1 : null, ...risk(out) };
}
export function benchFund(ix, which, { start, asOf, capital = 100000, rate = 0, costs = COSTOS }) {
  if (which === 'sp') { const c = curve(ix, { key: INDEX, date: shift(start, -1), to: asOf, amt: capital, asOf, costs }); return { list: c.list, ret: c.list.length ? c.list.at(-1).value / capital - 1 : null, ...risk(c.list) }; }
  const D = seriesOf(ix, INDEX).d.slice(low(seriesOf(ix, INDEX).d, start), low(seriesOf(ix, INDEX).d, shift(asOf, 1))), R = ix.macro('cetes28'); let v = capital, p = null; const list = D.map(d => { if (p) { const k = low(R.d, shift(d, 1)), r = which === 'cetes' ? Math.max(0, (k ? R.v[k - 1] : 0) / 100 - costs.isr) : rate / 100; v *= 1 + r * days(p, d) / 365; } p = d; return { date: d, value: v }; });
  return { list, ret: list.length ? v / capital - 1 : null, ...risk(list) };
}
