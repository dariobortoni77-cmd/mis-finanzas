// Cada ingreso, un plan: qué parte cubre tus pagos hasta el siguiente, qué parte va a tus objetivos y qué queda para ti.
// Amplía reparto.js (que reparte un mes) a cada pago real: semanal, quincenal, mensual, rendimientos o de una sola vez.
// Aprobar guarda tu plan, no movimientos: ningún saldo cambia hasta que TÚ registres lo que hiciste.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import * as B from './reparto.js';
import * as T from './tarjetas.js';
import { clone } from './decisiones.js';
const { r2, todayStr, addDays, diffDays, monthOf, monthEnd } = C, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), min = Math.min;
export const VISTA = 35; // días hacia adelante que se miran los pagos: cubre un mes completo, con cinco semanas
export const PARTES = { impuestos: 'Impuestos de este ingreso', pagos: 'Tus pagos y gastos indispensables', conservar: 'Conservar tu capital', ...B.GOALS, libre: 'Sin asignar: tú decides' };
const key = id => 'dist:' + id, $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// ---------- Tipo de ingreso ----------
export function tipoDe(s, t, once = C.extraIncome(s, t.date)) {
  if (t.kind === 'rendimiento' || t.kind === 'dividendo') return 'rendimiento';
  if (t.once === true || (t.once == null && once.has(t.id))) return 'extraordinario';
  return /^Negocio/.test(t.cat || '') ? 'negocio' : 'recurrente';
}
export const TIPOS = { recurrente: 'Se repite', negocio: 'De tu negocio', extraordinario: 'De una sola vez', rendimiento: 'Rendimiento' };
// ---------- Pagos de cada mes: cuántos llegan de verdad ----------
export function pagosDelMes(s, ym = monthOf(todayStr())) {
  const de = (r, m) => C.occurrences(r, C.monthStart(m), monthEnd(m)), rows = s.recurring.filter(r => !r.del && r.active && r.kind === 'ingreso').map(r => { const f = de(r, ym), n = f.length, usual = r.freq === 'weekly' ? 4 : r.freq === 'biweekly' ? 2 : 1; return { id: r.id, name: r.name, freq: r.freq, amt: r.amt, fechas: f, n, total: r2(n * r.amt), extra: r2(pos(n - usual) * r.amt) }; }).filter(x => x.n);
  return { ym, rows, total: sum(rows, r => r.total), extra: sum(rows, r => r.extra), nota: rows.some(r => r.extra > 0) ? `Este mes trae ${rows.filter(r => r.extra > 0).map(r => `${r.n} pagos de ${r.name}`).join(' y ')}: ${$(sum(rows, r => r.extra))} más que un mes corto. No todos los meses son así.` : null };
}
// ---------- Lo que pagas con tarjeta ----------
// Lo que compres con tarjeta de aquí en adelante sale de tu cuenta hasta el pago de ese corte, no el día de la compra. Contarlo ese día y además
// apartar el pago de la tarjeta sería descontar dos veces el mismo mes. Solo vale si pagas el total, conoces las fechas y tienes otro ingreso por llegar.
const cobro = (a, d) => C.payDateFor(a, C.lastCut(a, d) === d ? d : C.nextCut(a, d));
const alDia = (s, a, asOf) => a?.type === 'credito' && !a.archived && a.cutDay && a.payDay && R.cfg(s, 'payFull') !== false && !C.cardOverdue(s, a.id, asOf);
const hayMas = s => s.recurring.some(r => !r.del && r.active && r.kind === 'ingreso');
// Qué parte de lo indispensable del día a día pagas con cada tarjeta, según tus últimos 90 días. Sin registros: ninguna, que es lo prudente
export function conTarjeta(s, asOf) {
  if (!hayMas(s)) return []; const desde = addDays(asOf, -90), fijo = C.matchRecurring(s, desde, asOf).used, l = C.liveTx(s).filter(t => t.kind === 'gasto' && s.catClass[t.cat] === 'n' && !(t.msi > 1) && !t.recur && !fijo.has(t.id) && t.date > desde && t.date <= asOf), todo = sum(l, t => t.amt); if (!(todo > 0)) return [];
  return s.accounts.filter(a => alDia(s, a, asOf)).map(a => ({ a, parte: sum(l.filter(t => t.acc === a.id), t => t.amt) / todo })).filter(x => x.parte > 0);
}
// Hasta dónde mirar: 35 días o, si lo que compras con tarjeta se paga después, la primera fecha de pago que quedaría fuera. Sin esto, ese cobro no se vería
export function alcance(s, dia) {
  let h = addDays(dia, VISTA); if (!hayMas(s)) return h; const fin = h, usa = new Set([...conTarjeta(s, dia).map(q => q.a.id), ...s.recurring.filter(r => !r.del && r.active && r.kind === 'gasto').map(r => r.acc)]);
  for (const a of s.accounts) if (usa.has(a.id) && alDia(s, a, dia)) for (let k = 1; k <= VISTA; k++) { const d = cobro(a, addDays(dia, k)); if (d > fin) { if (d > h) h = d; break; } }
  return h;
}
// ---------- Lo que hay que pagar pronto ----------
export function pagosPorVenir(s, asOf, hasta) {
  const m = C.matchRecurring(s, asOf, hasta), av = C.available(s, asOf), l = [...m.late.map(p => ({ ...p, date: asOf, venció: p.date })), ...m.pending].filter(p => p.r.kind === 'gasto').map(p => ({ id: `${p.r.id}|${p.venció || p.date}`, name: p.r.name, date: p.date, amt: p.amt, vencido: !!p.venció, a: s.accounts.find(a => a.id === p.r.acc) })).map(({ a, ...p }) => (!p.vencido && hayMas(s) && alDia(s, a, asOf) ? { ...p, cargo: p.date, name: `${p.name} (con ${a.name})`, date: cobro(a, p.date) } : p)).filter(p => p.date <= hasta);
  for (const a of s.accounts) if (a.type === 'credito' && C.balances(s, asOf)[a.id] < 0) {
    const c = C.cardStatus(s, a.id, asOf), v = C.cardOverdue(s, a.id, asOf), q = !v && C.debido(s, a.id, asOf), todo = pos(r2(c.debt - c.msiLater)), tarde = min(todo, v ? v.amt : q ? q.amt : 0), debe = r2(todo - tarde), ya = min(debe, pos(r2((c.toPay || 0) - tarde))), luego = r2(debe - ya);
    if (tarde > 0) l.push({ id: a.id + '|vencido', name: `Pago ${v ? 'vencido ' : ''}de ${a.name}`, date: v ? asOf : q.payDate, amt: tarde, vencido: !!v });
    if (ya > 0) l.push({ id: a.id + '|corte', name: `Pago de ${a.name}`, date: c.payDate && c.payDate > asOf ? c.payDate : asOf, amt: ya, vencido: !!c.payDate && c.payDate < asOf });
    if (luego > 0) l.push({ id: a.id + '|sig', name: `Siguiente pago de ${a.name}`, date: c.nextPayDate && c.nextPayDate <= hasta ? c.nextPayDate : hasta, fecha: c.nextPayDate || null, amt: luego });
  }
  for (const x of av.aside.short) if (x.kind === 'compromiso' && x.missing > 0 && x.date <= hasta) l.push({ id: 'plan|' + x.name + x.date, name: x.name, date: x.date > asOf ? x.date : asOf, amt: x.missing });
  return { list: l.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), av };
}
const fijosIndispensables = s => B.fixed({ ...s, recurring: s.recurring.filter(r => s.catClass[r.cat] === 'n') }, 'gasto') || 0;

// ---------- Planes que ya aprobaste ----------
// Si borras o cambias el ingreso, el plan deja de contar: ya no describe ese dinero
export function aprobados(s, ym) {
  const vivos = new Map(C.liveTx(s).map(t => [t.id, t])); return Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('dist:') && x?.v).map(([k, x]) => ({ id: k.slice(5), ...x.v, tx: vivos.get(k.slice(5)) })).filter(p => p.tx && r2(p.tx.amt) === p.amt && monthOf(p.tx.date) === ym);
}
// Dinero que ya tiene destino y todavía no se mueve, por cuenta. Es la única fuente: la usan el reparto, el motor y "¿Me lo puedo permitir?".
// Cada movimiento real descuenta del plan más viejo que coincide. Lo de disfrutar vence a los 31 días; lo demás, a los tres meses; los impuestos no vencen: siguen hasta que registres el pago
const ESTE = /impuesto|\bsat\b|\bisr\b/i;
export function enPie(s, asOf = todayStr(), menos = null) {
  const min3 = C.prevMonth(C.prevMonth(monthOf(asOf))), vivos = new Map(C.liveTx(s).map(t => [t.id, t])), l = [], fondo = { emergencias: 'emergencia', oportunidades: 'oportunidad' };
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) { const t = k.startsWith('dist:') && x?.v && vivos.get(k.slice(5)); if (!t || t.id === menos || t.date > asOf || r2(t.amt) !== x.v.amt) continue;
    for (const [q, amt] of Object.entries(x.v.rows)) { if (q !== 'impuestos' && (!B.GOALS[q] || (q === 'disfrutar' ? t.date < addDays(asOf, -31) : monthOf(t.date) < min3))) continue;
      if (fondo[q] && K.plans(s).some(p => p.kind === fondo[q] && p.acc === t.acc)) continue; // ese fondo vive en la misma cuenta: ya está apartado ahí
      l.push({ id: t.id, acc: t.acc, date: t.date, k: q, amt, ahi: ({ ahorro: ['emergencias', 'metas', 'oportunidades'], patrimonio: ['crecimiento', 'oportunidades', 'emergencias'] }[C.blockOf(s, t.acc)] || []).includes(q), rinde: ['rendimiento', 'dividendo'].includes(t.kind) }); } }
  l.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); const gasta = (amt, ks, d, f = () => true) => { for (const k of ks) for (const p of l) if (amt > 0 && p.k === k && p.amt > 0 && p.date <= d && f(p)) { const x = min(amt, p.amt); p.amt = r2(p.amt - x); amt = r2(amt - x); } };
  if (l.length) for (const t of [...vivos.values()].filter(t => t.date >= l[0].date && t.date <= asOf).sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.kind === 'gasto') gasta(t.amt, ESTE.test(t.cat || '') ? ['impuestos'] : s.catClass[t.cat] === 'n' ? [] : ['disfrutar'], t.date);
    else if (t.kind === 'transfer' && t.sub !== 'pago_tarjeta') { const a = C.blockOf(s, t.acc), b = C.blockOf(s, t.to); if (a === b) continue; if (b === 'ahorro') gasta(t.amt, ['emergencias', 'metas', 'oportunidades'], t.date); else if (b === 'patrimonio') gasta(t.amt, ['crecimiento', 'oportunidades', 'emergencias'], t.date); else if (a === 'patrimonio') gasta(t.amt, ['disfrutar', 'metas', 'oportunidades', 'emergencias', 'crecimiento'], t.date, p => p.acc === t.acc); }
  }
  return l.filter(p => p.amt > 0);
}
export const conDestino = (s, asOf, sin = []) => { const o = {}; for (const p of enPie(s, asOf)) if (!sin.includes(p.k)) o[p.acc] = r2((o[p.acc] || 0) + p.amt); return o; };
// ---------- Propuesta ----------
// ing: un movimiento registrado o { amt, date, acc, cat, once, recur, kind } para imaginarlo sin guardarlo
export function propone(s0, ing, { asOf = null, order = null, impuestoPct = null } = {}) {
  if (!(ing?.amt > 0)) return { errs: ['Escribe un monto mayor a cero.'] };
  let s = s0, t = ing.id && C.liveTx(s0).find(x => x.id === ing.id);
  if (!t) { s = clone(s0); const acc = ing.acc || s.accounts.find(a => a.block === 'cotidiano' && a.type !== 'credito' && !a.archived)?.id; if (!acc) return { errs: ['Agrega una cuenta donde recibes tu dinero.'] }; const { id, ...x } = ing; t = C.addTx(s, { kind: 'ingreso', cat: 'Otros ingresos', ...x, acc, date: ing.date || todayStr() }); }
  if (s.accounts.find(a => a.id === t.acc)?.type === 'credito') return { errs: ['Esto bajó lo que debes en tu tarjeta: no es dinero que puedas repartir.'] };
  const dia = asOf || (t.date > todayStr() ? t.date : todayStr()), ym = monthOf(dia), tipo = tipoDe(s, t), amt = r2(t.amt), avisos = [], rows = [];
  const put = (k, x, why, extra = {}) => { x = r2(x); if (x > 0) rows.push({ key: k, label: PARTES[k], amt: x, why, ...extra }); return x; };
  const pct = impuestoPct ?? (R.cfg(s, 'distImp') || {})[t.cat] ?? null, base = { errs: [], id: ing.id || null, tipo, amt, date: t.date, asOf: dia, cat: t.cat, rows, avisos };
  let left = amt; const usa = (k, x, why, e) => { const v = put(k, min(pos(left), pos(r2(x))), why, e); left = r2(left - v); return v; };
  if (pct > 0) usa('impuestos', amt * min(100, pct) / 100, `${pct}% que tú indicaste para ${t.cat ? `"${t.cat}"` : 'este ingreso'}.`); else if (!['recurrente', 'rendimiento'].includes(tipo) && pct == null) base.impuesto = 'Si este ingreso paga impuestos y cuánto.', avisos.push('Si este ingreso paga impuestos, apártalos primero: la app no conoce tu situación fiscal.');
  if (tipo === 'rendimiento' && C.blockOf(s, t.acc) === 'patrimonio') return rendimiento(s, t, base, put, order, left);

  // 1. Pagos: lo que ya tienes cubre primero; lo que falta se reparte entre los ingresos que llegan antes de cada fecha
  // Todo se mide SIN este ingreso: si no, parecería que ya cubre un compromiso, un fondo o un sobregiro, y se repartiría dos veces
  const s1 = { ...s, tx: s.tx.filter(x => x.id !== t.id) }, z = B.situation(s1, dia), hasta = alcance(s1, dia), { list, av } = pagosPorVenir(s1, dia, hasta), futuros = C.matchRecurring(s, addDays(dia, 1), hasta).pending.filter(p => p.r.kind === 'ingreso').map(p => ({ date: p.date, amt: p.amt, name: p.r.name })), sig = futuros[0] || null;
  if (!sig) avisos.push('No hay otro ingreso fijo registrado: se supone que este tiene que durar un mes.');
  const pl = B.plan(s1, dia), ord = order || z.prefs.order, hechos = C.monthStats(s, ym), pie = enPie(s, dia, t.id), enPieDe = {}; for (const p of pie) enPieDe[p.k] = r2((enPieDe[p.k] || 0) + p.amt);
  const porLlegar = sum(futuros.filter(f => f.date <= monthEnd(ym)), f => f.amt), once = C.extraIncome(s, dia), recibido = sum(C.liveTx(s).filter(x => x.kind === 'ingreso' && monthOf(x.date) === ym && x.date <= dia && (x.id === t.id || !once.has(x.id)) && (C.blockOf(s, x.acc) !== 'patrimonio' || x.id === t.id)), x => x.amt);
  const delMes = r2(recibido + porLlegar), mes = pl.need_ && ord ? B.allocate(z, pl.need_, delMes, ord) : null, gusto = pos(r2(hechos.expense - sum(Object.entries(hechos.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1])));
  // Lo que aprobaste antes y todavía no mueves ya tiene destino, aunque siga en tu cuenta
  // Si llegó a otra cuenta y ya lo pasaste a la de gastos, esa parte ES este ingreso: no puede contar también como dinero que ya tenías
  const enDiario = C.blockOf(s, t.acc) === 'cotidiano', movido = enDiario ? 0 : min(t.amt, pos(-(C.balances(s1, dia)[t.acc] || 0)), sum(C.liveTx(s).filter(x => x.kind === 'transfer' && x.acc === t.acc && x.date >= t.date && x.date <= dia && C.blockOf(s, x.to) === 'cotidiano'), x => x.amt)), neta = r2(av.liquid - av.aside.dailyTotal - sum(pie.filter(p => C.blockOf(s, p.acc) === 'cotidiano'), p => p.amt) - movido), caja = pos(neta);
  if (neta < 0) list.unshift({ id: 'hueco', name: av.liquid < 0 ? 'Tu cuenta diaria está en negativo' : 'Dinero de tu cuenta diaria que ya tenía destino', date: dia, amt: -neta });
  if (!enDiario) avisos.push('Este ingreso llegó a una cuenta que no usas para tus gastos: pagar con él exige moverlo.');
  const diario = z.need == null ? null : pos(r2(z.need - fijosIndispensables(s))) / 30.4, dSig = sig ? diffDays(dia, sig.date) : 30, tarj = diario > 0 && sig ? conTarjeta(s1, dia) : [], enCaja = diario == null ? null : diario * pos(1 - tarj.reduce((x, q) => x + q.parte, 0)), vivir = diario == null ? 0 : r2(enCaja * dSig);
  for (const { a, parte } of tarj) { const m = {}; for (let k = 1; addDays(dia, k) <= hasta; k++) { const d = cobro(a, addDays(dia, k)); if (d <= hasta) m[d] = (m[d] || 0) + diario * parte; } for (const [d, x] of Object.entries(m)) list.push({ id: `${a.id}|vivir|${d}`, name: `Indispensables que cargarás a ${a.name}`, date: d, amt: r2(x) }); }
  if (diario == null) avisos.push('No se sabe cuánto gastas en lo indispensable: solo se apartan tus pagos conocidos.');
  let tengo = caja; const lista = [...list, ...(vivir > 0 ? [{ id: 'vivir', name: `Gastos indispensables ${tarj.length ? 'que no van a tarjeta, ' : 'de '}${dSig} ${dSig === 1 ? 'día' : 'días'}`, date: sig ? sig.date : hasta, amt: vivir }] : [])].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const detalle = lista.map(p => { const c = min(tengo, p.amt); tengo = r2(tengo - c); return { ...p, cubierto: c, falta: r2(p.amt - c) }; });
  // Qué fracción de CADA ingreso hay que guardar para llegar a todas las fechas: la más exigente manda.
  // Si guardas esa misma fracción de los siguientes, ninguna fecha se queda corta; por eso no hace falta apartar todo hoy
  const cortes = [...list.map(p => ({ d: p.date, name: p.name })), ...futuros.map(f => ({ d: f.date, name: 'tus gastos indispensables', antes: true })), { d: hasta, name: 'tus gastos indispensables' }]; let frac = 0, manda = null, corto = null;
  for (const c of cortes) {
    const debe = r2(sum(list.filter(p => (c.antes ? p.date < c.d : p.date <= c.d)), p => p.amt) + (enCaja || 0) * diffDays(dia, c.d) - caja), entra = r2(left + sum(futuros.filter(f => (c.antes ? f.date < c.d : f.date <= c.d)), f => f.amt)); if (!(debe > 0)) continue;
    const f = entra > 0 ? debe / entra : Infinity; if (f > frac) { frac = f; manda = { ...c, falta: debe }; } if (debe > entra + .01 && (!corto || debe - entra > corto.falta)) corto = { name: c.name, date: c.d, falta: r2(debe - entra) };
  }
  // Un saldo que cobra intereses no espera a los siguientes ingresos: después de lo que vence antes del próximo, va primero
  const cara = r2(sum(T.cards(s).filter(c => c.acc && c.carry > 0 && c.rate !== 0), c => min(c.carry, pos(-(C.balances(s1, dia)[c.acc] || 0))))), tope = sig ? sig.date : hasta, caras = new Set(T.cards(s).filter(c => c.carry > 0).map(c => c.acc));
  const conCara = cara > 0 ? pos(r2(sum(list.filter(p => p.date < tope && !caras.has(p.id.split('|')[0])), p => p.amt) + (enCaja || 0) * dSig + cara - caja)) : 0;
  // Un compromiso más lejano: lo que falta, repartido entre este ingreso y lo que dejarán libre los que llegan antes de su fecha
  const base1 = Math.max(left * frac, conCara); let lejos = 0, cual = null, junta = 0;
  for (const c of av.aside.short.filter(x => x.kind === 'compromiso' && x.missing > 0 && x.date > hasta).sort((a, b) => a.date.localeCompare(b.date))) {
    junta = r2(junta + c.missing); const falta = pos(junta - tengo), n = diffDays(dia, c.date), libres = pos(sum(C.matchRecurring(s, addDays(dia, 1), c.date).pending, p => (p.r.kind === 'ingreso' ? p.amt : s.catClass[p.r.cat] === 'n' ? 0 : -p.amt)) - (z.need || 0) / 30.4 * n), resto = pos(left - base1), x = falta > 0 ? min(resto, falta, resto * falta / (resto + libres || 1)) : 0;
    if (x > lejos) { lejos = r2(x); cual = c; } lista.push({ id: 'plan|' + c.name + c.date, name: c.name, date: c.date, amt: c.missing }); detalle.push({ ...lista.at(-1), cubierto: r2(c.missing - min(c.missing, falta)), falta: r2(min(c.missing, falta)) });
    if (falta > resto + libres + .01) avisos.push(`Para ${c.name} (${c.date}) faltarían ${$(falta - resto - libres)} aun apartando lo que sobra de tus ingresos fijos.`);
  }
  if (cual) avisos.push(`Incluye ${$(lejos)} para ${cual.name}, que se paga el ${cual.date}.`);
  if (conCara > left * frac) avisos.push('Primero va tu saldo con intereses: por eso queda menos para tus objetivos.');
  const apartar = r2(Math.min(left, base1 + lejos)); usa('pagos', apartar, `Para ${detalle.filter(d => d.falta > 0).slice(0, 3).map(d => `${d.name} (${$(d.falta)})`).join(', ') || 'lo que vence antes de tu siguiente ingreso'}.${frac < 1 && futuros.length ? ' El resto lo cubren tus siguientes ingresos.' : ''}`, { detalle });
  if (corto) avisos.unshift(`Aun usando todo lo que llega faltarían ${$(corto.falta)} para ${corto.name} (${corto.date}). Lo que no se pague sigue siendo deuda: conviene decidir hoy qué recortar o de dónde saldrá.`);
  const out = { ...base, sig, dias: dSig, pagos: detalle, caja, apartar, fraccion: Math.min(1, frac), manda, corto, mes: { recibido, porLlegar, total: delMes, cuenta: C.liveTx(s).filter(x => x.kind === 'ingreso' && monthOf(x.date) === ym && x.date <= dia && !once.has(x.id)).length + futuros.filter(f => f.date <= monthEnd(ym)).length }, enPie: enPieDe, estado: z.state, falta: z.missing, orden: ord };

  // 2. Objetivos: lo que falta del mes, repartido entre los ingresos que quedan. El último del mes completa; uno extraordinario no espera a nadie
  if (left > 0 && mes) {
    const f = tipo === 'extraordinario' ? 1 : amt / (amt + porLlegar), pend = {}, porque = Object.fromEntries(mes.rows.map(r => [r.key, r.why])); for (const r of mes.rows) if (r.need != null) pend[r.key] = pos(r2(min(r.need, r.rest ? r.need : r.amt) - (r.key === 'disfrutar' ? gusto : r.done) - (enPieDe[r.key] || 0)));
    const toma = {}; const da = (k, x) => { const v = r2(min(pos(left), pos(x))); if (v > 0) { toma[k] = r2((toma[k] || 0) + v); left = r2(left - v); } };
    // Sin fondo de emergencia definido, lo que sobra espera ahí: no se propone invertir ni gastar de más
    const sinFondo = mes.rows.find(r => r.key === 'emergencias')?.need == null;
    for (const k of ord) if (pend[k] > 0) da(k, r2(pend[k] * f)); if (!sinFondo) for (const k of ord) if (pend[k] > 0 && k !== 'disfrutar') da(k, r2(pend[k] - (toma[k] || 0)));
    const abierto = left > 0 ? (sinFondo ? 'emergencias' : ord.find(k => k === 'crecimiento' && mes.rows.find(r => r.key === k).need == null)) : null; if (abierto) da(abierto, left);
    for (const k of ord) if (toma[k] > 0) put(k, toma[k], abierto === k && sinFondo ? 'Aún no defines tu fondo de emergencia: lo que sobra espera ahí.' : porque[k]);
  } else if (left > 0 && !ord) avisos.push('Ordena tus objetivos para repartir el resto. Mientras tanto queda sin asignar.');
  const suelto = r2(z.lay ? sum(z.lay.rows.filter(x => x.block === 'ahorro' && x.liquid && x.purpose === 'libre'), x => x.amt) : 0); if (rows.some(r => ['emergencias', 'metas'].includes(r.key)) && suelto > 0) avisos.push(`Tienes ${$(suelto)} ahorrados sin decir para qué son. Si ya son tu fondo de emergencia o de una meta, márcalos: este plan cambiaría.`);
  if (sig && detalle.some(q => q.falta > 0 && q.date >= sig.date)) out.depende = `Este plan cuenta con que ${sig.name} llegue el ${sig.date}. Si no llega, usa primero lo que ibas a ahorrar.`;
  usa('libre', left, mes ? 'Lo que pediste para este mes ya queda cubierto.' : 'Todavía no se sabe a qué destinarlo.'); if (z.state !== 'completo') avisos.push('Propuesta provisional: faltan datos tuyos.');
  return cierra(out);
}
// Rendimientos: primero que tu capital no pierda valor; de lo demás, solo lo que de verdad está disponible
function rendimiento(s, t, base, put, order, llega) {
  const d = R.distributable(s, base.asOf), n = R.reinvestNeed(s, base.asOf), ord = order || B.prefs(s).order, pie = enPie(s, base.asOf, t.id), dado = sum(pie.filter(p => p.rinde), p => p.amt); let left = llega; const usa = (k, x, why) => { left = r2(left - put(k, min(pos(left), pos(x)), why)); };
  if (d.available == null || n.need == null) { usa('conservar', left, `${d.missing[0] || n.why} Mientras tanto se queda invertido.`); return cierra({ ...base, estado: 'provisional', falta: [d.missing[0] || n.why], orden: ord, pagos: [] }); }
  const libre = min(left, pos(r2(d.available - n.need - dado))); // lo que ya le asignaste a otro rendimiento no se ofrece dos veces
  usa('conservar', r2(left - libre), n.included ? 'Compensa la inflación y lo que ya debías reponer.' : 'Para que tu capital compre lo mismo.');
  const z = B.situation(s, base.asOf), y = ord && B.yieldsPlan(s, z, ord); if (y?.rows) for (const r of y.rows) usa(r.key, pos(r2(r.amt - sum(pie.filter(p => p.k === r.key), p => p.amt))), 'Según el orden que elegiste.');
  if (left > 0) usa('libre', left, ord ? y?.why || 'No tienes un objetivo pendiente para esto.' : 'Ordena tus objetivos para repartirlo.'); return cierra({ ...base, estado: z.state, falta: z.missing, orden: ord, pagos: [] });
}
const cierra = p => { const m = {}, l = []; for (const r of p.rows) { if (m[r.key]) m[r.key].amt = r2(m[r.key].amt + r.amt); else l.push(m[r.key] = r); } p.rows = l; const dif = r2(p.amt - sum(l, r => r.amt)); if (dif) throw new Error('La propuesta no suma el ingreso.'); return p; };

// ---------- Cambiarla y aprobarla ----------
// x: { clave: monto }. Lo que quites o no asignes queda como "sin asignar"; nunca se puede repartir más de lo que llegó
export function ajusta(p, x) {
  const errs = [], m = Object.fromEntries(p.rows.filter(r => r.key !== 'libre').map(r => [r.key, r.amt])); for (const [k, v] of Object.entries(x)) { if (!PARTES[k] || k === 'libre') { if (k !== 'libre') errs.push('Ese destino no existe.'); continue; } if (!(v >= 0) || !isFinite(v)) errs.push(`${PARTES[k]}: escribe un número de cero en adelante.`); else m[k] = r2(v); }
  const usado = sum(Object.values(m), v => v); if (usado > p.amt + .001) errs.push(`Repartiste ${$(usado)} y llegaron ${$(p.amt)}.`); if (errs.length) return { errs };
  const rows = [...Object.keys(PARTES).filter(k => m[k] > 0).map(k => ({ ...(p.rows.find(r => r.key === k) || { key: k, label: PARTES[k], why: 'Lo agregaste tú.' }), amt: m[k] })), ...(p.amt - usado > .004 ? [{ key: 'libre', label: PARTES.libre, amt: r2(p.amt - usado), why: 'Lo que dejaste sin asignar.' }] : [])];
  const avisos = p.avisos.slice(), menos = r2((p.apartar || 0) - (m.pagos || 0)); if (menos > .01 && (p.rows.find(r => r.key === 'pagos')?.amt || 0) > (m.pagos || 0)) avisos.unshift(`Quitaste ${$(menos)} de tus pagos: ${p.pagos.filter(d => d.falta > 0).map(d => d.name).slice(0, 2).join(' y ') || 'algo'} quedaría sin cubrir y seguiría pendiente.`);
  return { ...p, rows, avisos, cambiada: true, prop: p.prop || Object.fromEntries(p.rows.map(r => [r.key, r.amt])), errs: [] }; // prop: lo que Norte propuso, para comparar después
}
export function aprueba(s, p) {
  const t = p.id && C.liveTx(s).find(x => x.id === p.id); if (!t) return { errs: ['Primero registra el ingreso: solo se aprueba el plan de dinero que ya llegó.'] };
  if (r2(t.amt) !== p.amt || r2(sum(p.rows, r => r.amt)) !== p.amt) return { errs: ['El ingreso cambió desde esta propuesta: calcúlala otra vez.'] };
  R.setCfg(s, key(p.id), { date: p.date, amt: p.amt, rows: Object.fromEntries(p.rows.map(r => [r.key, r.amt])), prop: p.prop || Object.fromEntries(p.rows.map(r => [r.key, r.amt])) }); return { errs: [] };
}
export const descarta = (s, id) => R.setCfg(s, key(id), null);
// Lo planeado contra lo que ya hiciste este mes. Solo recuerda; no mueve nada
export function seguimiento(s, asOf = todayStr()) {
  const ym = monthOf(asOf), l = aprobados(s, ym), plan = {}, z = B.situation(s, asOf), d = z.done, hechos = C.monthStats(s, ym); for (const p of l) for (const [k, v] of Object.entries(p.rows)) plan[k] = r2((plan[k] || 0) + v);
  let ahorro = d.saved; const real = { emergencias: d.emergencias, oportunidades: d.oportunidades, crecimiento: d.invested, disfrutar: pos(r2(hechos.expense - sum(Object.entries(hechos.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1]))) }; const e = min(ahorro, pos(r2((plan.emergencias || 0) - real.emergencias))); real.emergencias = r2(real.emergencias + e); real.metas = r2(ahorro - e);
  return { ym, n: l.length, rows: Object.keys(B.GOALS).filter(k => plan[k] > 0).map(k => ({ key: k, label: B.GOALS[k], plan: plan[k], hecho: k === 'disfrutar' ? real[k] : min(plan[k], real[k]), falta: k === 'disfrutar' ? null : pos(r2(plan[k] - real[k])), pasado: k === 'disfrutar' ? pos(r2(real[k] - plan[k])) : 0 })) };
}
