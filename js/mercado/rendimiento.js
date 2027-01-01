// Cálculos sobre datos ya guardados. Corren en el dispositivo: aquí sí entran cantidades y costos.
import { shift, days } from './instrumentos.js';
import { at } from './consultas.js';
import { casos, sinAclarar } from '../motores/precios.js';
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, sum = l => l.reduce((t, x) => t + x, 0);

// ---------- Serie ----------
// Precio comparable: solo corrige splits. Los dividendos van aparte para no contarlos dos veces.
// Un split anunciado para después del último precio todavía no cuenta.
export const adjust = (px, splits = [], l = Object.keys(px).sort()) => l.map(d => ({ date: d, value: splits.filter(s => s.date > d && s.date <= l.at(-1)).reduce((v, s) => v * s.from / s.to, px[d]) }));

// Saltos sin aclarar, con las mismas reglas que Norte (motores/precios.js, casos): incluye 3 a 2, 4 a 3 y 5 a 4. aclarados: [{ d, tipo: 'mercado', fuente }], lo que confirmaste que sí fue un movimiento real
export function suspicious(series, aclarados = []) {
  return casos({ precios: { X: series.map(x => ({ d: x.date, p: x.value, c: 'MXN', s: 'cierre' })) }, eventos: { X: aclarados } }, 'X').filter(x => sinAclarar([x])).map(x => ({ date: x.d, ratio: x.razon }));
}
// Mide lo que haya. Pedir un año y tener cuatro meses da "cuatro meses", no un año inventado.
export function windowOf(series, wantDays, to = series.at(-1)?.date) {
  if (series.length < 2) return { ok: false, why: 'Hacen falta al menos dos precios.' };
  const from = shift(to, -wantDays), l = series.filter(x => x.date >= from && x.date <= to), before = series.filter(x => x.date < from).at(-1);
  if (before && l[0]?.date !== from && days(before.date, from) <= 7) l.unshift(before);
  if (l.length < 2) return { ok: false, why: 'No hay precios suficientes en ese período.' };
  const span = days(l[0].date, l.at(-1).date), gap = Math.max(...l.slice(1).map((x, i) => days(l[i].date, x.date)));
  return { ok: true, list: l, from: l[0].date, to: l.at(-1).date, days: span, obs: l.length, full: days(from, l[0].date) <= 7, gap };
}
export function measure(series, wantDays, { minObs = 60, aclarados = [] } = {}) {
  const w = windowOf(series, wantDays); if (!w.ok) return w;
  const odd = suspicious(w.list, aclarados); if (odd.length) return { ok: false, why: `Hay un salto con forma de split (${odd[0].ratio}, ${odd[0].date}) sin registro. No se calcula hasta confirmarlo.`, odd };
  const v = w.list.map(x => x.value), change = v.at(-1) / v[0] - 1, limits = []; let top = v[0], drop = 0;
  for (const x of v) { top = Math.max(top, x); drop = Math.min(drop, x / top - 1); }
  const out = { ...w, change, drop, annual: null, vol: null, limits };
  if (!w.full) limits.push(`Pediste ${wantDays} días y solo hay ${w.days}. El resultado es de ese tramo.`);
  if (w.days >= 365) out.annual = (1 + change) ** (365 / w.days) - 1; else limits.push('Menos de un año: no se anualiza.');
  if (w.obs > minObs && w.gap <= 7) { const g = v.slice(1).map((x, i) => Math.log(x / v[i])), m = sum(g) / g.length; out.vol = Math.sqrt(sum(g.map(x => (x - m) ** 2)) / (g.length - 1)) * Math.sqrt(252); } else limits.push(w.gap > 7 ? `Hay un hueco de ${w.gap} días: no se calcula la variación típica.` : `Con ${w.obs} precios no se calcula la variación típica.`);
  return out;
}

// ---------- Posición ----------
// trades: { type:'compra'|'venta', date, qty, price, fee?, fx? }   (precio y comisión en la moneda del instrumento)
//         { type:'dividendo', date, gross, tax?, fx? }             (total recibido, como lo dice el estado de cuenta)
//         { type:'comision', date, amount, fx? }
// mxn(date) → pesos por unidad de la moneda. under(date) y fx(date): solo SIC, para separar el dólar del precio en pesos.
// Resultado exacto por construcción: activo + dólar + diferencia local + dividendos − impuestos − comisiones = neto.
export function position(ins, trades, { splits = [], price, priceDate = null, asOf, fix, under = null }) { // priceDate: día del precio; si hubo un split después, el precio se convierte
  const since = (v, a, b) => splits.filter(s => s.date > a && s.date <= b).reduce((x, s) => x * s.from / s.to, v);
  const usd = ins.cur === 'USD', limits = new Set(), T = { asset: 0, fx: 0, basis: 0, divs: 0, tax: 0, fees: 0 }; let lots = [], paid = 0, got = 0, estFx = false, unsplit = 0, flows = [];
  const rate = (d, given) => { if (!usd) return 1; if (given > 0) return given; const f = at(fix, d); if (!f) return null; estFx = true; return f.value; };
  // p = u · f · b: valor de fuera, dólar y diferencia local
  const parts = (d, p, f) => { if (usd) return { u: p, f, b: 1, sep: true }; if (!ins.under) return { u: p, f: 1, b: 1, sep: true }; const u = at(under, d), x = at(fix, d), w = u && since(u.value, u.date, d); return u && x ? { u: w, f: x.value, b: p / (w * x.value), sep: true } : { u: p, f: 1, b: 1, sep: false }; };
  const close = (q, l, e) => { // una parte del lote pasa de sus condiciones de compra a las de cierre
    if (l.sep && e.sep) { T.asset += q * (e.u - l.u) * l.f * l.b; T.fx += q * e.u * (e.f - l.f) * l.b; T.basis += q * e.u * e.f * (e.b - l.b); }
    else { const v = q * (e.u * e.f * e.b - l.u * l.f * l.b); T.asset += v; unsplit += v; }
  };
  const ORDER = { split: 0, compra: 1, venta: 2, dividendo: 3, comision: 4 }, seq = [...splits.filter(s => s.date <= asOf).map(s => ({ type: 'split', ...s })), ...trades.filter(t => t.date <= asOf)].sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.type] - ORDER[b.type]);
  const held = () => sum(lots.map(l => l.q));
  for (const t of seq) {
    if (t.type === 'split') { for (const l of lots) { l.q *= t.to / t.from; l.u *= t.from / t.to; } continue; }
    const f = rate(t.date, t.fx); if (f == null) return { ok: false, why: `Falta el tipo de cambio del ${t.date}.` };
    const fee = (t.fee || 0) * f; T.fees += fee;
    if (t.type === 'compra') { if (!(t.qty > 0 && t.price > 0)) return { ok: false, why: 'Una compra necesita cantidad y precio.' }; const c = t.qty * t.price * f; lots.push({ q: t.qty, ...parts(t.date, t.price, f) }); paid += c + fee; flows.push([t.date, -(c + fee)]); }
    else if (t.type === 'venta') {
      const h = held(); if (!(t.qty > 0 && t.price > 0) || t.qty > h + 1e-9) return { ok: false, why: `La venta del ${t.date} es de más títulos de los que había.` };
      const e = parts(t.date, t.price, f), k = t.qty / h; for (const l of lots) { close(l.q * k, l, e); l.q *= 1 - k; } lots = lots.filter(l => l.q > 1e-9); // costo promedio, como el resto de la app
      got += t.qty * t.price * f - fee; flows.push([t.date, t.qty * t.price * f - fee]);
    } else if (t.type === 'dividendo') { T.divs += t.gross * f; T.tax += (t.tax || 0) * f; got += (t.gross - (t.tax || 0)) * f - fee; flows.push([t.date, (t.gross - (t.tax || 0)) * f - fee]); if (t.tax == null) limits.add('Un dividendo no tiene la retención capturada: el neto puede ser menor.'); }
    else if (t.type === 'comision') { const c = t.amount * f; T.fees += c; paid += c; flows.push([t.date, -c]); }
    else return { ok: false, why: 'Movimiento no reconocido.' };
  }
  const q = held(); let value = 0;
  if (q > 0) {
    if (!(price > 0)) return { ok: false, why: 'Falta el precio actual.' }; const p0 = price; price = since(price, priceDate || asOf, asOf); if (price !== p0) limits.add('El precio es anterior a un split y se convirtió. Se confirma con el siguiente cierre.');
    const f = usd ? at(fix, asOf)?.value : 1; if (!f) return { ok: false, why: 'Falta el tipo de cambio de hoy.' };
    const e = parts(asOf, price, f); for (const l of lots) close(l.q, l, e); value = q * price * f; if (usd) limits.add('El valor en pesos usa el dólar FIX. Tu casa de bolsa puede aplicar otro al cambiar.');
  }
  const net = value + got - paid;
  if (estFx) limits.add('A un movimiento le falta su tipo de cambio: se usó el FIX de ese día.');
  if (ins.under && Math.abs(unsplit) > 0.005) limits.add('Falta el precio de Estados Unidos o el dólar de alguna fecha: el efecto del dólar va dentro del resultado del activo.');
  if (ins.under && splits.length) limits.add('El split se tomó del valor de Estados Unidos. Confirma en tu estado de cuenta la fecha y los títulos.');
  const first = seq.find(t => t.type === 'compra')?.date, held_ = first ? days(first, asOf) : 0;
  const out = { ok: true, qty: q, value: r2(value), paid: r2(paid), got: r2(got), net: r2(net), separable: !ins.under || Math.abs(unsplit) <= 0.005, days: held_, pct: paid > 0 ? net / paid : null, annual: null, limits: [...limits] };
  for (const k in T) out[k] = r2(T[k]);
  if (held_ >= 365) out.annual = xirr([...flows, [asOf, value]]); else out.limits.push('Menos de un año: no se anualiza.');
  return out;
}
// Rendimiento anual según las fechas en que entró y salió el dinero
export function xirr(flows) {
  if (!flows.some(f => f[1] < 0) || !flows.some(f => f[1] > 0)) return null;
  const t0 = flows.map(f => f[0]).sort()[0], g = r => sum(flows.map(([d, v]) => v / (1 + r) ** (days(t0, d) / 365))); let lo = -0.9999, hi = 1; while (g(hi) > 0 && hi < 1e6) hi *= 2;
  if (g(lo) * g(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2;
}
// Descuenta inflación solo si hay INPC de ambas fechas (dato mensual: hasta 45 días de antigüedad)
export function real(pct, from, to, inpc) { const a = at(inpc, from, 45), b = at(inpc, to, 45); return a && b && a.date !== b.date ? { value: (1 + pct) / (b.value / a.value) - 1, from: a.date, to: b.date } : null; }
// Mismo dinero en CETES durante el mismo tiempo, renovando al vencer con la tasa vigente. Antes de impuestos.
export function cetes(rates, from, to, term = 28) { let d = from, v = 1, n = 0; while (d < to) { const r = at(rates, d, 21); if (!r) return null; const k = Math.min(term, days(d, to)); v *= 1 + r.value / 100 * k / 360; d = shift(d, k); n++; } return { value: v - 1, periods: n }; }
