// Cloudflare real, solo por API. La clave la pone el entorno. No necesita nada guardado de antes: todo se descubre por el prefijo.
// node herramientas/nube.mjs revisar | publicar BASE AAAA-MM-DD [puerta] | cerrar BASE FECHA puerta|semana MINUTOS [con-tareas] | parar [FECHA] | recoger | limpiar [sin-copia]
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) { console.error('falta NODE_USE_ENV_PROXY=1: la clave la pone el proxy'); process.exit(2); }
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { BASES, E, compila, config, crons } from './config.mjs'; import { verifica } from './verifica.mjs';
const P = 'prueba-n2-', API = process.env.CF_API ?? 'https://api.cloudflare.com/client/v4', H = { Authorization: 'Bearer ' + (process.env.CLOUDFLARE_API_TOKEN || 'x'.repeat(40)) }, espera = ms => new Promise(r => setTimeout(r, ms)), PAUSA = +(process.env.PAUSA ?? 5000);
let cta; const tapa = s => String(s).replaceAll(cta ?? '\0', '…').slice(0, 400);
async function pide(metodo, ruta, cuerpo, crudo) {
  for (let i = 0; ; i++) {
    const f = cuerpo instanceof FormData, r = await fetch(API + ruta, { method: metodo, headers: f || !cuerpo ? H : { ...H, 'Content-Type': 'application/json' }, body: f ? cuerpo : cuerpo && JSON.stringify(cuerpo) }).catch(e => e);
    if (r instanceof Error) { if ((metodo === 'GET' || ruta === '/graphql') && i < 5) { await espera(PAUSA); continue; } throw Error(tapa(`${metodo} ${ruta}: sin conexión`)); }
    if (r.ok && crudo) return Buffer.from(await r.arrayBuffer()); const j = await r.json().catch(() => ({}));
    if (r.ok && j.success !== false) return j.result ?? j;
    if (r.status === 401 || r.status === 403) throw Error('CLAVE: Cloudflare no aceptó la clave (vencida, revocada o sin permiso). No se borró nada; los datos siguen en Cloudflare. Hay que crear una clave nueva con los mismos dos permisos.');
    if (metodo === 'GET' && i < 5 && (r.status === 429 || r.status === 503 || r.status === 409)) { await espera((+r.headers.get('retry-after') || 0) * 1000 || PAUSA * 2 ** i); continue; }
    throw Error(tapa(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(j.errors ?? j)}`));
  }
}
const cuentas = await pide('GET', '/accounts'); if (cuentas.length !== 1) throw Error('cuentas visibles: ' + cuentas.length); cta = cuentas[0].id; const C = '/accounts/' + cta;
const lista = async () => { const w = (await pide('GET', C + '/workers/scripts')).map(x => x.id), o = await pide('GET', C + '/workers/durable_objects/namespaces'), t = []; for (const x of w) for (const s of (await pide('GET', `${C}/workers/scripts/${x}/schedules`)).schedules) t.push(x + '  ' + s.cron); return { w, o, t }; };
const [orden, a, b, c] = process.argv.slice(2);
if (orden === 'revisar') { const l = await lista(); console.log({ mios: l.w.filter(x => x.startsWith(P)), ajenos: l.w.filter(x => !x.startsWith(P)).length, bases: l.o.map(x => x.name), tareas: l.t }); }
// cierre: hora de cierre distinta (parar usa la hora actual). La puerta corre un día antes que la semana, con cuota propia.
async function publica(a, b, c, cierre) {
  if (!BASES.includes(a)) throw Error('base desconocida'); const D0 = Date.parse(b + 'T00:00:00Z'), n = P + (c === 'puerta' ? 'puerta' : a), nueva = !(await lista()).w.includes(n);
  const cfg = c === 'puerta' ? { ...config(a, D0), CIERRE: Date.now() + 5 * 36e5, RITMO: 200, TOPE: { l: 3e6, e: 4e4, sol: 1e4, gbs: 2000, bytes: 6e7 } } : config(a, D0), clases = a === 'fallas' ? ['Base', 'Fuente', 'Testigo'] : ['Base', 'Fuente'];
  if (cierre) { if (nueva) throw Error('no existe ' + n); cfg.CIERRE = cierre; } else if (c !== 'puerta' && D0 <= Date.now()) throw Error('el día de carga debe ser futuro');
  const f = new FormData(); f.append('metadata', JSON.stringify({ main_module: 'w.js', compatibility_date: '2026-12-01', bindings: [{ type: 'plain_text', name: 'CONFIG', text: JSON.stringify(cfg) }, ...clases.map(k => ({ type: 'durable_object_namespace', name: k.toUpperCase(), class_name: k }))], ...(nueva ? { migrations: { new_tag: 'v1', new_sqlite_classes: clases } } : {}) }));
  f.append('w.js', new Blob([compila(a)], { type: 'application/javascript+module' }), 'w.js'); await pide('PUT', `${C}/workers/scripts/${n}`, f);
  await pide('POST', `${C}/workers/scripts/${n}/subdomain`, { enabled: false, previews_enabled: false }); // sin dirección pública
  const cr = cierre && !process.argv.includes('con-tareas') ? [] : c === 'puerta' ? ['*/5 * * * *'] : crons(a, D0); await pide('PUT', `${C}/workers/scripts/${n}/schedules`, cr.map(cron => ({ cron }))); console.log(n, cr, 'cierre', new Date(cfg.CIERRE).toISOString());
}
if (orden === 'publicar') await publica(a, b, c);
if (orden === 'cerrar') await publica(a, b, c, Date.now() + (+process.argv[6] || 0) * 6e4); // adelanta el cierre N minutos desde ahora
if (orden === 'parar') for (const x of (await lista()).w.filter(x => x.startsWith(P))) { // conserva los datos: quita tareas y adelanta el cierre a este momento
  const n = x.slice(P.length); await pide('PUT', `${C}/workers/scripts/${x}/schedules`, []); await publica(n === 'puerta' ? 'fallas' : n, a ?? '2026-12-28', n === 'puerta' ? 'puerta' : undefined, Date.now()); }
if (orden === 'recoger') {
  const dir = E + 'copias/'; fs.mkdirSync(dir, { recursive: true }); const l = await lista(), res = [];
  for (const o of l.o.filter(o => o.script?.startsWith(P) && o.class === 'Base')) {
    const n = o.script.slice(P.length), z = dir + n + '.zip', d = dir + n; fs.writeFileSync(z, await pide('GET', `${C}/workers/durable_objects/namespaces/${o.id}/export?durable_object_name=unica&jurisdiction=none`, null, true));
    fs.rmSync(d, { recursive: true, force: true }); execFileSync('python3', ['-I', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\n[z.extract(n,sys.argv[2]) for n in z.namelist() if n in ("main.sqlite","main.sqlite-wal","BOOKMARK.txt","INCOMPLETE.txt")]', z, d]);
    if (fs.existsSync(d + '/INCOMPLETE.txt')) { console.log(n, 'COPIA INCOMPLETA: repetir más tarde'); continue; }
    const v = verifica(d + '/main.sqlite', n === 'puerta' ? 'fallas' : n); v.nombre = n; res.push(v); console.log(n, v.integridad, v.noches.map(x => x.etapa).join(', '), '| publicadas', v.publicaciones.length, 'correctas', v.publicaciones.filter(x => x.ok).length, 'repetidas', v.repetidos);
  }
  const cpu = {}; for (const o of l.o.filter(o => o.script?.startsWith(P))) { const j = await pide('POST', '/graphql', { query: `{viewer{accounts(filter:{accountTag:"${cta}"}){durableObjectsInvocationsAdaptiveGroups(limit:5000,filter:{namespaceId:"${o.id}",date_geq:"${new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10)}"}){sum{requests errors}quantiles{cpuTimeP50 cpuTimeP99}dimensions{datetimeMinute status}}}}}` }); cpu[o.script + '/' + o.class] = j.errors?.length ? 'error: ' + tapa(j.errors[0].message) : (j.data ?? j).viewer?.accounts?.[0]?.durableObjectsInvocationsAdaptiveGroups ?? 'sin datos'; }
  // consumo por día según Cloudflare; se compara con el contador propio, que nunca debe quedar por debajo
  const real = {}; for (const o of l.o.filter(o => o.script?.startsWith(P))) { const f = `filter:{namespaceId:"${o.id}",date_geq:"${new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10)}"}`, j = await pide('POST', '/graphql', { query: `{viewer{accounts(filter:{accountTag:"${cta}"}){p:durableObjectsPeriodicGroups(limit:1000,${f}){sum{rowsRead rowsWritten cpuTime duration exceededCpuErrors exceededMemoryErrors fatalInternalErrors}dimensions{date}}i:durableObjectsInvocationsAdaptiveGroups(limit:1000,${f}){sum{requests errors}quantiles{cpuTimeP50 cpuTimeP999}dimensions{date status}}}}}` }); real[o.script + '/' + o.class] = j.errors?.length ? tapa(j.errors[0].message) : (j.data ?? j).viewer?.accounts?.[0]; }
  for (const v of res) for (const u of v.uso) { const x = real[P + (v.nombre ?? v.base) + '/Base']?.p?.find(x => x.dimensions.date === new Date(u.dia * 864e5).toISOString().slice(0, 10))?.sum; console.log(v.nombre ?? v.base, u.dia, 'contado', u.l, u.e, '| Cloudflare', x ? `${x.rowsRead} ${x.rowsWritten}` : 'sin datos', x && (x.rowsRead > u.l || x.rowsWritten > u.e) ? 'POR DEBAJO' : ''); }
  fs.writeFileSync(dir + 'resumen.json', JSON.stringify({ res, cpu, real })); console.log('CPU:', Object.entries(cpu).map(([k, v]) => k + ' ' + (Array.isArray(v) ? v.length + ' minutos' : v)).join(' | '));
}
if (orden === 'limpiar') {
  const l = await lista(), mios = l.w.filter(x => x.startsWith(P)); if (a !== 'sin-copia') for (const x of mios) if (!fs.existsSync(E + 'copias/' + x.slice(P.length) + '/main.sqlite')) throw Error('falta la copia de ' + x + '; no se borró nada');
  for (const x of mios) { await pide('PUT', `${C}/workers/scripts/${x}/schedules`, []); await pide('DELETE', `${C}/workers/scripts/${x}?force=true`); console.log(x, 'borrado'); } const f = await lista(); console.log({ quedan: f.w.filter(x => x.startsWith(P)), ajenos: f.w.length - f.w.filter(x => x.startsWith(P)).length, bases: f.o.length, tareas: f.t });
}
