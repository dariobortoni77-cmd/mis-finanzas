// Dos movimientos nunca comparten identificador, aunque se creen en el mismo milisegundo (una importación). Antes: unos 80 repetidos de cada 100 mil
import assert from 'node:assert/strict'; import * as C from '../js/core.js'; import { merge } from '../js/sync.js';
const real = Date.now, t = Date.parse('2026-12-01T12:00:00Z'); Date.now = () => t;
const l = Array.from({ length: 1e5 }, () => C.uid()); assert.equal(new Set(l).size, l.length); assert.ok(l.every(x => /^[a-z0-9]{8,13}$/.test(x))); console.log('✓ cien mil en el mismo milisegundo, ninguno repetido y con el formato de siempre');
// Con un azar que se repite a propósito: los dos movimientos siguen existiendo después de sincronizar
const azar = Math.random; let k = 0; Math.random = () => [.123456789, .123456789, .5123456][k++ % 3];
const s = C.emptyState(); s.setupDone = true; s.accounts = [{ id: 'a', name: 'Cuenta', type: 'debito', block: 'cotidiano', upd: 1 }]; for (const amt of [5, 68]) C.addTx(s, { kind: 'gasto', cat: 'Comida', amt, acc: 'a', date: '2026-12-01', desc: 'x' }); Math.random = azar;
const u = merge(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(s))); assert.deepEqual(u.tx.map(x => x.amt).sort((a, b) => a - b), [5, 68]); console.log('✓ dos compras con el mismo azar: quedan las dos al unir dispositivos'); Date.now = real;
