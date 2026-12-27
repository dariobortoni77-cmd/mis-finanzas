// Solo para medir: el mismo servicio con reloj acelerado. No se publica.
import W, { Norte as N } from '../src/worker.js'; export default W;
export class Norte extends N {
  async fetch(req) {
    if (new URL(req.url).pathname !== '/v1/_corre') return super.fetch(req);
    const { t, fin } = await req.json(), R = { t }; this.sv.reloj = () => R.t; const m = {}; this.sv.db.exec = (f => (...a) => { const r = f(...a), d = new Date(R.t).toISOString().slice(0, 10); (m[d] ||= { l: 0, e: 0 }).l += r.l; m[d].e += r.e; return r; })(this.sv.db.exec);
    let v = 0; while (R.t < fin) { v++; R.t = (await this.sv.tarea()) || fin; } const real = structuredClone(m); return Response.json({ v, m: real, uso: this.sv.db.exec('SELECT * FROM uso').filas, bytes: this.sv.db.bytes(), n: this.sv.db.exec('SELECT count(*) c FROM dias WHERE n > 0').filas[0].c });
  }
}
