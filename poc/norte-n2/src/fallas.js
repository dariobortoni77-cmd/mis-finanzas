// Base de fallas: el mismo servicio con una falla distinta cada noche. Vive en su propio Worker, con su propia base y su propia fuente.
import { DurableObject } from 'cloudflare:workers';
import { Base as B, programa, huella, DIA, MIN } from './base.js'; import { HIST } from './mercado.js';
export { Fuente } from './base.js';
export class Base extends B {
  constructor(ctx, env) { super(ctx, env); ctx.blockConcurrencyWhile(async () => { this.s.sql.exec('CREATE TABLE IF NOT EXISTS provocadas(k INTEGER PRIMARY KEY, cuando INTEGER, que TEXT)'); }); }
  provoca(k, que) { if (this.q('SELECT 1 FROM provocadas WHERE k = ?', k).length) return false; this.q('INSERT INTO provocadas VALUES (?, ?, ?)', k, this.ahora(), que); return true; }
  async muere(que) { await this.s.sync(); this.ctx.abort('provocada: ' + que); }
  pedido(d, n) {
    const u = super.pedido(d); if (d <= HIST || !n) return u;
    const f = q => `${u}&falla=${q}`;
    if (n === 1) for (const i of [1, 2]) if (this.provoca(100 + i, 'proveedor 500')) return f('500');
    if (n === 2) for (const [i, q] of ['cortado', 'danado', 'incompleto'].entries()) if (this.provoca(201 + i, 'archivo ' + q)) return f(q);
    if (n === 5) { this.provoca(501, 'proveedor caído 45 min'); if (this.ahora() < this.q('SELECT cuando FROM provocadas WHERE k = 501')[0].cuando + 45 * MIN) return f('500'); }
    if (n === 7) { this.provoca(702, 'día sin mercado'); return f('festivo'); }
    return u;
  }
  tope() { // noche 7: el resto de ese día el tope de escrituras queda casi agotado
    const T = super.tope(), t = this.ahora(), hoy = Math.floor(t / DIA); if (hoy !== Math.floor(this.cfg.D0 / DIA) + 7 || this.turno(t) < 7) return T;
    this.provoca(701, 'cuota casi agotada'); return { ...T, e: (this.q('SELECT e FROM uso WHERE dia = ?', hoy)[0]?.e ?? 0) + 5 };
  }
  async punto(donde, w) {
    if (w.n === 3) { // tres muertes: antes de guardar, a mitad de las métricas y justo después de publicar
      if (donde === 'descargado' && this.provoca(301, 'muerte antes de guardar el día')) await this.muere('301');
      if (donde === 'metricas' && w.parte === 1 && this.provoca(302, 'muerte a mitad de las métricas')) await this.muere('302');
      if (donde === 'fin' && w.paso === 'publicar' && this.provoca(303, 'muerte después de publicar')) await this.muere('303');
    }
    if (w.n === 4) {
      if (donde === 'inicio' && w.paso === 'analizar' && this.provoca(401, 'dos arranques simultáneos, archivo repetido y dos días dañados')) {
        const r = await Promise.all([this.despierta(), this.despierta()]), antes = this.q('SELECT count(*) c FROM dias')[0].c;
        await this.paso_descargar({ n: 4, p: this.plan(4), d: HIST + 4 }); this.anota(4, 'archivo repetido', this.q('SELECT count(*) c FROM dias')[0].c === antes ? 'ok' : 'DUPLICADO', { arranques: r });
        this.q('UPDATE dias SET datos = zeroblob(18000) WHERE k IN (?, ?)', HIST - 50, HIST - 120);
      }
      if (donde === 'fin' && w.paso === 'publicar' && this.provoca(402, 'paso de publicar repetido')) this.q("UPDATE noches SET etapa = 'publicar' WHERE n = 4");
    }
    if (w.n === 6 && donde === 'fin' && w.paso === 'publicar' && this.provoca(601, 'base dañada y restaurada')) await this.dana();
  }
  total() { let h = ''; for (const s of ['SELECT k, n, huella, datos FROM dias ORDER BY k', 'SELECT * FROM metricas ORDER BY k', 'SELECT * FROM publicaciones ORDER BY n']) for (const f of this.s.sql.exec(s).raw()) h = huella(new TextEncoder().encode(h + f.map(x => x instanceof ArrayBuffer ? huella(new Uint8Array(x)) : x).join('|'))); this.l += 12000; return h; }
  async marca() { return this.s.getCurrentBookmark(); }
  async regresa(b) { await this.s.onNextSessionRestoreBookmark(b); }
  async dana() {
    await this.s.sync(); const buena = this.total(), b = await this.marca(); await this.regresa(b); // si la restauración no está disponible, falla aquí y nada se daña
    this.q('UPDATE dias SET datos = zeroblob(100) WHERE k > ?', HIST - 20); this.q('DELETE FROM publicaciones WHERE n >= 4'); this.q('DELETE FROM metricas WHERE k >= 600000'); await this.s.sync();
    const mala = this.total(), T = this.env.TESTIGO.get(this.env.TESTIGO.idFromName('unico'));
    this.anota(6, 'restauración', 'base dañada', { buena, mala }); // estas filas desaparecerán al restaurar; el testigo conserva copia
    this.vuelca(Math.floor(this.ahora() / DIA), 0, 15); // 15: las filas del testigo
    await T.guarda({ cuando: this.ahora(), buena, mala, uso: this.q('SELECT * FROM uso'), provocadas: this.q('SELECT * FROM provocadas') });
    await this.muere('601');
  }
  async retoma(nota) { // la llama el testigo cuando la base ya volvió
    const h = this.total(), ok = h === nota.buena;
    this.s.transactionSync(() => { // el consumo no retrocede aunque la base sí: se conserva el mayor
      for (const u of nota.uso) this.q('INSERT INTO uso VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (dia) DO UPDATE SET l = max(l, ?2), e = max(e, ?3), sol = max(sol, ?4), gbs = max(gbs, ?5)', u.dia, u.l, u.e, u.sol, u.gbs);
      for (const x of nota.provocadas) this.q('INSERT OR IGNORE INTO provocadas VALUES (?, ?, ?)', x.k, x.cuando, x.que);
      this.anota(6, 'restauración', ok ? 'ok' : 'error', { h, buena: nota.buena, mala: nota.mala });
      this.vuelca(Math.floor(this.ahora() / DIA), 0, 5);
    });
    if (this.pendiente(this.ahora())) await this.pon(this.ahora() + 1000); else await this.quita(); return ok;
  }
}
export class Testigo extends DurableObject { // guarda fuera de la base lo que una restauración borraría y la despierta después
  ahora() { return Date.now(); }
  async pon(t) { await this.ctx.storage.setAlarm(t); }
  async guarda(nota) { await this.ctx.storage.put('nota', { ...nota, veces: 0 }); await this.pon(this.ahora() + 30000); await this.ctx.storage.sync(); }
  async alarm() { return this.alarma(); }
  async alarma() {
    const nota = await this.ctx.storage.get('nota'); if (!nota || nota.listo || nota.veces >= 10 || this.ahora() >= JSON.parse(this.env.CONFIG).CIERRE) return;
    await this.ctx.storage.put('nota', { ...nota, veces: nota.veces + 1 }); await this.pon(this.ahora() + 6e4);
    if (await this.env.BASE.get(this.env.BASE.idFromName('unica')).retoma(nota)) { await this.ctx.storage.put('nota', { ...nota, listo: true }); await this.ctx.storage.deleteAlarm(); }
  }
}
export default programa;
