// Fase 3C: capas, límites, simulador y diario. Datos ficticios. Ejecutar: node tests/decisiones.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as K from '../js/capas.js';
import * as G from '../js/riesgo.js';
import * as D from '../js/decisiones.js';
import * as J from '../js/diario.js';
import { merge, keepHistory, seal, open, deriveKey, newSalt } from '../js/sync.js';
let passed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const { r2 } = C, T = C.todayStr(), ago = n => C.addDays(T, -n), DAY = 864e5;
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);
const copy = x => JSON.parse(JSON.stringify(x));
// Persona ficticia del diseño 3C
export function person({ known = true, infl = 4, etf = true } = {}) {
  const s = C.emptyState(); s.setupDone = true; s.created = ago(365); if (infl != null) s.settings.infl = { pct: infl, date: T };
  s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'aho', name: 'Ahorro', type: 'ahorro', block: 'ahorro' },
    { id: 'c1', name: 'Cuenta A', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 7, rateDate: ago(365), ...(known ? { capKnown: true } : { capUnknown: true }) },
    { id: 'bro', name: 'Casa de bolsa', type: 'inversion', block: 'patrimonio' }, { id: 'neg', name: 'Negocio', type: 'negocio', block: 'negocio' });
  const ini = (acc, amt) => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: ago(365) });
  ini('deb', 20000); ini('aho', 60000); ini('c1', 180000); ini('neg', 40000);
  R.setCfg(s, 'protectMode', 'nominal');
  if (etf) { C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 60000, date: ago(300) }); C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'ETFA', qty: 100, amt: 60000, fee: 0, date: ago(300) }); s.prices.ETFA = { price: 660, cur: 'MXN', date: T }; s.assets.ETFA = { name: 'ETF amplio ficticio', cls: 'etf', cur: 'MXN' }; G.setMeta(s, 'ETFA', { kind: 'etf_amplio', usd: false }); }
  C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: 14600, date: ago(5) });
  s.goals.push({ id: 'g1', name: 'Viaje', cost: 30000, saved: 15000, date: C.addDays(T, 200), created: ago(50) });
  K.savePlan(s, { kind: 'compromiso', name: 'Colegiatura', amt: 8000, acc: 'deb', date: C.addDays(T, 20) });
  K.savePlan(s, { kind: 'emergencia', amt: 45000, acc: 'aho' });
  return s;
}
export const LIM = { lossIdea: 9000, lossTotal: 50000, riskCapital: 120000, essential: 15000, emergencyMonths: 3, liquidMin: 10000, neededSoon: 20000, horizon: 8, preserveNominal: 120000, preserveReal: null, maxCompany: 5, maxSector: 15, maxInstrument: 40, maxInst: 80, maxFx: 45, maxBusiness: 60000 };
const ok = (s, v = LIM) => { const x = G.approve(s, v, { ack: true }); assert.deepEqual(x.errs, []); return s; };
const buy = (o = {}) => ({ type: 'comprar', ticker: 'EMP', name: 'Empresa Ficticia', kind: 'accion', sector: 'Tecnología', usd: true, amt: 5000, from: 'c1', years: 3, ...o });
const total = l => r2(l.rows.reduce((a, r) => a + r.amt, 0));

// ================= CAPAS =================
await test('Propósitos y lugares suman exactamente tu dinero; el negocio y las deudas van aparte', () => {
  const s = person(), before = JSON.stringify(s), l = K.layers(s);
  assert.equal(l.money, 280600); assert.equal(total(l), l.money); assert.equal(r2(l.places.reduce((a, p) => a + p.amt, 0)), l.money);
  assert.deepEqual([l.by.cotidiano, l.by.compromiso, l.by.emergencia, l.by.metas, l.by.crecimiento, l.by.libre], [12000, 8000, 45000, 15000, 66000, 134600]);
  assert.equal(l.negocio, 40000); assert.equal(JSON.stringify(s), before, 'consultar no cambia nada');
});
await test('Doble conteo: invertido y protegido a la vez, sin sumarse', () => {
  const s = person(), l = K.layers(s), o = K.origin(s);
  assert.equal(o.value, 200600); assert.equal(o.floor, 180000); assert.equal(o.margin, 20600);
  assert.equal(r2(o.capital + o.inside + o.unrealized + o.adj + o.other), o.value); assert.equal(o.other, 0);
  assert.equal(r2(o.used + o.reserved + o.enjoy + o.reinvested - o.overused), o.realized);
  assert.ok(l.by.crecimiento + (l.patrimonio - l.by.crecimiento) === o.value && o.floor > l.patrimonio - l.by.crecimiento, 'parte del capital protegido está invertida');
});
await test('Reservas: apartar no crea dinero y lo reservado deja de estar libre', () => {
  const s = person(), a = K.layers(s); R.reserve(s, 5000); K.savePlan(s, { kind: 'oportunidad', amt: 30000, acc: 'c1' }); const b = K.layers(s);
  assert.equal(a.money, b.money); assert.deepEqual([b.by.disfrutar, b.by.oportunidad, b.by.libre], [5000, 30000, 99600]); assert.equal(total(b), b.money);
  R.withdraw(s, { acc: 'c1', to: 'deb', amt: 2000 }); const c = K.layers(s); assert.equal(c.money, a.money); assert.equal(c.by.disfrutar, 3000); assert.equal(total(c), c.money);
});
await test('Dos etiquetas sobre los mismos pesos: la segunda queda corta y se avisa', () => {
  const s = person(); K.savePlan(s, { kind: 'emergencia', amt: 40000, acc: 'aho' }); const l = K.layers(s);
  assert.equal(l.by.emergencia, 60000); assert.equal(l.by.metas, 0); assert.equal(total(l), l.money);
  assert.deepEqual(l.short.map(x => [x.purpose, x.missing]), [['emergencia', 25000], ['metas', 15000]]);
});
await test('Una meta usada como fondo de emergencia no se cuenta dos veces', () => {
  const s = person(); s.wealth.plans = s.wealth.plans.filter(p => p.kind !== 'emergencia'); K.savePlan(s, { kind: 'emergencia', goal: 'g1' }); K.savePlan(s, { kind: 'emergencia', goal: 'g1' });
  const l = K.layers(s); assert.deepEqual([l.by.emergencia, l.by.metas], [15000, 0]); assert.equal(total(l), l.money);
});
await test('Tarjetas: la deuda se aparta una vez; MSI posteriores se informan; saldo a favor cuenta', () => {
  const s = person(); s.accounts.push({ id: 'tc', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 1 });
  C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'tc', amt: 3000, date: T }); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', acc: 'tc', amt: 12000, msi: 12, date: T });
  const l = K.layers(s), av = C.available(s); assert.equal(l.by.compromiso, r2(8000 + av.cardDebt)); assert.ok(l.msiLater > 0); assert.equal(l.debt, 15000); assert.equal(l.neto, r2(l.money - 15000)); assert.equal(total(l), l.money);
  C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', acc: 'deb', to: 'tc', amt: 16000, date: T }); const m = K.layers(s); assert.equal(total(m), m.money);
  assert.ok(m.short.some(x => x.purpose === 'compromiso'));
});
await test('Cuentas en negativo, a plazo, dólares e inversión sin precio: sigue sumando exacto', () => {
  const s = person(); s.accounts.push({ id: 'pz', name: 'Plazo', type: 'ahorro', block: 'patrimonio', liq: 'congelada', capKnown: true }, { id: 'ef', name: 'Efectivo', type: 'efectivo', block: 'cotidiano' });
  C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'pz', amt: 10000, date: T }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'ef', amt: 500, date: T });
  s.fx.USD = { rate: 20, date: T }; C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 20000, date: T }); C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 20000, usd: 1000, date: T });
  C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 5000, date: T }); C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'SINP', qty: 5, amt: 5000, date: T });
  const l = K.layers(s); assert.equal(total(l), l.money); assert.equal(l.by.plazo, 10000); assert.ok(l.estimated); assert.ok(l.notes.some(n => n.includes('negativo')));
  assert.ok(K.savePlan(s, { kind: 'emergencia', amt: 1, acc: 'pz' }).errs.length, 'lo que está a plazo no sirve para emergencias');
});
await test('Compromiso que repite un gasto fijo: se avisa', () => {
  const s = person(), d = C.daysInMonth(C.monthOf(T)), day = +T.slice(8); s.recurring.push({ id: 'r', name: 'Escuela', kind: 'gasto', cat: 'Educación', amt: 8000, freq: 'monthly', day: d, active: true });
  s.wealth.plans[0].date = C.monthEnd(C.monthOf(T)); assert.ok(day <= d); assert.ok(K.layers(s).notes.some(n => n.includes('mismo pago')));
});
await test('Capital histórico desconocido: no se inventa el origen, el propósito sí cuadra', () => {
  const s = person({ known: false }), o = K.origin(s), l = K.layers(s);
  assert.equal(o.known, false); assert.equal(o.enjoy, null); assert.equal(o.floor, null); assert.ok(o.missing.length); assert.equal(r2(o.capital + o.inside + o.unrealized + o.adj + o.other), o.value); assert.equal(total(l), l.money);
});
await test('Pérdida y recuperación: el origen lo separa y no aparece dinero disponible de más', () => {
  const s = person(); s.prices.ETFA.price = 300; let o = K.origin(s); assert.equal(o.unrealized, -30000); assert.equal(o.enjoy, 0); assert.ok(o.margin < 0);
  s.prices.ETFA.price = 600; o = K.origin(s); assert.equal(o.unrealized, 0); assert.equal(o.enjoy, 14600); assert.equal(K.layers(s).money, 274600);
});

// ================= LÍMITES =================
await test('Sin límites aprobados no hay monto; un perfil incompleto no se puede aprobar', () => {
  const s = person(); assert.equal(G.activeLimits(s), null); assert.equal(D.maxAllowed(s, buy()).amount, null);
  const x = G.approve(s, { ...LIM, lossIdea: null }, { ack: true }); assert.ok(x.errs.length); assert.equal(x.saved, null); assert.equal(G.activeLimits(s), null);
});
await test('Límites incompatibles: se bloquean y se explican', () => {
  const s = person(), e = v => G.conflicts(s, { ...LIM, ...v }).errs;
  assert.deepEqual(e({}), []); assert.ok(e({ lossIdea: 60000 })[0].includes('una sola inversión')); assert.ok(e({ preserveNominal: 190000 })[0].includes('solo podrías perder $10,600'));
  assert.ok(e({ maxCompany: 30, maxSector: 10 }).length); assert.ok(e({ maxFx: 120 }).length); assert.ok(e({ liquidMin: -1 }).length); assert.ok(e({ essential: 0 }).length);
});
await test('Disposición contra capacidad: manda la menor y hay que confirmarlo', () => {
  const s = person(), v = { ...LIM, lossTotal: 200000, preserveNominal: null, neededSoon: 100000 }, c = G.conflicts(s, v);
  assert.ok(c.warns.some(w => w.includes('Se aplicará la cifra menor'))); assert.ok(G.approve(s, v).needAck); assert.equal(G.activeLimits(s), null); ok(s, v);
  const m = D.maxAllowed(s, buy({ kind: 'etf_amplio', ticker: 'OTRO', usd: false, sector: '' })); const cp = G.capacity(s, v).amount, L = G.stress(s).lost; assert.equal(cp, 90600); // 200,600 − 100,000 − 10,000
  assert.ok(m.amount <= (cp - L) / .5 + 1);
  assert.ok(G.conflicts(s, LIM, { reaction: 'vendo', testLoss: 20000 }).warns.some(w => w.includes('venderías')));
});
await test('Horizonte menor a un año: capacidad cero', () => { const s = ok(person(), { ...LIM, horizon: 0.5 }); const m = D.maxAllowed(s, buy()); assert.equal(m.amount, 0); assert.ok(m.limit.includes('menos de un año')); });
await test('Bajar un límite es inmediato; subirlo espera 7 días; suspender no salta la espera; vence al año', () => {
  const s = ok(person()), t0 = s.wealth.limits[0].at; ok(s, { ...LIM, lossIdea: 5000 }); assert.equal(G.activeLimits(s).values.lossIdea, 5000);
  G.suspend(s); assert.equal(G.activeLimits(s).usable, false); assert.equal(D.maxAllowed(s, buy()).amount, null);
  ok(s, { ...LIM, lossIdea: 20000, liquidMin: 0 }); let a = G.activeLimits(s); assert.equal(a.values.lossIdea, 5000); assert.equal(a.values.liquidMin, 10000); assert.equal(a.pending.length, 2);
  const at = s.wealth.limits.at(-1).at; ok(s, { ...LIM, lossIdea: 20000, liquidMin: 0 }); assert.equal(G.activeLimits(s, at + 7 * DAY).values.lossIdea, 20000, 'repetir no reinicia la espera'); assert.equal(G.activeLimits(s, at + 7 * DAY - 1).values.lossIdea, 5000);
  ok(s, { ...LIM, lossIdea: 5000 }); assert.equal(G.activeLimits(s, at + 30 * DAY).values.lossIdea, 5000, 'arrepentirse cancela la subida');
  assert.equal(G.activeLimits(s, t0 + 380 * DAY).expired, true); assert.equal(G.activeLimits(s, t0 - 1), null);
});
await test('Quitar un límite opcional cuenta como subirlo', () => { const s = ok(person()); ok(s, { ...LIM, maxCompany: null }); assert.equal(G.activeLimits(s).values.maxCompany, 5); });
await test('Poder de compra: el piso crece con la inflación desde que lo fijaste; sin inflación no hay monto', () => {
  const s = ok(person(), { ...LIM, preserveNominal: null, preserveReal: 120000 }); const a = G.activeLimits(s); near(G.preserveFloor(s, a, C.addDays(T, 365)), 124800, 1); near(G.preserveFloor(s, a, C.addDays(T, 730)), 129792, 1);
  s.settings.infl = null; assert.equal(G.preserveFloor(s, a), null); assert.equal(D.maxAllowed(s, buy()).amount, null);
});
await test('Caída simultánea: suma todo, incluye depósitos arriba del seguro y dice cuánto hay que recuperar', () => {
  const s = person(); let st = G.stress(s); assert.equal(st.lost, 33000); near(st.recover, 33000 / 167600, 1e-9);
  Object.assign(s.accounts.find(a => a.id === 'c1'), { guarantee: 'prosofipo' }); R.setCfg(s, 'udi', 2); assert.equal(G.stress(s).lost, r2(33000 + 134600 - 50000)); assert.equal(G.stress(s, 'fuerte').lost, 23100);
  assert.equal(G.severity({ kind: 'etf_amplio', usd: true }), 0.6); assert.equal(G.severity({ kind: 'etf_amplio', usd: null }), null);
});

// ================= SIMULADOR =================
await test('Ejemplo del diseño: pides $30,000 y cabe menos; se ve qué límite mandó', () => {
  const s = ok(person()); s.etfWeights.ETFA = { EMP: { pct: 3, date: T } }; const x = D.simulate(s, buy({ amt: 30000 }));
  assert.equal(x.max.amount, 8050); assert.ok(x.max.limit.includes('empresa')); assert.ok(x.over); assert.ok(x.broken.some(c => c.key === 'maxCompany'));
  assert.equal(x.before.patrimonio, x.after.patrimonio); assert.equal(x.after.risky, 96000); assert.equal(x.after.severe.lost, 63000);
});
await test('Simular nunca cambia tus datos, en ningún tipo de decisión', () => {
  const s = ok(person()), a = JSON.stringify(s);
  for (const d of [buy(), { type: 'incrementar', ticker: 'ETFA', amt: 1000, from: 'c1' }, { type: 'vender', ticker: 'ETFA', amt: 6600 }, { type: 'cambiar', from: 'c1', to: 'aho', amt: 100 }, { type: 'retirar', from: 'c1', to: 'deb', amt: 500 }, { type: 'gasto', from: 'aho', amt: 100 }, { type: 'negocio', from: 'c1', amt: 1000 }, { type: 'mantener' }]) { const x = D.simulate(s, d); assert.deepEqual(x.errs, [], d.type); near(total(x.after.lay), x.after.lay.money); }
  assert.equal(JSON.stringify(s), a);
});
await test('Mantener: antes y después son idénticos', () => { const x = D.simulate(ok(person()), { type: 'mantener' }); assert.equal(JSON.stringify(x.before), JSON.stringify(x.after)); assert.equal(x.sense.verdict, 'mantener'); });
await test('Vender: libera efectivo, separa ganancia, comisión e impuesto, y nunca se sugiere solo por bajar', () => {
  const s = ok(person()), x = D.simulate(s, { type: 'vender', ticker: 'ETFA', amt: 33000, feePct: 0.3, taxPct: 10, years: 1 });
  assert.equal(x.fee, 99); assert.equal(x.gain, 2901); assert.equal(x.tax, 290.1); near(x.after.patrimonio, 200600 - 99 - 290.1); near(x.after.enjoy, 14600 + 2901 - 290.1);
  const all = D.simulate(s, { type: 'vender', ticker: 'ETFA', amt: 66000 }); assert.equal(all.after.risky, 0); assert.ok(all.notes.some(n => n.includes('impuesto')));
  s.prices.ETFA.price = 400; const y = D.simulate(s, { type: 'vender', ticker: 'ETFA', amt: 40000, years: 1 }); assert.equal(y.versus.recover, 50); assert.ok(y.sense.why[0].includes('no basta para vender')); assert.equal(y.gain, -20000);
  assert.ok(D.simulate(s, { type: 'vender', ticker: 'ETFA', amt: 50000 }).errs.length);
});
await test('Transferir entre cuentas propias no cambia el patrimonio ni crea rendimiento', () => {
  const s = ok(person()); s.accounts.push({ id: 'c2', name: 'Cuenta B', inst: 'Banco Dos', type: 'ahorro', block: 'patrimonio', rate: 9, capKnown: true });
  const x = D.simulate(s, { type: 'cambiar', from: 'c1', to: 'c2', amt: 50000, years: 1 }); assert.equal(x.after.patrimonio, x.before.patrimonio); assert.equal(x.after.enjoy, x.before.enjoy);
  const e = (o, a) => O.earn(o, a, 365, O.marketOf(s)), A = O.fromAccount(s, s.accounts.find(a => a.id === 'c1')), B = O.fromAccount(s, s.accounts.find(a => a.id === 'c2')); near(x.versus.rows[0].vsNothing, e(B, 50000).gross - (e(A, 134600).gross - e(A, 84600).gross), 0.05);
});
await test('Tasa con tope: mover dinero de más solo pierde lo que de verdad rendía', () => {
  const s = person(); Object.assign(s.accounts.find(a => a.id === 'c1'), { limit: 25000, rateOver: 0 }); assert.equal(D.growth(s, 'c1', 50000, 1).gain, 0); assert.ok(D.growth(s, 'c1', 134600, 1).gain > 1700);
});
await test('Retirar rendimientos: respeta el capital protegido y avisa si lo toca', () => {
  const s = ok(person()), x = D.simulate(s, { type: 'retirar', from: 'c1', to: 'deb', amt: 14600 }); assert.equal(x.max.amount, 14600); assert.equal(x.touches, 0); assert.equal(x.after.enjoy, 0); assert.equal(x.after.floor, x.before.floor);
  const y = D.simulate(s, { type: 'retirar', from: 'c1', to: 'deb', amt: 20000 }); assert.equal(y.touches, 5400); assert.ok(y.over); assert.equal(y.sense.verdict, 'rebasa');
});
await test('Compra importante: no gasta emergencias, metas ni compromisos', () => {
  const s = ok(person()); assert.equal(D.maxAllowed(s, { type: 'gasto', from: 'aho', amt: 1 }).amount, 0); assert.equal(D.maxAllowed(s, { type: 'gasto', from: 'deb', amt: 1 }).amount, 12000);
  const x = D.simulate(s, { type: 'gasto', from: 'aho', amt: 20000 }); assert.equal(x.after.emergency.missing, 5000); assert.ok(x.broken.some(c => c.key === 'emergencia')); assert.equal(x.after.goals[0].covered, 0);
  assert.equal(D.maxAllowed(s, { type: 'gasto', from: 'c1', amt: 1 }).amount, 14600);
});
await test('Negocio: sale de tu patrimonio, se puede perder completo y necesita su propio límite', () => {
  const s = ok(person()), x = D.simulate(s, { type: 'negocio', from: 'c1', amt: 8000, name: 'Negocio nuevo' }); assert.equal(x.after.negocio, 48000); assert.equal(x.after.patrimonio, 192600); assert.equal(x.after.neto, x.before.neto - 8000); assert.equal(x.max.amount, 9000);
  const t = ok(person(), { ...LIM, maxBusiness: null }); assert.equal(D.maxAllowed(t, { type: 'negocio', from: 'c1', amt: 1 }).amount, null);
  const u = ok(person(), { ...LIM, maxBusiness: 41000 }); assert.equal(D.maxAllowed(u, { type: 'negocio', from: 'c1', amt: 1 }).amount, 1000);
});
await test('Emergencia incompleta o compromisos sin cubrir: $0 para riesgo', () => {
  const s = ok(person(), { ...LIM, emergencyMonths: 6 }); assert.deepEqual([D.maxAllowed(s, buy()).amount, D.maxAllowed(s, buy()).code], [0, 'emergencia']);
  const t = ok(person()); K.savePlan(t, { kind: 'compromiso', name: 'Seguro', amt: 90000, acc: 'deb', date: T }); assert.equal(D.maxAllowed(t, buy()).code, 'compromisos');
});
await test('Falta información: precio viejo o ausente, tipo, sector o moneda sin decir → sin monto', () => {
  const none = (f, d = buy()) => { const s = ok(person()); f(s); const m = D.maxAllowed(s, d); assert.equal(m.amount, null); assert.ok(m.why); return m.why; };
  assert.ok(none(s => { s.prices.ETFA.date = ago(6); }).includes('más de')); none(s => { delete s.prices.ETFA; }); none(s => { G.setMeta(s, 'ETFA', {}); }); none(() => {}, buy({ kind: null })); none(() => {}, buy({ usd: null })); none(() => {}, buy({ sector: '' }));
});
await test('Sector desconocido en otra posición: se cuenta en contra, no a favor', () => {
  const s = ok(person()); C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 8000, date: T }); C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'BBB', qty: 80, amt: 8000, date: T }); s.prices.BBB = { price: 100, cur: 'MXN', date: T }; G.setMeta(s, 'BBB', { kind: 'accion', usd: false });
  assert.equal(D.maxAllowed(s, buy()).caps.find(c => c.label.includes('sector')).v, r2(200600 * .15 - 8000));
});
await test('Caber no es convenir: sin tesis no hay monto con sentido; sin ventaja es $0; nunca supera el tope', () => {
  const s0 = person(); G.setMeta(s0, 'ETFA', { kind: 'etf_amplio', usd: false, top: 0.5 }); const s = ok(s0), f = o => D.simulate(s, buy({ amt: 30000, ...o })).sense; const full = { thesis: 'Crece', exitIf: 'Pierde clientes', pes: -50, base: 60, opt: 100 };
  assert.equal(f({}).amount, null); assert.equal(f({ ...full, thesis: '' }).amount, null); const z = f({ ...full, base: 10 }); assert.deepEqual([z.amount, z.verdict], [0, 'sin_ventaja']);
  assert.deepEqual([f(full).amount, f(full).verdict], [null, 'desproporcion'], 'pierdes más de lo que ganas');
  const y = f({ ...full, pes: -20 }); assert.equal(y.verdict, 'estudiar'); assert.equal(y.amount, 9000); assert.ok(y.why.at(-1).includes('no una recomendación')); assert.equal(f({ ...full, pes: 80 }).amount, null);
  assert.equal(D.simulate(s, buy({ amt: 2000, ...full, pes: -20 })).sense.amount, 2000);
});
await test('Contra no hacer nada: comisión, impuesto y punto de empate cuadran', () => {
  const s = person(), d = buy({ amt: 10000, feePct: .25, taxPct: 10, pes: -50, base: 30, opt: 80 }), v = D.versus(s, d), keep = (1 - .0025) / (1.0025), sale = 10000 * keep * 1.3;
  near(v.rows[1].get, sale - (sale - 10000) * .1); near(D.versus(s, { ...d, base: v.be }).rows[1].vsNothing, 0, 1); assert.ok(v.rows[0].gain < 0 && v.rows[0].vsNothing < v.rows[0].gain); near(v.rows[1].real, v.rows[1].get / 1.04 ** 3);
  assert.ok(D.versus(s, buy()).notes.some(n => n.includes('impuestos')));
});
await test('Crisis: compromisos más seis meses sin ingresos contra el efectivo que queda', () => {
  const s = ok(person()), x = D.simulate(s, buy({ amt: 9000 })); assert.equal(x.crisis.before.need, 98000); assert.equal(x.crisis.before.gap, 0); assert.equal(x.crisis.after.cash, r2(x.crisis.before.cash - 9000));
});
await test('Posición en dólares: vender deja dólares, no pesos', () => {
  const s = person(); s.fx.USD = { rate: 20, date: T }; C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 20000, date: ago(9) }); C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 20000, usd: 1000, date: ago(9) }); C.addTx(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'USA', qty: 10, usd: 1000, fx: 20, amt: 20000, date: ago(8) }); s.prices.USA = { price: 110, cur: 'USD', date: T };
  const x = D.simulate(ok(s), { type: 'vender', ticker: 'USA', amt: 11000 }); assert.deepEqual(x.errs, []); near(x.after.patrimonio, x.before.patrimonio); near(x.gain, 1000); assert.ok(x.after.usdPct > 0);
});

// ================= DIARIO =================
const dec = (o = {}) => ({ status: 'aceptada', title: 'Empresa Ficticia', ticker: 'emp', amt: 8000, thesis: 'Crece y es rentable', exitIf: 'Pierde a su mayor cliente', risks: 'Competencia', alternatives: 'ETF amplio', reason: 'Cabe en mis límites', info: 'Reporte anual ficticio', price: 100, bench: { sp: 500, cetes: 7, nada: 6 }, ctx: { max: 8050 }, ...o });
await test('SHA-256 propio coincide con el de Node', () => { for (const t of ['', 'abc', 'ñandú 💵', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(1000)]) assert.equal(J.sha256(t), createHash('sha256').update(t).digest('hex')); });
await test('Registra aceptadas, rechazadas e ignoradas; cambiar un registro se detecta', () => {
  const s = person(); for (const status of ['aceptada', 'rechazada', 'ignorada']) assert.deepEqual(J.record(s, 'A', dec({ status })).errs, []);
  assert.ok(J.record(s, 'A', dec({ thesis: '' })).errs.length); assert.ok(J.record(s, 'A', dec({ status: 'rechazada', reason: '' })).errs.length);
  assert.ok(J.verify(s).ok); const t = copy(s); t.wealth.journal[0].thesis = 'Otra cosa'; assert.equal(J.verify(t).bad.length, 1);
  const u = copy(s); u.wealth.journal.splice(1, 1); assert.equal(J.verify(u).ok, false, 'borrar uno rompe la cadena');
});
await test('La tesis original se conserva: corregir agrega, no reemplaza', () => {
  const s = person(), ctx = { max: 1 }, { entry } = J.record(s, 'A', dec({ ctx })), before = JSON.stringify(entry); ctx.max = 999; J.correct(s, 'A', entry.id, 'El precio era 101');
  assert.equal(JSON.stringify(s.wealth.journal[0]), before); assert.equal(J.related(s, entry.id).length, 1); assert.ok(J.verify(s).ok);
});
await test('Seguimiento: horizontes, dividendos, dólar, referencias y ruido antes de un año', () => {
  const s = person(), { entry: e } = J.record(s, 'A', dec()); assert.equal(J.followups(s, e).length, 8); assert.ok(J.followups(s, e).every(f => f.status === 'futuro')); assert.ok(J.follow(s, 'A', e.id, '1s', { price: 1 }).errs.length);
  assert.equal(J.dueNow(s, C.addDays(T, 100))[0].f.k, '3m');
  const v = J.evaluate(e, { days: 365, price: 110, div: 2, bench: { sp: 550 } }); assert.deepEqual([v.pct, v.bench.sp, v.bench.cetes, v.bench.nada, v.vs.sp, v.gainMxn, v.noise], [12, 10, 7, 6, 2, 960, false]);
  assert.equal(J.evaluate({ ...e, cur: 'USD', fx: 20 }, { days: 30, price: 110, fx: 18, bench: {} }).pct, -1); assert.equal(J.evaluate({ ...e, cur: 'USD', fx: null }, { days: 30, price: 110, bench: {} }).pct, null); assert.equal(J.evaluate(e, { days: 90, price: 0, bench: {} }).pct, -100); assert.ok(J.evaluate(e, { days: 90, price: 1, bench: {} }).noise);
});

// ================= SINCRONIZACIÓN, CIFRADO Y 1.9 =================
await test('Dos dispositivos: el diario, los límites y los planes se unen sin perder ni duplicar', () => {
  const a = person(); a.savedAt = 1; J.record(a, 'A', dec()); const b = copy(a); J.record(a, 'A', dec({ title: 'Uno' })); J.record(b, 'B', dec({ title: 'Dos' })); ok(b); K.savePlan(a, { kind: 'compromiso', name: 'Seguro', amt: 100, acc: 'deb', date: T }); b.savedAt = 2;
  const m = merge(a, b), n = merge(b, a); assert.equal(m.wealth.journal.length, 3); assert.equal(G.history(m).length, 1); assert.equal(m.wealth.plans.length, 3); assert.ok(J.verify(m).ok); assert.deepEqual(m.wealth, n.wealth); assert.deepEqual(merge(m, b).wealth, m.wealth);
  const bad = copy(b); bad.wealth.journal[0].thesis = 'zzz'; assert.ok(J.verify(merge(a, bad)).ok, 'una copia alterada no reemplaza la buena'); assert.ok(J.verify(merge(bad, a)).ok);
});
await test('Restaurar en un dispositivo conserva lo que el otro registró después', () => {
  const a = person(); a.savedAt = 1; const b = copy(a); a.resetAt = C.now(); J.record(b, 'B', dec()); ok(b); const m = merge(a, b); assert.equal(m.wealth.journal.length, 1); assert.equal(G.history(m).length, 1);
});
await test('Cifrado de ida y vuelta con todo lo nuevo; nada legible', async () => {
  const s = ok(person()); J.record(s, 'A', dec()); const salt = newSalt(), key = await deriveKey('clave ficticia', salt), t = await seal(s, key, salt); assert.ok(!/Empresa Ficticia|lossIdea|Colegiatura/.test(t)); const o = await open(t, key); assert.deepEqual(o, s); assert.ok(J.verify(o).ok);
});
await test('Datos de la 1.9 sin secciones nuevas: todo funciona y ningún saldo cambia', () => {
  const s = person(); delete s.wealth.plans; delete s.wealth.limits; delete s.wealth.journal; const b = JSON.stringify([C.blockTotals(s), C.balances(s), R.distributable(s).available]); const l = K.layers(s); assert.equal(total(l), l.money); assert.equal(l.by.emergencia, 0);
  assert.equal(G.activeLimits(s), null); assert.equal(J.verify(s).ok, true); assert.equal(JSON.stringify([C.blockTotals(s), C.balances(s), R.distributable(s).available]), b); J.record(s, 'A', dec()); ok(s); assert.equal(s.wealth.journal.length, 1);
});

// ================= HALLAZGOS DE LA REVISIÓN INDEPENDIENTE =================
const calm = s => { s.goals = []; s.wealth.plans = s.wealth.plans.filter(p => p.kind === 'emergencia'); return s; };
const acct = (s, x) => { s.accounts.push({ type: 'ahorro', block: 'patrimonio', capKnown: true, ...x }); return s; };
const usdPos = s => { s.fx.USD = { rate: 20, date: T }; C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 20000, date: ago(9) }); C.addTx(s, { kind: 'cambio', dir: 'mxn2usd', acc: 'bro', amt: 20000, usd: 1000, date: ago(9) }); C.addTx(s, { kind: 'compra', cur: 'USD', acc: 'bro', ticker: 'USA', qty: 10, usd: 1000, fx: 20, amt: 20000, date: ago(8) }); s.prices.USA = { price: 2500, cur: 'MXN', date: T }; G.setMeta(s, 'USA', { kind: 'etf_amplio', usd: true }); return s; };
await test('1 · Vender dólares sin tipo de cambio: avisa, no desaparece dinero', () => { const s = usdPos(person()); s.fx = {}; assert.ok(D.simulate(s, { type: 'vender', ticker: 'USA', amt: 12500 }).errs[0].includes('tipo de cambio')); });
await test('2 · Cambiar dinero de lugar respeta seguro, liquidez y concentración', () => {
  const m = (s, to, v = {}) => { ok(s, { ...LIM, ...v }); const x = D.maxAllowed(s, { type: 'cambiar', from: 'c1', to }), z = D.simulate(s, { type: 'cambiar', from: 'c1', to, amt: x.amount }); assert.deepEqual(z.broken.map(b => b.label), []); assert.ok(D.simulate(s, { type: 'cambiar', from: 'c1', to, amt: x.amount + 2 }).broken.length); return x.amount; };
  assert.equal(m(acct(calm(person()), { id: 'x', name: 'Sin seguro', guarantee: 'ninguna' }), 'x'), 17000);           // 50,000 − 33,000
  assert.equal(m(acct(calm(person()), { id: 'x', name: 'Plazo', liq: 'congelada' }), 'x', { liquidMin: 20000 }), 129600); // 149,600 − 20,000
  assert.equal(m(calm(person()), 'deb'), 35600);                                                                   // 66,000 / 40% = 165,000
  const s = ok(person()); assert.equal(D.maxAllowed(s, { type: 'cambiar', from: 'c1', to: 'c1' }).amount, null);
});
await test('3 · Retirar o gastar no puede pasar otra posición de su límite', () => { for (const type of ['retirar', 'gasto']) { const s = ok(calm(person()), { ...LIM, maxInstrument: 33 }), x = D.maxAllowed(s, { type, from: 'c1', to: 'deb' }); assert.equal(x.amount, 600, type); assert.ok(x.limit.includes('instrumento')); } }); // 200,600 − 66,000 / 33%
await test('4 · Dinero apartado para oportunidades en la cuenta del día a día también es liquidez', () => {
  const s = calm(person()); K.savePlan(s, { kind: 'oportunidad', amt: 15000, acc: 'deb' }); ok(s, { ...LIM, liquidMin: 160000, lossIdea: 20000, maxCompany: 15, maxSector: 20, neededSoon: 0 });
  const max = () => D.maxAllowed(s, buy({ from: 'deb', kind: 'etf_amplio', usd: false })).amount; assert.equal(max(), 2730); // de los 15,000 apartados, 12,270 hacen falta para 35 días de pagos con dinero que ya existe
  ok(s, { ...LIM, liquidMin: 168000, lossIdea: 20000, maxCompany: 15, maxSector: 20, neededSoon: 0 }); assert.equal(D.maxAllowed(s, buy({ from: 'deb', kind: 'etf_amplio', usd: false })).caps.find(c => /a la mano/.test(c.label)).v, 1600); // 164,600 − 168,000 + 5,000 del día a día
});
await test('5 · Pedir conservar más poder de compra nunca baja el piso ya crecido', () => {
  const s = person(); ok(s, { ...LIM, preserveNominal: null, preserveReal: 120000 }); Object.assign(s.wealth.limits[0], { date: ago(300), at: Date.now() - 300 * DAY }); const f = G.preserveFloor(s, G.activeLimits(s)); near(f, 123931.37, .02);
  ok(s, { ...LIM, preserveNominal: null, preserveReal: 120001 }); assert.equal(G.activeLimits(s).values.preserveReal, 120001); assert.equal(G.preserveFloor(s, G.activeLimits(s)), f);
});
await test('6 · Restaurar un respaldo no salta la espera ni pierde el diario; borrar todo sí lo borra', () => {
  const b = person(), backup = copy(b); ok(b, { ...LIM, lossIdea: 2000 }); J.record(b, 'B', dec()); J.record(b, 'B', dec({ title: 'dos' })); ok(b, { ...LIM, lossIdea: 20000 });
  const a = { ...backup, resetAt: C.now() }; J.record(b, 'B', dec({ title: 'tres' })); for (const m of [merge(a, b), merge(b, a), keepHistory(copy(backup), b)]) { assert.equal(G.activeLimits(m).values.lossIdea, 2000); assert.equal(G.activeLimits(m).pending.length, 1); assert.equal(m.wealth.journal.length, 3); assert.ok(J.verify(m).ok); }
  const w = C.emptyState(); w.resetAt = C.now(); R.setCfg(w, 'wiped', w.resetAt); assert.equal((merge(w, b).wealth.journal || []).length, 0); const again = person(); again.resetAt = w.resetAt; again.wealth.cfg.wiped = w.wealth.cfg.wiped; assert.equal((merge(again, b).wealth.journal || []).length, 0);
});
await test('7 y 16 · Un seguimiento sin precio no se guarda; un plazo viejo no se llena con el precio de hoy', () => {
  const s = person(), { entry: e } = J.record(s, 'A', dec()); e.date = ago(400); assert.ok(J.follow(s, 'A', e.id, '1a', {}).errs.length); assert.ok(J.follow(s, 'A', e.id, '1s', { price: 1 }).errs[0].includes('ya pasó')); assert.equal(J.followups(s, e)[0].status, 'perdido'); assert.deepEqual(J.follow(s, 'A', e.id, '1a', { price: 0 }).errs, []);
  assert.ok(J.record(s, 'A', dec({ price: -1 })).errs.length);
});
await test('8 · Sin ingresos, las mensualidades sin intereses también se pagan', () => {
  const s = calm(person()); s.accounts.push({ id: 'tc', name: 'TC', type: 'credito', block: 'cotidiano', cutDay: 5 }); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', acc: 'tc', amt: 600000, msi: 12, date: T }); ok(s); const c = D.simulate(s, { type: 'mantener' }).crisis.before;
  assert.equal(c.need, 90000 + 6 * 50000); assert.equal(c.gap, r2(390000 - c.cash));
});
await test('9 · En la crisis solo se pierde el efectivo sin seguro que de verdad estaba disponible', () => {
  const s = acct(calm(person()), { id: 'pz', name: 'Plazo', liq: 'congelada', guarantee: 'ninguna' }); C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'pz', amt: 100000, date: T }); ok(s); assert.equal(D.simulate(s, { type: 'mantener' }).crisis.before.cash, 114600);
  const u = calm(person()); u.accounts.find(a => a.id === 'aho').guarantee = 'ninguna'; ok(u); assert.equal(D.simulate(u, { type: 'mantener' }).crisis.before.cash, 154600);
});
await test('10 y 17 · ETF sin desglose o inversión sin precio: no se afirma que cumples', () => {
  const s = ok(person()), c = k => G.check(s).find(x => x.key === k).ok; assert.equal(c('maxCompany'), null); assert.ok(D.simulate(s, buy()).notes.some(n => n.includes('No sabemos cuánto tienes'))); s.etfWeights.ETFA = { EMP: { pct: 3 } }; assert.equal(c('maxCompany'), null, 'conocer una empresa no dice nada de las demás'); G.setMeta(s, 'ETFA', { kind: 'etf_amplio', usd: false, top: 7 }); assert.equal(c('maxCompany'), true);
  delete s.prices.ETFA; assert.equal(c('riskCapital'), null); assert.equal(c('lossTotal'), null);
});
await test('11 · Mismo sector con otra ortografía no escapa del límite', () => {
  const s = person(); C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 30000, date: T }); C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'BBB', qty: 300, amt: 30000, date: T }); s.prices.BBB = { price: 100, cur: 'MXN', date: T }; G.setMeta(s, 'BBB', { kind: 'accion', sector: 'Tecnología', usd: false }); ok(s, { ...LIM, lossIdea: 40000, lossTotal: 80000, maxCompany: 15 });
  for (const sector of ['Tecnología', 'tecnología', ' TECNOLOGIA ']) assert.equal(D.maxAllowed(s, buy({ sector })).amount, 90);
});
await test('12 · Vender dólares con impuesto: sale de los dólares y no se compara contra otra cuenta', () => {
  const s = ok(usdPos(person())), x = D.simulate(s, { type: 'vender', ticker: 'USA', amt: 25000, taxPct: 10, to: 'c1', base: 0, years: 1 }); assert.equal(x.tax, 500); near(x.after.patrimonio, x.before.patrimonio - 500); assert.equal(x.versus.alt, 24500); assert.ok(!x.after.lay.notes.some(n => n.includes('negativo')));
});
await test('13 · Aumentar en pesos una posición en dólares sin costo conocido no inventa ganancia', () => {
  const s = person(); s.fx.USD = { rate: 20, date: T }; C.addTx(s, { kind: 'posicion', cur: 'USD', acc: 'bro', ticker: 'USA', qty: 10, valIniUSD: 1000, valIni: 20000, fx: 20, date: T }); s.prices.USA = { price: 100, cur: 'USD', date: T }; G.setMeta(s, 'USA', { kind: 'etf_amplio', usd: true });
  const a = K.origin(s), x = D.apply(s, { type: 'incrementar', ticker: 'USA', from: 'c1', amt: 20000 }), b = K.origin(x.s); assert.deepEqual(x.errs, []); near(b.unrealized, a.unrealized); near(b.enjoy, a.enjoy);
});
await test('14 y 15 · Gasto con reserva y capital gastado: ni liquidez de más ni reinversión negativa', () => {
  const s = calm(person()); R.reserve(s, 10000); ok(s, { ...LIM, liquidMin: 135000 }); const x = D.maxAllowed(s, { type: 'gasto', from: 'c1', amt: 1 }); assert.equal(D.simulate(s, { type: 'gasto', from: 'c1', amt: x.amount }).broken.length, 0); assert.equal(x.amount, 4600);
  const t = calm(person()); C.addTx(t, { kind: 'gasto', cat: 'Otros gastos', acc: 'c1', amt: 30000, date: T }); const o = K.origin(t); assert.deepEqual([o.reinvested, o.overused], [0, 15400]); assert.equal(K.origin(person({ known: false })).reinvested, null);
});
await test('Un reloj adelantado en otro dispositivo no acorta la espera', () => {
  const s = ok(person(), { ...LIM, lossIdea: 2000 }); ok(s, { ...LIM, lossIdea: 20000 }); const r = copy(s.wealth.limits[1]); s.wealth.limits.push({ ...r, id: 'f', at: r.at + 8 * DAY }); assert.equal(G.activeLimits(s).values.lossIdea, 2000);
});

// ================= AL AZAR =================
await test('10,000 estados al azar: las capas y el origen suman exacto y consultar no altera nada', () => {
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = (a, b) => r2(a + rnd() * (b - a)), pick = a => a[Math.floor(rnd() * a.length)];
  let n = 0; while (n < 10000) {
    const s = person({ known: rnd() < .7 }); s.accounts.push({ id: 'tc', name: 'TC', type: 'credito', block: 'cotidiano', cutDay: 10 }, { id: 'pz', name: 'PZ', type: 'ahorro', block: 'patrimonio', liq: 'congelada', capKnown: true });
    for (let i = 0; i < 25; i++, n++) {
      const cash = ['deb', 'aho', 'c1', 'bro', 'pz'], k = rnd(), px = s.prices.ETFA.price;
      if (k < .2) C.addTx(s, { kind: 'transfer', sub: pick(['general', 'inversion', 'retiro_capital']), acc: pick(cash), to: pick(['neg', 'tc', 'pz', 'aho', 'c1', 'bro']), amt: ri(1, 20000), date: T }); else if (k < .35) C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: pick([...cash, 'tc']), amt: ri(1, 9000), date: T });
      else if (k < .45) s.prices.ETFA.price = ri(100, 1200); else if (k < .55) C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'ETFA', qty: ri(1, 9), amt: ri(100, 9000), date: T }); else if (k < .62) { const q = C.holdings(s).ETFA.qty; if (q > 1) C.addTx(s, { kind: 'venta', acc: 'bro', ticker: 'ETFA', qty: r2(q * rnd()) || 1, amt: ri(1, 5000), date: T }); }
      else if (k < .72) K.savePlan(s, { kind: pick(['compromiso', 'emergencia', 'oportunidad']), name: 'x', amt: ri(1, 60000), acc: pick(cash.slice(0, 4)), date: T }); else if (k < .8) R.reserve(s, ri(1, 4000)); else if (k < .9) C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: ri(1, 3000), date: T }); else s.goals[0].saved = ri(0, 50000);
      const l = K.layers(s), o = K.origin(s); near(total(l), l.money, 0.011); near(o.capital + o.inside + o.unrealized + o.adj + o.other, o.value, 0.011); assert.ok(px > 0); if (o.known) near(o.other, 0, 0.05);
      for (const r of l.rows) if (!['cotidiano', 'libre'].includes(r.purpose)) assert.ok(r.amt > 0);
    }
  }
});
await test('Al azar: comprar justo el máximo nunca rompe un límite que se cumplía', () => {
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = (a, b) => r2(a + rnd() * (b - a)), pick = a => a[Math.floor(rnd() * a.length)]; let used = 0;
  for (let i = 0; i < 1500; i++) {
    const s = person(); s.prices.ETFA.price = ri(200, 900); if (rnd() < .5) s.etfWeights.ETFA = { EMP: { pct: ri(1, 20) } }; G.setMeta(s, 'ETFA', { kind: pick(['etf_amplio', 'etf_tema']), sector: pick(['Tecnología', 'Salud']), usd: rnd() < .5, top: rnd() < .5 ? ri(1, 30) : null });
    const v = { ...LIM, lossIdea: ri(1000, 60000), lossTotal: ri(60000, 150000), riskCapital: ri(60000, 200000), liquidMin: ri(0, 50000), neededSoon: ri(0, 40000), preserveNominal: ri(0, 40000), maxCompany: ri(1, 15), maxSector: ri(15, 60), maxInstrument: ri(10, 60), maxInst: ri(30, 95), maxFx: ri(5, 95) };
    if (!G.approve(s, v, { ack: true }).saved) continue;
    if (rnd() < .4) { s.wealth.limits = s.wealth.limits.map(r => (r.fact ? { ...r, at: r.at - 3 * DAY } : r)); G.setMeta(s, 'ETFA', { kind: pick(['etf_amplio', 'accion', 'etf_tema']), sector: pick(['Salud', 'Banca']), usd: rnd() < .5, top: ri(1, 30) }); G.track(s); }
    s.accounts.push({ id: 'x', name: 'Otra', type: 'ahorro', block: 'patrimonio', capKnown: true, ...pick([{}, { guarantee: 'ninguna' }, { liq: 'congelada' }]) }); if (rnd() < .3) K.savePlan(s, { kind: 'oportunidad', amt: 9000, acc: 'deb' });
    const k = rnd(), d = k < .15 ? { type: 'cambiar', from: 'c1', to: pick(['x', 'deb', 'bro']) } : k < .3 ? { type: 'retirar', from: 'c1', to: 'deb' } : k < .4 ? { type: 'gasto', from: pick(['c1', 'deb']) } : k < .5 ? { type: 'negocio', from: 'c1' } : rnd() < .3 ? { type: 'incrementar', ticker: 'ETFA', from: pick(['c1', 'bro', 'deb']), feePct: ri(0, 2) } : buy({ kind: pick(['accion', 'etf_amplio', 'etf_tema']), usd: rnd() < .5, from: pick(['c1', 'deb']), feePct: ri(0, 2) }); const m = D.maxAllowed(s, d); if (!m.amount) continue;
    const x = D.simulate(s, { ...d, amt: m.amount }); assert.deepEqual(x.errs, []); assert.deepEqual(x.broken.filter(b => x.before.checks.find(c => c.key === b.key)?.ok !== false).map(b => [b.label, b.limit, b.value]), [], JSON.stringify([d, m.limit, v])); used++;
  }
  assert.ok(used > 300, 'casos útiles: ' + used);
});
console.log(`\n${passed} pruebas pasaron`);
