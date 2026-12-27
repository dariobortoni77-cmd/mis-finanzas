// Prueba en Cloudflare real, solo por API REST. Uso: node herramientas/nube.mjs <listar|crear|ronda N|frio MIN|medir|escala|limpiar>
// La identificación de la cuenta se guarda en estado/ (ignorado por git). La clave la pone el entorno; aquí va un valor falso.
import fs from 'node:fs'; import { arma, E, CORRIDAS, esquema, HISTORIA, universo, RONDAS, TODOS } from './arma.mjs';
const P = 'prueba-3a-', API = 'https://api.cloudflare.com/client/v4', F = E + 'nube.json';
const S = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : {}, guarda = () => fs.writeFileSync(F, JSON.stringify(S));
const H = { Authorization: 'Bearer ' + (process.env.CLOUDFLARE_API_TOKEN || 'x'.repeat(40)) }, espera = ms => new Promise(r => setTimeout(r, ms));
async function api(metodo, ruta, cuerpo, tolera) {
  for (let i = 0; ; i++) {
    const f = cuerpo instanceof FormData, r = await fetch(API + ruta, { method: metodo, headers: f || !cuerpo ? H : { ...H, 'Content-Type': 'application/json' }, body: f ? cuerpo : cuerpo && JSON.stringify(cuerpo) }).catch(e => ({ status: 599, json: async () => ({ errors: [e.message] }) }));
    const j = await r.json().catch(() => ({})); if (r.status < 300 && j.success !== false) return j.result ?? j;
    if (i < 3 && metodo === 'GET' && (r.status >= 500 || r.status === 429)) { await espera(2000 * 2 ** i); continue; }
    if (tolera) return null; throw Error(`${metodo} ${ruta.replace(S.cta, '…')}: ${r.status} ${JSON.stringify(j.errors ?? j).replaceAll(S.cta ?? '\0', '…').slice(0, 400)}`);
  }
}
const cta = async () => { if (!S.cta) { const c = await api('GET', '/accounts'); if (c.length !== 1) throw Error('cuentas visibles: ' + c.length); S.cta = c[0].id; guarda(); } return '/accounts/' + S.cta; };
const C = await cta();
const sql = async (db, q, params) => (await api('POST', `${C}/d1/database/${S[db]}/query`, { sql: q, params })) [0];
async function listar() {
  const w = await api('GET', C + '/workers/scripts'), d = await api('GET', C + '/d1/database'), o = await api('GET', C + '/workers/durable_objects/namespaces', null, true);
  const t = []; for (const x of w) for (const s of (await api('GET', `${C}/workers/scripts/${x.id}/schedules`)).schedules) t.push(x.id + ' ' + s.cron);
  return { workers: w.map(x => x.id), bases: d.map(x => x.name), objetos: o?.map(x => x.name) ?? 'sin permiso', tareas: t };
}
async function sube(nombre, codigo, archivo, bindings, extra = {}, partes = {}) {
  const f = new FormData(); f.append('metadata', JSON.stringify({ main_module: archivo, compatibility_date: '2026-12-01', bindings, ...extra }));
  f.append(archivo, new Blob([codigo], { type: 'application/javascript+module' }), archivo);
  for (const [k, v] of Object.entries(partes)) f.append(k, new Blob([v], { type: 'application/octet-stream' }), k);
  const r = await api('PUT', `${C}/workers/scripts/${P}${nombre}`, f);
  return r.startup_time_ms;
}
let A;
const subeEsc = ([n, vs, paso], nueva) => {
  A ??= arma(); S.sec ??= A.secretos; S.m0 ??= Math.ceil(Date.now() / 6e4 / 12) * 12; guarda();
  const b = [['ESCENARIO', n], ['VARIANTES', vs], ['PASO', String(paso)], ['M0', String(S.m0)], ['EXTERNO', 'https://registry.npmjs.org/knex'], ['VEZ', String(Date.now())]].map(([name, text]) => ({ type: 'plain_text', name, text }));
  b.push(...Object.entries(S.sec).map(([name, text]) => ({ type: 'secret_text', name, text })), { type: 'd1', name: 'REAL', id: S.real }, { type: 'd1', name: 'HIST', id: S.hist }, { type: 'service', name: 'PROVEEDOR', service: P + 'proveedor' });
  if (n === 'objeto') b.push({ type: 'durable_object_namespace', name: 'OBJ', class_name: 'Nocturno' });
  return sube(n, A.worker, 'worker.js', b, n === 'objeto' && nueva ? { migrations: { new_tag: 'v1', new_sqlite_classes: ['Nocturno'] } } : {});
};
const cierra = n => api('POST', `${C}/workers/scripts/${P}${n}/subdomain`, { enabled: false, previews_enabled: false }, true);
const cron = (n, c) => api('PUT', `${C}/workers/scripts/${P}${n}/schedules`, c.map(cron => ({ cron })));
const [orden, arg] = process.argv.slice(2);
if (orden === 'listar') console.log(await listar());
if (orden === 'crear') {
  A = arma(); const t = A.modulos['./a.json.bin'].toString(), j = JSON.parse(t).results.map(r => ({ T: r.T, o: r.o, c: r.c, v: r.v })), liq = n => JSON.stringify({ results: j.filter(r => r.c >= 5).sort((a, b) => b.c * b.v - a.c * a.v).slice(0, n) });
  for (const [k, n] of [['real', 1500], ['hist', 100]]) {
    S[k] = (await api('POST', C + '/d1/database', { name: P + k })).uuid; guarda();
    for (const s of (esquema + ';' + CORRIDAS).split(';')) if (s.trim()) await sql(k, s);
    console.log(k, 'universo', (await sql(k, universo(), [liq(n), n])).meta.rows_written);
  }
  console.log('historia', (await sql('hist', HISTORIA, [liq(100)])).meta); await sql('hist', `INSERT INTO sesiones VALUES (251, '2026-12-25', 11500, 'simulado', '')`);
  console.log('proveedor, arranque ms', await sube('proveedor', A.proveedor, 'proveedor.js', [], {}, A.modulos)); await cierra('proveedor');
}
if (orden === 'ronda') {
  for (const s of CORRIDAS.split(';')) if (s.trim()) await sql('real', s);
  const otras = TODOS.map(x => x[0]).filter(n => S.activos?.includes(n)); for (const n of otras) await cron(n, []);
  for (const e of RONDAS[arg]) { console.log(e[0], 'arranque ms', await subeEsc(e, !S['ya_' + e[0]])); S['ya_' + e[0]] = 1; await cierra(e[0]); await cron(e[0], [e[2] === 1 ? '* * * * *' : `*/${e[2]} * * * *`]); }
  S.activos = RONDAS[arg].map(e => e[0]); S['ronda' + arg] = Date.now(); guarda(); console.log((await listar()).tareas);
}
if (orden === 'parar') { for (const n of S.activos ?? []) await cron(n, []); S.activos = []; guarda(); }
if (orden === 'frio') { // republica cada 4 minutos (segundo 20 de un minuto impar) para forzar arranques en frío
  const fin = Date.now() + arg * 6e4; while (Date.now() < fin) { const m = Date.now() / 6e4, sig = (Math.floor((m - 1.34) / 4) + 1) * 4 + 1.34; await espera((sig - m) * 6e4); if (!S.activos) break;
    for (const e of TODOS.filter(e => S.activos.includes(e[0]))) await subeEsc(e).catch(x => console.log(new Date().toISOString(), x.message)); } console.log('fin');
}
if (orden === 'medir') { // se identifica por versión: en Workers nuevos la analítica tarda en mostrar el nombre
  const de = {}; for (const n of [...TODOS.map(e => e[0]), 'proveedor']) for (let p = 1; p < 9; p++) { const l = (await api('GET', `${C}/workers/scripts/${P}${n}/versions?per_page=100&page=${p}`, null, true))?.items ?? []; for (const x of l) de[x.id] = n; if (l.length < 100) break; }
  S.versiones = { ...S.versiones, ...de }; guarda();
  const gql = async cuerpo => { const j = await api('POST', '/graphql', { query: `{viewer{accounts(filter:{accountTag:"${S.cta}"}){${cuerpo}}}}` }); if (j.errors) throw Error(JSON.stringify(j.errors).replaceAll(S.cta, '…')); return (j.data ?? j).viewer.accounts[0]; };
  const d = new Date(S.ronda1 - 6e5).toISOString(), g = []; let desde = d;
  for (;;) { const l = (await gql(`workersInvocationsAdaptive(limit:5000,orderBy:[datetime_ASC],filter:{datetime_gt:"${desde}"}){sum{requests errors}avg{sampleInterval}quantiles{cpuTimeP50 wallTimeP50}dimensions{datetime scriptVersion status}}`)).workersInvocationsAdaptive;
    g.push(...l.map(x => ({ s: S.versiones[x.dimensions.scriptVersion] ?? '?', t: x.dimensions.datetime, st: x.dimensions.status, n: x.sum.requests, muestra: x.avg.sampleInterval, c: x.quantiles.cpuTimeP50 / 1000, w: x.quantiles.wallTimeP50 / 1000 }))); if (l.length < 5000) break; desde = l.at(-1).dimensions.datetime; }
  const obj = {}; for (const [k, x] of [['inv', 'durableObjectsInvocationsAdaptiveGroups(limit:2000,filter:{datetimeMinute_geq:"D"}){sum{requests errors}quantiles{cpuTimeP50 cpuTimeP99 wallTimeP50}dimensions{datetimeMinute status}}'], ['per', 'durableObjectsPeriodicGroups(limit:2000,filter:{datetimeMinute_geq:"D"}){sum{cpuTime rowsRead rowsWritten duration exceededCpuErrors}dimensions{datetimeMinute}}']]) obj[k] = await gql(x.replace('D', d)).then(r => Object.values(r)[0], e => e.message);
  const d1 = await gql(`d1AnalyticsAdaptiveGroups(limit:50,filter:{date_geq:"${d.slice(0, 10)}"}){sum{rowsRead rowsWritten}dimensions{date}}`);
  const c = (await sql('real', 'SELECT * FROM corridas')).results; fs.writeFileSync(E + 'medido.json', JSON.stringify({ g, c, obj, d1 })); console.log(g.length, 'grupos,', c.length, 'corridas', JSON.stringify(d1), JSON.stringify(obj).slice(0, 700));
}
if (orden === 'escala') { // radar leyendo 1,500 x 252 filas: 1,500 empresas virtuales sobre las 100 reales, sin escribir
  const Q = (await import('../../fase3a/src/sql.js')).METRICAS.replace(/^INSERT OR REPLACE INTO metricas\s*/, '').replace('FROM simbolos s CROSS JOIN cierres h ON h.id = s.id', `FROM (SELECT a.id * 100 + b.id id, b.id base FROM simbolos b CROSS JOIN (SELECT id FROM simbolos LIMIT 15) a) s CROSS JOIN cierres h ON h.id = s.base`);
  for (let i = 0; i < (+arg || 2); i++) { const r = await sql('hist', `SELECT count(*) n FROM (${Q})`, [252]); console.log(r.results, r.meta); }
}
if (orden === 'limpiar') {
  for (const n of TODOS.map(e => e[0]).concat('proveedor')) { await cron(n, []).catch(() => {}); console.log(n, await api('DELETE', `${C}/workers/scripts/${P}${n}?force=true`, null, true) === null ? 'no estaba' : 'borrado'); }
  for (const d of (await api('GET', C + '/d1/database')).filter(d => d.uuid === S.real || d.uuid === S.hist)) { await api('DELETE', `${C}/d1/database/${d.uuid}`); console.log(d.name, 'borrada'); }
  console.log(await listar());
}
