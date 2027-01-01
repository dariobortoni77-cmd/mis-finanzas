// Cierre de la semana en Chromium: diferencia, pistas, ajuste que tapa algo y "Ya lo revisé". Uso: node tests/cierre-navegador.mjs [carpeta para fotos]
// No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms));
import { persona } from './apoyo/persona.mjs';
process.env.TZ = 'America/Mexico_City'; // la misma fecha que verá el navegador
const s = persona(); s.settings.defaultAcc = 'd'; C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt: 18000, date: C.todayStr() });
const real = C.r2(C.balances(s).d - 640); C.reconcile(s, 'd', real);
const b = await chromium.launch(), errs = [], fuera = [];
for (const [cual, vp, movil] of [['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]]) {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload(); await w(400);
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(250); }, txt = q => p.evaluate(x => document.querySelector(x).textContent.replace(/\s+/g, ' '), q), pon = (q, v) => p.evaluate(([q, v]) => { document.querySelector(q).value = v; }, [q, String(v)]);
  const cierra = async () => { await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(350); }, foto = async n => { if (fotos) await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); };
  const ancho = async n => assert.ok(await p.evaluate(() => { const x = document.querySelector('#sheet'); return x.scrollWidth <= x.clientWidth + 1; }), `${n}: se sale de la pantalla`), limpio = async n => { const x = await txt('#sheet'); assert.ok(!/undefined|NaN|Infinity|\[object|null/.test(x), `${n}: ${x.match(/.{40}(undefined|NaN|Infinity|\[object|null).{20}/)?.[0]}`); await ancho(n); await foto(n); return x; };
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await cierra(); await p.evaluate(() => { location.hash = 'plan'; }); await w(500);
  const guardado = () => p.evaluate(() => document.querySelector('#view').textContent.length);
  await cierra(); await toca('[data-gr="cierre"]'); let x = await limpio('cierre'); assert.match(x, /provisionales/); assert.ok(await p.$('[data-cs="d"]'), 'la cuenta con ajuste se revisa');
  await toca('[data-cs="d"]'); x = await limpio('saldo'); assert.match(x, /Ajuste del/); assert.match(x, /640/); await foto('ajuste');
  await pon('#sv', real - 85); await toca('#sg'); x = await limpio('diferencia'); assert.match(x, /Diferencia/); assert.match(x, /85/); assert.match(x, /Comparar no cambia tu saldo/);
  await toca('[data-aj="0"]'); x = await limpio('visto'); assert.ok(!/Ajuste del/.test(x), 'ya no se pregunta por el ajuste');
  await pon('#sv', real); await toca('#sg'); await w(300); x = await limpio('cierre-listo'); assert.ok(!(await p.$('#sheet [data-cs="d"]')), 'la cuenta confirmada ya no pide revisión'); await toca('#cf'); await w(300); assert.ok(await guardado()); console.log('✓', cual); await c.close();
}
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: cierre con ajuste y diferencia');
