// La sesión de Norte sin pantalla: contraseña, pestañas, falta de espacio, respaldos y dos dispositivos con una nube ficticia
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/core.js'; import { crea } from '../js/norte/sesion.js'; import { memoria } from '../js/panel/modo.js'; import { nube } from './apoyo/nube-prueba.js';
const CL = 'contraseña de prueba', P = 'norte-prueba/estado', ejemplo = () => { const s = C.emptyState(); s.setupDone = true; s.accounts = [{ id: 'z', name: 'Inventada', type: 'debito', block: 'cotidiano' }]; return s; };
const arma = (o = {}) => { const donde = o.donde || memoria(), l = []; const n = crea({ donde, demo: memoria(), ejemplo, avisa: q => l.push(q), red: o.red || null }); return Object.assign(n, { donde, l }); };
const siembra = async n => { const s = n.S(); s.setupDone = true; s.accounts.push({ id: 'a', name: 'Banco Prisma', type: 'debito', block: 'cotidiano' }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'a', amt: 1000, date: C.addDays(C.todayStr(), -3) }); await n.guarda(); };
const gasta = async (n, amt) => { C.addTx(n.S(), { kind: 'gasto', acc: 'a', cat: 'Comida', amt, date: C.todayStr() }); await n.guarda(); }, gastos = n => C.liveTx(n.S()).filter(t => t.kind === 'gasto').map(t => t.amt).sort((a, b) => a - b), saldo = n => C.balances(n.S()).a;

test('Poner contraseña cifra lo guardado; sin ella no se abre ni se escribe', async () => {
  const n = arma(); await siembra(n); assert.match(n.donde.getItem(P), /Banco Prisma/); await assert.rejects(n.protege('corta'), /10/); await n.protege(CL); assert.doesNotMatch(n.donde.getItem(P), /Prisma|1000/); await gasta(n, 50);
  const o = arma({ donde: n.donde }); assert.ok(o.cerrada()); assert.equal(o.S().accounts.length, 0); const antes = n.donde.getItem(P); await assert.rejects(async () => o.guarda(), /bloqueado/); assert.equal(n.donde.getItem(P), antes);
  await assert.rejects(o.desbloquea('otra contraseña'), /incorrecta/i); assert.ok(o.cerrada()); await o.desbloquea(CL); assert.equal(saldo(o), 950); o.cierra(); assert.equal(o.S().accounts.length, 0); assert.ok(o.cerrada()); assert.ok(o.l.includes('cerrada'));
});
test('Sin espacio, cifrado: vuelve a lo guardado, lo dice, y después funciona', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); const pon = n.donde.setItem; n.donde.setItem = () => { throw new Error('lleno'); }; await assert.rejects(gasta(n, 70), /No se pudo guardar/); assert.equal(saldo(n), 1000); n.donde.setItem = pon; await gasta(n, 71); assert.deepEqual(gastos(n), [71]);
});
test('Si falta espacio al poner la contraseña, todo queda como estaba', async () => {
  const n = arma(); await siembra(n); const antes = n.donde.getItem(P), pon = n.donde.setItem; let c = 0; n.donde.setItem = (k, v) => { if (k === P && ++c === 1) throw new Error('lleno'); return pon(k, v); }; await assert.rejects(n.protege(CL), /espacio/); n.donde.setItem = pon; assert.equal(n.donde.getItem(P), antes); assert.equal(n.protegido(), false); await gasta(n, 5); assert.equal(saldo(n), 995);
});
test('Dos pestañas cifradas: guardar a la vez, con aviso tarde o sin aviso, conserva todo', async () => {
  const a = arma(); await siembra(a); await a.protege(CL); const b = arma({ donde: a.donde }); await b.desbloquea(CL);
  for (let i = 0; i < 6; i++) { await Promise.all([gasta(a, 100 + i), gasta(b, 200 + i)]); const t = a.donde.getItem(P); await Promise.all([a.llega(P, t), b.llega(P, t)]); await Promise.all([a.llega(P, a.donde.getItem(P)), b.llega(P, a.donde.getItem(P))]); }
  const c = arma({ donde: a.donde }); await c.desbloquea(CL); assert.equal(gastos(c).length, 12); assert.deepEqual(gastos(a), gastos(c)); assert.deepEqual(gastos(b), gastos(c));
});
test('Lo cifrado que se dañó no se pisa', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); const malo = n.donde.getItem(P).replace(/"ct":"..../, '"ct":"AAAA'); n.donde.setItem(P, malo); await assert.rejects(gasta(n, 9), /no se puede leer/); assert.equal(n.donde.getItem(P), malo); const o = arma({ donde: n.donde }); await assert.rejects(o.desbloquea(CL), /no se puede leer/); assert.equal(n.donde.getItem(P), malo); assert.ok(o.cerrada());
});
test('La demostración no toca lo tuyo; al volver sigue abierto y recibe lo que llegó mientras tanto', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); const antes = n.donde.getItem(P); n.cambiaModo('demo'); assert.equal(n.S().accounts[0].name, 'Inventada'); await n.guarda(); assert.equal(n.donde.getItem(P), antes); assert.throws(() => n.respalda('12345678'), /demostración/); await assert.rejects(n.conecta({}), /disponible|demostración/i);
  const b = arma({ donde: n.donde }); await b.desbloquea(CL); await gasta(b, 33); n.cambiaModo('normal'); await n.turno(() => 0); assert.equal(n.cerrada(), false); assert.deepEqual(gastos(n), [33]);
});
test('Respaldo y restauración, con vuelta atrás; clave equivocada, archivo dañado o de la demostración no tocan nada', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); await gasta(n, 10); const r = await n.respalda('clave respaldo'); await gasta(n, 20); const antes = n.donde.getItem(P);
  await assert.rejects(n.restaura(r, 'otra clave x'), /incorrecta/i); await assert.rejects(n.restaura(r.slice(0, -30), 'clave respaldo')); const d = arma(); d.cambiaModo('demo'); const V = await import('../js/vault.js'); await assert.rejects(n.restaura(await V.makeBackup(d.S(), 'clave respaldo'), 'clave respaldo'), /demostración/); assert.equal(n.donde.getItem(P), antes);
  await n.restaura(r, 'clave respaldo'); assert.deepEqual(gastos(n), [10]); assert.doesNotMatch(n.donde.getItem('norte-prueba/previa'), /Prisma/); await n.vuelvePrevia(); assert.deepEqual(gastos(n), [10, 20]); assert.equal(n.hayPrevia(), false);
});
test('Dos dispositivos con la nube ficticia: conflicto al subir, sin internet y restauración', async () => {
  const z = nube(), A = arma({ red: z.red }), cfg = { owner: 'prueba', repo: 'nube', token: 'llave-de-prueba', clave: 'clave de la nube' }; await siembra(A); await assert.rejects(A.conecta(cfg), /contraseña/); await A.protege(CL); await A.turno(() => A.conecta(cfg)); await A.sincroniza();
  const B = arma({ red: z.red }); await B.protege('otra contraseña más'); await assert.rejects(B.conecta({ ...cfg, clave: 'clave equivocada' }), /no coincide/); await B.turno(() => B.conecta(cfg)); await B.sincroniza(); assert.equal(saldo(B), 1000); assert.doesNotMatch(JSON.stringify([...z.archivos]), /Prisma/);
  z.apagada = true; await gasta(A, 11); await gasta(B, 22); assert.equal(await A.sincroniza(), false); assert.match(A.nube.err, /Sin conexión/); assert.equal(saldo(A), 989); z.apagada = false;
  z.antesDePoner = async () => { await B.sincroniza(); }; await A.sincroniza(); await B.sincroniza(); await A.sincroniza(); assert.deepEqual(gastos(A), [11, 22]); assert.deepEqual(gastos(B), [11, 22]); assert.equal(saldo(A), 967);
  const r = await A.respalda('clave respaldo'); await gasta(B, 44); await B.sincroniza(); await A.sincroniza(); assert.equal(saldo(A), 923); await A.restaura(r, 'clave respaldo'); await A.sincroniza(); await B.sincroniza(); assert.deepEqual(gastos(B), [11, 22]);
  const dur = A.sincroniza(); await gasta(A, 55); await dur; await A.sincroniza(); await B.sincroniza(); assert.deepEqual(gastos(B), [11, 22, 55]); await A.sincroniza(); await B.sincroniza(); const n = z.pedidos.filter(x => /^PUT/.test(x)).length; await A.sincroniza(); await B.sincroniza(); assert.equal(z.pedidos.filter(x => /^PUT/.test(x)).length, n, 'sin cambios no se sube nada');
  const otra = arma({ donde: A.donde, red: z.red }); await otra.desbloquea(CL); assert.equal(otra.nube.repo, 'nube'); await gasta(otra, 66); await otra.sincroniza(); await B.sincroniza(); assert.ok(gastos(B).includes(66)); for (const x of [A, B, otra]) x.desconecta();
});

// Encontrados por la verificación independiente
test('Algo que esperaba turno mientras se desbloquea no guarda un estado vacío encima', async () => {
  for (let k = 0; k < 12; k++) { const n = arma(); await siembra(n); await n.protege(CL); for (const m of [1, 2, 3]) await gasta(n, m); n.cierra(); const d = n.desbloquea(CL); while (n.cerrada()) await new Promise(r => setImmediate(r)); for (let j = 0; j < k; j++) await Promise.resolve(); await n.turno(() => gasta(n, 50)); await d; const o = arma({ donde: n.donde }); await o.desbloquea(CL); assert.deepEqual(gastos(o), [1, 2, 3, 50]); assert.equal(o.S().accounts.length, 1); }
});
test('Un gasto que no se pudo guardar tampoco llega a la nube', async () => {
  const z = nube(), n = arma({ red: z.red }); await siembra(n); await n.protege(CL); await n.turno(() => n.conecta({ owner: 'prueba', repo: 'nube', token: 'llave-de-prueba', clave: 'clave de la nube' })); await n.sincroniza(); await n.turno(() => gasta(n, 5)); await n.sincroniza(); const pon = n.donde.setItem; n.donde.setItem = (k, v) => { if (k === P) throw new Error('lleno'); return pon.call(n.donde, k, v); };
  const g = assert.rejects(n.turno(() => gasta(n, 70)), /no cambió nada/); await Promise.resolve(); const q = n.sincroniza(); await g; await q.catch(() => {}); n.donde.setItem = pon; await n.sincroniza(); assert.deepEqual(gastos(n), [5]); await n.turno(() => gasta(n, 70)); await n.sincroniza(); assert.deepEqual(gastos(n), [5, 70]); n.desconecta();
});
test('Otro dispositivo restaura: lo que solo estaba aquí queda en la copia anterior y se avisa; sin espacio no se adopta', async () => {
  for (const lleno of [false, true]) { const z = nube(), cf = { owner: 'prueba', repo: 'nube', token: 'llave-de-prueba', clave: 'clave de la nube' }, a = arma({ red: z.red }), b = arma({ red: z.red }); await siembra(a); await a.protege(CL); await a.turno(() => a.conecta(cf)); await a.sincroniza(); await gasta(b, 1).catch(() => {}); b.reemplaza(C.emptyState()); await b.guarda(); await b.protege(CL); await b.turno(() => b.conecta(cf)); await b.sincroniza(); await a.turno(() => gasta(a, 10)); const r = await a.respalda('clave respaldo'); await a.sincroniza(); await b.sincroniza(); z.apagada = true; await b.turno(() => gasta(b, 44)); await b.sincroniza(); z.apagada = false; await new Promise(r => setTimeout(r, 3)); await a.turno(() => a.restaura(r, 'clave respaldo')); await a.sincroniza();
    const pon = b.donde.setItem; if (lleno) b.donde.setItem = (k, v) => { if (k.endsWith('previa')) throw new Error('lleno'); return pon.call(b.donde, k, v); }; await b.sincroniza(); if (lleno) { assert.ok(gastos(b).includes(44)); assert.match(b.nube.err, /espacio/); } else { assert.deepEqual(gastos(b), [10]); assert.ok(b.hayPrevia()); assert.equal(b.pref('restaurado').n, 1); await b.turno(() => b.vuelvePrevia()); assert.ok(gastos(b).includes(44)); } a.desconecta(); b.desconecta(); }
});
// ---------- Copias de antes de restaurar: nunca se pierde en silencio algo que dijo «Guardado» ----------
const clona = d => { const m = memoria(); for (let i = 0; i < d.length; i++) m.setItem(d.key(i), d.getItem(d.key(i))); return m; }, enCopias = async n => { const l = []; for (const { k } of n.copias()) { const o = arma({ donde: clona(n.donde) }); if (o.cerrada()) await o.desbloquea(CL); await o.vuelvePrevia(k); l.push(gastos(o)); } return l; };
test('Restaurar con otra pestaña adelantada: lo suyo entra en la copia, con y sin contraseña', async () => {
  for (const clave of [true, false]) { const a = arma(); await siembra(a); if (clave) await a.protege(CL); await gasta(a, 10); const r = await a.respalda('clave respaldo'), b = arma({ donde: a.donde }); if (clave) await b.desbloquea(CL); await new Promise(r => setTimeout(r, 2)); await gasta(b, 20); await a.restaura(r, 'clave respaldo'); assert.deepEqual(gastos(a), [10]); assert.deepEqual(await enCopias(a), [[10, 20]]);
    // La pestaña atrasada guarda después sin saber de la restauración: lo nuevo que registre se queda y no revive lo quitado
    await gasta(b, 30); const c = arma({ donde: a.donde }); if (clave) await c.desbloquea(CL); assert.deepEqual(gastos(c), [10, 30]); assert.equal(c.copias().length, 1); }
});
test('Restaurar varias veces, volver y restaurar otra vez: lo original siempre sigue en alguna copia', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); await gasta(n, 10); const r = await n.respalda('clave respaldo'); await gasta(n, 20); for (let i = 0; i < 3; i++) await n.restaura(r, 'clave respaldo'); assert.deepEqual(await enCopias(n), [[10, 20]], 'restaurar lo mismo no llena el espacio');
  await gasta(n, 30); await n.vuelvePrevia(); assert.deepEqual(gastos(n), [10, 20]); assert.deepEqual(await enCopias(n), [[10, 30]], 'lo registrado después de restaurar también queda'); await n.restaura(r, 'clave respaldo'); assert.deepEqual(await enCopias(n), [[10, 30], [10, 20]]);
  const [x, y] = n.copias(); n.borraCopia(x.k); assert.deepEqual(n.copias().map(c => c.k), [y.k]); await n.vuelvePrevia(y.k); assert.deepEqual(gastos(n), [10, 20]);
});
test('Sin espacio para otra copia no se restaura, y se dice qué hacer', async () => {
  const n = arma(); await siembra(n); await n.protege(CL); await gasta(n, 10); const r = await n.respalda('clave respaldo'); await gasta(n, 20); await n.restaura(r, 'clave respaldo'); await gasta(n, 30); const pon = n.donde.setItem; n.donde.setItem = (k, v) => { if (/previa-\d/.test(k)) throw new Error('lleno'); return pon(k, v); }; await assert.rejects(n.restaura(r, 'clave respaldo'), /Borra una copia anterior/); n.donde.setItem = pon; assert.deepEqual(gastos(n), [10, 30]); assert.equal(n.copias().length, 1); await gasta(n, 40); assert.deepEqual(gastos(n), [10, 30, 40]);
});
test('Poner contraseña también cifra las copias de antes, y siguen sirviendo', async () => {
  const n = arma(); await siembra(n); await gasta(n, 10); const r = await n.respalda('clave respaldo'); await gasta(n, 20); await n.restaura(r, 'clave respaldo'); assert.match(n.donde.getItem('norte-prueba/previa'), /Prisma/); await n.protege(CL); for (let i = 0; i < n.donde.length; i++) assert.doesNotMatch(n.donde.getItem(n.donde.key(i)), /Prisma/); await n.vuelvePrevia(); assert.deepEqual(gastos(n), [10, 20]);
});
test('Otro dispositivo restaura: un monto corregido, una cuenta, un presupuesto o una meta sin subir también quedan en la copia', async () => {
  const cf = { owner: 'prueba', repo: 'nube', token: 'llave-de-prueba', clave: 'clave de la nube' }, casos = { monto: [s => { const t = s.tx.find(t => t.kind === 'gasto'); t.amt = 99; }, s => s.tx.some(t => t.amt === 99)], cuenta: [s => s.accounts.push({ id: 'n', name: 'Cuenta Lila', type: 'debito', block: 'cotidiano' }), s => s.accounts.some(a => a.id === 'n')], presupuesto: [s => { s.budgets.Comida = 777; }, s => s.budgets.Comida === 777], meta: [s => s.goals.push({ id: 'm', name: 'Meta Lila', cost: 50, saved: 0 }), s => s.goals.some(g => g.id === 'm')], nada: [() => {}, null] };
  for (const [q, [f, esta]] of Object.entries(casos)) { const z = nube(), a = arma({ red: z.red }), b = arma({ red: z.red }); await siembra(a); await gasta(a, 10); await a.protege(CL); await a.turno(() => a.conecta(cf)); await a.sincroniza(); await b.protege(CL); await b.turno(() => b.conecta(cf)); await b.sincroniza(); assert.deepEqual(gastos(b), [10]); const r = await a.respalda('clave respaldo'); z.apagada = true; await b.turno(async () => { f(b.S()); await b.guarda(); }); z.apagada = false; await new Promise(r => setTimeout(r, 3)); await a.turno(() => a.restaura(r, 'clave respaldo')); await a.sincroniza(); await b.sincroniza();
    if (!esta) assert.equal(b.copias().length, 0, 'sin diferencias no hay copia ni aviso'); else if (!esta(b.S())) { assert.ok(b.hayPrevia(), q); assert.ok(b.pref('restaurado').n >= 1, q); await b.turno(() => b.vuelvePrevia()); assert.ok(esta(b.S()), q); } a.desconecta(); b.desconecta(); }
});
