import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tapa, TAPADO as T, preferencia } from '../js/ocultar.js';
test('Tapa montos, porcentajes, títulos y plazos; deja fechas y horas', () => {
  for (const [x, y] of [['$1,234.50 el 3 dic', `${T} el 3 dic`], ['US$12.30 · 7.34%', `${T} · ${T}`], ['− $5', T], ['30.74 meses', `${T} meses`], ['¿AAA sigue cerca de 901?', `¿AAA sigue cerca de ${T}?`], ['gasté 1234 en algo', `gasté ${T} en algo`], ['$12 mar', `${T} mar`], ['5,000 mayo', `${T} mayo`], ['hasta 2034', `hasta ${T}`], ['15 de 24 pagos', `${T} de ${T} pagos`], ['12/12 pagos', `${T} pagos`], ['3 abrigos', `${T} abrigos`], ['faltan 5 días', `faltan ${T} días`]]) assert.equal(tapa(x), y, x);
  for (const x of ['vence el 17 dic', '17 dic 2026', '2027-01-02', 'a las 18:00', 'enero de 2027', '31/12/2026', 'viernes, 1 de enero', 'del 3 dic al 2 ene', 'sin números', '']) assert.equal(tapa(x), x);
  assert.equal(tapa('6 meses', { plazos: true }), '6 meses'); assert.equal(tapa('$6 meses', { plazos: true }), `${T} meses`);
});
test('Ningún dígito sobrevive fuera de una fecha u hora válida', () => {
  let n = 7; const az = k => (n = (n * 1103515245 + 12345) % 2147483648) % k, p = ['$', ' ', '.', ',', '%', '-', ' de ', 'mar', ' mar', ':', '/', 'dic ', 'US$', '−', ' · ', 'x'];
  for (let i = 0; i < 20000; i++) { let s = ''; for (let j = 0; j < 8; j++) s += az(2) ? p[az(p.length)] : String(az(100000)); for (const d of tapa(s).match(/\d+/g) || []) assert.ok(d.length <= 2 || /^20\d\d$/.test(d), `${s} → ${tapa(s)}`); }
});
test('La preferencia es del dispositivo, y si no se puede leer se oculta', () => {
  const m = new Map(), c = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; let viejo = true; const p = preferencia(c, () => viejo);
  assert.equal(p.lee(), true); p.pon(false); assert.equal(p.lee(), false); p.pon(true); viejo = false; assert.equal(p.lee(), true); assert.equal(preferencia({ getItem() { throw new Error('x'); } }).lee(), true);
});
