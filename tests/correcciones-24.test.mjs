// Defectos corregidos en la 2.4. Cada uno falla con la 2.3. Todo es inventado
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import * as Y from '../js/sync.js'; import * as B from '../js/reparto.js'; import * as H from '../js/choques.js';
import * as DI from '../js/distribucion.js'; import * as CI from '../js/cierre.js'; import { sana, ago } from './apoyo/sana.mjs';
const cp = x => JSON.parse(JSON.stringify(x)), near = (a, b, d = .02) => assert.ok(Math.abs(a - b) <= d, `${a} no es ${b}`); // la tarjeta corta el 5 y se paga el 25
const con = (o = {}) => sana({ caja: 50000, ahorro: 0, tarjeta: true, ...o }), compra = (s, amt, date, msi, x = {}) => C.addTx(s, { kind: 'gasto', cat: 'Electrónica', acc: 'k', amt, date, ...(msi ? { msi } : {}), ...x }), vuelve = (s, amt, date, x = {}) => C.addTx(s, { kind: 'reembolso', cat: 'Electrónica', acc: 'k', amt, date, ...x });
const HOY = '2026-12-29';

// ---------- Reembolsos de compras a meses ----------
test('Devolver completa una compra a meses deja todo como si no existiera', () => {
  const sin = con(), s = con(); compra(sin, 3000, '2026-12-20'); compra(s, 3000, '2026-12-20'); const t = compra(s, 12000, '2026-12-10', 12);
  for (const x of [{ de: t.id }, {}]) { const q = cp(s); vuelve(q, 12000, '2026-12-22', x); const a = C.available(q, HOY), b = C.available(sin, HOY); assert.equal(a.now, b.now); assert.equal(a.cardDebt, 3000); const c = C.cardStatus(q, 'k', HOY); assert.equal(c.msiPending, 0); assert.deepEqual(c.upcoming, []); assert.deepEqual(c.plans, []); }
});
test('Devolver con mensualidades ya cobradas no borra otra deuda que ya cortó', () => {
  const s = con(), t = compra(s, 12000, '2026-11-10', 12); compra(s, 5000, '2026-11-20'); // el corte del 5 de diciembre trae 1,000 + 5,000
  assert.equal(C.pagoTarjeta(s, 'k', '2026-12-20').amt, 6000); vuelve(s, 12000, '2026-12-15', { de: t.id });
  // De los 12,000, 11,000 cancelan lo que falta y 1,000 bajan lo cobrado: siguen los 5,000
  const c = C.cardStatus(s, 'k', '2026-12-20'); assert.equal(c.debt, 5000); assert.equal(c.toPay, 5000); assert.equal(C.pagoTarjeta(s, 'k', '2026-12-20').amt, 5000); assert.equal(C.pagoTarjeta(s, 'k', '2026-12-27').vencido.amt, 5000);
  assert.equal(C.cardStatus(s, 'k', '2026-12-14').toPay, 6000); // el día antes de la devolución no cambia
});
test('Una devolución parcial quita las últimas mensualidades y no suelta dinero', () => {
  const s = con(), t = compra(s, 12000, '2026-12-10', 12); vuelve(s, 2500, '2026-12-22', { de: t.id }); const c = C.cardStatus(s, 'k', HOY);
  assert.equal(c.debt, 9500); assert.equal(c.msiPending, 9500); assert.equal(c.msiNext, 1000); near(c.upcoming.reduce((a, u) => a + u.amt, 0), 9500); assert.equal(c.upcoming.length, 10); assert.equal(c.upcoming.at(-1).amt, 500); assert.equal(C.available(s, HOY).cardDebt, 1000);
});
test('Con dos compras iguales no adivina cuál devolviste; si la ligas, sí', () => {
  const s = con(), t = compra(s, 6000, '2026-12-10', 6); compra(s, 6000, '2026-12-11'); const a = cp(s), b = cp(s); vuelve(a, 6000, '2026-12-22'); vuelve(b, 6000, '2026-12-22', { de: t.id });
  assert.equal(C.planMsi(a, 'k').usado.size, 0); assert.equal(C.available(b, HOY).cardDebt, 6000); assert.deepEqual(C.porDevolver(s, 'k', HOY).map(x => x.queda), [6000, 6000]); assert.equal(C.porDevolver(b, 'k', HOY).length, 1);
});
test('Lo devuelto no deja gastos negativos en tu historial mensual', () => {
  const sin = con(), s = con(), t = compra(s, 3000, '2026-08-10', 3); vuelve(s, 3000, '2026-10-20', { de: t.id }); const a = B.record(sin, HOY).rows, b = B.record(s, HOY).rows; assert.deepEqual(b.map(r => r.expense), a.map(r => r.expense));
});
test('Al azar: la deuda se reparte exacta entre lo que cortó, lo del periodo y lo que falta', () => {
  let n = 7; const az = m => (n = (n * 48271) % 2147483647) % m, dia = i => C.addDays('2026-07-01', i);
  for (let j = 0; j < 150; j++) {
    const s = con(), l = []; for (let i = 0; i < 6; i++) { const d = az(150), msi = [0, 3, 6, 12][az(4)], amt = 100 * (5 + az(100)); l.push(compra(s, amt, dia(d), msi)); }
    for (const t of l) if (az(2)) vuelve(s, az(2) ? t.amt : 100 * (1 + az(t.amt / 100)), C.addDays(t.date, az(60)), { de: t.id });
    // Cuenta aparte: cada compra a meses paga sus mensualidades; lo devuelto cancela primero las últimas que faltaban ese día
    for (const d of ['2026-10-04', '2026-11-20', HOY]) { let falta = 0; for (const t of l) if (t.msi && t.date <= d) { let p = C.msiSchedule(s.accounts.find(a => a.id === 'k'), t).map(x => ({ ...x })); for (const r of s.tx.filter(r => r.de === t.id && r.date <= d)) { let x = r.amt; for (const y of p.filter(y => y.cut > r.date).reverse()) { const v = Math.min(x, y.amt); y.amt -= v; x -= v; } } falta += p.filter(y => y.cut > d).reduce((a, y) => a + y.amt, 0); }
      const c = C.cardStatus(s, 'k', d); near(c.msiPending, falta, .1); near(c.toPay + c.periodCharges, Math.max(0, c.debt - c.msiPending), Math.max(.1, c.toPay)); near(c.upcoming.reduce((a, u) => a + u.amt, 0), falta, .1); }
  }
});

// ---------- Ventas del negocio ----------
const negocio = () => { const s = sana(); s.accounts.push({ id: 'n', name: 'Negocio inventado', type: 'negocio', block: 'negocio' }); let m = C.monthOf(HOY); for (let i = 0; i < 6; i++) { m = C.prevMonth(m); C.addTx(s, { kind: 'ingreso', cat: 'Negocio – utilidades', acc: 'n', amt: 20000, date: m + '-05' }); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', acc: 'n', amt: 12000, date: m + '-06' }); } return s; };
test('Las ventas y los gastos del negocio no son tuyos', () => {
  const s = negocio(), a = C.monthStats(s, '2026-11'), b = C.monthStats(sana(), '2026-11'); for (const k of ['income', 'expense', 'net', 'need', 'rate']) assert.equal(a[k], b[k], k); const h = B.record(s, HOY), g = B.record(sana(), HOY); assert.deepEqual(h.income, g.income); assert.deepEqual(h.sources, g.sources); assert.equal(h.biggest.amt, g.biggest.amt);
  assert.equal(C.balances(s).n, 48000); // el saldo del negocio sí las lleva
});
test('Lo que te pagas y entra a tu cuenta sí cuenta, una vez', () => { const s = negocio(); C.addTx(s, { kind: 'ingreso', cat: 'Negocio – sueldo', acc: 'd', amt: 3000, date: '2026-11-15' }); assert.equal(C.monthStats(s, '2026-11').income, 13000); });
test('Un fijo del negocio no aparta tu dinero ni promete ingresos', () => {
  const s = negocio(), a = C.available(s, HOY); for (const [id, kind, amt] of [['v', 'ingreso', 9000], ['r', 'gasto', 4000]]) s.recurring.push({ id, name: id, kind, amt, cat: kind === 'ingreso' ? 'Negocio – utilidades' : 'Vivienda', acc: 'n', active: true, freq: 'monthly', day: 30, start: ago(90) }); const b = C.available(s, HOY); assert.equal(b.now, a.now); assert.equal(b.projected, a.projected); assert.equal(B.fixed(s, 'ingreso', HOY), null);
});

// ---------- Sincronización ----------
const real = Date.now; let reloj = Date.parse('2027-02-10T12:00:00Z');
const mundo = () => { const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01'; s.accounts = [{ id: 'a', name: 'A', type: 'debito', block: 'cotidiano', upd: 1 }]; const t = C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 500, acc: 'a', date: '2026-12-02', desc: 'Prueba' }); s.savedAt = 1; return { id: t.id, A: { S: s, p: cp(s) }, B: { S: cp(s), p: cp(s) } }; };
const haz = (d, f, ms = 60000) => { reloj += ms; Date.now = () => reloj; try { f(d.S); C.stampChanges(d.p, d.S); d.S.savedAt = reloj; d.p = cp(d.S); } finally { Date.now = real; } }, une = (a, b) => { const antes = [cp(a.S), cp(b.S)], x = Y.merge(a.S, b.S), y = Y.merge(b.S, a.S); assert.ok(Y.same(x, y), 'los dos quedan iguales'); for (const d of [a, b]) { d.S = cp(x); d.p = cp(x); } for (const d of antes) assert.ok(Y.same(Y.merge(cp(x), d), x), 'volver a unir no cambia nada'); return x; }, bal = s => C.balances(s).a;
test('Recuperar un movimiento gana a un borrado que no lo sabía, y se avisa', () => {
  const { id, A, B } = mundo(); haz(A, s => C.deleteTx(s, id)); haz(A, s => C.restoreTx(s, id)); haz(B, s => C.deleteTx(s, id)); const viejoB = cp(B), x = une(A, B); assert.equal(bal(x), -500); const l = H.lista(x); assert.equal(l.length, 1); assert.equal(l[0].quedo, 'sigue registrado'); assert.equal(l[0].otro, 'eliminado');
  assert.equal(bal(Y.merge(cp(x), viejoB.S)), -500); // llega otra vez la copia vieja: no lo quita
  haz(A, s => H.usaOtro(s, l[0].k)); const y = une(A, B); assert.equal(bal(y), 0); assert.equal(H.lista(y).length, 0); // y se puede elegir el otro
});
test('Borrar sabiendo que se recuperó sí lo borra, sin avisos', () => { const { id, A, B } = mundo(); haz(A, s => C.deleteTx(s, id)); haz(A, s => C.restoreTx(s, id)); une(A, B); haz(B, s => C.deleteTx(s, id)); const x = une(A, B); assert.equal(bal(x), 0); assert.equal(H.lista(x).length, 0); });
test('Borrar en uno y editar en el otro se avisa, gane quien gane', () => {
  for (const borraDespues of [true, false]) { const { id, A, B } = mundo(), ed = () => haz(A, s => C.updateTx(s, id, { amt: 800 })), bo = () => haz(B, s => C.deleteTx(s, id)); borraDespues ? (ed(), bo()) : (bo(), ed()); const x = une(A, B); assert.equal(bal(x), borraDespues ? 0 : -800); assert.equal(H.lista(x).length, 1); if (borraDespues) { haz(A, s => H.usaOtro(s, H.lista(s)[0].k)); assert.equal(bal(une(A, B)), -800); } }
});
test('Un borrado de una versión anterior se decide como siempre', () => { const { id, A, B } = mundo(); haz(A, s => C.deleteTx(s, id)); haz(A, s => C.restoreTx(s, id)); haz(B, s => C.deleteTx(s, id)); for (const t of B.S.tx) delete t.horas; const x = une(A, B); assert.equal(bal(x), 0); });
test('Editar segundos después de restaurar también se avisa', () => {
  const { A, B } = mundo(); for (const d of [A, B]) { d.S.recurring = [{ id: 'r', name: 'Renta', kind: 'gasto', amt: 5000, cat: 'Vivienda', acc: 'a', active: true, freq: 'monthly', day: 1, upd: 5 }]; d.S.budgets = { Comida: 1000 }; d.p = cp(d.S); }
  haz(A, s => { s.recurring[0].name = 'Renta nueva'; }); haz(A, s => { s.resetAt = reloj; s.recurring[0].name = 'Renta'; s.recurring[0].amt = 5100; });
  haz(A, s => { s.recurring[0].amt = 6000; s.budgets = { Comida: 2000 }; }, 1500); haz(B, s => { s.recurring[0].amt = 7000; s.budgets = { Comida: 3000 }; });
  const x = une(A, B); assert.equal(x.recurring[0].amt, 7000); assert.equal(H.lista(x).length, 2, JSON.stringify(H.lista(x)));
});
test('Restaurar sin editar después no inventa avisos', () => { const { A, B } = mundo(); for (const d of [A, B]) { d.S.budgets = { Comida: 1000 }; d.p = cp(d.S); } haz(A, s => { s.resetAt = reloj; s.budgets = { Comida: 900 }; }); haz(B, s => { s.budgets = { Comida: 3000 }; }); assert.equal(H.lista(une(A, B)).length, 0); });
test('Dividir una compra después de devolver una parte no borra el reembolso', () => { const { id, A, B } = mundo(); haz(A, s => C.addTx(s, { kind: 'reembolso', cat: 'Comida', amt: 100, acc: 'a', date: '2026-12-05', de: id })); une(A, B); haz(B, s => { const t = s.tx.find(q => q.id === id); C.updateTx(s, id, { amt: 300, grp: 'g1' }); C.addTx(s, { ...t, id: 'parte', hist: undefined, horas: undefined, amt: 200, grp: 'g1', de: id }); }); assert.equal(bal(une(A, B)), -400); });
test('Al azar, 3 dispositivos: terminan iguales y ningún borrado se decide en silencio', () => {
  let cruces = 0; const hora = q => Math.max(q.upd || 0, q.ts || 0, q.del || 0);
  try { for (let sd = 0; sd < 150; sd++) {
    let n = sd * 7919 + 1, t = 18e11; const az = m => (n = (n * 48271) % 2147483647) % m; Date.now = () => t;
    const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01'; s.accounts = [{ id: 'a', name: 'A', type: 'debito', block: 'cotidiano', upd: 1 }]; s.savedAt = 1;
    const ids = [0, 1].map(i => C.addTx(s, { kind: 'gasto', cat: 'X', amt: 10 + i, acc: 'a', date: '2026-12-02' }).id), D = [0, 1, 2].map(() => ({ S: cp(s), p: cp(s) })), de = (w, id) => w.tx.find(q => q.id === id); let nube = cp(s);
    const sube = d => { const m = Y.merge(cp(d.S), cp(nube)); assert.ok(Y.same(m, Y.merge(cp(nube), cp(d.S))), 'el orden no importa ' + sd); for (const o of [d.S, nube]) assert.ok(Y.same(Y.merge(cp(m), cp(o)), m), 'volver a unir no cambia nada ' + sd);
      for (const id of ids) { const a = de(d.S, id), b = de(nube, id); if (!a.del !== !b.del && !a.horas?.includes(hora(b)) && !b.horas?.includes(hora(a))) { cruces++; assert.ok(Object.keys(m.wealth.cfg).some(k => k.startsWith(`choque:tx:${id}:del`)), 'se avisa ' + sd); } } d.S = cp(m); d.p = cp(m); nube = cp(m); };
    for (let i = 0; i < 30; i++) { t += 1000 + az(5e4); const d = D[az(3)], id = ids[az(2)], q = az(6); if (q < 2) { sube(d); continue; } if (de(d.S, id).del) C.restoreTx(d.S, id); else if (q < 4) C.deleteTx(d.S, id); else C.updateTx(d.S, id, q === 4 ? { amt: 1 + az(500) } : { cat: 'Y' + az(9) }); C.stampChanges(d.p, d.S); d.S.savedAt = t; d.p = cp(d.S); }
    for (let r = 0; r < 3; r++) D.forEach(sube); assert.ok(Y.same(D[0].S, D[1].S) && Y.same(D[1].S, D[2].S));
  } } finally { Date.now = real; } assert.ok(cruces > 200, String(cruces));
});

// ---------- Lo que encontró la revisión independiente ----------
const renta = (s, acc = 'd') => s.recurring.push({ id: 're', name: 'Renta', kind: 'gasto', amt: 8000, cat: 'Vivienda', acc, active: true, freq: 'monthly', day: 28, start: '2026-12-01' });
test('Tu renta pagada desde el negocio no queda vencida', () => { const s = negocio(); renta(s); C.addTx(s, { kind: 'gasto', cat: 'Vivienda', acc: 'n', amt: 8000, date: '2026-12-28', recur: 're', due: '2026-12-28' }); assert.equal(C.available(s, HOY).lateExp, 0); assert.deepEqual(C.overdueRecurring(s, HOY), []); assert.deepEqual(DI.pagosPorVenir(s, HOY, '2027-01-20').list.filter(p => p.vencido), []); });
test('Un fijo del negocio vencido no aparece como tuyo en ninguna sección', () => { const s = negocio(); renta(s, 'n'); s.recurring.push({ id: 'v', name: 'Ventas', kind: 'ingreso', amt: 9000, cat: 'Negocio – utilidades', acc: 'n', active: true, freq: 'monthly', day: 31, start: '2026-12-01' }); assert.equal(C.available(s, HOY).lateExp, 0); assert.deepEqual(C.overdueRecurring(s, HOY), []); assert.deepEqual(CI.cierre(s, HOY).compromisos.entra, []); });
test('Una tarjeta marcada como del negocio sigue siendo tu deuda y tu gasto', () => { const s = con(); s.accounts.find(a => a.id === 'k').block = 'negocio'; const a = C.available(s, HOY).now, g = C.monthStats(s, '2026-12').expense; compra(s, 7000, '2026-12-10'); assert.equal(C.available(s, HOY).now, a - 7000); assert.equal(C.monthStats(s, '2026-12').expense, g + 7000); });
test('Un reembolso ligado cuenta aunque su fecha quedó antes de la compra', () => { const s = con(), t = compra(s, 12000, '2026-12-10', 12); compra(s, 9000, '2026-12-20'); vuelve(s, 12000, '2026-12-09', { de: t.id }); assert.equal(C.available(s, HOY).cardDebt, 9000); });
test('Con miles de movimientos y muchos reembolsos, leer una tarjeta sigue siendo rápido', () => { const s = con(), p = []; for (let i = 0; i < 5000; i++) p.push(compra(s, 50 + i % 900, C.addDays('2024-01-01', i % 1090), i % 60 ? 0 : 12)); for (let i = 0; i < 200; i++) { const t = p[i * 23]; vuelve(s, t.amt, C.addDays(t.date, 3), { de: t.id }); } const t0 = performance.now(); C.pagoTarjeta(s, 'k', HOY); assert.ok(performance.now() - t0 < 1500); });
test('Meses en uno y otra cuenta en el otro: no se mezclan y se puede elegir', () => { const { id, A, B } = mundo(); for (const d of [A, B]) { d.S.accounts.push({ id: 'k', name: 'K', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25, upd: 1 }); d.S.tx[0].acc = 'k'; d.p = cp(d.S); } haz(A, s => C.updateTx(s, id, { msi: 12 })); haz(B, s => C.updateTx(s, id, { acc: 'a' })); const x = une(A, B); assert.deepEqual([x.tx[0].acc, x.tx[0].msi], ['a', undefined]); const [q] = H.lista(x); assert.equal(q.otro, 'K a 12 meses'); haz(A, s => H.usaOtro(s, q.k)); const y = une(A, B); assert.deepEqual([y.tx[0].acc, y.tx[0].msi, H.lista(y).length], ['k', 12, 0]); });
test('La recuperación no se olvida aunque el otro lo haya editado antes de borrarlo', () => { const { id, A, B } = mundo(); let nube = cp(A.S); const sube = d => { d.S = Y.merge(cp(d.S), cp(nube)); d.p = cp(d.S); nube = cp(d.S); }; haz(A, s => C.deleteTx(s, id)); haz(A, s => C.restoreTx(s, id)); haz(B, s => C.updateTx(s, id, { cat: 'Hogar' })); sube(B); sube(A); haz(B, s => C.deleteTx(s, id)); sube(B); sube(A); assert.equal(bal(A.S), -500); assert.equal(H.lista(A.S).length, 1); });
test('El aviso dice lo que hay hoy, no lo que había al cruzarse', () => { const { id, A, B } = mundo(); haz(A, s => C.updateTx(s, id, { amt: 200 })); haz(B, s => C.updateTx(s, id, { amt: 300 })); une(A, B); haz(B, s => C.updateTx(s, id, { amt: 555 })); const x = une(A, B), [q] = H.lista(x); assert.deepEqual([q.quedo, q.otro], ['$555', '$200']); });
test('Un gasto parecido del negocio no paga tu fijo, ni un fijo del negocio se queda con tu pago', () => {
  const a = negocio(), hoy = C.available(a, HOY).now; renta(a); C.addTx(a, { kind: 'gasto', cat: 'Vivienda', acc: 'n', amt: 8000, date: '2026-12-28' }); assert.equal(C.available(a, HOY).now, hoy - 8000);
  const b = negocio(); renta(b); b.recurring.push({ id: 'aa', name: 'Local', kind: 'gasto', amt: 8000, cat: 'Vivienda', acc: 'n', active: true, freq: 'monthly', day: 28, start: '2026-12-01' }); C.addTx(b, { kind: 'gasto', cat: 'Vivienda', acc: 'd', amt: 8000, date: '2026-12-28' }); assert.equal(C.available(b, HOY).lateExp, 0); assert.equal(C.available(b, HOY).now, hoy - 8000);
});
test('Conservar que se recuperó cambia la hora: así una versión anterior no lo quita y no se sube sin fin', () => { const { id, A, B } = mundo(); haz(A, s => C.deleteTx(s, id)); haz(A, s => C.restoreTx(s, id)); haz(B, s => C.updateTx(s, id, { cat: 'Hogar' })); const antes = B.S.tx[0].upd, x = une(A, B); assert.ok(x.tx[0].rec > 0); assert.ok(x.tx[0].upd > antes); });
