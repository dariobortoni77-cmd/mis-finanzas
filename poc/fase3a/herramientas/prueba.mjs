// node herramientas/prueba.mjs [universo] [sesiones] [carpeta con marcos de la SEC]
import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { servidor, modo, vistos, avisos, dia } from './proveedor.mjs';
const require = createRequire(import.meta.url), ece = require('http_ece');
const U = +process.argv[2] || 1500, S = +process.argv[3] || 504, M = process.argv[4] || '';
const P1 = 8900 + U % 97, P2 = 8700 + U % 97, dir = fs.mkdtempSync('/tmp/poc-'), out = { universo: U, sesiones: S };
let fallas = 0; const ok = (n, c, x = '') => { if (!c) fallas++; console.log(c ? '  ✓' : '  ✗', n, x); };
const srv = servidor(M).listen(P1, '127.0.0.1');
const b = x => Buffer.from(x).toString('base64url');
const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
const vk = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = vk.privateKey.export({ format: 'jwk' });
const LL = b(crypto.randomBytes(32)), vars = { PROVEEDOR: `http://127.0.0.1:${P1}`, CLAVE: 'clave-falsa', LLAVE_APP: LL, ORIGEN: 'https://ejemplo.invalid', PRUEBAS: '1', CONTACTO: 'mailto:nadie@example.invalid',
  PUSH_SUS: JSON.stringify({ endpoint: `http://127.0.0.1:${P1}/push/abc`, keys: { p256dh: b(ua.getPublicKey()), auth: b(auth) } }), VAPID_JWK: JSON.stringify(jwk) };
const envf = path.join(dir, 'vars'); fs.writeFileSync(envf, Object.entries(vars).map(([k, v]) => `${k}='${v}'`).join('\n'));
const E = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }; for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy']) delete E[k];
execSync(`npx wrangler d1 execute poc --local --persist-to ${dir} --file esquema.sql`, { env: E, stdio: 'pipe' });
const w = spawn('npx', ['wrangler', 'dev', '--port', P2, '--persist-to', dir, '--env-file', envf, '--test-scheduled', '--inspector-port', '0'], { env: E, detached: true });
let log = ''; w.stdout.on('data', d => log += d); w.stderr.on('data', d => log += d);
const fin = c => { try { process.kill(-w.pid, 'SIGKILL'); } catch {} srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(c); };
const H = { Authorization: 'Bearer ' + LL }, B = `http://127.0.0.1:${P2}`;
const post = async (r, body) => { const x = await fetch(B + r, { method: 'POST', headers: H, body }); return { http: x.status, ...await x.json() }; };
const sql = async q => (await post('/p/sql', q)).filas;
const cpu = () => { let t = 0; for (const p of fs.readdirSync('/proc')) if (/^\d+$/.test(p)) try { const s = fs.readFileSync(`/proc/${p}/stat`, 'utf8'); const r = s.slice(s.lastIndexOf(')') + 2).split(' '); if (s.includes('(workerd)') && +r[2] === w.pid) t += +r[11] + +r[12]; } catch {} return t * 10; };
const mide = async (n, f) => { await f(); await f(); const c0 = cpu(), t0 = performance.now(); for (let i = 0; i < n; i++) await f(i); return { cpu: +((cpu() - c0) / n).toFixed(2), reloj: +((performance.now() - t0) / n).toFixed(1) }; };
try {
  for (let i = 0; ; i++) { try { await fetch(B, { signal: AbortSignal.timeout(1000) }); break; } catch { if (i > 60) throw Error('no arrancó\n' + log); await new Promise(r => setTimeout(r, 500)); } }
  const fechas = []; for (let d = dia('2026-12-23'); fechas.length < S; d--) if (![0, 6].includes(new Date(d * 864e5).getUTCDay())) fechas.unshift(new Date(d * 864e5).toISOString().slice(0, 10));
  const ult = fechas.at(-1);
  console.log('\n— Carga histórica'); let e = 0, t0 = performance.now(), uno;
  for (const [i, f] of fechas.entries()) { const r = uno = await post(`/p/carga?fecha=${f}${i ? '' : '&universo=' + U}`); if (!r.sesion) throw Error(JSON.stringify(r)); e += r.d1.escritas; }
  out.historico = { segundos: +((performance.now() - t0) / 1e3).toFixed(1), filasEscritas: e, porSesion: Math.round(e / S), bytesRespuesta: uno.bytes, cargaD1ms: uno.d1.ms, leidasCarga: uno.d1.leidas };
  out.base = (await sql('SELECT count(*) n, count(DISTINCT id) s FROM cierres'))[0];
  const pag = await fetch(B + '/p/sql', { method: 'POST', headers: H, body: 'SELECT 1' }); await pag.text();
  const mayor = execSync(`find ${dir} -name "*.sqlite" -printf "%s %p\n" | sort -n | tail -1`).toString().split(' ');
  out.megas = +(execSync(`python3 -c "import sqlite3,sys;c=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True);print(c.execute('pragma page_count').fetchone()[0]*c.execute('pragma page_size').fetchone()[0])" ${mayor[1].trim()}`) / 1e6).toFixed(1);
  ok('guardó todas las sesiones', out.base.n >= S * U * 0.99 && out.base.s <= U, JSON.stringify(out.base));
  console.log('— Radar'); const r1 = await post('/p/radar?fecha=' + ult); out.radar = r1; const r2 = [];
  for (let i = 0; i < 5; i++) r2.push((await post('/p/radar?fecha=' + ult)).d1.ms); out.radar.msMediana = r2.sort((a, c) => a - c)[2];
  // Comprobación independiente en JS de una acción
  const ej = (await sql('SELECT * FROM metricas WHERE id = 7'))[0], h = await sql('SELECT c FROM cierres WHERE id = 7 ORDER BY k DESC LIMIT 253'), c = h.map(x => x.c), pr = a => a.reduce((x, y) => x + y, 0) / a.length;
  const rr = c.slice(0, 252).map((x, i) => x / c[i + 1] - 1), va = Math.sqrt(252 * (pr(rr.map(x => x * x)) - pr(rr) ** 2)), cerca = (x, y) => Math.abs(x - y) < 1e-9 * Math.max(1, Math.abs(y));
  ok('SQL y JavaScript calculan lo mismo', cerca(ej.sma200, pr(c.slice(0, 200))) && cerca(ej.sma50, pr(c.slice(0, 50))) && cerca(ej.mom, c[21] / c[251] - 1) && Math.abs(ej.vol - va) < 1e-6);
  ok('máximo 20 candidatas', r1.candidatas <= 20, String(r1.candidatas));
  console.log('— Robustez'); const n0 = (await sql('SELECT count(*) n FROM cierres'))[0].n;
  await post('/p/carga?fecha=' + ult); ok('repetir no duplica', (await sql('SELECT count(*) n FROM cierres'))[0].n === n0);
  const f2 = '2026-12-24'; const estado = async t => { modo.tipo = t; const r = await post('/p/noche?fecha=' + f2); modo.tipo = 'normal'; return r; };
  for (const t of ['500', '403', 'danada', 'incompleta']) { const r = await estado(t); ok(`falla "${t}": no guarda nada`, r.estado === 'error' && (await sql('SELECT count(*) n FROM cierres'))[0].n === n0, r.error); }
  ok('día festivo no es error', (await estado('festivo')).estado === 'sin sesión');
  modo.sym = (await sql('SELECT s FROM simbolos WHERE id = 7'))[0].s; const sa = await estado('salto'); const sp = await sql('SELECT * FROM sospechosos');
  ok('precio absurdo queda apartado', sa.estado === 'ok' && sp.length === 1 && sp[0].id === 7 && !(await sql(`SELECT 1 FROM cierres WHERE id = 7 AND k = (SELECT max(k) FROM sesiones)`)).length);
  modo.veces = 1; ok('se recupera de un fallo pasajero', (await estado('intermitente')).estado === 'ok');
  modo.tipo = 'normal'; const ev = await fetch(`${B}/cdn-cgi/handler/scheduled?cron=30+1+*+*+2-6&time=${Date.parse('2026-12-29T01:30:00Z')}`); await ev.text();
  const bit = (await sql('SELECT * FROM bitacora ORDER BY n DESC LIMIT 1'))[0]; ok('la tarea programada corre sola y toma la sesión correcta', bit.tarea === 'noche 2026-12-28' && bit.estado === 'ok', bit.tarea);
  console.log('— Acceso y privacidad');
  ok('sin llave no entra', (await fetch(B + '/v1/paquete')).status === 401); ok('llave equivocada no entra', (await fetch(B + '/v1/paquete', { headers: { Authorization: 'Bearer x' } })).status === 401);
  const pk = await fetch(B + '/v1/paquete', { headers: H }), tx = await pk.text(), pj = JSON.parse(tx); ok('entrega el paquete completo', pj.precios.length >= U * 0.99 && pk.headers.get('access-control-allow-origin') === 'https://ejemplo.invalid', pj.fecha);
  out.paquete = { bytes: tx.length, comprimido: zlib.gzipSync(tx).length, simbolos: pj.precios.length, d1: await post('/p/lecturas-paquete') };
  ok('ninguna consulta diaria recorre toda la tabla', uno.d1.leidas < 11500 * 3 + U * 12 && out.paquete.d1.leidas < U * 4, `carga ${uno.d1.leidas}, paquete ${out.paquete.d1.leidas}`);
  ok('la app no puede enviar datos: solo hay lectura', (await fetch(B + '/v1/paquete', { method: 'POST', headers: H, body: '{}' })).status === 404);
  console.log('— Avisos'); const av = avisos.at(-1), cl = ece.decrypt(av.cuerpo, { version: 'aes128gcm', privateKey: ua, authSecret: b(auth) });
  ok('una librería independiente descifra el aviso', cl.toString() === 'Tu reporte está listo');
  const [, jwt, k] = av.cab.authorization.match(/t=(.+), k=(.+)$/), [a1, a2, a3] = jwt.split('.');
  ok('firma VAPID válida', crypto.verify('SHA256', Buffer.from(a1 + '.' + a2), { key: vk.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(a3, 'base64url')) && Buffer.from(k, 'base64url').length === 65);
  if (M) { console.log('— Datos REALES de la SEC'); out.sec = {}; let we = 0;
    for (const f of fs.readdirSync(M)) { const kk = f.replace('.json', ''), r = await post('/p/hechos?k=' + kk); ok('carga ' + kk, r.http === 200, `${r.bytes} bytes, ${r.d1?.escritas} filas, ${r.d1?.ms} ms`); we += r.d1.escritas; }
    const g = await post('/p/sql', `SELECT count(*) empresas, sum(n.valor > 0 AND e.valor > 1e9 AND n.valor / e.valor > 0.15 AND o.valor > n.valor AND e.valor / a.valor > 0.3) filtro FROM fundamentales n JOIN fundamentales e ON e.cik = n.cik AND e.k = 'StockholdersEquity' JOIN fundamentales a ON a.cik = n.cik AND a.k = 'Assets' JOIN fundamentales o ON o.cik = n.cik AND o.k LIKE 'NetCash%' WHERE n.k = 'NetIncomeLoss'`); out.sec = { filas: we, ...g.filas[0], ms: g.d1.ms, leidas: g.d1.leidas }; }
  console.log('— CPU'); const nada = await mide(300, () => post('/p/nada')); out.cpu = { base: nada };
  out.cpu.soloWorker = await mide(200, () => post('/p/solo-worker?fecha=' + ult)); out.cpu.interpretarJSON = await mide(200, () => post('/p/parse?fecha=' + ult));
  out.cpu.aviso = await mide(200, () => post('/p/aviso')); out.cpu.paquete = await mide(100, async () => { const r = await fetch(B + '/v1/paquete', { headers: H }); await r.text(); });
  out.cpu.cargaConD1 = await mide(10, () => post('/p/carga?fecha=' + ult));
  console.log('— Mercado sin oportunidades'); modo.plano = true; await sql('DELETE FROM senales'); await sql('UPDATE cierres SET c = c * exp(-0.002 * k), r = r - 0.002');
  const pl = await post('/p/radar?fecha=' + ult); ok('puede concluir "nada atractivo"', pl.candidatas === 0, String(pl.candidatas));
  ok('ninguna solicitud al proveedor llevó datos', vistos.filter(v => !v.url.startsWith('/push')).every(v => v.metodo === 'GET' && v.bytes === 0));
  console.log(JSON.stringify(out, null, 1)); console.log(fallas ? `✗ ${fallas} fallas` : 'TODO OK'); fin(fallas ? 1 : 0);
} catch (e) { console.error('✗ ERROR', e.message, '\n', log.slice(-1500)); fin(2); }
