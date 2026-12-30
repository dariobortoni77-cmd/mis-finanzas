// Recordar los saldos mientras se dibuja no cambia ningún resultado, no confunde copias de una simulación y no deja nada guardado
import assert from 'node:assert/strict'; import * as C from '../js/core.js'; import { myMoney } from '../js/dinero.js'; import { avisos } from '../js/avisos.js'; import { persona } from './apoyo/persona.mjs';
const J = JSON.stringify, cp = x => JSON.parse(J(x)), hoy = C.todayStr(); let az = 5; const r = k => (az = (az * 48271) % 2147483647) % k;
for (let v = 0; v < 12; v++) {
  const s = persona(), ctas = s.accounts.map(a => a.id); for (let i = 0; i < 150; i++) C.addTx(s, { kind: r(5) ? 'gasto' : 'ingreso', cat: 'Comida', acc: ctas[r(ctas.length)], amt: 1 + r(900), date: C.addDays(hoy, -r(400)), desc: 'C' + r(20) });
  const todo = x => J([C.balances(x), C.balances(x, C.addDays(hoy, -30)), C.holdings(x), C.accountValues(x, hoy), C.patrimony(x), myMoney(x), avisos(x)]), solo = todo(cp(s)), s2 = cp(s); assert.equal(C.enUnDibujo(s2, () => { todo(s2); return todo(s2); }), solo);
  C.enUnDibujo(s, () => { const b = C.balances(s), k = Object.keys(b)[0], era = b[k]; b[k] = 1e9; assert.equal(C.balances(s)[k], era, 'cambiar lo recibido no altera lo recordado'); const z = cp(s); z.tx[0].amt += 500; assert.equal(J(C.balances(z)), J(C.balances(cp(z)))); });
  assert.throws(() => C.enUnDibujo(s, () => { C.balances(s); throw new Error('x'); })); const t = s.tx.find(t => t.kind === 'gasto'), antes = C.balances(s)[t.acc]; t.amt += 10; assert.equal(C.r2(antes - C.balances(s)[t.acc]), 10, 'fuera del dibujo siempre se calcula');
}
console.log('12 personas: mismos resultados con y sin recordar');
