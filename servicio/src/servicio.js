// Servicio de Norte: solo datos públicos. No conoce qué inversiones, saldos ni fechas de pago existen.
// El trabajo se deduce de lo guardado: repetir una tarea, o morir a la mitad, da el mismo resultado.
import { PROVIDERS, ROUTES, MACRO, massive } from '../../js/mercado/proveedores.js';
import { lastClose, shift } from '../../js/mercado/instrumentos.js'; import { emptyStore, plan, run } from '../../js/mercado/consultas.js';
import { puerta, saludNueva, Falla } from './salud.js'; import { permite, resumen, cero, TOPE } from './consumo.js';
import { pendientes, proximo, local } from './turnos.js'; import { hechos, publico } from './informes.js'; import { decide, memoria, texto } from './alertas.js'; import { envia, revisaSuscripcion } from './push.js';
export const MIN = 6e4, DIA = 864e5, CUBETAS = 64;
export const cubeta = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % CUBETAS; };
const num = f => +f.replaceAll('-', ''), fecha = k => `${String(k).slice(0, 4)}-${String(k).slice(4, 6)}-${String(k).slice(6)}`, finde = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
const TABLAS = ['estado(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID', 'dias(k INTEGER PRIMARY KEY, n INTEGER, datos BLOB)', 'eventos(k TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'respuestas(k TEXT PRIMARY KEY, hasta INTEGER, datos TEXT) WITHOUT ROWID',
  'informes(id TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'avisos(id TEXT PRIMARY KEY, hasta INTEGER, estado TEXT, datos TEXT) WITHOUT ROWID', 'uso(dia TEXT PRIMARY KEY, l INTEGER, e INTEGER, sol INTEGER, gbs REAL) WITHOUT ROWID', 'bitacora(n INTEGER PRIMARY KEY, cuando INTEGER, paso TEXT, res TEXT)'];

// db: { exec(sql, ...valores) → { filas, l, e }, tx(fn), bytes() }
export class Servicio {
  constructor({ db, reloj, fetch, claves = {}, cfg }) {
    Object.assign(this, { db, reloj, fetch, claves, l: 0, e: 0 }); this.cfg = { hist: 504, mx: [], refs: ['SPY', 'QQQ'], mxDesde: 22 * 60, minimo: 8000, ruta: '/', contacto: 'https://example.com', tope: TOPE, ...cfg };
    for (const t of TABLAS) db.exec('CREATE TABLE IF NOT EXISTS ' + t);
  }
  q(s, ...b) { const r = this.db.exec(s, ...b); this.l += r.l; this.e += r.e; return r.filas; }
  lee(k, si) { const f = this.q('SELECT v FROM estado WHERE k = ?', k)[0]; return f ? JSON.parse(f.v) : si; }
  pon(k, v) { this.q('INSERT INTO estado VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?2', k, JSON.stringify(v)); }
  anota(paso, res) { this.q('INSERT INTO bitacora (cuando, paso, res) VALUES (?, ?, ?)', this.reloj(), paso, String(res).slice(0, 200)); }
  // ---------- Consumo ----------
  hoyUTC() { return new Date(this.reloj()).toISOString().slice(0, 10); }
  uso() { const u = this.q('SELECT * FROM uso WHERE dia = ?', this.hoyUTC())[0] || cero(); return { l: u.l + this.l, e: u.e + this.e, sol: u.sol, gbs: u.gbs, bytes: this.db.bytes() }; }
  vuelca(x = {}) { const [l, e] = [this.l + (x.l || 0) + 2, this.e + (x.e || 0) + 1]; this.db.exec('INSERT INTO uso VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (dia) DO UPDATE SET l = l + ?2, e = e + ?3, sol = sol + ?4, gbs = gbs + ?5', this.hoyUTC(), l, e, x.sol || 0, x.gbs || 0); this.l = this.e = 0; }
  puede(prioridad, costo) { return !permite(this.uso(), costo, prioridad, this.cfg.tope); }
  // ---------- Días de Estados Unidos: un renglón por día con todo el mercado ----------
  simbolos() { return (this._s ||= this.lee('simbolos', [])); }
  dia(k) { const f = this.q('SELECT k, n, datos FROM dias WHERE k = ?', k)[0]; if (!f?.n) return null; const S = this.simbolos(), v = new Float64Array(new Uint8Array(f.datos).buffer), pos = (this._p?.n === S.length ? this._p : (this._p = Object.assign(new Map(S.map((s, i) => [s, i])), { n: S.length })));
    return { fecha: fecha(k), v, precio: s => v[pos.get(s)] || null, amplitud: b => { let suben = 0, bajan = 0, igual = 0; for (let i = 0; i < Math.min(v.length, b.v.length); i++) if (v[i] && b.v[i]) v[i] > b.v[i] ? suben++ : v[i] < b.v[i] ? bajan++ : igual++; return { suben, bajan, igual }; } }; }
  ruedas(n) { return this.q('SELECT k FROM dias WHERE n > 0 ORDER BY k DESC LIMIT ?', n).map(x => this.dia(x.k)); }
  respuestaDia(d) { const x = this.dia(num(d)); if (x) return { status: 'OK', results: [...x.v].flatMap((c, i) => (c ? [{ T: this.simbolos()[i], c }] : [])) }; return this.q('SELECT 1 FROM dias WHERE k = ?', num(d)).length ? { status: 'OK', results: [] } : null; }
  faltaUS() { // la rueda más reciente primero; después, hacia atrás hasta completar la historia
    const ult = lastClose('US', this.reloj()), tengo = new Map(this.q('SELECT k, n FROM dias').map(x => [x.k, x.n])); let con = 0;
    for (let d = ult, i = 0; con < this.cfg.hist && i < 728; d = shift(d, -1), i++) { if (finde(d)) continue; const n = tengo.get(num(d)); if (n === undefined) return { d, nuevo: d === ult }; if (n) con++; } return null;
  }
  async pasoUS(P) {
    for (let i = 0; i < 5; i++) {
      const w = this.faltaUS(); if (!w) return null; const esp = this.lee('esperaUS', {}); if (w.nuevo && esp.d === w.d && esp.t > this.reloj()) return esp.t;
      if (!P.sano('massive') || !this.puede(w.nuevo ? 1 : 3, { l: 3000, e: 12 })) return null; if (P.sitio('massive') < 1) return this.reloj() + 61e3;
      const c = { prov: 'massive', op: 'day', market: 'US', date: w.d }; let j; try { j = await P.transporte(c, massive.path(c)); } catch (e) { this.anota('día ' + w.d, e.tipo || 'error'); return null; }
      const filas = Array.isArray(j?.results) ? j.results : j?.status === 'OK' ? [] : null; if (!filas) { P.marca('massive', 'formato'); return null; }
      if (!filas.length) { // vacío: feriado, o todavía no lo publican. Solo se da por feriado al día siguiente
        if (this.reloj() < Date.parse(shift(w.d, 1) + 'T14:00:00Z')) { const n = esp.d === w.d ? esp.n + 1 : 0, t = this.reloj() + Math.min(240, 30 * 2 ** n) * MIN; this.pon('esperaUS', { d: w.d, n, t }); this.anota('día ' + w.d, 'aún sin publicar'); return t; }
        this.q('INSERT OR IGNORE INTO dias VALUES (?, 0, NULL)', num(w.d)); continue;
      }
      const mapa = new Map(massive.parse({ ...c, want: filas.map(x => ({ symbol: x.T, key: x.T })) }, j).px.map(x => [x.key, x.close])), vecino = this.ruedas(1)[0], S = this.simbolos();
      const parecido = vecino ? (() => { let n = 0, ig = 0; S.forEach((s, i) => { const a = vecino.v[i], b = mapa.get(s); if (a && b) { n++; ig += a === b; } }); return n > 50 && ig / n > 0.9; })() : false, cuantos = vecino ? vecino.v.filter(Boolean).length : 0;
      if (mapa.size < Math.max(this.cfg.minimo, cuantos * 0.8)) { P.marca('massive', 'incompleto'); this.anota('día ' + w.d, 'incompleto: ' + mapa.size); return null; }
      if (parecido) { P.marca('massive', 'repetido'); this.anota('día ' + w.d, 'igual al día ' + vecino.fecha); return null; }
      this._t = new Set(S); const nuevos = [...mapa.keys()].filter(s => !this._t.has(s)), T = nuevos.length ? [...S, ...nuevos] : S, v = new Float64Array(T.length); T.forEach((s, i) => { v[i] = mapa.get(s) || 0; });
      this.db.tx(() => { if (nuevos.length) this.pon('simbolos', T); this.q('INSERT OR IGNORE INTO dias VALUES (?, ?, ?)', num(w.d), mapa.size, new Uint8Array(v.buffer)); }); this._s = T;
    }
    return this.reloj() + 61e3;
  }
  // ---------- México y series económicas: decide N3 ----------
  async pasoN3(P) {
    const t = this.reloj(), m = local(t).min, st = this.lee('n3', null) || emptyStore(), tarde = m >= this.cfg.mxDesde || m < 18 * 60; // entre el cierre y esa hora el precio mexicano puede no estar publicado
    const R = P.rutas({ ...ROUTES, US: [], events: [] }), needs = { instruments: tarde ? this.cfg.mx : [], macro: Object.keys(MACRO), history: 365 }; if (!plan(st, needs, t, { routes: R }).calls.length || !this.puede(1, { l: 200, e: 60 })) return null;
    const r = await run(st, needs, t, { transport: (c, path) => P.transporte(c, c.prov === 'eodhd' && c.op === 'day' ? path.replace('from=' + c.date, 'from=' + shift(c.date, -10)) : path), routes: R }) /* misma petición, pero rellena sola un cierre que se publicó tarde */; if (r.calls) { const lim = shift(this.hoyUTC(), -400); for (const p of Object.values(st.px)) for (const s of Object.values(p)) for (const d in s) if (d < lim) delete s[d]; this.pon('n3', st); }
    if (r.failed.length) this.anota('consultas', r.failed.map(f => f.prov + ' ' + f.op).join(', ')); return null;
  }
  // ---------- Splits y dividendos de todo el mercado, por mes ----------
  async pasoEventos(P) {
    const hoy = lastClose('US', this.reloj()), hecho = this.lee('ev', {}), meses = []; for (let m = hoy.slice(0, 7), i = 0; i < Math.ceil(this.cfg.hist / 21); i++) { meses.push(m); m = shift(m + '-01', -1).slice(0, 7); }
    for (let i = 0; i < 5; i++) {
      let w = this.lee('evcur', null); if (!w) { const fin = m => (m === hoy.slice(0, 7) ? hoy : shift(shift(m + '-28', 7).slice(0, 7) + '-01', -1)); for (const m of meses) for (const que of ['splits', 'dividends']) if (!w && (hecho[`${que}:${m}`] || '') < fin(m)) w = { que, m, hasta: fin(m), filas: [], url: null, nuevo: m === meses[0] }; }
      if (!w) return null; if (!P.sano('massive') || !this.puede(w.nuevo ? 2 : 3, { l: 200, e: 12 })) return null; if (P.sitio('massive') < 1) return this.reloj() + 61e3;
      const c = { prov: 'massive', op: 'events', what: w.que, symbol: null, from: w.m + '-01' }, campo = w.que === 'splits' ? 'execution_date' : 'ex_dividend_date'; let j;
      try { j = await P.transporte(c, w.url || `${massive.path(c)}&${campo}.lte=${w.hasta}`); w.filas.push(...(w.que === 'splits' ? massive.parse(c, j).splits.map(x => [x.symbol, x.date, x.from, x.to]) : massive.parse(c, j).divs.map(x => [x.symbol, x.ex, x.pay, x.amount, x.cur]))); } catch (e) { if (!e.tipo) P.marca('massive', 'formato'); this.anota('eventos', e.tipo || 'formato'); return null; }
      if (j.next_url) { const u = new URL(j.next_url); u.searchParams.delete('apiKey'); w.url = u.pathname + u.search; this.pon('evcur', w); continue; }
      hecho[`${w.que}:${w.m}`] = w.hasta; this.db.tx(() => { this.q('INSERT OR REPLACE INTO eventos VALUES (?, ?)', `${w.que}:${w.m}`, JSON.stringify(w.filas)); this.pon('ev', hecho); this.pon('evcur', null); });
    }
    return this.reloj() + 61e3;
  }
  // ---------- Reportes y avisos ----------
  contexto(extra = []) { const us = this.ruedas(6), macro = this.lee('n3', null)?.macro || {}, p = this.lee('prefs', {}); return { ahora: this.reloj(), us, usAntes: us[5] || us.at(-1), macro, refs: this.cfg.refs, salud: this.salud, consumo: resumen(this.uso(), this.cfg.tope), informes: extra, avisarDe: p.informes || ['semanal'] }; }
  pasoInformes() {
    const listos = []; for (const t of pendientes(this.reloj())) {
      if (this.q('SELECT 1 FROM informes WHERE id = ?', t.id).length) { listos.push(t); continue; } if (!this.puede(2, { l: 100, e: 10 })) continue;
      const x = this.contexto(); if (t.tipo === 'nocturno' && (x.us[0]?.fecha || '') < lastClose('US', this.reloj()) && this.reloj() < t.t + 90 * MIN) continue; // espera el cierre hasta 90 minutos; luego sale marcado como atrasado
      this.q('INSERT OR IGNORE INTO informes VALUES (?, ?)', t.id, JSON.stringify(publico(t, { ...x, hechos: hechos(x) }))); listos.push(t);
    } return listos;
  }
  async pasoAvisos(listos) {
    const subs = this.lee('subs', []), t = this.reloj(); if (subs.length) {
      const h = hechos(this.contexto(listos)), antes = this.lee('mem', null) || memoria(), r = decide(antes, h, t, { apagados: this.lee('prefs', {}).apagados || [] });
      const clave = m => JSON.stringify([Object.entries(m.claves).map(([k, x]) => [k, x.avisado]), m.envios.length]);
      if (r.aviso) { const id = 'n' + Math.floor(t / 1000).toString(36); this.db.tx(() => { this.pon('mem', r.mem); this.q('INSERT INTO avisos VALUES (?, ?, ?, ?)', id, r.aviso.hasta, 'pendiente', JSON.stringify({ ...r.aviso, ok: [], n: 0 })); }); }
      else if (clave(r.mem) !== clave(antes) || t - (antes.visto || 0) > 6 * 36e5) this.pon('mem', { ...r.mem, visto: t });
    }
    let sig = null; for (const a of this.q("SELECT * FROM avisos WHERE estado IN ('pendiente', 'enviando')")) {
      const d = JSON.parse(a.datos), cierra = e => this.q('UPDATE avisos SET estado = ?, datos = ? WHERE id = ?', e, JSON.stringify(d), a.id);
      if (a.hasta <= t || d.n >= 8) { cierra('vencido'); continue; } if (d.luego > t) { sig = Math.min(sig ?? Infinity, d.luego); continue; }
      // Murió justo al enviar y no se sabe si llegó: solo se repite si es grave. El reporte lo conserva en cualquier caso
      if (a.estado === 'enviando' && d.grav < 3) { cierra('sin confirmar'); continue; }
      const faltan = this.lee('subs', []).filter(s => !d.ok.includes(s.id)); d.n++; cierra('enviando'); await this.db.sync?.(); let otra = 0;
      for (const s of faltan) { const r = await envia(s, { id: a.id, ruta: this.cfg.ruta, ...texto(d) }, { llaves: this.claves.vapid, contacto: this.cfg.contacto, ahora: t, fetch: this.fetch, vida: Math.max(60, Math.min(864e2, Math.floor((a.hasta - t) / 1000))) });
        if (r.res === 'ok') d.ok.push(s.id); else if (r.res === 'baja') this.pon('subs', this.lee('subs', []).filter(x => x.id !== s.id)); else if (r.res === 'luego') otra = Math.max(otra, r.espera || 0, MIN * 2 ** d.n); else this.anota('aviso', r.res + ' ' + (r.s || '')); }
      if (otra) { d.luego = t + otra; sig = Math.min(sig ?? Infinity, d.luego); cierra('pendiente'); } else cierra(d.ok.length ? 'entregado al servicio' : 'sin destino');
    } return sig;
  }
  limpia() {
    const h = this.hoyUTC(); if (this.lee('limpio', '') === h) return; const t = this.reloj(), v = this.q('SELECT k FROM dias WHERE n > 0 ORDER BY k DESC LIMIT 1 OFFSET ?', this.cfg.hist + 20)[0];
    if (v) this.q('DELETE FROM dias WHERE k <= ?', v.k); this.q('DELETE FROM respuestas WHERE hasta < ?', t); this.q('DELETE FROM bitacora WHERE cuando < ?', t - 60 * DIA); this.q('DELETE FROM avisos WHERE hasta < ?', t - 60 * DIA); this.q('DELETE FROM informes WHERE id < ?', shift(h, -400)); this.q('DELETE FROM uso WHERE dia < ?', shift(h, -400)); this.pon('limpio', h);
  }
  puerta() {
    this.salud = this.lee('salud', null) || saludNueva(); const guarda = async () => { this.pon('salud', this.salud); await this.db.sync?.(); };
    return puerta({ salud: this.salud, reloj: this.reloj, fetch: this.fetch, claves: this.claves, alGastar: guarda, cache: {
      lee: async k => { const m = k.match(/^massive\/v2\/aggs\/grouped\/.*\/(\d{4}-\d\d-\d\d)\?/); if (m) return this.respuestaDia(m[1]); const f = this.q('SELECT hasta, datos FROM respuestas WHERE k = ?', k)[0]; return f && f.hasta > this.reloj() ? JSON.parse(f.datos) : null; },
      guarda: async (k, j, c) => { if (c.op === 'day' && c.prov === 'massive') return; const s = JSON.stringify(j); if (s.length < 3e5) this.q('INSERT OR REPLACE INTO respuestas VALUES (?, ?, ?)', k, this.reloj() + 2 * 36e5, s); } } }); // sobrevive a una muerte entre recibir y guardar
  }
  // Una vuelta completa. Devuelve cuándo conviene volver.
  async tarea() {
    const t = this.reloj(); if (this.lee('pausa', false)) return null;
    const RES = { l: 5000, e: 80, sol: 1, gbs: 3 }; if (!this.puede(1, RES)) { const m = Date.parse(shift(this.hoyUTC(), 1) + 'T00:05:00Z'); if (this.lee('frenado', '') !== this.hoyUTC()) { this.pon('frenado', this.hoyUTC()); this.anota('consumo', 'tope diario propio'); } this.vuelca(); return m; }
    this.vuelca(RES); const P = this.puerta(), antes = JSON.stringify(this.salud), sigs = [], paso = async (n, f) => { try { const s = await f(); if (s) sigs.push(s); return s; } catch (e) { if (e?.muerte) throw e; this.anota(n, 'error: ' + (e.tipo || e.message)); } };
    await paso('us', () => this.pasoUS(P)); await paso('n3', () => this.pasoN3(P)); await paso('eventos', () => this.pasoEventos(P)); let listos = []; await paso('informes', () => { listos = this.pasoInformes(); }); await paso('avisos', () => this.pasoAvisos(listos)); await paso('limpieza', () => this.limpia());
    if (JSON.stringify(this.salud) !== antes) this.pon('salud', this.salud);
    this.vuelca({ l: -RES.l, e: -RES.e, gbs: Math.max(1, (this.reloj() - t) / 1000) * 0.128 - RES.gbs });
    const n = this.reloj(); return Math.max(n + 1000, Math.min(n + 30 * MIN, proximo(n), P.despierta(), ...sigs));
  }
  // ---------- Lo que lee el dispositivo. Nadie más tiene la llave. ----------
  async atiende(req) {
    const u = new URL(req.url), p = u.pathname, M = req.method, J = (x, s = 200, cache = 'no-store') => new Response(x === null ? null : JSON.stringify(x), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } }); let r, r2;
    if (!this.puede(2, { l: 2000, e: 2 })) return J({ error: 'Límite propio alcanzado; continúa mañana' }, 429);
    try {
      if (M === 'GET' && p === '/v1/estado') { this.salud = this.lee('salud', null) || saludNueva(); const us = this.ruedas(1)[0], st = this.lee('n3', null); r = J({ us: us?.fecha || null, mx: st ? Object.values(st.macro.fix || {}).length && Object.keys(st.macro.fix).sort().at(-1) : null, falta: !!this.faltaUS(), proveedores: Object.fromEntries(Object.entries(this.salud.prov).map(([k, x]) => [k, x.hasta > this.reloj() ? x.tipo : 'bien'])), llamadas: this.salud.uso && Object.fromEntries(Object.entries(this.salud.uso).map(([k, x]) => [k, { dia: x.dia, n: x.n, tope: PROVIDERS[k].perDay }])), consumo: resumen(this.uso(), this.cfg.tope), avisos: this.lee('subs', []).length, llave: this.claves.vapid?.publica || null }); }
      else if (M === 'GET' && (r2 = p.match(/^\/v1\/us\/(\d{4}-\d\d-\d\d)$/))) { const x = this.respuestaDia(r2[1]); r = x ? J(x, 200, 'private, max-age=31536000, immutable') : J({ error: 'Aún no disponible' }, 425); }
      else if (M === 'GET' && (r2 = p.match(/^\/v1\/(historia|eventos)\/(\d\d?)$/)) && +r2[2] < CUBETAS) { // por grupo de ~180 emisoras: el servidor no sabe cuál buscas
        const b = +r2[2], S = this.simbolos(), idx = S.flatMap((s, i) => (cubeta(s) === b ? [i] : []));
        if (r2[1] === 'historia') { const f = [], pr = idx.map(() => []); for (const { k } of this.q('SELECT k FROM dias WHERE n > 0 ORDER BY k')) { const v = this.dia(k).v; f.push(fecha(k)); idx.forEach((i, j) => pr[j].push(v[i] || 0)); } r = J({ fechas: f, s: idx.map(i => S[i]), c: pr, completa: !this.faltaUS() || this.faltaUS().nuevo }, 200, 'private, max-age=3600'); }
        else { const o = { splits: [], dividends: [], hasta: this.lee('ev', {}), completo: Object.keys(this.lee('ev', {})).length >= 2 * Math.ceil(this.cfg.hist / 21) }; for (const x of this.q('SELECT * FROM eventos')) o[x.k.split(':')[0]].push(...JSON.parse(x.datos).filter(e => cubeta(e[0]) === b)); r = J(o, 200, 'private, max-age=3600'); }
      }
      else if (M === 'GET' && p === '/v1/mexico') { const st = this.lee('n3', null) || emptyStore(); r = J({ px: st.px.eodhd || {}, macro: st.macro }); }
      else if (M === 'GET' && p === '/v1/informes') { const d = u.searchParams.get('desde') || ''; r = J(this.q('SELECT datos FROM informes WHERE id > ? ORDER BY id DESC LIMIT 30', d).map(x => JSON.parse(x.datos)).reverse()); }
      else if (p === '/v1/avisos' && M === 'POST') { const x = JSON.parse((await req.text()).slice(0, 4000)), e = revisaSuscripcion(x), l = this.lee('subs', []); if (e) r = J({ error: e }, 400); else if (l.length >= 4 && !l.some(s => s.endpoint === x.endpoint)) r = J({ error: 'Máximo cuatro dispositivos' }, 409); else { const id = l.find(s => s.endpoint === x.endpoint)?.id || crypto.randomUUID().slice(0, 8); this.pon('subs', [...l.filter(s => s.endpoint !== x.endpoint), { id, endpoint: x.endpoint, keys: { p256dh: x.keys.p256dh, auth: x.keys.auth } }]); r = J({ id }); } }
      else if ((r2 = p.match(/^\/v1\/avisos\/(\w{8})$/)) && M === 'DELETE') { this.pon('subs', this.lee('subs', []).filter(s => s.id !== r2[1])); r = J(null, 204); }
      else if (p === '/v1/preferencias' && M === 'PUT') { const x = JSON.parse((await req.text()).slice(0, 1000)), T = ['mercado', 'dolar', 'tasas', 'sistema', 'informe'], I = ['matutino', 'nocturno', 'semanal'], bien = (l, d) => Array.isArray(l) && l.every(y => d.includes(y)); if (Object.keys(x).some(k => !['apagados', 'informes', 'pausa'].includes(k)) || !bien(x.apagados || [], T) || !bien(x.informes || [], I)) r = J({ error: 'Preferencia no reconocida' }, 400); else { this.pon('prefs', { apagados: x.apagados || [], informes: x.informes || ['semanal'] }); if (typeof x.pausa === 'boolean') this.pon('pausa', x.pausa); r = J({ ok: true }); } }
      else r = J({ error: 'No existe' }, 404);
    } catch (e) { r = J({ error: e instanceof SyntaxError ? 'Formato no válido' : 'Error interno' }, e instanceof SyntaxError ? 400 : 500); }
    this.vuelca({ sol: 1, gbs: 0.05 }); return r;
  }
}
export { Falla };
