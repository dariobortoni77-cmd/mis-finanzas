// Casos límite de los bloques 1 a 4 que las demás pruebas no fijaban. Todo inventado.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as P from '../js/capas.js';
import * as I from '../js/situacion/inicio.js';
import * as N from '../js/situacion/entrada.js';
import * as Q from '../js/situacion/conciliar.js';
import * as E from '../js/situacion/estado.js';
import { historial, deshace } from '../js/situacion/cambios.js';
import { alinea } from '../js/situacion/cortes.js';
import { cp } from './apoyo/dispositivos.mjs';
let reloj = Date.now(); mock.timers.enable({ apis: ['Date'], now: reloj }); const pasa = n => mock.timers.setTime(reloj += n * 864e5);
const H = () => C.todayStr(), d = n => C.addDays(H(), -n), ok = r => { assert.deepEqual(r.errs, []); return r; }, si = { confirmado: true }, id = k => I.idCuenta({ clave: k }), bal = (s, k) => C.balances(s)[id(k)];
function ana(f = d(20), x = {}) { const s = C.emptyState(); ok(I.aplica(s, 'A', { tipoCambio: 18, fecha: f, cuentas: [{ clave: 'ban', nombre: 'Banco Uno', tipo: 'banco', saldo: 40000 }, { clave: 'tar', nombre: 'Tarjeta Roja', tipo: 'tarjeta', saldo: 0, diaCorte: 10, diaPago: 28 }, { clave: 'cas', nombre: 'Casa Norte', tipo: 'casa', saldo: 1000, dolares: { monto: 500, costoMxn: 8800 }, ...x }] }, si)); return s; }
let n = 0; const e = (campos, x = {}) => ({ origen: 'formulario', ref: 'b' + ++n, campos: { fecha: d(2), ...campos }, ...x }), pon = (s, x, r = {}) => N.confirma(s, 'A', x, { ...si, respuestas: r }), gasto = (amt, f, x = {}) => ({ kind: 'gasto', cat: 'Comida', acc: id('ban'), amt, date: f, desc: 'Real', ...x });
const compra = x => ({ tipo: 'compra', cuenta: id('cas'), ticker: 'AAA', titulos: 1, precio: 100, moneda: 'USD', pago: 'cuenta', desde: id('ban'), ...x });

test('Un ajuste no se explica con algo anterior al saldo inicial', () => { const s = ana(d(10)), p = ok(Q.provisional(s, 'A', { acc: id('ban'), saldo: 39700, fecha: d(3) }, si)).ajuste; assert.match(Q.sustituye(s, 'A', p, gasto(300, d(12)), si).errs.join(), /anterior a tu saldo inicial/); assert.equal(bal(s, 'ban'), 39700); });
test('Si el corte se mueve a después de un ajuste, manda lo confirmado en ese corte: con el ajuste entero, en partes, explicado o corregido', () => {
  for (const caso of ['entero', 'partes', 'todo', 'corregido', 'borrado']) {
    const s = ana(d(20)), b = id('ban'), g = C.addTx(s, gasto(500, d(12))), p = ok(Q.provisional(s, 'A', { acc: b, saldo: 39200, fecha: d(8) }, si)).ajuste; C.addTx(s, gasto(70, d(2)));
    if (caso === 'partes') ok(Q.sustituye(s, 'A', p, gasto(100, d(9)), si)); if (caso === 'todo') ok(Q.sustituye(s, 'A', p, gasto(300, d(9)), si)); if (caso === 'corregido') ok(Q.corrige(s, 'A', g.id, { amt: 600 }, { ...si, motivo: 'Dedo', ajuste: p })); if (caso === 'borrado') { ok(Q.sustituye(s, 'A', p, gasto(100, d(9)), si)); C.deleteTx(s, p); }
    ok(I.corrigeCorte(s, 'A', b, { fecha: d(5), base: 41000 })); assert.equal(C.balances(s, d(5))[b], 41000, caso); assert.equal(bal(s, 'ban'), 40930, caso); const a = cp(s); alinea(s); assert.deepEqual(cp(s), a, caso);
  }
  assert.match(I.corrigeCorte(ana(), 'A', id('ban'), { saldo: 5 }).errs[0], /No se reconoce/);
});
test('No sugiere movimientos que ya estaban cuando hiciste el ajuste', () => { const s = ana(); C.addTx(s, gasto(300, d(6))); ok(Q.provisional(s, 'A', { acc: id('ban'), saldo: 39400, fecha: d(3) }, si)); assert.deepEqual(Q.sugiere(s), []); });
test('La casa de bolsa no acepta una confirmación más vieja que la última', () => { const s = ana(), c = { acc: id('cas'), saldo: 1000, dolares: 500 }; ok(Q.registra(s, 'A', { ...c, fecha: d(1) }, si)); assert.match(Q.registra(s, 'A', { ...c, fecha: d(4) }, si).errs.join(), /más reciente/); assert.equal(s.accounts.find(a => a.id === id('cas')).revisada.fecha, d(1)); });
test('Una acción se deshace una sola vez', () => { const s = ana(), r = ok(pon(s, e({ tipo: 'gasto', monto: 50, cuenta: id('ban'), categoria: 'Comida' }))); ok(deshace(s, 'A', r.id)); const a = cp(s); assert.match(deshace(s, 'A', r.id).errs[0], /ya se deshizo/); assert.deepEqual(cp(s), a); });
test('No deshace un depósito de dólares que ya se usaron', () => { const s2 = ana(), r = ok(pon(s2, e({ tipo: 'cambio', cuenta: id('cas'), direccion: 'mxn2usd', monto: 900, dolares: 50, fecha: d(5) }))); ok(pon(s2, e(compra({ titulos: 1, precio: 540, pago: 'saldo' })))); const a = cp(s2); assert.match(deshace(s2, 'A', r.id).errs.join(), /Dejaría/); assert.deepEqual(cp(s2), a); });
test('Una transferencia ya gastada en otra compra no se ofrece de nuevo', () => {
  const s = ana(); ok(pon(s, e(compra({ enviado: 1850 })))); const r = N.normaliza(s, e(compra({ titulos: 2, enviado: 3700 }))); assert.deepEqual(r.preguntas, []); assert.equal(r.estado, 'listo');
  // Si sobró, sí se ofrece; y la compra queda ligada
  const q = ana(); ok(pon(q, e(compra({ enviado: 7400, llegaron: 400 })))); const y = e(compra({ titulos: 2 })), z = N.normaliza(q, y); assert.equal(z.preguntas[0].id, 'transferencia'); const o = ok(pon(q, y, { transferencia: z.preguntas[0].opciones[0] })); assert.equal(o.ids.length, 1); assert.equal(q.tx.find(t => t.id === o.ids[0]).paga, z.preguntas[0].opciones[0]); assert.equal(bal(q, 'ban'), 32600); assert.equal(C.usdCash(q, id('cas')), 600)
});
test('Una transferencia en dólares anterior al corte de la casa no los suma otra vez', () => {
  const s = ana(d(3)); const b = s.accounts.find(a => a.id === id('ban')); b.corte = { ...b.corte, fecha: d(10) }; alinea(s); const x = e(compra({ fecha: d(5), enviado: 1850 })); assert.match(pon(s, x).errs[0], /Ya estaba contado/);
  // La compra es posterior, el dinero salió antes: los dólares ya estaban en el saldo inicial
  const y = e(compra({ fecha: d(1), fechaPago: d(5), enviado: 1850 })), r = N.normaliza(s, y); assert.match(r.avisos.join(), /ya estaban en tu saldo inicial/); ok(pon(s, y)); assert.equal(bal(s, 'ban'), 38150); assert.equal(C.usdCash(s, id('cas')), 400); assert.equal(bal(s, 'cas'), 1000);
});
test('No se paga desde una tarjeta ni se cambian pesos que no hay', () => { const s = ana(); assert.match(pon(s, e(compra({ desde: id('tar'), enviado: 1800 }))).errs[0], /de la que salió/); assert.match(pon(s, e(compra({ pago: 'pesos', enviado: 1800, llegaron: 100 }))).errs[0], /solo hay \$1,000 en pesos/); });
test('Uno igual por revisar: se pregunta, y "es el mismo" lo resuelve', () => { const s = ana(), c = { tipo: 'gasto', monto: 75, cuenta: id('ban'), categoria: 'Comida' }; ok(N.guarda(s, 'A', e(c, { origen: 'captura', texto: 'Fonda' }))); const x = e(c), r = N.normaliza(s, x); assert.match(r.preguntas[0].id, /^en_espera:/); ok(pon(s, x, { en_espera: 'mismo' })); assert.equal(N.enEspera(s).length, 0); assert.equal(bal(s, 'ban'), 39925); });
test('Un cajero o cartera sin movimientos pasa a estimado a la semana, no antes', () => { const s = ana(d(0)), es = () => E.estados(s).find(x => x.acc === id('ban')).estado; pasa(7); assert.equal(es(), 'calculado'); pasa(1); assert.equal(es(), 'estimado'); });
test('La capacidad para invertir descuenta lo dudoso y lo que falta cubrir', () => {
  const s = ana(d(0)); s.recurring.push({ id: 'r', name: 'Renta', kind: 'gasto', cat: 'Otros gastos', amt: 3000, acc: id('ban'), freq: 'monthly', day: C.parseD(C.addDays(H(), 5)).getDate(), active: true, start: H() }); const a = E.dinero(s).capacidad; assert.ok(a.valor > 0); ok(Q.registra(s, 'A', { acc: id('ban'), saldo: 39000 }, si)); const b = E.dinero(s).capacidad; assert.equal(b.margen, 1000); assert.equal(C.r2(a.valor - b.valor), 1000); assert.equal(b.nivel, 'con_reserva');
  const q = ana(d(0)); q.recurring.push({ ...s.recurring[0] }); ok(P.savePlan(q, { kind: 'compromiso', name: 'Viaje', amt: 60000, date: C.addDays(H(), 12), acc: id('ban') })); const c = E.dinero(q).capacidad; assert.equal(c.calculado, 0, 'un compromiso que no alcanza a cubrirse no deja nada para invertir'); assert.equal(historial(q).length, 1);
});
