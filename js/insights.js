// Conclusiones calculadas con reglas y matemáticas (sin IA).
import {
  todayStr, monthOf, prevMonth, parseD, daysInMonth, addDays, diffDays, r2, pad,
  monthStats, available, monthProjection, liveTx, blockOf, patrimony, exposure, holdings,
  balances, pendingRecurring, monthEnd
} from './core.js';
import { cardStatus, cardOverdue, extraIncome, esNec } from './core.js';
import { distributable } from './rendimientos.js';
import { layers } from './capas.js';
import { fundNote } from './riesgo.js';

export const fmt = n => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2, minimumFractionDigits: 0 });
const pct = x => Math.round(x * 100) + '%';

// ---------- Análisis de gastos ("fugas") ----------
export function spendingInsights(s, ym = monthOf(todayStr()), date = todayStr()) {
  const out = [];
  const isCur = ym === monthOf(date);
  const day = isCur ? parseD(date).getDate() : daysInMonth(ym);
  const st = monthStats(s, ym, day);
  const prev = monthStats(s, prevMonth(ym), day);
  const txs = st.txs;
  if (!txs.length) return out;

  // Déficit
  if (st.income > 0 && st.expense > st.income) {
    out.push({ id: 'deficit', sev: 3, title: `Este mes gastas más de lo que recibes`, body: `Llevas ${fmt(st.expense)} en gastos contra ${fmt(st.income)} de ingresos: una diferencia de ${fmt(st.expense - st.income)}. Tu patrimonio no debería cubrir tu día a día.`, filter: { kind: 'gasto' } });
  }
  // Gastos hormiga
  const lim = s.settings.smallTicket || 200;
  const small = txs.filter(t => t.amt < lim);
  const smallSum = r2(small.reduce((x, t) => x + t.amt, 0));
  if (small.length >= 5 && smallSum >= 500) {
    out.push({ id: 'hormiga', sev: 2, title: `${fmt(smallSum)} en ${small.length} compras menores a ${fmt(lim)}`, body: `Por separado parecen poco, pero juntas son el ${pct(smallSum / st.expense)} de tus gastos del mes.`, filter: { kind: 'gasto', max: lim } });
  }
  // Aumento por categoría vs mismo periodo del mes anterior
  if (prev.expense > 0) {
    const ups = Object.entries(st.byCat).map(([c, v]) => [c, v, prev.byCat[c] || 0]).filter(([, v, p]) => v - p >= 500 && (p === 0 ? v >= 800 : (v - p) / p >= 0.25)).sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]));
    for (const [c, v, p] of ups.slice(0, 2)) {
      out.push({ id: 'up-' + c, sev: 2, title: p ? `${c}: ${fmt(v - p)} más que el mes pasado` : `${c}: ${fmt(v)} este mes y nada el anterior`, body: p ? `Al día ${day} llevas ${fmt(v)}; el mes pasado a esta fecha llevabas ${fmt(p)} (+${pct((v - p) / p)}).` : `A esta misma fecha del mes pasado no tenías gastos en ${c.toLowerCase()}.`, filter: { kind: 'gasto', cat: c } });
    }
  }
  // Fin de semana vs entre semana (discrecional)
  const dTx = txs.filter(t => !esNec(s, t));
  const dSum = dTx.reduce((x, t) => x + t.amt, 0);
  if (dTx.length >= 6 && dSum >= 1000) {
    const we = dTx.filter(t => [0, 5, 6].includes(parseD(t.date).getDay())).reduce((x, t) => x + t.amt, 0);
    const share = we / dSum;
    if (share >= 0.55) out.push({ id: 'finde', sev: 1, title: `El ${pct(share)} de tus gastos discrecionales cae en fin de semana`, body: `${fmt(we)} de ${fmt(dSum)} se gastaron de viernes a domingo. Si fijas un monto para el fin de semana, es más fácil controlarlo.`, filter: { kind: 'gasto', weekend: true, disc: true } });
  }
  // Comercio donde más gastas
  const byDesc = {};
  for (const t of txs) { const k = (t.merch || t.desc || '').toLowerCase().replace(/\d+|\$|pesos|gaste|pague|compre|en |con /g, '').trim(); if (k.length > 2) (byDesc[k] ||= { n: 0, v: 0, label: t.merch || t.desc }).n++, byDesc[k].v += t.amt; }
  const topM = Object.entries(byDesc).filter(([, x]) => x.n >= 3).sort((a, b) => b[1].v - a[1].v)[0];
  if (topM && topM[1].v >= 600) out.push({ id: 'merch', sev: 1, title: `${fmt(topM[1].v)} en "${topM[1].label}"`, body: `${topM[1].n} compras este mes. Es el concepto que más se repite.`, filter: { kind: 'gasto', q: topM[0] } });
  // Retiros del ahorro personal
  if (st.fromSavings >= 1000) out.push({ id: 'ahorro', sev: 2, title: `Sacaste ${fmt(st.fromSavings)} de tu ahorro personal`, body: `Ese dinero estaba apartado para tus objetivos. Revisa si fue un gasto planeado.`, filter: { fromBlock: 'ahorro' } });
  // Suscripciones
  const subs = s.recurring.filter(r => r.active && r.kind === 'gasto' && r.cat === 'Suscripciones');
  const subY = subs.reduce((x, r) => x + (r.freq === 'weekly' ? r.amt * 52 : r.freq === 'biweekly' ? r.amt * 24 : r.amt * 12), 0);
  if (subs.length >= 3) out.push({ id: 'subs', sev: 1, title: `${subs.length} suscripciones: ${fmt(subY)} al año`, body: `¿Usas todas? Cancelar una de ${fmt(subs[0].amt)} al mes libera ${fmt(subs[0].amt * 12)} al año.`, filter: { kind: 'gasto', cat: 'Suscripciones' } });
  return out.sort((a, b) => b.sev - a.sev);
}

// ---------- Presupuestos ----------
export function budgetStatus(s, ym = monthOf(todayStr()), date = todayStr()) {
  const isCur = ym === monthOf(date);
  const dim = daysInMonth(ym), day = isCur ? parseD(date).getDate() : dim;
  const st = monthStats(s, ym);
  const rows = [];
  for (const [c, b] of Object.entries(s.budgets)) {
    if (!(b > 0)) continue;
    const spent = r2(st.byCat[c] || 0);
    const expected = b * day / dim;
    rows.push({ cat: c, budget: b, spent, left: r2(b - spent), pace: expected ? spent / expected : 0, over: spent > b });
  }
  return rows.sort((a, b) => b.spent / b.budget - a.spent / a.budget);
}

// ---------- Recomendaciones del inicio (máx. 3) ----------
export function recommendations(s, date = todayStr(), max = 3) {
  const recs = [];
  const ym = monthOf(date), day = parseD(date).getDate();
  const av = available(s, date);
  const st = monthStats(s, ym);
  const proj = monthProjection(s, date);
  const b = balances(s, date);

  // Tarjetas: pago para no generar intereses
  for (const a of s.accounts.filter(a => a.type === 'credito' && !a.archived && a.payDay)) {
    const c = cardStatus(s, a.id, date);
    let amt, due; const od = cardOverdue(s, a.id, date);
    if (od) { amt = od.amt; due = od.since; }
    else if (c.known) { amt = c.payDate < date ? 0 : c.toPay; due = c.payDate; }
    else {
      amt = -Math.min(0, b[a.id] || 0);
      due = ym + '-' + pad(Math.min(a.payDay, daysInMonth(ym)));
      if (due < date) { const n = monthOf(addDays(monthEnd(ym), 1)); due = n + '-' + pad(Math.min(a.payDay, daysInMonth(n))); }
    }
    if (amt <= 0) continue;
    const dd = diffDays(date, due);
    if (dd <= 6) recs.push({ id: 'tarjeta:' + a.id, monto: amt, score: 100 - dd, kind: dd <= 2 ? 'alerta' : 'aviso', title: dd < 0 ? `El pago de ${a.name} venció hace ${-dd} día${dd < -1 ? 's' : ''}` : dd === 0 ? `Hoy vence el pago de ${a.name}` : `El pago de ${a.name} vence en ${dd} día${dd > 1 ? 's' : ''}`, why: dd < 0 ? `Te faltan ${fmt(amt)} que ya vencieron, según lo registrado.` : `${c.known ? 'Para no generar intereses te faltan' : 'Debes'} ${fmt(amt)} según lo registrado.`, action: dd < 0 ? 'Si ya pagaste, registra el pago. Si no, paga cuanto antes: puede generar intereses y comisiones.' : `Paga ${fmt(amt)} antes del ${parseD(due).getDate()} y regístralo como "pagué mi tarjeta".`, quick: 'pagué mi tarjeta' });
  }
  // Gastos fijos vencidos sin registrar
  const late = av.pend.filter(p => p.late);
  if (late.length) recs.push({ id: 'vencidos', monto: av.lateExp, score: 96, kind: 'alerta', title: late.length === 1 ? `${late[0].r.name}: venció sin registrarse` : `${late.length} gastos fijos vencidos sin registrar`, why: `${fmt(av.lateExp)} se siguen descontando de tu disponible.`, action: 'Registra el pago o indica que ya no aplica, en Movimientos.', to: 'mov' });
  // Déficit / proyección negativa
  if (st.income > 0 && st.expense > st.income) {
    recs.push({ id: 'deficit', monto: r2(st.expense - st.income), score: 90, kind: 'alerta', title: 'Este mes llevas más gastos que ingresos', why: `Gastos ${fmt(st.expense)} contra ingresos ${fmt(st.income)}.`, action: 'Revisa tus gastos discrecionales de los últimos días y frena lo que no sea necesario hasta tu siguiente ingreso.', to: 'mov' });
  } else if (av.projected < 0) {
    recs.push({ id: 'cierre-mes', monto: -av.projected, score: 85, kind: 'alerta', title: `Al ritmo actual cerrarías el mes ${fmt(av.projected)} abajo`, why: 'Tus compromisos y gastos fijos que faltan superan el dinero cotidiano que tienes más lo que te falta recibir.', action: 'Pospón compras no urgentes o ajusta tu ahorro de este mes.', to: 'disp' });
  } else if (proj.reliable && proj.income > 0 && proj.net < 0) {
    recs.push({ id: 'ritmo', monto: -proj.net, score: 70, kind: 'aviso', title: `A este ritmo terminarías el mes con déficit de ${fmt(-proj.net)}`, why: `Proyección: gastos ${fmt(proj.expense)} contra ingresos ${fmt(proj.income)}. Es una estimación basada en tu ritmo diario.`, action: `Para equilibrar, tendrías que gastar unos ${fmt(Math.ceil(-proj.net / Math.max(1, daysInMonth(ym) - day)))} menos al día.`, to: 'mov' });
  }
  // Presupuestos
  const bs = budgetStatus(s, ym, date);
  const over = bs.filter(x => x.over).sort((a, b) => (b.spent - b.budget) - (a.spent - a.budget))[0];
  const fast = bs.filter(x => !x.over && x.pace > 1.25 && x.spent > x.budget * 0.5)[0];
  if (over) recs.push({ id: 'presupuesto:' + over.cat, monto: over.spent - over.budget, score: 60, kind: 'aviso', title: `Te pasaste ${fmt(over.spent - over.budget)} en ${over.cat}`, why: `Presupuesto ${fmt(over.budget)}, gastado ${fmt(over.spent)}.`, action: 'Compénsalo en otra categoría o ajusta el presupuesto si no era realista.', to: 'mov' });
  else if (fast) recs.push({ id: 'rapido:' + fast.cat, score: 50, kind: 'aviso', title: `${fast.cat} va más rápido de lo previsto`, why: `Llevas ${fmt(fast.spent)} de ${fmt(fast.budget)} y apenas va el ${Math.round(day / daysInMonth(ym) * 100)}% del mes.`, action: `Te quedan ${fmt(fast.left)} para el resto del mes en esta categoría.`, to: 'mov' });
  // Gastos al alza
  const ins = spendingInsights(s, ym, date).filter(i => i.id.startsWith('up-'))[0];
  if (ins) recs.push({ id: ins.id, score: 40, kind: 'info', title: ins.title, why: ins.body, action: 'Toca para ver los movimientos.', filter: ins.filter });
  // Concentración en una sola acción
  const ex = exposure(s);
  if (ex.total > 0) {
    const top = Object.entries(ex.real).sort((a, b) => b[1] - a[1]).find(([tk]) => (s.assets[tk]?.cls || 'accion') !== 'etf');
    if (top && top[1] / ex.total > 0.35) recs.push({ id: 'peso:' + top[0], score: 30, kind: 'info', title: `${top[0]} es el ${pct(top[1] / ex.total)} de tus inversiones en bolsa`, why: 'Una caída fuerte de una sola empresa pesaría mucho en tu portafolio.', action: 'No es urgente: tenlo en cuenta al decidir dónde van tus próximas aportaciones.', to: 'inv' });
  }
  // Excedente al cierre
  const target = s.settings.savingsTarget;
  if (day >= daysInMonth(ym) - 5 && st.income > 0 && Math.min(av.now, av.projected) > st.income * 0.15) recs.push({ id: 'sobra', score: 35, kind: 'info', title: `Te sobrarían unos ${fmt(Math.min(av.now, av.projected))} este mes`, why: target ? 'Ya separaste tu ahorro planeado y aún queda dinero.' : 'Aún no defines un monto de ahorro mensual.', action: 'Decide qué parte pasa a ahorro, a tus metas o a inversión antes de que se gaste sin darte cuenta.', to: 'plan' });
  // Configuración pendiente útil
  const caj = s.accounts.find(a => a.type === 'ahorro' && a.block === 'patrimonio' && !a.archived);
  if (caj && !caj.rate) recs.push({ id: 'tasa', score: 10, kind: 'info', title: `Falta la tasa de ${caj.name}`, why: 'Sin ella no puedo estimar cuánto te genera al día ni compararla con otras opciones.', action: 'Agrégala desde Inversiones (la ves en la app de tu banco).', to: 'inv' });
  const h = Object.values(holdings(s)).filter(p => p.qty > 0);
  const stale = h.filter(p => !p.priceDate || diffDays(p.priceDate, date) > 14);
  if (stale.length) recs.push({ id: 'precios', score: 9, kind: 'info', title: stale.some(p => !p.priceDate) ? 'Faltan precios de tus inversiones' : 'Los precios de tus inversiones tienen más de 2 semanas', why: 'El valor de tu patrimonio usa el último precio que registraste.', action: 'Actualízalos desde Inversiones con el precio que ves en tu casa de bolsa.', to: 'inv' });
  return recs.sort((a, b) => b.score - a.score).slice(0, max);
}

// ---------- ¿Me lo puedo comprar? ----------
export function canIBuy(s, price, date = todayStr()) {
  const av = available(s, date);
  // De tu ahorro solo cuenta lo que no es de tu fondo, tus metas ni tus compromisos
  const inSav = layers(s, date).rows.filter(r => r.block === 'ahorro'), tot = { ahorro: 0, taken: 0 };
  for (const r of inSav) if (r.purpose === 'libre') tot.ahorro += r.amt; else if (['emergencia', 'metas', 'compromiso', 'oportunidad'].includes(r.purpose)) tot.taken += r.amt;
  tot.ahorro = Math.max(0, r2(tot.ahorro)); tot.taken = r2(tot.taken);
  const ym = monthOf(date);
  const st = monthStats(s, ym);
  const extra = extraIncome(s, date), once = st.income > 0 ? r2(liveTx(s).filter(t => extra.has(t.id) && monthOf(t.date) === ym && blockOf(s, t.acc) !== 'patrimonio').reduce((x, t) => x + t.amt, 0)) : 0;
  const monthlyIncome = Math.max(st.income - once + av.pendInc, s.recurring.filter(r => r.kind === 'ingreso' && r.active).reduce((x, r) => x + (r.freq === 'weekly' ? r.amt * 52 / 12 : r.freq === 'biweekly' ? r.amt * 2 : r.amt), 0));
  const res = { price, av, ahorro: r2(tot.ahorro), lines: [] };
  const left = r2(av.projected - price);
  if (price <= av.now && left >= av.projected * 0.35) {
    res.state = 'comodo'; res.title = 'Puedes comprarlo cómodamente';
    res.lines.push(`Tienes ${fmt(av.now)} disponibles hoy y te quedarían ${fmt(left)} para el resto del mes.`);
  } else if (price <= av.projected) {
    res.state = 'ajustar'; res.title = 'Puedes, pero tendrás que ajustar otros gastos';
    res.lines.push(`Te quedarían ${fmt(left)} para ${av.daysLeft} días: unos ${fmt(left / av.daysLeft)} al día.`);
    if (price > av.now) res.lines.push(`Hoy solo tienes ${fmt(av.now)}; el resto depende de ingresos que aún no llegan.`);
  } else if (price <= av.projected + tot.ahorro) {
    res.state = 'esperar'; res.title = 'Conviene esperar';
    res.lines.push(`No te alcanza con tu dinero cotidiano de este mes (${fmt(av.projected)}). Tendrías que usar ${fmt(price - Math.max(0, av.projected))} de tu ahorro personal.`);
    // El ritmo es el ahorro mensual que tú definiste; sin él no se inventa uno
    const monthlySave = s.settings.savingsTarget || 0, months = monthlySave > 0 ? Math.ceil((price - Math.max(0, av.projected)) / monthlySave) : 0;
    if (monthlySave > 0) res.lines.push(`Separando ${fmt(monthlySave)} al mes, lo tendrías en unos ${months} mes${months > 1 ? 'es' : ''} sin tocar tu ahorro.`);
  } else {
    res.state = 'compromete'; res.title = 'Hoy comprometería tus finanzas';
    res.lines.push(`Cuesta más que tu dinero cotidiano (${fmt(av.projected)}) más tu ahorro personal sin otro destino (${fmt(tot.ahorro)}).`);
    res.lines.push('Tu capital patrimonial no cuenta para compras personales. Puedes crear una meta en Plan para ahorrarlo.');
  }
  if (tot.taken > 0 && price > av.projected) res.lines.push(`Otros ${fmt(tot.taken)} de tu ahorro ya son de tu fondo, tus metas o tus compromisos: no se cuentan.`);
  if (av.aside.dailyTotal > 0) res.lines.push(`Ya se descontaron ${fmt(av.aside.dailyTotal)} que apartaste.`);
  const fund = fundNote(s); if (fund) res.lines.push(fund);
  if (monthlyIncome > 0) res.lines.push(`Equivale al ${pct(price / monthlyIncome)} de tu ingreso mensual.`);
  return res;
}

// ---------- Asistente sin IA: respuestas calculadas ----------
export function answer(s, q) {
  const t = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const date = todayStr(), ym = monthOf(date);
  const st = monthStats(s, ym), av = available(s, date), proj = monthProjection(s, date);
  const num = (t.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\s*(mil|k))?/) || []);
  const n = num[1] ? parseFloat(num[1].replace(/,/g, '')) * (num[2] ? 1000 : 1) : null;
  if (/puedo comprar|me lo puedo|me alcanza|puedo gastar \$?\d|quiero comprar|me quiero comprar|puedo pagar/.test(t) && n) {
    const r = canIBuy(s, n, date);
    return { title: r.title, lines: r.lines, state: r.state };
  }
  if (/fin de semana|finde/.test(t)) {
    return { title: `Para esta semana te recomiendo hasta ${fmt(av.week)}`, lines: [`Es tu disponible proyectado (${fmt(av.projected)}) repartido entre los ${av.daysLeft} días que quedan del mes, tomando los días hasta el domingo.`] };
  }
  if (/cuanto puedo gastar|disponible|cuanto me queda/.test(t)) {
    return { title: `Puedes gastar ${fmt(av.now)} hoy`, lines: av.lines.map(([l, v]) => `${l}: ${fmt(v)}`).concat(av.pendInc ? [`Con lo que te falta recibir este mes (${fmt(av.pendInc)}): ${fmt(av.projected)}.`] : []) };
  }
  if (/como voy|como va el mes|resumen/.test(t)) {
    const l = [`Ingresos: ${fmt(st.income)} · Gastos: ${fmt(st.expense)}.`];
    if (st.income) l.push(st.net >= 0 ? `Te quedan ${fmt(st.net)} de lo que entró (${Math.round(st.rate * 100)}%).` : `Gastaste ${fmt(-st.net)} más de lo que entró.`);
    if (proj.reliable) l.push(`Si sigues así, cerrarías con gastos de ${fmt(proj.expense)} (estimado).`);
    return { title: st.income && st.net >= 0 ? 'Vas bien este mes' : st.income ? 'Vas gastando más de lo que entra' : 'Aún no registras ingresos este mes', lines: l };
  }
  if (/en que se (me )?(va|fue|esta yendo)|en que gasto|donde se va|gastando demasiado/.test(t)) {
    const cats = Object.entries(st.byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const ins = spendingInsights(s, ym, date).slice(0, 2);
    return { title: cats.length ? `Lo que más pesa: ${cats[0][0]}` : 'Aún no hay gastos este mes', lines: cats.map(([c, v]) => `${c}: ${fmt(v)} (${Math.round(v / st.expense * 100)}%)`).concat(ins.map(i => i.title)) };
  }
  if (/patrimonio|inversion|cuanto tengo|como van/.test(t)) {
    const p = patrimony(s, date), d = distributable(s, date);
    return { title: `Tu capital patrimonial vale ${fmt(p.value)}${p.estimated ? ' (con precios estimados)' : ''}`, lines: [`Aportaste en total ${fmt(p.netContrib)}.`, `Rendimiento acumulado: ${fmt(p.returns)}.`, d.available == null ? `Para saber cuánto puedes disfrutar falta un dato: ${d.missing[0]}` : d.available > 0 ? `Podrías usar hasta ${fmt(d.available)} para ti sin tocar el dinero que proteges.` : 'Por ahora no hay rendimientos que puedas usar sin tocar el dinero que proteges.', ...(fundNote(s) ? [fundNote(s)] : [])] };
  }
  return null;
}
