// Laboratorio: evaluación, aprendizaje y radar de dinero. Todo es ficticio y sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world } from '../js/lab/mundo.js';
import * as X from '../js/lab/datos.js';
import { scan } from '../js/lab/radar.js';
import { STRATEGIES } from '../js/lab/reglas.js';
import * as Re from '../js/lab/registro.js';
import * as V from '../js/lab/virtual.js';
import * as E from '../js/lab/evaluacion.js';
import { moneyRadar } from '../js/lab/dinero.js';
import { persona } from '../js/lab/persona.js';
import { read } from '../js/lab/lectura.js';
import { qualitative } from '../js/lab/ficha.js';
import * as C from '../js/core.js';
let passed = 0; const test = (n, f) => { try { f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 1e-3) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`), copy = x => JSON.parse(JSON.stringify(x));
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
test('El orden usa períodos que no se enciman y todas las empresas calificadas', () => { const o = E.judgeOrder(LAB, IX, NOW); assert.ok(o.list.length >= 10); o.list.forEach((x, i, l) => i && assert.ok(X.days(l[i - 1].date, x.date) >= 91)); assert.ok(o.list.every(x => x.n >= 30)); });
test('Calibración: sin ventaja no inventa una, y con ventaja grande la encuentra', () => {
  const S = { compuesta: STRATEGIES.compuesta }, go = (seed, edge) => { const { ix, lab } = run(world({ n: 90, seed, edge, from: '2020-01-06', crash: null, docs: false, trouble: false }), '2021-06-28', '2026-11-28', 3, { strategies: S, sample: 0 }); return E.judgeOrder(lab, ix, NOW).verdict; };
const none = [1000, 1001, 1002, 1003, 1004, 1005].map(s => go(s, 0)); assert.ok(none.filter(v => v === 'aporta' || v === 'resta').length <= 1, none.join()); assert.deepEqual([7000, 7001, 7002].map(s => go(s, .3)), Array(3).fill('aporta')); assert.equal(go(7003, -.3), 'resta'); // el 5% de error acordado permite alguna falsa alarma; la medición grande está en tools/lab-orden.mjs
});
test('Aciertos, errores y oportunidades perdidas: los tres casos suman el total', () => { const o = E.outcomes(RS, NOW, 365, .02); for (const k of ['radar', 'aceptadas', 'noTomadas', 'descartes', 'azar']) assert.equal(o[k].gano + o[k].empate + o[k].perdio, o[k].n); assert.ok(o.missed.every(r => r.o.vs.sp > .02) && o.errors.every(r => r.o.vs.sp < -.02)); assert.ok(o.missed.every((r, i, l) => !i || l[i - 1].o.vs.sp >= r.o.vs.sp)); });
test('Evaluar no cambia el registro, y aprender solo produce observaciones', () => { const b = JSON.stringify(LAB), l = E.lessons(LAB, IX, NOW, RS); E.judge(LAB, IX, NOW); E.outcomes(RS, NOW, 365, .02); assert.equal(JSON.stringify(LAB), b); assert.ok(l.length && l.every(x => !('change' in x) && !('apply' in x) && typeof x.enough === 'boolean')); });
test('Cambiar una regla exige hipótesis, tiempo, evidencia y autorización; las ideas viejas conservan su versión', () => {
  const lab = Re.create('2022-01-28'); assert.ok(Re.propose(lab, '2022-02-01', { change: { minScore: 80 }, hypothesis: '' }).errs.length); assert.ok(Re.propose(lab, '2022-02-01', { change: { inventada: 1 }, hypothesis: 'x' }).errs.length);
  const p = Re.propose(lab, '2022-02-01', { change: { minScore: 80 }, hypothesis: 'Menos ideas, mejores' }).entry; assert.equal(Re.adopt(lab, '2022-06-01', p.id, { authorized: true, verdict: 'aporta' }).errs.length, 1); assert.equal(Re.adopt(lab, '2026-06-01', p.id, { authorized: true, verdict: 'no_se_sabe' }).errs.length, 1); assert.equal(Re.adopt(lab, '2026-06-01', p.id, { verdict: 'aporta' }).errs.length, 1); assert.equal(Re.rulesNow(lab).minScore, 70);
  assert.deepEqual(Re.adopt(lab, '2026-06-01', p.id, { authorized: true, verdict: 'aporta' }).errs, []); assert.equal(Re.rulesNow(lab).minScore, 80); assert.equal(Re.protocol(lab).rules.minScore, 70); assert.ok(Re.verify(lab).ok);
});
test('Costo de oportunidad: ideas contra S&P 500, CETES y donde estaba, en las mismas fechas', () => { const r = RS.find(r => E.measured(r) && r.i.kind === 'accion'), o = V.outcome(IX, r.i, { asOf: NOW, originRate: 3 }); near(o.vs.sp, o.ret - o.bench.sp, 1e-9); near(o.vs.cetes, o.ret - o.bench.cetes, 1e-9); near(o.bench.origen, 1.03 ** (X.days(o.start, X.shift(r.i.date, 365)) / 365) - 1, 1e-9); });
test('Tamaño: el registro completo pesa menos de 500 KB por año', () => { const kb = JSON.stringify(LAB).length / 1024 / 4.9; console.log('   ', Math.round(kb), 'KB por año'); assert.ok(kb < 500); for (const i of Re.ideas(LAB)) if (i.sheetOf) assert.ok(Re.sheetOf(LAB, i)); });
test('Lectura simulada: todas sus citas pasan la comprobación', () => { const v = X.view(IX, NOW); let n = 0; for (const m of W.members) { const q = qualitative(v, m.key, read(v, m.key)); assert.equal(q.rejected.length, 0); n += q.ok.length; } assert.ok(n > 100); });

// ---------- Tu dinero ----------
const P = persona(), today = C.todayStr();
test('Radar de dinero: solo lee; no cambia ni un centavo ni un límite', () => { const b = JSON.stringify(P); moneyRadar(P); assert.equal(JSON.stringify(P), b); });
test('No cuenta dos veces los mismos pesos', () => { const r = moneyRadar(P), all = [...r.hoy, ...r.vigilar, ...r.descartada]; assert.equal(new Set(all.map(x => x.id)).size, all.length); assert.equal(all.filter(x => x.title.includes('Cuenta Promo')).length, 1); assert.ok(all.filter(x => x.amt).reduce((t, x) => t + x.amt, 0) <= Object.values(C.balances(P)).filter(x => x > 0).reduce((t, x) => t + x, 0)); });
test('Encuentra dinero improductivo, tasa por vencer, plazo y comisiones; explica lo descartado', () => { const r = moneyRadar(P), a = r.hoy.map(x => x.area); for (const k of ['ocioso', 'vence', 'comision']) assert.ok(a.includes(k), k); assert.ok(r.vigilar.some(x => x.id.startsWith('plazo:'))); assert.ok(r.descartada.length && [...r.vigilar, ...r.descartada].every(x => x.change)); });
test('No repite: lo visto se calla 90 días, y regresa si vence pronto o cambia mucho', () => {
  const r = moneyRadar(P), seen = r.hoy.map(x => ({ id: x.id, status: x.status, yearly: x.yearly, date: today })); assert.equal(moneyRadar(P, { seen }).hoy.length, 0); assert.ok(moneyRadar(P, { seen }).nothing); assert.equal(moneyRadar(P, { seen: seen.map(x => ({ ...x, date: C.addDays(today, -91) })) }).hoy.length, r.hoy.length); assert.ok(moneyRadar(P, { seen: seen.map(x => ({ ...x, yearly: x.yearly && x.yearly * 3 })) }).hoy.length > 0);
  const q = copy(P); q.accounts.find(a => a.id === 'p').promoEnd = C.addDays(today, 5); assert.ok(moneyRadar(q, { seen }).hoy.some(x => x.area === 'vence'));
});
test('Plazos: 30 días o menos es para hoy; después, para vigilar; vencido no aparece', () => { const at = n => { const q = copy(P); q.accounts.find(a => a.id === 'z').maturity = C.addDays(today, n); const r = moneyRadar(q), f = g => r[g].some(x => x.id.startsWith('plazo:')); return f('hoy') ? 'hoy' : f('vigilar') ? 'vigilar' : null; }; assert.deepEqual([at(0), at(30), at(31), at(-1)], ['hoy', 'hoy', 'vigilar', null]); });
test('Sin datos o con datos raros no truena ni inventa', () => { const e = moneyRadar(C.emptyState()); assert.equal(e.hoy.length, 0); const q = copy(P); for (const a of q.accounts) { delete a.rate; delete a.promoEnd; delete a.rateAfter; delete a.maturity; } const t = JSON.stringify(moneyRadar(q)); assert.ok(!/NaN|undefined|Infinity/.test(t)); const z = copy(P); z.products = []; z.cards = []; assert.ok(!/NaN|undefined/.test(JSON.stringify(moneyRadar(z)))); });

test('La pantalla no puede conectarse, no guarda nada y está fuera de la app', () => { const h = fs.readFileSync('laboratorio.html', 'utf8'); assert.match(h, /connect-src 'none'/); assert.match(h, /default-src 'none'/); assert.ok(!fs.readFileSync('index.html', 'utf8').includes('laboratorio')); for (const f of ['sw.js', 'js/app.js']) assert.ok(!/laboratorio|lab\.css/.test(fs.readFileSync(f, 'utf8'))); });
console.log(`\n${passed} pruebas pasaron`);
