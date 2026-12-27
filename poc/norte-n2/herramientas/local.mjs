// Ensayo local: recorre 60 días con reloj virtual, usando las mismas tareas programadas que se publicarían.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import fs from 'node:fs';
import { BASES, E, compila, config, crons, toca } from './config.mjs';
export const D0 = Date.UTC(2026, 11, 28), MIN = 6e4, cuales = process.argv[2] ? process.argv[2].split(',') : BASES;
export async function abre(b, extra = {}, cfg = {}) {
  const dir = E + 'bases/' + (extra.dir ?? b); if (extra.de) { fs.rmSync(dir, { recursive: true, force: true }); fs.cpSync(E + 'bases/' + extra.de, dir, { recursive: true }); extra.sigue = 1; } if (!extra.sigue) fs.rmSync(dir, { recursive: true, force: true });
  const t = b === 'fallas'; return new Miniflare(convertV4MiniflareOptions({ name: b, modules: true, script: compila(b, true), compatibilityDate: '2026-12-01', bindings: { CONFIG: JSON.stringify({ ...config(b, D0), ...cfg }), ...(t ? { RESTAURA_FALSA: '1' } : {}), ...extra.env },
    durableObjects: { BASE: { className: 'Base', useSQLite: true }, FUENTE: { className: 'Fuente', useSQLite: true }, ...(t ? { TESTIGO: { className: 'Testigo', useSQLite: true } } : {}) }, resourcePersistencePath: dir }));
}
export function manos(mf) { const pide = async (o, m, ...a) => { const r = await mf.dispatchFetch('http://x/', { method: 'POST', body: JSON.stringify({ o, m, a }) }); const t = await r.text(); if (!r.ok) throw Error(t.slice(0, 300)); return JSON.parse(t); }; return { pide, sql: q => pide('BASE', 'sql', q) }; }
export async function corre(b, x = {}) {
  const mf = await abre(b, x), { pide, sql } = manos(mf), cr = crons(b, D0), c = config(b, D0), al = { BASE: null, TESTIGO: null }; let t = x.desde ?? D0 - 6 * 36e5, pasos = 0, muertes = 0, trasCierre = 0, cronesTras = 0, sinAlarma = 0, sigCron = t, foto, fin = x.hasta ?? D0 + 60 * 864e5;
  const sig = desde => { for (let y = desde; y <= fin; y += 30 * MIN) if (cr.some(e => toca(e, y)) && !x.sinCron?.(y)) return y; return Infinity; }; sigCron = sig(sigCron);
  for (;;) {
    const a = al.BASE ?? Infinity, z = al.TESTIGO ?? Infinity; t = Math.max(Math.min(a, z, sigCron), t); if (Math.min(a, z, sigCron) === Infinity) break;
    if (t >= c.CIERRE && !foto) foto = JSON.stringify(await sql('SELECT count(*) n FROM bitacora'));
    const quien = sigCron <= a && sigCron <= z ? 'cron' : z <= a ? 'TESTIGO' : 'BASE';
    try {
      if (quien === 'cron') { sigCron = sig(sigCron + 30 * MIN); if (t >= c.CIERRE) cronesTras++; al.BASE = (await pide('BASE', 'llama', 'despierta', t)).a; }
      else { pasos++; if (t >= c.CIERRE) trasCierre++; al[quien] = (await pide(quien, 'llama', 'alarma', t)).a; if (quien === 'TESTIGO') al.BASE = await pide('BASE', 'proxima'); }
    } catch (e) { if (!/provocada/.test(e.message)) console.log(b, 'ERROR', e.message); muertes++; al.BASE = await pide('BASE', 'proxima'); if (b === 'fallas') al.TESTIGO = await pide('TESTIGO', 'proxima'); if (quien === 'BASE' && al.BASE == null) { sinAlarma++; if (x.reintenta !== false) al.BASE = t + 2000; } }
  }
  const r = { b, cr, sinAlarma, cuenta: await pide('BASE', 'cuenta'), pasos, muertes, alarmasTrasCierre: trasCierre, cronesTrasCierre: cronesTras, noches: await sql('SELECT n, etapa, arranques, round((fin - inicio) / 60000.0, 1) minutos FROM noches'), uso: await sql('SELECT * FROM uso'), met: await sql('SELECT k / 100000 n, count(*) c, sum(c + sma50 + sma200) a, sum(mom + vol) b, sum(max52) m, sum(pts * (k % 1000)) p FROM metricas GROUP BY 1'), pub: await sql('SELECT n, sesion, huella, length(paquete) gz, reporte FROM publicaciones'), errores: await sql("SELECT noche, paso, res, det FROM bitacora WHERE res NOT IN ('ok')"), otras: await sql("SELECT noche, paso, res, det FROM bitacora WHERE paso IN ('restauración', 'archivo repetido', 'cierre', 'comprobar')"), apartados: await sql('SELECT * FROM apartados'), estado: await sql('SELECT k, substr(v, 1, 90) v FROM estado'), dias: await sql('SELECT count(*) n, sum(length(datos)) b FROM dias') };
  await mf.dispose(); return r;
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const t0 = Date.now(); const rs = await Promise.all(cuales.map(corre)); fs.writeFileSync(E + 'ensayo.json', JSON.stringify(rs)); for (const r of rs) { console.log('\n=====', r.b, r.cr); console.log({ pasos: r.pasos, muertes: r.muertes, alarmasTrasCierre: r.alarmasTrasCierre, cronesTrasCierre: r.cronesTrasCierre }); for (const k of ['noches', 'uso', 'pub', 'errores', 'otras', 'apartados', 'estado', 'dias']) { console.log(k); for (const x of r[k]) console.log('  ', JSON.stringify(x).slice(0, 330)); } } console.log((Date.now() - t0) / 1000 | 0, 's'); }
