// Correcciones de la 2.2.1: gastos fijos vencidos, inversiones por casa de bolsa y tarjeta vencida. Datos inventados.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
import * as C from '../js/core.js'; import * as F from '../js/fijos.js'; import * as R from '../js/rendimientos.js'; import * as G from '../js/riesgo.js'; import * as D from '../js/decisiones.js'; import * as K from '../js/capas.js';
import { recommendations } from '../js/insights.js'; import { parse } from '../js/parser.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('✓', name); };
const base = () => { const s = C.emptyState(); s.setupDone = true; s.created = '2026-11-01'; s.accounts = [{ id: 'd', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'b1', name: 'Casa Uno', type: 'inversion', block: 'patrimonio' }, { id: 'b2', name: 'Casa Dos', type: 'inversion', block: 'ahorro' }, { id: 'k', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 10, payDay: 30 }]; C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 50000, date: '2026-11-01' }); return s; };
const renta = (x = {}) => ({ id: 'r', name: 'Renta', kind: 'gasto', cat: 'Hogar', amt: 8000, acc: 'd', freq: 'monthly', day: 5, active: true, start: '2026-01-01', ...x });
const con = (...l) => { const s = base(); s.recurring.push(...(l.length ? l : [renta()])); return s; };
const paga = (s, date, x = {}) => C.addTx(s, { kind: 'gasto', cat: 'Hogar', amt: 8000, acc: 'd', date, desc: 'Renta', recur: 'r', ...x });
const late = (s, d) => C.overdueRecurring(s, d).map(p => p.date), pend = (s, d) => C.available(s, d).pend.map(p => p.date);

t('vencido: sigue descontándose por semanas y al cambiar de mes', () => {
  const s = con(); const v = d => C.available(s, d);
  assert.equal(v('2026-12-05').now, 42000); assert.equal(v('2026-12-06').now, 42000); assert.equal(v('2026-12-31').now, 42000); assert.equal(v('2026-12-31').lateExp, 8000);
  assert.equal(v('2027-01-01').now, 34000); assert.deepEqual(late(s, '2027-02-20'), ['2026-12-05', '2027-01-05', '2027-02-05']);
  const l = K.layers(s, '2026-12-20'); assert.equal(l.by.compromiso, 8000); assert.equal(v('2026-12-20').lines.reduce((a, x) => a + x[1], 0), v('2026-12-20').now);
  assert.equal(C.monthProjection(s, '2026-12-20').expense, 8000);
});
t('nada anterior a la fecha de arranque aparece como vencido', () => { const s = con(renta({ day: 28 })); assert.deepEqual(late(s, '2026-12-20'), []); assert.equal(C.available(s, '2026-07-29').now, C.available(s, '2026-07-29').liquid); });
t('pago tardío: cubre lo vencido y no el mes siguiente', () => {
  let s = con(); paga(s, '2026-12-30'); assert.deepEqual(late(s, '2026-12-30'), []); assert.deepEqual(pend(s, '2027-01-02'), ['2027-01-05']);
  s = con(); paga(s, '2027-01-04', { due: '2026-12-05' }); assert.deepEqual(pend(s, '2027-01-04'), ['2027-01-05']);
  s = con(); paga(s, '2027-01-05', { due: '2027-01-05' }); assert.deepEqual(late(s, '2027-01-10'), ['2026-12-05']); paga(s, '2027-01-12'); assert.deepEqual(late(s, '2027-01-12'), []);
  s = con(); paga(s, '2026-12-29', { recur: undefined }); assert.deepEqual(late(s, '2026-12-30'), []); // sin liga, con el nombre del fijo
  s = con(); paga(s, '2026-12-20', { recur: undefined, desc: 'Sillón' }); assert.deepEqual(late(s, '2026-12-20'), ['2026-12-05']); // otra compra parecida no lo borra
});
t('pago adelantado y a tiempo no deja vencidos', () => { const s = con(); paga(s, '2026-12-04'); paga(s, '2027-01-01'); paga(s, '2027-02-07'); assert.deepEqual(late(s, '2027-02-20'), []); });
t('resolver una fecha: solo esa, y se puede deshacer', () => { const s = con(); const [p] = C.overdueRecurring(s, '2027-01-20'); const undo = F.resuelve(s, p); assert.deepEqual(late(s, '2027-01-20'), ['2027-01-05']); undo(s); assert.deepEqual(late(s, '2027-01-20'), ['2026-12-05', '2027-01-05']); });
t('cambiar día o monto: ni inventa ni borra vencidos', () => {
  let s = con(); paga(s, '2026-12-05'); F.cambia(s, 'r', { ...s.recurring[0], day: 20 }, '2026-12-10'); assert.deepEqual(late(s, '2026-12-25'), []); assert.deepEqual(late(s, '2027-01-25'), ['2027-01-20']);
  s = con(renta({ day: 28 })); F.cambia(s, 'r', { ...s.recurring[0], day: 3 }, '2026-12-20'); assert.deepEqual(late(s, '2026-12-30'), ['2026-12-28']); assert.deepEqual(late(s, '2027-01-04'), ['2026-12-28', '2027-01-03']); // la de diciembre se sigue debiendo
  s = con(); F.cambia(s, 'r', { ...s.recurring[0], freq: 'weekly', day: 1 }, '2026-12-20'); assert.deepEqual(late(s, '2026-12-22'), ['2026-12-05', '2026-12-21']);
  s = con(); F.cambia(s, 'r', { ...s.recurring[0], amt: 9000 }, '2026-12-20'); assert.equal(C.available(s, '2026-12-20').lateExp, 8000); assert.equal(C.available(s, '2027-01-02').pendExp, 17000);
  s.recurring[0].active = false; assert.equal(C.available(s, '2027-01-02').pendExp, 0);
});
t('un ingreso fijo que no llegó no cuenta como dinero', () => { const s = con(renta({ kind: 'ingreso', cat: 'Sueldo' })); assert.equal(C.available(s, '2026-12-20').now, 50000); assert.deepEqual(late(s, '2026-12-20'), []); });
t('al azar: sin registrar nada, el disponible nunca sube de un día a otro', () => {
  let z = 7; const q = k => (z = (z * 48271) % 2147483647) % k;
  for (let i = 0; i < 60; i++) {
    const s = con(...Array.from({ length: 3 }, (_, j) => { const f = ['monthly', 'weekly', 'biweekly'][q(3)]; return renta({ id: 'r' + j, name: ['Renta', 'Luz', 'Internet'][j], cat: ['Hogar', 'Hogar', 'Suscripciones'][j], freq: f, day: f === 'weekly' ? q(7) : 1 + q(31), amt: 100 + q(900) }); }));
    let due = 0, paid = 0, prev = null;
    for (let d = '2026-12-01'; d <= '2027-02-10'; d = C.addDays(d, 1)) {
      const a = C.available(s, d), same = prev && C.monthOf(prev.d) === C.monthOf(d); if (same) assert.ok(a.now <= prev.now + 0.001, `${i} ${d}: ${prev.now} → ${a.now}`);
      if (q(6) === 0 && a.pend.length) { const p = a.pend[q(a.pend.length)], cerca = p.late || C.diffDays(d, p.date) <= 3; C.addTx(s, { kind: 'gasto', cat: p.r.cat, amt: p.amt, acc: 'd', date: d, recur: p.r.id, ...(!cerca || q(2) ? { due: p.date } : {}) }); paid++; const b = C.available(s, d); assert.ok(Math.abs(b.now - a.now) < 0.01, `${i} ${d}: pagar cambió el disponible ${a.now} → ${b.now}`); prev = { d, now: b.now }; } else prev = { d, now: a.now };
    }
    for (const r of s.recurring) due += C.occurrences(r, '2026-12-01', '2027-02-28').length; assert.equal(C.available(s, '2027-02-10').pend.length, due - paid);
  }
});
t('inicio: avisa del fijo y de la tarjeta vencidos', () => {
  const s = con(); assert.ok(recommendations(s, '2026-12-20').some(r => /Renta: venció/.test(r.title)));
  C.addTx(s, { kind: 'gasto', cat: 'Ropa', amt: 3000, acc: 'k', date: '2026-12-05' }); const l = d => recommendations(s, d).map(r => r.title).filter(x => /Tarjeta/.test(x));
  assert.match(l('2026-12-31')[0], /venció hace 1 día$/); C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', acc: 'd', to: 'k', amt: 3000, date: '2026-12-31' }); assert.deepEqual(l('2026-12-31'), []);
});

t('pago parcial: falta la diferencia hasta completarla o resolverla', () => {
  let s = con(); paga(s, '2026-12-20', { amt: 5000 }); let l = C.overdueRecurring(s, '2026-12-21'); assert.deepEqual([l[0].amt, l[0].full], [3000, 8000]);
  paga(s, '2026-12-22', { amt: 3000, due: '2026-12-05' }); assert.deepEqual(late(s, '2026-12-23'), []); assert.deepEqual(pend(s, '2027-01-02'), ['2027-01-05']);
  s = con(); paga(s, '2026-12-20', { amt: 5000, due: '2026-12-05' }); F.resuelve(s, C.overdueRecurring(s, '2026-12-21')[0]); assert.deepEqual(late(s, '2026-12-23'), []); assert.deepEqual(pend(s, '2027-01-02'), ['2027-01-05']);
  s = con(); paga(s, '2026-12-05', { amt: 7000 }); assert.deepEqual(late(s, '2026-12-23'), []); // recibo que varía un poco
});
t('nombres cortos y gastos que solo mencionan el fijo', () => {
  assert.ok(C.names('Luz', 'pagué la luz')); assert.ok(!C.names('Gas', 'gasté 200')); assert.ok(!C.names('', 'x'));
  const s = con(renta({ name: 'Gimnasio', cat: 'Gimnasio', amt: 900 })); assert.equal(parse(s, 'gasté 30 en agua en el gimnasio').recur, undefined); assert.equal(parse(s, 'pagué 900 de gimnasio').recur, 'r');
});
t('tarjeta vencida: el aviso sigue después del siguiente corte', () => {
  const s = con(); s.recurring = []; C.addTx(s, { kind: 'gasto', cat: 'Ropa', amt: 3000, acc: 'k', date: '2026-12-05' }); const od = d => C.cardOverdue(s, 'k', d);
  assert.equal(od('2026-12-30'), null); for (const d of ['2026-12-31', '2027-01-09', '2027-01-10', '2027-01-20', '2027-02-15']) assert.deepEqual(od(d), { amt: 3000, since: '2026-12-30' }, d);
  assert.match(recommendations(s, '2027-01-20').map(r => r.title).find(x => /Tarjeta/.test(x)), /venció hace 21 días/);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', acc: 'd', to: 'k', amt: 3000, date: '2027-01-20' }); assert.equal(od('2027-01-20'), null); assert.equal(od('2027-02-15'), null);
});

t('«ese fue el pago completo» depende de que el pago siga ahí', () => {
  const s = con(), x = paga(s, '2026-12-20', { amt: 5000, due: '2026-12-05' }), p = C.overdueRecurring(s, '2026-12-21')[0], undo = F.resuelve(s, p, 5000); assert.deepEqual(late(s, '2026-12-23'), []);
  C.updateTx(s, x.id, { amt: 4000 }); assert.equal(C.overdueRecurring(s, '2026-12-23')[0].amt, 4000); C.updateTx(s, x.id, { amt: 5000 }); C.deleteTx(s, x.id); assert.equal(C.overdueRecurring(s, '2026-12-23')[0].amt, 8000); C.restoreTx(s, x.id); assert.deepEqual(late(s, '2026-12-23'), []); undo(s); assert.equal(C.overdueRecurring(s, '2026-12-23')[0].amt, 3000);
});
t('pagar justo después de cambiar el día cubre la primera fecha nueva', () => { const s = con(renta({ day: 20 })); paga(s, '2026-12-20'); F.cambia(s, 'r', { ...s.recurring[0], day: 3 }, '2026-12-28'); paga(s, '2026-12-31'); assert.deepEqual(late(s, '2027-01-10'), []); });
t('al azar: editar un fijo no cambia lo vencido ni cobra dos veces un mes', () => {
  let z = 5; const q = k => (z = (z * 48271) % 2147483647) % k, T = Date.now;
  try { for (let i = 0; i < 1200; i++) {
    const s = con(renta({ day: 1 + q(28) })), solo = i % 2; let hoy = C.addDays('2026-12-01', q(40)), log = [];
    for (let e = 0; e < 8; e++) {
      Date.now = () => Date.parse(hoy + 'T18:00:00Z') + e; const l = C.available(s, hoy).pend, k = q(4);
      if (k === 0 && l.length) { const p = l[q(l.length)], f = [1, 1, 0.6][q(3)]; C.addTx(s, { kind: 'gasto', cat: 'Hogar', amt: C.r2(p.amt * f), acc: 'd', date: hoy, desc: 'Renta', recur: 'r', ...(q(3) ? { due: p.date } : {}) }); log.push('paga ' + hoy); }
      else if (k === 1 && C.overdueRecurring(s, hoy).length) F.resuelve(s, C.overdueRecurring(s, hoy)[0]);
      else { const ver = () => JSON.stringify(C.overdueRecurring(s, hoy).map(p => [p.date, p.amt])), a = ver(), x = q(2) ? { amt: 500 + q(9000) } : solo || q(3) ? { freq: 'monthly', day: 1 + q(28) } : [{ freq: 'weekly', day: q(7) }, { freq: 'biweekly', day: 15 }][q(2)]; F.cambia(s, 'r', { ...s.recurring[0], ...x }, hoy); log.push(hoy + JSON.stringify(x)); assert.equal(ver(), a, `${i} ${log.join(' | ')}`); }
      hoy = C.addDays(hoy, [0, 0, 1, 4, 12, 30][q(6)]);
    }
    if (solo) { const m = C.fijoOcc(s, s.recurring[0], hoy, '2027-08-31').filter(o => o.date >= '2026-12-01').map(o => C.monthOf(o.date)); assert.equal(new Set(m).size, m.length, `${i} mes doble ${log.join(' | ')}`); assert.equal(m.length, 9, `${i} mes sin cobro ${m} ${log.join(' | ')}`); }
  } } finally { Date.now = T; }
});

// ---------- Dos casas de bolsa ----------
const usd = (s, a, u, date = '2026-02-01') => C.addTx(s, { kind: 'transfer', acc: 'd', to: a, amt: u * 18, usd: u, usdAt: 'to', date });
t('dos casas: dólares y títulos en su cuenta', () => {
  const s = base(); usd(s, 'b1', 100); usd(s, 'b2', 50); assert.deepEqual([C.usdCash(s, 'b1'), C.usdCash(s, 'b2')], [100, 50]);
  for (const [a, q] of [['b1', 2], ['b2', 3]]) C.addTx(s, { kind: 'compra', ticker: 'VOO', qty: q, amt: q * 1000, acc: a, date: '2026-02-01' }); s.prices.VOO = { price: 1000, cur: 'MXN', date: '2026-02-01' }; s.fx.USD = { rate: 18, date: '2026-02-01' };
  const v = C.accountValues(s); assert.equal(v.b1.pos, 3800); assert.equal(v.b2.pos, 3900); assert.equal(C.heldAll(C.holdings(s), 'VOO').qty, 5); assert.equal(C.exposure(s).direct.VOO, 5000); assert.equal(G.exposures(s).instrument.VOO, 5000);
  const sale = { kind: 'venta', ticker: 'VOO', qty: 3, amt: 3000, date: '2026-02-02' }; assert.match(C.validateTx(s, { ...sale, acc: 'b1' })[0], /Solo tienes 2 .*Elige la casa/); assert.deepEqual(C.validateTx(s, { ...sale, acc: 'b2' }), []);
  assert.deepEqual(C.validateTx(s, { kind: 'comision', cur: 'USD', acc: 'b2', usd: 40, date: '2026-02-02' }), []);
  assert.equal(parse(s, 'vendí 1 titulos VOO').acc, 'b2'); const a = D.apply(s, { type: 'vender', ticker: 'VOO', amt: 5000 }); assert.deepEqual(a.errs, []); assert.equal(C.heldAll(C.holdings(a.s), 'VOO'), null);
});
t('registros viejos: vender o gastar dólares desde la otra casa conserva el total', () => {
  const s = base(); s.prices.VOO = { price: 1000, cur: 'MXN', date: '2026-02-01' }; C.addTx(s, { kind: 'compra', ticker: 'VOO', qty: 5, amt: 5000, acc: 'b1', date: '2026-02-01' }); C.addTx(s, { kind: 'venta', ticker: 'VOO', qty: 2, amt: 2400, acc: 'b2', date: '2026-02-02' });
  assert.equal(C.holdings(s).VOO.qty, 3); assert.equal(C.holdings(s).VOO.cost, 3000); assert.equal(Object.values(C.holdings(s)).reduce((a, p) => a + p.realized, 0), 0); assert.equal(C.huecos(s)[0].mxn, 400); // desde la 2.5 esa ganancia espera a que corrijas la cuenta
  usd(s, 'b1', 100); usd(s, 'b2', 50); C.addTx(s, { kind: 'compra', cur: 'USD', ticker: 'QQQ', qty: 1, usd: 120, acc: 'b1', date: '2026-02-03' }); assert.deepEqual([C.usdCash(s, 'b1'), C.usdCash(s, 'b2')], [0, 30]); assert.equal(C.holdings(s).QQQ.cost, 2160);
  const z = base(); C.addTx(z, { kind: 'comision', cur: 'USD', usd: 10, acc: 'b1', date: '2026-01-15' }); usd(z, 'b2', 50, '2026-01-10'); usd(z, 'b1', 100); assert.deepEqual([C.usdCash(z, 'b1'), C.usdCash(z, 'b2')], [90, 50]); // solo fechas en desorden
});
t('dividendo cobrado en otra cuenta se queda con su inversión', () => { const s = base(); C.addTx(s, { kind: 'compra', ticker: 'VOO', qty: 5, amt: 5000, acc: 'b1', date: '2026-02-01' }); C.addTx(s, { kind: 'dividendo', ticker: 'VOO', amt: 50, acc: 'b2', date: '2026-02-03' }); assert.equal(Object.keys(C.holdings(s)).length, 1); assert.equal(C.holdings(s).VOO.dividends, 50); });

const dir = mkdtempSync(join(tmpdir(), 'mf22-')); writeFileSync(join(dir, 'core.mjs'), execSync('git show 3a1b842:js/core.js', { cwd: new URL('..', import.meta.url) }));
const V = await import(pathToFileURL(join(dir, 'core.mjs'))); rmSync(dir, { recursive: true });
let z = 11; const q = k => (z = (z * 48271) % 2147483647) % k;
const azar = accs => {
  const s = base(); s.prices = { VOO: { price: 510, cur: 'USD', date: '2026-03-01' }, FIB: { price: 25, cur: 'MXN', date: '2026-03-01' } }; s.fx.USD = { rate: 17.5, date: '2026-03-01' };
  for (let i = 0; i < 40; i++) {
    const a = accs[q(accs.length)], date = C.addDays('2026-01-01', i), u = 10 + q(400), h = C.holdings(s), cash = C.usdCash(s, a), k = q(7), own = tk => C.heldAt(h, tk, a)?.qty || 0;
    const x = k === 0 ? { kind: 'transfer', acc: 'd', to: a, usd: u, usdAt: 'to', amt: u * 17 + q(200) } : k === 1 ? { kind: 'cambio', acc: a, dir: 'usd2mxn', usd: Math.min(u, cash), amt: Math.min(u, cash) * 17.8 } : k === 2 ? { kind: 'compra', cur: 'USD', acc: a, ticker: 'VOO', usd: Math.min(u, cash) * 0.9, feeUSD: 0, qty: Math.min(u, cash) * 0.9 / 500 }
      : k === 3 ? { kind: 'venta', cur: 'USD', acc: a, ticker: 'VOO', qty: own('VOO') / (1 + q(3)), usd: own('VOO') / 2 * 505, fx: 17.2 } : k === 4 ? { kind: 'compra', acc: a, ticker: 'FIB', qty: 1 + q(50), amt: 25 * (1 + q(50)) } : k === 5 ? { kind: 'venta', acc: a, ticker: 'FIB', qty: own('FIB') / 2, amt: 10 + q(900) } : { kind: 'dividendo', acc: a, ticker: 'FIB', amt: 5 + q(50) };
    const y = { date, ...x }; if (!C.validateTx(s, y).length) C.addTx(s, y);
  }
  return s;
};
t('al azar: con una sola casa, todo es idéntico a la 2.2', () => {
  for (let i = 0; i < 150; i++) { const s = azar(['b1']), a = C.holdings(s); for (const p of Object.values(a)) delete p.key; assert.deepEqual(a, V.holdings(s)); assert.deepEqual(C.accountValues(s), V.accountValues(s)); assert.deepEqual(C.patrimonyBreakdown(s), V.patrimonyBreakdown(s)); }
});
t('al azar: con dos casas, cada una da lo mismo que si estuviera sola, y el total no cambia', () => {
  for (let i = 0; i < 150; i++) {
    const s = azar(['b1', 'b2']), all = C.accountValues(s), old = V.accountValues(s);
    for (const b of ['b1', 'b2']) { const one = { ...s, tx: s.tx.filter(x => x.acc === b || x.to === b) }; assert.ok(Math.abs(V.accountValues(one)[b].pos - all[b].pos) < 0.02, `${i} ${b}`); }
    assert.ok(Math.abs(all.b1.pos + all.b2.pos - old.b1.pos - old.b2.pos) < 0.05, `total ${i}`);
  }
});
t('referencia guardada con la 2.2: la ganancia no se cuenta dos veces', () => {
  const s = base(); s.accounts[2].block = 'patrimonio'; for (const [a, k] of [['b1', 2], ['b2', 3]]) { C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: a, amt: k * 1000, date: '2026-02-01' }); C.addTx(s, { kind: 'compra', ticker: 'VOO', qty: k, amt: k * 1000, acc: a, date: '2026-02-01' }); }
  s.prices.VOO = { price: 1200, cur: 'MXN', date: C.todayStr() }; assert.equal(R.positionGains(s).reduce((x, g) => x + g.gain, 0), 1000);
  R.wealth(s).refs = [{ id: 'x', at: Date.now(), upd: 1, date: C.todayStr(), capital: 6000, snap: { value: 6000, generated: 1000, flow: 5000, adj: 0, cashed: 0, refunds: 0, reserved: 0, unknown: {}, pos: { VOO: { acc: 'b1', qty: 5, gain: 1000, sold: 0 } } } }];
  R.setCfg(s, 'protectMode', 'nominal'); C.addTx(s, { kind: 'rendimiento', acc: 'b1', amt: 700, date: C.todayStr() }); C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b1', amt: 3000, date: C.todayStr() }); assert.equal(R.distributable(s).available, 700); s.prices.VOO.price = 1300; assert.equal(R.distributable(s).available, 700); assert.equal(R.distributable(s).measures.find(m => m.basis === 'referencia').unreal, 500); // la ganancia en papel nueva no se reparte
});
console.log(n + ' pruebas pasaron');
