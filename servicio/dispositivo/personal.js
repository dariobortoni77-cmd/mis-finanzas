// Puente con los cálculos que ya tiene la app: aquí no hay fórmulas de gastos, presupuesto ni pagos, solo se eligen y se ordenan sus resultados.
// Corre con la bóveda abierta. Nada de esto se envía.
import * as C from '../../js/core.js'; import { budgetStatus, recommendations, fmt } from '../../js/insights.js';
// Pagos conocidos: fijos y tarjetas. Una tarjeta sin uso reciente ni mensualidades no genera recordatorios futuros.
export function pagos(s, hoy, dias = 400) {
  const fin = C.addDays(hoy, dias), l = C.pendingRecurring(s, C.addDays(hoy, -6), fin).filter(p => p.r.kind === 'gasto' && (p.date >= hoy || (p.date >= C.addDays(hoy, p.r.freq === 'weekly' ? -3 : -6) && p.date >= (p.r.start || hoy)))) /* sin registrar no es lo mismo que pagado: sigue visible el mismo plazo en que core.js aún acepta el pago */.map(p => ({ id: `${p.r.id}-${p.date}`, nombre: p.r.name, fecha: p.date, monto: p.amt }));
  for (const a of s.accounts.filter(a => a.type === 'credito' && !a.archived && a.cutDay && a.payDay)) {
    const c = C.cardStatus(s, a.id, hoy), pon = (fecha, monto) => { if (fecha <= fin && !l.some(x => x.id === `${a.id}-${fecha}`)) l.push({ id: `${a.id}-${fecha}`, nombre: a.name, fecha, monto }); }; if (c.toPay > 0) pon(c.payDate, c.toPay); if (c.nextStatement > 0) pon(c.nextPayDate, null); // el estado de cuenta aún no cierra: sin monto
    const viva = C.liveTx(s).some(t => t.acc === a.id && t.kind === 'gasto' && t.date > C.addDays(hoy, -90)); for (const u of c.upcoming) if (u.amt > 0) pon(u.payDate, null); if (viva) for (let k = C.nextCut(a, c.nextCut), f; (f = C.payDateFor(a, k)) <= fin; k = C.nextCut(a, k)) pon(f, null);
  } return l.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
export function delDia(s, hoy) {
  const ym = C.monthOf(hoy), n = +hoy.slice(8), st = C.monthStats(s, ym, n), total = C.r2(st.expense - (n > 1 ? C.monthStats(s, ym, n - 1).expense : 0)), tx = st.txs.filter(t => t.date === hoy), cat = {}; for (const t of tx) cat[t.cat] = C.r2((cat[t.cat] || 0) + t.amt);
  const B = budgetStatus(s, ym, hoy), av = C.available(s, hoy); return { total, n: tx.length, cat: Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([nombre, monto]) => ({ nombre, monto })), mes: st.expense, presupuesto: B.filter(b => b.over || cat[b.cat] || (b.pace > 1.25 && b.spent > b.budget * 0.5)), hayPresupuesto: B.length > 0, disponible: av.projected };
}
// mejoras: la lista «hoy» de Mi dinero (myMoney(s, { asOf }).hoy) cuando esté integrada. Sustituye a recommendations() para no avisar dos veces lo mismo.
const deRecomendaciones = (s, hoy) => recommendations(s, hoy).filter(r => r.kind !== 'info' && !/^(El pago de|Hoy vence)/.test(r.title) && !/^Te pasaste|más rápido de lo previsto$/.test(r.title)).map(r => ({ id: r.title.replace(/[\d$,.%]+/g, '#'), sev: r.kind === 'alerta' ? 3 : 2, titulo: r.title })); // pagos y presupuesto ya tienen su sección
export const paraReporte = (s, hoy, { mejoras } = {}) => ({ fmt, pagos: pagos(s, hoy, 14), dia: delDia(s, hoy), atender: mejoras ? mejoras.map(m => ({ id: m.id, sev: m.area === 'riesgo' ? 3 : 2, titulo: m.title })) : deRecomendaciones(s, hoy) });
