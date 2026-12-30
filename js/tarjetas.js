// Tarjetas: cuánto te dejan de verdad en pesos, después de lo que cuestan. Funciones puras: calculan y comparan;
// no contratan, no cancelan y no mueven dinero. Las condiciones las capturas tú desde la fuente oficial, con su fecha:
// aquí no hay ninguna tasa, tarjeta ni beneficio escrito en el código. Lo que falta se dice; no se supone.
//
// Valor anual = recompensas que usas + beneficios que ya pagabas − anualidad − otras comisiones − intereses
import * as C from './core.js';
import { cfg, wealth } from './rendimientos.js';
const { r2, todayStr, addDays, diffDays, monthOf, nextMonth, prevMonth, uid, now } = C;
const pos = n => Math.max(0, n), norm = t => C.normTxt(t || '').trim();
const numOrNull = v => (v == null || v === '' || !isFinite(+v) ? null : +v);
const YMD = /^\d{4}-\d\d-\d\d$/;
const MX = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
export const pesos = n => (n < 0 ? '−' : '') + '$' + MX.format(Math.abs(n));

export const REWARDS = { cashback: 'Cashback (dinero)', puntos: 'Puntos o millas', ninguna: 'No da recompensas' };
export const KINDS = { credito: 'Tarjeta de crédito', debito: 'Tarjeta de débito' };
export const OVERS = { base: 'Se gana la recompensa normal', nada: 'Ya no se gana nada' };
export const IVA = 16; // tasa general; se puede cambiar en los datos de tu análisis
export const STALE_CARD = 90; // días; se puede cambiar
export const ivaOf = s => cfg(s, 'iva', IVA);
export const staleDays = s => cfg(s, 'cardStale', STALE_CARD);

// ---------- Forma única de una tarjeta ----------
// base y rules[].rate: % de cada compra (cashback) o puntos por cada $100 (puntos). La tasa de una categoría es la total, no la adicional.
// Los topes de recompensa están en la misma unidad que se gana: pesos o puntos.
const NUMS = ['base', 'pointValue', 'capMonth', 'capYear', 'minMonth', 'minRedeem', 'expiry', 'useShare', 'fee', 'otherFees', 'rate', 'cat', 'welcome', 'carry'];
const TEXTS = ['name', 'inst', 'acc', 'welcomeReq', 'reqs', 'until', 'url', 'verified', 'feeAt', 'feeUrl', 'note', 'src'];
const list = l => (Array.isArray(l) ? l : []).filter(q => q && typeof q === 'object');
const tri = v => (v === true || v === false ? v : null);
export function normalizeCard(x = {}) {
  const o = {};
  for (const k of TEXTS) o[k] = typeof x[k] === 'string' && x[k].trim() ? x[k].trim() : null;
  for (const k of NUMS) o[k] = numOrNull(x[k]);
  o.kind = Object.hasOwn(KINDS, x.kind) ? x.kind : 'credito';
  o.reward = Object.hasOwn(REWARDS, x.reward) ? x.reward : null;
  o.rules = list(x.rules).map(r => ({ cats: [...new Set((Array.isArray(r.cats) ? r.cats : []).filter(c => typeof c === 'string' && c))], rate: numOrNull(r.rate), capUnits: numOrNull(r.capUnits), capSpend: numOrNull(r.capSpend), over: Object.hasOwn(OVERS, r.over) ? r.over : null, until: r.until || null })).filter(r => r.cats.length || r.rate != null);
  o.exclude = [...new Set((Array.isArray(x.exclude) ? x.exclude : []).filter(c => typeof c === 'string' && c))];
  o.msiEarn = tri(x.msiEarn);
  o.feePer = x.feePer === 'mensual' ? 'mensual' : 'anual';
  o.feeIva = tri(x.feeIva);
  const w = x.waive || {};
  o.waive = w.type === 'gasto' || w.type === 'requisito' ? { type: w.type, amt: numOrNull(w.amt), text: typeof w.text === 'string' && w.text.trim() ? w.text.trim() : null, ok: tri(w.ok) } : null;
  o.firstFree = x.firstFree === true;
  if (x.feeUndated === true && !o.feeAt) o.feeUndated = true; // la anualidad es de una fecha desconocida, distinta de la de las recompensas
  o.benefits = list(x.benefits).map(b => ({ name: String(b.name || '').trim(), value: numOrNull(b.value), used: tri(b.used) })).filter(b => b.name);
  o.reqOk = tri(x.reqOk);
  if (!o.acc) o.carry = null; // solo una tarjeta que ya tienes puede tener saldo
  o.src ||= 'manual';
  return o;
}
export function validateCard(o) {
  const e = [];
  if (!o.name) e.push('Escribe el nombre de la tarjeta.');
  for (const [k, l] of [['base', 'La recompensa normal'], ['pointValue', 'El valor del punto'], ['capMonth', 'El tope mensual'], ['capYear', 'El tope anual'], ['minMonth', 'La compra mínima al mes'], ['minRedeem', 'El mínimo para canjear'], ['expiry', 'La vigencia de los puntos'], ['fee', 'La anualidad'], ['otherFees', 'Otras comisiones'], ['rate', 'La tasa de interés'], ['cat', 'El CAT'], ['welcome', 'El bono'], ['carry', 'El saldo que financias']]) if (o[k] != null && o[k] < 0) e.push(`${l} no puede ser negativo.`);
  if (o.useShare != null && !(o.useShare >= 0 && o.useShare <= 100)) e.push('Lo que sí usas de tus recompensas va de 0 a 100%.');
  if (o.reward === 'cashback' && [o.base, ...o.rules.map(r => r.rate)].some(r => r != null && r > 100)) e.push('Un cashback mayor a 100% no es posible.');
  const seen = new Set();
  for (const r of o.rules) {
    if (r.rate == null || r.rate < 0) e.push('Escribe la recompensa de cada categoría bonificada.');
    if (!r.cats.length) e.push('Elige las categorías de cada bonificación.');
    if ([r.capUnits, r.capSpend].some(v => v != null && v < 0)) e.push('Un tope no puede ser negativo.');
    if (r.until && !YMD.test(r.until)) e.push('La vigencia de una bonificación no es una fecha válida.');
    for (const c of r.cats) { if (o.exclude.includes(c)) e.push(`${c} está bonificada y excluida a la vez.`); if (seen.has(c)) e.push(`${c} está en dos bonificaciones: deja solo una.`); seen.add(c); }
  }
  if (o.waive?.type === 'gasto' && !(o.waive.amt > 0)) e.push('Escribe el gasto con el que no cobran la anualidad.');
  if (o.benefits.some(b => b.value != null && b.value < 0)) e.push('Un beneficio no puede valer menos de cero.');
  if (o.url && !/^https:\/\//i.test(o.url)) e.push('El enlace debe empezar con https://');
  for (const [d, l] of [[o.until, 'La vigencia'], [o.verified, 'La fecha de verificación'], [o.feeAt, 'La fecha de la anualidad']]) if (d && !YMD.test(d)) e.push(`${l} no es una fecha válida.`);
  if ([o.verified, o.feeAt].some(d => d && d > todayStr())) e.push('La fecha de verificación no puede ser futura.');
  return [...new Set(e)];
}
export const cards = s => (s.wealth?.cards || []).filter(c => !c.del).map(c => ({ ...normalizeCard(c), id: c.id, hist: c.hist || [] }));
export function saveCard(s, x, id = null) {
  const p = normalizeCard(x), errs = validateCard(p);
  if (p.acc && cards(s).some(c => c.acc === p.acc && c.id !== id)) errs.push('Esa cuenta ya tiene sus condiciones registradas.');
  if (errs.length) return { errs };
  const w = wealth(s), t = now(), old = id && (w.cards || []).find(c => c.id === id);
  const n = { ...p, hist: history(old, p), id: old ? id : uid(), at: old?.at || t, upd: Math.max(t, (old?.upd || 0) + 1) };
  w.cards = old ? w.cards.map(c => (c.id === id ? n : c)) : [...(w.cards || []), n];
  return { errs, card: n };
}
// Condiciones anteriores: se guardan al renovar un dato con otra fecha, para poder consultarlas. Nunca se usan para calcular
const PUBLIC = ['reward', 'base', 'pointValue', 'rules', 'exclude', 'msiEarn', 'capMonth', 'capYear', 'minMonth', 'minRedeem', 'expiry', 'fee', 'feePer', 'feeIva', 'waive', 'otherFees', 'rate', 'cat', 'reqs', 'until'];
function history(old, p) {
  const h = old?.hist || []; if (!old || (old.verified === p.verified && (old.feeAt ?? null) === p.feeAt)) return h;
  const q = normalizeCard(old), was = Object.fromEntries(PUBLIC.filter(k => JSON.stringify(q[k]) !== JSON.stringify(p[k]) && q[k] != null && !(Array.isArray(q[k]) && !q[k].length)).map(k => [k, q[k]]));
  return Object.keys(was).length ? [...h, { until: todayStr(), verified: q.verified, feeAt: q.feeAt, was }].slice(-12) : h;
}
export function removeCard(s, id) { const w = wealth(s), t = now(); w.cards = (w.cards || []).map(c => (c.id === id ? { ...c, del: t, upd: Math.max(t, (c.upd || 0) + 1) } : c)); }

// ---------- Tus hábitos ----------
// Meses completos con sus topes reales: promediar escondería los meses en que rebasas un tope.
const cell = (o, k, c) => ((o[k] ||= {})[c] ||= { n: 0, msi: 0 });
export function habits(s, { base = cfg(s, 'cardBase', 'tarjeta'), skip = cfg(s, 'cardSkip', []) || [], max = 12, asOf = todayStr(), manual = cfg(s, 'cardHabits') } = {}) {
  if (manual && Object.values(manual).some(v => v > 0)) {
    const all = Object.fromEntries(Object.entries(manual).filter(([, v]) => v > 0).map(([c, v]) => [c, { n: v, msi: 0 }]));
    return done([{ ym: null, all, by: {} }], { manual: true, base });
  }
  const own = new Set(cards(s).map(c => c.acc).filter(Boolean)), type = Object.fromEntries(s.accounts.map(a => [a.id, a]));
  // Una cuenta archivada ya no es tuya: ni ese gasto ni esa tarjeta entran en la comparación
  const counts = a => a && !a.archived && !C.delNegocio(a) && (a.type === 'credito' || own.has(a.id) || (base === 'todo' && ['debito', 'efectivo'].includes(a.type)));
  const tx = C.liveTx(s).filter(t => ['gasto', 'reembolso'].includes(t.kind) && t.date <= asOf && counts(type[t.acc]));
  const spend = tx.filter(t => t.kind === 'gasto').map(t => t.date).sort();
  const last = prevMonth(monthOf(asOf));
  if (!spend.length) return done([], { base });
  let ym = monthOf(spend[0]);
  // El mes en que empezaste a usar la app está incompleto, salvo que haya empezado el día 1
  if (s.created && monthOf(s.created) === ym && s.created.slice(8) !== '01') ym = nextMonth(ym);
  // El mes en curso solo entra para que un reembolso de este mes corrija la compra de un mes anterior; después se quita
  const list = []; for (; ym <= nextMonth(last); ym = nextMonth(ym)) list.push({ ym, all: {}, by: {} });
  const months = list.slice(-max - 1), at = Object.fromEntries(months.map((m, i) => [m.ym, i]));
  for (const t of tx) {
    const m = months[at[monthOf(t.date)]]; if (!m) continue;
    // Lo que no aceptaría tarjeta solo se quita de lo que hoy no pagas con tarjeta
    const c = t.cat || 'Otros gastos'; if (skip.includes(c) && type[t.acc].type !== 'credito' && !own.has(t.acc)) continue;
    const x = cell(m.by, t.acc, c); if (t.kind === 'gasto') x[t.msi > 1 ? 'msi' : 'n'] += t.amt; else x.n -= t.amt;
  }
  // Un reembolso resta de lo mismo que compraste: primero ese mes, luego MSI y después los meses anteriores
  for (let i = months.length - 1; i >= 0; i--) for (const [a, cs] of Object.entries(months[i].by)) for (const [c, x] of Object.entries(cs)) {
    if (x.n < 0) { const k = Math.min(x.msi, -x.n); x.msi -= k; x.n += k; }
    if (x.n < 0) { if (i > 0) cell(months[i - 1].by, a, c).n += x.n; x.n = 0; }
    x.n = r2(x.n); x.msi = r2(x.msi);
  }
  months.pop();
  for (const m of months) for (const cs of Object.values(m.by)) for (const [c, x] of Object.entries(cs)) { const y = (m.all[c] ||= { n: 0, msi: 0 }); y.n = r2(y.n + x.n); y.msi = r2(y.msi + x.msi); }
  return done(months, { base });
}
function done(months, extra) {
  const N = months.length, per = {}, tot = c => c.n + c.msi;
  for (const m of months) for (const [c, x] of Object.entries(m.all)) if (tot(x) > 0) per[c] = (per[c] || 0) + tot(x) / N;
  const cats = Object.entries(per).map(([cat, v]) => ({ cat, monthly: r2(v) })).sort((a, b) => b.monthly - a.monthly);
  const monthly = r2(Object.values(per).reduce((a, b) => a + b, 0));
  return { months, n: N, cats, monthly, yearly: r2(Object.values(per).reduce((a, b) => a + b, 0) * 12), msi: N ? r2(months.reduce((a, m) => a + Object.values(m.all).reduce((x, c) => x + c.msi, 0), 0) / N) : 0, manual: false, ...extra };
}

// ---------- Recompensas ----------
export const unitValue = c => (c.reward === 'ninguna' ? 0 : c.reward === 'cashback' ? 1 : c.reward === 'puntos' ? c.pointValue : null);
// Unidades (pesos o puntos) de un mes, con las bonificaciones vigentes ese día
export function monthUnits(c, cats, day = todayStr()) {
  if (c.reward === 'ninguna' || !c.reward || (c.until && day > c.until)) return 0;
  let total = 0, units = 0; const pool = new Map();
  for (const [cat, x] of Object.entries(cats)) {
    const all = x.n + x.msi; if (!(all > 0)) continue; total += all;
    if (c.exclude.includes(cat)) continue;
    const amt = x.n + (c.msiEarn === true ? x.msi : 0), r = c.rules.find(q => q.cats.includes(cat) && !(q.until && day > q.until));
    if (r) pool.set(r, (pool.get(r) || 0) + amt); else units += amt * (c.base || 0) / 100;
  }
  for (const [r, amt] of pool) {
    const inside = Math.min(amt, r.capSpend ?? Infinity, r.capUnits != null && r.rate > 0 ? r.capUnits * 100 / r.rate : Infinity);
    units += inside * (r.rate || 0) / 100 + (r.over === 'base' ? (amt - inside) * (c.base || 0) / 100 : 0);
  }
  if (c.minMonth && total + 0.005 < c.minMonth) return 0;
  return c.capMonth != null ? Math.min(units, c.capMonth) : units;
}
// Tramos del próximo año en que cambia lo vigente
function spans(c, from) {
  const end = addDays(from, 365), cuts = [...new Set([c.until, ...c.rules.map(r => r.until)].filter(d => d && d >= from && d < addDays(end, -1)))].sort();
  const out = []; let a = from;
  for (const d of cuts) { const b = addDays(d, 1); out.push({ day: a, w: diffDays(a, b) / 365 }); a = b; }
  return [...out, { day: a, w: diffDays(a, end) / 365 }];
}
// Lo que una tarjeta deja en un año con unos meses de gasto. months: [{categoría: {n, msi}}]
export function evalCard(c, months, { iva = IVA, from = todayStr(), full = false } = {}) {
  const N = months.length || 1, notes = [], missing = [], note = t => { if (!notes.includes(t)) notes.push(t); };
  const spent = m => Object.values(m).reduce((a, x) => a + pos(x.n) + pos(x.msi), 0), totals = months.map(spent), spend = totals.reduce((a, b) => a + b, 0) / N * 12;
  // Recompensas
  const v = unitValue(c);
  if (!c.reward) missing.push('qué recompensas da');
  if (c.reward === 'puntos' && c.pointValue == null) missing.push('cuánto vale cada punto en pesos');
  if (c.reward && c.reward !== 'ninguna' && c.base == null) missing.push('la recompensa normal');
  let units = 0;
  if (spend > 0) for (const p of spans(c, from)) units += months.reduce((a, m) => a + monthUnits(c, m, p.day), 0) / N * 12 * p.w;
  if (c.capYear != null && units > c.capYear) { units = c.capYear; note(`Llegas al tope anual de recompensas.`); }
  let usable = units;
  if (c.minRedeem && units > 0) {
    if (c.expiry && units / 12 * c.expiry < c.minRedeem) { usable = 0; note('Con tu gasto, las recompensas vencen antes de juntar el mínimo para canjear: valen $0.'); }
    else if (units < c.minRedeem) note(`Tardarías ${Math.ceil(c.minRedeem / (units / 12))} meses en juntar el mínimo para canjear.`);
  }
  if (c.reward && c.reward !== 'ninguna' && c.useShare == null && units > 0) note('Supone que usas todas tus recompensas.');
  const rewards = v == null ? 0 : usable * v * (c.useShare ?? 100) / 100;
  if (c.reward && c.reward !== 'ninguna') {
    if (months.some(m => Object.values(m).some(x => x.msi > 0)) && c.msiEarn == null) note('No se sabe si las compras a meses dan recompensas: se cuentan $0.');
    for (const r of c.rules) {
      if (r.over == null && (r.capSpend != null || r.capUnits != null)) note('No se sabe qué se gana arriba del tope de una categoría: se cuenta $0.');
      if (r.until && r.until < addDays(from, 364)) note(r.until < from ? `La bonificación de ${r.cats.join(', ')} ya terminó: no se cuenta.` : `La bonificación de ${r.cats.join(', ')} termina el ${r.until}: solo se cuenta hasta entonces.`);
    }
    if (c.until && c.until < addDays(from, 364)) note(c.until < from ? 'El programa de recompensas ya terminó: se cuenta $0.' : `Las recompensas están confirmadas hasta el ${c.until}: después se cuenta $0.`);
    if (c.minMonth && totals.some(t => t > 0 && t + 0.005 < c.minMonth)) note(`Hay meses en que no llegas a la compra mínima de ${pesos(c.minMonth)}.`);
  }
  // Costos
  const k = c.feeIva === true ? 1 : 1 + iva / 100;
  if (c.fee == null) missing.push('la anualidad o comisión');
  else if (c.fee > 0 && c.feeIva == null) note('No se indicó si la anualidad incluye IVA: se le suma.');
  const feeFull = (c.fee || 0) * k * (c.feePer === 'mensual' ? 12 : 1), w = c.waive;
  let share = 1; // parte de la anualidad que sí te cobran
  if (w?.type === 'requisito') { if (w.ok === true) share = 0; else if (feeFull > 0) note(`Cuenta la anualidad completa: no has confirmado que cumples "${w.text || 'la condición para no pagarla'}".`); }
  if (w?.type === 'gasto' && w.amt > 0) share = c.feePer === 'mensual' ? totals.filter(t => t + 0.005 < w.amt).length / N : spend + 0.005 >= w.amt ? 0 : 1;
  if (full) share = 1;
  const fee = feeFull * share;
  if (w?.type === 'gasto' && w.amt > 0 && share > 0 && feeFull > 0 && !full) note(c.feePer === 'mensual' ? `Hay meses en que no llegas a ${pesos(w.amt)} para evitar la comisión. Gastar más para no pagarla no es un ahorro.` : `Para no pagar anualidad faltan ${pesos(w.amt - spend)} de gasto al año. Gastar más para evitarla no es un ahorro.`);
  const benefits = c.benefits.filter(b => b.used === true).reduce((a, b) => a + (b.value || 0), 0);
  if (c.benefits.some(b => b.used === true && b.value == null)) note('Un beneficio que usas no tiene valor en pesos: cuenta $0.');
  if (c.benefits.some(b => b.used == null)) note('Hay beneficios sin confirmar si los usarías: cuentan $0.');
  let interest = 0;
  if (c.carry > 0) { if (c.rate == null) missing.push('la tasa de interés'); else interest = c.carry * c.rate / 100 * (1 + iva / 100); }
  const net = r2(rewards) + r2(benefits) - r2(fee) - r2(c.otherFees || 0) - r2(interest);
  return { spend: r2(spend), units: r2(units), lost: usable === 0 && units > 0, rewards: r2(rewards), benefits: r2(benefits), fee: r2(fee), feeFull: r2(feeFull), waived: feeFull > 0 && share === 0, other: r2(c.otherFees || 0), interest: r2(interest), net: r2(net), monthly: r2(net / 12), notes, missing };
}
// Cada dato vence por su cuenta: la anualidad puede venir de Banxico con una fecha y las recompensas del folleto con otra
export function staleParts(s, c, asOf = todayStr()) {
  const max = staleDays(s), parts = c.feeAt || c.feeUndated ? [{ what: 'La anualidad y los costos', at: c.feeAt }, { what: 'Las recompensas y condiciones', at: c.verified }] : [{ what: 'Las condiciones', at: c.verified }];
  return parts.map(p => ({ ...p, age: p.at ? diffDays(p.at, asOf) : null })).filter(p => p.age == null || p.age > max)
    .map(p => ({ ...p, text: `${p.what} de ${c.name} ${p.age == null ? 'no tienen fecha de verificación' : `son datos de hace ${p.age} días`}.` }));
}
export const isStale = (s, c, asOf = todayStr()) => staleParts(s, c, asOf).length > 0;

// ---------- Reparto del gasto entre varias tarjetas ----------
// Cada categoría se paga siempre con la misma tarjeta: es lo que se puede seguir en la vida real.
function assign(list, months, opt, memo = new Map()) {
  const cats = [...new Set(months.flatMap(m => Object.keys(m).filter(c => m[c].n + m[c].msi > 0)))].sort(), k = list.length;
  const one = (i, map) => {
    let bits = 0; for (let j = 0; j < map.length; j++) if (map[j] === i) bits += 2 ** j;
    const key = list[i].id + ':' + bits; let v = memo.get(key);
    if (v == null) { v = evalCard(list[i], months.map(m => { const o = {}; for (let j = 0; j < cats.length; j++) if (map[j] === i && m[cats[j]]) o[cats[j]] = m[cats[j]]; return o; }), opt).net; memo.set(key, v); }
    return v;
  };
  const score = map => { let t = 0; for (let i = 0; i < k; i++) t += one(i, map); return t; };
  let best = null, top = -Infinity; const keep = m => { const t = score(m); if (t > top + 0.004) { top = t; best = m; } };
  if (k === 1) keep(cats.map(() => 0));
  else if (k ** cats.length <= 1024) { // pocas categorías: se prueban todas las combinaciones
    for (let n = 0; n < k ** cats.length; n++) { let q = n; keep(cats.map(() => { const d = q % k; q = (q - d) / k; return d; })); }
  } else {
    const solo = cats.map((c, j) => list.map((x, i) => { const key = 's:' + x.id + ':' + c; let v = memo.get(key); if (v == null) { v = evalCard({ ...x, fee: 0, carry: null, benefits: [], otherFees: 0, minRedeem: null, minMonth: null }, months.map(m => (m[c] ? { [c]: m[c] } : {})), opt).net; memo.set(key, v); } return v; }));
    const starts = [solo.map(v => v.indexOf(Math.max(...v))), ...list.map((_, i) => cats.map(() => i))];
    for (const st of starts) {
      let cur = st.slice(), val = score(cur), again = true;
      while (again) {
        again = false; let mv = null, mt = val;
        const tryIt = m => { const t = score(m); if (t > mt + 0.004) { mt = t; mv = m; } };
        for (let j = 0; j < cats.length; j++) for (let i = 0; i < k; i++) if (i !== cur[j]) {
          const m = cur.slice(); m[j] = i; tryIt(m);
          if (cats.length <= 14) for (let q = j + 1; q < cats.length; q++) if (cur[q] !== cur[j]) { const m2 = m.slice(); m2[q] = cur[j]; tryIt(m2); }
        }
        if (mv) { cur = mv; val = mt; again = true; }
      }
      keep(cur);
    }
  }
  const map = Object.fromEntries(cats.map((c, j) => [c, list[best[j]].id]));
  return { map, by: Object.fromEntries(list.map(c => [c.id, months.map(m => Object.fromEntries(Object.entries(m).filter(([cat]) => map[cat] === c.id)))])) };
}
const subsets = (l, n) => (n === 0 ? [[]] : l.length < n ? [] : [...subsets(l.slice(1), n - 1).map(x => [l[0], ...x]), ...subsets(l.slice(1), n)]);

// Un plan: qué tarjetas usas, con cuál pagas cada cosa y qué pasa con las que ya no usas
function buildPlan(id, use, by, map, ctx) {
  // Un mismo beneficio en dos tarjetas se usa una vez: cuenta solo en la que más vale
  const counted = b => b.used === true && b.value > 0, rest = ctx.own.filter(c => !use.includes(c));
  // Qué pasa con las que no usas: se quedan si no cuestan (o si aún debes en ellas). Las que cuestan se prueban juntas,
  // porque un beneficio repetido puede hacer que valga la pena conservar una y dejar la otra
  const bare = c => { let v = ctx.bare.get(c.id); if (v == null) ctx.bare.set(c.id, v = evalCard({ ...c, benefits: [] }, ctx.empty, ctx.opt).net); return v; };
  const perks = l => { const top = new Map(); for (const c of l) for (const b of c.benefits.filter(counted)) { const k = norm(b.name); if (!(top.get(k)?.v >= b.value)) top.set(k, { c, v: b.value }); } return top; };
  const worth = l => { let t = 0; for (const c of l) t += bare(c); for (const x of perks([...use, ...l]).values()) t += x.v; return t; };
  const stay = rest.filter(c => ctx.locked.has(c.id) || bare(c) >= 0), maybe = rest.filter(c => !stay.includes(c)); let kept = stay, top = worth(stay);
  for (let n = 1; n < 2 ** Math.min(maybe.length, 10); n++) { const l = [...stay, ...maybe.filter((_, i) => n >> i & 1)], v = worth(l); if (v > top + 0.004 || (v > top - 0.004 && l.length > kept.length)) { top = Math.max(top, v); kept = l; } }
  const owner = new Map([...perks([...use, ...kept])].map(([k, x]) => [k, x.c]));
  const val = (c, months) => {
    const dup = c.benefits.filter(b => counted(b) && owner.get(norm(b.name)) !== c), calc = dup.length ? { ...c, benefits: c.benefits.filter(b => !dup.includes(b)) } : c, e = evalCard(calc, months, ctx.opt);
    return { ...e, calc, notes: dup.length ? [...e.notes, `${dup.map(b => b.name).join(', ')}: ya se cuenta en otra tarjeta.`] : e.notes };
  };
  const rows = use.map(c => ({ card: c, role: 'usar', own: ctx.ownIds.has(c.id), isNew: !ctx.ownIds.has(c.id), ...val(c, by[c.id]) }));
  for (const r of rows) if (r.isNew && !(r.spend > 0)) r.notes = [...r.notes, 'Solo aporta por sus beneficios: no conviene pagar con ella.'];
  for (const c of rest) {
    const e = val(c, ctx.empty), locked = ctx.locked.has(c.id);
    rows.push(kept.includes(c) ? { card: c, role: locked ? 'pendiente' : 'guardar', own: true, isNew: false, ...e } : { card: c, role: 'dejar', own: true, isNew: false, saves: r2(top - worth([...kept, c])), ...e, fee: 0, other: 0, benefits: 0, interest: 0, net: 0, monthly: 0 });
  }
  const sum = k => r2(rows.reduce((a, r) => a + r[k], 0)), net = sum('net');
  return { id, map, by, rows, used: rows.filter(r => r.role === 'usar'), news: rows.filter(r => r.isNew), drops: rows.filter(r => r.role === 'dejar'), rewards: sum('rewards'), benefits: sum('benefits'), fee: sum('fee'), other: sum('other'), interest: sum('interest'), net, monthly: r2(net / 12) };
}

export const VERDICTS = {
  sin_habitos: 'Faltan tus gastos para poder comparar',
  sin_tarjetas: 'Registra las condiciones de una tarjeta para comparar',
  falta_informacion: 'Falta información para comparar con justicia',
  primero_deuda: 'Primero paga lo que debes: ninguna recompensa lo compensa',
  conservar: 'No cambies nada',
  por_confirmar: 'Con lo registrado no conviene cambiar, pero hay datos por confirmar',
  usar_mejor: 'Quédate con tus tarjetas y usa cada una donde más te da',
  dejar: 'Usa menos tarjetas',
  agregar: 'Te convendría empezar a usar una tarjeta',
  cambiar: 'Te convendría cambiar de tarjeta',
  combinar: 'Te convendría combinar tarjetas',
  confirmar: 'Podría convenirte, pero primero confirma los datos'
};
export function compareCards(s, o = {}) {
  const asOf = o.asOf || todayStr(), hab = o.habits || habits(s, { asOf }), iva = ivaOf(s), opt = { iva, from: asOf };
  const all = cards(s), live = id => s.accounts.find(a => a.id === id && !a.archived && !C.delNegocio(a));
  const own = all.filter(c => c.acc && live(c.acc)), ownIds = new Set(own.map(c => c.id)), cand0 = all.filter(c => !c.acc);
  const unknown = s.accounts.filter(a => a.type === 'credito' && !C.delNegocio(a) && !a.archived && !own.some(c => c.acc === a.id)).map(a => ({ id: a.id, name: a.name, spend: r2(hab.months.reduce((t, m) => t + Object.values(m.by[a.id] || {}).reduce((x, c) => x + c.n + c.msi, 0), 0) / (hab.n || 1) * 12) }));
  const months = hab.months.map(m => m.all), empty = months.map(() => ({}));
  // Con deuda que genera intereses o meses pendientes, una tarjeta no se puede dejar todavía
  const msi = Object.fromEntries(own.filter(c => c.kind === 'credito').map(c => [c.id, C.cardStatus(s, c.acc, asOf)]));
  const locked = new Set(own.filter(c => c.carry > 0 || msi[c.id]?.msiPending > 0).map(c => c.id));
  const ctx = { own, ownIds, locked, empty, opt, bare: new Map() }, out = { asOf, iva, habits: hab, own, unknown, plans: [], skipped: [], locked: own.filter(c => locked.has(c.id)), minYear: r2((cfg(s, 'minGain', 0) || 0) * 12), minSet: cfg(s, 'minGain') != null, payFull: cfg(s, 'payFull'), reasons: [], confirm: [] };
  const cand = [];
  for (const c of cand0) {
    const miss = evalCard(c, empty, opt).missing;
    if (c.reqOk === false) out.skipped.push({ card: c, why: 'Dijiste que no cumples sus requisitos.' });
    else if (miss.length) out.skipped.push({ card: c, why: `Falta ${miss.join(' y ')}.` });
    else if (c.until && c.until < asOf) out.skipped.push({ card: c, why: 'Su programa de recompensas ya terminó.' });
    else cand.push(c);
  }
  const say = (verdict, reasons = []) => Object.assign(out, { verdict, reasons: [...reasons, ...out.reasons] });
  // Un saldo que cobra intereses importa aunque no haya compras recientes con esa tarjeta
  if (!hab.n || !(hab.monthly > 0)) { const con = own.filter(c => c.carry > 0); if (con.length) { const interest = r2(con.reduce((t, c) => t + (c.rate == null ? 0 : c.carry * c.rate / 100 * (1 + iva / 100)), 0)), sin = con.filter(c => c.rate == null).map(c => c.name); out.current = { id: 'hoy', map: null, by: {}, rows: [], used: [], news: [], drops: [], rewards: 0, benefits: 0, fee: 0, other: 0, interest, net: -interest, monthly: r2(-interest / 12) }; return say('primero_deuda', [sin.length ? `Escribe la tasa de interés de ${sin.join(' y ')}: sin ella no se puede calcular cuánto te cuesta ese saldo.` : `Los intereses te cuestan ${pesos(interest)} al año.`]); } }
  if (!hab.n || !(hab.monthly > 0)) return say('sin_habitos', ['Se necesita al menos un mes completo de gastos, o que escribas cuánto gastas al mes por categoría.']);
  if (!all.length) return say('sin_tarjetas');
  // Hoy: tus tarjetas tal como las usas
  let cur;
  if (hab.manual) {
    // Sin movimientos no se sabe con cuál pagas: se supone que ya las usas de la mejor forma, para no exagerar el beneficio de cambiar
    const a = own.length ? assign(own, months, opt) : { map: {}, by: {} };
    cur = buildPlan('hoy', own, a.by, a.map, ctx); out.reasons.push('Escribiste tu gasto a mano: se supone que ya usas cada tarjeta donde más te da.');
  } else cur = buildPlan('hoy', own, Object.fromEntries(own.map(c => [c.id, hab.months.map(m => m.by[c.acc] || {})])), null, ctx);
  out.current = cur; out.plans.push(cur);
  const ownMissing = own.map(c => ({ card: c, m: evalCard(c, empty, opt).missing })).filter(x => x.m.length);
  const pool = [...own.filter(c => !ownMissing.some(x => x.card === c)), ...cand];
  // Alternativas: mejor uso de las que tienes, la mejor sola y la mejor combinación de 2 y de 3
  const memo = new Map(), sets = new Map(), plan = (id, use) => { const key = use.map(c => c.id).sort().join(); let a = sets.get(key); if (!a) sets.set(key, a = assign(use, months, opt, memo)); return buildPlan(id, use, a.by, a.map, ctx); };
  // Con más de tres: todas las tuyas, solas o con una o dos nuevas, quitando las que no aportan
  const trim = use => { let p = plan('varias', use), again = true; while (again && p.used.length > 1) { again = false; for (const r of [...p.used].sort((a, b) => a.net - b.net)) { const q = plan('varias', p.used.filter(u => u !== r).map(u => u.card)); if (q.net >= p.net - 0.004) { p = q; again = true; break; } } } return p; };
  const better = (a, b) => (!a || b.net > a.net + 0.004 || (Math.abs(b.net - a.net) <= 0.004 && b.news.length < a.news.length) ? b : a);
  if (!ownMissing.length && own.length) out.plans.push(plan('mejor_uso', own));
  const solo = pool.map(c => plan('una', [c])), rank = solo.slice().sort((a, b) => b.net - a.net).map(p => p.used[0].card);
  const short = [...new Set([...pool.filter(c => ownIds.has(c.id)).slice(0, 4), ...rank.slice(0, 5)])]; // acota el número de combinaciones de tres
  const mineOk = pool.filter(c => ownIds.has(c.id)), newOk = rank.filter(c => !ownIds.has(c.id)), many = [];
  if (mineOk.length > 3) many.push(mineOk);
  if (mineOk.length > 2) for (const c of newOk) many.push([...mineOk, c]);
  if (mineOk.length > 1) for (const u of subsets(newOk.slice(0, 4), 2)) many.push([...mineOk, ...u]);
  const groups = { una: solo, dos: subsets(pool, 2).map(u => plan('dos', u)), tres: subsets(short, 3).map(u => plan('tres', u)), varias: many.map(trim) }, every = [];
  // De cada tamaño, la mejor sin contratar nada y la mejor de todas
  for (const [id, l] of Object.entries(groups)) {
    const full = l.filter(p => p.used.every(r => r.spend > 0 || (r.isNew && r.benefits > 0 && r.net > 0))); every.push(...full); const mine = full.filter(p => !p.news.length).reduce(better, null), any = full.reduce(better, null);
    if (mine) { mine.id = id + '_tuyas'; out.plans.push(mine); } if (any && any !== mine) out.plans.push(any);
  }
  // La elección mira todas las opciones, no solo la mejor de cada tamaño: así una más sencilla y casi igual sí compite
  for (const p of new Set([...out.plans, ...every])) { p.diff = r2(p.net - cur.net); p.diffMonthly = r2(p.diff / 12); p.effort = p.news.length * 10 + (p === cur ? 0 : 1) + p.drops.length; }
  // De todo lo que supera tu mínimo se elige lo más sencillo cuya distancia con lo mejor posible no llegue a ese mínimo
  const min = Math.max(out.minYear, 0.01), pickable = [...new Set([...out.plans, ...every])].filter(p => p !== cur && p.diff >= min), top = pickable.reduce((m, p) => Math.max(m, p.net), -Infinity);
  const pick = pickable.filter(p => top - p.net < min).sort((a, b) => a.effort - b.effort || a.used.length - b.used.length || b.net - a.net)[0] || cur;
  if (!out.plans.includes(pick)) out.plans.push(pick);
  out.incomplete = ownMissing.length > 0;
  out.pick = pick; out.best = out.plans.reduce(better, null);
  // Qué falta confirmar de lo recomendado
  for (const r of pick.rows) {
    out.confirm.push(...staleParts(s, r.card, asOf).map(p => p.text));
    if (r.isNew && r.card.reqOk == null) out.confirm.push(`No has confirmado que cumples los requisitos de ${r.card.name}${r.card.reqs ? `: ${r.card.reqs}` : ''}.`);
  }
  for (const r of pick.drops) out.reasons.push(`Dejar ${r.card.name} ahorra ${pesos(r.saves)} al año. Antes de cancelarla: usa tus recompensas, cambia tus cargos automáticos y pide el comprobante de cancelación.`);
  for (const c of out.locked) out.reasons.push(`${c.name} no se puede dejar todavía: ${c.carry > 0 ? 'tiene saldo que genera intereses' : `faltan ${pesos(msi[c.id].msiPending)} de compras a meses`}.`);
  if (out.payFull == null) out.reasons.push('Supone que pagas el total de tus tarjetas cada mes. Si no, los intereses cambian todo.');
  if (pick.news.length) out.reasons.push(`El banco decide si te aprueba y con qué línea de crédito.${hab.msi > 0 ? ' Tus compras a meses dependen de que la tienda acepte esa tarjeta.' : ''}`);
  if (hab.base === 'todo' && !hab.manual) out.reasons.push('Incluye lo que hoy pagas con débito o efectivo: supone que ahí aceptan tarjeta sin cobrarte más.');
  const debt = own.some(c => c.carry > 0) || out.payFull === false;
  const blind = [...unknown.filter(u => hab.manual || u.spend > 0).map(u => `Faltan las condiciones de ${u.name}${u.spend > 0 ? `, donde gastas ${pesos(u.spend)} al año` : ''}.`), ...ownMissing.map(x => `De ${x.card.name} falta ${x.m.join(' y ')}.`)];
  const noRate = own.filter(c => c.carry > 0 && c.rate == null).map(c => c.name);
  if (debt) return say('primero_deuda', [noRate.length ? `Escribe la tasa de interés de ${noRate.join(' y ')}: sin ella no se puede calcular cuánto te cuesta ese saldo.` : cur.interest > 0 ? `Los intereses te cuestan ${pesos(cur.interest)} al año; tus recompensas dejan ${pesos(cur.rewards)}.` : 'Dijiste que no siempre pagas el total. Escribe en cada tarjeta el saldo que financias para calcular cuánto te cuesta.', 'Un saldo financiado también hace que tus compras nuevas generen intereses desde el primer día.', ...blind]);
  if (blind.length) return say('falta_informacion', blind);
  for (const u of unknown) out.reasons.push(`No se consideró ${u.name}: faltan sus condiciones y no la usaste en estos meses. Revisa si te cobra anualidad.`);
  if (pick === cur) {
    const b = out.plans.filter(p => p !== cur).reduce(better, null);
    // "No cambies nada" también es una conclusión: con datos vencidos, tuyos o de las alternativas, no se afirma
    out.confirm.push(...cand.flatMap(c => staleParts(s, c, asOf)).map(p => p.text));
    const lack = out.skipped.filter(q => /^Falta /.test(q.why)).length; if (lack) out.reasons.push(`${lack === 1 ? 'Una tarjeta registrada no se comparó' : `${lack} tarjetas registradas no se compararon`} porque le${lack === 1 ? ' faltan' : 's faltan'} datos.`);
    return say(out.confirm.length ? 'por_confirmar' : 'conservar', [!b || b.diff <= 0 ? 'Con tus gastos, ninguna alternativa registrada te deja más.' : `La mejor alternativa te dejaría ${pesos(b.diffMonthly)} más al mes: menos de los ${pesos(out.minYear / 12)} que pusiste como mínimo para cambiar.`]);
  }
  // Una alternativa vencida no cambia la recomendación, pero hoy podría dar más de lo que dice su registro
  const aged = cand.filter(c => !pick.rows.some(r => r.card.id === c.id) && isStale(s, c, asOf)); if (aged.length) out.reasons.push(`También se comparó con datos vencidos de ${aged.map(c => c.name).join(', ')}: si cambiaron, podría haber una opción mejor.`);
  out.change = pick.news.length ? (pick.used.length > 1 ? 'combinar' : own.length ? 'cambiar' : 'agregar') : pick.used.length < cur.used.length && pick.drops.length ? 'dejar' : 'usar_mejor';
  if (!out.minSet) out.reasons.push('No has dicho desde cuánto te vale la pena cambiar: ponlo en los datos del análisis para ignorar diferencias pequeñas.');
  return say(out.confirm.length ? 'confirmar' : out.change);
}

// ---------- ¿Cuándo deja de convenir? ----------
// Gasto anual en que f cruza cero, con la misma mezcla de categorías. f recibe el múltiplo de tu gasto.
export function crossings(f, yearly, maxK = 20) {
  const out = [], sgn = v => (v > 0.005 ? 1 : v < -0.005 ? -1 : 0), grid = [0];
  for (let k = 0.005; k < maxK; k *= 1.03) grid.push(k); grid.push(maxK);
  let sign = 0, last = 0, zeroUntil = null; // último gasto con signo claro y último en que daba igual
  for (const k of grid) {
    const x = sgn(f(k));
    if (!x) { if (!sign) zeroUntil = k; continue; }
    if (x !== sign) {
      // Con diferencia de centavos cerca de cero gasto no hay un cruce real: solo cuenta si daba igual hasta un gasto apreciable
      if (sign || zeroUntil > 0.01) { let lo = sign ? last : zeroUntil, hi = k; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (sgn(f(m)) === x) hi = m; else lo = m; } out.push({ spend: r2(hi * yearly), dir: x > 0 ? 'gana' : 'pierde' }); }
      sign = x;
    }
    last = k;
  }
  return out;
}
const scale = (months, k) => months.map(m => Object.fromEntries(Object.entries(m).map(([c, x]) => [c, { n: x.n * k, msi: x.msi * k }])));
// Una tarjeta sola frente a otra (o frente a no usar ninguna), según cuánto gastes
export function breakEven(a, b, months, opt = {}) {
  const net = (c, k) => (c ? evalCard(c, scale(months, k), opt).net : 0), yearly = evalCard(a, months, opt).spend;
  return { yearly, now: r2(net(a, 1) - net(b, 1)), cross: yearly > 0 ? crossings(k => net(a, k) - net(b, k), yearly) : [] };
}
// Qué tan frágil es un plan: el mismo reparto, si algo cambia
export function stress(res, plan = res.pick) {
  const opt = { iva: res.iva, from: res.asOf }, cur = res.current, out = [], same = plan === cur, none = res.habits.months.map(() => ({}));
  // El cambio se aplica por igual a lo recomendado y a lo que haces hoy: la misma tarjeta puede estar en los dos lados
  const total = (p, fc, fm, fo) => p.rows.reduce((t, r) => t + (r.role === 'dejar' ? 0 : evalCard(fc(r.calc), fm(p.by[r.card.id] || none), { ...opt, ...fo }).net), 0);
  const gap = (fc = c => c, fm = m => m, fo = {}) => { const net = r2(total(plan, fc, fm, fo)); return { net, diff: r2(net - (same ? 0 : total(cur, fc, fm, fo))) }; };
  const add = (id, label, ...a) => { const g = gap(...a); out.push({ id, label, ...g, ok: g.diff > 0.004 }); };
  const used = plan.rows.filter(r => r.role === 'usar'), points = c => c.reward === 'puntos', worth = q => c => (points(c) ? { ...c, pointValue: (c.pointValue || 0) * q } : c);
  if (used.some(r => r.waived)) add('anualidad', 'Si un año no cumples la condición y te cobran la anualidad', undefined, undefined, { full: true });
  if (used.some(r => r.card.rules.length)) add('bonos', 'Si terminan las categorías bonificadas', c => ({ ...c, rules: [] }));
  if (used.some(r => points(r.card) && r.rewards > 0)) add('puntos', 'Si tus puntos valieran la mitad (ejemplo)', worth(0.5));
  if (res.habits.n >= 3) {
    const tot = m => Object.values(m.all).reduce((a, x) => a + x.n + x.msi, 0), i = res.habits.months.reduce((b, m, j, l) => (tot(m) < tot(l[b]) ? j : b), 0);
    add('gasto', `Si todo el año gastaras como en tu mes más bajo (${pesos(tot(res.habits.months[i]))})`, undefined, m => [m[i]]);
  }
  // Valor del punto y saldo financiado con los que la ventaja desaparece
  const adv = gap().diff, limits = [];
  if (adv > 0) {
    const zero = gap(worth(0)).diff, q = zero < 0 ? -zero / (adv - zero) : null, pt = used.filter(r => points(r.card) && r.rewards > 0); // la diferencia es una recta en el valor del punto
    if (q != null && pt.length) limits.push({ id: 'punto', pct: r2((1 - q) * 100), cards: pt.map(r => ({ name: r.card.name, now: r.card.pointValue, value: Math.round(r.card.pointValue * q * 1e4) / 1e4 })) });
    for (const r of used) if (r.card.kind === 'credito' && r.card.rate > 0) limits.push({ id: 'saldo', name: r.card.name, balance: r2(adv / (r.card.rate / 100 * (1 + res.iva / 100))) });
  }
  return { rows: out, limits, adv };
}

// ---------- ¿Con cuál pago? ----------
// Solo para algo que ya ibas a comprar. Cuenta lo que ya usaste de cada tope este mes.
export function bestFor(s, { cat, amt, msi = false, date = todayStr() }) {
  const own = cards(s).filter(c => c.acc && s.accounts.some(a => a.id === c.acc && !a.archived)), ym = monthOf(date), rows = [];
  for (const c of own) {
    const cats = {};
    for (const t of C.liveTx(s)) if (t.acc === c.acc && monthOf(t.date) === ym && t.date <= date && ['gasto', 'reembolso'].includes(t.kind)) { const x = (cats[t.cat || 'Otros gastos'] ||= { n: 0, msi: 0 }); if (t.kind === 'gasto') x[t.msi > 1 ? 'msi' : 'n'] += t.amt; else x.n -= t.amt; }
    for (const x of Object.values(cats)) if (x.n < 0) { x.msi = pos(x.msi + x.n); x.n = 0; }
    const after = { ...cats, [cat]: { ...(cats[cat] || { n: 0, msi: 0 }) } }; after[cat][msi ? 'msi' : 'n'] += amt;
    const v = unitValue(c), u = monthUnits(c, after, date) - monthUnits(c, cats, date), miss = v == null || c.reward == null || (c.reward !== 'ninguna' && c.base == null);
    const st = c.kind === 'credito' ? C.cardStatus(s, c.acc, date) : null, notes = [];
    if (c.carry > 0) notes.push('Tiene saldo que genera intereses: esta compra también los generaría.');
    if (msi && c.msiEarn == null && c.reward !== 'ninguna') notes.push('No se sabe si a meses da recompensas: se cuenta $0.');
    if (isStale(s, c, date)) notes.push('Confirma que sus condiciones sigan vigentes.');
    if (c.capYear != null) notes.push('Tiene un tope anual que aquí no se descuenta.');
    if (c.minRedeem || c.expiry) notes.push('Sus recompensas tienen mínimo para canjear o vencen.');
    const payBy = st?.known ? C.payDateFor(s.accounts.find(a => a.id === c.acc), C.lastCut(s.accounts.find(a => a.id === c.acc), date) === date ? date : st.nextCut) : null;
    rows.push({ card: c, value: miss ? null : r2(u * v * (c.useShare ?? 100) / 100), payBy, days: payBy ? diffDays(date, payBy) : null, avoid: c.carry > 0, stale: isStale(s, c, date), notes });
  }
  return rows.sort((a, b) => (a.avoid - b.avoid) || (b.value ?? -1) - (a.value ?? -1) || (b.days ?? 0) - (a.days ?? 0) || a.card.name.localeCompare(b.card.name));
}
