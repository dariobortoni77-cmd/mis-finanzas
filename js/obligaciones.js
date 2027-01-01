// Quién paga qué: lo que sale de tu dinero y lo que paga exclusivamente tu negocio. Solo lee; no cambia nada
import * as C from './core.js';
import { pagosPorVenir } from './distribucion.js';
const { r2, todayStr, addDays } = C, sum = l => r2(l.reduce((t, x) => t + x.amt, 0)), caja = l => ({ list: l, total: sum(l) });
// El negocio visto solo, con la misma cuenta de pagos: sus fijos, sus tarjetas y nada tuyo
function soloNegocio(s) {
  const suyas = new Set(s.accounts.filter(C.delNegocio).map(a => a.id)), fijos = new Set(s.recurring.filter(r => suyas.has(r.acc)).map(r => r.id)), suyo = x => suyas.has(x.acc) || suyas.has(x.to) || fijos.has(x.recur); // un fijo suyo que pagaste tú y ligaste ya está pagado
  return { ...s, accounts: s.accounts.filter(a => suyas.has(a.id)).map(a => ({ ...a, block: 'cotidiano' })), recurring: s.recurring.filter(r => suyas.has(r.acc)), tx: s.tx.filter(suyo), goals: [], settings: { ...s.settings, savingsTarget: null }, wealth: { ...s.wealth, plans: [] } };
}
export function obligaciones(s, asOf = todayStr(), dias = 30) {
  const hasta = addDays(asOf, dias), lee = q => pagosPorVenir(q, asOf, hasta).list.filter(p => (p.fecha || p.date) <= hasta).map(p => ({ id: p.id, name: p.name, date: p.fecha || p.date, amt: p.amt, vencido: !!p.vencido }));
  const cta = new Map(s.accounts.map(a => [a.id, a])), del = id => C.delNegocio(cta.get(id)), entre = { puse: 0, volvio: 0 };
  for (const t of C.liveTx(s)) if (t.kind === 'transfer' && t.date <= asOf && t.date.slice(0, 4) === asOf.slice(0, 4) && cta.has(t.acc) && cta.has(t.to) && del(t.acc) !== del(t.to)) { const k = del(t.to) ? 'puse' : 'volvio'; entre[k] = r2(entre[k] + t.amt); }
  return { asOf, dias, mias: caja(lee(s)), negocio: caja(s.accounts.some(C.delNegocio) ? lee(soloNegocio(s)) : []), entre };
}
