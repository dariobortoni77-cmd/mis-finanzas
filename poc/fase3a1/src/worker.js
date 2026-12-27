// Un Worker por escenario (env.ESCENARIO). Solo tareas programadas: no hay dirección pública ni rutas.
import { DurableObject } from 'cloudflare:workers';
import * as Q from '../../fase3a/src/sql.js';
import { cifra, vapid } from '../../fase3a/src/push.js';

const MAX = 1_950_000, DIA = 864e5;
let vez = 0; // 0 = arranque en frío de este proceso
import ESQUEMA from '../../fase3a/esquema.sql';

async function descarga(env, cual) {
  for (let i = 0; ; i++) {
    const r = await env.PROVEEDOR.fetch('https://proveedor.invalid/' + cual);
    if (r.ok) { const t = await r.text(); if (t.length > MAX) throw Error('respuesta demasiado grande'); return t; }
    await r.body?.cancel();
    if (i >= 2 || (r.status < 500 && r.status !== 429)) throw Error('proveedor ' + r.status);
    await new Promise(ok => setTimeout(ok, 200 * 2 ** i));
  }
}
const suma = rs => rs.reduce((a, r) => ({ l: a.l + (r.meta.rows_read || 0), e: a.e + (r.meta.rows_written || 0), ms: +(a.ms + (r.meta.duration || 0)).toFixed(2) }), { l: 0, e: 0, ms: 0 });
const REVISA = `SELECT CASE WHEN json_valid(?1) THEN coalesce(json_array_length(?1, '$.results'), 0) ELSE -1 END n,
  (SELECT k FROM sesiones WHERE fecha = ?2) ya, u.k, u.n antes, u.fecha FROM (SELECT 1) LEFT JOIN (SELECT * FROM sesiones ORDER BY k DESC LIMIT 1) u`;
function decide(v, fecha) {
  if (v.n === -1) throw Error('respuesta dañada');
  if (v.n === 0) return null;
  if (v.antes && v.n < v.antes * 0.8) throw Error(`respuesta incompleta: ${v.n} de ${v.antes}`);
  if (v.ya == null && v.fecha > fecha) throw Error('sesión fuera de orden');
  return v.ya ?? (v.k ?? 0) + 1;
}
// Igual que la carga de la fase 3A; `hasta` limita cuántas empresas se escriben para cuidar la cuota.
async function carga(q, t, fecha, hasta) {
  const v0 = await q.prepare(REVISA).bind(t, fecha).run(), v = v0.results[0], k = decide(v, fecha);
  if (k == null) return { sesion: false };
  const r = await q.batch([q.prepare(Q.CARGA + ' AND s.id <= ?3').bind(t, k, hasta), q.prepare(Q.SALTOS).bind(k), q.prepare(Q.APARTA).bind(k),
    q.prepare(`INSERT OR REPLACE INTO sesiones VALUES (?1, ?2, ?3, 'simulado', '')`).bind(k, fecha, Math.min(v.n, 11500))]); // el archivo grande es la misma sesión con relleno
  return { k, n: v.n, d1: suma([v0, ...r]) };
}
async function radar(q, k) {
  const r = await q.batch([q.prepare(Q.METRICAS).bind(k), q.prepare(Q.SENALES).bind(k)]);
  return { d1: suma(r) };
}
async function aviso(env) {
  const sus = JSON.parse(env.PUSH_SUS);
  const c = await cifra(sus, 'Tu reporte está listo'), f = await vapid(sus.endpoint, JSON.parse(env.VAPID_JWK), 'mailto:nadie@example.invalid');
  return c.length + f.length; // nunca se envía
}
async function igual(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return crypto.subtle.timingSafeEqual(await h(a), await h(b));
}
// Lee solo la parte p de un archivo, sin convertir a texto el resto, y la corta entre registros.
async function parte(env, cual, p, tam) {
  const rd = (await env.PROVEEDOR.fetch('https://proveedor.invalid/' + cual)).body.getReader({ mode: 'byob' });
  let cola = new Uint8Array(0);
  for (let i = 0; ; i++) {
    const { value } = await rd.readAtLeast(tam, new Uint8Array(tam)), u = value ?? new Uint8Array(0);
    if (i === p) {
      await rd.cancel();
      let t = new TextDecoder().decode(u), pre = new TextDecoder().decode(cola);
      if (i) t = pre.slice(pre.lastIndexOf('},{') + 2) + t; else t = t.slice(t.indexOf('[') + 1);
      const ultimo = u.length < tam, fin = ultimo ? t.lastIndexOf('}]') : t.lastIndexOf('},{');
      return '{"results":[' + t.slice(0, fin + 1) + ']}';
    }
    if (u.length < tam) { await rd.cancel(); return '{"results":[]}'; }
    cola = u.slice(-400);
  }
}

const quema = n => { let x = 1; for (let i = 0; i < n; i++) x = Math.imul(x, 1664525) + 1013904223 | 0; return x; };

const ESC = {
  control: async env => { await (await env.PROVEEDOR.fetch('https://proveedor.invalid/nada')).text(); return {}; },
  // Recibir y dejar listo el archivo como lo hace el enlace a D1, sin llamar a D1.
  mover: async (env, v) => { const t = await descarga(env, v); return { b: t.length, s: JSON.stringify({ sql: Q.CARGA, params: [t] }).length }; },
  externo: async env => { const r = await fetch(env.EXTERNO, { headers: { 'User-Agent': 'prueba' } }); const t = await r.text(); return { h: r.status, b: t.length, s: JSON.stringify({ sql: Q.CARGA, params: [t] }).length }; },
  carga: async (env, v, m) => { // 1 de cada 4 corridas escribe las 1,500 empresas; las demás, 30
    const i = Math.floor(m / 2), completa = i % 4 === 0, fecha = new Date(Date.UTC(2027, 0, 4) + Math.floor(i / 12) * DIA).toISOString().slice(0, 10);
    return { completa, ...await carga(env.REAL, await descarga(env, v), fecha, completa ? 1500 : 30) };
  },
  noche: async env => { // la corrida nocturna entera, con historia de 252 sesiones y 100 empresas
    const c = await carga(env.HIST, await descarga(env, 'a.gz'), '2026-12-28', 100), r = await radar(env.HIST, c.k);
    return { c: c.d1, r: r.d1, a: await aviso(env) };
  },
  interpretar: async (env, v) => { // alternativa: interpretar aquí y mandar a D1 solo lo necesario
    const x = JSON.parse(await descarga(env, v)).results.filter(r => r.c >= 5 && r.c * r.v >= 1e6).sort((a, b) => b.c * b.v - a.c * a.v).slice(0, 1500).map(r => [r.T, r.o, r.c, r.v]);
    return { n: x.length, s: JSON.stringify({ sql: Q.CARGA, params: [JSON.stringify(x)] }).length };
  },
  // Alternativa: leer una parte por corrida. m2 = 2 partes de 700 KB; m4 = 4 de 350 KB.
  mitad: async (env, v, m) => { const [n, tam] = v === 'm2' ? [2, 7e5] : [4, 3.5e5], p = Math.floor(m / 2) % n, t = await parte(env, 'a.gz', p, tam); return { p, b: t.length, s: JSON.stringify({ sql: Q.CARGA, params: [t] }).length }; },
  // Diseño propuesto: cada corrida hace el siguiente paso pendiente (4 partes y un cierre). Si una se corta, la siguiente la repite.
  partes: async env => {
    const D = env.REAL, u = (await D.prepare(`SELECT p.fecha, count(*) hechas, sum(p.n) n, (SELECT max(k) FROM sesiones) k, max(s.k) cerrada, group_concat(p.p) ps
      FROM (SELECT max(fecha) f FROM partes) x LEFT JOIN partes p ON p.fecha = x.f LEFT JOIN sesiones s ON s.fecha = x.f`).run()).results[0];
    const nueva = !u.fecha || u.cerrada != null, fecha = nueva ? new Date(Date.parse(u.fecha ?? '2027-02-28') + DIA).toISOString().slice(0, 10) : u.fecha;
    const ya = nueva ? [] : u.ps.split(',').map(Number), p = [0, 1, 2, 3].find(i => !ya.includes(i)), k = u.k + 1;
    if (p === undefined) { // cierre: revisa que esté completo, calcula el radar y prepara el aviso
      if (u.n < 11500 * 0.8) throw Error('incompleta: ' + u.n);
      const r = await D.batch([D.prepare(Q.SALTOS).bind(k), D.prepare(Q.APARTA).bind(k), D.prepare(`INSERT OR REPLACE INTO sesiones VALUES (?1, ?2, ?3, 'simulado', '')`).bind(k, fecha, u.n), D.prepare(Q.METRICAS).bind(k), D.prepare(Q.SENALES).bind(k)]);
      return { paso: 'cierre', fecha, n: u.n, d1: suma(r), a: await aviso(env) };
    }
    const t = await parte(env, 'a.gz', p, 3.5e5);
    const r = await D.batch([D.prepare(Q.CARGA).bind(t, k), D.prepare(`INSERT OR REPLACE INTO partes SELECT ?1, ?2, json_array_length(?3, '$.results')`).bind(fecha, p, t)]);
    return { paso: p, fecha, d1: suma(r) };
  },
  // Gasta CPU a propósito para saber dónde corta Cloudflare de verdad.
  quema: async (env, v) => ({ x: quema(+v) }),
  aviso: async env => {
    if (!await igual('Bearer ' + env.LLAVE, 'Bearer ' + env.LLAVE)) throw Error('llave');
    const p = await env.REAL.prepare(Q.PAQUETE).bind(1).first('j'), a = await aviso(env);
    return { p: (await new Response(`{"precios":${p}}`).text()).length, a };
  },
  fallas: async (env, v) => { const r = await carga(env.REAL, await descarga(env, v), '2027-02-01', 30); if (r.sesion === false) return { festivo: true }; throw Error('GUARDÓ'); },
  objeto: async (env, v) => env.OBJ.get(env.OBJ.idFromName('unico')).noche(v)
};

export default {
  async scheduled(ev, env) {
    const inicio = Date.now(), fria = vez++ === 0 ? 1 : 0, m = Math.floor(ev.scheduledTime / 6e4), vs = env.VARIANTES.split(','), paso = +env.PASO || 1, v = vs[Math.floor(m / paso) % vs.length];
    let estado = 'ok', d;
    try { d = await ESC[env.ESCENARIO](env, v, m - +env.M0); } catch (e) { estado = 'error'; d = { error: e.message }; }
    await env.REAL.prepare('INSERT INTO corridas (esc, var, m, prog, inicio, fin, fria, estado, det) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
      .bind(env.ESCENARIO, v, m, ev.scheduledTime, inicio, Date.now(), fria, estado, JSON.stringify(d)).run();
  }
};

// Alternativa gratuita: el mismo trabajo dentro de un Durable Object con su propia base SQLite.
export class Nocturno extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.vez = 0;
    ctx.blockConcurrencyWhile(async () => { for (const s of ESQUEMA.split(';')) if (s.trim()) this.sql.exec(s); });
  }
  uno(q, ...b) { const c = this.sql.exec(q, ...b), f = c.toArray(); this.l += c.rowsRead; this.e += c.rowsWritten; return f; }
  async noche(v) {
    this.l = this.e = 0; if (v === 'quema') quema(1e9); const fria = this.vez++ === 0, t = await descarga(this.env, 'a.gz');
    if (v === 'escala') { // radar leyendo 1,500 x 252 filas (30 copias virtuales de 50 empresas); máximo 3 veces por la cuota diaria
      const n = this.ctx.storage.kv.get('escalas') ?? 0; if (n >= 3) return { omitida: true }; this.ctx.storage.kv.put('escalas', n + 1);
      const q = Q.METRICAS.replace(/^INSERT OR REPLACE INTO metricas\s*/, '').replace('FROM simbolos s CROSS JOIN cierres h ON h.id = s.id', 'FROM (SELECT a.id * 100 + b.id id, b.id base FROM simbolos b CROSS JOIN (SELECT id FROM simbolos LIMIT 30) a) s CROSS JOIN cierres h ON h.id = s.base');
      return { empresas: this.uno(`SELECT count(*) n FROM (${q})`, 252)[0].n, l: this.l };
    }
    if (!this.uno('SELECT count(*) n FROM simbolos')[0].n) this.siembra(t);
    return this.ctx.storage.transactionSync(() => {
      const v = this.uno(REVISA, t, '2026-12-28')[0], k = decide(v, '2026-12-28');
      this.uno(Q.CARGA + ' AND s.id <= ?3', t, k, 50); this.uno(Q.SALTOS, k); this.uno(Q.APARTA, k);
      this.uno(`INSERT OR REPLACE INTO sesiones VALUES (?1, '2026-12-28', ?2, 'simulado', '')`, k, v.n);
      this.uno(Q.METRICAS, k); this.uno(Q.SENALES, k);
      return { fria, k, l: this.l, e: this.e, filas: this.uno('SELECT count(*) n FROM cierres')[0].n, met: this.uno('SELECT count(*) n FROM metricas')[0].n };
    });
  }
  siembra(t) { // historia inventada: 50 empresas x 251 sesiones
    this.uno(Q.UNIVERSO, t, 50);
    this.uno(HISTORIA, t);
    this.uno(`INSERT INTO sesiones VALUES (251, '2026-12-25', 11500, 'simulado', '')`);
  }
}
// Cierres inventados alrededor del precio de la última sesión, para que no parezcan saltos.
const HISTORIA = `INSERT INTO cierres WITH RECURSIVE d(k) AS (SELECT 1 UNION ALL SELECT k + 1 FROM d WHERE k < 251), p AS (
    SELECT s.id, r.value ->> 'c' c FROM json_each(?1, '$.results') r JOIN simbolos s ON s.s = r.value ->> 'T')
  SELECT p.id, d.k, p.c, p.c * (1 - (252 - d.k) * 0.0008 + abs((p.id * 7919 + d.k * 104729) % 100) / 5000.0), 1e6 + (p.id * d.k) % 997, ((p.id * 31 + d.k * 17) % 41 - 20) / 1000.0 FROM p CROSS JOIN d`;
