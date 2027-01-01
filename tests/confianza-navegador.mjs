// Recorre la pantalla de prueba en Chromium, tamaño iPhone. Uso: node tests/confianza-navegador.mjs [captura.png]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), root = path.resolve(import.meta.dirname, '..'), ty = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': ty[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
const at = `http://127.0.0.1:${srv.address().port}`, b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), err = [], out = [];
p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon|404/.test(m.text()) && err.push(m.text())); p.on('request', r => { if (!r.url().startsWith(at)) out.push(r.url()); });
await p.goto(at + '/tests/pantallas/confianza.html'); await p.waitForFunction(() => window.listo);
await p.click('#demo'); await p.waitForSelector('#ok'); const t = await p.textContent('#cc'); assert.match(t, /Todavía no se registra nada/); assert.match(t, /SUPER NUEVO/); assert.match(t, /Registraste \$540 y el banco cobró \$600/); assert.match(t, /Tienes dos iguales/);
if (process.argv[2]) await p.screenshot({ path: process.argv[2], fullPage: true });
for (const s of await p.$$('[data-c]')) { const o = await s.$$eval('option', l => l.map(q => q.value)); await s.selectOption(o.includes('corregir') ? 'corregir' : o.includes('borrar') ? 'borrar' : 'despues'); }
await p.click('#ok'); assert.match(await p.textContent('#cc'), /1 registrados, 1 por revisar\. Quedan .*1,000/); await p.click('#un'); assert.match(await p.textContent('#cc'), /Deshecho/);
await p.click('[data-y]'); await p.click('[data-h]'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'se sale de la pantalla');
await p.setInputFiles('#fi', { name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('<img src=x onerror=alert(1)>') }); await p.waitForFunction(() => /No encontré/.test(document.querySelector('#cc').textContent));
assert.deepEqual(err, []); assert.deepEqual(out, []); console.log('BIEN: vista previa, confirmar, deshacer, revisión y hallazgos; 0 errores, 0 conexiones externas'); await b.close(); srv.close();
