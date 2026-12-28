// Coordina avisos, reportes, recordatorios y datos públicos con la bóveda abierta. No calcula finanzas ni dibuja pantallas:
// une lo que ya hacen core.js, dinero.js (Mi dinero), consultas.js (N3) y servicio/dispositivo. Todo lo externo entra por el constructor.
// Cada parte falla sola: un error en una no detiene a las demás, y se reintenta con descansos crecientes.
import * as C from '../core.js'; import { myMoney } from '../dinero.js';
import { emptyStore, run } from '../mercado/consultas.js'; import { shift } from '../mercado/instrumentos.js'; import { ROUTES } from '../mercado/proveedores.js'; import { adjust } from '../mercado/rendimiento.js';
import { Deposito, REMOTOS } from '../../servicio/dispositivo/deposito.js'; import { junta, recibe } from '../../servicio/dispositivo/centro.js'; import { componer, sinServicio } from '../../servicio/dispositivo/informe.js';
import { pagos, delDia, paraReporte } from '../../servicio/dispositivo/personal.js'; import { actualiza, planea } from '../../servicio/dispositivo/sobres.js'; import { completa, revisa } from '../../servicio/src/preferencias.js'; import { pendientes, local } from '../../servicio/src/turnos.js';
import { vacio, telefonos, sella } from './estado.js'; import { deMejoras, deRadar } from './prioridad.js'; import { diagnostico, nivel, ruedasDe } from './diagnostico.js'; import { posiciones, instrumentos } from './inversiones.js';
const MIN = 6e4, H = 36e5, ESPERAS = [1, 5, 15, 60], enc = x => new TextEncoder().encode(JSON.stringify(x)), idNuevo = () => [...crypto.getRandomValues(new Uint8Array(10))].map(n => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31]).join('');
const ult = o => Object.keys(o || {}).sort().at(-1) || null;

export class Norte {
  // S(): datos de la app, o null si está bloqueada · guarda(): los guarda y sincroniza · caja: { lee(), pon(x) } cifrada, solo de este dispositivo
  // almacen: datos públicos · sync(): { activo, last, err } · avisos: { permiso(), renueva({ llave, manda, forzar }), olvida() } · cambio(): hay algo nuevo que pintar
  constructor(x) { Object.assign(this, { reloj: Date.now, enLinea: () => true, sync: () => ({ activo: false }), pideSync: () => {}, cambio: () => {}, avisos: { permiso: () => 'default' }, radar: () => [], ruta: 'https://norte.example/' }, x); this.gen = 0; this.limpia(); }
  limpia() { this.K = null; this.D = null; this.Dk = ''; this.E = null; this.inf = null; this.esp = {}; this.editado = false; this.anulados = null; this.abierto = 0; }
  n() { const s = this.S(); return s ? (s.norte ||= vacio()) : null; }
  hoy() { return local(this.reloj()).fecha; }
  prefs() { return completa(this.n()?.prefs.x); }
  async abre() { this.limpia(); const g = ++this.gen; const k = (await this.caja.lee().catch(() => null)) || {}; if (g !== this.gen || !this.S()) return; this.K = { id: k.id || idNuevo(), st: k.st || emptyStore(), visto: k.visto || {}, despedida: k.despedida || null, callar: k.callar || {} }; this.abierto = this.reloj(); if (!k.id) await this.ponCaja(); return this.pulso({ forzar: true }); }
  cierra() { this.gen++; this.limpia(); clearTimeout(this.tm); }
  ponCaja() { return this.K ? this.caja.pon(this.K) : null; }
  // Conexión con el repositorio intermediario. Vive cifrada en tus datos; el resto de tus dispositivos la recibe al sincronizar.
  deposito() { const c = this.n()?.con.x; if (!c) { this.D = null; this.Dk = ''; return null; } const k = JSON.stringify(c); if (this.Dk !== k) { this.D = this.nuevo(c); this.Dk = k; this.E = this.inf = null; } return this.D; }
  nuevo(c) { return new Deposito({ fetch: this.fetch, repo: c.repo, token: c.token, secreto: c.secreto, guarda: this.almacen, reloj: this.reloj, simbolos: () => (this.S() ? C.holdings(this.S()) && [...new Set(Object.values(C.holdings(this.S())).map(h => h.ticker))] : []) }); }
  async conecta(c) {
    c = { repo: String(c.repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/+$/g, ''), token: String(c.token || '').replace(/\s/g, ''), secreto: String(c.secreto || '').trim() }; if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo) || !c.token || c.secreto.length < 40) throw new Error('Completa repositorio, permiso y secreto.');
    if (this.datos?.() && c.repo.toLowerCase() === this.datos().toLowerCase()) throw new Error('Usa un repositorio distinto al de tus finanzas.');
    const r = await this.fetch('https://api.github.com/repos/' + c.repo, { headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + c.token } }); if (r.status !== 200) throw new Error('No se pudo abrir ese repositorio. Revisa el nombre y el permiso.'); if (!(await r.json()).private) throw new Error('El repositorio debe ser privado.');
    try { await this.nuevo(c).estado(true); } catch (e) { if (e.tipo === 'alterado') throw new Error('El secreto no coincide con el del servicio.'); throw new Error('El servicio aún no publica datos ahí. Intenta más tarde.'); }
    this.n().con = sella(this.n().con, c, this.reloj()); this.guarda(); return this.pulso({ forzar: true });
  }

  // ---------- Ciclo ----------
  async paso(nombre, f, forzar) { const x = (this.esp[nombre] ||= { fallas: 0, hasta: 0 }), g = this.gen; if (!forzar && x.hasta > this.reloj()) return false; try { await f(); if (g === this.gen) Object.assign(x, { fallas: 0, hasta: 0, err: null, bien: this.reloj() }); return true; } catch (e) { if (g === this.gen && this.S()) { x.fallas++; x.err = e.tipo || e.message; x.hasta = this.reloj() + (e.espera || ESPERAS[Math.min(x.fallas, 4) - 1] * MIN); } return false; } }
  // Se llama al abrir, al volver la conexión, después de sincronizar, al cambiar algo y cada pocos minutos. Dos a la vez se juntan en una.
  pulso(o = {}) { if (this.vuelta) { this.otra = { forzar: o.forzar || this.otra?.forzar }; return this.vuelta; } this.vuelta = this.#ciclo(o).finally(() => { this.vuelta = null; const x = this.otra; this.otra = null; if (x && this.S()) return this.pulso(x); }); return this.vuelta; }
  async #ciclo({ forzar }) {
    const g = this.gen, sigue = () => g === this.gen && this.K && this.S()?.setupDone; if (!this.K) return; const red = this.enLinea();
    if (this.K.despedida && red) await this.paso('despedida', () => this.despide(), forzar); if (!sigue()) return; // también después de «Borrar todo»
    await this.anula().catch(() => {}); if (!sigue()) return;
    const D = this.deposito(); if (D) {
      await this.paso('servicio', async () => { const E = await D.estado(forzar); if (g !== this.gen) return; this.E = E; if (D.falla > this.reloj()) throw new Error('sin conexión'); }, forzar || !this.E); if (!sigue()) return; if (red) {
        // Primero los pagos: es lo que no puede quedar atrasado
        await this.paso('telefono', () => this.renueva(), forzar); if (!sigue()) return; await this.paso('recordatorios', () => this.recuerda(), forzar || this.editado); if (!sigue()) return; await this.paso('preferencias', () => this.mandaPrefs(), forzar); if (!sigue()) return; }
      await this.paso('informes', async () => { const i = await D.informes(); if (g === this.gen) this.inf = i; }, forzar); if (!sigue()) return;
      await this.paso('datos', () => this.trae(D), forzar); if (!sigue()) return;
    } this.revisaCentro(); this.cambio();
  }
  // Al guardar algo en la app. Espera un momento por si sigues escribiendo; al salir de la app se envía de inmediato.
  edita(deAqui = true) { if (deAqui) this.editado = true; clearTimeout(this.tm); if (this.K) this.tm = setTimeout(() => this.pulso(), 1500); }
  sale() { if (this.editado && this.K) { clearTimeout(this.tm); return this.pulso({ forzar: true }); } }
  async trae(D) {
    const st = this.K.st, s = this.S(), g = this.gen, r = await run(st, { instruments: this.emisoras(s).flatMap(e => e.ins), macro: ['fix', 'cetes28', 'inflacion'], history: 40 }, this.reloj(), { transport: D.transport, providers: REMOTOS, routes: { ...ROUTES, facts: [] } });
    // Splits y dividendos aparte: si aún no están listos, no detienen los precios
    const ev = g === this.gen ? await run(st, { instruments: this.emisoras(s).flatMap(e => e.ins), events: true, since: shift(this.hoy(), -400) }, this.reloj(), { transport: D.transport, providers: REMOTOS, routes: { events: ROUTES.events } }) : { calls: 0 };
    if (g !== this.gen) return; if (r.calls || ev.calls) await this.ponCaja(); if (r.failed.length && !ult(st.macro.fix)) throw new Error('preparando');
  }
  // En qué mercado se busca cada inversión lo decide inversiones.js
  emisoras(s) { return posiciones(s).map(h => ({ nombre: h.ticker, ins: instrumentos(s, h) })); }
  // Cambio del último cierre confirmado contra el anterior, ajustado por divisiones. Solo si es del mismo día que el reporte.
  posiciones(fecha) { const st = this.K.st, s = this.S(); return this.emisoras(s).flatMap(({ nombre, ins }) => { for (const i of ins) for (const p of ROUTES[i.market]) { const px = st.px[p]?.[i.key], l = px && adjust(px, st.events[i.key]?.splits).filter(x => x.date <= fecha).slice(-2); if (l?.length === 2 && l[1].date === fecha && ruedasDe(i.market, l[0].date, fecha) <= 1) return [{ nombre, cambio: l[1].value / l[0].value - 1 }]; } return []; }); }

  // ---------- Recordatorios ----------
  // Pagos que siguen pendientes hoy, según la app. Si se pagó, cambió o se canceló, ya no aparece o aparece con su nueva fecha.
  pagos(dias) { return pagos(this.S(), this.hoy(), dias); }
  planeados() { const n = this.n(); return planea({ pagos: this.pagos(), prefs: this.prefs(), ahora: this.reloj(), discreto: !n.nombres?.x }).filter(s => s.id.startsWith('d-')).map(s => s.id); }
  // Con o sin conexión: deja anotado qué recordatorios ya enviados dejaron de aplicar, para que el propio iPhone corrija el que alcance a llegar
  async anula() { const m = this.n().tel[this.K.id]?.marca; if (!m?.ids) return; const hoy = 'd-' + this.hoy(), si = new Set(this.planeados()), l = m.ids.filter(i => i >= hoy && !si.has(i)); if (l.length) await this.almacen.pon('anulados', enc(l)); else if (this.anulados !== false) await this.almacen.borra('anulados'); this.anulados = l.length > 0; }
  async recuerda() {
    const D = this.D, n = this.n(), t = this.reloj(), tel = telefonos(n); if (!tel.length) { this.editado = false; return; } const y = this.sync(); // sin sincronizar, este dispositivo puede no saber de un pago registrado en otro: no reemplaza lo programado, salvo que tú hayas cambiado algo aquí
    if (y.activo && !(y.last >= this.abierto) && !this.editado) throw Object.assign(new Error('espera sincronización'), { espera: 1 });
    const editado = this.editado, l = this.pagos(); this.editado = false; try { for (const q of tel) {
      const ruta = `buzon/${q.id}.json`, rec = this.E?.recibido?.[ruta] || 0, m = q.marca, ajeno = m && rec > m.sello, perdido = m && rec < m.sello && this.E?.hecho > m.sello + 35 * MIN && t - m.sello > 35 * MIN, mal = m && this.E?.rechazos?.[q.id] && this.E.hecho > m.sello; // otro lo cambió, o el servicio no lo tiene: se envía de nuevo
      const nuevo = this.planeados();
      const r = await actualiza({ deposito: D, id: q.id, sus: q.sus, ruta: this.ruta, marca: !m || ajeno || perdido || mal ? {} : m, pagos: l, prefs: this.prefs(), ahora: t, discreto: !n.nombres?.x });
      if (r.cambio && this.n()?.tel[q.id]?.sus?.endpoint === q.sus.endpoint) { this.n().tel[q.id].marca = { ...r.marca, v: Math.max(r.marca.sello, (q.marca?.v || q.marca?.sello || 0) + 1), ids: nuevo }; this.guarda(); } if (q.id === this.K?.id) { await this.almacen.borra('anulados'); this.anulados = false; }
    } } catch (e) { this.editado ||= editado; throw e; }
  }
  async mandaPrefs() { const p = this.n().prefs; if (!p.x) return; const rec = this.E?.recibido?.['config.json'] || 0; if (p.env && !(this.E?.rechazos?.config && this.E.hecho > p.env) && !(rec > p.env)) return; p.env = await this.D.preferencias(completa(p.x)); this.guarda(); }
  ponPrefs(x) { const e = revisa(x); if (e) throw new Error(e); this.n().prefs = sella(this.n().prefs, x, this.reloj()); this.editado = true; this.guarda(); return this.pulso({ forzar: true }); }
  ponNombres(x) { this.n().nombres = sella(this.n().nombres, !!x, this.reloj()); this.editado = true; this.guarda(); return this.pulso({ forzar: true }); }

  // ---------- Este teléfono ----------
  async activa(nombre = 'iPhone') { if (!this.E?.llave) return { ok: false, why: 'El servicio aún no está listo para enviar avisos.' }; const r = await this.avisos.activa({ llave: this.E.llave, manda: async sus => this.alta(sus, nombre) }); if (r.ok) { this.editado = true; await this.pulso({ forzar: true }); } return r; }
  alta(sus, nombre) { const n = this.n(), a = n.tel[this.K.id]; if (a?.sus && a.sus.endpoint === sus.endpoint && a.sus.keys.p256dh === sus.keys.p256dh) return; n.tel[this.K.id] = { nombre: nombre || a?.nombre || 'iPhone', sus, upd: this.reloj() }; this.guarda(); }
  // iOS puede retirar la suscripción sin avisar. Al abrir se comprueba y, si hay permiso, se renueva sola
  async renueva() { const a = this.n().tel[this.K.id]; if (!a?.sus || this.avisos.permiso() !== 'granted' || !this.E?.llave) return; if (this.E.bajas?.includes(this.K.id) && this.E.hecho > a.upd) await this.avisos.olvida(); const r = await this.avisos.renueva({ llave: this.E.llave, manda: async s => this.alta(s) }); if (!r.ok) throw new Error('sin suscripción'); }
  async quita(id = this.K.id) { this.n().tel[id] = { nombre: this.n().tel[id]?.nombre, sus: null, upd: this.reloj() }; this.guarda(); if (id === this.K.id) await this.avisos.olvida?.().catch(() => {}); this.K.despedida = { t: this.reloj(), con: this.n().con.x, ids: [...new Set([...(this.K.despedida?.ids || []), id])] }; await this.ponCaja(); return this.pulso({ forzar: true }); }
  // Antes de borrar tus datos: los recordatorios ya programados también deben desaparecer. Si no hay conexión, queda pendiente hasta lograrlo
  async olvida({ todos = true } = {}) { const n = this.S()?.norte; if (!this.K || !n?.con.x) return; const ids = telefonos(n).map(t => t.id).filter(id => todos || id === this.K.id); if (!ids.length) return; await this.avisos.olvida?.().catch(() => {}); this.K.despedida = { t: this.reloj(), con: n.con.x, ids }; await this.ponCaja(); if (this.enLinea()) await this.paso('despedida', () => this.despide(), true); }
  async despide() { const { con, ids, t = 0 } = this.K.despedida, D = this.nuevo(con); await D.estado().catch(() => {}); for (const id of ids) if (!telefonos(this.S()?.norte).some(x => x.id === id && x.upd > t)) await D.quita(id); if (!this.K) return; this.K.despedida = null; await this.ponCaja(); }
  reinicio() { const n = this.S()?.norte; for (const t of Object.values(n?.tel || {})) delete t.marca; this.editado = true; } // se restauró una copia: lo programado puede no corresponder

  // ---------- Centro y reportes ----------
  revisaCentro() {
    const s = this.S(), n = this.n(), t = this.reloj(), hoy = this.hoy(), pf = this.prefs();
    const items = [...junta({ pub: this.inf || undefined, pagos: this.pagos(14), atender: deMejoras(this.mejoras(), hoy), hoy }), ...deRadar(this.radar(), { t })];
    const c = recibe(n.centro, items, t, pf, ['pagos', 'atender']); if (JSON.stringify(c) !== JSON.stringify(n.centro)) { n.centro = c; this.guarda(); }
  }
  mejoras() { return myMoney(this.S(), { asOf: this.hoy() }).hoy; }
  // El turno más reciente. Si el servicio no lo trae a tiempo, se arma aquí solo con lo personal y sin precios
  turno() { return pendientes(this.reloj(), this.prefs().reportes).sort((a, b) => b.t - a.t)[0] || null; }
  reportes() { const l = [...(this.inf?.informes || [])], p = this.turno(); if (p && !l.some(i => i.id === p.id)) l.push(sinServicio(p.tipo, p.fecha)); return l.sort((a, b) => (a.id < b.id ? 1 : -1)); }
  reporte(id) {
    const hoy = this.hoy(), pub = id ? this.reportes().find(i => i.id === id) : this.reportes()[0] || sinServicio('nocturno', hoy); if (!pub) return null; const s = this.S(), per = paraReporte(s, pub.fecha === hoy ? hoy : pub.fecha, { mejoras: this.mejoras() }), k = this.K.visto;
    if (pub.mercado) per.posiciones = this.posiciones(pub.mercado.fecha); const viejo = pub.mercado && nivel('precio', ruedasDe('US', pub.mercado.fecha, pub.fecha) - 1) !== 'bien', r = componer(pub, per, k.id === pub.id ? k.antes : k.claves);
    if (viejo) r.pie = `Los precios son del ${pub.mercado.fecha.split('-').reverse().join('/')}: están atrasados.`; if (k.id !== pub.id && pub.fecha === hoy) { this.K.visto = { id: pub.id, antes: k.claves, claves: r.visto }; this.ponCaja(); } return r;
  }
  dia() { return delDia(this.S(), this.hoy()); }

  // ---------- Diagnóstico ----------
  diagnostico() {
    const n = this.n(), E = this.E, st = this.K?.st, p = this.turno(), tel = telefonos(n), mx = st && Object.entries(st.px.eodhd || {}).map(([, x]) => ult(x)).filter(Boolean).sort()[0];
    return diagnostico({ ahora: this.reloj(), enLinea: this.enLinea(), sync: this.sync(), con: !!n.con.x, E, alterado: this.D?.alterado, err: this.esp.servicio?.err, macro: st && { fix: ult(st.macro.fix), cetes28: ult(st.macro.cetes28), inflacion: ult(st.macro.inflacion) }, mx,
      reporte: !p ? (Object.values(this.prefs().reportes).some(r => r.activo) ? { fecha: this.inf?.informes[0]?.fecha || null, recibido: true } : null) : { fecha: p.fecha, recibido: !!this.inf?.informes.some(i => i.id === p.id) || this.reloj() - p.t < H }, avisos: { pausa: this.prefs().pausa, permiso: this.avisos.permiso(), aqui: tel.some(t => t.id === this.K?.id), anulados: this.anulados, atorado: this.esp.recordatorios?.fallas > 1 && this.esp.recordatorios.err !== 'espera sincronización' ? this.esp.recordatorios.err : null, telefonos: tel.map(t => ({ id: t.id, nombre: t.nombre, sello: t.marca?.sello, hasta: t.marca?.hasta, recibido: E?.recibido?.[`buzon/${t.id}.json`], rechazo: E?.hecho > (t.marca?.sello || 0) ? E?.rechazos?.[t.id] : null, baja: E?.bajas?.includes(t.id) && E.hecho > t.upd })) } });
  }
}
