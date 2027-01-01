// Cuentas y ahorro: ¿conviene dejar tu dinero donde está, moverlo o repartirlo? Usa los cálculos de optimizador.js
// (tasas, topes, impuestos y protección) y agrega lo que faltaba: cuentas de débito, riesgo por institución,
// concentración, liquidez que necesitas y un veredicto que puede ser "no cambies nada". No mueve dinero.
import * as C from './core.js';
import * as O from './optimizador.js';
import { cfg, wealth } from './rendimientos.js';
import { layers, spare } from './capas.js';
import { liquidez, amarra } from './liquidez.js';
import { activeLimits, exposures } from './riesgo.js';
const { r2, todayStr, addDays, diffDays, uid, now } = C;
const pos = n => Math.max(0, n), norm = t => C.normTxt(t || '').trim(), sum = (l, f) => r2(l.reduce((a, x) => a + f(x), 0));
const MX = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }), pesos = n => (n < 0 ? '−' : '') + '$' + MX.format(Math.abs(n));
const num = v => (v == null || v === '' || !isFinite(+v) ? null : +v), YMD = /^\d{4}-\d\d-\d\d$/;

// ---------- Riesgo por institución ----------
// La categoría de capitalización (1 a 4) la publica la CNBV: aquí se captura, no se calcula ni se adivina.
export const INST_TYPES = { banco: 'Banco', sofipo: 'SOFIPO', otra: 'Otra' };
export const INST_STALE = 120; // días
export const institutions = s => (s.wealth?.insts || []).filter(i => !i.del);
export const findInst = (s, name) => (name ? institutions(s).find(i => norm(i.name) === norm(name)) || null : null);
export function saveInst(s, x, id = null) {
  const n = { name: (x.name || '').trim(), type: Object.hasOwn(INST_TYPES, x.type) ? x.type : 'otra', category: num(x.category), capital: num(x.capital), overdue: num(x.overdue), asOf: x.asOf || null, url: (x.url || '').trim() || null, verified: x.verified || todayStr() }, e = [];
  if (!n.name) e.push('Escribe el nombre de la institución.');
  if (n.category != null && ![1, 2, 3, 4].includes(n.category)) e.push('La categoría va de 1 a 4.');
  if (n.overdue != null && !(n.overdue >= 0 && n.overdue <= 100)) e.push('La morosidad va de 0 a 100%.');
  if (n.url && !/^https:\/\//i.test(n.url)) e.push('El enlace debe empezar con https://');
  for (const d of [n.asOf, n.verified]) if (d && (!YMD.test(d) || d > todayStr())) e.push('Revisa las fechas: no pueden ser futuras.');
  const same = findInst(s, n.name); if (same && same.id !== id) e.push('Esa institución ya está registrada.');
  if (e.length) return { errs: [...new Set(e)] };
  const w = wealth(s), t = now(), old = id && (w.insts || []).find(i => i.id === id), r = { ...n, id: old ? id : uid(), at: old?.at || t, upd: Math.max(t, (old?.upd || 0) + 1) };
  w.insts = old ? w.insts.map(i => (i.id === id ? r : i)) : [...(w.insts || []), r];
  return { errs: [], inst: r };
}
export function removeInst(s, id) { const w = wealth(s), t = now(); w.insts = (w.insts || []).map(i => (i.id === id ? { ...i, del: t, upd: Math.max(t, (i.upd || 0) + 1) } : i)); }
export function assess(s, name, asOf = todayStr()) {
  const i = findInst(s, name);
  if (!i || i.category == null) return { level: 'sin_dato', inst: i, why: `No has registrado la categoría de capitalización de ${name || 'esta institución'}.` };
  if (i.category > 1) return { level: 'alerta', inst: i, why: `${i.name} está en categoría ${i.category} de capitalización: la CNBV aplica medidas correctivas desde la categoría 2.` };
  const d = i.asOf || i.verified, age = diffDays(d, asOf);
  return age > INST_STALE ? { level: 'viejo', inst: i, why: `El dato de ${i.name} es de hace ${age} días.` } : { level: 'ok', inst: i, why: `${i.name} está en categoría 1 de capitalización.` };
}

// ---------- Dinero de una cuenta de débito que nunca usas ----------
// Saldo más bajo de los últimos 90 días: lo que ha estado ahí sin tocarse.
export function floor(s, accId, asOf = todayStr(), days = 90) {
  const tx = C.liveTx(s).filter(t => (t.acc === accId || t.to === accId) && t.date <= asOf), first = tx.map(t => t.date).sort()[0], from = addDays(asOf, -days);
  if (!first || first > from) return null; // historia insuficiente
  let b = C.balances(s, from)[accId] || 0, low = b;
  const by = {}; for (const t of tx) if (t.date > from) by[t.date] = 1;
  for (const d of Object.keys(by).sort()) { b = C.balances(s, d)[accId] || 0; low = Math.min(low, b); }
  return pos(r2(low));
}

// ---------- Revisión ----------
export const VERDICTS = {
  vacio: 'No hay dinero que revisar', falta_informacion: 'Falta información para comparar', conservar: 'No cambies nada', por_confirmar: 'Con lo registrado no conviene moverlo, pero hay tasas por confirmar',
  proteger: 'Revisa dónde está: hay un riesgo que se puede bajar', mover: 'Te convendría moverlo a un solo lugar', combinar: 'Te convendría repartirlo', confirmar: 'Podría convenirte, pero primero confirma los datos'
};
export const POOLS = { patrimonio: 'Capital patrimonial', ahorro: 'Ahorro personal', cotidiano: 'Dinero de todos los días que no usas' };
const LEVEL = o => (o.guarantee ? O.GUARANTEES[o.guarantee].level : null), insured = o => ['ipab', 'prosofipo'].includes(o.guarantee);
// Una promoción propia ya vencida paga lo que dijiste que pagaría después
const alive = (o, asOf) => (o.promoEnd && o.promoEnd < asOf ? { ...o, rate: o.rateAfter, promoEnd: null, limit: o.rateAfter == null ? o.limit : null, expired: true } : o);
const same = (a, b) => norm(a.name) === norm(b.name) && norm(a.inst) === norm(b.inst);

// hold: { cuenta: monto } que por ahora se queda donde está (una promoción que hoy paga más). Ocupa su lugar, pero no se reparte
export function review(s, { days = 365, asOf = todayStr(), hold = {} } = {}) {
  const m = O.marketOf(s), lay = layers(s, asOf), all = O.options(s), prods = all.filter(o => !o.own), bal = C.balances(s, asOf), vals = C.accountValues(s, asOf);
  const minYear = r2((cfg(s, 'minGain', 0) || 0) * 12), min = Math.max(minYear * days / 365, 0.01), act = activeLimits(s), cap = act?.usable ? act.values.maxInst : null, x = exposures(s, asOf);
  // Depósitos asegurados por institución y tipo de seguro, contando todas tus cuentas
  // Un depósito sin protección indicada cuenta contra el tope de cualquier seguro de esa institución: es lo prudente
  const dep = {}, place = o => norm(o.inst || o.name), key = o => place(o) + '|' + (o.guarantee || '?'), counts = o => insured(o) || !o.guarantee, put0 = (o, v) => { if (counts(o)) dep[key(o)] = r2((dep[key(o)] || 0) + v); };
  const shares = (q, o) => place(q) === place(o) && (q.guarantee === o.guarantee || !q.guarantee), held = (d, o) => r2((d[key(o)] || 0) + (d[place(o) + '|?'] || 0));
  const live = s.accounts.filter(a => !a.archived && ['debito', 'ahorro'].includes(a.type));
  // Un requisito mensual recién empezado el mes no es un incumplimiento: si lo cumpliste el mes pasado, se supone que sigue igual
  const kept = a => (a.req && a.reqMonth === C.prevMonth(C.monthOf(asOf)) ? { reqOk: true } : {});
  const asOpt = a => { const o = { ...alive(O.fromAccount(s, a), asOf), ...kept(a) }; return a.type === 'debito' && o.rate == null ? { ...o, rate: 0, tax: o.tax || 'exento', assumed: true } : o; };
  const mine = new Map(live.map(a => [a.id, asOpt(a)])); for (const a of live) put0(mine.get(a.id), pos(bal[a.id] || 0));
  const unprotected = live.filter(a => !a.guarantee && pos(bal[a.id] || 0) >= 1).map(a => ({ id: a.id, name: a.name, amount: pos(bal[a.id]) }));
  const used = {}, out = [], ownAll = [...mine.values()]; const liq = liquidez(s, { asOf }), traba = amarra(liq); let lock = act?.usable || traba > 0 ? pos(r2(spare(lay) - Math.max(act?.usable ? act.values.liquidMin || 0 : 0, traba))) : Infinity; // lo que puede dejar de estar a la mano sin romper tu mínimo aprobado
  const plansEmergency = lay.rows.some(r => r.purpose === 'emergencia');

  // fresh: solo destinos con todo vigente. Se usa cuando lo mejor depende de un dato por confirmar pero hay algo bueno que no
  const plan = (block, fresh) => {
    let hoyLibre = liq.hoy; const daily = block === 'cotidiano', accs = live.filter(a => a.block === block && (daily || a.type === 'ahorro')), notes = [], missing = [], locked = [], cur = [];
    for (const a of accs) {
      const o = mine.get(a.id); let v = pos(bal[a.id] || 0); if (v < 1) continue;
      if (daily) {
        const f = floor(s, a.id, asOf); if (f == null) { notes.push(`Aún no hay 90 días de historia en ${a.name} para saber qué parte no usas.`); continue; }
        // Tampoco cuenta lo que ya tiene destino: pagos de tarjetas, gastos fijos o compromisos
        // Y nunca más de lo que sobra hoy sin contar ingresos que todavía no llegan
        v = r2(Math.min(f, hoyLibre, sum(lay.rows.filter(r => r.acc === a.id && r.purpose === 'cotidiano'), r => r.amt))); hoyLibre = r2(hoyLibre - Math.max(0, v)); if (v < 1) continue;
      }
      if (o.termDays > 0) { locked.push({ o, amount: v }); continue; }
      if (hold[a.id]) { v = pos(r2(v - hold[a.id])); if (v < 1) continue; }
      // El resto de esa cuenta también ocupa el tope: cuenta aparte, no desaparece
      const rest = pos(r2((bal[a.id] || 0) - v)), own = rest > 0 ? { ...o, held: rest } : o;
      cur.push({ o: own, amount: v });
      if (o.assumed) notes.push(`${a.name} se cuenta sin rendimiento: si te paga algo, regístralo.`);
      if (o.req && o.reqOk === false && o.rateNoReq == null) missing.push(`si ya cumples el requisito de ${a.name} (${o.req}) o qué tasa paga sin cumplirlo`);
      if (o.rate == null) missing.push(o.expired ? `qué tasa paga ${a.name} desde que terminó su promoción` : `la tasa de ${a.name}`);
      else if (o.promoEnd && o.rateAfter == null && diffDays(asOf, o.promoEnd) < days) missing.push(`qué tasa pagará ${a.name} después del ${o.promoEnd}`);
      if (o.limit && v + rest > o.limit && o.rateOver == null) missing.push(`qué gana ${a.name} arriba de ${pesos(o.limit)}`);
    }
    const amount = sum(cur, c => c.amount); if (!amount && !locked.length && !notes.length) return;
    const pool = { block, amount, current: cur, locked, notes, missing, confirm: [], conds: [], skipped: [], moves: [], reasons: [] };
    out.push(pool);
    if (!amount) { pool.verdict = 'vacio'; return; }
    // Lo que debe seguir disponible: fondo de emergencia, compromisos, metas y lo reservado. Si no has definido un fondo, no se propone nada a plazo.
    const ids = new Set([...cur.map(c => c.o.acc), ...accs.filter(a => hold[a.id]).map(a => a.id)]), firm = sum(lay.rows.filter(r => ids.has(r.acc) && r.liquid && !['libre', 'cotidiano'].includes(r.purpose)), r => r.amt), keep = cfg(s, 'liquidKeep'), stay = accs.reduce((t, a) => t + (hold[a.id] || 0), 0);
    pool.liquid = daily ? amount : Math.min(amount, Math.max(pos(r2(firm - stay)), keep == null ? (plansEmergency ? 0 : amount) : pos(r2(keep - stay)), pos(r2(amount - lock))));
    if (!daily && !plansEmergency && keep == null) notes.push('Como no has definido tu fondo de emergencia, no se propone nada a plazo ni que pueda bajar.');
    // Opciones: tus cuentas de este bloque y los instrumentos registrados
    const list = cur.map(c => c.o).filter(o => o.rate != null);
    if (daily) for (const o of ownAll) if (o.block === 'ahorro' && !o.termDays && o.rate > 0) addDest(o, r2(o.balance + (used[o.id] || 0)));
    for (const a of accs) { const o = mine.get(a.id); if (!daily && !o.termDays && o.rate != null && !list.some(q => q.id === o.id)) addDest(o, hold[a.id] ? r2(o.balance + (used[o.id] || 0)) : 0); }
    for (const o of prods) if (!ownAll.some(q => same(q, o))) addDest(o, used[o.id] || 0);
    function addDest(o, taken) {
      const why = !o.guarantee ? 'no has indicado qué protección tiene' : o.guarantee === 'ninguna' ? 'no tiene seguro de depósito: puedes compararlo, pero no se propone' : o.rate == null ? 'no tiene tasa' : o.promoEnd && o.promoEnd < asOf ? 'su promoción ya terminó' : o.req && o.reqOk !== true && !(o.reqOk === false && o.rateNoReq != null) ? `no has confirmado su requisito: ${o.req}` : o.termDays > days ? 'su plazo es mayor a un año' : fresh && (O.isStale(o, asOf) || o.guarantee === 'prosofipo' && assess(s, o.inst || o.name, asOf).level !== 'ok') ? 'falta confirmar sus datos' : assess(s, o.inst || o.name, asOf).level === 'alerta' && o.guarantee !== 'gobierno' ? assess(s, o.inst || o.name, asOf).why : null;
      if (why) { if (!pool.skipped.some(k => k.o.id === o.id)) pool.skipped.push({ o, why }); return; }
      // Lo que ya ocupa ese lugar (tuyo o de un bloque anterior) se lleva aparte: el tope es uno solo para todos
      if (o.limit && o.limit - taken < 1 && !(o.rateOver > 0)) { if (!pool.skipped.some(k => k.o.id === o.id)) pool.skipped.push({ o, why: 'su tope ya está ocupado' }); return; }
      list.push(taken > 0 ? { ...o, held: taken, soon: used[o.id] || 0 } : o);
    }
    // Cuánto cabe en cada lugar sin pasar del monto protegido ni del máximo por institución que hayas aprobado
    const base = { ...dep }; for (const c of cur) if (counts(c.o)) base[key(c.o)] = pos(r2(base[key(c.o)] - c.amount));
    const inPool = {}; for (const c of cur) { const k = norm(c.o.inst || c.o.name); inPool[k] = r2((inPool[k] || 0) + c.amount); }
    const instOut = o => { const k = norm(o.inst || o.name), e = Object.entries(x.inst).filter(([n]) => norm(n) === k).reduce((t, [, v]) => t + v, 0); return pos(r2(e - (inPool[k] || 0))); };
    const placedAt = (put, f) => { let t = 0; for (const [q, v] of put) if (f(q)) t += v; return t; };
    const alert = o => o.guarantee !== 'gobierno' && assess(s, o.inst || o.name, asOf).level === 'alerta';
    const roomFor = (o, put) => {
      if (alert(o)) return 0;
      // Sin seguro, o sin saberlo, no se agrega ni un peso: solo puede quedarse lo que ya está
      const cov = O.coverage(o.guarantee, m); let r = !o.guarantee || o.guarantee === 'ninguna' ? sum(cur.filter(c => c.o === o), c => c.amount) - (put.get(o) || 0) : Infinity;
      // Lo que se queda sin protección indicada, más lo que ya se puso con seguro ahí, no debe aumentar el exceso
      if (!o.guarantee) for (const q of put.keys()) if (insured(q) && place(q) === place(o) && O.coverage(q.guarantee, m) != null) r = Math.min(r, Math.max(O.coverage(q.guarantee, m), before(q)) - held(base, q) - placedAt(put, z => shares(z, q)));
      if (insured(o) && cov != null) r = cov - held(base, o) - placedAt(put, q => shares(q, o));
      if (block === 'patrimonio' && cap != null && o.guarantee !== 'gobierno') r = Math.min(r, cap / 100 * x.P - instOut(o) - placedAt(put, q => q.guarantee !== 'gobierno' && norm(q.inst || q.name) === norm(o.inst || o.name)));
      return r2(r);
    };
    // Todo en la misma base: después de impuestos solo si se sabe el dato de todas las opciones en juego
    const gains = rows => { const e = rows.map(r => ({ ...r, e: O.earn(r.o, r.amount, days, m, asOf) })); return { rows: e, net: e.every(r => r.e.net != null) ? sum(e, r => r.e.net) : null, gross: e.every(r => r.e.gross != null) ? sum(e, r => r.e.gross) : null }; };
    const risks = rows => {
      const l = []; const put = new Map(rows.map(r => [r.o, r.amount])), seen = new Set();
      for (const r of rows) {
        const cov = O.coverage(r.o.guarantee, m);
        if (insured(r.o) && cov != null && !seen.has(key(r.o))) { seen.add(key(r.o)); const over = r2(held(base, r.o) + placedAt(put, q => shares(q, r.o)) - cov); if (over > 0.01) l.push({ type: 'proteccion', amount: over, text: `${pesos(over)} quedan arriba del monto protegido en ${r.o.inst || r.o.name}.` }); }
        if (alert(r.o)) l.push({ type: 'institucion', amount: r.amount, text: assess(s, r.o.inst || r.o.name, asOf).why });
        if (block === 'patrimonio' && cap != null && r.o.guarantee !== 'gobierno') { const k = norm(r.o.inst || r.o.name), over = r2(instOut(r.o) + placedAt(put, q => q.guarantee !== 'gobierno' && norm(q.inst || q.name) === k) - cap / 100 * x.P); if (over > 0.01 && !seen.has('c' + k)) { seen.add('c' + k); l.push({ type: 'concentracion', amount: over, text: `${r.o.inst || r.o.name} pasa del ${cap}% por institución que aprobaste.` }); } }
      }
      return l;
    };
    const mk = (id, rows) => ({ id, rows: rows.filter(r => r.amount > 0), risks: risks(rows) });
    // Si una institución ya rebasa su seguro, no debe recibir dinero de fuera: se recorta lo que exceda a lo que ya había ahí
    const before = o => r2(held(base, o) + sum(cur.filter(c => shares(c.o, o)), c => c.amount));
    const spread = (use, cut = {}, tries = 0) => {
      const q = O.split(s, { amount, days, list: use, liquidMin: pool.liquid, needReq: false, maxFor: (o, p) => roomFor(o, p) - Math.max(insured(o) ? cut[key(o)] || 0 : 0, cut['i|' + norm(o.inst || o.name)] || 0), liquidVar: true }), put = new Map(q.rows.map(r => [r.o, r.amount]));
      // Lo que no cabe en ningún lugar mejor se queda donde está
      let left = q.unallocated; for (const c of [...cur].sort((a, b) => !a.o.guarantee - !b.o.guarantee)) { if (left <= 0) break; const o = c.o, v = Math.min(left, pos(r2(c.amount - (put.get(o) || 0)))); if (v > 0) { put.set(o, r2((put.get(o) || 0) + v)); left = r2(left - v); } }
      const more = [...put.keys()].find(o => insured(o) && O.coverage(o.guarantee, m) != null && held(base, o) + placedAt(put, z => shares(z, o)) > Math.max(O.coverage(o.guarantee, m), before(o)) + 0.01);
      if (more && tries < 8) return spread(use, { ...cut, [key(more)]: r2((cut[key(more)] || 0) + held(base, more) + placedAt(put, z => shares(z, more)) - Math.max(O.coverage(more.guarantee, m), before(more))) }, tries + 1);
      // Lo que no cupo en otro lado y se queda también cuenta para tu máximo por institución
      const k0 = o => norm(o.inst || o.name), capOver = o => (block !== 'patrimonio' || cap == null || o.guarantee === 'gobierno' ? 0 : r2(instOut(o) + placedAt(put, q => q.guarantee !== 'gobierno' && k0(q) === k0(o)) - Math.max(cap / 100 * x.P, instOut(o) + (inPool[k0(o)] || 0)))), full = !more && [...put.keys()].find(o => capOver(o) > 0.01);
      if (full && tries < 8) return spread(use, { ...cut, ['i|' + k0(full)]: r2((cut['i|' + k0(full)] || 0) + capOver(full)) }, tries + 1);
      if (more || full) return mk('reparto', cur); // no se logró repartir sin aumentar el exceso: todo se queda donde está
      return mk('reparto', [...put].map(([o, v]) => ({ o, amount: v })));
    };
    const now0 = mk('hoy', cur), singles = list.filter(o => roomFor(o, new Map()) >= amount && !(o.min && amount + (o.held || 0) - (o.soon || 0) < o.min) && !((o.termDays > 0 || o.variable) && pool.liquid > 0)).map(o => mk('una', [{ o, amount }]));
    let combo = spread(list), keep1 = list, plans = [now0, ...singles, combo]; for (const p of plans) Object.assign(p, gains(p.rows));
    const taxed = plans.every(p => p.net != null), val = p => (taxed ? p.net : p.gross) ?? 0;
    // Quita del reparto los lugares que casi no aportan: cada cuenta más es trabajo y otra contraseña
    const wide = combo;
    for (let again = !missing.length; again;) {
      again = false;
      for (const r of combo.rows.filter(r => !cur.some(c => c.o === r.o))) { const fewer = keep1.filter(o => o !== r.o), p = spread(fewer); Object.assign(p, gains(p.rows)); if (val(combo) - val(p) < min && p.risks.length <= combo.risks.length) { combo = p; keep1 = fewer; again = true; break; } }
    }
    const one = singles.sort((a, b) => val(b) - val(a))[0] || null;
    Object.assign(pool, { afterTax: taxed, now: now0, one, combo, plans: [now0, one, combo].filter(Boolean) });
    for (const p of pool.plans) { p.gain = val(p); p.diff = r2(val(p) - val(now0)); p.yearly = r2(p.diff * 365 / days); p.monthly = r2(p.yearly / 12); }
    if (missing.length) { pool.pick = now0; pool.verdict = 'falta_informacion'; pool.reasons.push(`Falta saber ${missing.join('; ')}.`); return; }
    // Lo que pagaría más y no se consideró porque falta confirmarlo: se dice, no se calla
    const top = Math.max(0, ...cur.map(c => c.o.rate || 0)); pool.unseen = pool.skipped.filter(k => (!k.o.guarantee || k.o.req && k.o.reqOk !== true) && !(k.o.rate <= top)).map(k => `No se consideró ${k.o.name}: ${k.why}.`);
    const bad = l => sum(l, r => r.amount), safer = p => p && bad(p.risks) < bad(now0.risks) - 0.01;
    let pick = now0, protect = false;
    if (bad(now0.risks) > 0) { const c = [one, combo].filter(safer).sort((a, b) => bad(a.risks) - bad(b.risks) || (Math.abs(val(b) - val(a)) < min ? a.rows.length - b.rows.length : val(b) - val(a)))[0]; if (c) { pick = c; protect = true; } }
    if (!protect) { if (one && one.diff >= min) pick = one; if (combo.diff >= min && val(combo) - val(pick) >= min) pick = combo; }
    pool.pick = pick; pool.risks = now0.risks;
    for (const r of now0.risks) pool.reasons.push(r.text);
    if (pick === now0) {
      const b = [one, combo].filter(Boolean).sort((a, c) => val(c) - val(a))[0];
      pool.verdict = 'conservar';
      pool.reasons.push(!b || b.diff <= 0.01 ? 'Con lo que tienes registrado, no hay un lugar que te deje más en condiciones aceptables.' : `La mejor alternativa dejaría ${pesos(b.monthly)} más al mes: menos de los ${pesos(minYear / 12)} que pusiste como mínimo.`);
      const all0 = r2(val(wide) - val(now0)); if (all0 >= min && (!b || b.diff < min)) pool.reasons.push(`Repartirlo en ${wide.rows.length} lugares dejaría ${pesos(r2(all0 * 365 / days / 12))} más al mes en total, pero cada uno por separado aporta menos que tu mínimo.`);
      
      pool.reasons.push(...pool.unseen);
      if (now0.risks.length) pool.reasons.push('No hay registrada una alternativa que baje ese riesgo.');
      // Con tasas vencidas no se puede afirmar que lo mejor sea no hacer nada
      const old = [...new Map([...cur.map(c => c.o), ...list].filter(o => !o.assumed && O.isStale(o, asOf)).map(o => [o.id, o])).values()];
      pool.confirm = old.map(o => `Confirma la tasa de ${o.name}${o.verified ? ` (la verificaste hace ${diffDays(o.verified, asOf)} días)` : ' (no tiene fecha de verificación)'}.`);
      // Sin el dato de ISR, una opción que retiene y otra que no podrían cambiar de lugar
      const taxes = new Set(list.filter(o => !o.assumed).map(o => o.tax || '')); if (!taxed && list.some(o => !cur.some(c => c.o === o)) && (taxes.size > 1 || taxes.has(''))) pool.confirm.push('Falta un dato de impuestos: la comparación es antes de ISR y podría cambiar.');
      if (pool.confirm.length) pool.verdict = 'por_confirmar';
    } else {
      // Movimientos de lo que baja a lo que sube
      const want = new Map(pick.rows.map(r => [r.o.id, r])), give = cur.map(c => ({ o: c.o, v: pos(r2(c.amount - (want.get(c.o.id)?.amount || 0))) })).filter(g => g.v > 0);
      const get = pick.rows.map(r => ({ o: r.o, v: pos(r2(r.amount - (cur.find(c => c.o.id === r.o.id)?.amount || 0))) })).filter(g => g.v > 0);
      for (const g of get) for (const f of give) { const v = r2(Math.min(g.v, f.v)); if (v > 0) { pool.moves.push({ from: f.o, to: g.o, amount: v }); g.v = r2(g.v - v); f.v = r2(f.v - v); } }
      for (const p of pick.rows) if (get.some(g => g.o.id === p.o.id)) { for (const n of p.e.notes) if (!/antes de impuestos/.test(n)) pool.conds.push(`${p.o.name}: ${n}`); }
      for (const o of new Set(pool.moves.map(v => v.to))) {
        const src = pool.moves.filter(v => v.to === o).map(v => v.from), a = assess(s, o.inst || o.name, asOf);
        if (o.termDays > 0) pool.conds.push(`${o.name}: queda ${o.termDays} días a plazo.`);
        if (o.promoEnd) pool.conds.push(`${o.name}: la tasa termina el ${o.promoEnd}.`);
        if (o.min) pool.conds.push(`${o.name}: pide mínimo ${pesos(o.min)}.`);
        if (o.req) pool.conds.push(`${o.name}: seguir cumpliendo "${o.req}".`);
        if (src.some(f => !f.guarantee)) pool.conds.push(`No has indicado la protección de ${src.filter(f => !f.guarantee).map(f => f.name).join(' ni de ')}: no se puede saber si al mover quedas más o menos protegido.`);
        if (LEVEL(o) != null && src.some(f => LEVEL(f) != null && LEVEL(o) < LEVEL(f))) pool.conds.push(`${o.name}: tiene menor protección que donde está hoy.`);
        if (O.isStale(o, asOf)) pool.confirm.push(`Confirma que la tasa de ${o.name} siga vigente${o.verified ? ` (la verificaste hace ${diffDays(o.verified, asOf)} días)` : ''}.`);
        if (insured(o) && O.coverage(o.guarantee, m) == null) pool.confirm.push('Agrega el valor de la UDI en Parámetros para saber cuánto queda protegido.');
        if (!['ipab', 'gobierno'].includes(o.guarantee) && !o.variable && a.level !== 'ok') pool.confirm.push(a.why + ' Revísala en la CNBV antes de mover dinero ahí.');
      }
      for (const f of new Set(pool.moves.map(v => v.from))) if (!f.assumed && O.isStale(f, asOf)) pool.confirm.push(`Confirma la tasa que hoy te paga ${f.name}.`);
      if (!taxed) pool.confirm.push('Falta un dato de impuestos: la diferencia está calculada antes de ISR.');
      pool.confirm = [...new Set(pool.confirm)]; pool.conds = [...new Set(pool.conds)];
      pool.change = protect ? 'proteger' : pick.rows.length > 1 ? 'combinar' : 'mover';
      pool.verdict = pool.confirm.length && !protect ? 'confirmar' : pool.change;
      const aged = list.filter(o => !o.assumed && O.isStale(o, asOf) && !pick.rows.some(r => r.o === o) && !cur.some(c => c.o === o)); if (aged.length) pool.reasons.push(`También se comparó con tasas vencidas de ${aged.map(o => o.name).join(', ')}: si cambiaron, podría haber una opción mejor.`);
      if (protect && pick.diff < 0) pool.reasons.push(`Bajar ese riesgo te costaría ${pesos(-pick.yearly)} al año.`);
      for (const r of pick.risks) pool.reasons.push('Aun así: ' + r.text);
      // Lo recomendado ocupa espacio para el siguiente bloque. Lo que se LIBERARÍA no se usa: quizá no hagas ese cambio, y otro consejo
      // que cuente con ese hueco te dejaría arriba del tope o del seguro. Cuando lo muevas, el espacio aparecerá solo.
      for (const v of pool.moves) { put0(v.to, v.amount); used[v.to.id] = r2((used[v.to.id] || 0) + v.amount); if (!daily && (v.to.termDays > 0 || v.to.variable)) lock = pos(r2(lock - v.amount)); }
    }
  };
  for (const block of ['patrimonio', 'ahorro', 'cotidiano']) {
    const n = out.length, was = [{ ...dep }, { ...used }, lock], undo = () => { out.length = n; for (const [o, w] of [[dep, was[0]], [used, was[1]]]) { for (const k in o) delete o[k]; Object.assign(o, w); } lock = was[2]; };
    plan(block, false); const p = out[n]; if (!p?.change || p.change === 'proteger' || !p.confirm.length) continue;
    undo(); plan(block, true); const q = out[n]; if (!q.change || q.change === 'proteger' || q.confirm.length) { undo(); plan(block, false); continue; }
    // Lo vigente se prefiere solo si vale la pena después de pagar el costo de moverlo
    if (q.pick.yearly - (cfg(s, 'moveCost') || 0) * q.moves.length < Math.max(minYear, 0.01)) { undo(); plan(block, false); continue; }
    const more = r2(p.pick.yearly - q.pick.yearly); if (more > 0.01) q.reasons.push(`Si confirmas ${[...new Set(p.moves.map(v => v.to).filter(o => !q.moves.some(w => w.to.id === o.id)).map(o => o.name))].join(' y ') || 'las tasas vencidas'}, podrías ganar unos ${pesos(more)} más al año.`);
  }
  // Concentración de todo tu dinero (sin negocio ni deudas), por institución
  const conc = {}; let tot = 0;
  for (const a of s.accounts) if (!a.archived && a.type !== 'credito' && ['cotidiano', 'ahorro', 'patrimonio'].includes(a.block) && a.type !== 'efectivo') { const v = pos(vals[a.id].value), n = (a.inst || a.name).trim(), k = norm(n); (conc[k] ||= { name: n, v: 0 }).v += v; tot += v; }
  const places = Object.values(conc).filter(c => c.v > 0).map(c => ({ name: c.name, amount: r2(c.v), pct: tot ? r2(c.v / tot * 100) : 0, risk: assess(s, c.name, asOf) })).sort((a, b) => b.amount - a.amount);
  const change = out.filter(p => p.pick && p.pick !== p.now), rank = ['falta_informacion', 'proteger', 'confirmar', 'combinar', 'mover', 'por_confirmar', 'conservar', 'vacio'];
  return { asOf, days, pools: out, places, unprotected, cap, minYear, market: m, yearly: sum(change.filter(p => p.change !== 'proteger'), p => p.pick.yearly), verdict: rank.find(v => out.some(p => p.verdict === v)) || 'vacio' };
}
