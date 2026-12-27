// Servicio de Norte. La tarea programada solo despierta; el trabajo ocurre en alarma(), que la plataforma ejecuta de una en una.
import { DurableObject } from 'cloudflare:workers';
import { dia, HIST } from './mercado.js';
export const DIA = 864e5, MIN = 6e4, NOCHES = 7;
const ESPERA = [1, 2, 5, 10, 20, 30, 30, 30]; // minutos entre los 8 reintentos
export const huella = u => { let a = 0xdeadbeef, b = 0x41c6ce57; const n = u.length; for (let i = 0; i < n; i++) { a = Math.imul(a ^ u[i], 2654435761); b = Math.imul(b ^ u[i], 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ b; b = Math.imul(b ^ b >>> 13, 3266489909) ^ a; return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')); };
const bytes = x => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);

export class Fuente extends DurableObject { // proveedor simulado; no toca internet ni guarda nada
  async fetch(req) {
    const u = new URL(req.url), d = +u.searchParams.get('d'), f = u.searchParams.get('falla');
    if (f === '500') return new Response('error', { status: 500 });
    const x = dia(d); if (f === 'festivo') x.results = [], x.resultsCount = 0;
    if (f === 'incompleto') x.results = x.results.slice(0, 4000), x.resultsCount = 4000;
    if (f === 'danado') for (const r of x.results) if (r.n % 3) r.c = null;
    const t = JSON.stringify(x); return new Response(f === 'cortado' ? t.slice(0, t.length * 0.6) : t);
  }
}

// Ninguna tabla lleva índices adicionales: la clave entera ES la fila. Así cada fila cuesta una escritura.
const TABLAS = ['estado(k INTEGER PRIMARY KEY, v TEXT)', 'dias(k INTEGER PRIMARY KEY, n INTEGER, huella TEXT, datos BLOB)', 'apartados(k INTEGER PRIMARY KEY, antes REAL, c REAL)',
  'noches(n INTEGER PRIMARY KEY, etapa TEXT, seguidas INTEGER, arranques INTEGER, inicio INTEGER, fin INTEGER, det TEXT)',
  'metricas(k INTEGER PRIMARY KEY, c REAL, sma50 REAL, sma200 REAL, mom REAL, vol REAL, max52 REAL, pts REAL)',
  'publicaciones(n INTEGER PRIMARY KEY, sesion INTEGER, cuando INTEGER, huella TEXT, paquete BLOB, reporte TEXT)',
  'uso(dia INTEGER PRIMARY KEY, l INTEGER, e INTEGER, sol INTEGER, gbs REAL)', 'bitacora(n INTEGER PRIMARY KEY, cuando INTEGER, noche INTEGER, paso TEXT, res TEXT, l INTEGER, e INTEGER, seg REAL, det TEXT)'];
const E = { config: 1, universo: 2, lista: 3, cerrada: 4, detenida: 5, renombres: 6 }; // claves de `estado`

export class Base extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.s = ctx.storage; this.l = this.e = 0; this.cfg = JSON.parse(env.CONFIG);
    ctx.blockConcurrencyWhile(async () => { if (!this.s.sql.exec("SELECT count(*) n FROM sqlite_master WHERE name = 'bitacora'").one().n) this.s.transactionSync(() => { for (const t of TABLAS) this.s.sql.exec('CREATE TABLE IF NOT EXISTS ' + t); }); });
  }
  // --- utilidades; el ensayo local sustituye reloj y alarma ---
  ahora() { return Date.now(); }
  async pon(t) { if (t < this.cfg.CIERRE) { this.e++; await this.s.setAlarm(t); } }
  async proxima() { return this.s.getAlarm(); }
  async quita() { await this.s.deleteAlarm(); }
  q(s, ...b) { const c = this.s.sql.exec(s, ...b), f = c.toArray(); this.l += c.rowsRead; this.e += c.rowsWritten; return f; }
  lee(k) { const f = this.q('SELECT v FROM estado WHERE k = ?', k)[0]; return f && JSON.parse(f.v); }
  pone(k, v) { this.q('INSERT OR REPLACE INTO estado VALUES (?, ?)', k, JSON.stringify(v)); }
  anota(noche, paso, res, det, seg = 0) { this.q('INSERT INTO bitacora (cuando, noche, paso, res, l, e, seg, det) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', this.ahora(), noche, paso, res, this.l, this.e + 2, seg, JSON.stringify(det ?? {})); }
  // Pasa a la cuenta del día todo lo leído y escrito desde la última vez. El día empieza con un colchón para lo que quede sin anotar.
  vuelca(hoy, l = 0, e = 0, gbs = 0) { this.q('INSERT OR IGNORE INTO uso VALUES (?, 20000, 200, 50, 5)', hoy); const x = [this.l + l + 4, this.e + e + 1]; this.l = this.e = 0; this.q('UPDATE uso SET l = l + ?, e = e + ?, gbs = gbs + ? WHERE dia = ?', ...x, gbs, hoy); this.l = this.e = 0; }
  // --- puntos que cambian las bases de fallas y crecimiento; en la principal no hacen nada ---
  pedido(d) { return `https://fuente.invalid/?d=${d}`; }
  async punto() {}
  tope() { return this.cfg.TOPE; }
  plan(n) { return { N: 1500, min: 5, salto: 0, ventana: 252, hasta: HIST + n }; } // universo, desplazamiento de claves, sesiones a analizar

  turno(t) { const c = this.cfg, n = Math.floor((t - c.D0) / DIA); return Math.max(0, Math.min(NOCHES, (t - c.D0) % DIA >= c.HORA * MIN ? n : n - 1)); }
  cerrada(t) { return t >= this.cfg.CIERRE; }
  async despierta() { // la llama la tarea programada: nunca trabaja, solo se asegura de que haya una alarma
    const t = this.ahora(); if (this.cerrada(t)) return this.cierra();
    if (t < this.cfg.D0 || this.lee(E.detenida)) return 'quieta';
    const a = await this.proxima(); if (a && a > t - 10 * MIN) return 'ya hay alarma';
    const w = this.pendiente(t); if (w) await this.pon(t + 1000); this.vuelca(Math.floor(t / DIA)); return w ? 'alarma' : 'nada pendiente';
  }
  async cierra() { await this.quita(); if (!this.lee(E.cerrada)) { this.pone(E.cerrada, this.ahora()); this.anota(-1, 'cierre', 'ok'); } return 'cerrada'; }
  async alarm() { return this.alarma(); }

  // Siguiente paso pendiente, deducido solo de lo que hay guardado. Repetirlo da el mismo resultado.
  pendiente(t) {
    if (this.lee(E.detenida)) return null;
    const T = this.turno(t), hechas = new Map(this.q('SELECT n, etapa FROM noches').map(x => [x.n, x.etapa]));
    for (let n = 0; n <= T; n++) {
      if (['hecha', 'fallida', 'sin mercado', 'no aplica'].includes(hechas.get(n))) continue;
      const p = this.plan(n); if (!p) return { n, paso: 'no aplica' };
      const u = this.lee(E.universo + p.salto * 10); if (!u) return { n, p, paso: 'descargar', d: HIST };
      const tengo = new Set(this.q('SELECT k - ? d FROM dias WHERE k > ? AND k <= ?', p.salto, p.salto, p.salto + p.hasta).map(x => x.d));
      for (let d = 1; d <= p.hasta; d++) if (!tengo.has(d)) return { n, p, paso: 'descargar', d };
      if (!this.lee(E.lista + p.salto * 10)) return { n, p, paso: 'comprobar' };
      if (n === 0) return { n, p, paso: 'cargada' };
      return { n, p, paso: hechas.get(n) === 'publicar' ? 'publicar' : 'analizar' };
    }
    return null;
  }

  async alarma() {
    const t = this.ahora(); if (this.cerrada(t)) return this.cierra();
    const w = this.pendiente(t); if (!w) return;
    // 1. Reserva: se guarda ANTES de trabajar, con el peor caso. Si el programa muere, el consumo queda contado de más, nunca de menos.
    const hoy = Math.floor(t / DIA), N = w.p?.N ?? 0, res = { l: 3000, e: (w.paso === 'analizar' ? N + 60 : 30), sol: 2, gbs: 0.5 }, tope = this.tope();
    this.vuelca(hoy); const u = this.q('SELECT * FROM uso WHERE dia = ?', hoy)[0];
    if (u.l + res.l > tope.l || u.e + res.e > tope.e || u.sol + res.sol > tope.sol || u.gbs + res.gbs > tope.gbs) { this.anota(w.n, w.paso, 'pausa por cuota', { u, tope }); await this.pon((hoy + 1) * DIA + 5 * MIN); this.vuelca(hoy); return 'pausa'; }
    if (this.s.sql.databaseSize > tope.bytes) { this.pone(E.detenida, 'almacenamiento'); this.anota(w.n, w.paso, 'detenida', { bytes: this.s.sql.databaseSize }); return 'detenida'; }
    this.q('UPDATE uso SET l = l + ?, e = e + ?, sol = sol + ?, gbs = gbs + ? WHERE dia = ?', res.l, res.e, res.sol, res.gbs, hoy);
    this.q(`INSERT INTO noches VALUES (?1, 'pendiente', 1, 1, ?2, NULL, NULL) ON CONFLICT (n) DO UPDATE SET seguidas = seguidas + 1, arranques = arranques + 1`, w.n, t);
    const { seguidas, arranques } = this.q('SELECT seguidas, arranques FROM noches WHERE n = ?', w.n)[0];
    if (seguidas > ESPERA.length + 1 || arranques > 700) return this.rinde(w, 'se agotaron los reintentos');
    // 2. Alarma de rescate: si el programa se interrumpe, esto lo despierta en 3 minutos.
    await this.pon(t + 3 * MIN); await this.s.sync();
    try {
      await this.punto('inicio', w); const r = await this['paso_' + w.paso.replace(' ', '_')](w);
      const seg = Math.max(1, (this.ahora() - t) / 1000);
      this.s.transactionSync(() => { this.anota(w.n, w.paso, 'ok', { d: w.d, ...r }, seg);
        this.q('UPDATE noches SET seguidas = 0 WHERE n = ?', w.n); 
        this.vuelca(hoy, -res.l, -res.e, seg * 0.256 - res.gbs); }); // la reserva se cambia por el consumo real
      await this.punto('fin', w);
      if (this.pendiente(this.ahora())) await this.pon(this.ahora() + (w.paso === 'descargar' && w.d <= HIST ? this.cfg.RITMO : 1000)); else await this.quita();
      this.vuelca(hoy); return w.paso;
    } catch (e) {
      this.anota(w.n, w.paso, 'error', { d: w.d, error: String(e.message).slice(0, 200), intento: seguidas });
      if (seguidas > ESPERA.length) return this.rinde(w, e.message);
      await this.pon(this.ahora() + ESPERA[seguidas - 1] * MIN); this.vuelca(hoy); return 'error';
    }
  }
  async rinde(w, por) { // la noche se da por perdida; la siguiente recupera los días que falten
    this.q("UPDATE noches SET etapa = 'fallida', seguidas = 0, fin = ?, det = ? WHERE n = ?", this.ahora(), String(por).slice(0, 200), w.n); this.anota(w.n, w.paso, 'noche fallida', { por });
    if (this.q("SELECT count(*) c FROM noches WHERE etapa = 'fallida'")[0].c >= 3) { this.pone(E.detenida, 'tres noches fallidas'); await this.quita(); return 'detenida'; }
    await this.pon(this.ahora() + 5 * MIN); return 'fallida';
  }

  async paso_descargar({ n, p, d }) {
    const r = await this.env.FUENTE.get(this.env.FUENTE.idFromName('unica')).fetch(this.pedido(d, n));
    if (!r.ok) { await r.body?.cancel(); throw Error('proveedor ' + r.status); }
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { throw Error('archivo cortado'); }
    if (j.sesion !== d || !Array.isArray(j.results) || j.results.length !== j.resultsCount) throw Error('archivo inconsistente');
    if (!j.results.length) { this.q('INSERT OR IGNORE INTO dias VALUES (?, 0, ?, ?)', p.salto + d, huella(new Uint8Array(0)), new Uint8Array(0)); this.q("UPDATE noches SET etapa = 'sin mercado', fin = ? WHERE n = ?", this.ahora(), n); return { sinMercado: true }; }
    const ok = j.results.filter(x => x.c > 0 && x.o > 0); if (ok.length < j.results.length * 0.95) throw Error('archivo dañado');
    if (ok.length < 11500 * 0.8) throw Error('archivo incompleto: ' + ok.length);
    await this.punto('descargado', { n, d });
    const ku = E.universo + p.salto * 10; let U = this.lee(ku), nuevo = false;
    if (!U) { U = ok.filter(x => x.c >= p.min).sort((a, b) => b.c * b.v - a.c * a.v || (a.T < b.T ? -1 : 1)).slice(0, p.N).map(x => x.T); nuevo = true; }
    const kr = E.renombres + p.salto * 10, R = this.lee(kr) ?? []; let cambio = false;
    for (const c of j.renombres ?? []) { const i = U.indexOf(c.de); if (i >= 0) { U[i] = c.a; nuevo = cambio = true; R.push({ d, de: c.de, a: c.a }); } }
    for (const T of j.altas ?? []) if (!U.includes(T)) { U.push(T); nuevo = true; }
    const pos = new Map(U.map((s, i) => [s, i]));
    for (const c of R.filter(c => c.d > d).reverse()) { pos.set(c.de, pos.get(c.a)); pos.delete(c.a); } // un día anterior al cambio usa la clave vieja
    const b = new Float32Array(U.length * 3).fill(NaN); let con = 0;
    for (const x of ok) { const i = pos.get(x.T); if (i !== undefined) { b[i * 3] = x.o; b[i * 3 + 1] = x.c; b[i * 3 + 2] = x.v; con++; } }
    const apartados = []; if (d > HIST) { const a = this.dia(p.salto + d - 1); for (let i = 0; i < U.length; i++) { const q = a?.[i * 3 + 1], c = b[i * 3 + 1]; if (q > 0 && c > 0 && Math.abs(c / q - 1) > 0.6) { apartados.push([i, q, c]); b.fill(NaN, i * 3, i * 3 + 3); } } }
    const u8 = bytes(b);
    this.s.transactionSync(() => { // el día entra completo o no entra
      if (nuevo) this.pone(ku, U); if (cambio) this.pone(kr, R); for (const [i, q, c] of apartados) this.q('INSERT OR REPLACE INTO apartados VALUES (?, ?, ?)', (p.salto + d) * 1e5 + i, q, c);
      this.q('INSERT OR IGNORE INTO dias VALUES (?, ?, ?, ?)', p.salto + d, con, huella(u8), u8);
    });
    return { con, apartados: apartados.length };
  }
  dia(k) { const f = this.q('SELECT datos, huella FROM dias WHERE k = ?', k)[0]; if (!f) return null; const u = new Uint8Array(f.datos); if (huella(u) !== f.huella) return null; return new Float32Array(u.buffer); }

  async paso_comprobar({ p }) { // la historia debe tener N empresas y todas distintas
    const U = this.lee(E.universo + p.salto * 10), h = new Uint32Array(U.length); let rotos = 0;
    for (let d = 1; d <= HIST; d++) { const x = this.dia(p.salto + d); if (!x) { rotos++; this.q('DELETE FROM dias WHERE k = ?', p.salto + d); continue; } const v = new Uint32Array(x.buffer); for (let i = 0; i < U.length; i++) h[i] = Math.imul(h[i] ^ (v[i * 3 + 1] ?? 0), 16777619); }
    if (rotos) return { rotos }; const distintas = new Set(h).size;
    if (U.length !== p.N || distintas !== p.N) throw Error(`empresas ${U.length}, distintas ${distintas}`);
    this.pone(E.lista + p.salto * 10, { empresas: U.length, distintas, sesiones: HIST }); return { distintas, bytes: this.s.sql.databaseSize };
  }
  async paso_cargada({ n }) { this.q("UPDATE noches SET etapa = 'hecha', fin = ? WHERE n = ?", this.ahora(), n); return {}; }
  async paso_no_aplica({ n }) { this.q("UPDATE noches SET etapa = 'no aplica', fin = ? WHERE n = ?", this.ahora(), n); return {}; }

  async paso_analizar({ n, p }) {
    const W = p.ventana, ini = p.hasta - W, U = this.lee(E.universo + p.salto * 10), N = U.length, A = () => new Float64Array(N);
    const s1 = A(), s2 = A(), cnt = A(), a50 = A(), n50 = A(), a200 = A(), n200 = A(), max = A(), pr = A(), c0 = A(), c21 = A(), ult = A(); let rotos = 0;
    for (let j = 1; j <= W; j++) {
      const x = this.dia(p.salto + ini + j); if (!x) { rotos++; this.q('DELETE FROM dias WHERE k = ?', p.salto + ini + j); continue; } // día dañado: se borra y se vuelve a descargar
      for (let i = 0; i < N; i++) {
        const c = x[i * 3 + 1]; if (!(c > 0)) continue;
        if (pr[i]) { const r = c / pr[i] - 1; s1[i] += r; s2[i] += r * r; cnt[i]++; } pr[i] = c; if (c > max[i]) max[i] = c;
        if (j > W - 50) { a50[i] += c; n50[i]++; } if (j > W - 200) { a200[i] += c; n200[i]++; }
        if (j === 1) c0[i] = c; if (j === W - 21) c21[i] = c; if (j === W) ult[i] = c;
      }
    }
    if (rotos) return { rotos };
    let m = []; for (let i = 0; i < N; i++) { if (!ult[i] || !c0[i] || !c21[i] || cnt[i] < W * 0.97 - 1) continue; const q = s1[i] / cnt[i], vol = Math.sqrt(252 * Math.max(0, s2[i] / cnt[i] - q * q)); if (vol > 0) m.push({ i, c: ult[i], a: a50[i] / n50[i], b: a200[i] / n200[i], mom: c21[i] / c0[i] - 1, vol, max: max[i], pts: 0 }); }
    const K = m.length - 1; [...m].sort((x, y) => x.mom - y.mom || x.i - y.i).forEach((x, r) => x.pts = r); [...m].sort((x, y) => y.vol - x.vol || x.i - y.i).forEach((x, r) => x.pts = 50 * (x.pts + r) / K); // suma entera de puestos: los empates son exactos y los decide la posición
    for (let z = 0, parte = 0; z < m.length; z += 500, parte++) {
      this.s.transactionSync(() => { for (const x of m.slice(z, z + 500)) this.q('INSERT OR REPLACE INTO metricas VALUES (?, ?, ?, ?, ?, ?, ?, ?)', n * 1e5 + x.i, x.c, x.a, x.b, x.mom, x.vol, x.max, x.pts); });
      await this.punto('metricas', { n, parte });
    }
    this.q("UPDATE noches SET etapa = 'publicar', det = ? WHERE n = ?", JSON.stringify({ analizadas: m.length }), n); return { analizadas: m.length };
  }

  async paso_publicar({ n, p }) {
    const f = this.q('SELECT * FROM metricas WHERE k >= ? AND k < ?', n * 1e5, (n + 1) * 1e5), esp = JSON.parse(this.q('SELECT det FROM noches WHERE n = ?', n)[0].det).analizadas, U = this.lee(E.universo + p.salto * 10);
    if (f.length !== esp) throw Error(`métricas ${f.length} de ${esp}`);
    const cand = f.filter(x => x.pts >= 80 && x.c > x.sma200 && x.sma50 > x.sma200 && x.mom > 0.1 && x.vol < 0.35).sort((a, b) => b.pts - a.pts || a.k - b.k).slice(0, 20).map(x => ({ s: U[x.k % 1e5], pts: +x.pts.toFixed(2), mom: +x.mom.toFixed(4), vol: +x.vol.toFixed(4) }));
    const x = this.dia(p.salto + p.hasta), a = this.dia(p.salto + p.hasta - 1); if (!x || !a) throw Error('día dañado');
    const precios = U.map((s, i) => x[i * 3 + 1] > 0 ? [s, +x[i * 3 + 1].toFixed(2), a[i * 3 + 1] > 0 ? +((x[i * 3 + 1] / a[i * 3 + 1] - 1) * 100).toFixed(2) : null] : null).filter(Boolean);
    const cuerpo = JSON.stringify({ sesion: p.hasta, precios, candidatas: cand }), h = huella(new TextEncoder().encode(cuerpo)), z = new Uint8Array(await new Response(new Blob([cuerpo]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const reporte = { empresas: precios.length, analizadas: esp, candidatas: cand.length, conclusion: cand.length ? `${cand.length} para investigar` : 'nada que hacer', primeras: cand.slice(0, 5).map(c => c.s) };
    await this.punto('antes de publicar', { n });
    const nueva = this.s.transactionSync(() => { // la clave es la noche: una segunda publicación no puede existir
      const ya = this.q('SELECT huella FROM publicaciones WHERE n = ?', n)[0]; if (ya && ya.huella !== h) throw Error('publicación distinta para la misma noche');
      if (!ya) this.q('INSERT INTO publicaciones VALUES (?, ?, ?, ?, ?, ?)', n, p.hasta, this.ahora(), h, z, JSON.stringify(reporte));
      this.q("UPDATE noches SET etapa = 'hecha', fin = ? WHERE n = ?", this.ahora(), n); return !ya;
    });
    return { nueva, huella: h, gz: z.length, bytes: this.s.sql.databaseSize, ...reporte };
  }
}
export const programa = { async scheduled(ev, env) { await env.BASE.get(env.BASE.idFromName('unica')).despierta(); } }; // sin fetch: no atiende visitas
