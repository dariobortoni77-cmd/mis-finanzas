// Fase 2.5: patrimonio real (datos ficticios). Ejecutar: node tests/patrimonio.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const base = () => {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-20';
  s.accounts.push(
    { id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' },
    { id: 'bro', name: 'Casa de bolsa', type: 'inversion', block: 'patrimonio', capUnknown: true },
    { id: 'c1', name: 'Cajita normal', inst: 'Banco X', type: 'ahorro', block: 'patrimonio', rate: 6.25, capUnknown: true },
    { id: 'c2', name: 'Cajita promo', inst: 'Banco X', type: 'ahorro', block: 'patrimonio', rate: 13, limit: 25000, req: 'compra mensual', capUnknown: true });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 10000, date: '2026-12-20' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'bro', amt: 53000, date: '2026-12-20', desc: 'Saldo inicial' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'c1', amt: 300000, date: '2026-12-20' });
  return s;
};
// Componentes ficticios: 2 posiciones en USD + efectivo USD + efectivo MXN. TC 18.00
const comp = { fx: 18, usdCash: 100, mxnCash: 2000, rows: [
  { ticker: 'voo', cls: 'etf', market: 'EE.UU.', qty: 3.123456, avgUSD: 500, priceUSD: 550 },
  { ticker: 'NVDA', cls: 'accion', market: 'EE.UU.', qty: 0.54321, priceUSD: 180 }] };

test('Desglose: el valor sale de los componentes y no se duplica el patrimonio', () => {
  const s = base();
  const before = C.blockTotals(s).patrimonio;
  const r = C.splitBalance(s, 'bro', comp);
  const expect = C.r2(2000 + C.r2(3.123456 * 550 * 18) + C.r2(0.54321 * 180 * 18) + 1800);
  assert.equal(r.total, expect);
  assert.equal(C.accountValues(s).bro.value, expect);
  assert.equal(C.balances(s).bro, 2000);                                  // efectivo en pesos = Smart Cash
  assert.equal(C.blockTotals(s).patrimonio, C.r2(before - 53000 + expect)); // se reemplaza, no se suma
  assert.equal(C.holdings(s).VOO.qty, 3.123456);                           // decimales exactos
});
test('Desglose: no crea ingresos, gastos, aportaciones ni rendimientos', () => {
  const s = base(); C.splitBalance(s, 'bro', comp);
  const m = C.monthStats(s, '2026-12');
  assert.deepEqual([m.income, m.expense, m.saved, m.invested], [0, 0, 0, 0]);
  const f = C.patrimonyFlows(s);
  assert.deepEqual([f.aportaciones, f.intereses, f.dividendos, f.retirosCap], [0, 0, 0, 0]);
  assert.equal(C.patrimonyBreakdown(s).generated, 0);
  assert.ok(!C.liveTx(s).some(t => ['ingreso', 'rendimiento', 'transfer', 'compra'].includes(t.kind)));
});
test('Desglose: se rechaza si ya hay posiciones o faltan datos; la vista previa no cambia nada', () => {
  const s = base();
  const snap = JSON.stringify(s);
  assert.ok(C.splitBalance(s, 'bro', { ...comp, fx: null }).errs.length);
  C.splitBalance(s, 'bro', { ...comp, dryRun: true });
  assert.equal(JSON.stringify(s), snap);
  C.splitBalance(s, 'bro', comp);
  assert.ok(C.splitBalance(s, 'bro', comp).errs.length);
});
test('Dólares: rendimiento del activo separado del efecto cambiario', () => {
  const s = base(); C.splitBalance(s, 'bro', comp);
  let v = C.holdings(s).VOO.usd;
  assert.equal(v.value, C.r2(3.123456 * 550)); assert.equal(v.pnl, C.r2(3.123456 * 550 - 3.123456 * 500));
  assert.equal(v.histFx, null);                                           // sin TC de compra no se inventa
  assert.equal(C.holdings(s).NVDA.usd.pnl, null);                         // sin costo USD
  // Sube el dólar a 19 y VOO a 560
  s.fx.USD = { rate: 19, date: '2026-12-27' }; s.prices.VOO = { price: 560, cur: 'USD', date: '2026-12-27' };
  v = C.holdings(s).VOO.usd;
  const q = 3.123456, b = q * 550;
  assert.equal(v.sinceFx, C.r2(C.r2(b * 19) - C.r2(q * 550 * 18)));     // solo por el dólar
  assert.equal(v.sinceAsset, C.r2(C.r2(q * 560 * 19) - C.r2(b * 19)));    // solo por el precio
  assert.equal(C.holdings(s).USD.usd.sinceAsset, 0);
  s.fx.USD = { rate: 18, date: '2026-12-27' }; s.prices.VOO = { price: 550, cur: 'USD', date: '2026-12-27' };
  assert.deepEqual([C.holdings(s).VOO.usd.sinceAsset, C.holdings(s).VOO.usd.sinceFx], [0, 0]);   // sin cambios = sin efectos
  s.fx.USD = { rate: 19, date: '2026-12-27' }; s.prices.VOO = { price: 560, cur: 'USD', date: '2026-12-27' };                      // el efectivo en USD solo tiene efecto cambiario
  const bd = C.patrimonyBreakdown(s);
  assert.ok(Math.abs(bd.assetEffect + bd.fxEffect - bd.generated) < 0.01);  // todo lo generado se explica
});
test('Saldo inicial con capital desconocido no se presenta como capital aportado', () => {
  const s = base(); C.splitBalance(s, 'bro', comp);
  const bd = C.patrimonyBreakdown(s);
  assert.equal(bd.capKnown, 0);
  assert.ok(bd.capUnknown.length >= 3);
  assert.equal(bd.start, C.blockTotals(s).patrimonio);
});
test('Transferencia entre Cajitas de la misma institución: ni ingreso, ni gasto, ni aportación', () => {
  const s = base();
  C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'c2', amt: 25000, date: '2026-12-22' });
  const m = C.monthStats(s, '2026-12'), f = C.patrimonyFlows(s), bd = C.patrimonyBreakdown(s);
  assert.deepEqual([m.income, m.expense, m.saved, m.invested, m.fromPatrimony], [0, 0, 0, 0, 0]);
  assert.equal(f.aportaciones, 0); assert.equal(f.retirosCap, 0); assert.equal(bd.generated, 0);
  assert.equal(C.balances(s).c2, 25000);
});
test('Rendimientos: generados, retirados y reinvertidos', () => {
  const s = base();
  C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: 1500, date: '2026-12-25' });
  C.addTx(s, { kind: 'transfer', sub: 'retiro_rend', acc: 'c1', to: 'deb', amt: 500, date: '2026-12-26' });
  const bd = C.patrimonyBreakdown(s);
  assert.equal(bd.generated, 1500); assert.equal(bd.interest, 1500); assert.equal(bd.retired, 500); assert.equal(bd.reinvested, 1000);
});
test('Comparador: respeta límites y la tasa más alta va primero', () => {
  const r = C.allocateSavings(300000, [{ name: 'Normal', rate: 6.25 }, { name: 'Promo', rate: 13, limit: 25000 }]);
  assert.deepEqual(r.rows.map(x => [x.name, x.amount]), [['Promo', 25000], ['Normal', 275000]]);
  const solo = C.savingsYield(300000, 6.25).monthly;
  assert.ok(r.monthly > solo);
  assert.equal(C.allocateSavings(30000, [{ name: 'P', rate: 13, limit: 25000 }]).unallocated, 5000);
});
test('Conciliación: compara y sugiere, sin modificar saldos', () => {
  const s = base(); C.splitBalance(s, 'bro', comp);
  s.accounts.find(a => a.id === 'c1').reported = { amt: 301200, date: '2026-12-26' };
  s.accounts.find(a => a.id === 'bro').reported = { amt: 40000, date: '2026-12-26' };
  const snap = JSON.stringify(s.tx);
  const rows = C.reconRows(s), c1 = rows.find(r => r.acc.id === 'c1'), bro = rows.find(r => r.acc.id === 'bro');
  assert.equal(c1.diff, 1200); assert.match(c1.hint, /rendimientos/);
  assert.equal(bro.calc, C.accountValues(s).bro.value); assert.match(bro.hint, /Precios/);
  assert.equal(rows.find(r => r.acc.id === 'deb').diff, null);
  assert.equal(JSON.stringify(s.tx), snap);
});
test('El efectivo en dólares no cuenta como exposición a una empresa', () => {
  const s = base(); C.splitBalance(s, 'bro', comp);
  assert.ok(!('USD' in C.exposure(s).direct));
});
console.log(`\n${passed} pruebas pasaron`);
