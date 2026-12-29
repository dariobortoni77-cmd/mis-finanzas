// Une en una sola lista lo que espera tu confirmación: capturas (captura.js) y lo que dejó una importación o el atajo anterior.
// El formato y los parecidos son de captura.js y parecidos.js; aquí no se decide nada. Un pendiente no toca saldos hasta que lo confirmas.
import * as C from './core.js';
import * as Inbox from './inbox.js';
import * as Cap from './captura.js';
const FALTA = { monto: 'el monto', cuenta: 'la cuenta', categoria: 'la categoría' };
export function pendientes(s) {
  s.review ||= [];
  const caps = Cap.pendientes(s).map(p => ({ id: p.id, cap: true, kind: p.tx.kind, amt: p.tx.amt > 0 ? p.tx.amt : null, orig: p.orig != null ? { cur: p.cur, amt: Math.abs(p.orig) } : null, title: p.tx.merch || p.tx.desc || Cap.ORIGEN[p.origen], date: p.tx.date, at: p.at, tx: p.tx, listo: p.listo, falta: p.falta, parecido: p.parecido, why: [Cap.ORIGEN[p.origen] + (p.falta.length ? `. Falta ${p.falta.map(k => FALTA[k]).join(' y ')}.` : '.'), ...p.notas, p.parecido?.texto].filter(Boolean).join(' ') }));
  const otros = Inbox.pendingReview(s).filter(r => !r.cap).map(r => { let x = r.pre ? { ...r.pre } : null; if (!x) { const q = Inbox.interpret(s, r.text || '', r.date); x = q.tx || q.guess || null; } const amt = x?.amt > 0 ? C.r2(x.amt) : null; return { id: r.id, cap: false, pre: r.pre || null, kind: x?.kind || 'gasto', amt, orig: null, title: r.pre?.merch || r.pre?.desc || r.text, date: r.date, at: r.at, why: r.why || '', tx: x, listo: !!x && !C.validateTx(s, x).length, falta: [] }; });
  return [...caps, ...otros].sort((a, b) => (b.at || 0) - (a.at || 0));
}
// Solo suma gastos con monto en pesos; lo demás se cuenta pero no se suma
export function resumen(l) { const g = l.filter(p => p.kind === 'gasto' && p.amt); return { n: l.length, total: C.r2(g.reduce((a, p) => a + p.amt, 0)), sinSumar: l.length - g.length }; }
// cambios: lo que corregiste. Devuelve { errs } o { errs: [], tx, deshacer }
export function confirma(s, p, cambios = {}) {
  if (p.cap) { const r = Cap.confirma(s, p.id, cambios); return r.errs.length ? r : { ...r, tx: s.tx.find(t => t.id === p.id) }; }
  const id = p.tx?.id || 'ok-' + p.id, x = { ...(p.tx || {}), ...cambios, id, rev: p.id, src: p.tx?.src || 'atajo' }, errs = C.validateTx(s, x); if (errs.length) return { errs };
  const ya = s.tx.find(t => t.id === id); let tx; if (ya) { C.updateTx(s, id, x); tx = C.restoreTx(s, id); } else tx = C.addTx(s, x);
  Inbox.dismissReview(s, p.id); return { errs: [], id, tx, deshacer() { C.deleteTx(s, id); Inbox.restoreReview(s, p.id); } };
}
export function descarta(s, p) { if (p.cap) return Cap.descarta(s, p.id); Inbox.dismissReview(s, p.id); return () => Inbox.restoreReview(s, p.id); }
