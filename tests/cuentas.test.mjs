// Cuentas y ahorro (N1). Casos hechos a mano con datos ficticios. Ejecutar: node tests/cuentas.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as A from '../js/cuentas.js';
import * as T from '../js/tarjetas.js';
import { merge, mergeWealth, keepHistory } from '../js/sync.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const TODAY = C.todayStr(), ago = n => C.addDays(TODAY, -n), HZ = 365;
// Interés compuesto diario sin impuestos: comprobación independiente del cálculo de la app
const comp = (v, r) => v * (Math.pow(1 + r / 100 / 365, 365) - 1);
const sav = (id, x) => ({ id, name: id, inst: 'Banco ' + id, type: 'ahorro', block: 'patrimonio', calc: 'diario', tax: 'exento', guarantee: 'ipab', verified: TODAY, rateDate: ago(200), ...x });
function state(accs, { udi = 8 } = {}) {
  const s = C.emptyState(); s.setupDone = true; s.created = ago(200);
  for (const [a, amt] of accs) { s.accounts.push(a); if (amt) s.tx.push({ id: 'i' + a.id, kind: 'ajuste', sub: 'inicial', acc: a.id, amt, date: ago(200), ts: s.tx.length + 1 }); }
  if (udi) R.setCfg(s, 'udi', udi); return s;
}
const prod = (s, x) => { const r = O.saveProduct(s, { inst: 'Banco ' + x.name, kind: 'ahorro', tax: 'exento', guarantee: 'ipab', verified: TODAY, ...x }); assert.deepEqual(r.errs, []); return r.product.id; };
const pool = (s, b = 'patrimonio') => A.review(s).pools.find(p => p.block === b);

test('No cambies nada: tu cuenta ya es la que más deja', () => {
  const s = state([[sav('Uno', { rate: 10 }), 50000]]); prod(s, { name: 'Dos', rate: 8 });
  const p = pool(s); assert.equal(p.verdict, 'conservar'); assert.equal(p.moves.length, 0); near(p.pick.gain, comp(50000, 10));
});
test('Mover todo a un lugar: la diferencia coincide con el interés compuesto', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); prod(s, { name: 'Dos', rate: 9 });
  const p = pool(s); assert.equal(p.verdict, 'mover'); near(p.pick.yearly, comp(50000, 9) - comp(50000, 4)); assert.equal(p.moves[0].amount, 50000);
});
test('Tu mínimo para cambiar es mensual: debajo no se recomienda', () => {
  const s = state([[sav('Uno', { rate: 4 }), 12000]]); prod(s, { name: 'Dos', rate: 5 }); // ≈ $125 al año
  R.setCfg(s, 'minGain', 20); let p = pool(s); assert.equal(p.verdict, 'conservar'); assert.ok(/menos de los \$20/.test(p.reasons[0]));
  R.setCfg(s, 'minGain', 5); assert.equal(pool(s).verdict, 'mover');
});
test('Combinar: llena el tope de la mejor y deja el resto donde está', () => {
  const s = state([[sav('Uno', { rate: 6 }), 100000]]); prod(s, { name: 'Promo', rate: 15, limit: 25000, rateOver: 3 });
  const p = pool(s); assert.equal(p.verdict, 'combinar'); assert.deepEqual(p.pick.rows.map(r => [r.o.name, r.amount]).sort(), [['Promo', 25000], ['Uno', 75000]]);
  const i = 0.03 / 365; near(p.pick.gain, 25000 * 0.15 / 365 * ((1 + i) ** 365 - 1) / i + comp(75000, 6)); // sobre el tope, los intereses ganan 3% y no 15%
});
test('Quita lugares que aportan menos que tu mínimo', () => {
  const s = state([[sav('Uno', { rate: 4 }), 100000]]); prod(s, { name: 'Dos', rate: 9 }); prod(s, { name: 'Chica', rate: 10, limit: 3000, rateOver: 0 }); // $30 al año más
  R.setCfg(s, 'minGain', 10); const p = pool(s); assert.equal(p.verdict, 'mover'); assert.deepEqual(p.pick.rows.map(r => r.o.name), ['Dos']);
  R.setCfg(s, 'minGain', 0); assert.equal(pool(s).pick.rows.length, 2);
});
test('Protección: nunca propone dejar dinero arriba del monto asegurado', () => {
  const s = state([[sav('Uno', { rate: 5 }), 500000]]); // SOFIPO: 25,000 UDIS × 8 = $200,000
  A.saveInst(s, { name: 'Casa Popular', type: 'sofipo', category: 1, asOf: TODAY }); prod(s, { name: 'Popular', inst: 'Casa Popular', rate: 12, guarantee: 'prosofipo' });
  const p = pool(s); near(p.pick.rows.find(r => r.o.name === 'Popular').amount, 200000); assert.ok(p.conds.some(c => /menor protección/.test(c))); assert.equal(p.pick.risks.length, 0);
});
test('Protección: suma lo que ya tienes en la misma institución, en cualquier bloque', () => {
  const s = state([[sav('Uno', { rate: 5 }), 300000], [sav('Pop', { inst: 'Casa Popular', block: 'ahorro', guarantee: 'prosofipo', rate: 5 }), 150000]]);
  A.saveInst(s, { name: 'casa popular', type: 'sofipo', category: 1, asOf: TODAY }); prod(s, { name: 'Popular', inst: 'Casa Popular', rate: 12, guarantee: 'prosofipo' });
  near(pool(s).pick.rows.find(r => r.o.name === 'Popular').amount, 50000);
});
test('Riesgo: lo que excede el seguro se propone mover aunque se gane menos, y dice cuánto cuesta', () => {
  const s = state([[sav('Pop', { inst: 'Casa Popular', guarantee: 'prosofipo', rate: 10 }), 260000]]); prod(s, { name: 'Banco Dos', rate: 6 }); A.saveInst(s, { name: 'Casa Popular', category: 1, asOf: TODAY });
  const p = pool(s); assert.equal(p.verdict, 'proteger'); near(p.moves[0].amount, 60000); assert.ok(p.reasons.some(r => /\$60,000 quedan arriba/.test(r))); assert.ok(p.reasons.some(r => /te costaría/.test(r))); assert.ok(p.pick.yearly < 0);
});
test('Institución en categoría 2: no recibe dinero nuevo y se avisa si ya tienes ahí', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); A.saveInst(s, { name: 'Casa Riesgo', category: 2, asOf: TODAY }); prod(s, { name: 'Alta', inst: 'Casa Riesgo', rate: 15, guarantee: 'prosofipo' });
  let p = pool(s); assert.equal(p.verdict, 'conservar'); assert.ok(/categoría 2/.test(p.skipped[0].why));
  const q = state([[sav('Mía', { inst: 'Casa Riesgo', rate: 12, guarantee: 'prosofipo' }), 50000]]); A.saveInst(q, { name: 'Casa Riesgo', category: 3, asOf: TODAY });
  p = pool(q); assert.equal(p.verdict, 'conservar'); assert.ok(p.reasons.some(r => /alternativa que baje ese riesgo/.test(r)));
  prod(q, { name: 'Segura', rate: 7 }); assert.equal(pool(q).verdict, 'proteger');
});
test('SOFIPO sin dato de capitalización: primero confírmalo', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); prod(s, { name: 'Pop', inst: 'Casa Popular', rate: 12, guarantee: 'prosofipo' });
  const p = pool(s); assert.equal(p.verdict, 'confirmar'); assert.equal(p.change, 'mover'); assert.ok(p.confirm.some(c => /CNBV/.test(c)));
});
test('Liquidez: sin fondo de emergencia definido no propone plazos; con él, solo el sobrante', () => {
  const s = state([[sav('Uno', { rate: 4 }), 100000]]); prod(s, { name: 'Plazo', kind: 'gobierno', guarantee: 'gobierno', rate: 10, termDays: 28 });
  let p = pool(s); assert.equal(p.verdict, 'conservar'); assert.ok(p.notes.some(n => /fondo de emergencia/.test(n)));
  s.wealth.plans.push({ id: 'e', kind: 'emergencia', acc: 'Uno', amt: 40000, name: 'Fondo', at: 1, upd: 1 }); p = pool(s); near(p.liquid, 40000);
  assert.deepEqual(p.pick.rows.map(r => [r.o.name, r.amount]).sort(), [['Plazo', 60000], ['Uno', 40000]]); assert.ok(p.conds.some(c => /28 días a plazo/.test(c)));
});
test('Un fondo que puede bajar tampoco toca lo que necesitas disponible', () => {
  const s = state([[sav('Uno', { rate: 4 }), 100000]]); prod(s, { name: 'Fondo', kind: 'fondo', guarantee: 'gobierno', rate: 10 });
  assert.equal(pool(s).verdict, 'conservar'); R.setCfg(s, 'liquidKeep', 30000); near(pool(s).pick.rows.find(r => r.o.name === 'Fondo').amount, 70000);
});
test('Límite por institución que aprobaste: se respeta al repartir', () => {
  const s = state([[sav('Uno', { rate: 4 }), 100000]]); prod(s, { name: 'Dos', rate: 9 }); prod(s, { name: 'Tres', rate: 8 });
  s.wealth.limits.push({ id: 'l', at: Date.now() - 1000, upd: 1, date: TODAY, values: { maxInst: 50 }, answers: {} });
  const p = pool(s); near(p.pick.rows.find(r => r.o.name === 'Dos').amount, 50000); near(p.pick.rows.find(r => r.o.name === 'Tres').amount, 50000);
});
test('Falta información: tasa desconocida, promoción sin tasa posterior y excedente sin tasa', () => {
  const v = x => { const s = state([[sav('Uno', x), 50000]]); prod(s, { name: 'Dos', rate: 9 }); return pool(s); };
  assert.equal(v({ rate: null }).verdict, 'falta_informacion'); assert.ok(/después del/.test(v({ rate: 5, promoEnd: C.addDays(TODAY, 30) }).reasons[0])); assert.ok(/arriba de \$20,000/.test(v({ rate: 5, limit: 20000 }).reasons[0]));
  assert.ok(/terminó su promoción/.test(v({ rate: 5, promoEnd: ago(3) }).reasons[0])); const p = v({ rate: 15, promoEnd: ago(3), rateAfter: 3 }); assert.equal(p.verdict, 'mover'); near(p.now.gain, comp(50000, 3));
});
test('Datos viejos: pide confirmar. Sin protección indicada: no se propone y se dice', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); prod(s, { name: 'Dos', rate: 9, verified: ago(31), url: 'https://ejemplo.mx/tasas' });
  const p = pool(s); assert.equal(p.verdict, 'confirmar'); assert.ok(p.confirm.some(c => /hace 31 días/.test(c))); s.wealth.products[0].guarantee = null; const q = pool(s); assert.equal(q.verdict, 'conservar'); assert.ok(q.reasons.some(c => /qué protección/.test(c)));
});
test('Requisito sin confirmar: no se propone y se explica', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); prod(s, { name: 'Dos', rate: 9, req: 'Portar nómina' }); const p = pool(s); assert.equal(p.verdict, 'conservar'); assert.ok(/Portar nómina/.test(p.skipped[0].why));
});
test('Requisito mensual cumplido el mes pasado: no cuenta como incumplido al empezar el mes', () => {
  const s = state([[sav('Uno', { rate: 10, req: 'Una compra al mes', rateNoReq: 1, reqMonth: C.prevMonth(C.monthOf(TODAY)) }), 50000]]); prod(s, { name: 'Dos', rate: 8 });
  assert.equal(pool(s).verdict, 'conservar'); s.accounts[0].reqMonth = ''; assert.equal(pool(s).verdict, 'mover');
});
test('Débito: solo lo que no usaste en 90 días y no tiene destino', () => {
  const s = state([[{ id: 'deb', name: 'Débito', inst: 'Banco D', type: 'debito', block: 'cotidiano' }, 30000]]); prod(s, { name: 'Dos', rate: 9 });
  s.tx.push({ id: 'g', kind: 'gasto', acc: 'deb', cat: 'Comida', amt: 22000, date: ago(40), ts: 5 }, { id: 'n', kind: 'ingreso', acc: 'deb', cat: 'Sueldo', amt: 15000, date: ago(35), ts: 6 });
  near(A.floor(s, 'deb'), 8000); const p = pool(s, 'cotidiano'); near(p.amount, 8000); assert.equal(p.verdict, 'mover'); near(p.pick.yearly, comp(8000, 9)); assert.ok(p.notes.some(n => /sin rendimiento/.test(n)));
  s.tx.forEach(t => { if (t.id === 'ideb') t.date = ago(60); }); assert.equal(A.floor(s, 'deb'), null);
});
test('Lo que está a plazo no se mueve', () => {
  const s = state([[sav('Fija', { rate: 4, liq: 'congelada', maturity: C.addDays(TODAY, 60) }), 50000]]); prod(s, { name: 'Dos', rate: 9 }); const p = pool(s); assert.equal(p.verdict, 'vacio'); near(p.locked[0].amount, 50000);
});
test('El mismo espacio de una promoción no se ofrece a dos bloques', () => {
  const s = state([[sav('Uno', { rate: 4 }), 20000], [sav('Dos', { rate: 4, block: 'ahorro' }), 20000]]); prod(s, { name: 'Promo', rate: 15, limit: 25000, rateOver: 0 });
  const r = A.review(s), put = r.pools.flatMap(p => p.pick.rows).filter(x => x.o.name === 'Promo').reduce((a, x) => a + x.amount, 0); near(put, 25000);
});
test('Impuestos: si falta un dato, compara antes de ISR y lo dice', () => {
  const s = state([[sav('Uno', { rate: 4, tax: 'retencion' }), 50000]]); prod(s, { name: 'Dos', rate: 9, tax: 'retencion' });
  let p = pool(s); assert.equal(p.afterTax, false); assert.ok(p.confirm.some(c => /antes de ISR/.test(c))); R.setCfg(s, 'isr', 0.9); p = pool(s); assert.equal(p.afterTax, true); assert.equal(p.verdict, 'mover');
});
test('Concentración: suma todas tus cuentas por institución', () => {
  const s = state([[sav('A', { inst: 'Banco Uno', rate: 5 }), 60000], [sav('B', { inst: 'banco uno', rate: 5, block: 'ahorro' }), 20000], [sav('C', { rate: 5 }), 20000]]);
  const c = A.review(s).places; near(c[0].pct, 80); near(c[0].amount, 80000); assert.equal(c.length, 2);
});
test('Instituciones: valida y no duplica', () => {
  const s = C.emptyState(); assert.deepEqual(A.saveInst(s, { name: 'Casa', category: 1 }).errs, []); assert.ok(A.saveInst(s, { name: ' CASA ' }).errs.length); assert.ok(A.saveInst(s, { name: 'X', category: 5 }).errs.length); assert.ok(A.saveInst(s, { name: 'Y', url: 'http://y' }).errs.length);
  assert.equal(A.assess(s, 'casa').level, 'ok'); assert.equal(A.assess(s, 'otra').level, 'sin_dato'); s.wealth.insts[0].asOf = ago(121); assert.equal(A.assess(s, 'casa').level, 'viejo');
});
test('Revisar no cambia ningún dato ni saldo', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); prod(s, { name: 'Dos', rate: 9 }); A.saveInst(s, { name: 'Casa', category: 2 }); const a = JSON.stringify(s); A.review(s); assert.equal(JSON.stringify(s), a);
});
test('Sincronización: tarjetas e instituciones de dos dispositivos se unen y gana la edición más reciente', () => {
  const base = state([[sav('Uno', { rate: 4 }), 100]]), a = JSON.parse(JSON.stringify(base)), b = JSON.parse(JSON.stringify(base)); a.savedAt = 1; b.savedAt = 2;
  T.saveCard(a, { name: 'A', reward: 'cashback', base: 1, fee: 0 }); T.saveCard(b, { name: 'B', reward: 'cashback', base: 1, fee: 0 }); A.saveInst(a, { name: 'Casa', category: 1 });
  let m = merge(a, b); assert.deepEqual(T.cards(m).map(c => c.name).sort(), ['A', 'B']); assert.equal(A.institutions(m).length, 1);
  const id = T.cards(a)[0].id, n = JSON.parse(JSON.stringify(m)); T.removeCard(n, id); m = merge(m, n); assert.deepEqual(T.cards(m).map(c => c.name), ['B']); assert.deepEqual(merge(a, b).wealth.cards, merge(b, a).wealth.cards);
});
test('Compatibilidad: datos de la 2.0 sin estas listas siguen funcionando', () => {
  const s = state([[sav('Uno', { rate: 4 }), 50000]]); delete s.wealth.cards; delete s.wealth.insts; assert.equal(T.cards(s).length, 0); assert.equal(pool(s).verdict, 'conservar');
  const w = mergeWealth(s.wealth, { refs: [], reserves: [], products: [], cfg: {}, cards: [{ id: 'c', name: 'X', upd: 1 }] }); assert.equal(w.cards.length, 1); assert.ok(keepHistory(s, s).wealth);
  assert.equal(T.saveCard(s, { name: 'Nueva', reward: 'ninguna', fee: 0 }).errs.length, 0);
});
console.log(`\n${passed} pruebas pasaron`);
