// SOLO ensayo local. Sustituye el reloj, las alarmas y la restauración (el simulador no la implementa). Nunca se publica.
import * as R from 'servicio';
let FOTO = null, rnd = null; const CUENTA = {}; // CUENTA: consumo real medido por fuera, incluido lo que se deshace
const muere = (yo, p) => { if (yo.env.AZAR && yo.t >= yo.cfg?.D0 && (rnd ??= (s => () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x6D2B79F5 | 0, (s >>> 0) / 2 ** 32))(+yo.env.AZAR))() < p) yo.ctx.abort('provocada: azar'); };
const apunta = (yo, l, e) => { const d = Math.floor((yo.t ?? 0) / 864e5), c = CUENTA[d] ??= { l: 0, e: 0 }; c.l += l; c.e += e; };
 const LEJOS = 5e12;
const conReloj = C => class extends C {
  ahora() { return this.t ?? 0; }
  async pon(t) { if (this.cfg && t >= this.cfg.CIERRE) return; this.e++; apunta(this, 0, 1); muere(this, 0.02); await this.ctx.storage.setAlarm(t + LEJOS); }
  async proxima() { const a = await this.ctx.storage.getAlarm(); return a && a - LEJOS; }
  async llama(m, t, ...x) { this.t = t; if (m === 'alarma') await this.ctx.storage.deleteAlarm(); const r = await this[m](...x); return { r: r ?? null, a: await this.proxima() }; }
  q(s, ...b) { muere(this, (/INTO metricas|SELECT datos/.test(s) ? 0.0003 : 0.01) * +(this.env.FUERZA ?? 1)); const l = this.l, e = this.e, r = super.q(s, ...b); apunta(this, this.l - l, this.e - e); return r; }
  async punto(...a) { muere(this, 0.02); return super.punto(...a); }
  pedido(d, n) { return this.env.MUERTA && n >= +this.env.MUERTA ? super.pedido(d, n) + '&falla=500' : super.pedido(d, n); }
  async cuenta() { return CUENTA; }
  async sql(q) { return this.ctx.storage.sql.exec(q).toArray(); }
};
export class Fuente extends R.Fuente {}
export class Base extends conReloj(R.Base) {
  constructor(c, e) { super(c, e); if (e.RESTAURA_FALSA) c.blockConcurrencyWhile(async () => { if (FOTO?.volver) { const s = c.storage.sql; c.storage.transactionSync(() => { for (const [t, f] of Object.entries(FOTO.t)) { s.exec('DELETE FROM ' + t); for (const x of f) s.exec(`INSERT INTO ${t} VALUES (${x.map(() => '?')})`, ...x); } }); FOTO = null; } }); }
  async marca() { const t = {}; for (const x of ['estado', 'dias', 'apartados', 'noches', 'metricas', 'publicaciones', 'uso', 'bitacora', 'provocadas']) t[x] = [...this.ctx.storage.sql.exec('SELECT * FROM ' + x).raw()]; FOTO = { t }; return 'foto'; }
  async regresa() { FOTO.volver = true; }
  async retoma(n) { this.t = n.cuando + 30000; return super.retoma(n); }
}
export class Testigo extends conReloj((R["Testigo"]) ?? class { constructor(c) { this.ctx = c; } }) { async guarda(n) { this.t = n.cuando; return super.guarda(n); } }
export default { async fetch(req, env) { const { o, m, a } = await req.json(); const ns = env[o]; return Response.json(await ns.get(ns.idFromName(o === 'TESTIGO' ? 'unico' : 'unica'))[m](...a) ?? null); } };
