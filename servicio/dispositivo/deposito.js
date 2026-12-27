// Lado del dispositivo: lee los datos públicos del depósito y es el `transport` que espera N3 (`run`). N3 no cambia.
// Siempre descarga archivos completos del mercado: ni GitHub ni el servicio pueden saber qué emisora interesa.
import '../src/ajuste.js'; import { PROVIDERS, MACRO } from '../../js/mercado/proveedores.js'; import { Repo, expande, FallaRepo } from '../src/repo.js';
import { revisa } from '../src/preferencias.js'; import { revisaBuzon, ID_DISP } from '../src/buzon.js';
export const REMOTOS = Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { ...p, perMinute: null, perDay: null }])); // los límites de los proveedores los cuida el servicio
const MIN = 6e4, menos10 = d => new Date(Date.parse(d) - 10 * 864e5).toISOString().slice(0, 10);

// guarda: caché persistente { lee(k), pon(k, bytes), borra(prefijo, salvo) } (IndexedDB en la app). simbolos(): lo que se tiene; no sale de aquí.
export class Deposito {
  constructor({ fetch, repo, token, guarda, simbolos = () => [], reloj = Date.now, porHora = 150 }) {
    Object.assign(this, { guarda, simbolos, reloj, porHora, sellos: [], extraido: new Map(), tareas: new Map() });
    this.repo = new Repo({ fetch, repo, token, max: 5e6, cuenta: () => { const t = reloj(); this.sellos = this.sellos.filter(x => t - x < 36e5); if (this.sellos.length >= porHora) throw new FallaRepo('límite del dispositivo'); this.sellos.push(t); } }); // aunque la app tenga un error y pida sin parar
  }
  una(k, f) { if (!this.tareas.has(k)) this.tareas.set(k, f().finally(() => this.tareas.delete(k))); return this.tareas.get(k); }
  // Índice: como máximo una consulta cada 10 minutos; si no cambió, GitHub responde vacío
  estado(forzar = false) { return this.una('estado', async () => { const t = this.reloj(); if (this.E && t - this.Et < (forzar ? MIN : 10 * MIN)) return this.E; if (this.falla > t && this.E) return this.E;
    try { const r = await this.repo.lee('estado.json', this.E && this.etag); if (r.s === 200) { this.E = JSON.parse(new TextDecoder().decode(r.b)); this.etag = r.etag; } this.Et = t; } catch (e) { this.falla = t + Math.max(5 * MIN, e.espera || 0); if (!this.E) throw e; } if (!this.E) throw new Error('preparando'); return this.E; }); }
  // ¿El servicio sigue vivo? Se detecta aquí porque un servicio caído no puede avisar que se cayó
  async salud() { const E = await this.estado(), h = (this.reloj() - E.hecho) / 36e5; return E.pausa ? { ok: true, why: 'Los avisos están en pausa.' } : E.sinEntregar ? { ok: false, why: 'Hubo avisos importantes que no se pudieron entregar.' } : Object.keys(E.rechazos).length ? { ok: false, why: `El servicio no aceptó un archivo: ${Object.values(E.rechazos)[0]}.` } : h > 48 ? { ok: false, why: `El servicio lleva ${Math.floor(h / 24)} días sin actualizar.` } : { ok: true }; }
  archivo(ruta, sha = '') { return this.una(ruta, async () => { const k = ruta + '#' + sha; let b = await this.guarda.lee(k); if (b) try { return await expande(b); } catch { /* copia dañada: se baja de nuevo */ } const r = await this.repo.lee(ruta); if (r.s !== 200) throw new Error('preparando'); b = r.b; const j = await expande(b); await this.guarda.pon(k, b); if (sha) await this.guarda.borra(ruta + '#', k); return j; }); }
  async precios([ruta, sha], extra) { // conserva en memoria solo lo que interesa, no las 11,500 emisoras
    const quiero = new Set([...this.simbolos(), ...extra]), m = this.extraido.get(ruta + sha); if (m && extra.every(s => m.s.has(s))) return m; const j = await this.archivo(ruta, sha), px = {}; j.s.forEach((s, i) => { if (quiero.has(s)) px[s] = Object.fromEntries(j.d.flatMap((d, n) => (j.c[i][n] ? [[d, j.c[i][n]]] : []))); }); const r = { s: quiero, px, d: j.d }; this.extraido.set(ruta + sha, r); return r;
  }
  rutaDia(E, d) { const m = E.us.meses[d.slice(0, 7)]; return m ? [`mercado/us/${d.slice(0, 7)}.json.gz`, m] : E.us.dias.includes(d) ? [`mercado/us/${d}.json.gz`, ''] : null; }
  transport = async c => {
    const E = await this.estado();
    if (c.prov === 'massive' && c.op === 'day') { if (E.us.cerrados.includes(c.date)) return { status: 'OK', results: [] }; const r = this.rutaDia(E, c.date); if (!r) throw new Error('aún no'); const x = await this.precios(r, c.want.map(w => w.symbol)); if (!x.d.includes(c.date)) throw new Error('aún no'); const l = c.want.filter(w => x.px[w.symbol]?.[c.date]).map(w => ({ T: w.symbol, c: x.px[w.symbol][c.date] })); return { status: 'OK', results: l.length ? l : [{ T: '-', c: 1 }] }; } // hubo mercado, pero esa emisora no cotizó
    if (c.prov === 'massive' && c.op === 'series') { if (!E.us.completa) throw new Error('preparando'); const l = []; for (const r of [...Object.entries(E.us.meses).filter(([m]) => m >= c.from.slice(0, 7) && m <= c.to.slice(0, 7)).map(([m, h]) => [`mercado/us/${m}.json.gz`, h]), ...E.us.dias.filter(d => !E.us.meses[d.slice(0, 7)] && d >= c.from && d <= c.to).map(d => [`mercado/us/${d}.json.gz`, ''])]) l.push(...Object.entries((await this.precios(r, [c.symbol])).px[c.symbol] || {})); return { status: 'OK', results: l.filter(([d]) => d >= c.from && d <= c.to).map(([d, p]) => ({ c: p, t: Date.parse(d + 'T17:00:00Z') })) }; }
    if (c.op === 'events') { if (!E.eventosCompletos) throw new Error('preparando'); const de = c.symbol ? [c.symbol] : c.want.map(w => w.symbol), out = []; for (const [m, sha] of Object.entries(E.eventos)) if ((!c.from || m >= c.from.slice(0, 7)) && m <= c.to.slice(0, 7)) for (const x of (await this.archivo(`mercado/eventos-${m}.json.gz`, sha))[c.what]) if (de.includes(x[0]) && x[1] <= c.to && (!c.from || x[1] >= c.from)) out.push(c.what === 'splits' ? { ticker: x[0], execution_date: x[1], split_from: x[2], split_to: x[3] } : { ticker: x[0], ex_dividend_date: x[1], pay_date: x[2], cash_amount: x[3], currency: x[4] }); return { status: 'OK', results: out }; }
    if (!E.mexico) throw new Error('preparando'); const m = await this.archivo('mercado/mexico.json.gz', E.mexico);
    if (c.prov === 'banxico') return { bmx: { series: c.ids.map(id => ({ idSerie: MACRO[id].sie, datos: Object.entries(m.macro[id] || {}).filter(([d]) => d >= c.from && d <= c.to).map(([d, v]) => ({ fecha: d.split('-').reverse().join('/'), dato: String(v) })) })) } };
    const k = c.op === 'day' ? c.want[0].key : c.key, [a, b] = c.op === 'day' ? [menos10(c.date), c.date] : [c.from, c.to]; return Object.entries(m.px[k] || {}).filter(([d]) => d >= a && d <= b).map(([date, close]) => ({ date, close }));
  };
  // N3 pide siempre la última rueda esperada. Si el servicio aún no la tiene, se le da la hora en que la última disponible era la vigente
  async ahora() { const E = await this.estado(), t = this.reloj(); return E.us.ult ? Math.min(t, Math.max(Date.parse(E.us.ult + 'T12:00:00Z') + 864e5, t - 6 * 864e5)) : t; }
  async informes() { const E = await this.estado(); return E.informes ? this.archivo('informes.json.gz', E.informes) : { informes: [], avisos: [] }; }
  // Escribe en orden y termina con lo último que elegiste. Queda anotado hasta confirmarse: `reintenta` lo envía al volver la conexión
  async #sube(ruta, x) {
    const s = JSON.stringify(x), Q = ((this.cola ||= {})[ruta] ||= {}); Q.s = s; await this.guarda.pon('pendiente/' + ruta, new TextEncoder().encode(s)); if (Q.p) return Q.p;
    Q.p = (async () => { let va; do { va = Q.s; await this.repo.sube(ruta, va); } while (Q.s !== va); await this.guarda.borra('pendiente/' + ruta); return true; })().finally(() => { Q.p = null; }); return Q.p;
  }
  async reintenta(id) { let n = 0; for (const ruta of ['config.json', `buzon/${id}.json`]) { const b = await this.guarda.lee('pendiente/' + ruta); if (b) { await this.#sube(ruta, JSON.parse(new TextDecoder().decode(b))); n++; } } return n; }
  async preferencias(p) { const e = revisa(p); if (e) throw new Error(e); return this.#sube('config.json', p); }
  async buzon(id, x) { const e = ID_DISP.test(id) ? revisaBuzon(x, this.reloj()) : 'Nombre de dispositivo no válido'; if (e) throw new Error(e); return this.#sube(`buzon/${id}.json`, x); }
  quita(id) { return this.repo.borra(`buzon/${id}.json`); } // teléfono cambiado o perdido
}
