// Movimientos por confirmar. Único punto que conoce el formato de la bandeja: cuando Infraestructura entregue el definitivo, solo cambia este archivo.
// Un pendiente nunca toca saldos hasta que tú lo confirmas.
import * as C from './core.js';
import * as Inbox from './inbox.js';
export function pendientes(s) {
  return Inbox.pendingReview(s).map(r => { let x = r.pre ? { ...r.pre } : null; if (!x) { const q = Inbox.interpret(s, r.text || '', r.date); x = q.tx || q.guess || null; } const amt = x?.amt > 0 ? C.r2(x.amt) : null;
    return { id: r.id, raw: r, kind: x?.kind || 'gasto', amt, title: r.pre ? r.pre.merch || r.pre.desc || r.text : r.text, date: r.date, why: r.why || '', tx: x, listo: !!x && !C.validateTx(s, x).length }; });
}
export function resumen(l) { const g = l.filter(p => p.kind === 'gasto' && p.amt), total = C.r2(g.reduce((a, p) => a + p.amt, 0)); return { n: l.length, total, otros: l.length - g.length }; }
export const cierra = (s, id) => Inbox.dismissReview(s, id);
export const reabre = (s, id) => Inbox.restoreReview(s, id);
