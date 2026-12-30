// Cuatro cosas distintas que nunca se suman entre sí:
//   existe        dinero que ya está en tus cuentas de gastos
//   previsto      ingresos fijos que deberían llegar; mientras no lleguen no son dinero
//   hoy           lo que puedes comprometer hoy: lo que existe menos lo que debes, lo que vence y lo indispensable de 35 días, y tus compromisos. Con CERO ingresos nuevos
//   condicionado  lo que podrías comprometer más adelante, solo si llega cada ingreso
// Todas las recomendaciones (reparto, motor, Mi dinero, próximo paso) usan "hoy". Solo lee: no mueve dinero ni cambia límites.
import * as C from './core.js';
import * as B from './reparto.js';
import * as K from './capas.js';
import * as DI from './distribucion.js';
const { r2, todayStr, addDays, diffDays } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });
export const DIAS = 35;                    // un mes con margen: alcanza a ver todos los pagos que se repiten cada mes
export const RETRASOS = [7, 15, 30, 60];   // días de retraso que se prueban
export const LARGO = 95;                          // 60 días de retraso más el mes que sigue

// Gasto indispensable de un día que no está ya entre tus fijos. null = no se sabe
export const diarioDe = (s, z) => (z.need == null ? null : pos(r2(z.need - DI.fijosIndispensables(s))) / 30.4);
const entra = f => (s, a, b) => f(s, a, b).pending.filter(p => p.r.kind === 'ingreso').map(p => ({ id: p.r.id, date: p.date, amt: p.amt, name: p.r.name, acc: p.r.acc })), todos = entra(C.misFijos), delLocal = entra(C.fijosNegocio);
// Solo los que llegan a tu cuenta de gastos. Lo que entra a otra cuenta hay que pasarlo primero, y lo de tu negocio no es dinero personal
const ingresos = (s, a, b) => todos(s, a, b).filter(p => DI.aGastos(s, p.acc)), aAhorro = (s, a, b) => todos(s, a, b).filter(p => !DI.aGastos(s, p.acc) && C.blockOf(s, p.acc) !== 'negocio' && s.accounts.find(q => q.id === p.acc)?.liq !== 'congelada');

// ---------- Lo que se puede comprometer hoy ----------
// menos: reparto que no cuenta como dinero con destino (el del ingreso que se está repartiendo). llega: ese ingreso. movido: la parte que ya pasó a tu cuenta de gastos
export function liquidez(s, { asOf = todayStr(), z = B.situation(s, asOf), menos = null, llega = 0, movido = 0, con = s } = {}) {
  const hasta = addDays(asOf, DIAS), { list, av } = DI.pagosPorVenir(s, asOf, hasta, { directo: true }), pie = DI.enPie(con, asOf, menos).filter(p => C.blockOf(s, p.acc) === 'cotidiano'), diario = diarioDe(s, z);
  const existe = r2(av.liquid - movido), destino = r2(av.aside.dailyTotal + sum(pie, p => p.amt)), neta = r2(existe - destino), pagos = list.slice();
  if (diario > 0) pagos.push({ id: 'vivir', name: `Gastos indispensables de ${DIAS} días`, date: hasta, amt: r2(diario * DIAS) });
  for (const x of av.aside.short) if (x.kind === 'compromiso' && x.missing > 0 && x.date > hasta) pagos.push({ id: 'plan|' + x.name + x.date, name: x.name, date: x.date, amt: x.missing });
  if (neta < 0) pagos.unshift({ id: 'hueco', name: existe < 0 ? 'Tu cuenta diaria está en negativo' : 'Dinero de tu cuenta diaria que ya tenía destino', date: asOf, amt: -neta });
  pagos.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const reserva = sum(pagos, p => p.amt), caja = pos(neta), tengo = r2(caja + llega), hoy = pos(r2(tengo - reserva)), falta = pos(r2(reserva - tengo)); let queda = tengo; const detalle = pagos.map(p => { const c = Math.min(queda, p.amt); queda = r2(queda - c); return { ...p, cubierto: c, falta: r2(p.amt - c) }; });
  // Lo previsto y lo que abriría. Al llegar un ingreso hay que volver a tener cubiertos 35 días desde esa fecha
  const previsto = ingresos(con, addDays(asOf, llega ? 1 : 0), hasta), atrasado = ingresos(con, addDays(asOf, -DIAS), addDays(asOf, -1)), fijos = previsto.length ? C.misFijos(s, addDays(hasta, 1), addDays(previsto.at(-1).date, DIAS)).pending.filter(p => p.r.kind === 'gasto') : [];
  let van = 0, antes = hoy; const condicionado = previsto.map(p => { van = r2(van + p.amt); const libre = pos(r2(tengo + van - reserva - sum(fijos.filter(q => q.date <= addDays(p.date, DIAS)), q => q.amt) - (diario || 0) * diffDays(asOf, p.date))), abre = pos(r2(libre - antes)); antes = Math.max(antes, libre); return { ...p, abre, acumulado: r2(antes - hoy) }; });
  return { asOf, hasta, z, existe: r2(existe + llega), destino, caja, llega, reserva, pagos: detalle, hoy, falta, diario, sabe: diario != null, previsto, previstoTotal: sum(previsto, p => p.amt), atrasado, condicionado, condicionadoTotal: condicionado.at(-1)?.acumulado || 0, crecer: sum(pie.filter(p => p.k === 'crecimiento'), p => p.amt), respaldo: respaldo(z.lay), av };
}
// Dinero fuera de tu cuenta de gastos que podrías usar en una emergencia sin vender nada ni romper un plazo
export function respaldo(lay) { const q = f => sum(lay.rows.filter(r => r.liquid && !r.ticker && f(r)), r => r.amt); return { fondo: pos(q(r => r.purpose === 'emergencia')), ahorro: pos(q(r => r.block !== 'cotidiano' && ['libre', 'oportunidad'].includes(r.purpose))) }; }
// Lo que tu cuenta de gastos puede poner hoy en una inversión: lo libre y lo que ya apartaste ahí para oportunidades, menos lo que falte para tus pagos
export const comprometible = (s, lay = K.layers(s), l = liquidez(s)) => pos(r2(l.hoy + sum(lay.rows.filter(r => r.liquid && r.block === 'cotidiano' && r.purpose === 'oportunidad'), r => r.amt) - l.falta));
// Para un gasto tuyo: lo que queda después de lo que vence antes de tu próximo ingreso, aunque caiga en el mes siguiente
export function gastable(s, lay = K.layers(s), asOf = todayStr()) {
  const fm = C.monthEnd(C.monthOf(asOf)), l = [...ingresos(s, addDays(asOf, 1), addDays(asOf, DIAS)).map(p => ({ date: p.date, x: -p.amt })), ...C.misFijos(s, asOf, addDays(asOf, DIAS)).pending.filter(p => p.r.kind === 'gasto' && p.date > fm && s.accounts.find(a => a.id === p.r.acc)?.type !== 'credito').map(p => ({ date: p.date, x: p.amt }))].sort((a, b) => a.date.localeCompare(b.date) || b.x - a.x); let van = 0, max = 0; for (const p of l) { van = r2(van + p.x); max = Math.max(max, van); }
  return pos(r2(sum(lay.rows.filter(r => r.liquid && r.block === 'cotidiano' && K.SPEND.includes(r.purpose)), r => r.amt) - max));
}
// Lo que falta hoy y no cubre tu fondo: esa parte de tu ahorro no debe quedar amarrada ni en riesgo
export const amarra = l => pos(r2(l.falta - l.respaldo.fondo));

// ---------- Qué pasa si algo sale mal ----------
// Día por día, con lo que ya existe. retraso: días que se atrasan TODOS los ingresos; sin: fuente que se pierde; gasto: imprevisto que se paga hoy
export function ruta(s, { asOf = todayStr(), l = liquidez(s, { asOf }), dias = LARGO, retraso = 0, sin = null, gasto = 0 } = {}) {
  const fin = addDays(asOf, dias), ev = {}, pon = (d, x, name) => { if (d > fin || !x) return; (ev[d < asOf ? asOf : d] ||= []).push({ x: r2(x), name }); }, list = DI.pagosPorVenir(s, asOf, fin).list, cards = l.diario > 0 ? DI.conTarjeta(s, asOf) : [], enCaja = (l.diario || 0) * pos(1 - cards.reduce((t, q) => t + q.parte, 0));
  for (const p of list) pon(p.fecha || p.date, -p.amt, p.name); if (gasto) pon(asOf, -gasto, 'Gasto inesperado');
  for (const { a, parte } of cards) for (let k = 1; k <= dias; k++) pon(DI.cobro(a, addDays(asOf, k)), -l.diario * parte, `Indispensables con ${a.name}`);
  for (const p of ingresos(s, asOf, fin)) if (p.id !== sin) pon(addDays(p.date, retraso), p.amt, p.name);
  // Lo atrasado no se cuenta: ya falló su fecha y no se sabe si llegará
  const fuera = {}; for (const p of aAhorro(s, asOf, fin)) if (p.id !== sin) { const d = addDays(p.date, retraso); fuera[d] = r2((fuera[d] || 0) + p.amt); } // llega a otra cuenta tuya: sirve de respaldo desde ese día
  let resp = r2(l.respaldo.fondo + l.respaldo.ahorro), falta = 0;
  let v = r2(l.existe - l.destino), min = { amt: v, date: asOf }, rojo = v < -.01 ? asOf : null, causa = [], sale = {}; for (let k = 0; k <= dias; k++) {
    const d = addDays(asOf, k); if (k && enCaja) { v -= enCaja; sale['Gastos indispensables'] = (sale['Gastos indispensables'] || 0) + enCaja; }
    for (const e of (ev[d] || []).slice().sort((a, b) => b.x - a.x)) { v += e.x; if (e.x < 0) sale[e.name] = (sale[e.name] || 0) - e.x; }
    v = r2(v); resp = r2(resp + (fuera[d] || 0)); falta = Math.max(falta, r2(-v - resp)); if (v < -.01 && !rojo) rojo = d; if (v < min.amt) { min = { amt: v, date: d }; causa = Object.entries(sale).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, amt]) => ({ name, amt: r2(amt) })); }
  }
  const deficit = pos(-min.amt), fondo = Math.min(pos(r2(deficit - falta)), l.respaldo.fondo), ahorro = pos(r2(deficit - falta - fondo));
  return { retraso, sin, gasto, rojo, min, deficit, causa, fondo: r2(fondo), ahorro: r2(ahorro), falta, nivel: !(deficit > 0) ? 'alcanza' : falta > 0 ? 'no_alcanza' : ahorro > 0 ? 'con_ahorro' : 'con_fondo' };
}
const corta = d => { const [, m, x] = d.split('-'); return `${+x} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1]}`; };
export function explica(r) {
  if (r.nivel === 'alcanza') return 'Alcanza sin usar tu ahorro ni tu fondo.';
  const cub = [r.fondo ? `${$(r.fondo)} de tu fondo de emergencia` : '', r.ahorro ? `${$(r.ahorro)} de tu ahorro sin destino` : ''].filter(Boolean).join(' y ');
  return `Desde el ${corta(r.rojo)} no alcanza. Lo más que faltaría son ${$(r.deficit)}, el ${corta(r.min.date)}.${cub ? ` Se cubre con ${cub}.` : ''}${r.falta ? ` ${cub ? 'Aun así faltan' : 'No tienes con qué cubrir'} ${$(r.falta)}.` : ''}`;
}
// El imprevisto se toma de tu historia: tu gasto más grande de un año que no se repite. Sin historia, un mes de indispensables
export function imprevisto(s, asOf = todayStr(), z = B.situation(s, asOf)) {
  const fijo = C.misFijos(s, addDays(asOf, -365), asOf).used, l = C.liveTx(s).filter(t => t.kind === 'gasto' && !t.recur && !fijo.has(t.id) && t.date > addDays(asOf, -365) && t.date <= asOf && C.esMio(s, t)), g = l.reduce((m, t) => (t.amt > (m?.amt || 0) ? t : m), null);
  return l.length >= 10 ? { amt: g.amt, why: `Tu gasto no fijo más grande en un año: ${g.desc || g.cat}.` } : z.need ? { amt: z.need, why: 'Un mes de gastos indispensables: todavía no hay historia suficiente.' } : { amt: 0, why: 'No se sabe cuánto gastas.' };
}
export function pruebas(s, { asOf = todayStr(), l = liquidez(s, { asOf }), gasto = null } = {}) {
  const im = gasto > 0 ? { amt: gasto, why: 'El monto que escribiste.' } : imprevisto(s, asOf, l.z), porMes = {}; for (const p of [...ingresos(s, asOf, addDays(asOf, LARGO)), ...aAhorro(s, asOf, addDays(asOf, LARGO))]) (porMes[p.id] ||= { id: p.id, name: p.name, amt: 0 }).amt += p.amt; const fuentes = Object.values(porMes).sort((a, b) => b.amt - a.amt), q = o => { const r = ruta(s, { asOf, l, ...o }); return { ...r, text: explica(r) }; };
  const rows = [{ id: 'a_tiempo', label: 'Todo llega a tiempo', ...q({}) }, ...(fuentes.length ? RETRASOS.map(d => ({ id: 'retraso' + d, label: `Tus ingresos se retrasan ${d} días`, ...q({ retraso: d }) })) : []), ...fuentes.map(f => ({ id: 'sin:' + f.id, label: `Pierdes ${f.name}`, ...q({ sin: f.id }) }))];
  if (im.amt > 0) { rows.push({ id: 'gasto', label: `Un gasto inesperado de ${$(im.amt)}`, ...q({ gasto: im.amt }) }); if (fuentes.length) rows.push({ id: 'gasto30', label: 'Ese gasto y 30 días de retraso', ...q({ gasto: im.amt, retraso: 30 }) }); }
  return { l, rows, imprevisto: im, fuentes, sabe: l.sabe, avisos: [l.sabe ? null : 'No se sabe cuánto gastas en lo indispensable: solo se cuentan tus pagos conocidos.', fuentes.length ? null : 'No tienes ingresos fijos registrados: no se cuenta con ninguno.', ...[...new Map([...todos(s, asOf, addDays(asOf, LARGO)), ...delLocal(s, asOf, addDays(asOf, LARGO))].filter(p => !DI.aGastos(s, p.acc)).map(p => [p.id, p])).values()].map(p => `${p.name} llega a ${C.blockOf(s, p.acc) === 'negocio' ? 'tu negocio' : 'otra cuenta'}: no paga tus gastos hasta que lo pases a tu cuenta diaria.`), ...l.atrasado.map(p => `${p.name} debía llegar el ${corta(p.date)} y no está registrado. No se cuenta con él.`)].filter(Boolean) };
}
