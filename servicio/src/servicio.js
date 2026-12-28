// Servicio de Norte: solo datos públicos. No conoce qué inversiones, saldos ni fechas de pago existen.
// El trabajo se deduce de lo guardado: repetir una tarea, o morir a la mitad, da el mismo resultado.
import { PROVIDERS, ROUTES, MACRO, massive } from '../../js/mercado/proveedores.js';
import { lastClose, shift } from '../../js/mercado/instrumentos.js'; import { emptyStore, plan, run } from '../../js/mercado/consultas.js';
import { puerta, saludNueva, Falla } from './salud.js'; import { permite, resumen, cero, TOPE } from './consumo.js';
import { pendientes, proximo, local } from './turnos.js'; import { hechos, medidas, publico } from './informes.js'; import { decide, memoria, texto } from './alertas.js'; import { envia, llaveValida } from './push.js';
import { completa, revisa } from './preferencias.js'; import { revisaBuzon, toca, MAX_BYTES, ID_DISP } from './buzon.js'; import { Repo, comprime, FallaRepo } from './repo.js'; import { autentica, verifica, resumen256 } from './sello.js';
export const MIN = 6e4, DIA = 864e5; const MAX_DISP = 4, TOPE_FECHA = 3, TOPE_CONDICION = 2, MAX_SALIDAS = 34; // Cloudflare gratis permite 50 llamadas por vuelta
const num = f => +f.replaceAll('-', ''), fecha = k => `${String(k).slice(0, 4)}-${String(k).slice(4, 6)}-${String(k).slice(6)}`, finde = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
const TABLAS = ['estado(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID', 'dias(k INTEGER PRIMARY KEY, n INTEGER, datos BLOB)', 'eventos(k TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'respuestas(k TEXT PRIMARY KEY, hasta INTEGER, datos TEXT) WITHOUT ROWID',
  'informes(id TEXT PRIMARY KEY, datos TEXT) WITHOUT ROWID', 'avisos(id TEXT PRIMARY KEY, hasta INTEGER, estado TEXT, datos TEXT) WITHOUT ROWID', 'uso(dia TEXT PRIMARY KEY, l INTEGER, e INTEGER, sol INTEGER, gbs REAL) WITHOUT ROWID', 'buzones(id TEXT PRIMARY KEY, sha TEXT, datos TEXT) WITHOUT ROWID', 'entregados(id TEXT PRIMARY KEY, cuando INTEGER) WITHOUT ROWID', 'bitacora(n INTEGER PRIMARY KEY, cuando INTEGER, paso TEXT, res TEXT)'];

// db: { exec(sql, ...valores) → { filas, l, e }, tx(fn), bytes() }
export class Servicio {
  constructor({ db, reloj, fetch, claves = {}, cfg }) {
    fetch = (f => (...a) => { this.salidas++; return f(...a); })(fetch); Object.assign(this, { db, reloj, fetch, claves, l: 0, e: 0, salidas: 0 }); this.cfg = { hist: 504, mx: [], refs: ['SPY', 'QQQ'], mxDesde: 22 * 60, minimo: 8000, ruta: '/', contacto: 'https://example.com', tope: TOPE, ...cfg }; this.repo = claves.deposito && this.cfg.deposito ? new Repo({ fetch, repo: this.cfg.deposito, token: claves.deposito }) : null;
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
  // La rueda más reciente primero; después, hacia atrás hasta completar la historia; al final, confirmar en otro día los feriados supuestos
  faltaUS({ espera = false, revisar = false } = {}) {
    const ult = lastClose('US', this.reloj()), fin = this.lee('finHist', ''), tengo = new Map(this.q('SELECT k, n FROM dias').map(x => [x.k, x.n])); let con = 0;
    for (let d = ult, i = 0; con < this.cfg.hist && i < 728; d = shift(d, -1), i++) { if (finde(d)) continue; if (d <= fin) break; const n = tengo.get(num(d)); if (n === undefined) { if (d === ult && espera) continue; return { d, nuevo: d === ult }; } if (n) con++; }
    if (revisar) { const r = Object.entries(this.lee('vacios', {})).find(([, t]) => this.reloj() - t > 20 * 36e5); if (r) return { d: r[0], nuevo: false, segunda: true }; } return null;
  }
  aunNo(d, esp) { const n = esp.d === d ? esp.n + 1 : 0, t = this.reloj() + Math.min(240, 30 * 2 ** n) * MIN; this.pon('esperaUS', { d, n, t }); this.anota('día ' + d, 'aún sin publicar'); return t; }
  async pasoUS(P) {
    for (let i = 0; i < 5; i++) {
      const esp = this.lee('esperaUS', {}), ya = esp.d === lastClose('US', this.reloj()) && esp.t > this.reloj(), w = this.faltaUS({ espera: ya, revisar: true }), luego = ya ? esp.t : null, S403 = this.lee('sinAcceso', {}); if (!w) return luego; if (S403.d === w.d && S403.t > this.reloj()) return luego;
      if (!P.sano('massive') || !this.puede(w.nuevo ? 1 : 3, { l: 3000, e: 12 })) return null; if (P.sitio('massive') < 1) return this.reloj() + 61e3;
      const c = { prov: 'massive', op: 'day', market: 'US', date: w.d }; let j; try { j = await P.transporte(c, massive.path(c)); } catch (e) { if (e.tipo === 'sin acceso') { if (w.nuevo) return this.aunNo(w.d, esp); // Más viejo que dos años, el plan no lo incluye. Más reciente, un rechazo aislado no basta para renunciar a la historia
        const n = S403.d === w.d ? S403.n + 1 : 1; if (w.d < shift(this.hoyUTC(), -700) || n >= 8) { this.pon('finHist', w.d); this.anota('día ' + w.d, 'fuera del plan'); } else this.pon('sinAcceso', { d: w.d, n, t: this.reloj() + 6 * 36e5 }); return luego; } this.anota('día ' + w.d, e.tipo || 'error'); return null; }
      const filas = Array.isArray(j?.results) ? j.results : j?.status === 'OK' ? [] : null; if (!filas) { P.marca('massive', 'formato'); return null; }
      if (!filas.length) { // vacío: feriado, o todavía no lo publican. Solo se da por feriado la tarde siguiente
        if (this.reloj() < Date.parse(shift(w.d, 1) + 'T20:00:00Z')) { this.aunNo(w.d, esp); continue; }
        const va = this.lee('vacios', {}); if (w.segunda) delete va[w.d]; else va[w.d] = this.reloj(); this.db.tx(() => { this.pon('vacios', va); this.q('INSERT OR IGNORE INTO dias VALUES (?, 0, NULL)', num(w.d)); }); continue; // una sola respuesta vacía no basta: se confirma otro día
      }
      const mapa = new Map(massive.parse({ ...c, want: filas.map(x => ({ symbol: x.T, key: x.T })) }, j).px.map(x => [x.key, x.close])), k0 = num(w.d), cerca = ['k < ? AND n > 0 ORDER BY k DESC', 'k > ? AND n > 0 ORDER BY k'].map(o => this.q(`SELECT k FROM dias WHERE ${o} LIMIT 1`, k0)[0]).filter(Boolean).map(x => this.dia(x.k)), S = this.simbolos();
      const parecido = cerca.some(vecino => { let n = 0, ig = 0; S.forEach((s, i) => { const a = vecino.v[i], b = mapa.get(s); if (a && b) { n++; ig += a === b; } }); return n > 50 && ig / n > 0.9; }), cuantos = Math.min(...cerca.map(v => v.v.filter(Boolean).length)), sellos = filas.slice(0, 50).filter(x => x.t > 0), otro = sellos.length > 10 && sellos.every(x => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(x.t) !== w.d);
      if (mapa.size < Math.max(this.cfg.minimo, cerca.length ? cuantos * 0.8 : 0)) { P.marca('massive', 'incompleto'); this.anota('día ' + w.d, 'incompleto: ' + mapa.size); return null; }
      if (parecido || otro) { P.marca('massive', 'repetido'); this.anota('día ' + w.d, 'contenido de otro día'); return null; }
      this._t = new Set(S); const nuevos = [...mapa.keys()].filter(s => !this._t.has(s)), T = nuevos.length ? [...S, ...nuevos] : S, v = new Float64Array(T.length); T.forEach((s, i) => { v[i] = mapa.get(s) || 0; });
      this.db.tx(() => { if (nuevos.length) this.pon('simbolos', T); const va = this.lee('vacios', {}); if (va[w.d]) { delete va[w.d]; this.pon('vacios', va); } this.q('INSERT INTO dias VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET n = ?2, datos = ?3 WHERE n = 0', num(w.d), mapa.size, new Uint8Array(v.buffer)); }); this._s = T;
    }
    return this.reloj() + 61e3;
  }
  // ---------- México y series económicas: decide N3 ----------
  async pasoN3(P) {
    const t = this.reloj(), m = local(t).min, st = this.lee('n3', null) || emptyStore(), tarde = m >= this.cfg.mxDesde || m < 18 * 60; // entre el cierre y esa hora el precio mexicano puede no estar publicado
    const R = P.rutas({ ...ROUTES, US: [], events: [] }), needs = { instruments: tarde ? this.cfg.mx : [], macro: Object.keys(MACRO), history: 365 }; if (!plan(st, needs, t, { routes: R }).calls.length || !this.puede(1, { l: 200, e: 60 })) return null;
    const r = await run(st, needs, t, { transport: (c, path) => P.transporte(c, path), routes: R }); if (r.calls) { const lim = shift(this.hoyUTC(), -400); for (const p of Object.values(st.px)) for (const s of Object.values(p)) for (const d in s) if (d < lim) delete s[d]; this.pon('n3', st); this.pon('n3v', t); }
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
  contexto(extra = []) { const us = this.ruedas(6), macro = this.lee('n3', null)?.macro || {}; const [a, b] = us; let seguidas = !!b; for (let d = b && shift(b.fecha, 1); b && d < a.fecha; d = shift(d, 1)) if (!finde(d) && !this.q('SELECT 1 FROM dias WHERE k = ?', num(d)).length) seguidas = false; return { ahora: this.reloj(), us, seguidas, usAntes: us[5] || us.at(-1), macro, refs: this.cfg.refs, salud: this.salud, consumo: resumen(this.uso(), this.cfg.tope), informes: extra, prefs: this.prefs(), alterado: this.lee('alterado', null) }; }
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
    const t = this.reloj(), L = local(t), P = x.prefs, M = medidas(x); let sig = null;
    for (const d of D) for (const s of [...d.sobres].sort((a, b) => (b.si?.umbral || 0) - (a.si?.umbral || 0))) { // de cada serie, solo el umbral más alto que se cumplió
      const q = `${d.id}:${s.si ? 'c' : 'd'}:`, k = q + s.id;
      if (s.cuando && s.vence <= t && t - s.vence < 3 * DIA && P.temas.pagos.modo === 'avisar' && s.vence > this.lee('reanudo', 0) && !this.q('SELECT 1 FROM entregados WHERE id = ?', k).length) { this.q('INSERT OR IGNORE INTO entregados VALUES (?, ?)', k, s.cuando); this.pon('fallos', [...this.lee('fallos', []), { t, m: 'venció sin entregarse' }].slice(-10)); continue; } // el servicio estuvo caído: que se sepa
      if (s.cuando > t) { sig = Math.min(sig ?? Infinity, s.cuando); continue; } if (!toca(s, t, M) || this.q('SELECT 1 FROM entregados WHERE id = ?', k).length) continue;
      if (s.si ? L.min < P.horario.desde || L.min >= P.horario.hasta || !P.dias.includes(L.dia) || P.temas[s.si.serie].modo !== 'avisar' : P.temas.pagos.modo !== 'avisar') continue; const hoy = this.q('SELECT id, cuando FROM entregados WHERE cuando > ?', t - 26 * 36e5).filter(e => e.id.startsWith(q) && local(e.cuando).fecha === L.fecha); const mismos = s.si ? d.sobres.filter(o => o.si?.serie === s.si.serie && o.si.umbral <= s.si.umbral) : [s]; if (hoy.length >= (s.si ? TOPE_CONDICION : TOPE_FECHA)) continue; if (s.si && (this.lee('mem', null)?.envios || []).filter(e => e.clase === 'importante' && local(e.t).fecha === L.fecha).length + hoy.length >= P.max.dia) continue; // comparten el límite diario de alertas
      this.encola('s-' + k.replaceAll(':', '-'), s.vence, { clase: 'personal', grav: 2, a: d.id, sobre: s.id, sellado: s.cuerpo, ...(s.si ? { serie: s.si.serie, fecha: M[s.si.serie].fecha } : {}) }, () => { for (const o of mismos) this.q('INSERT OR IGNORE INTO entregados VALUES (?, ?)', q + o.id, t); const m = this.lee('mem', null) || memoria(); m.envios.push({ t, clase: 'personal' }); this.pon('mem', m); });
    } return sig;
  }
  async pasoAvisos(listos) {
    const t = this.reloj(), D = this.destinos(); let sig = null; if (D.length) {
      const x = this.contexto(listos); sig = this.pasoSobres(D, x); if (sig !== this.lee('sigSobre', null)) this.pon('sigSobre', sig); const antes = this.lee('mem', null) || memoria(), h = hechos(x), r = decide(antes, h, t, x.prefs);
      const clave = m => JSON.stringify([Object.entries(m.claves).map(([k, y]) => [k, y.avisado]), m.envios.length]);
      if (r.aviso) r.aviso.fechas = Object.fromEntries(h.filter(y => r.aviso.claves.includes(y.clave)).map(y => [y.tema, y.dato?.fecha])); if (r.aviso) this.encola('n' + Math.floor(t / 1000).toString(36), r.aviso.hasta, r.aviso, () => this.pon('mem', r.mem)); else if (clave(r.mem) !== clave(antes) || t - (antes.guardado || 0) > 6 * 36e5) this.pon('mem', { ...r.mem, guardado: t });
      this.registra(h.filter(y => y.tema !== 'informe'));
    }
    const cubre = this.lee('cubre', {}), bajas = Object.keys(this.lee('bajas', {})), falla = (d, m) => { if (d.clase !== 'rutina') this.pon('fallos', [...this.lee('fallos', []), { t, m }].slice(-10)); };
    for (const a of this.q("SELECT * FROM avisos WHERE estado IN ('pendiente', 'enviando') ORDER BY id DESC")) { // «s-» antes que «n»: primero los personales
      const d = JSON.parse(a.datos), cierra = e => this.q('UPDATE avisos SET estado = ?, datos = ? WHERE id = ?', e, JSON.stringify(e === 'pendiente' || e === 'enviando' ? d : { ...d, sellado: undefined }), a.id), vale = d.clase !== 'rutina';
      if (d.sobre) { const v = D.find(s => s.id === d.a)?.sobres.find(s => s.id === d.sobre); if (!v && !bajas.includes(d.a)) { cierra('cancelado'); continue; } if (v) d.sellado = v.cuerpo; } /* se pagó, cambió o se canceló mientras esperaba reintento */ if (a.hasta <= t) { cierra('vencido'); if (!d.ok.length) falla(d, 'venció sin entregarse'); continue; } if (d.luego > t) { sig = Math.min(sig ?? Infinity, d.luego); continue; }
      // Murió justo al enviar y no se sabe si llegó. Repetir un pago o una alerta grave es mejor que perderlos; lo demás no se repite
      if (a.estado === 'enviando' && d.grav < 3 && d.clase !== 'personal') { cierra('sin confirmar'); continue; } if (this.salidas > 44) { sig = t + MIN; continue; }
      const cubierto = s => d.clase === 'importante' && d.grav < 3 && d.temas.every(k => cubre[s.id + ':' + k] && cubre[s.id + ':' + k] === d.fechas?.[k]), para = D.filter(s => !d.a || d.a === s.id), faltan = para.filter(s => !d.ok.includes(s.id) && !cubierto(s)); d.n++; cierra('enviando'); await this.db.sync?.(); let otra = 0; // cubierto: ya recibió uno personal por el mismo hecho
      for (const s of faltan) {
        let r; try { r = await envia(s.sus, { id: a.id, ruta: this.cfg.ruta, urgente: vale, ...(d.sellado ? { sellado: d.sellado } : texto(d)) }, { llaves: this.claves.vapid, contacto: this.cfg.contacto, ahora: t, fetch: this.fetch, vida: Math.max(60, Math.min(864e2, Math.floor((a.hasta - t) / 1000))) }); } catch (e) { if (e?.muerte) throw e; r = { res: 'dañado' }; } // un dispositivo con problemas no detiene a los demás
        if (r.res === 'ok') { d.ok.push(s.id); this.db.tx(() => { cierra('enviando'); if (d.serie) { cubre[s.id + ':' + d.serie] = d.fecha; this.pon('cubre', cubre); } }); } else if (r.res === 'baja') { bajas.push(s.id); this.pon('bajas', { ...this.lee('bajas', {}), [s.id]: s.sus.endpoint }); }
        else { if (r.res !== 'luego') { this.anota('aviso', r.res + ' ' + (r.s || '')); falla(d, r.res); } if (r.res === 'luego' || vale) otra = Math.max(otra, r.espera || 0, r.res === 'luego' ? Math.min(60, 2 ** d.n) * MIN : 60 * MIN); }
      }
      if (!otra && vale && (d.a ? !d.ok.length && bajas.includes(d.a) : !d.ok.length && bajas.length && !para.some(cubierto))) otra = 30 * MIN; // el teléfono perdió su suscripción: espera a que Norte la renueve
      if (otra) { d.luego = t + otra; sig = Math.min(sig ?? Infinity, d.luego); cierra('pendiente'); } else cierra(d.ok.length ? 'entregado al servicio' : 'sin destino');
    } return sig;
  }
  // Historial público para el centro de notificaciones: qué pasó y cuándo, aunque no haya merecido un aviso
  registra(h) { const l = this.lee('historial', []), hoy = local(this.reloj()).fecha, T = this.reloj(); let visto = false;
    // Una falla que sigue es un solo aviso, no uno por día
    h = h.filter(x => { const y = x.tema === 'sistema' && l.findLast(y => y.clave === x.clave); if (!y || T - (y.visto || y.t) >= 3 * DIA || x.grav > y.grav) return true; if (T - (y.visto || y.t) > DIA / 2) { y.visto = T; visto = true; } return false; });
    const n = h.filter(x => !l.some(y => y.clave === x.clave && (y.fecha === hoy || y.nivel >= x.nivel * 0.99) && this.reloj() - y.t < 3 * DIA)); if (visto && !n.length) this.pon('historial', l); if (n.length) this.pon('historial', [...l, ...n.map(x => ({ id: `${x.clave}:${hoy}`, clave: x.clave, fecha: hoy, t: this.reloj(), tema: x.tema, grav: x.grav, nivel: x.nivel, dato: x.dato }))].filter((x, i, a) => a.findLastIndex(y => y.id === x.id) === i).slice(-60)); }
  // ---------- Depósito: recibir preferencias y sobres; entregar datos. Solo llamadas de salida. ----------
  async conRepo(f) { const g = this.salud.prov.github ||= { fallas: 0, hasta: 0 }; if (!this.repo || g.hasta > this.reloj()) return null; try { const r = await f(); if (g.fallas) this.salud.prov.github = { fallas: 0, hasta: 0 }; return r; } catch (e) { if (!e.tipo) throw e; g.fallas++; g.tipo = e.tipo; g.hasta = this.reloj() + Math.max(e.espera || 0, [1, 5, 15, 60][Math.min(g.fallas, 4) - 1] * MIN); this.anota('depósito', e.tipo); return null; } }
  async pasoEntrada() {
    const t = this.reloj(), E = this.lee('entrada', { t: 0 }), toca = this.lee('sigSobre', null); if (t - E.t < (toca && toca <= t ? MIN : 25 * MIN)) return; /* justo antes de entregar un recordatorio se lee la última versión: pudo pagarse hace un minuto */ await this.conRepo(async () => {
      // Una sola consulta dice si cambió algo. Si la raíz no responde, se perdió el acceso: se conserva todo lo recibido
      const mal = { ...(E.mal || {}) }, vistos = { ...(E.vistos || {}) }, z = await this.repo.lista('', E.raiz); if (z.s === 304) { E.t = t; this.pon('entrada', E); return; } if (z.s !== 200) throw new FallaRepo('clave', 36e5); const c = z.l.find(x => x.nombre === 'config.json'), b = z.l.find(x => x.nombre === 'buzon');
      const leeJ = async (r, x, max, rev) => { if (x.n > max) return { e: 'Demasiado grande' }; const y = await this.repo.lee(r); if (y.s !== 200) throw new FallaRepo('error de GitHub'); let j; try { j = JSON.parse(new TextDecoder().decode(y.b)); } catch { return { e: 'Formato no reconocido' }; } try { const v = await verifica(this.claves.buzon, 'dispositivo', r, j, t, vistos[r]), e = await rev(v.x); vistos[r] = v.t; return { j: v.x, e }; } catch (e) { return { e: e.tipo === 'alterado' ? e.message : 'Formato no reconocido' }; } };
      if (c && c.sha !== E.config) { const { j, e } = await leeJ('config.json', c, 8000, revisa); if (e) mal.config = e; else { delete mal.config; this.pon('prefs', j); if (this.lee('pausa', false) && !j.pausa) this.pon('reanudo', t); this.pon('pausa', !!j.pausa); } E.config = c.sha; }
      if ((b?.sha || null) !== E.buzon) { const y = b ? await this.repo.lista('buzon') : { s: 200, l: [] }; if (y.s !== 200) throw new FallaRepo('error de GitHub'); const idDe = x => x.nombre.replace(/\.json$/, ''), tengo = new Map(this.q('SELECT id, sha FROM buzones').map(x => [x.id, x.sha])), bien = y.l.filter(x => x.nombre.endsWith('.json') && ID_DISP.test(idDe(x))).sort((p, q) => tengo.has(idDe(q)) - tengo.has(idDe(p))); // primero los conocidos: archivos ajenos no pueden ocupar su lugar
        for (const k of Object.keys(mal)) if (k !== 'config') delete mal[k]; for (const x of y.l) if (!bien.includes(x)) mal[idDe(x).replace(/[^a-z0-9]/g, '').slice(0, 12)] = 'Nombre no válido';
        for (const id of tengo.keys()) if (!bien.some(x => idDe(x) === id)) mal[id] = 'Archivo ausente'; // borrar el archivo no cancela los recordatorios: solo una baja sellada
        let leidos = 0; for (const x of bien) { const id = idDe(x); if (tengo.get(id) === x.sha) continue; if (!tengo.has(id) && tengo.size >= MAX_DISP) { const v = Object.keys(this.lee('bajas', {})).find(q => tengo.has(q)); if (v) { this.q('DELETE FROM buzones WHERE id = ?', v); tengo.delete(v); } } /* un teléfono que Apple ya dio de baja cede su lugar */ if (!tengo.has(id) && tengo.size >= MAX_DISP) { mal[id] = 'Máximo cuatro dispositivos'; continue; } if (++leidos > 8) { mal[id] = 'Demasiados archivos'; continue; }
          const { j, e } = await leeJ('buzon/' + x.nombre, x, MAX_BYTES, async j => (j?.baja === true ? null : revisaBuzon(j, t) || ((await llaveValida(j.sus)) ? null : 'Llaves no válidas'))); if (e) mal[id] = e; else if (j.baja) { this.q('DELETE FROM buzones WHERE id = ?', id); tengo.delete(id); await this.repo.borra('buzon/' + x.nombre); } else { this.q('INSERT OR REPLACE INTO buzones VALUES (?, ?, ?)', id, x.sha, JSON.stringify(j)); tengo.set(id, x.sha); } } E.buzon = b?.sha || null; }
      Object.assign(E, { raiz: z.etag, mal, vistos, t }); this.pon('entrada', E); });
  }
  // Una vez al día compara lo publicado con lo que hay. Lo borrado o cambiado por alguien más se vuelve a publicar y se avisa.
  async pasoRepaso() {
    if (!this.repo || this.lee('repaso', '') === this.hoyUTC() || !this.puede(2, { l: 100, e: 5 })) return null; return this.conRepo(async () => {
      const pub = this.lee('pub', {}), A = this.lee('manif', {}); if (!A.sha) return null; const hay = {}; for (const d of ['', 'mercado', 'mercado/us']) { const z = await this.repo.lista(d); if (z.s !== 200 && !(z.s === 404 && d)) throw new FallaRepo('error de GitHub'); for (const x of z.l) hay[(d ? d + '/' : '') + x.nombre] = x.sha; }
      const m = Object.keys(pub).filter(r => hay[r] !== pub[r].sha); for (const r of m) delete pub[r]; const est = hay['estado.json'] !== A.sha; if (m.length) this.pon('pub', pub); if (est) this.pon('manif', {}); if (m.length || est) { this.pon('alterado', { t: this.reloj(), n: m.length + est }); this.anota('depósito', `${m.length + est} archivos cambiados por alguien más`); } this.pon('repaso', this.hoyUTC()); return m.length || est ? this.reloj() + 61e3 : null; });
  }
  async pasoSalida() {
    if (!this.repo || !this.puede(2, { l: 500, e: 20 })) return null; return this.conRepo(async () => {
      const pub = this.lee('pub', {}), hoy = this.q('SELECT max(k) k FROM dias WHERE n > 0')[0]?.k; if (!hoy && !this.lee('pausa', false)) return null; const mes = Math.floor(hoy / 100), dias = this.q('SELECT k, n FROM dias ORDER BY k'), lleno = !this.faltaUS({ espera: true }), hay = new Set(dias.map(x => x.k)), entero = m => { for (let d = fecha(m * 100 + 1); Math.floor(num(d) / 100) === m; d = shift(d, 1)) if (!finde(d) && num(d) >= dias[0].k && !hay.has(num(d))) return false; return lleno || dias[0].k < m * 100; }, cola = [], ruta = m => `mercado/us/${String(m).slice(0, 4)}-${String(m).slice(4)}.json.gz`; let hechas = 0;
      const S = this.simbolos(), corto = x => Math.round(x * 1e6) / 1e6, us = ks => { const v = ks.map(k => this.dia(k).v), i = S.map((_, j) => j).filter(j => v.some(a => a[j])); return { d: ks.map(fecha), s: i.map(j => S[j]), c: i.map(j => v.map(a => corto(a[j] || 0))) }; };
      for (const m of new Set(dias.map(x => Math.floor(x.k / 100)))) { const de = dias.filter(x => Math.floor(x.k / 100) === m && x.n).map(x => x.k); if (!de.length) continue; if (m < mes && !(pub[ruta(m)]?.v >= de.length) && entero(m)) cola.push([ruta(m), de.length, () => us(de)]); /* v: cuántos cierres trae; si después aparece uno, se vuelve a publicar */ if (m === mes || (!pub[ruta(m)] && de.some(k => pub[`mercado/us/${fecha(k)}.json.gz`]))) for (const k of de) if (!pub[`mercado/us/${fecha(k)}.json.gz`]) cola.unshift([`mercado/us/${fecha(k)}.json.gz`, '1', () => us([k])]); }
      const ev = this.lee('ev', {}); for (const k of Object.keys(ev).filter(k => k.startsWith('splits:'))) { const m = k.slice(7), v = `${ev[k]} ${ev['dividends:' + m]}`, r = `mercado/eventos-${m}.json.gz`; if (ev['dividends:' + m] && pub[r]?.v !== v) cola.push([r, v, () => Object.fromEntries(['splits', 'dividends'].map(q => [q, JSON.parse(this.q('SELECT datos FROM eventos WHERE k = ?', `${q}:${m}`)[0].datos)]))]); }
      const nv = this.lee('n3v', 0); if (nv && pub['mercado/mexico.json.gz']?.v !== nv) cola.unshift(['mercado/mexico.json.gz', nv, () => { const n = this.lee('n3'); return { px: n.px.eodhd || {}, macro: n.macro }; }]);
      const his = this.lee('historial', []), inf = this.q('SELECT id, datos FROM informes ORDER BY id DESC LIMIT 30'), iv = `${inf[0]?.id} ${inf.length} ${his.at(-1)?.t || 0}`; if ((inf.length || his.length) && pub['informes.json.gz']?.v !== iv) cola.unshift(['informes.json.gz', iv, () => ({ informes: inf.map(x => JSON.parse(x.datos)).reverse(), avisos: his })]);
      for (const [r, v, f] of cola.slice(0, 6)) { if (this.salidas > MAX_SALIDAS) break; const b = await comprime(f()); pub[r] = { v, sha: await this.repo.sube(r, b, pub[r]?.sha), h: await resumen256(b) }; this.pon('pub', pub); hechas++; }
      const E = this.lee('entrada', {}), C = resumen(this.uso(), this.cfg.tope), M = { v: 1, us: { ult: dias.filter(x => x.n && (pub[`mercado/us/${fecha(x.k)}.json.gz`] || pub[ruta(Math.floor(x.k / 100))])).map(x => fecha(x.k)).at(-1) || null, meses: Object.fromEntries(Object.keys(pub).filter(r => /us\/\d{4}-\d\d\.json/.test(r)).sort().map(r => [r.slice(11, 18), pub[r].h])), dias: Object.fromEntries(Object.keys(pub).filter(r => /us\/\d{4}-\d\d-\d\d/.test(r) && !pub[r.slice(0, 18) + '.json.gz']).sort().map(r => [r.slice(11, 21), pub[r].h])), cerrados: dias.filter(x => !x.n).map(x => fecha(x.k)), completa: lleno && !cola.slice(hechas).some(c => c[0].startsWith('mercado/us')) },
        eventos: Object.fromEntries(Object.keys(pub).filter(r => r.startsWith('mercado/eventos')).map(r => [r.slice(16, 23), pub[r].h])), eventosCompletos: Object.keys(ev).length >= 2 * Math.ceil(this.cfg.hist / 21), mexico: pub['mercado/mexico.json.gz']?.h || null, informes: pub['informes.json.gz']?.h || null,
        proveedores: Object.fromEntries(Object.entries(this.salud.prov).map(([k, x]) => [k, x.hasta > this.reloj() ? x.tipo : 'bien'])), consumo: { estado: C.estado, parte: Math.ceil(C.peor.parte * 10) / 10 }, rechazos: E.mal || {}, pausa: this.lee('pausa', false), sinEntregar: this.lee('fallos', []).filter(x => this.reloj() - x.t < 3 * DIA).length, bajas: Object.entries(this.lee('bajas', {})).filter(([id, e]) => this.q('SELECT datos FROM buzones WHERE id = ?', id).some(x => JSON.parse(x.datos).sus.endpoint === e)).map(([id]) => id), recibido: E.vistos || {}, llave: this.claves.vapid?.publica || null };
      const s = JSON.stringify(M), A = this.lee('manif', {}); if (s !== A.s || this.reloj() - A.t > 20 * 36e5) { const sha = await this.repo.sube('estado.json', await autentica(this.claves.buzon, 'servicio', 'estado.json', { ...M, hecho: this.reloj() }, this.reloj()), A.sha); this.pon('manif', { s, sha, t: this.reloj() }); }
      return cola.length > hechas ? this.reloj() + 61e3 : null; });
  }
  limpia() {
    const h = this.hoyUTC(); if (this.lee('limpio', '') === h) return; const t = this.reloj(), v = this.q('SELECT k FROM dias WHERE n > 0 ORDER BY k DESC LIMIT 1 OFFSET ?', this.cfg.hist + 20)[0];
    if (v) this.q('DELETE FROM dias WHERE k <= ?', v.k); this.q('DELETE FROM respuestas WHERE hasta < ?', t); this.q('DELETE FROM entregados WHERE cuando < ?', t - 120 * DIA); this.q('DELETE FROM bitacora WHERE cuando < ?', t - 60 * DIA); this.q('DELETE FROM avisos WHERE hasta < ?', t - 60 * DIA); this.q('DELETE FROM informes WHERE id < ?', shift(h, -400)); this.q('DELETE FROM uso WHERE dia < ?', shift(h, -400)); const pub = this.lee('pub', {}), n = Object.keys(pub).length; for (const r of Object.keys(pub)) if (/us\/\d{4}-\d\d-\d\d/.test(r) && pub[r.slice(0, 18) + '.json.gz'] && r.slice(11, 21) < shift(h, -60)) delete pub[r]; if (Object.keys(pub).length < n) this.pon('pub', pub); this.pon('limpio', h);
  }
  puerta() {
    this.salud = this.lee('salud', null) || saludNueva(); const guarda = async () => { this.pon('salud', this.salud); await this.db.sync?.(); };
    return puerta({ salud: this.salud, reloj: this.reloj, fetch: this.fetch, claves: this.claves, alGastar: guarda, cache: {
      lee: async k => { const m = k.match(/^massive\/v2\/aggs\/grouped\/.*\/(\d{4}-\d\d-\d\d)\?/); if (m) return this.q('SELECT 1 FROM dias WHERE k = ? AND n > 0', num(m[1])).length ? this.respuestaDia(m[1]) : null; /* un vacío guardado no cuenta: hay que volver a preguntar */ const f = this.q('SELECT hasta, datos FROM respuestas WHERE k = ?', k)[0]; return f && f.hasta > this.reloj() ? JSON.parse(f.datos) : null; },
      guarda: async (k, j, c) => { if (c.op === 'day' && c.prov === 'massive') return; const s = JSON.stringify(j); if (s.length < 3e5) this.q('INSERT OR REPLACE INTO respuestas VALUES (?, ?, ?)', k, this.reloj() + 2 * 36e5, s); } } }); // sobrevive a una muerte entre recibir y guardar
  }
  // Una vuelta completa. Devuelve cuándo conviene volver.
  async tarea() {
    const t = this.reloj();
    this.salidas = 0; const RES = { l: 6000, e: 120, sol: 1, gbs: 3 }; if (!this.puede(1, RES)) { const m = Date.parse(shift(this.hoyUTC(), 1) + 'T00:05:00Z'); if (this.lee('frenado', '') !== this.hoyUTC()) { this.pon('frenado', this.hoyUTC()); this.anota('consumo', 'tope diario propio'); } this.vuelca(); return m; }
    this.vuelca(RES); const P = this.puerta(), antes = JSON.stringify(this.salud), sigs = [], paso = async (n, f) => { try { const s = await f(); if (s) sigs.push(s); return s; } catch (e) { if (e?.muerte) throw e; this.anota(n, 'error: ' + (e.tipo || e.message)); } };
    await paso('entrada', () => this.pasoEntrada()); const pausa = this.lee('pausa', false); // en pausa solo revisa si ya se reanudó
    if (!pausa) { await paso('us', () => this.pasoUS(P)); await paso('n3', () => this.pasoN3(P)); await paso('eventos', () => this.pasoEventos(P)); let listos = []; await paso('informes', () => { listos = this.pasoInformes(); }); await paso('avisos', () => this.pasoAvisos(listos)); await paso('limpieza', () => this.limpia()); } await paso('repaso', () => this.pasoRepaso()); await paso('salida', () => this.pasoSalida());
    if (JSON.stringify(this.salud) !== antes) this.pon('salud', this.salud);
    this.vuelca({ l: -RES.l, e: -RES.e, gbs: Math.max(1, (this.reloj() - t) / 1000) * 0.128 - RES.gbs });
    const n = this.reloj(); return Math.max(n + 1000, Math.min(n + 30 * MIN, proximo(n, this.prefs().reportes), pausa ? Infinity : P.despierta(), ...sigs));
  }
}
