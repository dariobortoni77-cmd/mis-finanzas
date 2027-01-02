// Bloque 1: situación inicial. Todo inventado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as I from '../js/situacion/inicio.js';
import { historial, deshace, explica, opera } from '../js/situacion/cambios.js';
import { alinea, saldoAl, idInicial } from '../js/situacion/cortes.js';
import { verify } from '../js/diario.js';
import { Dispositivo, sincroniza, azar, cp } from './apoyo/dispositivos.mjs';
const H = C.todayStr(), d = n => C.addDays(H, -n), ok = r => { assert.deepEqual(r.errs, []); return r; };
// Julia, ficticia: banco, efectivo, cajita, tarjeta con meses, préstamo, casa de bolsa en las dos monedas y un negocio
const plan = () => ({ fecha: d(3), tipoCambio: 18, cuentas: [
  { clave: 'ban', nombre: 'Banco Uno', tipo: 'banco', fecha: d(5), hora: '09:30', saldo: 12500.5, fuente: 'Captura' },
  { clave: 'efe', nombre: 'Cartera', tipo: 'efectivo', fecha: d(2), saldo: 800 },
  { clave: 'caj', nombre: 'Cajita', tipo: 'apartado', fecha: d(4), hora: '20:00', saldo: 30000, capital: 29000, tasa: 8 },
  { clave: 'tar', nombre: 'Tarjeta Uno', tipo: 'tarjeta', fecha: d(3), saldo: 9000, diaCorte: 10, diaPago: 28, meses: [{ nombre: 'Bicicleta', mensualidad: 500, faltan: 6 }] },
  { clave: 'pre', nombre: 'Préstamo', tipo: 'prestamo', saldo: 20000, diaCorte: 5, diaPago: 20, restan: 10, pago: 2300 },
  { clave: 'cas', nombre: 'Casa Norte', tipo: 'casa', fecha: d(2), hora: '15:00', saldo: 150.25, dolares: { monto: 400 }, posiciones: [
    { ticker: 'aaa', titulos: 10, promedio: 100, comisiones: 25, comisionesIncluidas: false, precio: 120 },
    { ticker: 'BBB', titulos: 4, moneda: 'USD', promedio: 50, tcCompra: 17, precio: 60 },
    { ticker: 'CCC', titulos: 2, moneda: 'USD', promedio: 30, precio: 35 },
    { ticker: 'DDD', titulos: 5, precio: 20 } ] },
  { clave: 'neg', nombre: 'Caja del local', tipo: 'banco', propio: 'negocio', saldo: 5000 } ],
  recurrentes: [{ clave: 'sueldo', nombre: 'Sueldo', tipo: 'ingreso', monto: 9000, cuenta: 'ban', frecuencia: 'biweekly', categoria: 'Sueldo' }, { clave: 'renta', nombre: 'Renta', tipo: 'gasto', monto: 4000, cuenta: 'ban', dia: 1 }],
  compromisos: [{ clave: 'seguro', nombre: 'Seguro anual', monto: 3000, fecha: C.addDays(H, 40), cuenta: 'ban' }] });
const id = k => I.idCuenta({ clave: k }), nuevo = (p = plan()) => { const s = C.emptyState(); ok(I.aplica(s, 'A', p, { confirmado: true })); return s; };

test('Usuario nuevo: cada cuenta queda exactamente como la confirmó, con su corte', () => {
  const s = nuevo(), b = C.balances(s); assert.equal(b[id('ban')], 12500.5); assert.equal(b[id('efe')], 800); assert.equal(b[id('caj')], 30000); assert.equal(b[id('tar')], -9000); assert.equal(b[id('pre')], -20000); assert.equal(b[id('cas')], 150.25);
  const a = s.accounts.find(a => a.id === id('ban')); assert.equal(a.corte.hora, '09:30'); assert.equal(a.corte.fuente, 'Captura'); assert.equal(C.liveTx(s).find(t => t.id === idInicial(a.id)).date, d(5)); assert.ok(s.setupDone); assert.ok(verify(s).ok);
  // A mano: títulos en pesos 10*120 + 5*20; en dólares (4*60 + 2*35 + 400)*18; efectivo 150.25
  const casa = 1200 + 100 + (240 + 70 + 400) * 18 + 150.25, neto = 12500.5 + 800 + 30000 + casa - 9000 - 20000; assert.equal(C.blockTotals(s).neto, neto); assert.equal(C.blockTotals(s).negocio, 5000);
});
test('Nada de lo inicial es ingreso, gasto, compra ni ganancia inventada', () => {
  const s = nuevo(), m = C.rangeStats(s, d(400), H); assert.equal(m.income, 0); assert.equal(m.expense, 0); assert.ok(C.liveTx(s).every(t => ['ajuste', 'posicion'].includes(t.kind)));
  const h = C.holdings(s), p = k => Object.values(h).find(x => x.ticker === k); assert.equal(p('AAA').cost, 1025); assert.equal(p('AAA').unrealized, 175); assert.equal(p('AAA').realized, 0);
  assert.equal(p('BBB').cost, 3400); assert.equal(p('BBB').usd.cost, 200); assert.equal(p('BBB').unrealized, 240 * 18 - 3400);
  assert.ok(p('CCC').costPending); assert.equal(p('CCC').unrealized, null); assert.equal(p('CCC').usd.pnl, 10); assert.ok(p('DDD').costPending); assert.equal(p('DDD').unrealized, null); assert.equal(C.patrimony(s).histUnknown, true);
});
test('Capital y rendimientos de la cajita se separan; sin saberlo, se dice', () => {
  const s = nuevo(), l = C.liveTx(s).filter(t => t.acc === id('caj')).map(t => [t.sub, t.amt]).sort(); assert.deepEqual(l, [['inicial', 29000], ['inicial_rend', 1000]]);
  const p = plan(); delete p.cuentas[2].capital; p.cuentas[2].bloque = 'patrimonio'; const q = nuevo(p); assert.ok(q.accounts.find(a => a.id === id('caj')).capUnknown); assert.ok(I.revisa(q).cuentas.find(c => c.acc === id('caj')).faltan.some(f => /aportaste/.test(f)));
});
test('Préstamo: se reserva el pago completo, sin contar los intereses futuros como deuda', () => {
  const s = nuevo({ fecha: H, cuentas: [plan().cuentas[4]] }), c = C.cardStatus(s, id('pre')); assert.equal(c.debt, 20000); assert.equal(c.msiNext, 2000); assert.equal(c.msiLater, 18000);
  const r = s.recurring[0]; assert.equal(r.amt, 300); assert.equal(C.occurrences(r, H, C.addDays(H, 900)).length, 10, 'los intereses terminan con el préstamo'); assert.ok(r.estimado); assert.equal(C.occurrences({ ...r, end: undefined }, H, C.addDays(H, 900)).length > 10, true);
});
test('Lo que falta no se inventa: queda pendiente y visible', () => {
  const s = C.emptyState(), p = { cuentas: [{ clave: 'x', nombre: 'Banco Dos', tipo: 'banco' }, { clave: 'y', nombre: 'Casa Sur', tipo: 'casa', fecha: d(1), posiciones: [{ ticker: 'EEE', titulos: 3 }, { ticker: 'FFF', precio: 10 }, { ticker: 'GGG', titulos: 1, moneda: 'USD', promedio: 9 }] }] };
  const r = ok(I.aplica(s, 'A', p, { confirmado: true })); assert.equal(C.liveTx(s).length, 0); const f = I.revisa(s).cuentas; assert.ok(f[0].faltan.some(x => /saldo inicial/.test(x))); for (const k of ['EEE', 'FFF', 'GGG', 'efectivo']) assert.ok(f[1].faltan.some(x => x.includes(k)), k);
  const foto = I.fotografia(s); assert.equal(foto.completa, false); assert.ok(foto.faltan.length >= 5); assert.ok(r.filas.every(x => x.estado === 'incompleta'));
  // Completarla después no crea otra cuenta
  ok(I.aplica(s, 'A', { cuentas: [{ clave: 'x', nombre: 'Banco Dos', tipo: 'banco', fecha: d(1), saldo: 70 }] }, { confirmado: true })); assert.equal(s.accounts.length, 2); assert.equal(C.balances(s)[id('x')], 70); assert.ok(!s.accounts[0].porConfirmar && !s.accounts[0].needsBal);
});
test('Completar después una casa de bolsa: entra solo lo que faltaba', () => {
  const s = C.emptyState(), c = { clave: 'y', nombre: 'Casa Sur', tipo: 'casa', fecha: d(3), posiciones: [{ ticker: 'AAA', titulos: 2, promedio: 10 }, { ticker: 'EEE', titulos: 3 }] }; ok(I.aplica(s, 'A', { cuentas: [c] }, { confirmado: true })); const y = id('y');
  ok(I.aplica(s, 'A', { cuentas: [{ ...c, fecha: d(1), saldo: 90, posiciones: [{ ticker: 'AAA', titulos: 9, promedio: 10 }, { ticker: 'EEE', titulos: 3, promedio: 7 }] }] }, { confirmado: true })); const h = C.holdings(s); assert.equal(h.AAA.qty, 2); assert.equal(h.EEE.cost, 21); assert.equal(C.balances(s)[y], 90); assert.ok(!s.accounts[0].porConfirmar);
});
test('Lo ambiguo se pregunta: comisiones, costo que no coincide y cuentas con el mismo nombre', () => {
  const s = C.emptyState(), c = { clave: 'k', nombre: 'Casa', tipo: 'casa', saldo: 0, posiciones: [{ ticker: 'AAA', titulos: 10, promedio: 10, comisiones: 5 }, { ticker: 'BBB', titulos: 10, promedio: 10, costo: 120 }] }, v = I.prepara(s, { cuentas: [c] });
  assert.equal(v.preguntas.length, 2); assert.equal(v.listo, false); assert.ok(I.aplica(s, 'A', { cuentas: [c] }, { confirmado: true }).errs.length); assert.equal(s.accounts.length, 0);
  ok(I.aplica(s, 'A', { cuentas: [c] }, { confirmado: true, respuestas: { [v.preguntas[0].id]: 'no', [v.preguntas[1].id]: 'total' } })); const h = C.holdings(s); assert.equal(h.AAA.cost, 105); assert.equal(h.BBB.cost, 120);
  const w = I.prepara(s, { cuentas: [{ clave: 'otra', nombre: 'casa ', tipo: 'casa', saldo: 5 }] }); assert.match(w.preguntas[0].texto, /misma cuenta/);
});
test('Errores: no se guarda nada a medias', () => {
  const malos = [{ cuentas: [plan().cuentas[0], { clave: 'z', nombre: '', tipo: 'banco' }] }, { cuentas: [{ ...plan().cuentas[0], fecha: '2026-02-31' }] }, { cuentas: [{ ...plan().cuentas[0], fecha: C.addDays(H, 1) }] }, { cuentas: [{ ...plan().cuentas[0], hora: '25:00' }] }, { cuentas: [{ ...plan().cuentas[2], capital: 40000 }] }, { cuentas: [{ ...plan().cuentas[3], saldo: 100 }] }, { cuentas: [{ ...plan().cuentas[0], moneda: 'USD' }] }, { cuentas: [plan().cuentas[0], plan().cuentas[0]] }, { cuentas: [{ ...plan().cuentas[5], posiciones: [{ ticker: 'A', titulos: 1, promedio: 1 }, { ticker: 'a', titulos: 1, promedio: 1 }] }] }, { ...plan(), tipoCambio: -1 }, { cuentas: [plan().cuentas[0]], recurrentes: [{ clave: 'a', nombre: 'Anual', tipo: 'gasto', monto: 5, cuenta: 'ban', frecuencia: 'yearly', dia: 1 }] }];
  for (const p of malos) { const s = C.emptyState(), a = cp(s), r = I.aplica(s, 'A', p, { confirmado: true }); assert.ok(r.errs.length, JSON.stringify(p).slice(0, 200)); assert.deepEqual(cp(s), a); }
  const s = C.emptyState(); assert.ok(I.aplica(s, 'A', plan()).errs.length, 'sin confirmar no guarda');
});
test('La vista previa no cambia nada y coincide con lo que se guarda', () => { const s = C.emptyState(), a = cp(s), v = I.prepara(s, plan()); assert.deepEqual(cp(s), a); assert.ok(v.listo); ok(I.aplica(s, 'A', plan(), { confirmado: true })); assert.deepEqual(v.foto.personal, I.fotografia(s).personal); });
test('Repetirlo, en el mismo dispositivo o en otro, no duplica', () => {
  const s = nuevo(), a = cp(s), r = ok(I.aplica(s, 'A', plan(), { confirmado: true })); assert.equal(r.id, null); assert.deepEqual(cp(s.tx), a.tx); assert.deepEqual(cp(s.accounts), a.accounts);
  const A = new Dispositivo('A', C.emptyState()), B = new Dispositivo('B', C.emptyState()); ok(I.aplica(A.s, 'A', plan(), { confirmado: true })); ok(I.aplica(B.s, 'B', plan(), { confirmado: true })); sincroniza(A, B);
  assert.equal(A.s.accounts.length, 7); assert.equal(C.liveTx(A.s).length, C.liveTx(s).length); assert.equal(C.blockTotals(A.s).neto, C.blockTotals(s).neto); assert.equal(A.s.recurring.length, 3); assert.equal(A.s.wealth.plans.length, 1);
});
test('Cortes independientes: una transferencia entre dos cortes no se cuenta doble', () => {
  const s = C.emptyState(); ok(I.aplica(s, 'A', { cuentas: [{ clave: 'a', nombre: 'Uno', tipo: 'banco', fecha: d(10), saldo: 1000 }, { clave: 'b', nombre: 'Dos', tipo: 'banco', fecha: d(6), saldo: 500 }] }, { confirmado: true }));
  // El día 8 pasó 300 de A a B: A todavía no lo sabía; B ya lo traía
  ok(opera(s, 'A', { accion: 'x', porque: 'x' }, q => { C.addTx(q, { kind: 'transfer', sub: 'general', acc: id('a'), to: id('b'), amt: 300, date: d(8) }); })); const b = C.balances(s); assert.equal(b[id('a')], 700); assert.equal(b[id('b')], 500); assert.equal(C.blockTotals(s).neto, 1200);
});
test('Mismo día: la hora decide; sin hora no se adivina', () => {
  const s = C.emptyState(); ok(I.aplica(s, 'A', { cuentas: [{ clave: 'a', nombre: 'Uno', tipo: 'banco', fecha: d(4), hora: '12:00', saldo: 1000 }] }, { confirmado: true })); const a = id('a'), mete = x => { C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: a, amt: 100, date: d(4), ...x }); alinea(s); return C.balances(s)[a]; };
  assert.equal(mete({ hora: '11:00' }), 1000); assert.equal(mete({ hora: '13:00' }), 900); assert.equal(mete({}), 800); assert.equal(saldoAl(s, a, d(4), '12:00').dudas.length, 1); assert.equal(mete({ enCorte: { [a]: true } }), 800); assert.equal(mete({ date: d(5), enCorte: { [a]: false } }), 700);
  assert.equal(saldoAl(s, a, d(4), '12:00').saldo, 800, 'al corte no cuenta lo de las 13:00');
});
test('Al azar: el saldo final siempre es lo confirmado más lo posterior, en cualquier orden y con dos dispositivos', () => {
  for (let n = 1; n <= 40; n++) {
    const r = azar(n), ks = ['a', 'b', 'c'], base = Object.fromEntries(ks.map(k => [k, { dia: 5 + Math.floor(r() * 20), hora: '12:00', amt: C.r2(1000 + r() * 9000) }])), s0 = C.emptyState();
    ok(I.aplica(s0, 'A', { cuentas: ks.map(k => ({ clave: k, nombre: 'Cuenta ' + k, tipo: k === 'c' ? 'tarjeta' : 'banco', fecha: d(base[k].dia), hora: base[k].hora, saldo: k === 'c' ? -base[k].amt : base[k].amt })) }, { confirmado: true })); const A = new Dispositivo('A', s0), B = new Dispositivo('B', s0), esperado = Object.fromEntries(ks.map(k => [k, Math.round(base[k].amt * 100)]));
    for (let i = 0; i < 14; i++) {
      const D = r() < .5 ? A : B, k = ks[Math.floor(r() * 3)], o = ks[(ks.indexOf(k) + 1) % 3], dia = Math.floor(r() * 30), hora = r() < .5 ? '08:00' : '18:00', amt = C.r2(r() * 500 + 1), tipo = Math.floor(r() * 3), t = [{ kind: 'gasto', cat: 'Comida' }, { kind: 'ingreso', cat: 'Sueldo' }, { kind: 'transfer', sub: 'general', to: id(o) }][tipo];
      const despues = q => dia < base[q].dia || dia === base[q].dia && hora === '18:00'; C.addTx(D.s, { ...t, acc: id(k), amt, date: d(dia), hora }); alinea(D.s); const c = Math.round(amt * 100), borra = r() < .2;
      if (borra) { C.deleteTx(D.s, D.s.tx.filter(x => !x.auto && x.kind !== 'ajuste').at(-1).id); alinea(D.s); continue; } if (despues(k)) esperado[k] += tipo === 1 ? c : -c; if (tipo === 2 && despues(o)) esperado[o] += c; if (r() < .25) sincroniza(A, B);
    }
    sincroniza(A, B); const b = C.balances(A.s); for (const k of ks) assert.equal(Math.round(b[id(k)] * 100), esperado[k], `semilla ${n} cuenta ${k}`); assert.deepEqual(alinea(A.s).cambios, []);
  }
});
test('Si corriges el saldo inicial a mano, Norte lo respeta y lo avisa', () => {
  const s = nuevo(), a = id('efe'); C.updateTx(s, idInicial(a), { amt: 900 }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: a, amt: 50, date: d(9) }); const r = alinea(s); assert.equal(r.respetados.length, 1); assert.equal(C.balances(s)[a], 850);
});
test('Usuario que ya usa Norte: recupera lo suyo, compara y no vuelve a crear', () => {
  const s = C.emptyState(); s.setupDone = true; s.accounts.push({ id: 'v', name: 'Banco Viejo', type: 'debito', block: 'cotidiano' }, { id: 'w', name: 'Casa Vieja', type: 'inversion', block: 'patrimonio' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'v', amt: 5000, date: d(50) }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'v', amt: 400, date: d(20) }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'v', amt: 70, date: d(60) }); C.addTx(s, { kind: 'posicion', ticker: 'AAA', qty: 2, valIni: 50, acc: 'w', date: d(50), amt: 0 }); const tx = cp(s.tx), v = I.revisa(s);
  assert.equal(v.modo, 'existente'); assert.equal(v.cuentas[0].antes.length, 1); assert.match(v.cuentas[0].faltan[0], /dos veces/); assert.ok(v.cuentas[1].faltan.some(f => /costó AAA/.test(f)));
  const p = { cuentas: [{ cuenta: 'v', fecha: H, saldo: 4500 }, { cuenta: 'w', fecha: H, saldo: 0, posiciones: [{ ticker: 'AAA', titulos: 2, precio: 30 }] }] }, r = ok(I.aplica(s, 'A', p, { confirmado: true })); assert.deepEqual(cp(s.tx), tx); assert.equal(r.diferencias.length, 1); assert.equal(r.diferencias[0].dif, -30); assert.ok(r.avisos.some(x => /no se agregan otra vez/.test(x)));
});
test('Fotografía: se congela, dice lo que falta y una corrección no la reescribe', () => {
  const s = nuevo(); assert.ok(I.congela(s, 'A', { confirmado: true, asOf: d(4) }).errs.length, 'no antes del último corte'); ok(I.congela(s, 'A', { confirmado: true })); const f = I.inicial(s); assert.equal(f.efectiva, d(2)); assert.equal(f.desde, d(5)); assert.ok(f.faltan.length); const neto = f.personal.neto;
  C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: id('ban'), amt: 999, date: H }); assert.equal(I.inicial(s).personal.neto, neto); assert.ok(I.congela(s, 'A', { confirmado: true }).errs.length); ok(I.congela(s, 'A', { confirmado: true, motivo: 'Faltaba una cuenta' })); const g = I.inicial(s); assert.equal(g.personal.neto, neto); assert.equal(g.versiones, 2); assert.equal(g.ultima.personal.neto, neto - 999);
});
test('Deshacer deja todo como estaba, aunque se cierre la app; con movimientos posteriores no borra', () => {
  const s = nuevo(), e = historial(s)[0]; assert.ok(explica(s, e.id).detalle.length > 10); const q = cp(s); ok(deshace(q, 'A', e.id)); assert.equal(C.liveTx(q).length, 0); assert.equal(C.blockTotals(q).neto, 0); assert.ok(q.accounts.every(a => a.del)); assert.deepEqual(alinea(q).cambios, []); assert.ok(deshace(q, 'A', e.id).errs.length); assert.ok(verify(q).ok);
  C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: id('ban'), amt: 1, date: H }); const a = cp(s); assert.match(deshace(s, 'A', e.id).errs[0], /posteriores/); assert.deepEqual(cp(s), a);
});
test('Corregir el corte mueve el saldo inicial y queda en el historial', () => { const s = nuevo(), a = id('ban'); ok(I.corrigeCorte(s, 'A', a, { base: 13000 }, 'Leí mal')); assert.equal(C.balances(s)[a], 13000); const e = historial(s, 'corrige_corte')[0]; assert.equal(e.porque, 'Leí mal'); ok(deshace(s, 'A', e.id)); assert.equal(C.balances(s)[a], 12500.5); });
test('Restaurar una copia y volver a alinear conserva lo confirmado en la copia', () => { const s = nuevo(), copia = cp(s); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: id('ban'), amt: 10, date: d(30) }); alinea(s); assert.equal(C.balances(s)[id('ban')], 12500.5); alinea(copia); assert.equal(C.balances(copia)[id('ban')], 12500.5); assert.equal(C.liveTx(copia).length, C.liveTx(nuevo()).length); });
