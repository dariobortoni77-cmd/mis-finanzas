// Pantallas del motor de crecimiento en Chromium (iPhone y Mac), con una persona inventada. Uso: node tests/crecimiento-navegador.mjs [carpeta para fotos]
// No prueba Safari ni iOS.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import * as C from '../js/core.js';
const { chromium } = createRequire(import.meta.url)('playwright'), raiz = new URL('..', import.meta.url).pathname, TIPO = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' }, fotos = process.argv[2];
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(k => srv.listen(0, k)); const O = 'http://localhost:' + srv.address().port, HOY = '2026-12-28', w = ms => new Promise(r => setTimeout(r, ms));
import { persona } from './apoyo/persona.mjs';
const s = persona(); s.settings.defaultAcc = 'd'; C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt: 18000, date: C.todayStr() });
const b = await chromium.launch(), errs = [], fuera = [];
for (const [cual, vp, movil] of [['iphone', { width: 390, height: 844 }, true], ['mac', { width: 1280, height: 800 }, false]]) {
  const c = await b.newContext({ viewport: vp, isMobile: movil, hasTouch: movil, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('request', q => { if (!q.url().startsWith(O) && !/^(data|blob):/.test(q.url())) fuera.push(q.url()); });
  await p.goto(O); await p.evaluate(x => localStorage.setItem('mf-state-v1', x), JSON.stringify(s)); await p.reload(); await w(400);
  const toca = async q => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate(x => document.querySelector(x).click(), q); await w(250); }, txt = q => p.evaluate(x => document.querySelector(x).textContent.replace(/\s+/g, ' '), q), pon = (q, v) => p.evaluate(([q, v]) => { document.querySelector(q).value = v; }, [q, String(v)]);
  const cierra = async () => { await p.evaluate(() => { if (!document.querySelector('#sheetWrap').hidden) document.querySelector('#scrim').click(); }); await w(350); }, foto = async n => { if (fotos) await p.screenshot({ path: `${fotos}/${cual}-${n}.png` }); };
  const ancho = async n => assert.ok(await p.evaluate(() => { const x = document.querySelector('#sheet'); return x.scrollWidth <= x.clientWidth + 1; }), `${n}: se sale de la pantalla`), limpio = async n => { const x = await txt('#sheet'); assert.ok(!/undefined|NaN|Infinity|\[object|null/.test(x), `${n}: ${x.match(/.{40}(undefined|NaN|Infinity|\[object|null).{20}/)?.[0]}`); await ancho(n); await foto(n); return x; };
  const pw = 'clave de prueba 1'; await p.fill('#gp', pw); await p.fill('#gp2', pw); await toca('#gok'); await w(2500); await cierra(); await p.evaluate(() => { location.hash = 'plan'; }); await w(500);
  if (process.env.VER) { await p.screenshot({ path: process.env.VER }); console.log(errs, (await txt('body')).slice(0, 300)); }
  const abre = async k => { await cierra(); await toca(`[data-gr="${k}"]`); return limpio(k); };
  assert.match(await abre('recomienda'), /No cambiar nada/); assert.match(await abre('camino'), /primer millón/i); await toca('[data-e="cons"]'); await limpio('camino-conservador');
  await toca('#mn'); await pon('#nn', 'Meta de prueba'); await pon('#na', 900000); await pon('#nf', '2036-12'); await toca('#ng'); assert.match(await limpio('camino-meta'), /Meta de prueba/);
  assert.match(await abre('pasivos'), /sin perder valor/); assert.match(await abre('ingresos'), /Qué te conviene más/);
  await abre('distribuye'); await toca('[data-i]'); assert.match(await limpio('plan-ingreso'), /Total\s*\$18,?000/); await toca('#ca'); await w(400); assert.match(await limpio('plan-aprobado'), /plan aprobado/);
  await toca('#ig'); assert.match(await txt('#sheet'), /mayor a cero/); await pon('#ia', 3000); await toca('#ig'); assert.match(await limpio('plan-imaginario'), /imaginario/);
  await abre('estrategia'); await pon('#z_liquidez', 60); await toca('#zg'); assert.match(await txt('#sheet'), /debe sumar 100/); await pon('#z_eu', 40); await toca('#zg'); await pon('#za', 5000); await toca('#zc'); await limpio('estrategia-aportar');
  await abre('permitir'); await pon('#pp', 9000); await pon('#pm', 6); await toca('#pg'); assert.match(await limpio('permitir-resultado'), /No comprarlo/);
  await abre('negocio'); for (const [k, v] of [['ni', 20000], ['nc', 5000], ['np', 300], ['nv', 180], ['nx', 1000], ['u1', 15], ['u2', 40], ['nh', 20], ['nt', 30]]) await pon('#' + k, v); await toca('#nb'); assert.match(await limpio('negocio-resultado'), /Contra dejar el dinero/);
  await abre('futuro'); await pon('#fm', -3000); await pon('#fd', '2028-06'); await toca('#fg'); assert.match(await limpio('futuro-resultado'), /En 10 años/); await cierra();
  if (fotos) { await p.evaluate(() => document.querySelector('[data-gr]').scrollIntoView({ block: 'center' })); await foto('plan'); } console.log('✓', cual); await c.close();
}
await b.close(); srv.close(); assert.deepEqual(errs, []); assert.deepEqual(fuera, []); console.log('BIEN: pantallas de crecimiento');
