// Laboratorio de oportunidades: datos, fichas, radar, registro y portafolio virtual. Todo es ficticio y sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world, INDEX, rng } from '../js/lab/mundo.js';
import * as X from '../js/lab/datos.js';
import * as F from '../js/lab/ficha.js';
import * as Ra from '../js/lab/radar.js';
import * as Re from '../js/lab/registro.js';
import * as V from '../js/lab/virtual.js';
import { COSTOS, valuesOf } from '../js/lab/reglas.js';
import * as P from '../js/mercado/proveedores.js';
import * as Q from '../js/mercado/consultas.js';
import { adjust } from '../js/mercado/rendimiento.js';
let passed = 0; const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`), copy = x => JSON.parse(JSON.stringify(x)), W = world({ n: 72, seed: 11 }), IX = X.index(W), at = d => X.view(IX, d), DAY = ['2022-03-31', '2023-08-15', '2024-11-20', '2026-02-10'];

await test('No ve el futuro: alterar todo lo posterior a la fecha no cambia ni una letra del resultado', () => {
  for (const d of DAY) {
    const w = copy(W); for (const p of Object.values(w.px.massive)) for (const k in p) if (k > d) p[k] *= 7;
    for (const l of Object.values(w.facts)) for (const f of l) if (f.filed > d) f.val = f.val * -3 + 1e12; for (const m of Object.values(w.macro)) for (const k in m) if (k > d) m[k] = 99;
    for (const e of Object.values(w.events)) { for (const s of e.splits) if (s.date > d) s.to = 50; e.splits.push({ date: X.shift(d, 1), from: 1, to: 9 }); if (!e.gone || e.gone.date > d) e.gone = { date: X.shift(d, 2), value: 0 }; } for (const l of Object.values(w.docs)) for (const x of l) if (x.filed > d) x.text = 'secreto del futuro';
    assert.equal(JSON.stringify(Ra.scan(X.view(X.index(w), d))), JSON.stringify(Ra.scan(at(d))), d);
  }
});
await test('Tampoco cambia si el futuro simplemente no existe', () => {
  const d = DAY[2], w = copy(W); for (const p of [...Object.values(w.px.massive), ...Object.values(w.macro)]) for (const k in p) if (k > d) delete p[k]; for (const k in w.facts) w.facts[k] = w.facts[k].filter(f => f.filed <= d); for (const e of Object.values(w.events)) { e.splits = e.splits.filter(s => s.date <= d); if (e.gone?.date > d) delete e.gone; }
  assert.equal(JSON.stringify(Ra.scan(X.view(X.index(w), d))), JSON.stringify(Ra.scan(at(d))));
});
await test('La inflación de un mes no se conoce antes de que se publique', () => { assert.ok(at('2025-06-20').macro('inpc').date <= '2025-05-01'); assert.equal(at('2025-07-15').macro('inpc').date, '2025-06-01'); });
await test('Una corrección contable solo pesa desde el día en que se publicó, y se conserva la cifra original', () => {
  const f = [{ c: 'net', start: '2023-01-01', end: '2023-12-31', val: 100, filed: '2024-02-20', form: '10-K' }, { c: 'net', start: '2023-01-01', end: '2023-12-31', val: 60, filed: '2024-09-01', form: '10-K/A' }], ix = X.index({ px: {}, macro: {}, events: {}, facts: { 'A:US:USD': f } });
  assert.equal(X.ttm(X.view(ix, '2024-08-31').facts('A:US:USD'), 'net').val, 100); const k = X.view(ix, '2024-09-01').facts('A:US:USD'); assert.equal(X.ttm(k, 'net').val, 60); assert.equal(k.restated[0].first, 100);
});
await test('Doce meses: año + acumulado − acumulado anterior, hecho a mano', () => {
  const g = (start, end, val, filed) => ({ c: 'revenue', start, end, val, filed, form: 'x' }), l = [g('2023-01-01', '2023-06-30', 40, '2023-08-01'), g('2023-01-01', '2023-12-31', 100, '2024-02-20'), g('2024-04-01', '2024-06-30', 30, '2024-08-01'), g('2024-01-01', '2024-06-30', 55, '2024-08-01')], k = d => X.view(X.index({ px: {}, macro: {}, events: {}, facts: { k: l } }), d).facts('k');
  assert.equal(X.ttm(k('2024-08-01'), 'revenue').val, 115); assert.equal(X.ttm(k('2024-07-31'), 'revenue').val, 100); assert.equal(X.ttm(k('2023-12-31'), 'revenue'), null);
});
await test('Un split no cambia el valor de la empresa ni inventa dilución', () => {
  let seen = 0; for (const [key, e] of Object.entries(W.events)) for (const s of e.splits) { if (e.gone && e.gone.date < X.shift(s.date, 200)) continue; const a = F.metrics(at(X.shift(s.date, -1)), key).m, b = F.metrics(at(X.shift(s.date, 1)), key).m; if (!a.cap || !b.cap) continue; seen++; near(b.cap / a.cap, 1, .15); assert.ok(Math.abs(F.metrics(at(X.shift(s.date, 150)), key).m.dilution) < .05); }
  assert.ok(seen >= 3);
});
await test('Los precios comparables coinciden con el cálculo de N3', () => { for (const [key, e] of Object.entries(W.events).filter(x => x[1].splits.length)) { const a = adjust(W.px.massive[key], e.splits), b = at('2026-12-24').recent(key, 9999); assert.equal(a.length, b.length); a.forEach((x, i) => near(x.value, b[i].value, 1e-9)); } });

await test('Escenarios siempre en orden y sin números imposibles, con empresas absurdas', () => {
  const r = rng(5); for (let i = 0; i < 4000; i++) { const n = (a, b) => a + r.u() * (b - a), ev = n(1e8, 1e11), ebit = n(1e6, 1e10), m = { ebit, ev, cap: n(1e7, 1e11), rev: n(1e7, 1e11), mult: ev / ebit, netDebt: n(-1e11, 1e11), growth3: n(-.9, 5), growth1: n(-1, 9), op: n(-.5, .6), margins: [n(-2, .6), n(-1, .6), n(-.5, .6)], dilution: n(-.3, 1), past: r.u() < .5 ? [n(1, 90)] : [] }, s = F.scenarios(m, r.u() < .5 ? { growth: n(-.2, .4), mult: n(1, 80) } : {}); assert.ok(s.ok); const t = [s.adverse, s.base, s.good].map(x => x.total); assert.ok(t.every(Number.isFinite) && t[0] <= t[1] + 1e-9 && t[1] <= t[2] + 1e-9 && t[0] >= -1, JSON.stringify(t)); }
});
await test('El precio que "tendría que bajar" en verdad hace pasar el requisito', () => {
  let n = 0; for (const d of DAY) for (const x of Ra.scan(at(d)).strategies.compuesta.vigilar) for (const w of x.why) if (w.rule === 'precio' && w.price) { n++; const v = at(d), { m } = F.metrics(v, x.key), u = Ra.universe(v), c = w.price / m.price, cap = m.cap * c, ev = cap + m.netDebt, go = q => F.scenarios({ ...m, cap: q * m.cap, ev: q * m.cap + m.netDebt, mult: (q * m.cap + m.netDebt) / m.ebit }, u.sect[x.sector]).base.annual * 100, cet = v.macro('cetes28', 21).value; assert.ok(go(c) > cet); assert.ok(go(c + .011) <= cet); }
  assert.ok(n >= 3, 'casos: ' + n);
});
await test('Cada motivo dice qué tendría que cambiar', () => { for (const d of DAY) for (const r of Object.values(Ra.scan(at(d)).strategies)) for (const x of [...r.vigilar, ...r.descartada]) assert.ok(x.why.length && x.why.every(w => w.t && w.change), x.key); });
await test('Citas: solo pasa lo que aparece textual en un documento ya publicado', () => {
  const m = W.members[0], docs = W.docs[m.key], d = docs[2], v = at(d.filed), q = d.text.split('. ')[1], ev = [{ claim: 'Sus clientes están repartidos', quote: q, doc: d.id, side: 'favor' }, { claim: 'Va a duplicar sus ventas', quote: 'La empresa duplicará sus ventas en dos años', doc: d.id }, { claim: 'Crecerá 85%', quote: q, doc: d.id }, { claim: 'x', quote: q, doc: docs[3].id }, { claim: 'x', quote: 'corta', doc: d.id }], r = F.qualitative(v, m.key, ev);
  assert.equal(r.ok.length, 1); assert.equal(r.rejected.length, 4); assert.match(r.rejected[0].why, /no aparece/); assert.match(r.rejected[1].why, /cifra/); assert.match(r.rejected[2].why, /no se publicaba/);
  const p = F.packet(v, { key: m.key, name: m.name }); assert.ok(!p.includes(docs[3].id) && /No recomiendes comprar ni vender/.test(p));
});

await test('Falla de proveedores: si falta el precio de muchas empresas o la tasa de CETES, no propone nada', () => {
  const w = copy(W), d = '2025-06-30'; Object.keys(w.px.massive).filter((k, i) => k !== INDEX && i % 3 === 0).forEach(k => { for (const q in w.px.massive[k]) if (q > '2025-05-30') delete w.px.massive[k][q]; }); const r = Ra.scan(X.view(X.index(w), d)); assert.match(r.stale, /falta un precio/); assert.ok(Object.values(r.strategies).every(s => !s.hoy.length && !s.vigilar.length && !s.control.length));
  const z = copy(W); z.macro.cetes28 = {}; assert.match(Ra.scan(X.view(X.index(z), d)).stale, /CETES/);
  assert.equal(Ra.scan(X.view(X.index({ px: {}, macro: {}, events: {}, facts: {}, members: [] }), d)).eligible, 0);
});
await test('Datos basura: no truena, no deja NaN y no propone nada con cifras imposibles', () => {
  const w = copy(W), keys = w.members.slice(0, 40).map(m => m.key), bad = [0, -5, 1e30, null, NaN, 'x', undefined]; keys.forEach((k, i) => { for (const f of w.facts[k]) if (['ebit', 'revenue', 'equity', 'shares', 'cash', 'interest', 'cfo'][i % 7] === f.c) f.val = bad[(i * 3) % 7]; });
  const r = Ra.scan(X.view(X.index(w), '2025-06-30')), t = JSON.stringify(r, (k, v) => (typeof v === 'number' && Number.isNaN(v) ? 'NAN!' : v)); assert.ok(!t.includes('NAN!'), 'hay NaN'); for (const s of Object.values(r.strategies)) for (const h of s.hoy) { const m = F.metrics(X.view(X.index(w), '2025-06-30'), h.key).m; assert.ok(Math.abs(m.op) <= 1 && m.cap > 0 && m.cash >= 0); }
});
await test('Un salto de precio con forma de split sin registrar se descarta, no se festeja', () => { const w = copy(W), k = W.members.find(m => at('2025-06-30').price(m.key) && m.sector !== 'Financiero' && !W.events[m.key].splits.length && !W.events[m.key].gone && F.metrics(at('2025-06-30'), m.key).m.cap > 2e9 && F.metrics(at('2025-06-30'), m.key).m.end > '2025').key; for (const d in w.px.massive[k]) if (d >= '2025-06-02') w.px.massive[k][d] /= 4; const u = Ra.universe(X.view(X.index(w), '2025-06-30')).all.find(x => x.key === k); assert.ok(u.out.some(o => o.rule === 'precio_dudoso'), JSON.stringify(u.out)); });
const raw = { facts: { dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2024-12-31', val: 50, filed: '2025-02-20' }] } } }, 'us-gaap': { SalesRevenueNet: { units: { USD: [{ start: '2016-01-01', end: '2016-12-31', val: 9, filed: '2017-02-20', form: '10-K' }] } }, Revenues: { units: { USD: [{ start: '2024-01-01', end: '2024-12-31', val: 100, filed: '2025-02-20', form: '10-K' }, { start: '2024-01-01', end: '2024-12-31', val: 90, filed: '2025-08-01', form: '10-K/A' }, { start: '2024-01-01', end: '2024-12-31', val: 1, filed: '2024-05-01' }], EUR: [{ start: '2024-01-01', end: '2024-12-31', val: 7, filed: '2025-02-20' }] } } } } };
await test('Reportes: junta etiquetas viejas y nuevas, conserva correcciones y rechaza fechas imposibles y otras monedas', () => { const r = P.sec.parse({}, raw).facts; assert.deepEqual(r.filter(f => f.c === 'revenue').map(f => f.val).sort((a, b) => a - b), [9, 90, 100]); assert.equal(r.find(f => f.c === 'shares').val, 50); assert.throws(() => P.sec.parse({}, { error: 1 }), /formato/); assert.deepEqual(P.checkProvider(P.sec), []); });
await test('Reportes: se piden solo de las finalistas, se conservan si el proveedor falla y no se repiten antes de tiempo', async () => {
  const st = Q.emptyStore(), needs = { instruments: [], facts: [{ key: 'A:US:USD', cik: 7 }, { key: 'B:US:USD' }] }, now = Date.parse('2025-09-10T03:00:00Z'), paths = []; const ok = async (c, p) => { paths.push(p); return raw; };
  const a = await Q.run(st, needs, now, { transport: ok }); assert.deepEqual(paths, ['/api/xbrl/companyfacts/CIK0000000007.json']); assert.equal(a.done.length, 1); const n = st.facts['A:US:USD'].length; assert.equal((await Q.run(st, needs, now + 864e5, { transport: ok })).calls, 0);
  const b = await Q.run(st, needs, now + 9 * 864e5, { transport: async () => { throw new Error('clave=SECRETO'); } }); assert.equal(b.failed.length, 1); assert.ok(!JSON.stringify([b, st]).includes('SECRETO')); assert.equal(st.facts['A:US:USD'].length, n); await Q.run(st, needs, now + 9 * 864e5, { transport: ok }); assert.equal(st.facts['A:US:USD'].length, n, 'no duplica');
});

const scanAll = (w, from, to, step = 1, ix = X.index(w)) => { const lab = Re.create(from); for (let y = +from.slice(0, 4); y <= 2026; y++) for (let m = 1; m <= 12; m += step) { const d = `${y}-${String(m).padStart(2, '0')}-28`; if (d >= from && d <= to) assert.deepEqual(Re.saveScan(lab, Ra.scan(X.view(ix, d), { past: Re.past(lab, d) })).errs, []); } return lab; };
const LAB = scanAll(W, '2022-01-28', '2025-12-28');
await test('Calidad sobre cantidad: máximo tres ideas nuevas, una por sector, y sin repetir la misma', () => {
  const l = Re.ideas(LAB).filter(i => i.group === 'hoy' && i.strategy === 'compuesta'); assert.ok(l.length > 5); for (const s of new Set(l.map(i => i.scan))) { const g = l.filter(i => i.scan === s); assert.ok(g.length <= 3); assert.equal(new Set(g.map(i => i.sector)).size, g.length); }
  for (const a of l) for (const b of l) if (a.key === b.key && a.date < b.date && X.days(a.date, b.date) < 365) assert.ok(b.news, 'repetida sin novedad'); assert.ok(LAB.log.filter(e => e.type === 'revision').some(e => !e.found.compuesta.hoy), 'también hay revisiones sin ideas');
});
await test('El registro guarda también descartes y muestra al azar, y la muestra no se puede escoger después', () => { const g = k => Re.ideas(LAB).filter(i => i.group === k).length; assert.ok(g('descartada') > 100 && g('control') > 100); const d = DAY[1]; assert.equal(JSON.stringify(Ra.scan(at(d)).strategies.compuesta.control), JSON.stringify(Ra.scan(at(d)).strategies.compuesta.control)); });
await test('Registro inalterable: editar, borrar, insertar o reordenar se nota; no acepta fechas pasadas', () => {
  assert.ok(Re.verify(LAB).ok); for (const f of [l => { l[5].price = 1; }, l => { l.splice(9, 1); }, l => { l.splice(4, 0, copy(l[4])); }, l => { [l[6], l[7]] = [l[7], l[6]]; }, l => { l[3].date = '2020-01-01'; }]) { const c = copy(LAB); f(c.log); assert.ok(!Re.verify(c).ok); }
  assert.match(Re.addIdea(copy(LAB), '2022-05-01', { name: 'x', key: 'IND500:US:USD' }).errs[0], /anterior/); const c = copy(LAB); c.log.pop(); assert.notEqual(Re.verify(c).last, Re.verify(LAB).last);
});
await test('Decisiones: piden razón, las tardías no cuentan y sin decidir son ignoradas', () => {
  const lab = scanAll(W, '2022-01-28', '2022-06-28'), l = Re.ideas(lab), i = l.filter(x => x.group === 'vigilar').at(-1), c = l.find(x => x.group === 'control'); assert.match(Re.decide(lab, i.id, 'aceptada', { date: '2022-06-29' }).errs[0], /por qué/); assert.match(Re.decide(lab, c.id, 'aceptada', { reason: 'a', date: '2022-06-29' }).errs[0], /comparar/);
  const o = l.find(x => x.group === 'vigilar'); assert.equal(Re.statusOf(lab, i, '2022-07-01'), 'pendiente'); assert.equal(Re.statusOf(lab, i, '2022-09-01'), 'ignorada'); assert.deepEqual(Re.decide(lab, o.id, 'aceptada', { reason: 'ya subió', date: '2022-08-30' }).errs, []); assert.equal(Re.statusOf(lab, o, '2022-09-01'), 'ignorada'); assert.deepEqual(Re.decide(lab, i.id, 'rechazada', { reason: 'muy cara', date: '2022-08-30' }).errs, []);
});

// Cálculo independiente: título por título y peso por peso, sin usar position()
function byHand(key, date, to, amt) {
  const px = W.px.massive[key], fix = W.macro.fix, e = W.events[key], fx = d => { while (!fix[d]) d = X.shift(d, -1); return fix[d]; }; let d = X.shift(date, 1); while (!px[d]) d = X.shift(d, 1); const c = .0025 * 1.16 + .0005, f0 = fx(d); let q = amt / (px[d] * f0 * (1 + c)), cash = 0, last = px[d], divs = 0;
  for (d = X.shift(d, 1); d <= to; d = X.shift(d, 1)) { for (const x of e.dividends) if (x.ex === d) cash += q * x.amount * .8 * fx(d); for (const s of e.splits) if (s.date === d) q *= s.to / s.from; if (px[d]) last = px[d]; if (e.gone?.date === d) { cash += q * (e.gone.value ?? 0) * fx(d); const g = e.gone.value == null ? 0 : Math.max(0, q * e.gone.value * fx(d) - amt) * .1; return (cash - g) / amt - 1; } }
  const v = q * last * fx(to), out = v * c; return (v - out - Math.max(0, v - out - amt) * .1 + cash) / amt - 1;
}
await test('500 operaciones al azar coinciden con el cálculo hecho aparte, peso por peso', () => {
  const r = rng(3), D = W.dates; let n = 0, div = 0, spl = 0, dead = 0; while (n < 500) { const m = r.pick(W.members), i = Math.floor(r.u() * (D.length - 600)), date = D[i], h = r.pick([91, 182, 365, 730]), to = X.shift(date, h), g = W.events[m.key].gone; if (g && g.date <= X.shift(date, 5)) continue; const t = V.trade(IX, { key: m.key, date, to, asOf: '2026-12-24' }); if (to > '2026-12-24') continue; near(t.ret, byHand(m.key, date, to, 1e4), 2e-5); n++; if (t.parts.dividendos) div++; if (W.events[m.key].splits.some(s => s.date > t.start && s.date <= to)) spl++; if (g && g.date <= to) dead++; near(Object.values(t.parts).reduce((a, b) => a + b, 0), t.net, .06); }
  assert.ok(div > 100 && spl > 10 && dead > 8, `${div} ${spl} ${dead}`);
});
await test('Entra al día siguiente, nunca al precio con el que se detectó', () => { const m = W.members[1], t = V.trade(IX, { key: m.key, date: '2024-03-15', to: '2024-06-15', asOf: '2026-12-24' }); assert.equal(t.start, '2024-03-18'); assert.equal(t.entry, W.px.massive[m.key]['2024-03-18']); assert.equal(V.trade(IX, { key: m.key, date: '2026-12-24', to: '2027-12-24', asOf: '2026-12-24' }).status, 'espera'); });
await test('Quiebra, compra y valor sin confirmar', () => {
  const w = copy(W), k = W.members.find(m => !W.events[m.key].gone && !W.events[m.key].splits.length).key, set = g => { w.events[k].gone = g; for (const d in w.px.massive[k]) if (d >= g.date) delete w.px.massive[k][d]; return V.trade(X.index(w), { key: k, date: '2025-01-15', to: '2026-01-15', asOf: '2026-12-24' }); };
  const z = set({ date: '2025-09-01', value: 0 }); assert.equal(z.status, 'salio'); assert.ok(z.ret < -.97); const p = w.px.massive[k][z.start]; assert.ok(set({ date: '2025-09-01', value: p * 2 }).ret > .4); const u = set({ date: '2025-09-01', value: null }); assert.equal(u.status, 'sin_resolver'); assert.ok(u.ret < -.97 && u.best > u.ret);
  delete w.events[k].gone; assert.equal(V.trade(X.index(w), { key: k, date: '2025-01-15', to: '2026-01-15', asOf: '2026-12-24' }).status, 'sin_resolver', 'dejó de haber precios sin aviso');
});
await test('La curva diaria termina donde termina la operación; la caída máxima se mide sobre ella', () => { for (const m of W.members.slice(0, 25)) { const o = { key: m.key, date: '2024-01-10', to: '2025-06-10', asOf: '2026-12-24' }, c = V.curve(IX, o); if (!c.list.length) continue; const t = V.trade(IX, { ...o, exit: false }); near(c.list.at(-1).value / 1e4 - 1, t.ret, 3e-5); const r = V.risk(c.list); assert.ok(r.drop <= 0 && r.drop >= -1); } near(V.risk([100, 120, 60, 90].map((value, i) => ({ date: '2025-01-0' + (i + 1), value }))).drop, -.5); });
await test('CETES: renovación cada 28 días y retención, a mano', () => { const st = { px: {}, events: {}, macro: { cetes28: { '2025-01-02': 10, '2025-01-30': 8 } } }, v = V.cetes(X.index(st), '2025-01-02', '2025-02-27'); near(v, (1 + .10 * 28 / 360) * (1 + .08 * 28 / 360) - 1 - .0068 * 56 / 365, 1e-9); });
await test('Portafolio: sin ideas es igual a CETES; lo que no cupo se cuenta; nunca usa dinero que no tiene', () => {
  const o = { start: '2022-02-01', asOf: '2026-06-30' }; near(V.fund(IX, [], o).ret, V.benchFund(IX, 'cetes', o).ret, 1e-9); const l = Re.ideas(LAB).filter(i => i.group === 'control' && i.strategy === 'compuesta'), f = V.fund(IX, l, o); assert.equal(f.entered + f.skipped, l.length); assert.ok(f.skipped > 0 && f.list.every(x => x.value > 0));
  const one = V.fund(IX, [{ key: INDEX, date: '2022-02-01' }], { ...o, slots: 1, horizon: 9999 }), b = V.benchFund(IX, 'sp', { ...o, start: '2022-02-02' }); near(one.ret, b.ret, .002);
});
await test('Idea de tasa: solo cuenta la diferencia contra donde estaba', () => { const lab = Re.create('2025-01-01'), e = Re.addIdea(lab, '2025-01-02', { name: 'Mover ahorro', kind: 'tasa', amt: 50000, fromRate: 2, toRate: 7, days: 365 }); assert.deepEqual(e.errs, []); const o = V.outcome(IX, e.entry, { asOf: '2026-02-01' }); near(o.extra, 2500, .01); assert.equal(o.vs.sp, null); });
await test('Los plazos y las comisiones cambian el resultado en el sentido correcto', () => { const m = W.members[1], o = { key: m.key, date: '2024-01-10', to: '2025-01-10', asOf: '2026-12-24' }; assert.ok(V.trade(IX, { ...o, costs: { ...COSTOS, fee: .02 } }).ret < V.trade(IX, o).ret); });
await test('Sensibilidad: reporta cuántas ideas cambian al mover cada regla', () => { const s = Ra.sensitivity(at(DAY[1])); assert.equal(s.rows.length, 6); assert.ok(s.rows.every(r => r.less.n >= 0 && r.more.changed >= 0)); });
await test('Sin red, sin guardar nada y sin tocar tus límites', () => { for (const f of fs.readdirSync('js/lab')) { const t = fs.readFileSync('js/lab/' + f, 'utf8'); assert.ok(!/\bfetch\(|XMLHttp|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB/.test(t), f); if (f === 'avanzado-ui.js') { assert.equal(t.match(/\bG\.approve\(/g).length, 1); assert.match(t, /const s = C\.emptyState\(\)/); assert.ok(!/app\.js|sync\.js|vault\.js|G\.suspend|wealth\.limits/.test(t), 'solo aprueba límites de su persona inventada'); continue; } assert.ok(!/\bG\.(approve|suspend)|setCfg\((?!s, '(isr|udi|minGain|payFull)')|wealth\.limits/.test(t), f); } assert.ok(!fs.readFileSync('sw.js', 'utf8').includes('lab/') && !fs.readFileSync('js/app.js', 'utf8').includes('lab/')); });
console.log(`\n${passed} pruebas pasaron`);
