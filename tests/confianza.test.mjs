// Confianza de datos. Datos inventados.
import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as R from '../js/rendimientos.js'; import * as K from '../js/confianza.js'; import { merge } from '../js/sync.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('✓', name); }, H = C.todayStr(), D = k => C.addDays(H, -k);
const base = () => { const s = C.emptyState(); s.setupDone = true; s.accounts = [{ id: 'd', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'c', name: 'Cajita', type: 'ahorro', block: 'patrimonio', rate: 10, verified: D(3), tax: 'exento' }, { id: 't', name: 'Tarjeta', type: 'credito', block: 'cotidiano' }, { id: 'b', name: 'Casa', type: 'inversion', block: 'patrimonio' }];
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 20000, date: D(90) }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'c', amt: 100000, date: D(90) }); return s; };
const f = (s, id) => K.facts(s).find(x => x.id === id), st = (s, id) => f(s, id)?.state;

t('saldo: calculado, verificado, contradictorio, desactualizado y desconocido', () => {
  const s = base(), d = s.accounts[0]; assert.equal(st(s, 'saldo:d'), 'calculado'); assert.equal(st(s, 'saldo:t'), 'desconocido');
  d.reported = { amt: 20000, date: D(5) }; assert.equal(st(s, 'saldo:d'), 'verificado');
  C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 500, date: D(1) }); assert.equal(st(s, 'saldo:d'), 'verificado'); assert.equal(f(s, 'saldo:d').value, 19500); // lo posterior no lo contradice
  const x = C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 300, date: D(10) }); assert.equal(st(s, 'saldo:d'), 'contradictorio'); assert.equal(f(s, 'saldo:d').dif, 300);
  C.deleteTx(s, x.id); d.reported.date = D(60); assert.equal(st(s, 'saldo:d'), 'desactualizado'); d.reported.date = C.addDays(H, 2); assert.equal(st(s, 'saldo:d'), 'contradictorio');
  delete d.reported; C.addTx(s, { kind: 'gasto', cat: 'Viajes', acc: 'd', amt: 90000, date: D(1) }); assert.equal(st(s, 'saldo:d'), 'contradictorio');
});
t('tasas: fecha, requisito, promoción vencida, variable y dos cifras distintas', () => {
  const s = base(), c = s.accounts[1]; assert.equal(st(s, 'tasa:c'), 'verificado'); c.verified = D(40); assert.equal(st(s, 'tasa:c'), 'desactualizado'); c.verified = D(1);
  c.req = 'gastar 3,000 al mes'; assert.equal(st(s, 'tasa:c'), 'pendiente'); delete c.req; c.promoEnd = D(1); assert.equal(st(s, 'tasa:c'), 'desconocido'); delete c.promoEnd; c.rate = null; assert.equal(st(s, 'tasa:c'), 'desconocido'); c.rate = 10;
  R.wealth(s).products.push({ id: 'p', name: 'cajita', kind: 'ahorro', rate: 7, verified: D(2), at: 1, upd: 1 }); assert.equal(st(s, 'tasa:c'), 'contradictorio');
});
t('inversiones: precio faltante, viejo, imposible, división de títulos y costo desconocido', () => {
  const s = base(); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 50000, date: D(90) }); C.addTx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: 10, amt: 10000, date: D(4) });
  assert.equal(st(s, 'precio:AAA'), 'desconocido'); s.prices.AAA = { price: 1010, cur: 'MXN', date: D(1) }; assert.equal(st(s, 'precio:AAA'), 'verificado'); s.prices.AAA.date = D(8); assert.equal(st(s, 'precio:AAA'), 'desactualizado');
  s.prices.AAA = { price: 100, cur: 'MXN', date: D(1) }; assert.equal(st(s, 'precio:AAA'), 'contradictorio'); s.prices.AAA.price = 0; assert.equal(st(s, 'precio:AAA'), 'contradictorio');
  C.addTx(s, { kind: 'posicion', acc: 'b', ticker: 'BBB', qty: 2, cur: 'USD', valIni: 100, amt: 0, date: D(20) }); assert.equal(st(s, 'costo:BBB'), 'desconocido'); assert.equal(st(s, 'dolar'), 'desconocido'); s.fx.USD = { rate: 180, date: H }; assert.equal(st(s, 'dolar'), 'contradictorio'); s.fx.USD.rate = 18; assert.equal(st(s, 'dolar'), 'verificado');
});
t('puerta: bloquea lo faltante o contradictorio y avisa de lo débil', () => {
  const s = base(); s.accounts[0].reported = { amt: 20000, date: H }; assert.equal(K.gate(s, ['saldo:d', 'tasa:c']).level, 'firme');
  assert.equal(K.gate(s, ['saldo:d', 'inflacion']).level, 'bloqueada'); assert.equal(K.gate(s, ['saldo:d', { id: 'inflacion', critical: false }]).level, 'reserva'); assert.equal(K.gate(s, ['tasa:no-existe']).level, 'bloqueada');
  s.accounts[1].verified = D(40); assert.equal(K.gate(s, ['tasa:c']).level, 'reserva'); s.accounts[1].verified = D(100); const g = K.gate(s, ['tasa:c']); assert.equal(g.level, 'bloqueada'); assert.deepEqual(g.fix, { type: 'tasa', acc: 'c', product: null });
  assert.equal(K.derived([f(s, 'saldo:d')]), 'calculado'); assert.equal(K.worst([]), 'desconocido'); assert.equal(K.gate(s, []).level, 'firme');
});
t('revisión semanal: corta, por dinero en juego, y se puede dejar para después', () => {
  const s = base(); for (let i = 0; i < 12; i++) { s.accounts.push({ id: 'x' + i, name: 'Cuenta ' + i, type: 'debito', block: 'cotidiano' }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'x' + i, amt: 100 + i, date: D(9) }); }
  const w = K.weekly(s); assert.ok(w.items.length <= 5 && w.secs <= 180 && w.left > 0); assert.ok(w.items.some(i => i.id === 'saldo:c') && w.items.every(i => i.ask && i.fix));
  K.skip(s, 'saldo:c'); assert.ok(!K.weekly(s).items.some(i => i.id === 'saldo:c')); assert.ok(K.weekly(s, { asOf: C.addDays(H, 8) }).items.some(i => i.id === 'saldo:c'));
});
t('confirmar solo cambia la fecha, se deshace y no confirma lo contradictorio', () => {
  const s = base(), was = JSON.stringify(s); K.facts(s); K.gate(s, ['saldo:d']); K.weekly(s); K.diagnosis(s); assert.equal(JSON.stringify(s), was); // leer no escribe
  const b = JSON.stringify(C.balances(s)), u = K.confirm(s, 'saldo:d'); assert.equal(st(s, 'saldo:d'), 'verificado'); assert.equal(JSON.stringify(C.balances(s)), b); u(); assert.equal(st(s, 'saldo:d'), 'calculado');
  s.accounts[0].reported = { amt: 1, date: H }; assert.equal(K.confirm(s, 'saldo:d'), null); assert.equal(K.confirm(s, 'inflacion'), null);
  s.settings.infl = { pct: 4, date: D(70) }; assert.equal(st(s, 'inflacion'), 'desactualizado'); K.confirm(s, 'inflacion'); assert.equal(st(s, 'inflacion'), 'verificado'); assert.equal(R.inflation(s), 4);
});
t('dos dispositivos: la confirmación llega al otro y no se pierde', () => { const a = base(), b = JSON.parse(JSON.stringify(a)); K.confirm(a, 'saldo:d'); K.confirm(b, 'tasa:c'); a.savedAt = 1; b.savedAt = 2; const m = merge(a, b), m2 = merge(b, a); for (const x of [m, m2]) { assert.equal(st(x, 'saldo:d'), 'verificado'); assert.equal(f(x, 'tasa:c').checked, H); } });
t('por revisar y estados de cuenta con huecos', () => {
  const s = base(); assert.equal(st(s, 'movs:d'), 'pendiente'); R.setCfg(s, 'estado:d:' + D(40), { from: D(69), to: D(40), dif: 0 }); R.setCfg(s, 'estado:d:' + D(5), { from: D(39), to: D(5), dif: 0 }); assert.equal(st(s, 'movs:d'), 'verificado');
  R.setCfg(s, 'estado:d:' + D(5), { from: D(30), to: D(5), dif: 0 }); assert.equal(st(s, 'movs:d'), 'pendiente'); s.review.push({ id: 'r', pre: { acc: 'd', amt: 500 } }); assert.match(f(s, 'movs:d').why, /1 por revisar/);
});
t('nunca revienta con estados raros', () => { let z = 3; const q = k => (z = (z * 48271) % 2147483647) % k; for (let i = 0; i < 400; i++) { const s = base(); for (const a of s.accounts) { if (q(2)) a.verified = [null, D(q(200)), 'x', C.addDays(H, 3)][q(4)]; if (q(3) === 0) a.reported = { amt: q(1000), date: D(q(100)) }; if (q(4) === 0) a.rate = [null, 0, -1, 15][q(4)]; } if (q(2)) delete s.wealth; if (q(3) === 0) s.fx = {}; if (q(3) === 0) s.settings.infl = { pct: q(30) }; const l = K.facts(s); for (const x of l) assert.ok(K.STATES[x.state], JSON.stringify(x)); assert.equal(new Set(l.map(x => x.id)).size, l.length); K.weekly(s); K.diagnosis(s); } });
console.log(`\n${n} pruebas de confianza pasaron`);
