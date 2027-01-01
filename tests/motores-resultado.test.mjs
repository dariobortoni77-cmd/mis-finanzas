// Resultado de inversiones y patrimonio: ejemplo de control, precio y dólar por separado, y miles de historias al azar contra una cuenta independiente. Datos inventados
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as Q from '../js/rendimientos.js'; import * as P from '../js/motores/precios.js'; import * as M from '../js/motores/resultado.js'; import { reloj } from './apoyo/anio.mjs';
reloj('2026-12-30'); const T = '2026-12-30', cerca = (a, b, m = '', d = .02) => assert.ok(a != null && b != null && Math.abs(a - b) <= d, `${m} ${a} ≠ ${b}`);
const mk = () => { const s = C.emptyState(); s.setupDone = true; s.created = '2026-01-01'; s.accounts.push({ id: 'd', name: 'Diario', type: 'debito', block: 'cotidiano' }, { id: 'b', name: 'Bolsa', inst: 'Casa Uno', type: 'inversion', block: 'patrimonio' }, { id: 'c', name: 'Otra bolsa', inst: 'Casa Dos', type: 'inversion', block: 'patrimonio' }, { id: 'a', name: 'Ahorro', inst: 'Casa Uno', type: 'ahorro', block: 'patrimonio' }, { id: 'n', name: 'Changarro', type: 'negocio', block: 'negocio' }); return s; };
const tx = (s, x) => C.addTx(s, { amt: 0, ...x });

// VOO +1000, NVDA −400, dólar −150, intereses +60, gastos −110
const control = (deposito = 0) => {
  const s = mk(); tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 5000, date: '2026-10-01' }); tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 3000, date: '2026-10-01' });
  tx(s, { kind: 'posicion', acc: 'b', ticker: 'VOO', qty: 10, cost: 5000, valIni: 5000, date: '2026-10-01' }); tx(s, { kind: 'posicion', acc: 'b', ticker: 'NVDA', qty: 4, cost: 4000, valIni: 4000, date: '2026-10-01' });
  tx(s, { kind: 'posicion', cur: 'USD', acc: 'b', ticker: 'USD', qty: 300, costUSD: 300, cost: 6000, valIni: 6000, valIniUSD: 300, date: '2026-10-01' });
  tx(s, { kind: 'rendimiento', acc: 'a', amt: 60, date: '2026-12-10' }); tx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 110, date: '2026-12-11' }); if (deposito) tx(s, { kind: 'ingreso', cat: 'Apoyo familiar', acc: 'd', amt: deposito, date: '2026-12-12' });
  return { s, h: P.tabla({ VOO: { px: { '2026-11-30': 600, [T]: 700 } }, NVDA: { px: { '2026-11-30': 1200, [T]: 1100 } } }, { '2026-11-30': 20, [T]: 19.5 }) };
};
test('Ejemplo de control: +450 en inversiones, +400 de patrimonio, y un depósito de 2000 no es rendimiento', () => {
  for (const dep of [0, 2000]) {
    const { s, h } = control(dep), r = M.patrimonial(s, { desde: '2026-11-30', hasta: T, h }), f = Object.fromEntries(r.filas.map(x => [x.ticker, x.resultado])); assert.equal(f.VOO, 1000); assert.equal(f.NVDA, -400); assert.equal(f.USD, -150); assert.equal(r.precio, 600); assert.equal(r.dolar, -150);
    assert.equal(r.explica.inversiones, 450); assert.equal(r.explica.intereses, 60); assert.equal(r.explica.gastos, -110); assert.equal(r.cambio, 400 + dep); assert.equal(r.resultado, 510); assert.equal(r.residuo, 0); assert.ok(r.firme);
    const i = M.periodo(s, { desde: '2026-11-30', hasta: T, h }); assert.equal(i.resultado, 510); assert.equal(i.flujoNeto, 0); const c = M.contribucion(i); cerca(c.filas.reduce((a, x) => a + x.resultado, 0), 510); cerca(c.filas.reduce((a, x) => a + x.puntos, 0), c.pct, '', 1e-9);
  }
  const { s, h } = control(); tx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'a', amt: 2000, date: '2026-12-15' }); const r = M.periodo(s, { desde: '2026-11-30', hasta: T, h }); assert.equal(r.flujos.aportes, 2000); assert.equal(r.resultado, 510); assert.equal(r.cambio, 2510);
});
test('Precio y dólar: comprar y vender en dólares a mano, tramo por tramo', () => {
  const s = mk(); tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 1e6, date: '2026-01-01' }); tx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt: 20000, usd: 1000, usdAt: 'to', date: '2026-02-01' });
  tx(s, { kind: 'compra', cur: 'USD', acc: 'b', ticker: 'VOO', qty: 10, usd: 1000, fx: 20, date: '2026-02-01' }); tx(s, { kind: 'venta', cur: 'USD', acc: 'b', ticker: 'VOO', qty: 10, usd: 1100, fx: 22, date: '2026-03-01' });
  const r = M.periodo(s, { hasta: T, h: P.tabla({}, { '2026-02-01': 20, '2026-03-01': 22, [T]: 19 }) }), v = r.filas.find(f => f.ticker === 'VOO'), u = r.filas.find(f => f.ticker === 'USD'); // 1000·2 de dólar y 100·22 de precio; después 1100·(19−22)
  assert.equal(v.dolar, 2000); assert.equal(v.precio, 2200); assert.equal(u.dolar, -3300); assert.equal(r.resultado, 900); assert.equal(r.despues, 20900); assert.equal(r.residuo, 0);
});
test('Sin precio de esas fechas no hay resultado: ni cero ni el precio de hoy', () => {
  const { s } = control(), h = P.tabla({ VOO: { px: { [T]: 700 } }, NVDA: { px: { '2026-11-30': 1200, [T]: 1100 } } }, { '2026-11-30': 20, [T]: 19.5 }), r = M.periodo(s, { desde: '2026-11-30', hasta: T, h });
  assert.equal(r.resultado, null); assert.equal(r.antes, null); assert.equal(r.cambio, null); assert.deepEqual(r.faltan, [{ ticker: 'VOO', fecha: '2026-11-30', que: 'precio' }]); assert.equal(r.parcial, -490); assert.equal(M.simple(r), null); assert.equal(M.porTiempo(s, r, { h }).pct, null); assert.equal(M.porDinero(r).pct, null);
  const q = M.periodo(s, { desde: '2026-12-29', hasta: T, tol: 60, h: P.tabla({ VOO: { px: { '2026-12-01': 700 } }, NVDA: { px: { '2026-12-01': 1100 } } }, { '2026-12-01': 20 }) }); assert.equal(q.resultado, null); assert.deepEqual(q.faltan.map(f => f.ticker).sort(), ['NVDA', 'USD', 'VOO']); assert.ok(q.faltan.every(f => f.igual === '2026-12-01'), 'el mismo precio dos veces no demuestra que no cambió');
});
test('Por tiempo y por dinero, comprobados a mano', () => {
  const s = mk(); tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 1e6, date: '2025-01-01' }); const pon = (amt, d) => tx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt, date: d }), com = (q, amt, d) => tx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: q, amt, date: d });
  pon(1000, '2025-12-30'); com(10, 1000, '2025-12-30'); pon(2000, '2026-06-30'); com(10, 2000, '2026-06-30'); // 100 → 200 (+100%) → 150 (−25%)
  const h = P.tabla({ AAA: { px: { '2025-12-30': 100, '2026-06-30': 200, [T]: 150 } } }), r = M.periodo(s, { hasta: T, h }), t = M.porTiempo(s, r, { h }), d = M.porDinero(r);
  assert.equal(r.resultado, 0); cerca(t.pct, .5, '', 1e-9); cerca(t.anual, .5, '', 1e-9); assert.ok(t.exacto); cerca(d.pct, 0, '', 1e-9); // ganó 50% la acción; tú, nada: metiste más cuando estaba cara
  assert.equal(M.tir([['2026-01-01', -100], ['2026-07-01', 230], ['2027-01-01', -132]]), null, 'dos tasas posibles: no se escoge'); cerca(M.tir([['2026-01-01', -100], ['2027-01-01', 110]]), .1, '', 1e-9);
  const corto = M.periodo(s, { desde: '2026-06-30', hasta: T, h }); assert.equal(M.porDinero(corto).anual, null); assert.equal(M.porTiempo(s, corto, { h }).anual, null); cerca(M.porTiempo(s, corto, { h }).pct, -.25, '', 1e-9);
});
test('Cobros idénticos: se señalan, no cuentan como ganancia y, si son dos de verdad, se confirman', () => {
  const { s, h } = control(), i = tx(s, { kind: 'rendimiento', acc: 'a', amt: 60, date: '2026-12-10' }), o = { desde: '2026-11-30', hasta: T, h }, antes = JSON.stringify(s); let r = M.periodo(s, o);
  assert.equal(r.intereses, 60); assert.equal(r.porAclarar, 60); assert.equal(r.resultado, 510); assert.equal(r.firme, false); assert.equal(r.residuo, 0); assert.equal(r.dudas[0].id, i.id); assert.equal(JSON.stringify(s), antes); C.updateTx(s, i.id, { otra: true }); r = M.periodo(s, o); assert.equal(r.intereses, 120); assert.ok(r.firme); assert.equal(r.porAclarar, 0);
});
test('Un dividendo en dólares repetido espera neto de retención', () => { const { s, h } = control(), d = { kind: 'dividendo', cur: 'USD', acc: 'b', ticker: 'VOO', usd: 10, feeUSD: 1, fx: 20, date: '2026-12-05' }; tx(s, d); tx(s, d); const r = M.periodo(s, { desde: '2026-11-30', hasta: T, h }); assert.equal(r.dividendos, 200); assert.equal(r.retenciones, 20); assert.equal(r.porAclarar, 180); assert.equal(r.residuo, 0); });
test('Realizada, no realizada e impuestos: registrados y estimados no se mezclan', () => {
  const s = mk(); tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 10000, date: '2026-10-01' }); tx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: 100, amt: 5000, fee: 50, date: '2026-10-02' }); tx(s, { kind: 'venta', acc: 'b', ticker: 'AAA', qty: 40, amt: 2400, fee: 20, date: '2026-12-01' }); tx(s, { kind: 'ajuste', sub: 'isr', acc: 'b', amt: -7, date: '2026-12-02' });
  const r = M.periodo(s, { hasta: T, h: P.tabla({ AAA: { px: { [T]: 55 } } }) }), f = r.filas[0]; assert.equal(f.realizada, 360); assert.equal(f.noRealizada, 270); assert.equal(r.comisiones, 70); assert.equal(r.impuestos, 7); assert.equal(r.resultado, 623); cerca(f.resultado, f.realizada + f.noRealizada);
  assert.deepEqual(M.impuestosEstimados(r), { estimado: true, ventas: null, dividendos: null, registrados: 7, falta: ['tasa por ganancia', 'tasa por dividendos'] }); assert.equal(M.impuestosEstimados(r, { ganancia: 10, dividendos: 10 }).ventas, 36);
});
test('Periodos: fines de mes cortos, trimestres y años', () => {
  assert.equal(M.rango('mes', '2026-03-31').desde, '2026-02-28'); assert.equal(M.rango('trimestre', '2026-05-31').desde, '2026-02-28'); assert.equal(M.rango('anio', '2024-02-29').desde, '2023-02-28'); assert.equal(M.rango('trimestreActual', '2026-05-03').desde, '2026-03-31'); assert.equal(M.rango('anioActual', '2026-05-03').desde, '2025-12-31'); assert.equal(M.rango('mesActual', '2026-01-10').desde, '2025-12-31'); assert.equal(M.rango('dia', '2026-03-01').desde, '2026-02-28'); assert.throws(() => M.rango('x'));
});

// ---------- Historias al azar contra una cuenta hecha aparte ----------
// El "banco" lleva títulos, dólares y pesos sin usar core.js. Al final el resultado debe ser valor − lo que entró de fuera, al centavo
let k = 77; const az = () => (k = k * 48271 % 2147483647) / 2147483647, ent = n => Math.floor(az() * n);
test('1500 historias al azar: siempre cuadra, por periodo, por cuenta, por inversión y en todo el patrimonio', () => {
  let medidos = 0;
  for (let c = 0; c < 1500; c++) {
    const s = mk(), px = { AAA: 50 + az() * 100, BBB: 20 + az() * 50, UUU: 30 + az() * 90 }, dl = { v: 17 + az() * 4 }, T1 = { AAA: { cur: 'MXN', px: {} }, BBB: { cur: 'MXN', px: {} }, UUU: { cur: 'USD', px: {} } }, D1 = {}, B = { mx: { d: 0, b: 0, c: 0, a: 0 }, us: { b: 0, c: 0 }, q: {} }, foto = {};
    let d = '2026-01-05'; const mas = (id, v) => { B.mx[id] = C.r2(B.mx[id] + v); }, tit = (id, tk, v) => { const z = id + tk; B.q[z] = +((B.q[z] || 0) + v).toFixed(6); }; let fuera = 0; // dinero externo que entra a b, c y a
    tx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 500000, date: d }); mas('d', 500000); const val = () => B.mx.b + B.mx.c + B.mx.a + (B.us.b + B.us.c) * dl.v + ['b', 'c'].reduce((t, id) => t + (B.q[id + 'AAA'] || 0) * px.AAA + (B.q[id + 'BBB'] || 0) * px.BBB + (B.q[id + 'UUU'] || 0) * px.UUU * dl.v, 0);
    for (let i = 0; i < 14; i++) {
      d = C.addDays(d, 3 + ent(20)); for (const q in px) px[q] = +(px[q] * (.9 + az() * .22)).toFixed(4); dl.v = +(dl.v * (.97 + az() * .06)).toFixed(4); for (const q in px) T1[q].px[d] = px[q]; D1[d] = dl.v; const abre = val(); // antes de operar, ya con los precios de ese día
      const id = az() < .6 ? 'b' : 'c';
      for (let j = 0; j < 1 + ent(3); j++) { const o = ent(11);
        if (o < 2) { const v = 100 * (1 + ent(300)); if (B.mx.d >= v) { tx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: id, amt: v, date: d }); mas('d', -v); mas(id, v); fuera += v; } }
        else if (o === 2) { const u = 10 * (1 + ent(300)), v = C.r2(u * dl.v); if (B.mx.d >= v) { tx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: id, amt: v, usd: u, usdAt: 'to', date: d }); mas('d', -v); B.us[id] += u; fuera += v; } }
        else if (o === 3 || o === 4) { const q = az() < .5 ? 'AAA' : 'BBB', n = 1 + ent(40), v = C.r2(n * px[q]), fe = C.r2(v * .0029); if (B.mx[id] >= v + fe) { tx(s, { kind: 'compra', acc: id, ticker: q, qty: n, amt: v, fee: fe, date: d }); mas(id, -v - fe); tit(id, q, n); } }
        else if (o === 5) { const q = az() < .5 ? 'AAA' : 'BBB', hay = B.q[id + q] || 0; if (hay > 0) { const n = az() < .3 ? hay : 1 + ent(hay), v = C.r2(n * px[q] * .999), fe = C.r2(v * .0029); tx(s, { kind: 'venta', acc: id, ticker: q, qty: n, amt: v, fee: fe, date: d, otra: true }); mas(id, v - fe); tit(id, q, -n); } }
        else if (o === 6) { const n = 1 + ent(20), u = C.r2(n * px.UUU), fe = C.r2(u * .002); if (B.us[id] >= u + fe) { tx(s, { kind: 'compra', cur: 'USD', acc: id, ticker: 'UUU', qty: n, usd: u, feeUSD: fe, date: d }); B.us[id] = +(B.us[id] - u - fe).toFixed(6); tit(id, 'UUU', n); } }
        else if (o === 7) { const hay = B.q[id + 'UUU'] || 0; if (hay > 0) { const n = 1 + ent(hay), u = C.r2(n * px.UUU), fe = C.r2(u * .002); tx(s, { kind: 'venta', cur: 'USD', acc: id, ticker: 'UUU', qty: n, usd: u, feeUSD: fe, fx: dl.v, date: d, otra: true }); B.us[id] = +(B.us[id] + u - fe).toFixed(6); tit(id, 'UUU', -n); } }
        else if (o === 8) { const u = Math.floor(B.us[id] / 2); if (u > 0) { const v = C.r2(u * dl.v * .995); if (az() < .5) { tx(s, { kind: 'cambio', dir: 'usd2mxn', acc: id, usd: u, amt: v, date: d, otra: true }); mas(id, v); } else { tx(s, { kind: 'transfer', sub: 'retiro_capital', acc: id, to: 'd', usd: u, amt: v, usdAt: 'from', date: d, otra: true }); mas('d', v); fuera -= v; } B.us[id] = +(B.us[id] - u).toFixed(6); } }
        else if (o === 9) { const v = 5 + ent(5000) / 100; tx(s, { kind: 'rendimiento', acc: id, amt: v, date: d, otra: true }); mas(id, C.r2(v)); if ((B.q[id + 'UUU'] || 0) > 0) { const u = 1 + ent(900) / 100; tx(s, { kind: 'dividendo', cur: 'USD', acc: id, ticker: 'UUU', usd: u, feeUSD: C.r2(u * .1), fx: dl.v, date: d, otra: true }); B.us[id] = +(B.us[id] + u - C.r2(u * .1)).toFixed(6); } }
        else { const v = 100 * (1 + ent(50)); if (B.mx[id] >= v) { tx(s, { kind: 'transfer', sub: az() < .5 ? 'general' : 'retiro_capital', acc: id, to: az() < .5 ? 'd' : 'a', amt: v, date: d }); const x = s.tx.at(-1); mas(id, -v); mas(x.to, v); if (x.to === 'd') fuera -= v; } tx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 10, date: d }); mas('d', -10); }
      }
      foto[d] = { a: abre, v: val(), fuera, d: B.mx.d };
    }
    const h = P.tabla(T1, D1), dias = Object.keys(foto), x = dias[ent(dias.length - 1)], y = dias.at(-1); assert.equal(C.huecos(s).length, 0);
    for (const [desde, hasta] of [[null, y], [x, y]]) {
      const r = M.periodo(s, { desde, hasta, h, tol: 0 }), a = desde ? foto[desde] : { v: 0, fuera: 0, d: 0 }, b = foto[hasta], m = `${c} ${desde}`; assert.ok(r.ok, m + JSON.stringify(r.faltan)); cerca(r.despues, b.v, m + ' valor', .1); cerca(r.flujoNeto, b.fuera - a.fuera, m + ' flujos'); cerca(r.resultado, b.v - a.v - (b.fuera - a.fuera), m + ' resultado', .1); cerca(r.residuo, 0, m + ' residuo', .05);
      cerca(r.precio + r.dolar + r.sinSeparar + r.intereses + r.dividendos - r.retenciones - r.comisiones - r.impuestos, r.resultado, m, .06); assert.equal(r.sinSeparar, 0); cerca(M.agrupa(r).reduce((t, g) => t + g.resultado, 0) + r.intereses, r.resultado, m + ' por inversión', .06); cerca(M.contribucion(r).filas.reduce((t, g) => t + g.resultado, 0), r.resultado, m + ' contribución', .06);
      const pc = M.porCuenta(s, { desde, hasta, h, tol: 0 }); cerca(pc.reduce((t, g) => t + g.r.resultado, 0), r.resultado, m + ' por cuenta', .06); for (const g of pc) cerca(g.r.residuo, 0, m + g.clave, .05); cerca(M.porCuenta(s, { desde, hasta, h, tol: 0 }, 'inst').reduce((t, g) => t + g.r.resultado, 0), r.resultado, m + ' por institución', .06);
      const p = M.patrimonial(s, { desde, hasta, h, tol: 0 }); cerca(p.cambio, b.v + b.d - a.v - a.d, m + ' patrimonio', .1); cerca(Object.values(p.explica).reduce((t, v) => t + v, 0), p.cambio, m + ' explicación', .1); cerca(p.resultado, r.resultado, m);
      // Por tiempo: eslabones entre cada día con foto, calculados aparte
      { let f = 1, q = desde ? a.v : 0, u = a.fuera; for (const z of dias.filter(z => (!desde || z > desde))) { const n = foto[z].fuera - u; if (n > 0) f *= (q > 1 ? foto[z].a / q : 1) * foto[z].v / ((q > 1 ? foto[z].a : 0) + n); else if (q > 1) f *= (foto[z].v - n) / q; q = foto[z].v; u = foto[z].fuera; } const t = M.porTiempo(s, r, { h, tol: 0 }); if (t.pct != null && !dias.some(z => foto[z].v < 300)) { cerca(t.pct, f - 1, m + ' por tiempo', 3e-4); medidos++; } const g = M.porDinero(r); if (g.pct != null) { const e = [[desde || r.movs[0].d, -a.v], ...r.movs.map(x => [x.v > 0 && x.d > (desde || r.movs[0].d) ? C.addDays(x.d, -1) : x.d, -x.v]), [hasta, b.v]], n = g.dias; cerca(e.reduce((t, [d, v]) => t + v * (1 + g.pct) ** (C.diffDays(d, hasta) / n), 0), 0, m + ' TIR', Math.max(.5, b.v * 1e-5)); } }
      if (!desde) { cerca(r.resultado, conPrecios(s, px, dl.v, y, () => Q.yields(s, y).generated), m + ' contra el motor publicado', .2); cerca(r.filas.filter(f => f.ticker !== 'USD').reduce((t, f) => t + f.realizada + (f.noRealizada ?? 0), 0) + usdGan(s, dl.v, y) + r.intereses + r.dividendos - r.retenciones, r.resultado, m + ' realizada y no realizada', .6); }
    }
    if (c % 5 === 0) danada(s, h, y, c);
  }
  assert.ok(medidos > 1000, 'por tiempo se midió ' + medidos);
});
// Movimientos borrados, repetidos, de otra casa o con la fecha corrida: puede faltar información, pero nunca sobra dinero ni sale un número imposible
function danada(s0, h, y, c) {
  const s = structuredClone(s0), n = 1 + ent(4); for (let i = 0; i < n; i++) { const l = C.liveTx(s), t = l[ent(l.length)], o = ent(4); if (o === 0) t.del = 1; else if (o === 1) { const z = structuredClone(t); delete z.otra; z.id = 'z' + i; z.ts = t.ts + .5; s.tx.push(z); delete t.otra; } else if (o === 2 && t.kind !== 'transfer' && ['b', 'c'].includes(t.acc)) t.acc = t.acc === 'b' ? 'c' : 'b'; else t.date = C.addDays(t.date, ent(40) - 20); }
  const antes = JSON.stringify(s), fin = C.addDays(y, 20), medio = C.addDays(y, -60);
  for (const o of [{}, { desde: medio }, { cuentas: ['b'] }, { cuentas: M.deTodo(s), desde: medio }]) { const r = M.periodo(s, { hasta: fin, h, tol: 90, ...o }), m = `dañada ${c} ${JSON.stringify(o)}`; if (r.ok) { cerca(r.residuo, 0, m, .06); for (const f of r.filas) for (const [q, v] of Object.entries(f)) assert.ok(typeof v !== 'number' || Number.isFinite(v), m + q); } else assert.equal(r.resultado, null); assert.ok(!r.firme || !r.dudas.length); }
  const r = M.periodo(s, { hasta: fin, h, tol: 90 }), x = C.huecos(s, fin).filter(q => q.tipo === 'titulos' && ['b', 'c', 'a'].includes(q.acc)); if (x.length) assert.ok(r.porAclarar > 0 || !r.ok, 'una venta sin compra queda por aclarar'); assert.equal(JSON.stringify(s), antes);
}
const conPrecios = (s, px, dl, d, f) => { for (const q in px) s.prices[q] = { price: px[q], cur: q === 'UUU' ? 'USD' : 'MXN', date: d }; s.fx.USD = { rate: dl, date: d }; return f(); }, usdGan = (s, dl, d) => Object.values(C.holdings(s, d)).filter(p => p.ticker === 'USD').reduce((t, p) => t + p.realized + C.r2(p.qty * dl) - p.cost, 0);
