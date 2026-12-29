// Resumen al abrir, avisos y Calendario. Datos inventados.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as A from '../js/avisos.js'; import * as PS from '../js/paso.js'; import * as R from '../js/rendimientos.js'; import * as Cap from '../js/captura.js'; import * as PF from '../js/preferencias.js'; import { merge } from '../js/sync.js'; import { recommendations } from '../js/insights.js';
import { sana, fijo, hoy, ago } from './apoyo/sana.mjs'; import { reloj } from './apoyo/anio.mjs';
const N = { start: '2026-12-30', created: '2026-12-30' }, ids = r => r.pendientes.map(x => x.id), cap = (id, x = {}) => JSON.stringify({ v: 1, id, origen: 'applepay', fecha: hoy() + 'T10:00:00-06:00', monto: '$85', comercio: 'Cafe Inventado', tarjeta: 'Diario', ...x }) + '\n';
const sobre = (s, cat = 'Restaurantes', pres = 100, amt = 260) => { s.budgets ||= {}; s.budgets[cat] = pres; C.addTx(s, { kind: 'gasto', cat, acc: 'd', amt, date: hoy() }); return s; };

test('Una tarjeta por pagar aparece una vez, aunque dos motores la mencionen', () => {
  const s = sana({ caja: 9000, tarjeta: { cutDay: 5, payDay: 31 } }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 1200, date: '2026-12-02' });
  assert.ok(recommendations(s, hoy(), 99).some(r => r.id === 'tarjeta:k')); assert.ok(PS.paso(s).todas.some(x => x.nivel <= 2)); const l = A.avisos(s).pendientes.filter(x => /Tarjeta/.test(x.titulo)); assert.equal(l.length, 1, JSON.stringify(l.map(x => x.titulo))); assert.equal(l[0].luego, false); assert.equal(A.pospon(s, l[0], 7), null, 'un pago no se puede callar');
});
test('Un fijo vencido aparece una vez y desaparece al pagarlo', () => {
  const s = sana(); fijo(s, 're', 'Renta', 'gasto', 2000, 26, 'Vivienda', 'd', { start: '2026-12-20', created: '2026-12-20' }); const l = A.avisos(s).pendientes.filter(x => /venci|Renta/i.test(x.titulo + x.cuerpo)); assert.equal(l.length, 1, JSON.stringify(ids(A.avisos(s)))); assert.equal(l[0].prio, 3);
  C.addTx(s, { kind: 'gasto', cat: 'Vivienda', acc: 'd', amt: 2000, date: hoy(), desc: 'Renta', recur: 're', due: '2026-12-26' }); assert.equal(A.avisos(s).pendientes.filter(x => /venci/i.test(x.titulo)).length, 0);
});
test('Dejar para después: vuelve en su fecha, o antes si empeora; se puede deshacer y recuperar', () => {
  const s = sobre(sana()), id = 'app:presupuesto:Restaurantes', x = () => A.avisos(s).pendientes.find(q => q.id === id); assert.ok(x()); const u = A.pospon(s, x(), 7); assert.ok(!x()); assert.equal(A.avisos(s).despues.find(q => q.id === id).hasta, C.addDays(hoy(), 7)); u(); assert.ok(x());
  A.pospon(s, x(), 7); C.addTx(s, { kind: 'gasto', cat: 'Restaurantes', acc: 'd', amt: 20, date: hoy() }); assert.ok(!x(), 'un cambio pequeño no lo regresa'); C.addTx(s, { kind: 'gasto', cat: 'Restaurantes', acc: 'd', amt: 200, date: hoy() }); assert.ok(x(), 'creció a más de una vez y media');
  A.pospon(s, x(), 1); assert.ok(!x()); A.recupera(s, A.avisos(s).despues.find(q => q.id === id)); assert.ok(x()); A.pospon(s, x(), 1); reloj('2026-12-30'); assert.ok(x(), 'al día siguiente vuelve'); reloj('2026-12-29');
});
test('Lo pospuesto en "Tu próximo mejor paso" es lo mismo que en los avisos', () => {
  const s = sana({ caja: 9000 }); C.addTx(s, { kind: 'ajuste', sub: 'x', acc: 'a', amt: -31000, date: ago(1) }); const x = A.avisos(s).pendientes.find(q => q.id === 'paso:negativo:a'); assert.ok(x, JSON.stringify(ids(A.avisos(s)))); A.pospon(s, x, 7); assert.ok(!PS.paso(s).todas.some(q => q.id === 'negativo:a')); const d = A.avisos(s).despues.find(q => q.id === 'paso:negativo:a'); assert.ok(d); A.recupera(s, d); assert.ok(PS.paso(s).todas.some(q => q.id === 'negativo:a'));
});
test('Por confirmar: un solo aviso, sin tocar saldos; se va al resolver', () => {
  const s = sana(), b = JSON.stringify(C.balances(s)); Cap.recibe(s, cap('1') + cap('2', { fecha: hoy() + 'T12:00:00-06:00' })); const l = A.avisos(s).pendientes.filter(x => x.id === 'bandeja'); assert.equal(l.length, 1); assert.match(l[0].titulo, /^2 movimientos/); assert.equal(JSON.stringify(C.balances(s)), b); for (const p of Cap.pendientes(s)) Cap.descarta(s, p.id); assert.ok(!ids(A.avisos(s)).includes('bandeja'));
});
test('Menos avisos: respeta la preferencia que ya existe, dice cuántos no muestra y nunca oculta lo importante', () => {
  const s = sobre(sana()); fijo(s, 're', 'Renta', 'gasto', 2000, 26, 'Vivienda', 'd', { start: '2026-12-20', created: '2026-12-20' }); const n = A.avisos(s).pendientes.length; PF.set(s, 'noticeRate', 'minimo'); const r = A.avisos(s); assert.ok(r.pendientes.length && r.pendientes.every(x => x.prio === 3)); assert.equal(r.ocultos, n - r.pendientes.length);
});
test('Nuevo: solo se guarda cuando apareció algo no visto', () => { const s = sobre(sana()); let l = A.avisos(s).pendientes; assert.ok(l.every(x => x.nuevo)); assert.equal(A.vistos(s, l), true); l = A.avisos(s).pendientes; assert.ok(l.every(x => !x.nuevo)); const j = JSON.stringify(s); assert.equal(A.vistos(s, l), false); assert.equal(JSON.stringify(s), j); });
test('Dos dispositivos que posponen avisos distintos conservan los dos, sin marcar conflicto', () => {
  const s = sobre(sobre(sana()), 'Comida', 10, 100), base = JSON.stringify(s), a = JSON.parse(base), b = JSON.parse(base), x = { id: 'app:uno', prio: 1, luego: true, ir: { rec: {} } }, y = { id: 'app:dos', prio: 1, luego: true, ir: { rec: {} } }; A.pospon(a, x, 7); C.stampChanges(JSON.parse(base), a); A.pospon(b, y, 7); C.stampChanges(JSON.parse(base), b);
  for (const m of [merge(a, b), merge(b, a)]) { const q = m.state || m; assert.ok(R.cfg(q, 'aviso:app:uno') && R.cfg(q, 'aviso:app:dos')); assert.ok(!Object.keys(q.wealth.cfg).some(k => k.startsWith('choque:'))); }
});
test('Resumen: próximos pagos con fecha y total; lo cargado a la tarjeta no se suma', () => {
  const s = sana({ caja: 9000, tarjeta: true }); fijo(s, 're', 'Renta', 'gasto', 2000, 2, 'Vivienda', 'd', N); fijo(s, 'tel', 'Celular', 'gasto', 300, 3, 'Suscripciones', 'k', N); fijo(s, 'lej', 'Lejano', 'gasto', 500, 20, 'Vivienda', 'd', N); const r = A.resumen(s); assert.deepEqual(r.proximos.map(p => [p.nombre, p.fecha, p.enTarjeta]), [['Renta', '2027-01-02', false], ['Celular', '2027-01-03', true]]); assert.equal(r.total, 2000); assert.deepEqual(r.ayer, { n: 1, total: 50 });
});
test('Calendario: fechas exactas, sin montos ni nombres por defecto, formato correcto', () => {
  const s = sana({ caja: 9000 }); fijo(s, 're', 'Renta; depa, "norte"\nX', 'gasto', 2345, 31, 'Vivienda', 'd', N); const c = A.calendario(s, { hora: '23:50', sello: new Date('2026-12-29T12:00:00Z') }), ics = c.ics; assert.deepEqual(c.fechas, ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']); assert.equal(c.n, 6);
  assert.ok(!/Renta|2345|2,345/.test(ics)); assert.ok(ics.includes('DTSTART:20270228T235000')); assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(ics)); assert.equal(ics.match(/BEGIN:VEVENT/g).length, ics.match(/END:VEVENT/g).length); assert.equal(new Set(ics.match(/UID:.*/g)).size, 6);
  const n = A.calendario(s, { nombres: true }).ics.replace(/\r\n /g, ''); assert.ok(n.includes('SUMMARY:Pagar: Renta\\; depa\\, "norte" X')); assert.ok(!/2345/.test(n)); assert.ok(A.calendario(s, { hora: '25:00' }).error); assert.equal(A.calendario(sana()).ics, null);
});
test('Calendario: avisa si aparece una fecha nueva o se acaba; pagar no molesta', () => {
  const s = sana({ caja: 9000 }); fijo(s, 're', 'Renta', 'gasto', 2000, 5, 'Vivienda', 'd', N); assert.equal(A.faltaCalendario(s), null, 'si no lo usas, no dice nada'); A.guardaCalendario(s, A.calendario(s)); assert.equal(A.faltaCalendario(s), null);
  reloj('2027-01-05'); C.addTx(s, { kind: 'gasto', cat: 'Vivienda', acc: 'd', amt: 2000, date: hoy(), desc: 'Renta', recur: 're', due: '2027-01-05' }); assert.equal(A.faltaCalendario(s), null); fijo(s, 'ag', 'Agua', 'gasto', 200, 9, 'Vivienda', 'd', N); assert.equal(A.faltaCalendario(s), 'cambio'); assert.ok(ids(A.avisos(s)).includes('calendario')); A.quitaCalendario(s); assert.equal(A.faltaCalendario(s), null);
  const z = sana(); fijo(z, 're', 'Renta', 'gasto', 2000, 5, 'Vivienda', 'd', N); A.guardaCalendario(z, A.calendario(z)); reloj('2027-06-20'); assert.equal(A.faltaCalendario(z), 'vence'); reloj('2026-12-29');
});
test('Avisos del banco: solo monto, comercio y resultado; códigos, promociones y abonos no entran', () => {
  const s = sana(), a = (id, texto, x = {}) => cap(id, { origen: 'aviso', monto: undefined, comercio: undefined, texto, ...x });
  const r = Cap.recibe(s, a('1', 'Compraste $85.00 en Cafe Inventado con tu tarjeta 4321. Te quedan $9,876.50') + a('2', 'Tu código de seguridad es 556677 para una compra de $90') + a('3', 'Te prestamos $5,000 en minutos') + a('4', 'Recibimos tu pago de $700') + a('5', 'Persona Inventada te envió $300') + a('6', 'Tu compra de $60.00 en Tienda Falsa fue rechazada') + a('7', 'Compra por US$12.00 en Tienda Ajena'));
  assert.equal(r.nuevas.length, 3); assert.equal(r.ajenas, 4); assert.deepEqual(r.malas, []); const j = JSON.stringify(s.review); assert.ok(!/4321|9,?876|556677|Persona|5,000|Te quedan/.test(j), j); const l = Cap.pendientes(s); assert.deepEqual(l.map(p => [p.tx.amt ?? null, p.tx.merch, p.estado, p.cur]), [[85, 'Cafe Inventado', 'ok', 'MXN'], [60, 'Tienda Falsa', 'rechazada', 'MXN'], [null, 'Tienda Ajena', 'ok', 'USD']]);
  assert.deepEqual(Cap.lee('{"origen":"aviso","texto":"código 123456"').malas, ['Un renglón a medias.'], 'tampoco se repite en un mensaje de error');
});
test('Al azar: no falla, no repite avisos y lo importante siempre se ve', () => {
  let z = 7; const q = n => (z = z * 16807 % 2147483647) % n; for (let i = 0; i < 150; i++) { const s = sana({ caja: q(9000), ahorro: q(20000), tarjeta: q(2) ? { cutDay: 1 + q(31), payDay: 1 + q(31) } : false }); for (let k = 0; k < q(5); k++) fijo(s, 'f' + k, 'Fijo ' + k, 'gasto', 50 + q(3000), 1 + q(31), 'Vivienda', q(3) && s.accounts.length > 2 ? 'k' : 'd', { start: ago(q(20)), created: ago(20), freq: ['monthly', 'biweekly'][q(2)] }); if (s.accounts[2]) C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 100 + q(4000), date: ago(q(45)) }); if (q(2)) sobre(s);
    const r = A.resumen(s), l = ids(r); assert.equal(new Set(l).size, l.length); for (const x of r.paso.todas.filter(x => x.nivel <= 3)) assert.ok(l.includes('paso:' + x.id)); for (const x of r.pendientes) if (x.luego) A.pospon(s, x, 7); assert.ok(A.avisos(s).pendientes.every(x => !x.luego), JSON.stringify(ids(A.avisos(s)))); const c = A.calendario(s); assert.equal(new Set(c.fechas).size, c.fechas.length); }
});
