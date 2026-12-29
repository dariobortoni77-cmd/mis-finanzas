// Cada ingreso, un plan: qué parte cubre tus pagos hasta el siguiente, qué parte va a tus objetivos y qué queda para ti.
// Amplía reparto.js (que reparte un mes) a cada pago real: semanal, quincenal, mensual, rendimientos o de una sola vez.
// Aprobar guarda tu plan, no movimientos: ningún saldo cambia hasta que TÚ registres lo que hiciste.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import * as B from './reparto.js';
import { liquidez, ruta, DIAS } from './liquidez.js';
import { clone } from './decisiones.js';
const { r2, todayStr, addDays, diffDays, monthOf, monthEnd } = C, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), min = Math.min;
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
export const cobro = (a, d) => C.payDateFor(a, C.lastCut(a, d) === d ? d : C.nextCut(a, d));
const alDia = (s, a, asOf) => a?.type === 'credito' && !a.archived && a.cutDay && a.payDay && R.cfg(s, 'payFull') !== false && !C.cardOverdue(s, a.id, asOf);
export const aGastos = (s, acc) => { const a = s.accounts.find(q => q.id === acc); return !a || a.block === 'cotidiano' && a.liq !== 'congelada'; }; // ¿ese ingreso llega a tu cuenta de gastos?
const hayMas = s => s.recurring.some(r => !r.del && r.active && r.kind === 'ingreso' && C.blockOf(s, r.acc) !== 'negocio');
// Qué parte de lo indispensable del día a día pagas con cada tarjeta, según tus últimos 90 días. Sin registros: ninguna, que es lo prudente
export function conTarjeta(s, asOf) {
  if (!hayMas(s)) return []; const desde = addDays(asOf, -90), fijo = C.matchRecurring(s, desde, asOf).used, l = C.liveTx(s).filter(t => t.kind === 'gasto' && s.catClass[t.cat] === 'n' && !(t.msi > 1) && !t.recur && !fijo.has(t.id) && t.date > desde && t.date <= asOf), todo = sum(l, t => t.amt); if (!(todo > 0)) return [];
  return s.accounts.filter(a => alDia(s, a, asOf)).map(a => ({ a, parte: sum(l.filter(t => t.acc === a.id), t => t.amt) / todo })).filter(x => x.parte > 0);
}
// ---------- Lo que hay que pagar pronto ----------
// directo: cada fijo en su fecha, aunque se cargue a la tarjeta (para saber cuánto apartar, no cuándo sale)
export function pagosPorVenir(s, asOf, hasta, { directo = false } = {}) {
  const m = C.matchRecurring(s, asOf, hasta), av = C.available(s, asOf), l = [...m.late.map(p => ({ ...p, date: asOf, venció: p.date })), ...m.pending].filter(p => p.r.kind === 'gasto').map(p => ({ id: `${p.r.id}|${p.venció || p.date}`, name: p.r.name, date: p.date, amt: p.amt, vencido: !!p.venció, a: s.accounts.find(a => a.id === p.r.acc) })).map(({ a, ...p }) => (!directo && !p.vencido && hayMas(s) && alDia(s, a, asOf) ? { ...p, cargo: p.date, name: `${p.name} (con ${a.name})`, date: cobro(a, p.date) } : p)).filter(p => p.date <= hasta);
  for (const a of s.accounts) if (a.type === 'credito' && C.balances(s, asOf)[a.id] < 0) {
    const c = C.cardStatus(s, a.id, asOf), g = C.pagoTarjeta(s, a.id, asOf), v = g.vencido, abiertos = g.conocida ? g.partes : c.toPay > 0 ? [{ cut: c.cut, payDate: c.payDate, amt: c.toPay }] : []; let luego = pos(r2(c.debt - c.msiLater));
    if (v) { const x = min(luego, v.amt); luego = r2(luego - x); if (x > 0) l.push({ id: a.id + '|vencido', name: `Pago vencido de ${a.name}`, date: asOf, amt: x, vencido: true }); }
    abiertos.forEach((q, i) => { const x = min(luego, q.amt); luego = r2(luego - x); if (x > 0) l.push({ id: `${a.id}|corte${i ? q.cut : ''}`, name: `Pago de ${a.name}`, date: q.payDate > asOf ? q.payDate : asOf, amt: x, vencido: q.payDate < asOf }); });
    if (luego > 0) l.push({ id: a.id + '|sig', name: `Siguiente pago de ${a.name}`, date: c.nextPayDate && c.nextPayDate <= hasta ? c.nextPayDate : hasta, fecha: c.nextPayDate || null, amt: luego });
    let queda = pos(r2(c.debt - sum(l.filter(x => x.id.startsWith(a.id + '|')), x => x.amt))); for (const u of c.upcoming) if (u.cut > c.nextCut && u.payDate <= hasta) { const x = min(queda, u.amt); queda = r2(queda - x); if (x > 0) l.push({ id: `${a.id}|msi|${u.cut}`, name: `Mensualidades de ${a.name}`, date: u.payDate, amt: x }); } // si pagaste por adelantado, nunca más de lo que debes
  }
  for (const x of av.aside.short) if (x.kind === 'compromiso' && x.missing > 0 && x.date <= hasta) l.push({ id: 'plan|' + x.name + x.date, name: x.name, date: x.date > asOf ? x.date : asOf, amt: x.missing });
  return { list: l.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), av };
}
export const fijosIndispensables = s => B.fixed({ ...s, recurring: s.recurring.filter(r => s.catClass[r.cat] === 'n') }, 'gasto') || 0;

// ---------- Planes que ya aprobaste ----------
// Si borras o cambias el ingreso, el plan deja de contar: ya no describe ese dinero
export function aprobados(s, ym) {
  const vivos = new Map(C.liveTx(s).map(t => [t.id, t])); return Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('dist:') && x?.v).map(([k, x]) => ({ id: k.slice(5), ...x.v, tx: vivos.get(k.slice(5)) })).filter(p => p.tx && r2(p.tx.amt) === p.amt && monthOf(p.tx.date) === ym);
}
// Dinero que ya tiene destino y todavía no se mueve, por cuenta. Es la única fuente: la usan el reparto, el motor y "¿Me lo puedo permitir?".
// Cada movimiento real descuenta del plan más viejo que coincide. Lo de disfrutar vence a los 31 días; lo demás, a los tres meses; los impuestos no vencen: siguen hasta que registres el pago
// Lo que ya está apartado en una cuenta para ese fondo, sin contar un movimiento
const enFondo = (s, kind, acc, asOf, sin = null) => { const pl = K.plans(s).filter(p => p.kind === kind && p.acc === acc && !p.goal); return pl.length ? min(sum(pl, p => p.amt), pos(r2((C.balances(s, asOf)[acc] || 0) - (sin?.acc === acc ? sin.amt : 0)))) : 0; };
const ESTE = /impuesto|\bsat\b|\bisr\b/i;
export function enPie(s, asOf = todayStr(), menos = null) {
  const min3 = C.prevMonth(C.prevMonth(monthOf(asOf))), vivos = new Map(C.liveTx(s).map(t => [t.id, t])), l = [], fondo = { emergencias: 'emergencia', oportunidades: 'oportunidad' };
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) { const t = k.startsWith('dist:') && x?.v && vivos.get(k.slice(5)); if (!t || t.id === menos || t.date > asOf || r2(t.amt) !== x.v.amt) continue;
    for (const [q, amt] of Object.entries(x.v.rows)) { if (q !== 'impuestos' && (!(B.GOALS[q] || q === 'pagos' && C.blockOf(s, t.acc) === 'patrimonio') || (q === 'disfrutar' ? t.date < addDays(asOf, -31) : monthOf(t.date) < min3))) continue;
      l.push({ id: t.id, acc: t.acc, date: t.date, k: q, amt, ahi: ({ ahorro: ['emergencias', 'metas', 'oportunidades'], patrimonio: ['crecimiento', 'oportunidades', 'emergencias'] }[C.blockOf(s, t.acc)] || []).includes(q), rinde: ['rendimiento', 'dividendo'].includes(t.kind), ya0: x.v.ya?.[q] || 0, at: x.upd || 0 }); } }
  l.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); const gasta = (amt, ks, d, f = () => true, nota = null) => { for (const k of ks) for (const p of l) if (amt > 0 && p.k === k && p.amt > 0 && p.date <= d && f(p)) { const x = min(amt, p.amt); p.amt = r2(p.amt - x); amt = r2(amt - x); if (nota) nota(p, x); } }, yaTomado = {}; // por tarjeta y cuenta: lo de disfrutar que ya se usó al comprar; al pagarla no se toma otra vez
  // Si el fondo vive en la misma cuenta, lo que ya creció desde que aprobaste está apartado ahí: solo esa parte deja de contarse aquí
  for (const [q, kind] of Object.entries(fondo)) for (const acc of new Set(l.filter(p => p.k === q).map(p => p.acc))) { const m = l.filter(p => p.k === q && p.acc === acc).sort((a, b) => a.at - b.at || a.ya0 - b.ya0), hoy = enFondo(s, kind, acc, asOf, vivos.get(menos)); let cabe = pos(r2(hoy - Math.min(...m.map(p => p.ya0)))); // lo que creció entre dos planes solo pudo venir de los que ya existían
    m.forEach((p, i) => { const x = min(cabe, pos(r2((i + 1 < m.length ? m[i + 1].ya0 : hoy) - p.ya0))), ya = new Set(m.slice(0, i + 1)); cabe = r2(cabe - x); gasta(x, [q], asOf, y => ya.has(y)); }); }
  if (l.length) for (const t of [...vivos.values()].filter(t => t.date >= l[0].date && t.date <= asOf).sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.kind === 'gasto') { if (ESTE.test(t.cat || '')) gasta(t.amt, ['impuestos'], t.date); else if (C.blockOf(s, t.acc) === 'patrimonio' && (t.recur || s.catClass[t.cat] === 'n')) gasta(t.amt, s.catClass[t.cat] === 'n' ? ['pagos'] : ['pagos', 'disfrutar'], t.date, p => p.k === 'disfrutar' || p.acc === t.acc); else if (s.catClass[t.cat] !== 'n') gasta(t.amt, ['disfrutar'], t.date, undefined, (p, x) => { const q = t.acc + '|' + p.acc; yaTomado[q] = r2((yaTomado[q] || 0) + x); }); } // un pago hecho directo desde ahí también usa lo apartado para pagos
    else if (t.kind === 'transfer' && t.sub === 'pago_tarjeta') { if (C.blockOf(s, t.acc) !== 'patrimonio') continue; const q = t.to + '|' + t.acc, x = min(t.amt, yaTomado[q] || 0); yaTomado[q] = r2((yaTomado[q] || 0) - x); gasta(r2(t.amt - x), ['pagos'], t.date, p => p.acc === t.acc); }
    else if (t.kind === 'transfer') { const a = C.blockOf(s, t.acc), b = C.blockOf(s, t.to); if (a === b) continue; if (b === 'ahorro') gasta(t.amt, ['emergencias', 'metas', 'oportunidades'], t.date); else if (b === 'patrimonio') gasta(t.amt, ['crecimiento', 'oportunidades', 'emergencias'], t.date); else if (a === 'patrimonio') gasta(t.amt, ['pagos', 'disfrutar', 'metas', 'oportunidades', 'emergencias', 'crecimiento'], t.date, p => p.acc === t.acc); }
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
  if (s.accounts.find(a => a.id === t.acc)?.liq === 'congelada') return { errs: ['Este ingreso está en una cuenta a plazo: se podrá repartir cuando venza.'] };

  // 1. Pagos. Solo cuenta dinero que ya existe: ningún ingreso que falte por llegar abre espacio para ahorrar, invertir o disfrutar
  // Todo se mide SIN este ingreso: si no, parecería que ya cubre un compromiso, un fondo o un sobregiro, y se repartiría dos veces
  const s1 = { ...s, tx: s.tx.filter(x => x.id !== t.id) }, z = B.situation(s1, dia), enDiario = C.blockOf(s, t.acc) === 'cotidiano';
  // Si llegó a otra cuenta y ya lo pasaste a la de gastos, esa parte ES este ingreso: no puede contar también como dinero que ya tenías
  const movido = enDiario ? 0 : min(t.amt, pos(-(C.balances(s1, dia)[t.acc] || 0)), sum(C.liveTx(s).filter(x => x.kind === 'transfer' && x.acc === t.acc && x.date >= t.date && x.date <= dia && C.blockOf(s, x.to) === 'cotidiano'), x => x.amt));
  const liq = liquidez(s1, { asOf: dia, z, menos: t.id, llega: left, movido, con: s }), previo = liquidez(s1, { asOf: dia, z, menos: t.id, movido, con: s }), sig = liq.previsto[0] || null, detalle = previo.pagos, apartar = min(left, previo.falta);
  if (!enDiario) avisos.push('Este ingreso llegó a una cuenta que no usas para tus gastos: pagar con él exige moverlo.');
  if (!liq.sabe) avisos.push('No se sabe cuánto gastas en lo indispensable: solo se apartan tus pagos conocidos.');
  if (!sig) avisos.push('No hay otro ingreso fijo registrado: este tiene que durar.');
  usa('pagos', apartar, `Para ${detalle.filter(d => d.falta > 0).sort((a, b) => b.falta - a.falta).slice(0, 3).map(d => `${d.name} (${$(d.falta)})`).join(', ')}.`, { detalle });
  for (const c of detalle.filter(d => d.id.startsWith('plan|') && d.date > liq.hasta)) avisos.push(`Aparta ${$(c.amt)} para ${c.name}, que se paga el ${c.date}.`);
  // ¿Alcanza aun si lo previsto llega a tiempo? Si no, es un déficit y se dice
  const real = enDiario ? liquidez(s, { asOf: dia, z, menos: t.id }) : liq, r = ruta(s, { asOf: dia, dias: DIAS, l: enDiario ? { ...real, destino: r2(real.destino + pos(r2(t.amt - liq.llega))) } : liq }), corto = r.deficit > .01 ? { date: r.min.date, desde: r.rojo, falta: r.deficit, name: r.causa.map(c => c.name).join(', ') || 'tus pagos', sinCubrir: r.falta, causa: r.causa } : null;
  if (corto) avisos.unshift(`Aun si todo llega a tiempo faltarían ${$(corto.falta)} el ${corto.date} para ${corto.name}. Lo que no se pague sigue siendo deuda: conviene decidir hoy qué recortar o de dónde saldrá.`);
  const pl = B.plan(s1, dia), ord = order || z.prefs.order, hechos = C.monthStats(s, ym), pie = enPie(s, dia, t.id), enPieDe = {}; for (const p of pie) if (p.k !== 'pagos') enPieDe[p.k] = r2((enPieDe[p.k] || 0) + p.amt);
  const once = C.extraIncome(s, dia), porLlegar = sum(liq.previsto.filter(f => f.date <= monthEnd(ym)), f => f.amt), recibido = sum(C.liveTx(s).filter(x => x.kind === 'ingreso' && monthOf(x.date) === ym && x.date <= dia && (x.id === t.id || !once.has(x.id)) && (C.blockOf(s, x.acc) !== 'patrimonio' || x.id === t.id)), x => x.amt), gusto = pos(r2(hechos.expense - sum(Object.entries(hechos.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1])));
  // Lo que se puede destinar a objetivos es lo que queda de este ingreso, más lo que este mes ya destinaste: tus pagos ya están cubiertos aparte
  const ya = r2(['emergencias', 'oportunidades', 'saved', 'invested'].reduce((x, k) => x + (z.done?.[k] || 0), 0) + sum(Object.values(enPieDe), v => v) + gusto), mes = pl.need_ && ord ? B.allocate({ ...z, need: 0, duties: { ...z.duties, total: 0 } }, pl.need_, r2(left + ya), ord) : null;
  const out = { ...base, sig, pagos: detalle, caja: previo.caja, apartar, liquidez: liq, corto, sinReserva: liq.falta, mes: { recibido, porLlegar, total: r2(recibido + porLlegar), cuenta: C.liveTx(s).filter(x => x.kind === 'ingreso' && monthOf(x.date) === ym && x.date <= dia && !once.has(x.id)).length + liq.previsto.filter(f => f.date <= monthEnd(ym)).length }, enPie: enPieDe, estado: z.state, falta: z.missing, orden: ord };

  // 2. Objetivos, en tu orden y solo con lo que sobra hoy
  if (left > 0 && mes) {
    const pend = {}, porque = Object.fromEntries(mes.rows.map(r => [r.key, r.why])); for (const r of mes.rows) if (r.need != null) pend[r.key] = pos(r2(min(r.need, r.rest ? r.need : r.amt) - (r.key === 'disfrutar' ? gusto : r.done) - (enPieDe[r.key] || 0)));
    const toma = {}; const da = (k, x) => { const v = r2(min(pos(left), pos(x))); if (v > 0) { toma[k] = r2((toma[k] || 0) + v); left = r2(left - v); } };
    // Sin fondo de emergencia definido, lo que sobra espera ahí: no se propone invertir ni gastar de más
    const sinFondo = mes.rows.find(r => r.key === 'emergencias')?.need == null;
    for (const k of ord) if (pend[k] > 0) da(k, pend[k]);
    const abierto = left > 0 ? (sinFondo ? 'emergencias' : ord.find(k => k === 'crecimiento' && mes.rows.find(r => r.key === k).need == null)) : null; if (abierto) da(abierto, left);
    if (toma.crecimiento > 0 && z.em.missing > 0) avisos.push(`A tu fondo de emergencia le faltan ${$(z.em.missing)}. Mientras lo completas, lo de hacer crecer tu patrimonio conviene dejarlo disponible, sin plazo ni riesgo.`);
    for (const k of ord) if (toma[k] > 0) put(k, toma[k], abierto === k && sinFondo ? 'Aún no defines tu fondo de emergencia: lo que sobra espera ahí.' : porque[k]);
  } else if (left > 0 && !ord) avisos.push('Ordena tus objetivos para repartir el resto. Mientras tanto queda sin asignar.');
  const suelto = r2(z.lay ? sum(z.lay.rows.filter(x => x.block === 'ahorro' && x.liquid && x.purpose === 'libre'), x => x.amt) : 0); if (rows.some(r => ['emergencias', 'metas'].includes(r.key)) && suelto > 0) avisos.push(`Tienes ${$(suelto)} ahorrados sin decir para qué son. Si ya son tu fondo de emergencia o de una meta, márcalos: este plan cambiaría.`);
  if (liq.falta > 0) out.depende = `Todavía no tienes cubiertos ${DIAS} días con dinero que ya existe: faltan ${$(liq.falta)}. Por eso este ingreso no se destina a objetivos.`;
  usa('libre', left, mes ? 'Lo que pediste para este mes ya queda cubierto.' : 'Todavía no se sabe a qué destinarlo.'); if (z.state !== 'completo') avisos.push('Propuesta provisional: faltan datos tuyos.');
  return cierra(out);
}
// Rendimientos: primero que tu capital no pierda valor; de lo demás, solo lo que de verdad está disponible
function rendimiento(s, t, base, put, order, llega) {
  const d = R.distributable(s, base.asOf), n = R.reinvestNeed(s, base.asOf), ord = order || B.prefs(s).order, pie = enPie(s, base.asOf, t.id), dado = sum(pie.filter(p => p.rinde), p => p.amt); let left = llega; const usa = (k, x, why) => { left = r2(left - put(k, min(pos(left), pos(x)), why)); };
  if (d.available == null || n.need == null) { usa('conservar', left, `${d.missing[0] || n.why} Mientras tanto se queda invertido.`); return cierra({ ...base, estado: 'provisional', falta: [d.missing[0] || n.why], orden: ord, pagos: [] }); }
  const libre = min(left, pos(r2(d.available - n.need - dado))); // lo que ya le asignaste a otro rendimiento no se ofrece dos veces
  usa('conservar', r2(left - libre), n.included ? 'Compensa la inflación y lo que ya debías reponer.' : 'Para que tu capital compre lo mismo.');
  // Primero los pagos: disfrutar o invertir no puede ir antes de lo que falta para cubrir tus próximos 35 días
  const z = B.situation(s, base.asOf), liq = liquidez(s, { asOf: base.asOf, z }), falta = pos(r2(liq.falta - sum(pie.filter(p => p.k === 'pagos'), p => p.amt))); let apartar = 0;
  if (falta > 0) { apartar = min(falta, pos(left)); usa('pagos', apartar, `Para ${liq.pagos.filter(d => d.falta > 0).sort((a, b) => b.falta - a.falta).slice(0, 3).map(d => `${d.name} (${$(d.falta)})`).join(', ')}.`); base.avisos.push(`Faltan ${$(falta)} para cubrir ${DIAS} días de pagos con dinero que ya existe. Este rendimiento va primero a eso${falta > apartar + .01 ? ' y no alcanza' : ''}.`); }
  base = { ...base, liquidez: liq, apartar }; const y = ord && B.yieldsPlan(s, z, ord); if (y?.rows) for (const r of y.rows) usa(r.key, pos(r2(r.amt - sum(pie.filter(p => p.k === r.key), p => p.amt))), 'Según el orden que elegiste.');
  if (left > 0) usa('libre', left, ord ? y?.why || 'No tienes un objetivo pendiente para esto.' : 'Ordena tus objetivos para repartirlo.'); return cierra({ ...base, estado: z.state, falta: z.missing, orden: ord, pagos: liq.pagos });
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
  const ya = Object.fromEntries([['emergencias', 'emergencia'], ['oportunidades', 'oportunidad']].map(([k, kind]) => [k, enFondo(s, kind, t.acc, todayStr(), t)]).filter(x => x[1] > 0));
  R.setCfg(s, key(p.id), { date: p.date, amt: p.amt, ...(Object.keys(ya).length ? { ya } : {}), rows: Object.fromEntries(p.rows.map(r => [r.key, r.amt])), prop: p.prop || Object.fromEntries(p.rows.map(r => [r.key, r.amt])) }); return { errs: [] };
}
export const descarta = (s, id) => R.setCfg(s, key(id), null);
// Lo planeado contra lo que ya hiciste este mes. Solo recuerda; no mueve nada
export function seguimiento(s, asOf = todayStr()) {
  const ym = monthOf(asOf), l = aprobados(s, ym), plan = {}, z = B.situation(s, asOf), d = z.done, hechos = C.monthStats(s, ym); for (const p of l) for (const [k, v] of Object.entries(p.rows)) plan[k] = r2((plan[k] || 0) + v);
  let ahorro = d.saved; const real = { emergencias: d.emergencias, oportunidades: d.oportunidades, crecimiento: d.invested, disfrutar: pos(r2(hechos.expense - sum(Object.entries(hechos.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1]))) }; const e = min(ahorro, pos(r2((plan.emergencias || 0) - real.emergencias))); real.emergencias = r2(real.emergencias + e); real.metas = r2(ahorro - e);
  return { ym, n: l.length, rows: Object.keys(B.GOALS).filter(k => plan[k] > 0).map(k => ({ key: k, label: B.GOALS[k], plan: plan[k], hecho: k === 'disfrutar' ? real[k] : min(plan[k], real[k]), falta: k === 'disfrutar' ? null : pos(r2(plan[k] - real[k])), pasado: k === 'disfrutar' ? pos(r2(real[k] - plan[k])) : 0 })) };
}
