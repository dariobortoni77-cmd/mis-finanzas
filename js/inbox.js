// Bandeja de entrada: frases que llegan desde el atajo de iPhone (Atajos).
// Cada archivo de la carpeta bandeja/ trae una frase, por ejemplo "gasté 350 en comida".
// Las que se entienden con seguridad se registran solas; las demás quedan "por revisar".
// Nunca se inventa un monto ni una cuenta.
import * as C from './core.js';
import { parse } from './parser.js';

export const INBOX_DIR = 'bandeja';

// "20261219-143005.txt" -> { date: '2026-12-19', at: <ms> }
export function stampFromName(name) {
  const m = String(name).match(/(\d{4})(\d\d)(\d\d)[-_ T]?(\d\d)?(\d\d)?(\d\d)?/);
  if (!m) return null;
  const [, y, mo, d, h = '12', mi = '00', se = '00'] = m;
  const dt = new Date(+y, +mo - 1, +d, +h, +mi, +se);
  if (isNaN(dt) || dt.getMonth() !== +mo - 1) return null;
  return { date: `${y}-${mo}-${d}`, at: dt.getTime() };
}
export const inboxId = name => 'in-' + String(name).replace(/\.[^.]+$/, '').replace(/[^\w-]/g, '').slice(0, 40);

// Convierte una frase en movimiento. Devuelve { tx } si está completo y es seguro, o { why } si hay que revisarlo.
export function interpret(s, text, base) {
  const p = parse(s, text, base);
  const x = Object.fromEntries(Object.entries(p).filter(([, v]) => v != null && v !== ''));
  const conf = x.confidence; delete x.confidence;
  if (!(x.amt > 0)) return { why: 'No encontré el monto.' };
  if ((x.kind === 'compra' || x.kind === 'venta') && x.qty > 0) x.price = C.r2(x.amt / x.qty);
  const errs = C.validateTx(s, x);
  if (errs.length) return { why: errs[0] };
  if (x.kind === 'gasto' && conf === 'baja') return { why: 'No supe la categoría.', guess: x };
  if (x.kind === 'transfer' && x.sub === 'retiro_rend' && x.amt > C.patrimony(s, x.date).withdrawable + 0.01) return { why: 'Es más que tus rendimientos disponibles: confirma si tocas capital.', guess: x };
  if (C.isDuplicate(s, x)) return { why: 'Parece repetido: ya hay uno igual ese día.', guess: x };
  return { tx: x };
}

// items: [{ name, text }]. Modifica el estado y devuelve lo que pasó.
export function ingest(s, items) {
  s.review ||= [];
  const added = [], review = [];
  for (const it of [...items].sort((a, b) => a.name.localeCompare(b.name))) {
    const id = inboxId(it.name);
    // Ya procesado aquí o en otro dispositivo: solo falta borrarlo de la bandeja
    if (s.tx.some(t => t.id === id) || s.review.some(r => r.id === id)) continue;
    const text = String(it.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text) continue;
    const st = stampFromName(it.name) || { date: C.todayStr(), at: Date.now() };
    const r = interpret(s, text, st.date);
    if (r.tx) added.push(C.addTx(s, { ...r.tx, id, desc: r.tx.desc || text, src: 'atajo' }));
    else { const item = { id, text, date: st.date, at: st.at, why: r.why, upd: C.now() }; s.review.push(item); review.push(item); }
  }
  return { added, review };
}

// Una captura confirmada en otro dispositivo ya tiene su movimiento, con el mismo id
export const pendingReview = s => (s.review || []).filter(r => !r.del && !(r.cap && s.tx.some(t => t.id === r.id && !t.del))).sort((a, b) => a.at - b.at);
export function dismissReview(s, id) { const r = (s.review || []).find(x => x.id === id); if (r) { r.del = C.now(); r.upd = r.del; } }
export function restoreReview(s, id) { const r = (s.review || []).find(x => x.id === id); if (r) { delete r.del; r.upd = C.now(); } }
