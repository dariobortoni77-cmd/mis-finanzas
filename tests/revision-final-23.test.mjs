// Hallazgos de la última revisión independiente de la 2.3, cada uno con su caso. Datos inventados.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as L from '../js/liquidez.js'; import * as D from '../js/distribucion.js'; import * as K from '../js/capas.js'; import * as B from '../js/reparto.js'; import * as DE from '../js/decisiones.js'; import { parse } from '../js/parser.js';
import { sana, fijo, hoy, ago } from './apoyo/sana.mjs';
const N = { start: '2026-12-30', created: '2026-12-30' }, de = p => Object.fromEntries(p.rows.map(r => [r.key, r.amt])), sueldo = (s, amt, x = {}) => C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt, date: hoy(), ...x }), OBJ = ['emergencias', 'metas', 'crecimiento', 'oportunidades', 'disfrutar'], obj = p => C.r2(OBJ.reduce((t, k) => t + (de(p)[k] || 0), 0));
const patr = (s, amt, tipo = 'ahorro') => { s.accounts.push({ id: 'p', name: 'Cuenta P', inst: 'Banco Dos', type: tipo, block: 'patrimonio', rate: 9, rateDate: ago(5), verified: ago(1), capKnown: true }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'p', amt, date: ago(90) }); };

test('G1. El dinero a plazo no cuenta como disponible', () => {
  const s = sana({ caja: 500, ahorro: 0 }); s.accounts.push({ id: 'pz', name: 'Pagaré', type: 'ahorro', block: 'cotidiano', liq: 'congelada', maturity: '2027-06-01' }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'pz', amt: 50000, date: ago(3) }); fijo(s, 're', 'Renta', 'gasto', 5000, 5, 'Vivienda', 'd', N);
  assert.equal(C.available(s).liquid, 500); assert.equal(L.liquidez(s).existe, 500); const p = D.propone(s, sueldo(s, 10000)); assert.ok(de(p).pagos >= 4500, JSON.stringify(de(p))); assert.ok(10500 - obj(p) >= 5000 + L.liquidez(s).diario * 35 - 1);
  assert.match(D.propone(s, sueldo(s, 900, { acc: 'pz' })).errs[0], /plazo/);
});
test('M1. Lo aprobado para el fondo sigue apartado aunque el fondo viva en la cuenta de gastos', () => {
  for (const mismo of [true, false]) { const s = sana({ caja: 1000, ahorro: mismo ? 0 : 1000, meses: 3 }); B.setPrefs(s, { pace: null }); K.savePlan(s, { kind: 'emergencia', acc: mismo ? 'd' : 'a', amt: 1000 }); if (!mismo) C.addTx(s, { kind: 'ajuste', sub: 'x', acc: 'd', amt: -1000, date: hoy() }); fijo(s, 're', 'Renta', 'gasto', 4000, 5, 'Vivienda', 'd', N);
    let fondo = 0; for (let i = 0; i < 2; i++) { const p = D.propone(s, sueldo(s, 9000)); fondo += de(p).emergencias || 0; assert.deepEqual(D.aprueba(s, p).errs, []); assert.equal(L.liquidez(s).hoy, 0, 'en la misma cuenta: ' + mismo); } assert.ok(fondo <= 11000, String(fondo));
    if (mismo) { const e = K.plans(s).find(q => q.kind === 'emergencia'), antes = L.liquidez(s); K.savePlan(s, { ...e, amt: 1000 + fondo }, e.id); const l = L.liquidez(s); assert.equal(l.destino, antes.destino, 'al pasarlo a tu fondo no se aparta dos veces'); } }
});
test('M1b. Un fondo que se llena solo con el saldo no se aparta dos veces', () => { const s = sana({ caja: 1000, ahorro: 0, meses: 3 }); K.savePlan(s, { kind: 'emergencia', acc: 'd', amt: 12000 }); const p = D.ajusta(D.propone(s, sueldo(s, 9000)), { pagos: 0, emergencias: 5000 }); assert.deepEqual(D.aprueba(s, p).errs, []); assert.equal(D.enPie(s).filter(q => q.k === 'emergencias').length, 0); });
test('M2. A 95 días cuentan todas las mensualidades sin intereses', () => {
  const s = sana({ caja: 18000, ahorro: 0, tarjeta: true }); C.addTx(s, { kind: 'gasto', cat: 'Ropa', acc: 'k', amt: 24000, msi: 6, date: ago(2) }); const p = L.pruebas(s), fin = C.addDays(hoy(), L.LARGO), pagos = C.cardStatus(s, 'k').upcoming.filter(u => u.payDate <= fin); assert.equal(pagos.length, 3);
  assert.ok(Math.abs(p.rows[0].min.amt - (18000 - L.LARGO * p.l.diario - 12000)) < 1, String(p.rows[0].min.amt)); assert.equal(p.rows[0].nivel, 'no_alcanza');
});
test('M3. Lo que llega al negocio no paga tus gastos; lo que llega a tu ahorro es respaldo desde ese día', () => {
  const mk = (acc, cat) => { const s = sana({ caja: 3000, ahorro: 0 }); s.accounts.push({ id: 'n', name: 'Taller', type: 'negocio', block: 'negocio' }); fijo(s, 'x', 'Entrada', 'ingreso', 10000, 3, cat, acc, N); fijo(s, 're', 'Renta', 'gasto', 5000, 10, 'Vivienda', 'd', N); return s; }, viv = s => L.liquidez(s).diario * L.LARGO;
  const n = mk('n', 'Negocio – ventas'), a = L.pruebas(n); assert.equal(a.l.previstoTotal, 0); assert.ok(Math.abs(a.rows[0].falta - (12000 + viv(n))) < 1, String(a.rows[0].falta)); assert.ok(a.avisos.some(q => /negocio/.test(q)));
  const h = mk('a', 'Sueldo'), b = L.pruebas(h); assert.equal(b.rows[0].falta, 0); assert.equal(b.rows[0].nivel, 'con_ahorro'); assert.ok(b.rows.find(r => r.id === 'sin:x').falta > 0);
});
test('M4. Un rendimiento va primero a los pagos que faltan, y no se ofrece dos veces', () => {
  const s = sana({ caja: 100, ahorro: 0 }); B.setPrefs(s, { order: B.PRESETS[2].order }); patr(s, 5000); fijo(s, 're', 'Renta', 'gasto', 8000, 5, 'Vivienda', 'd', N); const t = C.addTx(s, { kind: 'rendimiento', acc: 'p', amt: 3000, date: hoy() }), p = D.propone(s, t); assert.equal(de(p).disfrutar, undefined); assert.ok(de(p).pagos > 0); assert.ok(p.avisos.some(q => /Faltan/.test(q)));
  D.aprueba(s, p); assert.equal(D.conDestino(s, hoy()).p, de(p).pagos); C.addTx(s, { kind: 'transfer', acc: 'p', to: 'd', sub: 'retiro_rend', amt: de(p).pagos, date: hoy() }); assert.ok(!D.conDestino(s, hoy()).p);
});
test('M5. Un gasto no puede usar la renta que vence antes de tu próximo ingreso', () => {
  const s = sana({ caja: 6000, ahorro: 0 }); fijo(s, 're', 'Renta', 'gasto', 5000, 1, 'Vivienda', 'd', N); assert.equal(DE.maxAllowed(s, { type: 'gasto', from: 'd', amt: 4000 }).amount, 0, 'dos rentas en 35 días y ningún ingreso'); assert.notEqual(DE.simulate(s, { type: 'gasto', from: 'd', amt: 4000 }).sense?.verdict, 'tu_decision');
  fijo(s, 'su', 'Sueldo', 'ingreso', 9000, 31, 'Sueldo', 'd', N); assert.equal(DE.maxAllowed(s, { type: 'gasto', from: 'd', amt: 4000 }).amount, 6000, 'si antes llega tu sueldo, no se aparta');
});
test('m1. Con pagos sin cubrir, el ahorro que hace falta no se ofrece a riesgo', () => { const s = sana({ caja: 100, ahorro: 0 }); patr(s, 9000, 'inversion'); K.savePlan(s, { kind: 'emergencia', acc: 'p', amt: 4000 }); fijo(s, 're', 'Renta', 'gasto', 9000, 5, 'Vivienda', 'd', N); const l = L.liquidez(s), m = DE.maxAllowed(s, { type: 'comprar', from: 'p', ticker: 'VVV', kind: 'etf_amplio', usd: false, amt: 1000, years: 5 }); assert.ok(m.amount <= Math.max(0, l.respaldo.ahorro - L.amarra(l)), String(m.amount)); });
test('m2. Si ni a tiempo alcanza, se avisa aunque el ingreso ya cubra un compromiso', () => { const s = sana({ caja: 0, ahorro: 0 }); K.savePlan(s, { kind: 'compromiso', name: 'Seguro', amt: 8000, acc: 'd', date: C.addDays(hoy(), 20) }); fijo(s, 're', 'Renta', 'gasto', 5000, 5, 'Vivienda', 'd', N); const p = D.propone(s, sueldo(s, 10000)); assert.ok(p.corto, 'reconoce el déficit'); assert.ok(Math.abs(p.corto.falta - (13000 + L.liquidez(s).diario * 35 - 10000)) < 1, String(p.corto.falta)); });
test('m3. Las formas de vender siguen siendo una venta; «inventado» no', () => { const s = sana(); s.accounts.push({ id: 'i', name: 'Casa Uno', type: 'inversion', block: 'patrimonio' }); C.addTx(s, { kind: 'posicion', acc: 'i', ticker: 'VOO', qty: 3, cost: 100, date: ago(50) }); for (const q of ['vendimos 2 títulos de VOO en 300', 'vendidos 2 títulos de VOO en 300', 'vendiendo VOO en 300', 'ventas de VOO 300']) assert.equal(parse(s, q).kind, 'venta', q); assert.equal(parse(s, 'gasté 80 en CAFE INVENTADO').kind, 'gasto'); });
