// Regresiones de la revisión independiente de N1. Resultados esperados calculados a mano. Datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as T from '../js/tarjetas.js';
import * as A from '../js/cuentas.js';
import * as K from '../js/catalogo.js';
import { mergeWealth } from '../js/sync.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 0.05) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const TODAY = C.todayStr(), ago = n => C.addDays(TODAY, -n), comp = (v, r) => v * (Math.pow(1 + r / 36500, 365) - 1);
const ymAgo = k => { let m = C.monthOf(TODAY); for (let i = 0; i < k; i++) m = C.prevMonth(m); return m; };
// ---------- Cuentas ----------
const r1 = n => Math.round(n * 2) / 2;
const sav = (id, x) => ({ id, name: id, inst: 'Banco ' + id, type: 'ahorro', block: 'patrimonio', calc: 'diario', tax: 'exento', guarantee: 'ipab', verified: TODAY, rateDate: ago(200), ...x });
const money = (accs, min) => { const s = C.emptyState(); s.setupDone = true; s.created = ago(200); for (const [a, amt] of accs) { s.accounts.push(a); if (amt) s.tx.push({ id: 'i' + a.id, kind: 'ajuste', sub: 'inicial', acc: a.id, amt, date: ago(200), ts: s.tx.length + 1 }); } R.setCfg(s, 'udi', 8); if (min) R.setCfg(s, 'minGain', min); return s; };
const prod = (s, x) => { const r = O.saveProduct(s, { inst: 'Banco ' + x.name, kind: 'ahorro', tax: 'exento', guarantee: 'ipab', verified: TODAY, ...x }); assert.deepEqual(r.errs, []); };
const pool = (s, b) => A.review(s).pools.find(p => p.block === b);
const safe = (s, inst) => A.saveInst(s, { name: inst, category: 1, asOf: TODAY });

test('1. Dos lugares con la misma tasa, o casi, ya no congelan la revisión', () => {
  let s = money([[sav('Uno', { rate: 4 }), 100000]]); prod(s, { name: 'A', rate: 9 }); prod(s, { name: 'B', rate: 9 }); near(pool(s, 'patrimonio').pick.yearly, comp(1e5, 9) - comp(1e5, 4));
  s = money([[sav('Uno', { rate: 4 }), 100000]], 50); prod(s, { name: 'A', rate: 9 }); prod(s, { name: 'B', rate: 9.1 }); near(pool(s, 'patrimonio').pick.yearly, comp(1e5, 9.1) - comp(1e5, 4));
  s = money([[sav('Uno', { rate: 4 }), 100000]], 100); prod(s, { name: 'A', rate: 15, limit: 10000 }); prod(s, { name: 'B', rate: 15, limit: 10000 }); assert.equal(pool(s, 'patrimonio').verdict, 'conservar');
  // Al azar, con mínimos que obligan a quitar lugares: siempre termina
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) { s = money([[sav('Uno', { rate: r1(rnd() * 8) }), 1e4 + Math.round(rnd() * 3e5)]], [0, 50, 100, 200][i % 4]); for (let k = 0; k < 4; k++) prod(s, { name: 'P' + k, rate: r1(rnd() * 15), limit: rnd() < 0.5 ? Math.round(rnd() * 5e4) + 1000 : null }); assert.ok(A.review(s).verdict); }
});
test('Varias mejoras chicas: dice cuánto suman aunque cada una quede debajo de tu mínimo', () => {
  const s = money([[sav('Uno', { rate: 4 }), 100000]], 100); prod(s, { name: 'A', rate: 15, limit: 10000 }); prod(s, { name: 'B', rate: 15, limit: 10000 });
  assert.ok(pool(s, 'patrimonio').reasons.some(x => /en total, pero cada uno/.test(x)));
});
test('2. Un producto sin seguro nunca se propone, venga de donde venga el dinero', () => {
  let s = money([[sav('Uno', { rate: 4 }), 500000]]); prod(s, { name: 'Sin', rate: 15, guarantee: 'ninguna' }); safe(s, 'Banco Sin'); let p = pool(s, 'patrimonio'); assert.equal(p.verdict, 'conservar'); assert.ok(/seguro de depósito/.test(p.skipped[0].why));
  s = money([[{ id: 'd', name: 'Débito', inst: 'Banco D', type: 'debito', block: 'cotidiano' }, 500000]]); prod(s, { name: 'Sin', rate: 15, guarantee: 'ninguna' }); assert.equal(pool(s, 'cotidiano').verdict, 'conservar');
  // Lo que ya está sin seguro se puede quedar: no se obliga a moverlo a algo peor
  s = money([[sav('Uno', { rate: 9, guarantee: 'ninguna' }), 50000]]); prod(s, { name: 'Dos', rate: 5 }); p = pool(s, 'patrimonio'); assert.equal(p.verdict, 'conservar'); near(p.combo.gain, comp(50000, 9));
});
test('3. El débito sin protección indicada cuenta contra el tope: de $500,000 solo caben $200,000', () => {
  const s = money([[{ id: 'd', name: 'Débito', inst: 'Banco X', type: 'debito', block: 'cotidiano', guarantee: null }, 3000000], [sav('Uno', { rate: 4 }), 500000]]); prod(s, { name: 'X', inst: 'Banco X', rate: 9 });
  const r = A.review(s), p = r.pools.find(q => q.block === 'patrimonio'); near(p.moves.reduce((a, m) => a + m.amount, 0), 200000); assert.deepEqual(r.unprotected.map(u => u.name), ['Débito']);
  s.accounts[0].guarantee = 'ipab'; s.tx[0].amt = 5000000; assert.ok(A.review(s).pools.find(q => q.block === 'cotidiano').now.risks.some(x => x.type === 'proteccion' && Math.abs(x.amount - 1800000) < 1));
});
test('4. Dos bloques no usan dos veces el mismo tope de una promoción', () => {
  const s = money([[sav('A1', { rate: 3, block: 'ahorro' }), 20000], [sav('Promo', { rate: 15, limit: 25000, rateOver: 0, block: 'ahorro' }), 0], [{ id: 'd', name: 'Débito', inst: 'Banco D', type: 'debito', block: 'cotidiano', guarantee: 'ipab' }, 20000]]);
  const to = A.review(s).pools.flatMap(p => p.moves).filter(m => m.to.name === 'Promo').reduce((a, m) => a + m.amount, 0); near(to, 25000);
});
test('5. Tu propia cuenta con un requisito sin cumplir no se propone a su tasa completa', () => {
  const mk = x => { const s = money([[sav('A1', { rate: 3 }), 20000], [sav('B1', { rate: 12, req: 'gastar 5000', reqMonth: '', ...x }), 0]]); return pool(s, 'patrimonio'); };
  assert.equal(mk({}).verdict, 'conservar'); assert.ok(/gastar 5000/.test(mk({}).skipped[0].why)); near(mk({ rateNoReq: 5 }).pick.yearly, comp(20000, 5) - comp(20000, 3)); near(mk({ reqMonth: C.monthOf(TODAY) }).pick.yearly, comp(20000, 12) - comp(20000, 3));
  const s = money([[sav('B1', { rate: 12, req: 'gastar 5000', reqMonth: '' }), 20000]]); assert.equal(pool(s, 'patrimonio').verdict, 'falta_informacion');
});
// ---------- Tarjetas ----------
const spend = (rows, n = 6) => { const s = C.emptyState(); s.setupDone = true; s.created = ymAgo(n) + '-01'; let i = 0; for (const [acc, cat, amt, ks] of rows) { if (!s.accounts.some(a => a.id === acc)) s.accounts.push({ id: acc, name: acc, type: 'credito', block: 'cotidiano' }); for (const k of ks || Array.from({ length: n }, (_, j) => j + 1)) s.tx.push({ id: 'g' + i++, kind: 'gasto', acc, cat, amt, date: ymAgo(k) + '-10', ts: i }); } return s; };
const put = (s, x) => { const r = T.saveCard(s, { reward: 'cashback', base: 0, fee: 0, verified: TODAY, reqOk: true, ...x }); assert.deepEqual(r.errs, []); }, rule = (cat, rate) => [{ cats: [cat], rate }];
test('6. Conservar tres y agregar una cuarta: $18,000 → $22,800', () => {
  const s = spend([['A', 'Comida', 1e4], ['B', 'Gasolina', 1e4], ['C', 'Viajes', 1e4], ['A', 'Ropa', 1e4]]); put(s, { name: 'A', acc: 'A', rules: rule('Comida', 5) }); put(s, { name: 'B', acc: 'B', rules: rule('Gasolina', 5) }); put(s, { name: 'C', acc: 'C', rules: rule('Viajes', 5) }); put(s, { name: 'D', rules: rule('Ropa', 4) });
  const r = T.compareCards(s); near(r.current.net, 18000); near(r.pick.net, 22800); assert.equal(r.pick.news.length, 1); assert.equal(r.verdict, 'combinar');
  // Y con cinco propias, dejar solo la que cuesta más de lo que da
  const q = spend(['A', 'B', 'C', 'D', 'E'].map((a, i) => [a, C.EXPENSE_CATS[i][0], 1e4])); 'ABCDE'.split('').forEach((a, i) => put(q, { name: a, acc: a, rules: rule(C.EXPENSE_CATS[i][0], 5), fee: a === 'E' ? 9000 : 0, feeIva: true }));
  const z = T.compareCards(q); near(z.current.net, 6000 * 5 - 9000); near(z.pick.net, 24000); assert.deepEqual(z.pick.drops.map(d => d.card.name), ['E']);
});
test('7. Entre dos opciones casi iguales gana la que pide menos tarjetas nuevas', () => {
  const s = spend([['A', 'Comida', 1e4], ['A', 'Ropa', 1e4]]); R.setCfg(s, 'minGain', 50); put(s, { name: 'A', acc: 'A', rules: rule('Comida', 5) }); put(s, { name: 'B', rules: rule('Ropa', 5) }); put(s, { name: 'C', rules: rule('Comida', 5.01) });
  const r = T.compareCards(s); near(r.pick.net, 12000); assert.deepEqual(r.pick.news.map(x => x.card.name), ['B']); assert.ok(r.plans.includes(r.pick));
});
test('8. El gasto de una tarjeta archivada no inventa una ganancia', () => {
  const s = spend([['A', 'Comida', 1e4], ['V', 'Comida', 2e4, [4, 5, 6]]]); s.accounts.find(a => a.id === 'V').archived = true; put(s, { name: 'A', acc: 'A', base: 2 }); const r = T.compareCards(s); near(r.current.net, 2400); assert.equal(r.verdict, 'conservar');
});
test('13. Un reembolso de este mes corrige la compra del mes pasado', () => {
  const s = spend([['A', 'Comida', 5000], ['A', 'Comida', 30000, [1]]]); assert.equal(T.habits(s).monthly, 10000);
  s.tx.push({ id: 'r', kind: 'reembolso', acc: 'A', cat: 'Comida', amt: 30000, date: C.monthOf(TODAY) + '-01', ts: 99 }); const h = T.habits(s); assert.equal(h.monthly, 5000); assert.equal(h.n, 6);
  // Si este mes ya compraste más de lo que te devolvieron, el reembolso se queda en este mes
  s.tx.push({ id: 'c', kind: 'gasto', acc: 'A', cat: 'Comida', amt: 30000, date: C.monthOf(TODAY) + '-01', ts: 100 }); assert.equal(T.habits(s).monthly, 10000);
});
test('14 y 15. Sin anualidad se marca incompleto; con saldo sin tasa se pide la tasa', () => {
  const s = spend([['A', 'Comida', 1e4]]); put(s, { name: 'A', acc: 'A', base: 2, fee: null }); assert.equal(T.compareCards(s).incomplete, true);
  const q = spend([['A', 'Comida', 1e4]]); put(q, { name: 'A', acc: 'A', base: 2, carry: 20000 }); const r = T.compareCards(q); assert.equal(r.verdict, 'primero_deuda'); assert.ok(/tasa de interés de A/.test(r.reasons[0]));
});
test('16. Una tarjeta que ya no es tuya no conserva saldo oculto', () => assert.equal(T.normalizeCard({ name: 'X', carry: 10000, rate: 60 }).carry, null));
// ---------- Carga de texto ----------
const src = { url: 'https://ejemplo.mx/f', verified: ago(1) }, read = (s, t, c = []) => K.readCatalog(s, JSON.stringify({ tarjetas: t, cuentas: c }));
test('9. Un dato mal escrito se rechaza con su nombre: nunca se vuelve "sin tope" ni "gratis"', () => {
  const bad = [{ capMonth: '1,500' }, { rules: [{ cats: ['Comida'], rate: 5, capUnits: '1,000' }] }, { feePer: 'Mensual' }, { fee: ' ' }, { fee: '0' }, { exclude: 'Gasolina' }, { exclude: ['Inventada'] }, { capMont: 5 }, { fee: -1 }, { until: '2026-02-31' }, { msiEarn: 'sí' }];
  for (const x of bad) { const r = read(C.emptyState(), [{ name: 'X', ...src, ...x }]); assert.equal(r.ok.length, 0, JSON.stringify(x)); assert.ok(r.bad[0].why.length > 10); }
  for (const x of [{ limit: '25,000' }, { min: '$5,000' }, { termDays: '28 días' }, { termDays: 1.5 }, { limit: 0 }, { guarantee: 'IPAB' }]) assert.equal(read(C.emptyState(), [], [{ name: 'X', rate: 5, ...src, ...x }]).ok.length, 0, JSON.stringify(x));
  const r = read(C.emptyState(), [{ name: 'X', reward: 'cashback', base: 1, rules: [{ cats: ['restaurantes'], rate: 5, capUnits: 300 }], fee: 100, feePer: 'mensual', ...src }]); assert.deepEqual(r.ok[0].item.rules[0].cats, ['Restaurantes']);
  assert.ok(r.ok[0].changes.includes('Se cobra: mensual')); assert.ok(r.ok[0].changes.some(c => /Restaurantes: 5, tope 300 al mes/.test(c)));
});
test('10. Actualizar no cambia lo que un beneficio vale para ti, y muestra antes → después', () => {
  const s = C.emptyState(); T.saveCard(s, { name: 'M', reward: 'cashback', base: 1, fee: 500, benefits: [{ name: 'Sala', value: 300, used: true }], verified: ago(9) });
  const r = read(s, [{ name: 'M', fee: 900, benefits: [{ name: 'Sala', value: 9000 }], ...src }]); assert.deepEqual(r.ok[0].item.benefits, [{ name: 'Sala', value: 300, used: true }]); assert.deepEqual(r.ok[0].changes, ['Anualidad o comisión: $500 → $900']);
});
test('11 y 12. Texto malformado o con palabras reservadas se rechaza sin romper la app', () => {
  for (const x of [{ rules: [null] }, { rules: [{ cats: 'Comida' }] }, { benefits: [null] }, { reward: 'constructor' }, { kind: 'toString' }, { waive: 'sí' }]) assert.equal(read(C.emptyState(), [{ name: 'X', ...src, ...x }]).ok.length, 0, JSON.stringify(x));
  const r = K.readCatalog(C.emptyState(), '{"tarjetas":[{"name":"X","__proto__":{"a":1},"constructor":1,"url":"https://a.mx","verified":"' + ago(1) + '"},null,5]}'); assert.equal(r.ok.length, 0); assert.equal(r.bad.length, 3);
  assert.equal(T.normalizeCard({ reward: 'constructor', kind: 'toString', rules: [null], benefits: [null] }).reward, null); assert.equal(O.normalize({ guarantee: 'constructor' }).guarantee, null);
});
// ---------- Segunda ronda ----------
test('N1. No propone una tarjeta nueva que supera a las tuyas por menos de tu mínimo', () => {
  const s = spend([['B', 'Comida', 1e4], ['B', 'Ropa', 1e4]]); R.setCfg(s, 'minGain', 50); s.accounts.push({ id: 'A', name: 'A', type: 'credito', block: 'cotidiano' });
  put(s, { name: 'A', acc: 'A', rules: rule('Comida', 5) }); put(s, { name: 'B', acc: 'B', rules: rule('Ropa', 0.45) }); put(s, { name: 'C', rules: rule('Ropa', 0.55) });
  const r = T.compareCards(s); assert.equal(r.pick.news.length, 0); near(r.pick.net, 6540); assert.equal(r.verdict, 'usar_mejor');
});
test('N2. Una institución que ya rebasa su seguro no recibe dinero de fuera', () => {
  const s = money([[sav('A0', { rate: 1 }), 150000], [sav('A1', { rate: 4, inst: 'Y', guarantee: null }), 3500000]]); prod(s, { name: 'P', inst: 'Y', rate: 9 });
  const p = pool(s, 'patrimonio'), y = p.pick.rows.filter(r => r.o.inst === 'Y').reduce((a, r) => a + r.amount, 0); near(y, 3500000); near(p.pick.rows.reduce((a, r) => a + r.amount, 0), 3650000); assert.ok(!p.moves.some(m => m.from.name === 'A0'));
  near(p.pick.rows.find(r => r.o.name === 'P').amount, 3200000);
});
test('N3. Deshacer una carga no borra lo que cambió el otro dispositivo', () => {
  const a = C.emptyState(); put(a, { name: 'Z', fee: 100 }); const q = K.applyCatalog(a, read(a, [{ name: 'N2', reward: 'cashback', base: 1, fee: 0, ...src }])), b = structuredClone(a), z = b.wealth.cards.find(c => c.name === 'Z');
  T.saveCard(b, { ...z, fee: 900 }, z.id); a.wealth = mergeWealth(a.wealth, b.wealth); K.undoCatalog(a, q.before); assert.deepEqual(T.cards(a).map(c => [c.name, c.fee]), [['Z', 900]]);
});
test('N5 y N7. Días base válidos; los beneficios que anotaste no se pierden', () => {
  assert.equal(read(C.emptyState(), [], [{ name: 'X', rate: 5, base: 364, ...src }]).ok.length, 0); const r = read(C.emptyState(), [], [{ name: 'X', rate: 5, ...src }]); assert.ok(!r.ok[0].changes.some(c => /Recompensa/.test(c)));
  const s = C.emptyState(); T.saveCard(s, { name: 'M', reward: 'cashback', base: 1, fee: 0, benefits: [{ name: 'Sala', value: 300, used: true }], verified: ago(9) });
  assert.deepEqual(read(s, [{ name: 'M', benefits: [{ name: 'Seguro', value: 50 }], ...src }]).ok[0].item.benefits.map(b => [b.name, b.used]), [['Seguro', null], ['Sala', true]]);
  assert.equal(read(s, [{ name: 'M', benefits: [{ value: 50 }], ...src }]).ok.length, 0);
});
console.log(`\n${passed} pruebas pasaron`);
