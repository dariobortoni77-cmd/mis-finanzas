// Mi dinero: beneficio neto, protección, liquidez y cero duplicados. Datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as A from '../js/cuentas.js';
import * as L from '../js/capas.js';
import * as D from '../js/dinero.js';
import { persona } from './apoyo/persona.mjs';
let passed = 0; const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const T = C.todayStr(), ago = n => C.addDays(T, -n), near = (a, b, d = .05) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`), all = r => [...r.hoy, ...r.vigilar, ...r.descartada, ...r.quiet], by = (r, k) => all(r).find(x => x.id.startsWith(k));
const base = (accs, cfg = {}) => { const s = C.emptyState(); s.setupDone = true; s.created = ago(400); R.setInflation(s, 1); R.setCfg(s, 'isr', .5); R.setCfg(s, 'udi', 8); for (const k in cfg) R.setCfg(s, k, cfg[k]); for (const [a, amt] of accs) { s.accounts.push({ inst: 'Banco ' + a.id, name: 'Cuenta ' + a.id, guarantee: 'ipab', tax: 'exento', verified: T, rateDate: ago(300), ...a }); if (amt) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: a.id, amt, date: ago(300) }); } return s; };
const prod = (s, x) => { const r = O.saveProduct(s, { inst: 'Banco ' + x.name, kind: 'ahorro', tax: 'exento', guarantee: 'ipab', verified: T, ...x }); assert.deepEqual(r.errs, []); };
const sav = (id, x = {}) => ({ id, type: 'ahorro', block: 'patrimonio', rate: 4, ...x }), brk = (id = 'cb') => ({ id, name: 'Casa de Bolsa', type: 'inversion', block: 'patrimonio' });

test('Neto = rendimiento extra − ISR − costo de mover; mensual es un doceavo', () => {
  const s = base([[sav('A'), 100000]], { moveCost: 25 }); prod(s, { name: 'Mejor', rate: 9, tax: 'retencion' }); const x = by(D.myMoney(s), 'cuentas:patrimonio'), b = x.benefit, m = O.marketOf(s), e = O.earn({ ...O.normalize({ name: 'n', rate: 9, tax: 'retencion' }) }, 100000, 365, m), n = O.earn({ ...O.normalize({ name: 'n', rate: 4, tax: 'exento' }) }, 100000, 365, m);
  near(b.gross, e.gross - n.gross, 1); near(b.yearly, e.net - n.net - 25, 1); near(b.gross - b.tax - b.cost, b.yearly, .02); near(b.monthly, b.yearly / 12, .01);
});
test('Si moverlo cuesta más de lo que deja, se descarta y no se suma', () => { const s = base([[sav('A'), 5000]], { moveCost: 900 }); prod(s, { name: 'Mejor', rate: 9 }); const r = D.myMoney(s); assert.equal(by(r, 'cuentas:').status, 'descartada'); assert.equal(r.total.yearly, 0); assert.ok(r.nothing); });
test('Sin dato de ISR lo dice y no lo presenta como neto', () => { const s = base([[sav('A'), 100000]]); prod(s, { name: 'Mejor', rate: 9, tax: null }); const x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.benefit.afterTax, false); assert.equal(x.benefit.tax, null); assert.equal(x.status, 'vigilar'); });
test('Fondo de emergencia: nunca a plazo; el resto sí puede', () => {
  const s = base([[sav('A'), 100000]]); prod(s, { name: 'Plazo', rate: 12, termDays: 90 }); assert.ok(!by(D.myMoney(s), 'cuentas:')?.steps.length, 'sin fondo definido no propone plazo');
  L.savePlan(s, { kind: 'emergencia', amt: 60000, acc: 'A' }); const r = D.myMoney(s), x = by(r, 'cuentas:'); assert.ok(x.amt <= 40000.01 && x.amt > 0, x.amt); assert.match(x.keep, /90 días/); assert.equal(r.guard.emergencia, 60000);
});
test('Efectivo en casa de bolsa: el fondo de oportunidades no se mueve', () => {
  const s = base([[brk(), 50000]]); prod(s, { name: 'Mejor', rate: 8 }); let x = by(D.myMoney(s), 'efectivo:'); assert.equal(x.amt, 50000); assert.equal(x.status, 'hoy'); near(x.benefit.yearly, O.earn(O.normalize({ name: 'x', rate: 8, tax: 'exento' }), 50000, 365, O.marketOf(s)).net, .1);
  L.savePlan(s, { kind: 'oportunidad', amt: 30000, acc: 'cb' }); x = by(D.myMoney(s), 'efectivo:'); assert.equal(x.amt, 20000); assert.match(x.why, /30,000/); L.savePlan(s, { kind: 'oportunidad', amt: 20000, acc: 'cb' }); assert.ok(!by(D.myMoney(s), 'efectivo:'));
});
test('Nunca sugiere algo sin seguro, variable, con requisito pendiente o en alerta', () => {
  const s = base([[brk(), 50000], [sav('A'), 80000]]); prod(s, { name: 'SinSeguro', rate: 30, guarantee: 'ninguna' }); prod(s, { name: 'Variable', rate: 25, kind: 'fondo', variable: true, guarantee: 'ninguna' }); prod(s, { name: 'Requisito', rate: 20, req: 'Nómina', reqOk: null }); prod(s, { name: 'Alerta', rate: 18 }); A.saveInst(s, { name: 'Banco Alerta', type: 'banco', category: 2, asOf: ago(5) });
  const r = D.myMoney(s); assert.ok(!all(r).some(x => x.steps.some(q => /SinSeguro|Variable|Requisito|Alerta/.test(q))));
});
test('Dos orígenes no llenan dos veces el mismo tope ni el mismo seguro', () => {
  const s = base([[sav('A', { rate: 0 }), 30000], [brk(), 30000]]); prod(s, { name: 'Tope', rate: 10, limit: 40000, rateOver: 0 }); const r = D.myMoney(s), put = all(r).filter(x => x.steps.length).reduce((t, x) => t + (x.steps.some(q => /a Tope/.test(q)) ? x.amt : 0), 0); assert.ok(put <= 40000.01, put);
  const q = base([[sav('A', { rate: 0 }), 150000], [brk(), 150000]]); prod(q, { name: 'Fuerte', inst: 'Popular', rate: 10, guarantee: 'prosofipo' }); A.saveInst(q, { name: 'Popular', type: 'sofipo', category: 1, asOf: ago(3) }); const moved = all(D.myMoney(q)).filter(x => x.steps.length).reduce((t, x) => t + x.amt, 0); assert.ok(moved <= 25000 * 8 + .01, moved);
});
test('Un mismo asunto sale una sola vez', () => {
  const r = D.myMoney(persona()), l = all(r); assert.equal(new Set(l.map(x => x.id)).size, l.length); for (const n of ['Cuenta Promo', 'Pagaré Tres']) assert.ok(l.filter(x => x.area === 'vence' && x.title.includes(n)).length <= 1, n); assert.equal(l.filter(x => /no están rindiendo|sin rendir/.test(x.title)).length, 1);
  assert.equal(l.filter(x => x.area === 'dato' || /Confirma la tasa/.test(x.change || '')).length, 0);
});
test('El total solo suma mejoras de hoy; lo que vence, comisiones y dudas quedan fuera', () => { const r = D.myMoney(persona()), s = r.hoy.filter(x => x.adds); assert.equal(r.later.length, 1); assert.ok(!all(r).some(x => /Cuenta Promo crece/.test(x.title))); near(r.total.yearly, s.reduce((t, x) => t + x.benefit.yearly, 0)); assert.ok(r.hoy.some(x => x.area === 'vence' && x.benefit) && !s.some(x => x.area === 'vence' || x.loses)); assert.equal(r.avoid, 696); });
test('Tasas viejas: aviso para confirmar, no acción para hoy', () => { const s = base([[sav('A'), 100000]]); prod(s, { name: 'Vieja', rate: 9, verified: ago(80) }); const x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.status, 'vigilar'); assert.match(x.change, /Vieja/); assert.equal(D.myMoney(s).total.yearly, 0); });
test('Plazos y promociones: 30 días es hoy, después se vigila', () => { const f = n => by(D.myMoney(base([[sav('A', { liq: 'congelada', maturity: C.addDays(T, n) }), 20000]])), 'plazo:'); assert.equal(f(30).status, 'hoy'); assert.equal(f(31).status, 'vigilar'); assert.match(f(0).title, /vence hoy/); assert.equal(f(-1), undefined); });
test('Puede concluir que no hay nada que hacer', () => { const s = base([[sav('A', { rate: 9 }), 50000]]); prod(s, { name: 'Menor', rate: 8 }); const r = D.myMoney(s); assert.ok(r.nothing); assert.equal(r.total.n, 0); assert.ok(by(r, 'cuentas:').change); });
test('Ocultar: se calla, vuelve si cambia el monto o a los 90 días; una deuda con intereses no se oculta', () => {
  const s = base([[sav('A'), 100000]]); prod(s, { name: 'Mejor', rate: 9 }); D.snooze(s, by(D.myMoney(s), 'cuentas:')); let r = D.myMoney(s); assert.ok(r.quiet.length === 1 && r.nothing && r.total.yearly === 0); assert.ok(!D.myMoney(s, { asOf: C.addDays(T, 1), quiet: 1 }).quiet.length); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'A', amt: 80000, date: T }); assert.ok(!D.myMoney(s).quiet.length); D.wake(s); assert.deepEqual(R.cfg(s, 'moneySeen'), []);
});
test('Solo lee: no cambia saldos, límites ni ningún dato', () => { const s = persona(), a = JSON.stringify(s); D.myMoney(s); assert.equal(JSON.stringify(s), a); });
test('Datos vacíos o incompletos no lo rompen', () => { D.myMoney(C.emptyState()); const s = base([[sav('A', { rate: null, guarantee: null }), 1000], [brk(), 900]]); const r = D.myMoney(s); assert.ok(all(r).some(x => x.area === 'dato')); assert.equal(r.total.yearly, 0); });
test('Al azar: 150 situaciones cumplen protección, liquidez y suma', () => {
  let z = 7; const rnd = () => (z = z * 48271 % 2147483647) / 2147483647, pick = l => l[Math.floor(rnd() * l.length)];
  for (let i = 0; i < 150; i++) {
    const s = base([[sav('A', { rate: r1() , limit: rnd() < .3 ? 20000 : null, rateOver: 1, block: pick(['ahorro', 'patrimonio']) }), 10000 + rnd() * 3e5], [sav('B', { rate: r1() }), rnd() * 2e5], [brk(), rnd() * 1e5]], { moveCost: pick([0, 10]), minGain: pick([0, 30]) }); function r1() { return Math.round(rnd() * 100) / 10; }
    for (let k = 0; k < 4; k++) prod(s, { name: 'P' + k, rate: r1() + 1, termDays: pick([0, 0, 28, 90]), limit: rnd() < .3 ? 30000 : null, rateOver: rnd() < .5 ? 2 : 0, guarantee: pick(['ipab', 'gobierno', 'prosofipo', 'ninguna']), tax: pick(['exento', 'retencion']) }); if (rnd() < .5) L.savePlan(s, { kind: 'emergencia', amt: 5000 + rnd() * 5000, acc: 'A' }); const opp = rnd() < .5 ? 1000 + rnd() * 3000 : 0; if (opp) L.savePlan(s, { kind: 'oportunidad', amt: C.r2(opp), acc: 'cb' });
    const r = D.myMoney(s), bal = C.balances(s), put = {}, m = O.marketOf(s); near(r.total.yearly, r.hoy.filter(x => x.adds).reduce((t, x) => t + x.benefit.yearly, 0), .02); assert.ok(Object.values(r.total).every(v => v === true || v === false || isFinite(v)));
    for (const x of all(r)) { if (x.benefit && !x.loses && x.adds && x.status !== 'descartada') assert.ok(x.benefit.yearly > 0); if (x.id.startsWith('efectivo:') && x.steps.length) assert.ok(x.amt <= C.r2(bal.cb - r.guard.oportunidad) + .02); if (x.status !== 'descartada') for (const q of x.steps) { const w = q.match(/^\$([\d,]+) de .* a (P\d)/); if (w) put[w[2]] = (put[w[2]] || 0) + +w[1].replace(/,/g, ''); } }
    for (const k in put) { const o = O.options(s).find(q => q.name === k), cov = O.coverage(o.guarantee, m); assert.notEqual(o.guarantee, 'ninguna'); assert.ok(put[k] <= cov + 3, `${k} ${put[k]} > ${cov}`); if (o.limit && !(o.rateOver > 0)) assert.ok(put[k] <= o.limit + 3, `${k} tope`); }
  }
});
// ---- Ficha completa de cada oportunidad (2.2) ----
test('Certeza: solo "confirmada" si no queda nada por confirmar; cada supuesto la baja a estimación', () => {
  const mk = (cfg, p) => { const s = base([[sav('A', { tax: 'exento' }), 100000]], cfg); prod(s, { name: 'Mejor', rate: 9, ...p }); return by(D.myMoney(s), 'cuentas:'); };
  assert.equal(mk({ moveCost: 0 }, { reqOk: true }).grade, 'confirmada');
  assert.equal(mk({}, { reqOk: true }).grade, 'estimada'); // sin costo indicado
  const x = mk({ moveCost: 0 }, {}); assert.equal(x.grade, 'estimada'); assert.ok(x.needs.some(q => /puedes abrir Mejor/.test(q))); // nadie dijo que puedes abrirla
  assert.equal(mk({ moveCost: 0 }, { reqOk: true, verified: ago(60) }).grade, 'falta'); assert.equal(mk({ moveCost: 0 }, { reqOk: true, tax: null }).grade, 'falta');
});
test('Requisito que no cumples o no sabes: no se propone', () => { for (const reqOk of [false, null]) { const s = base([[sav('A'), 100000]]); prod(s, { name: 'Nómina', rate: 12, req: 'Portar nómina', reqOk }); assert.ok(!by(D.myMoney(s), 'cuentas:').todo.length); } });
test('ISR de otro año: deja de ser un dato confirmado', () => { const s = base([[sav('A'), 100000]], { moveCost: 0 }); prod(s, { name: 'Mejor', rate: 9, tax: 'retencion', reqOk: true }); R.setCfg(s, 'isr', .5, (+T.slice(0, 4) - 1) + '-06-01'); const x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.grade, 'estimada'); assert.ok(x.data.find(d => /ISR/.test(d.what)).old); });
test('Total confirmado nunca pasa del total y solo suma lo confirmado', () => { const s = base([[sav('A'), 100000]], { moveCost: 0 }); prod(s, { name: 'Mejor', rate: 9, reqOk: true }); let r = D.myMoney(s); near(r.total.sure, r.total.yearly); assert.ok(r.total.sure > 0); r = D.myMoney(persona()); assert.equal(r.total.sure, 0); assert.ok(r.total.yearly > 0); });
test('Seguir igual: mismo rendimiento, misma base; sin rendir lo dice', () => { const s = base([[sav('A', { tax: 'exento' }), 100000]]); prod(s, { name: 'Mejor', rate: 9 }); const x = by(D.myMoney(s), 'cuentas:'), e = O.earn(O.normalize({ name: 'n', rate: 4, tax: 'exento' }), 100000, 365, O.marketOf(s)); assert.ok(x.keepIt.includes('$' + Math.round(e.net).toLocaleString('es-MX')), x.keepIt); assert.match(by(D.myMoney(persona()), 'cuentas:cotidiano').keepIt, /sin ganar nada/); });
test('Todo caso con beneficio trae qué hacer, qué pasa si no, y origen con fecha de cada dato', () => {
  for (const x of all(D.myMoney(persona()))) { assert.ok(D.GRADES[x.grade], x.id); assert.ok(x.keepIt, x.id); assert.ok(x.data.length, x.id); for (const d of x.data) { assert.ok(d.src); if (!d.at && !/Cuenta 0|Se cuenta 0|aprobaste/.test(d.src)) assert.ok(d.old, d.what); } if (x.benefit && x.status !== 'descartada') { assert.ok(x.todo.length, x.id); if (!x.loses) assert.ok(x.risks.length, x.id); } }
});
console.log(`\n${passed} pruebas pasaron`);
