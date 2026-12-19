// Pruebas de sincronización cifrada. Ejecutar: node tests/sync.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { merge, seal, open, deriveKey, newSalt, GitHubStore, syncOnce } from '../js/sync.js';

let passed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.stack); process.exitCode = 1; } };
const clone = x => JSON.parse(JSON.stringify(x));
function base() {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-12-01';
  s.accounts.push({ id: 'deb', name: 'Nu débito', type: 'debito', block: 'cotidiano' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 5000, date: '2026-12-01' });
  s.savedAt = 1;
  return s;
}

// GitHub simulado en memoria
function fakeGitHub() {
  const db = { file: null, sha: 0, private: true };
  const fetchFn = async (url, opts = {}) => {
    const res = (status, body) => ({ status, ok: status < 300, json: async () => body });
    if (url.endsWith('/')) return res(404, {}); // GitHub no acepta diagonal final
    if (url.endsWith('/repos/yo/mis-finanzas-datos')) return res(200, { private: db.private });
    if (url.includes('/contents/')) {
      if (opts.method === 'PUT') {
        const b = JSON.parse(opts.body);
        if ((b.sha || null) !== (db.file ? String(db.sha) : null)) return res(409, {});
        db.sha++; db.file = b.content; return res(201, { content: { sha: String(db.sha) } });
      }
      return db.file ? res(200, { sha: String(db.sha), content: db.file, encoding: 'base64' }) : res(404, {});
    }
    return res(404, {});
  };
  return { db, store: new GitHubStore({ owner: 'yo', repo: 'mis-finanzas-datos', token: 't' }, fetchFn) };
}

await test('Cifrar y descifrar con la contraseña correcta', async () => {
  const salt = newSalt(); const key = await deriveKey('mi contraseña segura', salt);
  const s = base();
  const text = await seal(s, key, salt);
  assert.ok(!text.includes('Nu débito'), 'el archivo no debe contener texto legible');
  assert.deepEqual(await open(text, key), s);
});

await test('Contraseña incorrecta no abre los datos', async () => {
  const salt = newSalt();
  const text = await seal(base(), await deriveKey('correcta', salt), salt);
  await assert.rejects(open(text, await deriveKey('incorrecta', salt)), e => e.code === 'pass');
});

await test('Movimientos registrados en ambos dispositivos se conservan', () => {
  const a = base(), b = clone(a);
  C.addTx(a, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-12-02' }); a.savedAt = 5;
  C.addTx(b, { kind: 'gasto', cat: 'Gasolina', amt: 800, acc: 'deb', date: '2026-12-02' }); b.savedAt = 6;
  const m = merge(a, b);
  assert.equal(C.monthStats(m, '2026-12').expense, 1150);
});

await test('Borrar en un dispositivo se respeta en el otro', () => {
  const a = base();
  const t = C.addTx(a, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-12-02' });
  const b = clone(a);
  C.deleteTx(b, t.id); b.savedAt = 9;
  assert.equal(C.monthStats(merge(a, b), '2026-12').expense, 0);
  assert.equal(C.monthStats(merge(b, a), '2026-12').expense, 0);
});

await test('Restaurar después de borrar gana', () => {
  const a = base();
  const t = C.addTx(a, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-12-02' });
  C.deleteTx(a, t.id);
  const b = clone(a);
  C.restoreTx(a, t.id);
  assert.equal(C.monthStats(merge(a, b), '2026-12').expense, 350);
});

await test('La edición más reciente gana', () => {
  const a = base();
  const t = C.addTx(a, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-12-02' });
  const b = clone(a);
  C.updateTx(b, t.id, { amt: 400 });
  assert.equal(C.monthStats(merge(a, b), '2026-12').expense, 400);
});

await test('Un dispositivo nuevo recibe todo', () => {
  const a = base(); const fresh = C.emptyState();
  assert.deepEqual(merge(fresh, a), a);
});

await test('Ciclo completo con GitHub simulado: iPhone y compu', async () => {
  const { db, store } = fakeGitHub();
  const salt = newSalt(); const key = await deriveKey('pass', salt);
  assert.equal((await store.check()).private, true);
  const phone = base(); C.addTx(phone, { kind: 'gasto', cat: 'Comida', amt: 350, acc: 'deb', date: '2026-12-02' }); phone.savedAt = 10;
  let r = await syncOnce(store, phone, key, salt);
  assert.equal(r.pushed, true);
  const pc = (await syncOnce(store, C.emptyState(), key, salt)).state;
  assert.equal(C.monthStats(pc, '2026-12').expense, 350, 'la compu recibe el gasto');
  C.addTx(pc, { kind: 'gasto', cat: 'Ropa', amt: 1000, acc: 'deb', date: '2026-12-03' }); pc.savedAt = 20;
  await syncOnce(store, pc, key, salt);
  const phone2 = (await syncOnce(store, r.state, key, salt)).state;
  assert.equal(C.monthStats(phone2, '2026-12').expense, 1350, 'el iPhone recibe el gasto de la compu');
  r = await syncOnce(store, phone2, key, salt);
  assert.equal(r.pushed, false, 'sin cambios no vuelve a subir');
  assert.ok(db.file && !Buffer.from(db.file, 'base64').toString().includes('Comida'), 'GitHub solo ve datos cifrados');
});

await test('Acepta el repositorio escrito como URL', async () => {
  const s = new GitHubStore({ owner: ' yo ', repo: 'https://github.com/yo/mis-finanzas-datos.git', token: ' t ' });
  assert.equal(s.url(''), 'https://api.github.com/repos/yo/mis-finanzas-datos');
  assert.equal(s.token, 't');
});

await test('Repositorio público es rechazado', async () => {
  const { db, store } = fakeGitHub(); db.private = false;
  await assert.rejects(store.check(), e => e.code === 'public');
});

console.log(`\n${passed} pruebas correctas`);
