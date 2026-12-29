// Pruebas de la fase 1 (corrección de la auditoría). Ejecutar: node tests/fase1.test.mjs
// Cada prueba reproduce un error encontrado para que no vuelva a aparecer.
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { planImport, applyImport } from '../js/importer.js';
import { merge, seal, open, deriveKey, newSalt, GitHubStore, syncOnce } from '../js/sync.js';
import { pendingReview } from '../js/inbox.js';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.stack); process.exitCode = 1; } };
const clone = x => JSON.parse(JSON.stringify(x));
const D = '2026-12-10';

function setup() {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01'; s.savedAt = 1;
  const acc = (id, name, type, block, extra = {}) => s.accounts.push({ id, name, type, block, inst: '', ...extra });
  acc('deb', 'Nu débito', 'debito', 'cotidiano');
  acc('tdc', 'Nu crédito', 'credito', 'cotidiano', { cutDay: 5, payDay: 25 });
  acc('efe', 'Efectivo', 'efectivo', 'cotidiano');
  acc('caj', 'Cajita Nu', 'ahorro', 'patrimonio', { rate: 10 });
  acc('gbm', 'GBM', 'inversion', 'patrimonio');
  acc('neg', 'Tiendita', 'negocio', 'negocio');
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 10000, date: '2026-12-01' });
  return s;
}
const av = (s, d = D) => C.available(s, d).now;

// ---------- P2: gastos fijos identificados uno por uno ----------
await test('P2 · Dos fijos de la misma categoría: pagar uno no marca el otro', () => {
  const s = setup();
  s.recurring.push({ id: 'nf', name: 'Netflix', kind: 'gasto', cat: 'Suscripciones', amt: 219, acc: 'deb', freq: 'monthly', day: 12, active: true, start: '2026-12-01' });
  s.recurring.push({ id: 'sp', name: 'Spotify', kind: 'gasto', cat: 'Suscripciones', amt: 129, acc: 'deb', freq: 'monthly', day: 12, active: true, start: '2026-12-01' });
  const before = av(s);
  assert.equal(before, 10000 - 219 - 129);
  C.addTx(s, { kind: 'gasto', cat: 'Suscripciones', amt: 129, acc: 'deb', date: D, desc: 'Spotify' });
  const pend = C.pendingRecurring(s, D, '2026-12-31').map(p => p.r.id);
  assert.deepEqual(pend, ['nf']);
  assert.equal(av(s), 10000 - 129 - 219); // pagado Spotify, Netflix sigue pendiente: sin doble resta ni olvido
});
await test('P2 · Un gasto cualquiera de la categoría no cumple un fijo distinto', () => {
  const s = setup();
  s.recurring.push({ id: 'nf', name: 'Netflix', kind: 'gasto', cat: 'Suscripciones', amt: 219, acc: 'deb', freq: 'monthly', day: 12, active: true, start: '2026-12-01' });
  C.addTx(s, { kind: 'gasto', cat: 'Suscripciones', amt: 49, acc: 'deb', date: D, desc: 'iCloud' });
  assert.equal(C.pendingRecurring(s, D, '2026-12-31').length, 1);
});
await test('P2 · Un movimiento ligado a su fijo solo cumple ese fijo', () => {
  const s = setup();
  s.recurring.push({ id: 'g1', name: 'Gimnasio', kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'deb', freq: 'monthly', day: 10, active: true, start: '2026-12-01' });
  s.recurring.push({ id: 'g2', name: 'Clases natación', kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'deb', freq: 'monthly', day: 10, active: true, start: '2026-12-01' });
  C.addTx(s, { kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'deb', date: D, recur: 'g2' });
  assert.deepEqual(C.pendingRecurring(s, D, '2026-12-31').map(p => p.r.id), ['g1']);
});
await test('P8 · La proyección cuenta el gasto variable aunque su categoría tenga un fijo', () => {
  const s = setup();
  s.recurring.push({ id: 'g1', name: 'Gimnasio', kind: 'gasto', cat: 'Comida', amt: 800, acc: 'deb', freq: 'monthly', day: 28, active: true, start: '2026-12-01' });
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 1000, acc: 'deb', date: D });
  const p = C.monthProjection(s, D);
  assert.ok(p.expense > 1000 + 800, 'debe proyectar el resto del mes con el gasto variable de Comida');
});

// ---------- P3: importación ----------
const csvCard = [{ date: '2026-12-03', desc: 'OXXO TIENDA', v: -350 }, { date: '2026-12-08', desc: 'PAGO RECIBIDO GRACIAS', v: 2000 }, { date: '2026-12-09', desc: 'DEVOLUCION AMAZON', v: 300 }];
await test('P3 · Importar un pago de tarjeta: es transferencia, no ingreso', () => {
  const s = setup();
  const p = planImport(s, 'tdc', csvCard, { payFrom: 'deb' });
  applyImport(s, p);
  const m = C.monthStats(s, '2026-12');
  assert.equal(m.income, 0);
  assert.equal(m.expense, 350 - 300);
  const pay = C.liveTx(s).find(t => t.kind === 'transfer');
  assert.equal(pay.sub, 'pago_tarjeta'); assert.equal(pay.acc, 'deb'); assert.equal(pay.to, 'tdc');
});
await test('P3 · El pago no se duplica al importar después el estado de cuenta del débito', () => {
  const s = setup();
  applyImport(s, planImport(s, 'tdc', csvCard, { payFrom: 'deb' }));
  const p2 = planImport(s, 'deb', [{ date: '2026-12-08', desc: 'PAGO TARJETA DE CREDITO NU', v: -2000 }]);
  assert.equal(p2.add.length, 0); assert.equal(p2.dups, 1);
});
await test('P3 · Abono por transferencia queda por revisar y no infla ingresos', () => {
  const s = setup();
  const p = planImport(s, 'deb', [{ date: D, desc: 'SPEI RECIBIDO JUAN', v: 1500 }, { date: D, desc: 'NOMINA EMPRESA', v: 7500 }]);
  applyImport(s, p);
  assert.equal(p.review.length, 1);
  assert.equal(C.monthStats(s, '2026-12').income, 7500);
  assert.equal(pendingReview(s).length, 1);
});
await test('P3 · Transferencia interna importada por el lado del débito no es gasto', () => {
  const s = setup();
  const p = planImport(s, 'deb', [{ date: D, desc: 'TRANSFERENCIA A CAJITA', v: -3000 }]);
  applyImport(s, p);
  assert.equal(C.monthStats(s, '2026-12').expense, 0);
  assert.equal(p.review.length, 1);
});
await test('P3 · Importar dos veces el mismo archivo no duplica nada', () => {
  const s = setup();
  const rows = [...csvCard, { date: '2026-12-04', desc: 'CAFE', v: -45 }, { date: '2026-12-04', desc: 'CAFE', v: -45 }];
  applyImport(s, planImport(s, 'tdc', rows));
  const n = C.liveTx(s).length, r = (s.review || []).length;
  const p2 = planImport(s, 'tdc', rows);
  applyImport(s, p2);
  assert.equal(p2.add.length + p2.review.length, 0);
  assert.equal(C.liveTx(s).length, n); assert.equal(s.review.length, r);
  assert.equal(C.liveTx(s).filter(t => t.desc === 'CAFE').length, 2); // dos cafés reales del mismo día se respetan
});
await test('P3 · Lo capturado a mano no se duplica al importar (descripción distinta, ±3 días)', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'tdc', date: '2026-12-02', desc: 'gasté 350 en comida' });
  const p = planImport(s, 'tdc', [{ date: '2026-12-03', desc: 'OXXO TIENDA', v: -350 }]);
  assert.equal(p.add.length, 0); assert.equal(p.dups, 1);
});
await test('Duplicado al capturar: mismo monto, cuenta y día aunque cambie la descripción', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 120, acc: 'deb', date: D, desc: 'tacos' });
  assert.equal(C.isDuplicate(s, { kind: 'gasto', cat: 'Comida', amt: 120, acc: 'deb', date: D, desc: 'comida' }), true);
  assert.equal(C.isDuplicate(s, { kind: 'gasto', cat: 'Comida', amt: 120, acc: 'deb', date: '2026-12-11' }), false);
});

// ---------- Posiciones iniciales y efectivo de GBM ----------
await test('Posición inicial de GBM no descuenta efectivo ni genera ingresos', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'gbm', amt: 3000, date: '2026-12-01', desc: 'Efectivo disponible inicial' });
  C.addTx(s, { kind: 'posicion', ticker: 'VOO', qty: 2.5, cost: 20000, valIni: 22000, acc: 'gbm', date: '2026-12-01', amt: 0 });
  s.prices.VOO = { price: 8800, cur: 'MXN', date: '2026-12-01' };
  assert.equal(C.balances(s)['gbm'], 3000);
  const v = C.accountValues(s)['gbm'];
  assert.equal(v.value, 3000 + 22000); // efectivo + posición, sin contar dos veces
  const p = C.patrimony(s, D);
  assert.equal(p.netContrib, 23000);
  assert.equal(p.returns, 2000);
  assert.equal(C.monthStats(s, '2026-12').income, 0);
  assert.equal(av(s), 10000); // nada de GBM entra al disponible
});
await test('Posición sin costo conocido: rendimiento histórico pendiente', () => {
  const s = setup();
  C.addTx(s, { kind: 'posicion', ticker: 'NVDA', qty: 0.75, valIni: 2600, acc: 'gbm', date: '2026-12-01', amt: 0 });
  s.prices.NVDA = { price: 4000, cur: 'MXN', date: D };
  const h = C.holdings(s).NVDA;
  assert.equal(h.costPending, true); assert.equal(h.unrealized, null);
  assert.equal(C.patrimony(s, D).netContrib, 2600); // no se inventa una ganancia histórica
  // Registrar el costo después
  const t = C.liveTx(s).find(x => x.kind === 'posicion');
  C.updateTx(s, t.id, { cost: 2100 });
  assert.equal(C.holdings(s).NVDA.unrealized, 900);
});
await test('Posición en USD se valúa con el tipo de cambio', () => {
  const s = setup();
  C.addTx(s, { kind: 'posicion', ticker: 'VOO', qty: 1, cost: 9000, valIni: 9000, acc: 'gbm', date: '2026-12-01', amt: 0 });
  s.prices.VOO = { price: 500, cur: 'USD', date: D }; s.fx.USD = { rate: 18, date: D };
  assert.equal(C.holdings(s).VOO.value, 9000);
});
await test('Vender parte de una posición inicial usa su costo promedio', () => {
  const s = setup();
  C.addTx(s, { kind: 'posicion', ticker: 'VOO', qty: 2, cost: 16000, valIni: 18000, acc: 'gbm', date: '2026-12-01', amt: 0 });
  C.addTx(s, { kind: 'venta', ticker: 'VOO', qty: 1, amt: 9500, fee: 0, acc: 'gbm', date: D });
  const h = C.holdings(s).VOO;
  assert.equal(h.realized, 1500); assert.equal(h.qty, 1);
  assert.equal(C.balances(s)['gbm'], 9500);
});

// ---------- Tarjetas ----------
await test('Tarjeta: saldo al corte, pagos parciales, reembolsos y sin doble resta', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Ropa', amt: 2000, acc: 'tdc', date: '2026-12-01' });   // antes del corte del 5
  assert.equal(av(s, '2026-12-03'), 8000);
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 400, acc: 'tdc', date: '2026-12-07' });  // después del corte
  let c = C.cardStatus(s, 'tdc', D);
  assert.equal(c.cut, '2026-12-05'); assert.equal(c.payDate, '2026-12-25');
  assert.equal(c.atCut, 2000); assert.equal(c.toPay, 2000); assert.equal(c.periodCharges, 400); assert.equal(c.debt, 2400);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 500, acc: 'deb', to: 'tdc', date: D });
  C.addTx(s, { kind: 'reembolso', cat: 'Ropa', amt: 300, acc: 'tdc', date: D });
  c = C.cardStatus(s, 'tdc', D);
  assert.equal(c.toPay, 1200); assert.equal(c.debt, 1600);
  // Disponible: 10000 − 2400 (compras) + 300 (reembolso); el pago no cambia nada
  assert.equal(av(s), 10000 - 2400 + 300);
  const m = C.monthStats(s, '2026-12');
  assert.equal(m.expense, 2400 - 300); assert.equal(m.income, 0);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 1200, acc: 'deb', to: 'tdc', date: '2026-12-20' });
  assert.equal(C.cardStatus(s, 'tdc', '2026-12-20').toPay, 0);
});
await test('Compra a meses sin intereses: solo la mensualidad próxima reduce el disponible', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Equipo deportivo', amt: 12000, msi: 12, acc: 'tdc', date: D, desc: 'Bici' });
  let c = C.cardStatus(s, 'tdc', D);
  assert.equal(c.debt, 12000); assert.equal(c.msiNext, 1000); assert.equal(c.msiLater, 11000); assert.equal(c.toPay, 0);
  assert.equal(av(s), 10000 - 1000);
  assert.equal(C.monthStats(s, '2026-12').expense, 12000); // el gasto se reconoce al comprar
  // Al corte de enero se cobra la primera mensualidad
  c = C.cardStatus(s, 'tdc', '2027-01-10');
  assert.equal(c.atCut, 1000); assert.equal(c.toPay, 1000); assert.equal(c.payDate, '2027-01-25');
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 1000, acc: 'deb', to: 'tdc', date: '2027-01-20' });
  c = C.cardStatus(s, 'tdc', '2027-01-21');
  assert.equal(c.toPay, 0); assert.equal(c.debt, 11000); assert.equal(c.msiPending, 11000); // 11 mensualidades aún sin cobrar
  assert.equal(C.validateTx(s, { kind: 'gasto', cat: 'Comida', amt: 100, acc: 'deb', date: D, msi: 3 }).length, 1);
});
await test('MSI previos al empezar: no se restan completos del disponible', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'tdc', amt: -6000, date: '2026-12-01' });
  s.accounts.find(a => a.id === 'tdc').msiPrev = [{ desc: 'Celular', monthly: 1000, left: 5, since: '2026-12-01' }];
  const c = C.cardStatus(s, 'tdc', D);
  // La primera mensualidad entró en el corte del 5 de dic.: estado de cuenta = 1000 de contado + 1000 MSI
  assert.equal(c.atCut, 2000); assert.equal(c.msiPending, 4000); assert.equal(c.msiNext, 1000); assert.equal(c.msiLater, 3000);
  assert.equal(av(s), 10000 - 3000); // se restan 2000 del corte + 1000 del próximo; 3000 posteriores no
});

await test('Tarjeta al empezar: el pago del estado de cuenta capturado manda', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'tdc', amt: -3000, date: D }); // deuda total capturada hoy
  const a = s.accounts.find(x => x.id === 'tdc'); a.stmt = { amt: 1800, cut: C.lastCut(a, D) };
  let c = C.cardStatus(s, 'tdc', D);
  assert.equal(c.toPay, 1800); assert.equal(c.periodCharges, 1200); assert.equal(c.debt, 3000);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 1800, acc: 'deb', to: 'tdc', date: '2026-12-20' });
  c = C.cardStatus(s, 'tdc', '2026-12-20');
  assert.equal(c.toPay, 0); assert.equal(c.debt, 1200);
  assert.equal(C.monthStats(s, '2026-12').expense, 0); // ni el saldo inicial ni el pago son gasto
  // En el siguiente corte ya se calcula con los movimientos
  assert.equal(C.cardStatus(s, 'tdc', '2027-01-06').toPay, 1200);
});

// ---------- Separación patrimonial ----------
await test('Capital patrimonial y Tiendita nunca entran al disponible', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-12-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'gbm', amt: 50000, date: '2026-12-01' });
  C.addTx(s, { kind: 'transfer', sub: 'negocio_prest', amt: 2000, acc: 'deb', to: 'neg', date: D });
  assert.equal(av(s), 8000);
  const t = C.blockTotals(s, D);
  assert.equal(t.patrimonio, 350000); assert.equal(t.negocio, 2000);
  assert.equal(C.patrimony(s, D).value, 350000);
  const m = C.monthStats(s, '2026-12');
  assert.equal(m.expense, 0); assert.equal(m.invested, 0);
});
await test('Retirar rendimientos de Nu: pasan al dinero personal solo al retirarlos', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-12-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial_rend', acc: 'caj', amt: 4000, date: '2026-12-01' });
  C.addTx(s, { kind: 'rendimiento', acc: 'caj', amt: 800, date: '2026-12-09' });
  let p = C.patrimony(s, D);
  assert.equal(p.netContrib, 300000); assert.equal(p.withdrawable, 4800);
  assert.equal(av(s), 10000);
  assert.equal(C.monthStats(s, '2026-12').income, 0); // ni los rendimientos previos ni los nuevos son ingreso del mes
  C.addTx(s, { kind: 'transfer', sub: 'retiro_rend', amt: 2000, acc: 'caj', to: 'deb', date: D });
  p = C.patrimony(s, D);
  assert.equal(av(s), 12000);
  assert.equal(p.netContrib, 300000); assert.equal(p.withdrawable, 2800); assert.equal(p.returns, 4800);
});
await test('Cuadre de Cajita: la diferencia positiva se registra como rendimiento', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-12-01' });
  const r = C.reconcile(s, 'caj', 302500, D, true);
  assert.equal(r.kind, 'rendimiento'); assert.equal(r.amt, 2500);
  assert.equal(C.patrimony(s, D).withdrawable, 2500);
});

// ---------- P1, P5, P7: sincronización, borrado y restauración ----------
function fakeGitHub() {
  const db = { file: null, sha: 0 };
  const fetchFn = async (url, opts = {}) => {
    const res = (status, body) => ({ status, ok: status < 300, json: async () => body });
    if (url.endsWith('/repos/yo/datos')) return res(200, { private: true });
    if (url.includes('/contents/')) {
      if (opts.method === 'PUT') { const b = JSON.parse(opts.body); if ((b.sha || null) !== (db.file ? String(db.sha) : null)) return res(409, {}); db.sha++; db.file = b.content; return res(201, { content: { sha: String(db.sha) } }); }
      return db.file ? res(200, { sha: String(db.sha), content: db.file, encoding: 'base64' }) : res(404, {});
    }
    return res(404, {});
  };
  return new GitHubStore({ owner: 'yo', repo: 'datos', token: 't' }, fetchFn);
}
const salt = newSalt(), key = await deriveKey('contraseña de prueba', salt);

await test('P1 · Borrar con sincronización activa (entorno de prueba): los datos no reaparecen', async () => {
  const store = fakeGitHub();
  let phone = setup(); C.addTx(phone, { kind: 'gasto', cat: 'Comida', amt: 99, acc: 'deb', date: D }); phone.savedAt = 5;
  phone = (await syncOnce(store, phone, key, salt)).state;
  let mac = (await syncOnce(store, C.emptyState(), key, salt)).state;
  assert.equal(C.liveTx(mac).length, 2);
  // El iPhone borra todo en todos los dispositivos
  const wiped = C.emptyState(); wiped.resetAt = C.now(); wiped.savedAt = Date.now();
  phone = (await syncOnce(store, wiped, key, salt)).state;
  assert.equal(phone.tx.length, 0); assert.equal(phone.setupDone, false);
  // La compu, con sus datos viejos, se sincroniza: adopta el borrado
  mac = (await syncOnce(store, mac, key, salt)).state;
  assert.equal(mac.tx.length, 0); assert.equal(mac.setupDone, false);
  // Y al volver a sincronizar el iPhone no regresa nada
  phone = (await syncOnce(store, phone, key, salt)).state;
  assert.equal(phone.tx.length, 0);
  const remote = await open((await store.get()).text, key);
  assert.equal(remote.tx.length, 0);
});
await test('P1 · Configurar de nuevo después de borrar no se pierde al sincronizar', async () => {
  const store = fakeGitHub();
  const wiped = C.emptyState(); wiped.resetAt = C.now();
  await syncOnce(store, wiped, key, salt);
  const fresh = setup(); fresh.resetAt = wiped.resetAt; fresh.savedAt = Date.now();
  const r = (await syncOnce(store, fresh, key, salt)).state;
  assert.equal(r.setupDone, true); assert.equal(C.liveTx(r).length, 1);
});
await test('P7 · Restaurar un respaldo gana en todos los dispositivos sin resucitar lo posterior', async () => {
  const store = fakeGitHub();
  let a = setup(); a.savedAt = 2;
  const backup = clone(a);                                       // respaldo con 1 movimiento
  C.addTx(a, { kind: 'gasto', cat: 'Comida', amt: 500, acc: 'deb', date: D, desc: 'error' }); a.savedAt = 3;
  a = (await syncOnce(store, a, key, salt)).state;
  let b = (await syncOnce(store, C.emptyState(), key, salt)).state;
  assert.equal(C.liveTx(b).length, 2);
  // Restaurar en A (equivale a replaceState: respaldo + marca de reinicio)
  const restored = { ...clone(backup), resetAt: C.now(), savedAt: Date.now() };
  a = (await syncOnce(store, restored, key, salt)).state;
  assert.equal(C.liveTx(a).length, 1);
  b = (await syncOnce(store, b, key, salt)).state;
  assert.equal(C.liveTx(b).length, 1);
});
await test('P7 · Un movimiento creado en otro dispositivo después de restaurar se conserva', () => {
  const base = setup(); base.savedAt = 1;
  const restored = { ...clone(base), resetAt: 1000 };
  const other = clone(base);
  other.tx.push({ id: 'nuevo', ts: 2000, kind: 'gasto', cat: 'Comida', amt: 80, acc: 'deb', date: D });
  const m = merge(other, restored);
  assert.ok(m.tx.some(t => t.id === 'nuevo'));
  assert.equal(m.resetAt, 1000);
});
await test('P5 · Ediciones de configuración en dos dispositivos no se pierden', () => {
  const base = setup();
  base.recurring.push({ id: 'r1', name: 'Gimnasio', kind: 'gasto', cat: 'Gimnasio', amt: 800, acc: 'deb', freq: 'monthly', day: 3, active: true, start: '2026-12-01' });
  base.budgets = { Comida: 3000 };
  const phone = clone(base), mac = clone(base);
  // iPhone cambia el monto del gimnasio y un presupuesto
  phone.recurring[0].amt = 900; phone.budgets.Comida = 3500; C.stampChanges(base, phone); phone.savedAt = 10;
  // La compu, después, renombra una cuenta y cambia un ajuste
  mac.accounts[0].name = 'Nu cuenta'; mac.settings.smallTicket = 150; C.stampChanges(base, mac); mac.savedAt = 20;
  for (const m of [merge(phone, mac), merge(mac, phone)]) {
    assert.equal(m.recurring[0].amt, 900);
    assert.equal(m.budgets.Comida, 3500);
    assert.equal(m.accounts[0].name, 'Nu cuenta');
    assert.equal(m.settings.smallTicket, 150);
  }
});
await test('Saldos iniciales no generan ingresos ni gastos del mes', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'tdc', amt: -4500, date: '2026-12-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-12-01' });
  const m = C.monthStats(s, '2026-12');
  assert.equal(m.income, 0); assert.equal(m.expense, 0);
  assert.equal(av(s), 10000 - 4500);
});

// ---------- Verificaciones previas a publicar la 1.6 ----------
await test('Disponible: pago al corte + compras nuevas + próxima mensualidad, sin duplicar; pagar no lo cambia', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'tdc', amt: -1800, date: '2026-12-01' });
  const a = s.accounts.find(x => x.id === 'tdc'); a.stmt = { amt: 1800, cut: C.lastCut(a, D) };
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 400, acc: 'tdc', date: D });
  C.addTx(s, { kind: 'gasto', cat: 'Equipo deportivo', amt: 3000, msi: 3, acc: 'tdc', date: D });
  const c = C.cardStatus(s, 'tdc', D);
  assert.equal(c.toPay, 1800); assert.equal(c.periodCharges, 400); assert.equal(c.msiNext, 1000); assert.equal(c.msiLater, 2000);
  assert.deepEqual(c.upcoming.map(u => u.amt), [1000, 1000, 1000]);
  assert.equal(c.upcoming[0].payDate, '2027-01-25');
  const before = av(s);
  assert.equal(before, 10000 - 1800 - 400 - 1000);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', amt: 1800, acc: 'deb', to: 'tdc', date: D });
  assert.equal(av(s), before);
});
await test('Conciliar Cajita: por omisión es ajuste; aportación y retiro mueven la otra cuenta', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-12-01' });
  let r = C.reconcile(s, 'caj', 300500, D);
  assert.equal(r.kind, 'ajuste'); assert.equal(r.sub, 'conciliacion');
  r = C.reconcile(s, 'caj', 302500, D, 'aportacion', 'deb', 'inversion');
  assert.equal(r.kind, 'transfer'); assert.equal(r.acc, 'deb'); assert.equal(r.to, 'caj');
  assert.equal(C.balances(s).deb, 8000);
  r = C.reconcile(s, 'caj', 302000, D, 'retiro', 'deb', 'retiro_rend');
  assert.equal(r.acc, 'caj'); assert.equal(r.to, 'deb'); assert.equal(r.amt, 500);
  r = C.reconcile(s, 'caj', 302700, D, 'rendimiento');
  assert.equal(r.kind, 'rendimiento'); assert.equal(r.amt, 700);
  assert.equal(C.balances(s).caj, 302700);
  assert.equal(C.monthStats(s, '2026-12').income, 0);
});
await test('Capital de Cajita desconocido: rendimiento histórico desconocido', () => {
  const s = setup();
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 304000, date: '2026-12-01' });
  s.accounts.find(a => a.id === 'caj').capUnknown = true;
  let p = C.patrimony(s, D);
  assert.equal(p.histUnknown, true); assert.equal(p.returns, 0);
  delete s.accounts.find(a => a.id === 'caj').capUnknown;
  assert.equal(C.patrimony(s, D).histUnknown, false);
});
await test('Tiendita fuera del patrimonio neto; vista consolidada a costo aparte', () => {
  const s = setup();
  C.addTx(s, { kind: 'transfer', sub: 'negocio_aport', amt: 3000, acc: 'deb', to: 'neg', date: D });
  const t = C.blockTotals(s, D);
  assert.equal(t.neto, 7000); assert.equal(t.netoConNegocio, 10000); assert.equal(t.negocio, 3000);
  assert.equal(C.patrimony(s, D).value, 0);
});
await test('Posiciones en USD y MXN: una sola conversión y sin ganancias ficticias', () => {
  const s = setup();
  s.fx.USD = { rate: 18, date: D };
  C.addTx(s, { kind: 'posicion', ticker: 'AAPL', qty: 2, cost: 9000, valIni: 9000, acc: 'gbm', date: D, amt: 0 });  // 2 × 250 USD × 18
  C.addTx(s, { kind: 'posicion', ticker: 'VOO', qty: 1, cost: 9500, valIni: 9500, acc: 'gbm', date: D, amt: 0 });   // SIC en pesos
  s.prices.AAPL = { price: 250, cur: 'USD', date: D }; s.prices.VOO = { price: 9500, cur: 'MXN', date: D };
  let h = C.holdings(s);
  assert.equal(h.AAPL.value, 9000); assert.equal(h.AAPL.unrealized, 0);
  assert.equal(h.VOO.value, 9500); assert.equal(h.VOO.unrealized, 0);
  assert.equal(C.patrimony(s, D).returns, 0);
  s.fx.USD = { rate: 19, date: D };                                   // solo cambia el tipo de cambio
  h = C.holdings(s);
  assert.equal(h.AAPL.value, 9500); assert.equal(h.AAPL.unrealized, 500); assert.equal(h.VOO.value, 9500);
  // Sin costo conocido en USD: no hay ganancia aunque suba
  C.addTx(s, { kind: 'posicion', ticker: 'MSFT', qty: 1, valIni: 9000, acc: 'gbm', date: D, amt: 0 });
  s.prices.MSFT = { price: 600, cur: 'USD', date: D };
  assert.equal(C.holdings(s).MSFT.unrealized, null);
});
await test('Compatibilidad 1.5: datos viejos (GBM con compra inicial, Tiendita en patrimonio) siguen cuadrando', () => {
  const s = setup();
  // Así guardaba la 1.5 una posición inicial: ajuste = efectivo + costo y compra que descuenta el costo
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'gbm', amt: 3000 + 18000, date: '2026-12-01' });
  C.addTx(s, { kind: 'compra', sub: 'inicial', ticker: 'VOO', qty: 2, amt: 18000, fee: 0, acc: 'gbm', date: '2026-12-01' });
  s.prices.VOO = { price: 9000, cur: 'MXN', date: D };
  assert.equal(C.balances(s).gbm, 3000);
  assert.equal(C.accountValues(s).gbm.value, 21000);
  assert.equal(C.patrimony(s, D).netContrib, 21000);
  delete s.resetAt; delete s.stamps;                                  // estado sin campos nuevos
  const m = merge(clone(s), clone(s));
  assert.equal(C.liveTx(m).length, C.liveTx(s).length);
});
await test('Un dispositivo con datos viejos no revive movimientos eliminados', () => {
  const s = setup(); s.savedAt = 1;
  const t = C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 50, acc: 'deb', date: D });
  const old = clone(s); old.savedAt = 999999;                         // más "reciente" por reloj, pero sin el borrado
  C.deleteTx(s, t.id); s.savedAt = 2;
  for (const m of [merge(old, s), merge(s, old)]) assert.equal(C.liveTx(m).some(x => x.id === t.id), false);
});

console.log(`\n${passed} pruebas pasaron`);
