// Recolección diaria simulada. Uso: BASE=<carpeta de base-intercambiable> node --test recolector/pruebas/
import test from 'node:test'; import assert from 'node:assert/strict'; import { D, S, A, LT, arma, reloj, utc, lotes, cadena, versiones } from './comun.mjs';
const ids = ['AAA', 'BBB', 'CCC'], dias = async (a, rel, d0, d1, f = {}) => { const o = []; for (let d = d0; d <= d1; d = D.suma(d, 1)) { rel.pon(utc(d, f.hora?.(d))); if (f.salta?.(d)) continue; o.push({ d, ...(await a.rec.corre({ revisa: new Date(d).getUTCDay() === 6 })) }); } return o; };
const todo = async (a, rel, prov = 'uno') => versiones(await lotes(a.almacen, prov)), v0 = (m, id, d) => m.get(`${id}|${d}`);

test('Un año completo: todos los cierres, una vez, sin pedir fines de semana ni festivos', async () => {
  const v = S.mercado({ ids, desde: '2026-01-02', hasta: '2026-12-31' }), rel = reloj(0), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-01-02' }); const o = await dias(a, rel, '2026-01-03', '2027-01-01');
  const m = await todo(a, rel); assert.equal(m.size, v.size); for (const [q, x] of m) { assert.equal(x.length, 1); assert.equal(x[0].p, v.get(q)); assert.equal(x[0].k, D.suma(x[0].d, 1)); } assert.ok(o.every(x => x.ok)); assert.ok((await lotes(a.almacen, 'uno')).every(l => !l.sin.length));
  assert.equal(v.size / 3, 251); // días hábiles de 2026 en la bolsa de Nueva York
});
test('Cierre extraordinario: primero "no contestó", después "no abrió", y no se insiste', async () => {
  const v = S.mercado({ ids, desde: '2026-03-02', hasta: '2026-03-31', cerrados: ['2026-03-11'] }), rel = reloj(0), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-03-02' }); await dias(a, rel, '2026-03-03', '2026-03-28');
  const s = (await lotes(a.almacen, 'uno')).flatMap(l => l.sin); assert.deepEqual(s, [{ id: '*', d: '2026-03-11', por: 'sin_respuesta' }, { id: '*', d: '2026-03-11', por: 'cerrado' }]);
});
test('Retraso: el proveedor publica un día tarde. Se guarda con el día en que llegó', async () => {
  const v = S.mercado({ ids, desde: '2026-03-02', hasta: '2026-03-31' }), n = S.normal(v, ids), rel = reloj(0), a = arma({ ids, responde: (d, ahora) => (ahora < utc(d) + 40 * 36e5 ? { ...n(d), rows: [] } : n(d)), rel, inicio: '2026-03-02' }); await dias(a, rel, '2026-03-03', '2026-04-04');
  const m = await todo(a, rel); assert.equal(m.size, v.size); for (const [, [x]] of m) assert.equal(x.k, D.suma(x.d, 2));
});
test('Interrupción de 12 días: se recupera, pero lo viejo queda como conocido tarde', async () => {
  const v = S.mercado({ ids, desde: '2026-05-01', hasta: '2026-06-30' }), rel = reloj(0), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-05-01' }); await dias(a, rel, '2026-05-02', '2026-06-30', { salta: d => d > '2026-05-08' && d < '2026-05-21' });
  const m = await todo(a, rel); assert.equal(v0(m, 'AAA', '2026-05-08')[0].k, '2026-05-21'); assert.equal(v0(m, 'AAA', '2026-05-19')[0].k, '2026-05-21'); assert.equal(m.size, v.size - 3); // el cierre del 30 llega el 1 de julio
});
test('Proveedor caído: para tras tres fallas y retoma solo', async () => {
  const v = S.mercado({ ids, desde: '2026-05-01', hasta: '2026-05-29' }), n = S.normal(v, ids), rel = reloj(0); let cae = true; const a = arma({ ids, responde: d => { if (cae) throw Object.assign(new Error('x'), { tipo: 'caido' }); return n(d); }, rel, inicio: '2026-05-01' }); rel.pon(utc('2026-05-12')); let r = await a.rec.corre(); assert.equal(r.ok, false); assert.equal(r.por, 'caido'); assert.equal(a.p.llamadas, 3); assert.deepEqual((await lotes(a.almacen, 'uno')).map(l => [l.filas.length, l.sin.length]), [[0, 3]]); cae = false; r = await a.rec.corre(); assert.ok(r.ok); assert.equal((await todo(a, rel)).size, 7 * 3);
});
test('Corrección: versión nueva con su propia fecha; la anterior queda. Si vuelve al valor viejo, es otra versión', async () => {
  const v = S.mercado({ ids, desde: '2026-04-01', hasta: '2026-04-30' }), n = S.normal(v, ids), rel = reloj(0), k = 'AAA|2026-04-08', bueno = v.get(k); const a = arma({ ids, responde: d => n(d), rel, inicio: '2026-04-01' }); await dias(a, rel, '2026-04-02', '2026-04-10'); v.set(k, 77); await dias(a, rel, '2026-04-11', '2026-04-17'); v.set(k, bueno); await dias(a, rel, '2026-04-18', '2026-04-20');
  const x = v0(await todo(a, rel), 'AAA', '2026-04-08'); assert.deepEqual(x.map(z => [z.p, z.k]), [[bueno, '2026-04-09'], [77, '2026-04-11'], [bueno, '2026-04-18']]);
});
test('Renglones repetidos: iguales cuentan uno; distintos no se adivinan y se vuelven a pedir', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), n = S.normal(v, ids), rel = reloj(0); let malo = true; const a = arma({ ids, responde: d => { const r = n(d); if (d === '2026-04-07') r.rows.push({ ...r.rows[0] }); if (d === '2026-04-08' && malo) r.rows.push({ ...r.rows[0], close: 9 }); return r; }, rel, inicio: '2026-04-06' }); await dias(a, rel, '2026-04-07', '2026-04-09');
  let m = await todo(a, rel); assert.equal(v0(m, 'AAA', '2026-04-07').length, 1); assert.equal(v0(m, 'AAA', '2026-04-08'), undefined); assert.ok(v0(m, 'BBB', '2026-04-08')); assert.ok((await lotes(a.almacen, 'uno')).some(l => l.sin.some(s => s.id === 'AAA' && s.por === 'dudoso'))); malo = false; await dias(a, rel, '2026-04-10', '2026-04-10'); m = await todo(a, rel); assert.equal(v0(m, 'AAA', '2026-04-08')[0].k, '2026-04-10');
});
test('Lo que no es un cierre claro no entra: ajustado, provisional, sin fuente, otra moneda en dólar, fecha futura', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), n = S.normal(v, ids); const malas = { ajustado: r => { r.adjusted = true; }, nota: r => { delete r.adjusted; r.note = 'adjusted for splits'; }, provisional: r => r.rows.forEach(x => { x.provisional = true; }), texto: r => r.rows.forEach(x => { x.close = 'N/D'; }), cero: r => r.rows.forEach(x => { x.close = 0; }), negativo: r => r.rows.forEach(x => { x.close = -5; }), futura: r => r.rows.forEach(x => { x.date = '2026-04-09'; }), otroDia: r => r.rows.forEach(x => { x.date = '2026-04-01'; }), nulo: r => r.rows.forEach(x => { x.close = null; }) };
  for (const [q, f] of Object.entries(malas)) { const rel = reloj(utc('2026-04-07')), a = arma({ ids, responde: d => { const r = n(d); f(r); return r; }, rel, inicio: '2026-04-06' }); await a.rec.corre(); assert.equal((await todo(a, rel)).size, 0, q); }
});
test('Cambio de horario: no pide un día antes de que termine y el día de llegada es el de México', async () => {
  for (const [hora, d, ult] of [['05:59', '2026-03-10', '2026-03-06'], ['12:30', '2026-03-10', '2026-03-09'], ['09:30', '2026-03-06', '2026-03-04'], ['10:30', '2026-03-06', '2026-03-05'], ['09:30', '2026-03-10', '2026-03-09'], ['23:30', '2026-10-30', '2026-10-29'], ['12:30', '2026-11-03', '2026-11-02']]) { const v = S.mercado({ ids, desde: '2026-02-20', hasta: '2026-11-10' }), rel = reloj(utc(d, hora)), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: D.suma(d, -8) }); await a.rec.corre(); const f = [...(await todo(a, rel)).values()].map(x => x[0].d).sort().at(-1); assert.equal(f, ult, `${d} ${hora}`); }
  assert.equal(LT.diaMx('2026-07-02T05:30:00.000Z'), '2026-07-01'); assert.equal(LT.diaMx('2026-07-02T06:00:00.000Z'), '2026-07-02'); // México ya no cambia de horario
});
test('Reloj equivocado: atrasado o adelantado no escribe', async () => {
  const v = S.mercado({ ids, desde: '2026-04-01', hasta: '2026-04-30' }), n = S.normal(v, ids), rel = reloj(utc('2026-04-08')); let real = utc('2026-04-08'); const a = arma({ ids, responde: d => ({ ...n(d), hora: new Date(real).toISOString() }), rel, inicio: '2026-04-01' }); await a.rec.corre(); const antes = JSON.stringify([...a.almacen.m]); real = utc('2026-04-09'); rel.pon(utc('2026-04-05')); assert.equal((await a.rec.corre()).por, 'reloj'); rel.pon(utc('2026-04-28')); assert.equal((await a.rec.corre()).por, 'reloj'); assert.equal(JSON.stringify([...a.almacen.m]), antes); rel.pon(real); assert.ok((await a.rec.corre()).ok);
});
test('Dos corridas a la vez: una sola cadena', async () => {
  const v = S.mercado({ ids, desde: '2026-04-01', hasta: '2026-04-30' }), rel = reloj(utc('2026-04-09')), m = A.memoria(), x = { ids, responde: S.normal(v, ids), rel, inicio: '2026-04-01', almacen: m }, a = arma(x), b = arma(x); const r = await Promise.all([a.rec.corre(), b.rec.corre()]); assert.ok(r.some(z => z.por === 'otro')); await a.rec.corre(); const t = await todo(a, rel); assert.ok([...t.values()].every(z => z.length === 1)); assert.equal(t.size, 5 * 3); // Viernes Santo, 3 de abril: sin bolsa
});
test('Apagón en cualquier punto de la escritura: nunca queda medio lote y se recupera completo', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), r = S.azar(7); for (let i = 0; i < 150; i++) { let va = 1 + Math.floor(r() * 4); const m = A.memoria({ corta: x => (--va === 0 ? Math.floor(r() * (x.length + 1)) : null) }), rel = reloj(utc('2026-04-14')), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-04-06', almacen: m }); await assert.rejects(a.rec.corre(), { tipo: 'apagon' }); assert.ok((await a.rec.corre()).ok); const t = await todo(a, rel); assert.equal(t.size, 6 * 3); for (const [q, z] of t) { assert.equal(z.length, 1); assert.equal(z[0].p, v.get(q)); } }
});
test('Un archivo alterado se detecta en cualquier parte y no se sigue escribiendo encima', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), rel = reloj(0), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-04-06' }); await dias(a, rel, '2026-04-07', '2026-04-20'); const [q, l] = [...a.almacen.m][0], r = S.azar(3); let n = 0; for (let i = 0; i < 400; i++) { const c = [...l], k = Math.floor(r() * (c.length - 1)), p = Math.floor(r() * c[k].length), x = '0123456789abcZ"'[Math.floor(r() * 15)]; if (c[k][p] === x) continue; c[k] = c[k].slice(0, p) + x + c[k].slice(p + 1); a.almacen.m.set(q, c); n++; await assert.rejects(a.rec.corre(), { tipo: 'archivo' }); } assert.ok(n > 300);
  for (const f of [c => c.splice(2, 1), c => c.splice(2, 0, c[2]), c => ([c[1], c[2]] = [c[2], c[1]])]) { const c = [...l]; f(c); a.almacen.m.set(q, c); await assert.rejects(a.rec.corre(), { tipo: 'archivo' }); }
  // Quitar renglones del final deja una cadena válida: aquí no se nota; lo descubre el aparato que ya había visto la cabeza
  a.almacen.m.set(q, l.slice(0, -1)); assert.equal((await lotes(a.almacen, 'uno')).length, l.length - 1);
});
test('Ningún lote lleva lo que tienes, y borrar un proveedor no toca a otro', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-10' }), rel = reloj(utc('2026-04-11')), m = A.memoria(); for (const prov of ['uno', 'dos']) await arma({ ids, prov, responde: S.normal(v, ids), rel, inicio: '2026-04-06', almacen: m }).rec.corre(); const dos = JSON.stringify(await lotes(m, 'dos')); await m.borra(cadena('uno')); assert.equal((await lotes(m, 'uno')).length, 0); assert.equal(JSON.stringify(await lotes(m, 'dos')), dos); assert.deepEqual([...new Set((await lotes(m, 'dos')).flatMap(l => l.filas.flatMap(Object.keys)))].sort(), ['c', 'cl', 'd', 'disp', 'fc', 'id', 'p', 'pub', 'rec']);
});
test('Si la puerta no deja preguntar (tarifa sin revisar), se dice y no se escribe como hueco', async () => {
  const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), rel = reloj(utc('2026-04-20')), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-04-06', revisada: '2026-01-01' }), r = await a.rec.corre(); assert.equal(r.ok, false); assert.ok(r.avisos.some(x => x.includes('no dejó preguntar'))); assert.equal(a.almacen.m.size, 0);
});
test('Cada corrida deja constancia, aunque no haya nada nuevo', async () => { const v = S.mercado({ ids, desde: '2026-04-06', hasta: '2026-04-30' }), rel = reloj(0), a = arma({ ids, responde: S.normal(v, ids), rel, inicio: '2026-04-06' }); await dias(a, rel, '2026-04-07', '2026-04-13'); assert.deepEqual([...new Set((await lotes(a.almacen, 'uno')).map(l => l.cerrado.slice(0, 10)))], D.rango('2026-04-07', '2026-04-13')); });
