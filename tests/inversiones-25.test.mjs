// Ventas sin su compra, dólares que salen antes de entrar, historial sin precios de entonces y las mutaciones que se habían escapado. Datos inventados
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as Q from '../js/rendimientos.js'; import * as CI from '../js/cierre.js'; import * as CO from '../js/confianza.js'; import * as X from '../js/tiempo.js'; import * as K from '../js/camino.js'; import * as TA from '../js/tarjetas.js';
import { merge } from '../js/sync.js'; import { sana } from './apoyo/sana.mjs';
const T = '2026-12-30', cp = x => JSON.parse(JSON.stringify(x)), cerca = (a, b, m = '') => assert.ok(Math.abs(a - b) < .02, `${m} ${a} ≠ ${b}`);
const mk = () => { sana({ dia: T }); const s = C.emptyState(); s.setupDone = true; s.created = '2026-07-01'; s.accounts.push({ id: 'd', name: 'Diario', type: 'debito', block: 'cotidiano', upd: 1 }, { id: 'b', name: 'Bolsa', type: 'inversion', block: 'patrimonio', upd: 1 }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 1000000, date: '2026-07-01' }); Q.setCfg(s, 'protectMode', 'nominal'); return s; };
const pon = (s, amt = 100000, date = '2026-07-02') => C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt, date }), compra = (s, qty, amt, date, x = {}) => C.addTx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty, amt, date, ...x }), venta = (s, qty, amt, date, x = {}) => C.addTx(s, { kind: 'venta', acc: 'b', ticker: 'AAA', qty, amt, date, ...x });
const vendido = () => { const s = mk(); pon(s); const c = compra(s, 100, 100000, '2026-07-10'), v = venta(s, 100, 101000, '2026-12-20'); s.prices.AAA = { price: 1000, cur: 'MXN', date: T }; return { s, c, v }; };
const dep = (s, usd, mxn, date) => C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt: mxn, usd, usdAt: 'to', date }), compraUsd = (s, qty, usd, date, x = {}) => C.addTx(s, { kind: 'compra', cur: 'USD', acc: 'b', ticker: 'VOO', qty, usd, feeUSD: 0, amt: 0, date, ...x });
const falso = (s, m) => { const p = C.patrimony(s, T), d = Q.distributable(s, T, 'nominal'); assert.equal(d.available, null, m); assert.equal(d.status, 'falta_dato', m); assert.match(d.missing.join(' '), /AAA/); assert.equal(p.histUnknown, true, m); return p; };

// ---------- 1. Ventas sin su compra ----------
test('Con todo registrado, la ganancia es la de siempre', () => { const { s } = vendido(); assert.equal(Q.distributable(s, T, 'nominal').available, 1000); assert.equal(C.patrimony(s, T).returns, 1000); assert.deepEqual(C.huecos(s), []); });
test('Borrar, mover o reducir una compra ya vendida no crea ganancias, y tus datos quedan como están', () => {
  const casos = { borrada: c => { c.del = 1; }, movida: c => { c.date = '2026-12-25'; }, reducida: c => { c.qty = 10; c.amt = 10000; }, 'reducida sin tocar el monto': c => { c.qty = 10; }, 'otra inversión': c => { c.ticker = 'BBB'; } };
  for (const [m, f] of Object.entries(casos)) {
    const { s, c, v } = vendido(); f(c); const antes = JSON.stringify(s), p = falso(s, m); assert.ok(p.returns <= 1000, `${m} ${p.returns}`); const h = C.huecos(s, T); assert.equal(h.length, 1, m); assert.equal(h[0].id, v.id);
    assert.ok(C.holdings(s, T).AAA.sold.reduce((a, x) => a + x.res, 0) <= 1000, m); assert.equal(C.patrimonyBreakdown(s, T).withdrawable, null); assert.ok(CO.facts(s, { asOf: T }).some(f => f.id === 'movs:inv:' + v.id && f.state === 'contradictorio'), m); assert.equal(JSON.stringify(s), antes, 'no toca nada');
  }
});
test('Antes de guardar se explica: borrar, mover, reducir o cambiar de inversión una compra ya vendida', () => {
  const { s, c, v } = vendido(); assert.match(C.alBorrar(s, c.id)[0], /AAA/); assert.match(C.validateTx(s, { ...c, date: '2026-12-25' })[0], /sin la compra/); assert.ok(C.validateTx(s, { ...c, qty: 10, amt: 10000 }).length); assert.ok(C.validateTx(s, { ...c, ticker: 'BBB' }).length);
  assert.deepEqual(C.validateTx(s, { ...c, amt: 90000, desc: 'corrige monto' }), []); assert.deepEqual(C.validateTx(s, { ...c, qty: 150 }), []); assert.deepEqual(C.alBorrar(s, v.id), []); assert.match(C.validateTx(s, { kind: 'venta', acc: 'b', ticker: 'AAA', qty: 1, amt: 5, date: '2026-07-05' })[0], /Solo tienes|solo tenías/);
  C.deleteTx(s, v.id); assert.deepEqual(C.alBorrar(s, c.id), []);
});
test('Lo que ya estaba mal no impide registrar, corregir ni borrar lo demás', () => {
  const { s, c, v } = vendido(); c.del = 1; assert.deepEqual(C.validateTx(s, { kind: 'compra', acc: 'b', ticker: 'CCC', qty: 1, amt: 100, date: T }), []); assert.deepEqual(C.validateTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 10, date: T }), []);
  assert.deepEqual(C.alBorrar(s, v.id), []); assert.deepEqual(C.validateTx(s, { ...v, amt: 100500 }).filter(e => /sin la compra/.test(e)), []); assert.deepEqual(C.validateTx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: 100, amt: 100000, date: '2026-07-10' }), []); C.restoreTx(s, c.id); assert.equal(Q.distributable(s, T, 'nominal').available, 1000);
});
test('La misma venta en dos dispositivos, o la compra borrada en uno, se avisa y no reparte', () => {
  const base = mk(); pon(base); const c = compra(base, 100, 100000, '2026-07-10'); base.prices.AAA = { price: 1000, cur: 'MXN', date: T }; base.savedAt = 1; C.stampChanges(cp(base), base);
  const en = (f, at) => { const s = cp(base), p = cp(s); f(s); C.stampChanges(p, s); s.savedAt = at; return s; }, v = s => venta(s, 100, 100000, '2026-12-29');
  for (const [A, B, valor] of [[en(v, 10), en(v, 20), 200000], [en(s => C.deleteTx(s, c.id), 10), en(v, 20), 200000]]) for (const m of [merge(cp(A), cp(B)), merge(cp(B), cp(A))]) {
    const p = falso(m); assert.equal(p.value, valor); assert.equal(p.returns, 0); assert.equal(p.withdrawable, 0); assert.equal(p.sinCompra, 100000); assert.equal(Q.yields(m, T).generated, 0); const otra = merge(cp(m), cp(m)); assert.deepEqual(otra.tx, m.tx); assert.deepEqual(merge(cp(m), cp(A)).tx.map(t => t.id).sort(), m.tx.map(t => t.id).sort());
  }
  const m = merge(en(v, 10), en(v, 20)); C.deleteTx(m, C.huecos(m)[0].id); assert.equal(C.patrimony(m, T).value, 100000); assert.equal(Q.distributable(m, T, 'nominal').available, 0);
});
test('Comprar y vender el mismo día funciona en cualquier orden de registro', () => { const s = mk(); pon(s); venta(s, 10, 11000, '2026-08-03'); compra(s, 10, 10000, '2026-08-03'); assert.deepEqual(C.huecos(s), []); assert.equal(C.holdings(s).AAA.realized, 1000); });
test('El cierre semanal no llama ganancia de precio a una venta repetida', () => {
  const s = mk(); pon(s); compra(s, 100, 100000, '2026-07-10'); s.prices.AAA = { price: 1000, cur: 'MXN', date: '2026-12-20' }; CI.guarda(s, '2026-12-22'); venta(s, 100, 100000, '2026-12-28'); venta(s, 100, 100000, '2026-12-28'); const z = CI.puente(s, CI.fotos(s)[0], T); assert.equal(z.inversion, 0); assert.equal(z.ajustes, 100000); cerca(z.suma, z.cambio);
});

// Lo mismo en dos casas de bolsa, con costos distintos
const dos = (en = 'MXN') => { const s = mk(); s.accounts.push({ id: 'b2', name: 'Otra bolsa', type: 'inversion', block: 'patrimonio', upd: 1 }); const U = en === 'USD', f = U ? 20 : 1; if (U) s.fx.USD = { rate: 20, date: T }; const mete = (to, x) => C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to, amt: x * f, ...(U ? { usd: x, usdAt: 'to' } : {}), date: '2026-07-02' }), op = (kind, acc, qty, x, date) => C.addTx(s, { kind, acc, ticker: 'AAA', qty, date, ...(U ? { cur: 'USD', usd: x, feeUSD: 0, amt: 0, ...(kind === 'venta' ? { fx: 20 } : {}) } : { amt: x }) });
  mete('b', 10000); mete('b2', 100000); const a = op('compra', 'b', 100, 10000, '2026-07-05'), c = op('compra', 'b2', 100, 100000, '2026-07-05'), v = op('venta', 'b2', 100, 101000, '2026-08-05'); s.prices.AAA = { price: 1000, cur: en, date: T }; return { s, a, c, v, f, op }; };
test('Dos casas: una venta no puede apoyarse en la compra de la otra', () => { for (const en of ['MXN', 'USD']) {
  const { s, c, v, f } = dos(en); const sana = Q.distributable(s, T, 'nominal').available; assert.equal(sana, en === 'USD' ? 0 : 1000, 'en dólares no hay pesos que retirar'); assert.deepEqual(C.huecos(s), []);
  assert.match(C.alBorrar(s, c.id)[0], /en esa casa de bolsa/); for (const x of [{ qty: 1 }, { date: '2026-09-01' }, { acc: 'b' }]) assert.ok(C.validateTx(s, { ...c, ...x }).length, en + JSON.stringify(x)); assert.ok(C.validateTx(s, { ...v, acc: 'b' }).length === 0, 'la venta sí se puede pasar a la casa que tiene los títulos');
  for (const x of [{ del: 1 }, { qty: 1 }, { date: '2026-09-01' }, { acc: 'b' }]) { const z = cp(s); Object.assign(z.tx.find(t => t.id === c.id), x); const antes = JSON.stringify(z), p = falso(z, en + JSON.stringify(x)); assert.ok(C.huecos(z).length); assert.ok(Object.values(C.holdings(z, T)).reduce((q, y) => q + y.realized, 0) <= 1000 * f + .01, `${en} ${JSON.stringify(x)}`); assert.ok(p.sinCompra >= 0); assert.equal(JSON.stringify(z), antes); }
} });
test('Dos casas: la venta repetida en dos dispositivos se aparta y se avisa, en pesos y en dólares', () => { for (const en of ['MXN', 'USD']) {
  const { s, v, f } = dos(en); C.deleteTx(s, v.id); s.tx = s.tx.filter(t => t.id !== v.id); s.savedAt = 1; C.stampChanges(cp(s), s); const en2 = at => { const z = cp(s), p = cp(z); const { id, del, ts, upd, hist, ...x } = v; C.addTx(z, x); C.stampChanges(p, z); z.savedAt = at; return z; }, A = en2(10), B = en2(20);
  for (const m of [merge(cp(A), cp(B)), merge(cp(B), cp(A))]) { falso(m, en); assert.ok(Object.values(C.holdings(m, T)).reduce((q, y) => q + y.realized, 0) <= 1000 * f + .01); C.deleteTx(m, C.huecos(m)[0].id); assert.deepEqual(C.huecos(m), []); assert.equal(Q.distributable(m, T, 'nominal').available, en === 'USD' ? 0 : 1000); assert.equal(Object.values(C.holdings(m, T)).reduce((q, y) => q + y.realized, 0), 1000 * f); }
} });
test('Comprar y vender el mismo día en una casa no toca la otra', () => { const { s, op } = dos(); op('venta', 'b2', 5, 6000, '2026-09-01'); op('compra', 'b2', 5, 5000, '2026-09-01'); assert.deepEqual(C.huecos(s), []); assert.equal(C.heldAt(C.holdings(s), 'AAA', 'b').qty, 100); });
test('Si ese día la compra quedó en la otra casa, se registra primero aunque se haya anotado después', () => { const s = mk(); s.accounts.push({ id: 'b2', name: 'Otra', type: 'inversion', block: 'patrimonio', upd: 1 }); pon(s); C.addTx(s, { kind: 'venta', acc: 'b2', ticker: 'AAA', qty: 5, amt: 5500, date: '2026-09-01' }); compra(s, 5, 5000, '2026-09-01'); const h = C.huecos(s); assert.equal(h.length, 1); assert.equal(h[0].tipo, 'casa'); assert.equal(h[0].mxn, 500); assert.equal(C.heldAll(C.holdings(s), 'AAA'), null); });
test('Dos ventas idénticas con títulos de sobra: la ganancia espera hasta que digas que son dos', () => {
  const s = mk(); pon(s); compra(s, 100, 10000, '2026-07-10'); venta(s, 10, 5000, '2026-12-01'); const b = venta(s, 10, 5000, '2026-12-01'); s.prices.AAA = { price: 100, cur: 'MXN', date: T }; assert.equal(falso(s).sinCompra, 4000); assert.equal(C.holdings(s, T).AAA.realized, 4000); assert.equal(C.huecos(s)[0].tipo, 'repetida');
  C.updateTx(s, b.id, { otra: true }); assert.deepEqual(C.huecos(s), []); assert.equal(C.holdings(s, T).AAA.realized, 8000); assert.equal(Q.distributable(s, T, 'nominal').available, 8000); const m = merge(cp(s), cp(s)); assert.deepEqual(C.huecos(m), []);
});
test('Una venta que ya no cuadra se puede corregir por partes, pero no empeorar', () => { const { s, c, v } = vendido(); c.del = 1; assert.deepEqual(C.validateTx(s, { ...v, desc: 'nota' }), []); assert.deepEqual(C.validateTx(s, { ...v, qty: 40 }), []); assert.ok(C.validateTx(s, { ...v, qty: 101 }).length); });
test('Tomar dólares de otra casa se frena y se avisa', () => { const s = usd(); s.accounts.push({ id: 'b2', name: 'Otra', type: 'inversion', block: 'patrimonio', upd: 1 }); const d = dep(s, 1000, 18000, '2026-10-01'); C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b2', amt: 40000, usd: 2000, usdAt: 'to', date: '2026-10-01' }); compraUsd(s, 2, 1000, '2026-11-01'); assert.match(C.alBorrar(s, d.id)[0], /VOO.*en esa casa/); d.del = 1; assert.equal(C.huecos(s)[0].tipo, 'usdCasa'); assert.equal(C.holdings(s).VOO.cost, 20000); });

// ---------- 2. Dólares que salen antes de entrar ----------
const usd = () => { const s = mk(); s.fx.USD = { rate: 20, date: T }; s.assets.VOO = { ticker: 'VOO', cur: 'USD', cls: 'etf' }; s.prices.VOO = { price: 500, cur: 'USD', date: T }; return s; };
test('Una compra en dólares anterior al depósito se frena al registrarla', () => { const s = usd(); dep(s, 1000, 18000, '2026-12-10'); const x = { kind: 'compra', cur: 'USD', acc: 'b', ticker: 'VOO', qty: 2, usd: 1000, feeUSD: 0, amt: 0 }; assert.match(C.validateTx(s, { ...x, date: '2026-11-20' })[0], /solo tenías US\$0\.00/); assert.deepEqual(C.validateTx(s, { ...x, date: '2026-12-10' }), []); });
test('Si ya existe, su costo en pesos es desconocido: ni cero ni ganancia, y el efectivo no carga un costo ajeno', () => {
  const s = usd(), k = compraUsd(s, 2, 1000, '2026-11-20'); dep(s, 1000, 18000, '2026-12-10'); const antes = JSON.stringify(s), h = C.holdings(s, T), v = h.VOO, c = C.heldAt(h, 'USD', 'b');
  assert.equal(v.costPending, true); assert.equal(v.unrealized, null); assert.equal(v.usd.cost, 1000); assert.equal(c.qty, 0); assert.equal(c.cost, 0); const y = Q.yields(s, T); assert.equal(y.unrealizedGain, 0); assert.ok(y.unrealizedPending.includes('VOO')); assert.equal(C.patrimony(s, T).returns, 2000); assert.equal(C.patrimony(s, T).histUnknown, true); assert.equal(Q.distributable(s, T, 'nominal').available == null || Q.distributable(s, T, 'nominal').available === 0, true);
  assert.equal(JSON.stringify(s), antes); assert.equal(C.huecos(s)[0].id, k.id); C.updateTx(s, k.id, { date: '2026-12-11' }); assert.equal(C.holdings(s, T).VOO.cost, 18000); assert.equal(C.holdings(s, T).VOO.unrealized, 2000); assert.deepEqual(C.huecos(s), []);
});
test('Con dólares a medias y un depósito mayor después, los que quedan cuestan lo que costaron', () => { const s = usd(); dep(s, 400, 7000, '2026-10-01'); compraUsd(s, 2, 1000, '2026-11-01'); dep(s, 1000, 19000, '2026-12-01'); const h = C.holdings(s, T), c = C.heldAt(h, 'USD', 'b'); assert.equal(h.VOO.costPending, true); assert.equal(c.qty, 400); cerca(c.cost, 7600); assert.equal(C.huecos(s)[0].falta, 600); });
test('Borrar o mover el depósito que pagó una compra se explica antes', () => { const s = usd(), d = dep(s, 1000, 18000, '2026-10-01'); compraUsd(s, 2, 1000, '2026-11-01'); assert.match(C.alBorrar(s, d.id)[0], /VOO.*US\$1,000\.00/); assert.ok(C.validateTx(s, { ...d, date: '2026-12-01' }).length); assert.ok(C.validateTx(s, { ...d, usd: 500 }).length); assert.deepEqual(C.validateTx(s, { ...d, amt: 18500 }), []); });
test('Vender en dólares más de lo que había tampoco es ganancia', () => { const s = usd(); dep(s, 1000, 18000, '2026-10-01'); const k = compraUsd(s, 2, 1000, '2026-11-01'); C.addTx(s, { kind: 'venta', cur: 'USD', acc: 'b', ticker: 'VOO', qty: 2, usd: 1000, feeUSD: 0, fx: 20, date: '2026-12-01' }); assert.equal(C.holdings(s, T).VOO.realized, 2000); k.del = 1; const p = C.patrimony(s, T); assert.equal(C.holdings(s, T).VOO.realized, 0); assert.equal(p.sinCompra, 20000); assert.equal(Q.distributable(s, T, 'nominal').available, null); });

// ---------- 3. Historial ----------
const larga = () => { const s = mk(); pon(s); compra(s, 100, 100000, '2026-07-10'); s.prices.AAA = { price: 1000, cur: 'MXN', date: T }; return s; }, serie = s => Object.fromEntries(C.patrimonySeries(s, 12).map(x => [x.ym, x]));
test('Subir el precio de hoy no cambia el pasado: lo que no se sabe queda vacío', () => {
  const s = larga(), a = serie(s); s.prices.AAA = { price: 1500, cur: 'MXN', date: T }; const b = serie(s); for (const m of Object.keys(a).filter(m => m !== '2026-12')) assert.deepEqual(b[m], a[m], m); assert.equal(a['2026-12'].value, 100000); assert.equal(b['2026-12'].value, 150000);
  assert.equal(b['2026-10'].value, null); assert.deepEqual(b['2026-10'].sinPrecio, ['AAA']); assert.equal(b['2026-10'].contrib, 100000);
});
test('Un cierre semanal sí da el valor de ese mes, con los títulos que tenías al terminar', () => {
  const s = larga(); s.prices.AAA = { price: 1200, cur: 'MXN', date: '2026-10-28' }; CI.guarda(s, '2026-10-28'); compra(s, 0.5, 600, '2026-10-30'); s.prices.AAA = { price: 9000, cur: 'MXN', date: T }; const b = serie(s); assert.equal(b['2026-10'].value, C.r2(100000 - 100000 - 600 + 100.5 * 1200)); assert.equal(b['2026-09'].value, null); assert.equal(b['2026-11'].value, null);
});
test('Un precio viejo dentro de un cierre no se hace pasar por el de ese mes', () => { const s = larga(); s.prices.AAA = { price: 1200, cur: 'MXN', date: '2026-08-01' }; CI.guarda(s, '2026-10-28'); s.prices.AAA = { price: 9000, cur: 'MXN', date: T }; assert.equal(serie(s)['2026-10'].value, null); });
test('En dólares también hace falta el tipo de cambio de entonces', () => { const s = usd(); dep(s, 1000, 18000, '2026-08-01'); compraUsd(s, 1, 500, '2026-08-02'); const a = serie(s)['2026-10']; assert.equal(a.value, null); assert.ok(a.sinPrecio.includes('VOO')); s.prices.VOO = { price: 600, cur: 'USD', date: '2026-10-30' }; s.fx.USD = { rate: 19, date: '2026-10-30' }; CI.guarda(s, '2026-10-30'); s.prices.VOO = { price: 900, cur: 'USD', date: T }; s.fx.USD = { rate: 25, date: T }; assert.equal(serie(s)['2026-10'].value, 1100 * 19); });
test('Sin inversiones, el historial es exacto', () => { const s = mk(); s.accounts.push({ id: 'p', name: 'Capital', type: 'ahorro', block: 'patrimonio', capKnown: true, upd: 1 }); C.addTx(s, { kind: 'transfer', sub: 'aportacion', acc: 'd', to: 'p', amt: 7000, date: '2026-08-10' }); C.addTx(s, { kind: 'rendimiento', acc: 'p', amt: 50, date: '2026-10-10' }); const b = serie(s); assert.deepEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-12'].map(m => [b[m].value, b[m].contrib]), [[0, 0], [7000, 7000], [7000, 7000], [7050, 7000], [7050, 7000]]); });

// ---------- 4. Lo que las pruebas no notaban ----------
test('Proyectar con deuda: cada mes cobra la tasa anual entre 12', () => {
  for (const [amt, tasa, start, pago] of [[12000, 60, 0, 0], [5000, 36, 20000, 300], [30000, 87.6, 100000, 1500]]) { let d = amt; const e = []; for (let m = 1; m <= 6; m++) { d = d + d * tasa / 100 / 12; d -= Math.min(d, pago); e.push(start - d); } const p = X.proyecta({ start, monthly: pago, rate: 0, months: 6, deudas: [{ amt, tasa }] }); for (let m = 1; m <= 6; m++) cerca(p[m].v - (p[m].falta || 0), e[m - 1], `${amt} mes ${m}`); }
});
test('Los intereses de tu tarjeta llevan IVA', () => { const s = sana({ dia: T, tarjeta: true }); C.addTx(s, { kind: 'gasto', cat: 'Compras personales', acc: 'k', amt: 10000, date: '2026-12-01' }); assert.ok(TA.saveCard(s, { name: 'Tarjeta', acc: 'k', kind: 'credito', reward: 'ninguna', fee: 0, feePer: 'anual', carry: 10000, rate: 50, verified: T, feeAt: T }).card); const d = K.deudaCara(s, T); assert.equal(d.list.length, 1, JSON.stringify(d)); assert.equal(d.list[0].tasa, 58); assert.equal(d.anual, 5800); });
test('Un dividendo en dólares es rendimiento, no cambio de precio', () => {
  const s = usd(); dep(s, 1000, 20000, '2026-10-01'); compraUsd(s, 2, 1000, '2026-10-02'); CI.guarda(s, '2026-12-22'); C.addTx(s, { kind: 'dividendo', cur: 'USD', acc: 'b', ticker: 'VOO', usd: 30, feeUSD: 3, fx: 20, date: '2026-12-28' }); s.prices.VOO = { price: 510, cur: 'USD', date: T }; const z = CI.puente(s, CI.fotos(s)[0], T); assert.equal(z.rendimientos, 540); assert.equal(z.inversion, 400); assert.equal(z.cambio, 940); cerca(z.suma, 940);
});

// ---------- Al azar, contra una cuenta aparte ----------
test('400 historias con compras y ventas borradas, movidas o repetidas: nunca más ganancia que la que se puede demostrar', () => {
  let n = 77; const q = m => (n = (n * 1103515245 + 12345) & 0x7fffffff) % m; let mal = 0, bien = 0;
  for (let i = 0; i < 400; i++) {
    const s = mk(), l = []; pon(s, 500000, '2026-07-01'); let dia = '2026-07-02', hay = 0; for (let k = 0; k < 8; k++) { dia = C.addDays(dia, 1 + q(9)); if (!hay || q(2)) { const c = 1 + q(20); hay += c; l.push(compra(s, c, c * (50 + q(100)), dia)); } else { const v = 1 + q(hay); hay -= v; l.push(venta(s, v, v * (50 + q(100)), dia)); } }
    const t = l[q(l.length)], op = q(5); if (op === 0) t.del = 1; else if (op === 1) t.date = C.addDays(t.date, 20 + q(40)); else if (op === 2 && t.kind === 'compra') t.qty = Math.max(1, t.qty - 1 - q(10)); else if (op === 3 && t.kind === 'venta') venta(s, t.qty, t.amt, C.addDays(t.date, 0));
    s.prices.AAA = { price: 80, cur: 'MXN', date: T };
    let qty = 0, cost = 0, real = 0, suelto = 0; const vivos = l.concat(C.liveTx(s).filter(x => x.kind === 'venta' && !l.includes(x))).filter(x => !x.del), peso = x => (x.kind === 'compra' ? 0 : 1); vivos.sort((a, b) => a.date.localeCompare(b.date) || peso(a) - peso(b));
    for (const x of vivos) if (x.kind === 'compra') { qty += x.qty; cost += x.amt; } else { const z = Math.min(qty, x.qty), base = qty ? cost * z / qty : 0, suyo = x.amt * z / x.qty; real += suyo - base; suelto += x.amt - suyo; qty -= z; cost -= base; }
    const p = C.holdings(s, T).AAA, a = C.patrimony(s, T), d = Q.distributable(s, T, 'nominal'); assert.ok(Math.abs((p?.realized || 0) - real) < .2, `${i} ${p?.realized} ${real}`); assert.ok(Math.abs((a.sinCompra || 0) - suelto) < .2, `${i} hueco`); assert.ok(Math.abs(a.returns - (real + qty * 80 - cost)) < .3, `${i} ${a.returns}`);
    if (suelto > .01) { mal++; assert.equal(d.available, null, String(i)); } else { bien++; assert.ok(d.available != null && d.available <= Math.max(0, real) + .3, `${i} ${d.available} ${real}`); }
  }
  assert.ok(mal > 60 && bien > 60, `${mal} ${bien}`);
});
