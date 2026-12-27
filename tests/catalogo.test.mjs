// Catálogo (N1): fuentes, vigencia y carga de texto. Datos ficticios. Ejecutar: node tests/catalogo.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../js/core.js';
import * as O from '../js/optimizador.js';
import * as T from '../js/tarjetas.js';
import * as A from '../js/cuentas.js';
import * as K from '../js/catalogo.js';
let passed = 0;
const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const TODAY = C.todayStr(), ago = n => C.addDays(TODAY, -n), raw = JSON.parse(fs.readFileSync('data/tarjetas-banxico.json', 'utf8')), cat = K.parseBanxico(raw);
const src = { url: 'https://ejemplo.mx/folleto.pdf', verified: ago(2) };

await test('Comparativo de Banxico: trae fuente, fecha y solo anualidad y CAT', () => {
  assert.equal(raw.datosAl, '2026-06-30'); assert.ok(raw.url.startsWith('https://www.banxico.org.mx/')); assert.equal(cat.list.length, 142);
  assert.ok(cat.list.every(c => c.name && c.fee >= 0 && c.cat > 0 && c.segment)); assert.ok(raw.tarjetas.every(r => r.length === 4));
  // La fuente ordena cada cuadro por CAT: un renglón mal leído rompería el orden
  for (let g = 0; g < raw.segmentos.length; g++) { const l = raw.tarjetas.filter(r => r[0] === g).map(r => r[3]); assert.deepEqual(l, l.slice().sort((a, b) => a - b)); }
});
await test('Lo tomado de Banxico no inventa recompensas y pide verificarse', () => {
  const s = C.emptyState(), c = K.fromBanxico(cat.list[0], cat), r = T.saveCard(s, c); assert.deepEqual(r.errs, []); assert.equal(r.card.base, null); assert.equal(r.card.reward, null); assert.equal(r.card.rate, null);
  assert.ok(T.evalCard(r.card, [{}]).missing.length); assert.ok(T.isStale(s, r.card)); assert.equal(r.card.feeIva, false);
});
await test('Buscar ignora acentos y mayúsculas', () => { assert.ok(K.search(cat, 'CLASICA').length); assert.equal(K.search(cat, '').length, 0); assert.equal(K.search(cat, 'no existe xyz').length, 0); });
await test('El comparativo se abre desde la propia app', async () => { let u; const c = await K.banxico(async x => (u = x, { ok: true, json: async () => raw })); assert.equal(u, './data/tarjetas-banxico.json'); assert.equal(c.list.length, 142); assert.ok(fs.readFileSync('sw.js', 'utf8').includes(u)); });
await test('Fuentes oficiales con enlace seguro', () => { assert.ok(K.SOURCES.every(x => x.name && x.what && (x.url === null || x.url.startsWith('https://')))); });
await test('Pendientes: tarjetas a 90 días, tasas a 30 e instituciones a 120', () => {
  const s = C.emptyState(); T.saveCard(s, { name: 'Vieja', fee: 0, reward: 'ninguna', verified: ago(91) }); T.saveCard(s, { name: 'Al día', fee: 0, reward: 'ninguna', verified: ago(90) });
  O.saveProduct(s, { name: 'Tasa', rate: 5, verified: ago(31) }); A.saveInst(s, { name: 'Casa', category: 1, asOf: ago(121) }); T.saveCard(s, { name: 'Sin fecha', fee: 0, reward: 'ninguna' });
  assert.deepEqual(K.pending(s).map(x => x.name), ['Sin fecha', 'Casa', 'Vieja', 'Tasa']);
});
await test('Texto: exige enlace seguro y fecha; rechaza futuras, repetidas y más viejas', () => {
  const s = C.emptyState(); O.saveProduct(s, { name: 'CETES', inst: 'Gobierno', rate: 6, verified: TODAY });
  const r = K.readCatalog(s, JSON.stringify({ tarjetas: [{ name: 'Buena', reward: 'cashback', base: 1, fee: 0, ...src }, { name: 'Buena', ...src }, { name: 'Sin enlace', verified: TODAY }, { name: 'Insegura', url: 'javascript:alert(1)', verified: TODAY }, { name: 'Futura', url: src.url, verified: C.addDays(TODAY, 1) }, { ...src }], cuentas: [{ name: 'CETES', inst: 'Gobierno', rate: 9, ...src }, { name: 'Nueva', rate: 8, ...src }] }));
  assert.deepEqual(r.ok.map(x => x.name), ['Buena', 'Nueva']); assert.equal(r.bad.length, 6); assert.ok(r.bad.some(x => /más reciente/.test(x.why)));
  assert.ok(K.readCatalog(s, 'hola').err); assert.ok(K.readCatalog(s, '{}').err); assert.ok(K.readCatalog(s, 'null').err);
});
await test('Texto: actualiza condiciones sin tocar lo tuyo, y se puede deshacer', () => {
  const s = C.emptyState(); s.accounts.push({ id: 't', name: 'T', type: 'credito', block: 'cotidiano' });
  const id = T.saveCard(s, { name: 'Mía', acc: 't', reward: 'cashback', base: 1, fee: 0, carry: 500, rate: 40, reqOk: true, useShare: 80, benefits: [{ name: 'Cine', value: 300, used: true }], verified: ago(50) }).card.id, bal = JSON.stringify([s.accounts, s.tx]);
  const r = K.readCatalog(s, JSON.stringify({ tarjetas: [{ name: 'mia', acc: 'otra', base: 2, carry: 0, reqOk: false, benefits: [{ name: 'Cine', value: 200, used: false }, { name: 'Salas', value: 900, used: true }], ...src }] })), q = K.applyCatalog(s, r), c = T.cards(s)[0];
  assert.equal(q.n, 1); assert.equal(c.id, id); assert.equal(c.base, 2); assert.equal(c.acc, 't'); assert.equal(c.carry, 500); assert.equal(c.reqOk, true); assert.equal(c.useShare, 80); assert.deepEqual(c.benefits.map(b => b.used), [true, null]); assert.equal(JSON.stringify([s.accounts, s.tx]), bal);
  const upd = s.wealth.cards[0].upd; K.undoCatalog(s, q.before); assert.equal(T.cards(s)[0].base, 1); assert.ok(s.wealth.cards[0].upd > upd);
});
await test('La plantilla se puede leer y no se guarda vacía', () => { const r = K.readCatalog(C.emptyState(), K.TEMPLATE); assert.equal(r.err, null); assert.equal(r.ok.length, 0); });
console.log(`\n${passed} pruebas pasaron`);
