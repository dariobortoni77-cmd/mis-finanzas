// Pruebas de regresión de la revisión independiente previa a la versión 2.0. Solo datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as K from '../js/capas.js';
import * as G from '../js/riesgo.js';
import * as D from '../js/decisiones.js';
import * as P from '../js/reparto.js';
import * as I from '../js/insights.js';
import * as O from '../js/optimizador.js';
import { merge, keepHistory } from '../js/sync.js';
import { reloj } from './apoyo/anio.mjs'; reloj('2026-12-29'); // fecha fija: el día 1 la renta del mes anterior aparece vencida

let ok = 0, bad = 0;
const test = (n, f) => { try { f(); ok++; } catch (e) { bad++; console.log('✗', n, '\n  ', e.message.split('\n').slice(0, 12).join('\n   ')); } };
const T = C.todayStr(), DAY = 864e5, ago = n => C.addDays(T, -n), cp = x => JSON.parse(JSON.stringify(x));
const ym = n => { let m = C.monthOf(T); for (let i = 0; i < n; i++) m = C.prevMonth(m); return m; };
const tx = (s, kind, acc, amt, date, x = {}) => C.addTx(s, { kind, acc, amt, date, ...x });
const base = () => { const s = C.emptyState(); s.setupDone = true; s.accounts.push(
  { id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'aho', name: 'Ahorro', type: 'ahorro', block: 'ahorro' },
  { id: 'c1', name: 'Cuenta A', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 7, capKnown: true }, { id: 'bro', name: 'Bolsa', type: 'inversion', block: 'patrimonio', capKnown: true },
  { id: 'tc', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 10, payDay: 28 }); return s; };
const start = (s, acc, amt, d = 300) => tx(s, 'ajuste', acc, amt, ago(d), { sub: 'inicial' });
const months = (s, n, { inc = 30000, need = 12000, fun = 5000, cat = 'Sueldo' } = {}) => { for (let i = n; i >= 1; i--) { const v = typeof inc === 'function' ? inc(i) : inc; if (v) tx(s, 'ingreso', 'deb', v, ym(i) + '-01', { cat }); if (need) tx(s, 'gasto', 'deb', need, ym(i) + '-02', { cat: 'Comida' }); if (fun) tx(s, 'gasto', 'deb', fun, ym(i) + '-03', { cat: 'Restaurantes' }); } return s; };
const LIM = { lossIdea: 9000, lossTotal: 20000, riskCapital: 120000, essential: 12000, emergencyMonths: 3, liquidMin: 0, neededSoon: 0, horizon: 8 };
const lim = (s, o = {}) => { assert.ok(G.approve(s, { ...LIM, ...o }, { ack: true }).saved); return s; };
const ORD = ['emergencias', 'metas', 'oportunidades', 'crecimiento', 'disfrutar'], pesos = s => { R.setCfg(s, 'protectMode', 'nominal'); return s; };
const older = (s, d) => { s.wealth.limits = s.wealth.limits.map(r => ({ ...r, at: r.at - d * DAY })); s.wealth.refs = s.wealth.refs.map(r => ({ ...r, at: r.at - d * DAY })); return s; };
const enjoy = s => R.distributable(s).available, bal = s => JSON.stringify(C.balances(s));

// ---------- Un peso, un solo destino ----------
test('A1: el dinero del fondo no se ofrece para disfrutar, reservar, retirar ni repartir', () => {
  const s = months(pesos(base()), 4); start(s, 'c1', 100000); tx(s, 'rendimiento', 'c1', 10000, ago(5)); assert.equal(enjoy(s), 10000);
  K.savePlan(s, { kind: 'emergencia', amt: 110000, acc: 'c1' }); assert.equal(enjoy(s), 0);
  assert.ok(R.reserve(s, 10000).err); assert.equal(R.checkWithdraw(s, { acc: 'c1', to: 'deb', amt: 1 }).max, 0); assert.ok(R.withdraw(s, { acc: 'c1', to: 'deb', amt: 10000 }).errs.length);
  assert.equal(D.maxAllowed(s, { type: 'retirar', from: 'c1', to: 'deb', amt: 1 }).amount, 0);
  lim(s); P.setPrefs(s, { order: ORD }); assert.deepEqual(P.plan(s).yields.rows, []);
});
test('A1: lo apartado en parte solo limita esa parte; también compromisos y oportunidades', () => {
  for (const [kind, x] of [['emergencia', {}], ['oportunidad', {}], ['compromiso', { name: 'Viaje', date: C.addDays(T, 40) }]]) { const s = pesos(base()); start(s, 'c1', 100000); tx(s, 'rendimiento', 'c1', 10000, ago(5)); K.savePlan(s, { kind, amt: 104000, acc: 'c1', ...x }); assert.equal(enjoy(s), 6000, kind); }
});
test('A2: "disponible para gastar" descuenta lo apartado, una sola vez y con su explicación', () => {
  const s = base(); start(s, 'deb', 50000); K.savePlan(s, { kind: 'emergencia', amt: 30000, acc: 'deb' }); K.savePlan(s, { kind: 'compromiso', name: 'Colegiatura', amt: 15000, acc: 'deb', date: C.addDays(T, 50) });
  const a = C.available(s); assert.equal(a.now, 5000); assert.equal(C.r2(a.lines.reduce((x, l) => x + l[1], 0)), 5000); assert.ok(a.lines.some(l => /emergencias/.test(l[0])));
  assert.equal(D.maxAllowed(s, { type: 'gasto', from: 'deb', amt: 1 }).amount, 5000); assert.notEqual(I.canIBuy(s, 30000).state, 'comodo');
  s.settings.savingsTarget = 30000; assert.equal(C.available(s).now, 5000, 'apartar en débito ya es el ahorro del mes');
});
test('A2: apartar más de lo que hay nunca resta más que el saldo', () => { const s = base(); start(s, 'deb', 10000); K.savePlan(s, { kind: 'emergencia', amt: 90000, acc: 'deb' }); assert.equal(C.available(s).now, 0); });
test('A2: el fondo guardado en ahorro no se sugiere para comprar', () => {
  const s = base(); start(s, 'aho', 30000); start(s, 'deb', 1000); K.savePlan(s, { kind: 'emergencia', amt: 30000, acc: 'aho' });
  const b = I.canIBuy(s, 20000); assert.equal(b.state, 'compromete'); assert.ok(b.lines.some(l => /30,000/.test(l) && /no se cuentan/.test(l)));
});
test('M7: el mismo ahorro no cubre el fondo y una meta', () => {
  const s = months(base(), 6); start(s, 'aho', 30000); s.goals.push({ id: 'g', name: 'Viaje', cost: 30000, saved: 30000, date: C.addDays(T, 100) }); K.savePlan(s, { kind: 'emergencia', amt: 30000, acc: 'aho' }); lim(s, { emergencyMonths: 2.5 });
  const p = P.plan(s); assert.equal(p.em.missing, 0); assert.ok(p.need_.metas.need > 0);
});
test('M1: rendimientos e ingreso no llenan dos veces la misma necesidad', () => {
  const s = pesos(months(base(), 6)); start(s, 'c1', 100000); tx(s, 'rendimiento', 'c1', 30000, ago(5)); s.settings.infl = { pct: 0, date: T }; lim(s); P.setPrefs(s, { order: ORD, opp: 10000 });
  const p = P.plan(s), y = k => p.yields.rows.find(r => r.key === k)?.amt || 0; assert.equal(y('emergencias'), 30000); assert.equal(p.mine.low.by.emergencias, 6000); assert.equal(y('oportunidades') + p.mine.low.by.oportunidades, 10000);
});
test('M8: el fondo de emergencia no se propone a plazo', () => {
  const s = base(); start(s, 'bro', 50000); O.saveProduct(s, { name: 'Pagaré X', kind: 'pagare', rate: 10, termDays: 360, verified: T }); const mv = () => O.opportunities(s).filter(o => /pagar/i.test(o.conds[0])).map(o => o.move);
  assert.deepEqual(mv(), [50000]); K.savePlan(s, { kind: 'emergencia', amt: 50000, acc: 'bro' }); assert.deepEqual(mv(), []);
});

// ---------- Ingresos que se repiten y de una sola vez ----------
const parcial = s => P.emergencyCases(s).cases.find(c => c.id === 'parcial');
test('A3: vender un coche no se vuelve tu ingreso principal', () => {
  const s = months(base(), 6, { inc: 20000, need: 18000, fun: 1000 }); tx(s, 'ingreso', 'deb', 120000, ym(3) + '-10', { cat: 'Otros ingresos' });
  const h = P.record(s); assert.equal(h.main.name, 'Sueldo'); assert.equal(h.income.high, 20000); assert.equal(h.extra, 120000); assert.equal(parcial(s).gap, 18000); assert.equal(parcial(s).at[1].amt, 108000);
});
test('A3: una herencia no tapa la falta de ingresos', () => { const s = months(base(), 6, { inc: 10000, need: 12000, fun: 1000 }); tx(s, 'ingreso', 'deb', 300000, ym(3) + '-10', { cat: 'Otros ingresos' }); assert.equal(parcial(s).gap, 12000); });
test('A3: extras frecuentes pero no de casi todos los meses quedan fuera', () => {
  const a = months(base(), 3, { inc: 20000 }); for (const i of [1, 2]) tx(a, 'ingreso', 'deb', 30000, ym(i) + '-15', { cat: 'Otros ingresos' }); assert.equal(P.record(a).income.mid, 20000);
  const b = months(base(), 6, { inc: 20000 }); for (const i of [1, 3, 5]) tx(b, 'ingreso', 'deb', 9000 * i, ym(i) + '-15', { cat: 'Otros ingresos' }); assert.equal(P.record(b).income.mid, 20000);
  const c = months(base(), 1, { inc: 20000 }); tx(c, 'ingreso', 'deb', 100000, ym(1) + '-15', { cat: 'Otros ingresos' }); assert.deepEqual([P.record(c).income.low, P.record(c).income.mid], [20000, 20000]);
});
test('A3: lo que tú marcas manda, en los dos sentidos', () => {
  const s = months(base(), 6, { inc: 20000 }), t = tx(s, 'ingreso', 'deb', 50000, ym(2) + '-20', { cat: 'Sueldo', once: true }); assert.equal(P.record(s).income.high, 20000); assert.equal(P.record(s).extraGuessed, false); t.once = false; s.tx.find(x => x.id === t.id).once = false; assert.equal(P.record(s).income.high, 70000);
});
test('A3: un ingreso de otra categoría que llega todos los meses sí se repite', () => { const s = months(base(), 6, { cat: 'Otros ingresos', inc: 15000 }); assert.equal(P.record(s).income.mid, 15000); assert.equal(P.record(s).extra, 0); });
test('Un retiro de capital o de rendimientos no es ingreso', () => { const s = base(); start(s, 'c1', 300000); for (let i = 6; i >= 1; i--) { tx(s, 'transfer', 'c1', 15000, ym(i) + '-01', { to: 'deb', sub: i % 2 ? 'retiro_capital' : 'retiro_rend' }); tx(s, 'gasto', 'deb', 15000, ym(i) + '-02', { cat: 'Comida' }); } assert.equal(P.record(s).income.high, 0); assert.equal(P.record(s).extra, 0); });
test('M5: si cobras cada tres meses se usa el promedio y se avisa', () => { const s = months(base(), 6, { inc: i => (i % 3 === 0 ? 90000 : 0) }), i = P.record(s).income; assert.equal(i.low, 0); assert.equal(i.mid, 30000); assert.equal(i.irregular, true); assert.equal(P.record(months(base(), 6)).income.irregular, false); });
test('Meses sin registros no son meses sin ingresos', () => { const s = months(base(), 8); s.tx = s.tx.filter(t => ![ym(3), ym(4)].includes(C.monthOf(t.date))); assert.equal(P.record(s).income.low, 30000); assert.equal(P.record(s).empty, 2); });
test('Un ingreso fijo que empieza en meses no cuenta hoy', () => { const s = base(); s.recurring.push({ id: 'x', name: 'Sueldo', kind: 'ingreso', amt: 10000, cat: 'Sueldo', freq: 'monthly', day: 1, active: true, start: C.addDays(T, 200) }); assert.equal(P.fixed(s, 'ingreso'), null); });

// ---------- Inflación y referencia ----------
const five = (pct = 5) => { const s = base(); start(s, 'c1', 500000, 1825); tx(s, 'rendimiento', 'c1', 150000, ago(10)); s.settings.infl = { pct, date: T }; G.track(s, true); return s; };
test('A4: bajar la inflación no libera dinero, ni hoy ni después; subirla sí protege desde hoy', () => {
  for (const pct of [4, 3, 1, 0, -5]) { const s = five(), was = enjoy(s); older(s, 3); s.settings.infl = { pct, date: T }; assert.ok(enjoy(s) <= was + .01, 'sin guardar'); G.track(s); assert.ok(enjoy(s) <= was + .01); older(s, 30); assert.ok(enjoy(s) <= was + 638000 * .1 * 31 / 365, 'un mes después: solo cambia el ritmo de ese mes'); }
});
test('A4: tampoco sin límites aprobados, ni si llega desde otro dispositivo', () => {
  const a = five(), was = enjoy(a); assert.equal(G.history(a).length, 0); a.savedAt = 1; const b = cp(a); b.settings.infl = { pct: 0, date: T }; b.stamps = { settings: Date.now() }; b.savedAt = 2; const m = merge(a, b); assert.equal(m.settings.infl.pct, 0); assert.ok(enjoy(m) <= was + .01);
});
test('A4: proteger solo los pesos espera 7 días; volver a proteger el poder de compra aplica hoy', () => {
  const s = five(), was = enjoy(s); older(s, 3); R.setCfg(s, 'protectMode', 'nominal'); G.track(s); assert.equal(enjoy(s), was); assert.equal(R.protectMode(s), 'real'); assert.ok(G.waiting(s).length); older(s, 7.1); assert.equal(enjoy(s), 150000);
  R.setCfg(s, 'protectMode', 'real'); G.track(s); assert.ok(enjoy(s) < 150000);
});
test('A4: reinvertir para no perder valor tampoco se borra', () => { const s = five(), n = () => R.reinvestNeed(s).need; const was = n(); older(s, 3); s.settings.infl.pct = 0; G.track(s); assert.ok(n() >= was - .01); });
test('A4: marcar un error recalcula solo a los 7 días', () => { const s = five(50), was = enjoy(s); older(s, 3); s.settings.infl.pct = 5; G.track(s); const w = G.waiting(s).find(x => x.key === 'infl'); assert.ok(!G.markCorrection(s, w.id, 'Escribí 50 en vez de 5').err); assert.equal(enjoy(s), was); older(s, 7.1); assert.ok(enjoy(s) > was); });
test('A5: mover la fecha de referencia no libera dinero de golpe', () => {
  const s = five(); delete s.accounts[2].capKnown; s.accounts[2].capUnknown = true; R.setReference(s, { capital: 500000, date: ago(1825) }); older(s, 20); const was = enjoy(s); R.setReference(s, { capital: 500000, date: ago(11) }); assert.ok(enjoy(s) <= was + .01); assert.ok(R.distributable(s).limits.some(l => /7 días/.test(l))); older(s, 7.1); assert.ok(enjoy(s) > was);
});
test('El historial sobrevive a restaurar un respaldo, y borrar todo sí lo elimina', () => {
  const s = five(), old = cp(s); old.wealth.limits = []; assert.equal(keepHistory(old, s).wealth.limits.length, 2);
});

test('A4 y A5: cambiar en las primeras 24 horas tampoco libera dinero hoy', () => {
  const s = five(); s.wealth.limits = []; G.track(s); const was = enjoy(s); s.settings.infl.pct = 0; G.track(s); assert.ok(enjoy(s) <= was + .01); older(s, 7.1); assert.equal(enjoy(s), 150000);
  const u = five(); delete u.accounts[2].capKnown; u.accounts[2].capUnknown = true; R.setReference(u, { capital: 500000, date: ago(1825) }); const w = enjoy(u); R.setReference(u, { capital: 500000, date: ago(11) }); assert.ok(enjoy(u) <= w + .01);
});
test('A4: no se acepta una inflación negativa', () => { const s = five(); assert.ok(R.setInflation(s, -5)); assert.equal(s.settings.infl.pct, 5); assert.equal(R.setInflation(s, 0), null); });
test('M10: configurar de nuevo desde la 1.9 no revive límites viejos', () => {
  const s = older(lim(base()), 40); s.savedAt = 1; const w = C.emptyState(); w.setupDone = true; w.resetAt = Date.now(); w.savedAt = 2; delete w.wealth.plans; delete w.wealth.limits; delete w.wealth.journal; w.accounts = [{ id: 'z', name: 'n', type: 'debito', block: 'cotidiano' }]; assert.equal((merge(s, w).wealth.limits || []).length, 0);
  const b = cp(base()); b.created = ago(400); b.resetAt = Date.now(); assert.equal(merge(s, b).wealth.limits.length, s.wealth.limits.length, 'restaurar una copia vieja sí los conserva');
});

// ---------- Segunda vuelta del revisor ----------
test('N1: marcar un error y volver a la cifra anterior no libera dinero', () => {
  const run = mark => { const s = five(); older(s, 3); s.settings.infl.pct = 0; G.track(s); if (mark) G.markCorrection(s, G.waiting(s).find(w => w.key === 'infl').id, 'error'); older(s, 1); s.settings.infl.pct = 5; G.track(s); older(s, 8); return enjoy(s); };
  assert.equal(run(true), run(false), 'la marca no cambia nada'); assert.ok(run(true) < enjoy(five()) + 100, 'solo cuenta el día que estuvo en 0%');
});
test('N2: un equipo atrasado con otra inflación no reescribe el pasado', () => {
  for (const pct of [3, 0]) for (const first of [true, false]) { const a = five(), was = enjoy(a), b = cp(a); b.wealth.limits = []; b.settings.infl = { pct, date: ago(9) }; G.track(b, true); b.wealth.limits = b.wealth.limits.map(r => ({ ...r, id: r.id + 'b', at: r.at + (first ? -5 : 5) * 1000 })); a.stamps = { settings: 5 }; b.stamps = { settings: 1 }; a.savedAt = 2; b.savedAt = 1; const m = merge(a, b); assert.equal(m.settings.infl.pct, 5); assert.ok(enjoy(m) <= was + .01, `${pct} ${enjoy(m)}`); }
});
test('N3: restaurar un respaldo con otra referencia (o sin ella) también espera 7 días', () => {
  const s = five(); delete s.accounts[2].capKnown; s.accounts[2].capUnknown = true; const none = cp(s), late = cp(s); R.setReference(late, { capital: 500000, date: ago(11) }); R.setReference(s, { capital: 500000, date: ago(1825) }); const was = enjoy(s);
  assert.ok(enjoy(late) > was); const x = keepHistory(late, s); assert.ok(enjoy(x) <= was + .01); assert.equal(R.activeRef(x).id, R.activeRef(late).id, 'manda la restaurada');
  const y = keepHistory(none, s); R.setReference(y, { capital: 500000, date: ago(11) }); assert.ok(enjoy(y) <= was + .01); assert.ok(enjoy(keepHistory(late, y)) <= was + .01, 'dos restauraciones');
  const q = cp(s); R.setReference(q, { capital: 500000, date: ago(11) }); const w = keepHistory(none, q); R.setReference(w, { capital: 500000, date: ago(11) }); assert.ok(enjoy(w) <= was + .01, 'la que seguía en espera tampoco se pierde');
  x.wealth.cfg.refsBefore.v[0].at -= 8 * DAY; assert.ok(enjoy(x) > was);
});
test('N4: ingresos variables sin otra fuente sí cuentan; un depósito enorme no', () => {
  const v = months(base(), 6, { inc: i => (i % 2 ? 40000 : 0), cat: 'Otros ingresos' }); assert.ok(P.record(v).income.mid > 0); assert.equal(P.record(v).extra, 0);
  assert.equal(P.record(months(base(), 2, { inc: 20000, cat: 'Negocio – utilidades' })).income.mid, 20000);
  const f = months(base(), 6, { inc: 20000 }); for (const i of [1, 4]) tx(f, 'ingreso', 'deb', 8000, ym(i) + '-09', { cat: 'Otros ingresos' }); assert.equal(P.record(f).extra, 16000); f.recurring.push({ id: 'q', name: 'Renta que cobro', kind: 'ingreso', amt: 8000, cat: 'Otros ingresos', freq: 'monthly', day: 9, active: true }); assert.equal(P.record(f).extra, 0);
  const c = months(base(), 6, { inc: 20000, need: 18000, fun: 0 }); for (let i = 6; i; i--) tx(c, 'ingreso', 'deb', 500, ym(i) + '-05', { cat: 'Otros ingresos' }); tx(c, 'ingreso', 'deb', 120000, ym(3) + '-10', { cat: 'Otros ingresos' }); assert.equal(P.record(c).main.name, 'Sueldo'); assert.equal(P.record(c).extra, 120000); assert.ok(Math.abs(parcial(c).gap - 17500) < 1);
});
test('N4: si solo hay un ingreso suelto se pide confirmarlo, no se dice que ganas $0', () => { const s = months(base(), 3, { inc: 0 }); tx(s, 'ingreso', 'deb', 50000, ym(2) + '-04', { cat: 'Otros ingresos' }); const z = P.situation(s); assert.equal(z.state, 'sin_datos'); assert.ok(/confirmar/.test(z.missing[0])); });
test('N5: el ahorro sin destino se menciona mientras falte el fondo', () => { const s = lim(months(base(), 6)); start(s, 'aho', 36000); assert.ok(P.situation(s).missing.some(m => /36,000 en ahorro sin destino/.test(m))); K.savePlan(s, { kind: 'emergencia', amt: 36000, acc: 'aho' }); assert.ok(!P.situation(s).missing.some(m => /sin destino/.test(m))); });
test('N6: lo ya reservado para disfrutar se puede retirar aunque el resto sea para oportunidades', () => { const s = pesos(base()); start(s, 'c1', 100000); tx(s, 'rendimiento', 'c1', 10000, ago(5)); assert.ok(!R.reserve(s, 5000).err); K.savePlan(s, { kind: 'oportunidad', amt: 110000, acc: 'c1' }); assert.equal(K.layers(s).by.disfrutar, 5000); assert.equal(R.checkWithdraw(s, { acc: 'c1', to: 'deb', amt: 5000 }).over, 0); assert.ok(R.checkWithdraw(s, { acc: 'c1', to: 'deb', amt: 6000 }).over > 0); assert.ok(R.withdraw(s, { acc: 'c1', to: 'deb', amt: 5000 }).saved); });

// ---------- Verificación final ----------
const pay = (s, i, amt, cat = 'Sueldo', d = '-05') => tx(s, 'ingreso', 'deb', amt, ym(i) + d, { cat });
test('D1: un sueldo que creció, o pagado en partes desiguales, cuenta completo', () => {
  const a = base(); for (let i = 40; i; i--) pay(a, i, i > 12 ? 5000 : 16000); assert.equal(P.record(a).income.mid, 16000); assert.equal(P.record(a).extra, 0);
  const b = base(); for (let i = 6; i; i--) { pay(b, i, 15000); for (const d of ['-06', '-13', '-20', '-27']) pay(b, i, 500, 'Sueldo', d); } assert.equal(P.record(b).income.mid, 17000);
  const c = base(); for (let i = 12; i; i--) pay(c, i, i > 2 ? 5000 : 18000); assert.equal(P.record(c).income.high, 18000, 'empleo nuevo de dos meses');
  const e = base(); for (let i = 6; i; i--) { pay(e, i, 12000, 'Otros ingresos'); for (const d of ['-06', '-13']) pay(e, i, 500, 'Otros ingresos', d); } assert.equal(P.record(e).income.mid, 13000, 'otra categoría que se repite');
});
test('D2: aceptar una corrección a 0% y después volver a 5% no deja dinero liberado', () => {
  const s = five(), was = enjoy(s); older(s, 3); s.settings.infl.pct = 0; G.track(s); G.markCorrection(s, G.waiting(s).find(w => w.key === 'infl').id, 'error'); older(s, 8); s.settings.infl.pct = 5; G.track(s); assert.ok(enjoy(s) < was + 1000, enjoy(s));
});
test('D2: tampoco volviendo a una cifra casi igual; las correcciones reales y hacia arriba sí valen', () => {
  const run = (a, b, c) => { const s = five(); s.wealth.limits = []; s.settings.infl.pct = a; G.track(s, true); older(s, 3); s.settings.infl.pct = b; G.track(s); G.markCorrection(s, R.steps(s, 'infl').at(-1).id, 'error'); older(s, 8); s.settings.infl.pct = c; G.track(s); return R.inflated(s, ago(365)); };
  assert.ok(run(5, 0, 4.9) > 1.045); assert.ok(run(50, 5, 5.2) < 1.06, 'era 50 por error'); assert.ok(run(3, 5, 5.2) > 1.049, 'subirla protege más');
});
test('D3: la cifra vigente sí cuenta hacia adelante cuando los equipos no coincidían', () => {
  const s = five(); s.wealth.limits = []; for (const [pct, id] of [[5, 'a'], [3, 'b']]) { s.settings.infl.pct = pct; const x = cp(s); x.wealth.limits = []; G.track(x, true); s.wealth.limits.push(...x.wealth.limits.filter(r => r.fact === 'infl').map(r => ({ ...r, id, at: r.at + (id === 'b' ? 5 : 0) }))); }
  const at = Date.now() + 1095 * DAY, g = R.inflated(s, ago(0), C.addDays(C.todayStr(), 1095), at); assert.ok(Math.abs(g - 1.03 ** 3) < .002, g); assert.ok(R.inflated(s, ago(365)) > 1.049, 'el pasado, con la mayor');
});
test('D4: un sueldo viejo no oculta el ingreso de este año, y lo que se dedujo se dice', () => {
  const s = months(base(), 6, { inc: i => (i % 2 ? 40000 : 0), cat: 'Otros ingresos' }); pay(s, 30, 9000); assert.ok(P.record(s).income.mid > 0); assert.ok(P.situation(s).missing.some(m => /como tu ingreso habitual/.test(m)));
  assert.ok(!P.situation(months(base(), 6)).missing.some(m => /como tu ingreso habitual/.test(m)));
});

// ---------- Plazos y lo ya hecho este mes ----------
test('M2: el plazo se cumple: 6 meses son 6 meses', () => {
  const s = months(base(), 6); lim(s); P.setPrefs(s, { order: ORD, pace: 6 }); const got = []; let has = 0, d = T;
  for (let i = 0; i < 6; i++) { s.wealth.plans = has ? [{ id: 'e', kind: 'emergencia', acc: 'aho', amt: has, at: 1, upd: 1 }] : []; const q = cp(s); if (has) tx(q, 'ajuste', 'aho', has, T, { sub: 'inicial' }); q.wealth.cfg.reparto.v.paceFrom = C.addDays(C.monthStart(C.monthOf(T)), 0); { let m = C.monthOf(T); for (let k = 0; k < i; k++) m = C.prevMonth(m); q.wealth.cfg.reparto.v.paceFrom = m + '-01'; } const a = P.plan(q).need_.emergencias.need; got.push(a); has = C.r2(has + a); }
  assert.deepEqual(got, [6000, 6000, 6000, 6000, 6000, 6000]); assert.equal(has, 36000);
});
test('M2: guardar otra vez lo mismo no reinicia el plazo', () => { const s = base(); P.setPrefs(s, { order: ORD, pace: 6 }); s.wealth.cfg.reparto.v.paceFrom = ym(2) + '-05'; P.setPrefs(s, { pace: 6, opp: 100 }); assert.equal(P.prefs(s).paceFrom, ym(2) + '-05'); P.setPrefs(s, { pace: 8 }); assert.equal(P.prefs(s).paceFrom, T); });
test('M3: lo que ya ahorraste o invertiste este mes no se vuelve a pedir', () => {
  const s = months(base(), 6); lim(s); P.setPrefs(s, { order: ORD }); const a = P.plan(s).mine.low.by.emergencias; tx(s, 'transfer', 'deb', a, T, { to: 'aho', sub: 'ahorro' }); assert.equal(P.plan(s).mine.low.todo.emergencias, 0); K.savePlan(s, { kind: 'emergencia', amt: a, acc: 'aho' }); const z = P.plan(s); assert.equal(z.em.missing, C.r2(36000 - a)); assert.equal(z.mine.low.todo.emergencias + 0, C.r2(z.mine.low.by.emergencias - a));
  const g = months(base(), 6); start(g, 'c1', 100000); lim(g, { emergencyMonths: 0 }); P.setPrefs(g, { order: ORD, years: 5 }); R.setCfg(g, 'target', 400000); const b = P.plan(g).mine.low; assert.equal(b.todo.crecimiento, 5000); tx(g, 'transfer', 'deb', 5000, T, { to: 'c1', sub: 'inversion' }); assert.equal(P.plan(g).mine.low.todo.crecimiento, 0);
});
test('M3: un depósito directo a tu patrimonio cuenta como ya invertido', () => {
  const s = base(); for (let i = 6; i >= 0; i--) { const d = i ? ym(i) + '-01' : T; tx(s, 'ingreso', 'deb', 15000, d, { cat: 'Sueldo' }); if (i) tx(s, 'gasto', 'deb', 12000, d, { cat: 'Comida' }); tx(s, 'ingreso', 'c1', 10000, d, { cat: 'Negocio – utilidades' }); }
  lim(s, { emergencyMonths: 0 }); P.setPrefs(s, { order: ORD, years: 1 }); R.setCfg(s, 'target', 600000); const p = P.plan(s).mine.low; assert.equal(p.by.crecimiento, 13000); assert.equal(p.todo.crecimiento, 3000);
});
test('Sacar capital y regresarlo no es inversión nueva', () => { const s = base(); start(s, 'c1', 100000); tx(s, 'transfer', 'c1', 5000, T, { to: 'deb', sub: 'retiro_capital' }); tx(s, 'transfer', 'deb', 5000, T, { to: 'c1', sub: 'inversion' }); assert.equal(C.monthStats(s, C.monthOf(T)).investedNet, 0); });

// ---------- Pagos ----------
test('M4: la renta pendiente no se cuenta como gasto indispensable y además como pago', () => {
  const s = base(); s.catClass.Renta = 'n'; for (let i = 6; i >= 1; i--) { tx(s, 'ingreso', 'deb', 20000, ym(i) + '-01', { cat: 'Sueldo' }); tx(s, 'gasto', 'deb', 8000, ym(i) + '-28', { cat: 'Renta', recur: 'r1' }); tx(s, 'gasto', 'deb', 12000, ym(i) + '-02', { cat: 'Comida' }); }
  s.recurring.push({ id: 'r1', name: 'Renta', kind: 'gasto', amt: 8000, cat: 'Renta', freq: 'monthly', day: 31, active: true, start: ym(6) + '-01' }); const z = P.situation(s); assert.equal(z.need, 20000); assert.equal(z.duties.total, 0); assert.equal(P.plan(s).options[0].mid.short, 0);
});
test('M4: una compra a meses cuenta por mensualidad, no completa y además por mensualidad', () => {
  const s = months(base(), 6, { need: 3000 }); for (let i = 6; i >= 1; i--) tx(s, 'gasto', 'tc', 6000, ym(i) + '-05', { cat: 'Salud', msi: 6 }); const z = P.situation(s); assert.ok(z.need + z.duties.monthly <= 9000 + .01, `${z.need} + ${z.duties.monthly}`);
});
test('M4: una mensualidad que termina no se proyecta un año', () => {
  const s = months(base(), 3), c0 = C.cardStatus(s, 'tc'); s.accounts[4].msiPrev = [{ desc: 'Tele', monthly: 1000, left: 2, since: T }]; const c = P.emergencyCases(s).cases.find(x => x.id === 'total'); assert.equal(C.r2(c.at[3].amt - 12000 * 12), 1000); assert.ok(c0);
});
test('M4: la crisis de 6 meses no repite la renta', () => { const s = base(); start(s, 'deb', 100000); s.recurring.push({ id: 'r1', name: 'Renta', kind: 'gasto', amt: 8000, cat: 'Comida', freq: 'monthly', day: 31, active: true, start: T.slice(0, 8) + '01' }); lim(s, { emergencyMonths: 0 }); assert.equal(D.crisis(D.measure(s), G.activeLimits(s).values, s, 6).need, 72000); });

// ---------- Coherencia entre secciones ----------
test('M6: gastar más de lo declarado se avisa', () => { const s = months(base(), 6, { need: 20000, inc: 40000 }); start(s, 'aho', 36000); K.savePlan(s, { kind: 'emergencia', amt: 36000, acc: 'aho' }); lim(s); const z = P.situation(s); assert.equal(z.under.target, 60000); assert.ok(z.missing.some(m => /60,000/.test(m))); });
test('M9: compras, retiros, simulador y asistente avisan lo mismo del fondo y dan el mismo monto', () => {
  const s = five(); start(s, 'deb', 50000); lim(s); const n = G.fundNote(s); assert.match(n, /36,000/); assert.ok(I.canIBuy(s, 100).lines.includes(n)); assert.ok(D.simulate(s, { type: 'retirar', from: 'c1', to: 'deb', amt: 100 }).notes.includes(n));
  const a = I.answer(s, 'como va mi patrimonio').lines; assert.ok(a.includes(n)); assert.ok(a.some(l => l.includes(I.fmt(enjoy(s)))));
});
test('Nada de esto cambia saldos ni movimientos', () => { const s = months(five(), 6), b = bal(s), n = s.tx.length; lim(s); P.setPrefs(s, { order: ORD, pace: 6, opp: 5000, years: 5 }); K.savePlan(s, { kind: 'emergencia', amt: 1000, acc: 'aho' }); P.plan(s); P.emergencyCases(s); O.opportunities(s); C.available(s); G.track(s); assert.equal(bal(s), b); assert.equal(s.tx.length, n); });

// ---------- Al azar ----------
test('Al azar (400 estados): lo que ofrecen todas las secciones cabe en el dinero que hay', () => {
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
  for (let i = 0; i < 400; i++) {
    const s = months(base(), ri(1, 8), { inc: () => (rnd() < .2 ? 0 : ri(5000, 40000)), need: ri(3000, 20000), fun: ri(0, 9000) }); for (const a of ['deb', 'aho', 'c1', 'bro']) start(s, a, ri(0, 200000)); tx(s, 'rendimiento', 'c1', ri(1, 40000), ago(ri(1, 200))); if (rnd() < .5) pesos(s); s.settings.infl = { pct: ri(0, 9), date: T };
    if (rnd() < .4) tx(s, 'transfer', 'c1', ri(1, 20000), ago(ri(0, 60)), { to: 'deb', sub: 'retiro_capital' }); if (rnd() < .4) tx(s, 'ingreso', 'deb', ri(1, 90000), ago(ri(0, 100)), { cat: 'Otros ingresos' }); if (rnd() < .4) tx(s, 'gasto', 'tc', ri(100, 9000), ago(ri(0, 90)), { cat: 'Ropa', msi: 6 });
    for (const kind of ['emergencia', 'oportunidad']) if (rnd() < .7) K.savePlan(s, { kind, amt: ri(100, 90000), acc: ['deb', 'aho', 'c1', 'bro'][ri(0, 3)] });
    lim(s, { emergencyMonths: ri(0, 6) }); P.setPrefs(s, { order: P.PRESETS[i % 3].order, opp: ri(1, 40000), pace: rnd() < .5 ? ri(1, 12) : null, years: 3 }); R.setCfg(s, 'target', ri(1000, 900000));
    const b = C.balances(s), lay = K.layers(s), of = (bl, l) => lay.rows.filter(r => r.block === bl && r.liquid && l.includes(r.purpose)).reduce((x, r) => x + r.amt, 0), e = enjoy(s), p = P.plan(s);
    assert.ok(e == null || e <= of('patrimonio', ['libre']) + .02, 'disfrutar'); assert.ok(Math.max(0, C.available(s).now) <= Math.max(0, of('cotidiano', ['cotidiano'])) + .02, `gastar ${C.available(s).now} ${of('cotidiano', ['cotidiano'])}`);
    if (p.mine) for (const a of [p.mine.low, p.mine.mid]) { assert.ok(Math.abs(a.income - a.essential - a.duties - a.rows.reduce((x, r) => x + r.amt, 0) - a.rest) < .02); for (const r of a.rows) assert.ok(r.left >= 0 && r.done >= 0 && Math.abs(r.left + r.done - r.amt) < .01); const y = p.yields.rows?.find(r => r.key === 'emergencias')?.amt || 0; assert.ok(a.todo.emergencias + y <= p.em.missing + .02 || p.em.target == null, 'fondo dos veces'); }
    assert.equal(JSON.stringify(C.balances(s)), JSON.stringify(b));
  }
});
console.log(`${ok} pruebas pasaron${bad ? `, ${bad} fallaron` : ''}`); process.exit(bad ? 1 : 0);
