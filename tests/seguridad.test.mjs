// Pruebas de la fase 1.5 (seguridad). Ejecutar: node tests/seguridad.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import * as V from '../js/vault.js';
import * as C from '../js/core.js';
import { GitHubStore, merge } from '../js/sync.js';
import { ingest } from '../js/inbox.js';
import { parse } from '../js/parser.js';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.stack); process.exitCode = 1; } };
const sample = () => { const s = C.emptyState(); s.setupDone = true; s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 12345.67, date: '2026-12-01' }); return s; };

await test('Bóveda: cifra y descifra con la contraseña; el texto cifrado no contiene datos', async () => {
  const { vault, dek } = await V.createVault('contraseña larga 1');
  const box = await V.encryptJSON(dek, sample(), 'state');
  assert.ok(!JSON.stringify(box).includes('12345') && !JSON.stringify(box).includes('Débito'));
  const dek2 = await V.unlockWithSecret(JSON.parse(JSON.stringify(vault)), 'contraseña larga 1');
  assert.equal((await V.decryptJSON(dek2, box, 'state')).tx[0].amt, 12345.67);
  assert.ok(!JSON.stringify(vault).includes(V.b64(dek)));     // la llave maestra nunca se guarda en claro
});
await test('Bóveda: contraseña incorrecta se rechaza sin revelar nada', async () => {
  const { vault } = await V.createVault('contraseña larga 1');
  await assert.rejects(V.unlockWithSecret(vault, 'otra contraseña'), e => e.code === 'bad');
});
await test('Bóveda: un bloque no se puede usar en lugar de otro ni alterarse', async () => {
  const { dek } = await V.createVault('contraseña larga 1');
  const box = await V.encryptJSON(dek, { a: 1 }, 'state');
  await assert.rejects(V.decryptJSON(dek, box, 'sync'));
  const bad = { ...box, ct: box.ct.slice(0, -4) + (box.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
  await assert.rejects(V.decryptJSON(dek, bad, 'state'));
});
await test('Bóveda: Face ID (secreto PRF), PIN y cambio de contraseña abren la misma llave', async () => {
  const { vault, dek } = await V.createVault('contraseña larga 1');
  const prf = V.rand(32);
  await V.addPrfWrap(vault, dek, prf, 'cred', V.b64(V.rand(32)));
  await V.addPasswordWrap(vault, dek, '246810', 'pin');
  assert.deepEqual(await V.unlockWithPrf(vault, prf), dek);
  await assert.rejects(V.unlockWithPrf(vault, V.rand(32)));
  assert.deepEqual(await V.unlockWithSecret(vault, '246810', 'pin'), dek);
  await V.addPasswordWrap(vault, dek, 'contraseña nueva 2', 'pass');
  await assert.rejects(V.unlockWithSecret(vault, 'contraseña larga 1'));
  assert.deepEqual(await V.unlockWithSecret(vault, 'contraseña nueva 2'), dek);
  V.removeWrap(vault, 'prf'); assert.equal(V.hasWrap(vault, 'prf'), false);
});
await test('Respaldo cifrado: se recupera con su contraseña', async () => {
  const s = sample();
  const txt = await V.makeBackup(s, 'respaldo seguro 1');
  assert.ok(!txt.includes('12345') && !txt.includes('Débito'));
  const back = await V.readBackup(txt, 'respaldo seguro 1');
  assert.deepEqual(back, JSON.parse(JSON.stringify(s)));
});
await test('Respaldo: contraseña incorrecta y archivo dañado se distinguen', async () => {
  const txt = await V.makeBackup(sample(), 'respaldo seguro 1');
  await assert.rejects(V.readBackup(txt, 'equivocada'), e => e.code === 'pass');
  const d = JSON.parse(txt); d.ct = d.ct.slice(0, 40) + (d.ct[40] === 'X' ? 'Y' : 'X') + d.ct.slice(41);
  await assert.rejects(V.readBackup(JSON.stringify(d), 'respaldo seguro 1'), e => e.code === 'corrupt');
  await assert.rejects(V.readBackup(txt.slice(0, txt.length / 2), 'respaldo seguro 1'), e => e.code === 'corrupt');
  assert.throws(() => V.inspectBackup('{"hola":1}'), e => e.code === 'corrupt');
});
await test('Respaldo anterior sin cifrar sigue siendo compatible', async () => {
  const s = sample();
  assert.equal(V.inspectBackup(JSON.stringify(s)).kind, 'legacy');
  assert.equal((await V.readBackup(JSON.stringify(s), '')).tx.length, 1);
});
// GitHub simulado con issues (bandeja segura)
function fakeGitHub() {
  const db = { comments: [], nextId: 100, issues: 0, deleted: [] };
  const fetchFn = async (url, opts = {}) => {
    const res = (status, body) => ({ status, ok: status < 300, json: async () => body });
    const m = opts.method || 'GET';
    if (url.endsWith('/issues') && m === 'POST') return res(201, { number: ++db.issues });
    let r = url.match(/\/issues\/(\d+)\/comments/);
    if (r && m === 'POST') { const c = { id: db.nextId++, body: JSON.parse(opts.body).body, created_at: '2026-12-24T18:30:00Z' }; db.comments.push(c); return res(201, c); }
    if (r) return res(200, db.comments);
    r = url.match(/\/issues\/comments\/(\d+)/);
    if (r && m === 'DELETE') { db.deleted.push(+r[1]); db.comments = db.comments.filter(c => c.id !== +r[1]); return res(204, null); }
    return res(404, {});
  };
  return { db, store: new GitHubStore({ owner: 'yo', repo: 'datos', token: 't' }, fetchFn), fetchFn };
}
await test('Bandeja segura: el atajo deja una frase, la app la registra una sola vez y se borra', async () => {
  const { db, store, fetchFn } = fakeGitHub();
  const n = await store.createInbox();
  await fetchFn(store.url(`issues/${n}/comments`), { method: 'POST', body: JSON.stringify({ body: 'gasté 120 en comida' }) });
  const s = sample();
  const cs = await store.inboxComments(n);
  const items = cs.map(c => ({ name: `20261224-123000-c${c.id}`, text: c.text }));
  ingest(s, items); ingest(s, items);                            // procesar dos veces no duplica
  assert.equal(C.liveTx(s).filter(t => t.src === 'atajo').length, 1);
  for (const c of cs) await store.deleteComment(c.id);
  assert.equal(db.comments.length, 0); assert.deepEqual(db.deleted, [100]);
});
await test('Sincronización entre una versión cifrada y una 1.6 sigue siendo compatible', () => {
  const a = sample(), b = JSON.parse(JSON.stringify(a));
  C.addTx(b, { kind: 'gasto', cat: 'Comida', amt: 10, acc: 'deb', date: '2026-12-02' }); b.savedAt = 9;
  assert.equal(C.liveTx(merge(a, b)).length, 2);
});
await test('Código público sin datos personales ni credenciales', () => {
  const files = ['index.html', 'README.md', ...fs.readdirSync('js').map(f => 'js/' + f)];
  const bad = /banorte|bbva|cajita|\bgbm\b|github_pat_[A-Za-z0-9]{10}|ghp_[A-Za-z0-9]{10}/i;
  // Palabras personales, solo como huella: escribirlas aquí las publicaría. [largo, huella]
  const own = new Map([[7, ['60613709235bbb88', 'e3a238f9a7b13951', 'a49b3c2f50f17656']], [5, ['04e1e4f3a435309c']], [10, ['732da84f3b68a0e5']], [12, ['4488742ac625690b']]]);
  const personal = text => { const t = text.toLowerCase().replace(/[^a-z0-9]+/g, ''), seen = new Set(); for (const [n, set] of own) for (let i = 0; i + n <= t.length; i++) { const w = t.slice(i, i + n); if (seen.has(w)) continue; seen.add(w); if (set.includes(createHash('sha256').update('norte:' + w).digest('hex').slice(0, 16))) return true; } return false; };
  const hits = files.filter(f => { const t = fs.readFileSync(f, 'utf8'); return bad.test(t) || personal(t); });
  assert.deepEqual(hits, []);
});
await test('Solo se permite conectar con la API de GitHub', async () => {
  const csp = fs.readFileSync('index.html', 'utf8').match(/connect-src ([^;"]+)/)[1].trim();
  assert.equal(csp, "'self' https://api.github.com");
  globalThis.location = { href: 'https://ejemplo.test/' };
  const { guardedFetch } = await import('../js/net.js');
  await assert.rejects(guardedFetch('https://otro-sitio.com/x'), /bloqueada/);
});

await test('Cuentas se reconocen por el nombre que tú les das (sin bancos fijos en el código)', () => {
  const s = C.emptyState(); s.setupDone = true;
  s.accounts.push({ id: 'a', name: 'Ahorro con rendimiento', type: 'ahorro', block: 'patrimonio' }, { id: 'd', name: 'Banco Azul débito', type: 'debito', block: 'cotidiano' }, { id: 'c', name: 'Tarjeta Roja', type: 'credito', block: 'cotidiano' }, { id: 'n', name: 'Mi Taller', type: 'negocio', block: 'negocio' });
  assert.equal(parse(s, 'gasté 100 en comida con azul').acc, 'd');
  assert.equal(parse(s, 'gasté 100 en comida con la roja').acc, 'c');
  assert.equal(parse(s, 'gasté 100 en comida con débito').acc, 'd');
  const t = parse(s, 'le presté 500 al taller');
  assert.equal(t.kind, 'transfer'); assert.equal(t.to, 'n');
});

console.log(`\n${passed} pruebas pasaron`);
