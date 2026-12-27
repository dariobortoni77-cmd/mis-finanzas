// Vigilancia diaria, investigación, revisión semanal y evaluación por separado. Todo ficticio y sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world, INDEX, rng } from '../js/lab/mundo.js';
import { index, shift, days, view } from '../js/lab/datos.js';
import * as G from '../js/lab/vigilancia.js';
import * as Re from '../js/lab/registro.js';
import { read } from '../js/lab/lectura.js';
let passed = 0; const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const copy = x => JSON.parse(JSON.stringify(x)), W = world({ n: 48, seed: 4242, from: '2023-01-02', to: '2025-06-30', crash: null }), D = W.dates, calm = W.members.find(m => !W.events[m.key].gone && !W.events[m.key].splits.length && W.events[m.key].dividends.length > 8), K = calm.key, d1 = D[500], d0 = D[499], f = [{ key: K, name: calm.name }];
// Mundo sin acontecimientos esos días, para meter uno a la vez
const base = copy(W); base.events[K].dividends = base.events[K].dividends.map(x => ({ ...x, amount: 1 })); { const p = base.px.massive[K]; let z = 100; const R = rng(5); for (const d of D) { z *= 1 + R.g() * .01; p[d] = z; } }
const near = base.events[K].dividends.some(x => x.ex >= shift(d1, -8) && x.ex <= shift(d1, 8)), go = (w, o = {}) => G.watch(index(w), { since: d0, date: d1, follow: f, ...o }), kinds = r => r.events.map(e => e.kind);
await test('Un día normal no avisa nada', () => { const r = go(base); assert.deepEqual(kinds(r).filter(k => !['reporte', 'dividendo'].includes(k)), []); assert.equal(r.checked, 1); });
await test('Un salto propio avisa y pide investigar; si se movió todo el mercado, avisa del mercado y no de cada empresa', () => {
  const w = copy(base); for (const d of D) if (d >= d1) w.px.massive[K][d] *= .85; const e = go(w).events.find(e => e.kind === 'precio'); assert.ok(e && e.deep && e.level === 'importante' && /−1\d/.test(e.t), JSON.stringify(e));
  const all = copy(base); for (const d of D) if (d >= d1) { all.px.massive[K][d] *= .9; all.px.massive[INDEX][d] *= .9; } const k = kinds(go(all)); assert.ok(k.includes('mercado') && !k.includes('precio'), k.join());
});
await test('Un split no parece una caída', () => { const w = copy(base); for (const d of D) if (d >= d1) w.px.massive[K][d] /= 4; w.events[K].splits = [{ date: d1, from: 1, to: 4 }]; const k = kinds(go(w)); assert.ok(k.includes('split') && !k.includes('precio')); assert.ok(kinds(go((x => (x.events[K].splits = [], x))(copy(w)))).includes('precio')); });
await test('Reporte nuevo, corrección a la baja, reporte atrasado, dividendo recortado u omitido, y salida de la bolsa', () => {
  const w = copy(base), F = w.facts[K], last = F.filter(x => x.filed <= d0).at(-1).end; F.push({ c: 'revenue', start: shift(last, 1), end: shift(last, 91), val: 1e9, filed: d1, form: '10-Q' }); let e = go(w).events.find(e => e.kind === 'reporte'); assert.ok(e.deep && e.src.filed === d1);
  const c = copy(base), y = c.facts[K].filter(x => x.c === 'net' && x.filed < d0 && x.start?.endsWith('01-01') && x.end.endsWith('12-31')).at(-1); c.facts[K].push({ ...y, val: y.val * .6, filed: d1, form: '10-K/A' }); assert.ok(kinds(go(c)).includes('correccion'));
  const cut = copy(base); cut.events[K].dividends = [...cut.events[K].dividends.filter(x => x.ex < shift(d1, -40)), { symbol: 'x', ex: d1, amount: .5, cur: 'USD' }]; assert.ok(kinds(go(cut)).includes('dividendo'));
  const om = copy(base); om.events[K].dividends = om.events[K].dividends.filter(x => x.ex < shift(d1, -100)); let hit = 0; for (let i = 400; i < 640; i++) hit += kinds(G.watch(index(om), { since: D[i - 1], date: D[i], follow: f })).includes('sin_dividendo') ? 1 : 0; assert.equal(hit, 1, 'avisa una sola vez');
  const g = copy(base); g.events[K].gone = { date: d1, why: 'quiebra', value: 0 }; assert.deepEqual(kinds(go(g)), ['salida']);
  const lat = copy(base); lat.facts[K] = lat.facts[K].filter(x => x.filed < '2024-06-01'); hit = 0; const ix = index(lat); for (let i = 370; i < 640; i++) hit += kinds(G.watch(ix, { since: D[i - 1], date: D[i], follow: f })).includes('atraso') ? 1 : 0; assert.equal(hit, 1);
});
await test('El precio cruza la condición pendiente: avisa una vez, sin decir "compra"', () => { const w = copy(base); let n = 0; const p0 = w.px.massive[K][D[460]], ix = index(w), need = Math.min(...D.slice(461, 520).map(d => w.px.massive[K][d])) * 1.001; for (let i = 461; i < 520; i++) for (const e of G.watch(ix, { since: D[i - 1], date: D[i], follow: [{ ...f[0], need, since: D[460] }] }).events) if (e.kind === 'umbral') { n++; assert.ok(!/compra|vende|US\$/i.test(e.t)); } assert.ok(p0 > need && n >= 1 && n <= 3, String(n)); });
await test('Si falla la fuente hay un aviso, no uno por empresa', () => { const w = copy(W), fl = W.members.filter(m => !W.events[m.key].gone).slice(0, 10).map(m => ({ key: m.key, name: m.name })); for (const x of fl) for (const d of D) if (d > shift(d1, -9)) delete w.px.massive[x.key][d]; const r = G.watch(index(w), { since: d0, date: d1, follow: fl }); assert.ok(r.incomplete); assert.equal(r.events.filter(e => ['fuente', 'sin_precio'].includes(e.kind)).length, 1); });
await test('No abrir varios días no pierde avisos ni los repite', () => {
  const w = copy(W), fl = W.members.slice(0, 20).map(m => ({ key: m.key, name: m.name })), ix = index(w), one = [], ids = r => r.events.filter(e => ['reporte', 'split', 'salida', 'correccion'].includes(e.kind)).map(e => e.id); for (let i = 401; i <= 460; i++) one.push(...ids(G.watch(ix, { since: D[i - 1], date: D[i], follow: fl }))); assert.equal(new Set(one).size, one.length);
  const five = []; for (let i = 405; i <= 460; i += 5) five.push(...ids(G.watch(ix, { since: D[i - 5], date: D[i], follow: fl }))); assert.deepEqual([...five].sort(), [...one].sort()); assert.ok(one.length > 5);
});
await test('Con puro azar casi no hay falsas alarmas de precio', () => { let n = 0, tot = 0; const w = world({ n: 60, seed: 9091, from: '2023-01-02', to: '2025-01-31', trouble: false, crash: null, docs: false }), ix = index(w), fl = w.members.map(m => ({ key: m.key, name: m.name })); for (let i = 200; i < w.dates.length; i++) { const r = G.watch(ix, { since: w.dates[i - 1], date: w.dates[i], follow: fl }); n += r.events.filter(e => e.kind === 'precio').length; tot += fl.length; } assert.ok(n / tot < 3e-4, `${n} de ${tot}`); });
await test('No ve el futuro', () => { const w = copy(W); for (const p of Object.values(w.px.massive)) for (const d in p) if (d > d1) p[d] *= 9; for (const l of Object.values(w.facts)) for (const x of l) if (x.filed > d1) x.val *= -2; for (const e of Object.values(w.events)) { e.dividends = e.dividends.filter(x => x.ex <= d1); e.splits.push({ date: shift(d1, 1), from: 1, to: 3 }); } const fl = W.members.map(m => ({ key: m.key, name: m.name })), o = { since: D[480], date: d1, follow: fl }; assert.deepEqual(G.watch(index(w), o), G.watch(index(W), o)); });

const run = (w, days_, o = {}) => { const ix = index(w), lab = Re.create(days_[0]), st = G.start(days_[0]), out = []; for (const d of days_.slice(1)) out.push(G.runDay(ix, lab, st, d, { evidence: read, ...o })); return { lab, st, out }; }, span = D.slice(260, 420), A = run(W, span);
await test('Ritmos: vigila cada sesión, revisa una vez por semana y evalúa una vez por trimestre', () => {
  assert.equal(A.out.filter(o => o.day).length, span.length - 1); const wk = A.out.filter(o => o.week).map(o => o.date), mon = d => shift(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); assert.equal(new Set(wk.map(mon)).size, wk.length); assert.equal(wk.length, new Set(span.slice(1).map(mon)).size);
  assert.deepEqual(A.out.filter(o => o.evaluation).length, new Set(span.map(d => d.slice(0, 4) + Math.floor((+d.slice(5, 7) - 1) / 3))).size - 1); const again = G.runDay(index(W), A.lab, A.st, span.at(-1)); assert.equal(again.day, null); assert.equal(again.week, null); assert.ok(Re.verify(A.lab).ok);
});
await test('Solo investiga con motivo, máximo tres al día, y nada se pierde en la fila', () => {
  const asked = new Set(), done = new Set(); for (const o of A.out) { assert.ok(o.research.length <= 3); for (const e of o.day.events) if (e.deep) asked.add(e.id); for (const x of o.research) { assert.ok(x.why.length && x.why.every(w => w.deep)); for (const w of x.why) done.add(w.id); assert.ok(G.BALANCE[x.balance]); } } for (const q of A.st.queue) for (const w of q.why) done.add(w.id); assert.ok(asked.size > 3); assert.deepEqual([...asked].filter(i => !done.has(i) && !W.events[i.split('|')[0]].gone), []);
});
await test('La vigilancia no depende del desempeño: sin evaluaciones da exactamente lo mismo', () => {
  const src = fs.readFileSync(new URL('../js/lab/vigilancia.js', import.meta.url), 'utf8'), w = src.slice(src.indexOf('export function watch'), src.indexOf('// ---------- Ritmos')); assert.ok(!/\bE\.|judge/.test(w));
  const ix = index(W), lab = Re.create(span[0]), st = G.start(span[0]), out = []; for (const d of span.slice(1)) { st.lastEval = d; out.push(G.runDay(ix, lab, st, d, { evidence: read })); } assert.deepEqual(out.map(o => [o.day, o.research, o.week?.scan]), A.out.map(o => [o.day, o.research, o.week?.scan])); assert.equal(out.filter(o => o.evaluation).length, 0);
});
await test('Modo experimental: no se activa sin datos reales, prueba y permiso; y no muestra precios de compra', () => {
  const lab = Re.create('2024-01-02'); assert.equal(G.mode(lab).live, false); assert.equal(Re.activate(lab, '2024-01-03', { authorized: true, verdict: 'aporta' }).errs.length, 1); assert.equal(Re.activate(lab, '2024-01-03', { authorized: true, data: 'real', verdict: 'no_se_sabe' }).errs.length, 1); assert.equal(Re.activate(lab, '2024-01-03', { data: 'real', verdict: 'aporta' }).errs.length, 1);
  assert.deepEqual(Re.activate(lab, '2024-01-03', { authorized: true, data: 'real', verdict: 'aporta' }).errs, []); assert.ok(G.mode(lab, { data: 'real', verdict: 'aporta' }).live); assert.ok(!G.mode(lab, { data: 'real', verdict: 'resta' }).live, 'si deja de demostrarlo, vuelve a experimental');
  assert.ok(!/US\$/.test(G.plain({ price: 10, change: 'Que baje a unos US$10.00' })));
});
console.log(`\n${passed} pruebas pasaron`);
