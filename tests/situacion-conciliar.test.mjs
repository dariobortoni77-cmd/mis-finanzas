// Bloque 2: conciliación. Todo inventado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as T from '../js/tarjetas.js';
import * as K from '../js/confianza.js';
import * as X from '../js/cierre-datos.js';
import * as Q from '../js/situacion/conciliar.js';
import { historial, deshace } from '../js/situacion/cambios.js';
import { alinea } from '../js/situacion/cortes.js';
import { Dispositivo, sincroniza, azar, cp } from './apoyo/dispositivos.mjs';
const H = C.todayStr(), d = n => C.addDays(H, -n), ok = r => { assert.deepEqual(r.errs, []); return r; }, si = { confirmado: true };
function base() {
  const s = C.emptyState(); s.setupDone = true; s.accounts.push({ id: 'a', name: 'Banco Uno', type: 'debito', block: 'cotidiano' }, { id: 'b', name: 'Banco Dos', type: 'debito', block: 'cotidiano' }, { id: 'h', name: 'Ahorro', type: 'ahorro', block: 'ahorro', rate: 10, rateDate: d(300) }, { id: 't', name: 'Tarjeta Uno', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 }, { id: 'i', name: 'Casa Norte', type: 'inversion', block: 'patrimonio' });
  for (const [acc, amt] of [['a', 10000], ['b', 2000], ['h', 36500], ['t', -1000], ['i', 5000]]) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: d(90) }); return s;
}
const g = (s, amt, date, x = {}) => C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'a', amt, date, desc: 'Fonda', ...x }), bal = (s, a = 'a', f = null) => C.balances(s, f)[a], cats = (r, que = 'efectivo') => r.filas.find(f => f.que === que).causas.filter(c => c.exacto).map(c => c.cat), de = (s, saldo, x = {}) => Q.compara(s, { acc: 'a', saldo, fecha: H, ...x });

test('Comparar solo lee y no crea nada', () => { const s = base(); g(s, 100, d(1)); const a = cp(s), r = de(s, 9000); assert.equal(r.filas[0].dif, -900); assert.equal(r.filas[0].estado, 'sin_explicar'); assert.deepEqual(cp(s), a); });
test('Distingue: cargo que no se aplica, duplicado, dedo, al revés y otra cuenta', () => {
  let s = base(); g(s, 350, d(1)); assert.deepEqual(cats(de(s, 10000)), ['cargo_pendiente']);
  s = base(); g(s, 350, d(20)); assert.deepEqual(cats(de(s, 10000)), ['error']);
  s = base(); g(s, 80, d(9)); g(s, 80, d(9)); const r = de(s, 9920); assert.deepEqual([...new Set(cats(r))], ['duplicado']); assert.ok(r.filas[0].causas.every(c => c.hacer === 'quitar'));
  s = base(); g(s, 540, d(9)); assert.deepEqual(cats(de(s, 9550)), ['error']); s = base(); g(s, 200, d(9)); assert.deepEqual(cats(de(s, 10200)), ['error']); s = base(); g(s, 77, d(9), { acc: 'b' }); assert.deepEqual(cats(de(s, 9923)), ['error']);
});
test('Distingue: pendientes por confirmar, fijos vencidos, comisiones e intereses', () => {
  let s = base(); s.review.push({ id: 'r1', date: d(2), at: 1, text: 'Cine', pre: { kind: 'gasto', amt: 120, acc: 'a', cat: 'Comida' } }); assert.deepEqual(cats(de(s, 9880)), ['faltante']);
  s = base(); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', tag: 'comision', acc: 'a', amt: 58, date: d(31), desc: 'Manejo' }); assert.ok(cats(de(s, 9884)).includes('comision'));
  s = base(); T.saveCard(s, { name: 'Tarjeta Uno', acc: 't', kind: 'credito', reward: 'ninguna', fee: 1000, feePer: 'anual', feeIva: false, verified: d(2), feeAt: d(2) }); assert.ok(cats(Q.compara(s, { acc: 't', saldo: 2160 })).includes('comision'));
  s = base(); ok(X.confirmaSaldo(s, 'h', 36500, { asOf: d(30) })); const r = Q.compara(s, { acc: 'h', saldo: 36799 }), c = r.filas[0].causas.find(c => c.cat === 'interes'); assert.ok(c); assert.equal(c.exacto, false, 'una estimación no es exacta');
});
test('Distingue: transferencias propias y pagos de tarjeta, aunque estén como gasto', () => {
  let s = base(); g(s, 600, d(3), { acc: 'b', desc: 'SPEI' }); assert.ok(cats(de(s, 10600)).includes('transferencia')); assert.ok(cats(Q.compara(s, { acc: 't', saldo: 400 })).includes('pago_tarjeta'));
  s = base(); ok(Q.registra(s, 'A', { acc: 'b', saldo: 1500, fecha: d(1) }, si)); assert.ok(cats(de(s, 10500)).includes('transferencia'));
});
test('Fecha y hora de corte: lo posterior no cuenta y lo que no tiene hora se pregunta', () => {
  const s = base(); g(s, 100, d(2), { hora: '09:00' }); g(s, 40, d(2), { hora: '19:00' }); g(s, 25, d(2)); const r = de(s, 9900, { fecha: d(2), hora: '12:00' }); assert.equal(r.filas[0].esperado, 9875); assert.equal(r.filas[0].dif, 25); assert.ok(cats(r).includes('corte')); assert.ok(cuadra(s, 9875));
  function cuadra(s, n) { const q = ok(Q.registra(s, 'A', { acc: 'a', saldo: n, fecha: d(2), hora: '12:00' }, si)); assert.equal(q.cuadra, true); return K.facts(s).find(f => f.id === 'saldo:a').state === 'verificado' && s.accounts[0].reported.visto.saldo === n; }
  const q = base(); g(q, 70, d(0), { desc: 'Tienda' }); assert.ok(cats(de(q, 9930, { fecha: d(1) })).includes('corte'));
});
test('Dos causas que suman justo la diferencia se proponen juntas; si hay varias, no se elige', () => {
  const s = base(); g(s, 130, d(1), { desc: 'Uno' }); g(s, 270, d(2), { desc: 'Dos' }); s.tx.at(-1).hora = undefined; s.review.push({ id: 'r1', date: d(2), at: 1, text: 'A', pre: { kind: 'gasto', amt: 31, acc: 'a', cat: 'Comida' } }, { id: 'r2', date: d(2), at: 2, text: 'B', pre: { kind: 'gasto', amt: 59, acc: 'a', cat: 'Comida' } }, { id: 'r3', date: d(2), at: 3, text: 'C', pre: { kind: 'gasto', amt: 7, acc: 'a', cat: 'Comida' } });
  const r = de(s, 9600 - 90); assert.equal(r.filas[0].combinaciones.length, 1); assert.deepEqual(r.filas[0].combinaciones[0].map(c => c.pendiente).sort(), ['r1', 'r2']); const z = base(); g(z, 50, d(1)); g(z, 50, d(2), { desc: 'Otra' }); assert.equal(de(z, 9950).filas[0].estado, 'varias_causas');
});
test('Casa de bolsa: títulos, dólares, conversión, compra que falta y dividendo', () => {
  const s = base(); s.fx.USD = { rate: 18, date: H }; C.addTx(s, { kind: 'posicion', ticker: 'USD', cur: 'USD', qty: 100, costUSD: 100, valIniUSD: 100, valIni: 1800, acc: 'i', amt: 0, date: d(90) }); C.addTx(s, { kind: 'posicion', ticker: 'AAA', cur: 'USD', qty: 5, costUSD: 50, valIniUSD: 60, valIni: 1000, acc: 'i', amt: 0, date: d(90) });
  const c = x => Q.compara(s, { acc: 'i', ...x }); assert.ok(c({ saldo: 5000, dolares: 100, titulos: { aaa: 5 }, completo: true }).cuadra);
  const r = c({ saldo: 3200, dolares: 200, titulos: { AAA: 5 } }); assert.deepEqual(cats(r), ['conversion']); assert.deepEqual(cats(r, 'dolares'), ['conversion']); assert.equal(r.filas[0].causas[0].borrador.usd, 100); assert.deepEqual(C.validateTx(s, r.filas[0].causas[0].borrador), []);
  assert.ok(!cats(c({ saldo: 1000, dolares: 200 })).includes('conversion'), 'a 40 pesos por dólar no es una conversión');
  const f = c({ dolares: 60, titulos: { AAA: 7 } }).filas.find(f => f.que === 'AAA'); assert.equal(f.dif, 2); assert.match(f.causas[0].texto, /compra de 2 AAA: el efectivo cambió -40 USD/); assert.equal(c({ completo: true, titulos: {} }).filas.find(f => f.que === 'AAA').dif, -5);
  C.addTx(s, { kind: 'dividendo', ticker: 'AAA', cur: 'USD', usd: 3, acc: 'i', amt: 0, date: d(60) }); assert.equal(c({ dolares: 106.1 }).filas[0].causas[0].cat, 'dividendo');
  const n = s.tx.length, p = Q.provisional(s, 'A', { acc: 'i', titulos: { AAA: 9 } }, si); assert.match(p.errs[0], /no se ajustan/); assert.equal(s.tx.length, n); ok(Q.registra(s, 'A', { acc: 'i', saldo: 5000, dolares: 103, titulos: { AAA: 9 } }, si)); assert.deepEqual(Q.abiertas(s).map(x => [x.que, x.dif]), [['AAA', 4]]);
});
test('El ajuste provisional no es ingreso ni gasto y queda pendiente', () => {
  const s = base(); g(s, 100, d(40)); const m = C.rangeStats(s, d(60), H), r = ok(Q.provisional(s, 'A', { acc: 'a', saldo: 9600, fecha: d(5) }, si)); assert.equal(bal(s), 9600); const n = C.rangeStats(s, d(60), H); assert.equal(n.expense, m.expense); assert.equal(n.income, m.income); assert.equal(K.facts(s).find(f => f.id === 'saldo:a').state, 'pendiente'); assert.equal(Q.ajustes(s)[0].resta, -300); assert.ok(Q.provisional(s, 'A', { acc: 'a', saldo: 9600, fecha: d(5) }, si).errs.length); assert.ok(r.id); assert.ok(Q.provisional(s, 'A', { acc: 'a', saldo: 1 }).errs.length);
});
const conAjuste = (dif = -300) => { const s = base(); const r = ok(Q.provisional(s, 'A', { acc: 'a', saldo: 10000 + dif, fecha: d(5) }, si)); return [s, r.ajuste]; }, mov = (amt, x = {}) => ({ kind: 'gasto', cat: 'Comida', acc: 'a', amt, date: d(7), desc: 'Real', ...x });
test('Sustituirlo, entero o en partes, no mueve el saldo ni cuenta doble', () => {
  const [s, p] = conAjuste(); ok(Q.sustituye(s, 'A', p, mov(300), si)); assert.equal(bal(s), 9700); assert.equal(C.rangeStats(s, d(60), H).expense, 300); assert.equal(Q.ajustes(s).length, 0); assert.ok(s.tx.find(t => t.id === p).del); assert.equal(K.facts(s).find(f => f.id === 'saldo:a').state, 'verificado');
  const [q, k] = conAjuste(); ok(Q.sustituye(q, 'A', k, [mov(100), mov(50, { desc: 'Otro' })], si)); assert.equal(bal(q), 9700); assert.equal(Q.ajustes(q)[0].resta, -150); ok(Q.sustituye(q, 'A', k, { kind: 'transfer', sub: 'general', acc: 'a', to: 'b', amt: 150, date: d(5) }, si)); assert.equal(bal(q), 9700); assert.equal(bal(q, 'b'), 2150); assert.equal(Q.ajustes(q).length, 0); assert.equal(K.facts(q).find(f => f.id === 'saldo:a').state, 'verificado', 'del mismo día tampoco da falsa alarma');
  // Borrar el real con la app de siempre regresa el ajuste: la cuenta sigue cuadrando con el banco
  C.deleteTx(q, C.liveTx(q).find(t => t.desc === 'Otro').id); alinea(q); assert.equal(bal(q), 9700); assert.equal(Q.ajustes(q)[0].resta, -50);
});
test('No deja explicar con algo posterior, de otra cuenta, repetido o de más', () => {
  const [s, p] = conAjuste(), a = cp(s), no = (m, re, o = {}) => { const r = Q.sustituye(s, 'A', p, m, { ...si, ...o }); assert.match(r.errs.join(), re); assert.deepEqual(cp(s), a); }; no(mov(300, { date: d(4) }), /posterior/); no(mov(300, { acc: 'b' }), /no mueve/); no(mov(400), /de más|sobran/); no(mov(300, { cat: undefined }), /categoría/); no([], /Falta/); assert.ok(Q.sustituye(s, 'A', p, mov(300)).errs.length);
  g(s, 300, d(7), { desc: 'Ya' }); const r = Q.sustituye(s, 'A', p, mov(300), si); assert.match(r.errs[0], /lígalo/); ok(Q.sustituye(s, 'A', p, mov(300), { ...si, otro: true }));
});
test('Si lo registraste aparte, se sugiere ligarlo y deja de contar doble', () => {
  const [s, p] = conAjuste(), t = g(s, 300, d(6)); g(s, 999, d(6)); g(s, 20, d(1)); alinea(s); assert.equal(bal(s), 9700 - 300 - 999 - 20); const l = Q.sugiere(s); assert.equal(l.length, 2); assert.equal(l[0].tx, t.id); assert.ok(l[0].exacto); assert.ok(l[1].deMas); assert.equal(l[1].queda, 699); ok(Q.noEra(s, 'A', p, l[1].tx, si)); assert.equal(Q.sugiere(s).length, 1, 'no se vuelve a preguntar'); ok(Q.vincula(s, 'A', p, t.id, si)); assert.equal(bal(s), 9700 - 999 - 20); assert.match(Q.vincula(s, 'A', p, t.id, si).errs[0], /ya/);
});
test('Quitar un duplicado o corregir un monto explica el ajuste sin mover el saldo', () => {
  const s = base(); g(s, 80, d(9)); const t = g(s, 80, d(9)), p = ok(Q.provisional(s, 'A', { acc: 'a', saldo: 9920, fecha: d(5) }, si)).ajuste; assert.ok(Q.quita(s, 'A', t.id, si).errs.length, 'pide motivo'); const r = ok(Q.quita(s, 'A', t.id, { ...si, motivo: 'Estaba dos veces', ajuste: p })); assert.equal(bal(s), 9920); assert.equal(Q.ajustes(s).length, 0); ok(deshace(s, 'A', r.id)); assert.equal(bal(s), 9920); assert.equal(Q.ajustes(s)[0].resta, 80); assert.equal(C.liveTx(s).filter(x => x.amt === 80 && x.kind === 'gasto').length, 2);
  const q = base(), u = g(q, 540, d(9)), k = ok(Q.provisional(q, 'A', { acc: 'a', saldo: 9550, fecha: d(5) }, si)).ajuste; ok(Q.corrige(q, 'A', u.id, { amt: 450 }, { ...si, motivo: 'Dedo', ajuste: k })); assert.equal(bal(q), 9550); assert.equal(Q.ajustes(q).length, 0); assert.ok(Q.corrige(q, 'A', k, { amt: 1 }, { ...si, motivo: 'x' }).errs.length);
});
test('Deshacer: cada paso, en orden, con explicación', () => {
  const [s, p] = conAjuste(), e1 = historial(s, 'provisional')[0], r = ok(Q.sustituye(s, 'A', p, mov(300), si)); assert.match(deshace(s, 'A', e1.id).errs[0], /Deshaz primero/); ok(deshace(s, 'A', r.id)); assert.equal(Q.ajustes(s)[0].resta, -300); assert.equal(bal(s), 9700); ok(deshace(s, 'A', e1.id)); assert.equal(bal(s), 10000); assert.equal(Q.ajustes(s).length, 0); assert.equal(s.accounts[0].reported, undefined); assert.deepEqual(historial(s).map(e => e.accion), ['provisional', 'sustituye', 'deshacer', 'deshacer']); assert.ok(historial(s).every(e => e.porque)); assert.ok(Q.deCuenta(s, 'a').length >= 2);
});
test('Dos dispositivos sin internet: lo mismo queda una vez; lo distinto se ve, no se esconde', () => {
  const par = () => { const [s, p] = conAjuste(); return [new Dispositivo('A', s), new Dispositivo('B', s), p]; };
  let [A, B, p] = par(); ok(Q.sustituye(A.s, 'A', p, mov(300), si)); ok(Q.sustituye(B.s, 'B', p, mov(300), si)); sincroniza(A, B); assert.equal(bal(A.s), 9700); assert.equal(C.rangeStats(A.s, d(60), H).expense, 300);
  [A, B, p] = par(); ok(Q.sustituye(A.s, 'A', p, mov(100), si)); ok(Q.sustituye(B.s, 'B', p, mov(120), si)); sincroniza(A, B); assert.equal(bal(A.s), 9700); assert.equal(Q.ajustes(A.s)[0].resta, -80);
  [A, B, p] = par(); ok(Q.sustituye(A.s, 'A', p, mov(300), si)); ok(Q.sustituye(B.s, 'B', p, mov(300, { date: d(8) }), si)); sincroniza(A, B); assert.equal(bal(A.s), 9700); assert.ok(Q.ajustes(A.s)[0].excedido); assert.equal(Q.ajustes(A.s)[0].resta, 300);
  // Los dos hacen el mismo ajuste
  const s = base(); A = new Dispositivo('A', s); B = new Dispositivo('B', s); for (const D of [A, B]) ok(Q.provisional(D.s, D.dev, { acc: 'a', saldo: 9700, fecha: d(5) }, si)); sincroniza(A, B); assert.equal(bal(A.s), 9700); assert.equal(Q.ajustes(A.s).length, 1);
  // Uno ajusta y el otro ya tenía el gasto sin sincronizar: se ve la diferencia y se sugiere ligarlo
  const z = base(); A = new Dispositivo('A', z); B = new Dispositivo('B', z); ok(Q.provisional(A.s, 'A', { acc: 'a', saldo: 9700, fecha: d(5) }, si)); g(B.s, 300, d(6)); sincroniza(A, B); assert.equal(Q.abiertas(A.s)[0].dif, 300); const l = Q.sugiere(A.s); assert.equal(l.length, 1); ok(Q.vincula(A.s, 'A', l[0].ajuste, l[0].tx, si)); assert.equal(Q.abiertas(A.s).length, 0);
});
test('Al azar: lo confirmado más lo posterior es siempre el saldo, con partes, borrados, deshacer y dos dispositivos', () => {
  for (let n = 1; n <= 40; n++) {
    const r = azar(n * 7), s = base(); for (let i = 0; i < 5; i++) g(s, C.r2(r() * 300 + 1), d(10 + Math.floor(r() * 40))); const real = C.r2(8000 + r() * 1500), p = ok(Q.provisional(s, 'A', { acc: 'a', saldo: real, fecha: d(5) }, si)).ajuste, A = new Dispositivo('A', s), B = new Dispositivo('B', s), hechas = []; let c = Math.round(real * 100);
    for (let i = 0; i < 12; i++) { const D = r() < .5 ? A : B, x = r(); if (x < .45) { const o = Q.sustituye(D.s, D.dev, p, mov(C.r2(r() * 200 + 1), { date: d(5 + Math.floor(r() * 30)), ...(r() < .3 ? { kind: 'ingreso', cat: 'Otros ingresos' } : {}) }), { ...si, deMas: true }); if (!o.errs.length) hechas.push([D, o.id]); } else if (x < .6) { const v = C.r2(r() * 90 + 1); g(D.s, v, d(Math.floor(r() * 5))); c -= Math.round(v * 100); } else if (x < .75 && hechas.length) { const [E, id] = hechas.pop(); deshace(E.s, E.dev, id); } else if (x < .85) { const t = C.liveTx(D.s).filter(t => t['sust:a']).at(-1); if (t) { C.deleteTx(D.s, t.id); alinea(D.s); } } else sincroniza(A, B); }
    sincroniza(A, B); assert.equal(Math.round(bal(A.s) * 100), c, 'semilla ' + n); const z = Q.ajustes(A.s, { todos: true })[0], suma = C.liveTx(A.s).filter(t => t['sust:a'] === p).reduce((a, t) => a + Math.round(t.amt * 100) * (t.kind === 'gasto' ? -1 : 1), 0); assert.equal(Math.round(z.resta * 100), Math.round(z.faltaba * 100) - suma);
  }
});
