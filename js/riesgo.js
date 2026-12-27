// Perfil y límites de riesgo. La app nunca elige un límite: propone preguntas, muestra pesos,
// avisa contradicciones y solo usa lo que la persona aprobó.
//  · Disposición = lo que toleras sin perder la calma (lo dices tú).
//  · Capacidad   = lo que puedes perder sin tocar lo que necesitas (se calcula con tus datos).
//  Manda la menor de las dos.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import { layers, spare } from './capas.js';
const { r2, todayStr, addDays, diffDays, uid, now, monthOf, prevMonth } = C;
const sum = (a, f = x => x) => r2(a.reduce((x, y) => x + f(y), 0));
const pos = n => Math.max(0, n);
const $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });

// up: true si un número mayor significa aceptar MÁS riesgo
export const FIELDS = {
  lossIdea: { label: 'Pérdida máxima en una inversión', u: '$', up: true, req: true },
  lossTotal: { label: 'Pérdida máxima de todo el portafolio', u: '$', up: true, req: true },
  riskCapital: { label: 'Capital que puede estar en inversiones que suben y bajan', u: '$', up: true, req: true },
  essential: { label: 'Gastos indispensables al mes', u: '$', up: false, req: true },
  emergencyMonths: { label: 'Meses de fondo de emergencia', u: 'meses', up: false, req: true },
  liquidMin: { label: 'Liquidez mínima, aparte del fondo de emergencia', u: '$', up: false, req: true },
  neededSoon: { label: 'Dinero de tu patrimonio que usarás en 3 años o menos', u: '$', up: false, req: true },
  horizon: { label: 'Años que puedes dejar invertido el resto', u: 'años', up: true, req: true },
  preserveNominal: { label: 'Patrimonio que quieres conservar en pesos', u: '$', up: false },
  preserveReal: { label: 'Patrimonio cuyo poder de compra quieres conservar', u: '$', up: false },
  maxCompany: { label: 'Máximo en una empresa, contando ETFs', u: '%', up: true },
  maxSector: { label: 'Máximo en un sector', u: '%', up: true },
  maxInstrument: { label: 'Máximo en un instrumento', u: '%', up: true },
  maxInst: { label: 'Máximo en una institución', u: '%', up: true },
  maxFx: { label: 'Máximo expuesto al dólar', u: '%', up: true },
  maxBusiness: { label: 'Máximo total puesto en negocios', u: '$', up: true }
};
export const WAIT_DAYS = 7, VALID_DAYS = 365, STALE_PRICE = 5;
const looser = (f, a, b) => { const L = FIELDS[f].up ? Infinity : 0, x = a ?? L, y = b ?? L; return x === y ? 0 : (y > x) === FIELDS[f].up ? 1 : -1; };

// ---------- Tipo, sector y moneda de cada inversión (los dices tú) ----------
export const KINDS = { accion: 'Acción de una empresa', etf_amplio: 'ETF amplio (cientos de empresas)', etf_tema: 'ETF de un sector o tema', fibra: 'FIBRA o REIT', cripto: 'Criptomoneda', otro: 'Otro' };
export const isFund = k => k === 'etf_amplio' || k === 'etf_tema';
// Supuestos de una caída. No son pronósticos: sirven para preguntar "¿y si sale muy mal?"
export const STRESS = {
  fuerte: { name: 'Baja fuerte', why: 'Acciones −50%, ETF amplio −35%, dólar −10%', k: { accion: .5, etf_amplio: .35, etf_tema: .5, fibra: .5, cripto: .75, otro: .5 }, fx: .1, dep: 0 },
  severa: { name: 'Todo sale muy mal a la vez', why: 'Una empresa puede valer cero, ETF amplio −50%, dólar −20% y falla lo que no tiene seguro', k: { accion: 1, etf_amplio: .5, etf_tema: 1, fibra: 1, cripto: 1, otro: 1 }, fx: .2, dep: 1 }
};
export const metaOf = (s, tk) => { const m = R.cfg(s, 'meta:' + tk), cls = s.assets[tk]?.cls; return { kind: m?.kind || (cls === 'etf' ? null : 'accion'), sector: m?.sector || null, usd: m?.usd ?? null }; };
export const setMeta = (s, tk, m) => R.setCfg(s, 'meta:' + tk, { kind: m.kind || null, sector: (m.sector || '').trim() || null, usd: m.usd ?? null });
// Fracción que se pierde. null = falta clasificarla
export function severity(m, scn = 'severa') {
  const x = STRESS[scn]; if (!m.kind) return null;
  const k = x.k[m.kind]; if (k === 1) return 1;
  return m.usd == null ? null : r4(1 - (1 - k) * (m.usd ? 1 - x.fx : 1));
}
const r4 = n => Math.round(n * 1e4) / 1e4;

// Mismo sector o institución aunque cambien mayúsculas, acentos o espacios
const norm = x => C.normTxt(x).trim().replace(/\s+/g, ' ');
const slot = (o, name) => Object.keys(o).find(k => norm(k) === norm(name)) ?? String(name).trim();
export const at = (o, name) => (name == null ? 0 : o[slot(o, name)] || 0);
const plus = (o, name, v) => { const k = slot(o, name); o[k] = r2((o[k] || 0) + v); };

// ---------- Exposición y caída simultánea ----------
export function exposures(s, asOf = todayStr()) {
  const P = C.blockTotals(s, asOf).patrimonio, v = C.accountValues(s, asOf), missing = [], company = {}, sector = {}, instrument = {}, inst = {};
  const list = Object.values(C.holdings(s, asOf)).filter(p => p.qty > 0 && s.accounts.find(a => a.id === p.acc)?.block !== 'negocio').map(p => {
    const cash = p.ticker === C.CASH_USD || s.assets[p.ticker]?.cls === 'efectivo', m = cash ? { kind: 'efectivo', usd: true } : metaOf(s, p.ticker);
    const old = d => !d || diffDays(d, asOf) > STALE_PRICE;
    if (p.value == null) missing.push({ t: p.ticker, k: 'precio', msg: `Falta el precio de ${p.ticker}.` });
    else if ((!cash && old(p.priceDate)) || (p.cur === 'USD' && old(s.fx.USD?.date))) missing.push({ t: p.ticker, k: 'viejo', msg: `El precio o el dólar de ${p.ticker} tiene más de ${STALE_PRICE} días.` });
    return { ticker: p.ticker, acc: p.acc, name: s.assets[p.ticker]?.name || p.ticker, value: p.value ?? p.cost, cash, ...m };
  });
  let usd = 0, usdUnknown = 0, secUnknown = 0, risky = 0;
  for (const p of list) {
    if (p.usd == null) { usdUnknown += p.value; missing.push({ t: p.ticker, k: 'moneda', msg: `Falta decir si ${p.ticker} depende del dólar.` }); } else if (p.usd) usd += p.value;
    if (p.cash) continue;
    risky += p.value; instrument[p.ticker] = r2((instrument[p.ticker] || 0) + p.value);
    if (!p.kind) missing.push({ t: p.ticker, k: 'tipo', msg: `Falta decir si ${p.ticker} es un ETF amplio o de un tema.` });
    if (!isFund(p.kind) && p.kind) company[p.ticker] = r2((company[p.ticker] || 0) + p.value);
    if (p.kind === 'etf_amplio') continue; // repartido entre sectores
    if (p.sector) plus(sector, p.sector, p.value); else { secUnknown += p.value; missing.push({ t: p.ticker, k: 'sector', msg: `Falta el sector de ${p.ticker}.` }); }
  }
  for (const p of list) if (isFund(p.kind) && !Object.values(s.etfWeights[p.ticker] || {}).some(w => w?.pct)) missing.push({ t: p.ticker, k: 'composicion', msg: `No se sabe qué empresas hay dentro de ${p.ticker}: no se cuentan en tu límite por empresa.` });
  for (const p of list) for (const [tk, w] of Object.entries(s.etfWeights[p.ticker] || {})) if (w?.pct) company[tk] = r2((company[tk] || 0) + p.value * w.pct / 100);
  for (const a of s.accounts) if (a.block === 'patrimonio' && !a.archived) plus(inst, a.inst || a.name, pos(v[a.id].value));
  return { P, list, company, sector, instrument, inst, usd: r2(usd), usdUnknown: r2(usdUnknown), secUnknown: r2(secUnknown), risky: r2(risky), missing };
}
// Depósitos por encima de su seguro (por institución)
function uncovered(s) {
  const m = O.marketOf(s), b = C.balances(s), by = {}, missing = []; let lost = 0, cash = 0;
  for (const a of s.accounts) {
    if (a.archived || a.block === 'negocio' || !['ahorro', 'debito'].includes(a.type) || !(b[a.id] > 0)) continue;
    if (!a.guarantee) { if (a.block === 'patrimonio') missing.push({ t: a.name, k: 'seguro', msg: `No se sabe qué seguro tiene ${a.name}: no se cuenta como pérdida.` }); continue; }
    const pool = ['ipab', 'prosofipo'].includes(a.guarantee), k = pool ? norm(a.inst || a.name) + '|' + a.guarantee : a.id;
    const q = (by[k] ||= { g: a.guarantee, v: 0, pat: 0, liq: 0, name: a.inst || a.name }); q.v += b[a.id]; if (a.block === 'patrimonio') q.pat += b[a.id]; if (a.liq !== 'congelada') q.liq += b[a.id];
  }
  const rows = [];
  for (const q of Object.values(by)) { const c = O.coverage(q.g, m); if (c == null) { missing.push({ t: q.name, k: 'udi', msg: `Falta el valor de la UDI para saber cuánto cubre el seguro en ${q.name}.` }); continue; } const x = r2(Math.min(q.pat, pos(q.v - c))); cash += Math.min(q.liq, pos(q.v - c)); if (x > 0) { rows.push({ name: `${q.name}, arriba del seguro`, loss: x }); lost += x; } }
  return { lost: r2(lost), cash: r2(cash), rows, missing };
}
export function stress(s, scn = 'severa', x = exposures(s)) {
  const rows = [], missing = [], q = STRESS[scn]; let lost = 0;
  for (const p of x.list) { const k = p.cash ? q.fx : severity(p, scn); if (k == null) { missing.push(p.ticker); rows.push({ ticker: p.ticker, name: p.name, value: p.value, pct: 1, loss: p.value, unknown: true }); lost += p.value; continue; } const l = r2(p.value * k); lost += l; rows.push({ ticker: p.ticker, name: p.name, value: p.value, pct: k, loss: l }); }
  const u = uncovered(s); if (q.dep) { lost += u.lost; rows.push(...u.rows); }
  lost = r2(lost);
  // cashLost: efectivo disponible hoy que se perdería, en cualquier bloque (no solo el patrimonio)
  return { name: q.name, why: q.why, rows, lost, cashLost: q.dep ? u.cash : 0, left: r2(x.P - lost), pct: x.P > 0 ? lost / x.P : 0, recover: x.P > lost ? lost / (x.P - lost) : null, missing, notes: q.dep ? u.missing : [] };
}

// ---------- Límites aprobados ----------
// Historial que solo crece: { id, at, date, values, answers, ack } o { id, at, date, off: true }.
// Bajar el riesgo aplica de inmediato; subirlo, 7 días después.
export const history = s => (s.wealth?.limits || []).slice().sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
export function activeLimits(s, at = null) {
  // El reloj de otro dispositivo puede ir adelantado: lo ya guardado cuenta, pero no acorta ninguna espera
  const hs = history(s), h = at == null ? hs : hs.filter(r => r.at <= at); at ??= Date.now(); if (!h.length) return null;
  const cur = {}, since = {}, pend = {}; let reals = []; let first = true, off = false, last = null;
  const mature = t => { for (const f in pend) if (pend[f].from <= t) { cur[f] = pend[f].v; since[f] = C.ymd(new Date(pend[f].from)); if (f === 'preserveReal') reals = [{ v: cur[f], since: since[f] }]; delete pend[f]; } };
  for (const r of h) {
    mature(Math.min(r.at, at));
    if (r.off) { off = true; continue; }
    off = false; last = r;
    for (const f in FIELDS) {
      const v = r.values[f] ?? null;
      if (first) { cur[f] = v; since[f] = r.date; if (f === 'preserveReal') reals = [{ v, since: r.date }]; continue; }
      const c = looser(f, cur[f], v);
      if (c > 0) { if (pend[f]?.v !== v) pend[f] = { v, from: r.at + WAIT_DAYS * 864e5 }; }
      else { delete pend[f]; if (c < 0) { cur[f] = v; since[f] = r.date; if (f === 'preserveReal') reals.push({ v, since: r.date }); } }
    }
    first = false;
  }
  mature(at);
  const until = last ? addDays(last.date, VALID_DAYS) : null, today = C.ymd(new Date(at));
  // reals: pedir conservar más no borra lo que ya creció el piso anterior con la inflación
  return { values: cur, since, reals, pending: Object.entries(pend).map(([f, p]) => ({ field: f, label: FIELDS[f].label, v: p.v, from: C.ymd(new Date(p.from)) })), off, expired: !!until && today > until, until, id: last?.id || null, date: last?.date || null, answers: last?.answers || {}, usable: !off && !!last && today <= until };
}
// Gastos indispensables: promedio de los últimos 3 meses completos con gastos (solo como referencia)
export function essentialsHint(s, asOf = todayStr()) {
  const l = []; let ym = monthOf(asOf);
  for (let i = 0; i < 3; i++) { ym = prevMonth(ym); const m = C.monthStats(s, ym); if (m.expense > 0) l.push({ need: sum(Object.entries(m.byCat).filter(([c]) => s.catClass[c] === 'n'), x => x[1]), net: m.net }); }
  return l.length ? { months: l.length, essential: r2(sum(l, x => x.need) / l.length), net: r2(sum(l, x => x.net) / l.length) } : null;
}
export function emergency(s, L, lay = layers(s)) {
  const target = L?.essential > 0 && L?.emergencyMonths >= 0 && L?.emergencyMonths != null ? r2(L.essential * L.emergencyMonths) : null, has = lay.by.emergencia;
  return { target, has, missing: target == null ? null : pos(r2(target - has)), months: L?.essential > 0 ? has / L.essential : null, ok: target != null && has >= target - 0.01 };
}
// Capacidad: lo que podrías perder sin tocar emergencias, compromisos, liquidez mínima ni dinero que usarás pronto
export function capacity(s, L, lay = layers(s)) {
  const P = lay.patrimonio, em = emergency(s, L, lay), pat = k => sum(lay.rows.filter(r => r.block === 'patrimonio' && r.purpose === k), r => r.amt);
  if (em.target == null || L.neededSoon == null || L.horizon == null) return { amount: null, lines: [], why: 'Faltan tus gastos indispensables, los meses de emergencia, el dinero que usarás pronto o tu horizonte.' };
  const lines = [['Tu patrimonio', P]], less = (t, n) => { if (n > 0) lines.push([t, -r2(n)]); };
  less('Fondo de emergencia que está ahí', pat('emergencia')); less('Fondo de emergencia que falta juntar', em.missing);
  less('Compromisos que se pagan de ahí', pat('compromiso')); less('Compromisos sin cubrir', sum(lay.short.filter(x => x.purpose === 'compromiso'), x => x.missing));
  less('Reservado para disfrutar', pat('disfrutar')); less('Lo que usarás en 3 años o menos', L.neededSoon); less('Liquidez mínima', L.liquidMin || 0);
  const raw = pos(sum(lines, x => x[1]));
  if (L.horizon < 1) return { amount: 0, lines, why: 'Si necesitas el dinero en menos de un año, no hay tiempo para recuperarse de una baja.' };
  return { amount: raw, lines, why: L.horizon < 3 ? 'Con menos de 3 años, una baja puede no recuperarse a tiempo.' : null };
}
// Piso que se quiere conservar hoy: el mayor entre pesos y poder de compra. null = falta la inflación
export function preserveFloor(s, act, asOf = todayStr()) {
  const L = act.values, inf = R.inflation(s); if (L.preserveReal > 0 && inf == null) return null;
  const real = L.preserveReal > 0 ? Math.max(...act.reals.map(q => r2((q.v || 0) * Math.pow(1 + inf / 100, pos(diffDays(q.since, asOf)) / 365)))) : 0;
  return Math.max(L.preserveNominal || 0, real);
}

// ---------- Contradicciones ----------
// errs impiden aprobar; warns piden confirmarlas
export function conflicts(s, v, ans = {}) {
  const errs = [], warns = [], lay = layers(s), P = lay.patrimonio, x = exposures(s), st = stress(s, 'severa', x), n = f => v[f] ?? null;
  for (const [f, d] of Object.entries(FIELDS)) {
    if (n(f) == null) { if (d.req) errs.push(`Falta: ${d.label.toLowerCase()}.`); continue; }
    if (!isFinite(v[f]) || v[f] < 0) errs.push(`${d.label}: escribe un número de cero en adelante.`);
    else if (d.u === '%' && v[f] > 100) errs.push(`${d.label}: no puede pasar de 100%.`);
  }
  if (n('essential') === 0) errs.push('Tus gastos indispensables no pueden ser cero: de ahí sale tu fondo de emergencia.');
  if (errs.length) return { errs, warns };
  if (v.lossIdea > v.lossTotal) errs.push(`Aceptas perder ${$(v.lossIdea)} en una sola inversión pero ${$(v.lossTotal)} en todo el portafolio. La primera no puede ser mayor.`);
  const keep = Math.max(v.preserveNominal || 0, v.preserveReal || 0);
  if (keep > 0 && keep <= P && v.lossTotal > r2(P - keep)) errs.push(`Quieres conservar ${$(keep)} de ${$(P)}, así que solo podrías perder ${$(r2(P - keep))}, no ${$(v.lossTotal)}. Baja la pérdida o el monto a conservar.`);
  if (keep > P) warns.push(`Quieres conservar ${$(keep)} y hoy tienes ${$(P)}: no habrá montos para inversiones de riesgo hasta superarlo.`);
  if (v.preserveReal > 0 && R.inflation(s) == null) warns.push('Para cuidar tu poder de compra falta la inflación anual (Parámetros).');
  if (n('maxCompany') != null && n('maxSector') != null && v.maxCompany > v.maxSector) errs.push(`Permites ${v.maxCompany}% en una empresa pero ${v.maxSector}% en su sector: la empresa forma parte del sector.`);
  if (n('maxCompany') != null && n('maxInstrument') != null && v.maxCompany > v.maxInstrument) warns.push(`Una acción también es un instrumento: en la práctica mandará ${v.maxInstrument}%.`);
  if (v.riskCapital < v.lossIdea) warns.push(`Solo ${$(v.riskCapital)} pueden estar en riesgo: tu límite de ${$(v.lossIdea)} por inversión nunca se alcanzaría.`);
  const cap = capacity(s, v, lay), em = emergency(s, v, lay);
  if (cap.amount != null && v.lossTotal > cap.amount) warns.push(`Estás dispuesto a perder ${$(v.lossTotal)}, pero tu situación permite ${$(cap.amount)} sin tocar lo que necesitas. Mandará la cifra menor.`);
  if (em.missing > 0) warns.push(`A tu fondo de emergencia le faltan ${$(em.missing)}. Mientras tanto no habrá montos para inversiones de riesgo.`);
  if (v.liquidMin > spare(lay)) warns.push(`Quieres ${$(v.liquidMin)} de liquidez mínima y hoy tienes ${$(spare(lay))} sin otro destino.`);
  if (v.horizon < 3) warns.push('Con menos de 3 años, una baja puede no recuperarse a tiempo.');
  if (st.lost > v.lossTotal) warns.push(`Hoy, si todo cae a la vez, perderías ${$(st.lost)}: ya superas tu límite. No es una orden de vender; solo no habrá montos nuevos.`);
  if (x.risky > v.riskCapital) warns.push(`Hoy ya tienes ${$(x.risky)} en inversiones que suben y bajan, más que tu límite.`);
  // Lo que dijiste que harías contra lo que dices tolerar
  if (['vendo', 'parte'].includes(ans.reaction) && ans.testLoss > 0 && v.lossTotal > ans.testLoss) warns.push(`Dijiste que venderías si bajara ${$(ans.testLoss)}, pero aceptas perder ${$(v.lossTotal)}. Vender en la baja vuelve definitiva la pérdida.`);
  const top = Object.entries(x.inst).sort((a, b) => b[1] - a[1])[0];
  if (n('maxInst') != null && P > 0 && top && top[1] / P * 100 > v.maxInst) warns.push(`${top[0]} ya concentra ${Math.round(top[1] / P * 100)}% de tu patrimonio.`);
  return { errs, warns, capacity: cap, stress: st };
}
export function approve(s, values, { answers = {}, ack = false } = {}) {
  const v = Object.fromEntries(Object.keys(FIELDS).map(f => [f, values[f] ?? null])), c = conflicts(s, v, answers);
  if (c.errs.length) return { ...c, saved: null };
  if (c.warns.length && !ack) return { ...c, saved: null, needAck: true };
  const at = now(), r = { id: uid(), at, upd: at, date: todayStr(), values: v, answers, ack: c.warns };
  const w = R.wealth(s); w.limits = [...(w.limits || []), r]; s.log.push({ at, op: 'límites', id: r.id });
  return { ...c, saved: r };
}
export function suspend(s) { const a = activeLimits(s); if (!a || a.off) return null; const at = now(), r = { id: uid(), at, upd: at, date: todayStr(), off: true }, w = R.wealth(s); w.limits = [...w.limits, r]; s.log.push({ at, op: 'límites', id: r.id }); return r; }

// ---------- ¿Cómo voy contra mis límites? ----------
// ok: true | false | null (no se puede saber)
export function check(s, act = activeLimits(s)) {
  if (!act) return [];
  const L = act.values, lay = layers(s), x = exposures(s), st = stress(s, 'severa', x), P = x.P, out = [], em = emergency(s, L, lay);
  const add = (key, label, limit, value, u, ok) => out.push({ key, label, limit, value: r2(value), u, ok });
  const top = (key, by, extra = 0, unk = false) => { if (L[key] == null) return; const e = Object.entries(by).sort((a, b) => b[1] - a[1])[0], val = P > 0 ? ((e?.[1] || 0) + extra) / P * 100 : 0; add(key, FIELDS[key].label + (e ? ` (${e[0]})` : ''), L[key], val, '%', val <= L[key] + 1e-6 ? true : unk && (e?.[1] || 0) / P * 100 <= L[key] ? null : false); };
  add('emergencia', 'Fondo de emergencia', em.target, em.has, '$', em.target == null ? null : em.ok);
  add('liquidMin', FIELDS.liquidMin.label, L.liquidMin || 0, spare(lay), '$', spare(lay) >= (L.liquidMin || 0) - 0.01);
  for (const r of st.rows) if (r.ticker && r.loss > L.lossIdea + 0.01) add('lossIdea', `${FIELDS.lossIdea.label} (${r.ticker})`, L.lossIdea, r.loss, '$', false);
  if (!out.some(r => r.key === 'lossIdea')) add('lossIdea', FIELDS.lossIdea.label, L.lossIdea, Math.max(0, ...st.rows.filter(r => r.ticker).map(r => r.loss)), '$', true);
  add('lossTotal', FIELDS.lossTotal.label, L.lossTotal, st.lost, '$', st.lost <= L.lossTotal + 0.01 ? true : st.missing.length ? null : false);
  add('riskCapital', FIELDS.riskCapital.label, L.riskCapital, x.risky, '$', x.risky <= L.riskCapital + 0.01);
  const fl = preserveFloor(s, act); if (fl === null || fl > 0) add('preserve', 'Patrimonio que quieres conservar, aun en una caída', fl, st.left, '$', fl == null ? null : st.left >= fl - 0.01);
  top('maxCompany', x.company); top('maxSector', x.sector, x.secUnknown, x.secUnknown > 0); top('maxInstrument', x.instrument); top('maxInst', x.inst);
  if (L.maxFx != null) { const val = P > 0 ? (x.usd + x.usdUnknown) / P * 100 : 0; add('maxFx', FIELDS.maxFx.label, L.maxFx, val, '%', val <= L.maxFx + 1e-6 ? true : P > 0 && x.usd / P * 100 <= L.maxFx ? null : false); }
  // Con datos que faltan, "dentro" no se puede afirmar
  const noPrice = x.missing.some(m => m.k === 'precio'), noMix = x.missing.some(m => m.k === 'composicion');
  for (const c of out) if (c.ok === true && ((noPrice && !['emergencia', 'liquidMin'].includes(c.key)) || (noMix && c.key === 'maxCompany'))) c.ok = null;
  if (L.maxBusiness != null) add('maxBusiness', FIELDS.maxBusiness.label, L.maxBusiness, lay.negocio, '$', lay.negocio <= L.maxBusiness + 0.01);
  return out;
}
