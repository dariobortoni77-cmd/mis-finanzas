// Optimizador de ahorro y renta fija en México. Funciones puras: comparan, avisan y simulan;
// nunca mueven dinero. Las tasas y condiciones las capturas tú (o, más adelante, un proveedor)
// y siempre llevan la fecha en que se verificaron. Ninguna tasa viene escrita en el código.
import * as C from './core.js';
import { cfg, inflation, wealth, distributable, working } from './rendimientos.js';
import { layers } from './capas.js';
const { r2, todayStr, addDays, diffDays, monthOf, uid, now } = C;
const pos = n => Math.max(0, n);
const accById = (s, id) => s.accounts.find(a => a.id === id);
const pesos = n => '$' + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

export const KINDS = {
  ahorro: 'Ahorro con rendimiento',
  promo: 'Ahorro promocional',
  gobierno: 'CETES y otros valores del gobierno',
  pagare: 'Pagaré bancario',
  fondo: 'Fondo de deuda',
  otro: 'Otra renta fija o ahorro'
};
// Protección: el tope en UDIS es el valor legal conocido y se puede cambiar en Parámetros
export const GUARANTEES = {
  ipab: { label: 'IPAB (bancos)', udis: 400000, level: 2 },
  prosofipo: { label: 'Fondo de protección de SOFIPOs', udis: 25000, level: 1 },
  gobierno: { label: 'Respaldo del gobierno federal', udis: null, level: 3 },
  ninguna: { label: 'Sin seguro de depósito', udis: 0, level: 0 }
};
export const FREQS = { diaria: 'Se suma cada día', mensual: 'Se paga cada mes', vencimiento: 'Se paga al vencimiento' };
export const TAXES = { retencion: 'Se retiene ISR', exento: 'No se retiene ISR' };
export const STALE_DAYS = 30;
// Una tasa sin fecha o de hace más de 30 días sirve para consultar, no para concluir
export const isStale = (o, asOf = todayStr()) => !o.verified || o.verified > todayStr() || diffDays(o.verified, asOf) > STALE_DAYS;

// Forma única de un instrumento. src queda listo para proveedores externos ('manual' | 'proveedor:…').
const FIELDS = ['name', 'inst', 'kind', 'rate', 'rateMax', 'freq', 'termDays', 'limit', 'rateOver', 'min', 'promoEnd', 'rateAfter', 'req', 'reqOk', 'rateNoReq', 'penalty', 'tax', 'guarantee', 'variable', 'url', 'verified', 'base', 'src'];
const numOrNull = v => (v == null || v === '' || !isFinite(+v) ? null : +v);
export function normalize(x) {
  const o = Object.fromEntries(FIELDS.map(k => [k, x[k] ?? null]));
  for (const k of ['rate', 'rateMax', 'limit', 'rateOver', 'min', 'rateAfter', 'rateNoReq', 'termDays', 'base']) o[k] = numOrNull(o[k]);
  o.kind = Object.hasOwn(KINDS, o.kind) ? o.kind : 'otro';
  if (!(o.limit > 0)) o.limit = null;
  if (!(o.min > 0)) o.min = null;
  o.termDays = Math.max(0, Math.round(o.termDays || 0));
  o.freq = Object.hasOwn(FREQS, o.freq) ? o.freq : o.termDays > 0 ? 'vencimiento' : 'diaria';
  if (o.kind === 'gobierno' && !o.guarantee) o.guarantee = 'gobierno';
  o.guarantee = Object.hasOwn(GUARANTEES, o.guarantee) ? o.guarantee : null;
  o.tax = Object.hasOwn(TAXES, o.tax) ? o.tax : null;
  // Convención de días: valores gubernamentales y pagarés cotizan sobre 360; el ahorro sobre 365
  o.base = o.base === 360 || o.base === 365 ? o.base : ['gobierno', 'pagare'].includes(o.kind) ? 360 : 365;
  if (o.kind === 'fondo') o.variable = true;
  o.src ||= 'manual';
  return o;
}
export function validateProduct(x) {
  const e = [];
  if (!(x.name || '').trim()) e.push('Escribe un nombre.');
  if (x.rate == null || !(x.rate >= 0) || x.rate > 100) e.push('Escribe la tasa anual (entre 0 y 100).');
  for (const [k, l] of [['rateOver', 'sobre el excedente'], ['rateAfter', 'después de la promoción'], ['rateNoReq', 'sin cumplir requisitos']]) if (x[k] != null && !(x[k] >= 0 && x[k] <= 100)) e.push(`La tasa ${l} no es válida.`);
  if (x.promoEnd && !/^\d{4}-\d\d-\d\d$/.test(x.promoEnd)) e.push('La vigencia no es una fecha válida.');
  if (x.verified && x.verified > todayStr()) e.push('La fecha de verificación no puede ser futura.');
  if (x.url && !/^https:\/\//i.test(x.url)) e.push('El enlace debe empezar con https://');
  return e;
}
export function saveProduct(s, x, id = null) {
  const p = normalize(x), errs = validateProduct(p);
  if (errs.length) return { errs };
  const w = wealth(s), t = now(), old = id && w.products.find(q => q.id === id);
  const hist = old && old.rate !== p.rate ? [...(old.hist || []), { rate: old.rate, verified: old.verified, until: todayStr() }].slice(-24) : old?.hist || [];
  const n = { ...p, id: old ? id : uid(), at: old?.at || t, upd: t, hist, verified: p.verified || null };
  w.products = old ? w.products.map(q => (q.id === id ? n : q)) : [...w.products, n];
  return { errs, product: n };
}
export function removeProduct(s, id) { const w = wealth(s), t = now(); w.products = w.products.map(q => (q.id === id ? { ...q, del: t, upd: t } : q)); }
// Punto de entrada para una fuente automática futura: valida, conserva lo que capturaste a mano
// (requisito cumplido, notas) y nunca acepta datos más viejos que los que ya hay.
export function ingestQuotes(s, source, quotes) {
  const done = [], rejected = [];
  for (const q of quotes || []) {
    const old = wealth(s).products.find(p => !p.del && p.name === q.name && (p.inst || null) === (q.inst || null));
    if (!q.verified || !/^\d{4}-\d\d-\d\d$/.test(q.verified) || q.verified > todayStr()) { rejected.push({ q, why: 'sin fecha válida' }); continue; }
    if (old && (old.verified || '') > q.verified) { rejected.push({ q, why: 'más antiguo que el dato actual' }); continue; }
    const keep = old ? { ...old } : {};
    const r = saveProduct(s, { ...keep, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v != null)), reqOk: old?.reqOk ?? null, verified: q.rate != null ? q.verified : old?.verified ?? null, src: 'proveedor:' + source }, old?.id);
    r.errs.length ? rejected.push({ q, why: r.errs[0] }) : done.push(r.product);
  }
  return { done, rejected };
}

// Tus cuentas de ahorro con la misma forma
export function fromAccount(s, a) {
  return { ...normalize({
    name: a.name, inst: a.inst, kind: a.kindOpt || (a.promo || a.promoEnd ? 'promo' : 'ahorro'), rate: C.rateAt(a, todayStr()), freq: a.calc === 'mensual' ? 'mensual' : 'diaria',
    termDays: a.liq === 'congelada' ? (a.maturity ? Math.max(1, diffDays(todayStr(), a.maturity)) : 365) : 0, limit: a.limit, rateOver: a.rateOver, promoEnd: a.promoEnd, rateAfter: a.rateAfter,
    req: a.req, reqOk: reqMet(a), rateNoReq: a.rateNoReq, tax: a.tax, guarantee: a.guarantee, verified: a.verified || a.rateDate
  }), id: 'acc:' + a.id, acc: a.id, block: a.block, own: true, balance: pos(C.balances(s)[a.id] || 0) };
}
// Los requisitos suelen ser mensuales: "cumplido" vale para el mes en que lo marcaste
const reqMet = a => (!a.req ? null : a.reqMonth === monthOf(todayStr()) ? true : a.reqMonth === undefined ? null : false);
export const setReqMet = (a, ok) => { a.reqMonth = ok ? monthOf(todayStr()) : ''; };
export const savers = s => s.accounts.filter(a => a.type === 'ahorro' && !a.archived && ['patrimonio', 'ahorro'].includes(a.block));
export function options(s) {
  const prods = (s.wealth?.products || []).filter(p => !p.del).map(p => ({ ...normalize(p), id: p.id, hist: p.hist || [] }));
  // Opciones guardadas con el comparador de la versión 1.8
  const legacy = (s.settings.cajaSims || []).filter(o => o.name && !prods.some(p => p.name === o.name)).map((o, i) => ({ ...normalize({ ...o, kind: 'ahorro' }), id: 'sim:' + i, legacy: true }));
  return [...savers(s).map(a => fromAccount(s, a)), ...prods, ...legacy];
}
export const marketOf = s => ({ isr: cfg(s, 'isr'), udi: cfg(s, 'udi'), infl: inflation(s), ipab: cfg(s, 'ipabUdis', GUARANTEES.ipab.udis), prosofipo: cfg(s, 'sofipoUdis', GUARANTEES.prosofipo.udis) });
export const coverage = (g, m) => (g === 'gobierno' ? Infinity : g === 'ninguna' ? 0 : !g ? null : m.udi > 0 ? r2((g === 'ipab' ? m.ipab : m.prosofipo) * m.udi) : null);

// ---------- Tasa efectiva anual ----------
export function effectiveRate(o) {
  if (o.rate == null) return null;
  if (o.kind === 'fondo') return o.rate; // rendimiento anual ya expresado como efectivo; no está garantizado
  const r = o.rate / 100;
  if (o.freq === 'vencimiento') { const T = o.termDays || 28; return (Math.pow(1 + r * T / o.base, 365 / T) - 1) * 100; }
  const n = o.freq === 'mensual' ? 12 : 365, yr = o.base === 360 ? 365 / 360 : 1;
  return (Math.pow(1 + r * yr / n, n) - 1) * 100;
}
export const realRate = (eff, infl) => (eff == null || infl == null ? null : ((1 + eff / 100) / (1 + infl / 100) - 1) * 100);

const taxKnown = (o, m) => o.tax === 'exento' || (o.tax === 'retencion' && m.isr != null);

// ---------- Rendimiento de un monto en un plazo ----------
// Día por día: tope, tasa del excedente, fin de promoción, requisito y retención.
// o.held es lo que ya hay en ese mismo lugar y no forma parte del monto. El tope y los intereses son de la cuenta completa:
// lo que aporta el monto es lo que gana todo junto menos lo que ya ganaba sin él. Así, sumar las partes da siempre el total real.
export function earn(o, amount, days, m = {}, from = todayStr()) {
  if (o.held > 0 && amount > 0) {
    const one = { ...o, held: 0 }, all = earn(one, r2(o.held + amount), days, m, from), was = earn(one, o.held, days, m, from), sub = k => (all[k] == null || was[k] == null ? null : r2(all[k] - was[k]));
    return { gross: sub('gross'), tax: sub('tax'), net: sub('net'), notes: all.notes, placed: amount, avg: null };
  }
  const out = { gross: 0, tax: null, net: null, notes: [], placed: amount, avg: null };
  const note = t => { if (!out.notes.includes(t)) out.notes.push(t); };
  if (!(amount > 0)) { out.tax = out.net = 0; return out; }
  if (o.rate == null) { note('No tiene tasa registrada.'); out.gross = null; return out; }
  const isr = o.tax === 'exento' ? 0 : o.tax === 'retencion' ? m.isr ?? null : null;
  // Requisito sin confirmar: se calcula como si lo cumplieras y se avisa. Si dijiste que no y se sabe la otra tasa, se usa esa.
  const noReq = o.req && o.reqOk === false && o.rateNoReq != null;
  if (o.req && o.reqOk !== true) note(noReq ? 'No has cumplido el requisito: se usa la tasa sin requisito.' : `Supone que cumples el requisito (${o.req}).`);
  const run = tx => {
    let cap = 0, acc = 0, taxed = 0;
    for (let i = 1; i <= days; i++) {
      const d = addDays0(from, i);
      let rate = o.rate;
      if (noReq) rate = o.rateNoReq;
      if (o.promoEnd && d > o.promoEnd) { if (o.rateAfter == null) { rate = 0; note('No se sabe la tasa después de la promoción: desde entonces se cuenta 0.'); } else rate = noReq ? Math.min(rate, o.rateAfter) : o.rateAfter; }
      const B = amount + cap + (o.freq === 'diaria' ? acc : 0);
      const inside = o.limit ? Math.min(B, o.limit) : B, over = B - inside;
      let y = inside * rate / 100 / o.base;
      if (over > 0) { if (o.rateOver == null) { if (amount > o.limit) note(`Arriba de ${pesos(o.limit)} no se sabe la tasa: se cuenta 0.`); } else y += over * o.rateOver / 100 / o.base; }
      if (o.kind === 'fondo') y = (amount + cap + acc) * (Math.pow(1 + rate / 100, 1 / 365) - 1);
      const w = tx ? B * tx / 100 / 365 : 0;
      acc += y - w; taxed += w;
      if (o.freq === 'mensual' && i % 30 === 0) { cap += acc; acc = 0; }
      if (o.freq === 'vencimiento' && i % (o.termDays || 28) === 0) { cap += acc; acc = 0; }
    }
    return { gain: cap + acc, taxed };
  };
  out.gross = r2(run(0).gain);
  if (isr != null) { const n = run(isr); out.net = r2(n.gain); out.tax = r2(n.taxed); }
  else note(o.tax === 'retencion' ? 'Falta la tasa de retención de ISR: se muestra antes de impuestos.' : 'No se sabe si retiene ISR: se muestra antes de impuestos.');
  if (o.kind === 'fondo' || o.variable) note('Su rendimiento varía: la tasa es una referencia, no una promesa.');
  return out;
}
const addDays0 = (() => { const c = new Map(); return (d, n) => { const k = d + n; let v = c.get(k); if (!v) { if (c.size > 5000) c.clear(); v = addDays(d, n); c.set(k, v); } return v; }; })();

// ---------- Comparación ----------
const LEVEL = o => (o.guarantee ? GUARANTEES[o.guarantee].level : null);
const sameInst = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
export const instTotal = (s, inst, g = null) => r2(s.accounts.filter(a => !a.archived && ['ahorro', 'debito'].includes(a.type) && sameInst(a.inst, inst) && (!g || !a.guarantee || a.guarantee === g)).reduce((x, a) => x + pos(C.balances(s)[a.id] || 0), 0));
// Tus cuentas ya tienen dinero: ese saldo ocupa parte del tope. De la cuenta de origen se descuenta lo que moverías.
export const withHeld = (list, amount, currentId = null) => list.map(o => (o.own ? { ...o, held: o.id === currentId ? pos(r2(o.balance - amount)) : o.balance } : o));
export function compare(s, { amount, days = 365, list = options(s), currentId = null }) {
  const m = marketOf(s), today = todayStr(); list = withHeld(list, amount, currentId);
  const now0 = list.find(o => o.id === currentId) || null;
  const rows = list.map(o => {
    const e = earn(o, amount, days, m), eff = effectiveRate(o), limits = [], conds = [];
    if (o.rate == null) limits.push('Falta la tasa.');
    const stale = isStale(o, today);
    if (stale) limits.push(o.verified ? `Tasa verificada hace ${diffDays(o.verified, today)} días: confírmala.` : 'La tasa no tiene fecha de verificación.');
    const held = o.held || 0, low = o.min && amount + held - (o.soon || 0) < o.min; // soon: lo que otro consejo pondría ahí; todavía no cuenta para el mínimo
    if (low) limits.push(`Pide mínimo ${pesos(o.min)}.`);
    if (o.promoEnd && o.promoEnd < today) limits.push('La promoción ya terminó.');
    if (o.termDays > days) limits.push(`Su plazo (${o.termDays} días) es mayor al que comparas.`);
    if (!o.guarantee) limits.push('No se ha indicado qué protección tiene.');
    if (o.limit && amount + held > o.limit) conds.push(`La tasa solo aplica a los primeros ${pesos(o.limit)}${held ? `, y ahí ya tienes ${pesos(held)}` : ''}.`);
    if (o.promoEnd && o.promoEnd >= today) conds.push(`Promoción vigente hasta el ${o.promoEnd}.`);
    if (o.req) conds.push('Requisito: ' + o.req + (o.reqOk === true ? ' (cumplido este mes)' : ''));
    if (o.termDays > 0) conds.push(`Tu dinero queda ${o.termDays} días a plazo${o.penalty ? '; salir antes: ' + o.penalty : ''}.`);
    if (o.variable) conds.push('Su rendimiento puede subir o bajar.');
    // Protección del depósito contando lo que ya tienes en la misma institución
    const cov = coverage(o.guarantee, m);
    // (si el dinero ya está ahí, moverlo dentro de la misma institución no cambia el total)
    const src = now0 || (o.own ? o : null), inside = src?.own && sameInst(src.inst, o.inst) && (!src.guarantee || src.guarantee === o.guarantee) ? Math.min(amount, src.balance) : 0;
    const already = o.inst && ['ipab', 'prosofipo'].includes(o.guarantee) ? pos(r2(instTotal(s, o.inst, o.guarantee) - inside)) : 0;
    const uncovered = cov == null || cov === Infinity ? 0 : pos(r2(amount + already - cov));
    if (uncovered > 0 && o.guarantee !== 'ninguna') conds.push(`${pesos(uncovered)} quedarían arriba del monto protegido.`);
    if (['ipab', 'prosofipo'].includes(o.guarantee) && cov == null) limits.push('Falta el valor de la UDI para calcular la protección.');
    return { o, gross: e.gross, net: e.net, tax: e.tax, eff, notes: e.notes, limits, conds, stale, cov, uncovered, usable: o.rate != null && !low && !(o.promoEnd && o.promoEnd < today) && !(o.termDays > days) };
  });
  // Todas en la misma base: si a una le falta el dato fiscal, se ordenan y muestran antes de impuestos
  const afterTax = rows.filter(r => r.usable).every(r => r.net != null);
  for (const r of rows) {
    r.gain = afterTax ? r.net : r.gross; r.afterTax = afterTax && r.net != null;
    r.real = m.infl == null || r.gain == null ? null : r2(r.gain - amount * (Math.pow(1 + m.infl / 100, days / 365) - 1));
  }
  const cur = rows.find(r => r.o.id === currentId) || null;
  for (const r of rows) if (cur && r !== cur) r.vs = versus(r, cur, s, days);
  rows.sort((a, b) => (b.usable - a.usable) || (b.gain ?? -1) - (a.gain ?? -1) || a.o.name.localeCompare(b.o.name));
  return { rows, cur, market: m, amount, days, afterTax, list };
}
// Qué ganas y qué cambias. Una tasa mayor nunca basta: solo es "comparable" si no empeora en nada conocido.
export function versus(r, c, s = null, days = 365) {
  const a = r.o, b = c.o, worse = [], unknown = [];
  if (a.termDays > b.termDays) worse.push(`menos liquidez (${a.termDays} días a plazo)`);
  const la = LEVEL(a), lb = LEVEL(b);
  if (la == null || lb == null) unknown.push('la protección de alguno de los dos');
  else if (la < lb) worse.push('menor protección');
  if (r.uncovered > c.uncovered) worse.push('más dinero fuera del monto protegido');
  if (a.variable && !b.variable) worse.push('rendimiento variable');
  if (a.req && a.reqOk !== true) worse.push('depende de un requisito');
  if (a.promoEnd && a.promoEnd < addDays(todayStr(), 365)) worse.push('la tasa es temporal');
  // Comparar antes de impuestos con después de impuestos no es justo: ambos en la misma base
  const both = r.net != null && c.net != null, diff = r.gross == null || c.gross == null ? null : r2(both ? r.net - c.net : r.gross - c.gross);
  if (!both) unknown.push('los impuestos de alguno de los dos');
  if (r.stale || c.stale) unknown.push('si la tasa sigue vigente');
  const min = s ? cfg(s, 'minGain', 0) * 12 * days / 365 : 0; // el mínimo se escribe por mes
  // La retención es igual para todos los que retienen: solo puede cambiar el orden si uno retiene y el otro no, o si no se sabe
  const unsure = r.stale || c.stale || (!both && (!a.tax || !b.tax || a.tax !== b.tax));
  let verdict;
  if (diff == null || !r.usable) verdict = 'no_comparable';
  else if (diff <= 0) verdict = unsure ? 'por_confirmar' : 'no_mejora';
  else if (diff < min) verdict = unsure ? 'por_confirmar' : 'trivial';
  else if (unknown.length) verdict = 'falta_informacion';
  else verdict = worse.length ? 'gana_mas_con_cambios' : 'mejora_comparable';
  return { diff, basis: both ? 'después de impuestos' : 'antes de impuestos', worse, unknown, verdict };
}
export const VERDICTS = {
  no_comparable: 'No se puede comparar todavía', por_confirmar: 'Con estos datos no conviene más, pero falta confirmar algo', no_mejora: 'No genera más', trivial: 'La diferencia es muy pequeña',
  falta_informacion: 'Generaría más, pero falta información', gana_mas_con_cambios: 'Generaría más, a cambio de algo', mejora_comparable: 'Generaría más en condiciones comparables'
};

// ---------- Reparto de un monto ----------
// Llena primero lo que más paga por peso, respetando topes, mínimos y la liquidez que pidas.
// maxFor(o, ya) limita cuánto cabe en una opción (protección, concentración); liquidVar: lo que varía cuenta como no disponible.
export function split(s, { amount, days = 365, list = options(s), liquidMin = 0, needReq = true, maxFor = null, liquidVar = false }) {
  const m = marketOf(s), today = todayStr(), segs = [];
  const ok = list.filter(o => o.rate != null && !(o.termDays > days) && !(o.promoEnd && o.promoEnd < today) && !(needReq && o.req && o.reqOk !== true));
  const afterTax = ok.every(o => taxKnown(o, m)), pick = e => (afterTax ? e.net : e.gross);
  for (const o of ok) {
    const per = x => (x > 0 ? pick(earn(o, x, days, m)) : 0);
    if (o.limit) {
      const room = pos(r2(o.limit - (o.held || 0))); // lo que ya hay en ese lugar ocupa parte del tope
      if (room >= 1) segs.push({ o, cap: room, per: per(room) / room });
      if (o.rateOver > 0) segs.push({ o, cap: Infinity, per: (per(room + 1e4) - per(room)) / 1e4, over: true });
    } else segs.push({ o, cap: Infinity, per: per(1e4) / 1e4 });
  }
  segs.sort((a, b) => b.per - a.per || a.o.termDays - b.o.termDays);
  let left = amount, lockable = pos(amount - liquidMin); const put = new Map();
  for (const g of segs) {
    const lock = g.o.termDays > 0 || (liquidVar && g.o.variable);
    let x = Math.min(left, g.cap, maxFor ? pos(maxFor(g.o, put)) : Infinity); if (lock) x = Math.min(x, lockable);
    x = r2(x); if (x <= 0 || g.per <= 0) continue;
    if (g.o.min && (g.o.held || 0) - (g.o.soon || 0) + (put.get(g.o) || 0) + x < g.o.min) continue;
    put.set(g.o, r2((put.get(g.o) || 0) + x)); left = r2(left - x); if (lock) lockable = r2(lockable - x);
  }
  const rows = [...put].map(([o, x]) => { const e = earn(o, x, days, m); return { o, amount: x, gain: pick(e), afterTax }; });
  return { rows, unallocated: left, afterTax, gain: r2(rows.reduce((x, r) => x + r.gain, 0)) };
}

// ---------- Detector de oportunidades ----------
const per = y => ({ daily: r2(y / 365), monthly: r2(y / 12), yearly: r2(y) });
export function opportunities(s, asOf = todayStr()) {
  const m = marketOf(s), opts = options(s), bal = C.balances(s), out = [], soon = addDays(asOf, 30);
  const minGain = cfg(s, 'minGain', 0);
  const add = x => out.push({ conds: [], limits: [], yearly: null, risk: false, ...x, ...(x.yearly != null ? per(x.yearly) : { daily: null, monthly: null, yearly: null }) });
  // Tasa anual por peso, en la misma base para origen y destino
  const rateOf = (o, over = false) => {
    let r = over ? o.rateOver : o.rate;
    if (!over && o.req && o.reqOk !== true) r = o.rateNoReq ?? o.rate;
    if (r == null) return null;
    const k = o.base === 360 ? 365 / 360 : 1;
    return { gross: r * k, net: o.tax === 'exento' ? r * k : o.tax === 'retencion' && m.isr != null ? r * k - m.isr : null };
  };
  const gap = (a, b) => (a == null || b == null ? null : a.net != null && b.net != null ? { d: a.net - b.net, tax: true } : { d: a.gross - b.gross, tax: false });
  const zero = { gross: 0, net: 0 };
  // Destinos posibles: disponibles, vigentes y con espacio. Entre tus cuentas, solo del mismo bloque.
  const dests = (block, except) => opts.filter(o => o.id !== except && o.rate > 0 && (!o.own || o.block === block) && !(o.promoEnd && o.promoEnd < asOf))
    .map(o => ({ o, room: o.limit ? pos(r2(o.limit - (o.balance || 0))) : Infinity })).filter(d => d.room > 0);
  const condsOf = (o, src = null) => {
    const c = [], l = [];
    if (o.req) (o.reqOk === true ? c : l).push(o.reqOk === true ? `Seguir cumpliendo: ${o.req}` : `Requisito sin confirmar: ${o.req}`);
    if (o.termDays > 0) c.push(`Queda ${o.termDays} días a plazo`);
    if (o.promoEnd) c.push(`La tasa termina el ${o.promoEnd}`);
    if (o.variable) c.push('Su rendimiento varía');
    if (o.min) c.push(`Mínimo ${pesos(o.min)}`);
    if (isStale(o, asOf)) l.push('Confirma que la tasa siga vigente');
    if (!o.guarantee) l.push(`No se ha indicado la protección de ${o.name}`);
    else if (src && src.guarantee && LEVEL(o) < LEVEL(src)) c.push('Tiene menor protección que donde está hoy');
    else if (src && !src.guarantee) l.push(`No se ha indicado la protección de ${src.name}`);
    return { c, l };
  };
  // Mejor destino por ganancia en pesos entre los que no exigen algo pendiente; si no hay, se muestra el que lo exige
  const isPromo = o => o.kind === 'promo' || !!o.promoEnd || !!o.limit;
  // Tu fondo de emergencia y tus compromisos no se proponen a plazo ni en algo que varía
  const firm = {}; for (const r of layers(s, asOf).rows) if (['emergencia', 'compromiso'].includes(r.purpose)) firm[r.acc] = r2((firm[r.acc] || 0) + r.amt);
  const bestFor = (amount, block, except, srcRate, src = null, sameKind = false, onlyPromo = false, lock = 0) => {
    const cands = [];
    for (const d of dests(block, except)) {
      const o = d.o; if (onlyPromo && !isPromo(o)) continue; if (sameKind && !(o.termDays <= (src?.termDays || 0) && !o.variable)) continue;
      const pend = o.req && o.reqOk !== true, r = rateOf(pend ? { ...o, req: null } : o), g = gap(r, srcRate); if (!g) continue;
      let mv = Math.min(o.termDays > 0 || o.variable ? pos(r2(amount - lock)) : amount, d.room); if (o.min && mv + (o.balance || 0) < o.min) continue;
      // Una promoción que termina antes de un año solo beneficia mientras dura
      const life = o.promoEnd ? Math.min(365, pos(diffDays(asOf, o.promoEnd))) / 365 : 1;
      const y = r2(mv * (g.d / 100) * life); if (!(y > 0)) continue;
      const cand = { o, mv: r2(mv), y, daily: r2(mv * g.d / 100 / 365), life, tax: g.tax, pend, gy: mv * (r.gross - srcRate.gross) / 100 * life };
      cands.push(cand);
    }
    // Se ordenan en la misma base: si a uno le falta el dato fiscal, todos antes de impuestos
    const same = cands.every(c => c.tax), score = c => (c.pend ? 0 : 1e12) + (same ? c.y : c.gy);
    return cands.sort((a, b) => score(b) - score(a))[0] || null;
  };
  const push = (type, title, why, b, src, extra = {}) => {
    const { c, l } = condsOf(b.o, src);
    add({ type, title, why, yearly: b.y, ...extra, conds: [`Mover ${pesos(b.mv)} a ${b.o.name}`, ...c], limits: [...l, ...(b.tax ? [] : ['Estimado antes de impuestos']), ...(b.life < 1 ? ['El beneficio anual solo cuenta los días que dura la promoción'] : [])], dest: b.o.id, move: b.mv, pending: b.pend, stale: isStale(b.o, asOf) || (!!src && isStale(src, asOf)) });
    if (src && isStale(src, asOf)) out.at(-1).limits.push(`Confirma la tasa que hoy te paga ${src.name}`);
    const x = out.at(-1); x.daily = b.daily; x.monthly = r2(b.life < 30 / 365 ? b.y : b.daily * 365 / 12);
  };
  const w = working(s, asOf);
  // 1. Dinero sin rendimiento registrado
  for (const r of w.rows) {
    if (r.acc.type === 'inversion') {
      const cash = pos(bal[r.acc.id] || 0); if (cash < 1) continue;
      const b = bestFor(cash, 'patrimonio', null, zero, null, false, false, firm[r.acc.id] || 0);
      const why = `${pesos(cash)} en efectivo dentro de ${r.acc.name}, sin rendimiento registrado.`;
      if (b) { push('sin_rendir', `Efectivo sin rendir en ${r.acc.name}`, why, b, null); out.at(-1).limits.push('Si tu casa de bolsa ya paga algo por ese efectivo, el beneficio es menor'); }
      else add({ type: 'sin_rendir', title: `Efectivo sin rendir en ${r.acc.name}`, why, amount: cash, limits: [firm[r.acc.id] ? 'Parte es de tu fondo o tus compromisos: solo le sirve un lugar sin plazo' : 'Agrega un instrumento con su tasa para calcular el beneficio'] });
    }
  }
  for (const a of savers(s)) {
    const o = opts.find(x => x.acc === a.id), B = o.balance; if (B < 1) { if (!o.promoEnd && o.kind !== 'promo') continue; }
    if (o.rate == null && B >= 1) { add({ type: 'falta_tasa', title: `${a.name} no tiene tasa registrada`, why: `No se puede saber si tus ${pesos(B)} están rindiendo.`, limits: ['Registra su tasa para compararla'] }); continue; }
    const over = o.limit ? pos(r2(B - o.limit)) : 0;
    // 2. Dinero arriba del tope de la tasa
    if (over >= 1) {
      const rate = o.rateOver == null ? null : rateOf(o, true), b = rate ? bestFor(over, a.block, o.id, rate, o, false, false, Math.min(over, firm[a.id] || 0)) : null;
      const why = `${pesos(over)} están arriba del tope de ${pesos(o.limit)}${o.rateOver == null ? '' : ` y ganan ${o.rateOver}%`}.`;
      if (b) push('excedente', `Excedente en ${a.name}`, why, b, o);
      else add({ type: 'excedente', title: `Excedente en ${a.name}`, why, amount: over, limits: [o.rateOver == null ? 'No se sabe qué tasa gana el excedente: regístrala en la cuenta' : 'No tienes registrada una opción que pague más'] });
    }
    if (B >= 1 && !o.termDays) {
      // 3 y 4. Tasa promocional sin usar o diferencia contra algo comparable
      const inside = r2(B - over), rate = rateOf(o), b = rate ? bestFor(inside, a.block, o.id, rate, o, true) : null;
      const pr = rate ? bestFor(inside, a.block, o.id, rate, o, true, true) : null;
      if (pr && pr.o !== b?.o) push('promo_sin_usar', `Espacio sin usar en ${pr.o.name}`, `${a.name} paga ${o.rate}% y ${pr.o.name} ${pr.o.rate}%${pr.o.limit ? ` hasta ${pesos(pr.o.limit)}` : ''}.`, pr, o);
      if (b) push(isPromo(b.o) ? 'promo_sin_usar' : o.rate === 0 ? 'sin_rendir' : 'diferencia', isPromo(b.o) ? `Espacio sin usar en ${b.o.name}` : `${b.o.name} paga más que ${a.name}`, `${a.name} paga ${o.rate}% y ${b.o.name} ${b.o.rate}%${b.o.limit ? ` hasta ${pesos(b.o.limit)}` : ''}.`, b, o);
    }
    // 5. Promoción por terminar
    if (o.promoEnd && B >= 1 && o.promoEnd >= asOf && o.promoEnd <= soon) {
      const lose = o.rateAfter == null ? null : r2((B - over) * pos(o.rate - o.rateAfter) / 100);
      add({ type: 'promo_vence', title: `La promoción de ${a.name} termina el ${o.promoEnd}`, why: o.rateAfter == null ? 'No se sabe qué tasa pagará después.' : `Pasará de ${o.rate}% a ${o.rateAfter}%.`, yearly: lose, risk: true, conds: ['Decidir antes de esa fecha dónde dejar el dinero'], limits: o.rateAfter == null ? ['Registra la tasa posterior'] : ['Es lo que dejarías de ganar, antes de impuestos'] });
    } else if (o.promoEnd && o.promoEnd < asOf && B >= 1) add({ type: 'promo_vence', title: `La promoción de ${a.name} ya terminó`, why: `Venció el ${o.promoEnd}: confirma qué tasa te están pagando.`, risk: true, limits: ['La tasa registrada puede ya no ser cierta'] });
    // 6. Requisito pendiente
    if (o.req && o.reqOk !== true && B >= 1) {
      const lose = o.rateNoReq == null ? null : r2((B - over) * pos(o.rate - o.rateNoReq) / 100);
      add({ type: 'requisito', title: `Requisito por confirmar en ${a.name}`, why: `Para conservar ${o.rate}% necesitas: ${o.req}.`, yearly: lose, risk: true, conds: ['Cumplirlo cada mes'], limits: o.rateNoReq == null ? ['No se sabe qué tasa pagan si no lo cumples'] : ['Es lo que dejarías de ganar si no lo cumples todo el año'] });
    }
    // 9. Rendimiento real negativo
    if (B >= 1 && m.infl != null) {
      const e = earn(o, B, 365, m), g = e.net ?? e.gross, real = r2(g - B * m.infl / 100);
      if (real < 0) add({ type: 'real_negativo', title: `${a.name} crece menos que la inflación`, why: `Con ${m.infl}% de inflación, en un año tu dinero compraría ${pesos(real)} menos.`, risk: true, yearly: null, loss: real, limits: [...(e.net == null ? ['Calculado antes de impuestos'] : []), 'Supone tasa e inflación constantes'], amount: B });
    }
    // Dato viejo
    if (B >= 1 && diffDays(o.verified || '2000-01-01', asOf) > 90) add({ type: 'dato_viejo', title: `Confirma la tasa de ${a.name}`, why: o.verified ? `La verificaste hace ${diffDays(o.verified, asOf)} días.` : 'No tiene fecha de verificación.', limits: [] });
  }
  // 7. Concentración: solo informa. El aviso aparece a partir del porcentaje que elijas (50% de inicio)
  const vals = C.accountValues(s, asOf), pat = s.accounts.filter(a => a.block === 'patrimonio' && !a.archived), tot = r2(pat.reduce((x, a) => x + pos(vals[a.id].value), 0));
  const maxC = cfg(s, 'maxConc', 50), groups = {};
  for (const a of pat) { const k = (a.inst || a.name).trim(); (groups[k.toLowerCase()] ||= { k, v: 0 }).v += pos(vals[a.id].value); }
  if (Object.keys(groups).length > 1 || pat.length === 1) for (const g of Object.values(groups)) if (tot > 0 && g.v / tot * 100 > maxC) add({ type: 'concentracion', title: `${Math.round(g.v / tot * 100)}% de tu patrimonio está en ${g.k}`, why: `${pesos(g.v)} de ${pesos(tot)}. Un problema ahí afectaría a la mayor parte.`, risk: true, limits: ['Es información, no una instrucción de mover dinero'], amount: g.v });
  // 8. Arriba del monto protegido (por institución, sumando todas tus cuentas de depósito)
  const insts = new Map();
  for (const a of s.accounts) if (!a.archived && ['ipab', 'prosofipo'].includes(a.guarantee) && a.inst) insts.set(a.inst.trim().toLowerCase() + '|' + a.guarantee, { inst: a.inst.trim(), g: a.guarantee });
  for (const { inst, g } of insts.values()) {
    const total = instTotal(s, inst, g), cov = coverage(g, m);
    if (cov == null) { add({ type: 'proteccion', title: `Falta un dato para revisar tu protección en ${inst}`, why: `Tienes ${pesos(total)} en esa institución.`, limits: ['Agrega el valor de la UDI en Parámetros'], amount: total, inst }); continue; }
    if (total > cov) add({ type: 'proteccion', title: `${pesos(total - cov)} arriba del monto protegido en ${inst}`, why: `El seguro (${GUARANTEES[g].label}) cubre hasta ${pesos(cov)} por persona e institución; tienes ${pesos(total)}.`, risk: true, limits: ['Revisa con la institución qué productos están cubiertos'], amount: r2(total - cov), inst });
  }
  const RANK = { proteccion: 3, promo_vence: 2, requisito: 2, real_negativo: 1, concentracion: 1, falta_tasa: 1, sin_rendir: 1, excedente: 1, dato_viejo: 0 };
  for (const x of out) x.trivial = x.yearly != null && x.monthly < minGain;
  // El espacio de una promoción se avisa una vez, con el origen que más ganaría
  const top = new Map(); for (const x of out) if (x.type === 'promo_sin_usar' && !(top.get(x.dest)?.yearly >= x.yearly)) top.set(x.dest, x);
  return out.filter(x => x.type !== 'promo_sin_usar' || top.get(x.dest) === x).sort((a, b) => (a.trivial - b.trivial) || (b.yearly ?? 0) - (a.yearly ?? 0) || (RANK[b.type] ?? 0) - (RANK[a.type] ?? 0) || (b.amount || 0) - (a.amount || 0) || a.title.localeCompare(b.title));
}
// Resumen para la pantalla principal. Varias oportunidades pueden hablar de los mismos pesos: no se suman.
export function oppSummary(list) {
  const gain = list.filter(x => !x.trivial && !x.risk && x.yearly > 0);
  // La cifra de la pantalla principal solo sale de datos vigentes
  return { count: list.filter(x => !x.trivial && x.type !== 'dato_viejo').length, best: gain.find(x => !x.stale) || null, maybe: gain.filter(x => x.stale).length };
}

// ---------- Simulador de movimientos ----------
// Trabaja sobre una copia ligera (partidas), nunca sobre tus datos.
export function position(s) {
  const m = marketOf(s), v = C.accountValues(s), items = [];
  for (const a of s.accounts) {
    if (a.block !== 'patrimonio' || a.archived) continue;
    if (a.type === 'inversion') {
      const cash = pos(v[a.id].cash);
      if (cash) items.push({ id: 'cash:' + a.id, name: 'Efectivo en ' + a.name, inst: a.inst || a.name, amt: cash, cls: 'efectivo', liquid: true, opt: null });
      for (const p of Object.values(C.holdings(s))) if (p.acc === a.id && p.qty > 0) { const ef = p.ticker === C.CASH_USD || s.assets[p.ticker]?.cls === 'efectivo'; items.push({ id: 'pos:' + p.ticker, name: s.assets[p.ticker]?.name || p.ticker, inst: a.inst || a.name, amt: p.value ?? p.cost, cls: ef ? 'divisa' : 'variable', liquid: false, opt: null }); }
    } else if (a.type === 'ahorro') { const o = fromAccount(s, a); items.push({ id: o.id, name: a.name, inst: a.inst || a.name, amt: o.balance, cls: 'ahorro', liquid: !o.termDays, opt: o }); }
    else items.push({ id: 'otro:' + a.id, name: a.name, inst: a.inst || a.name, amt: pos(v[a.id].value), cls: 'otro', liquid: false, opt: null });
  }
  for (const o of options(s)) if (!o.own) items.push({ id: o.id, name: o.name, inst: o.inst || o.name, amt: 0, cls: 'ahorro', liquid: !o.termDays, opt: o });
  const d = distributable(s);
  // Depósitos fuera de tu patrimonio que comparten el mismo seguro
  const others = {};
  for (const a of s.accounts) if (!a.archived && a.block !== 'patrimonio' && ['debito', 'ahorro'].includes(a.type) && a.inst) { const k = a.inst.trim().toLowerCase(); others[k] = r2((others[k] || 0) + pos(v[a.id].cash)); }
  return { items, others, out: 0, market: m, protected: d.protected, available: d.available, reserved: d.reserved.left, margin: d.available == null ? null : d.margin, liquid0: d.liquid, unknown: d.available == null };
}
// ops: [{ from, to, amt }] o [{ reinvest: true }] · to = id de partida, 'uso' (dinero de uso personal) o 'nueva' (inversión nueva sin tasa conocida)
export function applyMoves(p, ops) {
  const items = p.items.map(i => ({ ...i })), errs = []; let out = 0, keep = {};
  const get = id => items.find(i => i.id === id);
  for (const op of ops) {
    // Reinvertir todo: la ganancia repartible pasa a ser parte de lo que proteges
    if (op.reinvest) { if (p.margin > 0) keep = { margin: 0, protected: r2(p.protected + p.margin) }; continue; }
    const f = get(op.from), amt = r2(op.amt || 0);
    if (!f) { errs.push('Elige de dónde sale el dinero.'); continue; }
    if (!(amt > 0)) { errs.push('Escribe un monto mayor a cero.'); continue; }
    if (amt > f.amt + 0.001) { errs.push(`${f.name} solo tiene ${pesos(f.amt)}.`); continue; }
    if (op.to === op.from) { errs.push('El origen y el destino son iguales.'); continue; }
    if (op.to === 'uso') { f.amt = r2(f.amt - amt); out = r2(out + amt); continue; }
    let t = get(op.to);
    if (op.to === 'nueva' && !t) { t = { id: 'nueva', name: op.name || 'Inversión nueva', inst: 'Inversión nueva', amt: 0, cls: 'variable', liquid: false, opt: null }; items.push(t); }
    if (!t) { errs.push('Elige a dónde va el dinero.'); continue; }
    if (t.opt?.min && t.amt + amt < t.opt.min) { errs.push(`${t.name} pide mínimo ${pesos(t.opt.min)}.`); continue; }
    f.amt = r2(f.amt - amt); t.amt = r2(t.amt + amt);
  }
  return { ...p, ...keep, items, out: r2(p.out + out), errs };
}
// varPct: rendimiento anual que TÚ supones para inversiones variables (null = sin cambio de valor)
export function measure(p, { gross = false, varPct = null, monthly = 0, horizons = [1, 5, 10, 20] } = {}) {
  const live = p.items.filter(i => i.amt > 0), total = r2(live.reduce((x, i) => x + i.amt, 0)), notes = [];
  const note = t => { if (!notes.includes(t)) notes.push(t); };
  const pick = e => (gross ? e.gross : e.net ?? e.gross);
  let yearly = 0, afterTax = !gross, noRate = 0;
  const growth = live.map(i => {
    if (i.opt) {
      const e = earn(i.opt, i.amt, 365, p.market), g = pick(e);
      if (g == null) { noRate += i.amt; note(`${i.name} no tiene tasa registrada.`); return { i, r: 0 }; }
      if (e.net == null) afterTax = false;
      e.notes.forEach(n => note(`${i.name}: ${n}`)); yearly += g;
      return { i, opt: i.opt };
    }
    if (i.cls === 'variable' && varPct != null) return { i, r: varPct / 100 };
    if (i.cls !== 'variable') noRate += i.amt;
    return { i, r: 0 };
  });
  if (varPct == null && live.some(i => i.cls === 'variable')) note('Tus inversiones variables se dejan sin crecimiento: su rendimiento futuro no se conoce.');
  const by = {}; for (const i of live) { const k = i.inst.trim().toLowerCase(); (by[k] ||= { name: i.inst, v: 0 }).v += i.amt; }
  const top = Object.values(by).sort((a, b) => b.v - a.v)[0] || null;
  const ins = {}, risk = { protegido: 0, sin_dato: 0, sin_proteccion: 0, variable: 0 };
  for (const i of live) {
    if (i.cls === 'variable' || i.cls === 'divisa' || i.opt?.variable) { risk.variable += i.amt; continue; }
    const g = i.opt?.guarantee, cov = i.opt ? coverage(g, p.market) : null;
    if (cov == null) { risk.sin_dato += i.amt; continue; }
    // El seguro es por institución: se suma todo lo que tienes ahí
    const k = ['ipab', 'prosofipo'].includes(g) ? i.inst.trim().toLowerCase() : i.id;
    const q = (ins[k + '|' + g] ||= { v: 0, cov: ['ipab', 'prosofipo'].includes(g) ? pos(cov - (p.others?.[k] || 0)) : cov }); q.v += i.amt;
  }
  for (const q of Object.values(ins)) { const c = Math.min(q.v, q.cov); risk.protegido += c; risk.sin_proteccion += q.v - c; }
  for (const k in risk) risk[k] = r2(risk[k]);
  const liquid = r2(live.filter(i => i.liquid).reduce((x, i) => x + i.amt, 0));
  // Año por año con el saldo de cada año: respeta topes, tasa del excedente y fin de promoción
  const vals = growth.map(g => g.i.amt), future = [], last = Math.max(...horizons);
  for (let y = 1; y <= last; y++) {
    growth.forEach((g, k) => { if (!g.opt) { vals[k] *= 1 + g.r; return; } const e = earn(g.opt, vals[k], 365, p.market, addDays(todayStr(), 365 * (y - 1))); vals[k] += pick(e); });
    if (horizons.includes(y)) future.push({ y, v: r2(vals.reduce((x, v) => x + v, 0) + monthly * 12 * y), real: null });
  }
  if (p.market.infl != null) for (const f of future) f.real = r2(f.v / Math.pow(1 + p.market.infl / 100, f.y));
  // Lo retirado consume primero lo reservado y después lo disponible; lo que exceda sale del capital protegido
  const margin = p.margin == null ? null : r2(p.margin - p.out);
  const enjoy = p.margin == null ? null : pos(r2(Math.min(margin, liquid)));
  return { total, yearly: r2(yearly), afterTax, noRate: r2(noRate), liquid, risk, top: top && { name: top.name, v: r2(top.v), pct: total ? top.v / total * 100 : 0 }, future, notes, out: p.out, protected: p.protected, breaks: margin == null ? null : pos(r2(-margin)), enjoy };
}
export function simulateMoves(s, ops, opt = {}) {
  const p = position(s), after = applyMoves(p, ops); let a = measure(p, opt), b = measure(after, opt);
  // Misma base en ambos lados: si falta un dato fiscal en alguno, los dos van antes de impuestos
  if (!a.afterTax || !b.afterTax) { a = measure(p, { ...opt, gross: true }); b = measure(after, { ...opt, gross: true }); }
  return { before: a, after: b, errs: after.errs, delta: { yearly: r2(b.yearly - a.yearly), liquid: r2(b.liquid - a.liquid), total: r2(b.total - a.total) } };
}
