// Lo que viene y lo que te propusiste: presupuestos, compromisos, tarjetas, dinero apartado y el negocio por separado.
// Solo lee los motores de siempre (core, insights, fijos, capas) y devuelve datos. No dibuja ni vuelve a calcular saldos.
import * as C from '../core.js';
import * as F from '../fijos.js';
import * as K from '../capas.js';
import { budgetStatus } from '../insights.js';
import { claves, nombre } from '../categorias.js';
import { opera } from '../situacion/cambios.js';
const H = () => C.todayStr(), { r2 } = C, FALTA = { errs: ['Falta tu confirmación.'] }, FREQ = ['monthly', 'weekly', 'biweekly'], cta = (s, id) => s.accounts.find(a => a.id === id);
const dinero = n => '$' + r2(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });

// ---------- Presupuestos ----------
// Solo lo personal: lo que gasta el negocio no entra
export function presupuestos(s, asOf = H()) {
  const ym = C.monthOf(asOf), filas = budgetStatus(s, ym, asOf).map(f => ({ cat: f.cat, nombre: nombre(s, f.cat), tope: f.budget, gastado: f.spent, queda: f.left, pasado: f.over, parte: f.budget > 0 ? Math.min(1, f.spent / f.budget) : 0 })), con = new Set(filas.map(f => f.cat)), m = C.monthStats(s, ym);
  return { mes: ym, filas, sin: Object.entries(m.byCat).filter(([k, v]) => v > 0 && !con.has(k)).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ cat: k, nombre: nombre(s, k), gastado: r2(v) })), categorias: claves(s).map(k => ({ cat: k, nombre: nombre(s, k) })), gastado: m.expense };
}
export function ponPresupuesto(s, dev, { cat, tope }, { confirmado = false } = {}) {
  if (!confirmado) return FALTA; if (!claves(s).includes(cat)) return { errs: ['Elige una categoría.'] }; const quita = tope == null || tope === ''; if (!quita && !(+tope > 0)) return { errs: ['Escribe un monto mayor a cero.'] };
  return opera(s, dev, { accion: 'presupuesto', porque: quita ? `Quitaste el presupuesto de ${nombre(s, cat)}` : `Presupuesto de ${nombre(s, cat)}: ${dinero(+tope)} al mes`, datos: { cat } }, q => { if (quita) delete q.budgets[cat]; else q.budgets[cat] = r2(+tope); return {}; });
}

// ---------- Compromisos ----------
// clave: fijo y fecha. Lo vencido sigue debiéndose aunque cambie el mes: solo se quita si lo pagas o lo resuelves tú
const fila = (s, p, T) => ({ clave: `${p.r.id}|${p.date}`, fijo: p.r.id, nombre: p.r.name, tipo: p.r.kind, fecha: p.date, monto: p.amt, total: p.full || p.amt, vencido: p.date < T, cuenta: p.r.acc, cuentaNombre: cta(s, p.r.acc)?.name || null, cat: p.r.cat });
export function compromisos(s, { asOf = H(), dias = 31, negocio = false } = {}) { const m = (negocio ? C.fijosNegocio : C.misFijos)(s, asOf, C.addDays(asOf, dias)), l = [...m.late, ...m.pending].map(p => fila(s, p, asOf)); return { salen: l.filter(x => x.tipo === 'gasto'), entran: l.filter(x => x.tipo === 'ingreso') }; }
const busca = (s, clave) => { const [id, date] = String(clave).split('|'), r = s.recurring.find(x => x.id === id && !x.del); if (!r) return null; const m = (C.esMio(s, r) ? C.misFijos : C.fijosNegocio)(s, H(), C.addDays(H(), 62)); return [...m.late, ...m.pending].find(p => p.r.id === id && p.date === date) || null; };
// Pagarlo es registrar un movimiento por la puerta de siempre (situacion/entrada.js); esto solo lo liga con su fecha
export const paraPagar = (s, clave) => { const p = busca(s, clave); return p && { tipo: p.r.kind, monto: p.amt, cuenta: p.r.acc, categoria: p.r.cat, desc: p.r.name, fecha: H() }; };
export const liga = (clave, tipo) => (q, n) => { const [id, date] = clave.split('|'), t = q.tx.find(x => x.id === n.txs[0]?.id); if (t && t.kind === tipo) { t.recur = id; if (tipo === 'gasto') t.due = date; } };
export function resuelve(s, dev, clave, { confirmado = false } = {}) {
  if (!confirmado) return FALTA; const p = busca(s, clave); if (!p) return { errs: ['Ese compromiso ya no está pendiente.'] };
  return opera(s, dev, { accion: 'compromiso', porque: `${p.r.name} del ${p.date}: ya no se espera`, datos: { fijo: p.r.id, fecha: p.date } }, q => { F.resuelve(q, { r: q.recurring.find(r => r.id === p.r.id), date: p.date }, p.full ? r2(p.full - p.amt) : 0); return {}; });
}
export const fijos = s => s.recurring.filter(r => r.active && !r.del).map(r => ({ id: r.id, nombre: r.name, tipo: r.kind, monto: r.amt, cada: r.freq, dia: r.day, cat: r.cat, cuenta: r.acc, cuentaNombre: cta(s, r.acc)?.name || null, negocio: !C.esMio(s, r) }));
export function guardaFijo(s, dev, x, { confirmado = false } = {}) {
  if (!confirmado) return FALTA; const era = x.id && s.recurring.find(r => r.id === x.id && !r.del), a = cta(s, x.cuenta), cada = x.cada || 'monthly', errs = []; if (x.id && !era) return { errs: ['Ese compromiso ya no existe.'] };
  if (!String(x.nombre || '').trim()) errs.push('Escribe qué es.'); if (!(+x.monto > 0)) errs.push('Escribe un monto mayor a cero.'); if (!['gasto', 'ingreso'].includes(x.tipo)) errs.push('Elige si entra o sale.'); if (!a || a.del || a.archived) errs.push('Elige la cuenta.'); if (!x.cat) errs.push('Elige la categoría.'); if (!FREQ.includes(cada)) errs.push('Elige cada cuándo.'); else if (cada === 'monthly' && !(Number.isInteger(+x.dia) && +x.dia >= 1 && +x.dia <= 31)) errs.push('El día va del 1 al 31.'); else if (cada === 'weekly' && !(Number.isInteger(+x.dia) && +x.dia >= 0 && +x.dia <= 6)) errs.push('Elige el día de la semana.'); if (era && era.kind !== x.tipo) errs.push('Para cambiar si entra o sale, quítalo y agrégalo otra vez.'); if (errs.length) return { errs };
  const r = { name: String(x.nombre).trim().slice(0, 60), kind: x.tipo, amt: r2(+x.monto), cat: x.cat, acc: x.cuenta, freq: cada, day: cada === 'biweekly' ? 15 : +x.dia };
  return opera(s, dev, { accion: 'fijo', porque: `${era ? 'Cambiaste' : 'Agregaste'} ${r.name}`, datos: { fijo: era?.id || null } }, q => { if (era) F.cambia(q, era.id, r); else q.recurring.push({ id: C.uid(), ...r, active: true, start: H() }); const y = era ? q.recurring.find(z => z.id === era.id) : q.recurring.at(-1); y.upd = C.now(); return {}; });
}
// Quitarlo no borra lo que ya registraste
export function quitaFijo(s, dev, id, { confirmado = false } = {}) { if (!confirmado) return FALTA; const r = s.recurring.find(x => x.id === id && !x.del && x.active); if (!r) return { errs: ['Ese compromiso ya no existe.'] }; return opera(s, dev, { accion: 'fijo_quita', porque: `Quitaste ${r.name}`, datos: { fijo: id } }, q => { const y = q.recurring.find(x => x.id === id); y.active = false; y.upd = C.now(); return {}; }); }

// ---------- Tarjetas ----------
export const tarjetas = (s, asOf = H()) => s.accounts.filter(a => a.type === 'credito' && !a.del && !a.archived).map(a => { const p = C.pagoTarjeta(s, a.id, asOf), c = C.cardStatus(s, a.id, asOf); return { acc: a.id, nombre: a.name, negocio: C.delNegocio(a), debe: c.debt, conFechas: p.conocida, pagar: p.conocida ? p.amt : null, para: p.fecha, vencido: p.vencido, corte: p.conocida ? c.nextCut : null, meses: c.msiPending, limite: a.limit || null }; });

// ---------- Apartado y metas ----------
export const apartado = s => { const l = K.layers(s); return { por: { ...l.by }, faltan: l.short, planes: K.plans(s).filter(p => !p.goal).map(p => ({ id: p.id, tipo: p.kind, nombre: p.name || K.PURPOSES[p.kind]?.name || p.kind, monto: p.amt, fecha: p.date, cuentaNombre: cta(s, p.acc)?.name || null })), metas: s.goals.filter(g => !g.del).map(g => ({ id: g.id, nombre: g.name, costo: g.cost, llevas: g.saved || 0, fecha: g.date || null })) }; };

// ---------- Negocio, aparte ----------
// Nada de aquí suma en lo personal. Lo que pasa de un lado al otro es una transferencia, no un ingreso ni un gasto
export function negocio(s, asOf = H()) {
  const mias = s.accounts.filter(a => C.delNegocio(a) && !a.del), ids = new Set(mias.map(a => a.id)), b = C.balances(s, asOf), ym = C.monthOf(asOf), live = C.liveTx(s).filter(t => t.date <= asOf), mes = live.filter(t => C.monthOf(t.date) === ym && ids.has(t.acc)), suma = (l, k) => r2(l.filter(t => t.kind === k).reduce((x, t) => x + t.amt, 0));
  const cruza = live.filter(t => t.kind === 'transfer' && ids.has(t.acc) !== ids.has(t.to)); return { hay: mias.length > 0, cuentas: mias.filter(a => !a.archived).map(a => ({ acc: a.id, nombre: a.name, tipo: a.type, saldo: r2(b[a.id] || 0) })), entro: suma(mes, 'ingreso'), salio: r2(suma(mes, 'gasto') - suma(mes, 'reembolso')), pusiste: r2(cruza.filter(t => ids.has(t.to)).reduce((x, t) => x + t.amt, 0)), sacaste: r2(cruza.filter(t => ids.has(t.acc)).reduce((x, t) => x + t.amt, 0)), ...(({ salen, entran }) => ({ salen, entran }))(compromisos(s, { asOf, negocio: true })) };
}
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], CADA = { monthly: 'Cada mes', weekly: 'Cada semana', biweekly: 'Días 15 y último' }, cuando = f => (f.cada === 'weekly' ? `Cada ${DIAS[f.dia]}` : f.cada === 'biweekly' ? CADA.biweekly : `Cada mes, día ${f.dia}`);
