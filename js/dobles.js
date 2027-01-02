// Un mismo movimiento dos veces: importaste en un dispositivo mientras el otro aún no sincronizaba lo que ya había registrado.
// Cada renglón importado anota qué movimientos parecidos conocía (vio). Si al sincronizar aparece otro que no conocía, se pregunta. Nunca quita nada por su cuenta.
// También guarda con qué movimiento tuyo se emparejó cada renglón del banco (liga). Va aparte y no dentro del movimiento:
// así, al sincronizar, no pisa una corrección que hayas hecho en el otro dispositivo.
import * as C from './core.js';
const DIAS = 3, cents = v => Math.round(v * 100);
const palabras = t => { const l = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1), largas = l.filter(w => w.length > 3); return largas.length ? largas : l; };
// ¿Podrían ser el mismo comercio? 2 = están todas las palabras del más corto; 1 = solo alguna ("Farmacia"…); 0 = ninguna
export const parecido = (a, b) => { const p = palabras(a), q = palabras(b), [x, y] = p.length > q.length ? [q, p] : [p, q], n = x.filter(w => y.some(v => v.startsWith(w) || w.startsWith(v))).length; return !n ? 0 : n === x.length ? 2 : 1; };

// ---------- Ligas: renglón del banco ↔ movimiento tuyo ----------
export const hash = str => { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
export const hash2 = str => { let h = 0x811c9dc5; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h.toString(36); };
export const raizLiga = key => 'lig-' + hash(key) + hash2(key);
const cuentaDe = imp => String(imp || '').split('|')[0];
export function ligas(s) { const l = (s.review || []).filter(r => r.tx && !r.undone && r.id.startsWith('lig-')); if (!l.length) return l; const vivos = new Set(C.liveTx(s).map(t => t.id)); return l.filter(r => vivos.has(r.tx)); }
export function liga(s, key, tx, date, usa = new Set(ligas(s).map(r => r.id)), extra = {}) {
  const raiz = raizLiga(key); let n = 1; while (usa.has(raiz + '-' + n)) n++;
  const at = C.now(), r = { id: raiz + '-' + n, tx, acc: cuentaDe(key), date, del: at, upd: at, ...extra }, i = (s.review ||= []).findIndex(x => x.id === r.id);
  if (i < 0) s.review.push(r); else s.review[i] = r; usa.add(r.id); return r.id;
}
export function desliga(s, id) { const r = (s.review || []).find(x => x.id === id); if (r && !r.undone) { r.undone = true; r.upd = C.now(); } }
export function religa(s, id) { const r = (s.review || []).find(x => x.id === id); if (r?.undone) { delete r.undone; r.upd = C.now(); } }

// ---------- Dobles ----------
const lugar = t => t.merch || t.desc, esPago = t => t.kind === 'transfer' && t.sub === 'pago_tarjeta', sirve = t => ['gasto', 'reembolso'].includes(t.kind) || esPago(t);
// Un pago de tarjeta es el mismo aunque digas que salió de otra cuenta; y puede venir en dos estados de cuenta
const cerca = (t, x) => t.kind === x.kind && cents(t.amt) === cents(x.amt) && Math.abs(C.diffDays(t.date, x.date)) <= DIAS && (esPago(x) ? esPago(t) && t.to === x.to && (t.src !== 'import' || cuentaDe(t.imp) !== cuentaDe(x.imp)) : t.acc === x.acc);
export const conocidos = (l, x) => (sirve(x) ? l.filter(t => t.id !== x.id && cerca(t, x)).map(t => t.id) : []);

// Uno contra uno: si compraste dos iguales y solo una está repetida, se pregunta por una
export function dobles(s) {
  const l = C.liveTx(s), imp = l.filter(t => t.vio && t.src === 'import' && sirve(t));
  if (!imp.length) return [];
  const por = new Map(l.map(t => [t.id, t])), con = new Map(), pares = [];
  for (const r of ligas(s)) con.set(r.tx, [...(con.get(r.tx) || []), r.acc]);
  for (const t of imp) for (const id of conocidos(l, t)) {
    const c = por.get(id), pago = esPago(t);
    if (t.vio.includes(id) || con.get(id)?.includes(cuentaDe(t.imp)) || c.vio?.includes(t.id)) continue; // ya lo conocía, o ya es de otro renglón
    // Dos archivos del mismo mes, uno en cada dispositivo (CSV y PDF, o con la fecha corrida). Del mismo archivo son dos compras de verdad
    const banco = c.src === 'import' && !pago; if (banco && (!t.lote || !c.lote || c.lote.some(q => t.lote.includes(q)))) continue;
    const igual = pago ? 2 : parecido(lugar(c), t.desc);
    if (!igual && (c.merch || (banco && t.date !== c.date))) continue; // se sabe el comercio y es otro
    pares.push({ t, c, igual, d: Math.abs(C.diffDays(t.date, c.date)) });
  }
  const ya = new Set();
  return pares.sort((a, b) => b.igual - a.igual || a.d - b.d || !!b.c.hist - !!a.c.hist || (a.t.id < b.t.id ? -1 : 1))
    .filter(({ t, c }) => (ya.has(t.id) || ya.has(c.id) ? false : (ya.add(t.id), ya.add(c.id), true)))
    .map(({ t, c }) => ({ id: t.id, con: c.id, amt: t.amt, acc: esPago(t) ? t.to : t.acc, pago: esPago(t), archivos: c.src === 'import' && !esPago(t), banco: { date: t.date, desc: t.desc }, tuyo: { date: c.date, desc: lugar(c) || c.cat || (esPago(c) ? 'Pago de tarjeta' : '') } }));
}
// Un ajuste provisional que ya conocía al que se quita, conocía al que se queda: es el mismo movimiento
export function hereda(s, de, a) { const l = s.tx.filter(p => p.conoce?.includes(de) && !p.conoce.includes(a)); for (const p of l) C.updateTx(s, p.id, { conoce: [...p.conoce, a] }); return () => { for (const p of l) C.updateTx(s, p.id, { conoce: p.conoce.filter(x => x !== a) }); }; }
// Se queda el tuyo, con tus detalles, ligado al renglón del banco para que no vuelva a importarse. Se puede deshacer
export function esElMismo(s, p) {
  const t = s.tx.find(x => x.id === p.id), c = s.tx.find(x => x.id === p.con);
  if (!t || !c || t.del || c.del) return null;
  const id = liga(s, t.imp, c.id, t.date), vuelve = hereda(s, t.id, c.id); C.deleteTx(s, t.id);
  return () => { desliga(s, id); vuelve(); C.restoreTx(s, t.id); };
}
export function sonDos(s, p) {
  const t = s.tx.find(x => x.id === p.id);
  if (!t) return null;
  const antes = t.vio;
  C.updateTx(s, t.id, { vio: [...antes, p.con] });
  return () => C.updateTx(s, t.id, { vio: antes });
}
