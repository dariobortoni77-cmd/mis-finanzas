// La app real en Chromium (tamaños de iPhone y Mac): vencidos, dos casas de bolsa y edición de un fijo. Datos inventados.
// Uso: node tests/correccion-221-navegador.mjs [carpeta para fotos]. No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms));
const s = C.emptyState(); s.setupDone = true; s.created = '2026-11-01'; s.settings.defaultAcc = 'd';
s.accounts = [{ id: 'd', name: 'Débito de ejemplo', type: 'debito', block: 'cotidiano' }, { id: 'b1', name: 'Casa Uno', type: 'inversion', block: 'patrimonio' }, { id: 'b2', name: 'Casa Dos', type: 'inversion', block: 'patrimonio' }];
C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 50000, date: '2026-11-01' });
for (const [a, q] of [['b1', 2], ['b2', 3]]) { C.addTx(s, { kind: 'transfer', sub: 'inversion', acc: 'd', to: a, amt: q * 1000, date: '2026-12-02' }); C.addTx(s, { kind: 'compra', ticker: 'VOO', qty: q, amt: q * 1000, acc: a, date: '2026-12-02' }); }
s.assets.VOO = { name: 'ETF de ejemplo', cls: 'etf', cur: 'MXN' }; s.prices.VOO = { price: 1100, cur: 'MXN', date: HOY };
s.recurring = [{ id: 'r', name: 'Renta', kind: 'gasto', cat: 'Hogar', amt: 8000, acc: 'd', freq: 'monthly', day: 5, active: true, start: '2026-11-01' }, { id: 'g', name: 'Gimnasio', kind: 'gasto', cat: 'Gimnasio', amt: 600, acc: 'd', freq: 'monthly', day: 10, active: true, start: '2026-11-01' }];
const b = await chromium.launch(), errs = [], fuera = [];
for (const [cual, vp, movil] of [['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]]) {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.clock.setFixedTime(new Date(HOY + 'T18:00:00Z')); await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload();
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(250); }, txt = q => p.evaluate(x => document.querySelector(x).textContent.replace(/,/g, ''), q), ir = async h => { await p.evaluate(x => { location.hash = x; }, h); await w(500); }, foto = async n => { if (fotos) { await w(500); await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); } };
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(400);
  assert.match(await txt('#view'), /en pagos vencidos\s*Renta \([\d-]+\) Gimnasio/); await foto('1-inicio');
  await ir('movimientos'); let t = await txt('#view'); assert.match(t, /Vencidos sin registrar.*Renta.*Venció el 5 dic.*Gimnasio.*Venció el 10 dic/); await foto('2-vencidos');
  await toca('[data-pend="1"]'); await foto('3-resolver'); await toca('#ln'); t = await txt('#view'); assert.ok(!/Gimnasio[^·]{0,12}Venció/.test(t));
  await toca('[data-pend="0"]'); await toca('#lp'); assert.equal(await p.inputValue('#fa'), '8000'); await p.fill('#fa', '5000'); await toca('#ts'); await w(600);
  assert.match(await txt('#sheet'), /Monto esperado\$8000\s*Pago guardado\$5000\s*Falta\$3000/); await foto('7-parcial'); await toca('#rf2'); assert.match(await txt('#view'), /Vencidos sin registrar.*Renta.*\$3000/);
  await toca('[data-pend="0"]'); await toca('#lp'); assert.equal(await p.inputValue('#fa'), '3000'); await toca('#ts'); await w(600); t = await txt('#view'); assert.ok(!/Vencidos sin registrar/.test(t)); assert.match(t, /Próximos 14 días.*Renta/); await foto('4-resueltos');
  await ir('inversiones'); t = await txt('#view'); assert.match(t, /Casa Uno.*\$2200.*Casa Dos.*\$3300/); assert.match(t, /Casa Uno · 2 títulos/); assert.match(t, /Casa Dos · 3 títulos/); await p.evaluate(() => document.querySelector('[data-pos]').closest('.sec').scrollIntoView({ block: 'center' })); await foto('5-dos-casas');
  await toca('[data-pos="VOO@b2"]'); t = await txt('#sheet'); assert.match(t, /Casa de bolsaCasa Dos\s*Títulos3/); await foto('6-ficha'); await toca('#psell'); assert.equal(await p.inputValue('#facc'), 'b2'); assert.equal(await p.inputValue('#fq'), '3');
  await p.evaluate(() => document.querySelector('#scrim').click()); await w(300); await toca('#prices'); assert.equal(await p.locator('[data-p]').count(), 1);
  await p.evaluate(() => document.querySelector('#scrim').click()); await ir('plan'); assert.match(await txt('#view'), /Versión 2\.\d/);
  console.log('✓', cual); await c.close();
}
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: correcciones de la 2.2.1 en pantalla');
