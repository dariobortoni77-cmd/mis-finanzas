// Motor de rendimientos. Funciones puras y deterministas sobre el estado de la app:
// solo leen los movimientos registrados; ninguna estimación se convierte en dinero.
//
// Ideas que lo sostienen:
//  1. El dinero existe una sola vez. "Capital", "reservado" o "para disfrutar" son etiquetas
//     sobre el mismo patrimonio, nunca se suman a él.
//  2. Margen = lo que vale hoy tu patrimonio − el capital que proteges. Como parte del valor actual,
//     ya descuenta pérdidas y retiros anteriores: un rendimiento no puede repartirse dos veces.
//  3. Una ganancia no realizada es patrimonio, no efectivo: se muestra aparte y no se reparte.
//  4. Si falta un dato se dice; no se supone.
import * as C from './core.js';
const { r2, todayStr, addDays, diffDays, monthStart, monthOf, liveTx, uid, now } = C;

const accById = (s, id) => s.accounts.find(a => a.id === id);
const isPat = a => !!a && a.block === 'patrimonio';
const sum = (a, f = x => x) => r2(a.reduce((x, y) => x + f(y), 0));
const pos = n => Math.max(0, n);

export const wealth = s => (s.wealth ||= C.emptyWealth());
// Parámetros: { clave: { v, date, upd } }
export const cfg = (s, k, def = null) => s.wealth?.cfg?.[k]?.v ?? def;
export const cfgDate = (s, k) => s.wealth?.cfg?.[k]?.date || null;
export function setCfg(s, k, v, date = todayStr()) {
  const w = wealth(s);
  if ((w.cfg[k]?.v ?? null) === (v ?? null) && (w.cfg[k]?.date || null) === date) return;
  w.cfg = { ...w.cfg, [k]: { v: v ?? null, date, upd: now() } };
}
// Qué se protege: 'real' (poder de compra, opción principal) o 'nominal' (los pesos)
export const protectChoice = s => cfg(s, 'protectMode', 'real');
export const inflation = s => (s.settings?.infl?.pct == null ? null : Math.min(100, pos(s.settings.infl.pct)));

// Única puerta para cambiar la inflación desde las pantallas
export function setInflation(s, n) {
  if (n != null && !(n >= 0 && n <= 100)) return 'Escribe una inflación entre 0 y 100%.';
  if ((s.settings.infl?.pct ?? null) !== n) s.settings.infl = n != null ? { pct: n, date: todayStr() } : null;
  return null;
}

// ---------- Historial de datos que mueven cálculos ----------
// Solo crece: { id, at, fact, v } y correcciones { fact, mark, text }. Vive junto a los límites (wealth.limits).
// Un dato que te daría más dinero o más riesgo no aplica de golpe: durante 7 días también cuenta el anterior.
export const HOLD = 7 * 864e5, GRACE = 864e5;
export const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const byKey = new WeakMap();
export function factLog(s) {
  const l = s.wealth?.limits; if (!l) return {};
  if (!byKey.has(l)) { const o = {}; for (const r of l.filter(r => r.fact).sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)))) (o[r.fact] ||= []).push(r); byKey.set(l, o); }
  return byKey.get(l);
}
export const steps = (s, key) => (factLog(s)[key] || []).filter(r => !r.mark);
// Valores anteriores que todavía cuentan. seed: el dato ya existía cuando empezó el historial, no es una captura reciente
export function held(s, key, cur, at = Date.now()) {
  const l = steps(s, key).map(r => ({ v: r.v, at: r.at, seed: r.seed })); if (!l.length) return [];
  if (!same(l.at(-1).v, cur)) l.push({ v: cur ?? null, at });
  const seq = l.filter((r, i) => !i || !same(r.v, l[i - 1].v)), first = seq.findIndex(r => r.v != null), out = [];
  for (let i = 0; i < seq.length - 1; i++) {
    const q = seq[i], left = seq[i + 1].at; if (q.v == null || left + HOLD <= at || same(q.v, cur)) continue;
    const short = !q.seed && left - q.at < GRACE;
    if (short && (i === first || same(seq[i - 1]?.v, cur))) continue;
    if (!out.some(o => same(o.v, q.v))) out.push({ v: q.v, until: left + HOLD }); else out.find(o => same(o.v, q.v)).until = left + HOLD;
  }
  return out;
}
// Pasar de "poder de compra" a "solo los pesos" libera dinero: espera 7 días. Al revés aplica hoy.
export const protectMode = s => (protectChoice(s) === 'nominal' && held(s, 'protect', 'nominal').some(q => q.v === 'real') ? 'real' : protectChoice(s));
// Tramos de inflación: cada cifra cuenta desde el día en que la registraste. Una corrección marcada recalcula
// hacia atrás a los 7 días; arreglar la primera captura en 24 horas también, sin marcarla.
function rates(s, at = Date.now()) {
  const cur = inflation(s), log = factLog(s).infl || [], marks = log.filter(x => x.mark && x.at + HOLD <= at);
  let l = log.filter(r => !r.mark && r.v != null).map(r => ({ id: r.id, at: r.at, seed: r.seed, d: C.ymd(new Date(r.at)), v: r.v }));
  // Cada equipo anota la cifra que ya tenía. Si no coincidían, el pasado se mide con la mayor y la vigente cuenta desde la última
  const seeds = l.filter(r => r.seed); if (seeds.length > 1) { const top = Math.max(...seeds.map(r => r.v)), z = seeds.at(-1), own = cur < top && l.every(r => r.seed) && seeds.some(r => r.v === cur); l = l.filter(r => !r.seed || r === seeds[0]); seeds[0].v = top; if (own) l.push({ id: null, at: z.at, d: z.d, v: cur }); }
  if (!l.length || l.at(-1).v !== cur) l.push({ id: null, at, d: C.ymd(new Date(at)), v: cur });
  if (l.length > 1 && !l[0].seed && l[1].at - l[0].at < GRACE && (l[1].v >= l[0].v || at - l[1].at >= HOLD)) l[0].v = l[1].v;
  for (let i = l.length - 1; i > 0; i--) if (marks.some(m => m.mark === l[i].id && !(l[i].v < l[i - 1].v && l.some(r => r.at > l[i].at && ((r.v > l[i].v && r.at < m.at + HOLD) || (r.v > (l[i - 1].v + l[i].v) / 2 && r.at < m.at + 365 * 864e5)))))) l[i - 1].v = l[i].v; // corregir hacia abajo no vale si pronto subiste la cifra, o si en el año volviste cerca de la anterior
  return l;
}
// Cuánto creció con la inflación entre dos días, usando la cifra vigente en cada tramo
export function inflated(s, since, asOf = todayStr(), at = Date.now()) {
  if (inflation(s) == null) return null;
  const l = rates(s, at); let g = 1;
  for (let i = 0; i < l.length; i++) { const a = i && l[i].d > since ? l[i].d : since, b = i + 1 < l.length && l[i + 1].d < asOf ? l[i + 1].d : asOf; if (b > a) g *= Math.pow(1 + l[i].v / 100, diffDays(a, b) / 365); }
  return g;
}

// ---------- Movimientos que no son capital ni rendimiento claro ----------
// Costos de la cuenta (ISR retenido, comisiones): ajuste negativo marcado. No es gasto personal.
export const COST_SUBS = { isr: 'ISR retenido', comision_cta: 'Comisión de la cuenta' };
const isInitial = t => t.kind === 'ajuste' && (t.sub === 'inicial' || t.sub === 'inicial_rend');
export function costs(s, asOf = todayStr(), from = null) {
  const o = { isr: 0, comision_cta: 0 };
  for (const t of liveTx(s)) if (t.kind === 'ajuste' && t.sub in COST_SUBS && t.date <= asOf && (!from || t.date > from) && isPat(accById(s, t.acc))) o[t.sub] = r2(o[t.sub] - t.amt);
  return { ...o, total: r2(o.isr + o.comision_cta) };
}
const unclassified = (s, asOf) => sum(liveTx(s).filter(t => t.kind === 'ajuste' && !isInitial(t) && !(t.sub in COST_SUBS) && t.date <= asOf && isPat(accById(s, t.acc))), t => t.amt);

// ---------- Posiciones: ganancia no realizada por posición ----------
// basis: 'costo' (costo conocido) | 'registro' (solo se sabe desde que la registraste) | null
const isCashUsd = p => p.ticker === C.CASH_USD;
export function positionGains(s, asOf = todayStr()) {
  return Object.values(C.holdings(s, asOf)).filter(p => p.qty > 0 && isPat(accById(s, p.acc))).map(p => {
    let gain = null, basis = null;
    if (p.unrealized != null) { gain = p.unrealized; basis = 'costo'; }
    else if (p.value != null && p.costPending) {
      if (p.usd.any) { if (p.usd.baseKnown) { gain = r2(p.value - p.usd.baseMxn); basis = 'registro'; } }
      else { gain = r2(p.value - p.cost); basis = 'registro'; }
    }
    return { ticker: p.ticker, acc: p.acc, qty: p.qty, value: p.value ?? p.cost, priced: p.value != null, gain, basis };
  });
}

// ---------- Capital de referencia ----------
// Dinero que entró menos capital que salió (saldos iniciales a su valor al registrarlos).
// Un reembolso mayor a lo gastado desde tu patrimonio es dinero que entró, no rendimiento.
const refunds = (s, asOf) => pos(-C.patrimonyFlows(s, null, asOf).gastosPagados);
const netFlow = (s, asOf, bd = C.patrimonyBreakdown(s, asOf)) => r2(bd.start + bd.newContrib + refunds(s, asOf));
const firstDate = s => liveTx(s).filter(t => isPat(accById(s, t.acc)) || isPat(accById(s, t.to))).map(t => t.date).sort()[0] || null;
export const refHistory = s => (s.wealth?.refs || []).filter(r => !r.del).slice().sort((a, b) => a.at - b.at);
export const activeRef = s => { const r = refHistory(s).at(-1); return r && !r.off ? r : null; };

// La referencia se compara por inversión, sumando las casas de bolsa donde la tengas
const soldIn = (h, tk) => sum(Object.values(h).filter(p => p.ticker === tk).flatMap(p => p.sold), x => x.res);
function perTicker(gains) {
  const m = new Map(); for (const g of gains) { const o = m.get(g.ticker); m.set(g.ticker, !o ? g : { ...o, qty: o.qty + g.qty, value: r2(o.value + g.value), priced: o.priced && g.priced, gain: o.gain == null || g.gain == null ? null : r2(o.gain + g.gain), basis: o.basis === g.basis ? o.basis : o.gain == null || g.gain == null ? null : 'registro' }); }
  return [...m.values()];
}
// Foto del patrimonio en la fecha elegida. Solo hay precios actuales: en una fecha pasada con
// posiciones no se conoce el valor real y no se inventa.
function snapshot(s, date) {
  const bd = C.patrimonyBreakdown(s, date), g = perTicker(positionGains(s, date));
  const today = date === todayStr();
  const known = today ? !bd.estimated : !g.length, h = C.holdings(s, date);
  const soldOf = tk => soldIn(h, tk);
  return {
    // Posiciones cuya ganancia de ese día no se conoce: lo que se venda después no se puede separar
    unknown: Object.fromEntries(g.filter(x => !today || !x.priced || x.gain == null).map(x => [x.ticker, soldOf(x.ticker)])),
    refunds: refunds(s, date), reserved: today ? reserved(s).left : 0,
    flow: netFlow(s, date, bd), adj: unclassified(s, date), cashed: confirmedBetween(s, '0000-01-01', date).total,
    value: known ? bd.value : null, generated: known ? bd.generated : null,
    pos: today ? Object.fromEntries(g.filter(x => x.gain != null).map(x => [x.ticker, { acc: x.acc, qty: x.qty, gain: x.gain, sold: soldOf(x.ticker) }])) : {}
  };
}
// Lo que ya tenías ese día. Una referencia menor no convierte la diferencia en rendimiento: se protege igual.
const had = snap => snap.value ?? r2(snap.flow + pos(snap.adj));
const refStart = ref => Math.max(ref.capital, ref.protect || 0, had(ref.snap));
export function previewReference(s, { date = todayStr(), capital, protect = null }) {
  const errs = [], warns = [];
  const first = firstDate(s);
  if (!first) errs.push('Aún no tienes capital patrimonial registrado.');
  if (!(capital > 0)) errs.push('Escribe un capital de referencia mayor a cero.');
  if (protect != null && !(protect >= 0)) errs.push('El capital a proteger no es válido.');
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '')) errs.push('Falta la fecha.');
  else if (date > todayStr()) errs.push('La fecha no puede ser futura.');
  else if (first && date < first) errs.push(`Tus registros empiezan el ${first}: no se puede medir desde antes.`);
  if (errs.length) return { errs, warns, snap: null, ref: null };
  const snap = snapshot(s, date);
  const ref = { id: 'preview', at: now(), date, capital: r2(capital), protect: protect == null ? null : r2(protect), snap };
  if (snap.value == null) warns.push('En esa fecha tenías inversiones y la app no conoce su precio de entonces: el rendimiento desde esa fecha solo contará lo cobrado y lo vendido.');
  if (protect != null && protect < capital) warns.push('Proteges menos que tu referencia: para no repartir capital como si fuera rendimiento, se usa la referencia como mínimo.');
  const below = pos(r2(had(snap) - Math.max(capital, protect || 0))), $ = n => '$' + n.toLocaleString('es-MX');
  if (below > 0) warns.push(snap.value != null ? `Ese día tenías ${$(had(snap))}. Los ${$(below)} de diferencia no son rendimiento nuevo: también se protegen y no aparecerán como disponibles.` : `Hasta ese día habías puesto ${$(had(snap))}: se protege ese monto, no el menor.`);
  if (snap.reserved > 0) warns.push(`Tienes ${$(snap.reserved)} reservados para disfrutar. La nueva referencia vuelve a protegerlos: úsalos o libéralos antes.`);
  if (snap.value != null && capital > snap.value) warns.push('Tu referencia es mayor que el valor de esa fecha: no habrá margen hasta recuperar la diferencia.');
  // ¿La nueva referencia esconde una pérdida o vuelve "ganancia" lo que era capital?
  const prev = activeRef(s);
  let lowers = 0;
  if (prev) {
    const im = protectMode(s) === 'real' ? inflation(s) : null, a = protectedBase(s, prev, todayStr(), im).total, q = protectedBase(s, ref, todayStr(), im), b = r2(q.flow + Math.max(capital, protect || 0) + q.index);
    if (b < a - 0.01) { lowers = r2(a - b); warns.push(`Queda $${lowers.toLocaleString('es-MX')} por debajo de tu referencia anterior. Esa diferencia no es rendimiento: la referencia anterior se conserva en el historial y sigue contando 7 días.`); }
  }
  const pat = C.patrimony(s);
  if (!pat.histUnknown && protectedBase(s, ref, todayStr()).nominal < pat.netContrib - 0.01) warns.push('Es menor al capital que registraste como aportado. Tu capital histórico conocido sigue mandando.');
  return { errs, warns, snap, ref, lowers, below };
}
// Se agrega al historial; nunca reemplaza ni borra las anteriores, ni toca saldos o movimientos.
export function setReference(s, p) {
  const v = previewReference(s, p);
  if (v.errs.length) return v;
  const ref = { ...v.ref, id: uid(), upd: v.ref.at, note: (p.note || '').trim() || null };
  wealth(s).refs = [...(s.wealth.refs || []), ref];
  s.log.push({ at: ref.at, op: 'referencia', id: ref.id });
  return { ...v, ref };
}
export function clearReference(s) {
  if (!activeRef(s)) return null;
  const at = now(), x = { id: uid(), at, upd: at, off: true, date: todayStr() };
  wealth(s).refs = [...s.wealth.refs, x]; s.log.push({ at, op: 'referencia', id: x.id });
  return x;
}
// Flujos de capital con fecha (para actualizar cada peso por inflación desde que entró)
function datedFlows(s, after, asOf, atCost) {
  const out = [];
  for (const t of liveTx(s)) {
    if (t.date > asOf || (after && t.date <= after)) continue;
    const a = isPat(accById(s, t.acc)), b = isPat(accById(s, t.to));
    if (a && t.kind === 'ajuste' && (t.sub === 'inicial' || (t.sub === 'inicial_rend' && !atCost))) out.push([t.date, t.amt]);
    if (a && t.kind === 'posicion') out.push([t.date, atCost ? (t.cost > 0 ? t.cost : t.valIni || 0) : (t.valIni > 0 ? t.valIni : t.cost || 0)]);
    if (a && t.kind === 'ingreso') out.push([t.date, t.amt]);
    if (t.kind === 'transfer' && b && !a) out.push([t.date, t.amt]);
    if (t.kind === 'transfer' && a && !b && t.sub !== 'retiro_rend') out.push([t.date, -t.amt]);
  }
  return out;
}
// Fracción de lo que tenías en la referencia que sigue sin venderse (0 a 1). Lo comprado después
// se mezcla a costo promedio; una vez vendido, volver a comprar no lo revive.
function heldSince(s, ref, p) {
  const rows = Object.values(C.holdings(s)).filter(x => x.ticker === p.ticker); if (!rows.length) return 0;
  const byDate = (a, b) => a.date.localeCompare(b.date) || a.ts - b.ts, mine = new Set(rows.map(x => x.acc));
  const txs = isCashUsd(p) ? liveTx(s).filter(t => (t.cur === 'USD' && mine.has(t.acc)) || t.kind === 'cambio' && mine.has(t.acc) || (t.kind === 'transfer' && t.usd > 0 && mine.has(t.usdAt === 'to' ? t.to : t.acc))).sort(byDate) : rows.length > 1 ? rows.flatMap(x => x.history).sort(byDate) : rows[0].history;
  const delta = t => {
    if (!isCashUsd(p)) return t.kind === 'venta' ? -t.qty : t.kind === 'compra' || t.kind === 'posicion' ? t.qty : 0;
    const fee = t.feeUSD || 0;
    if (t.kind === 'posicion') return t.ticker === C.CASH_USD ? t.qty : 0;
    if (t.kind === 'cambio') return t.dir === 'mxn2usd' ? t.usd : -t.usd;
    if (t.kind === 'transfer') return t.usdAt === 'to' ? t.usd : -t.usd;
    return t.kind === 'compra' ? -(t.usd + fee) : t.kind === 'comision' ? -t.usd : t.usd - fee;
  };
  let q = 0, f = 1;
  for (const t of txs) { const d = delta(t); if (d < 0 && q > 0 && (t.date > ref.date || (t.ts || 0) > ref.at)) f *= Math.max(0, 1 + d / q); q += d; }
  return Math.min(1, f);
}
// Ganancia no realizada desde la referencia. La que ya formaba parte de la referencia es capital y no se
// descuenta otra vez; si una posición iba perdiendo, recuperarse sin vender tampoco es efectivo.
function unrealizedSince(s, ref, gains0) {
  const gains = perTicker(gains0);
  const v0 = ref.snap.value, all = Object.values(ref.snap.pos), RC = refStart(ref);
  if (v0 == null) return sum(gains, p => pos(p.gain || 0));
  const P = sum(all, p => pos(p.gain)), N = sum(all, p => pos(-p.gain)), part = (x, t) => (t > 0 ? Math.min(1, pos(x) / t) : 0);
  const cP = part(RC - (v0 - P), P), cN = part(RC - v0, N);
  return sum(gains, p => {
    const o = ref.snap.pos[p.ticker]; if (!o) return pos(p.gain || 0);
    return pos((p.gain || 0) - (o.gain > 0 ? o.gain * cP : o.gain * (1 - cN)) * heldSince(s, ref, p));
  });
}
// Al vender algo que ya tenías en la referencia, separa lo que ya habías ganado (o perdido) de lo nuevo.
// prior: parte de lo realizado que es anterior · recovered: pérdida anterior que ya se recuperó
function sinceSplit(s, ref, gains0) {
  const gains = perTicker(gains0), h = C.holdings(s), soldNow = tk => soldIn(h, tk);
  let prior = 0, recovered = 0;
  for (const [tk, o] of Object.entries(ref.snap.pos)) {
    prior += o.gain * (1 - heldSince(s, ref, { ticker: tk, acc: o.acc }));
    const total = r2((gains.find(p => p.ticker === tk)?.gain || 0) + soldNow(tk) - o.sold);
    if (o.gain < 0) recovered += Math.min(-o.gain, pos(total - o.gain));
  }
  // Ventas de posiciones cuyo valor en la referencia no se conoce
  const unknown = sum(Object.entries(ref.snap.unknown), ([tk, before]) => pos(soldNow(tk) - before));
  return { prior: r2(prior), recovered: r2(recovered), unknown };
}
// Capital protegido con una referencia: lo que tenías ese día (o el monto mayor que elijas) + aportaciones − retiros de capital
// Referencias anteriores que todavía cuentan: cambiarla (o quitarla) no libera dinero hasta 7 días después
export function heldRefs(s, at = Date.now()) {
  const l = refHistory(s), now = activeRef(s)?.id;
  // Las que sustituyó un respaldo restaurado también cuentan 7 días
  const back = (cfg(s, 'refsBefore') || []).filter(x => x.at + HOLD > at && x.ref.id !== now && !l.some(r => r.id === x.ref.id)).map(x => ({ ...x.ref, until: x.at + HOLD }));
  return back.concat(l.filter((r, i) => !r.off && l[i + 1] && l[i + 1].at + HOLD > at).map(r => ({ ...r, until: l[l.indexOf(r) + 1].at + HOLD })));
}
export function protectedBase(s, ref, asOf = todayStr(), infl = null) {
  const grow = d => inflated(s, d, asOf);
  const start = refStart(ref);
  const flow = r2(netFlow(s, asOf) - ref.snap.flow);
  const nominal = pos(r2(start + flow));
  let index = 0;
  if (infl != null) {
    index = start * (grow(ref.date) - 1);
    // Cada aportación, desde su propia fecha. Lo que entró el mismo día de la referencia (o se registró
    // después con fecha anterior) no está en datedFlows: cuenta desde la referencia.
    let rest = r2(flow - (refunds(s, asOf) - ref.snap.refunds));
    for (const [d, v] of datedFlows(s, ref.date, asOf, false)) { index += v * (grow(d) - 1); rest -= v; }
    index += rest * (grow(ref.date) - 1);
  }
  return { start, flow, nominal, index: r2(pos(index)), total: r2(nominal + pos(r2(index))) };
}

// ---------- Reservas para disfrutar ----------
// Reservar es apartar con una etiqueta; el dinero sigue en tu patrimonio. Lo reservado baja solo
// cuando de verdad lo retiras (transferencia marcada con fromReserve).
export const reserveList = s => (s.wealth?.reserves || []).filter(r => !r.del);
const reserveUse = t => (t.kind === 'transfer' && t.sub === 'retiro_rend' && t.fromReserve > 0 ? Math.min(t.amt, t.fromReserve) : 0);
export function reserved(s) {
  // En orden: un retiro solo usa lo que estaba reservado en ese momento
  const ev = [...reserveList(s).map(r => [r.at, r.amt, 0]), ...liveTx(s).filter(t => reserveUse(t) && isPat(accById(s, t.acc)) && !isPat(accById(s, t.to))).map(t => [t.ts || 0, 0, reserveUse(t)])].sort((a, b) => a[0] - b[0]);
  let left = 0, used = 0;
  for (const [, add, use] of ev) { const u = Math.min(use, left); used = r2(used + u); left = pos(r2(left + add - u)); }
  return { made: r2(left + used), used, left };
}

// ---------- Rendimiento generado, por origen ----------
export function yields(s, asOf = todayStr()) {
  const bd = C.patrimonyBreakdown(s, asOf), f = C.patrimonyFlows(s, null, asOf), h = Object.values(C.holdings(s, asOf)).filter(p => isPat(accById(s, p.acc)));
  const sold = h.flatMap(p => p.sold), gains = positionGains(s, asOf), k = costs(s, asOf), adj = unclassified(s, asOf);
  const ref = activeRef(s);
  const out = {
    value: bd.value, estimated: bd.estimated,
    interest: f.intereses, dividends: f.dividendos,
    realizedGain: sum(sold, x => pos(x.res)), realizedLoss: sum(sold, x => Math.min(0, x.res)), realizedPending: h.some(p => p.realizedPending),
    unrealizedGain: sum(gains, x => pos(x.gain || 0)), unrealizedLoss: sum(gains, x => Math.min(0, x.gain || 0)), unrealizedPending: [...new Set(gains.filter(x => x.basis !== 'costo').map(x => x.ticker))],
    fx: bd.splitUnknown ? null : bd.fxEffect,
    fees: r2(sum(h, p => p.fees) + k.comision_cta), feesUSD: sum(h, p => p.usd.fees), taxes: k.isr, accFees: k.comision_cta, adj,
    generated: bd.generated, before: bd.histKnown, beforeUnknown: bd.capUnknown,
    withdrawn: r2(f.retirosRend), spentDirect: f.gastosPagados, reinvested: bd.reinvested,
    capKnown: bd.capKnown, start: bd.start, contributed: r2(f.aportaciones + f.ingresosDirectos), capitalOut: f.retirosCap
  };
  // Lo que explica el resultado de tus inversiones (precio y tipo de cambio) es el resto: así todo suma exacto
  out.market = r2(out.generated - out.interest - out.dividends - out.adj + k.total);
  if (ref) {
    const cashed = r2(confirmedBetween(s, '0000-01-01', asOf).total - ref.snap.cashed);
    out.sinceRef = { date: ref.date, generated: ref.snap.generated != null ? r2(bd.generated - ref.snap.generated) : null, cashed, ...sinceSplit(s, ref, gains), contributed: 0, capitalOut: 0 };
    for (const [, v] of datedFlows(s, ref.date, asOf, false)) if (v > 0) out.sinceRef.contributed = r2(out.sinceRef.contributed + v); else out.sinceRef.capitalOut = r2(out.sinceRef.capitalOut - v);
    out.sinceRef.cashedNew = out.sinceRef.unknown > 0 ? null : r2(cashed - out.sinceRef.prior);
    // Lo que ya excedía tu referencia ese día: se protege, no es rendimiento nuevo
    out.sinceRef.surplusBefore = ref.snap.value != null ? r2(ref.snap.value - ref.capital) : null;
  }
  return out;
}

// Rendimiento confirmado (cobrado o realizado) en un periodo: nada estimado
export function confirmedBetween(s, from, to) {
  const f = C.patrimonyFlows(s, from, to);
  const real = sum(Object.values(C.holdings(s, to)).filter(p => isPat(accById(s, p.acc))).flatMap(p => p.sold).filter(x => x.date >= from), x => x.res);
  const k = costs(s, to, addDays(from, -1)).total;
  return { interest: f.intereses, dividends: f.dividendos, realized: real, costs: k, total: r2(f.intereses + f.dividendos + real - k) };
}

// ---------- Dinero trabajando ----------
// earning: con tasa registrada · invested: en posiciones · idle: sin rendimiento registrado
export function working(s, asOf = todayStr()) {
  const v = C.accountValues(s, asOf), rows = [];
  for (const a of s.accounts) {
    if (!isPat(a) || a.archived) continue;
    const x = v[a.id], cash = pos(x.cash), r = { acc: a, value: x.value, earning: 0, invested: 0, idle: 0, unknown: 0, yearly: 0 };
    if (a.type === 'inversion') {
      const usd = sum(positionGains(s, asOf).filter(p => p.acc === a.id && (p.ticker === C.CASH_USD || s.assets[p.ticker]?.cls === 'efectivo')), p => p.value);
      r.invested = r2(x.pos - usd); r.idle = r2(cash + usd);
    } else if (a.type === 'ahorro') {
      const rate = C.rateAt(a, asOf);
      if (rate == null) r.unknown = cash;
      else {
        const inside = a.limit > 0 ? Math.min(cash, a.limit) : cash, over = r2(cash - inside);
        if (rate > 0) r.earning = inside; else r.idle = inside;
        if (over > 0) { if (a.rateOver == null) r.unknown = over; else if (a.rateOver > 0) r.earning = r2(r.earning + over); else r.idle = r2(r.idle + over); }
        r.yearly = r2(inside * rate / 100 + over * (a.rateOver || 0) / 100);
      }
    } else r.unknown = pos(x.value);
    rows.push(r);
  }
  const t = k => sum(rows, r => r[k]);
  const out = { rows, earning: t('earning'), invested: t('invested'), idle: t('idle'), unknown: t('unknown'), yearly: t('yearly') };
  out.working = r2(out.earning + out.invested);
  out.rate = out.earning > 0 ? out.yearly / out.earning * 100 : null; // tasa promedio de lo que tiene tasa
  // Estimado con las tasas que registraste, antes de impuestos y sin reinvertir. Las inversiones no se estiman.
  out.est = out.yearly > 0 ? { daily: r2(out.yearly / 365), weekly: r2(out.yearly / 365 * 7), monthly: r2(out.yearly / 12), yearly: out.yearly } : null;
  return out;
}

// ---------- Dinero disponible para disfrutar ----------
// lines explica cada paso. available = null cuando no se puede determinar.
// quality: 'completo' | 'estimado' (usa supuestos o falta tu dato fiscal) | 'parcial' (falta información) | 'pendiente'
export function distributable(s, asOf = todayStr(), as = null) {
  const bd = C.patrimonyBreakdown(s, asOf), pt = C.patrimony(s, asOf), ref = activeRef(s);
  const mode = as || protectMode(s), infl = inflation(s), gains = positionGains(s, asOf);
  const limits = [], missing = [];
  const res = reserved(s), liquid = bd.liquidNow;
  const out = { mode, value: bd.value, ref, reserved: res, liquid, limits, missing, lines: [], available: null, status: 'pendiente', basis: null, protected: null, quality: 'pendiente' };
  const sueltas = C.huecos(s, asOf).filter(x => isPat(accById(s, x.acc)));
  if (sueltas.length) { out.status = 'falta_dato'; missing.push(`${sueltas.length === 1 ? 'Hay una operación' : `Hay ${sueltas.length} operaciones`} de ${[...new Set(sueltas.map(x => (x.ticker === C.CASH_USD ? 'dólares' : x.ticker)))].join(', ')} que no cuadra${sueltas.length === 1 ? '' : 'n'}. Puede faltar una compra o un depósito, ser de otra casa de bolsa o estar repetida: hasta aclararlo no se sabe cuánto es ganancia.`); return out; }
  const histKnown = !pt.histUnknown;
  if (!ref && !histKnown) {
    missing.push('No se conoce cuánto capital aportaste. Elige un capital de referencia para poder evaluar retiros.');
    return out;
  }
  if (mode === 'real' && infl == null) { missing.push('Elegiste proteger tu poder adquisitivo: falta la inflación anual.'); return out; }
  const noGain = [...new Set(gains.filter(p => p.priced && p.gain == null).map(p => p.ticker))];
  if (noGain.length) { out.status = 'falta_dato'; missing.push(`No se puede separar la ganancia no realizada de ${noGain.join(', ')}: falta su costo o el tipo de cambio de una operación en dólares.`); return out; }
  const blocks = {}; for (const t of liveTx(s)) if (['compra', 'posicion'].includes(t.kind) && t.ticker) (blocks[t.ticker] ||= new Set()).add(isPat(accById(s, t.acc)));
  const mixed = Object.keys(blocks).filter(k => blocks[k].size > 1);
  if (mixed.length) { out.status = 'falta_dato'; missing.push(`${mixed.join(', ')} está en cuentas de bloques distintos: no se puede saber qué parte es de tu patrimonio.`); return out; }
  const adjAll = unclassified(s, asOf), extra = refunds(s, asOf);
  // Retiros registrados con fecha futura: todavía no salen, pero ya están comprometidos
  const planned = sum(liveTx(s).filter(t => t.date > asOf && t.kind === 'transfer' && isPat(accById(s, t.acc)) && !isPat(accById(s, t.to))), t => t.amt);
  // Cada forma de medir el capital da un margen; manda la más conservadora
  const measure = (basis, base, index, unreal, adj, old = 0) => {
    const prot = r2(base + index), surplus = r2(bd.value - prot);
    return { basis, base, index, protected: prot, surplus, unreal, old, adj: pos(adj), margin: r2(surplus - unreal - old - pos(adj)) };
  };
  const cands = [];
  let split = null;
  if (ref) {
    split = sinceSplit(s, ref, gains);
    const pb = protectedBase(s, ref, asOf, mode === 'real' ? infl : null);
    cands.push(measure('referencia', pb.nominal, pb.index, unrealizedSince(s, ref, gains), adjAll - ref.snap.adj, split.unknown));
  }
  const gAll = sum(gains, p => pos(p.gain || 0));
  // Si cambiaste la referencia hace menos de 7 días, también cuenta la anterior
  for (const r of heldRefs(s)) { const pb = protectedBase(s, r, asOf, mode === 'real' ? infl : null); cands.push({ ...measure('referencia_anterior', pb.nominal, pb.index, unrealizedSince(s, r, gains), adjAll - r.snap.adj, sinceSplit(s, r, gains).unknown), ref: r }); }
  if (histKnown) {
    const idx = mode === 'real' ? r2(pos(datedFlows(s, null, asOf, true).reduce((x, [d, v]) => x + v * (inflated(s, d, asOf) - 1), 0))) : 0;
    cands.push(measure('historico', r2(pt.netContrib + extra), idx, gAll, adjAll));
  } else {
    // Aunque falte parte del capital, nunca se reparte por debajo de lo que sí se sabe que aportaste
    const floor = pos(r2(bd.capKnown + bd.newContrib + extra));
    if (floor > 0) cands.push(measure('conocido', floor, 0, gAll, adjAll));
  }
  const m = cands.reduce((a, b) => (b.margin < a.margin ? b : a));
  const taxSet = cfg(s, 'taxReserve') != null, tax = cfg(s, 'taxReserve') || 0;
  // Un interés o dividendo que quizá se anotó dos veces no se ofrece para gastar: si era uno solo, ese dinero no existe
  const dobles = C.repetidos(s, asOf).filter(x => isPat(accById(s, x.acc))), doble = sum(dobles, x => x.dudoso || 0);
  const margin = r2(m.margin - tax - planned - doble);              // rendimiento realizado por encima de lo protegido
  const free = r2(margin - res.left);
  // Emergencia, compromisos y oportunidades ya tienen destino: no se ofrecen otra vez para disfrutar
  const aside = C.setAside(s, asOf), busy = aside.patTotal, firm = r2(aside.pat.emergencia + aside.pat.compromiso);
  const cash = r2(liquid - planned - res.left - busy - sum(dobles, x => (x.cur === 'MXN' ? x.dudoso : 0)));
  Object.assign(out, {
    basis: m.basis, protected: m.protected, base: m.base, index: m.index, surplus: m.surplus, unrealized: m.unreal, unclassified: m.adj, tax, margin, aside: busy, asideBy: aside, usedRef: m.ref || null,
    available: pos(Math.min(free, cash)), cappedByCash: free > 0 && cash < free,
    reserveShort: pos(r2(res.left - pos(Math.min(margin, liquid - planned - firm)))), // reserva que ya no está cubierta (por pérdidas posteriores o falta de efectivo)
    measures: cands
  });
  out.status = out.available > 0 ? 'disponible' : m.surplus <= 0 ? 'sin_margen' : margin <= 0 ? 'no_realizado' : free <= 0 ? 'reservado' : 'sin_efectivo';
  out.lines = [
    ['Tu patrimonio hoy', bd.value],
    [m.basis === 'referencia' ? 'Capital de referencia y aportaciones posteriores' : m.basis === 'referencia_anterior' ? 'Tu referencia anterior y aportaciones posteriores' : m.basis === 'historico' ? 'Capital que aportaste' : 'Capital aportado que sí se conoce', -m.base],
    ...(m.index ? [['Ajuste por inflación para conservar su valor', -m.index]] : []),
    ...(m.unreal ? [['Ganancias en papel (aún no vendes)', -m.unreal]] : []),
    ...(m.old ? [['Ventas con ganancia anterior desconocida', -m.old]] : []),
    ...(m.adj ? [['Ajustes sin clasificar', -m.adj]] : []),
    ...(tax ? [['Impuestos que quieres apartar', -tax]] : []),
    ...(doble ? [['Cobros idénticos por aclarar', -doble]] : []),
    ...(planned ? [['Retiros registrados con fecha futura', -planned]] : []),
    ...(res.left ? [['Ya reservado para disfrutar', -res.left]] : [])
  ];
  if (busy > 0) limits.push(`$${busy.toLocaleString('es-MX')} de tu efectivo ya están apartados para emergencias, compromisos u oportunidades: no se cuentan aquí.`);
  if (dobles.length) limits.push(`Hay ${dobles.length === 1 ? 'un interés, dividendo o retiro idéntico a otro' : `${dobles.length} intereses, dividendos o retiros idénticos a otros`} del mismo día. Hasta saber si son distintos, su ganancia no se cuenta aquí.`);
  if (m.ref) limits.push('Cambiaste tu capital de referencia hace menos de 7 días: mientras tanto cuenta también la anterior.');
  if (!as && mode !== protectChoice(s)) limits.push('Elegiste proteger solo los pesos: aplica 7 días después de elegirlo.');
  if (!histKnown) limits.push(`Tu capital histórico es desconocido: el cálculo se mide contra ${ref ? 'la referencia que elegiste' : 'lo que sí se conoce'} y no demuestra cuánto has ganado en total.`);
  if (!taxSet) limits.push('Es antes de impuestos: la app no conoce tu situación fiscal. Puedes apartar un monto (o 0 si no aplica).');
  if (split?.recovered > 0) limits.push(`Desde tu referencia recuperaste $${split.recovered.toLocaleString('es-MX')} de pérdidas anteriores. Es crecimiento desde esa fecha, no ganancia sobre lo que pagaste.`);
  if (bd.estimated) limits.push('Falta el precio de alguna inversión: se usó su costo.');
  if (ref && ref.snap.value == null) limits.push('No se conoce el valor de tus inversiones en la fecha de referencia: se descuentan todas sus ganancias en papel.');
  if (mode === 'real') limits.push(rates(s).some(r => r.v !== infl) ? `Inflación de ${infl}% desde que la cambiaste; antes de ese día cuenta la que tenías registrada.` : `Inflación supuesta de ${infl}% anual constante.`);
  // Precios y tipo de cambio viejos: la cifra se puede calcular, pero no está al día
  const old = d => d && diffDays(d, asOf) > 7, stale = gains.filter(p => p.value > 0 && ((p.ticker !== C.CASH_USD && old(s.prices[p.ticker]?.date)) || ((p.ticker === C.CASH_USD || s.prices[p.ticker]?.cur === 'USD') && old(s.fx?.USD?.date)))).map(p => p.ticker);
  if (stale.length) limits.push(`Precio o tipo de cambio de hace más de 7 días en ${stale.join(', ')}.`);
  out.quality = bd.estimated || stale.length || m.old || (ref && ref.snap.value == null) ? 'parcial' : mode === 'real' || !taxSet ? 'estimado' : 'completo';
  if (m.adj) limits.push('Hay ajustes de saldo sin clasificar. Si fueron rendimientos, regístralos como tales para que cuenten.');
  // Comparación contra referencias anteriores: cambiar la fecha no borra lo que pasó
  out.vsPrevious = refHistory(s).filter(r => !r.off && r.id !== ref?.id).map(r => ({ date: r.date, at: r.at, capital: r.capital, surplus: r2(bd.value - protectedBase(s, r, asOf).nominal) }));
  return out;
}

// Reinversión mínima: lo que falta para que el capital protegido conserve su poder de compra.
export function reinvestNeed(s, asOf = todayStr()) {
  const d = distributable(s, asOf), infl = inflation(s);
  if (d.available == null) return { need: null, why: d.missing[0] };
  if (infl == null) return { need: null, why: 'Agrega la inflación anual para saberlo.' };
  if (d.mode === 'real') return { need: 0, included: true, yearly: r2(d.protected * infl / 100), why: 'Lo necesario ya está descontado del disponible.' };
  const ref = d.basis.startsWith('referencia') ? protectedBase(s, d.usedRef || d.ref, asOf, infl).index : d.basis === 'historico' ? r2(pos(datedFlows(s, null, asOf, true).reduce((x, [a, v]) => x + v * (inflated(s, a, asOf) - 1), 0))) : null;
  return { need: ref == null ? null : Math.min(d.available, ref), yearly: r2(d.protected * infl / 100), why: 'Para que tu capital compre lo mismo que cuando lo pusiste.' };
}

// ---------- Acciones (siempre las inicia la persona) ----------
export function reserve(s, amt, note = '') {
  const d = distributable(s); amt = r2(amt || 0);
  if (!(amt > 0)) return { err: 'Escribe un monto mayor a cero.' };
  if (d.available == null) return { err: d.missing[0] };
  if (amt > d.available + 0.001) return { err: d.available > 0 ? 'Es más de lo que puedes disfrutar sin tocar el dinero que proteges.' : 'Hoy no hay margen para reservar sin reducir el dinero que proteges.' };
  const at = now(), x = { id: uid(), at, upd: at, date: todayStr(), amt, note: note.trim() || null };
  wealth(s).reserves = [...(s.wealth.reserves || []), x]; s.log.push({ at, op: 'reserva', id: x.id });
  return { reserve: x };
}
// Libera (regresa a "sigue invertido") hasta lo que quede reservado
export function release(s, amt) {
  const left = reserved(s).left; amt = Math.min(r2(amt || 0), left);
  if (!(amt > 0)) return { err: 'No hay nada que liberar.' };
  const at = now(), x = { id: uid(), at, upd: at, date: todayStr(), amt: -amt, note: 'Liberado' };
  wealth(s).reserves = [...s.wealth.reserves, x]; s.log.push({ at, op: 'reserva', id: x.id });
  return { reserve: x };
}
// Retiro real: UNA transferencia de patrimonio a otro bloque. No es ingreso ni gasto; lo que compres después sí será gasto.
export function checkWithdraw(s, { acc, to, amt, date = todayStr() }) {
  const a = accById(s, acc), b = accById(s, to), errs = [];
  amt = r2(amt || 0);
  if (!isPat(a) || !['ahorro', 'inversion'].includes(a?.type)) errs.push('Elige de qué cuenta patrimonial sale.');
  if (!b || isPat(b) || !['debito', 'efectivo', 'ahorro'].includes(b.type)) errs.push('Elige a qué cuenta de uso personal llega.');
  if (!(amt > 0)) errs.push('Escribe un monto mayor a cero.');
  if (date > todayStr()) errs.push('La fecha no puede ser futura: registra el retiro cuando lo hagas.');
  if (errs.length) return { errs, touches: 0 };
  if (amt > (C.balances(s)[acc] || 0) + 0.001) errs.push(`${a.name} no tiene ese efectivo.`);
  if (a.liq === 'congelada') errs.push(`${a.name} está congelada: revisa su vencimiento.`);
  const d = distributable(s), left = reserved(s).left;
  // La reserva solo respalda un retiro mientras siga cubierta por rendimientos
  const covered = pos(r2(left - (d.reserveShort || 0)));
  const max = d.available == null ? null : r2(d.available + covered);
  // De esta cuenta en particular: lo apartado para otra cosa no se toca
  const set = C.setAside(s), busy = r2((set.acc[acc] || 0) - Math.min(covered, set.opp[acc] || 0)), // lo reservado para disfrutar va antes que las oportunidades
     freeHere = pos(r2((C.balances(s)[acc] || 0) - busy)), over = amt > freeHere + 0.001 && busy > 0 ? r2(amt - freeHere) : 0;
  const use = Math.min(amt, covered);
  return { errs, max, over, freeHere, touches: max == null ? amt : pos(r2(amt - max)), undetermined: max == null, fromReserve: use, tx: { kind: 'transfer', sub: 'retiro_rend', acc, to, amt, date, desc: 'Rendimientos para disfrutar', ...(use > 0 ? { fromReserve: use } : {}) } };
}
export function withdraw(s, p) {
  const c = checkWithdraw(s, p);
  if (!c.errs.length && c.undetermined) c.errs.push('Aún no se puede saber cuánto es rendimiento: elige un capital de referencia.');
  if (!c.errs.length && c.touches > 0) c.errs.push('Ese monto reduciría el dinero que proteges.');
  if (!c.errs.length && c.over > 0) c.errs.push(`En ${accById(s, p.acc).name} solo hay $${c.freeHere.toLocaleString('es-MX')} sin otro destino: lo demás es de tu fondo, tus compromisos u oportunidades.`);
  if (c.errs.length) return c;
  return { ...c, saved: C.addTx(s, c.tx) };
}
export function addCost(s, { acc, sub, amt, date = todayStr() }) {
  if (!(sub in COST_SUBS) || !accById(s, acc) || !(amt > 0)) return null;
  return C.addTx(s, { kind: 'ajuste', sub, acc, amt: -Math.abs(amt), date, desc: COST_SUBS[sub] });
}

// ---------- Escenarios de distribución ----------
export const SCENARIOS = [100, 90, 80, 70];
export const HORIZONS = [1, 5, 10, 20];
// Un solo supuesto de rendimiento, elegido por la persona. enjoyPct se aplica a lo disponible hoy
// y a cada rendimiento futuro; en meses con pérdida no se reparte nada, y después solo se
// reparte lo que supera el máximo anterior (primero se recuperan las pérdidas).
export function simulate({ start, available = 0, enjoyPct = 0, annualPct, inflPct = null, monthly = 0, years = 20, protectedCap = null, protectMode = 'nominal' }) {
  const e = Math.min(100, Math.max(0, enjoyPct)) / 100, rm = Math.pow(1 + annualPct / 100, 1 / 12) - 1, pm = inflPct == null ? null : Math.pow(1 + inflPct / 100, 1 / 12) - 1;
  const now0 = r2(available * e);
  let v = start - now0, enjoyed = now0, cap = protectedCap, mark = Math.max(v, cap ?? v), gen = 0, enjoyedReal = now0, put = v, comp = 0;
  const pts = [{ y: 0, v: r2(v), real: r2(v), enjoyed: now0, enjoyedReal: now0, generated: 0, cap: cap == null ? null : r2(cap), keeps: cap == null ? null : v >= cap - 0.01 }];
  for (let m = 1; m <= years * 12; m++) {
    const y = v * rm; comp += pos(v - put) * pos(rm); v += y; gen += y; // comp: lo que ganan los rendimientos ya reinvertidos
    if (cap != null && protectMode === 'real' && pm != null) cap *= 1 + pm;
    if (protectMode === 'real' && pm != null) mark *= 1 + pm; // primero se conserva el poder de compra
    const take = pos(v - mark) * e; v -= take; enjoyed += take;
    if (pm != null) enjoyedReal += take / Math.pow(1 + pm, m);
    mark = Math.max(mark, v);
    v += monthly; put += monthly; mark += monthly; if (cap != null) cap += monthly;
    if (m % 12 === 0) pts.push({ y: m / 12, v: r2(v), real: pm == null ? null : r2(v / Math.pow(1 + pm, m)), enjoyed: r2(enjoyed), enjoyedReal: pm == null ? null : r2(enjoyedReal), generated: r2(gen), compound: r2(comp), cap: cap == null ? null : r2(cap), keeps: cap == null ? null : v >= cap - 0.01 });
  }
  return { now: now0, stays: r2(available - now0), pts };
}
export function scenarios(p, custom = null) {
  const list = [...SCENARIOS]; if (custom != null && !list.includes(custom)) list.push(custom);
  const base = simulate({ ...p, enjoyPct: 0 });
  return list.map(re => {
    const x = simulate({ ...p, enjoyPct: 100 - re });
    const at = HORIZONS.filter(y => y <= (p.years || 20)).map(y => {
      const a = x.pts[y], b = base.pts[y];
      const contrib = (p.monthly || 0) * 12 * y;
      return { ...a, cost: r2(b.v - a.v), costNet: r2(b.v - a.v - a.enjoyed), costReal: b.real == null ? null : r2(b.real - a.real), growth: r2(a.v - x.pts[0].v - contrib) };
    });
    return { reinvest: re, now: x.now, stays: x.stays, at, target: p.target > 0 ? yearsTo(p.target, { ...p, enjoyPct: 100 - re }) : null };
  });
}
// Años para llegar a una meta de patrimonio (null si no se alcanza en 60 años)
export function yearsTo(target, p) {
  const x = simulate({ ...p, years: 60 }); const hit = x.pts.find(q => q.v >= target);
  return hit ? hit.y : null;
}
