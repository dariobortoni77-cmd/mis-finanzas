// Une en una sola lista lo que espera tu confirmación: capturas (captura.js) y lo que dejó una importación o el atajo anterior.
// El formato y los parecidos son de captura.js y parecidos.js; aquí no se decide nada. Un pendiente no toca saldos hasta que lo confirmas.
import * as C from './core.js';
import * as Inbox from './inbox.js';
import * as Cap from './captura.js';
import * as G from './registro.js';
const FALTA = { monto: 'el monto', cuenta: 'la cuenta', categoria: 'la categoría' };
export function pendientes(s) {
  s.review ||= [];
  const caps = Cap.pendientes(s).map(p => ({ id: p.id, cap: true, kind: p.tx.kind, amt: p.tx.amt > 0 ? p.tx.amt : null, orig: p.orig != null ? { cur: p.cur, amt: Math.abs(p.orig) } : null, title: p.tx.merch || p.tx.desc || Cap.ORIGEN[p.origen], date: p.tx.date, at: p.at, tx: p.tx, listo: p.listo, falta: p.falta, parecido: p.parecido, estado: p.estado, sug: p.sug, tarjeta: p.tarjeta, origen: Cap.ORIGEN[p.origen], why: [p.falta.length ? `Falta ${p.falta.map(k => FALTA[k]).join(' y ')}.` : '', ...p.notas, p.parecido?.texto].filter(Boolean).join(' ') }));
  const otros = Inbox.pendingReview(s).filter(r => !r.cap).map(r => { let x = r.pre ? { ...r.pre } : null; if (!x) { const q = Inbox.interpret(s, r.text || '', r.date); x = q.tx || q.guess || null; } const amt = x?.amt > 0 ? C.r2(x.amt) : null; return { id: r.id, cap: false, pre: r.pre || null, kind: x?.kind || 'gasto', amt, orig: null, origen: r.pre ? 'Tu estado de cuenta' : 'Una frase tuya', title: r.pre?.merch || r.pre?.desc || r.text, date: r.date, at: r.at, why: r.why || '', tx: x, listo: !!x && !C.validateTx(s, x).length, falta: [] }; });
  return [...caps, ...otros].sort((a, b) => (b.at || 0) - (a.at || 0));
}
// Claro: no falta nada, no se parece a otro y no hay duda de que pasó. Lo que dejó una importación o una frase llegó aquí por dudoso: siempre se revisa
export const claro = p => !!(p.cap && p.listo); const dudoso = p => !!p.parecido || (p.estado || 'ok') !== 'ok';
// Solo suma gastos con monto en pesos. Un posible duplicado o una compra rechazada se cuenta, pero no se suma
export function resumen(l) { const g = l.filter(p => p.kind === 'gasto' && p.amt && !dudoso(p)); return { n: l.length, total: C.r2(g.reduce((a, p) => a + p.amt, 0)), sinSumar: l.length - g.length }; }
// Qué pasaría con tu disponible si los confirmas. Se calcula en una copia y con la misma cuenta de Inicio: un cargo que ya estaba apartado como fijo no se resta otra vez.
// Si falta la cuenta, se supone que sale de tu dinero diario: por eso lo que está por revisar es "hasta"
export function efecto(s, l) {
  const copia = JSON.parse(JSON.stringify(s)), hoy = q => C.available(q).now, antes = hoy(s), diaria = s.accounts.find(a => !a.archived && a.block === 'cotidiano' && a.type !== 'credito' && a.liq !== 'congelada')?.id, pon = q => { let n = 0; for (const p of q) { const x = { ...(p.tx || {}), id: undefined, kind: p.kind, amt: p.amt, date: p.date }; delete x.id; x.acc ||= diaria; if (['gasto', 'reembolso'].includes(x.kind)) x.cat ||= 'Otros gastos'; if (!(p.amt > 0) || C.validateTx(copia, x).length) continue; C.addTx(copia, x); n++; } return n; };
  const bien = l.filter(claro), resto = l.filter(p => !claro(p)), sirve = resto.filter(p => !dudoso(p)); pon(bien); const claros = hoy(copia), n = pon(sirve), todos = hoy(copia);
  return { antes, claros, todos, cambioClaros: C.r2(claros - antes), cambioResto: C.r2(todos - claros), duplicados: resto.filter(p => p.parecido).length, sinCalcular: sirve.length - n };
}
// Dividir sin pasar por un registro a medias: o quedan todas las partes, o ninguna. Una compra dividida no enseña una categoría para ese comercio
export function divide(s, p, partes) {
  const l = (partes || []).filter(q => q.amt); if (p.kind !== 'gasto' || !(p.amt > 0) || !p.tx?.acc) return { errs: ['Completa primero el monto y la cuenta.'] }; const mal = G.partesMal(p.amt, l); if (mal) return { errs: [mal] };
  const r = p.cap ? Cap.confirma(s, p.id, { cat: l[0].cat }, { aprende: false }) : confirma(s, p, { cat: l[0].cat }); if (r.errs.length) return r; const q = G.divide(s, r.id, l); if (q.errs) { r.deshacer(); return q; }
  return { errs: [], id: r.id, ids: q.ids, tx: s.tx.find(t => t.id === r.id), deshacer() { q.deshace(); r.deshacer(); } };
}
// cambios: lo que corregiste. Devuelve { errs } o { errs: [], tx, deshacer }
export function confirma(s, p, cambios = {}) {
  if (p.cap) { const r = Cap.confirma(s, p.id, cambios); return r.errs.length ? r : { ...r, tx: s.tx.find(t => t.id === p.id) }; }
  const id = p.tx?.id || 'ok-' + p.id, x = { ...(p.tx || {}), ...cambios, id, rev: p.id, src: p.tx?.src || 'atajo' }, errs = C.validateTx(s, x); if (errs.length) return { errs };
  const ya = s.tx.find(t => t.id === id); let tx; if (ya) { C.updateTx(s, id, x); tx = C.restoreTx(s, id); } else tx = C.addTx(s, x);
  Inbox.dismissReview(s, p.id); return { errs: [], id, tx, deshacer() { C.deleteTx(s, id); Inbox.restoreReview(s, p.id); } };
}
export function descarta(s, p) { if (p.cap) return Cap.descarta(s, p.id); Inbox.dismissReview(s, p.id); return () => Inbox.restoreReview(s, p.id); }
