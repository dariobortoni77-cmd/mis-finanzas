// Tarjetas (N1). Casos hechos a mano con datos ficticios. Ejecutar: node tests/tarjetas.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as T from '../js/tarjetas.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const TODAY = C.todayStr(), yr = C.addDays(TODAY, 800);
const card = x => T.normalizeCard({ name: 'Tarjeta Uno', reward: 'cashback', base: 1, fee: 0, verified: TODAY, reqOk: true, ...x });
const flat = (cats, n = 1) => Array.from({ length: n }, () => Object.fromEntries(Object.entries(cats).map(([c, v]) => [c, typeof v === 'number' ? { n: v, msi: 0 } : v])));
const ev = (x, cats, o) => T.evalCard(card(x), Array.isArray(cats) ? cats : flat(cats), o);
const ymAgo = k => { let m = C.monthOf(TODAY); for (let i = 0; i < k; i++) m = C.prevMonth(m); return m; };
// Estado ficticio: meses completos de gasto por cuenta y categoría
function state(spend, { n = 6, accounts = [] } = {}) {
  const s = C.emptyState(); s.setupDone = true; s.created = ymAgo(n) + '-01';
  s.accounts.push({ id: 'deb', name: 'Débito', inst: 'Banco Uno', type: 'debito', block: 'cotidiano' }, { id: 't1', name: 'Crédito Uno', inst: 'Banco Uno', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 }, ...accounts);
  s.tx.push({ id: 'i', kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 1e6, date: s.created, ts: 1 });
  let i = 0; for (let k = n; k >= 1; k--) for (const [acc, cats] of Object.entries(spend)) for (const [cat, v] of Object.entries(cats)) { const amt = typeof v === 'function' ? v(k) : v; if (amt) s.tx.push({ id: 'g' + i++, kind: 'gasto', acc, cat, amt, date: ymAgo(k) + '-10', ts: i }); }
  return s;
}
const put = (s, x) => { const r = T.saveCard(s, { reward: 'cashback', base: 1, fee: 0, verified: TODAY, reqOk: true, ...x }); assert.deepEqual(r.errs, []); return r.card.id; };

test('Cashback simple: 2% de $10,000 al mes = $2,400 al año; anualidad de $1,000 + IVA = $1,160', () => {
  const e = ev({ base: 2, fee: 1000, feeIva: false }, { Comida: 10000 });
  near(e.rewards, 2400); near(e.fee, 1160); near(e.net, 1240); near(e.monthly, 103.33);
});
test('Anualidad con IVA incluido no lo suma dos veces; sin saberlo, lo suma y avisa', () => {
  near(ev({ fee: 1160, feeIva: true }, { Comida: 100 }).fee, 1160);
  const e = ev({ fee: 1000 }, { Comida: 100 }); near(e.fee, 1160); assert.ok(e.notes.some(n => /incluye IVA/.test(n)));
});
test('Puntos: 10 puntos por cada $100 a $0.08 = 0.8% real', () => {
  const e = ev({ reward: 'puntos', base: 10, pointValue: 0.08 }, { Comida: 5000 });
  near(e.units, 6000); near(e.rewards, 480);
  near(ev({ reward: 'puntos', base: 10, pointValue: 0.08, useShare: 50 }, { Comida: 5000 }).rewards, 240);
});
test('Puntos sin valor en pesos: no se inventa, se reporta como faltante', () => {
  const e = ev({ reward: 'puntos', base: 10 }, { Comida: 5000 }); assert.equal(e.rewards, 0); assert.ok(e.missing.some(m => /cada punto/.test(m)));
});
test('Categoría bonificada con tope de recompensa: 5% hasta $200; el resto al 1% o a nada', () => {
  const r = over => ev({ rules: [{ cats: ['Restaurantes'], rate: 5, capUnits: 200, over }] }, { Restaurantes: 6000, Comida: 1000 }).rewards;
  near(r('base'), (200 + 20 + 10) * 12); near(r('nada'), (200 + 10) * 12); near(r(null), (200 + 10) * 12);
});
test('El tope de una bonificación se comparte entre sus categorías; tope por monto gastado', () => {
  near(ev({ rules: [{ cats: ['Restaurantes', 'Gasolina'], rate: 5, capUnits: 200, over: 'nada' }] }, { Restaurantes: 3000, Gasolina: 3000 }).rewards, 2400);
  near(ev({ rules: [{ cats: ['Restaurantes'], rate: 3, capSpend: 2000, over: 'base' }] }, { Restaurantes: 5000 }).rewards, (60 + 30) * 12);
});
test('Los topes se aplican mes a mes, no sobre el promedio', () => {
  const m = [...flat({ Viajes: 0 }), ...flat({ Viajes: 20000 })];
  near(ev({ base: 1, rules: [{ cats: ['Viajes'], rate: 5, capUnits: 300, over: 'nada' }] }, m).rewards, 1800); // 300 cada dos meses; con promedio saldría 3,600
});
test('Tope mensual y anual de todo el programa', () => {
  near(ev({ base: 2, capMonth: 150 }, { Comida: 10000 }).rewards, 1800);
  near(ev({ base: 2, capMonth: 150, capYear: 1000 }, { Comida: 10000 }).rewards, 1000);
});
test('Categorías excluidas y compras a meses', () => {
  near(ev({ exclude: ['Gasolina'] }, { Gasolina: 5000, Comida: 1000 }).rewards, 120);
  const c = { Viajes: { n: 1000, msi: 4000 } };
  near(ev({ msiEarn: true }, c).rewards, 600); near(ev({ msiEarn: false }, c).rewards, 120);
  const e = ev({}, c); near(e.rewards, 120); assert.ok(e.notes.some(n => /compras a meses/.test(n)));
});
test('Compra mínima al mes: solo cuentan los meses que llegan', () => {
  near(ev({ base: 2, minMonth: 5000 }, [...flat({ Comida: 4000 }), ...flat({ Comida: 6000 })]).rewards, 120 * 6);
});
test('Anualidad gratis por gasto anual: llega, no llega y no sugiere gastar más', () => {
  const w = { type: 'gasto', amt: 100000 };
  const a = ev({ fee: 1000, feeIva: true, waive: w }, { Comida: 9000 }); near(a.fee, 0); assert.ok(a.waived);
  const b = ev({ fee: 1000, feeIva: true, waive: w }, { Comida: 8000 }); near(b.fee, 1000); assert.ok(b.notes.some(n => /\$4,000/.test(n) && /no es un ahorro/.test(n)));
  near(ev({ fee: 1000, feeIva: true, waive: w }, { Comida: 9000 }, { full: true }).fee, 1000);
});
test('Comisión mensual: se cobra solo en los meses que no cumplen', () => {
  near(ev({ fee: 100, feePer: 'mensual', feeIva: true, waive: { type: 'gasto', amt: 3000 } }, [...flat({ Comida: 2000 }), ...flat({ Comida: 3000 }), ...flat({ Comida: 5000 }), ...flat({ Comida: 100 })]).fee, 600);
  near(ev({ fee: 100, feePer: 'mensual', feeIva: true }, { Comida: 1 }).fee, 1200);
});
test('Requisito para no pagar anualidad: solo si confirmaste que lo cumples', () => {
  const w = ok => ev({ fee: 500, feeIva: true, waive: { type: 'requisito', text: 'Nómina', ok } }, { Comida: 100 }).fee;
  near(w(true), 0); near(w(null), 500); near(w(false), 500);
});
test('Beneficios: solo cuentan los que marcaste que usas', () => {
  const e = ev({ base: 0, benefits: [{ name: 'Seguro', value: 900, used: true }, { name: 'Salas', value: 3000, used: false }, { name: 'Cine', value: 500, used: null }] }, { Comida: 100 });
  near(e.benefits, 900); near(e.net, 900); assert.ok(e.notes.some(n => /sin confirmar/.test(n)));
});
test('Intereses: $10,000 financiados al 60% más IVA = $6,960 al año', () => {
  const e = ev({ acc: 't1', carry: 10000, rate: 60 }, { Comida: 5000 }); near(e.interest, 6960); near(e.net, 600 - 6960);
  assert.ok(ev({ acc: 't1', carry: 10000 }, { Comida: 1 }).missing.includes('la tasa de interés'));
});
test('Recompensas que vencen antes de juntar el mínimo valen $0', () => {
  const x = { reward: 'puntos', base: 1, pointValue: 1, minRedeem: 500 };
  near(ev({ ...x, expiry: 12 }, { Comida: 4000 }).rewards, 0); near(ev({ ...x, expiry: 13 }, { Comida: 4000 }).rewards, 480);
  assert.ok(ev(x, { Comida: 4000 }).notes.some(n => /13 meses/.test(n)));
});
test('Vigencias: una bonificación que termina a la mitad del año cuenta solo esos días', () => {
  const d = 100, until = C.addDays(TODAY, d - 1), e = ev({ rules: [{ cats: ['Comida'], rate: 5, until }] }, { Comida: 1000 });
  near(e.rewards, 600 * d / 365 + 120 * (365 - d) / 365);
  near(ev({ rules: [{ cats: ['Comida'], rate: 5, until: C.addDays(TODAY, -1) }] }, { Comida: 1000 }).rewards, 120);
  near(ev({ until }, { Comida: 1000 }).rewards, 120 * d / 365);
  near(ev({ until: yr }, { Comida: 1000 }).rewards, 120);
});
test('Validación: enlaces inseguros, categorías repetidas, fechas futuras y porcentajes imposibles', () => {
  const v = x => T.validateCard(card(x)).length;
  assert.equal(v({}), 0); assert.ok(v({ url: 'http://x.mx' })); assert.ok(v({ url: 'javascript:alert(1)' })); assert.ok(v({ base: -1 })); assert.ok(v({ base: 101 })); assert.ok(v({ verified: C.addDays(TODAY, 1) }));
  assert.ok(v({ rules: [{ cats: ['Comida'], rate: 5 }, { cats: ['Comida'], rate: 3 }] })); assert.ok(v({ exclude: ['Comida'], rules: [{ cats: ['Comida'], rate: 5 }] })); assert.ok(v({ name: '' })); assert.ok(v({ waive: { type: 'gasto' } }));
});
test('Hábitos: solo meses completos, por cuenta y con reembolsos restados', () => {
  const s = state({ t1: { Comida: 3000 }, deb: { Renta: 9000 } }, { n: 3 });
  s.tx.push({ id: 'h', kind: 'gasto', acc: 't1', cat: 'Comida', amt: 99999, date: TODAY, ts: 9 }, { id: 'r', kind: 'reembolso', acc: 't1', cat: 'Comida', amt: 4000, date: ymAgo(1) + '-20', ts: 10 }, { id: 'm', kind: 'gasto', acc: 't1', cat: 'Viajes', amt: 1200, msi: 6, date: ymAgo(2) + '-20', ts: 11 }, { id: 'x', kind: 'gasto', del: 1, acc: 't1', cat: 'Comida', amt: 5e5, date: ymAgo(2) + '-20', ts: 12 });
  const h = T.habits(s); assert.equal(h.n, 3); near(h.months[2].all.Comida.n, 0); near(h.months[1].all.Comida.n, 2000); near(h.months[1].all.Viajes.msi, 1200); assert.ok(!h.months[0].all.Renta);
  near(h.monthly, (3000 + 2000 + 1200) / 3); near(T.habits(s, { base: 'todo' }).monthly, 9000 + 6200 / 3); near(T.habits(s, { base: 'todo', skip: ['Renta'] }).monthly, 6200 / 3);
});
test('Hábitos: el mes incompleto en que empezaste no cuenta; sin historial no se inventa', () => {
  const s = state({ t1: { Comida: 1000 } }, { n: 2 }); s.created = ymAgo(2) + '-08'; assert.equal(T.habits(s).n, 1);
  const e = C.emptyState(); assert.equal(T.habits(e).n, 0); assert.equal(T.compareCards(e).verdict, 'sin_habitos');
  R.setCfg(e, 'cardHabits', { Comida: 2000 }); assert.equal(T.habits(e).yearly, 24000); assert.equal(T.compareCards(e).verdict, 'sin_tarjetas');
});
test('Punto de equilibrio: 1.5% con $1,200 contra 1% sin anualidad = $240,000 al año', () => {
  const a = card({ base: 1.5, fee: 1200, feeIva: true }), b = card({}), m = flat({ Comida: 5000 }), x = T.breakEven(a, b, m);
  assert.equal(x.cross.length, 1); assert.equal(x.cross[0].dir, 'gana'); near(x.cross[0].spend, 240000, 5); near(x.now, -900);
  near(T.breakEven(a, null, m).cross[0].spend, 80000, 2);
});
test('Punto de equilibrio con tope: gana y luego vuelve a perder', () => {
  // A: 3% con tope de $300 al mes y $1,200 de anualidad; B: 1%. Gana desde 60,000 y pierde desde 240,000
  const x = T.breakEven(card({ base: 3, capMonth: 300, fee: 1200, feeIva: true }), card({}), flat({ Comida: 10000 }));
  assert.deepEqual(x.cross.map(c => c.dir), ['gana', 'pierde']); near(x.cross[0].spend, 60000, 3); near(x.cross[1].spend, 240000, 5);
});
test('No cambies nada: la tarjeta actual ya es la mejor', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1', base: 2 }); put(s, { name: 'Otra', base: 2.5, fee: 2000, feeIva: true });
  const r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); near(r.current.net, 1200); near(r.pick.diff, 0);
});
test('No cambies nada: la mejora existe pero no llega a tu mínimo', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1', base: 1 }); put(s, { name: 'Otra', base: 1.5 }); // +$300 al año = $25 al mes
  R.setCfg(s, 'payFull', true); assert.equal(T.compareCards(s).verdict, 'cambiar');
  R.setCfg(s, 'minGain', 30); const r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); assert.ok(/\$25 más al mes/.test(r.reasons[0]));
  R.setCfg(s, 'minGain', 25); assert.equal(T.compareCards(s).verdict, 'cambiar');
});
test('Cambiar: descuenta la anualidad que dejas y la que tomas', () => {
  const s = state({ t1: { Comida: 10000 } }); put(s, { name: 'Mía', acc: 't1', base: 1, fee: 1000, feeIva: true }); put(s, { name: 'Otra', base: 2, fee: 500, feeIva: true });
  const r = T.compareCards(s); assert.equal(r.verdict, 'cambiar'); near(r.current.net, 200); near(r.pick.net, 1900); near(r.pick.diff, 1700); near(r.pick.diffMonthly, 141.67); near(r.pick.drops[0].saves, 1000);
});
test('Combinar: dos tarjetas solo si cada una aporta; el reparto por categoría es el correcto', () => {
  const s = state({ t1: { Comida: 5000, Viajes: 5000 } }); put(s, { name: 'Mía', acc: 't1', base: 1 }); const v = put(s, { name: 'Viajera', base: 0, rules: [{ cats: ['Viajes'], rate: 5 }], fee: 600, feeIva: true });
  const r = T.compareCards(s); assert.equal(r.verdict, 'combinar'); assert.equal(r.pick.map.Viajes, v); assert.notEqual(r.pick.map.Comida, v); near(r.pick.net, 600 + 3000 - 600); near(r.pick.diff, 3000 - 1200);
});
test('Usar mejor las que ya tienes, sin contratar nada', () => {
  const s = state({ t1: { Comida: 4000, Gasolina: 4000 } }, { accounts: [{ id: 't2', name: 'Crédito Dos', type: 'credito', block: 'cotidiano' }] });
  put(s, { name: 'Uno', acc: 't1', base: 1 }); const b = put(s, { name: 'Dos', acc: 't2', base: 0, rules: [{ cats: ['Gasolina'], rate: 4 }] });
  const r = T.compareCards(s); assert.equal(r.verdict, 'usar_mejor'); near(r.current.net, 960); near(r.pick.net, 480 + 1920); assert.equal(r.pick.map.Gasolina, b); assert.equal(r.pick.news.length, 0);
});
test('Usar menos tarjetas: dejar una que cuesta y no aporta', () => {
  const s = state({ t1: { Comida: 4000 } }, { accounts: [{ id: 't2', name: 'Crédito Dos', type: 'credito', block: 'cotidiano' }] });
  put(s, { name: 'Uno', acc: 't1', base: 1 }); put(s, { name: 'Dos', acc: 't2', base: 1, fee: 800, feeIva: true });
  const r = T.compareCards(s); assert.equal(r.verdict, 'dejar'); near(r.pick.diff, 800); assert.equal(r.pick.drops[0].card.name, 'Dos');
});
test('Una tarjeta con deuda o meses pendientes no se puede dejar', () => {
  const s = state({ t1: { Comida: 4000 } }, { accounts: [{ id: 't2', name: 'Crédito Dos', type: 'credito', block: 'cotidiano', cutDay: 1, payDay: 20 }] });
  s.tx.push({ id: 'm', kind: 'gasto', acc: 't2', cat: 'Viajes', amt: 12000, msi: 24, date: ymAgo(1) + '-05', ts: 99 });
  put(s, { name: 'Uno', acc: 't1', base: 1, msiEarn: false }); put(s, { name: 'Dos', acc: 't2', base: 0, fee: 800, feeIva: true });
  const r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); assert.equal(r.locked[0].name, 'Dos'); assert.ok(r.plans.every(p => !p.drops.length)); assert.ok(r.reasons.some(x => /no se puede dejar todavía/.test(x)));
});
test('Primero la deuda: los intereses mandan sobre cualquier recompensa', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1', base: 1, carry: 8000, rate: 50 }); put(s, { name: 'Otra', base: 5 });
  const r = T.compareCards(s); assert.equal(r.verdict, 'primero_deuda'); near(r.current.interest, 4640); near(r.plans.at(-1).interest, 4640); assert.ok(/\$4,640/.test(r.reasons[0]));
  const q = state({ t1: { Comida: 5000 } }); put(q, { name: 'Mía', acc: 't1' }); R.setCfg(q, 'payFull', false); assert.equal(T.compareCards(q).verdict, 'primero_deuda');
});
test('Falta información: una tarjeta que usas sin condiciones, o sin anualidad', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Otra', base: 5 });
  assert.equal(T.compareCards(s).verdict, 'falta_informacion'); put(s, { name: 'Mía', acc: 't1', fee: null }); const r = T.compareCards(s); assert.equal(r.verdict, 'falta_informacion'); assert.ok(r.reasons.some(x => /Mía falta la anualidad/.test(x)));
});
test('Candidatas: sin requisitos, sin datos o vencidas no se recomiendan; por confirmar sí avisa', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1' });
  put(s, { name: 'No cumplo', base: 9, reqOk: false }); put(s, { name: 'Sin valor', reward: 'puntos', base: 50 }); put(s, { name: 'Terminada', base: 9, until: C.addDays(TODAY, -1) });
  let r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); assert.equal(r.skipped.length, 3);
  put(s, { name: 'Por confirmar', base: 3, reqOk: null, reqs: 'Ingreso de $20,000' }); r = T.compareCards(s); assert.equal(r.verdict, 'confirmar'); assert.equal(r.change, 'cambiar'); assert.ok(r.confirm.some(x => /Ingreso de \$20,000/.test(x)));
});
test('Datos viejos: avisa y no afirma que conviene', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1' }); put(s, { name: 'Otra', base: 3, verified: C.addDays(TODAY, -91) });
  assert.equal(T.compareCards(s).verdict, 'confirmar'); R.setCfg(s, 'cardStale', 120); assert.equal(T.compareCards(s).verdict, 'cambiar');
});
test('Gasto escrito a mano: no exagera el beneficio de cambiar', () => {
  const s = state({}, { accounts: [{ id: 't2', name: 'Dos', type: 'credito', block: 'cotidiano' }] }); R.setCfg(s, 'cardHabits', { Comida: 4000, Gasolina: 4000 });
  put(s, { name: 'Uno', acc: 't1' }); put(s, { name: 'Dos', acc: 't2', base: 0, rules: [{ cats: ['Gasolina'], rate: 4 }] });
  const r = T.compareCards(s); assert.equal(r.verdict, 'conservar'); near(r.current.net, 2400);
});
test('Escenarios: anualidad cobrada, bonos que terminan, puntos que bajan y saldo financiado', () => {
  const s = state({ t1: { Comida: 5000, Viajes: 5000 } }); put(s, { name: 'Mía', acc: 't1', base: 1 });
  put(s, { name: 'Viajera', reward: 'puntos', base: 10, pointValue: 0.1, rate: 50, rules: [{ cats: ['Viajes'], rate: 40 }], fee: 2000, feeIva: true, waive: { type: 'gasto', amt: 50000 } });
  // Hoy: 1,200. Viajera: 600 + 5,000×40%×0.1... = 40 puntos/$100 → 2,000 pts ×0.1 = $200 al mes
  const r = T.compareCards(s); near(r.pick.net, 600 + 2400); const x = T.stress(r), by = Object.fromEntries(x.rows.map(q => [q.id, q]));
  near(x.adv, 1800); near(by.anualidad.diff, -200); assert.equal(by.anualidad.ok, false); near(by.bonos.diff, 0); assert.equal(by.bonos.ok, false);
  const p = x.limits.find(l => l.id === 'punto'), used = r.pick.used.find(q => q.card.name === 'Viajera'); near(p.cards[0].value, 0.1 * (1 - 1800 / used.rewards), 0.0002);
  near(x.limits.find(l => l.id === 'saldo').balance, 1800 / 0.58);
});
test('Escenarios: si la misma tarjeta de puntos está en los dos lados, el cambio de valor cuenta en ambos', () => {
  const s = state({ t1: { Comida: 5000, Viajes: 5000 } }); put(s, { name: 'Puntos', acc: 't1', reward: 'puntos', base: 10, pointValue: 0.1 }); put(s, { name: 'Viajera', base: 0, rules: [{ cats: ['Viajes'], rate: 3 }] });
  const r = T.compareCards(s), x = T.stress(r); near(r.pick.diff, 1200); near(x.rows.find(q => q.id === 'puntos').diff, 1500); // si el punto baja, la otra gana más ventaja
  assert.ok(!x.limits.some(l => l.id === 'punto'));
});
test('El reparto encuentra lo mismo que probar todas las combinaciones (200 casos al azar)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, cats = ['Comida', 'Viajes', 'Gasolina', 'Ropa', 'Salud', 'Celular'];
  let worst = 0;
  for (let t = 0; t < 200; t++) {
    const s = state({ t1: Object.fromEntries(cats.map(c => [c, Math.round(rnd() * 8000)])) }, { n: 2 });
    put(s, { name: 'Mía', acc: 't1', base: Math.round(rnd() * 20) / 10 });
    for (let i = 0; i < 2; i++) put(s, { name: 'C' + i, base: Math.round(rnd() * 15) / 10, fee: Math.round(rnd() * 2000), feeIva: true, waive: rnd() > 0.5 ? { type: 'gasto', amt: 20000 + rnd() * 150000 } : null, capMonth: rnd() > 0.6 ? 100 + rnd() * 300 : null, rules: [{ cats: cats.filter(() => rnd() > 0.6), rate: 2 + rnd() * 5, capUnits: rnd() > 0.5 ? 50 + rnd() * 200 : null, over: 'base' }].filter(r => r.cats.length) });
    const r = T.compareCards(s), all = T.cards(s), m = T.habits(s).months.map(x => x.all); let best = -Infinity;
    for (let n = 0; n < 3 ** 6; n++) { let q = n; const map = cats.map(() => { const d = q % 3; q = (q - d) / 3; return d; }); const use = [...new Set(map)]; best = Math.max(best, use.reduce((x, i) => x + T.evalCard(all[i], m.map(mm => Object.fromEntries(cats.filter((c, j) => map[j] === i && mm[c]).map(c => [c, mm[c]])))).net, 0)); }
    worst = Math.max(worst, best - r.best.net);
  }
  near(worst, 0, 0.05);
});
test('¿Con cuál pago?: respeta lo que ya usaste del tope este mes y evita la que genera intereses', () => {
  const s = state({}, { accounts: [{ id: 't2', name: 'Dos', type: 'credito', block: 'cotidiano' }] }), d = C.monthOf(TODAY) + '-01';
  put(s, { name: 'Bono', acc: 't1', base: 0.5, rules: [{ cats: ['Restaurantes'], rate: 5, capUnits: 100, over: 'base' }] }); const two = put(s, { name: 'Fija', acc: 't2', base: 1.5 });
  let b = T.bestFor(s, { cat: 'Restaurantes', amt: 1000 }); assert.equal(b[0].card.name, 'Bono'); near(b[0].value, 50); near(b[1].value, 15);
  s.tx.push({ id: 'z', kind: 'gasto', acc: 't1', cat: 'Restaurantes', amt: 2000, date: d, ts: 5 }); b = T.bestFor(s, { cat: 'Restaurantes', amt: 1000 }); assert.equal(b[0].card.name, 'Fija'); near(b[1].value, 5);
  T.saveCard(s, { ...T.cards(s).find(c => c.id === two), carry: 500, rate: 40 }, two); assert.equal(T.bestFor(s, { cat: 'Restaurantes', amt: 1000 })[0].card.name, 'Bono');
});
test('Analizar no cambia ningún dato ni saldo', () => {
  const s = state({ t1: { Comida: 5000 } }); put(s, { name: 'Mía', acc: 't1' }); put(s, { name: 'Otra', base: 3 }); const a = JSON.stringify(s);
  const r = T.compareCards(s); T.stress(r); T.bestFor(s, { cat: 'Comida', amt: 100 }); assert.equal(JSON.stringify(s), a);
});
console.log(`\n${passed} pruebas pasaron`);
