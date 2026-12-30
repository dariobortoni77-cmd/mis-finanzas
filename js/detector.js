// Detector de ineficiencias: encuentra hechos en tus movimientos. No calcula beneficios ni prioridades: eso es del motor.
// Lo que Mi dinero ya vigila (dinero sin rendir, topes, promociones, comisiones de ahorro) no se repite aquí.
// Cada hallazgo dice con qué movimientos se sostiene y qué tan seguro es. "alta" = se ve en tus registros; "media" = parece.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as T from './tarjetas.js';
import { floor } from './cuentas.js';
const { r2, todayStr, addDays, diffDays, monthOf, prevMonth, monthEnd } = C, sum = (l, f = x => x) => r2(l.reduce((a, x) => a + f(x), 0)), median = l => { const s = [...l].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
export const TYPES = { suscripcion: 'Cobro que se repite', sin_registrar: 'Cobro fijo sin registrar', aumento: 'Subió un cobro fijo', doble: 'Posible cobro doble', comision: 'Comisiones que quizá puedas evitar', interes: 'Intereses de tarjeta', parado: 'Dinero sin usar en tu casa de bolsa', recompensa: 'Recompensas que no aprovechaste', habito: 'Cambió un hábito de gasto' };
// Lo que ya avisa Mi dinero, para que el motor no lo pida dos veces
export const ELSEWHERE = ['dinero sin rendir', 'saldo arriba del tope', 'promoción por vencer', 'comisiones de cuentas de ahorro', 'tarjeta que más conviene'];
const DROP = /^(pago|compra|cargo|gaste|pague|compre|pesos|mensualidad|suscripcion|recurrente|mexico|mex|com|www|del|con|por|para|los|las|una|the|and|sa|cv|de|en|el|la|mi)$/;
export const merchant = t => C.normTxt(t.merch || t.desc || '').replace(/[^a-z0-9ñ]+/g, ' ').split(' ').filter(w => w.length > 1 && !/^\d+$/.test(w) && !/\d{4,}/.test(w) && !DROP.test(w)).slice(0, 2).join(' ');
const steady = l => { const m = median(l); return m > 0 && l.every(v => Math.abs(v - m) <= Math.max(2, m * .02)); };

export function findings(s, { asOf = todayStr(), prefs = null } = {}) {
  const out = [], seen = R.cfg(s, 'hallazgos', {}) || {}, add = x => { const q = seen[x.id]; if (q && q.until > asOf && !(x.amount > (q.v || 0) * 1.1 + 1)) return; out.push({ confidence: 'media', ask: null, evidence: [], period: null, ...x, title: TYPES[x.type] }); };
  const from = addDays(asOf, -400), tx = C.liveTx(s).filter(t => t.date > from && t.date <= asOf), buys = tx.filter(t => t.kind === 'gasto' && C.esMio(s, t) && !(t.msi > 1)), by = new Map(), acc = Object.fromEntries(s.accounts.map(a => [a.id, a]));
  for (const t of buys) { const k = merchant(t); if (k) (by.get(k) || by.set(k, []).get(k)).push(t); }
  const fixed = s.recurring.filter(r => r.active && r.kind === 'gasto'), isFixed = (l, k) => l.some(t => t.recur) || fixed.some(r => { const m = merchant({ desc: r.name }); return m && (k.includes(m) || m.includes(k)); });

  for (const [k, l0] of by) {
    const l = [...l0].sort((a, b) => a.date.localeCompare(b.date)), step = l.slice(1).map((t, i) => diffDays(l[i].date, t.date)), name = l.at(-1).merch || l.at(-1).desc, dup = [];
    // Dos cobros iguales, muy juntos, cuando no es tu costumbre. Un café diario del mismo precio no cuenta
    for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (a.acc === b.acc && r2(a.amt) === r2(b.amt) && b.amt >= 50 && step[i - 1] <= 2) dup.push([a, b]); }
    const habit = dup.length > 2 || l.filter(t => dup[0] && r2(t.amt) === r2(dup[0][0].amt)).length > dup.length + 4 && !monthly(step, dup.length); for (const [a, b] of habit ? [] : dup) if (diffDays(b.date, asOf) <= 60) add({ id: `doble:${b.id}`, type: 'doble', amount: b.amt, facts: `${name}: dos cobros de ${T.pesos(b.amt)} el ${a.date}${a.date === b.date ? '' : ` y el ${b.date}`}.`, evidence: [a.id, b.id], confidence: a.imp && b.imp ? 'alta' : 'media', ask: a.imp && b.imp ? '¿Reconoces los dos? Si no, pide una aclaración a tu banco.' : '¿Fueron dos compras o la registraste dos veces?' });
    // Cobro mensual o anual
    const u = l.filter((t, i) => !i || step[i - 1] > 2), st = u.slice(1).map((t, i) => diffDays(u[i].date, t.date)), every = st.length >= 2 && st.slice(-6).every(d => d >= 25 && d <= 36) ? 30 : st.length && st.every(d => d >= 350 && d <= 380) ? 365 : 0; if (!every) continue;
    const last = u.at(-1), late = diffDays(last.date, asOf); if (late > every + 15) continue; // ya no se cobra
    const amts = u.map(t => t.amt), prev = amts.slice(-7, -1), sub = last.cat === 'Suscripciones' || steady(amts.slice(-3)), yearly = r2(last.amt * (every === 30 ? 12 : 1)), ev = u.slice(-6).map(t => t.id);
    if (prev.length >= (every === 365 ? 1 : 2) && steady(prev) && last.amt - median(prev) >= Math.max(10, median(prev) * .05)) add({ id: `aumento:${k}:${monthOf(last.date)}`, type: 'aumento', amount: r2(last.amt - median(prev)), period: every === 30 ? 'mes' : 'año', facts: `${name} pasó de ${T.pesos(median(prev))} a ${T.pesos(last.amt)} el ${last.date}.`, evidence: ev, confidence: 'alta', ask: '¿Sabías del aumento?' });
    if (!sub) continue;
    if (!isFixed(u, k)) add({ id: `sin_registrar:${k}`, type: 'sin_registrar', amount: last.amt, period: every === 30 ? 'mes' : 'año', facts: `${name} se cobra cada ${every === 30 ? 'mes' : 'año'} (${u.length} veces) y no está en tus gastos fijos.`, evidence: ev, confidence: 'alta', ask: '¿Lo agregas a tus gastos fijos?' });
    // Norte no puede saber si usas algo: solo pregunta, y no más de dos veces al año
    if (last.cat === 'Suscripciones' && (u.length >= 5 || every === 365)) add({ id: `suscripcion:${k}`, type: 'suscripcion', amount: yearly, period: 'año', facts: `${name}: ${T.pesos(last.amt)} al ${every === 30 ? 'mes' : 'año'}${every === 30 ? `, ${T.pesos(yearly)} al año` : ''}.`, evidence: ev, ask: '¿La sigues usando?' });
  }

  // Comisiones e intereses de tarjetas y cuentas de todos los días. Las de ahorro ya las revisa Mi dinero
  const q90 = buys.filter(t => t.date > addDays(asOf, -90)), kind = t => (t.tag === 'interes' || (acc[t.acc]?.type === 'credito' && /\binteres/.test(C.normTxt(t.desc || ''))) ? 'interes' : t.tag === 'comision' || /\b(comision|anualidad)\b/.test(C.normTxt(t.desc || '')) ? 'comision' : null);
  for (const a of s.accounts) for (const k of ['comision', 'interes']) { const l = q90.filter(t => t.acc === a.id && kind(t) === k); if (l.length) add({ id: `${k}:${a.id}`, type: k, amount: sum(l, t => t.amt), period: '90 días', facts: `${a.name}: ${T.pesos(sum(l, t => t.amt))} en ${l.length} ${l.length === 1 ? 'cargo' : 'cargos'}.`, evidence: l.map(t => t.id), confidence: 'alta', ask: k === 'comision' ? '¿Sabes por qué te la cobran?' : null }); }

  // Efectivo y dividendos que llevan 60 días quietos en la casa de bolsa
  for (const a of s.accounts.filter(a => a.type === 'inversion' && !a.archived)) {
    const low = floor(s, a.id, asOf, 60), dv = tx.filter(t => t.kind === 'dividendo' && t.acc === a.id && t.cur !== 'USD' && t.date > addDays(asOf, -180)), d = Math.min(low || 0, sum(dv, t => t.amt)); if (low >= 500) add({ id: `parado:${a.id}`, type: 'parado', amount: low, facts: `${a.name}: ${T.pesos(low)} sin invertir desde hace al menos 60 días${d >= 1 ? `; ${T.pesos(d)} pueden ser dividendos` : ''}.`, evidence: dv.map(t => t.id), confidence: 'alta' });
    const row = d0 => Object.values(C.holdings(s, d0)).find(p => p.ticker === C.CASH_USD && p.acc === a.id)?.qty || 0, now = row(asOf); if (now >= 30) { const mv = tx.filter(t => t.date > addDays(asOf, -60) && C.usdDelta(t)?.acc === a.id).map(t => t.date), min = Math.min(now, row(addDays(asOf, -60)), ...[...new Set(mv)].map(row)); if (min >= 30) add({ id: `parado:${a.id}:usd`, type: 'parado', amount: s.fx.USD?.rate > 0 ? r2(min * s.fx.USD.rate) : null, usd: r2(min), facts: `${a.name}: ${r2(min)} dólares sin invertir desde hace al menos 60 días.`, confidence: 'alta' }); }
  }

  // El mes pasado, ¿otra tarjeta tuya daba más por lo mismo?
  const pm = prevMonth(monthOf(asOf)), cell = {}; for (const t of buys) if (monthOf(t.date) === pm && acc[t.acc]?.type === 'credito') { const c = cell[`${t.acc}|${t.cat}`] ||= { acc: t.acc, cat: t.cat, amt: 0, ids: [] }; c.amt = r2(c.amt + t.amt); c.ids.push(t.id); }
  let lost = 0; const ids = [], why = []; for (const c of Object.values(cell)) { const l = T.bestFor(s, { cat: c.cat, amt: c.amt, date: asOf }).filter(r => r.value != null && !r.stale && !r.avoid), u = l.find(r => r.card.acc === c.acc), b = [...l].sort((a, z) => z.value - a.value)[0]; if (u && b && b !== u && b.value - u.value >= 5) { lost = r2(lost + b.value - u.value); ids.push(...c.ids); why.push(`${c.cat} con ${b.card.name}`); } }
  if (lost >= 30) add({ id: `recompensa:${pm}`, type: 'recompensa', amount: lost, period: 'mes', facts: `En ${pm} pudiste ganar unos ${T.pesos(lost)} más: ${why.slice(0, 3).join(', ')}.`, evidence: ids });

  // Hábitos: los tres últimos meses completos contra los seis anteriores. Un mes raro no basta
  const ms = []; for (let m = pm, i = 0; i < 9; i++, m = prevMonth(m)) ms.push(m); const first = C.liveTx(s).filter(t => t.kind === 'gasto').map(t => t.date).sort()[0];
  if (first && first <= ms[8] + '-05') { const st = ms.map(m => C.monthStats(s, m).byCat); for (const c of new Set(st.flatMap(x => Object.keys(x)))) { if (prefs?.cats?.includes(c)) continue; const v = st.map(x => x[c] || 0), a = v.slice(0, 3), b = v.slice(3), ma = median(a), mb = median(b), up = ma > mb; if (Math.abs(ma - mb) < Math.max(300, mb * .25) || !a.every(x => (up ? x > mb * 1.1 : x < mb * .9)) || (up && Math.max(...b) >= ma)) continue; add({ id: `habito:${c}`, type: 'habito', cat: c, amount: r2(Math.abs(ma - mb)), up, period: 'mes', known: `up-${c}`, facts: `${c}: antes unos ${T.pesos(mb)} al mes; los últimos tres, unos ${T.pesos(ma)}.`, evidence: buys.filter(t => t.cat === c && t.date >= ms[2] + '-01' && t.date <= monthEnd(ms[0])).map(t => t.id).slice(-30), confidence: 'alta', ask: up ? '¿Es algo que quieres mantener?' : null }); } }
  return out.sort((a, b) => TYPES_ORDER.indexOf(a.type) - TYPES_ORDER.indexOf(b.type) || (b.amount || 0) - (a.amount || 0) || a.id.localeCompare(b.id));
}
const TYPES_ORDER = ['doble', 'interes', 'aumento', 'comision', 'parado', 'sin_registrar', 'suscripcion', 'recompensa', 'habito'], monthly = (step, d) => step.filter(x => x >= 25 && x <= 36).length > d;
// "Está bien" o "la sigo usando": no vuelve en medio año, salvo que el monto suba
export function dismiss(s, f, { asOf = todayStr(), days = 182 } = {}) { const l = R.cfg(s, 'hallazgos', {}) || {}, was = R.cfgDate(s, 'hallazgos'); R.setCfg(s, 'hallazgos', { ...Object.fromEntries(Object.entries(l).filter(([, q]) => q.until > asOf)), [f.id]: { until: addDays(asOf, days), v: f.amount || 0 } }, asOf); return () => R.setCfg(s, 'hallazgos', l, was || asOf); }
