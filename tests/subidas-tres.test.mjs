// Lo único distinto es qué versiones conocía cada quien: no se sube. Cualquier otra diferencia, sí
import assert from 'node:assert/strict'; import { nadaQueSubir as n } from '../js/sync.js';
const s = (h, x = {}) => ({ savedAt: 1, tx: [{ id: 'a', amt: 5, upd: 9, horas: h, ...x }] }), a = s([9, 4, 2]);
assert.ok(n(a, s([9, 4]))); assert.ok(n(a, s([9, 4, 2]))); assert.ok(!n(a, s([9, 4], { amt: 6 }))); assert.ok(!n(a, s([9, 4], { rec: 9 }))); assert.ok(!n(a, s([9, 4], { hist: [] }))); assert.ok(!n(a, { ...s([9, 4]), savedAt: 2 })); assert.ok(!n(a, { ...a, tx: [] })); console.log('1 prueba pasó');
