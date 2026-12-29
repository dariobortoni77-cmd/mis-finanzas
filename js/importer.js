// Importación de estados de cuenta (CSV) sin inventar ingresos ni duplicar.
// Reglas:
//  - Tarjeta de crédito: cargos = gastos; abonos = pago de tarjeta (desde la cuenta que elijas)
//    o reembolso si la descripción lo dice.
//  - Débito/efectivo: cargos = gastos, salvo pagos de tarjeta (transferencia) y traspasos
//    (quedan por revisar). Abonos: sueldo, intereses o "por revisar" (puede ser una transferencia tuya).
//  - Duplicados: misma huella exacta (mismo archivo dos veces) o mismo monto, cuenta y efecto
//    a ±3 días de algo ya registrado (por ejemplo, lo que capturaste a mano).
//  - Dos renglones idénticos en el mismo archivo son dos movimientos: se conservan los dos.
import * as C from './core.js';
import { parse } from './parser.js';

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const RE = {
  cardPay: /pago (de |a |con )?(tu |la )?(tarjeta|tdc|credito)|pago tdc|abono a tarjeta|pago recibido|gracias por tu pago|su pago/,
  refund: /reembolso|devoluc|bonificac|cashback|reverso|cancelac/,
  transfer: /spei|transf|traspaso|envio de dinero|enviaste|recibiste de|deposito a |retiro de /,
  salary: /nomina|sueldo|salario|pago de nomina/,
  interest: /rendimiento|interes(es)? (ganado|generado|pagado)|intereses/,
  atm: /cajero|atm|retiro en efectivo|retiro sin tarjeta/
};
// Firma de importación: cuenta + fecha + monto con signo + descripción
export const importKey = (acc, r) => [acc, r.date, C.r2(r.v), norm(r.desc).slice(0, 40)].join('|');
const hash = str => { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };

// Efecto con signo de un movimiento sobre una cuenta (negativo = sale dinero / aumenta deuda)
function effectOn(t, acc) { let v = 0; for (const [id, x] of C.txEffects(t)) if (id === acc) v += x; return C.r2(v); }

// rows: [{date, desc, v}] con v negativo = cargo. opts.payFrom = cuenta con la que pagas la tarjeta.
export function planImport(s, accId, rows, opts = {}) {
  const acc = s.accounts.find(a => a.id === accId);
  const isCard = acc?.type === 'credito';
  const accs = s.accounts.filter(a => !a.archived);
  const cards = accs.filter(a => a.type === 'credito');
  const cash = accs.find(a => a.type === 'efectivo');
  const live = C.liveTx(s);
  const usedIds = new Set();
  const out = { add: [], review: [], dups: 0, skipped: 0 };
  // Los renglones por revisar se cuentan: dos cargos iguales el mismo día son dos cargos, no uno repetido.
  // El primero conserva el identificador de siempre; los siguientes llevan -2, -3… (igual que en la conciliación).
  const reviewIds = new Map((s.review || []).map(r => [r.id, r.pre?.imp || null])), seen = new Map();
  const reviewId = (key, nth) => { let id = 'imp-' + hash(key) + (nth > 1 ? '-' + nth : ''); while (reviewIds.get(id) && reviewIds.get(id) !== key) id += 'b'; return id; };
  for (const r of rows) {
    if (!r || !r.date || !r.v) { out.skipped++; continue; }
    const key = importKey(accId, r), nth = (seen.get(key) || 0) + 1; seen.set(key, nth);
    // 1) Mismo renglón ya importado (o ya mandado a revisar)
    const exact = live.find(t => t.imp === key && !usedIds.has(t.id));
    if (exact) { usedIds.add(exact.id); out.dups++; continue; }
    const rid = reviewId(key, nth);
    if (reviewIds.has(rid)) { out.dups++; continue; }
    // 2) Ya registrado a mano o desde el otro estado de cuenta (mismo efecto, ±3 días)
    const fuzzy = live.find(t => !usedIds.has(t.id) && !(t.imp || '').startsWith(accId + '|') && Math.abs(C.diffDays(t.date, r.date)) <= 3 && effectOn(t, accId) === C.r2(r.v));
    if (fuzzy) { usedIds.add(fuzzy.id); out.dups++; continue; }
    const d = norm(r.desc), amt = Math.abs(C.r2(r.v));
    const base = { date: r.date, desc: String(r.desc || '').trim().slice(0, 80), src: 'import', imp: key };
    const toReview = (why, pre) => { out.review.push({ id: rid, text: `${base.desc || 'Sin descripción'} · ${r.v < 0 ? '−' : '+'}$${amt.toLocaleString('es-MX')}`, date: r.date, at: Date.parse(r.date + 'T12:00:00'), why, src: 'import', pre: { ...pre, ...base, amt } }); reviewIds.set(rid, key); };
    const gasto = () => ({ kind: 'gasto', amt, cat: parse(s, 'gasté ' + (r.desc || '')).cat || 'Otros gastos', acc: accId, ...base });
    let t = null;
    if (isCard) {
      if (r.v < 0) t = gasto();
      else if (RE.refund.test(d)) t = { kind: 'reembolso', amt, cat: 'Compras personales', acc: accId, ...base };
      else if (opts.payFrom) t = { kind: 'transfer', sub: 'pago_tarjeta', amt, acc: opts.payFrom, to: accId, ...base };
      else { toReview('Abono a la tarjeta: ¿desde qué cuenta pagaste?', { kind: 'transfer', sub: 'pago_tarjeta', to: accId }); continue; }
    } else if (r.v < 0) {
      if (RE.cardPay.test(d) && cards.length === 1) t = { kind: 'transfer', sub: 'pago_tarjeta', amt, acc: accId, to: cards[0].id, ...base };
      else if (RE.cardPay.test(d)) { toReview('Pago de tarjeta: elige cuál.', { kind: 'transfer', sub: 'pago_tarjeta', acc: accId }); continue; }
      else if (RE.atm.test(d) && cash) t = { kind: 'transfer', sub: 'general', amt, acc: accId, to: cash.id, ...base };
      else if (RE.transfer.test(d)) { toReview('Parece transferencia: ¿a otra cuenta tuya o un pago?', { kind: 'transfer', acc: accId }); continue; }
      else t = gasto();
    } else {
      if (RE.salary.test(d)) t = { kind: 'ingreso', amt, cat: 'Sueldo', acc: accId, ...base };
      else if (RE.interest.test(d)) t = { kind: 'rendimiento', amt, acc: accId, ...base };
      else { toReview('Abono: ¿es un ingreso o una transferencia entre tus cuentas?', { kind: 'ingreso', cat: 'Otros ingresos', acc: accId }); continue; }
    }
    // Un pago de tarjeta que ya existe desde el otro lado (estado de cuenta del débito o de la tarjeta)
    if (t.kind === 'transfer') {
      const twin = live.find(x => !usedIds.has(x.id) && x.kind === 'transfer' && x.acc === t.acc && x.to === t.to && C.r2(x.amt) === amt && Math.abs(C.diffDays(x.date, r.date)) <= 3);
      if (twin) { usedIds.add(twin.id); out.dups++; continue; }
    }
    if (C.validateTx(s, t).length) { toReview('Faltan datos para registrarlo.', t); continue; }
    out.add.push(t);
  }
  return out;
}

// Aplica el plan: registra lo seguro y manda lo dudoso a "Por revisar".
export function applyImport(s, plan) {
  s.review ||= [];
  const ids = plan.add.map(t => C.addTx(s, t).id);
  for (const r of plan.review) s.review.push({ ...r, upd: C.now() });
  return ids;
}
