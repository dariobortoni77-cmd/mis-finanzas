// Capas de dinero. Tres preguntas distintas sobre los MISMOS pesos:
//   Lugar      ¿dónde está?      cuentas e inversiones          suma = tu dinero
//   Propósito  ¿para qué es?     un peso, un solo propósito     suma = tu dinero
//   Origen     ¿de dónde salió?  capital, realizado, no real.   suma = tu patrimonio
// Cada celda es (lugar, propósito, monto): por construcción nada se cuenta dos veces.
// "Capital protegido" es un piso de valor, no un montón aparte: puede estar invertido.
// Nada de aquí cambia saldos ni movimientos.
import * as C from './core.js';
import * as R from './rendimientos.js';
const { r2, todayStr, uid, now } = C;
const sum = (a, f = x => x) => r2(a.reduce((x, y) => x + f(y), 0));
const pos = n => Math.max(0, n);

export const PENDING = 'Gastos fijos por pagar';
export const PURPOSES = {
  cotidiano: 'Dinero cotidiano',
  compromiso: 'Compromisos financieros',
  emergencia: 'Fondo de emergencia',
  metas: 'Metas',
  disfrutar: 'Reservado para disfrutar',
  oportunidad: 'Efectivo listo para invertir',
  crecimiento: 'Capital destinado al crecimiento',
  plazo: 'A plazo y otros activos',
  libre: 'Sin propósito asignado'
};

// ---------- Asignaciones que hace la persona ----------
// { id, kind: 'compromiso' | 'emergencia' | 'oportunidad', name, amt, acc, goal, date, done, del, at, upd }
const list = s => (s.wealth?.plans || []).filter(p => !p.del);
export const plans = (s, kind = null) => list(s).filter(p => !p.done && (!kind || p.kind === kind));
export function savePlan(s, x, id = null) {
  const errs = [], a = s.accounts.find(q => q.id === x.acc), g = x.goal && s.goals.find(q => q.id === x.goal && !q.del);
  if (!['compromiso', 'emergencia', 'oportunidad'].includes(x.kind)) errs.push('Elige para qué es.');
  if (x.goal ? !g : !(x.amt > 0)) errs.push(x.goal ? 'Esa meta ya no existe.' : 'Escribe un monto mayor a cero.');
  if (x.kind === 'compromiso' && !(x.name || '').trim()) errs.push('Escribe qué vas a pagar.');
  if (x.kind === 'compromiso' && !/^\d{4}-\d\d-\d\d$/.test(x.date || '')) errs.push('Falta la fecha.');
  if (!x.goal && (!a || a.archived || !['debito', 'efectivo', 'ahorro', 'inversion'].includes(a.type) || a.block === 'negocio')) errs.push('Elige en qué cuenta está ese dinero.');
  if (a?.liq === 'congelada' && x.kind !== 'compromiso') errs.push(`${a.name} está a plazo: no sirve para algo que necesitas de inmediato.`);
  if (errs.length) return { errs };
  const at = now(), w = R.wealth(s), old = (w.plans || []).find(p => p.id === id);
  const p = { id: old?.id || uid(), at: old?.at || at, kind: x.kind, name: (x.name || '').trim() || null, amt: x.goal ? null : r2(x.amt), acc: x.goal ? null : x.acc, goal: x.goal || null, date: x.date || null, upd: at };
  // Con cuánto empezó el mes: así lo que ya apartaste este mes no se vuelve a pedir
  const ym = C.monthOf(todayStr()); p.was = !old ? { ym, amt: 0 } : old.was?.ym === ym ? old.was : { ym, amt: C.monthOf(C.ymd(new Date(old.at))) === ym ? 0 : old.amt || 0 };
  w.plans = old ? w.plans.map(q => (q.id === id ? p : q)) : [...(w.plans || []), p];
  return { errs, plan: p };
}
const patch = (s, id, x) => { const w = R.wealth(s), t = now(); w.plans = (w.plans || []).map(p => (p.id === id ? { ...p, ...x, upd: t } : p)); };
export const removePlan = (s, id) => patch(s, id, { del: true });
export const donePlan = (s, id) => patch(s, id, { done: true });

// Lo más que harían falta los fijos posteriores a este mes, día por día, contando los ingresos fijos que llegan antes (35 días)
export function adelanto(s, asOf = todayStr(), cual = () => true) {
  const fm = C.monthEnd(C.monthOf(asOf)), l = C.matchRecurring(s, asOf, C.addDays(asOf, 35)).pending.filter(p => (p.r.kind === 'ingreso' || cual(p.r)) && (p.r.kind === 'ingreso' ? p.date > asOf : p.date > fm && s.accounts.find(a => a.id === p.r.acc)?.type !== 'credito')).sort((a, b) => a.date.localeCompare(b.date) || (a.r.kind === 'ingreso' ? 1 : -1)); let van = 0, max = 0;
  for (const p of l) { van = r2(van + (p.r.kind === 'ingreso' ? -p.amt : p.amt)); if (van > max) max = van; } return max;
}

// ---------- Propósito y lugar ----------
export function layers(s, asOf = todayStr()) {
  const tot = C.blockTotals(s, asOf), v = C.accountValues(s, asOf), av = C.available(s, asOf), h = Object.values(C.holdings(s, asOf));
  const rows = [], pools = [], short = [], notes = [];
  const put = (p, purpose, amt, extra = {}) => { if (amt = r2(amt)) rows.push({ acc: p.id, name: p.name, inst: p.inst || p.name, block: p.block, purpose, amt, liquid: !!p.liquid, ...extra }); };
  for (const a of s.accounts) {
    if (!['cotidiano', 'ahorro', 'patrimonio'].includes(a.block)) continue;
    const cash = v[a.id].cash;
    if (a.type === 'credito') { if (v[a.id].value > 0) put(a, 'cotidiano', v[a.id].value); continue; } // saldo a favor
    const p = { id: a.id, name: a.name, inst: a.inst, block: a.block, type: a.type, left: pos(cash), liquid: a.liq !== 'congelada' && ['debito', 'efectivo', 'ahorro', 'inversion'].includes(a.type) };
    pools.push(p);
    if (cash < 0) { put(p, a.block === 'cotidiano' ? 'cotidiano' : 'libre', cash); notes.push(`${a.name} está en negativo.`); }
    for (const x of h) if (x.acc === a.id && x.qty !== 0) {
      const usdCash = x.ticker === C.CASH_USD || s.assets[x.ticker]?.cls === 'efectivo';
      put(p, usdCash ? 'libre' : 'crecimiento', x.value ?? x.cost, { ticker: x.ticker, liquid: false, estimated: x.value == null, usdCash });
    }
  }
  // Toma dinero de una lista de lugares. Un peso tomado ya no está disponible para nada más.
  const take = (ok, amt, purpose, name) => {
    let need = r2(amt);
    for (const p of pools) { if (need <= 0) break; if (!ok(p)) continue; const x = r2(Math.min(p.left, need)); if (x > 0) { put(p, purpose, x, { why: name }); p.left = r2(p.left - x); need = r2(need - x); } }
    if (need > 0) short.push({ purpose, name, missing: need });
    return r2(amt - need);
  };
  const daily = p => p.block === 'cotidiano' && p.liquid, at = id => p => p.id === id;
  if (av.cardDebt > 0) take(daily, av.cardDebt, 'compromiso', 'Por pagar de tarjetas');
  if (av.pendExp > 0) take(daily, av.pendExp, 'compromiso', PENDING);
  const due = plans(s, 'compromiso').sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  for (const c of due) take(at(c.acc), c.amt, 'compromiso', c.name);
  const asFund = new Set();
  for (const e of plans(s, 'emergencia').sort((a, b) => a.at - b.at)) {
    if (!e.goal) { take(p => p.id === e.acc && p.liquid, e.amt, 'emergencia', 'Fondo de emergencia'); continue; }
    const g = s.goals.find(q => q.id === e.goal && !q.del);
    if (g && !asFund.has(g.id)) { asFund.add(g.id); if (g.saved > 0) take(p => p.block === 'ahorro' && p.liquid, g.saved, 'emergencia', g.name); }
  }
  const goals = s.goals.filter(g => !g.del && !asFund.has(g.id) && g.saved > 0).sort((a, b) => a.date.localeCompare(b.date));
  const goalCover = goals.map(g => ({ id: g.id, name: g.name, cost: g.cost, saved: g.saved, covered: take(p => p.block === 'ahorro', g.saved, 'metas', g.name) }));
  const d = R.distributable(s, asOf), kept = r2(d.reserved.left - (d.reserveShort || 0));
  if (kept > 0) take(p => p.block === 'patrimonio' && p.liquid, kept, 'disfrutar', 'Reservado para disfrutar');
  for (const o of plans(s, 'oportunidad').sort((a, b) => a.at - b.at)) take(p => p.id === o.acc && p.liquid, o.amt, 'oportunidad', 'Efectivo listo para invertir');
  // Lo que vence al empezar el mes siguiente, antes de otro ingreso, sigue siendo dinero diario, pero no se puede mover a otro lado
  const luego = {}; let ade = adelanto(s, asOf); for (const p of pools) if (ade > 0 && daily(p) && p.left > 0) { luego[p.id] = r2(Math.min(ade, p.left)); ade = r2(ade - luego[p.id]); }
  for (const p of pools) if (p.left > 0) put(p, !p.liquid ? 'plazo' : p.block === 'cotidiano' ? 'cotidiano' : 'libre', p.left);

  const money = r2(tot.cotidiano + tot.ahorro + tot.patrimonio);
  const by = Object.fromEntries(Object.keys(PURPOSES).map(k => [k, sum(rows.filter(r => r.purpose === k), r => r.amt)]));
  const places = s.accounts.filter(a => rows.some(r => r.acc === a.id)).map(a => ({ id: a.id, name: a.name, inst: a.inst || a.name, block: a.block, amt: sum(rows.filter(r => r.acc === a.id), r => r.amt) }));
  // Un compromiso que también está dado de alta como gasto fijo se apartaría dos veces
  for (const c of due) { const f = av.pend.find(p => p.r.kind === 'gasto' && Math.abs(p.amt - c.amt) < 0.01 && Math.abs(C.diffDays(p.date, c.date)) <= 6); if (f) notes.push(`"${c.name}" podría ser el mismo pago que tu gasto fijo "${f.r.name}". Si es así, quita uno.`); }
  if (av.msiLater > 0) notes.push('Las mensualidades sin intereses posteriores se muestran, pero no se apartan: se pagan con ingresos futuros.');
  if (tot.estimated) notes.push('Falta el precio de alguna inversión: se usó su costo.');
  return { luego, money, by, rows, places, short, notes, commits: due, goals: goalCover, debt: tot.deuda, msiLater: av.msiLater, neto: tot.neto, negocio: tot.negocio, patrimonio: tot.patrimonio, estimated: tot.estimated, dist: d };
}
// Dinero de una cuenta que no tiene otro destino
export const FREE = ['cotidiano', 'libre', 'oportunidad'];
export const freeIn = (lay, acc, use = FREE) => pos(sum(lay.rows.filter(r => r.acc === acc && r.liquid && use.includes(r.purpose)), r => r.amt) - (use.includes('cotidiano') ? lay.luego?.[acc] || 0 : 0));
export const SPEND = ['cotidiano', 'libre']; // para gastar: lo apartado para invertir no cuenta
// Efectivo inmediato sin destino, aparte del dinero del día a día y del fondo de emergencia
export const spare = lay => pos(sum(lay.rows.filter(r => r.liquid && ['libre', 'oportunidad'].includes(r.purpose)), r => r.amt));

// ---------- Origen del patrimonio ----------
// valor = capital + realizado que sigue dentro + no realizado + ajustes + otros (exacto)
export function origin(s, asOf = todayStr()) {
  const pt = C.patrimony(s, asOf), y = R.yields(s, asOf), d = R.distributable(s, asOf), f = pt.flows;
  const cashed = R.confirmedBetween(s, '0000-01-01', asOf).total;
  const realized = r2(cashed + f.inicialRend);                       // todo lo cobrado o vendido, neto de costos de la cuenta
  const used = r2(f.retirosRend + f.gastosPagados);                  // ya salió
  const inside = r2(realized - used), unrealized = r2(y.unrealizedGain + y.unrealizedLoss);
  const rest = r2(pt.value - inside - unrealized - y.adj), known = !pt.histUnknown;
  const capital = known ? pt.netContrib : rest, other = known ? r2(rest - pt.netContrib) : 0;
  const reserved = r2(d.reserved.left - (d.reserveShort || 0)), enjoy = d.available, rest2 = enjoy == null ? null : r2(inside - reserved - enjoy);
  return {
    value: pt.value, known, capital, inside, unrealized, adj: y.adj, other,
    // Reparto: retirado + reservado + disponible + reinvertido − lo que salió de tu capital = realizado. null = no se puede separar
    realized, used, reserved, enjoy, reinvested: rest2 == null ? null : pos(rest2), overused: rest2 == null ? null : pos(-rest2),
    // Piso que proteges (nominal + inflación). No se suma: se compara contra el valor.
    floor: d.protected, floorBase: d.base ?? null, floorIndex: d.index ?? null, mode: d.mode, margin: d.protected == null ? null : r2(pt.value - d.protected),
    missing: d.missing, estimated: y.estimated, pending: y.unrealizedPending, quality: d.quality
  };
}
