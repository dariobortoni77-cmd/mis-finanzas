// Registro permanente de precios: recepción real, correcciones, respaldo, restauración, dos dispositivos y reloj. Datos inventados
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as P from '../js/motores/precios.js'; import * as G from '../js/motores/registro.js'; import * as N from '../js/motores/norte.js'; import * as V from '../js/vault.js'; import { merge, keepHistory } from '../js/sync.js'; import { reloj } from './apoyo/anio.mjs';
const cp = x => JSON.parse(JSON.stringify(x)), dia = (s, k, d) => P.historial(s).precios[k]?.find(x => x.d === d), ofi = (s, k) => (P.oficial(P.historial(s), C.todayStr()).precios[k] || []).map(x => [x.d, x.p, x.k]);
const mk = d => { reloj(d); const s = C.emptyState(); s.setupDone = true; s.created = d; s.accounts.push({ id: 'b', name: 'Bolsa', type: 'inversion', block: 'patrimonio', upd: 1 }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 50000, date: d }); guarda(s, () => {}); return s; };
// Lo mismo que hace la app al guardar: registra, sella los cambios y pone la hora
const guarda = (s, f, dev = 'd1') => { const antes = cp(s); f(s); const r = P.alGuardar(s, dev); C.stampChanges(antes, s); s.savedAt = Date.now(); return r; };
const escribe = (s, p, d = C.todayStr(), dev = 'd1') => guarda(s, s => { s.prices.AAA = { price: p, cur: 'MXN', date: d }; }, dev);

test('Cada precio escrito queda con su hora, su dispositivo y su huella; guardar otra cosa no agrega nada', () => {
  const s = mk('3001-01-05'), t = Date.now(); assert.deepEqual(escribe(s, 10), ['AAA']); const [r] = G.filas(s); assert.ok(r.r >= t && r.r <= Date.now()); assert.deepEqual([r.clave, r.d, r.p, r.c, r.q, r.k, r.duda], ['AAA', '3001-01-05', 10, 'MXN', 'd1', '3001-01-05', null]);
  const antes = G.filas(s).length; guarda(s, s => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 1, date: '3001-01-05' })); reloj('3001-01-20'); guarda(s, () => {}); assert.equal(G.filas(s).length, antes); assert.deepEqual(ofi(s, 'AAA'), [['3001-01-05', 10, '3001-01-05']]);
});
test('Registrar no cambia saldos, precios ni movimientos', () => { const s = mk('3001-02-05'); s.prices.AAA = { price: 10, cur: 'MXN', date: '3001-02-05' }; const q = ({ wealth, log, ...x }) => JSON.stringify(x), a = q(s); P.alGuardar(s, 'd1'); assert.equal(q(s), a); });
test('Una falla al registrar nunca impide guardar', () => { const s = mk('3001-02-06'); Object.defineProperty(s, 'prices', { get() { throw new Error('x'); } }); assert.deepEqual(P.alGuardar(s, 'd1'), []); });
test('Corregir conserva lo anterior y no reescribe cuándo se supo', () => {
  const s = mk('3001-03-05'); escribe(s, 10); reloj('3001-03-25'); assert.deepEqual(P.corrige(s, 'AAA', { date: '3001-03-05', price: 12, cur: 'MXN', motivo: 'Estado de cuenta' }).errs, []); const l = G.filas(s); assert.deepEqual(l.map(r => [r.p, r.k, r.m || 0]), [[10, '3001-03-05', 0], [12, '3001-03-25', 1]]); assert.equal(l[1].co, 'Estado de cuenta');
  assert.equal(dia(s, 'AAA', '3001-03-05').p, 12); assert.equal(P.comoSeSabia(P.historial(s), '3001-03-10').precios.AAA[0].p, 10, 'ese día se sabía 10'); guarda(s, () => {}); assert.equal(dia(s, 'AAA', '3001-03-05').p, 12, 'volver a guardar no deshace la corrección'); assert.equal(G.filas(s).length, 2);
  // Confirmar a mano el mismo precio también queda
  P.corrige(s, 'AAA', { date: '3001-03-05', price: 12, cur: 'MXN', motivo: 'Lo revisé otra vez' }); assert.deepEqual(G.filas(s).map(r => r.co || null), [null, 'Estado de cuenta', 'Lo revisé otra vez']);
});
test('Con el reloj atrasado, un precio viejo no pasa por recién publicado', () => {
  const s = mk('3001-04-20'); N.inicia(s, 'd1'); escribe(s, 10); const r = N.recomienda(s, 'd1', { accion: 'compra', ticker: 'AAA', cur: 'MXN', qty: 1, vigencia: '3001-05-20', tesis: 'x' }); assert.deepEqual(r.errs, []); reloj('3001-05-10'); guarda(s, () => {}); const real = Date.now();
  reloj('3001-04-22'); assert.ok(G.relojAtrasado(s)); escribe(s, 11); const f = G.filas(s).at(-1); assert.equal(f.duda, 'reloj'); assert.ok(Date.now() < real); reloj('3001-05-11'); assert.deepEqual(ofi(s, 'AAA').map(x => x[1]), [10]); assert.deepEqual(N.procesa(s, 'd1'), []); assert.equal(dia(s, 'AAA', '3001-04-22').p, 11, 'se ve, pero no ejecuta'); assert.equal(G.revisa(s).sinHora, 1);
  guarda(s, () => {}); assert.ok(G.filas(s).some(x => x.p === 11 && !x.duda && x.k === '3001-05-11'), 'con el reloj bien, consta desde hoy'); assert.deepEqual(N.procesa(s, 'd1'), [], 'y ya es tarde');
});
test('Una fila cambiada a mano no cuenta, ni ensucia al unir', () => {
  const s = mk('3001-06-01'); reloj('3001-06-28'); escribe(s, 10, '3001-06-05'); const bien = cp(s), k = Object.keys(s.wealth.cfg).find(i => i.startsWith('reg:AAA:3001-06')), f = s.wealth.cfg[k].v.l[0]; f.k = '3001-06-05'; assert.equal(G.filas(s)[0].duda, 'alterada'); assert.equal(G.revisa(s).ok, false); assert.deepEqual(ofi(s, 'AAA'), []);
  for (const m of [merge(cp(s), cp(bien)), merge(cp(bien), cp(s))]) assert.deepEqual(ofi(m, 'AAA'), [['3001-06-05', 10, '3001-06-28']]);
});
test('Adelantar la fecha conocida en los demás lugares donde hay precios tampoco sirve', () => {
  const s = mk('3001-07-01'); reloj('3001-07-28'); escribe(s, 10, '3001-07-05'); for (const [k, x] of Object.entries(s.wealth.cfg)) { if (k.startsWith('px:')) x.v.k = '3001-07-05'; if (k.startsWith('pxr:')) for (const r of x.v.l) r[4] = '3001-07-05'; } s.stamps['prices/AAA'] = Date.parse('3001-07-05T18:00:00Z'); assert.deepEqual(ofi(s, 'AAA'), [['3001-07-05', 10, '3001-07-28']]); assert.equal(dia(s, 'AAA', '3001-07-05').v, undefined, 'ni aparece como otra versión');
  for (const k of Object.keys(s.wealth.cfg)) if (k.startsWith('reg:')) delete s.wealth.cfg[k]; assert.deepEqual(ofi(s, 'AAA'), []); assert.equal(dia(s, 'AAA', '3001-07-05').p, 10, 'el precio se sigue viendo');
});
test('Respaldo cifrado: crear, abrir y restaurar conserva cada recepción; lo registrado después del respaldo tampoco se pierde', async () => {
  const s = mk('3002-01-05'); escribe(s, 10); const archivo = await V.makeBackup(cp(s), 'clave de prueba 1'), d = await V.readBackup(typeof archivo === 'string' ? archivo : JSON.stringify(archivo), 'clave de prueba 1'); reloj('3002-01-15'); escribe(s, 12); const antes = ofi(s, 'AAA');
  reloj('3002-02-01'); const r = keepHistory(cp(d), s); r.resetAt = C.now(); guarda(r, () => {}); for (const x of antes) assert.ok(ofi(r, 'AAA').some(y => String(y) === String(x)), String(x)); assert.equal(r.prices.AAA.price, 10, 'el precio vigente sí es el del respaldo'); assert.equal(G.filas(r).filter(x => x.p === 10).length, 1, 'restaurar no vuelve a registrar');
  // Teléfono nuevo: no hay nada que conservar
  const n = mk('3002-02-02'); n.setupDone = false; assert.deepEqual(ofi(keepHistory(cp(d), C.emptyState()), 'AAA'), [['3002-01-05', 10, '3002-01-05']]);
  // Borrado total: no vuelve
  const w = C.emptyState(); w.resetAt = C.now(); w.wealth.cfg.wiped = { v: w.resetAt, upd: w.resetAt }; for (const m of [merge(cp(w), cp(r)), merge(cp(r), cp(w))]) assert.equal(G.filas(m).length, 0);
});
test('Un precio que solo venía en el respaldo se sabe desde que se restaura, no desde su fecha', () => { const v = mk('3002-03-05'); v.prices.AAA = { price: 10, cur: 'MXN', date: '3002-03-05' }; C.stampChanges(mk('3002-03-05'), v); const s = mk('3002-04-20'), r = keepHistory(cp(v), s); r.resetAt = C.now(); guarda(r, () => {}); assert.deepEqual(ofi(r, 'AAA'), [['3002-03-05', 10, '3002-04-20']]); });
test('Dos dispositivos sin conexión: se juntan todas las filas, en cualquier orden, y volver a unir no cambia nada', () => {
  const o = mk('3003-01-02'), A = cp(o), B = cp(o); reloj('3003-01-05'); escribe(A, 10, undefined, 'a'); escribe(B, 10, '3003-01-05', 'b'); reloj('3003-01-06'); escribe(B, 11, undefined, 'b'); reloj('3003-01-07'); escribe(A, 12, undefined, 'a');
  const x = merge(cp(A), cp(B)), y = merge(cp(B), cp(A)); assert.deepEqual(G.filas(x), G.filas(y)); assert.equal(G.filas(x).length, 4); assert.deepEqual(ofi(x, 'AAA').map(q => q[1]), [10, 11, 12]); assert.deepEqual(G.filas(merge(cp(x), cp(y))), G.filas(x));
});
test('Un dispositivo restaura mientras el otro sigue registrando: no se pierde ninguna recepción ni se adelanta', () => {
  const o = mk('3003-02-02'), A = cp(o), B = cp(o); reloj('3003-02-05'); escribe(B, 10, undefined, 'b'); reloj('3003-02-10'); const R = keepHistory(cp(o), A); R.resetAt = C.now(); guarda(R, () => {}); reloj('3003-02-12'); escribe(B, 12, undefined, 'b');
  for (const m of [merge(cp(R), cp(B)), merge(cp(B), cp(R))]) { assert.deepEqual(ofi(m, 'AAA'), [['3003-02-05', 10, '3003-02-05'], ['3003-02-12', 12, '3003-02-12']]); assert.deepEqual(G.filas(merge(cp(m), cp(B))), G.filas(m)); }
});
test('Después de las 18:00 en México el día sigue siendo el de hoy', () => { assert.equal(G.diaMx(Date.UTC(2026, 11, 2, 0, 31)), '2026-12-01'); });
test('Tamaño: un año con 10 inversiones escritas cada semana', () => { const s = mk('3004-01-02'); for (let i = 0; i < 52; i++) { const d = C.addDays('3004-01-03', i * 7); reloj(d); guarda(s, s => { for (let j = 0; j < 10; j++) s.prices['T' + j] = { price: 100 + i + j / 7, cur: 'USD', date: d }; }); } const kb = JSON.stringify(Object.entries(s.wealth.cfg).filter(([k]) => k.startsWith('reg:'))).length / 1024; console.log('    registro:', Math.round(kb), 'KB al año'); assert.equal(G.filas(s).length, 520); assert.ok(kb < 90, kb); });
// Hallazgos de Infraestructura
test('Corregir varias veces el mismo día: manda la última, también al volver a un precio anterior', () => {
  for (const [y, otroDia] of [[3301, false], [3302, true]]) { const s = mk(`${y}-01-14`), f = `${y}-01-14`, o = []; escribe(s, 91); reloj(`${y}-01-25`); [150, 110, 150, 91, 110].forEach((p, i) => { if (otroDia) reloj(`${y}-02-0${i + 1}`); P.corrige(s, 'AAA', { date: f, price: p, cur: 'MXN', motivo: 'x' }); o.push(dia(s, 'AAA', f).p); }); assert.deepEqual(o, [150, 110, 150, 91, 110]); assert.equal(G.filas(s).length, 6); assert.equal(P.comoSeSabia(P.historial(s), `${y}-01-20`).precios.AAA[0].p, 91); assert.equal(dia(merge(cp(s), cp(s)), 'AAA', f).p, 110); }
  // Datos anteriores al registro: mismo resultado
  const s = mk('3303-01-14'); escribe(s, 91); reloj('3303-01-25'); for (const p of [150, 110]) P.corrige(s, 'AAA', { date: '3303-01-14', price: p, cur: 'MXN', motivo: 'x' }); for (const k of Object.keys(s.wealth.cfg)) if (k.startsWith('reg:')) delete s.wealth.cfg[k]; assert.equal(dia(s, 'AAA', '3303-01-14').p, 110);
});
test('Una corrección tuya que crea un salto se dice, conserva lo congelado y deshacerla devuelve la pérdida', () => {
  const s = mk('3304-01-02'); N.inicia(s, 'd1'); escribe(s, 100); const r = N.recomienda(s, 'd1', { accion: 'compra', ticker: 'AAA', cur: 'MXN', qty: 10, vigencia: '3304-02-01', tesis: 'x' }); assert.deepEqual(r.errs, []); const paso = (d, p) => { reloj(d); escribe(s, p); N.actualiza(s, 'd1'); };
  paso('3304-01-05', 100); paso('3304-01-12', 91); paso('3304-01-20', 80); paso('3304-01-27', 68); paso('3304-02-02', 56); const b = N.balance(s); assert.equal(b.todas.medidas, 1); assert.ok(b.todas.resultado < -430); const congeladas = s.wealth.journal.filter(e => e.type === 'norte_evaluacion').length; assert.ok(congeladas > 0);
  const c = p => P.corrige(s, 'AAA', { date: '3304-01-12', price: p, cur: 'MXN', motivo: 'dedazo' }); c(150); N.actualiza(s, 'd1'); const m = N.balance(s); assert.deepEqual([m.todas.medidas, m.fuera.porMotivo.saltoPorConfirmar, m.fuera.siReales], [0, 1, b.todas.resultado]); assert.deepEqual(m.fuera.lista[0].corregido, { fecha: '3304-01-12', antes: 91, ahora: 150 }); assert.match(m.fuera.lista[0].por, /lo corregiste tú: antes decía 91/); assert.match(m.avisos.join(' '), /En 1 pendiente el salto aparece junto a un precio que corregiste tú/); assert.ok(s.wealth.journal.filter(e => e.type === 'norte_evaluacion').length >= congeladas);
  c(91); const z = N.balance(s); assert.deepEqual([z.todas.medidas, z.todas.resultado, z.fuera.total], [1, b.todas.resultado, 0]);
});
