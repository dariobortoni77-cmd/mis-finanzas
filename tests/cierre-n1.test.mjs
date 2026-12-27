// Cierre de N1: ganancia combinada con topes compartidos, beneficios repetidos y vigencia por dato. Datos ficticios.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as T from '../js/tarjetas.js';
import * as A from '../js/cuentas.js';
import * as K from '../js/catalogo.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 0.05) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const TODAY = C.todayStr(), ago = n => C.addDays(TODAY, -n), comp = (v, r) => v * (Math.pow(1 + r / 36500, 365) - 1);
const sav = (id, x) => ({ id, name: id, inst: 'Banco ' + id, type: 'ahorro', block: 'ahorro', calc: 'diario', tax: 'exento', guarantee: 'ipab', verified: TODAY, rateDate: ago(200), ...x });
const deb = (id, x) => sav(id, { type: 'debito', block: 'cotidiano', ...x });
const money = accs => { const s = C.emptyState(); s.setupDone = true; s.created = ago(200); for (const [a, amt] of accs) { s.accounts.push(a); if (amt) s.tx.push({ id: 'i' + a.id, kind: 'ajuste', sub: 'inicial', acc: a.id, amt, date: ago(200), ts: s.tx.length + 1 }); } R.setCfg(s, 'udi', 8); return s; };
const prod = (s, x) => { const r = O.saveProduct(s, { inst: 'Banco ' + x.name, kind: 'ahorro', tax: 'exento', guarantee: 'ipab', verified: TODAY, ...x }); assert.deepEqual(r.errs, []); };
// Total real: se junta todo lo que queda en cada lugar y se calcula una sola vez
const truth = (s, r) => {
  const m = O.marketOf(s), bal = C.balances(s), at = new Map(), one = (o, v) => O.earn({ ...o, rate: o.rate ?? 0, held: 0 }, v, 365, m).net;
  for (const a of s.accounts) at.set('acc:' + a.id, { o: O.fromAccount(s, a), v: bal[a.id] || 0 });
  for (const o of O.options(s)) if (!at.has(o.id)) at.set(o.id, { o, v: 0 });
  const total = () => [...at.values()].reduce((t, x) => t + (x.v > 0 ? one(x.o, x.v) : 0), 0), before = total();
  for (const p of r.pools) for (const m of p.moves || []) { at.get(m.from.id).v -= m.amount; at.get(m.to.id).v += m.amount; }
  return total() - before;
};

test('Causa raíz: dos bloques que llenan un mismo tope suman el total real ($22,000, no $22,567)', () => {
  const s = money([[sav('Uno', { rate: 1 }), 110000], [sav('Promo', { rate: 10, limit: 220000, rateOver: 0 }), 0], [deb('Diario'), 110000]]), r = A.review(s);
  near(r.pools.reduce((t, p) => t + p.pick.gain, 0), 22000); near(r.yearly, truth(s, r));
});
// Si una cuenta suelta dinero en un bloque y recibe en otro, el hueco que deja no se cuenta (quizá no hagas ese cambio): ahí promete de menos, nunca de más
test('Al azar: lo que promete la revisión es el cambio real de juntar todo, y nunca más', () => {
  let seed = 11, moved = 0, reuse = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, r1 = n => Math.round(n * 2) / 2, lim = () => (rnd() < 0.6 ? 5000 + Math.round(rnd() * 90000) : null);
  for (let i = 0; i < 150; i++) {
    const over = () => (rnd() < 0.5 ? 0 : r1(rnd() * 4));
    const s = money([[sav('P1', { block: 'patrimonio', rate: r1(rnd() * 8), limit: lim(), rateOver: over() }), 1000 + Math.round(rnd() * 1e5)], [sav('A1', { rate: r1(rnd() * 8), limit: lim(), rateOver: over() }), 1000 + Math.round(rnd() * 1e5)], [sav('A2', { rate: r1(rnd() * 12), limit: lim(), rateOver: over() }), Math.round(rnd() * 3e4)], [deb('D1', rnd() < 0.5 ? {} : { rate: r1(rnd() * 5), limit: lim(), rateOver: over() }), 1000 + Math.round(rnd() * 6e4)]]);
    s.tx.push({ id: 'g', kind: 'ingreso', acc: 'D1', amt: Math.round(rnd() * 3e4), cat: 'Sueldo', date: ago(5), ts: 90 });
    for (let k = 0; k < 2; k++) prod(s, { name: 'X' + k, rate: r1(rnd() * 14), limit: lim(), rateOver: over() });
    const r = A.review(s); moved += r.pools.some(p => p.moves?.length); const said = r.pools.reduce((t, p) => t + (p.pick && p.pick !== p.now ? p.pick.yearly : 0), 0), real = truth(s, r), mv = r.pools.flatMap(p => p.moves || []), both = mv.some(a => mv.some(b => a.from.id === b.to.id)); if (both) { reuse++; if (s.accounts.every(a => !a.limit || (a.rateOver || 0) <= (a.rate || 0))) assert.ok(said <= real + 0.3, `${said} > ${real}`); } else near(said, real, 0.3);
  }
  assert.ok(moved > 100 && reuse < 40);
});
test('Comparar contra una cuenta ya llena no promete su tasa completa', () => {
  const s = money([[sav('Llena', { rate: 10, limit: 25000, rateOver: 0 }), 25000], [sav('Uno', { rate: 5 }), 25000]]), f = (amount, id) => O.compare(s, { amount, currentId: 'acc:Uno' }).rows.find(r => r.o.id === id);
  near(f(25000, 'acc:Llena').gain, 0); assert.equal(f(25000, 'acc:Llena').vs.verdict, 'no_mejora'); assert.ok(f(25000, 'acc:Llena').conds.some(x => /ya tienes \$25,000/.test(x))); near(f(25000, 'acc:Uno').gain, comp(25000, 5));
  s.tx[0].amt = 15000; near(f(25000, 'acc:Llena').gain, 2500 - comp(15000, 10)); // solo caben 10,000
  const z = O.compare(s, { amount: 25000, currentId: 'acc:Uno' }), sp = O.split(s, { amount: 25000, list: z.list }); near(sp.rows.find(r => r.o.id === 'acc:Llena').amount, 10000);
});
test('Mover solo una parte: la cuenta de origen pierde lo que de verdad deja de ganar', () => {
  const s = money([[sav('Uno', { rate: 10, limit: 20000, rateOver: 0 }), 50000]]); prod(s, { name: 'Dos', rate: 5 });
  const z = O.compare(s, { amount: 20000, currentId: 'acc:Uno' }); near(z.cur.gain, 0); near(z.rows.find(r => r.o.name === 'Dos').vs.diff, comp(20000, 5));
});
test('Débito con tope: el dinero que se queda ahí también lo ocupa', () => {
  const s = money([[deb('D', { rate: 10, limit: 20000, rateOver: 0 }), 20000]]); s.tx.push({ id: 'n', kind: 'ingreso', acc: 'D', amt: 40000, cat: 'Sueldo', date: ago(5), ts: 9 }); prod(s, { name: 'P', rate: 9 });
  const p = A.review(s).pools[0]; near(p.now.gain, 0); near(p.pick.yearly, comp(20000, 9));
});
test('Saldo mínimo: cuenta lo que ya tienes en ese lugar', () => {
  const s = money([[sav('Uno', { rate: 2 }), 5000], [sav('Con', { rate: 9 }), 8000]]), list = O.withHeld(O.options(s), 5000, 'acc:Uno').map(o => (o.name === 'Con' ? { ...o, min: 10000 } : o));
  near(O.split(s, { amount: 5000, list }).rows.find(r => r.o.name === 'Con').amount, 5000);
});
test('Interés de la lista de ahorro: respeta el tope', () => {
  near(C.savingsYield(50000, 10).yearly, comp(50000, 10)); near(C.savingsYield(50000, 10, 20000, 0).yearly, 2000); near(C.savingsYield(50000, 10, 20000, 0).daily, 5.48, 0.01); near(C.savingsYield(10000, 10, 20000).monthly, C.savingsYield(10000, 10).monthly, 0.01);
});
// ---------- Tarjetas ----------
const ymAgo = k => { let m = C.monthOf(TODAY); for (let i = 0; i < k; i++) m = C.prevMonth(m); return m; };
const spend = rows => { const s = C.emptyState(); s.setupDone = true; s.created = ymAgo(6) + '-01'; let i = 0; for (const [acc, cat, amt] of rows) { if (!s.accounts.some(a => a.id === acc)) s.accounts.push({ id: acc, name: acc, type: 'credito', block: 'cotidiano' }); for (let k = 1; k <= 6; k++) s.tx.push({ id: 'g' + i++, kind: 'gasto', acc, cat, amt, date: ymAgo(k) + '-10', ts: i }); } R.setCfg(s, 'payFull', true); return s; };
const put = (s, x) => { const r = T.saveCard(s, { reward: 'cashback', base: 0, fee: 0, verified: TODAY, reqOk: true, ...x }); assert.deepEqual(r.errs, []); return r.card; };
test('Un mismo beneficio en dos tarjetas cuenta una vez', () => {
  const s = spend([['A', 'Comida', 1e4], ['B', 'Viajes', 1e4]]), ben = v => [{ name: 'Seguro de viaje', value: v, used: true }]; put(s, { name: 'A', acc: 'A', base: 1, benefits: ben(1000) }); put(s, { name: 'B', acc: 'B', base: 1, benefits: ben(1500) });
  const r = T.compareCards(s); near(r.current.net, 2400 + 1500); near(r.current.benefits, 1500); near(T.stress(r, r.current).adv, r.current.net); assert.ok(r.current.rows.some(q => q.notes.some(n => /ya se cuenta/.test(n))));
});
test('Una tarjeta nueva no gana por repetir un beneficio que ya tienes', () => {
  const s = spend([['A', 'Comida', 1e4]]); put(s, { name: 'A', acc: 'A', base: 1, benefits: [{ name: 'Salas', value: 2000, used: true }] }); put(s, { name: 'Nueva', fee: 1000, feeIva: true, base: 1, benefits: [{ name: 'salas', value: 2000, used: true }] });
  const r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); assert.ok(r.plans.every(p => p.net <= r.current.net + 0.01));
});
// ---------- Vigencia ----------
test('Con condiciones vencidas no se afirma "No cambies nada"', () => {
  const s = spend([['A', 'Comida', 1e4]]); put(s, { name: 'A', acc: 'A', base: 2 }); assert.equal(T.compareCards(s).verdict, 'conservar');
  const id = put(s, { name: 'Otra', base: 1, verified: ago(200) }).id; let r = T.compareCards(s); assert.equal(r.verdict, 'por_confirmar'); assert.ok(r.confirm.some(x => /Otra/.test(x) && /200 días/.test(x)));
  T.removeCard(s, id); put(s, { name: 'Incompleta', base: null }); r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); assert.ok(r.reasons.some(x => /no se comparó/.test(x)));
  const q = money([[sav('Uno', { rate: 9, verified: ago(40) }), 50000]]); prod(q, { name: 'Dos', rate: 5 }); const p = A.review(q).pools[0]; assert.equal(p.verdict, 'por_confirmar'); assert.ok(/Uno/.test(p.confirm[0]));
});
test('La cifra de la pantalla principal no sale de tasas vencidas', () => {
  const s = money([[sav('Uno', { rate: 1 }), 50000]]); prod(s, { name: 'Dos', rate: 9, verified: ago(60) }); let m = O.oppSummary(O.opportunities(s)); assert.equal(m.best, null); assert.ok(m.maybe > 0);
  s.wealth.products[0].verified = TODAY; m = O.oppSummary(O.opportunities(s)); assert.ok(m.best.yearly > 0);
});
const cat = K.parseBanxico(JSON.parse(fs.readFileSync('data/tarjetas-banxico.json', 'utf8')));
test('El dato de Banxico conserva su fecha aunque captures hoy las recompensas', () => {
  const s = C.emptyState(), day = C.addDays(cat.datosAl, 91), c = put(s, { ...K.fromBanxico(cat.list[0], cat), base: 1, reward: 'cashback', verified: cat.datosAl });
  assert.equal(c.feeAt, cat.datosAl); assert.deepEqual(T.staleParts(s, { ...c, verified: day }, day).map(p => p.what), ['La anualidad y los costos']); assert.equal(K.pending(s, day)[0].age, 91); assert.equal(K.age(cat, s, day).historic, true); assert.equal(K.age(cat, s, C.addDays(cat.datosAl, 90)).historic, false);
});
const up = (s, x) => { const r = K.readCatalog(s, JSON.stringify({ tarjetas: [{ name: 'A', url: 'https://ejemplo.mx/a.pdf', ...x }] })); assert.deepEqual(r.bad, []); K.applyCatalog(s, r); return T.cards(s)[0]; };
test('Cargar solo la anualidad no vuelve recientes las recompensas, ni al revés', () => {
  let s = C.emptyState(); put(s, { name: 'A', base: 1, fee: 500, verified: ago(200) }); let c = up(s, { fee: 900, verified: ago(1) }); assert.equal(c.verified, ago(200)); assert.equal(c.feeAt, ago(1)); assert.ok(T.isStale(s, c));
  c = up(s, { base: 2, verified: TODAY }); assert.equal(c.verified, TODAY); assert.equal(c.feeAt, ago(1)); assert.ok(!T.isStale(s, c));
  c = up(s, { base: 3, reward: 'cashback', fee: 800, verified: TODAY }); assert.equal(c.feeAt, null); assert.equal(c.verified, TODAY);
  s = C.emptyState(); put(s, { name: 'A', base: 1, fee: 500, verified: ago(200) }); c = up(s, { capMonth: 100, verified: TODAY }); assert.equal(c.verified, ago(200)); // datos sueltos no renuevan nada
});
test('Las condiciones anteriores se consultan y no entran al cálculo', () => {
  const s = C.emptyState(); put(s, { name: 'A', base: 1, fee: 500, verified: ago(200) }); const c = up(s, { reward: 'cashback', base: 2, fee: 500, verified: TODAY }); assert.equal(c.hist.length, 1); assert.equal(c.hist[0].was.base, 1); assert.equal(c.hist[0].verified, ago(200)); assert.ok(!('fee' in c.hist[0].was));
  assert.equal(T.evalCard(c, [{ Comida: { n: 1000, msi: 0 } }]).rewards, 240);
});
// ---------- Hallazgos de la revisión independiente ----------
test('Un texto más viejo no pisa datos nuevos del otro grupo', () => {
  const s = C.emptyState(); put(s, { name: 'A', base: 1, capMonth: 300, rules: [{ cats: ['Viajes'], rate: 5 }], fee: 500, rate: 60, feeAt: ago(80), verified: TODAY });
  let c = up(s, { fee: 900, capMonth: 50, rules: [{ cats: ['Viajes'], rate: 9 }], verified: ago(60) }); assert.equal(c.fee, 900); assert.equal(c.capMonth, 300); assert.equal(c.rules[0].rate, 5); assert.equal(c.feeAt, ago(60)); assert.equal(c.verified, TODAY);
  const q = C.emptyState(); put(q, { name: 'A', base: 1, fee: 500, rate: 60, feeAt: ago(1), verified: ago(80) }); c = up(q, { base: 2, reward: 'cashback', rate: 20, waive: { type: 'gasto', amt: 5 }, verified: ago(60) }); assert.equal(c.rate, 60); assert.equal(c.waive, null); assert.equal(c.base, 2); assert.equal(c.feeAt, ago(1)); assert.equal(c.verified, ago(60));
  const r = K.readCatalog(q, JSON.stringify({ tarjetas: [{ name: 'A', url: 'https://ejemplo.mx/a', base: 9, reward: 'cashback', verified: ago(70) }] })); assert.equal(r.ok.length, 0); assert.match(r.bad[0].why, /más reciente/);
});
test('Un texto incompleto no vuelve reciente lo que no menciona', () => {
  const s = C.emptyState(); put(s, { name: 'A', base: 1, capMonth: 900, rules: [{ cats: ['Viajes'], rate: 9 }], verified: ago(200) }); const r = K.readCatalog(s, JSON.stringify({ tarjetas: [{ name: 'A', url: 'https://ejemplo.mx/a', base: 1, verified: TODAY }] })); assert.match(r.ok[0].only, /No menciona.*Categorías bonificadas.*Tope al mes/);
  let c = up(s, { base: 1, verified: TODAY }); assert.equal(c.verified, ago(200)); c = up(s, { base: 1, capMonth: 900, rules: [], verified: TODAY }); assert.equal(c.verified, TODAY); assert.equal(c.rules.length, 0);
  const q = C.emptyState(); put(q, { name: 'A', base: null, reward: null, fee: 500, verified: null }); c = up(q, { base: 1, reward: 'cashback', verified: TODAY }); assert.equal(c.verified, TODAY); assert.ok(T.isStale(q, c)); assert.match(T.staleParts(q, c)[0].text, /anualidad.*no tienen fecha/); assert.equal(K.pending(q)[0].age, null);
  const a = money([[sav('Uno', { rate: 5 }), 50000]]); prod(a, { name: 'P', inst: 'B', rate: 12, verified: ago(400) }); const send = x => K.applyCatalog(a, K.readCatalog(a, JSON.stringify({ cuentas: [{ name: 'P', inst: 'B', url: 'https://ejemplo.mx/p', verified: TODAY, ...x }] })));
  send({ min: 100 }); assert.equal(a.wealth.products[0].verified, ago(400)); assert.equal(A.review(a).pools[0].verdict, 'confirmar'); send({ rate: 12, min: 100 }); assert.equal(a.wealth.products[0].verified, TODAY);
  O.ingestQuotes(a, 'x', [{ name: 'P', inst: 'B', min: 5, verified: TODAY }]); assert.equal(a.wealth.products[0].verified, TODAY);
});
test('Beneficio repetido en tarjetas que no usas: deja la que cuesta y conserva la otra', () => {
  for (const [fee, now, diff] of [[2000, 2900, 1900], [3000, 1900, 2900]]) {
    const s = spend([['A', 'Comida', 1e4]]); for (const n of ['X', 'Y']) s.accounts.push({ id: n, name: n, type: 'credito', block: 'cotidiano' }); const b = v => [{ name: 'Salas', value: v, used: true }]; put(s, { name: 'A', acc: 'A', base: 2 }); put(s, { name: 'X', acc: 'X', fee, feeIva: true, benefits: b(2500) }); put(s, { name: 'Y', acc: 'Y', benefits: b(2400) });
    const r = T.compareCards(s); near(r.current.net, now); near(r.pick.net, 4800); near(r.pick.diff, diff); assert.deepEqual(r.pick.drops.map(d => d.card.name), ['X']); near(r.pick.drops[0].saves, diff);
  }
  const s = spend([['A', 'Comida', 1e4]]); put(s, { name: 'A', acc: 'A', base: 2 }); put(s, { name: 'N', benefits: [{ name: 'Salas', value: 2000, used: true }] }); near(T.compareCards(s).pick.net, 4400);
});
test('Sin dato de ISR, o con fechas imposibles, no se concluye', () => {
  const s = money([[sav('Uno', { rate: 10, tax: 'retencion' }), 100000]]); prod(s, { name: 'Dos', rate: 9.8 }); assert.equal(A.review(s).pools[0].verdict, 'por_confirmar'); assert.equal(O.compare(s, { amount: 1e5, currentId: 'acc:Uno' }).rows.find(r => r.o.name === 'Dos').vs.verdict, 'por_confirmar'); R.setCfg(s, 'isr', 0.9); assert.equal(A.review(s).pools[0].verdict, 'mover');
  assert.ok(O.saveProduct(s, { name: 'F', rate: 5, verified: '2099-01-01' }).errs.length); assert.ok(O.isStale({ verified: '2099-01-01' })); assert.equal(O.saveProduct(s, { name: 'G', rate: 5 }).product.verified, null);
});
test('El mínimo para cambiar se escribe por mes y así se compara', () => { const s = money([[sav('Uno', { rate: 5 }), 100000]]); prod(s, { name: 'Dos', rate: 5.5 }); R.setCfg(s, 'minGain', 100); assert.equal(O.compare(s, { amount: 1e5, currentId: 'acc:Uno' }).rows.find(r => r.o.name === 'Dos').vs.verdict, 'trivial'); assert.equal(A.review(s).pools[0].verdict, 'conservar'); });
test('Si se recomienda un cambio, avisa qué alternativas estaban vencidas', () => { const s = money([[sav('Uno', { rate: 2 }), 100000]]); prod(s, { name: 'Dos', rate: 8 }); prod(s, { name: 'Vieja', rate: 7.9, verified: ago(400) }); const p = A.review(s).pools[0]; assert.equal(p.verdict, 'mover'); assert.ok(p.reasons.some(r => /tasas vencidas de Vieja/.test(r))); });
console.log(`\n${passed} pruebas pasaron`);
