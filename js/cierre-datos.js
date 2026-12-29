// Datos para el cierre semanal: qué está confirmado, qué cuenta necesita que la mires y qué puede explicar una diferencia.
// Funciona sin archivos del banco: basta con el saldo que ves en su app.
// datos() y explica() solo leen. confirmaSaldo() guarda lo que dijo tu banco y NUNCA crea un ajuste: la diferencia queda a la vista.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './confianza.js';
import * as I from './impacto.js';
import { medir } from './motor.js';
import { merchant } from './detector.js';
import { pesos } from './tarjetas.js';
const { r2, todayStr, addDays, diffDays } = C, sum = (l, f = x => x) => r2(l.reduce((a, x) => a + f(x), 0)), cents = v => Math.round(v * 100), same = (a, b) => cents(a) === cents(b), median = l => { const q = [...l].sort((a, b) => a - b); return q[q.length >> 1]; };
const effect = (t, acc) => { try { return sum(C.txEffects(t).filter(e => e[0] === acc), e => e[1]); } catch (e) { return 0; } }, name = t => t.desc || t.cat || 'sin descripción';
// Ajustes que se hicieron para que el saldo cuadrara
const patch = t => (t.kind === 'ajuste' && t.sub === 'conciliacion') || (t.kind !== 'ajuste' && /\(cuadre con saldo real\)/.test(t.desc || ''));
const unbilled = (s, a, d) => (a.type === 'credito' ? C.cardStatus(s, a.id, d).msiPending || 0 : 0);
const HIST = 12, OLD = K.LIFE.saldo, WINDOW = 45, SMALL = 200; // SMALL: por debajo, una cuenta nunca comparada no te quita tiempo

// Cifras que confirmaste: la última y la última que además cuadraba
export function confirmadas(s, acc, asOf = todayStr()) {
  const a = s.accounts.find(x => x.id === acc), l = [...(R.cfg(s, 'saldos:' + acc) || []), ...(a?.reported?.amt != null ? [a.reported] : []), ...K.statements(s, acc).filter(e => e.fin != null).map(e => ({ amt: r2(e.fin - unbilled(s, a, e.to)), date: e.to }))].filter(x => x.date <= asOf);
  const by = new Map(); for (const x of l.sort((a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0))) by.set(x.date, x);
  return [...by.values()].map(x => ({ ...x, dif: r2(x.amt - K.atCheck(s, acc, x)) }));
}

// ---------- ¿Qué puede explicar una diferencia? ----------
// dif = banco menos Norte. Son pistas, no conclusiones: "exacto" quiere decir que el monto coincide, no que sea la causa
export function explica(s, acc, dif, { asOf = todayStr(), desde = null, list = null } = {}) {
  const a = s.accounts.find(x => x.id === acc), out = [], from = desde || addDays(asOf, -WINDOW), live = C.liveTx(s), add = (tipo, texto, amt, x = {}) => out.push({ tipo, texto, amt: r2(amt), date: null, exacto: same(amt, dif), ...x }); if (!a) return out;
  const wait = (s.review || []).filter(r => !r.del && r.pre && r.date <= asOf).map(r => ({ r, v: effect({ ...r.pre, amt: r.pre.amt || 0 }, acc) })).filter(x => x.v);
  for (const { r, v } of wait) add('por_revisar', `Está en "Por revisar": ${r.text}.`, v, { date: r.date, review: r.id });
  if (wait.length > 1) { const t = sum(wait, x => x.v); if (same(t, dif)) add('por_revisar', `Los ${wait.length} que están en "Por revisar" suman justo la diferencia.`, t); }
  for (const p of C.overdueRecurring(s, asOf)) if (p.r.acc === acc) add('fijo', `${p.r.name} venció y no está registrado.`, -p.amt, { date: p.date, recur: p.r.id });
  for (const m of faltantes(s, acc, { asOf })) add('habitual', m.texto, m.amt, { date: m.date });
  if (!dif) return out;
  const near = live.filter(t => t.date > from && t.date <= asOf && !(t.kind === 'ajuste' && t.sub === 'inicial')).map(t => ({ t, v: effect(t, acc) })).filter(x => x.v);
  for (const { t, v } of near) {
    const x = { date: t.date, tx: t.id }, twin = near.some(q => q.t.id !== t.id && !patch(q.t) && same(q.v, v) && Math.abs(diffDays(q.t.date, t.date)) <= 1);
    if (patch(t)) { if (same(-v, dif)) add('ajuste', `Hiciste un ajuste de ${pesos(Math.abs(v))} para cuadrar. Si ya registraste el movimiento real, sobra.`, dif, x); }
    else if (same(-v, dif)) add(twin ? 'doble' : 'sobra', twin ? `${name(t)} está dos veces en Norte. ¿Fue una sola?` : `${name(t)} vale justo la diferencia. ¿Sí se cobró, y fue en esta cuenta?`, dif, x);
    else if (same(-2 * v, dif)) add('al_reves', `${name(t)} puede estar al revés: como ${v > 0 ? 'entrada en vez de salida' : 'salida en vez de entrada'}.`, dif, x);
    else { const now = Math.abs(v + dif), dig = n => String(cents(n)).split('').sort().join(''); if (Math.sign(v + dif) === Math.sign(v) && dig(now) === dig(Math.abs(v))) add('dedo', `${name(t)} dice ${pesos(Math.abs(v))}. ¿Eran ${pesos(now)}?`, dif, x); }
  }
  // Dinero que pasó a otra cuenta tuya: allá sobra lo que aquí falta
  for (const b of s.accounts) if (b.id !== acc && !b.archived && b.type !== 'inversion' && b.reported?.amt != null && b.reported.date > from) { const d = r2(b.reported.amt - K.atCheck(s, b.id, b.reported)); if (d && same(d, -dif)) add('entre_cuentas', `En ${b.name} la diferencia es la contraria: parece dinero que pasaste entre tus cuentas.`, dif, { date: b.reported.date, acc: b.id }); }
  for (const t of live) if (t.date > from && t.date <= asOf && t.acc !== acc && !t.to && ['gasto', 'ingreso', 'reembolso'].includes(t.kind)) { const v = effect(t, t.acc); if (same(v, dif)) add('otra_cuenta', `${name(t)} está registrado en ${s.accounts.find(x => x.id === t.acc)?.name || 'otra cuenta'}. ¿Fue en esta?`, dif, { date: t.date, tx: t.id }); }
  // Intereses que la cuenta debió pagar desde la última vez. Sin fecha anterior no se puede estimar
  if (dif > 0 && desde && ['ahorro', 'debito'].includes(a.type)) { const rate = C.rateAt(a, asOf), got = sum(near.filter(x => x.t.kind === 'rendimiento'), x => x.v), days = diffDays(desde, asOf), base = Math.max(0, C.balances(s, desde)[acc] || 0), exp = rate > 0 ? r2(Math.min(base, a.limit || base) * rate / 100 * days / 365 - got) : 0; if (exp > 0 && dif <= exp * 1.3 + 1) add('intereses', `Tus intereses de ${days} días serían de unos ${pesos(exp)}.`, dif, { exacto: false, estimado: exp }); }
  const seen = new Set(); return out.filter(x => { const k = x.tipo + (x.tx || x.review || x.recur || x.texto); return !seen.has(k) && seen.add(k); }).sort((x, y) => y.exacto - x.exacto || ORDER.indexOf(x.tipo) - ORDER.indexOf(y.tipo) || String(y.date || '').localeCompare(String(x.date || '')));
}
const ORDER = ['por_revisar', 'fijo', 'intereses', 'entre_cuentas', 'ajuste', 'doble', 'dedo', 'al_reves', 'habitual', 'sobra', 'otra_cuenta'];

// Cobros que se repiten cada mes en esa cuenta y este mes no aparecen. No usa nada del banco
export function faltantes(s, acc, { asOf = todayStr() } = {}) {
  const by = new Map(), out = [], fixed = s.recurring.filter(r => r.active && !r.del).map(r => merchant({ desc: r.name })).filter(Boolean);
  for (const t of C.liveTx(s)) if (t.date > addDays(asOf, -220) && t.date <= asOf && t.acc === acc && ['gasto', 'ingreso'].includes(t.kind) && !t.recur && !(t.msi > 1)) { const k = merchant(t); if (k && !fixed.some(f => k.includes(f) || f.includes(k))) { const g = t.kind + '|' + k; by.has(g) ? by.get(g).push(t) : by.set(g, [t]); } }
  for (const l of by.values()) {
    l.sort((a, b) => a.date.localeCompare(b.date)); const step = l.slice(1).map((t, i) => diffDays(l[i].date, t.date)), u = l.at(-1), late = diffDays(u.date, asOf);
    if (l.length < 3 || !step.slice(-4).every(d => d >= 25 && d <= 36) || late < 36 || late > 62) continue; // más de dos meses: ya no se cobra
    const m = median(l.slice(-3).map(t => t.amt)); if (l.slice(-3).some(t => Math.abs(t.amt - m) > m * .25)) continue;
    out.push({ texto: `${name(u)} ${u.kind === 'gasto' ? 'se cobra' : 'llega'} cada mes y este no aparece (el último, el ${u.date}).`, amt: u.kind === 'gasto' ? -m : m, date: addDays(u.date, 30) });
  }
  return out;
}
// Una cuenta que usas seguido y lleva mucho sin registros
function silencio(s, a, asOf) {
  if (!['debito', 'credito', 'efectivo'].includes(a.type)) return null; const d = [...new Set(C.liveTx(s).filter(t => (t.acc === a.id || t.to === a.id) && t.date > addDays(asOf, -90) && t.date <= asOf && !patch(t) && t.sub !== 'inicial').map(t => t.date))].sort(); if (d.length < 8) return null;
  const steps = d.slice(1).map((x, i) => diffDays(d[i], x)), max = Math.max(7, 2 * Math.max(...steps)), n = diffDays(d.at(-1), asOf); return n > max ? n : null;
}
// Ajustes recientes que siguen sin explicación: cuadraron la cifra, pero el movimiento perdido sigue perdido
export function ajustes(s, acc, { asOf = todayStr(), dias = 90 } = {}) { const ok = R.cfg(s, 'ajustesVistos') || {}; return C.liveTx(s).filter(t => patch(t) && t.date > addDays(asOf, -dias) && t.date <= asOf && !ok[t.id] && effect(t, acc) && (t.acc === acc || t.kind !== 'transfer')).map(t => ({ tx: t.id, date: t.date, amt: effect(t, acc), rendimiento: t.kind === 'rendimiento', aclarado: t.kind === 'transfer' })).filter(x => !x.aclarado && !(x.rendimiento && creible(s, acc, x))); }
// "Rendimiento" para cuadrar es creíble si la tasa de la cuenta lo alcanza
function creible(s, acc, x) { const a = s.accounts.find(q => q.id === acc), rate = C.rateAt(a, x.date); if (!(rate > 0)) return false; const prev = C.liveTx(s).filter(t => t.kind === 'rendimiento' && t.acc === acc && t.date < x.date).map(t => t.date).sort().at(-1) || C.liveTx(s).filter(t => effect(t, acc)).map(t => t.date).sort()[0], base = Math.max(0, C.balances(s, prev)[acc] || 0, (C.balances(s, x.date)[acc] || 0) - x.amt); return x.amt <= base * rate / 100 * Math.max(1, diffDays(prev, x.date)) / 365 * 1.3 + 1; }
// "Ya lo revisé, no sé qué fue": deja de preguntar por ese ajuste. Devuelve cómo deshacerlo
export function ajusteVisto(s, tx, asOf = todayStr()) { const l = R.cfg(s, 'ajustesVistos') || {}, was = R.cfgDate(s, 'ajustesVistos'), live = new Set(s.tx.map(t => t.id)); R.setCfg(s, 'ajustesVistos', { ...Object.fromEntries(Object.entries(l).filter(([k]) => live.has(k))), [tx]: asOf }, asOf); return () => R.setCfg(s, 'ajustesVistos', l, was || asOf); }

// ---------- Para la pantalla ----------
export function datos(s, { asOf = todayStr(), desde = addDays(asOf, -7) } = {}) {
  const list = K.facts(s, { asOf }), by = new Map(list.map(f => [f.id, f])), luego = R.cfg(s, 'revisionLuego') || {}, bal = C.balances(s, asOf), cuentas = [];
  for (const a of s.accounts.filter(a => !a.archived)) {
    const f = by.get('saldo:' + a.id), h = a.type === 'inversion' ? [] : confirmadas(s, a.id, asOf), u = h.at(-1) || null, bueno = h.filter(x => !x.dif).at(-1) || null, dif = u ? u.dif : null, amt = r2(bal[a.id] || 0), moved = !u || C.liveTx(s).some(t => t.date > u.date && t.date <= asOf && effect(t, a.id)), age = u ? diffDays(u.date, asOf) : null;
    const pos = a.type === 'inversion' ? [] : explica(s, a.id, dif || 0, { asOf: u?.dif ? u.date : asOf, desde: bueno?.date || null }), tap = ajustes(s, a.id, { asOf }), quiet = silencio(s, a, asOf), why = [];
    // Solo lo que de verdad pide una acción. Una cuenta quieta que ya cuadraba no te quita tiempo
    if (dif) why.push(['diferencia', `Tu banco tenía ${pesos(Math.abs(u.amt))} el ${u.date} y Norte ${pesos(Math.abs(r2(u.amt - dif)))}: ${pesos(Math.abs(dif))} de diferencia.`]);
    if (a.type !== 'credito' && a.type !== 'inversion' && amt < -.005) why.push(['negativo', 'Quedó en negativo: falta un ingreso o sobra un cargo.']);
    if (tap.length) why.push(['ajuste', `${tap.length === 1 ? 'Un ajuste' : `${tap.length} ajustes`} por ${pesos(sum(tap, x => Math.abs(x.amt)))} ${tap.length === 1 ? 'cuadró' : 'cuadraron'} la cuenta sin explicar qué faltaba.`]);
    const wait = pos.filter(p => p.tipo === 'por_revisar' && p.review).length; if (wait) why.push(['por_revisar', `${wait} por revisar.`]);
    const fijo = pos.filter(p => ['fijo', 'habitual'].includes(p.tipo)); if (fijo.length) why.push(['falta', fijo[0].texto]);
    if (quiet) why.push(['silencio', `Llevas ${quiet} días sin registrar nada aquí, y sueles usarla más seguido.`]);
    if (a.type !== 'inversion' && !u && Math.abs(amt) >= SMALL) why.push(['nunca', 'Nunca se ha comparado con tu banco.']);
    if (u && !dif && age > OLD && (moved || age > OLD * 3)) why.push(['vieja', `Se comparó hace ${age} días.`]);
    const later = luego['saldo:' + a.id] > asOf && !dif;
    cuentas.push({ acc: a.id, name: a.name, type: a.type, state: f?.state || 'desconocido', why: why[0]?.[1] || (u ? `Cuadraba el ${u.date}.` : f?.why || ''), motivos: why.map(([k, texto]) => ({ k, texto })), norte: { amt, mostrar: a.type === 'credito' ? r2(-amt - unbilled(s, a, asOf)) : amt }, ultimo: u ? { amt: u.amt, date: u.date, cuadraba: !u.dif } : null, cuadro: bueno ? { amt: bueno.amt, date: bueno.date } : null, dif, ajustes: tap, revisar: !later && why.length > 0, posibles: pos.slice(0, 5), confirma: a.type !== 'inversion' });
  }
  const prio = c => (c.dif ? 1e9 + Math.abs(c.dif) : 0) + c.motivos.length * 1e6 + Math.abs(c.norte.amt); cuentas.sort((x, y) => y.revisar - x.revisar || prio(y) - prio(x) || x.acc.localeCompare(y.acc));
  // Las preguntas de siempre, sin las de saldos que no lo necesitan
  const no = new Set(cuentas.filter(c => !c.revisar).map(c => 'saldo:' + c.acc)), w = K.weekly(s, { asOf, list: list.filter(f => !no.has(f.id)) });
  return { asOf, desde, cuentas, revisar: cuentas.filter(c => c.revisar).length, preguntas: w.items, segundos: w.secs, faltan: w.left, confirmado: K.diagnosis(s, { asOf, list }).confirmed, impacto: impacto(s, { asOf, desde }) };
}

// amt: lo que ves en tu banco. En una tarjeta, lo que debes sin mensualidades futuras (negativo si tienes saldo a favor)
export function confirmaSaldo(s, acc, amt, { asOf = todayStr() } = {}) {
  const a = s.accounts.find(x => x.id === acc), v = amt === '' || amt == null ? NaN : +amt, no = e => ({ ok: false, errs: [e], dif: null, cuadra: false, posibles: [], deshacer: null });
  if (!a) return no('Esa cuenta no existe.'); if (a.type === 'inversion') return no('En tu casa de bolsa se revisan los títulos y el efectivo, no un saldo.'); if (!isFinite(v)) return no('Escribe el saldo que ves en tu banco.'); if (asOf > todayStr()) return no('La fecha no puede ser futura.');
  if (a.reported?.date > asOf) return no(`Ya confirmaste uno más reciente, del ${a.reported.date}.`);
  const antes = confirmadas(s, acc, asOf).filter(x => !x.dif && x.date <= asOf).at(-1), real = r2(a.type === 'credito' ? -v - unbilled(s, a, asOf) : v), dif = r2(real - (C.balances(s, asOf)[acc] || 0)), key = 'saldos:' + acc;
  const was = { rep: a.reported, conf: a.confirmed, l: R.cfg(s, key), at: R.cfgDate(s, key) }, now = C.now(), rep = { amt: real, date: asOf, at: now, ok: !dif };
  a.reported = rep; if (!dif) C.confirmBalance(s, acc, real, asOf); a.upd = now; R.setCfg(s, key, [...(was.l || []).filter(x => x.date !== asOf), { ...rep, v0: dif }].slice(-HIST), asOf);
  const put = (k, x) => { if (x === undefined) delete a[k]; else a[k] = x; };
  return { ok: true, errs: [], dif, cuadra: !dif, posibles: dif ? explica(s, acc, dif, { asOf, desde: antes?.date || null }).slice(0, 5) : [], deshacer: () => { put('reported', was.rep); put('confirmed', was.conf); a.upd = C.now(); R.setCfg(s, key, was.l || null, was.at || asOf); } };
}

// ---------- Impacto: decisiones y resultados de la semana ----------
// Junta el diario, las propuestas y lo que mide el motor. Las inversiones del diario se siguen ahí y no se suman a lo que Norte aportó
export function impacto(s, { asOf = todayStr(), desde = addDays(asOf, -7) } = {}) {
  const ps = I.proposals(s).filter(p => p.date <= asOf), medible = [];
  for (const p of ps.filter(p => p.applied)) { const ini = p.results.map(r => r.to).sort().at(-1), from = ini ? addDays(ini, 1) : p.applied.date, fin = addDays(p.applied.date, I.WINDOW), to = asOf < fin ? asOf : fin; if (diffDays(from, to) < 28) continue; const m = medir(s, p, from, to); medible.push({ id: p.id, title: p.title, from, to, ...m }); }
  return { contestar: ps.filter(p => p.status === 'pendiente').map(brief), vuelven: ps.filter(p => p.status === 'aplazada' && (p.answer.later || addDays(p.answer.date, 30)) <= asOf).map(brief), aplicar: ps.filter(p => p.status === 'aceptada' && !p.applied && !I.dejada(s, p.id)).map(brief), medir: medible, semana: { propuestas: ps.filter(p => p.date > desde).length, aceptadas: ps.filter(p => p.answer?.date > desde && p.status === 'aceptada').length, rechazadas: ps.filter(p => p.answer?.date > desde && p.status === 'rechazada').length, aplazadas: ps.filter(p => p.answer?.date > desde && p.status === 'aplazada').length }, valor: I.value(s, { asOf }) };
}
const brief = p => ({ id: p.id, title: p.title, date: p.date, net: p.benefit.net, certainty: p.benefit.certainty, nature: p.benefit.nature });
