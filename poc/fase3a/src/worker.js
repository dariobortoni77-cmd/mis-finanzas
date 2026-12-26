import * as Q from './sql.js';
import { avisa } from './push.js';

const MAX = 1_950_000; // D1 admite textos de hasta 2,000,000 bytes

async function descarga(url, cabeceras) {
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(url, { headers: cabeceras, signal: AbortSignal.timeout(20000) }); } catch { r = null; }
    if (r?.ok) { const t = await r.text(); if (t.length > MAX) throw Error('respuesta demasiado grande'); return t; }
    await r?.body?.cancel();
    if (i >= 2 || (r && r.status < 500 && r.status !== 429)) throw Error('proveedor ' + (r ? r.status : 'sin respuesta'));
    await new Promise(ok => setTimeout(ok, 200 * 2 ** i));
  }
}
const suma = rs => rs.reduce((a, r) => ({ leidas: a.leidas + (r.meta.rows_read || 0), escritas: a.escritas + (r.meta.rows_written || 0), ms: a.ms + (r.meta.duration || 0) }), { leidas: 0, escritas: 0, ms: 0 });

// Carga una sesión. Todo o nada: batch() es una transacción.
export async function carga(env, fecha, { universo = 0 } = {}) {
  const t = await descarga(`${env.PROVEEDOR}/v2/aggs/grouped/locale/us/market/stocks/${fecha}?adjusted=true`, { Authorization: 'Bearer ' + env.CLAVE });
  const q = env.DB, uso = [];
  if (universo) uso.push(await q.prepare(Q.UNIVERSO).bind(t, universo).run());
  // Revisión en SQL antes de escribir: ¿es JSON válido?, ¿cuántos símbolos trae?
  const v = await q.prepare(`SELECT CASE WHEN json_valid(?1) THEN coalesce(json_array_length(?1, '$.results'), 0) ELSE -1 END n,
    (SELECT k FROM sesiones WHERE fecha = ?2) ya, u.k, u.n antes, u.fecha FROM (SELECT 1) LEFT JOIN (SELECT * FROM sesiones ORDER BY k DESC LIMIT 1) u`).bind(t, fecha).first();
  if (v.n === -1) throw Error('respuesta dañada');
  if (v.n === 0) return { fecha, sesion: false };                    // día festivo
  if (v.antes && v.n < v.antes * 0.8) throw Error(`respuesta incompleta: ${v.n} de ${v.antes}`);
  if (v.ya == null && v.fecha > fecha) throw Error('sesión fuera de orden');
  const k = v.ya ?? (v.k ?? 0) + 1;
  uso.push(...await q.batch([
    q.prepare(Q.CARGA).bind(t, k),
    q.prepare(Q.SALTOS).bind(k),
    q.prepare(Q.APARTA).bind(k),
    q.prepare(`INSERT OR REPLACE INTO sesiones VALUES (?1, ?2, ?3, 'simulado', ?4)`).bind(k, fecha, v.n, new Date().toISOString())]));
  return { fecha, sesion: true, simbolos: v.n, bytes: t.length, d1: suma(uso) };
}
export async function radar(env, fecha) {
  const q = env.DB, d = await q.prepare('SELECT k FROM sesiones WHERE fecha = ?1').bind(fecha).first('k');
  const r = await q.batch([q.prepare(Q.METRICAS).bind(d), q.prepare(Q.SENALES).bind(d)]);
  const n = await q.prepare('SELECT count(*) n FROM senales WHERE k = ?1').bind(d).first('n');
  return { candidatas: n, d1: suma(r) };
}
async function noche(env, fecha) {
  let estado = 'ok', det;
  try { det = await carga(env, fecha); if (det.sesion) det.radar = await radar(env, fecha); else estado = 'sin sesión'; }
  catch (e) { estado = 'error'; det = { error: e.message }; }
  await env.DB.prepare('INSERT INTO bitacora (cuando, tarea, estado, detalle) VALUES (?1, ?2, ?3, ?4)').bind(new Date().toISOString(), 'noche ' + fecha, estado, JSON.stringify(det)).run();
  if (estado === 'ok' && env.PUSH_SUS) det.aviso = (await avisa(JSON.parse(env.PUSH_SUS), JSON.parse(env.VAPID_JWK), env.CONTACTO, 'Tu reporte está listo')).status;
  return { estado, ...det };
}
async function igual(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return crypto.subtle.timingSafeEqual(await h(a), await h(b));
}
export default {
  // La sesión de Nueva York que acaba de cerrar (corre 01:30 UTC, después de las 8:15 PM ET).
  async scheduled(ev, env) { await noche(env, new Date(ev.scheduledTime - 6 * 36e5).toISOString().slice(0, 10)); },
  async fetch(req, env) {
    const u = new URL(req.url), cab = { 'Access-Control-Allow-Origin': env.ORIGEN, Vary: 'Origin', 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cab, 'Access-Control-Allow-Headers': 'authorization' } });
    if (!await igual(req.headers.get('Authorization') || '', 'Bearer ' + env.LLAVE_APP)) return new Response('{"error":"no autorizado"}', { status: 401, headers: cab });
    const f = u.searchParams.get('fecha'), J = x => new Response(JSON.stringify(x), { headers: cab });
    try {
      if (req.method === 'GET' && u.pathname === '/v1/paquete') {
        const u1 = await env.DB.prepare('SELECT k, fecha FROM sesiones ORDER BY k DESC LIMIT 1').first(), d = u1?.k;
        if (!u1) return J({ fecha: null, precios: [] });
        const [p, s] = await env.DB.batch([env.DB.prepare(Q.PAQUETE).bind(d), env.DB.prepare(`SELECT json_group_array(json_object('s', s.s, 'pts', round(x.pts, 1), 'regla', x.regla)) j FROM senales x JOIN simbolos s ON s.id = x.id WHERE x.k = ?1`).bind(d)]);
        return new Response(`{"fecha":"${u1.fecha}","fuente":"simulado","precios":${p.results[0].j},"candidatas":${s.results[0].j}}`, { headers: cab });
      }
      if (env.PRUEBAS === '1' && req.method === 'POST') { // solo existe en la prueba local
        if (u.pathname === '/p/carga') return J(await carga(env, f, { universo: +u.searchParams.get('universo') || 0 }));
        if (u.pathname === '/p/noche') return J(await noche(env, f));
        if (u.pathname === '/p/radar') return J(await radar(env, f));
        if (u.pathname === '/p/hechos') { const t = await descarga(env.PROVEEDOR + '/frame/' + u.searchParams.get('k')); const r = await env.DB.prepare(Q.HECHOS).bind(t, u.searchParams.get('k')).run(); return J({ bytes: t.length, d1: suma([r]) }); }
        if (u.pathname === '/p/sql') { const r = await env.DB.prepare(await req.text()).all(); return J({ filas: r.results, d1: suma([r]) }); }
        // Trabajo propio del Worker sin D1: bajar, decodificar y volver a serializar como lo hace el enlace a D1.
        if (u.pathname === '/p/solo-worker') { const t = await descarga(`${env.PROVEEDOR}/v2/aggs/grouped/locale/us/market/stocks/${f}`); return J({ n: JSON.stringify({ params: [t] }).length }); }
        if (u.pathname === '/p/parse') { const t = await descarga(`${env.PROVEEDOR}/v2/aggs/grouped/locale/us/market/stocks/${f}`); return J({ n: JSON.parse(t).results.length }); }
        if (u.pathname === '/p/lecturas-paquete') return J(suma([await env.DB.prepare(Q.PAQUETE).bind((await env.DB.prepare('SELECT max(k) k FROM sesiones').first('k'))).run()]));
        if (u.pathname === '/p/nada') { const t = await fetch(env.PROVEEDOR + '/nada'); await t.text(); return J({}); }
        if (u.pathname === '/p/aviso') return J({ estado: (await avisa(JSON.parse(env.PUSH_SUS), JSON.parse(env.VAPID_JWK), env.CONTACTO, 'Tu reporte está listo')).status });
      }
      return new Response('{"error":"no existe"}', { status: 404, headers: cab });
    } catch (e) { return new Response(JSON.stringify({ error: e.message }), { status: 502, headers: cab }); }
  }
};
