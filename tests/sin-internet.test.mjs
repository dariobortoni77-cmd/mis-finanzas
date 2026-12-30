// Todo lo que la app importa tiene que estar en la lista que se guarda para abrir sin internet: si falta uno, abre en blanco
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const raiz = new URL('..', import.meta.url).pathname, lee = f => fs.readFileSync(raiz + f, 'utf8');
test('La lista para usar sin internet está completa y no apunta a archivos que no existen', () => {
  const usa = new Set(), ve = f => { if (usa.has(f)) return; usa.add(f); for (const [, m] of lee(f).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) ve(path.join(path.dirname(f), m)); };
  for (const [, m] of lee('index.html').matchAll(/<script[^>]+src="(?:\.\/)?(js\/[^"]+)"/g)) ve(m); assert.ok(usa.size > 30);
  const lista = [...lee('sw.js').match(/const FILES = \[(.*?)\];/s)[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean);
  assert.deepEqual([...usa].filter(f => !lista.includes(f)), []); assert.deepEqual(lista.filter(f => !fs.existsSync(raiz + f)), []);
});
