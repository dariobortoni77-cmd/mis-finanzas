// Prueba temporal de avisos en un iPhone. NO está publicada. No comparte dirección, código en ejecución, datos ni permisos con Norte.
// Usa el mismo envío que usaría Norte (servicio/src/push.js), para probar lo real. Solo textos ficticios.
import { envia, revisaSuscripcion, llaveValida, de64u, llavesNuevas, CLARO } from '../../servicio/src/push.js';
export const MIN = 6e4, DIA = 864e5, VIDA = 3 * DIA, LARGA = 57 * DIA, MAX_ENVIOS = 80, MAX_BYTES = 4e4;
const PRUEBAS = /^[1-9]$/, RES = ['bien', 'tarde', 'no', 'doble', 'a', 'b', 'ambos', 'ninguno'], solo = (x, ks) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => ks.includes(k));

// db: { q(sql, ...valores) → filas, tx(fn) }
export class Prueba {
  constructor({ db, reloj, fetch, contacto = 'https://example.com' }) { Object.assign(this, { db, reloj, fetch, contacto }); db.q('CREATE TABLE IF NOT EXISTS estado(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID'); db.q('CREATE TABLE IF NOT EXISTS envios(id TEXT PRIMARY KEY, prueba TEXT, cuando INTEGER, vence INTEGER, cuerpo TEXT, tema TEXT, urgente INTEGER, estado TEXT, hecho INTEGER, res TEXT) WITHOUT ROWID'); }
  lee(k, si = null) { const f = this.db.q('SELECT v FROM estado WHERE k = ?', k)[0]; return f ? JSON.parse(f.v) : si; }
  pon(k, v) { this.db.q('INSERT OR REPLACE INTO estado VALUES (?, ?)', k, JSON.stringify(v)); }
  async llaves() { let l = this.lee('llaves'); if (!l) { l = await llavesNuevas(); l = this.lee('llaves') || (this.pon('llaves', l), l); } return l; }
  fin() { return this.lee('cerrada') ? 0 : this.lee('fin', null); }
  cierra() { this.db.tx(() => { this.db.q('DELETE FROM envios'); this.db.q('DELETE FROM estado'); this.pon('cerrada', true); }); }
  estado() { return { fin: this.fin(), alta: !!this.lee('sus'), baja: this.lee('baja'), respuestas: this.lee('respuestas', {}), envios: this.db.q('SELECT id, prueba, cuando, vence, estado, hecho, res FROM envios ORDER BY cuando') }; }
  // → [estado HTTP, respuesta]
  async atiende(que, x) {
    const t = this.reloj(); if (this.lee('cerrada')) return [410, { error: 'La prueba terminó.' }]; if (this.lee('fin', Infinity) <= t) { this.cierra(); return [410, { error: 'La prueba terminó.' }]; }
    if (que === 'estado') return [200, { ...this.estado(), llave: (await this.llaves()).publica }];
    if (que === 'alta') { if (!solo(x, ['sus']) || revisaSuscripcion(x.sus) || !(await llaveValida(x.sus))) return [400, { error: 'Suscripción no válida.' }]; if ((this.lee('altas', 0)) >= 10) return [429, { error: 'Demasiados intentos.' }]; this.db.tx(() => { this.pon('altas', this.lee('altas', 0) + 1); this.pon('sus', x.sus); this.pon('baja', null); if (!this.lee('fin')) this.pon('fin', t + VIDA); this.db.q("DELETE FROM envios WHERE estado = 'pendiente'"); }); return [200, {}]; }
    if (que === 'programa') { // sustituye lo pendiente de esa prueba: así se modifica y también se cancela (lista vacía)
      if (!solo(x, ['prueba', 'envios']) || !PRUEBAS.test(x.prueba) || !Array.isArray(x.envios) || x.envios.length > 10) return [400, { error: 'Formato no reconocido.' }]; if (!this.lee('sus')) return [409, { error: 'Primero activa los avisos.' }]; const tope = t + (x.prueba === '9' ? LARGA : 2 * DIA), ids = new Set();
      for (const e of x.envios) { let n = 0; try { n = de64u(e.cuerpo).length; } catch { /* no válido */ } if (!solo(e, ['id', 'cuando', 'vence', 'cuerpo', 'tema', 'urgente']) || !/^[a-z0-9-]{3,40}$/.test(e.id) || ids.has(e.id) || !/^[a-z0-9-]{3,40}$/.test(e.tema) || typeof e.urgente !== 'boolean' || n !== 86 + CLARO + 17 || !Number.isInteger(e.cuando) || !Number.isInteger(e.vence) || e.cuando < t - MIN || e.vence <= e.cuando || e.vence > tope) return [400, { error: 'Aviso no válido.' }]; ids.add(e.id); }
      if (this.db.q('SELECT count(*) c FROM envios')[0].c + x.envios.length > MAX_ENVIOS) return [429, { error: 'Se alcanzó el máximo de avisos de la prueba.' }];
      this.db.tx(() => { this.db.q("UPDATE envios SET estado = 'cancelado', hecho = ?, cuerpo = '' WHERE prueba = ? AND estado = 'pendiente'", t, x.prueba); for (const e of x.envios) this.db.q("INSERT OR IGNORE INTO envios VALUES (?, ?, ?, ?, ?, ?, ?, 'pendiente', NULL, NULL)", e.id, x.prueba, e.cuando, e.vence, e.cuerpo, e.tema, +e.urgente); if (x.prueba === '9' && x.envios.length) this.pon('fin', t + LARGA); }); return [200, {}]; }
    if (que === 'respuesta') { if (!solo(x, ['prueba', 'r', 'ios']) || !PRUEBAS.test(x.prueba) || !RES.includes(x.r) || !/^[\d.]{0,8}$/.test(x.ios || '')) return [400, { error: 'Formato no reconocido.' }]; this.pon('respuestas', { ...this.lee('respuestas', {}), [x.prueba]: { r: x.r, t, ios: x.ios || '' } }); return [200, {}]; }
    if (que === 'fin') { this.cierra(); return [200, {}]; } return [404, { error: 'No existe.' }];
  }
  proximo() { const m = this.db.q("SELECT min(cuando) m FROM envios WHERE estado = 'pendiente'")[0].m, f = this.fin(); return !f ? null : m ? Math.min(m, f) : f; }
  async entrega() { // → cuándo volver, o null si ya no hay nada
    const t = this.reloj(); if (this.lee('cerrada')) return null; if (this.lee('fin', Infinity) <= t) { this.cierra(); return null; } const sus = this.lee('sus'), llaves = await this.llaves(); let luego = null;
    for (const e of this.db.q("SELECT * FROM envios WHERE estado = 'pendiente' AND cuando <= ? ORDER BY cuando, id LIMIT 10", t)) {
      const pon = (estado, res) => this.db.q("UPDATE envios SET estado = ?, hecho = ?, res = ?, cuerpo = '' WHERE id = ?", estado, this.reloj(), res, e.id); if (e.vence <= t) { pon('vencido', null); continue; }
      this.db.q("UPDATE envios SET estado = 'enviando' WHERE id = ?", e.id); const r = await envia(sus, { id: e.tema, sellado: e.cuerpo, urgente: !!e.urgente }, { llaves, contacto: this.contacto, ahora: t, fetch: this.fetch, vida: Math.max(1, Math.floor((e.vence - t) / 1000)) });
      if (r.res === 'luego') { this.db.q("UPDATE envios SET estado = 'pendiente' WHERE id = ?", e.id); luego = t + Math.max(MIN / 2, r.espera || 0); } else { pon(r.res === 'ok' ? 'enviado' : 'rechazado', r.res + (r.s ? ' ' + r.s : '')); if (r.res === 'baja') this.pon('baja', t); }
    } const p = this.proximo(); return luego ? Math.min(luego, this.fin()) : p;
  }
}
