// Mi dinero: beneficio neto, protección, liquidez y cero duplicados. Datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as O from '../js/optimizador.js';
import * as A from '../js/cuentas.js';
import * as L from '../js/capas.js';
import * as D from '../js/dinero.js';
import * as G from '../js/riesgo.js';
import { persona } from './apoyo/persona.mjs';
let passed = 0; const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const T = C.todayStr(), ago = n => C.addDays(T, -n), near = (a, b, d = .05) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`), all = r => [...r.hoy, ...r.vigilar, ...r.descartada, ...r.quiet], by = (r, k) => all(r).find(x => x.id.startsWith(k));
const base = (accs, cfg = {}) => { const s = C.emptyState(); s.setupDone = true; s.created = ago(400); R.setInflation(s, 1); R.setCfg(s, 'isr', .5); R.setCfg(s, 'udi', 8); for (const k in cfg) R.setCfg(s, k, cfg[k]); for (const [a, amt] of accs) { s.accounts.push({ inst: 'Banco ' + a.id, name: 'Cuenta ' + a.id, guarantee: 'ipab', tax: 'exento', verified: T, rateDate: ago(300), ...a }); if (amt) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: a.id, amt, date: ago(300) }); } return s; };
const prod = (s, x) => { const r = O.saveProduct(s, { inst: 'Banco ' + x.name, kind: 'ahorro', tax: 'exento', guarantee: 'ipab', verified: T, ...x }); assert.deepEqual(r.errs, []); };
const cat = (s, name, category = 1, type = 'banco') => A.saveInst(s, { name, type, category, asOf: ago(3) });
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
test('Plazos y promociones: 30 días es hoy, después se vigila', () => { const f = n => by(D.myMoney(base([[sav('A', { liq: 'congelada', maturity: C.addDays(T, n) }), 20000]])), 'plazo:'); assert.equal(f(30).status, 'hoy'); assert.equal(f(31).status, 'vigilar'); assert.match(f(0).title, /vence hoy/); assert.equal(f(-1).status, 'hoy'); assert.match(f(-1).title, /venció hace 1 día/); });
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
  const mk = (cfg, p) => { const s = base([[sav('A', { tax: 'exento' }), 100000]], cfg); cat(s, 'Banco Mejor'); prod(s, { name: 'Mejor', rate: 9, ...p }); return by(D.myMoney(s), 'cuentas:'); };
  assert.equal(mk({ moveCost: 0 }, { reqOk: true }).grade, 'confirmada');
  assert.equal(mk({}, { reqOk: true }).grade, 'estimada'); // sin costo indicado
  const x = mk({ moveCost: 0 }, {}); assert.equal(x.grade, 'estimada'); assert.ok(x.needs.some(q => /puedes abrir Mejor/.test(q))); // nadie dijo que puedes abrirla
  assert.equal(mk({ moveCost: 0 }, { reqOk: true, verified: ago(60) }).grade, 'falta'); assert.equal(mk({ moveCost: 0 }, { reqOk: true, tax: null }).grade, 'falta');
});
test('Requisito que no cumples o no sabes: no se propone', () => { for (const reqOk of [false, null]) { const s = base([[sav('A'), 100000]]); prod(s, { name: 'Nómina', rate: 12, req: 'Portar nómina', reqOk }); assert.ok(!by(D.myMoney(s), 'cuentas:').todo.length); } });
test('ISR de otro año: deja de ser un dato confirmado', () => { const s = base([[sav('A'), 100000]], { moveCost: 0 }); prod(s, { name: 'Mejor', rate: 9, tax: 'retencion', reqOk: true }); R.setCfg(s, 'isr', .5, (+T.slice(0, 4) - 1) + '-06-01'); const x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.grade, 'estimada'); assert.ok(x.data.find(d => /ISR/.test(d.what)).old); });
test('Total confirmado nunca pasa del total y solo suma lo confirmado', () => { const s = base([[sav('A'), 100000]], { moveCost: 0 }); cat(s, 'Banco Mejor'); prod(s, { name: 'Mejor', rate: 9, reqOk: true }); let r = D.myMoney(s); near(r.total.sure, r.total.yearly); assert.ok(r.total.sure > 0); r = D.myMoney(persona()); assert.equal(r.total.sure, 0); assert.ok(r.total.yearly > 0); });
test('Seguir igual: mismo rendimiento, misma base; sin rendir lo dice', () => { const s = base([[sav('A', { tax: 'exento' }), 100000]]); prod(s, { name: 'Mejor', rate: 9 }); const x = by(D.myMoney(s), 'cuentas:'), e = O.earn(O.normalize({ name: 'n', rate: 4, tax: 'exento' }), 100000, 365, O.marketOf(s)); assert.ok(x.keepIt.includes('$' + Math.round(e.net).toLocaleString('es-MX')), x.keepIt); assert.match(by(D.myMoney(persona()), 'cuentas:cotidiano').keepIt, /sin ganar nada/); });
test('Todo caso con beneficio trae qué hacer, qué pasa si no, y origen con fecha de cada dato', () => {
  for (const x of all(D.myMoney(persona()))) { assert.ok(D.GRADES[x.grade], x.id); assert.ok(x.keepIt, x.id); assert.ok(x.data.length, x.id); for (const d of x.data) { assert.ok(d.src); if (!d.at && !/Cuenta 0|Se cuenta 0|aprobaste/.test(d.src)) assert.ok(d.old, d.what); } if (x.benefit && x.status !== 'descartada') { assert.ok(x.todo.length, x.id); if (!x.loses) assert.ok(x.risks.length, x.id); } }
});
// ---- Fallas que encontró la revisión independiente ----
const wait40 = { verified: ago(40) }, limits = (s, x) => { const v = { lossIdea: 1e6, lossTotal: 1e6, riskCapital: 1e6, essential: 100, emergencyMonths: 1, liquidMin: 0, neededSoon: 0, horizon: 5, ...x }; assert.ok(G.approve(s, v, { ack: true }).saved); for (const l of s.wealth.limits || []) l.at -= 30 * 864e5; };
test('Un hueco que quizá no se libere no cuenta: ni para el seguro ni para el tope', () => {
  let s = base([[sav('S', { rate: 8, guarantee: 'prosofipo' }), 190000], [brk(), 100000]]); cat(s, 'Banco S', 1, 'sofipo'); prod(s, { name: 'X', rate: 9, limit: 200000, ...wait40 }); let x = by(D.myMoney(s), 'efectivo:'); assert.ok(x.amt <= 10000.01, x.amt);
  const full = (a = {}, p = {}, cfg = {}) => { const q = base([[sav('A', { block: 'ahorro', rate: 10, limit: 60000, rateOver: 0, ...a }), 60000], [{ id: 'D', type: 'debito', block: 'cotidiano', tax: null }, 30000]], cfg); prod(q, { name: 'X', rate: 11, limit: 60000, rateOver: 0, ...p }); return q; };
  for (const q of [full({}, wait40), full({}, {}, { moveCost: 700 })]) assert.equal(D.myMoney(q).total.yearly, 0);
  const e = D.myMoney(full({ promoEnd: C.addDays(T, 60), rateAfter: 2 }, { rate: 7 })); assert.ok([...e.hoy, ...e.vigilar].every(x => x.steps.every(q => !/ a Cuenta A$/.test(q))), 'nada entra al lugar que quizá se vacíe');
  s = full(); D.snooze(s, by(D.myMoney(s), 'cuentas:ahorro')); assert.equal(D.myMoney(s).total.yearly, 0, 'oculto');
});
test('El efectivo de la casa de bolsa respeta tu máximo por institución y tu efectivo mínimo', () => {
  let s = base([[brk(), 200000], [sav('A', { rate: 9 }), 200000]]); limits(s, { maxInst: 60 }); prod(s, { name: 'Otra', rate: 8.9 }); let x = by(D.myMoney(s), 'efectivo:'); assert.ok(x.steps[0].endsWith('Otra') || x.amt <= 40000.01, x.steps[0]);
  for (const how of ['limite', 'elegido']) { s = base([[brk(), 200000]], how === 'elegido' ? { liquidKeep: 150000 } : {}); if (how === 'limite') limits(s, { liquidMin: 150000 }); L.savePlan(s, { kind: 'emergencia', amt: 1000, acc: 'cb' }); prod(s, { name: 'Plazo', rate: 11, termDays: 180 }); x = by(D.myMoney(s), 'efectivo:'); assert.ok(x.amt <= 50000.01 && x.amt >= 48000, `${how} ${x.amt}`); }
  s = base([[sav('A', { rate: 3 }), 200000]]); limits(s, { liquidMin: 150000 }); L.savePlan(s, { kind: 'emergencia', amt: 1000, acc: 'A' }); prod(s, { name: 'Plazo', rate: 11, termDays: 180 }); assert.ok(by(D.myMoney(s), 'cuentas:').amt <= 50000.01, 'también en tus cuentas');
});
test('Una promoción por terminar solo detiene su propio dinero, y lo que está arriba de su tope se mueve hoy', () => {
  for (const n of [18, 100, 200]) { const s = base([[sav('A', { rate: .01 }), 100000], [sav('B', { rate: 10, promoEnd: C.addDays(T, n), rateAfter: 3 }), 50000]]); prod(s, { name: 'X', rate: 7 }); const r = D.myMoney(s), go = by(r, 'cuentas:patrimonio'), x = by(r, 'cuentas:patrimonio:promo'); assert.equal(all(r).find(q => q.id === 'cuentas:patrimonio').amt, 100000); assert.ok(r.total.yearly > 7000); assert.equal(x.amt, 50000); assert.equal(x.status, n <= 30 ? 'hoy' : 'vigilar'); assert.ok(go);
    // Un año completo desde el cambio: 7% contra 3%
    const e = k => O.earn(O.normalize({ name: 'n', rate: k, tax: 'exento' }), 50000, 365, O.marketOf(s)).net; near(x.benefit.yearly, e(7) - e(3), 1); }
  const s = base([[sav('B', { rate: 12, limit: 50000, rateOver: 1, promoEnd: C.addDays(T, 60), rateAfter: 3 }), 80000]]); prod(s, { name: 'X', rate: 8 }); const r = D.myMoney(s); assert.equal(all(r).find(q => q.id === 'cuentas:patrimonio').amt, 30000); assert.equal(by(r, 'cuentas:patrimonio:promo').amt, 50000);
});
test('Si parte del plan espera, lo de hoy debe caber por sí solo en el seguro', () => {
  const s = base([[sav('A', { rate: 1 }), 190000], [sav('B', { inst: 'Banco A', guarantee: 'prosofipo', rate: 9, promoEnd: C.addDays(T, 20), rateAfter: 1 }), 75000]]); prod(s, { name: 'P0', inst: 'Banco A', guarantee: 'prosofipo', rate: 8.5 }); prod(s, { name: 'P1', guarantee: 'gobierno', rate: 8 }); cat(s, 'Banco A', 1, 'sofipo');
  const r = D.myMoney(s), cov = O.coverage('prosofipo', O.marketOf(s)); let put = 75000; for (const x of r.hoy) if (!x.id.includes(':promo:')) for (const q of x.steps) { const [, v, to] = q.match(/^\$([\d,]+) de .+ a (.+)$/); if (to === 'P0') put += +v.replace(/,/g, ''); } assert.ok(put <= cov + 1, `${put} > ${cov}`);
});
// ---- Segunda vuelta de la revisión independiente ----
test('El mínimo de un lugar no se cumple con dinero que aún no llega', () => {
  const s = base([[sav('B', { rate: 10, promoEnd: C.addDays(T, 60), rateAfter: 3 }), 50000], [brk(), 10000]]); prod(s, { name: 'X', rate: 7, min: 40000 }); assert.ok(D.myMoney(s).hoy.every(x => x.steps.every(q => !/ a X$/.test(q))));
  const q = base([[sav('A', { rate: 4 }), 50000], [brk(), 10000]]); prod(q, { name: 'X', rate: 7, min: 40000 }); D.snooze(q, by(D.myMoney(q), 'cuentas:')); assert.ok(D.myMoney(q).hoy.every(x => x.steps.every(z => !/Casa de Bolsa a X$/.test(z))));
});
test('Una opción vigente que no paga ni su costo no esconde una mucho mejor por confirmar', () => {
  const s = base([[sav('A', { rate: 4 }), 200000]], { moveCost: 500 }); prod(s, { name: 'Fresca', rate: 4.2 }); prod(s, { name: 'Vieja', rate: 9, ...wait40 }); const r = D.myMoney(s), x = by(r, 'cuentas:'); assert.equal(x.status, 'vigilar'); assert.match(x.steps[0], /Vieja/); assert.equal(r.calm, 'pendiente');
});
test('Una transferencia se cobra una vez, aunque parte esté arriba del tope', () => {
  for (const f of [300, 700]) { const s = base([[sav('B', { rate: 3, limit: 20000, rateOver: .1, promoEnd: C.addDays(T, 40), rateAfter: 1 }), 28000]], { moveCost: f }); prod(s, { name: 'X', rate: 5 }); const x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.benefit.cost, f); assert.deepEqual(x.steps, ['$28,000 de Cuenta B a X']); assert.match(x.why, /\$8,000 están arriba/); }
});
test('Un aviso de promoción nunca propone algo que pierde dinero', () => {
  const s = base([[sav('E', { rate: 8, promoEnd: C.addDays(T, 18), rateAfter: 4 }), 8000]], { moveCost: 400 }); prod(s, { name: 'P', rate: 8.1 }); const r = D.myMoney(s); for (const x of [...r.hoy, ...r.vigilar]) if (x.steps.length) assert.ok(x.benefit.yearly > 0);
});
test('Una promoción no detiene lo demás, y "si no cambias nada" habla solo de esa cuenta', () => {
  let s = base([[sav('A', { rate: .5 }), 50000], [sav('B', { rate: 10, promoEnd: C.addDays(T, 100), rateAfter: 3 }), 50000]]); prod(s, { name: 'X', rate: 7, min: 80000 }); prod(s, { name: 'Z', rate: 6 }); let x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.status, 'hoy'); assert.deepEqual(x.steps, ['$50,000 de Cuenta A a Z']);
  s = base([[sav('A', { rate: .5 }), 100000], [sav('B', { rate: 10, promoEnd: C.addDays(T, 60), rateAfter: 3 }), 50000]]); prod(s, { name: 'X', rate: 7 }); x = by(D.myMoney(s), 'cuentas:patrimonio:promo'); assert.match(x.keepIt, /Tus \$50,000/); assert.ok(!/\$8,/.test(x.keepIt), x.keepIt);
});
// ---- Tercera vuelta ----
const plan = (s, x) => { const r = L.savePlan(s, x); return r; }, into = (r, to) => r.reduce((t, x) => t + x.steps.reduce((q, z) => q + (z.endsWith(' a ' + to) ? +z.match(/^\$([\d,]+)/)[1].replace(/,/g, '') : 0), 0), 0);
test('Solo espera la parte que hoy gana más quedándose; el resto se mueve hoy', () => {
  let s = base([[sav('B', { rate: 9, promoEnd: C.addDays(T, 60), rateAfter: 2 }), 100000]]); plan(s, { kind: 'emergencia', amt: 10000, acc: 'B' }); prod(s, { name: 'Plazo', rate: 11, termDays: 90 }); prod(s, { name: 'V', rate: 7 }); let r = D.myMoney(s); assert.equal(into(r.hoy, 'Plazo'), 90000); assert.equal(into(r.vigilar, 'V'), 10000);
  s = base([[sav('B', { rate: 9, promoEnd: C.addDays(T, 60), rateAfter: 2 }), 100000]]); prod(s, { name: 'Tope', rate: 12, limit: 60000, rateOver: 0 }); prod(s, { name: 'V', rate: 7 }); r = D.myMoney(s); assert.equal(into(r.hoy, 'Tope'), 60000); assert.equal(into(r.vigilar, 'V'), 40000);
});
test('Lo de hoy más los avisos nunca mandan a plazo el fondo ni lo que quieres a la mano', () => {
  let z = 5; const rnd = () => (z = z * 48271 % 2147483647) / 2147483647, ri = (a, b) => Math.round(a + rnd() * (b - a));
  for (const [cfg, em, min] of [[{}, 10000, 10000], [{ liquidKeep: 30000 }, 1000, 30000], ...Array.from({ length: 60 }, () => { const k = ri(0, 50000), e = ri(1000, 28000); return [{ liquidKeep: k }, e, Math.max(k, e)]; })]) {
    const A0 = min === 10000 || min === 30000 ? 30000 : ri(30000, 90000), B0 = ri(20000, 90000), s = base([[sav('A', { rate: 9, promoEnd: C.addDays(T, ri(1, 100)), rateAfter: 1 }), A0], [sav('B', { rate: 4 }), B0]], cfg); plan(s, { kind: 'emergencia', amt: em, acc: 'A' }); prod(s, { name: 'Plazo', rate: ri(5, 11), termDays: 90 }); if (rnd() < .5) prod(s, { name: 'Vista', rate: 6 });
    const r = D.myMoney(s); assert.ok(A0 + B0 - into([...r.hoy, ...r.vigilar], 'Plazo') >= Math.min(min, A0 + B0) - 2, JSON.stringify({ A0, B0, min }));
  }
});
test('Tu máximo por institución cuenta también lo que se queda ahí porque no cupo en otro lado', () => {
  const s = base([[sav('A', { inst: 'I1', rate: 7.8, limit: 20000, rateOver: 1.8 }), 154909], [sav('B', { inst: 'I3', rate: 1.7, limit: 20000, rateOver: .2 }), 221566], [brk(), 163881]]); limits(s, { maxInst: 50 }); for (const n of ['I1', 'I3']) cat(s, n, 1, 'sofipo');
  prod(s, { name: 'P1', inst: 'I1', rate: 1.1 }); prod(s, { name: 'P2', inst: 'I1', rate: 10.1, guarantee: 'prosofipo' }); let i1 = 154909; for (const x of D.myMoney(s).hoy) for (const q of x.steps) { const [, v, f, to] = q.match(/^\$([\d,]+) de (.+) a (.+)$/), n = +v.replace(/,/g, ''); if (/^P/.test(to)) i1 += n; if (f === 'Cuenta A') i1 -= n; } assert.ok(i1 <= 540356 * .5 + 2, i1);
});
test('Los CETES no cuentan para tu máximo por institución', () => {
  const total = inst => { const s = base([[sav('A', { rate: 2 }), 45000], [sav('C', { rate: 2 }), 40000], [brk(), 115000]]); L.savePlan(s, { kind: 'emergencia', amt: 10000, acc: 'A' }); limits(s, { maxInst: 40, essential: 10, emergencyMonths: 1 }); prod(s, { name: 'Alta', inst: 'Uno', rate: 10 }); prod(s, { name: 'Cetes', inst, rate: 8, guarantee: 'gobierno', termDays: 28 }); return D.myMoney(s).total.yearly; };
  const otra = total('Tesoro'); assert.ok(otra > 0); assert.equal(total('Uno'), otra);
});
test('El panel no dice "Todo bien" si falta confirmar algo o no hay cuentas', () => { const s = base([[sav('A'), 200000]]); prod(s, { name: 'X', rate: 9, ...wait40 }); assert.equal(D.myMoney(s).calm, 'pendiente'); assert.equal(D.myMoney(C.emptyState()).calm, 'vacio'); });
test('Cada institución arriba del seguro se avisa, aunque otra ya tenga aviso', () => { const s = base([[sav('A', { rate: 4 }), 3300000], [{ id: 'D', type: 'debito', block: 'cotidiano', tax: null }, 0]]); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'D', amt: 4000000, date: ago(30) }); prod(s, { name: 'X', rate: 4 }); const t = all(D.myMoney(s)).map(x => x.title + x.why).join(' '); assert.match(t, /Banco A/); assert.match(t, /protegido en Banco D/); });
test('Confirmado exige UDI vigente, tasa posterior, requisito de origen y categoría del banco', () => {
  const g = (a = {}, p = {}, f = () => {}) => { const s = base([[sav('A', a), 100000]], { moveCost: 0 }); cat(s, 'Banco X'); f(s); prod(s, { name: 'X', rate: 9, reqOk: true, ...p }); return by(D.myMoney(s), 'cuentas:').grade; };
  assert.equal(g(), 'confirmada'); assert.notEqual(g({}, {}, s => R.setCfg(s, 'udi', 8, ago(900))), 'confirmada'); assert.notEqual(g({}, { promoEnd: C.addDays(T, 300) }), 'confirmada'); assert.notEqual(g({ req: 'Nómina', rateNoReq: 2 }), 'confirmada'); assert.notEqual(g({}, {}, s => { s.wealth.insts = []; for (const k in s.wealth) if (Array.isArray(s.wealth[k])) s.wealth[k] = s.wealth[k].filter(i => i?.name !== 'Banco X'); }), 'confirmada');
});
test('Lo que falta confirmar no tapa algo bueno y vigente, ni se calla', () => {
  let s = base([[sav('A'), 200000]]); prod(s, { name: 'Fresca', rate: 9 }); prod(s, { name: 'Vieja', rate: 9.1, ...wait40 }); let x = by(D.myMoney(s), 'cuentas:'); assert.equal(x.status, 'hoy'); assert.match(x.steps[0], /Fresca/); assert.match(x.why, /confirmas Vieja/);
  s = base([[sav('A'), 200000]]); prod(s, { name: 'Req', rate: 12, req: 'Nómina' }); assert.match(by(D.myMoney(s), 'cuentas:').why, /No se consideró Req/);
});
test('"No necesitas hacer nada" solo cuando es cierto', () => { const k = s => D.myMoney(s).calm; assert.equal(k(C.emptyState()), 'vacio'); let s = base([[sav('A'), 200000]]); assert.equal(k(s), 'igual'); prod(s, { name: 'X', rate: 9, ...wait40 }); assert.equal(k(s), 'pendiente'); s = base([[sav('A'), 200000]]); prod(s, { name: 'X', rate: 9 }); D.snooze(s, by(D.myMoney(s), 'cuentas:')); assert.equal(k(s), 'oculto'); });
test('Una tasa que SUBE después de la promoción no se cuenta como si bajara', () => { const s = base([[sav('A', { rate: 5, promoEnd: C.addDays(T, 60), rateAfter: 9 }), 100000]]); prod(s, { name: 'X', rate: 7 }); const r = D.myMoney(s); assert.equal(r.total.yearly, 0); assert.match(by(r, 'promo:').why, /Cambiará/); });
console.log(`\n${passed} pruebas pasaron`);
