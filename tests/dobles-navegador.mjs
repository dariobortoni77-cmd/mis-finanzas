// La pregunta "¿Es el mismo gasto?" en Chromium: sale en Inicio, se contesta de una en una y queda un solo movimiento. Datos inventados.
// Uso: node tests/dobles-navegador.mjs [carpeta para fotos]. No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js'; import * as Im from '../js/importer.js'; import { merge } from '../js/sync.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms));
const base = C.emptyState(); base.setupDone = true; base.created = '2026-11-01'; base.settings.defaultAcc = 'd';
base.accounts = [{ id: 'd', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'k', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 20, payDay: 9 }];
C.addTx(base, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 50000, date: '2026-11-01' }); base.savedAt = 1;
const ip = JSON.parse(JSON.stringify(base)), mac = JSON.parse(JSON.stringify(base)); C.addTx(ip, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 321, date: '2026-12-24', desc: 'Cafe Inventado' }); C.addTx(ip, { kind: 'transfer', sub: 'pago_tarjeta', acc: 'd', to: 'k', amt: 100, date: '2026-12-26' });
Im.applyImport(mac, Im.planImport(mac, 'k', [{ date: '2026-12-25', desc: 'CAFE INVENTADO MX', v: -321 }, { date: '2026-12-26', desc: 'SU PAGO GRACIAS', v: 100 }], { payFrom: 'd' })); const s = merge(ip, mac);
const b = await chromium.launch(), errs = [], fuera = [];
for (const [cual, vp, movil] of [['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]]) {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.clock.setFixedTime(new Date(HOY + 'T18:00:00Z')); await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload();
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(250); }, txt = q => p.evaluate(x => document.querySelector(x).textContent.replace(/,/g, ''), q), ir = async h => { await p.evaluate(x => { location.hash = x; }, h); await w(500); }, foto = async n => { if (fotos) { await w(500); await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); } };
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(400);
  const cuantos = m => p.evaluate(m => document.querySelector('#view').textContent.replace(/,/g, '').split('$' + m).length - 1, m);
  await ir('#inicio'); const q = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-av]')].find(x => /está[n]? dos veces/.test(x.textContent)); if (b) b.click(); return !!b; }); assert.ok(q, 'aparece en Inicio'); await w(500);
  assert.match(await txt('#sheet'), /¿Es el mismo pago\?|¿Es el mismo gasto\?/); await foto('dobles'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe a lo ancho');
  await toca('#dbM'); await w(600); await foto('dobles-2'); await toca('#dbM'); await w(600); assert.equal(await p.evaluate(() => [...document.querySelectorAll('[data-av]')].some(x => /dos veces/.test(x.textContent))), false, 'ya no pregunta');
  await ir('#movimientos'); await toca('[data-sub="lista"]').catch(() => 0); await w(400); assert.equal(await cuantos(321), 1, 'quedó un solo gasto');
  console.log('✓', cual); await c.close();
}
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: movimientos dobles en pantalla');
