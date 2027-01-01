// Cobros repetidos, registros imposibles e historial de precios. Datos inventados
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as Q from '../js/rendimientos.js'; import * as P from '../js/motores/precios.js'; import * as CI from '../js/cierre.js'; import { merge } from '../js/sync.js'; import { reloj } from './apoyo/anio.mjs';
const T = '2026-12-30', cp = x => JSON.parse(JSON.stringify(x)), SINC = s => { const p = cp(s); return f => { f(s); C.stampChanges(p, s); return s; }; };
const mk = (dia = T) => { reloj(dia); const s = C.emptyState(); s.setupDone = true; s.created = '2026-07-01'; s.accounts.push({ id: 'd', name: 'Diario', type: 'debito', block: 'cotidiano', upd: 1 }, { id: 'b', name: 'Bolsa', type: 'inversion', block: 'patrimonio', upd: 1 }, { id: 'a', name: 'Ahorro', type: 'ahorro', block: 'patrimonio', upd: 1 }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 50000, date: '2026-07-01' }); C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt: 1800, usd: 100, usdAt: 'to', date: '2026-07-01' }); Q.setCfg(s, 'protectMode', 'nominal'); return s; };
const COBROS = { interes: { kind: 'rendimiento', acc: 'a', amt: 300 }, dividendo: { kind: 'dividendo', acc: 'b', ticker: 'AAA', amt: 200 }, 'dividendo en dólares': { kind: 'dividendo', cur: 'USD', acc: 'b', ticker: 'VOO', usd: 20, feeUSD: 2, fx: 20, amt: 0 }, 'retiro en dólares': { kind: 'transfer', sub: 'retiro_capital', acc: 'b', to: 'd', usd: 10, amt: 210, usdAt: 'from' } };
const DUDA = { interes: 300, dividendo: 200, 'dividendo en dólares': 360, 'retiro en dólares': 30 };

test('El mismo interés, dividendo o retiro en dólares anotado en dos dispositivos se señala y no se ofrece para gastar', () => {
  for (const [n, x] of Object.entries(COBROS)) {
    const base = mk(); base.savedAt = 1; C.stampChanges(cp(base), base); const en = at => { const s = SINC(cp(base))(s => C.addTx(s, { ...x, date: '2026-12-15' })); s.savedAt = at; return s; }, A = en(10), B = en(20), uno = Q.distributable(A, T, 'nominal').available; assert.deepEqual(C.repetidos(A), []);
    for (const m of [merge(cp(A), cp(B)), merge(cp(B), cp(A))]) { const antes = JSON.stringify(m), r = C.repetidos(m); assert.equal(m.tx.filter(t => t.kind === x.kind && t.date === '2026-12-15').length, 2, 'no se borra nada'); assert.equal(r.length, 1, n); assert.equal(r[0].dudoso, DUDA[n], n); assert.equal(r[0].con.length, 1); assert.ok(Q.distributable(m, T, 'nominal').available <= uno + .01, n); assert.equal(JSON.stringify(m), antes);
      const q = cp(m); C.updateTx(q, r[0].id, { otra: true }); assert.deepEqual(C.repetidos(q), []); assert.deepEqual(C.repetidos(merge(cp(q), cp(m))), [], 'la respuesta sobrevive a sincronizar'); const w = cp(m); C.deleteTx(w, r[0].con[0]); assert.deepEqual(C.repetidos(w), []); assert.ok(Math.abs(Q.distributable(w, T, 'nominal').available - uno) < .01, n); }
  }
});
test('Lo parecido no es lo mismo: otro monto, cuenta, inversión, día, retención o destino', () => {
  const s = mk(), pon = x => C.addTx(s, { date: '2026-12-15', ...x }), { interes: i, 'dividendo en dólares': v, 'retiro en dólares': w } = COBROS; s.accounts.push({ id: 'a2', name: 'Otro', type: 'ahorro', block: 'patrimonio' });
  for (const x of [i, { ...i, amt: 301 }, { ...i, acc: 'a2' }, { ...i, date: '2026-12-16' }, v, { ...v, feeUSD: 1 }, { ...v, ticker: 'QQQ' }, { ...v, usd: 21 }, w, { ...w, amt: 211 }, { ...w, to: 'a2' }]) pon(x); assert.deepEqual(C.repetidos(s), []);
});
test('Tres iguales: se pregunta por dos; confirmar una sirve en cualquier orden', () => { const s = mk(), l = [0, 1, 2].map(() => C.addTx(s, { ...COBROS.interes, date: '2026-12-15' })); assert.equal(C.repetidos(s).length, 2); for (const t of l) { const q = cp(s); C.updateTx(q, t.id, { otra: true }); assert.equal(C.repetidos(q).length, 1); } C.updateTx(s, l[0].id, { otra: true }); C.updateTx(s, l[2].id, { otra: true }); assert.deepEqual(C.repetidos(s), []); });
test('Montos infinitos, días que no existen y la misma inversión en dos monedas no se registran', () => {
  const s = mk(); assert.match(C.validateTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: Infinity, date: T })[0], /infinito/); assert.match(C.validateTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 5, date: '2026-02-31' })[0], /no existe/); assert.deepEqual(C.validateTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 5, date: '2028-02-29' }), []);
  const pesos = { kind: 'posicion', acc: 'b', ticker: 'AAA', qty: 1, cost: 10, valIni: 10, date: T }, dol = { ...pesos, cur: 'USD', costUSD: 1, valIniUSD: 1 }; assert.deepEqual(C.validateTx(s, pesos), []); C.addTx(s, { ...dol, amt: 0 }); assert.match(C.validateTx(s, pesos).join(), /ya está registrada en dólares/); assert.deepEqual(C.validateTx(s, { ...dol, qty: 2 }), []);
});

// ---------- Historial de precios ----------
const conAAA = dia => { const s = mk(dia); C.addTx(s, { kind: 'posicion', acc: 'b', ticker: 'AAA', qty: 10, cost: 1000, valIni: 1000, date: '2026-07-02' }); s.accounts[0].upd = 1; return s; }, precio = (s, p, date, cur = 'MXN') => { s.prices.AAA = { price: p, cur, date }; };
test('Cada mes conserva su cierre y el historial del patrimonio ya no se vacía al actualizar el precio', () => {
  const s = conAAA('2026-10-30'); precio(s, 110, '2026-10-30'); s.fx.USD = { rate: 18, date: '2026-10-30' }; assert.deepEqual(P.anota(s), ['AAA', '$']); assert.deepEqual(P.anota(s), [], 'anotar dos veces no cambia nada');
  reloj('2026-11-28'); precio(s, 120, '2026-11-28'); s.fx.USD = { rate: 19, date: '2026-11-28' }; P.anota(s); reloj(T); precio(s, 150, T); s.fx.USD = { rate: 20, date: T }; P.anota(s);
  const v = d => C.patrimonyAt(s, d); assert.equal(v('2026-10-31').value, 50000 + 1100 + 1800); assert.equal(v('2026-11-30').value, 50000 + 1200 + 1900); assert.deepEqual(v('2026-09-30').sinPrecio.sort(), ['AAA', 'USD']); assert.equal(v('2026-09-30').value, null);
  const h = P.historial(s); assert.equal(P.precio(h, 'AAA', '2026-11-30').p, 120); assert.equal(P.precio(h, 'AAA', '2026-09-30'), null); assert.equal(P.siguiente(h, 'AAA', '2026-10-30').d, '2026-11-28'); assert.deepEqual(P.cobertura(s)[0].faltan, ['2026-08', '2026-09']);
});
test('Un mes cerrado no cambia en silencio; corregirlo deja rastro y no lo pisa nadie', () => {
  const s = conAAA('2026-12-02'); precio(s, 100, '2026-11-20'); P.anota(s); precio(s, 105, '2026-11-29'); P.anota(s); let x = Q.cfg(s, 'px:AAA:2026-11'); assert.equal(x.p, 105); assert.equal(x.was[0].p, 100); precio(s, 90, '2026-11-10'); P.anota(s); assert.equal(Q.cfg(s, 'px:AAA:2026-11').p, 105, 'uno más lejano al fin de mes no entra');
  assert.ok(P.corrige(s, 'AAA', { date: '2026-11-27', price: 104, cur: 'MXN' }).errs.length); assert.ok(P.corrige(s, 'AAA', { date: '2030-01-01', price: 1, motivo: 'x' }).errs.length); assert.deepEqual(P.corrige(s, 'AAA', { date: '2026-11-27', price: 104, cur: 'MXN', motivo: 'Estado de cuenta' }).errs, []); x = Q.cfg(s, 'px:AAA:2026-11'); assert.equal(x.p, 104); assert.equal(x.was.length, 2); precio(s, 106, '2026-11-30'); P.anota(s); assert.equal(Q.cfg(s, 'px:AAA:2026-11').p, 104);
});
test('Dos dispositivos: queda el cierre más cercano a fin de mes, los días se juntan y no aparece como choque', () => {
  const base = conAAA('2026-11-29'); base.savedAt = 1; C.stampChanges(cp(base), base); const en = (p, d, at) => { const s = cp(base), a = cp(s); reloj(d); precio(s, p, d); P.anota(s); C.stampChanges(a, s); s.savedAt = at; return s; }, A = en(105, '2026-11-30', 20), B = en(100, '2026-11-29', 30);
  // B se escribió después, pero su precio es más viejo
  for (const k of ['px:AAA:2026-11', 'pxr:AAA']) B.wealth.cfg[k].upd = A.wealth.cfg[k].upd + 1000; const m = merge(cp(A), cp(B)), n = merge(cp(B), cp(A)); assert.deepEqual(m.wealth.cfg, n.wealth.cfg); assert.equal(Q.cfg(m, 'px:AAA:2026-11').p, 105); assert.deepEqual(Q.cfg(m, 'pxr:AAA').l.map(x => x[0]), ['2026-11-29', '2026-11-30']); assert.ok(m.wealth.cfg['px:AAA:2026-11'].upd > B.wealth.cfg['px:AAA:2026-11'].upd, 'una versión anterior acepta el resultado'); assert.equal(Object.keys(m.wealth.cfg).filter(k => k.startsWith('choque:')).length, 0);
  for (const z of [merge(cp(m), cp(A)), merge(cp(B), cp(m)), merge(cp(m), cp(m))]) assert.deepEqual(z.wealth.cfg['px:AAA:2026-11'], m.wealth.cfg['px:AAA:2026-11'], 'sincronizar otra vez no cambia nada');
});
test('El historial junta cierres semanales, operaciones y precios; gana la mejor fuente y no adivina la moneda', () => {
  const s = conAAA(T); precio(s, 130, '2026-12-20'); s.fx.USD = { rate: 20, date: '2026-12-20' }; CI.guarda(s, '2026-12-22'); C.addTx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: 1, amt: 141, date: '2026-12-20' }); precio(s, 150, T); const h = P.historial(s); assert.deepEqual(h.precios.AAA.map(x => [x.d, x.p, x.s]), [['2026-07-02', 100, 'alta'], ['2026-12-20', 130, 'foto'], [T, 150, 'actual']]); assert.equal(P.dolar(h, '2026-07-03').p, 18); assert.equal(P.precio(P.historial(s, { operaciones: false }), 'AAA', '2026-07-03'), null);
  s.wealth.cfg['cierre:2026-12-22'].v.pos.AAA.v = 7777; assert.equal(P.historial(s).precios.AAA.find(x => x.d === '2026-12-20').s, 'operacion'); assert.equal(P.hasta(h, '2026-12-01').precios.AAA.length, 1);
  const l = P.tabla({ X: { px: { '2026-01-01': 100, '2026-01-02': 50.2, '2026-01-03': 49 } } }).precios.X; assert.equal(P.saltos(l)[0].razon, '2 a 1');
});

// ---------- Revisión de registros ----------
import * as V from '../js/motores/revision.js';
const tipos = s => V.revisa(s).map(x => x.nivel + ':' + x.tipo);
test('La revisión junta todo, no cambia nada y separa por institución, cuenta, inversión y moneda', () => {
  const s = conAAA(T); precio(s, 120, T); s.fx.USD = { rate: 20, date: T }; assert.deepEqual(V.revisa(s), []); const foto = JSON.stringify(s);
  C.addTx(s, { kind: 'posicion', acc: 'b', ticker: 'ZZZ', qty: 1, valIni: 50, date: '2026-12-01', amt: 0 }); C.addTx(s, { ...COBROS.interes, date: '2026-12-15' }); C.addTx(s, { ...COBROS.interes, date: '2026-12-15' }); C.addTx(s, { kind: 'venta', acc: 'b', ticker: 'AAA', qty: 2, amt: 240, date: '2026-12-10' }); C.addTx(s, { kind: 'venta', acc: 'b', ticker: 'AAA', qty: 2, amt: 242, date: '2026-12-11' }); C.addTx(s, { kind: 'dividendo', acc: 'b', ticker: 'QQQ', amt: 9, date: '2026-12-12' });
  const l = V.revisa(s); assert.deepEqual(l.map(x => x.nivel + ':' + x.tipo).sort(), ['aparta:interes', 'avisa:costo', 'avisa:dividendoSinTitulos', 'avisa:parecida', 'bloquea:precio']); assert.equal(V.resumen(l).porAclarar, 300); assert.ok(l.every(x => x.texto && (x.inst || x.ticker)));
  const par = s.tx.filter(t => t.kind === 'venta')[1]; par.otra = true; assert.ok(!tipos(s).includes('avisa:parecida'), 'ya dijiste que son dos'); delete par.otra; const q = V.separado(s), suma = q.reduce((t, x) => t + (x.valor ?? 0), 0); assert.deepEqual(q.map(x => `${x.inst}|${x.ticker}|${x.moneda}`).sort(), ['Ahorro|null|MXN', 'Bolsa|AAA|MXN', 'Bolsa|USD|USD', 'Bolsa|ZZZ|MXN', 'Bolsa|null|MXN']); assert.equal(q.find(x => x.ticker === 'ZZZ').costo, null); assert.ok(Math.abs(suma + 50 - C.patrimony(s, T).value) < .01); assert.equal(JSON.parse(foto).tx.length + 6, s.tx.length);
});
test('Lo que impide calcular se dice primero', () => { const s = conAAA(T); precio(s, 1, T); s.fx.USD = { rate: 20, date: T }; const t = C.addTx(s, { kind: 'compra', acc: 'b', ticker: 'AAA', qty: 1, amt: 5, date: T }); t.qty = Infinity; assert.deepEqual(tipos(s), ['bloquea:monto']); t.qty = 1; t.acc = 'nada'; assert.deepEqual(tipos(s), ['bloquea:cuenta']); t.acc = 'b'; t.date = '2026-13-45'; assert.deepEqual(tipos(s), ['bloquea:fecha']); });
test('Un dividendo en dólares anterior al depósito: los dólares y su costo son los correctos', () => {
  const s = mk(); s.tx = s.tx.filter(t => t.kind !== 'transfer'); C.addTx(s, { kind: 'posicion', cur: 'USD', acc: 'b', ticker: 'VOO', qty: 1, costUSD: 100, cost: 1800, valIni: 2000, valIniUSD: 110, amt: 0, date: '2026-08-01' }); C.addTx(s, { kind: 'dividendo', cur: 'USD', acc: 'b', ticker: 'VOO', usd: 10, feeUSD: 1, fx: 18, amt: 0, date: '2026-09-01' }); C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: 'b', amt: 1900, usd: 100, usdAt: 'to', date: '2026-10-01' });
  s.fx.USD = { rate: 20, date: T }; s.prices.VOO = { price: 120, cur: 'USD', date: T }; const c = C.heldAt(C.holdings(s, T), 'USD', 'b'); assert.equal(c.qty, 109); assert.equal(c.cost, 9 * 18 + 1900); assert.deepEqual(C.huecos(s), []); assert.deepEqual(tipos(s), []); assert.equal(C.patrimony(s, T).value, 50000 + 2180 + 2400);
});
