// Pruebas de la bandeja del atajo de iPhone. Ejecutar: node tests/inbox.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { ingest, interpret, stampFromName, inboxId, pendingReview, dismissReview } from '../js/inbox.js';
import { merge, GitHubStore, b64 } from '../js/sync.js';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.stack); process.exitCode = 1; } };
const clone = x => JSON.parse(JSON.stringify(x));

function setup() {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-11-01';
  const acc = (id, name, type, block, extra = {}) => s.accounts.push({ id, name, type, block, inst: extra.inst || '', ...extra });
  acc('deb', 'Nu débito', 'debito', 'cotidiano', { inst: 'Nu' });
  acc('tdc', 'Nu crédito', 'credito', 'cotidiano', { inst: 'Nu' });
  acc('caj', 'Cajita Nu', 'ahorro', 'patrimonio', { inst: 'Nu', rate: 10 });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 5000, date: '2026-11-01' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'caj', amt: 300000, date: '2026-11-01' });
  s.settings.defaultAcc = 'tdc';
  return s;
}

await test('Lee fecha y hora del nombre del archivo', () => {
  assert.deepEqual(stampFromName('20261219-143005.txt').date, '2026-12-19');
  assert.equal(stampFromName('20261340-000000.txt'), null);
  assert.equal(inboxId('20261219-143005.txt'), 'in-20261219-143005');
});

await test('Registra un gasto claro con la fecha en que se dictó', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261210-081500.txt', text: 'gasté 350 en gasolina' }]);
  assert.equal(r.added.length, 1);
  const t = r.added[0];
  assert.equal(t.kind, 'gasto'); assert.equal(t.amt, 350); assert.equal(t.cat, 'Gasolina');
  assert.equal(t.date, '2026-12-10'); assert.equal(t.acc, 'tdc'); assert.equal(t.src, 'atajo');
});

await test('"Ayer" se cuenta desde el día en que se dictó, no desde hoy', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261205-220000.txt', text: 'ayer pagué 200 de uber' }]);
  assert.equal(r.added[0].date, '2026-12-04');
});

await test('Sin monto no se inventa: queda por revisar', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261210-081500.txt', text: 'comida con los del trabajo' }]);
  assert.equal(r.added.length, 0); assert.equal(r.review.length, 1);
  assert.match(r.review[0].why, /monto/);
  assert.equal(pendingReview(s).length, 1);
  assert.equal(C.monthStats(s, '2026-12').expense, 0);
});

await test('Categoría dudosa queda por revisar', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261210-081500.txt', text: '480 cosa rara' }]);
  assert.equal(r.added.length, 0); assert.equal(r.review.length, 1);
});

await test('Retirar más que los rendimientos pide confirmación', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261210-081500.txt', text: 'retiré 5000 de rendimientos de la cajita' }]);
  assert.equal(r.added.length, 0); assert.equal(r.review.length, 1);
});

await test('Pago de tarjeta e ingreso se registran con su tipo correcto', () => {
  const s = setup();
  C.addTx(s, { kind: 'gasto', cat: 'Comida', amt: 900, acc: 'tdc', date: '2026-12-01' });
  const r = ingest(s, [{ name: '20261211-090000.txt', text: 'pagué la tarjeta 900' }, { name: '20261211-090100.txt', text: 'me depositó mi mamá 2500' }]);
  assert.equal(r.added.length, 2);
  assert.equal(r.added[0].kind, 'transfer'); assert.equal(r.added[0].sub, 'pago_tarjeta');
  assert.equal(r.added[1].kind, 'ingreso');
  assert.equal(C.monthStats(s, '2026-12').expense, 900); // el pago no es gasto nuevo
});

await test('El mismo archivo no se registra dos veces', () => {
  const s = setup();
  const items = [{ name: '20261210-081500.txt', text: 'gasté 350 en gasolina' }];
  ingest(s, items);
  const r2 = ingest(s, items);
  assert.equal(r2.added.length, 0);
  assert.equal(C.liveTx(s).filter(t => t.src === 'atajo').length, 1);
});

await test('Si el iPhone y la compu procesan la misma frase, al sincronizar queda una sola', () => {
  const base = setup(); base.savedAt = 1;
  const phone = clone(base), mac = clone(base);
  const items = [{ name: '20261210-081500.txt', text: 'gasté 350 en gasolina' }, { name: '20261210-081600.txt', text: 'tacos con amigos' }];
  ingest(phone, items); phone.savedAt = 5;
  ingest(mac, items); mac.savedAt = 6;
  const m = merge(phone, mac);
  assert.equal(C.liveTx(m).filter(t => t.src === 'atajo').length, 1);
  assert.equal(pendingReview(m).length, 1);
});

await test('Descartar en un dispositivo se respeta al sincronizar', () => {
  const base = setup(); base.savedAt = 1;
  ingest(base, [{ name: '20261210-081600.txt', text: 'tacos con amigos' }]);
  const phone = clone(base), mac = clone(base);
  dismissReview(phone, 'in-20261210-081600'); phone.savedAt = 3;
  mac.savedAt = 9; // la compu guardó después por otra razón
  assert.equal(pendingReview(merge(phone, mac)).length, 0);
  assert.equal(pendingReview(merge(mac, phone)).length, 0);
});

await test('No toca el capital patrimonial al calcular el disponible', () => {
  const s = setup();
  const before = C.available(s, '2026-12-10').now;
  ingest(s, [{ name: '20261210-081500.txt', text: 'gasté 350 en gasolina' }]);
  assert.equal(r2(before - C.available(s, '2026-12-10').now), 350);
  assert.equal(C.blockTotals(s, '2026-12-10').patrimonio, 300000);
});
function r2(n) { return Math.round(n * 100) / 100; }

await test('GitHub: lista, lee con acentos y borra archivos de la bandeja', async () => {
  const files = new Map([['bandeja/20261210-081500.txt', { sha: 'a1', content: b64(new TextEncoder().encode('gasté 350 en gasolina')) }]]);
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push([opts.method || 'GET', url]);
    const res = (status, body) => ({ status, ok: status < 300, json: async () => body });
    if (url.endsWith('/')) return res(404, {});
    const path = url.split('/contents/')[1];
    if (path === 'bandeja' && !opts.method) return res(200, [...files.keys()].map(p => ({ type: 'file', name: p.split('/')[1], path: p, sha: files.get(p).sha })));
    if (opts.method === 'DELETE') { const b = JSON.parse(opts.body); if (files.get(path)?.sha !== b.sha) return res(409, {}); files.delete(path); return res(200, {}); }
    const f = files.get(path);
    return f ? res(200, { sha: f.sha, content: f.content, encoding: 'base64' }) : res(404, {});
  };
  const st = new GitHubStore({ owner: 'yo', repo: 'mis-finanzas-datos', token: 't' }, fetchFn);
  const list = await st.list('bandeja');
  assert.equal(list.length, 1);
  assert.equal((await st.read(list[0].path)).text, 'gasté 350 en gasolina');
  assert.equal(await st.remove(list[0].path, list[0].sha), true);
  assert.deepEqual(await st.list('bandeja'), []);
  assert.ok(calls.every(([, u]) => u.startsWith('https://api.github.com/repos/yo/mis-finanzas-datos/')));
});

await test('Frase vacía no registra nada', () => {
  const s = setup();
  const r = ingest(s, [{ name: '20261210-081500.txt', text: '   ' }]);
  assert.equal(r.added.length + r.review.length, 0);
});

console.log(`\n${passed} pruebas pasaron`);
