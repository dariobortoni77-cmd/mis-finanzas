// Pruebas del motor contable. Ejecutar: node tests/ledger.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { parse } from '../js/parser.js';
import { canIBuy, recommendations, spendingInsights } from '../js/insights.js';

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };

function setup() {
  const s = C.emptyState();
  s.created = '2026-11-01';
  const acc = (id, name, type, block, extra = {}) => s.accounts.push({ id, name, type, block, inst: extra.inst || '', ...extra });
  acc('deb', 'Nu débito', 'debito', 'cotidiano', { inst: 'Nu' });
  acc('tdc', 'Nu crédito', 'credito', 'cotidiano', { inst: 'Nu', payDay: 20, cutDay: 5 });
  acc('efe', 'Efectivo', 'efectivo', 'cotidiano');
  acc('aho', 'Cajita Ahorro', 'ahorro', 'ahorro', { inst: 'Nu' });
  acc('caj', 'Cajita Nu', 'ahorro', 'patrimonio', { inst: 'Nu', rate: 10 });
  acc('gbm', 'GBM', 'inversion', 'patrimonio', { inst: 'GBM' });
  acc('fuel', 'FuelNow', 'negocio', 'patrimonio');
  const ini = (a, amt) => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: a, amt, date: '2026-11-01' });
  ini('deb', 5000); ini('caj', 300000); ini('gbm', 50000);
  s.recurring.push({ id: 'r1', name: 'Sueldo', kind: 'ingreso', cat: 'Sueldo', amt: 7500, acc: 'deb', freq: 'monthly', day: 15, active: true, start: '2026-11-01' });
  s.recurring.push({ id: 'r2', name: 'Mamá', kind: 'ingreso', cat: 'Apoyo familiar', amt: 2500, acc: 'deb', freq: 'weekly', day: 1, active: true, start: '2026-11-01' });
  s.recurring.push({ id: 'r3', name: 'Gimnasio', kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'tdc', freq: 'monthly', day: 3, active: true, start: '2026-11-01' });
  return s;
}

test('Saldos iniciales no son ingresos', () => {
  const s = setup();
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.income, 0);
  assert.equal(C.blockTotals(s, '2026-11-01').patrimonio, 350000);
});

test('Recibir sueldo y depósitos semanales', () => {
  const s = setup();
  C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', amt: 7500, acc: 'deb', date: '2026-11-15' });
  C.addTx(s, { kind: 'ingreso', cat: 'Apoyo familiar', amt: 2500, acc: 'deb', date: '2026-11-02' });
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.income, 10000);
  assert.equal(C.balances(s)['deb'], 15000);
});

test('Mes con cinco depósitos semanales (diciembre 2025 tiene 5 lunes)', () => {
  const r = { kind: 'ingreso', freq: 'weekly', day: 1, active: true, amt: 2500 };
  assert.equal(C.occurrences(r, '2025-12-01', '2025-12-31').length, 5);
  assert.equal(C.occurrences(r, '2026-11-01', '2026-11-30').length, 5);
  assert.equal(C.occurrences(r, '2026-12-01', '2026-12-31').length, 4);
});

test('Compra con tarjeta y pago posterior: sin doble conteo', () => {
  const s = setup();
  const before = C.available(s, '2026-11-10');
  C.addTx(s, { kind: 'gasto', cat: 'Ropa', amt: 3000, acc: 'tdc', date: '2026-11-10' });
  const afterBuy = C.available(s, '2026-11-10');
  assert.equal(r(before.now - afterBuy.now), 3000);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 3000, acc: 'deb', to: 'tdc', date: '2026-11-10' });
  const afterPay = C.available(s, '2026-11-10');
  assert.equal(afterPay.now, afterBuy.now, 'pagar la tarjeta no cambia el disponible');
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.expense, 3000, 'el gasto cuenta una sola vez');
  assert.equal(C.balances(s)['tdc'], 0);
});

test('Transferencias entre cuentas propias no son ingreso ni gasto', () => {
  const s = setup();
  C.addTx(s, { kind: 'transfer', amt: 1000, acc: 'deb', to: 'efe', date: '2026-11-05' });
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.income, 0); assert.equal(m.expense, 0);
});

test('Depositar efectivo propio no es ingreso', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'efe', amt: 500, date: '2026-11-01' });
  C.addTx(s, { kind: 'transfer', sub: 'deposito_efectivo', amt: 500, acc: 'efe', to: 'deb', date: '2026-11-06' });
  assert.equal(C.monthStats(s, '2026-11').income, 0);
  assert.equal(C.balances(s)['deb'], 5500);
});

test('Mover dinero a la Cajita de ahorro no es gasto y cuenta como ahorro', () => {
  const s = setup();
  C.addTx(s, { kind: 'transfer', sub: 'ahorro', amt: 2000, acc: 'deb', to: 'aho', date: '2026-11-06' });
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.expense, 0); assert.equal(m.saved, 2000);
  assert.equal(C.blockTotals(s).ahorro, 2000);
});

test('Intereses y retiro de rendimientos', () => {
  const s = setup();
  C.addTx(s, { kind: 'rendimiento', amt: 2500, acc: 'caj', date: '2026-11-30' });
  let p = C.patrimony(s, '2026-11-30');
  assert.equal(p.value, 352500); assert.equal(p.returns, 2500); assert.equal(p.withdrawable, 2500);
  C.addTx(s, { kind: 'transfer', sub: 'retiro_rend', amt: 2000, acc: 'caj', to: 'deb', date: '2026-12-01' });
  p = C.patrimony(s, '2026-12-01');
  assert.equal(p.returns, 2500, 'los rendimientos retirados siguen contando como generados');
  assert.equal(p.withdrawable, 500);
  assert.equal(p.netContrib, 350000);
  assert.equal(C.monthStats(s, '2026-12').income, 0, 'retirar rendimientos no es ingreso personal');
});

test('Comprar y vender inversiones: ganancia realizada correcta', () => {
  const s = setup();
  C.addTx(s, { kind: 'compra', ticker: 'NVDA', qty: 10, amt: 30000, fee: 0, acc: 'gbm', date: '2026-11-02' });
  C.addTx(s, { kind: 'compra', ticker: 'NVDA', qty: 10, amt: 34000, fee: 0, acc: 'gbm', date: '2026-11-03' }).amt;
  // gbm: 50000 − 64000 → saldo negativo indicaría error; damos aportación
  C.addTx(s, { kind: 'transfer', sub: 'inversion', amt: 20000, acc: 'caj', to: 'gbm', date: '2026-11-01' });
  let h = C.holdings(s)['NVDA'];
  assert.equal(h.qty, 20); assert.equal(h.cost, 64000); assert.equal(h.avg, 3200);
  C.addTx(s, { kind: 'venta', ticker: 'NVDA', qty: 5, amt: 20000, fee: 50, acc: 'gbm', date: '2026-11-20' });
  h = C.holdings(s)['NVDA'];
  assert.equal(h.realized, 20000 - 50 - 16000);
  assert.equal(h.qty, 15); assert.equal(h.cost, 48000);
  assert.equal(C.monthStats(s, '2026-11').income, 0, 'vender no es ingreso personal');
});

test('Pérdida de inversión con precio de mercado', () => {
  const s = setup();
  C.addTx(s, { kind: 'compra', ticker: 'NVDA', qty: 10, amt: 30000, acc: 'gbm', date: '2026-11-02' });
  s.prices.NVDA = { price: 100, cur: 'USD', date: '2026-11-20' }; s.fx.USD = { rate: 20, date: '2026-11-20' };
  const h = C.holdings(s)['NVDA'];
  assert.equal(h.value, 20000); assert.equal(h.unrealized, -10000);
  const p = C.patrimony(s, '2026-11-20');
  assert.equal(p.value, 340000); assert.equal(p.returns, -10000);
});

test('Aportación a FuelNow y devolución de capital', () => {
  const s = setup();
  C.addTx(s, { kind: 'transfer', sub: 'negocio_aport', amt: 4000, acc: 'deb', to: 'fuel', date: '2026-11-04' });
  let m = C.monthStats(s, '2026-11');
  assert.equal(m.expense, 0); assert.equal(m.invested, 4000);
  assert.equal(C.patrimony(s, '2026-11-04').netContrib, 354000);
  C.addTx(s, { kind: 'transfer', sub: 'negocio_dev', amt: 4000, acc: 'fuel', to: 'deb', date: '2026-11-25' });
  assert.equal(C.balances(s)['fuel'], 0);
  assert.equal(C.monthStats(s, '2026-11').income, 0, 'una devolución de capital no es ingreso');
});

test('Ahorrar para una competencia y pagarla desde el ahorro', () => {
  const s = setup();
  C.addTx(s, { kind: 'transfer', sub: 'ahorro', amt: 5000, acc: 'deb', to: 'aho', date: '2026-11-05' });
  C.addTx(s, { kind: 'gasto', cat: 'Competencias', amt: 4500, acc: 'aho', date: '2026-11-08' });
  const m = C.monthStats(s, '2026-11');
  assert.equal(m.expense, 4500); assert.equal(m.fromSavings, 4500);
  assert.equal(C.blockTotals(s).ahorro, 500);
});

test('Modificar un movimiento histórico guarda historial', () => {
  const s = setup();
  const t = C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-11-03' });
  C.updateTx(s, t.id, { amt: 380 });
  assert.equal(C.monthStats(s, '2026-11').expense, 380);
  assert.equal(s.tx.find(x => x.id === t.id).hist.length, 1);
  assert.equal(s.tx.find(x => x.id === t.id).hist[0].before.amt, 350);
});

test('Eliminar por error y recuperar', () => {
  const s = setup();
  const t = C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-11-03' });
  C.deleteTx(s, t.id);
  assert.equal(C.monthStats(s, '2026-11').expense, 0);
  C.restoreTx(s, t.id);
  assert.equal(C.monthStats(s, '2026-11').expense, 350);
});

test('Detectar duplicados al importar', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-11-03', desc: 'OXXO 123' });
  assert.equal(C.isDuplicate(s, { kind: 'gasto', amt: 350, acc: 'deb', date: '2026-11-03', desc: 'oxxo 123' }), true);
  assert.equal(C.isDuplicate(s, { kind: 'gasto', amt: 351, acc: 'deb', date: '2026-11-03', desc: 'oxxo 123' }), false);
});

test('Reembolso corrige el gasto', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Ropa', amt: 3000, acc: 'tdc', date: '2026-11-03' });
  C.addTx(s, { kind: 'reembolso', cat: 'Ropa', amt: 3000, acc: 'tdc', date: '2026-11-09' });
  assert.equal(C.monthStats(s, '2026-11').expense, 0);
  assert.equal(C.balances(s)['tdc'], 0);
});

test('Conciliación crea un ajuste transparente', () => {
  const s = setup();
  const t = C.reconcile(s, 'deb', 5120, '2026-11-10');
  assert.equal(t.amt, 120); assert.equal(t.kind, 'ajuste');
  assert.equal(C.balances(s)['deb'], 5120);
  assert.equal(C.monthStats(s, '2026-11').income, 0);
});

test('Disponible: excluye patrimonio, resta recurrentes y ahorro planeado', () => {
  const s = setup();
  s.settings.savingsTarget = 1000;
  const a = C.available(s, '2026-11-01');
  // 5000 débito − 800 gimnasio pendiente − 1000 ahorro = 3200
  assert.equal(a.now, 3200);
  // + sueldo 7500 + 5 lunes de mamá (2,9,16,23,30) = 12500 → 23200
  assert.equal(a.pendInc, 20000);
  assert.equal(a.projected, 23200);
});

test('Recurrente registrado ya no cuenta como pendiente', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'tdc', date: '2026-11-03' });
  const a = C.available(s, '2026-11-04');
  assert.equal(a.pendExp, 0);
  assert.equal(a.cardDebt, 800);
});

test('Gasto pagado con la Cajita patrimonial se marca y no infla rendimientos', () => {
  const s = setup();
  C.addTx(s, { kind: 'rendimiento', amt: 3000, acc: 'caj', date: '2026-11-30' });
  C.addTx(s, { kind: 'gasto', cat: 'Competencias', amt: 2000, acc: 'caj', date: '2026-12-02' });
  const p = C.patrimony(s, '2026-12-02');
  assert.equal(p.returns, 3000); assert.equal(p.withdrawable, 1000);
  assert.equal(C.monthStats(s, '2026-12').fromPatrimony, 2000);
});

test('Parser: frases del documento', () => {
  const s = setup();
  s.settings.defaultAcc = 'tdc';
  const cases = [
    ['Gasté 350 en comida', { kind: 'gasto', amt: 350, cat: 'Comida' }],
    ['Pagué 800 de gasolina con Nu', { kind: 'gasto', amt: 800, cat: 'Gasolina' }],
    ['Me depositó mi mamá 2,500', { kind: 'ingreso', amt: 2500, cat: 'Apoyo familiar' }],
    ['Me llegó mi sueldo', { kind: 'ingreso', amt: 7500, cat: 'Sueldo' }],
    ['Gasté 400 en cortarme el pelo', { kind: 'gasto', cat: 'Cuidado personal' }],
    ['Compré unos tenis de 3,000', { kind: 'gasto', amt: 3000, cat: 'Ropa' }],
    ['Metí 5,000 a GBM', { kind: 'transfer', amt: 5000, to: 'gbm', sub: 'inversion' }],
    ['Pasé 10,000 a mi Cajita', { kind: 'transfer', amt: 10000 }],
    ['Compré 3,000 pesos de NVIDIA', { kind: 'compra', ticker: 'NVDA', amt: 3000 }],
    ['Pagué mi tarjeta', { kind: 'transfer', sub: 'pago_tarjeta', to: 'tdc' }],
    ['Le metí 4,000 a FuelNow', { kind: 'transfer', sub: 'negocio_aport', amt: 4000, to: 'fuel' }],
    ['Retiré 2,000 de rendimientos para una inscripción', { kind: 'transfer', sub: 'retiro_rend', amt: 2000, acc: 'caj' }],
    ['Pagué el gimnasio', { kind: 'gasto', cat: 'Gimnasio', amt: 800 }]
  ];
  for (const [txt, exp] of cases) {
    const p = parse(s, txt);
    for (const [k, v] of Object.entries(exp)) assert.equal(p[k], v, `"${txt}" → ${k}: esperaba ${v}, obtuve ${p[k]}`);
  }
});

test('¿Me lo puedo comprar? nunca usa el capital patrimonial', () => {
  const s = setup();
  const r = canIBuy(s, 100000, '2026-11-01');
  assert.equal(r.state, 'compromete');
  const r2 = canIBuy(s, 500, '2026-11-01');
  assert.equal(r2.state, 'comodo');
});

test('Recomendaciones y análisis no fallan sin datos', () => {
  const s = C.emptyState();
  assert.deepEqual(recommendations(s), []);
  assert.deepEqual(spendingInsights(s), []);
  assert.equal(C.available(s).now, 0);
});

test('Respaldo: exportar e importar conserva todo', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-11-03' });
  const copy = JSON.parse(JSON.stringify(s));
  assert.deepEqual(C.balances(copy), C.balances(s));
  assert.deepEqual(C.patrimony(copy, '2026-11-30'), C.patrimony(s, '2026-11-30'));
});

function r(n) { return Math.round(n * 100) / 100; }
console.log(`\n${passed} pruebas correctas`);
