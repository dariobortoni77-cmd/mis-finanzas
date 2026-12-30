// Importación de estados de cuenta (CSV) sin inventar ingresos ni duplicar.
// Reglas:
//  - Tarjeta de crédito: cargos = gastos; abonos = pago de tarjeta (desde la cuenta que elijas)
//    o reembolso si la descripción lo dice.
//  - Débito/efectivo: cargos = gastos, salvo pagos de tarjeta (transferencia) y traspasos
//    (quedan por revisar). Abonos: sueldo, intereses o "por revisar" (puede ser una transferencia tuya).
//  - Duplicados: misma huella exacta (mismo archivo dos veces) o mismo monto, cuenta y efecto
//    a ±3 días de algo ya registrado (por ejemplo, lo que capturaste a mano). Uno registrado cubre un solo renglón.
//  - Dos renglones idénticos son dos movimientos: se registran o se mandan a revisar los dos.
//  - Lo que se toma como ya registrado sin ser idéntico sale en "matched" para que lo veas y puedas decir que es otro.
import { parecido, conocidos, hash, hash2, raizLiga, ligas, liga, desliga, religa } from './dobles.js';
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

// Mismo id en todos tus dispositivos: si importas el mismo archivo en dos, al sincronizar queda una sola vez
const isAuto = t => String(t.id).startsWith('imx-');

// Efecto con signo de un movimiento sobre una cuenta (negativo = sale dinero / aumenta deuda)
function effectOn(t, acc) { let v = 0; for (const [id, x] of C.txEffects(t)) if (id === acc) v += x; return C.r2(v); }

// rows: [{date, desc, v}] con v negativo = cargo. opts.payFrom = cuenta con la que pagas la tarjeta.
// opts.other = renglones (posición) que dijiste que son otro movimiento, aunque se parezcan a uno registrado.
export function planImport(s, accId, rows, opts = {}) {
  const acc = s.accounts.find(a => a.id === accId);
  const isCard = acc?.type === 'credito';
  const accs = s.accounts.filter(a => !a.archived);
  const cards = accs.filter(a => a.type === 'credito');
  const cash = accs.find(a => a.type === 'efectivo');
  const live = C.liveTx(s), other = new Set(opts.other || []), conoce = opts.conoce || live, lote = [opts.lote || 'l' + C.uid()]; // lote: de qué archivo vino. Dos renglones iguales del mismo archivo son dos compras; de archivos distintos, quizá la misma
  // Lo que ya se emparejó con un renglón de esta cuenta no puede cubrir otro, aunque el archivo nuevo ya no traiga aquel renglón
  const mias = ligas(s).filter(r => r.acc === accId), porRaiz = new Map(); for (const r of mias) { const k = r.id.slice(0, r.id.lastIndexOf('-')); porRaiz.set(k, (porRaiz.get(k) || 0) + 1); }
  const usadas = new Set(mias.map(r => r.tx)), grupos = new Set(live.filter(t => t.grp && usadas.has(t.id)).map(t => t.grp)), usedIds = new Set([...usadas, ...live.filter(t => grupos.has(t.grp)).map(t => t.id)]);
  const out = { add: [], review: [], dups: 0, skipped: 0, matched: [], suelta: [], cambios: [] };
  const keyOf = t => t.imp || '', mineToo = t => keyOf(t).startsWith(accId + '|'), group = (l, k) => { const m = new Map(); for (const x of l) if (k(x)) m.has(k(x)) ? m.get(k(x)).push(x) : m.set(k(x), [x]); return m; };
  const txBy = group(live, keyOf), gone = new Set(s.tx.filter(t => t.del && t.rev).map(t => t.rev)), revBy = group((s.review || []).filter(r => !r.undone && !(r.del && gone.has(r.id))), r => r.pre?.imp); // deshecho, o confirmado y luego borrado: vuelve a preguntarse
  const list = rows.map((r, i) => ({ r, i })).filter(({ r }) => (r && r.date && C.r2(r.v) ? true : (out.skipped++, false))).map(x => ({ ...x, key: importKey(accId, x.r), v: C.r2(x.r.v) }));
  // 1) Mismo renglón ya importado o ya mandado a revisar. Se cuentan: si el archivo trae dos y conoces uno, falta uno
  const nth = new Map(), known = new Map(), fromDate = list.map(x => x.r.date).sort()[0];
  const knows = key => {
    if (known.has(key)) return known.get(key);
    const T = txBy.get(key) || [], V = revBy.get(key) || [], ids = new Set(V.map(r => r.id)), linked = T.filter(t => t.rev && ids.has(t.rev)).length, loose = T.filter(t => !t.rev && !isAuto(t)).length;
    // Versiones anteriores no anotaban de qué pendiente salió un movimiento: se emparejan para no contarlos dos veces
    const closed = Math.max(0, V.filter(r => r.del).length - linked), n = V.length + T.length - linked - Math.min(loose, closed) + (porRaiz.get(raizLiga(key)) || 0); for (const t of T) usedIds.add(t.id); known.set(key, n); return n;
  };
  const rest = []; for (const x of list) { const n = (nth.get(x.key) || 0) + 1; nth.set(x.key, n); x.n = n; if (n <= knows(x.key)) out.dups++; else rest.push(x); }
  // 2) Ya registrado a mano o desde el otro estado de cuenta: mismo efecto. Primero el mismo día, luego hasta 3 días
  const free = t => !usedIds.has(t.id) && !mineToo(t), take = (x, t, nv = 2) => { usedIds.add(t.id); for (const p of t.partes || []) usedIds.add(p.id); x.seen = true; if (other.has(x.i)) return; /* dijiste que es otro: se registra, y los demás renglones no cambian de pareja */ x.done = true; out.dups++; out.matched.push({ row: x.i, key: x.key, date: x.r.date, desc: String(x.r.desc || ''), v: x.v, id: t.partes ? t.partes[0].id : t.id, nv, with: { date: t.date, desc: t.desc || t.cat || '' } }); };
  // Una compra que dividiste entre categorías es un solo cargo en el banco: se compara completa
  const partes = group(live.filter(t => t.grp && free(t)), t => t.grp), enteras = [...partes.values()].filter(l => l.length > 1).map(l => ({ id: 'grp-' + l[0].grp, partes: l, date: l[0].date, desc: l[0].merch || l[0].desc || 'Compra dividida' })), dentro = new Set(enteras.flatMap(e => e.partes.map(t => t.id))), efecto = t => (t.partes ? C.r2(t.partes.reduce((a, p) => a + effectOn(p, accId), 0)) : effectOn(t, accId));
  const byAmt = group([...live.filter(t => free(t) && !dentro.has(t.id)), ...enteras], t => String(efecto(t))), asc = [...rest].sort((a, b) => a.r.date.localeCompare(b.r.date) || a.i - b.i);
  // Por niveles: se llama igual, se parece, o solo coincide el monto. Sin eso, un cargo que falta se ligaba con otro comercio.
  // En cada nivel se busca que quede el mayor número de parejas: con varias compras iguales seguidas, la más cercana no siempre es la suya
  const lugar = t => t.merch || t.desc || '', fin = asc.at(-1)?.r.date, lejos = (t, x) => Math.abs(C.diffDays(t.date, x.r.date)), costo = (t, x) => lejos(t, x) * (t.date > x.r.date ? 2.5 : 1); // el banco casi nunca cobra antes de que compres
  for (const nivel of [2, 1, 0]) {
    const quien = new Map(), de = new Map(), busca = new Map(), cand = x => busca.get(x) || busca.set(x, (byAmt.get(String(x.v)) || []).filter(t => free(t) && lejos(t, x) <= 3 && (t.src !== 'captura' || t.date <= C.addDays(x.r.date, 1)) && (!nivel || parecido(lugar(t), x.r.desc) >= nivel)).sort((a, b) => costo(a, x) - costo(b, x) || a.date.localeCompare(b.date))).get(x), une = (x, t) => { quien.set(t.id, x); de.set(x, t); };
    const quedan = asc.filter(x => !x.seen); for (const x of quedan) { const t = cand(x).find(t => !quien.has(t.id) && !lejos(t, x)); if (t) une(x, t); }
    const acomoda = (x, vistos) => { for (const t of cand(x)) { if (vistos.has(t.id)) continue; vistos.add(t.id); const y = quien.get(t.id); if (!y || acomoda(y, vistos)) { une(x, t); return true; } } return false; };
    for (const x of quedan) if (!de.has(x)) acomoda(x, new Set());
    // Con el mismo número de parejas, las más cercanas. Cada cambio baja la distancia total, así que termina
    for (let otra = true; otra;) { otra = false; for (const y of quedan) for (const t of cand(y)) { const x = quien.get(t.id), u = de.get(y); if (!x || x === y) continue; if (!u ? costo(t, y) < costo(t, x) : cand(x).includes(u) && costo(t, y) + costo(u, x) < costo(t, x) + costo(u, y)) { une(y, t); if (u) une(x, u); else de.delete(x); otra = true; } } }
    for (const x of quedan) { const t = de.get(x); if (!t) continue;
      // Capturado en otro comercio y tan reciente que su cargo quizá aún no sale en este archivo, o con fecha posterior al cargo: se pregunta en vez de omitir
      if (!nivel && x.v < 0 && ((t.merch && t.date >= C.addDays(fin, -3)) || t.date > x.r.date) && !other.has(x.i)) { x.seen = true; x.duda = t; } else take(x, t, lugar(t) ? parecido(lugar(t), x.r.desc) : 2); }
  }
  // Un cargo que se unió a una compra tuya solo por el monto, y ahora llega el que sí se llama igual: la compra se queda con el suyo y el otro se registra aparte.
  // El total no cambia: los dos cargos existen. Lo que se corrige es a cuál pertenece tu registro
  const debil = mias.filter(r => r.nv < 2 && r.row), porId = new Map(live.map(t => [t.id, t])), otroCargo = [];
  for (const x of asc) {
    if (x.seen || other.has(x.i)) continue; const r = debil.filter(r => !out.suelta.includes(r.id) && C.r2(r.row.v) === x.v && porId.has(r.tx) && !porId.get(r.tx).grp && lejos(porId.get(r.tx), x) <= 3 && parecido(lugar(porId.get(r.tx)), x.r.desc) === 2).sort((a, b) => lejos(porId.get(a.tx), x) - lejos(porId.get(b.tx), x) || (a.id < b.id ? -1 : 1))[0];
    if (!r) continue; const t = porId.get(r.tx); usedIds.delete(t.id); take(x, t); out.suelta.push(r.id); otroCargo.push(r.row); out.cambios.push({ desc: r.row.desc, date: r.row.date, v: x.v, tuyo: lugar(t) });
  }
  otroCargo.forEach((r, k) => { const key = importKey(accId, r); rest.push({ r, i: -1 - k, key, v: C.r2(r.v), n: (txBy.get(key) || []).length + 1 }); });
  out.matched.sort((a, b) => a.date.localeCompare(b.date) || a.row - b.row);

  const taken = new Map([...s.tx.map(t => [t.id, keyOf(t)]), ...(s.review || []).map(r => [r.id, r.pre?.imp || ''])]), idFor = (pre, key, n) => { let id = pre + (n > 1 ? '-' + n : ''); while (taken.has(id) && (taken.get(id) !== key || (pre.endsWith('-r') && s.tx.some(t => t.id === id)))) id += 'x'; taken.set(id, key); return id; };
  for (const { r, i, v, key, n, done, duda } of rest) {
    if (done) continue;
    const d = norm(r.desc), amt = Math.abs(v);
    const base = { date: r.date, desc: String(r.desc || '').trim().slice(0, 80), src: 'import', imp: key, lote };
    const toReview = (why, pre) => { const id = idFor('imp-' + hash(key), key, n); out.review.push({ id, text: `${base.desc || 'Sin descripción'} · ${v < 0 ? '−' : '+'}$${amt.toLocaleString('es-MX')}`, date: r.date, at: Date.parse(r.date + 'T12:00:00'), why, src: 'import', pre: { ...pre, ...base, amt, vio: conocidos(conoce, { ...pre, ...base, amt }), id: idFor(`imx-${hash(key)}${hash2(key)}-r`, key, n), rev: id } }); };
    const gasto = () => ({ kind: 'gasto', amt, cat: parse(s, 'gasté ' + (r.desc || '')).cat || 'Otros gastos', acc: accId, ...base });
    let t = null; if (duda) { toReview(`Tienes $${amt.toLocaleString('es-MX')} en ${lugar(duda) || duda.cat || 'otro registro'} el ${duda.date}. Si es el mismo cargo, descártalo.`, gasto()); continue; }
    if (isCard) {
      if (v < 0) t = gasto();
      else if (RE.refund.test(d)) t = { kind: 'reembolso', amt, cat: 'Compras personales', acc: accId, ...base };
      else if (opts.payFrom) t = { kind: 'transfer', sub: 'pago_tarjeta', amt, acc: opts.payFrom, to: accId, ...base };
      else { toReview('Abono a la tarjeta: ¿desde qué cuenta pagaste?', { kind: 'transfer', sub: 'pago_tarjeta', to: accId }); continue; }
    } else if (v < 0) {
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
    // 3) Un cargo pendiente suele cambiar de fecha o de nombre al confirmarse. Si el anterior ya no viene en el archivo, se pregunta
    const was = live.find(x => mineToo(x) && !usedIds.has(x.id) && !nth.has(keyOf(x)) && effectOn(x, accId) === v && Math.abs(C.diffDays(x.date, r.date)) <= 5 && x.date >= fromDate);
    if (was) { usedIds.add(was.id); toReview(`Ya importaste uno igual el ${was.date} (${was.desc || 'sin descripción'}). Si es el mismo, ya confirmado, descártalo.`, t); continue; }
    if (C.validateTx(s, t).length) { toReview('Faltan datos para registrarlo.', t); continue; }
    // El banco a veces tarda más de 3 días. Si tienes uno igual, en el mismo comercio y sin su renglón, se pregunta
    const tarde = t.kind === 'gasto' && !other.has(i) && live.find(x => free(x) && x.src !== 'import' && x.kind === 'gasto' && effectOn(x, accId) === v && x.date < C.addDays(r.date, -3) && x.date >= C.addDays(r.date, -7) && parecido(lugar(x), r.desc) === 2);
    if (tarde) { usedIds.add(tarde.id); toReview(`Tienes uno igual el ${tarde.date}. Si es el mismo cargo, que tardó en llegar, descártalo.`, t); continue; }
    out.add.push({ ...t, vio: conocidos(conoce, t), id: idFor(`imx-${hash(key)}${hash2(key)}`, key, n) });
  }
  return out;
}

// Aplica el plan: registra lo seguro y manda lo dudoso a "Por revisar". Devuelve los ids registrados.
export function applyImport(s, plan) {
  s.review ||= [];
  const ids = plan.add.map(t => {
    // Si ya existió y se borró, regresa el mismo en vez de crear otro con el mismo id
    const old = t.id && s.tx.find(x => x.id === t.id); if (!old) return C.addTx(s, t).id; C.restoreTx(s, old.id); C.updateTx(s, old.id, t); return old.id;
  });
  for (const r of plan.review) { const x = { ...r, upd: C.now() }, i = s.review.findIndex(y => y.id === r.id); if (i < 0) s.review.push(x); else s.review[i] = x; }
  for (const id of plan.suelta || []) desliga(s, id);
  const usa = new Set(ligas(s).map(r => r.id)); plan.ligas = (plan.matched || []).map(m => liga(s, m.key, m.id, m.date, usa, m.nv < 2 ? { nv: m.nv, row: { date: m.date, desc: m.desc, v: m.v } } : {}));
  return ids;
}
// Deshace una importación. Lo que quedó por revisar se marca como deshecho, no como descartado: así vuelve a salir si importas otra vez
export function undoImport(s, plan, ids) {
  for (const id of ids) C.deleteTx(s, id);
  for (const id of plan.ligas || []) desliga(s, id);
  for (const id of plan.suelta || []) religa(s, id);
  for (const { id } of plan.review) { const r = (s.review || []).find(x => x.id === id); if (r && !r.del) { r.del = C.now(); r.upd = r.del; r.undone = true; } }
}
