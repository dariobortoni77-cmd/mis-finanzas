// Reparto responsable: lo que existe, lo previsto, lo comprometible hoy y lo condicionado. Retrasos, pérdida de ingresos e imprevistos. Datos inventados.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as L from '../js/liquidez.js'; import * as D from '../js/distribucion.js'; import * as M from '../js/motor.js'; import * as P from '../js/paso.js'; import * as K from '../js/capas.js';
import { sana, rep, fijo, hoy, ago } from './apoyo/sana.mjs'; import { reloj, corre } from './apoyo/anio.mjs';
const de = (p, k) => p.rows.find(r => r.key === k)?.amt || 0, METAS = ['emergencias', 'metas', 'crecimiento', 'oportunidades', 'disfrutar'], aObj = p => C.r2(METAS.reduce((t, k) => t + de(p, k), 0)), near = (a, b, d = 1) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const caso = (o = {}) => { const s = sana({ caja: 9000, ahorro: 3000, fondo: 2000, ...o }); fijo(s, 'su', 'Sueldo', 'ingreso', 10000, 15, 'Sueldo'); fijo(s, 'be', 'Beca', 'ingreso', 2000, 10, 'Beca'); fijo(s, 're', 'Renta', 'gasto', 3000, 5, 'Vivienda', 'd', { start: '2026-12-30' }); for (const r of s.recurring) r.start = '2026-12-30'; return s; };

test('Las cuatro cifras son distintas y lo previsto nunca entra en lo de hoy', () => {
  const s = caso(), l = L.liquidez(s); assert.equal(l.existe, 9000); assert.equal(l.previstoTotal, 12000); assert.ok(l.condicionadoTotal > 0 && l.condicionadoTotal <= l.previstoTotal); near(l.hoy, 9000 - l.reserva);
  for (const r of s.recurring) if (r.kind === 'ingreso') r.amt *= 50; const m = L.liquidez(s); assert.equal(m.hoy, l.hoy); assert.equal(m.falta, l.falta); assert.ok(m.condicionadoTotal > l.condicionadoTotal);
});
test('El reparto de un ingreso es el mismo si mañana dejara de llegar todo lo demás', () => {
  const s = caso(), x = C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt: 10000, date: hoy() }), a = D.propone(s, x); for (const r of s.recurring) if (r.kind === 'ingreso') r.amt = 1; const b = D.propone(s, x); assert.ok(aObj(a) > 0); assert.equal(aObj(a), aObj(b)); assert.equal(de(a, 'pagos'), de(b, 'pagos'));
});
test('Sin 35 días cubiertos, nada va a objetivos y se explica', () => { const s = caso({ caja: 0 }), x = C.addTx(s, { kind: 'ingreso', cat: 'Beca', acc: 'd', amt: 2000, date: hoy() }), p = D.propone(s, x); assert.equal(aObj(p), 0); assert.equal(de(p, 'pagos'), 2000); assert.ok(p.sinReserva > 0); assert.match(p.depende, /faltan \$/); });
test('Un ingreso atrasado no cuenta como previsto y se avisa', () => { const s = caso(); s.recurring[0].start = ago(20); s.recurring[0].created = ago(20); const l = L.liquidez(s), p = L.pruebas(s); assert.ok(l.atrasado.some(q => q.id === 'su'), JSON.stringify(l.atrasado)); assert.ok(p.avisos.some(a => /no está registrado/.test(a))); });
test('Retrasos de 7, 15, 30 y 60 días: el déficit es el de una suma hecha aparte', () => {
  const s = caso({ caja: 6000 }), l = L.liquidez(s), ing = [['2027-01-10', 2000], ['2027-01-15', 10000], ['2027-02-10', 2000], ['2027-02-15', 10000], ['2027-03-10', 2000], ['2027-03-15', 10000]], renta = ['2027-01-05', '2027-02-05', '2027-03-05'];
  for (const dias of [0, 7, 15, 30, 60]) { let v = 6000, min = v, cuando = hoy(); for (let k = 1; k <= L.LARGO; k++) { const d = C.addDays(hoy(), k); v -= l.diario; for (const [f, x] of ing) if (C.addDays(f, dias) === d) v += x; if (renta.includes(d)) v -= 3000; if (d === '2027-04-01') break; if (v < min - .005) { min = v; cuando = d; } } const r = L.ruta(s, { l, dias: C.diffDays(hoy(), '2027-03-31'), retraso: dias }); near(r.min.amt, C.r2(min), .5); assert.equal(r.min.date, cuando); near(r.deficit, Math.max(0, -min), .5); assert.equal(C.r2(r.fondo + r.ahorro + r.falta), r.deficit); }
});
test('Perder una fuente e imprevistos: reconoce cuánto, cuándo y con qué se cubre', () => {
  const s = caso({ caja: 6000 }), p = L.pruebas(s, { gasto: 5000 }), q = id => p.rows.find(r => r.id === id); assert.deepEqual(p.fuentes.map(f => f.id), ['su', 'be']); assert.ok(q('sin:su').deficit > q('sin:be').deficit); assert.equal(q('sin:su').nivel, 'con_fondo'); assert.equal(L.pruebas(caso({ caja: 6000, ahorro: 500, fondo: 500 })).rows.find(r => r.id === 'sin:su').nivel, 'no_alcanza'); assert.match(q('sin:su').text, /no alcanza/); assert.ok(q('sin:su').causa.length); assert.ok(q('gasto').deficit > 0 && q('gasto30').deficit >= q('gasto').deficit); assert.ok(q('retraso7').deficit <= q('retraso15').deficit && q('retraso15').deficit <= q('retraso30').deficit && q('retraso30').deficit <= q('retraso60').deficit);
});
test('Nada se modifica al simular', () => { const s = caso(), a = JSON.stringify(s); L.pruebas(s, { gasto: 9000 }); L.liquidez(s); assert.equal(JSON.stringify(s), a); });
test('Con dinero que no llega, el motor no recomienda nada hoy; y no amarra el ahorro que hace falta', () => {
  const s = caso({ caja: 0, ahorro: 9000, fondo: 0 }), op = (id, pool, amt, days = 0) => ({ id, title: id, nature: 'rendimiento_extra', days, uses: [{ pool, amt }], benefit: { net: 900, certainty: 'estimado' } }), r = M.recomienda(s, { gate: null, extra: [op('mes', 'flujo:' + C.monthOf(hoy()), 100), op('luego', 'flujo:2027-06', 100), op('plazo', 'saldo:a', 9000, 28), op('vista', 'saldo:a', 9000)] }), por = id => r.fuera.find(o => o.id === id)?.motivo;
  assert.equal(por('mes'), 'condicionado'); assert.equal(por('luego'), 'condicionado'); assert.equal(por('plazo'), 'liquidez'); assert.ok(r.plan.some(o => o.id === 'vista'));
});
test('El próximo paso reconoce que no alcanza', () => { const s = caso({ caja: 1500, ahorro: 0, fondo: 0 }); rep(s); const p = P.paso(s), x = p.todas.find(q => /^liquidez/.test(q.id)); assert.ok(x, p.todas.map(q => q.id).join()); assert.match(x.why, /falta|no alcanza/i); assert.notEqual(p.estado, 'en_orden'); });
test('El año con un ingreso que no llegó: siguiendo los planes ya no queda en negativo', () => { const r = corre(); assert.equal(r.rojos.length, 0); assert.ok(r.min.d > 0, String(r.min.d)); });

// Mundo aparte: la persona sigue cada plan; el banco lleva sus cuentas sin usar la app. Los ingresos se atrasan, se pierden o aparece un gasto
function mundo(sem, { retraso = 0, pierde = false, gasto = 0 }) {
  let k = sem * 7919 + 13; const az = () => (k = k * 48271 % 2147483647) / 2147483647, s = sana({ dia: '2026-12-29', caja: Math.round(az() * 12000), ahorro: Math.round(az() * 15000), meses: 1 + Math.floor(az() * 4) });
  const sueldo = 6000 + Math.round(az() * 9000), beca = Math.round(az() * 4000) + 200, renta = 1000 + Math.round(az() * 4000), dS = 1 + Math.floor(az() * 28), dB = 1 + Math.floor(az() * 28), dR = 1 + Math.floor(az() * 28);
  fijo(s, 'su', 'Sueldo', 'ingreso', sueldo, dS, 'Sueldo'); fijo(s, 'be', 'Beca', 'ingreso', beca, dB, 'Beca'); fijo(s, 're', 'Renta', 'gasto', renta, dR, 'Vivienda'); for (const r of s.recurring) { r.start = '2026-12-30'; r.created = '2026-12-30'; }
  const diario = L.liquidez(s).diario, b = { d: C.balances(s).d, a: C.balances(s).a }, INI = '2026-12-29', DIA20 = 20, cola = [], planes = []; let libre = b.d /* si nunca moviera nada */, primero = null, aviso = null, ultimoLlego = INI;
  for (let i = 1; i <= 100; i++) {
    const d = C.addDays(INI, i); reloj(d); const g = C.r2(diario); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: g, date: d }); b.d = C.r2(b.d - g); libre = C.r2(libre - g);
    if (C.occurrences(s.recurring[2], d, d).length) { C.addTx(s, { kind: 'gasto', cat: 'Vivienda', acc: 'd', amt: renta, date: d, recur: 're', desc: 'Renta' }); b.d = C.r2(b.d - renta); libre = C.r2(libre - renta); }
    if (gasto && i === DIA20) { C.addTx(s, { kind: 'gasto', cat: 'Salud', acc: 'd', amt: gasto, date: d }); b.d = C.r2(b.d - gasto); libre = C.r2(libre - gasto); }
    for (const [r, x] of [[s.recurring[0], sueldo], [s.recurring[1], beca]]) if (C.occurrences(r, d, d).length) { if (pierde && r.id === 'su' && i > 30) continue; cola.push({ d: C.addDays(d, i > 30 ? retraso : 0), r, x, f: d }); }
    // Antes de que falte dinero, la app ya tenía que haberlo dicho
    if (b.d < -.01 && !primero) primero = { d, b: b.d, a: b.a, libre, aviso };
    for (const q of cola.filter(q => q.d === d)) { const t = C.addTx(s, { kind: 'ingreso', cat: q.r.cat, acc: 'd', amt: q.x, date: d, recur: q.r.id, desc: q.r.name }); b.d = C.r2(b.d + q.x); libre = C.r2(libre + q.x); ultimoLlego = d;
      const p = D.propone(s, t); if (p.errs.length) continue; const mueve = C.r2(aObj(p) - de(p, 'disfrutar')), g2 = de(p, 'disfrutar');
      // Lo que queda en la cuenta debe cubrir 35 días sin ningún ingreso
      if (aObj(p) > 0) { const queda = C.r2(b.d - mueve - g2), rentas = C.occurrences(s.recurring[2], C.addDays(d, 1), C.addDays(d, 35)).length * renta; planes.push({ d, queda, hace: C.r2(diario * 35 + rentas) }); D.aprueba(s, p); if (mueve > 0) { C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'd', to: 'a', amt: mueve, date: d }); b.d = C.r2(b.d - mueve); b.a = C.r2(b.a + mueve); } if (g2 > 0) { C.addTx(s, { kind: 'gasto', cat: 'Restaurantes', acc: 'd', amt: g2, date: d }); b.d = C.r2(b.d - g2); libre = C.r2(libre - g2); } } }
    if (i % 5 === 0 || i < 3) { if (L.liquidez(s).falta > .01) aviso ||= d; else aviso = null; }
  }
  const real = C.balances(s); return { primero, planes, cuadra: Math.abs(real.d - b.d) < .02 && Math.abs(real.a - b.a) < .02, b };
}
for (const [nombre, x] of [['a tiempo', {}], ...L.RETRASOS.map(n => [`${n} días de retraso`, { retraso: n }]), ['se pierde el sueldo', { pierde: true }], ['gasto inesperado', { gasto: 5000 }], ['gasto y 30 días de retraso', { gasto: 5000, retraso: 30 }]])
  test(`100 días siguiendo los planes: ${nombre}`, () => { let planes = 0, rojos = 0, inevitables = 0; for (let i = 1; i <= 12; i++) { const r = mundo(i, x); assert.ok(r.cuadra, 'saldos'); for (const p of r.planes) { planes++; assert.ok(p.queda >= p.hace - 1, `${i} ${p.d}: quedan ${p.queda}, hacen falta ${p.hace}`); } if (r.primero) { rojos++; if (r.primero.libre < 0) inevitables++; else assert.ok(r.primero.a >= -r.primero.b, 'lo que se movió sigue en tu ahorro'); assert.ok(r.primero.aviso && r.primero.aviso < r.primero.d, `${i}: se quedó sin dinero el ${r.primero.d} y no se avisó`); } } assert.ok(planes > 5, `solo ${planes} planes`); console.log(`# ${nombre}: ${planes} planes, ${rojos} de 12 casos sin dinero en la cuenta de gastos (${inevitables} aunque no se hubiera ahorrado nada; el resto se cubre con lo ahorrado), siempre avisados antes`); });
