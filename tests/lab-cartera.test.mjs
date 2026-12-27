// Seguimiento simulado de inversiones que ya se tienen: razones, causas de un movimiento, deterioro, concentración y postura. Todo ficticio.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world, INDEX, rng } from '../js/lab/mundo.js';
import { index, shift, view } from '../js/lab/datos.js';
import * as K from '../js/lab/cartera.js';
import * as G from '../js/lab/vigilancia.js';
import * as Re from '../js/lab/registro.js';
import { scan } from '../js/lab/radar.js';
let passed = 0; const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const copy = x => JSON.parse(JSON.stringify(x)), W = world({ n: 60, seed: 515, from: '2022-01-03', to: '2025-06-30', crash: null }), IX = index(W), D = W.dates, buy = '2023-09-15', now = '2025-06-20', alive = W.members.filter(m => !W.events[m.key].gone && m.sector !== 'Financiero');
const V0 = view(IX, buy), ok = alive.filter(m => K.propose(V0, m.key).length >= 4), M = ok.find(m => K.propose(V0, m.key).some(c => c.k === 'margen')), hold = (m, o = {}) => ({ key: m.key, name: m.name, sector: m.sector, since: buy, value: 10000, thesis: K.thesis(buy, 'Me gusta su negocio', K.propose(V0, m.key).map(c => ({ ...c, ok: true }))), ...o });
const spoil = (w, key, from, f) => { for (const x of w.facts[key]) if (x.filed > from) f(x); return w; }, R = K.reports(view(IX, now), M.key, 3);

await test('Las razones se proponen con números de ese día, y solo cuentan las que confirmas', () => {
  const p = K.propose(V0, M.key); assert.ok(p.every(c => c.ok === false && Number.isFinite(c.limit) && c.why)); assert.equal(K.thesis(buy, 'x', p).conds.length, 0); assert.equal(K.check(IX, M.key, K.thesis(buy, 'x', p), now).status, 'sin_razones');
  const later = copy(W); for (const x of later.facts[M.key]) if (x.filed > buy) x.val *= 7; assert.deepEqual(K.propose(view(index(later), buy), M.key), p, 'no usa el futuro');
});
await test('Un reporte malo pone la razón en duda; dos seguidos la rompen', () => {
  const lose = x => { if (x.c === 'ebit') x.val = -Math.abs(x.val); }, th = hold(M).thesis, one = spoil(copy(W), M.key, R[1], lose), two = spoil(copy(W), M.key, R[2], x => { if (x.c === 'ebit') x.val = -Math.abs(x.val) * 5; });
  const a = K.check(index(one), M.key, { ...th, conds: th.conds.filter(c => c.k === 'margen') }, now), b = K.check(index(two), M.key, { ...th, conds: th.conds.filter(c => c.k === 'margen') }, now); assert.ok(['en_duda', 'se_cumple'].includes(a.status), a.status); assert.equal(b.status, 'rota');
  const blind = copy(W); blind.facts[M.key] = blind.facts[M.key].filter(x => x.c !== 'ebit'); assert.equal(K.check(index(blind), M.key, { ...th, conds: th.conds.filter(c => c.k === 'margen') }, now).status, 'sin_dato', 'un dato faltante no rompe una razón');
});
// Precio sin ruido propio para meter una causa a la vez
const d1 = D[700], d0 = D[695], flat = copy(W); { const r = rng(3), p = flat.px.massive[M.key], q = flat.px.massive[INDEX]; let a = 100, b = 100; for (const d of D) { const m = r.g() * .008; b *= 1 + m; a *= 1 + m + r.g() * .004; q[d] = b; p[d] = a; } flat.events[M.key] = { splits: [], dividends: [] }; flat.facts[M.key] = flat.facts[M.key].filter(x => x.filed <= d0 || x.filed > d1); flat.docs[M.key] = (flat.docs[M.key] || []).filter(x => x.filed <= d0); }
const ex = (w, o = {}) => K.explain(index(w), { key: M.key, since: d0, date: d1, ...o }), from = (w, d, k) => { for (const x of D) if (x >= d) w.px.massive[M.key][x] *= k; return w; };
await test('Una caída sin nada en los datos queda SIN EXPLICAR: no se inventa la causa', () => { const r = ex(from(copy(flat), d1, .8)); assert.ok(r.unusual && r.causes === 0); assert.match(r.rows.at(-1).t, /no hay nada en los datos/); assert.ok(!r.rows.some(x => x.level === 'comprobado')); });
await test('Un reporte del mismo día es causa POSIBLE, nunca comprobada', () => { const w = from(copy(flat), d1, .8); w.facts[M.key].push({ ...w.facts[M.key].at(-1), start: '2024-07-01', end: '2024-09-30', c: 'revenue', val: 1e9, filed: d1, form: '10-Q' }); const r = ex(w), c = r.rows.find(x => /resultados/.test(x.t)); assert.equal(c.level, 'posible'); assert.equal(c.src.filed, d1); assert.match(r.rows.at(-1).t, /no está comprobado/); });
await test('Una noticia sin fuente o fuera de fechas no cuenta', () => { const w = from(copy(flat), d1, .8), n = (x) => ex(w, { notes: [{ t: 'Perdió un cliente', date: d1, source: 'Boletín', ...x }] }).causes; assert.equal(n({}), 1); assert.equal(n({ source: null }), 0); assert.equal(n({ date: shift(d0, -3) }), 0); assert.equal(n({ date: shift(d1, 2) }), 0); });
await test('Dividendo y split son aritmética comprobada; el mercado es una estimación', () => {
  const w = from(copy(flat), d1, .95); w.events[M.key].dividends = [{ ex: d1, amount: w.px.massive[M.key][d0] * .05, cur: 'USD' }]; let r = ex(w); assert.ok(Math.abs(r.rows.find(x => /dividendo/.test(x.t)).part + .05) < 1e-9); assert.ok(!r.unusual);
  const s = from(copy(flat), d1, .25); s.events[M.key].splits = [{ date: d1, from: 1, to: 4 }]; r = ex(s); assert.ok(Math.abs(r.total) < .1 && !r.unusual, String(r.total));
  const all = from(copy(flat), d1, .9); for (const d of D) if (d >= d1) all.px.massive[INDEX][d] *= .9; r = ex(all); const m = r.rows.find(x => /mercado/.test(x.t)); assert.equal(m.level, 'estimado'); assert.ok(m.part < -.07 && !r.unusual);
});
await test('Las partes suman el movimiento total', () => { for (const m of alive.slice(0, 25)) { const r = K.explain(IX, { key: m.key, since: D[600], date: D[640], peers: alive.filter(x => x.sector === m.sector).map(x => x.key) }); assert.ok(Math.abs(r.rows.reduce((t, x) => t + (x.part || 0), 0) - r.total) < 1e-9, m.key); } });

await test('Deterioro: exige tres reportes seguidos a peor', () => {
  const w = copy(W); const r = K.reports(view(IX, now), M.key, 4).reverse(); assert.equal(r.length, 4); const f = w.facts[M.key]; for (const x of f) if (x.c === 'ebit') { const n = r.filter(d => x.filed >= d).length; if (n > 1) x.val *= [1, 1, .6, .2, -.4][n]; } const a = K.decay(index(w), M.key, now); assert.ok(a.enough && a.rows.some(x => x.k === 'margen'), JSON.stringify(a));
  const few = copy(W); few.facts[M.key] = few.facts[M.key].filter(x => x.filed >= r[1]); assert.equal(K.decay(index(few), M.key, now).enough, false, 'sin historia no opina');
});
const P = (ix, h, o = {}) => K.posture(ix, h, now, { held: [h], ...o });
await test('Postura: mantener es lo normal, y una caída sola no pide vender', () => {
  const w = copy(W); for (const d of D) if (d >= D[D.length - 12]) w.px.massive[M.key][d] *= .7; const ix = index(w), h = hold(M), mv = K.explain(ix, { key: M.key, since: D[D.length - 15], date: now }), p = P(ix, h, { move: mv }), q = P(IX, h); assert.ok(mv.unusual); assert.equal(p.posture, q.posture); assert.ok(!['reducir'].includes(p.posture)); assert.ok(p.simulated);
});
await test('Reducir solo por un límite que TÚ aprobaste; sin límite no se juzga', () => {
  const calm = ok.map(m => hold(m)).find(h => P(IX, h).posture === 'mantener'); assert.ok(calm); const rest = ok.filter(m => m.key !== calm.key).slice(0, 3).map(m => hold(m)), held = [{ ...calm, value: 40000 }, ...rest];
  assert.equal(K.posture(IX, held[0], now, { held }).posture, 'mantener'); const r = K.posture(IX, held[0], now, { held, limits: { company: .3 } }); assert.equal(r.posture, 'reducir'); assert.ok(r.against.some(t => /impuestos/.test(t)));
  assert.equal(K.posture(IX, held[0], now, { held, limits: { company: .7 } }).posture, 'mantener');
});
await test('Aumentar exige todo a la vez; si falta una cosa, no', () => {
  const calm = ok.map(m => hold(m)).find(h => { const p = P(IX, h); return p.posture === 'mantener' && !p.against.length; }); assert.ok(calm); const held = [calm, ...ok.filter(m => m.key !== calm.key).slice(0, 4).map(m => hold(m))], sc = { strategies: { compuesta: { hoy: [{ key: calm.key }], repeated: [] } } }, base = { held, limits: { company: .5 }, sc, amount: 5000 }, f = o => K.posture(IX, o.h || calm, now, { ...base, ...o }).posture;
  assert.equal(f({}), 'aumentar'); assert.equal(f({ limits: {} }), 'mantener'); assert.equal(f({ sc: null }), 'mantener'); assert.equal(f({ amount: 0 }), 'mantener'); assert.equal(f({ limits: { company: .25 }, amount: 20000 }), 'mantener'); assert.equal(f({ move: { unusual: true, total: .3, unexplained: .3 } }), 'mantener'); assert.equal(f({ h: { ...calm, thesis: null } }), 'mantener');
});
await test('Reconsiderar pesa más que reducir o aumentar, y dice por qué; sin datos no opina', () => {
  const w = spoil(copy(W), M.key, R[2], x => { if (x.c === 'ebit') x.val = -Math.abs(x.val) * 5; }), p = P(index(w), hold(M), { limits: { company: .1 } }); assert.equal(p.posture, 'reconsiderar'); assert.ok(p.why.some(t => /dos reportes seguidos/.test(t)));
  const g = copy(W); g.events[M.key].gone = { date: D[D.length - 20], why: 'compra' }; assert.equal(P(index(g), hold(M)).posture, 'reconsiderar'); const n = copy(W); n.facts[M.key] = []; assert.equal(P(index(n), hold(M)).posture, 'sin_datos');
});
await test('Riesgos: cuenta lo que hay dentro de los ETFs y nota caídas juntas de un sector', () => {
  const funds = { FONDO: { asOf: now, complete: true, holdings: [{ issuer: M.key.split(':')[0], name: M.name, sector: M.sector, w: .4 }, { issuer: 'OTRA', name: 'Otra', sector: 'Salud', w: .6 }] } }, held = [hold(M), { key: 'FONDO:US:USD', issuer: 'FONDO', name: 'Fondo', value: 10000, fund: true, since: buy }];
  const r = K.risks(IX, held, funds, now, { limits: { company: .6 } }); assert.ok(r.rows.some(x => x.k === 'concentracion' && x.level === 'limite'), JSON.stringify(r.rows)); assert.equal(K.risks(IX, held, funds, now).rows[0].level, 'nota');
  const two = [{ key: 'a', sector: 'Salud', name: 'A', value: 1 }, { key: 'b', sector: 'Salud', name: 'B', value: 1 }], mv = two.map(h => ({ key: h.key, unusual: true, unexplained: -.2 })); assert.ok(K.risks(IX, two, {}, now, { moves: mv }).rows.some(x => x.k === 'emergente'));
});

await test('Lo que tienes se vigila aunque el radar no lo elija; lo caro sigue en la lista con precio recalculado', () => {
  const days_ = D.slice(420, 560), lab = Re.create(days_[0]), st = G.start(days_[0], [{ key: M.key, name: M.name, since: buy }]); let wait = 0, weeks = 0; for (const d of days_.slice(1)) { const o = G.runDay(IX, lab, st, d); assert.ok(st.follow.some(f => f.key === M.key && f.held)); if (o.week) { weeks++; const l = K && G.waiting(view(IX, d), st.follow); for (const x of l) { assert.ok(x.need > 0 && x.first <= d); if (x.price != null) assert.ok(x.gap >= 0 && x.gap < 1); } if (l.some(x => x.first < d)) wait++; } } assert.ok(weeks > 20 && wait > 0, `${wait} de ${weeks}`);
});
await test('Descubrir: marca lo que ya tienes o traen tus ETFs sin cambiar el orden del radar', () => { const sc = scan(view(IX, now)), items = sc.strategies.compuesta.vigilar, a = K.discover(items, [hold(M)], {}); assert.deepEqual(a.map(x => x.key), items.map(x => x.key)); assert.equal(K.discover([{ key: M.key, sector: M.sector }], [hold(M)], {})[0].outside, false); });
await test('No ve el futuro y no cambia nada de lo que recibe', () => {
  const held = ok.slice(0, 5).map(m => hold(m)), at = '2024-12-20', w = copy(W); for (const p of Object.values(w.px.massive)) for (const d in p) if (d > at) p[d] *= 5; for (const l of Object.values(w.facts)) for (const x of l) if (x.filed > at) x.val *= -3; const before = JSON.stringify(held), o = { limits: { company: .3 }, since: '2024-12-01' }; assert.deepEqual(K.reviewHeld(index(w), held, at, o), K.reviewHeld(IX, held, at, o)); assert.equal(JSON.stringify(held), before);
});
await test('Solo simulación: nada habla de comprar o vender como orden, ni sale a la red', () => {
  const held = ok.slice(0, 8).map(m => hold(m)), r = K.reviewHeld(IX, held, now, { limits: { company: .1 }, since: '2025-05-20' }), t = JSON.stringify(r); assert.ok(!/\b(compra|vende|debes|garantiz|seguro que)\b/i.test(t), t.match(/.{30}\b(compra|vende|debes|garantiz)\b.{20}/i)?.[0]); const src = fs.readFileSync('js/lab/cartera.js', 'utf8'); assert.ok(!/fetch\(|XMLHttp|localStorage|indexedDB/.test(src));
  const lab = Re.create(now); assert.equal(K.logPostures(Re.record, lab, r).errs.length, 0); assert.ok(Re.verify(lab).ok);
});
console.log(`${passed} pruebas pasaron`);
