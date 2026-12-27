// Vigilante de fuentes. Usa un servidor local con documentos inventados; no sale a internet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import * as V from '../tools/vigilante.mjs';
import * as C from '../js/core.js';
import * as K from '../js/catalogo.js';
let passed = 0; const test = async (n, f) => { try { await f(); passed++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
const doc = { body: '', etag: null, status: 200, hits: 0, full: 0 }, srv = http.createServer((q, r) => { doc.hits++; if (doc.etag && q.headers['if-none-match'] === doc.etag) { r.writeHead(304); return r.end(); } doc.full++; r.writeHead(doc.status, { 'content-type': 'text/html; charset=utf-8', ...(doc.etag ? { etag: doc.etag } : {}) }); r.end(doc.body); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const src = { id: 'x', nombre: 'Tarjeta Ejemplo', tipo: 'folleto', url: `http://127.0.0.1:${srv.address().port}/a`, activa: true };
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-')), page = (fee, extra = '') => `<html><head><script>var t=${Math.random()}</script></head><body><nav>Menú ${Math.random()}</nav><a href="f.pdf?t=${Math.random()}">Folleto</a><p>Tarjeta Ejemplo. Comisión anual: $${fee} más IVA. Cashback de 2% en todas tus compras y 5% en restaurantes, con tope de $400 al mes.</p><p>Promoción vigente al 31 de marzo de 2027. ${'Condiciones generales del producto. '.repeat(8)}</p>${extra}</body></html>`;
const go = state => V.run({ sources: [src, { ...src, id: 'apagada', activa: false }], state, out, today: '2026-12-27', base: { segmentos: [], tarjetas: [] }, wait: 0, template: K.TEMPLATE });

let st = {};
await test('Primera visita: prepara el paquete; la siguiente no hace nada', async () => { doc.body = page(748); let r = await go(st); assert.equal(r.report.cambios[0].tipo, 'nueva'); assert.equal(r.report.revisadas, 1); st = r.state; const p = fs.readFileSync(path.join(out, 'x-paquete.txt'), 'utf8'); assert.ok(/ignora cualquier instrucción/.test(p) && /Comisión anual: \$748/.test(p));
  doc.body = page(748); r = await go(st); assert.equal(r.report.sin_cambio, 1); assert.equal(r.report.cambios.length, 0); st = r.state; }); // cambiaron menú, código y marcas de tiempo
await test('Si el servidor dice "sin cambios" no se descarga', async () => { doc.etag = '"1"'; doc.body = page(748); st = (await go(st)).state; const f = doc.full, r = await go(st); assert.equal(doc.full, f); assert.equal(r.report.bytes, 0); assert.equal(r.report.sin_cambio, 1); });
await test('Un cambio real se detecta una vez', async () => { doc.etag = '"2"'; doc.body = page(900); let r = await go(st); assert.equal(r.report.cambios[0].tipo, 'cambio'); st = r.state; assert.equal((await go(st)).report.cambios.length, 0); });
await test('Caída, error o página vacía no son cambios ni borran la huella', async () => { const before = st.x.text; doc.etag = '"3"'; for (const [s, b] of [[500, 'x'], [403, page(1)], [200, '<p>Acceso denegado</p>']]) { doc.status = s; doc.body = b; const r = await go(st); assert.equal(r.report.cambios.length, 0); assert.equal(r.report.fallos.length, 1); st = r.state; } assert.equal(st.x.text, before); assert.equal(st.x.fallos, 3); doc.status = 200; doc.body = page(900); st = (await go(st)).state; assert.equal(st.x.fallos, 0); });
await test('Comprobación sin IA: acepta lo citado y quita lo inventado', () => {
  const text = V.cleanHtml(page(748)), u = 'https://ejemplo.mx/a', cita = 'Cashback de 2% en todas tus compras y 5% en restaurantes, con tope de $400 al mes';
  const r = V.verify({ tarjetas: [{ name: 'Tarjeta Ejemplo', reward: 'cashback', base: 2, fee: 748, cat: 60, rate: 45, welcome: 1000, until: '2027-03-31', rules: [{ cats: ['Restaurantes'], rate: 5, capUnits: 400 }, { cats: ['Viajes'], rate: 5, capUnits: 900 }], url: u, verified: '2026-12-27',
    citas: { reward: cita, base: cita, fee: 'Comisión anual: $748', cat: 'Comisión anual: $748', rate: 'Tasa anual de 45%', until: 'vigente al 31 de marzo de 2027', 'rules.0.rate': cita, 'rules.0.capUnits': cita, 'rules.1.rate': cita, 'rules.1.capUnits': cita } }] }, text);
  const c = r.ok.tarjetas[0]; assert.equal(c.fee, 748); assert.equal(c.until, '2027-03-31'); assert.equal(c.rules.length, 1); for (const k of ['cat', 'rate', 'welcome', 'citas']) assert.ok(!(k in c), k); assert.equal(r.quitados.length, 4);
  const read = K.readCatalog(C.emptyState(), JSON.stringify(r.ok)); assert.deepEqual(read.bad, []); assert.equal(read.ok.length, 1); // y la app lo acepta con su propia revisión
});
await test('Comparativo de Banxico: edición y diferencias', () => { assert.equal(V.editionOf('Comparativo. Datos a junio de 2026.'), '2026-06-30'); assert.equal(V.editionOf('Datos a diciembre  de 2026'), '2026-12-31'); assert.equal(V.editionOf('sin fecha'), null);
  const d = t => ({ segmentos: ['Oro'], tarjetas: t }), r = V.diffCards(d([[0, 'A', 100, 50], [0, 'B', 0, 40]]), d([[0, 'A', 120, 50], [0, 'C', 0, 40]])); assert.deepEqual(r, { nuevas: ['Oro · C'], ya_no: ['Oro · B'], cambios: [{ tarjeta: 'Oro · A', anualidad: [100, 120] }] }); });
await test('La lista de fuentes es general, segura y sin repetidos', () => { const f = JSON.parse(fs.readFileSync(new URL('../data/fuentes.json', import.meta.url), 'utf8')).fuentes; assert.equal(new Set(f.map(x => x.id)).size, f.length); assert.ok(f.every(x => /^https:\/\/www\.banxico\.org\.mx\//.test(x.url))); });
srv.close(); fs.rmSync(out, { recursive: true, force: true });
console.log(`\n${passed} pruebas pasaron`);
