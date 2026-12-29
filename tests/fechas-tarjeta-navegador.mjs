// La hoja de una tarjeta en Chromium: al cambiar las fechas pregunta por qué, y la pantalla conserva lo que ya había cortado. Datos inventados.
// Uso: node tests/fechas-tarjeta-navegador.mjs [carpeta para fotos]. No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms));
const s = C.emptyState(); s.setupDone = true; s.created = '2026-11-01'; s.settings.defaultAcc = 'd';
s.accounts = [{ id: 'd', name: 'Débito', type: 'debito', block: 'cotidiano' }, { id: 'k', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 20, payDay: 9 }];
C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'd', amt: 50000, date: '2026-11-01' }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 700, date: '2026-12-10' }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 90, date: '2026-12-24' });
const b = await chromium.launch(), errs = [], fuera = [];
for (const [cual, vp, movil] of [['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]]) {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.clock.setFixedTime(new Date(HOY + 'T18:00:00Z')); await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload();
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(250); }, txt = q => p.evaluate(x => document.querySelector(x).textContent.replace(/,/g, ''), q), ir = async h => { await p.evaluate(x => { location.hash = x; }, h); await w(500); }, foto = async n => { if (fotos) { await w(500); await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); } };
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(400);
  await ir('#movimientos'); await toca('[data-sub="cuentas"]'); await w(400); const abre = async () => { await p.evaluate(() => document.querySelector('#view [data-acc="k"]').click()); await w(500); };
  await abre(); assert.match(await txt('#sheet'), /vence 9 ene\s*\$700/i); assert.equal(await p.evaluate(() => document.querySelector('#aciclo').hidden), true, 'sin cambios no pregunta');
  await p.fill('#acut', '26'); await p.fill('#apay', '15'); assert.equal(await p.evaluate(() => document.querySelector('#aciclo').hidden), false); await foto('1-pregunta'); await toca('#as'); assert.match(await txt('#ae'), /por qué cambian/); await p.selectOption('#acic', 'banco'); await toca('#as'); await w(500);
  await abre(); const x = await txt('#sheet'); assert.match(x, /vence 9 ene\s*\$700/i, 'lo ya cortado conserva su fecha'); assert.match(x, /Fechas anteriores: corte 20 pago 9/); await foto('2-despues');
  await p.fill('#acut', '25'); await p.fill('#apay', '14'); await p.selectOption('#acic', 'corrige'); await toca('#as'); await w(500); await abre(); const y = await txt('#sheet'); assert.match(y, /vence 9 ene\s*\$700/i, 'corregir las nuevas no toca lo que ya cortó con las anteriores'); assert.match(y, /Fechas anteriores: corte 20 pago 9/);
  await p.fill('#acut', '20'); await p.fill('#apay', '9'); await p.selectOption('#acic', 'corrige'); await toca('#as'); await w(500); await abre(); const zz = await txt('#sheet'); assert.match(zz, /vence 9 ene\s*\$700/i); assert.ok(!/Fechas anteriores/.test(zz), 'si vuelve a las de antes, el cambio nunca existió');
  console.log('✓', cual); await c.close();
}
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: fechas de tarjeta en pantalla');
