// Tu próximo mejor paso: de todo lo que Norte revisa, qué atender primero. Una acción principal y hasta dos más. Solo lee.
// No calcula dinero: junta lo que ya dicen motor.js (protección y oportunidades), confianza.js (datos), distribucion.js (pagos y planes) y detector.js (cobros raros).
//
// Orden, sin calificaciones inventadas. Un escalón siempre va antes que el siguiente:
//   1 obligación vencida · 2 pago que vence en días · 3 deuda con intereses · 4 riesgo o límite roto · 5 un dato que contradice tus cuentas
//   6 mejora con datos completos · 7 repartir un ingreso reciente · 8 completar tu fondo · 9 cobro por aclarar · 10 dato por confirmar
// Dentro de un escalón: más dinero al año después de impuestos y costos, menos horas, menos tiempo atado, y al final el orden de tus objetivos.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import { ruta, explica, DIAS } from './liquidez.js';
import * as B from './reparto.js';
import * as MO from './motor.js';
import * as M from './dinero.js';
import * as CA from './camino.js';
import * as CO from './confianza.js';
import * as DI from './distribucion.js';
import * as I from './impacto.js';
import * as X from './detector.js';
import { learned } from './preferencias.js';
const { r2, todayStr, addDays, diffDays, monthOf } = C, pos = n => Math.max(0, n), $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });
export const PRONTO = 7;      // días antes de una fecha de pago en que se avisa
export const CALLA = 90;      // días que no se insiste con algo que rechazaste
export const TIPOS = { obligacion: 'Pago pendiente', deuda: 'Deuda con intereses', riesgo: 'Riesgo', dato: 'Dato por confirmar', mejora: 'Tu dinero puede rendir más', ahorro: 'Gasto que puedes evitar', reparto: 'Ingreso por repartir', fondo: 'Fondo de emergencia', aclarar: 'Cobro por aclarar' };
const GOAL = { fondo: 'emergencias', mejora: 'crecimiento', ahorro: 'crecimiento', reparto: 'metas' };

// Ahorro a la mano que todavía no tiene un destino
export const sinDestino = p => r2(p.lay.rows.filter(x => x.block === 'ahorro' && x.liquid && x.purpose === 'libre').reduce((t, x) => t + x.amt, 0));
// "Después" para riesgos y datos: se deja de insistir unos días, pero nunca cuenta como resuelto
export const pospon = (s, id, { asOf = todayStr(), dias = 30 } = {}) => { const was = R.cfg(s, 'pasoLuego') || null, at = R.cfgDate(s, 'pasoLuego'); R.setCfg(s, 'pasoLuego', { ...Object.fromEntries(Object.entries(was || {}).filter(([, d]) => d > asOf)), [id]: addDays(asOf, dias) }, asOf); return () => R.setCfg(s, 'pasoLuego', was, at || asOf); };
export const retoma = (s, id, asOf = todayStr()) => R.setCfg(s, 'pasoLuego', Object.fromEntries(Object.entries(R.cfg(s, 'pasoLuego') || {}).filter(([k, d]) => k !== id && d > asOf)), asOf);
export const POSPONE = ['riesgo', 'dato', 'fondo', 'aclarar', 'reparto']; // los pagos y las deudas con intereses no se posponen
function accion(x) { return { benefit: null, definitiva: false, horas: null, days: 0, todo: [], why: '', cuenta: null, monto: null, vence: null, costoTxt: null, confirma: null, go: null, ...x }; }
// Lo que hay que saber para poder decir "todo en orden". No basta con no ver problemas: hay que haber podido verlos
export function suficiente(s, { asOf = todayStr(), list = CO.facts(s, { asOf }), p } = {}) {
  const z = p.z, falta = [], add = (id, text, fix = null) => falta.push({ id, text, fix }), cuentas = s.accounts.filter(a => !a.archived && a.block !== 'negocio');
  if (!cuentas.length) add('cuentas', 'Tus cuentas y sus saldos.');
  for (const f of list) {
    if (['desconocido', 'contradictorio'].includes(f.state) && ['saldo', 'tarjeta', 'movs', 'dolar'].includes(f.area) && !/^Condiciones/.test(f.what)) add(f.id, `${f.what}: ${f.why}`, f.fix);
    else if (f.old && f.area === 'saldo') add(f.id, `${f.what}: ${f.why}`, f.fix);
    else if (f.area === 'movs' && f.fix?.type === 'revisar') add(f.id, `${f.what}: ${f.why}`, f.fix);
    else if (['tasa', 'precio'].includes(f.area) && (f.state === 'desconocido' || f.old) && (f.weight || 0) > 0) add(f.id, `${f.what}: ${f.why}`, f.fix);
  }
  const revisar = (s.review || []).filter(q => !q.del).length; if (revisar && !falta.some(q => q.fix?.type === 'revisar')) add('revisar', `Por revisar: ${revisar === 1 ? 'un movimiento' : `${revisar} movimientos`} sin registrar.`, { type: 'revisar' });
  for (const t of CA.deudaCara(s, asOf).falta) add('intereses', t);
  // Un registro abandonado parece tranquilo: si no hay nada reciente, no se puede asegurar nada
  const ult = C.liveTx(s).filter(t => t.date <= asOf && ['gasto', 'ingreso', 'transfer', 'reembolso'].includes(t.kind)).map(t => t.date).sort().at(-1), rep = cuentas.map(a => a.reported?.date).filter(d => d && d <= asOf).sort().at(-1), vivo = [ult, rep].filter(Boolean).sort().at(-1);
  if (!vivo || diffDays(vivo, asOf) > 14) add('recientes', vivo ? `Tus movimientos: el último dato es del ${vivo}.` : 'Tus movimientos.');
  if (!z.income) add('ingresos', 'Tus ingresos.'); else if (z.h.months < B.MIN_MONTHS && !(z.fixedIn > 0)) add('historial', `Historial: con ${B.MIN_MONTHS} meses completos se ve qué es normal.`);
  if (z.need == null) add('indispensable', 'Cuánto gastas en lo indispensable.'); if (z.em.target == null) add('fondo', 'Tu fondo de emergencia: elige cuántos meses quieres tener.');
  return { ok: !falta.length, falta };
}

export function paso(s, { asOf = todayStr(), rec = null } = {}) {
  const list = CO.facts(s, { asOf }), prefs = learned(s, { asOf }), r = rec || MO.recomienda(s, { asOf, prefs, gate: (n, o) => CO.gate(s, n, { ...o, list }) }), p = r.panorama, l = [], fuera = [], bal = C.balances(s, asOf), add = (nivel, x) => l.push(accion({ nivel, ...x }));
  const orden = p.z.prefs.order || [], dicho = new Map(I.proposals(s).map(q => [q.key, q])), caja = r2(p.lay.by.cotidiano || 0);

  // 1-2. Obligaciones: vencidas primero; después lo que vence pronto, y si alcanza con lo que tienes
  // Un fijo que se carga a la tarjeta no necesita efectivo ese día: se paga con el estado de cuenta
  const enTarjeta = r2(C.matchRecurring(s, addDays(asOf, 1), C.monthEnd(monthOf(asOf))).pending.filter(q => q.r.kind === 'gasto' && s.accounts.find(a => a.id === q.r.acc)?.type === 'credito').reduce((t, q) => t + q.amt, 0)), corto = p.lay.short.find(x => x.purpose === 'compromiso' && x.name === K.PENDING)?.missing || 0;
  for (const o of r.proteger.filter(o => o.kind === 'pago')) {
    if (o.id === 'compromiso:' + K.PENDING && corto <= enTarjeta + .01) { fuera.push({ title: o.title, why: 'Se cargan a tu tarjeta: los pagas con el siguiente estado de cuenta.' }); continue; }
    // Una tarjeta que se paga más adelante con lo que llega antes no es una urgencia de hoy
    const cx = o.id === 'compromiso:Por pagar de tarjetas' && alcanza(s, p, asOf); if (cx) { fuera.push({ title: o.title, why: `Alcanza con lo que debe llegar antes del ${cx}. Si algo no llega, vuelve a aparecer.` }); continue; }
    const tarde = /^(vencidos|tarjeta:)/.test(o.id); add(tarde ? 1 : 2, { id: o.id, tipo: 'obligacion', title: o.title, why: o.why, todo: o.todo, definitiva: true, vence: tarde ? asOf : null, monto: o.id === 'vencidos' ? r2(C.overdueRecurring(s, asOf).reduce((t, x) => t + x.amt, 0)) : null }); }
  for (const a of s.accounts) {
    if (a.archived && a.type === 'credito' && bal[a.id] < -.01) add(C.cardOverdue(s, a.id, asOf) ? 1 : 2, { id: 'archivada:' + a.id, tipo: 'obligacion', title: `${a.name} está archivada y todavía debe ${$(-bal[a.id])}`, why: 'Archivarla no borra la deuda: Norte la sigue restando de tu patrimonio.', todo: ['Págala, o quítala del archivo para ver sus fechas.'], monto: -bal[a.id], definitiva: true, cuenta: a.id });
    if (a.archived || a.block === 'negocio') continue;
    if (a.type !== 'credito') { if (bal[a.id] < -.01) add(5, { id: 'negativo:' + a.id, tipo: 'dato', title: `${a.name} aparece en negativo`, why: `Norte calcula ${$(bal[a.id])}. Falta registrar un ingreso o sobra un cargo.`, todo: ['Compara con tu banco y corrige lo que falte.'], cuenta: a.id, monto: -bal[a.id], definitiva: true, confirma: `saldo:${a.id}`, go: { type: 'saldo', acc: a.id } }); continue; }
    if (!a.cutDay || !a.payDay || C.cardOverdue(s, a.id, asOf)) continue; const c0 = C.cardStatus(s, a.id, asOf), q0 = C.debido(s, a.id, asOf), c = q0 ? { toPay: q0.amt, payDate: q0.payDate } : c0, n = diffDays(asOf, c.payDate);
    if (c.toPay > 0 && n >= 0 && n <= PRONTO) { const tengo = pos(p.lay.rows.filter(x => x.block === 'cotidiano' && x.liquid && ['cotidiano', 'compromiso', 'libre'].includes(x.purpose)).reduce((t, x) => t + x.amt, 0)); add(2, { id: 'pagar:' + a.id, tipo: 'obligacion', title: `Paga ${$(c.toPay)} de ${a.name} ${n ? `antes del ${c.payDate}` : 'hoy'}`, why: tengo + .01 >= c.toPay ? 'Tienes con qué pagarla en tus cuentas de gastos. Pagarla completa evita intereses.' : `En tus cuentas de gastos hay ${$(tengo)}: decide hoy de dónde saldrá el resto.`, todo: ['Paga el total del estado de cuenta, no el mínimo.'], vence: c.payDate, monto: c.toPay, definitiva: true, cuenta: a.id }); }
  }
  // ¿Alcanza lo que ya existe? Primero, aun si todo llega a tiempo; después, si el siguiente ingreso no llega
  const liq = r.libre.liq, plazo = ruta(s, { asOf, l: liq, dias: DIAS }), resp = r2(liq.respaldo.fondo + liq.respaldo.ahorro);
  if (plazo.deficit > .01 && !l.some(x => /^(vencidos|compromiso:|tarjeta:|pagar:)/.test(x.id))) add(plazo.falta > 0 ? 2 : 4, { id: 'liquidez', tipo: plazo.falta > 0 ? 'obligacion' : 'riesgo', title: `Te faltarían ${$(plazo.deficit)} el ${plazo.min.date}`, why: explica(plazo), todo: ['Decide qué gasto aplazar o de dónde saldrá antes de esa fecha.', 'No destines dinero a inversiones ni metas mientras tanto.'], monto: plazo.deficit, vence: plazo.rojo, definitiva: liq.sabe });
  else if (!(plazo.deficit > .01) && liq.falta > resp + .01) add(4, { id: 'liquidez:ingreso', tipo: 'riesgo', title: 'Tus próximos pagos dependen de dinero que todavía no llega', why: `Con lo que ya tienes faltan ${$(r2(liq.falta - resp))} para cubrir ${DIAS} días, aun usando tu fondo y tu ahorro libre. Alcanza solo si tus ingresos llegan a tiempo.`, todo: ['No destines dinero a metas ni inversiones hasta recibirlos.'], monto: r2(liq.falta - resp), definitiva: liq.sabe });
  else if (liq.falta > .01 && resp > 0) fuera.push({ title: `Tu cuenta de gastos no cubre ${DIAS} días por sí sola`, why: `Faltan ${$(liq.falta)}. Si un ingreso se retrasa, saldrían de tu fondo o de tu ahorro.` });
  // 3-4. Riesgos
  for (const o of r.proteger.filter(o => o.kind !== 'pago' && o.id !== 'fondo')) { const cara = o.urgente && o.ref === 'tarjetas'; add(cara ? 3 : 4, { id: o.id, tipo: cara ? 'deuda' : 'riesgo', title: o.title, why: o.now?.text || '', todo: o.todo, definitiva: !o.pendiente?.length, falta: o.pendiente || [], benefit: o.benefit, vence: o.due || null }); }
  for (const o of r.fuera.filter(o => o.ref === 'tarjetas' && o.urgente)) add(3, { id: o.id, tipo: 'deuda', title: o.title, why: o.now?.text || '', todo: o.todo, benefit: o.benefit, falta: o.pendiente });
  for (const o of r.plan.filter(o => o.ref === 'tarjetas' && o.urgente)) add(3, { id: o.id, tipo: 'deuda', title: o.title, why: o.now?.text || '', todo: o.todo, benefit: o.benefit, falta: o.pendiente, definitiva: true });
  // 5. Contradicciones: con un saldo que no cuadra, todo lo demás se apoya en una cifra dudosa
  for (const f of list.filter(f => f.state === 'contradictorio' && ['saldo', 'movs', 'dolar', 'precio', 'tasa'].includes(f.area) && !l.some(x => x.confirma === f.id))) add(5, { id: 'dato:' + f.id, tipo: 'dato', title: `Revisa: ${f.what.toLowerCase()}`, why: f.why, todo: ['Corrígelo antes de decidir con ese dinero.'], definitiva: true, confirma: f.id, go: f.fix, monto: f.weight });
  // 6. Mejoras: solo las que ya pasaron datos, dinero libre, límites, impuestos y tu mínimo
  const firmes = r.plan.filter(o => o.nature !== 'proteccion' && !(o.ref === 'tarjetas' && o.urgente));
  for (const o of firmes) {
    const d = dicho.get(o.id), dias = d?.answer ? diffDays(d.answer.date, asOf) : 0; if (d && !d.applied && ['rechazada', 'aplazada'].includes(d.status) && dias < CALLA && !(d.answer.later && d.answer.later <= asOf)) { fuera.push({ title: o.title, why: `La ${d.status === 'rechazada' ? 'rechazaste' : 'dejaste para después'} hace ${dias} días.` }); continue; }
    const c = compatible(s, o, asOf); if (c) { fuera.push({ title: o.title, why: c }); continue; }
    const dudas = [...(o.antesIsr ? ['Va antes de impuestos.'] : []), ...(o.datos?.level === 'reserva' ? [o.datos.why] : []), ...(o.pendiente || [])];
    add(6, { id: o.id, tipo: o.nature === 'gasto_evitado' ? 'ahorro' : 'mejora', title: o.title, why: o.why || o.now?.text || '', todo: o.todo, benefit: o.benefit, antesIsr: o.antesIsr, definitiva: !dudas.length, falta: dudas, horas: o.horas, days: o.days, op: o, costoTxt: `${o.antesIsr ? 'Antes de impuestos' : !o.benefit.tax ? 'Ya con impuestos y costos' : `Ya descuenta ${$(o.benefit.tax)} de impuestos`}${o.benefit.cost ? ` y ${$(o.benefit.cost)} de costo` : ''}.`, monto: o.capital });
  }
  // 7. Un ingreso reciente sin plan
  const ya = new Set(DI.aprobados(s, monthOf(asOf)).concat(DI.aprobados(s, C.prevMonth(monthOf(asOf)))).map(x => x.id)), ing = C.liveTx(s).filter(t => ['ingreso', 'rendimiento', 'dividendo'].includes(t.kind) && t.cur !== 'USD' && t.date > addDays(asOf, -7) && t.date <= asOf && !ya.has(t.id) && !['negocio', null].includes(C.blockOf(s, t.acc) ?? null) && s.accounts.find(a => a.id === t.acc)?.type !== 'credito').sort((a, b) => b.amt - a.amt)[0];
  if (ing && orden.length) { const q = DI.propone(s, ing, { asOf }); if (!q.errs.length) { const m = r2(q.rows.filter(x => B.GOALS[x.key] && x.key !== 'disfrutar').reduce((t, x) => t + x.amt, 0)); if (m > 0 && !q.corto) add(7, { id: 'repartir:' + ing.id, tipo: 'reparto', title: `Reparte tu ingreso de ${$(ing.amt)}`, why: `Después de tus pagos quedarían ${$(m)} para tus objetivos.`, todo: ['Revisa la propuesta, cámbiala si quieres y apruébala.'], monto: ing.amt, definitiva: q.estado === 'completo' && !q.impuesto, falta: [...(q.falta || []), ...(q.impuesto ? [q.impuesto] : [])], go: { type: 'reparto', tx: ing.id } }); } }
  // 8. Fondo de emergencia
  // Con ahorro sin destino marcado no se sabe si ya lo tienes: primero se pregunta
  const f = r.proteger.find(o => o.id === 'fondo'), suelto = sinDestino(p); if (f && suelto > 0) add(8, { id: 'fondo:marcar', tipo: 'dato', title: '¿Cuál es tu fondo de emergencia?', why: `Tienes ${$(suelto)} ahorrados sin decir para qué son. Si una parte es tu fondo, márcala: hoy Norte cuenta ${$(p.z.em.has)} de ${$(p.z.em.target)}.`, todo: ['En Mis capas, marca la cuenta y el monto de tu fondo.'], confirma: 'fondo', go: { type: 'capas' }, monto: suelto });
  else if (f) add(8, { id: 'fondo', tipo: 'fondo', title: f.title, why: f.why, todo: f.todo, definitiva: true, monto: p.z.em.missing });
  // 9. Cobros raros: son preguntas, nunca conclusiones
  for (const h of X.findings(s, { asOf, prefs: { cats: prefs.cats?.value || [] } }).filter(h => ['doble', 'aumento', 'comision', 'sin_registrar'].includes(h.type) && h.confidence === 'alta').slice(0, 3)) if (!(h.type === 'comision' && firmes.some(o => o.ref === 'comisiones'))) add(9, { id: 'hallazgo:' + h.id, tipo: 'aclarar', title: h.title, why: h.facts, todo: h.ask ? [h.ask] : [], monto: r2((h.amount || 0) * (h.period === 'mes' ? 12 : 1)), hallazgo: h });
  // 10. Datos por confirmar: primero los que tienen detenida una mejora
  const frena = new Set(r.fuera.filter(o => ['datos', 'confirmar', 'dato'].includes(o.motivo)).flatMap(o => [...(o.datos?.block || []), ...(o.datos?.weak || [])].map(b => b.id))), semana = CO.weekly(s, { asOf, max: 50, secs: 1e9, list }).items;
  for (const q of semana.filter(q => !l.some(x => x.confirma === q.id))) add(10, { id: 'dato:' + q.id, tipo: 'dato', title: q.ask, why: `${q.why}${frena.has(q.id) ? ' Hay una mejora esperando este dato.' : ''}`, todo: [], frena: frena.has(q.id), definitiva: false, confirma: q.id, rapido: q.quick, go: q.fix, monto: list.find(x => x.id === q.id)?.weight || 0 });
  if (r.fuera.some(o => o.motivo === 'confirmar' && o.antesIsr) && !l.some(x => x.confirma === 'isr')) add(10, { id: 'dato:isr', tipo: 'dato', title: '¿Cuánto ISR te retienen?', why: 'Sin ese dato no se puede decir cuánto ganarías de verdad.', frena: true, confirma: 'isr', go: { type: 'isr' } });

  const gana = x => (x.benefit && !x.antesIsr ? pos(x.benefit.net ?? 0) : 0), meta = x => { const i = orden.indexOf(GOAL[x.tipo]); return i < 0 ? 99 : i; }, vistos = new Set();
  const cmp = (a, b) => a.nivel - b.nivel || (a.vence || '9').localeCompare(b.vence || '9') || (a.nivel === 6 ? b.definitiva - a.definitiva : 0) || !!b.frena - !!a.frena || gana(b) - gana(a) || (a.horas ?? 1e9) - (b.horas ?? 1e9) || a.days - b.days || meta(a) - meta(b) || (b.monto || 0) - (a.monto || 0) || a.id.localeCompare(b.id);
  const luego = R.cfg(s, 'pasoLuego') || {}, pospuestas = l.filter(x => POSPONE.includes(x.tipo) && luego[x.id] > asOf); for (const x of pospuestas) fuera.push({ id: x.id, luego: luego[x.id], title: x.title, why: `Lo dejaste para después del ${luego[x.id]}.` });
  // Un riesgo que pediste no ver sigue existiendo: cuenta como pospuesto, nunca como resuelto
  const ocultos = M.myMoney(s, { asOf }).quiet.filter(x => x.status === 'hoy' && x.area === 'riesgo'); for (const x of ocultos) fuera.push({ title: x.title, why: 'Pediste no verlo por ahora. Sigue pendiente.' });
  const todas = l.filter(x => !pospuestas.includes(x) && !vistos.has(x.id) && vistos.add(x.id)).sort(cmp), info = suficiente(s, { asOf, list, p });
  // Con datos completos, un dato menor por confirmar no es "tu próximo paso": se ofrece aparte. Sin ellos, confirmar SÍ es el paso
  const serias = todas.filter(x => x.nivel < 10 || x.frena || info.falta.some(q => q.id === x.confirma)), principal = serias[0] || null, estado = principal ? (principal.tipo === 'dato' ? 'confirmar' : principal.definitiva ? 'actuar' : 'revisar') : !info.ok ? 'sin_informacion' : pospuestas.length || ocultos.length ? 'pospuesto' : 'en_orden';
  const extra = (principal ? serias.slice(1) : todas).filter(x => x !== principal), sec = []; for (const x of extra) { if (sec.length === 2) break; if (x.tipo === 'dato' && sec.some(y => y.tipo === 'dato')) continue; sec.push(x); }
  return { asOf, estado, frase: FRASES[estado], principal, secundarias: sec, todas, fuera, info, rec: r, caja, tarda: principal?.horas ?? null };
}
export const FRASES = { actuar: 'Esto es lo más importante ahora.', revisar: 'Esto es lo primero, pero faltan datos para darlo por seguro.', confirmar: 'Primero confirma un dato: de él depende lo demás.', pospuesto: 'No hay nada nuevo, pero dejaste cosas para después.', en_orden: 'Todo está en orden. No necesitas hacer nada hoy.', sin_informacion: 'No veo nada urgente, pero me faltan datos para asegurar que todo está en orden.' };
// ¿Lo que falta para tus tarjetas lo cubren los ingresos fijos que llegan antes de su fecha, ya descontando lo indispensable? Devuelve la fecha
function alcanza(s, p, asOf) {
  const falta = p.lay.short.find(x => x.name === 'Por pagar de tarjetas')?.missing || 0, f = s.accounts.filter(a => a.type === 'credito' && !a.archived).map(a => (!a.cutDay || !a.payDay || C.cardOverdue(s, a.id, asOf) ? null : (c => (c.toPay > 0 ? c.payDate : c.nextPayDate))(C.cardStatus(s, a.id, asOf)))); if (!falta || !f.length || f.includes(null) || p.z.need == null) return null;
  const antes = f.sort()[0], n = diffDays(asOf, antes); if (n <= PRONTO) return null; const entra = C.matchRecurring(s, addDays(asOf, 1), addDays(antes, -1)).pending.filter(q => q.r.kind === 'ingreso').reduce((t, q) => t + q.amt, 0); return entra - p.z.need / 30.4 * n >= falta ? antes : null;
}
// ¿Choca con una meta tuya? Amarrar dinero más allá de la fecha de una meta que todavía no está cubierta en otra parte
function compatible(s, o, asOf) {
  if (!(o.days > 0) || !o.uses.length) return null; const fin = addDays(asOf, o.days), lay = K.layers(s, asOf), g = s.goals.filter(q => !q.del && q.date > asOf && q.date <= fin).map(q => ({ q, falta: pos(r2(q.cost - (lay.goals.find(z => z.id === q.id)?.covered || 0))) })).filter(x => x.falta > 0); if (!g.length) return null;
  const toca = o.uses.some(u => s.accounts.find(a => 'saldo:' + a.id === u.pool)?.block === 'ahorro'); return toca ? `Amarraría tu ahorro hasta el ${fin}, después de la fecha de "${g[0].q.name}", a la que le faltan ${$(g[0].falta)}.` : null;
}
