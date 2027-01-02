// Un solo contrato para todo lo que entra: Apple Pay, atajo, dictado, avisos, comprobantes, frases y formulario. Datos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as I from '../js/situacion/inicio.js';
import * as N from '../js/situacion/entrada.js';
import * as B from '../js/situacion/bandeja.js';
import * as Q from '../js/situacion/conciliar.js';
import * as Cap from '../js/captura.js';
import * as RE from '../js/situacion/recordatorio.js';
import { deshace } from '../js/situacion/cambios.js';
import { Dispositivo, sincroniza, cp } from './apoyo/dispositivos.mjs';
const H = C.todayStr(), d = n => C.addDays(H, -n), si = { confirmado: true }, ok = r => { assert.deepEqual(r.errs, []); return r; }, id = k => I.idCuenta({ clave: k }), U = id('uno'), T = id('tar'), bal = (s, a = U) => C.balances(s, H)[a];
const base = () => { const s = C.emptyState(); ok(I.aplica(s, 'A', { cuentas: [{ clave: 'uno', nombre: 'Banco Uno', tipo: 'banco', saldo: 1000, fecha: d(30), hora: '10:00' }, { clave: 'tar', nombre: 'Tarjeta Azul', tipo: 'tarjeta', saldo: 0, fecha: d(30), hora: '10:00', diaCorte: 5, diaPago: 25 }] }, si)); return s; };
const cap = (x = {}) => JSON.stringify({ v: 1, id: 'x1', origen: 'applepay', fecha: `${d(1)}T14:20:00-06:00`, monto: '$120.00', comercio: 'Café Inventado', tarjeta: 'Tarjeta Azul', ...x }), uno = s => B.pendientes(s)[0];

test('El mismo gasto por seis caminos queda idéntico, salvo de dónde vino', () => {
  const campos = { tipo: 'gasto', monto: 120, moneda: 'MXN', fecha: d(1), hora: '14:20', cuenta: T, categoria: 'Otros gastos', desc: 'Café Inventado' }, sale = [];
  for (const o of ['formulario', 'comprobante', 'captura', 'applepay', 'atajo', 'voz']) { const s = base(), r = ok(N.confirma(s, 'A', { origen: o, ref: 'r', campos, horaDe: 'compra' }, si)), { id, ts, upd, ent, src, origen, sab, ...t } = s.tx.find(t => t.id === r.ids[0]); sale.push(t); assert.equal(bal(s, T), -120); } for (const t of sale) assert.deepEqual(t, sale[0]);
});
test('Lo que llega espera; confirmar lo registra una vez y enseña la cuenta; deshacer regresa todo', () => {
  const s = base(), antes = C.balances(s, H); B.recibe(s, cap()); B.recibe(s, cap()); assert.equal(B.pendientes(s).length, 1); assert.deepEqual(C.balances(s, H), antes); const p = uno(s); assert.equal(p.entrada.estadoPago, 'desconocido'); assert.match(p.avisos.join(), /Apple Pay no informa/); assert.equal(p.entrada.horaDe, 'compra'); assert.deepEqual(p.faltan.map(f => f.campo), []); ok(B.corrige(s, 'A', p.id, { categoria: 'Otros gastos', monto: 125 })); assert.ok(B.confirma(s, 'A', p.id).errs.length, 'sin confirmar no');
  const r = ok(B.confirma(s, 'A', p.id, si)); assert.equal(bal(s, T), -125); assert.equal(B.pendientes(s).length, 0); assert.equal(s.tx.at(-1).src, 'captura'); B.recibe(s, cap()); assert.equal(B.pendientes(s).length, 0, 'volver a entregar no lo repite'); assert.equal(Cap.cuentaDeTarjeta(s, 'tarjeta azul'), T); ok(deshace(s, 'A', r.id)); assert.equal(bal(s, T), 0); assert.equal(B.pendientes(s).length, 1); assert.equal(Cap.cuentaDeTarjeta(s, 'tarjeta azul'), null); assert.ok(!Object.keys(s.learn || {}).length);
});
test('Cancelar no toca saldos y se puede recuperar', () => { const s = base(); B.recibe(s, cap()); const r = ok(B.cancela(s, 'A', uno(s).id)); assert.equal(B.pendientes(s).length, 0); assert.equal(bal(s, T), 0); ok(deshace(s, 'A', r.id)); assert.equal(B.pendientes(s).length, 1); });
test('Confirmada en dos equipos sin conexión, queda una', () => { const s = base(); B.recibe(s, cap()); const A = new Dispositivo('A', s), D = new Dispositivo('B', s), p = uno(s).id, r = { ...si, respuestas: { campos: { categoria: 'Otros gastos' } } }; ok(B.confirma(A.s, 'A', p, r)); ok(B.confirma(D.s, 'B', p, r)); sincroniza(A, D); assert.equal(C.liveTx(A.s).filter(t => t.kind === 'gasto').length, 1); assert.equal(bal(A.s, T), -120); assert.equal(B.pendientes(D.s).length, 0); });
test('Si ya la confirmaste desde la bandeja de siempre, no se registra otra vez', () => { const s = base(), t = { ...JSON.parse(cap()), texto: '' }; B.recibe(s, JSON.stringify(t)); const p = uno(s); assert.deepEqual(Cap.confirma(s, p.id, { cat: 'Otros gastos' }).errs, []); assert.equal(N.normaliza(s, p.entrada).estado, 'ya'); ok(N.confirma(s, 'A', p.entrada, si)); assert.equal(C.liveTx(s).filter(t => t.kind === 'gasto').length, 1); });
test('Apple Pay y el aviso del banco de la misma compra: se pregunta', () => {
  const s = base(); B.recibe(s, cap()); ok(B.confirma(s, 'A', uno(s).id, { ...si, respuestas: { campos: { categoria: 'Otros gastos' } } })); B.recibe(s, cap({ id: 'x2', origen: 'aviso', monto: '', comercio: '', texto: 'Compra aprobada por $120.00 en CAFE INVENTADO con tu Tarjeta Azul' })); const p = uno(s); ok(B.corrige(s, 'A', p.id, { categoria: 'Otros gastos', cuenta: T })); const n = uno(s); assert.deepEqual(n.preguntas.map(q => q.id.split(':')[0]), ['duplicado']); ok(B.confirma(s, 'A', p.id, { ...si, respuestas: { duplicado: 'mismo' } })); assert.equal(bal(s, T), -120);
});
test('Rechazada: se pregunta si se cobró; "no" la cierra y volver a entregarla no la revive', () => {
  const s = base(); B.recibe(s, cap({ id: 'x3', origen: 'aviso', monto: '', comercio: '', texto: 'Tu compra por $120.00 en CAFE INVENTADO fue rechazada' })); const p = uno(s); assert.equal(p.entrada.estadoPago, 'rechazada'); assert.ok(p.preguntas.some(q => q.id === 'cobro')); const r = ok(B.confirma(s, 'A', p.id, { ...si, respuestas: { cobro: 'no' } })); assert.equal(r.estado, 'no_paso'); assert.equal(C.liveTx(s).filter(t => t.kind === 'gasto').length, 0); assert.equal(B.pendientes(s).length, 0); assert.equal(N.normaliza(s, p.entrada).estado, 'ya');
  const e = { origen: 'aviso', ref: 'dv', estadoPago: 'devuelta', campos: { tipo: 'gasto', monto: 50, fecha: d(1), cuenta: T, categoria: 'Otros gastos' } }; ok(N.confirma(s, 'A', e, si)); assert.equal(bal(s, T), 50); assert.ok(N.normaliza(s, { ...e, ref: 'z', estadoPago: 'quizá' }).errs.length); assert.ok(N.normaliza(s, { ...e, ref: 'z', horaDe: 'x' }).errs.length);
});
test('La hora en que lo anotaste no decide contra un saldo del mismo día', () => {
  const s = base(); ok(Q.registra(s, 'A', { acc: U, saldo: 1000, fecha: d(1), hora: '12:00' }, si)); const e = h => ({ origen: h === 'compra' ? 'applepay' : 'atajo', ref: h, horaDe: h, campos: { tipo: 'gasto', monto: 10, fecha: d(1), hora: '14:20', cuenta: U, categoria: 'Otros gastos' } }); assert.equal(N.normaliza(s, e('compra')).estado, 'listo'); const n = N.normaliza(s, e('registro')); assert.deepEqual(n.preguntas.map(q => q.id), ['saldo:' + U]); assert.equal(n.anotado, '14:20'); assert.equal(N.normaliza(s, e('registro'), { campos: { hora: '13:00' } }).estado, 'listo', 'si dices la hora real, basta');
});
test('Sin moneda se dice que se tomó como pesos; en otra moneda se pide cuánto fue', () => { const s = base(); B.recibe(s, cap()); assert.match(uno(s).supuestos.join(), /como pesos/); const z = base(); B.recibe(z, cap({ monto: 'US$12.00' })); const p = uno(z); assert.equal(p.entrada.campos.moneda, 'USD'); assert.equal(p.entrada.campos.monto, 12); assert.ok(p.faltan.some(f => f.campo === 'tc')); ok(B.corrige(z, 'A', p.id, { moneda: 'MXN', monto: 219, categoria: 'Otros gastos' })); ok(B.confirma(z, 'A', p.id, si)); assert.equal(bal(z, T), -219); });

const M = (dia, h) => Date.parse(`${dia}T${h}:00-06:00`), con = at => { const s = base(); for (const t of s.tx) t.ts = at; for (const a of s.accounts) a.corte.at = at; for (const e of s.wealth.journal) e.at = at; s.wealth.journal = []; return s; };
test('Recordatorio: 18:00 de Monterrey, al segundo día sin actividad, una vez por silencio', () => {
  const s = con(M('2026-03-02', '23:30')), t = (dia, h, o = {}) => RE.toca(s, { ahora: M(dia, h), ...o }); assert.equal(t('2026-03-04', '17:59').toca, false); const r = t('2026-03-04', '18:00'); assert.equal(r.toca, true); assert.equal(r.cuando, M('2026-03-04', '18:00')); assert.deepEqual([r.desde, r.hasta], ['2026-03-03', '2026-03-04']); assert.equal(t('2026-03-05', '18:00', { avisado: M('2026-03-04', '18:05') }).toca, false); assert.equal(t('2026-03-05', '10:00').hasta, '2026-03-04', 'el día en curso no se da por terminado'); assert.equal(t('2026-03-06', '18:00', { pref: { activo: false } }).toca, false); assert.equal(t('2026-03-05', '18:00', { pref: { dias: [5] } }).toca, false);
  assert.equal(RE.instante('2026-07-15', 18), Date.parse('2026-07-16T00:00:00Z'), 'sin horario de verano'); assert.equal(RE.toca(C.emptyState()).toca, false);
});
test('Registrar, confirmar o decir "no hubo movimientos" reinicia la cuenta; recibir una captura no', () => {
  const v = () => con(Date.now() - 5 * 864e5), t = s => RE.toca(s, { ahora: Date.now() + 1000, pref: { hora: 0 } }).toca; let s = v(); assert.equal(t(s), true); B.recibe(s, cap()); assert.equal(t(s), true); ok(Q.registra(s, 'A', { acc: U, saldo: 1000 }, si)); assert.equal(t(s), false);
  s = v(); const b = C.balances(s, H), r = ok(RE.sinMovimientos(s, 'A', { desde: d(4), hasta: d(1) }, si)); assert.equal(t(s), false); assert.deepEqual(C.balances(s, H), b); assert.equal(s.accounts[0].reported, undefined, 'no confirma saldos'); ok(N.confirma(s, 'A', { origen: 'formulario', ref: 'q', campos: { tipo: 'gasto', monto: 5, fecha: d(2), cuenta: U, categoria: 'Otros gastos' } }, si)); assert.equal(RE.diasSinMovimientos(s)[0].despues, 1); assert.ok(RE.sinMovimientos(s, 'A', { desde: d(3), hasta: d(1) }, si).errs.length); ok(deshace(s, 'A', r.id)); assert.equal(RE.diasSinMovimientos(s).length, 0); assert.ok(RE.sinMovimientos(s, 'A', { desde: H, hasta: d(1) }, si).errs.length);
});
test('Mismo día con una diferencia abierta: se dice que se toma como parte de lo que faltaba; con hora no se supone', () => {
  const s = base(); ok(Q.registra(s, 'A', { acc: U, saldo: 700, fecha: d(1), fuente: 'x' }, si)); const e = (x = {}) => ({ origen: 'formulario', ref: 'f1', campos: { tipo: 'gasto', monto: 300, cuenta: U, categoria: 'Otros gastos', fecha: d(1), ...x } });
  assert.match(N.normaliza(s, e()).supuestos.join(), /parte de lo que faltaba/); assert.match(N.normaliza(s, e({ monto: 200 })).supuestos.join(), /parte de lo que faltaba/); assert.doesNotMatch(N.normaliza(s, e({ fecha: d(2) })).supuestos.join(), /faltaba/);
});
test('Un atajo puede decir que fue un ingreso o una devolución; un tipo desconocido no entra como gasto', () => {
  const s = base(), pide = t => JSON.stringify({ ...JSON.parse(cap({ id: 't' + t, origen: 'atajo', monto: '5000', comercio: '', tarjeta: '', cuenta: U, categoria: t === 'ingreso' ? 'Sueldo' : '' })), tipo: t });
  B.recibe(s, pide('ingreso')); const p = uno(s); assert.equal(p.entrada.campos.tipo, 'ingreso'); assert.equal(p.entrada.campos.categoria, 'Sueldo'); ok(B.confirma(s, 'A', p.id, si)); assert.equal(bal(s), 6000); B.recibe(s, pide('reembolso')); assert.equal(uno(s).entrada.campos.tipo, 'reembolso');
  const z = base(), r = B.recibe(z, pide('regalo')); assert.equal(B.pendientes(z).length, 0); assert.equal(r.malas.length, 1);
});
test('"No hubo movimientos" espera si hay registros de esos días por confirmar', () => { const s = base(); B.recibe(s, cap()); const r = RE.sinMovimientos(s, 'A', { desde: d(2), hasta: d(0) }, si); assert.match(r.errs.join(), /por confirmar/); assert.equal(RE.diasSinMovimientos(s).length, 0); ok(B.cancela(s, 'A', uno(s).id)); ok(RE.sinMovimientos(s, 'A', { desde: d(2), hasta: d(0) }, si)); });
test('Si una tarjeta llegó con MX$, "$" solo se pregunta; en las demás se toma como pesos', () => {
  const s = base(); B.recibe(s, cap({ monto: 'MX$85.00' })); assert.equal(uno(s).preguntas.filter(q => q.campo === 'moneda').length, 0); B.recibe(s, cap({ id: 'x9', monto: '$12.00' })); const p = B.pendientes(s).find(q => q.id === 'cap-x9'); assert.ok(p.preguntas.some(q => q.campo === 'moneda'));
  const v = ok(B.confirma(s, 'A', p.id, { ...si, respuestas: { campos: { moneda: 'MXN', categoria: 'Otros gastos' } } })); assert.ok(v); const o = base(); B.recibe(o, cap()); assert.ok(!uno(o).preguntas.some(q => q.campo === 'moneda'));
});
test('Un reloj adelantado no calla el recordatorio', () => { const s = con(M('2026-03-02', '12:00')); s.tx.push({ ...s.tx[0], id: 'fut', ts: M('2026-05-01', '12:00') }); assert.equal(RE.toca(s, { ahora: M('2026-03-04', '18:00') }).toca, true); });
// Una compra avisada dos veces (14:08) y otra idéntica y legítima (15:08). La persona contesta la verdad sobre la hora que dice la pregunta
test('Tres avisos iguales: se dice la hora, y la compra legítima no se descarta', () => {
  const H1 = C.addDays(C.todayStr(), -1), hora = { a1: '14:08', a2: '14:08', b: '15:08' }; for (const orden of [['a1', 'b', 'a2'], ['a1', 'a2', 'b'], ['b', 'a1', 'a2'], ['a2', 'b', 'a1']]) for (const primero of [0, 1, 2]) {
    const s = base(); B.recibe(s, orden.map(k => JSON.stringify({ v: 1, id: k, origen: 'applepay', fecha: `${H1}T${hora[k]}:00-06:00`, monto: 'MX$68.00', comercio: 'Café Brújula', tarjeta: 'V' })).join('\n')); for (const p of B.pendientes(s)) ok(B.corrige(s, 'A', p.id, { cuenta: T, categoria: 'Comida' }));
    for (let i = 0; i < 4; i++) { const l = B.pendientes(s), p = l[i ? 0 : primero % l.length]; if (!p) break; const yo = p.entrada.campos.hora, resp = {}; for (let j = 0; j < 6; j++) { const r = B.confirma(s, 'A', p.id, { ...si, respuestas: resp }); if (!r.errs.length) break; for (const q of r.preguntas) { const m = q.texto.match(/a las (\d\d:\d\d)/); assert.ok(m, q.texto); resp[q.id] = m[1] === yo ? 'mismo' : 'otro'; } } }
    assert.deepEqual(C.liveTx(s).filter(t => t.amt === 68).map(t => t.hora).sort(), ['14:08', '15:08'], orden.join()); assert.equal(B.pendientes(s).length, 0);
  }
});
