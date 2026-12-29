// Conciliación: compara un estado de cuenta (estado-cuenta.js) con lo que tienes registrado y propone qué hacer.
// plan() solo lee. apply() escribe, y únicamente lo que confirmaste; lo que no contestes va a "Por revisar".
// Nunca crea un ajuste para que cuadre: la diferencia se explica parte por parte y lo que quede se muestra.
import * as C from './core.js';
import * as R from './rendimientos.js';
import { planImport, importKey } from './importer.js';
import { statements, gaps } from './confianza.js';
const { r2, addDays, diffDays, monthOf, monthStart, monthEnd } = C, NEAR = 3, FAR = 7, sum = (l, f) => r2(l.reduce((a, x) => a + f(x), 0));
const norm = t => C.normTxt(t || '').replace(/\s+/g, ' ').trim(), words = t => new Set(norm(t).split(/[^a-z0-9ñ]+/).filter(w => w.length > 2 && !/^\d+$/.test(w) && !STOP.has(w)));
const STOP = new Set(['pago', 'compra', 'cargo', 'abono', 'del', 'con', 'por', 'para', 'los', 'las', 'mex', 'cdmx', 'ref', 'spei', 'transferencia', 'sucursal', 'web', 'com', 'gaste', 'pague', 'pesos']);
const alike = (a, b) => { const x = words(a), y = words(b); for (const w of x) for (const q of y) if (w === q || (w.length > 3 && q.length > 3 && (w.startsWith(q) || q.startsWith(w)))) return true; return false; };
const RE = { isr: /\bisr\b|retencion|impuesto retenido/, fee: /comision|anualidad|manejo de cuenta|cargo por servicio/, int: /interes/, tax: /\biva\b/, refund: /reembolso|devoluc|bonificac|cashback|reverso|cancelac/, own: /spei|transf|traspaso|propia|enviaste|recibiste|deposito|retiro/, msi: /\b(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})\b/ };
const effect = (t, acc) => { let v = 0; for (const [id, x] of C.txEffects(t)) if (id === acc) v += x; return r2(v); };
const cents = v => Math.round(v * 100);

// Parejas de banco y registro con el mismo efecto. Primero las más claras; después se completa para no dejar sueltas
// dos que sí tenían pareja (por ejemplo, dos cafés iguales en días distintos)
function pair(rows, txs, win, score) {
  const by = new Map(); txs.forEach((t, j) => { const k = cents(t.v); (by.get(k) || by.set(k, []).get(k)).push(j); });
  const can = rows.map(r => (by.get(cents(r.v)) || []).filter(j => Math.abs(diffDays(txs[j].t.date, r.date)) <= win || (r.key && txs[j].t.imp === r.key))), row = new Array(rows.length).fill(-1), tx = new Map(), all = [];
  can.forEach((l, i) => l.forEach(j => all.push([score(rows[i], txs[j]), i, j]))); all.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  for (const [, i, j] of all) if (row[i] < 0 && !tx.has(j)) { row[i] = j; tx.set(j, i); }
  const grow = (i, seen) => { for (const j of can[i]) { if (seen.has(j)) continue; seen.add(j); if (!tx.has(j) || grow(tx.get(j), seen)) { row[i] = j; tx.set(j, i); return true; } } return false; };
  rows.forEach((_, i) => { if (row[i] < 0) grow(i, new Set()); });
  return row;
}
const stampOf = s => { let h = 5381; for (const t of s.tx) for (const c of `${t.id}${t.upd || 0}${t.del ? 1 : 0}`) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return `${s.tx.length}-${h.toString(36)}`; };

// st: lo que devuelve estado-cuenta.js. payFrom: cuenta con la que pagas esa tarjeta
export function plan(s, accId, st, { payFrom = null } = {}) {
  const acc = s.accounts.find(a => a.id === accId); if (!acc) return { errs: ['Elige de qué cuenta es.'] };
  if (st.warns?.some(w => w.need)) return { errs: ['Primero dime cuáles montos son cargos y cuáles son abonos.'] };
  if (!!st.card !== (acc.type === 'credito')) return { errs: ['El archivo se leyó como si fuera de otro tipo de cuenta.'] };
  const { from, to } = st, card = acc.type === 'credito', live = C.liveTx(s), mine = live.map(t => ({ t, v: effect(t, accId) })).filter(x => x.v), start = t => t.kind === 'ajuste' && t.sub === 'inicial', patch = t => t.kind === 'ajuste' && !/isr|comision/.test(t.sub || ''), zone = mine.filter(x => !start(x.t) && x.t.date >= addDays(from, -FAR) && x.t.date <= addDays(to, FAR));
  const rows = st.rows.map((r, i) => ({ ...r, i, key: importKey(accId, r) })), out = { acc: accId, from, to, same: [], add: [], ask: [], extra: [], notes: [...(st.warns || [])] };
  // Sin saber si entró o salió: si ya tienes uno igual esos días, y solo en un sentido, es ese. Cada registro explica un solo renglón
  { const tomado = new Set(); for (const r of rows) if (r.unsure) { const l = zone.filter(x => !patch(x.t) && !tomado.has(x.t.id) && cents(Math.abs(x.v)) === cents(Math.abs(r.v)) && Math.abs(diffDays(x.t.date, r.date)) <= NEAR).sort((a, b) => Math.abs(diffDays(a.t.date, r.date)) - Math.abs(diffDays(b.t.date, r.date))); if (l.length && new Set(l.map(x => Math.sign(x.v))).size === 1) { tomado.add(l[0].t.id); r.v0 = r.v; r.v = l[0].v; r.key = importKey(accId, r); } } }
  const real = zone.filter(x => !patch(x.t)); // un ajuste para cuadrar nunca es pareja de un movimiento del banco
  const link = pair(rows, real, NEAR, (r, x) => (x.t.imp === r.key ? 100 : 0) - Math.abs(diffDays(x.t.date, r.date)) * 2 + (alike(r.desc, x.t.desc || x.t.cat) ? 3 : 0)), used = new Set();
  rows.forEach((r, i) => { if (link[i] >= 0) { const x = real[link[i]]; used.add(x.t.id); out.same.push({ row: r, id: x.t.id, date: x.t.date }); } });
  // Primero se pregunta el sentido; lo demás (transferencia, devolución, posible repetido) depende de la respuesta
  const incierto = rows.filter((r, i) => link[i] < 0 && r.unsure); let rest = rows.filter((r, i) => link[i] < 0 && !r.unsure); const free = () => real.filter(x => !used.has(x.t.id)), ask = (r, type, text, options, more = {}) => out.ask.push({ id: `p${r.i}`, row: r, type, text, options, ...more });

  // Mismo efecto, pero más lejos en días: probablemente es el mismo
  { const f = free(), l = pair(rest, f, FAR, (r, x) => -Math.abs(diffDays(x.t.date, r.date)) + (alike(r.desc, x.t.desc || x.t.cat) ? 4 : 0)); rest = rest.filter((r, i) => { if (l[i] < 0) return true; const x = f[l[i]]; used.add(x.t.id); ask(r, 'posible', `Hay uno igual registrado el ${x.t.date}. ¿Es el mismo?`, ['mismo', 'otro'], { tx: x.t.id }); return false; }); }
  // Mismo lugar y casi el mismo día, con otro monto: propina, ajuste o un error al escribir
  rest = rest.filter(r => {
    const swap = (a, b) => [...String(cents(Math.abs(a)))].sort().join('') === [...String(cents(Math.abs(b)))].sort().join('');
    const x = free().filter(x => Math.sign(x.v) === Math.sign(r.v) && x.t.kind !== 'transfer' && Math.abs(diffDays(x.t.date, r.date)) <= NEAR && !rest.some(q => q !== r && cents(q.v) === cents(x.v)) && ((alike(r.desc, x.t.desc) && Math.abs(x.v - r.v) <= Math.abs(r.v) * .3) || (swap(x.v, r.v) && x.t.date === r.date))).sort((a, b) => Math.abs(a.v - r.v) - Math.abs(b.v - r.v))[0];
    if (!x) return true; used.add(x.t.id); ask(r, 'monto', `Registraste ${money(Math.abs(x.v))} y el banco cobró ${money(Math.abs(r.v))}.`, ['corregir', 'otro'], { tx: x.t.id }); return false;
  });

  // Lo que falta registrar
  const others = s.accounts.filter(a => a.id !== accId && !a.archived), taken = new Set(), before = live.filter(t => t.kind === 'gasto' && t.acc === accId), back = new Map(), put = (r, t, why = '') => out.add.push({ id: `p${r.i}`, row: r, tx: { ...t, src: 'import', imp: r.key }, why });
  for (const t of live) if (t.kind === 'reembolso' && t.de) back.set(t.de, r2((back.get(t.de) || 0) + t.amt));
  const pool = { ...s, tx: s.tx.filter(t => !used.has(t.id) && !patch(t)), review: [] }, seen = {}; const rev = new Set((s.review || []).map(r => r.id));
  for (const r of rest) {
    const d = norm(r.desc), amt = r2(Math.abs(r.v)), b = { date: r.date, desc: String(r.desc || '').trim().slice(0, 80), amt, acc: accId };
    // Mensualidad de una compra a meses que ya registraste completa
    const q = card && r.v < 0 && d.match(RE.msi);
    if (q && +q[2] >= 2 && +q[2] <= 48 && +q[1] >= 1 && +q[1] <= +q[2]) { const n = +q[2], t = live.find(t => t.kind === 'gasto' && t.acc === accId && t.msi === n && Math.abs(t.amt / n - amt) < 1) || (acc.msiPrev || []).find(m => Math.abs(m.monthly - amt) < 1); if (t) { out.same.push({ row: r, id: t.id || null, date: r.date, msi: true }); continue; } ask(r, 'meses', `Parece la mensualidad ${q[1]} de ${n} de una compra que no tienes registrada.`, ['gasto', 'omitir'], { tx0: { ...b, kind: 'gasto', cat: 'Otros gastos' } }); continue; }
    // El otro lado de una transferencia entre tus cuentas, registrado como gasto o ingreso
    const twin = live.find(t => !taken.has(t.id) && t.acc !== accId && others.some(a => a.id === t.acc) && (r.v < 0 ? ['ingreso', 'rendimiento'] : ['gasto']).includes(t.kind) && cents(t.amt) === cents(amt) && Math.abs(diffDays(t.date, r.date)) <= NEAR && (RE.own.test(d) || RE.own.test(norm(t.desc)) || t.cat === 'Otros ingresos'));
    if (twin && !RE.refund.test(d)) { taken.add(twin.id); const o = others.find(a => a.id === twin.acc), pay = r.v < 0 ? o.type === 'credito' : card; ask(r, 'transferencia', `En ${o.name} hay un ${twin.kind === 'gasto' ? 'gasto' : 'ingreso'} igual. ¿Es dinero que pasaste entre tus cuentas?`, ['transferencia', 'otro'], { tx: twin.id, tx0: { kind: 'transfer', sub: pay ? 'pago_tarjeta' : 'general', date: r.date, desc: b.desc, amt, acc: r.v < 0 ? accId : o.id, to: r.v < 0 ? o.id : accId } }); continue; }
    if (r.v < 0 && RE.isr.test(d)) { put(r, acc.block === 'cotidiano' ? { ...b, kind: 'gasto', cat: 'Otros gastos', tag: 'isr' } : { ...b, kind: 'ajuste', sub: 'isr', amt: -amt }, 'Impuesto retenido'); continue; }
    if (r.v < 0 && (RE.fee.test(d) || (RE.tax.test(d) && /comis|inter/.test(d)))) { put(r, acc.block === 'cotidiano' || card ? { ...b, kind: 'gasto', cat: 'Otros gastos', tag: 'comision' } : { ...b, kind: 'ajuste', sub: 'comision_cta', amt: -amt }, 'Comisión'); continue; }
    if (r.v < 0 && card && RE.int.test(d)) { put(r, { ...b, kind: 'gasto', cat: 'Otros gastos', tag: 'interes' }, 'Intereses que te cobraron'); continue; }
    // Devolución: puede ser parcial. Se liga a su compra y nunca suma más de lo que pagaste
    if (r.v > 0 && (RE.refund.test(d) || (card && !/pago/.test(d)))) {
      const l = before.filter(t => t.date <= r.date && diffDays(t.date, r.date) <= 180 && r2(t.amt - (back.get(t.id) || 0)) >= amt - .005), near = l.filter(t => alike(t.desc, r.desc)).sort((a, z) => (cents(a.amt) === cents(amt) ? 0 : 1) - (cents(z.amt) === cents(amt) ? 0 : 1) || z.date.localeCompare(a.date)), hit = near[0] || (l.filter(t => cents(t.amt) === cents(amt)).length === 1 ? l.find(t => cents(t.amt) === cents(amt)) : null);
      if (hit && near.length === 1 && RE.refund.test(d)) { back.set(hit.id, r2((back.get(hit.id) || 0) + amt)); put(r, { ...b, kind: 'reembolso', cat: hit.cat, de: hit.id }, amt < hit.amt ? `Devolución parcial de ${money(hit.amt)}` : 'Devolución'); continue; }
      if (hit) { back.set(hit.id, r2((back.get(hit.id) || 0) + amt)); ask(r, 'devolucion', `¿Es la devolución de "${hit.desc || hit.cat}" del ${hit.date}?`, ['devolucion', 'otro'], { tx: hit.id, tx0: { ...b, kind: 'reembolso', cat: hit.cat, de: hit.id } }); continue; }
      if (RE.refund.test(d)) { ask(r, 'devolucion', 'Es una devolución, pero no encontré la compra.', ['reembolso', 'omitir'], { tx0: { ...b, kind: 'reembolso', cat: 'Otros gastos' } }); continue; }
    }
    // Lo demás se clasifica igual que siempre
    const p = planImport(pool, accId, [r], { payFrom }); if (p.dups) { out.same.push({ row: r, id: null, date: r.date }); continue; }
    if (p.add[0]) { put(r, p.add[0], p.add[0].kind === 'transfer' ? 'Entre tus cuentas' : ''); continue; }
    if (p.review[0]) { const v = p.review[0], k = seen[v.id] = (seen[v.id] || 0) + 1, id = k > 1 ? `${v.id}-${k}` : v.id; if (rev.has(id)) { out.same.push({ row: r, id: null, date: r.date, review: true }); continue; } ask(r, 'revisar', v.why, ['despues'], { review: { ...v, id } }); }
  }
  for (const r of incierto) { if (r.v0 != null) { r.v = r.v0; r.key = importKey(accId, r); } }
  for (const r of incierto) ask(r, 'signo', 'El estado de cuenta no dice si este dinero entró o salió.', ['entro', 'salio', 'omitir'], { pista: RE.refund.test(norm(r.desc)) || /deposito|nomina|recibid|abono|\bsu pago\b/.test(norm(r.desc)) ? 'entro' : /compra|cargo|retiro|enviad|comision/.test(norm(r.desc)) ? 'salio' : null });

  // Lo que registraste y el banco no trae
  for (const x of zone) if (!used.has(x.t.id) && !taken.has(x.t.id) && x.t.date >= from && x.t.date <= to && !(card && x.t.msi > 1)) {
    const twin = out.same.find(m => m.id && m.id !== x.t.id && cents(m.row.v) === cents(x.v) && Math.abs(diffDays(m.date, x.t.date)) <= 2), type = patch(x.t) ? 'ajuste' : twin ? 'duplicado' : diffDays(x.t.date, to) < NEAR ? 'en_camino' : 'sin_banco';
    out.extra.push({ id: `x${x.t.id}`, tx: x.t.id, date: x.t.date, desc: x.t.desc || x.t.cat || '', v: x.v, type, twin: twin?.id || null, text: { ajuste: 'Es un ajuste que hiciste para cuadrar. Si ya aparecieron los movimientos reales, sobra.', duplicado: 'Tienes dos iguales y el banco solo trae uno.', en_camino: 'Es de los últimos días: el banco puede tardar en mostrarlo.', sin_banco: 'El banco no lo trae. ¿Fue con otra cuenta?' }[type], options: ['dejar', 'borrar'] });
  }
  out.stamp = stampOf(s); out.card = card; out.ini = st.ini; out.fin = st.fin; out.fileDif = st.checks?.dif || 0; out.rowsTotal = rows.length;
  out.balance = explain(s, out); out.months = coverage(s, accId, from, to, { from, to, ini: st.ini, fin: st.fin });
  if (out.months.some(m => m.state !== 'completo')) out.notes.push({ k: 'meses', text: `Meses incompletos: ${out.months.filter(m => m.state !== 'completo').map(m => m.ym).join(', ')}.` });
  return { errs: [], ...out };
}
const money = n => '$' + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
// La deuda que el banco muestra no incluye mensualidades que aún no factura
const later = (s, acc, d) => (s.accounts.find(a => a.id === acc)?.type === 'credito' ? C.cardStatus(s, acc, d).msiPending || 0 : 0);
const booked = (s, acc, d) => r2((C.balances(s, d)[acc] || 0) + later(s, acc, d));

// Por qué no cuadra: cada parte es un hecho del plan y la suma da exactamente la diferencia
export function explain(s, p) {
  if (p.fin == null) return { bank: null, mine: booked(s, p.acc, p.to), dif: null, parts: [], left: null };
  const mine = booked(s, p.acc, p.to), dif = r2(p.fin - mine), day0 = addDays(p.from, -1), parts = [], add = (k, text, v) => { if (Math.abs(v) >= .005) parts.push({ k, text, v: r2(v) }); };
  add('antes', `Ya había una diferencia al ${day0}`, p.ini == null ? 0 : p.ini - booked(s, p.acc, day0));
  add('nuevos', 'Faltaban en Norte', sum(p.add, a => a.row.v)); const tx = id => effect(s.tx.find(t => t.id === id), p.acc);
  add('decidir', 'Por decidir', sum(p.ask, a => a.row.v) - sum(p.ask.filter(a => ['posible', 'monto'].includes(a.type)), a => { const t = s.tx.find(q => q.id === a.tx); return t.date >= p.from && t.date <= p.to ? tx(a.tx) : 0; }));
  add('sobran', 'Están en Norte y no en el banco', -sum(p.extra, x => x.v));
  const isMsi = m => m.msi || (p.card && s.tx.find(t => t.id === m.id)?.msi > 1);
  add('fechas', 'Con fecha fuera de este periodo', sum(p.same.filter(m => m.id && !isMsi(m) && (m.date < p.from || m.date > p.to)), m => m.row.v));
  add('revisar', 'Ya estaban en Por revisar', sum(p.same.filter(m => !m.id && !m.msi), m => m.row.v));
  if (p.card) { const l = C.liveTx(s).filter(t => t.kind === 'gasto' && t.acc === p.acc && t.msi > 1 && t.date >= p.from && t.date <= p.to); add('meses', 'Compras a meses', sum(p.same.filter(m => isMsi(m)), m => m.row.v) + sum(l, t => t.amt) - later(s, p.acc, p.to) + later(s, p.acc, day0)); }
  add('archivo', 'El propio archivo no suma', p.fileDif);
  const left = r2(dif - sum(parts, x => x.v)); add('sin_explicar', 'Sin explicar', left);
  return { bank: p.fin, mine, dif, parts, left };
}
// Cada mes del periodo: completo si algún estado de cuenta lo cubre de principio a fin
export function coverage(s, acc, from, to, extra = null) {
  const st = [...statements(s, acc), ...(extra ? [extra] : [])].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)), out = [], day = new Set();
  st.forEach((x, i) => { let a = x.from; if (i && gaps([st[i - 1], x]).length === 0 && x.from > st[i - 1].to) a = addDays(st[i - 1].to, 1); for (let d = a; d <= x.to; d = addDays(d, 1)) day.add(d); });
  for (let ym = monthOf(from); ym <= monthOf(to); ym = C.nextMonth(ym)) { let n = 0, tot = 0; for (let d = monthStart(ym); d <= monthEnd(ym); d = addDays(d, 1)) { tot++; if (day.has(d)) n++; } out.push({ ym, state: n === tot ? 'completo' : n ? 'parcial' : 'falta', days: n, of: tot }); }
  return out;
}

// ---------- Aplicar ----------
// choices: { [id]: opción }. skip: ids de "Faltaban" que no quieres registrar. Devuelve cómo deshacerlo todo
export function apply(s, p, { choices = {}, skip = [], confirmed = false } = {}) {
  if (p.errs?.length) return { errs: p.errs }; if (!confirmed) return { errs: ['Falta tu confirmación.'] };
  if (stampOf(s) !== p.stamp) return { errs: ['Tus movimientos cambiaron desde la vista previa. Vuelve a revisarla.'] };
  const bad = [...p.ask, ...p.extra].filter(a => choices[a.id] && !a.options.includes(choices[a.id])); if (bad.length) return { errs: ['Hay una respuesta que no corresponde.'] };
  const sentido = [], undo = [], ids = [], no = new Set(skip), a = s.accounts.find(x => x.id === p.acc), left = [];
  const add = (tx, r) => { const t = { ...tx, src: 'import', imp: r.key }; while (t.id && s.tx.some(x => x.id === t.id)) t.id += 'x'; /* dos iguales son dos: con el mismo identificador, al sincronizar quedaría una */ const e = C.validateTx(s, t); if (e.length) { left.push({ r, why: e[0], pre: t }); return; } const id = C.addTx(s, t).id; ids.push(id); undo.push(() => C.deleteTx(s, id)); };
  const del = id => { C.deleteTx(s, id); undo.push(() => C.restoreTx(s, id)); }, edit = (id, x) => { const was = Object.fromEntries(Object.keys(x).map(k => [k, s.tx.find(t => t.id === id)[k]])); C.updateTx(s, id, x); undo.push(() => C.updateTx(s, id, was)); };
  for (const x of p.add) if (!no.has(x.id)) add(x.tx, x.row);
  for (const x of p.ask) {
    const c = choices[x.id];
    if (c === 'omitir' || c === 'mismo') { if (c === 'mismo') edit(x.tx, { imp: x.row.key }); }
    else if (c === 'corregir') { const t = s.tx.find(q => q.id === x.tx); edit(x.tx, { amt: t.kind === 'ajuste' ? x.row.v : Math.abs(x.row.v), imp: x.row.key }); }
    else if (c === 'transferencia') { del(x.tx); add(x.tx0, x.row); }
    else if (['devolucion', 'reembolso', 'gasto'].includes(c)) add(x.tx0, x.row);
    else if (c === 'entro' || c === 'salio') { const row = { ...x.row, unsure: false, v: (c === 'entro' ? 1 : -1) * Math.abs(x.row.v) }; row.key = importKey(p.acc, row); sentido.push(row); }
    else if (c === 'otro') { const q = planImport({ ...s, tx: [], review: [] }, p.acc, [x.row]); if (q.add[0]) add(q.add[0], x.row); else left.push({ r: x.row, why: q.review[0]?.why || x.text, pre: q.review[0]?.pre }); }
    else left.push({ r: x.row, why: x.text, pre: x.review?.pre || x.tx0, id: x.review?.id });
  }
  // Con el sentido ya dicho sigue el camino de siempre; si aun así es dudoso, a Por revisar. De uno en uno: dos iguales son dos
  for (const row of sentido) { const q = planImport({ ...s, tx: [], review: [] }, p.acc, [row]); if (q.add[0]) add(q.add[0], row); else left.push({ r: row, why: q.review[0]?.why || 'Revisa qué es.', pre: q.review[0]?.pre }); }
  for (const x of p.extra) if (choices[x.id] === 'borrar') del(x.tx);
  // Sin respuesta: a "Por revisar", para que no se pierda ni se invente
  s.review ||= []; const have = new Set(s.review.map(r => r.id));
  for (const { r, why, pre, id } of left) { const amt = r2(Math.abs(r.v)); let k = id || `con-${hash(r.key)}`, n = 2; const k0 = k; while (have.has(k)) k = `${k0}-${n++}`; have.add(k); s.review.push({ id: k, text: `${r.desc || 'Sin descripción'} · ${r.v < 0 ? '−' : '+'}${money(amt)}`, date: r.date, at: Date.parse(r.date + 'T12:00:00'), why, src: 'import', pre: { kind: r.v < 0 ? 'gasto' : 'ingreso', acc: p.acc, ...pre, date: r.date, desc: String(r.desc || '').slice(0, 80), src: 'import', imp: r.key, amt, ...(pre?.id && pre.rev !== k ? { id: `imx-${k}-r`, rev: k } : {}) }, upd: C.now() }); undo.push(() => { const q = s.review.find(q => q.id === k); if (q) { q.del = C.now(); q.upd = q.del; } }); }
  const mine = booked(s, p.acc, p.to), dif = p.fin == null ? null : r2(p.fin - mine), key = `estado:${p.acc}:${p.to}`, was = R.cfg(s, key), wasAt = R.cfgDate(s, key);
  R.setCfg(s, key, { from: p.from, to: p.to, ini: p.ini, fin: p.fin, n: p.rowsTotal, dif }); undo.push(() => R.setCfg(s, key, was, wasAt || C.todayStr()));
  if (p.fin != null && a.type !== 'inversion' && !(a.reported?.date > p.to)) { const old = a.reported; a.reported = { amt: r2(p.fin - later(s, p.acc, p.to)), date: p.to }; a.upd = C.now(); undo.push(() => { if (old) a.reported = old; else delete a.reported; a.upd = C.now(); }); }
  return { errs: [], ids, review: left.length, dif, undo: () => { for (const f of undo.reverse()) f(); } };
}
const hash = str => { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
