// Protección de 7 días, ETFs incompletos, reparto, fondo de emergencia y práctica de riesgo.
// Datos ficticios. Ejecutar: node tests/guia.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as R from '../js/rendimientos.js';
import * as K from '../js/capas.js';
import * as G from '../js/riesgo.js';
import * as D from '../js/decisiones.js';
import * as P from '../js/reparto.js';
import * as T from '../js/tolerancia.js';
import { merge, keepHistory, seal, open, deriveKey, newSalt } from '../js/sync.js';
let passed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const { r2 } = C, now = C.todayStr(), ago = n => C.addDays(now, -n), DAY = 864e5, copy = x => JSON.parse(JSON.stringify(x));
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);
const LIM = { lossIdea: 9000, lossTotal: 50000, riskCapital: 120000, essential: 15000, emergencyMonths: 3, liquidMin: 10000, neededSoon: 20000, horizon: 8, preserveNominal: null, preserveReal: null, maxCompany: 5, maxSector: 15, maxInstrument: 40, maxInst: 80, maxFx: 45, maxBusiness: 60000 };
function base({ top = 1, emergency = true } = {}) {
  const s = C.emptyState(); s.setupDone = true; s.settings.infl = { pct: 4, date: now };
  s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'aho', name: 'Ahorro', type: 'ahorro', block: 'ahorro' }, { id: 'c1', name: 'Cuenta A', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 7, capKnown: true }, { id: 'bro', name: 'Casa de bolsa', type: 'inversion', block: 'patrimonio' });
  const ini = (acc, amt) => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: ago(700) }); ini('deb', 20000); ini('aho', 60000); ini('c1', 120000);
  R.setCfg(s, 'protectMode', 'nominal');
  C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'c1', to: 'bro', amt: 60000, date: ago(600) });
  const buy = (tk, amt, meta) => { C.addTx(s, { kind: 'compra', acc: 'bro', ticker: tk, qty: 100, amt, fee: 0, date: ago(600) }); s.prices[tk] = { price: amt / 100, cur: 'MXN', date: now }; s.assets[tk] = { name: tk, cls: G.isFund(meta?.kind) ? 'etf' : 'accion' }; if (meta) G.setMeta(s, tk, meta); };
  buy('ETFA', 55000, { kind: 'etf_amplio', usd: false, top }); buy('EMP', 5000, { kind: 'accion', sector: 'Tecnología', usd: true });
  if (emergency) K.savePlan(s, { kind: 'emergencia', amt: 45000, acc: 'aho' });
  return s;
}
const ok = (s, v = LIM) => { const x = G.approve(s, v, { ack: true }); assert.deepEqual(x.errs, []); return s; };
// Como si lo guardado hubiera ocurrido hace n días
const older = (s, n) => { s.wealth.limits = s.wealth.limits.map(r => ({ ...r, at: r.at - n * DAY, date: C.ymd(new Date(r.at - n * DAY)) })); return s; };
const chk = (s, k) => G.check(s).find(c => c.key === k), buyX = (o = {}) => ({ type: 'comprar', ticker: 'NVA', kind: 'accion', sector: 'Salud', usd: false, amt: 1000, from: 'c1', years: 3, thesis: 'x', exitIf: 'y', pes: -10, base: 60, ...o });
const money = s => JSON.stringify([C.balances(s), C.holdings(s), C.patrimony(s), s.tx]);

// ================= SIETE DÍAS =================
await test('Reclasificar una acción como ETF amplio no libera riesgo hasta pasar 7 días', () => {
  const s = older(ok(base()), 30), a = G.stress(s).lost, m = D.maxAllowed(s, buyX()).amount; assert.equal(G.severity(G.withAlts(s, 'EMP', G.metaOf(s, 'EMP'))), 1);
  G.setMeta(s, 'EMP', { kind: 'etf_amplio', usd: false, top: 1 }); assert.equal(G.stress(s).lost, a, 'aun sin guardar'); G.track(s); assert.equal(G.stress(s).lost, a); assert.ok(D.maxAllowed(s, buyX()).amount <= m); assert.equal(G.exposures(s).company.EMP, 5000);
  assert.equal(G.waiting(s).length, 1); older(s, 6.9); assert.equal(G.stress(s).lost, a); older(s, 0.2); assert.ok(G.stress(s).lost < a); assert.equal(G.waiting(s).length, 0);
});
await test('Cambiar sector o dólar: durante la espera cuenta en los dos; endurecer aplica de inmediato', () => {
  const s = older(ok(base()), 30); G.setMeta(s, 'EMP', { kind: 'accion', sector: 'Salud', usd: false }); G.track(s); const x = G.exposures(s); assert.equal(x.sector['Tecnología'], 5000); assert.equal(x.sector.Salud, 5000); assert.equal(x.usd, 5000);
  const t = older(ok(base()), 30), a = G.stress(t).lost; G.setMeta(t, 'ETFA', { kind: 'accion', sector: 'Tecnología', usd: true }); G.track(t); assert.ok(G.stress(t).lost > a); assert.equal(G.waiting(t).length, 0, 'lo más estricto no espera');
});
await test('Ir y volver, pasar por vacío o cambiar varias veces no acorta la espera', () => {
  const s = older(ok(base()), 30), a = G.stress(s).lost, set = m => { G.setMeta(s, 'EMP', m); G.track(s); }, wide = { kind: 'etf_amplio', usd: false, top: 1 }, old = { kind: 'accion', sector: 'Tecnología', usd: true };
  set({}); set(wide); assert.equal(G.stress(s).lost, a, 'borrar y volver a clasificar no reinicia'); older(s, 5); set(old); older(s, 1.5); set(wide); older(s, 3); assert.equal(G.stress(s).lost, a, 'cuenta desde el último cambio'); older(s, 4.1); assert.ok(G.stress(s).lost < a);
});
await test('Correcciones legítimas: completar un dato, arreglarlo en 24 h o deshacer aplican de inmediato', () => {
  const s = older(ok(base()), 30); C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'NUE', qty: 1, amt: 100, date: now }); s.prices.NUE = { price: 100, cur: 'MXN', date: now }; s.assets.NUE = { cls: 'etf' }; G.track(s); assert.ok(G.stress(s).missing.includes('NUE'));
  G.setMeta(s, 'NUE', { kind: 'accion', sector: 'X', usd: true }); G.track(s); const bad = G.stress(s).lost; G.setMeta(s, 'NUE', { kind: 'etf_amplio', usd: false, top: 5 }); G.track(s); assert.ok(G.stress(s).lost < bad, 'error arreglado al momento'); assert.equal(G.waiting(s).length, 0);
  const t = older(ok(base()), 30), a = G.stress(t).lost; G.setMeta(t, 'ETFA', { kind: 'accion', sector: 'X', usd: true }); G.track(t); G.setMeta(t, 'ETFA', { kind: 'etf_amplio', usd: false, top: 1 }); G.track(t); assert.equal(G.stress(t).lost, a, 'deshacer regresa a lo que ya regía');
  older(t, 2); G.setMeta(t, 'ETFA', { kind: 'accion', sector: 'X', usd: true }); G.track(t); older(t, 2); G.setMeta(t, 'ETFA', { kind: 'etf_amplio', usd: false, top: 1 }); G.track(t); assert.ok(G.stress(t).lost > a, 'después de 24 h ya no es deshacer');
});
await test('Inflación: bajar la cifra no reduce lo que el piso ya creció; una corrección marcada recalcula a los 7 días', () => {
  const s = older(ok(base(), { ...LIM, lossTotal: 15000, preserveReal: 100000 }), 365), f = () => G.preserveFloor(s, G.activeLimits(s)), a = f(); near(a, 104000, 30);
  s.settings.infl.pct = 0; near(f(), a, .01); G.track(s); near(f(), a, .01); const w = G.waiting(s); assert.equal(w[0].key, 'infl'); assert.ok(G.markCorrection(s, w[0].id, '').err); assert.ok(G.markCorrection(s, w[0].id, 'Escribí 4 en vez de 0').mark); assert.ok(G.markCorrection(s, w[0].id, 'x').err); near(f(), a, .01);
  older(s, 6); near(f(), a, 15); older(s, 1.1); near(f(), 100000, .01); assert.equal(G.waiting(s).length, 0);
  const t = older(ok(base(), { ...LIM, lossTotal: 15000, preserveReal: 100000 }), 365); t.settings.infl.pct = 8; G.track(t); near(G.preserveFloor(t, G.activeLimits(t)), a, .01); older(t, 365); near(G.preserveFloor(t, G.activeLimits(t)), a * 1.08, 60);
});
await test('Contenido de un ETF, seguro, institución y UDI también esperan', () => {
  const s = base(); s.etfWeights.ETFA = { EMP: { pct: 20, date: now } }; s.accounts[2].guarantee = 'ninguna'; older(ok(s), 30); const c = G.exposures(s).company.EMP, l = G.stress(s).lost;
  s.etfWeights.ETFA.EMP.pct = 1; G.track(s); assert.equal(G.exposures(s).company.EMP, c); s.accounts[2].guarantee = 'gobierno'; G.track(s); assert.equal(G.stress(s).lost, l); assert.equal(G.waiting(s).length, 2); older(s, 7.1); assert.ok(G.exposures(s).company.EMP < c); assert.equal(G.stress(s).lost, r2(l - 60000));
  const t = base(); t.accounts[2].guarantee = 'ipab'; R.setCfg(t, 'udi', 0.1); older(ok(t), 30); const u = G.stress(t).lost; R.setCfg(t, 'udi', 9); G.track(t); assert.equal(G.stress(t).lost, u); older(t, 7.1); assert.ok(G.stress(t).lost < u);
  const q = older(ok(base()), 30); q.accounts[2].inst = 'Banco Dos'; G.track(q); const i = G.exposures(q).inst; assert.equal(i['Banco Uno'], 60000); assert.equal(i['Banco Dos'], 60000);
});
await test('Una compra simulada con otra clasificación usa la ya registrada si es más estricta', () => {
  const s = base(); G.setMeta(s, 'NVA', { kind: 'cripto', sector: 'Z', usd: true }); older(ok(s), 30); const strict = D.maxAllowed(s, buyX({ kind: 'cripto', sector: 'Z', usd: true })).amount, lie = D.maxAllowed(s, buyX({ kind: 'etf_amplio', sector: '', usd: false, top: 1 })).amount; assert.ok(lie <= strict, `${lie} ≤ ${strict}`);
});
await test('El historial de datos es append-only, se une entre dispositivos y sobrevive a restaurar', async () => {
  const a = older(ok(base()), 30); a.savedAt = 1; const b = copy(a); b.savedAt = 2; G.setMeta(b, 'EMP', { kind: 'etf_amplio', usd: false, top: 1 }); G.track(b); const m = merge(a, b), n = merge(b, a), lost = G.stress(a).lost; assert.equal(G.stress(m).lost, lost); assert.deepEqual(m.wealth, n.wealth); assert.equal(G.track(m).length, 0, 'no genera envíos de más');
  const r = keepHistory({ ...copy(a), resetAt: C.now() }, b); G.track(r); assert.ok(r.wealth.limits.length >= b.wealth.limits.length); assert.equal(G.stress(r).lost, lost);
  const salt = newSalt(), k = await deriveKey('clave ficticia', salt), z = await open(await seal(m, k, salt), k); assert.deepEqual(z.wealth.limits, m.wealth.limits);
  // Un dispositivo con 1.9 cambia la inflación sin conocer este historial
  const old = copy(m); old.settings.infl = { pct: 0, date: now }; old.stamps = { ...old.stamps, settings: Date.now() + 5 }; old.savedAt = 9; const j = merge(m, old); assert.equal(G.track(j).filter(x => x.fact === 'infl').length, 1);
});
await test('Sin límites aprobados solo se registran la inflación y qué proteges; registrar no cambia saldos', () => {
  const s = base(); assert.deepEqual(G.track(s).map(r => r.fact).sort(), ['infl', 'protect']); assert.deepEqual(G.track(s), []); const m = money(s); ok(s); G.setMeta(s, 'EMP', { kind: 'otro', usd: true }); G.track(s); assert.equal(money(s), m); assert.equal(G.history(s).length, 1); assert.equal(G.activeLimits(s).usable, true);
});

await test('Al azar: lo medido nunca es menor que con cualquier dato vigente en los últimos 7 días (1,500 secuencias)', () => {
  let seed = 9; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = a => a[Math.floor(rnd() * a.length)]; let used = 0;
  const loss = s => G.stress(s).rows.find(r => r.ticker === 'EMP').loss, alone = m => { const s = base(); G.setMeta(s, 'EMP', m); const x = G.exposures(s); return { m, loss: loss(s), emp: x.company.EMP || 0, usd: x.usd, sec: m.sector && x.sector[m.sector] ? m.sector : null }; };
  for (let i = 0; i < 1500; i++) {
    const first = { kind: 'accion', sector: 'Tecnología', usd: true }, s = older(ok(base()), 10), past = [{ ...alone(first), from: -10 }]; let t = 0;
    for (let k = 0; k < 7; k++) {
      const m = { kind: pick(Object.keys(G.KINDS)), sector: pick(['Tecnología', 'Salud', 'Banca']), usd: rnd() < .5 }; past.at(-1).end = t; past.push({ ...alone(m), from: t }); G.setMeta(s, 'EMP', m); G.track(s); const x = G.exposures(s);
      for (const q of past) if ((q.end ?? t) - q.from >= 1 || q === past.at(-1)) if (q.end == null || t - q.end < 6.99) { assert.ok(loss(s) >= q.loss - .01); assert.ok((x.company.EMP || 0) >= q.emp - .01); assert.ok(x.usd >= q.usd - .01); if (q.sec) assert.ok(x.sector[q.sec] >= 5000 - .01); used++; }
      const d = 1.01 + rnd() * 4; older(s, d); t += d;
    }
    older(s, 7.1); assert.equal(loss(s), past.at(-1).loss, 'pasada la espera, solo cuenta lo actual');
  }
  assert.ok(used > 9000);
});

// ================= ETF INCOMPLETO =================
await test('Sin el contenido del ETF, el límite por empresa queda sin comprobar y no hay monto con sentido', () => {
  const s = ok(base({ top: null })), c = chk(s, 'maxCompany'); assert.equal(c.ok, null); assert.equal(c.partial, true); assert.equal(c.most, null); const x = D.simulate(s, buyX()); assert.equal(x.max.unsure.length, 1); assert.deepEqual([x.sense.amount, x.sense.verdict], [null, 'sin_comprobar']); assert.ok(x.after.companyPartial);
  s.etfWeights.ETFA = { NVA: { pct: 1 } }; assert.equal(D.maxAllowed(s, buyX()).unsure.length, 0, 'el peso de esa empresa basta para comprarla'); assert.equal(chk(s, 'maxCompany').ok, null);
});
await test('Una inversión sin clasificar tampoco permite afirmar el límite por empresa', () => { const s = base(); R.setCfg(s, 'meta:ETFA', null); ok(s); assert.equal(chk(s, 'maxCompany').ok, null); assert.ok(D.maxAllowed(s, buyX()).amount == null || D.maxAllowed(s, buyX()).unsure.length); });
await test('Con el peso de la empresa más grande, el límite se comprueba con el peor caso', () => {
  const s = ok(base({ top: 5 })), x = G.exposures(s); assert.equal(G.mostIn(x, 'EMP'), r2(5000 + 2750)); const c = chk(s, 'maxCompany'); near(c.value, 5000 / 1200); near(c.most, 7750 / 1200); assert.equal(c.ok, null, 'podría rebasar 5%');
  const m = D.maxAllowed(s, buyX()); assert.equal(m.unsure.length, 0); assert.ok(m.amount <= 120000 * .05 - 2750 + 1); const t = ok(base({ top: 1 })); assert.equal(chk(t, 'maxCompany').ok, true);
});
await test('Sin límite por empresa, un ETF incompleto no bloquea nada', () => { const s = ok(base({ top: null }), { ...LIM, maxCompany: null }); assert.equal(D.maxAllowed(s, buyX()).unsure.length, 0); });

// ================= REPARTO =================
const months = (s, n, f) => { let ym = C.prevMonth(C.monthOf(now)); for (let i = 0; i < n; i++, ym = C.prevMonth(ym)) for (const [k, cat, amt] of f(i)) C.addTx(s, { kind: k, cat, acc: 'deb', amt, date: ym + '-02' }); return s; };
const typical = i => [['ingreso', 'Sueldo', 20000 + (i % 3) * 1000], ['ingreso', 'Otros ingresos', 4000], ['gasto', 'Renta', 0], ['gasto', 'Salud', 9000], ['gasto', 'Restaurantes', 3000 + i * 100]].filter(x => x[2]);
await test('Sin datos no inventa: pide lo que falta', () => {
  const s = base(); const p = P.plan(s); assert.equal(p.state, 'sin_datos'); assert.deepEqual(p.options, []); assert.ok(p.missing.some(m => m.includes('ingresos'))); assert.ok(p.missing.some(m => m.includes('indispensables')));
});
await test('Con poco historial: escenarios provisionales y qué falta; con historial y objetivos: completo', () => {
  const s = ok(months(base(), 1, typical)); let p = P.plan(s); assert.equal(p.state, 'provisional'); assert.equal(p.options.length, 3); assert.equal(p.mine, null); assert.ok(p.missing.some(m => m.includes('1 mes completo')));
  const t = ok(months(base(), 7, typical)); P.setPrefs(t, { order: P.PRESETS[0].order, pace: 6 }); p = P.plan(t); assert.equal(p.state, 'completo'); assert.ok(p.mine); assert.equal(p.income.low, 24000); assert.ok(p.income.mid > p.income.low);
});
await test('El reparto suma exactamente el ingreso, respeta el orden y no cambia saldos (3,000 casos)', () => {
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = (a, b) => r2(a + rnd() * (b - a));
  for (let i = 0; i < 3000; i++) {
    const z = { need: ri(0, 20000), duties: { total: rnd() < .5 ? 0 : ri(0, 9000) } }, order = P.PRESETS[i % 3].order, need = Object.fromEntries(order.map(k => [k, rnd() < .3 ? { need: null, undefined: rnd() < .5, why: '' } : { need: ri(0, 9000), why: '' }])), inc = ri(0, 60000), a = P.allocate(z, need, inc, order);
    near(a.essential + a.duties + a.rest + a.rows.reduce((x, r) => x + r.amt, 0), inc, .001); near(a.short, Math.max(0, z.need + z.duties.total - inc), .001); assert.ok(a.rows.every(r => r.amt >= 0)); if (a.short > 0) assert.ok(a.rows.every(r => !r.amt));
    let dry = false; for (const r of a.rows) { if (dry && !r.rest) assert.equal(r.amt, 0, 'nadie recibe antes que quien va primero'); if (r.need != null && r.amt < r.need - .001) dry = true; }
  }
  const s = ok(months(base(), 7, typical)), m = money(s), all = JSON.stringify(s); P.plan(s); P.emergencyCases(s, { unexpected: 5000 }); assert.equal(JSON.stringify(s), all, 'calcular no guarda nada'); P.setPrefs(s, { order: P.PRESETS[1].order }); assert.equal(money(s), m); assert.equal(s.settings.savingsTarget, null);
});
await test('Cada monto sale de tus datos: emergencia, metas, crecimiento y oportunidades', () => {
  const s = ok(months(base({ emergency: false }), 7, typical)); K.savePlan(s, { kind: 'emergencia', amt: 15000, acc: 'aho' }); s.goals.push({ id: 'g', name: 'Viaje', cost: 12000, saved: 0, date: C.addDays(now, 180), created: now }); R.setCfg(s, 'target', 240000); P.setPrefs(s, { order: P.PRESETS[0].order, pace: 10, opp: 20000, years: 10 });
  const n = P.plan(s).need_; assert.equal(n.emergencias.need, 3000); assert.equal(n.metas.need, 2000); assert.equal(n.oportunidades.need, 2000); assert.equal(n.crecimiento.need, r2((240000 - C.patrimony(s).value) / 120)); assert.equal(n.disfrutar.need, 3300);
  P.setPrefs(s, { pace: null }); assert.equal(P.plan(s).need_.emergencias.need, 30000); s.wealth.plans = []; assert.equal(P.plan(s).em.missing, 45000);
});
await test('Más ingreso, más gasto o una deuda cambian la recomendación; el déficit se dice', () => {
  const mk = f => { const s = ok(months(base(), 7, f)); P.setPrefs(s, { order: P.PRESETS[2].order }); return P.plan(s); }, a = mk(typical), b = mk(i => [...typical(i), ['gasto', 'Salud', 9000]]); assert.ok(b.mine.low.by.crecimiento < a.mine.low.by.crecimiento || b.mine.low.rest < a.mine.low.rest);
  const c = mk(() => [['ingreso', 'Sueldo', 9000], ['gasto', 'Salud', 12000]]); assert.ok(c.mine.low.short > 0); assert.ok(Object.values(c.mine.low.by).every(x => x === 0));
  const s = ok(months(base(), 7, typical)); s.accounts.push({ id: 'tc', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 5 }); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', acc: 'tc', amt: 12000, msi: 12, date: now }); assert.equal(P.duties(s).monthly, 1000);
});
await test('Meses vacíos o a medias no se cuentan como ingreso cero', () => {
  const s = base(); C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'deb', amt: 10000, date: C.addDays(C.monthStart(C.monthOf(ago(95))), 14) }); C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'deb', amt: 10000, date: C.prevMonth(C.monthOf(now)) + '-05' }); const h = P.record(s); assert.equal(h.months, 1); assert.ok(h.empty >= 1); assert.equal(h.income.low, 10000);
});
await test('Rendimientos: nunca se reparte más de lo disponible y sigue tu orden', () => {
  const s = months(base({ emergency: false }), 7, typical); C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: 30000, date: ago(3) }); K.savePlan(s, { kind: 'emergencia', amt: 43000, acc: 'aho' }); ok(s); const y = o => { P.setPrefs(s, { order: o }); return P.plan(s).yields; }, av = R.distributable(s).available;
  for (const p of P.PRESETS) { const q = y(p.order); near(q.keep + q.rows.reduce((a, r) => a + r.amt, 0) + q.left, av, .01); } assert.equal(y(P.PRESETS[0].order).rows[0].key, 'emergencias'); assert.equal(y(P.PRESETS[0].order).rows[0].amt, Math.min(2000, r2(av - y(P.PRESETS[0].order).keep))); assert.equal(y(P.PRESETS[2].order).rows[0].key, 'disfrutar');
});

await test('Sin fondo de emergencia definido, lo que sobra no se manda a invertir ni a gastar', () => {
  const s = months(base(), 7, typical); C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: 30000, date: ago(3) }); P.setPrefs(s, { order: P.PRESETS[0].order }); const p = P.plan(s);
  assert.equal(p.em.target, null); assert.equal(p.mine.low.by.crecimiento, 0); assert.ok(p.mine.low.by.emergencias > 0); assert.deepEqual(p.yields.rows, []); assert.ok(p.yields.why.includes('fondo de emergencia'));
});

// ================= EMERGENCIA =================
await test('Escenarios de emergencia: parcial, total, mes malo, imprevisto y cambio de circunstancias', () => {
  const s = ok(months(base(), 7, i => [['ingreso', 'Sueldo', 20000], ['ingreso', 'Otros ingresos', i ? 4000 : 1000], ['gasto', 'Salud', 15000]])), x = P.emergencyCases(s, { unexpected: 10000, extraCost: 5000, incomeAfter: 12000 }), c = id => x.cases.find(q => q.id === id), at = (id, m) => c(id).at.find(q => q.m === m).amt;
  assert.equal(at('total', 6), 90000); near(c('parcial').gap, 15000 - 25000 / 7); assert.equal(c('malos').gap, 0); assert.equal(at('imprevisto', 3), 55000); assert.equal(c('cambio').gap, 8000); assert.equal(at('cambio', 3), 34000); near(c('total').lasts, 3);
  const y = P.emergencyCases(base()); assert.ok(y.missing.length); assert.deepEqual(y.cases, []); const z = P.emergencyCases(base(), { need: 10000 }); assert.equal(z.cases.find(q => q.id === 'total').at[0].amt, 30000); assert.ok(z.cases.find(q => q.id === 'parcial').lack);
});
await test('Llevar un escenario a tus límites solo deja un borrador', () => {
  const s = ok(base()), before = JSON.stringify(G.activeLimits(s).values), m = money(s); assert.equal(P.asMonths(15000, 100000), 7); assert.equal(P.asMonths(15000, 90000), 6); P.draftEmergency(s, 15000, 100000); assert.equal(JSON.stringify(G.activeLimits(s).values), before); const d = R.cfg(s, 'riskDraft'); assert.equal(d.v.emergencyMonths, 7); assert.equal(d.v.lossTotal, 50000, 'conserva lo demás'); assert.equal(money(s), m);
});

// ================= TOLERANCIA =================
await test('Práctica: las cuentas en pesos cuadran con la serie y con cada decisión', () => {
  for (const e of T.EPISODES) { const st = T.stops(e); assert.ok(st.length >= 1 && st.at(-1) < e.path.length - 1); const p = T.play(e, 100000); near(p.end, 1000 * e.path.at(-1)); near(p.result, p.hold); }
  const e = T.byId('crisis'), i = T.stops(e)[0], v = e.path[i]; near(T.play(e, 100000, { [i]: 'vendo' }).end, 1000 * v); near(T.play(e, 100000, { [i]: 'parte' }).end, 500 * v + 500 * e.path.at(-1)); const c = T.play(e, 100000, { [i]: 'compro' }); assert.equal(c.put, 110000); near(c.end, (1000 + 10000 / v) * e.path.at(-1));
  assert.ok(T.play(T.byId('empresa'), 100000).hold < 0, 'esperar no siempre gana');
});
await test('El resultado toma la cifra prudente y no inventa un límite si nunca vendiste', () => {
  const play = f => T.EPISODES.map(e => { const acts = {}; for (const i of T.stops(e)) { acts[i] = f(e, 100 - e.path[i]); if (acts[i] === 'vendo') break; } return { id: e.id, acts }; });
  const a = T.read(100000, play((e, d) => (d > 35 ? 'vendo' : 'espero'))); assert.ok(a.broke > 35000 && a.safe <= 35000 && a.safe > 0); assert.equal(a.mixed, false); assert.ok(a.complete);
  const b = T.read(100000, play(() => 'espero')); assert.equal(b.broke, null); assert.equal(b.safe, null); assert.equal(T.draftTolerance(base(), b), null);
  const c = T.read(100000, play((e, d) => (e.id === 'inflacion' ? 'vendo' : 'espero'))); assert.ok(c.mixed); assert.ok(c.safe < c.broke); const z = T.read(100000, play(() => 'vendo')); assert.equal(z.safe, 0);
});
await test('Guardar una práctica no toca saldos ni límites; solo propone un borrador', () => {
  const s = ok(base()), m = money(s), v = JSON.stringify(G.activeLimits(s).values), t = T.read(100000, T.EPISODES.map(e => ({ id: e.id, acts: Object.fromEntries(T.stops(e).map((i, k) => [i, k ? 'vendo' : 'espero']).slice(0, 2)) })));
  for (let i = 0; i < 7; i++) T.saveResult(s, t); assert.equal(T.results(s).length, 5); T.draftTolerance(s, t); assert.equal(money(s), m); assert.equal(JSON.stringify(G.activeLimits(s).values), v); assert.equal(R.cfg(s, 'riskDraft').v.lossTotal, t.safe);
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(T.shuffle(1766800000000 + i * 977).join()); assert.ok(seen.size > 30, 'el orden cambia');
});
console.log(`\n${passed} pruebas pasaron`);
