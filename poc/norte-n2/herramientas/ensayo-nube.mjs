// Ensaya publicar, recoger y limpiar contra una imitación local de la API de Cloudflare, sin salir a internet.
import http from 'node:http'; import fs from 'node:fs'; import { spawnSync, spawn, execFileSync } from 'node:child_process'; import { E, BASES } from './config.mjs';
const S = { w: { 'app-ajena': { cron: [] } }, viva: true, falla: 0, inc: false }, pub = [];
const arch = b => { const d = `${E}bases/${b}/do/${b}-Base/`; return d + fs.readdirSync(d).find(x => /^[0-9a-f]{64}\.sqlite$/.test(x)); };
const srv = http.createServer((q, r) => { const p = []; q.on('data', x => p.push(x)); q.on('end', () => {
  const u = new URL(q.url, 'http://x'), m = u.pathname.replace('/accounts/cta', ''), j = (x, s = 200, h = {}) => { r.writeHead(s, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(s < 300 ? { success: true, result: x } : { success: false, errors: [{ message: x }] })); };
  if (!S.viva) return j('Invalid API Token', 401); if (u.pathname === '/accounts') return j([{ id: 'cta' }]);
  const cuerpo = Buffer.concat(p).toString('latin1'); let k;
  if (m === '/workers/scripts') return j(Object.keys(S.w).map(id => ({ id })));
  if (m === '/workers/durable_objects/namespaces') return j(Object.entries(S.w).flatMap(([s, w]) => (w.clases ?? []).map(c => ({ id: s + '.' + c, name: s + '_' + c, script: s, class: c }))));
  if ((k = m.match(/scripts\/([\w-]+)\/schedules/))) { if (q.method === 'PUT') S.w[k[1]].cron = JSON.parse(cuerpo); return j({ schedules: S.w[k[1]].cron }); }
  if (/subdomain$/.test(m)) { pub.push(JSON.parse(cuerpo).enabled); return j({}); }
  if ((k = m.match(/scripts\/([\w-]+)$/))) { if (q.method === 'DELETE') { delete S.w[k[1]]; return j({}); } const md = JSON.parse(cuerpo.match(/name="metadata"\r\n\r\n(.*)\r\n/)[1]); S.w[k[1]] = { cron: [], clases: md.migrations?.new_sqlite_classes ?? S.w[k[1]]?.clases, md, codigo: cuerpo.length }; return j({}); }
  if ((k = m.match(/namespaces\/prueba-n2-(\w+)\.Base\/export/))) { if (S.falla-- > 0) return j('ocupado', S.falla % 2 ? 429 : 503, S.falla % 2 ? { 'retry-after': '1' } : {}); const z = E + 'falso.zip'; execFileSync('python3', ['-I', '-c', 'import sys,zipfile,os\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_STORED,allowZip64=True)\nz.write(sys.argv[2],"main.sqlite")\nw=sys.argv[2]+"-wal"\nz.write(w,"main.sqlite-wal") if os.path.exists(w) else None\nz.writestr("INCOMPLETE.txt" if sys.argv[3]=="1" else "BOOKMARK.txt","x")', z, arch(k[1]), S.inc ? '1' : '0']); r.writeHead(200, { 'content-type': 'application/zip' }); return r.end(fs.readFileSync(z)); }
  if (m === '/graphql') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ data: { viewer: { accounts: [{ durableObjectsInvocationsAdaptiveGroups: [{ sum: { requests: 1, errors: 0 }, quantiles: { cpuTimeP50: 1, cpuTimeP99: 1 }, dimensions: { datetimeMinute: 'x', status: 'success' } }] }] } }, errors: null })); } j('ruta desconocida ' + m, 404); }); });
await new Promise(r => srv.listen(0, r)); const env = { ...process.env, CF_API: 'http://127.0.0.1:' + srv.address().port, NODE_USE_ENV_PROXY: '0', PAUSA: '50' };
const n = (...a) => new Promise(ok => { const p = spawn('node', ['herramientas/nube.mjs', ...a], { env }); let s = ''; p.stdout.on('data', x => s += x); p.stderr.on('data', x => s += x); p.on('close', c => ok({ c, s })); });
let mal = 0; const ve = (q, ok, x = '') => { console.log(ok ? 'BIEN' : 'MAL ', q); if (!ok) { mal++; console.log(String(x).slice(-900)); } };
fs.rmSync(E + 'copias', { recursive: true, force: true }); const manana = new Date(Date.now() + 864e5).toISOString().slice(0, 10); let r;
for (const b of BASES) { r = await n('publicar', b, manana); if (r.c) ve('publicar ' + b, false, r.s); } const cr = Object.values(S.w).flatMap(w => w.cron);
ve('publica 3 Workers, sin dirección pública y con 4 tareas o menos', Object.keys(S.w).length === 4 && pub.every(x => x === false) && cr.length <= 4, r.s);
r = await n('publicar', 'principal', '2026-01-01'); ve('rechaza un día de carga pasado', r.c && /futuro/.test(r.s), r.s);
r = await n('limpiar'); ve('no borra si falta la copia', r.c && /falta la copia/.test(r.s) && Object.keys(S.w).length === 4, r.s);
S.viva = false; r = await n('recoger'); ve('clave vencida: avisa y no toca nada', r.c && /CLAVE/.test(r.s) && Object.keys(S.w).length === 4, r.s); r = await n('limpiar', 'sin-copia'); ve('clave vencida: tampoco limpia', r.c && Object.keys(S.w).length === 4, r.s);
S.viva = true; S.inc = true; r = await n('recoger'); ve('detecta copias incompletas', (r.s.match(/INCOMPLETA/g) ?? []).length === 3, r.s);
S.inc = false; S.falla = 2; fs.rmSync(E + 'copias', { recursive: true }); r = await n('recoger'); ve('clave nueva, sin ningún dato local y con API ocupada: recoge las tres bases', !r.c && /principal ok .*publicadas 7 correctas 7 repetidas 0/.test(r.s) && /fallas ok .*publicadas 6 correctas 6 repetidas 0/.test(r.s) && /crecimiento ok .*publicadas 3 correctas 3/.test(r.s), r.s); console.log(r.s);
r = await n('parar', manana); ve('parar deja cero tareas y el cierre en la hora actual', !r.c && Object.entries(S.w).every(([k, w]) => k === 'app-ajena' || !w.cron.length && JSON.parse(w.md.bindings[0].text).CIERRE <= Date.now() && !w.md.migrations), r.s);
r = await n('limpiar'); ve('limpia solo lo suyo', !r.c && Object.keys(S.w).join() === 'app-ajena', r.s); srv.close(); process.exit(mal ? 1 : 0);
