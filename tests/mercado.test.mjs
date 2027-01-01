// N3: datos de mercado. Proveedores simulados, precios y operaciones inventados. No usa red.
import assert from 'node:assert/strict';
import * as I from '../js/mercado/instrumentos.js';
import * as P from '../js/mercado/proveedores.js';
import * as Q from '../js/mercado/consultas.js';
import * as R from '../js/mercado/rendimiento.js';
import { simulator } from '../js/mercado/simulado.js';
let passed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const mk = x => { const r = I.instrument(x); assert.deepEqual(r.errs, []); return r.ins; };
const VUS = mk({ symbol: 'voo', market: 'US', kind: 'etf' }), VMX = mk({ symbol: 'VOO', market: 'SIC', kind: 'etf' }), NUS = mk({ symbol: 'NVDA', market: 'US' }), NMX = mk({ symbol: 'NVDA', market: 'SIC' }), ALL = [VUS, VMX, NUS, NMX];
const NOW = Date.parse('2026-12-22T03:00:00Z'); // lunes 21, 22:00 en Nueva York
const exact = p => near(p.asset + p.fx + p.basis + p.divs - p.tax - p.fees, p.net, 0.05);

I.MARKETS.US.ready = 20 * 60 + 15; // Los relojes de estas pruebas suponen un cierre disponible a las 20:15. La hora real se comprueba aparte.
await test('El mismo nombre en dos mercados son dos instrumentos con su moneda', () => {
  assert.equal(new Set(ALL.map(i => i.key)).size, 4); assert.equal(VUS.cur, 'USD'); assert.equal(VMX.cur, 'MXN'); assert.equal(VMX.under.key, VUS.key);
  assert.ok(I.instrument({ symbol: 'VOO', market: 'SIC', cur: 'USD' }).errs.length); assert.ok(I.instrument({ symbol: 'VOO' }).errs.length); assert.ok(I.instrument({ symbol: 'a/../b', market: 'US' }).errs.length);
});
await test('Último cierre: espera la hora del proveedor y salta el fin de semana', () => {
  assert.equal(I.lastClose('US', NOW), '2026-12-21'); assert.equal(I.lastClose('US', Date.parse('2026-12-22T00:30:00Z')), '2026-12-18'); assert.equal(I.lastClose('BMV', Date.parse('2026-12-20T20:00:00Z')), '2026-12-18');
});
await test('Todos los proveedores cumplen el contrato y ninguno lleva claves', () => { for (const p of Object.values(P.PROVIDERS)) assert.deepEqual(P.checkProvider(p), []); assert.ok(P.checkProvider({ id: 'x' }).length > 3); assert.ok(P.eodhd.experimental); });
await test('Consultas agrupadas: 40 emisoras de EE. UU. cuestan una sola consulta', async () => {
  const names = Array.from({ length: 40 }, (_, i) => 'T' + i), sim = simulator({ base: Object.fromEntries(names.map(n => [n, 100])), from: '2026-12-01' }), st = Q.emptyStore();
  const r = await Q.run(st, { instruments: names.map(symbol => mk({ symbol, market: 'US' })) }, NOW, sim); assert.equal(r.calls, 1); assert.equal(Object.keys(st.px.massive).length, 40); assert.ok(!sim.log[0].path.includes('T1'));
  assert.equal((await Q.run(st, { instruments: names.map(symbol => mk({ symbol, market: 'US' })) }, NOW + 6e4, sim)).calls, 0);
});
await test('VOO y NVIDIA en ambos mercados: un día completo con cuatro consultas y Banxico en una', async () => {
  const sim = simulator({ from: '2026-12-01' }), st = Q.emptyStore(), r = await Q.run(st, { instruments: ALL, macro: ['fix', 'cetes28', 'inflacion', 'udi'] }, NOW, sim);
  assert.deepEqual(r.done.map(d => d.prov).sort(), ['banxico', 'eodhd', 'eodhd', 'massive']); assert.equal(Q.quote(st, VUS, '2026-12-21').price, sim.px.VOO['2026-12-21']); assert.equal(Q.quote(st, VMX, '2026-12-21').price, sim.mx('VOO', '2026-12-21')); assert.equal(Q.quote(st, VMX, '2026-12-21').quality, 'aproximado');
});
await test('Solo salen claves de emisoras y fechas', async () => {
  const sim = simulator({ from: '2026-01-01' }); await Q.run(Q.emptyStore(), { instruments: [{ ...VUS, qty: 987654, cost: 13579 }, { ...VMX, qty: 987654 }], macro: ['fix'], history: 90, events: true }, NOW, sim);
  assert.ok(sim.log.length > 4); assert.ok(!JSON.stringify(sim.log).match(/987654|13579/));
  for (const c of Q.plan(Q.emptyStore(), { instruments: [{ ...VUS, qty: 987654 }], history: 90, events: true }, NOW).calls) assert.ok(!JSON.stringify(c).includes('987654'));
});
await test('Feriado en EE. UU. y no en México: retrocede solo donde cerró', async () => {
  const sim = simulator({ from: '2026-12-01', closed: { US: ['2026-12-21'], MX: [] } }), st = Q.emptyStore(); await Q.run(st, { instruments: [VUS, VMX], macro: ['fix'] }, NOW, sim);
  assert.equal(Q.quote(st, VUS, '2026-12-21').date, '2026-12-18'); assert.equal(Q.quote(st, VMX, '2026-12-21').date, '2026-12-21'); assert.equal((await Q.run(st, { instruments: [VUS, VMX], macro: ['fix'] }, NOW + 6e4, sim)).calls, 0);
});
await test('Límites gratuitos: nunca más de 5 por minuto ni 20 al día; lo demás se difiere y se alterna', async () => {
  const names = Array.from({ length: 30 }, (_, i) => 'M' + i), sim = simulator({ base: Object.fromEntries(names.map(n => [n, 50])), from: '2026-12-01' }), st = Q.emptyStore(), ins = names.map(symbol => mk({ symbol, market: 'BMV' }));
  const a = await Q.run(st, { instruments: ins }, NOW, sim); assert.equal(sim.log.length, 20); assert.equal(a.deferred.length, 10);
  const b = await Q.run(st, { instruments: ins }, NOW + 864e5, sim); assert.equal(b.calls, 20); assert.ok(a.deferred.every(d => st.px.eodhd[d.keys[0]])); // los atrasados pasan primero
  const s2 = simulator({ base: Object.fromEntries(names.map(n => [n, 50])), from: '2026-01-01' }), t2 = Q.emptyStore(); await Q.run(t2, { instruments: names.map(symbol => mk({ symbol, market: 'US' })), history: 90 }, NOW, s2); assert.equal(s2.log.length, 5); await Q.run(t2, { instruments: names.map(symbol => mk({ symbol, market: 'US' })), history: 90 }, NOW + 61e3, s2); assert.equal(s2.log.length, 10);
});
await test('Si Massive falla usa el respaldo, sin mezclar series ni filtrar el error', async () => {
  const sim = simulator({ from: '2026-12-01', fail: { massive: 'caido' } }), st = Q.emptyStore(), r = await Q.run(st, { instruments: [VUS] }, NOW, sim);
  assert.equal(Q.quote(st, VUS, '2026-12-21').prov, 'eodhd'); assert.ok(!JSON.stringify([r, st]).includes('SECRETO')); assert.ok(!st.px.massive);
  const s2 = simulator({ from: '2026-12-01', fail: { massive: 'formato', eodhd: 'caido' } }), t2 = Q.emptyStore(), r2 = await Q.run(t2, { instruments: [VUS] }, NOW, s2); assert.equal(r2.failed.length, 2); assert.equal(Q.quote(t2, VUS, '2026-12-21'), null);
});
await test('Sin internet: conserva el último dato con su antigüedad', async () => {
  const st = Q.emptyStore(); await Q.run(st, { instruments: [VUS] }, NOW, simulator({ from: '2026-12-01' })); await Q.run(st, { instruments: [VUS] }, NOW + 3 * 864e5, simulator({ fail: { massive: 'caido', eodhd: 'caido' } }));
  const q = Q.quote(st, VUS, '2026-12-24'); assert.equal(q.date, '2026-12-21'); assert.equal(q.age, 3);
});
await test('Sustituir un proveedor: se cambia la ruta y nada más', async () => {
  const otro = { id: 'otro', label: 'Otro', markets: ['US'], ops: ['day'], perMinute: null, perDay: null, historyDays: 30, groups: true, quality: 'cierre', cost: () => 1, path: c => '/x/' + c.date, parse: (c, raw) => ({ px: c.want.map(w => ({ key: w.key, date: c.date, close: raw[w.symbol] })) }) };
  assert.deepEqual(P.checkProvider(otro), []); const providers = { ...P.PROVIDERS, otro }, routes = { ...P.ROUTES, US: ['otro'] }, st = Q.emptyStore();
  await Q.run(st, { instruments: [VUS] }, NOW, { transport: async () => ({ VOO: 700 }), providers, routes }); assert.equal(Q.quote(st, VUS, '2026-12-21', { providers, routes }).price, 700);
});
await test('SIC sin precio local: lo estima y lo dice; si no cuadra, avisa', async () => {
  const sim = simulator({ from: '2026-12-01', gone: ['VOO'] }), st = Q.emptyStore(); await Q.run(st, { instruments: [VMX], macro: ['fix'] }, NOW, sim); let q = Q.quote(st, VMX, '2026-12-21');
  assert.equal(q.quality, 'estimado'); near(q.price, sim.px.VOO['2026-12-21'] * sim.fix['2026-12-21']);
  st.px.eodhd = { [VMX.key]: { '2026-12-21': q.price * 1.2 } }; q = Q.quote(st, VMX, '2026-12-21'); assert.ok(q.doubt);
});
await test('Banxico: "N/E" no es cero y solo se piden los últimos días', async () => {
  const sim = simulator({ from: '2026-10-01' }), st = Q.emptyStore(); await Q.run(st, { macro: ['fix', 'cetes28'] }, NOW, sim); assert.ok(Object.values(st.macro.fix).every(v => v > 0)); assert.ok(!st.macro.fix['2026-12-20']);
  await Q.run(st, { macro: ['fix'] }, NOW + 864e5, sim); assert.ok(sim.log.at(-1).path.endsWith('/2026-12-11/2026-12-22'));
});
await test('Eventos: historia una vez por emisora, después novedades en dos consultas para todas', async () => {
  const sp = { NVDA: [{ date: '2026-06-10', from: 1, to: 10 }] }, dv = { VOO: [{ ex: '2026-09-25', pay: '2026-09-30', amount: 1.7 }] }, sim = simulator({ from: '2026-01-01', splits: sp, divs: dv }), st = Q.emptyStore(), n = { instruments: [VUS, NUS], events: true };
  await Q.run(st, n, NOW, sim); await Q.run(st, n, NOW + 61e3, sim); assert.equal(st.events[NUS.key].splits.length, 1); assert.equal(st.events[VUS.key].dividends[0].amount, 1.7);
  assert.ok(sim.log.every(l => l.op !== 'events' || /VOO|NVDA/.test(l.path))); assert.ok(st.events[NUS.key].to);
  const k = sim.log.length; await Q.run(st, n, NOW + 864e5, sim); const ev = sim.log.slice(k).filter(l => l.op === 'events'); assert.equal(ev.length, 2); assert.ok(ev.every(l => !/VOO|NVDA/.test(l.path))); assert.equal(st.events[NUS.key].splits.length, 1);
});
// ---------- Cálculos ----------
await test('Historia corta: mide lo que hay y no anualiza', async () => {
  const sim = simulator({ from: '2026-09-01' }), st = Q.emptyStore(); await Q.run(st, { instruments: [VUS], history: 1000 }, NOW, sim); const m = R.measure(R.adjust(st.px.massive[VUS.key]), 365);
  assert.ok(m.ok && !m.full && m.days < 120); assert.equal(m.annual, null); assert.ok(m.limits.some(l => /solo hay/.test(l)));
  assert.equal(R.measure([{ date: '2026-12-21', value: 1 }], 30).ok, false); const y = R.measure(Array.from({ length: 731 }, (_, i) => ({ date: I.shift('2024-12-21', i), value: 100 * 1.21 ** (i / 730) })), 730); near(y.annual, 0.1, 0.001);
});
const SP = [{ date: '2024-06-10', from: 1, to: 10 }];
await test('Split 10 a 1: 5 títulos pasan a 50 y el valor no cambia', () => {
  const p = R.position(NUS, [{ type: 'compra', date: '2024-01-10', qty: 5, price: 1000, fx: 17 }], { splits: SP, price: 100, asOf: '2024-06-11', fix: { '2024-06-11': 17 } }); assert.equal(p.qty, 50); near(p.value, 85000); near(p.net, 0); exact(p);
  assert.equal(R.measure([{ date: '2024-06-07', value: 1000 }, { date: '2024-06-10', value: 100 }], 30).ok, false); near(R.measure(R.adjust({ '2024-06-07': 1000, '2024-06-10': 110 }, SP), 30).change, 0.1, 1e-9);
});
await test('Trading EE. UU.: activo, dólar, dividendos, impuestos y comisiones por separado', () => {
  // 10 títulos a 500 USD con dólar a 17; hoy 550 y 18.70
  const p = R.position(VUS, [{ type: 'compra', date: '2026-01-05', qty: 10, price: 500, fee: 12.5, fx: 17 }, { type: 'dividendo', date: '2026-03-30', gross: 17, tax: 1.7, fx: 18 }], { price: 550, asOf: '2026-12-21', fix: { '2026-12-21': 18.7 } });
  near(p.asset, 8500); near(p.fx, 9350); near(p.divs, 306); near(p.tax, 30.6); near(p.fees, 212.5); near(p.net, 17912.9); exact(p); assert.equal(p.annual, null);
});
await test('Mismo VOO en el SIC: la separación da lo mismo aunque el precio esté en pesos', () => {
  const fix = { '2026-01-05': 17, '2026-12-21': 18.7 }, under = { '2026-01-05': 500, '2026-12-21': 550 }, t = [{ type: 'compra', date: '2026-01-05', qty: 10, price: 8500 }];
  const p = R.position(VMX, t, { price: 10285, asOf: '2026-12-21', fix, under }); near(p.asset, 8500); near(p.fx, 9350); near(p.basis, 0); exact(p);
  const q = R.position(VMX, t, { price: 10300, asOf: '2026-12-21', fix, under }); near(q.basis, 150); exact(q);
  const n = R.position(VMX, t, { price: 10285, asOf: '2026-12-21', fix: {}, under }); assert.equal(n.separable, false); near(n.asset, 17850); assert.ok(n.limits.some(l => /va dentro/.test(l)));
});
await test('El activo sube y el dólar baja: se ve que son dos cosas', () => { const p = R.position(VUS, [{ type: 'compra', date: '2026-01-05', qty: 10, price: 500, fx: 20 }], { price: 550, asOf: '2026-12-21', fix: { '2026-12-21': 17 } }); assert.ok(p.asset > 0 && p.fx < 0 && p.net < 0); exact(p); });
await test('Al azar: las partes siempre suman el neto, en EE. UU. y en el SIC', () => {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 400; n++) {
    const ins = [NUS, NMX, mk({ symbol: 'LOCAL', market: 'BMV' })][n % 3], fix = {}, under = {}, tr = []; let d = '2024-01-02', u = 900, f = 17, h = 0; const sp = rnd() < 0.5 ? [{ date: '2024-06-10', from: 1, to: 10 }] : [];
    let cash = 0, last = 0; // cálculo aparte: solo dinero que entra y sale
    for (let k = 0; k < 10; k++) { const nd = I.shift(d, 20 + Math.floor(rnd() * 40)); if (sp.some(x => x.date > d && x.date <= nd)) { h *= 10; u /= 10; } d = nd; u *= 0.9 + rnd() * 0.2; f *= 0.95 + rnd() * 0.1; fix[d] = f; under[d] = u; const mx = ins.market === 'US' ? 1 : f * (0.99 + rnd() * 0.02), price = u * mx, r = ins.market === 'US' ? f : 1, fee = rnd() * 20; last = price * r;
      if (k === 9) break; const a = rnd();
      if (a < 0.5 || h < 0.01) { const q = 1 + rnd() * 9; h += q; tr.push({ type: 'compra', date: d, qty: q, price, fee, fx: r }); cash -= (q * price + fee) * r; } else if (a < 0.8) { const q = h * rnd(); h -= q; tr.push({ type: 'venta', date: d, qty: q, price, fee, fx: r }); cash += (q * price - fee) * r; } else { const g = rnd() * 50; tr.push({ type: 'dividendo', date: d, gross: g, tax: g * 0.1, fx: r }); cash += g * 0.9 * r; } }
    const p = R.position(ins, tr, { splits: sp, price: ins.market === 'US' ? last / f : last, asOf: d, fix, under }); assert.ok(p.ok, p.why); near(p.net, cash + h * last, 0.02); exact(p); near(p.qty, h, 1e-6); if (n % 3 === 2) assert.equal(p.fx, 0);
  }
});
await test('No calcula con datos imposibles o faltantes', () => {
  const o = { price: 10, asOf: '2026-12-21', fix: {} }, b = { type: 'compra', date: '2026-01-05', qty: 1, price: 10 }; assert.match(R.position(VUS, [b], o).why, /tipo de cambio/); assert.match(R.position(mk({ symbol: 'L', market: 'BMV' }), [b, { type: 'venta', date: '2026-02-01', qty: 2, price: 10 }], o).why, /más títulos/); assert.match(R.position(mk({ symbol: 'L', market: 'BMV' }), [b], { ...o, price: null }).why, /precio actual/);
});
await test('Inflación y CETES del mismo período; sin datos no inventa', () => {
  near(R.real(0.1, '2026-01-05', '2026-12-21', { '2026-01-01': 100, '2026-12-01': 104 }).value, 0.0577, 1e-4); assert.equal(R.real(0.1, '2026-01-05', '2026-12-21', {}), null);
  const rates = {}; for (let d = '2026-01-01'; d <= '2026-12-31'; d = I.shift(d, 7)) rates[d] = 7; near(R.cetes(rates, '2026-01-05', '2026-12-07').value, (1 + 0.07 * 28 / 360) ** 12 - 1, 1e-9); assert.equal(R.cetes({}, '2026-01-05', '2026-12-07'), null);
  near(R.xirr([['2025-01-01', -100], ['2026-01-01', 110]]), 0.1, 1e-6);
});
console.log(`\n${passed} pruebas pasaron`);
