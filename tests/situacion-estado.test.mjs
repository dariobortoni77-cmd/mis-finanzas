// Bloque 3: estado de actualización. Todo inventado. El reloj se mueve: semanas y meses sin registrar nada.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as P from '../js/capas.js';
import * as I from '../js/situacion/inicio.js';
import * as E from '../js/situacion/estado.js';
import * as Q from '../js/situacion/conciliar.js';
import { cp } from './apoyo/dispositivos.mjs';
const DIA = 864e5; let reloj = Date.now(); mock.timers.enable({ apis: ['Date'], now: reloj });
const pasa = n => mock.timers.setTime(reloj += n * DIA), hoy = () => C.todayStr(), ok = r => { assert.deepEqual(r.errs, []); return r; }, si = { confirmado: true }, id = k => I.idCuenta({ clave: k });
// Leo, ficticio: registra casi a diario durante dos meses
function leo(dias = 60) {
  const s = C.emptyState(); ok(I.aplica(s, 'A', { tipoCambio: 18, cuentas: [{ clave: 'ban', nombre: 'Banco Uno', tipo: 'banco', saldo: 30000 }, { clave: 'efe', nombre: 'Cartera', tipo: 'efectivo', saldo: 500 }, { clave: 'apa', nombre: 'Apartado', tipo: 'apartado', saldo: 20000 }, { clave: 'tar', nombre: 'Tarjeta Uno', tipo: 'tarjeta', saldo: 1000, diaCorte: 10, diaPago: 28 }, { clave: 'cas', nombre: 'Casa Norte', tipo: 'casa', saldo: 700, dolares: { monto: 50, costoMxn: 850 }, posiciones: [{ ticker: 'AAA', titulos: 4, promedio: 100, precio: 110 }] }, { clave: 'neg', nombre: 'Caja del local', tipo: 'banco', propio: 'negocio', saldo: 8000 }] }, si));
  for (let i = 0; i < dias; i++) { pasa(1); if (i % 2 === 0) C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: id('ban'), amt: 100, date: hoy(), desc: 'Fonda' }); } return s;
}
const fila = (s, k) => E.estados(s).find(x => x.id === k), cu = (s, k) => fila(s, 'cuenta:' + id(k));
test('Recién empezado: todo confirmado, con su fecha y su fuente', () => { const s = leo(0), l = E.estados(s).filter(x => x.tipo === 'cuenta'); assert.equal(l.length, 6); for (const x of l) { assert.equal(x.estado, 'confirmado', x.nombre); assert.equal(x.confirmado.fecha, hoy()); assert.equal(x.efectiva, hoy()); assert.ok(x.fuente && x.actualizado.at); assert.deepEqual(x.diferencias, []); } assert.equal(fila(s, `inversion:${id('cas')}:AAA`).estado, 'confirmado'); assert.equal(E.puede(s, 'patrimonio').nivel, 'suficiente'); });
test('Con registros: calculado. Una semana sin nada: estimado. Un mes: desactualizado y sin conclusión', () => {
  const s = leo(20); assert.equal(cu(s, 'ban').estado, 'calculado'); const a = cp(s); pasa(8); let x = cu(s, 'ban'); assert.ok(['estimado', 'desactualizado'].includes(x.estado)); assert.match(x.motivo, /sin/); assert.notEqual(E.puede(s, 'gastar').nivel, 'suficiente'); pasa(30); x = cu(s, 'ban'); assert.equal(x.estado, 'desactualizado'); const g = E.puede(s, 'gastar'), d = E.dinero(s); assert.equal(g.nivel, 'insuficiente'); assert.ok(g.faltan.some(f => f.nombre === 'Banco Uno')); assert.equal(d.disponible.valor, null); assert.equal(d.capacidad.valor, null); assert.ok(d.disponible.calculado > 0, 'la cifra vieja se puede ver, pero no como conclusión'); assert.deepEqual(cp(s), a, 'no inventa movimientos');
  // Volver: basta confirmar. El saldo queda como el del banco y lo perdido queda a la vista
  const l = E.ponerseAlDia(s, { max: 9 }); assert.equal(l.faltan[0].nombre, 'Banco Uno'); assert.ok(l.faltan.every(f => f.porque && f.hacer)); ok(Q.provisional(s, 'A', { acc: id('ban'), saldo: 24000 }, si)); for (const k of ['efe', 'apa']) ok(Q.registra(s, 'A', { acc: id(k), saldo: C.balances(s)[id(k)] }, si)); ok(Q.registra(s, 'A', { acc: id('tar'), saldo: 1000 }, si));
  x = cu(s, 'ban'); assert.equal(x.valor, 24000); assert.equal(x.estado, 'pendiente'); assert.equal(x.diferencias[0].que, 'ajuste'); const p = E.puede(s, 'gastar'); assert.equal(p.nivel, 'con_reserva'); assert.equal(p.margen, 0, 'el saldo ya es el del banco'); assert.equal(E.dinero(s).disponible.valor, 24500 - 1000);
});
test('Cuenta poco usada: confirmada hace tres semanas sigue sirviendo; muy vieja, no', () => { const s = leo(0); pasa(21); assert.equal(cu(s, 'apa').estado, 'calculado'); pasa(100); assert.equal(cu(s, 'apa').estado, 'desactualizado'); });
test('Diferencia conocida: se descuenta. Diferencia desconocida: no hay conclusión', () => {
  const s = leo(0); ok(Q.registra(s, 'A', { acc: id('ban'), saldo: 29500 }, si)); let g = E.puede(s, 'gastar'); assert.equal(g.nivel, 'con_reserva'); assert.equal(g.margen, 500); assert.equal(cu(s, 'ban').diferencias[0].dif, -500);
  s.review.push({ id: 'r', date: hoy(), at: 1, text: 'Tienda', pre: { kind: 'gasto', amt: 80, acc: id('efe'), cat: 'Comida' } }); assert.equal(E.puede(s, 'gastar').margen, 580); s.review[0].pre.amt = null; g = E.puede(s, 'gastar'); assert.equal(g.nivel, 'insuficiente'); assert.ok(fila(s, 'fuente:por_revisar'));
  const q = leo(0); C.addTx(q, { kind: 'gasto', cat: 'Comida', acc: id('efe'), amt: 900, date: hoy() }); assert.equal(cu(q, 'efe').estado, 'pendiente'); assert.equal(E.puede(q, 'gastar').nivel, 'insuficiente');
});
test('Lo del negocio no frena ni suma en lo personal', () => { const s = leo(0); ok(Q.registra(s, 'A', { acc: id('neg'), saldo: 1 }, si)); assert.equal(E.puede(s, 'patrimonio').nivel, 'suficiente'); const d = E.dinero(s); assert.equal(d.banco.total, 50000); assert.equal(d.patrimonio.negocioAparte, 8000); assert.equal(d.patrimonio.valor, 30000 + 500 + 20000 - 1000 + 700 + 440 + 900); });
test('Inversiones: títulos, precio y costo tienen cada uno su estado', () => {
  const s = leo(0), k = `inversion:${id('cas')}:AAA`; pasa(6); let x = fila(s, k); assert.equal(x.partes.titulos, 'calculado'); assert.equal(x.partes.precio, 'desactualizado'); assert.equal(x.estado, 'desactualizado'); assert.equal(E.puede(s, 'patrimonio').nivel, 'insuficiente'); s.prices.AAA = { price: 120, cur: 'MXN', date: hoy() }; s.fx.USD.date = hoy(); assert.notEqual(E.puede(s, 'patrimonio').nivel, 'insuficiente');
  ok(Q.registra(s, 'A', { acc: id('cas'), saldo: 700, dolares: 50, titulos: { AAA: 5 } }, si)); x = fila(s, k); assert.equal(x.estado, 'pendiente'); assert.equal(x.diferencias[0].dif, 1); assert.equal(E.puede(s, 'patrimonio').nivel, 'insuficiente'); assert.equal(E.puede(s, 'rendimiento').nivel, 'insuficiente');
});
test('Cinco cifras distintas: banco, efectivo, reservas, patrimonio y capacidad, comprobadas a mano', () => {
  const s = leo(0), sin = E.dinero(s); assert.equal(sin.capacidad.valor, null); assert.ok(sin.capacidad.faltan.some(f => /vivir/.test(f.porque)), 'sin saber lo que gastas no hay capacidad');
  s.recurring.push({ id: 'r', name: 'Renta', kind: 'gasto', cat: 'Otros gastos', amt: 3040, acc: id('ban'), freq: 'monthly', day: C.parseD(C.addDays(hoy(), 5)).getDate(), active: true, start: hoy() }); ok(P.savePlan(s, { kind: 'emergencia', amt: 12000, acc: id('apa') })); ok(P.savePlan(s, { kind: 'compromiso', name: 'Viaje', amt: 2000, date: C.addDays(hoy(), 20), acc: id('ban') }));
  const d = E.dinero(s); assert.equal(d.banco.total, 50000); assert.equal(d.efectivo.total, 500); assert.equal(d.casaDeBolsa.total, 700); assert.equal(d.casaDeBolsa.dolares, 50); assert.equal(d.reservas.por.emergencia, 12000); assert.ok(d.reservas.por.compromiso >= 3000); const c = d.capacidad; if (c.valor != null) { assert.ok(c.valor <= 30500 - 1000 - 3040 - 2000 + 700, 'nunca más que lo que queda'); assert.equal(c.partes.casa, 700); assert.equal(c.valor, C.r2(c.partes.diario + 700 - c.partes.sinCubrir - c.partes.margen)); } else assert.ok(c.faltan.length); assert.ok(c.calculado < d.patrimonio.valor);
});
test('Sin cuentas no hay conclusiones, y leer nunca cambia nada', () => { const s = C.emptyState(); for (const k of Object.keys(E.PARA)) assert.equal(E.puede(s, k).nivel, 'insuficiente'); const q = leo(5), a = cp(q); E.estados(q); E.dinero(q); E.ponerseAlDia(q); assert.deepEqual(cp(q), a); for (const x of E.estados(q)) { assert.ok(x.estado in E.ESTADOS); assert.ok('fuente' in x && 'efectiva' in x && 'confirmado' in x && 'actualizado' in x && Array.isArray(x.diferencias)); } });
