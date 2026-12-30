// En Chromium: elegir qué compra devolviste, el aviso de cuentas del negocio y el borrado cruzado. Datos inventados.
// Uso: node tests/correcciones-24-navegador.mjs [carpeta para fotos]. No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js'; import { merge } from '../js/sync.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms)), cp = x => JSON.parse(JSON.stringify(x));
const base = C.emptyState(); base.setupDone = true; base.created = '2026-11-01'; base.settings.defaultAcc = 'd';
base.accounts = [{ id: 'd', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'k', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 }, { id: 'n', name: 'Local inventado', type: 'negocio', block: 'negocio' }];
C.addTx(base, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 50000, date: '2026-11-01' }); const compra = C.addTx(base, { kind: 'gasto', cat: 'Compras personales', acc: 'k', amt: 12000, msi: 12, date: '2026-12-10', desc: 'Pantalla inventada' }); C.addTx(base, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 700, date: '2026-12-12', desc: 'Cafe Inventado' });
const z = C.addTx(base, { kind: 'gasto', cat: 'Salud', acc: 'd', amt: 333, date: '2026-12-20', desc: 'Farmacia inventada' }); base.savedAt = 1; C.stampChanges(cp(base), base);
const A = cp(base), B = cp(base), haz = (s, f) => { const p = cp(s); f(s); C.stampChanges(p, s); s.savedAt = Date.now(); }; haz(A, s => C.updateTx(s, z.id, { amt: 444 })); await w(5); haz(B, s => C.deleteTx(s, z.id)); const s = merge(A, B);
const b = await chromium.launch(), errs = [], fuera = [];
await Promise.all([['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]].map(async ([cual, vp, movil]) => {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.clock.setFixedTime(new Date(HOY + 'T18:00:00Z')); await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload();
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(300); }, txt = q => p.evaluate(x => (document.querySelector(x)?.textContent || '').replace(/\s+/g, ' '), q), foto = async n => { if (fotos) await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); }, ir = async h => { await p.evaluate(x => { location.hash = x; }, h); await w(400); }, cabe = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe a lo ancho');
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(400);
  // Negocio y reembolso desde el formulario completo
  await ir('#movimientos'); await p.evaluate(() => [...document.querySelectorAll('#view [data-sub]')].find(x => /lista/i.test(x.dataset.sub))?.click()); await w(300);
  const abre = async t => { await p.evaluate(t => [...document.querySelectorAll('#view button, #view [data-id], #view [data-tx]')].find(x => x.textContent.includes(t))?.click(), t); await w(500); };
  await abre('Cafe Inventado'); assert.ok(await p.isVisible('#facc'), 'abre el movimiento');
  const tipo = async k => { if (k === 'reembolso') await p.selectOption('#kmore', k); else await toca(`#tf [data-kind="${k}"]`); await w(300); };
  await p.selectOption('#facc', 'n'); assert.match(await txt('#tf'), /no cuenta como gasto tuyo/); await tipo('ingreso'); assert.match(await txt('#tf'), /no cuenta como ingreso tuyo/); await foto('negocio'); await cabe();
  await tipo('reembolso'); await p.selectOption('#facc', 'k'); assert.match(await txt('#fde'), /Pantalla inventada · \$12,000/); await p.selectOption('#fde', compra.id); await p.fill('#fa', '12000'); await foto('reembolso'); await cabe(); await toca('#ts'); await w(500);
  assert.match(await txt('#view'), /12,000/); await abre('Cafe Inventado'); assert.equal(await p.inputValue('#fde'), compra.id, 'recuerda la compra'); await p.evaluate(() => document.querySelector('#scrim').click()); await w(300);
  // El borrado que se cruzó con un cambio
  await ir('#inicio'); const av = await p.evaluate(() => { const q = [...document.querySelectorAll('#view button, #view a')].find(x => /dos dispositivos|cambios cruzados/i.test(x.textContent)); q?.click(); return !!q; }); assert.ok(av, 'avisa'); await w(500);
  assert.match(await txt('#sheet'), /Farmacia inventada.*si se elimina.*Se quedó: eliminado.*El otro: sigue registrado/); await foto('cruce'); await cabe(); await toca('[data-cu]'); await w(500); await ir('#movimientos'); await w(400); assert.match(await txt('#view'), /444/, 'vuelve con el monto corregido');
  console.log('✓', cual); await c.close();
}));
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: reembolsos, negocio y borrados cruzados en pantalla');
