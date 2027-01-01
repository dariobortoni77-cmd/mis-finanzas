// Fase 3B: optimizador mexicano, oportunidades y simulador (instituciones y tasas ficticias).
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
const TODAY = C.todayStr();
let passed = 0;
const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const T = C.todayStr(), ago = n => C.addDays(T, -n), inn = n => C.addDays(T, n);
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);
const N = x => O.normalize(x);
const base = () => {
  const s = C.emptyState(); s.setupDone = true; s.created = ago(100);
  s.accounts.push(
    { id: 'deb', name: 'Débito', inst: 'Banco Uno', type: 'debito', block: 'cotidiano' },
    { id: 'a', name: 'Ahorro A', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 6, rateDate: T, capKnown: true, guarantee: 'ipab', tax: 'retencion' },
    { id: 'p', name: 'Promo P', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 12, rateDate: T, limit: 25000, rateOver: 0, capKnown: true, guarantee: 'ipab', tax: 'retencion', promo: 'sí' },
    { id: 'bro', name: 'Bolsa', inst: 'Casa Dos', type: 'inversion', block: 'patrimonio' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 200000, date: ago(100) });
  R.setCfg(s, 'isr', 0.9); R.setCfg(s, 'protectMode', 'nominal'); return s;
};
const move = (s, from, to, amt) => C.addTx(s, { kind: 'transfer', sub: 'general', acc: from, to, amt, date: T });

test('Tasa efectiva: capitalización diaria, mensual y al vencimiento (base 360)', () => {
  near(O.effectiveRate(N({ rate: 10, freq: 'diaria', kind: 'ahorro' })), (Math.pow(1 + .1 / 365, 365) - 1) * 100, 1e-6);
  near(O.effectiveRate(N({ rate: 10, freq: 'mensual', kind: 'ahorro' })), (Math.pow(1 + .1 / 12, 12) - 1) * 100, 1e-6);
  near(O.effectiveRate(N({ rate: 7, kind: 'gobierno', termDays: 28 })), (Math.pow(1 + .07 * 28 / 360, 365 / 28) - 1) * 100, 1e-6);
  near(O.realRate(10, 4), (1.1 / 1.04 - 1) * 100, 1e-9); assert.equal(O.realRate(10, null), null);
});
test('Rendimiento en pesos: antes y después de impuestos; sin dato fiscal no se supone', () => {
  const o = { rate: 10, kind: 'ahorro', tax: 'retencion' };
  const e = O.earn(N(o), 100000, 365, { isr: 0.9 });
  near(e.gross, 100000 * (Math.pow(1 + .1 / 365, 365) - 1)); assert.ok(e.net < e.gross - 890 && e.net > e.gross - 1000);
  const x = O.earn(N(o), 100000, 365, {}); assert.equal(x.net, null); assert.ok(x.notes.some(n => n.includes('antes de impuestos')));
  assert.equal(O.earn(N({ ...o, tax: 'exento' }), 1000, 30, {}).tax, 0);
  near(O.earn(N({ rate: 7, kind: 'gobierno', termDays: 28 }), 100000, 28, {}).gross, 100000 * .07 * 28 / 360);
});
test('Tope promocional, tasa del excedente y fin de la promoción', () => {
  const o = N({ rate: 12, kind: 'promo', limit: 25000, rateOver: 4, freq: 'mensual' });
  near(O.earn(o, 50000, 30).gross, (25000 * .12 + 25000 * .04) / 365 * 30);
  const u = O.earn(N({ rate: 12, limit: 25000, freq: 'mensual' }), 50000, 30); near(u.gross, 25000 * .12 / 365 * 30); assert.ok(u.notes.some(n => n.includes('no se sabe la tasa')));
  const v = O.earn(N({ rate: 12, freq: 'mensual', promoEnd: inn(10), rateAfter: 3 }), 10000, 30); near(v.gross, 10000 * (.12 * 10 + .03 * 20) / 365);
  near(O.earn(N({ rate: 12, freq: 'mensual', promoEnd: inn(10) }), 10000, 30).gross, 10000 * .12 * 10 / 365);
  near(O.earn(N({ rate: 12, freq: 'mensual', req: 'compra', reqOk: false, rateNoReq: 2 }), 10000, 30).gross, 10000 * .02 * 30 / 365);
});
test('Comparar: una tasa mayor nunca se declara superior por sí sola', () => {
  const s = base();
  O.saveProduct(s, { name: 'Financiera X', kind: 'otro', rate: 14, guarantee: 'prosofipo', tax: 'retencion', verified: TODAY });
  O.saveProduct(s, { name: 'Sin datos', kind: 'ahorro', rate: 15, verified: TODAY });
  O.saveProduct(s, { name: 'Gemela', kind: 'ahorro', rate: 7, guarantee: 'ipab', tax: 'retencion', verified: TODAY });
  O.saveProduct(s, { name: 'Casi igual', kind: 'ahorro', rate: 6.01, guarantee: 'ipab', tax: 'retencion', verified: TODAY });
  O.saveProduct(s, { name: 'A plazo', kind: 'gobierno', rate: 8, termDays: 91, tax: 'retencion', verified: TODAY });
  R.setCfg(s, 'minGain', 50);
  const c = O.compare(s, { amount: 100000, currentId: 'acc:a' }), v = n => c.rows.find(r => r.o.name === n).vs;
  assert.equal(v('Financiera X').verdict, 'gana_mas_con_cambios'); assert.ok(v('Financiera X').worse.includes('menor protección'));
  assert.equal(v('Sin datos').verdict, 'falta_informacion'); assert.equal(v('Gemela').verdict, 'mejora_comparable'); assert.equal(v('Casi igual').verdict, 'trivial');
  assert.ok(v('A plazo').worse[0].includes('menos liquidez'));
  assert.equal(O.compare(s, { amount: 100000, days: 28, currentId: 'acc:a' }).rows.find(r => r.o.name === 'A plazo').usable, false);
});
test('Verificación: una tasa con más de 30 días o vencida se señala', () => {
  const s = base(); O.saveProduct(s, { name: 'Vieja', rate: 20, verified: ago(45), guarantee: 'ipab', tax: 'retencion' }); O.saveProduct(s, { name: 'Vencida', rate: 20, promoEnd: ago(1) });
  const c = O.compare(s, { amount: 1000, currentId: 'acc:a' });
  assert.equal(c.rows.find(r => r.o.name === 'Vieja').vs.verdict, 'falta_informacion'); assert.equal(c.rows.find(r => r.o.name === 'Vencida').usable, false);
  assert.ok(O.saveProduct(s, { name: 'X', rate: 300 }).errs.length); assert.ok(O.saveProduct(s, { name: 'X', rate: 3, url: 'javascript:alert(1)' }).errs.length);
});
test('Historial de tasas y entrada para proveedores futuros', () => {
  const s = base(); const p = O.saveProduct(s, { name: 'CETES 28', kind: 'gobierno', termDays: 28, rate: 7, verified: ago(5) }).product;
  O.saveProduct(s, { ...p, rate: 6.8, verified: ago(3) }, p.id); assert.equal(s.wealth.products[0].hist[0].rate, 7);
  const r = O.ingestQuotes(s, 'demo', [{ name: 'CETES 28', rate: 6.5, verified: T }, { name: 'CETES 28', rate: 9, verified: ago(50) }, { name: 'Nuevo', rate: 5 }]);
  assert.equal(r.done.length, 1); assert.equal(r.rejected.length, 2);
  const q = s.wealth.products[0]; assert.deepEqual([q.rate, q.src, q.termDays, q.hist.length], [6.5, 'proveedor:demo', 28, 2]);
});
test('Reparto con tope y liquidez mínima', () => {
  const s = base(); O.saveProduct(s, { name: 'Plazo', kind: 'gobierno', rate: 9, termDays: 91, tax: 'retencion' });
  const x = O.split(s, { amount: 200000, liquidMin: 100000 }), g = n => x.rows.find(r => r.o.name === n)?.amount;
  assert.deepEqual([g('Promo P'), g('Plazo'), g('Ahorro A')], [25000, 100000, 75000]); assert.equal(x.unallocated, 0);
  s.accounts[2].req = 'compra mensual'; assert.equal(O.split(s, { amount: 1000 }).rows[0].o.name, 'Plazo');
});
test('Oportunidad: promoción sin usar, cuantificada por día, mes y año', () => {
  const s = base(), x = O.opportunities(s).find(o => o.type === 'promo_sin_usar');
  assert.equal(x.move, 25000); near(x.yearly, 1500); near(x.daily, 4.11); near(x.monthly, 125); assert.ok(x.conds[0].includes('25,000'));
  O.saveProduct(s, { name: 'Mejor', kind: 'ahorro', rate: 8, guarantee: 'ipab', tax: 'retencion' }); s.accounts[2].req = 'compra';
  const y = O.opportunities(s).filter(o => o.type === 'promo_sin_usar'); assert.equal(y.length, 1); assert.ok(y[0].pending && y[0].limits[0].includes('sin confirmar')); // aunque haya otra opción
  move(s, 'a', 'p', 25000); assert.ok(!O.opportunities(s).some(o => o.type === 'promo_sin_usar'));
});
test('Oportunidad: excedente del tope, efectivo sin rendir y beneficio desconocido', () => {
  const s = base(); move(s, 'a', 'p', 60000); move(s, 'a', 'bro', 10000);
  const o = O.opportunities(s), e = o.find(x => x.type === 'excedente'), i = o.find(x => x.type === 'sin_rendir');
  assert.equal(e.move, 35000); near(e.yearly, 2100); near(i.yearly, 10000 * (.06 - .009)); assert.ok(o.indexOf(e) < o.indexOf(i));
  s.accounts[2].rateOver = null; const u = O.opportunities(s).find(x => x.type === 'excedente'); assert.equal(u.yearly, null); assert.ok(u.limits[0].includes('No se sabe'));
});
test('Oportunidad: promoción por vencer solo cuenta los días que quedan', () => {
  const s = base(); s.accounts[2].promoEnd = inn(20); s.accounts[2].rateAfter = 5;
  const x = O.opportunities(s).find(o => o.type === 'promo_sin_usar'); near(x.yearly, 1500 * 20 / 365); near(x.monthly, x.yearly);
  move(s, 'a', 'p', 25000); const v = O.opportunities(s).find(o => o.type === 'promo_vence'); near(v.yearly, 25000 * .07); assert.ok(v.risk);
});
test('Oportunidad: requisito pendiente; confirmado este mes desaparece', () => {
  const s = base(); move(s, 'a', 'p', 25000); s.accounts[2].req = 'una compra al mes';
  assert.ok(O.opportunities(s).some(o => o.type === 'requisito')); O.setReqMet(s.accounts[2], true); assert.ok(!O.opportunities(s).some(o => o.type === 'requisito'));
});
test('Protección: suma todas las cuentas de la institución y necesita la UDI', () => {
  const s = base(); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 3300000, date: ago(100) }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 100000, date: ago(100) });
  assert.ok(O.opportunities(s).find(o => o.type === 'proteccion').limits[0].includes('UDI'));
  R.setCfg(s, 'udi', 8.5); const x = O.opportunities(s).find(o => o.type === 'proteccion'); assert.equal(x.amount, 3600000 - 3400000);
});
test('Rendimiento real negativo y concentración informan sin prometer ganancia', () => {
  const s = base(); s.settings.infl = { pct: 7, date: T }; const o = O.opportunities(s), r = o.find(x => x.type === 'real_negativo');
  assert.ok(r.loss < 0); assert.equal(r.yearly, null); assert.ok(o.find(x => x.type === 'concentracion').limits[0].includes('no una instrucción'));
  s.settings.infl.pct = 2; assert.ok(!O.opportunities(s).some(x => x.type === 'real_negativo'));
});
test('Oportunidades: menor protección se advierte y lo trivial va al final', () => {
  const s = base(); s.accounts[2].archived = true; O.saveProduct(s, { name: 'Financiera X', kind: 'otro', rate: 14, guarantee: 'prosofipo', tax: 'retencion' });
  const x = O.opportunities(s).find(o => o.dest); assert.ok(x.conds.some(c => c.includes('menor protección')));
  R.setCfg(s, 'minGain', 1e6); const l = O.opportunities(s); assert.ok(l.find(o => o.dest).trivial); assert.equal(O.oppSummary(l).best, null);
});
test('Simulador: nunca toca los datos y mide cada efecto', () => {
  const s = base(); C.addTx(s, { kind: 'rendimiento', acc: 'a', amt: 3000, date: T }); s.settings.infl = { pct: 4, date: T };
  const snap = JSON.stringify(s), sim = (ops, o) => O.simulateMoves(s, ops, o);
  const keep = sim([]); assert.deepEqual(keep.delta, { yearly: 0, liquid: 0, total: 0 });
  const promo = sim([{ from: 'acc:a', to: 'acc:p', amt: 25000 }]); near(promo.delta.yearly, (3000 - 25000 * .009 * 1.055) - 25000 * (Math.exp(.051) - 1), 2); assert.equal(promo.delta.total, 0); assert.equal(promo.after.enjoy, 3000);
  const enjoy = sim([{ from: 'acc:a', to: 'uso', amt: 3000 }]); assert.deepEqual([enjoy.after.enjoy, enjoy.after.breaks, enjoy.delta.total], [0, 0, -3000]);
  const much = sim([{ from: 'acc:a', to: 'uso', amt: 5000 }]); assert.equal(much.after.breaks, 2000);
  const all = sim([{ reinvest: true }]); assert.deepEqual([all.after.enjoy, all.after.protected - keep.after.protected, all.delta.yearly], [0, 3000, 0]);
  const inv = sim([{ from: 'acc:a', to: 'nueva', amt: 50000 }]); assert.equal(inv.delta.liquid, -50000); assert.equal(inv.after.risk.variable, 50000); assert.ok(inv.after.notes.some(n => n.includes('no se conoce')));
  assert.ok(inv.after.future[3].v < keep.after.future[3].v); assert.ok(sim([{ from: 'acc:a', to: 'nueva', amt: 50000 }], { varPct: 12 }).after.future[3].v > keep.after.future[3].v);
  assert.ok(sim([{ from: 'acc:a', to: 'acc:p', amt: 9e6 }]).errs.length);
  assert.equal(JSON.stringify(s), snap);
});
test('Simulador: después de la promoción no se supone que la tasa sigue', () => {
  const s = base(); s.accounts[2].promoEnd = inn(180); s.accounts[2].rateAfter = 3; move(s, 'a', 'p', 25000);
  const f = O.simulateMoves(s, []).before.future; const a = O.earn(O.fromAccount(s, s.accounts[1]), 175000, 365, O.marketOf(s)).net / 175000, p = O.earn(O.fromAccount(s, s.accounts[2]), 25000, 365, O.marketOf(s)).net / 25000;
  const q = Math.exp(.03 - .009); near(f[1].v, 175000 * (1 + a) ** 5 + 25000 * (1 + p) + 2000, 500); assert.ok(f[1].v < 175000 * (1 + a) ** 5 + 25000 * (1 + p) * q ** 4 + 1);
  delete s.accounts[2].promoEnd; const g = O.simulateMoves(s, []).before.future[3].v - 175000 * (1 + a) ** 20; assert.ok(g > 25000 && g < 25000 + 20 * 3000, 'el tope limita el crecimiento: ' + g);
});
test('Opciones guardadas en la versión 1.8 siguen disponibles; leer no modifica datos viejos', () => {
  const s = base(); s.settings.cajaSims = [{ name: 'Opción vieja', rate: 9, limit: null }]; delete s.wealth; const j = JSON.stringify(s);
  assert.ok(O.options(s).some(o => o.name === 'Opción vieja')); O.opportunities(s); O.compare(s, { amount: 10 }); O.position(s); assert.equal(JSON.stringify(s), j);
});
test('Revisión: el seguro es por institución en el simulador y al comparar', () => {
  const s = base(); s.accounts[2].limit = null; C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 2800000, date: ago(90) }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'p', amt: 3000000, date: ago(90) }); R.setCfg(s, 'udi', 8.5);
  const r = O.simulateMoves(s, []).before.risk; assert.deepEqual([r.protegido, r.sin_proteccion], [3400000, 2600000]);
  const z = base(); C.addTx(z, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 2800000, date: ago(90) }); R.setCfg(z, 'udi', 8.5);
  const c = O.compare(z, { amount: 3000000, currentId: 'acc:a' }).rows.find(x => x.o.id === 'acc:p'); assert.equal(c.uncovered, 0); assert.ok(!c.vs.worse.some(w => w.includes('fuera')));
});
test('Revisión: nunca se mezclan cifras antes y después de impuestos', () => {
  const s = base(); s.accounts[1].rate = 10; s.accounts[2].archived = true;
  O.saveProduct(s, { name: 'Sin dato', kind: 'ahorro', rate: 10 }); O.saveProduct(s, { name: 'Con dato', kind: 'ahorro', rate: 10.5, tax: 'retencion' });
  const p = s.wealth.products[0].id; near(O.simulateMoves(s, [{ from: 'acc:a', to: p, amt: 100000 }]).delta.yearly, 0, 1);
  assert.equal(O.compare(s, { amount: 100000 }).rows[0].o.name, 'Con dato'); assert.equal(O.split(s, { amount: 100000 }).rows[0].o.name, 'Con dato');
  assert.equal(O.opportunities(s).find(o => o.dest).dest, s.wealth.products[1].id);
});
console.log(`\n${passed} pruebas pasaron`);
