// Solo para medir: el mismo servicio con reloj acelerado y una entrada de prueba. No se publica.
import W, { Norte as N } from '../src/worker.js';
export default { ...W, fetch: (r, env) => env.NORTE.get(env.NORTE.idFromName('unica')).fetch(r) };
export class Norte extends N {
  async fetch(req) {
    const { t, fin } = await req.json(), R = { t }; this.sv.reloj = () => R.t; const m = (this.m ||= {}); if (!this.orig) { this.orig = this.sv.db.exec; } this.sv.db.exec = (...a) => { const r = this.orig(...a), d = new Date(R.t).toISOString().slice(0, 10); (m[d] ||= { l: 0, e: 0 }).l += r.l; m[d].e += r.e; return r; };
    let v = 0; while (R.t < fin) { v++; R.t = await this.sv.tarea(); } const real = structuredClone(m); return Response.json({ v, t: R.t, m: real, uso: this.orig('SELECT * FROM uso').filas, bytes: this.sv.db.bytes(), n: this.orig('SELECT count(*) c FROM dias WHERE n > 0').filas[0].c });
  }
}
