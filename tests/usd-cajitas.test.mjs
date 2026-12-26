// Cierre de fase 2.5: operaciones en dólares y rendimientos estimados (datos ficticios). Ejecutar: node tests/usd-cajitas.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, tol = 0.011) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const add = (s, t) => { const e = C.validateTx(s, t); assert.deepEqual(e, [], e.join(' ')); return C.addTx(s, t); };
// Casa de bolsa ficticia: 2,000 MXN en efectivo, luego se cambian 1,800 MXN a 100 USD (TC 18)
const broker = () => {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01';
  s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'bro', name: 'Casa de bolsa', type: 'inversion', block: 'patrimonio' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 50000, date: '2026-12-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'bro', amt: 20000, date: '2026-12-01' });
  s.fx.USD = { rate: 18, date: '2026-12-02' };
  return s;
};
const pat = s => C.blockTotals(s).patrimonio;

test('Conversión MXN→USD: una sola conversión, sin ingreso ni gasto y sin cambiar el patrimonio', () => {
  const s = broker(), before = pat(s);
  add(s, { kind: 'cambio', acc: 'bro', dir: 'mxn2usd', amt: 18000, usd: 1000, date: '2026-12-02' });
  assert.equal(C.balances(s).bro, 2000);
  assert.equal(C.usdCash(s, 'bro'), 1000);
  assert.equal(pat(s), before);                                   // 2,000 + 1,000 × 18
  const m = C.monthSummary ? C.monthSummary(s, '2026-12') : null;
  if (m) { assert.equal(m.income || 0, 0); assert.equal(m.spent || m.expenses || 0, 0); }
  assert.ok(!C.liveTx(s).some(t => ['ingreso', 'gasto', 'rendimiento'].includes(t.kind)));
  // de regreso a pesos a otro tipo de cambio: la diferencia es efecto cambiario, no ingreso
  s.fx.USD = { rate: 19, date: '2026-12-03' };
  add(s, { kind: 'cambio', acc: 'bro', dir: 'usd2mxn', amt: 1900, usd: 100, date: '2026-12-03' });
  const c = C.holdings(s).USD;
  assert.equal(c.qty, 900); assert.equal(c.realized, 100);         // 1,900 − 1,800 de costo
  assert.equal(c.usd.sinceFx, C.r2(900 * 19 - 16200 + 100)); assert.equal(c.usd.sinceAsset, 0);
  assert.deepEqual(C.validateTx(s, { kind: 'cambio', acc: 'bro', dir: 'usd2mxn', amt: 99999, usd: 5000, date: '2026-12-03' }).length, 1); // sin dólares suficientes
});

test('Compra con efectivo USD: un registro, no es gasto, actualiza efectivo, títulos y costo', () => {
  const s = broker();
  add(s, { kind: 'cambio', acc: 'bro', dir: 'mxn2usd', amt: 18000, usd: 1000, date: '2026-12-02' });
  const before = pat(s);
  add(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'ETFX', qty: 1.23456, usd: 600, feeUSD: 1.5, date: '2026-12-03' });
  s.prices.ETFX = { price: 600 / 1.23456, cur: 'USD', date: '2026-12-03' };
  const h = C.holdings(s);
  assert.equal(C.usdCash(s, 'bro'), 398.5);
  assert.equal(h.ETFX.qty, 1.23456);
  assert.equal(h.ETFX.usd.cost, 601.5);                            // la comisión es parte del costo
  near(h.ETFX.usd.avg, 601.5 / 1.23456, 1e-9);
  assert.equal(h.ETFX.cost, C.r2(601.5 * 18));                     // costo en pesos conocido por la conversión
  assert.equal(C.balances(s).bro, 2000);                           // no toca los pesos
  near(pat(s), before - 1.5 * 18, 0.02);                           // solo baja la comisión
  assert.ok(!C.liveTx(s).some(t => t.kind === 'gasto'));
  assert.equal(C.validateTx(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'X', qty: 1, usd: 5000, date: '2026-12-03' }).length, 1);
});

const withPos = () => {
  const s = broker();
  add(s, { kind: 'cambio', acc: 'bro', dir: 'mxn2usd', amt: 18000, usd: 1000, date: '2026-12-02' });
  add(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 10, usd: 500, date: '2026-12-02' }); // 50 USD c/u
  return s;
};
test('Venta parcial con ganancia: solo la diferencia contra el costo es ganancia', () => {
  const s = withPos();
  add(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 4, usd: 240, feeUSD: 1, fx: 18, date: '2026-12-04' });
  const p = C.holdings(s).ACC;
  assert.equal(p.qty, 6); assert.equal(p.usd.cost, 300);
  assert.equal(p.usd.realized, 39);                                 // 239 − 200, no 240
  assert.equal(p.realized, 39 * 18);
  assert.equal(C.usdCash(s, 'bro'), 500 + 239);
});
test('Venta parcial con pérdida', () => {
  const s = withPos();
  add(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 5, usd: 200, date: '2026-12-04' });
  const p = C.holdings(s).ACC;
  assert.equal(p.usd.realized, -50); assert.equal(p.qty, 5); assert.equal(p.usd.cost, 250);
  assert.equal(p.realizedPending, true);                            // sin TC del día no se inventa el resultado en pesos
  s.prices.ACC = { price: 40, cur: 'USD', date: '2026-12-04' };
  assert.equal(C.holdings(s).ACC.usd.sinceAsset, null);             // ni el efecto del precio en pesos
  assert.equal(C.holdings(s).ACC.usd.pnl, -50);                    // la no realizada en USD sí
});
test('Venta total: la posición queda en cero y el efectivo recibe todo', () => {
  const s = withPos();
  add(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 10, usd: 550, fx: 18, date: '2026-12-04' });
  const h = C.holdings(s);
  assert.equal(h.ACC.qty, 0); assert.equal(h.ACC.usd.cost, 0); assert.equal(h.ACC.cost, 0);
  assert.equal(h.ACC.usd.realized, 50);
  assert.equal(C.usdCash(s, 'bro'), 1050);
  assert.equal(C.validateTx(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 1, usd: 50, date: '2026-12-05' }).length, 1);
});
test('Comisión en dólares: baja el efectivo y no es gasto personal', () => {
  const s = withPos(), before = pat(s);
  add(s, { kind: 'comision', cur: 'USD', acc: 'bro', usd: 2.5, fx: 18, date: '2026-12-05' });
  assert.equal(C.usdCash(s, 'bro'), 497.5);
  assert.equal(C.holdings(s).USD.usd.fees, 2.5);
  near(pat(s), before - 45, 0.02);
  assert.ok(!C.liveTx(s).some(t => t.kind === 'gasto'));
});
test('Dividendo en dólares: neto de retención, entra al efectivo USD', () => {
  const s = withPos();
  add(s, { kind: 'dividendo', cur: 'USD', acc: 'bro', ticker: 'ACC', usd: 10, feeUSD: 1, fx: 18, date: '2026-12-06' });
  assert.equal(C.usdCash(s, 'bro'), 509);
  assert.equal(C.holdings(s).ACC.usd.dividends, 9);
  assert.equal(C.patrimonyFlows(s).dividendos, 162);
  assert.equal(C.holdings(s).ACC.qty, 10);                         // no cambia títulos ni costo
});
test('Depósito y retiro en USD desde/hacia una cuenta en pesos (aportación y retiro, una conversión)', () => {
  const s = broker();
  add(s, { kind: 'transfer', acc: 'deb', to: 'bro', usdAt: 'to', amt: 9000, usd: 500, sub: 'aportacion', date: '2026-12-02' });
  assert.equal(C.balances(s).deb, 41000); assert.equal(C.usdCash(s, 'bro'), 500);
  assert.equal(C.patrimonyFlows(s).aportaciones, 9000);
  add(s, { kind: 'transfer', acc: 'bro', to: 'deb', usdAt: 'from', amt: 1850, usd: 100, sub: 'retiro', date: '2026-12-03' });
  assert.equal(C.balances(s).deb, 42850); assert.equal(C.usdCash(s, 'bro'), 400);
  assert.equal(C.holdings(s).USD.realized, 50);                     // 1,850 − 1,800: efecto cambiario
});
test('Sin TC histórico: resultados en USD sí, históricos en pesos desconocidos', () => {
  const s = broker();
  // posición previa sin TC de compra + efectivo USD del desglose
  C.splitBalance(s, 'bro', { fx: 18, mxnCash: 2000, usdCash: 100, rows: [{ ticker: 'OLD', cls: 'accion', qty: 2, avgUSD: 40, priceUSD: 50 }] });
  add(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'OLD', qty: 1, usd: 55, fx: 18.5, date: '2026-12-05' });
  const p = C.holdings(s).OLD;
  assert.equal(p.usd.realized, 15);                                // conocido en USD
  assert.equal(p.realizedPending, true);                           // en pesos: desconocido
  assert.equal(p.usd.histFx, null);
  assert.ok(p.usd.sinceFx != null);                                // desde el registro sí se puede separar
});
test('Editar una compra no duplica efectivo ni títulos', () => {
  const s = withPos(); const t = C.liveTx(s).find(x => x.kind === 'compra');
  assert.deepEqual(C.validateTx(s, { ...t, qty: 12, usd: 600 }), []);
  C.updateTx(s, t.id, { ...t, qty: 12, usd: 600 });
  assert.equal(C.holdings(s).ACC.qty, 12); assert.equal(C.usdCash(s, 'bro'), 400);
});

// ---------- Cajitas ----------
const caja = (extra = {}) => {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01';
  s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' },
    { id: 'cj', name: 'Ahorro A', type: 'ahorro', block: 'patrimonio', rate: 10, rateDate: '2026-01-01', calc: 'diaria', ...extra },
    { id: 'cj2', name: 'Ahorro B', type: 'ahorro', block: 'patrimonio', rate: 5, calc: 'diaria' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 100000, date: '2026-12-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'cj', amt: 36500, date: '2026-12-01' });
  return s;
};
const daily = (b, r, n) => { let x = b; for (let i = 0; i < n; i++) x += x * r / 100 / 365; return x - b; };
test('Estimado diario desde el saldo confirmado, sin crear movimientos', () => {
  const s = caja(), n0 = s.tx.length;
  const e = C.savingsEstimate(s, 'cj', '2026-12-11');
  near(e.est, daily(36500, 10, 10));
  assert.equal(e.confirmed.amt, 36500); assert.equal(e.confirmed.date, '2026-12-01');
  assert.equal(e.projected, C.r2(36500 + e.pending));
  assert.equal(s.tx.length, n0);                                   // nunca genera movimientos
  assert.equal(C.balances(s).cj, 36500);
});
test('Método desconocido: no se estima', () => {
  const s = caja({ calc: null });
  const e = C.savingsEstimate(s, 'cj', '2026-12-11');
  assert.equal(e.est, null); assert.equal(e.method, null);
});
test('Aportaciones, retiros y transferencias entre Cajitas en el cálculo', () => {
  const s = caja();
  C.addTx(s, { kind: 'transfer', acc: 'deb', to: 'cj', amt: 3650, sub: 'aportacion', date: '2026-12-06' });
  C.addTx(s, { kind: 'transfer', acc: 'cj', to: 'cj2', amt: 10000, sub: 'general', date: '2026-12-08' });
  const e = C.savingsEstimate(s, 'cj', '2026-12-11');
  // día 2–5 con 36,500; 6–7 con 40,150; 8–11 con 30,150 (más lo acumulado)
  let b = 36500, acc = 0;
  for (let d = 2; d <= 11; d++) { if (d === 6) b += 3650; if (d === 8) b -= 10000; acc += (b + acc) * 0.10 / 365; }
  near(e.est, acc);
  assert.equal(C.patrimonyFlows(s).aportaciones, 3650);             // la transferencia entre Cajitas no es aportación
});
test('Cambio de tasa a mitad del periodo', () => {
  const s = caja(); const a = s.accounts.find(x => x.id === 'cj');
  C.setRate(a, 10, '2026-01-01'); C.setRate(a, 20, '2026-12-06');
  assert.equal(C.rateAt(a, '2026-12-05'), 10); assert.equal(C.rateAt(a, '2026-12-06'), 20);
  const e = C.savingsEstimate(s, 'cj', '2026-12-11');
  let acc = 0; for (let d = 2; d <= 11; d++) acc += (36500 + acc) * (d >= 6 ? 20 : 10) / 100 / 365;
  near(e.est, acc);
});
test('Capitalización mensual y límite promocional', () => {
  const s = caja({ calc: 'mensual', limit: 20000, rateOver: 2 });
  const e = C.savingsEstimate(s, 'cj', '2027-01-03');
  let cap = 0, un = 0;
  for (const d of ['2026-12-02..31', '2027-01-01..03']) {}
  for (let i = 2; i <= 34; i++) { const B = 36500 + cap; un += Math.min(B, 20000) * 0.10 / 365 + Math.max(0, B - 20000) * 0.02 / 365; if (i === 31) { cap += un; un = 0; } }
  near(e.est, cap + un);
  const s2 = caja({ limit: 20000 });                               // sin tasa del excedente: estimación parcial
  assert.equal(C.savingsEstimate(s2, 'cj', '2026-12-05').partial, true);
});
test('Conciliar tras varios días: el rendimiento real reemplaza al estimado sin duplicarse', () => {
  const s = caja();
  const e1 = C.savingsEstimate(s, 'cj', '2026-12-11');
  const real = 101.10;                                             // banco ficticio: saldo 36,601.10
  const r = C.reconcile(S2(s), 'cj', 36500 + real, '2026-12-11', 'rendimiento');
  assert.ok(r);
  const e2 = C.savingsEstimate(s, 'cj', '2026-12-11');
  assert.equal(e2.realSince, real);
  assert.equal(e2.pending, Math.max(0, C.r2(e1.est - real)));      // no se suma dos veces
  assert.ok(C.confirmBalance(s, 'cj', 36601.10, '2026-12-11'));
  const e3 = C.savingsEstimate(s, 'cj', '2026-12-11');
  assert.equal(e3.confirmed.amt, 36601.1); assert.equal(e3.pending, 0); assert.equal(e3.projected, 36601.1);
  assert.equal(e3.accumulated, real);
  assert.equal(C.confirmBalance(s, 'cj', 99999, '2026-12-11'), false); // solo confirma si cuadra
  near(C.savingsEstimate(s, 'cj', '2026-12-12').est, 36601.1 * 0.10 / 365);
});
function S2(s) { return s; }

// ---------- Retirable ----------
test('Retirable: pendiente con capital desconocido; calculado con capital conocido', () => {
  const s = caja(); s.accounts.find(a => a.id === 'cj').capUnknown = true;
  C.addTx(s, { kind: 'rendimiento', acc: 'cj', amt: 300, date: '2026-12-10' });
  let bd = C.patrimonyBreakdown(s, '2026-12-11');
  assert.equal(bd.withdrawable, null); assert.equal(bd.withdrawableNow, null);
  assert.equal(bd.generated, 300); assert.ok(bd.capUnknown.length);
  delete s.accounts.find(a => a.id === 'cj').capUnknown;
  C.addTx(s, { kind: 'transfer', acc: 'cj', to: 'deb', amt: 100, sub: 'retiro_rend', date: '2026-12-11' });
  bd = C.patrimonyBreakdown(s, '2026-12-11');
  assert.equal(bd.withdrawable, 200);                              // 300 generados − 100 ya retirados
  s.accounts.find(a => a.id === 'cj').liq = 'congelada';
  assert.equal(C.patrimonyBreakdown(s, '2026-12-11').withdrawableNow, 0);   // sin liquidez hoy
});
test('Retirable con pérdida: nunca negativo', () => {
  const s = withPos(); s.prices.ACC = { price: 30, cur: 'USD', date: '2026-12-05' };
  const bd = C.patrimonyBreakdown(s, '2026-12-05');
  assert.ok(bd.withdrawable === 0 || bd.withdrawable === null);
});

// ---------- Integridad ----------
test('Sin duplicaciones: dinero + posiciones + rendimientos cuadran con el valor', () => {
  const s = withPos();
  add(s, { kind: 'venta', cur: 'USD', acc: 'bro', ticker: 'ACC', qty: 3, usd: 180, fx: 18, date: '2026-12-04' });
  add(s, { kind: 'dividendo', cur: 'USD', acc: 'bro', ticker: 'ACC', usd: 4, fx: 18, date: '2026-12-05' });
  add(s, { kind: 'comision', cur: 'USD', acc: 'bro', usd: 1, fx: 18, date: '2026-12-05' });
  s.prices.ACC = { price: 55, cur: 'USD', date: '2026-12-05' };
  const h = C.holdings(s), cash = C.usdCash(s, 'bro');
  assert.equal(cash, 500 + 180 + 4 - 1);
  assert.equal(C.accountValues(s).bro.value, C.r2(2000 + C.r2(cash * 18) + C.r2(7 * 55 * 18)));
  const bd = C.patrimonyBreakdown(s, '2026-12-05');
  near(bd.generated, bd.assetEffect + bd.fxEffect + bd.dividends, 0.02); // todo lo generado se explica una sola vez
  assert.equal(bd.dividends, 72);
  near(bd.value, bd.start + bd.generated, 0.02);
});
test('No se mezclan pesos y dólares en el costo de una misma posición', () => {
  const s = withPos();
  assert.match(C.validateTx(s, { kind: 'compra', acc: 'bro', ticker: 'ACC', qty: 1, amt: 900, date: '2026-12-05' }).join(' '), /en dólares/);
  C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'MXA', qty: 1, amt: 100, date: '2026-12-05' });
  assert.match(C.validateTx(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'MXA', qty: 1, usd: 5, date: '2026-12-05' }).join(' '), /en pesos/);
  assert.deepEqual(C.validateTx(s, { kind: 'compra', acc: 'bro', ticker: 'MXA', qty: 1, amt: 100, date: '2026-12-06' }), []);
});
test('Compatibilidad con datos de la versión 1.7 (sin campos nuevos)', () => {
  const s = C.emptyState(); s.created = '2026-12-01';
  s.accounts.push({ id: 'inv', name: 'Inv', type: 'inversion', block: 'patrimonio' }, { id: 'cj', name: 'Ahorro', type: 'ahorro', block: 'patrimonio', rate: 7, rateDate: '2026-11-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'cj', amt: 1000, date: '2026-12-01' });
  C.addTx(s, { kind: 'compra', acc: 'inv', ticker: 'MX1', qty: 2, amt: 200, date: '2026-12-01' });
  s.prices.MX1 = { price: 120, cur: 'MXN', date: '2026-12-02' };
  const h = C.holdings(s);
  assert.equal(h.MX1.cost, 200); assert.equal(h.MX1.unrealized, 40); // pesos: igual que antes
  assert.equal(C.rateAt(s.accounts[1], '2026-12-05'), 7);
  assert.equal(C.savingsEstimate(s, 'cj', '2026-12-05').est, null);  // sin método no se estima
  assert.deepEqual(C.validateTx(s, { kind: 'compra', acc: 'inv', ticker: 'MX1', qty: 1, amt: 100, date: '2026-12-03' }), []);
});
console.log(`${passed} pruebas pasaron`);
