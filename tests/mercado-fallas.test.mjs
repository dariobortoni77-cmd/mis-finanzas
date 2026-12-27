// N3 ante proveedores imperfectos: retrasos, feriados, huecos, páginas, duplicados y correcciones. Todo inventado, sin red.
import assert from 'node:assert/strict';
import * as I from '../js/mercado/instrumentos.js';
import * as P from '../js/mercado/proveedores.js';
import * as Q from '../js/mercado/consultas.js';
import * as R from '../js/mercado/rendimiento.js';
import { simulator } from '../js/mercado/simulado.js';
let passed = 0; const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n   ', e.message.split('\n')[0]); process.exitCode = 1; } };
const mk = (symbol, market = 'US', kind = 'accion') => I.instrument({ symbol, market, kind }).ins, H = 36e5, D = 24 * H;
const V = mk('VOO'), N = mk('NVDA'), VM = mk('VOO', 'SIC'), T0 = Date.parse('2026-12-09T02:00:00Z'); // martes 8, 21:00 en Nueva York
// Envuelve al simulador para programar fallas: f(c, respuesta, ahora) → respuesta
const wrap = (sim, f) => { const w = { now: 0, log: [] }; w.transport = async (c, path) => { w.log.push({ ...c, path, now: w.now }); return f(c, await sim.transport(c, path), w.now); }; return w; };
const go = async (st, needs, t, w, o = {}) => { w.now = t; return Q.run(st, needs, t, { ...w, ...o }); };
const have = (st, i, prov = 'massive') => Object.keys(st.px[prov]?.[i.key] || {}).sort();
const empty = { status: 'OK', results: [] };

await test('1. Cierre aún no publicado: no es feriado; se vuelve a pedir y se obtiene', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.op === 'day' && c.date === '2026-12-08' && t < T0 + 3 * H ? empty : r)), st = Q.emptyStore();
  await go(st, { instruments: [V] }, T0, w); assert.deepEqual(have(st, V), ['2026-12-07']); assert.ok(!(st.closed.US || []).length, 'marcó feriados: ' + st.closed.US);
  const n = w.log.length; await go(st, { instruments: [V] }, T0 + 6e4, w); assert.equal(w.log.length, n, 'no insiste de inmediato');
  for (let h = 1; h <= 8; h++) await go(st, { instruments: [V] }, T0 + h * H, w); assert.ok(have(st, V).includes('2026-12-08')); assert.ok(w.log.length - n <= 5);
});
await test('1b. Proveedor vacío un rato para todas las fechas: no arruina los días anteriores', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (t < T0 + 5 * H ? empty : r)), st = Q.emptyStore(); await go(st, { instruments: [V] }, T0, w); for (let h = 1; h < 30; h++) await go(st, { instruments: [V] }, T0 + h * H, w);
  assert.ok(!(st.closed.US || []).length, String(st.closed.US)); assert.ok(have(st, V).includes('2026-12-08'));
});
await test('1c. Feriado conocido: se acepta a la primera. Cierre extraordinario: se confirma cuando ya hay un día posterior', async () => {
  const sim = simulator({ from: '2026-11-02', closed: { US: ['2026-11-26', '2026-12-08'], MX: [] } }), w = wrap(sim, (c, r) => r), st = Q.emptyStore(), t = Date.parse('2026-11-27T02:00:00Z');
  await go(st, { instruments: [V] }, t, w); assert.deepEqual(st.closed.US, ['2026-11-26']); assert.deepEqual(have(st, V), ['2026-11-25']);
  const s2 = Q.emptyStore(); await go(s2, { instruments: [V] }, T0, w); assert.ok(!(s2.closed.US || []).length); await go(s2, { instruments: [V] }, T0 + D, w); for (let h = 2; h < 90; h += 2) await go(s2, { instruments: [V] }, T0 + D + h * H, w); assert.deepEqual(s2.closed.US, ['2026-12-08']);
});
await test('2. EODHD publica tarde: el hueco se rellena con la siguiente consulta', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.prov === 'eodhd' ? r.filter(x => !(x.date === '2026-12-08' && t < T0 + 12 * H)) : r)), st = Q.emptyStore(); for (let d = 0; d < 3; d++) await go(st, { instruments: [VM] }, T0 + d * D, w);
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) assert.ok(have(st, VM, 'eodhd').includes(d), 'falta ' + d);
});
await test('2b. Una emisora que faltó en el día completo se vuelve a buscar, con tope', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.op === 'day' && c.date === '2026-12-09' && t < T0 + D + 5 * H ? { ...r, results: r.results.filter(x => x.T !== 'NVDA') } : r)), st = Q.emptyStore(); await go(st, { instruments: [V, N] }, T0, w); for (let h = 0; h < 60; h += 4) await go(st, { instruments: [V, N] }, T0 + D + h * H, w); assert.ok(have(st, N).includes('2026-12-09'));
  const w2 = wrap(simulator({ from: '2026-11-02', base: { VOO: 500 } }), (c, r) => (c.prov === 'eodhd' ? [] : r)), s2 = Q.emptyStore(); for (let h = 0; h < 20; h++) await go(s2, { instruments: [V, mk('NOEXISTE')] }, T0 + h * H, w2); assert.ok(w2.log.length <= 4, 'gastó ' + w2.log.length);
});
await test('2c. Días sin abrir la app: se recuperan los cierres intermedios', async () => { const w = wrap(simulator({ from: '2026-11-02' }), (c, r) => r), st = Q.emptyStore(); await go(st, { instruments: [V] }, T0, w); await go(st, { instruments: [V] }, T0 + 6 * D, w); await go(st, { instruments: [V] }, T0 + 6 * D + 61e3, w); assert.deepEqual(have(st, V), ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14']); });
const pages = (rows, size, c, extra = {}) => { const i = Number(c.cursor || 0); return { status: 'OK', results: rows.slice(i, i + size), ...(i + size < rows.length ? { next_url: `https://api.ejemplo.com/v3/reference/${c.what}?cursor=${i + size}&apiKey=SECRETO` } : {}), ...extra }; };
const divs = Array.from({ length: 25 }, (_, i) => ({ id: 'd' + i, ticker: 'VOO', ex_dividend_date: I.shift('2020-12-21', i * 91), pay_date: null, cash_amount: 1 + i / 100, currency: 'USD' }));
await test('3. Paginación: junta todas las páginas, respeta el límite por minuto y nunca guarda la clave', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.op === 'events' ? (c.what === 'dividends' ? pages(divs, 3, c) : empty) : r)), st = Q.emptyStore(), needs = { instruments: [V], events: true }; await go(st, needs, T0, w); assert.ok(w.log.length <= 5); assert.equal(st.events[V.key]?.dividends, undefined, 'incompleto no se presenta como completo');
  for (let m = 1; m <= 4; m++) await go(st, needs, T0 + m * 61e3, w); assert.equal(st.events[V.key].dividends.length, 25); assert.equal(w.log.filter(l => l.what === 'dividends').length, 9, 'no repite páginas'); assert.ok(!JSON.stringify([st, w.log]).includes('SECRETO'));
});
await test('3b. Una página que se apunta a sí misma no produce un ciclo', async () => { const w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.op === 'events' ? { status: 'OK', results: [], next_url: 'https://x.com/v3?cursor=7' } : r)), st = Q.emptyStore(); for (let m = 0; m < 5; m++) await go(st, { instruments: [V], events: true }, T0 + m * 61e3, w); assert.ok(w.log.length < 14, String(w.log.length)); });
await test('4. Dividendo corregido: sustituye al anterior, no se suman los dos, y queda constancia', async () => {
  const row = a => ({ id: 'z', ticker: 'VOO', ex_dividend_date: '2026-12-07', pay_date: '2026-12-10', cash_amount: a, currency: 'USD' }), w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.op === 'events' ? (c.what === 'dividends' ? { status: 'OK', results: [row(t < T0 + D ? 1.7 : 1.9)] } : empty) : r)), st = Q.emptyStore(), needs = { instruments: [V], events: true };
  await go(st, needs, T0, w); await go(st, needs, T0 + D, w); assert.deepEqual(st.events[V.key].dividends.map(d => d.amount), [1.9]); assert.ok(st.changes.some(c => c.was === 1.7 && c.now === 1.9));
});
await test('4b. Dos dividendos distintos el mismo día sí son dos; el mismo repetido es uno', async () => {
  const x = (id, a, t) => ({ id, ticker: 'VOO', ex_dividend_date: '2026-12-07', pay_date: '2026-12-10', cash_amount: a, currency: 'USD', dividend_type: t }), w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.op === 'events' ? (c.what === 'dividends' ? { status: 'OK', results: [x('a', 1.7, 'CD'), x('b', 1.7, 'SC'), x('a', 1.7, 'CD')] } : empty) : r)), st = Q.emptyStore(); await go(st, { instruments: [V], events: true }, T0, w); assert.equal(st.events[V.key].dividends.length, 2);
});
await test('4c. Respuesta vacía de eventos no borra lo que ya se sabía', async () => { let blank = false; const w = wrap(simulator({ from: '2026-11-02', splits: { NVDA: [{ date: '2026-12-07', from: 1, to: 10 }] } }), (c, r) => (blank && c.op === 'events' ? empty : r)), st = Q.emptyStore(), needs = { instruments: [N], events: true }; await go(st, needs, T0, w); blank = true; await go(st, needs, T0 + D, w); assert.equal(st.events[N.key].splits.length, 1); });
await test('4d. El mismo split listado dos veces no se aplica dos veces', async () => { const s = id => ({ id, ticker: 'NVDA', execution_date: '2026-12-07', split_from: 1, split_to: 10 }), w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.op === 'events' ? (c.what === 'splits' ? { status: 'OK', results: [s('a'), s('b')] } : empty) : r)), st = Q.emptyStore(); await go(st, { instruments: [N], events: true }, T0, w); assert.equal(st.events[N.key].splits.length, 1); });
await test('5. Un split anunciado para el futuro no cambia los precios de hoy', () => assert.deepEqual(R.adjust({ '2026-12-07': 100, '2026-12-08': 102 }, [{ date: '2026-12-20', from: 1, to: 10 }]).map(x => x.value), [100, 102]));
await test('6. Una emisora que siempre falla no bloquea a las demás', async () => {
  const names = ['MALA', 'M1', 'M2', 'M3'], sim = simulator({ from: '2026-11-02', base: Object.fromEntries(names.map(n => [n, 50])) }); for (const status of [404, undefined]) { const w = wrap(sim, (c, r) => { if ((c.want?.[0]?.symbol || c.symbol) === 'MALA') throw Object.assign(new Error('x'), status ? { status } : {}); return r; }), st = Q.emptyStore(); for (let d = 0; d < 3; d++) for (let h = 0; h < 3; h++) await go(st, { instruments: names.map(n => mk(n, 'BMV')) }, T0 + d * D + h * H, w); for (const n of names.slice(1)) assert.ok(have(st, mk(n, 'BMV'), 'eodhd').length >= 2, `${n} sin datos (estado ${status})`); }
});
await test('7. Respuesta de otro día: no se guarda con la fecha pedida', async () => { const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.op === 'day' && c.prov === 'massive' && c.date === '2026-12-08' ? { status: 'OK', results: [{ T: 'VOO', c: 1, t: Date.parse('2026-12-07T21:00:00Z') }] } : r)), st = Q.emptyStore(); await go(st, { instruments: [V] }, T0, w); assert.ok(!have(st, V).includes('2026-12-08')); });
await test('7b. Fechas fuera de lo pedido se descartan', async () => { const w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.prov === 'eodhd' ? [...r, { date: '2027-05-05', close: 9 }] : r)), st = Q.emptyStore(); await go(st, { instruments: [VM] }, T0, w); assert.ok(have(st, VM, 'eodhd').every(d => d <= '2026-12-08')); });
await test('8. FIX publicado tarde: se reintenta el mismo día; en feriado mexicano no gasta', async () => {
  const w = wrap(simulator({ from: '2026-11-02' }), (c, r, t) => (c.prov === 'banxico' && t < T0 + 2 * H ? { bmx: { series: r.bmx.series.map(s => ({ ...s, datos: s.datos.filter(d => d.fecha !== '08/12/2026') })) } } : r)), st = Q.emptyStore(); await go(st, { macro: ['fix'] }, T0, w); assert.ok(!st.macro.fix['2026-12-08']); for (let h = 1; h < 6; h++) await go(st, { macro: ['fix'] }, T0 + h * H, w); assert.ok(st.macro.fix['2026-12-08']); assert.ok(w.log.length <= 4);
});
await test('9. Dividendo en otra moneda conserva su moneda; precio corregido queda registrado', async () => {
  let k = 1; const w = wrap(simulator({ from: '2026-11-02' }), (c, r) => (c.op === 'events' && c.what === 'dividends' ? { status: 'OK', results: [{ id: 'e', ticker: 'VOO', ex_dividend_date: '2026-12-01', cash_amount: 2, currency: 'EUR' }] } : c.prov === 'eodhd' ? r.map(x => ({ ...x, close: x.date === '2026-12-07' ? x.close * k : x.close })) : r)), st = Q.emptyStore(); await go(st, { instruments: [V, VM], events: true }, T0, w); assert.equal(st.events[V.key].dividends[0].cur, 'EUR'); k = 1.1; await go(st, { instruments: [VM] }, T0 + D, w); assert.ok(st.changes.some(c => c.what === 'precio' && c.date === '2026-12-07'));
});
await test('10. Calendario de feriados: coincide con fechas conocidas de Nueva York', () => { const y = ['2025-01-01', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25', '2026-04-03', '2026-07-03', '2024-03-29']; for (const d of y) assert.ok(I.holiday('US', d), d); let n = 0; for (let d = '2025-01-01'; d < '2026-01-01'; d = I.shift(d, 1)) n += I.holiday('US', d) ? 1 : 0; assert.equal(n, 10); assert.ok(!I.holiday('US', '2021-12-31') && I.holiday('BMV', '2026-09-16') && I.holiday('SIC', '2026-04-02')); });
await test('11. Un año con fallas al azar termina con los mismos datos que un año sin fallas', async () => {
  const hol = []; for (let d = '2026-01-01'; d <= '2026-12-31'; d = I.shift(d, 1)) if (I.holiday('US', d)) hol.push(d); for (const seed of [9, 77, 1234, 50021, 999331]) { let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, sim = simulator({ from: '2026-01-05', closed: { US: hol, MX: [] }, splits: { NVDA: [{ date: '2026-06-10', from: 1, to: 10 }] }, divs: { VOO: [{ ex: '2026-03-20', pay: null, amount: 1.6 }, { ex: '2026-09-25', pay: null, amount: 1.7 }] } });
  const w = wrap(sim, (c, r) => { const x = rnd(); if (x < .12) throw new Error('red'); if (x < .24 && c.op === 'day') return c.prov === 'eodhd' ? [] : empty; if (x < .27) return { error: 1 }; return r; }), st = Q.emptyStore(), needs = { instruments: [V, N, VM], macro: ['fix'], events: true, history: 30 }; for (let t = Date.parse('2026-02-03T02:00:00Z'); t < Date.parse('2026-12-20T00:00:00Z'); t += 8 * H) await go(st, needs, t, w);
  const wantUS = Object.keys(sim.px.VOO).filter(d => d >= '2026-02-03' && d <= '2026-12-17'); for (const i of [V, N]) { const miss = wantUS.filter(d => st.px.massive[i.key][d] !== sim.px[i.symbol][d]); assert.deepEqual(miss, [], `${i.symbol} ${seed}: ${miss} cerrados ${st.closed.US} ${JSON.stringify(Object.entries(st.wait).filter(([k]) => miss.some(d => k.includes(d))))}`); } const mx = []; for (let d = '2026-02-10'; d <= '2026-12-15'; d = I.shift(d, 1)) if (sim.mx('VOO', d) && !I.holiday('SIC', d) && st.px.eodhd[VM.key][d] !== sim.mx('VOO', d)) mx.push(d); assert.deepEqual(mx, []); assert.deepEqual(st.events[N.key].splits.length, 1); assert.equal(st.events[V.key].dividends.length, 2); assert.ok((st.closed.US || []).every(d => hol.includes(d)), 'feriados inventados'); const size = JSON.stringify(st.wait || {}).length; assert.ok(size < 8000, 'crece sin control: ' + size); }
});
console.log(`\n${passed} pruebas pasaron`);
