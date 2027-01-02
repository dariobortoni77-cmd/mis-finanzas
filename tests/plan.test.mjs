// Presupuestos, compromisos, tarjetas y negocio: calculado a mano, con fechas fijas relativas a hoy
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as P from '../js/norte/plan.js'; import * as N from '../js/situacion/entrada.js'; import { deshace, historial } from '../js/situacion/cambios.js'; import { merge } from '../js/sync.js'; import { dinero } from '../js/situacion/estado.js';
const si = { confirmado: true }, H = C.todayStr(), ok = r => { assert.deepEqual(r.errs, []); return r; }, D = n => C.addDays(H, n);
function base() {
  const s = C.emptyState(); s.setupDone = true; s.accounts.push({ id: 'a', name: 'Banco Prisma', type: 'debito', block: 'cotidiano' }, { id: 'n', name: 'Taller Luz', type: 'debito', block: 'negocio' }); for (const [a, v] of [['a', 10000], ['n', 5000]]) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: a, amt: v, date: D(-40) }); return s;
}
const foto = s => JSON.stringify([C.balances(s), dinero(s).patrimonio.calculado]);
test('Presupuesto: cuenta solo lo personal; poner, cambiar y quitar se deshace y no toca saldos', () => {
  const s = base(); C.addTx(s, { kind: 'gasto', acc: 'a', cat: 'Comida', amt: 300, date: H }); C.addTx(s, { kind: 'gasto', acc: 'n', cat: 'Comida', amt: 900, date: H }); const f = foto(s);
  assert.ok(P.ponPresupuesto(s, 'A', { cat: 'Comida', tope: 250 }).errs.length); assert.ok(P.ponPresupuesto(s, 'A', { cat: 'Comida', tope: -5 }, si).errs.length); const r = ok(P.ponPresupuesto(s, 'A', { cat: 'Comida', tope: 250 }, si)); let x = P.presupuestos(s).filas[0]; assert.deepEqual([x.gastado, x.queda, x.pasado], [300, -50, true]);
  ok(P.ponPresupuesto(s, 'A', { cat: 'Comida', tope: 500 }, si)); const q = ok(P.ponPresupuesto(s, 'A', { cat: 'Comida', tope: null }, si)); assert.equal(P.presupuestos(s).filas.length, 0); ok(deshace(s, 'A', q.id)); assert.equal(s.budgets.Comida, 500); ok(deshace(s, 'A', r.id)); assert.equal(s.budgets.Comida, 500, 'deshacer uno viejo no pisa el nuevo'); assert.equal(foto(s), f); assert.ok(historial(s, 'presupuesto').length === 3);
});
test('Quitar un presupuesto en un dispositivo y cambiar otro en el otro: quedan los dos cambios', () => {
  const a = base(); ok(P.ponPresupuesto(a, 'A', { cat: 'Comida', tope: 500 }, si)); ok(P.ponPresupuesto(a, 'A', { cat: 'Transporte', tope: 200 }, si)); C.stampChanges(base(), a); const b = structuredClone(a), ant = structuredClone(a), t = Date.now; let k = 1e3; Date.now = () => t() + (k += 1e3);
  try { ok(P.ponPresupuesto(a, 'A', { cat: 'Comida', tope: null }, si)); C.stampChanges(ant, a); ok(P.ponPresupuesto(b, 'B', { cat: 'Transporte', tope: 250 }, si)); C.stampChanges(ant, b); } finally { Date.now = t; }
  for (const m of [merge(structuredClone(a), b), merge(structuredClone(b), a)]) assert.deepEqual({ ...m.budgets }, { Transporte: 250 });
});
test('Compromiso: pagarlo por la puerta de siempre lo liga y baja el saldo una vez; en partes, falta el resto', () => {
  const s = base(), dia = +D(3).slice(8); ok(P.guardaFijo(s, 'A', { nombre: 'Renta Sol', tipo: 'gasto', monto: 4000, cada: 'monthly', dia, cat: 'Comida', cuenta: 'a' }, si)); const [c] = P.compromisos(s).salen; assert.deepEqual([c.monto, c.fecha, c.vencido], [4000, D(3), false]); assert.equal(C.balances(s).a, 10000, 'un compromiso no mueve el saldo');
  const paga = (monto, ref) => ok(N.confirma(s, 'A', { origen: 'formulario', ref, campos: { ...P.paraPagar(s, c.clave), monto } }, { ...si, respuestas: {}, ademas: P.liga(c.clave, 'gasto') })); paga(1500, 'p1'); assert.equal(P.compromisos(s).salen[0].monto, 2500); assert.equal(P.compromisos(s).salen[0].total, 4000); const p2 = paga(2500, 'p2'); assert.equal(P.compromisos(s).salen.filter(x => x.fecha === D(3)).length, 0); assert.equal(C.balances(s).a, 6000); ok(deshace(s, 'A', p2.id)); assert.equal(P.compromisos(s).salen[0].monto, 2500, 'al deshacer el pago, la deuda regresa'); assert.equal(C.balances(s).a, 8500);
});
test('Ya no aplica: esa fecha deja de esperarse, se deshace y no mueve saldos', () => {
  const s = base(); ok(P.guardaFijo(s, 'A', { nombre: 'Club Nube', tipo: 'gasto', monto: 300, dia: +D(2).slice(8), cat: 'Suscripciones', cuenta: 'a' }, si)); const c = P.compromisos(s).salen[0], f = foto(s); assert.ok(P.resuelve(s, 'A', c.clave).errs.length); const r = ok(P.resuelve(s, 'A', c.clave, si)); assert.ok(!P.compromisos(s).salen.some(x => x.clave === c.clave)); assert.ok(P.resuelve(s, 'A', c.clave, si).errs.length); ok(deshace(s, 'A', r.id)); assert.ok(P.compromisos(s).salen.some(x => x.clave === c.clave)); assert.equal(foto(s), f);
});
test('Cambiar o quitar algo que se repite no cambia lo registrado', () => {
  const s = base(); ok(P.guardaFijo(s, 'A', { nombre: 'Internet', tipo: 'gasto', monto: 500, dia: +D(5).slice(8), cat: 'Suscripciones', cuenta: 'a' }, si)); const [f] = P.fijos(s); for (const malo of [{ monto: 0 }, { dia: 40 }, { cuenta: 'zz' }, { cada: 'x' }, { nombre: ' ' }, { tipo: 'ingreso' }]) assert.ok(P.guardaFijo(s, 'A', { ...f, ...malo }, si).errs.length, JSON.stringify(malo));
  const r = ok(P.guardaFijo(s, 'A', { ...f, monto: 650 }, si)); assert.equal(P.fijos(s)[0].monto, 650); ok(deshace(s, 'A', r.id)); assert.equal(P.fijos(s)[0].monto, 500); const q = ok(P.quitaFijo(s, 'A', f.id, si)); assert.equal(P.fijos(s).length, 0); ok(deshace(s, 'A', q.id)); assert.equal(P.fijos(s).length, 1);
});
test('Negocio: lo suyo no entra en lo personal, y pasar dinero no es ingreso ni gasto', () => {
  const s = base(), antes = dinero(s).patrimonio.calculado; C.addTx(s, { kind: 'ingreso', acc: 'n', cat: 'Otros ingresos', amt: 2000, date: H }); C.addTx(s, { kind: 'gasto', acc: 'n', cat: 'Otros gastos', amt: 700, date: H }); assert.equal(dinero(s).patrimonio.calculado, antes); assert.equal(antes, 10000); let g = P.negocio(s); assert.deepEqual([g.entro, g.salio, g.cuentas[0].saldo], [2000, 700, 6300]); assert.equal(P.presupuestos(s).gastado, 0);
  C.addTx(s, { kind: 'transfer', sub: 'negocio_aport', acc: 'a', to: 'n', amt: 1000, date: H }); g = P.negocio(s); assert.deepEqual([g.pusiste, g.sacaste, g.entro, g.salio, g.cuentas[0].saldo], [1000, 0, 2000, 700, 7300]); const m = C.monthStats(s, C.monthOf(H)); assert.deepEqual([m.income, m.expense], [0, 0]);
  ok(P.guardaFijo(s, 'A', { nombre: 'Local Luz', tipo: 'gasto', monto: 900, dia: +D(4).slice(8), cat: 'Otros gastos', cuenta: 'n' }, si)); assert.equal(P.compromisos(s).salen.length, 0); assert.equal(P.negocio(s).salen.length, 1);
});
test('Tarjeta: lo que pide pagar es lo mismo que en el motor', () => { const s = base(); s.accounts.push({ id: 't', name: 'Tarjeta Coral', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 }); C.addTx(s, { kind: 'gasto', acc: 't', cat: 'Comida', amt: 800, date: D(-40) }); const [x] = P.tarjetas(s), p = C.pagoTarjeta(s, 't'); assert.deepEqual([x.debe, x.pagar, x.para], [800, p.amt, p.fecha]); assert.equal(x.pagar, 800); });
