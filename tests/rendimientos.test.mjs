// Fase 3B: motor de rendimientos (datos ficticios). Ejecutar: node tests/rendimientos.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import { merge, seal, open, deriveKey, newSalt } from '../js/sync.js';
let passed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const T = C.todayStr(), ago = n => C.addDays(T, -n);
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);
// Persona ficticia. known = se sabe el capital histórico
const base = ({ known = true, cash = 100000, days = 200, mode = 'nominal' } = {}) => {
  const s = C.emptyState(); s.setupDone = true; s.created = ago(days);
  s.accounts.push(
    { id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' },
    { id: 'aho', name: 'Ahorro personal', type: 'ahorro', block: 'ahorro' },
    { id: 'c1', name: 'Ahorro A', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 7, rateDate: ago(days), ...(known ? { capKnown: true } : { capUnknown: true }) },
    { id: 'bro', name: 'Bolsa', type: 'inversion', block: 'patrimonio' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 50000, date: ago(days) });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'c1', amt: cash, date: ago(days) });
  if (mode) R.setCfg(s, 'protectMode', mode); // sin elegir, la app protege el poder adquisitivo
  return s;
};
const interest = (s, amt, d = T) => C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt, date: d });
const buy = (s, tk, qty, amt, d = ago(100), fee = 0) => C.addTx(s, { kind: 'compra', acc: 'bro', ticker: tk, qty, amt, fee, date: d });
const price = (s, tk, p) => { s.prices[tk] = { price: p, cur: 'MXN', date: T }; };
const fund = (s, amt, d = ago(100)) => C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt, date: d });

await test('Capital histórico desconocido: no inventa margen y pide una referencia', () => {
  const s = base({ known: false }); interest(s, 2000);
  const d = R.distributable(s);
  assert.equal(d.available, null); assert.equal(d.status, 'pendiente'); assert.ok(d.missing[0].includes('capital de referencia'));
  assert.ok(R.reserve(s, 100).err);
  R.setReference(s, { capital: 102000 });
  const e = R.distributable(s);
  assert.equal(e.available, 0); assert.ok(e.limits.some(l => l.includes('desconocido')));
  interest(s, 500);
  assert.equal(R.distributable(s).available, 500); assert.equal(R.yields(s).sinceRef.cashed, 500);
});
await test('La referencia no cambia saldos, movimientos ni rendimiento histórico; queda en el historial', () => {
  const s = base(); interest(s, 3000, ago(50));
  const snap = JSON.stringify([s.tx, s.accounts, C.patrimony(s), C.patrimonyBreakdown(s)]), y = R.yields(s).generated;
  R.setReference(s, { capital: 100000, note: 'inicio' }); R.setReference(s, { capital: 103000 });
  assert.equal(JSON.stringify([s.tx, s.accounts, C.patrimony(s), C.patrimonyBreakdown(s)]), snap);
  assert.equal(R.yields(s).generated, y);
  assert.equal(R.refHistory(s).length, 2); assert.equal(R.activeRef(s).capital, 103000);
  R.clearReference(s); assert.equal(R.activeRef(s), null); assert.equal(R.refHistory(s).length, 3);
});
await test('Referencia con fecha pasada: separa rendimientos anteriores y posteriores', () => {
  const s = base({ known: false }); interest(s, 1000, ago(100)); interest(s, 400, ago(10));
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 5000, date: ago(20) });
  C.addTx(s, { kind: 'transfer', sub: 'retiro_capital', acc: 'c1', to: 'deb', amt: 2000, date: ago(15) });
  R.setReference(s, { date: ago(60), capital: 101000 });
  const y = R.yields(s).sinceRef;
  assert.deepEqual([y.generated, y.contributed, y.capitalOut, y.surplusBefore], [400, 5000, 2000, 0]);
  assert.equal(R.distributable(s).available, 400);
  assert.ok(R.setReference(s, { date: ago(400), capital: 1 }).errs.length);
  assert.ok(R.setReference(s, { date: C.addDays(T, 1), capital: 1 }).errs.length);
});
await test('Bajar la referencia no esconde pérdidas ni convierte capital conocido en ganancia', () => {
  const s = base(); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 400); // pérdida de 10,000
  assert.equal(R.distributable(s).available, 0);
  R.setReference(s, { capital: 90000 });
  const v = R.previewReference(s, { capital: 60000 });
  assert.equal(v.lowers, 30000); assert.ok(v.warns.length);
  R.setReference(s, { capital: 60000 });
  const d = R.distributable(s);
  assert.equal(d.basis, 'historico'); assert.equal(d.available, 0); assert.equal(d.surplus, -10000);
  assert.equal(d.vsPrevious[0].surplus, 0); assert.equal(R.yields(s).generated, -10000);
});
await test('Con historia desconocida, tampoco se reparte lo que sí se sabe que aportaste', () => {
  const s = base({ known: false });
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 20000, date: ago(5) });
  R.setReference(s, { capital: 1000 });
  assert.equal(R.distributable(s).available, 0); assert.equal(R.distributable(s).protected, 120000);
});
await test('Capital protegido mayor a la referencia', () => {
  const s = base({ known: false }); R.setReference(s, { capital: 90000, protect: 99000 });
  assert.equal(R.distributable(s).available, 0);
  R.setReference(s, { capital: 100000, protect: 101000 }); interest(s, 1500); assert.equal(R.distributable(s).available, 500);
  assert.ok(R.previewReference(s, { capital: 90000, protect: 50000 }).warns.length);
  assert.equal(R.protectedBase(s, R.previewReference(s, { capital: 90000, protect: 50000 }).ref).nominal, 101500);
});
await test('Ganancias no realizadas: son patrimonio pero no dinero para disfrutar', () => {
  const s = base(); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700);
  const d = R.distributable(s);
  assert.equal(d.surplus, 20000); assert.equal(d.unrealized, 20000); assert.equal(d.available, 0); assert.equal(d.status, 'no_realizado');
  C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 50, amt: 35000, date: T });
  assert.equal(R.distributable(s).available, 10000);
});
await test('Pérdidas primero: una pérdida pendiente descuenta y una ganancia pendiente no compensa', () => {
  const s = base(); fund(s, 60000); buy(s, 'AAA', 100, 30000); buy(s, 'BBB', 100, 30000); price(s, 'AAA', 350); price(s, 'BBB', 270);
  interest(s, 4000);
  const y = R.yields(s);
  assert.deepEqual([y.unrealizedGain, y.unrealizedLoss, y.generated], [5000, -3000, 6000]);
  assert.equal(R.distributable(s).available, 1000);
});
await test('Pérdidas realizadas se recuperan antes de repartir intereses', () => {
  const s = base(); fund(s, 30000); buy(s, 'AAA', 100, 30000);
  C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 100, amt: 25000, date: ago(10) });
  interest(s, 3000); assert.equal(R.distributable(s).available, 0);
  interest(s, 2500); assert.equal(R.distributable(s).available, 500);
  assert.equal(R.yields(s).realizedLoss, -5000);
});
await test('Dividendos, intereses, comisiones e ISR: todo suma exacto y una sola vez', () => {
  const s = base(); fund(s, 40000); buy(s, 'AAA', 100, 30000, ago(90), 100); price(s, 'AAA', 320);
  C.addTx(s, { kind: 'dividendo', acc: 'bro', ticker: 'AAA', amt: 600, date: ago(30) });
  C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 40, amt: 12800, fee: 50, date: ago(20) });
  interest(s, 1500, ago(5)); R.addCost(s, { acc: 'c1', sub: 'isr', amt: 120, date: ago(5) }); R.addCost(s, { acc: 'c1', sub: 'comision_cta', amt: 30, date: ago(5) });
  const y = R.yields(s);
  assert.deepEqual([y.interest, y.dividends, y.taxes, y.fees, y.adj], [1500, 600, 120, 180, 0]);
  near(y.realizedGain, 12750 - 30100 * 0.4); near(y.unrealizedGain, 60 * 320 - 30100 * 0.6);
  near(y.generated, y.interest + y.dividends + y.realizedGain + y.realizedLoss + y.unrealizedGain + y.unrealizedLoss - y.taxes - 30);
  near(y.market, y.realizedGain + y.unrealizedGain);
  near(R.distributable(s).available, 1500 + 600 + y.realizedGain - 150);
  assert.equal(C.monthStats(s, C.monthOf(ago(5))).expense, 0); // no son gasto personal
});
await test('Ajuste sin clasificar: no se presenta como rendimiento repartible; si es negativo sí descuenta', () => {
  const s = base(); C.addTx(s, { kind: 'ajuste', sub: 'conciliacion', acc: 'c1', amt: 800, date: T });
  const d = R.distributable(s); assert.equal(d.available, 0); assert.equal(d.unclassified, 800);
  const z = base(); interest(z, 1000); C.addTx(z, { kind: 'ajuste', sub: 'conciliacion', acc: 'c1', amt: -300, date: T });
  assert.equal(R.distributable(z).available, 700);
});
await test('Reservar no mueve dinero ni crea ingreso, y no se puede repartir dos veces lo mismo', () => {
  const s = base(); interest(s, 1000);
  const tx = s.tx.length, v = C.blockTotals(s).neto;
  assert.ok(R.reserve(s, 600).reserve);
  assert.equal(s.tx.length, tx); assert.equal(C.blockTotals(s).neto, v);
  assert.equal(R.distributable(s).available, 400);
  assert.ok(R.reserve(s, 500).err); R.reserve(s, 400); assert.equal(R.distributable(s).status, 'reservado');
  R.release(s, 250); assert.equal(R.distributable(s).available, 250); assert.equal(R.reserved(s).left, 750);
});
await test('Retiros repetidos: nunca suman más que el rendimiento; después es gasto normal', () => {
  const s = base(); interest(s, 1000); R.reserve(s, 300);
  const net = C.blockTotals(s).neto;
  const w = R.withdraw(s, { acc: 'c1', to: 'deb', amt: 500 });
  assert.equal(w.saved.fromReserve, 300); assert.equal(R.reserved(s).left, 0); assert.equal(R.distributable(s).available, 500);
  assert.equal(C.blockTotals(s).neto, net);
  const m = C.monthStats(s, C.monthOf(T)); assert.deepEqual([m.income, m.expense], [0, 0]);
  R.withdraw(s, { acc: 'c1', to: 'deb', amt: 500 });
  assert.equal(R.distributable(s).available, 0);
  const x = R.withdraw(s, { acc: 'c1', to: 'deb', amt: 1 }); assert.ok(x.errs[0].includes('reduciría')); assert.equal(x.touches, 1);
  C.addTx(s, { kind: 'gasto', acc: 'deb', amt: 700, cat: 'Viajes', date: T });
  assert.equal(C.monthStats(s, C.monthOf(T)).expense, 700); assert.equal(R.distributable(s).available, 0);
  assert.equal(R.yields(s).generated, 1000); assert.equal(R.yields(s).withdrawn, 1000);
  C.deleteTx(s, w.saved.id); assert.equal(R.reserved(s).left, 300); assert.equal(R.distributable(s).available, 200); // borrar el retiro regresa la reserva
});
await test('Una pérdida después de reservar deja la reserva descubierta y se avisa', () => {
  const s = base(); interest(s, 1000); R.reserve(s, 1000);
  R.addCost(s, { acc: 'c1', sub: 'comision_cta', amt: 400 });
  const d = R.distributable(s); assert.equal(d.reserveShort, 400); assert.equal(d.available, 0);
  assert.equal(R.checkWithdraw(s, { acc: 'c1', to: 'deb', amt: 1000 }).touches, 400);
});
await test('Transferencias entre bloques e internas no son rendimiento', () => {
  const s = base(); fund(s, 10000);
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 7000, date: T });
  C.addTx(s, { kind: 'transfer', sub: 'retiro_capital', acc: 'c1', to: 'aho', amt: 3000, date: T });
  assert.equal(R.yields(s).generated, 0); assert.equal(R.distributable(s).available, 0);
  assert.equal(R.distributable(s).protected, 104000);
  assert.ok(R.checkWithdraw(s, { acc: 'c1', to: 'bro', amt: 10 }).errs.length);
});
await test('Efectivo: no se reparte más de lo que está líquido', () => {
  const s = base({ cash: 10000 }); s.accounts[2].liq = 'congelada'; interest(s, 2000);
  const d = R.distributable(s); assert.equal(d.available, 0); assert.equal(d.status, 'sin_efectivo'); assert.ok(d.cappedByCash);
});
await test('Inflación: proteger poder adquisitivo sube el capital protegido y sin el dato no se calcula', () => {
  const s = base({ days: 365 }); interest(s, 6000); R.setCfg(s, 'protectMode', 'real');
  assert.equal(R.distributable(s).available, null);
  s.settings.infl = { pct: 4, date: T };
  near(R.distributable(s).available, 2000, 0.02); near(R.distributable(s).protected, 104000);
  R.setCfg(s, 'protectMode', 'nominal'); assert.equal(R.distributable(s).available, 6000); near(R.reinvestNeed(s).need, 4000);
  R.setCfg(s, 'taxReserve', 500); assert.equal(R.distributable(s).available, 5500);
});
await test('Inflación sobre una referencia: cada aportación se actualiza desde que entró', () => {
  const s = base({ known: false, days: 400 }); s.settings.infl = { pct: 10, date: T }; R.setCfg(s, 'protectMode', 'real');
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 10000, date: T });
  interest(s, 20000); R.setReference(s, { date: ago(365), capital: 100000 });
  near(R.distributable(s).protected, 120000, 0.05); near(R.distributable(s).available, 10000, 0.05);
});
await test('Referencia con ganancias no realizadas incluidas: no se descuentan dos veces ni se reparten después', () => {
  const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700); // valor 120,000
  R.setReference(s, { capital: 120000 });
  assert.equal(R.distributable(s).available, 0); interest(s, 1000);
  // el piso conocido no aplica aquí: no hay capital conocido
  assert.equal(R.distributable(s).available, 1000);
  price(s, 'AAA', 800); assert.equal(R.distributable(s).available, 1000);  // subida nueva = no realizada
  C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 50, amt: 40000, date: T });
  assert.equal(R.distributable(s).available, 6000); // solo lo ganado después de la referencia en lo vendido
  price(s, 'AAA', 600); assert.equal(R.distributable(s).available, 1000 + 5000 - 5000);
});
await test('Desglosar la casa de bolsa o completar el capital después no crea margen falso', () => {
  const s = base({ known: false });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'bro', amt: 20000, date: ago(30) }); s.accounts[3].capUnknown = true;
  R.setReference(s, { capital: 120000 });
  C.splitBalance(s, 'bro', { fx: 20, usdCash: 0, mxnCash: 2000, rows: [{ ticker: 'AAA', cls: 'accion', market: 'EE.UU.', qty: 9, priceUSD: 100, avgUSD: 50, fxBuy: 18 }] });
  assert.equal(R.distributable(s).available, 0);
  const ini = s.tx.find(t => t.acc === 'c1' && t.sub === 'inicial'); C.updateTx(s, ini.id, { amt: 80000 });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial_rend', acc: 'c1', amt: 20000, date: ini.date }); delete s.accounts[2].capUnknown;
  assert.equal(R.distributable(s).available, 0);
  // Registrar tarde una aportación vieja tampoco es ganancia
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 5000, date: ago(150) });
  assert.equal(R.distributable(s).available, 0);
});
await test('Efecto cambiario separado; dólares en efectivo no cuentan como pesos disponibles', () => {
  const s = base(); fund(s, 20000); s.fx.USD = { rate: 20, date: T }; s.assets.USD = { cls: 'efectivo', cur: 'USD' };
  C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 18000, usd: 1000, date: ago(50) });
  const y = R.yields(s); assert.equal(y.fx, 2000); assert.equal(y.generated, 2000); assert.equal(R.distributable(s).available, 0);
  const w = R.working(s); assert.equal(w.invested, 0); assert.equal(w.idle, 22000);
});
await test('Indicadores: confirmado y estimado van separados; tope sin tasa conocida no se supone', () => {
  const s = base(); const a = s.accounts[2]; Object.assign(a, { limit: 40000 }); interest(s, 500, T);
  let w = R.working(s); assert.equal(w.earning, 40000); assert.equal(w.unknown, 60500); assert.equal(w.est.yearly, 2800); near(w.est.daily, 7.67);
  a.rateOver = 2; w = R.working(s); assert.equal(w.earning, 100500); near(w.est.yearly, 2800 + 1210);
  assert.equal(R.confirmedBetween(s, T, T).total, 500); assert.equal(R.confirmedBetween(s, ago(20), ago(1)).total, 0);
  a.rate = null; a.rateHist = []; assert.equal(R.working(s).est, null);
});
await test('Cambio de tasa: la estimación usa la vigente y no toca lo confirmado', () => {
  const s = base(); C.setRate(s.accounts[2], 10, T); assert.equal(R.working(s).est.yearly, 10000);
  C.setRate(s.accounts[2], 3, C.addDays(T, 5)); assert.equal(R.working(s).est.yearly, 10000); assert.equal(R.yields(s).generated, 0);
});
await test('Escenarios: reinversión total, parcial y costo de oportunidad verificables', () => {
  const p = { start: 110000, available: 10000, annualPct: 8, inflPct: 4, years: 20, protectedCap: 100000 };
  const x = R.scenarios(p, 50); assert.deepEqual(x.map(r => r.reinvest), [100, 90, 80, 70, 50]);
  near(x[0].at[0].v, 118800); near(x[0].at[3].v, 110000 * 1.08 ** 20, 1); assert.equal(x[0].at[3].cost, 0);
  assert.deepEqual([x[2].now, x[2].stays], [2000, 8000]);
  // 80/20: patrimonio + disfrutado + costo neto = reinvertir todo
  for (const r of x) for (const q of r.at) near(q.v + q.enjoyed + q.costNet, x[0].at.find(z => z.y === q.y).v, 0.05);
  const rm = 1.08 ** (1 / 12) - 1; near(x[2].at[1].v, 108000 * (1 + rm * 0.8) ** 60, 0.5);
  for (let i = 1; i < 5; i++) assert.ok(x[i].at[3].v < x[i - 1].at[3].v);
  near(x[0].at[3].compound, 110000 * 1.08 ** 20 - 110000 - 110000 * rm * 240, 1);
  near(x[0].at[3].real, 110000 * 1.08 ** 20 / 1.04 ** 20, 1);
});
await test('Escenarios: con rendimiento negativo no se reparte y se avisa si baja del capital protegido', () => {
  const x = R.simulate({ start: 100000, available: 0, enjoyPct: 30, annualPct: -5, years: 5, protectedCap: 100000 });
  assert.equal(x.pts.at(-1).enjoyed, 0); assert.equal(x.pts.at(-1).keeps, false);
  const y = R.simulate({ start: 100000, enjoyPct: 100, annualPct: 6, inflPct: 4, years: 10, protectedCap: 100000, protectMode: 'real' });
  assert.ok(y.pts.at(-1).keeps); near(y.pts.at(-1).real, 100000, 1); assert.ok(y.pts.at(-1).enjoyed > 0);
  assert.equal(R.yearsTo(200000, { start: 100000, annualPct: 8 }), 10); assert.equal(R.yearsTo(200000, { start: 100000, annualPct: 0 }), null);
});
await test('Compatibilidad 1.8: datos sin el motor nuevo funcionan igual y viajan cifrados', async () => {
  const s = base(); interest(s, 900); delete s.wealth;
  const before = JSON.stringify(s);
  assert.equal(R.distributable(s).available, null); assert.equal(R.distributable(s, T, 'nominal').available, 900); R.yields(s); R.working(s); R.reserved(s);
  assert.equal(JSON.stringify(s), before);           // leer no modifica
  const salt = newSalt(), key = await deriveKey('contraseña ficticia', salt);
  R.setCfg(s, 'protectMode', 'nominal'); R.setReference(s, { capital: 100900 }); interest(s, 300); assert.ok(R.reserve(s, 200).reserve);
  const box = await seal(s, key, salt);
  assert.ok(!/reserves|refs|Ahorro A/.test(box)); assert.deepEqual(await open(box, key), JSON.parse(JSON.stringify(s)));
});
await test('Sincronización: referencias y reservas de dos dispositivos se conservan', () => {
  const a = base(), copy = () => JSON.parse(JSON.stringify(a)); interest(a, 1000, ago(1));
  const b = copy(), old = copy(); delete old.wealth; // un dispositivo que sigue en 1.8
  R.setReference(a, { capital: 100000, date: ago(2) }); R.reserve(a, 100); R.setCfg(a, 'isr', 0.9); a.savedAt = 5;
  R.reserve(b, 200); R.setCfg(b, 'udi', 8.5); b.savedAt = 9; old.savedAt = 20;
  const m = merge(a, b), n = merge(b, a);
  assert.equal(R.reserved(m).left, 300); assert.equal(R.activeRef(m).capital, 100000); assert.deepEqual([R.cfg(m, 'isr'), R.cfg(m, 'udi')], [0.9, 8.5]);
  assert.deepEqual(m.wealth, n.wealth);
  assert.equal(R.reserved(merge(m, old)).left, 300); assert.equal(R.reserved(merge(old, m)).left, 300);
  assert.equal(R.distributable(m).available, 700);
});
// ----- Casos hallados en la revisión independiente -----
await test('Revisión: retiros con fecha futura no reparten varias veces lo mismo', () => {
  const s = base(); interest(s, 1000);
  assert.ok(R.withdraw(s, { acc: 'c1', to: 'deb', amt: 1000, date: C.addDays(T, 1) }).errs[0].includes('futura'));
  C.addTx(s, { kind: 'transfer', sub: 'retiro_rend', acc: 'c1', to: 'deb', amt: 1000, date: C.addDays(T, 5) }); // capturado por otra pantalla
  assert.equal(R.distributable(s).available, 0);
});
await test('Revisión: vender y recomprar no convierte ganancias no realizadas en disponibles', () => {
  const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700); R.setReference(s, { capital: 120000 });
  C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 100, amt: 70000, date: T }); buy(s, 'AAA', 100, 70000, T); price(s, 'AAA', 900);
  const d = R.distributable(s); assert.equal(d.available, 0); assert.equal(d.unrealized, 20000);
});
await test('Revisión: recuperarse de una pérdida sin vender no es efectivo; si ya estaba en la referencia no se castiga', () => {
  const mk = cap => { const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 400); R.setReference(s, { capital: cap }); price(s, 'AAA', 500); return s; };
  const a = mk(90000); assert.equal(R.distributable(a).available, 0); C.addTx(a, { kind: 'venta', acc: 'bro', ticker: 'AAA', qty: 100, amt: 50000, date: T }); assert.equal(R.distributable(a).available, 10000);
  const b = mk(100000); interest(b, 1000); assert.equal(R.distributable(b).available, 1000);
});
await test('Revisión: operación en dólares sin tipo de cambio deja el disponible sin determinar', () => {
  const s = base(); fund(s, 40000); s.fx.USD = { rate: 20, date: T };
  const U = x => C.addTx(s, { acc: 'bro', cur: 'USD', date: ago(20), amt: 0, ...x });
  C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 40000, usd: 2000, date: ago(30) });
  U({ kind: 'compra', ticker: 'ZZ', qty: 10, usd: 2000 }); U({ kind: 'venta', ticker: 'ZZ', qty: 10, usd: 2000 }); R.setReference(s, { capital: 100000 });
  U({ kind: 'compra', ticker: 'YY', qty: 10, usd: 2000, date: T }); s.prices.YY = { price: 300, cur: 'USD', date: T };
  const d = R.distributable(s); assert.ok(!(d.available > 0)); assert.ok(d.available === null && d.missing[0].includes('YY'));
});
await test('Revisión: misma acción en bloques distintos no infla el patrimonio disponible', () => {
  const s = base(); s.accounts.push({ id: 'b2', name: 'Bolsa personal', type: 'inversion', block: 'ahorro' }); fund(s, 1000); buy(s, 'AAA', 1, 1000); price(s, 'AAA', 1000);
  C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'deb', to: 'b2', amt: 10000, date: T }); C.addTx(s, { kind: 'compra', acc: 'b2', ticker: 'AAA', qty: 10, amt: 10000, date: T });
  assert.equal(R.distributable(s).available, null);
});
await test('Revisión: escenarios no reparten hasta recuperar el capital protegido', () => {
  const x = R.simulate({ start: 90000, enjoyPct: 30, annualPct: 8, years: 3, protectedCap: 100000 });
  assert.equal(x.pts[1].enjoyed, 0); assert.ok(x.pts[3].enjoyed > 0 && x.pts[3].keeps);
  const r = R.scenarios({ start: 100000, annualPct: 8, inflPct: 4, years: 1, protectedCap: 100000, protectMode: 'real' }, 0);
  assert.ok(r.at(-1).at[0].compound < r[0].at[0].compound && r[0].at[0].compound < 400);
});
await test('Revisión: borrar y restaurar un retiro no se come una reserva nueva', () => {
  const s = base(); interest(s, 1000); R.reserve(s, 300); const w = R.withdraw(s, { acc: 'c1', to: 'deb', amt: 300 }).saved;
  C.deleteTx(s, w.id); R.release(s, 300); C.restoreTx(s, w.id); R.reserve(s, 300);
  assert.equal(R.reserved(s).left, 300); assert.equal(R.distributable(s).available, 400);
});
await test('Revisión: un reembolso sin gasto previo es dinero que entró, no rendimiento', () => {
  const s = base(); C.addTx(s, { kind: 'reembolso', acc: 'c1', amt: 500, cat: 'Viajes', date: T }); assert.equal(R.distributable(s).available, 0);
  const z = base({ known: false }); R.setReference(z, { capital: 100000 }); C.addTx(z, { kind: 'reembolso', acc: 'c1', amt: 500, cat: 'Viajes', date: T }); assert.equal(R.distributable(z).available, 0);
});
await test('Revisión: proteger más que la referencia no descuenta dos veces', () => {
  const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700); R.setReference(s, { capital: 100000, protect: 120000 }); interest(s, 1000);
  assert.equal(R.distributable(s).available, 1000);
});
await test('Revisión: tras un reinicio en otro dispositivo no se pierden referencias ni reservas nuevas', () => {
  const a = base(); const b = JSON.parse(JSON.stringify(a)); a.resetAt = C.now(); R.setReference(b, { capital: 100000 }); interest(b, 1000); R.reserve(b, 200);
  for (const m of [merge(a, b), merge(b, a)]) { assert.equal(R.reserved(m).left, 200); assert.equal(R.activeRef(m).capital, 100000); }
});
// ----- Verificaciones finales antes de publicar 1.9 -----
const sell = (s, tk, qty, amt) => C.addTx(s, { kind: 'venta', acc: 'bro', ticker: tk, qty, amt, date: T });
await test('Final 1: bajar el capital protegido no crea rendimiento ni dinero disponible', () => {
  for (const known of [true, false]) for (const extra of [0, 4000]) {
    const s = base({ known }); interest(s, extra || 1, ago(3)); if (!extra) s.tx.pop();
    R.setReference(s, { capital: 100000 + extra }); interest(s, 700);
    const y = R.yields(s).generated; assert.equal(R.distributable(s).available, 700);
    for (const capital of [90000, 50000, 1]) {
      const v = R.previewReference(s, { capital }); assert.ok(v.lowers > 0 && v.below > 0 && v.warns.some(w => w.includes('no son rendimiento nuevo')));
      R.setReference(s, { capital, protect: capital > 1 ? 10 : null });
      assert.equal(R.yields(s).generated, y); assert.equal(R.yields(s).sinceRef.generated, 0); assert.equal(R.distributable(s).available, 0);
      assert.ok(R.reserve(s, 1).err); assert.ok(R.withdraw(s, { acc: 'c1', to: 'deb', amt: 1 }).errs.length);
    }
    interest(s, 50); assert.equal(R.distributable(s).available, 50); // solo lo nuevo
  }
  // Un ajuste sin explicar tampoco se vuelve disponible bajando la referencia
  const s = base({ known: false }); C.addTx(s, { kind: 'ajuste', sub: 'conciliacion', acc: 'c1', amt: 800, date: T }); R.setReference(s, { capital: 100000 }); assert.equal(R.distributable(s).available, 0);
});
await test('Final 2: vender una plusvalía anterior a la referencia no es rendimiento nuevo', () => {
  for (const known of [true, false]) for (const cap of [120000, 100000]) {
    const s = base({ known }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700); R.setReference(s, { capital: cap });
    sell(s, 'AAA', 100, 70000); let z = R.yields(s).sinceRef;
    assert.deepEqual([R.distributable(s).available, z.generated, z.cashed, z.prior, z.cashedNew], [0, 0, 20000, 20000, 0]);
    const p = base({ known }); fund(p, 50000); buy(p, 'AAA', 100, 50000); price(p, 'AAA', 700); R.setReference(p, { capital: cap }); price(p, 'AAA', 750);
    sell(p, 'AAA', 40, 30000); z = R.yields(p).sinceRef;                       // 40 títulos: 2,000 nuevos, 8,000 anteriores
    assert.deepEqual([R.distributable(p).available, z.cashed, z.prior, z.cashedNew], [2000, 10000, 8000, 2000]);
  }
  // Fecha pasada: sin precio de entonces, la ganancia de la venta queda aparte y no disponible
  const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 700); R.setReference(s, { capital: 100000, date: ago(10) }); sell(s, 'AAA', 100, 70000); interest(s, 100);
  const d = R.distributable(s); assert.equal(d.available, 100); assert.equal(d.quality, 'parcial'); assert.equal(R.yields(s).sinceRef.cashedNew, null);
});
await test('Final 3: recuperar una pérdida anterior se distingue del resultado total', () => {
  const s = base({ known: false }); fund(s, 50000); buy(s, 'AAA', 100, 50000); price(s, 'AAA', 400); R.setReference(s, { capital: 90000 }); price(s, 'AAA', 460);
  let y = R.yields(s); assert.deepEqual([y.generated, y.sinceRef.generated, y.sinceRef.recovered], [-4000, 6000, 6000]); assert.equal(R.distributable(s).available, 0);
  sell(s, 'AAA', 100, 46000); y = R.yields(s);
  assert.deepEqual([y.realizedLoss, y.generated, y.sinceRef.cashed, y.sinceRef.prior, y.sinceRef.cashedNew, y.sinceRef.recovered], [-4000, -4000, -4000, -10000, 6000, 6000]);
  assert.ok(R.distributable(s).limits.some(l => l.includes('pérdidas anteriores')));
  const k = base(); fund(k, 50000); buy(k, 'AAA', 100, 50000); price(k, 'AAA', 400); R.setReference(k, { capital: 90000 }); sell(k, 'AAA', 100, 46000);
  assert.equal(R.distributable(k).available, 0);                                // con capital conocido, primero se recupera todo
});
await test('Final 4: lo que una cuenta estima no es efectivo, ni confirmado, ni disponible', () => {
  const s = base({ known: false }); R.setReference(s, { capital: 100000, date: ago(150) }); s.accounts[2].calc = 'diaria';
  assert.ok(R.working(s).est.yearly > 0); assert.equal(R.confirmedBetween(s, '0000-01-01', T).total, 0);
  assert.deepEqual([R.yields(s).generated, C.patrimony(s).value, R.distributable(s).available], [0, 100000, 0]); assert.ok(R.reserve(s, 1).err);
});
await test('Final 5 y 8: reservar no duplica patrimonio y lo reservado o retirado no se vuelve a repartir', () => {
  const s = base({ known: false }); R.setReference(s, { capital: 100000 }); interest(s, 1000);
  const all = () => [C.patrimony(s).value, C.balances(s).c1, C.balances(s).deb, R.yields(s).generated], x = all();
  R.reserve(s, 600); assert.deepEqual(all(), x); assert.equal(R.distributable(s).available, 400); assert.ok(R.reserve(s, 401).err);
  R.withdraw(s, { acc: 'c1', to: 'deb', amt: 600 }); assert.deepEqual(all(), [100400, 100400, 50600, 1000]);
  assert.equal(R.distributable(s).available, 400); R.withdraw(s, { acc: 'c1', to: 'deb', amt: 400 }); assert.equal(R.distributable(s).available, 0);
  assert.ok(R.withdraw(s, { acc: 'c1', to: 'deb', amt: 1 }).errs.length);
});
await test('Final 6: cada aportación se protege de la inflación desde su propia fecha', () => {
  const s = base({ known: false, days: 800, mode: null }); s.settings.infl = { pct: 10, date: T }; R.setReference(s, { capital: 100000, date: ago(730) });
  const put = (amt, d, x = {}) => C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt, date: d, ...x });
  put(10000, ago(365)); put(10000, T);
  near(R.protectedBase(s, R.activeRef(s), T, 10).index, 21000 + 1000 + 0, 0.05);
  // El mismo día de la referencia, pero después de guardarla: también se protege desde ese día
  const z = base({ known: false, mode: null }); z.settings.infl = { pct: 10, date: T }; R.setReference(z, { capital: 100000 });
  C.addTx(z, { kind: 'transfer', sub: 'inversion', acc: 'deb', to: 'c1', amt: 20000, date: T });
  near(R.protectedBase(z, R.activeRef(z), C.addDays(T, 365), 10).index, 12000, 0.05); assert.equal(R.protectedBase(z, R.activeRef(z), T, 10).index, 0);
});
await test('Final 7: sin inflación, impuestos o tipo de cambio el resultado dice pendiente, estimado o parcial', () => {
  const s = base({ mode: null }); interest(s, 1000); let d = R.distributable(s);
  assert.deepEqual([d.mode, d.available, d.quality], ['real', null, 'pendiente']); assert.ok(d.missing[0].includes('inflación'));
  assert.equal(R.distributable(s, T, 'nominal').available, 1000);              // la protección nominal se puede consultar
  s.settings.infl = { pct: 0.1, date: T }; assert.equal(R.distributable(s).quality, 'estimado');
  R.setCfg(s, 'protectMode', 'nominal'); d = R.distributable(s); assert.equal(d.quality, 'estimado'); assert.ok(d.limits.some(l => l.includes('antes de impuestos')));
  R.setCfg(s, 'taxReserve', 0); assert.equal(R.distributable(s).quality, 'completo');
  fund(s, 20000); C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 20000, usd: 1000, date: ago(5) }); s.fx = {}; d = R.distributable(s);
  assert.equal(d.quality, 'parcial'); assert.equal(R.yields(s).estimated, true);
  s.fx = { USD: { rate: 20, date: ago(30) } }; assert.equal(R.distributable(s).quality, 'parcial'); s.fx.USD.date = T; assert.equal(R.distributable(s).quality, 'completo');
});
await test('Final: la app no establece ninguna referencia por su cuenta', () => {
  const s = base({ known: false, mode: null }); R.distributable(s); R.yields(s); R.working(s); R.reinvestNeed(s); assert.equal(R.activeRef(s), null); assert.equal(R.refHistory(s).length, 0);
});
console.log(`\n${passed} pruebas pasaron`);
