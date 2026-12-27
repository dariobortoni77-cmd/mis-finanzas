// Envoltura para Cloudflare. NO está publicada: requiere autorización y claves.
// A propósito no tiene `fetch`: sin dirección pública nadie puede llamarlo, gastar su cuota ni probar llaves.
// Al configurarlo: workers_dev = false, preview_urls = false, sin rutas ni dominio.
import { DurableObject } from 'cloudflare:workers';
import { Servicio, MIN } from './servicio.js';
export class Norte extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const s = ctx.storage, db = { exec: (q, ...b) => { const c = s.sql.exec(q, ...b), filas = c.toArray(); return { filas, l: c.rowsRead, e: c.rowsWritten }; }, tx: f => s.transactionSync(f), bytes: () => s.sql.databaseSize, sync: () => s.sync() };
    this.sv = new Servicio({ db, reloj: () => Date.now(), fetch: (...a) => fetch(...a), claves: { massive: env.MASSIVE, banxico: env.BANXICO, eodhd: env.EODHD, deposito: env.DEPOSITO, buzon: env.BUZON, vapid: env.VAPID && JSON.parse(env.VAPID) }, cfg: JSON.parse(env.CONFIG || '{}') });
  }
  async despierta() { const a = await this.ctx.storage.getAlarm(); if (!a || a < Date.now() - 10 * MIN) await this.ctx.storage.setAlarm(Date.now() + 500); }
  async alarm() { await this.ctx.storage.setAlarm(Date.now() + 3 * MIN); await this.ctx.storage.setAlarm((await this.sv.tarea()) || Date.now() + 30 * MIN); } // primero el rescate, luego el trabajo
}
export default { async scheduled(ev, env) { await env.NORTE.get(env.NORTE.idFromName('unica')).despierta(); } };
