// Laboratorio: evaluación, aprendizaje. Todo es ficticio y sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world } from '../js/lab/mundo.js';
import * as X from '../js/lab/datos.js';
import { scan } from '../js/lab/radar.js';
import { STRATEGIES } from '../js/lab/reglas.js';
import * as Re from '../js/lab/registro.js';
import * as V from '../js/lab/virtual.js';
import * as E from '../js/lab/evaluacion.js';
import { read } from '../js/lab/lectura.js';
import { qualitative } from '../js/lab/ficha.js';
import * as C2 from '../js/lab/cambios.js';
import { INDEX, rng } from '../js/lab/mundo.js';
let passed = 0; const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 1e-3) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const run = (w, from, to, step = 1, opt = {}) => { const ix = X.index(w), lab = Re.create(from, opt); for (let y = +from.slice(0, 4); y <= 2026; y++) for (let m = 1; m <= 12; m += step) { const d = `${y}-${String(m).padStart(2, '0')}-28`; if (d >= from && d <= to) Re.saveScan(lab, scan(X.view(ix, d), { past: Re.past(lab, d), ...opt })); } return { ix, lab }; };
const W = world({ n: 72, seed: 11 }), { ix: IX, lab: LAB } = run(W, '2022-01-28', '2026-11-28'), NOW = '2026-12-24', RS = E.rows(LAB, IX, NOW);

test('Estadística: coincide con las tablas publicadas de la t de Student', () => { near(E.tCrit(.05, 4), 2.776); near(E.tCrit(.05, 9), 2.262); near(E.tCrit(.01, 19), 2.861); near(E.tCrit(.05, 1), 12.706, .01); near(E.tTest([1, 2, 3, 4, 5]).t, 4.2426); near(E.tTest([1, 2, 3, 4, 5]).p, .0132); assert.equal(E.tTest([1]).p, null); });
test('Orden: arriba menos abajo, hecho a mano; empates y orden al revés', () => { near(E.spreadOf([1, 2, 3], [0, .5, .1]), .1); near(E.spreadOf([3, 2, 1], [0, .5, .1]), -.1); assert.equal(E.spreadOf([5, 5, 5], [1, 2, 3]), null); near(E.spreadOf([1, 2, 3, 4], [0, 0, .1, .2]), .175); });
test('Las cuentas cuadran: cada idea está en un solo lugar, en cualquier fecha y plazo', () => { for (const asOf of ['2022-02-10', '2023-06-30', '2025-01-15', NOW]) for (const [h] of E.HORIZONS) { const r = E.rows(LAB, IX, asOf, h), c = E.census(r, asOf, h); assert.ok(c.ok, JSON.stringify(c)); assert.equal(c.total, Re.ideas(LAB).filter(i => i.date <= asOf).length); assert.equal(c.sin_dato, 0); } });
test('Supervivencia: las empresas que quebraron cuentan, y esconderlas mejoraría el resultado', () => {
  const m = RS.filter(r => E.measured(r) && X.shift(r.i.date, 365) <= NOW && ['control', 'descartada'].includes(r.i.group)), dead = m.filter(r => r.o.status === 'sin_resolver' || r.o.status === 'salio' && r.o.ret < -.5), avg = l => l.reduce((t, r) => t + r.o.ret, 0) / l.length; assert.ok(dead.length > 0); assert.ok(avg(m.filter(r => !dead.includes(r))) > avg(m));
});
test('Una quiebra se cuenta al cumplir su plazo, no antes: las malas noticias no llegan primero', () => { const r = RS.find(r => r.o && ['salio', 'sin_resolver'].includes(r.o.status) && r.o.days < 300); assert.ok(r); const mid = X.shift(r.o.end, 5), rs = E.rows(LAB, IX, mid), c = E.census(rs, mid, 365); assert.ok(c.ok); assert.equal(E.groupBy([rs.find(x => x.i.id === r.i.id)], () => 'x', mid, 365).length, 0); });
test('La misma empresa repetida dentro del plazo cuenta una vez', () => { const s = new Map(); for (const r of RS.filter(r => !r.dup)) { const k = [r.i.strategy, r.i.group, r.i.key].join(); if (s.has(k)) assert.ok(X.days(s.get(k), r.i.date) >= 365); s.set(k, r.i.date); } });
test('No concluye antes de las fechas acordadas, aunque el resultado parezca bueno', () => { for (const a of ['2023-06-30', '2024-12-30']) { const j = E.judge(LAB, IX, a), o = E.judgeOrder(LAB, IX, a); assert.ok(['pronto', 'sin_datos'].includes(j.verdict)); assert.equal(o.verdict, 'pronto'); assert.ok(o.next.left > 0); } assert.equal(E.judgeOrder(Re.create('2026-01-28'), IX, NOW).verdict, 'sin_datos'); });
test('Entre una revisión y la siguiente el veredicto no se mueve: mirar diario no fabrica aciertos', () => { const f = a => { const o = E.judgeOrder(LAB, IX, a), j = E.judge(LAB, IX, a, { strategy: 'calidad_precio' }); return [o.verdict, o.lo, o.hi, o.at, j.verdict, j.lo, j.hi]; }; const a = f('2026-02-20'); assert.ok(a[1] != null); for (const d of ['2026-05-01', '2026-09-15', NOW]) assert.deepEqual(f(d), a); });
test('El orden usa períodos que no se enciman y todas las empresas calificadas', () => { const o = E.judgeOrder(LAB, IX, NOW); assert.ok(o.list.length >= 10); o.list.forEach((x, i, l) => i && assert.ok(X.days(l[i - 1].date, x.date) >= 89)); assert.ok(o.list.every(x => x.n >= 30)); });
test('Calibración: sin ventaja no inventa una, y con ventaja grande la encuentra', () => {
  const S = { compuesta: STRATEGIES.compuesta }, go = (seed, edge) => { const { ix, lab } = run(world({ n: 90, seed, edge, from: '2020-01-06', crash: null, docs: false, trouble: false }), '2021-06-28', '2026-11-28', 3, { strategies: S, sample: 0 }); return E.judgeOrder(lab, ix, NOW).verdict; };
const none = [1000, 1001, 1002, 1003, 1004, 1005].map(s => go(s, 0)); assert.ok(none.filter(v => v === 'aporta' || v === 'resta').length <= 1, none.join()); assert.deepEqual([7000, 7001, 7002].map(s => go(s, .3)), Array(3).fill('aporta')); assert.equal(go(7003, -.3), 'resta'); // el 5% de error acordado permite alguna falsa alarma; la medición grande está en tools/lab-orden.mjs
});
test('Aciertos, errores y oportunidades perdidas: los tres casos suman el total', () => { const o = E.outcomes(RS, NOW, 365, .02); for (const k of ['radar', 'aceptadas', 'noTomadas', 'descartes', 'azar']) assert.equal(o[k].gano + o[k].empate + o[k].perdio, o[k].n); assert.ok(o.missed.every(r => r.o.vs.sp > .02) && o.errors.every(r => r.o.vs.sp < -.02)); assert.ok(o.missed.every((r, i, l) => !i || l[i - 1].o.vs.sp >= r.o.vs.sp)); });
test('Evaluar no cambia el registro, y aprender solo produce observaciones', () => { const b = JSON.stringify(LAB), l = E.lessons(LAB, IX, NOW, RS); E.judge(LAB, IX, NOW); E.outcomes(RS, NOW, 365, .02); assert.equal(JSON.stringify(LAB), b); assert.ok(l.length && l.every(x => !('change' in x) && !('apply' in x) && typeof x.enough === 'boolean')); });
// Mundo de juguete con respuesta conocida: 40 empresas y un orden que sí (o no) anticipa quién rinde más
const toy = (edge, { beta = false, drift = .0003, seed = 5 } = {}) => {
  const R = rng(seed), D = []; for (let d = '2028-01-03'; d <= '2034-12-29'; d = X.shift(d, 1)) if (![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) D.push(d); const px = {}, st = { px: { massive: px }, events: {}, macro: { fix: Object.fromEntries(D.map(d => [d, 18])), cetes28: {}, inpc: {} }, facts: {}, docs: {}, members: [] }, mk = D.map(() => drift + R.g() * .009), K = Array.from({ length: 40 }, (_, i) => `T${i}:US:USD`);
  let p = 100; px[INDEX] = {}; D.forEach((d, i) => { p *= 1 + mk[i]; px[INDEX][d] = p; }); K.forEach((k, i) => { let q = 50; const b = beta ? 1.5 - i / 40 : 1; px[k] = {}; D.forEach((d, j) => { q *= 1 + b * mk[j] + edge * (i / 39 - .5) / 252 + R.g() * .008; px[k][d] = q; }); }); return { ix: X.index(st), K };
};
const fill = (lab, K, sc, to = '2034-06-30') => { for (let d = lab.log[0].date; d <= to; d = X.shift(d, 90)) { Re.setClock(() => d); Re.saveScan(lab, { date: d, ver: lab.log[0].ver, total: 40, eligible: 40, reasons: {}, stale: null, cetes: 8, ranks: { compuesta: Object.fromEntries(K.map((k, i) => [k, sc(i)])) }, strategies: {} }); } return lab; };
const live = (d, f) => { Re.setClock(() => d); return f(); }, END = '2034-12-20';
test('Acciones tranquilas en un mercado que baja no pasan por habilidad: se descuenta el movimiento del mercado', () => { const { ix, K } = toy(0, { beta: true, drift: -.0012 }), lab = fill(live('2029-03-01', () => Re.create('2029-03-01')), K, i => i), o = E.judgeOrder(lab, ix, END), raw = E.tTest(o.list.map(x => x.raw)); assert.ok(raw.mean > .03 && raw.p < .02, 'sin descontar parecería hábil'); assert.ok(Math.abs(o.t.mean) < .012 && o.verdict !== 'aporta', `${o.t.mean} ${o.verdict}`); const v = X.view(ix, '2031-03-03'); near(E.betaOf(v, K[0]), 1.5, .15); near(E.betaOf(v, K[39]), .525, .15); });
test('Cambiar una regla exige hipótesis, prueba propia desde hoy, evidencia calculada y autorización', () => {
  const { ix, K } = toy(.35), lab = live('2029-03-01', () => Re.create('2029-03-01')); assert.ok(Re.propose(lab, '2029-03-01', { change: { minScore: 80 }, hypothesis: '' }).errs.length); assert.ok(Re.propose(lab, '2029-03-01', { change: { inventada: 1 }, hypothesis: 'x' }).errs.length); const p = Re.propose(lab, '2029-03-01', { change: { minScore: 80 }, hypothesis: 'Menos ideas, mejores' }).entry;
  const t = fill(live('2029-03-01', () => C2.trial(lab, p.id, '2029-03-01')), K, i => i); fill(lab, K, i => (i * 17) % 40); Re.setClock(() => END); const o = { authorized: true, trial: t, ix };
  assert.ok(C2.adopt(lab, END, p.id, { authorized: true, verdict: 'aporta' }).errs.length, 'un texto no es evidencia'); assert.ok(C2.adopt(lab, '2030-06-01', p.id, o).errs.length, 'antes de tiempo'); assert.deepEqual(C2.adopt(lab, END, p.id, { ...o, authorized: false }).errs, ['Falta tu autorización.']);
  const same = fill(live('2029-03-01', () => C2.trial(lab, p.id, '2029-03-01')), K, i => (i * 17) % 40); assert.ok(C2.adopt(lab, END, p.id, { ...o, trial: same }).errs.length); Re.setClock(() => END); assert.deepEqual(C2.adopt(lab, END, p.id, o).errs, []); assert.equal(Re.protocol(lab).rules.minScore, 70); assert.ok(Re.verify(lab).ok);
  assert.ok(C2.alphaFor(3) < C2.alphaFor(1), 'cada intento extra exige más');
});
test('Un laboratorio abierto con fecha pasada no demuestra nada, y no se mezclan versiones de reglas', () => {
  const { ix, K } = toy(.35), back = Re.create('2029-03-01'); fill(back, K, i => i); assert.equal(Re.official(fill(live('2029-03-01', () => Re.create('2029-03-01')), K, i => i)), true); Re.setClock(() => END); const old = Re.create('2029-03-01'); assert.equal(Re.official(old), false); assert.ok(C2.activate(old, ix, END, { authorized: true, data: 'real' }).errs.some(e => /reconstruyó/.test(e)));
  const n = E.judgeOrder(back, ix, END).list.length; assert.ok(n > 15); const mix = { log: back.log.map((e, i) => (e.type === 'revision' && i % 2 ? { ...e, ver: 'otra' } : e)) }; assert.ok(E.judgeOrder(mix, ix, END).list.length < n); Re.setClock(() => NOW);
});
test('Si falla la fuente de todo el mercado no se cuenta como quiebra; un caso sin precio final no decide el veredicto', () => {
  const { ix, K } = toy(0), o = { key: K[0], date: '2034-10-02', to: '2035-01-20', asOf: '2035-02-10' }; assert.equal(V.trade(ix, o).status, 'sin_dato'); const st = JSON.parse(JSON.stringify(ix.st)); for (const d in st.px.massive[K[0]]) if (d > '2034-10-20') delete st.px.massive[K[0]][d]; const t = V.trade(X.index(st), { ...o, to: '2034-12-20', asOf: '2034-12-28' }); assert.equal(t.status, 'sin_resolver'); assert.ok(t.ret < -.9 && t.best > -.5);
});
test('Costo de oportunidad: ideas contra S&P 500, CETES y donde estaba, en las mismas fechas', () => { const r = RS.find(r => E.measured(r) && r.i.kind === 'accion'), o = V.outcome(IX, r.i, { asOf: NOW, originRate: 3 }); near(o.vs.sp, o.ret - o.bench.sp, 1e-9); near(o.vs.cetes, o.ret - o.bench.cetes, 1e-9); near(o.bench.origen, 1.03 ** (X.days(o.start, X.shift(r.i.date, 365)) / 365) - 1, 1e-9); });
test('Tamaño: el registro completo pesa menos de 500 KB por año', () => { const kb = JSON.stringify(LAB).length / 1024 / 4.9; console.log('   ', Math.round(kb), 'KB por año'); assert.ok(kb < 500); for (const i of Re.ideas(LAB)) if (i.sheetOf) assert.ok(Re.sheetOf(LAB, i)); });
test('Lectura simulada: todas sus citas pasan la comprobación', () => { const v = X.view(IX, NOW); let n = 0; for (const m of W.members) { const q = qualitative(v, m.key, read(v, m.key)); assert.equal(q.rejected.length, 0); n += q.ok.length; } assert.ok(n > 100); });

test('La pantalla no puede conectarse, no guarda nada y está fuera de la app', () => { const h = fs.readFileSync('laboratorio.html', 'utf8'); assert.match(h, /connect-src 'none'/); assert.match(h, /default-src 'none'/); assert.ok(!fs.readFileSync('index.html', 'utf8').includes('laboratorio')); for (const f of ['sw.js', 'js/app.js']) assert.ok(!/laboratorio|lab\.css/.test(fs.readFileSync(f, 'utf8'))); });
console.log(`\n${passed} pruebas pasaron`);
