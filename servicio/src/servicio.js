// Servicio de Norte: solo datos públicos. No conoce qué inversiones, saldos ni fechas de pago existen.
// El trabajo se deduce de lo guardado: repetir una tarea, o morir a la mitad, da el mismo resultado.
import { PROVIDERS, ROUTES, MACRO, massive } from '../../js/mercado/proveedores.js';
import { lastClose, shift } from '../../js/mercado/instrumentos.js'; import { emptyStore, plan, run } from '../../js/mercado/consultas.js';
import { puerta, saludNueva, Falla } from './salud.js'; import { permite, resumen, cero, TOPE } from './consumo.js';
import { pendientes, proximo, local } from './turnos.js'; import { hechos, medidas, publico } from './informes.js'; import { decide, memoria, texto } from './alertas.js'; import { envia } from './push.js';
import './ajuste.js'; import { completa, revisa } from './preferencias.js'; import { revisaBuzon, toca, MAX_BYTES } from './buzon.js'; import { Repo, comprime } from './repo.js';
export const MIN = 6e4, DIA = 864e5; const MAX_DISP = 4, TOPE_PERSONAL = 3;
const num = f => +f.replaceAll('-', ''), fecha = k => `${String(k).slice(0, 4)}-${String(k).slice(4, 6)}-${String(k).slice(6)}`, finde = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
const TABLAS = ['estado(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID', 'dias(k INTEGER PRIMARY KEY, n INTEGER, datos BLOB)', 'eventos(k TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'respuestas(k TEXT PRIMARY KEY, hasta INTEGER, datos TEXT) WITHOUT ROWID',
  'informes(id TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'avisos(id TEXT PRIMARY KEY, hasta INTEGER, estado TEXT, datos TEXT) WITHOUT ROWID', 'uso(dia TEXT PRIMARY KEY, l INTEGER, e INTEGER, sol INTEGER, gbs REAL) WITHOUT ROWID', 'buzones(id TEXT PRIMARY KEY, sha TEXT, datos TEXT) WITHOUT ROWID', 'entregados(id TEXT PRIMARY KEY, cuando INTEGER) WITHOUT ROWID', 'bitacora(n INTEGER PRIMARY KEY, cuando INTEGER, paso TEXT, res TEXT)'];

// db: { exec(sql, ...valores) → { filas, l, e }, tx(fn), bytes() }
export class Servicio {
  constructor({ db, reloj, fetch, claves = {}, cfg }) {
    Object.assign(this, { db, reloj, fetch, claves, l: 0, e: 0 }); this.cfg = { hist: 504, mx: [], refs: ['SPY', 'QQQ'], mxDesde: 22 * 60, minimo: 8000, ruta: '/', contacto: 'https://example.com', tope: TOPE, ...cfg }; this.repo = claves.deposito && this.cfg.deposito ? new Repo({ fetch, repo: this.cfg.deposito, token: claves.deposito }) : null;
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
    const ult = lastClose('US', this.reloj()), fin = this.lee('finHist', ''), tengo = new Map(this.q('SELECT k, n FROM dias').map(x => [x.k, x.n])); let con = 0;
    for (let d = ult, i = 0; con < this.cfg.hist && i < 728; d = shift(d, -1), i++) { if (finde(d)) continue; if (d <= fin) return null; const n = tengo.get(num(d)); if (n === undefined) return { d, nuevo: d === ult }; if (n) con++; } return null;
  }
  aunNo(d, esp) { const n = esp.d === d ? esp.n + 1 : 0, t = this.reloj() + Math.min(240, 30 * 2 ** n) * MIN; this.pon('esperaUS', { d, n, t }); this.anota('día ' + d, 'aún sin publicar'); return t; }
  async pasoUS(P) {
    for (let i = 0; i < 5; i++) {
      const w = this.faltaUS(); if (!w) return null; const esp = this.lee('esperaUS', {}); if (w.nuevo && esp.d === w.d && esp.t > this.reloj()) return esp.t;
      if (!P.sano('massive') || !this.puede(w.nuevo ? 1 : 3, { l: 3000, e: 12 })) return null; if (P.sitio('massive') < 1) return this.reloj() + 61e3;
      const c = { prov: 'massive', op: 'day', market: 'US', date: w.d }; let j; try { j = await P.transporte(c, massive.path(c)); } catch (e) { if (e.tipo === 'sin acceso') { if (w.nuevo) return this.aunNo(w.d, esp); this.pon('finHist', w.d); this.anota('día ' + w.d, 'fuera del plan'); return null; } this.anota('día ' + w.d, e.tipo || 'error'); return null; }
      const filas = Array.isArray(j?.results) ? j.results : j?.status === 'OK' ? [] : null; if (!filas) { P.marca('massive', 'formato'); return null; }
      if (!filas.length) { // vacío: feriado, o todavía no lo publican. Solo se da por feriado la tarde siguiente
        if (this.reloj() < Date.parse(shift(w.d, 1) + 'T20:00:00Z')) return this.aunNo(w.d, esp);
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
    const r = await run(st, needs, t, { transport: (c, path) => P.transporte(c, c.prov === 'eodhd' && c.op === 'day' ? path.replace('from=' + c.date, 'from=' + shift(c.date, -10)) : path), routes: R }) /* misma petición, pero rellena sola un cierre que se publicó tarde */; if (r.calls) { const lim = shift(this.hoyUTC(), -400); for (const p of Object.values(st.px)) for (const s of Object.values(p)) for (const d in s) if (d < lim) delete s[d]; this.pon('n3', st); this.pon('n3v', t); }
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
  prefs() { return completa(this.lee('prefs', {})); }
  contexto(extra = []) { const us = this.ruedas(6), macro = this.lee('n3', null)?.macro || {}; return { ahora: this.reloj(), us, usAntes: us[5] || us.at(-1), macro, refs: this.cfg.refs, salud: this.salud, consumo: resumen(this.uso(), this.cfg.tope), informes: extra, prefs: this.prefs() }; }
  pasoInformes() {
    const listos = []; for (const t of pendientes(this.reloj(), this.prefs().reportes)) {
      if (this.q('SELECT 1 FROM informes WHERE id = ?', t.id).length) { listos.push(t); continue; } if (!this.puede(2, { l: 100, e: 10 })) continue;
      const x = this.contexto();
      this.q('INSERT OR IGNORE INTO informes VALUES (?, ?)', t.id, JSON.stringify(publico(t, { ...x, hechos: hechos(x) }))); listos.push(t);
    } return listos;
  }
  destinos() { const bajas = this.lee('bajas', {}); return this.q('SELECT id, sha, datos FROM buzones').map(x => ({ id: x.id, sha: x.sha, ...JSON.parse(x.datos) })).filter(x => bajas[x.id] !== x.sus.endpoint); }
  encola(id, hasta, d, mas = () => {}) { this.db.tx(() => { this.q('INSERT OR IGNORE INTO avisos VALUES (?, ?, ?, ?)', id, hasta, 'pendiente', JSON.stringify({ ...d, t: this.reloj(), ok: [], n: 0 })); mas(); }); }
  // Sobres personales: se entregan sin abrirlos. Tienen su propio límite y no compiten con las alertas ni con los reportes.
  pasoSobres(D, x) {
    const t = this.reloj(), L = local(t), P = x.prefs, M = medidas(x); let sig = null; const cubre = this.lee('cubre', {}); if (P.temas.pagos.modo !== 'avisar') return null;
    for (const d of D) for (const s of d.sobres) {
      const k = d.id + ':' + s.id; if (s.cuando > t) { sig = Math.min(sig ?? Infinity, s.cuando); continue; } if (!toca(s, t, M) || this.q('SELECT 1 FROM entregados WHERE id = ?', k).length) continue;
      if (s.si && (L.min < P.horario.desde || L.min >= P.horario.hasta)) continue; const hoy = this.q('SELECT id, cuando FROM entregados WHERE cuando > ?', t - 26 * 36e5).filter(e => e.id.startsWith(d.id + ':') && local(e.cuando).fecha === L.fecha).length; if (hoy >= TOPE_PERSONAL) continue;
      this.encola('s-' + k.replace(':', '-'), s.vence, { clase: 'personal', grav: 2, a: d.id, sellado: s.cuerpo }, () => { this.q('INSERT OR IGNORE INTO entregados VALUES (?, ?)', k, t); const m = this.lee('mem', null) || memoria(); m.envios.push({ t, clase: 'personal' }); this.pon('mem', m); if (s.si) { cubre[d.id + ':' + s.si.serie] = t; this.pon('cubre', cubre); } });
    } return sig;
  }
  async pasoAvisos(listos) {
    const t = this.reloj(), D = this.destinos(); let sig = null; if (D.length) {
      const x = this.contexto(listos); sig = this.pasoSobres(D, x); const antes = this.lee('mem', null) || memoria(), h = hechos(x), r = decide(antes, h, t, x.prefs);
      const clave = m => JSON.stringify([Object.entries(m.claves).map(([k, y]) => [k, y.avisado]), m.envios.length]);
      if (r.aviso) this.encola('n' + Math.floor(t / 1000).toString(36), r.aviso.hasta, r.aviso, () => this.pon('mem', r.mem)); else if (clave(r.mem) !== clave(antes) || t - (antes.guardado || 0) > 6 * 36e5) this.pon('mem', { ...r.mem, guardado: t });
      this.registra(h.filter(y => y.tema !== 'informe'));
    }
    const cubre = this.lee('cubre', {}); for (const a of this.q("SELECT * FROM avisos WHERE estado IN ('pendiente', 'enviando')")) {
      const d = JSON.parse(a.datos), cierra = e => this.q('UPDATE avisos SET estado = ?, datos = ? WHERE id = ?', e, JSON.stringify(e === 'pendiente' || e === 'enviando' ? d : { ...d, sellado: undefined }), a.id);
      if (a.hasta <= t || d.n >= 8) { cierra('vencido'); continue; } if (d.luego > t) { sig = Math.min(sig ?? Infinity, d.luego); continue; }
      // Murió justo al enviar y no se sabe si llegó. Repetir un pago o una alerta grave es mejor que perderlos; lo demás no se repite
      if (a.estado === 'enviando' && d.grav < 3 && d.clase !== 'personal') { cierra('sin confirmar'); continue; }
      const cubierto = s => d.clase === 'importante' && d.temas.every(k => t - (cubre[s.id + ':' + k] || 0) < DIA), faltan = D.filter(s => !d.ok.includes(s.id) && (!d.a || d.a === s.id) && !cubierto(s)); d.n++; cierra('enviando'); await this.db.sync?.(); let otra = 0; // ya recibió uno personal del mismo tema
      for (const s of faltan) { const r = await envia(s.sus, { id: a.id, ruta: this.cfg.ruta, urgente: d.clase !== 'rutina', ...(d.sellado ? { sellado: d.sellado } : texto(d)) }, { llaves: this.claves.vapid, contacto: this.cfg.contacto, ahora: t, fetch: this.fetch, vida: Math.max(60, Math.min(864e2, Math.floor((a.hasta - t) / 1000))) });
        if (r.res === 'ok') d.ok.push(s.id); else if (r.res === 'baja') this.pon('bajas', { ...this.lee('bajas', {}), [s.id]: s.sus.endpoint }); else if (r.res === 'luego') otra = Math.max(otra, r.espera || 0, MIN * 2 ** d.n); else this.anota('aviso', r.res + ' ' + (r.s || '')); }
      if (otra) { d.luego = t + otra; sig = Math.min(sig ?? Infinity, d.luego); cierra('pendiente'); } else cierra(d.ok.length ? 'entregado al servicio' : 'sin destino');
    } return sig;
  }
  // Historial público para el centro de notificaciones: qué pasó y cuándo, aunque no haya merecido un aviso
  registra(h) { const l = this.lee('historial', []), hoy = local(this.reloj()).fecha, n = h.filter(x => !l.some(y => y.clave === x.clave && (y.fecha === hoy || y.nivel >= x.nivel * 0.99) && this.reloj() - y.t < 3 * DIA)); if (n.length) this.pon('historial', [...l, ...n.map(x => ({ id: `${x.clave}:${hoy}`, clave: x.clave, fecha: hoy, t: this.reloj(), tema: x.tema, grav: x.grav, nivel: x.nivel, dato: x.dato }))].filter((x, i, a) => a.findLastIndex(y => y.id === x.id) === i).slice(-60)); }
  // ---------- Depósito: recibir preferencias y sobres; entregar datos. Solo llamadas de salida. ----------
  async conRepo(f) { const g = this.salud.prov.github ||= { fallas: 0, hasta: 0 }; if (!this.repo || g.hasta > this.reloj()) return null; try { const r = await f(); if (g.fallas) this.salud.prov.github = { fallas: 0, hasta: 0 }; return r; } catch (e) { if (!e.tipo) throw e; g.fallas++; g.tipo = e.tipo; g.hasta = this.reloj() + Math.max(e.espera || 0, [1, 5, 15, 60][Math.min(g.fallas, 4) - 1] * MIN); this.anota('depósito', e.tipo); return null; } }
  async pasoEntrada() {
    const t = this.reloj(), E = this.lee('entrada', { t: 0 }); if (t - E.t < 25 * MIN) return; await this.conRepo(async () => {
      const mal = { ...(E.mal || {}) }, c = await this.repo.lee('config.json', E.config); if (c.s === 200) { let x, e; try { x = JSON.parse(new TextDecoder().decode(c.b)); e = c.b.length > 5000 ? 'Demasiado grande' : revisa(x); } catch { e = 'Formato no reconocido'; } if (e) mal.config = e; else { delete mal.config; this.pon('prefs', x); this.pon('pausa', !!x.pausa); } E.config = c.etag; }
      const b = await this.repo.lista('buzon', E.buzon); if (b.s !== 304) { const l = b.l.filter(x => /^[a-z0-9]{4,12}\.json$/.test(x.nombre)).slice(0, MAX_DISP), tengo = new Map(this.q('SELECT id, sha FROM buzones').map(x => [x.id, x.sha])), estan = new Set(l.map(x => x.nombre.slice(0, -5))); for (const id of tengo.keys()) if (!estan.has(id)) this.q('DELETE FROM buzones WHERE id = ?', id);
        for (const x of l) { const id = x.nombre.slice(0, -5); if (tengo.get(id) === x.sha || E.malos?.[id] === x.sha) continue; let j, e; if (x.n > MAX_BYTES) e = 'Demasiado grande'; else { const r = await this.repo.lee('buzon/' + x.nombre); if (r.s !== 200) continue; try { j = JSON.parse(new TextDecoder().decode(r.b)); e = revisaBuzon(j, t); } catch { e = 'Formato no reconocido'; } } if (e) { mal[id] = e; (E.malos ||= {})[id] = x.sha; } else { delete mal[id]; this.q('INSERT OR REPLACE INTO buzones VALUES (?, ?, ?)', id, x.sha, JSON.stringify(j)); } } E.buzon = b.etag; }
      E.mal = mal; E.t = t; this.pon('entrada', E); });
  }
  async pasoSalida() {
    if (!this.repo || !this.puede(2, { l: 500, e: 20 })) return null; return this.conRepo(async () => {
      const pub = this.lee('pub', {}), hoy = this.q('SELECT max(k) k FROM dias WHERE n > 0')[0]?.k; if (!hoy) return null; const mes = Math.floor(hoy / 100), dias = this.q('SELECT k, n FROM dias ORDER BY k'), lleno = !this.faltaUS() || this.faltaUS().nuevo, cola = [], ruta = m => `mercado/us/${String(m).slice(0, 4)}-${String(m).slice(4)}.json.gz`; let hechas = 0;
      const S = this.simbolos(), corto = x => Math.round(x * 1e6) / 1e6, us = ks => { const v = ks.map(k => this.dia(k).v), i = S.map((_, j) => j).filter(j => v.some(a => a[j])); return { d: ks.map(fecha), s: i.map(j => S[j]), c: i.map(j => v.map(a => corto(a[j] || 0))) }; };
      for (const m of new Set(dias.map(x => Math.floor(x.k / 100)))) { const de = dias.filter(x => Math.floor(x.k / 100) === m && x.n).map(x => x.k); if (!de.length) continue; if (m < mes && !pub[ruta(m)] && (lleno || dias[0].k < m * 100)) cola.push([ruta(m), '1', () => us(de)]); if (m === mes || (m >= mes - 89 && !pub[ruta(m)] && pub[`mercado/us/${fecha(de[0])}.json.gz`])) for (const k of de) if (!pub[`mercado/us/${fecha(k)}.json.gz`]) cola.unshift([`mercado/us/${fecha(k)}.json.gz`, '1', () => us([k])]); }
      const ev = this.lee('ev', {}); for (const k of Object.keys(ev).filter(k => k.startsWith('splits:'))) { const m = k.slice(7), v = `${ev[k]} ${ev['dividends:' + m]}`, r = `mercado/eventos-${m}.json.gz`; if (ev['dividends:' + m] && pub[r]?.v !== v) cola.push([r, v, () => Object.fromEntries(['splits', 'dividends'].map(q => [q, JSON.parse(this.q('SELECT datos FROM eventos WHERE k = ?', `${q}:${m}`)[0].datos)]))]); }
      const nv = this.lee('n3v', 0); if (nv && pub['mercado/mexico.json.gz']?.v !== nv) cola.unshift(['mercado/mexico.json.gz', nv, () => { const n = this.lee('n3'); return { px: n.px.eodhd || {}, macro: n.macro }; }]);
      const his = this.lee('historial', []), inf = this.q('SELECT id, datos FROM informes ORDER BY id DESC LIMIT 30'), iv = `${inf[0]?.id} ${inf.length} ${his.at(-1)?.t || 0}`; if ((inf.length || his.length) && pub['informes.json.gz']?.v !== iv) cola.unshift(['informes.json.gz', iv, () => ({ informes: inf.map(x => JSON.parse(x.datos)).reverse(), avisos: his })]);
      for (const [r, v, f] of cola.slice(0, 6)) { pub[r] = { v, sha: await this.repo.sube(r, await comprime(f()), pub[r]?.sha) }; this.pon('pub', pub); hechas++; }
      const E = this.lee('entrada', {}), C = resumen(this.uso(), this.cfg.tope), M = { v: 1, us: { ult: dias.filter(x => x.n && (pub[`mercado/us/${fecha(x.k)}.json.gz`] || pub[ruta(Math.floor(x.k / 100))])).map(x => fecha(x.k)).at(-1) || null, meses: Object.keys(pub).filter(r => /us\/\d{4}-\d\d\.json/.test(r)).map(r => r.slice(11, 18)).sort(), dias: Object.keys(pub).filter(r => /us\/\d{4}-\d\d-\d\d/.test(r) && !pub[r.slice(0, 18) + '.json.gz']).map(r => r.slice(11, 21)).sort(), cerrados: dias.filter(x => !x.n).map(x => fecha(x.k)), completa: lleno && !cola.slice(6).some(c => c[0].startsWith('mercado/us')) },
        eventos: Object.fromEntries(Object.keys(pub).filter(r => r.startsWith('mercado/eventos')).map(r => [r.slice(16, 23), pub[r].sha.slice(0, 12)])), eventosCompletos: Object.keys(ev).length >= 2 * Math.ceil(this.cfg.hist / 21), mexico: pub['mercado/mexico.json.gz']?.sha.slice(0, 12) || null, informes: pub['informes.json.gz']?.sha.slice(0, 12) || null,
        proveedores: Object.fromEntries(Object.entries(this.salud.prov).map(([k, x]) => [k, x.hasta > this.reloj() ? x.tipo : 'bien'])), consumo: { estado: C.estado, parte: Math.ceil(C.peor.parte * 10) / 10 }, rechazos: E.mal || {}, bajas: Object.keys(this.lee('bajas', {})), llave: this.claves.vapid?.publica || null };
      const s = JSON.stringify(M), A = this.lee('manif', {}); if (s !== A.s || this.reloj() - A.t > 20 * 36e5) { const sha = await this.repo.sube('estado.json', JSON.stringify({ ...M, hecho: this.reloj() }), A.sha); this.pon('manif', { s, sha, t: this.reloj() }); }
      return cola.length > hechas ? this.reloj() + 61e3 : null; });
  }
  limpia() {
    const h = this.hoyUTC(); if (this.lee('limpio', '') === h) return; const t = this.reloj(), v = this.q('SELECT k FROM dias WHERE n > 0 ORDER BY k DESC LIMIT 1 OFFSET ?', this.cfg.hist + 20)[0];
    if (v) this.q('DELETE FROM dias WHERE k <= ?', v.k); this.q('DELETE FROM respuestas WHERE hasta < ?', t); this.q('DELETE FROM entregados WHERE cuando < ?', t - 120 * DIA); this.q('DELETE FROM bitacora WHERE cuando < ?', t - 60 * DIA); this.q('DELETE FROM avisos WHERE hasta < ?', t - 60 * DIA); this.q('DELETE FROM informes WHERE id < ?', shift(h, -400)); this.q('DELETE FROM uso WHERE dia < ?', shift(h, -400)); const pub = this.lee('pub', {}), n = Object.keys(pub).length; for (const r of Object.keys(pub)) if (/us\/\d{4}-\d\d-\d\d/.test(r) && pub[r.slice(0, 18) + '.json.gz'] && r.slice(11, 21) < shift(h, -60)) delete pub[r]; if (Object.keys(pub).length < n) this.pon('pub', pub); this.pon('limpio', h);
  }
  puerta() {
    this.salud = this.lee('salud', null) || saludNueva(); const guarda = async () => { this.pon('salud', this.salud); await this.db.sync?.(); };
    return puerta({ salud: this.salud, reloj: this.reloj, fetch: this.fetch, claves: this.claves, alGastar: guarda, cache: {
      lee: async k => { const m = k.match(/^massive\/v2\/aggs\/grouped\/.*\/(\d{4}-\d\d-\d\d)\?/); if (m) return this.respuestaDia(m[1]); const f = this.q('SELECT hasta, datos FROM respuestas WHERE k = ?', k)[0]; return f && f.hasta > this.reloj() ? JSON.parse(f.datos) : null; },
      guarda: async (k, j, c) => { if (c.op === 'day' && c.prov === 'massive') return; const s = JSON.stringify(j); if (s.length < 3e5) this.q('INSERT OR REPLACE INTO respuestas VALUES (?, ?, ?)', k, this.reloj() + 2 * 36e5, s); } } }); // sobrevive a una muerte entre recibir y guardar
  }
  // Una vuelta completa. Devuelve cuándo conviene volver.
  async tarea() {
    const t = this.reloj();
    const RES = { l: 6000, e: 120, sol: 1, gbs: 3 }; if (!this.puede(1, RES)) { const m = Date.parse(shift(this.hoyUTC(), 1) + 'T00:05:00Z'); if (this.lee('frenado', '') !== this.hoyUTC()) { this.pon('frenado', this.hoyUTC()); this.anota('consumo', 'tope diario propio'); } this.vuelca(); return m; }
    this.vuelca(RES); const P = this.puerta(), antes = JSON.stringify(this.salud), sigs = [], paso = async (n, f) => { try { const s = await f(); if (s) sigs.push(s); return s; } catch (e) { if (e?.muerte) throw e; this.anota(n, 'error: ' + (e.tipo || e.message)); } };
    await paso('entrada', () => this.pasoEntrada()); const pausa = this.lee('pausa', false); // en pausa solo revisa si ya se reanudó
    if (!pausa) { await paso('us', () => this.pasoUS(P)); await paso('n3', () => this.pasoN3(P)); await paso('eventos', () => this.pasoEventos(P)); let listos = []; await paso('informes', () => { listos = this.pasoInformes(); }); await paso('avisos', () => this.pasoAvisos(listos)); await paso('salida', () => this.pasoSalida()); await paso('limpieza', () => this.limpia()); }
    if (JSON.stringify(this.salud) !== antes) this.pon('salud', this.salud);
    this.vuelca({ l: -RES.l, e: -RES.e, gbs: Math.max(1, (this.reloj() - t) / 1000) * 0.128 - RES.gbs });
    const n = this.reloj(); return Math.max(n + 1000, Math.min(n + 30 * MIN, proximo(n, this.prefs().reportes), pausa ? Infinity : P.despierta(), ...sigs));
  }
}
