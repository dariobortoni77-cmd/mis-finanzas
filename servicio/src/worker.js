// Envoltura mínima para Cloudflare. NO está publicada: requiere autorización, claves y elegir la dirección definitiva.
import { DurableObject } from 'cloudflare:workers';
import { Servicio, MIN } from './servicio.js';
export class Norte extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const s = ctx.storage, db = { exec: (q, ...b) => { const c = s.sql.exec(q, ...b), filas = c.toArray(); return { filas, l: c.rowsRead, e: c.rowsWritten }; }, tx: f => s.transactionSync(f), bytes: () => s.sql.databaseSize, sync: () => s.sync() };
    this.sv = new Servicio({ db, reloj: () => Date.now(), fetch: (...a) => fetch(...a), claves: { massive: env.MASSIVE, banxico: env.BANXICO, eodhd: env.EODHD, vapid: env.VAPID && JSON.parse(env.VAPID) }, cfg: JSON.parse(env.CONFIG || '{}') });
  }
  async despierta() { const a = await this.ctx.storage.getAlarm(); if (!a || a < Date.now() - 10 * MIN) await this.ctx.storage.setAlarm(Date.now() + 500); }
  async alarm() { await this.ctx.storage.setAlarm(Date.now() + 3 * MIN); const n = await this.sv.tarea(); if (n) await this.ctx.storage.setAlarm(n); else await this.ctx.storage.deleteAlarm(); } // primero el rescate, luego el trabajo
  async fetch(req) { return this.sv.atiende(req); }
}
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export default {
  async scheduled(ev, env) { await env.NORTE.get(env.NORTE.idFromName('unica')).despierta(); },
  async fetch(req, env) { // la llave se revisa antes de despertar al objeto: un extraño no consume su cuota
    const o = req.headers.get('Origin'), c = o === env.ORIGEN ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {}, sal = (s, h = {}) => new Response(null, { status: s, headers: { ...c, ...h } });
    if (req.method === 'OPTIONS') return sal(o === env.ORIGEN ? 204 : 403, { 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400' });
    const k = await sha((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); let d = 0; const h = hex(k), e = env.LLAVE_HUELLA || ''; if (e.length !== 64) return sal(503); for (let i = 0; i < 64; i++) d |= h.charCodeAt(i) ^ e.charCodeAt(i); if (d) return sal(401);
    const r = await env.NORTE.get(env.NORTE.idFromName('unica')).fetch(req), R = new Response(r.body, r); for (const [a, b] of Object.entries(c)) R.headers.set(a, b); return R;
  },
};
