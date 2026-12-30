// Simulador de decisiones. Trabaja SIEMPRE sobre una copia: aplica los movimientos con el mismo
// motor contable de la app y vuelve a medir todo. No guarda, no opera y no recomienda.
// Dos preguntas que no son la misma:
//   ¿cuánto CABE?          el menor de tus límites aprobados (puede ser $0)
//   ¿cuánto TIENE SENTIDO? depende de tu tesis y de ganarle a no hacer nada
import { comprometible, gastable, liquidez, amarra } from './liquidez.js';
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
const { r2, todayStr, addDays } = C;
const pos = n => Math.max(0, n);
const $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
const acc = (s, id) => s.accounts.find(a => a.id === id);

export const TYPES = {
  comprar: 'Comprar una inversión',
  incrementar: 'Aumentar una posición',
  vender: 'Vender todo o una parte',
  cambiar: 'Cambiar dinero de lugar',
  retirar: 'Retirar rendimientos',
  gasto: 'Pagar una compra importante',
  negocio: 'Invertir en un negocio',
  mantener: 'Mantener todo como está'
};
export const isRisk = d => ['comprar', 'incrementar', 'negocio'].includes(d.type);
const SIM = 'sim-';

// ---------- Aplicar en una copia ----------
export function clone(s) { return JSON.parse(JSON.stringify({ ...s, log: [], learn: {} })); }
const fxOf = (s, tk) => { const c = s.prices[tk]?.cur || s.assets[tk]?.cur || 'MXN'; return c === 'MXN' ? 1 : s.fx[c]?.rate || null; };
const held = (s, tk) => C.heldAll(C.holdings(s), tk);
export function apply(s0, d) {
  const s = clone(s0), errs = [], notes = [], amt = r2(d.amt || 0), T = todayStr(), fee = pos(d.feePct || 0) / 100, out = { s, errs, notes, tax: 0, fee: 0 };
  if (d.type === 'mantener') return out;
  if (!(amt > 0)) errs.push('Escribe un monto mayor a cero.');
  const src = acc(s, d.from), b = C.balances(s), needCash = d.type !== 'vender';
  if (needCash) {
    if (!src || src.archived || src.type === 'credito' || src.block === 'negocio') errs.push('Elige de qué cuenta sale el dinero.');
    else if (src.liq === 'congelada') errs.push(`${src.name} está a plazo: ese dinero no está disponible.`);
    else if (amt > (b[src.id] || 0) + 0.001) errs.push(`${src.name} solo tiene ${$(b[src.id] || 0)} en efectivo.`);
  }
  if (errs.length) return out;
  const move = (from, to, x, sub = 'general') => from !== to && C.addTx(s, { kind: 'transfer', sub, acc: from, to, amt: x, date: T });
  const virtual = (id, x) => { s.accounts.push({ id, block: 'patrimonio', ...x }); return id; };
  if (d.type === 'comprar' || d.type === 'incrementar') {
    const tk = (d.ticker || '').trim().toUpperCase(), h = tk && held(s, tk);
    if (!tk) errs.push('Escribe la clave o el nombre corto de la inversión.');
    if (d.type === 'incrementar' && !h) errs.push('Elige una posición que ya tengas.');
    if (d.type === 'comprar' && !G.KINDS[d.kind] && !h) errs.push('Elige qué tipo de inversión es.');
    if (errs.length) return out;
    const bro = h ? h.acc : src.type === 'inversion' ? src.id : s.accounts.find(a => a.type === 'inversion' && a.block === 'patrimonio' && !a.archived)?.id || virtual(SIM + 'bolsa', { name: 'Casa de bolsa (simulada)', type: 'inversion' });
    if (!h && (d.kind || d.usd != null)) { G.setMeta(s, tk, { ...d, top: d.top ?? G.metaOf(s0, tk).top }); s.assets[tk] = { ...(s.assets[tk] || {}), name: d.name || tk, cls: G.isFund(d.kind) ? 'etf' : 'accion' }; }
    if (!h) s.prices[tk] = { price: 1, cur: 'MXN', date: T };
    const unit = h ? (h.price || 0) * (fxOf(s, tk) || 0) : 1;
    if (!(unit > 0)) { errs.push(`Falta el precio de ${tk} o el tipo de cambio.`); return out; }
    const net = r2(amt / (1 + fee)); out.fee = r2(amt - net);
    move(src.id, bro, amt, 'inversion'); C.addTx(s, { kind: 'compra', acc: bro, ticker: tk, qty: net / unit, amt: net, fee: out.fee, date: T });
    if (h?.usd.any) notes.push('Es una posición en dólares: la simulación usa su valor en pesos.');
    out.ticker = tk;
  } else if (d.type === 'vender') {
    const p = held(s, d.ticker); if (!p) { errs.push('Elige una posición que tengas.'); return out; }
    if (p.value == null) { errs.push(`Falta el precio de ${d.ticker}.`); return out; }
    if (amt > p.value + 0.01) { errs.push(`${d.ticker} vale ${$(p.value)}: no puedes vender más.`); return out; }
    const f = Math.min(1, amt / p.value); out.fee = r2(amt * fee); const got = r2(amt - out.fee), known = !p.costPending;
    out.ticker = d.ticker; out.gain = known ? r2(got - p.cost * f) : null; out.fraction = f;
    if (out.gain > 0 && d.taxPct > 0) out.tax = r2(out.gain * d.taxPct / 100);
    if (!known) notes.push('No se conoce lo que pagaste: no se puede saber si es ganancia ni su impuesto.');
    else if (out.gain > 0 && d.taxPct == null) notes.push('No se descontó impuesto por la ganancia: escribe tu tasa para estimarlo.');
    if (p.usd.any && !(s.fx.USD?.rate > 0)) { errs.push('Falta el tipo de cambio del dólar.'); return out; }
    // Las posiciones en dólares se venden con su operación propia, así el efectivo queda en dólares
    if (p.usd.any) { const fx = s.fx.USD?.rate; C.addTx(s, { kind: 'venta', cur: 'USD', acc: p.acc, ticker: d.ticker, qty: p.qty * f, usd: r6(amt / fx), feeUSD: r6(out.fee / fx), fx, amt, date: T }); notes.push('Lo que recibes queda en dólares en tu casa de bolsa.'); }
    else C.addTx(s, { kind: 'venta', acc: p.acc, ticker: d.ticker, qty: p.qty * f, amt, fee: out.fee, date: T });
    if (out.tax && p.usd.any) C.addTx(s, { kind: 'cambio', dir: 'usd2mxn', acc: p.acc, usd: r6(out.tax / s.fx.USD.rate), amt: out.tax, date: T }); // el impuesto sale de los dólares recibidos
    if (out.tax) R.addCost(s, { acc: p.acc, sub: 'isr', amt: out.tax });
    if (!p.usd.any && d.to && d.to !== p.acc && acc(s, d.to)) move(p.acc, d.to, r2(got - out.tax));
  } else if (d.type === 'cambiar') {
    let to = acc(s, d.to), o = null;
    if (!to) { o = O.options(s0).find(x => x.id === d.to && !x.own); if (!o) { errs.push('Elige a dónde va el dinero.'); return out; } to = acc(s, virtual(SIM + 'prod', { name: o.name, inst: o.inst || o.name, type: 'ahorro', rate: o.rate, rateDate: T, limit: o.limit, rateOver: o.rateOver, promoEnd: o.promoEnd, rateAfter: o.rateAfter, guarantee: o.guarantee, tax: o.tax, capKnown: true, ...(o.termDays ? { liq: 'congelada', maturity: addDays(T, o.termDays) } : {}) })); }
    if (to.id === src.id) { errs.push('El origen y el destino son iguales.'); return out; }
    if (o?.min && amt < o.min) { errs.push(`${o.name} pide mínimo ${$(o.min)}.`); return out; }
    move(src.id, to.id, amt, src.block === 'patrimonio' && to.block !== 'patrimonio' ? 'retiro_capital' : 'general'); out.to = to.id;
    if (o?.termDays) notes.push(`El dinero quedaría a plazo ${o.termDays} días.`);
  } else if (d.type === 'retirar') {
    const to = d.to && acc(s, d.to) ? d.to : s.accounts.find(a => a.block === 'cotidiano' && ['debito', 'efectivo'].includes(a.type) && !a.archived)?.id, w = R.checkWithdraw(s, { acc: src.id, to, amt });
    if (w.errs.length) { errs.push(...w.errs); return out; }
    if (w.undetermined) notes.push('No se puede saber cuánto es rendimiento: falta un capital de referencia o un dato.'); else if (w.touches > 0) notes.push(`${$(w.touches)} no son rendimiento disponible: saldrían del dinero que proteges.`);
    C.addTx(s, w.tx); out.max = w.max; out.touches = w.touches;
  } else if (d.type === 'gasto') C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', desc: d.name || 'Compra importante', acc: src.id, amt, date: T });
  else if (d.type === 'negocio') {
    const n = s.accounts.find(a => a.block === 'negocio' && !a.archived && (!d.to || a.id === d.to))?.id || virtual(SIM + 'negocio', { name: d.name || 'Negocio (simulado)', type: 'negocio', block: 'negocio' });
    move(src.id, n, amt, 'negocio_aport');
  } else errs.push('Elige qué quieres simular.');
  return out;
}
const r6 = n => +(+n).toFixed(6);

// ---------- Medir ----------
export function measure(s, act = G.activeLimits(s)) {
  const lay = K.layers(s), x = G.exposures(s), L = act?.values || {}, d = lay.dist, em = G.emergency(s, L, lay), top = o => { const e = Object.entries(o).sort((a, b) => b[1] - a[1])[0]; return e ? { name: e[0], v: e[1], pct: x.P > 0 ? e[1] / x.P * 100 : 0 } : null; };
  const liquid = r2(lay.rows.filter(r => r.liquid).reduce((a, r) => a + r.amt, 0)), target = R.cfg(s, 'target') || 0;
  return {
    patrimonio: lay.patrimonio, neto: lay.neto, negocio: lay.negocio, liquid, spare: K.spare(lay), by: lay.by, short: lay.short,
    emergency: em, risky: x.risky, usdPct: x.P > 0 ? x.usd / x.P * 100 : 0, usdUnknown: x.usdUnknown > 0, company: top(x.company), companyPartial: x.funds.some(f => f.top == null), companyMost: x.P > 0 && G.mostIn(x) != null ? G.mostIn(x) / x.P * 100 : null, sector: top(x.sector), inst: top(x.inst),
    mid: G.stress(s, 'fuerte', x), severe: G.stress(s, 'severa', x), floor: d.protected, margin: d.protected == null ? null : r2(d.value - d.protected), enjoy: d.available,
    goals: lay.goals, target: target > 0 ? { v: target, pct: lay.patrimonio / target * 100 } : null, checks: act ? G.check(s, act) : [], missing: x.missing, lay
  };
}
// Todo a la vez: caída severa + tus compromisos + meses sin ingresos. ¿Alcanza el efectivo sin vender barato?
export function crisis(m, L, s, months = 6) {
  if (!(L?.essential > 0)) return null;
  // Mensualidades sin intereses que vencen en esos meses (la próxima ya está en tus compromisos)
  const T = todayStr(), end = addDays(T, Math.round(months * 30.4)), msi = r2(s.accounts.filter(a => a.type === 'credito' && !C.delNegocio(a)).reduce((x, a) => { const c = C.cardStatus(s, a.id, T), v = c.upcoming.filter(u => u.cut > c.nextCut && u.cut <= end).reduce((y, u) => y + u.amt, 0); return x + (a.msiPrev?.length ? v : Math.min(v, pos(c.debt))); }, 0));
  // La renta y demás fijos indispensables que faltan este mes ya están en "gastos indispensables"
  const twice = r2(C.available(s).pend.filter(p => p.r.kind === 'gasto' && C.monthOf(p.date) >= C.monthOf(T) && s.catClass[p.r.cat] === 'n').reduce((a, p) => a + p.amt, 0));
  const debts = r2(msi - twice + m.lay.by.compromiso + m.short.filter(x => x.purpose === 'compromiso').reduce((a, x) => a + x.missing, 0)), need = r2(L.essential * months + debts);
  const cash = pos(r2(m.liquid - m.severe.cashLost));
  return { months, need, debts, msi, cash, gap: pos(r2(need - cash)), lasts: Math.max(0, (cash - debts) / L.essential), left: m.severe.left };
}

// ---------- ¿Cuánto cabe? ----------
// Límites que se cumplían y dejarían de cumplirse con ese monto
const breaks = (s, d, amt, act, was) => { const a = apply(s, { ...d, amt }); return a.errs.length ? [] : G.check(a.s, act).filter(c => c.ok === false && was[c.key]?.ok !== false); };
export function maxAllowed(s, d, act = G.activeLimits(s)) {
  const m = topCap(s, d, act); if (!(m.amount > 0) || !act?.usable || d.type === 'vender') return m;
  // Comprobación final con la operación completa: cualquier salida de dinero cambia todas las proporciones
  const was = Object.fromEntries(G.check(s, act).map(c => [c.key, c])); let bad = breaks(s, d, m.amount, act, was); if (!bad.length) return m;
  let lo = 0, hi = m.amount; for (let i = 0; i < 40 && hi - lo > 1; i++) { const x = Math.floor((lo + hi) / 2), b = breaks(s, d, x, act, was); if (b.length) { hi = x; bad = b; } else lo = x; }
  return { ...m, amount: lo, limit: bad[0].label, caps: [{ label: bad[0].label, v: lo }, ...m.caps] };
}
function topCap(s, d, act) {
  const no = (why, code) => ({ amount: null, caps: [], limit: null, why, code });
  if (d.type === 'mantener') return no('No hacer nada no usa dinero.', 'nada');
  const src = acc(s, d.from), lay = K.layers(s), cash = src ? Math.min(K.freeIn(lay, src.id, ['gasto', 'retirar'].includes(d.type) ? K.SPEND : K.FREE), pos(C.balances(s)[src.id] || 0), src.block === 'cotidiano' && !['gasto', 'retirar'].includes(d.type) ? comprometible(s, lay) : Infinity) : 0;
  const caps = [], cap = (label, v) => caps.push({ label, v: pos(r2(v)) });
  const unsure = [], done = (code = 'ok') => { const m = caps.reduce((a, b) => (b.v < a.v ? b : a)); return { unsure, amount: Math.floor(m.v + 1e-6), caps: caps.sort((a, b) => a.v - b.v), limit: m.label, why: null, code }; };
  if (d.type === 'vender') { const p = held(s, d.ticker); if (!p) return no('Elige una posición que tengas.', 'dato'); if (p.value == null) return no(`Falta el precio de ${d.ticker}.`, 'dato'); return { amount: p.value, caps: [{ label: 'Lo que vale tu posición', v: p.value }], limit: 'Lo que vale tu posición', why: null, code: 'ok' }; }
  if (!src) return no('Elige de qué cuenta sale el dinero.', 'dato');
  if (src.liq === 'congelada') return no(`${src.name} está a plazo: ese dinero no está disponible.`, 'dato');
  if (d.type === 'cambiar' && d.to === d.from) return no('El origen y el destino son iguales.', 'dato');
  cap(`Dinero sin otro destino en ${src.name}`, cash);
  if (src.block === 'cotidiano' && ['gasto', 'retirar'].includes(d.type)) cap('Pagos que vencen antes de tu próximo ingreso', gastable(s, lay));
  if (isRisk(d) && ['ahorro', 'patrimonio'].includes(src.block)) { const l = liquidez(s), x = amarra(l); if (x > 0) cap('Dinero que te falta para tus próximos pagos', pos(r2(l.respaldo.ahorro - x))); }
  const dist = lay.dist, reservedHere = r2(lay.rows.filter(r => r.purpose === 'disfrutar' && r.acc === src.id).reduce((a, r) => a + r.amt, 0));
  if (d.type === 'retirar' || (d.type === 'gasto' && src.block === 'patrimonio')) {
    if (dist.available == null) return no(dist.missing[0], 'dato');
    caps[0].v = r2(cash + reservedHere); cap('Rendimientos disponibles sin tocar el dinero que proteges', r2(dist.available + dist.reserved.left - (dist.reserveShort || 0)));
  }
  const L = act?.values;
  if (!isRisk(d)) {
    if (act?.usable && src.block !== 'cotidiano' && ['retirar', 'gasto'].includes(d.type)) cap('Efectivo que siempre quieres a la mano', r2(K.spare(lay) + (d.type === 'retirar' ? reservedHere : 0) - (L.liquidMin || 0)));
    if (d.type === 'cambiar' && act?.usable && L.maxInst != null) { const x = G.exposures(s), t = acc(s, d.to) || O.options(s).find(o => o.id === d.to), k = (t?.inst || t?.name || '').trim(), from = (src.inst || src.name).trim(); if (t && C.normTxt(k) !== C.normTxt(from) && t.block !== 'cotidiano' && t.block !== 'ahorro') cap(`${G.FIELDS.maxInst.label} (${k})`, x.P * L.maxInst / 100 - G.at(x.inst, k)); }
    return done();
  }
  // --- Decisiones con riesgo: sin límites aprobados y datos completos no hay monto ---
  if (!act) return no('Primero define y aprueba tus límites de riesgo.', 'limites');
  if (act.off) return no('Suspendiste tus límites: apruébalos de nuevo para calcular un monto.', 'limites');
  if (act.expired) return no('Tus límites cumplieron un año: confírmalos otra vez.', 'limites');
  const x = G.exposures(s), P = x.P, em = G.emergency(s, L, lay), cp = G.capacity(s, L, lay), fl = G.preserveFloor(s, act), biz = d.type === 'negocio';
  if (fl == null) return no('Quieres cuidar tu poder de compra: falta la inflación anual.', 'dato');
  const tk = (d.ticker || '').trim().toUpperCase(), cur = !biz && x.list.find(p => p.ticker === tk), m = biz ? null : cur ? cur : G.withAlts(s, tk, { kind: d.kind, sector: (d.sector || '').trim() || null, usd: d.usd ?? null, top: d.top ?? G.metaOf(s, tk).top });
  const need = k => x.missing.find(q => k.includes(q.k)), bad = need(['precio', 'viejo', ...(L.maxFx != null ? ['moneda'] : [])]) || (G.stress(s, 'severa', x).missing.length ? need(['tipo', 'moneda']) : null);
  if (bad) return no(bad.msg, 'dato');
  if (biz && L.maxBusiness == null) return no('Falta tu límite total para negocios.', 'limites');
  const all = m ? [m, ...(m.alts || [])] : [];
  if (!biz) {
    if (!tk) return no('Escribe la clave o el nombre corto de la inversión.', 'dato');
    if (!m.kind) return no('Falta decir qué tipo de inversión es.', 'dato');
    if (G.severity(m) == null || (L.maxFx != null && m.usd == null)) return no('Falta decir si depende del dólar.', 'dato');
    if (L.maxSector != null && m.kind !== 'etf_amplio' && !m.sector) return no('Falta decir de qué sector es.', 'dato');
  }
  if (lay.short.some(q => q.purpose === 'compromiso')) { cap('Primero cubre tus compromisos', 0); return done('compromisos'); }
  if (!em.ok) { cap('Primero completa tu fondo de emergencia', 0); return done('emergencia'); }
  // Al comprar pagas comisión f: entra a(1−q) en la inversión y lo que se puede perder es a·k
  const fee = biz ? 0 : pos(d.feePct || 0) / 100, q = fee / (1 + fee), sev = biz ? 1 : G.severity(m), k = q + (1 - q) * sev, st = G.stress(s, 'severa', x), same = biz ? 0 : st.rows.find(r => r.ticker === tk)?.loss || 0;
  // El dinero del día a día no cuenta como liquidez: usarlo no la baja
  cap('Efectivo que siempre quieres a la mano', r2(K.spare(lay) - (L.liquidMin || 0) + lay.rows.filter(r => r.acc === src.id && r.purpose === 'cotidiano').reduce((a, r) => a + r.amt, 0)));
  if (lay.by.oportunidad > 0 && src.block === 'patrimonio') cap('Lo que destinaste a oportunidades', lay.by.oportunidad);
  cap(G.FIELDS.lossIdea.label, (L.lossIdea - same) / k);
  cap(cp.why && cp.amount === 0 ? 'Tu capacidad: necesitas el dinero en menos de un año' : 'Tu capacidad financiera', (cp.amount - st.lost) / k);
  if (fl > 0) cap('Lo mínimo que quieres conservar', (P - st.lost - fl) / k);
  // Lo que sale de tu patrimonio (negocio o comisión) hace más grande la proporción de todo lo demás
  const out = src.block !== 'patrimonio' ? 0 : biz ? 1 : q;
  if (out > 0) for (const [key, by, extra] of [['maxCompany', x.company, 0], ['maxSector', x.sector, x.secUnknown], ['maxInstrument', x.instrument, 0], ['maxInst', x.inst, 0], ['maxFx', { dólar: x.usd }, x.usdUnknown]]) {
    if (!(L[key] > 0)) continue;
    for (const [n, h] of Object.entries(by)) { const have = h + extra - (key === 'maxInst' && biz && C.normTxt(n) === C.normTxt(src.inst || src.name).trim() ? P : 0), room = (P - have * 100 / L[key]) / out; if (have > 0 && room >= 0 && room < cash) cap(`${G.FIELDS[key].label} (${n}): saldría dinero de tu patrimonio`, room); }
  }
  if (biz) { cap(G.FIELDS.maxBusiness.label, L.maxBusiness - lay.negocio); cap(G.FIELDS.lossTotal.label, L.lossTotal - st.lost); return done(); }
  cap(G.FIELDS.lossTotal.label, (L.lossTotal - st.lost) / k);
  cap(G.FIELDS.riskCapital.label, (L.riskCapital - x.risky) / (1 - q));
  // Porcentajes: la comisión también encoge el patrimonio contra el que se comparan
  const share = (key, have, w = 1, extra = '') => { if (L[key] != null && w > 0) { const t = L[key] / 100; cap(G.FIELDS[key].label + extra, (P * t - have) / (w * (1 - q) + q * t)); } };
  // Lo que no se sabe de un ETF se cuenta con el peso de su empresa más grande; si tampoco se sabe, el límite queda sin comprobar
  if (L.maxCompany != null) {
    const gap = f => unsure.push({ key: 'maxCompany', label: G.FIELDS.maxCompany.label, why: `No se sabe cuánto pesa la empresa más grande dentro de ${f}.` });
    if (all.some(q => !G.isFund(q.kind))) { const most = G.mostIn(x, tk); share('maxCompany', most ?? (x.company[tk] || 0)); if (most == null) gap(x.funds.filter(f => f.top == null && !(f.w[tk] > 0)).map(f => f.t).join(', ')); }
    if (G.isFund(m.kind)) {
      for (const [c, w] of Object.entries(G.weights(s, tk))) share('maxCompany', G.mostIn(x, c) ?? (x.company[c] || 0), w / 100, ` (${c} dentro del ETF)`);
      const most = G.mostIn(x), top = Math.max(0, ...all.map(q => q.top || 0)); if (m.top > 0) share('maxCompany', most ?? Math.max(0, ...Object.values(x.company)), top / 100, ' (la más grande dentro del ETF)'); if (!(m.top > 0) || most == null) gap([...new Set([...(m.top > 0 ? [] : [tk]), ...x.funds.filter(f => f.top == null).map(f => f.t)])].join(', '));
    }
  }
  for (const sec of new Map(all.filter(q => q.kind !== 'etf_amplio').map(q => [C.normTxt(q.sector || ''), q.sector])).values()) share('maxSector', G.at(x.sector, sec) + x.secUnknown);
  share('maxInstrument', x.instrument[tk] || 0);
  if (all.some(q => q.usd)) share('maxFx', x.usd);
  const bro = (cur && acc(s, cur.acc)) || (src.type === 'inversion' ? src : s.accounts.find(a => a.type === 'inversion' && a.block === 'patrimonio' && !a.archived)), bi = bro ? (bro.inst || bro.name).trim() : 'Casa de bolsa';
  if (C.normTxt(bi) !== C.normTxt(src.inst || src.name).trim() || src.block !== 'patrimonio') share('maxInst', G.at(x.inst, bi), 1, ` (${bi})`);
  return done();
}

// ---------- Contra no hacer nada ----------
// Lo que daría de más el monto donde está hoy, con su tasa, tope y retención
export function growth(s, id, amt, years, sign = -1) {
  const a = acc(s, id), o = a?.type === 'ahorro' ? O.fromAccount(s, a) : !a ? O.options(s).find(x => x.id === id) : null, m = O.marketOf(s), notes = [];
  if (!o || o.rate == null) return { gain: 0, net: true, known: false, notes: [a?.type === 'ahorro' ? `${a.name} no tiene tasa registrada: se cuenta 0%.` : 'Ese dinero no tiene un rendimiento registrado: se cuenta 0%.'] };
  let net = true; const T = todayStr();
  const run = v => { for (let y = 0; y < years; y++) { const e = O.earn(o, v, 365, m, addDays(T, 365 * y)); if (e.net == null) net = false; e.notes.forEach(n => notes.includes(n) || notes.push(n)); v += e.net ?? e.gross ?? 0; } return v; };
  const B = pos(o.balance || 0), hi = sign < 0 ? Math.max(B, amt) : B + amt, lo = r2(hi - amt);
  const gross = r2(run(hi) - run(lo) - amt); return { gain: gross, net, known: true, notes };
}
export function versus(s, d) {
  const y = Math.min(20, Math.max(1, Math.round(d.years || 3))), amt = r2(d.amt || 0), infl = R.inflation(s), real = v => (infl == null ? null : r2(v / Math.pow(1 + infl / 100, y))), fee = pos(d.feePct || 0) / 100, notes = [];
  const tax = d.taxPct ?? null, sc = [['Pesimista', d.pes], ['Base', d.base], ['Optimista', d.opt]].filter(x => x[1] != null), out = { years: y, amt, rows: [], notes, be: null, alt: null };
  if (!(amt > 0) || d.type === 'mantener') return out;
  if (isRisk(d)) {
    const g = growth(s, d.from, amt, y); notes.push(...g.notes); const alt = r2(amt + g.gain), biz = d.type === 'negocio', keep = biz ? 1 : (1 - fee) / (1 + fee), t = (tax || 0) / 100;
    const sell = px => { const v = amt * keep * (1 + px / 100), gain = v - amt; return r2(v - pos(gain) * t); };
    out.alt = alt; out.altNet = g.net && g.known;
    out.rows = sc.map(([name, px]) => { const v = sell(px); return { name, px, get: v, gain: r2(v - amt), vsNothing: r2(v - alt), real: real(v) }; });
    const g2 = alt - amt, sale = g2 > 0 && t < 1 ? amt + g2 / (1 - t) : alt; out.be = r2((sale / (amt * keep) - 1) * 100);
    if (tax == null) notes.push('Tu resultado va antes de impuestos: escribe tu tasa para descontarlos.'); if (!g.net) notes.push('Lo que daría tu cuenta va antes de ISR: falta su dato fiscal.');
    if (!biz && d.feePct == null) notes.push('Sin comisión: escríbela para incluirla al comprar y al vender.');
  } else if (d.type === 'vender') {
    const p = held(s, d.ticker), a = apply(s, d); if (a.errs.length || !p) return out;
    const cash = r2(amt - a.fee - a.tax), g = d.to && !p.usd.any ? growth(s, d.to, cash, y, 1) : { gain: 0, net: true, known: false, notes: ['El efectivo que recibes se cuenta sin rendimiento.'] }; notes.push(...g.notes);
    out.alt = r2(cash + g.gain); const c = p.costPending ? null : p.cost * a.fraction, t = (tax || 0) / 100;
    const later = px => { const v = amt * (1 + px / 100) * (1 - fee); return r2(v - (c == null ? 0 : pos(v - c) * t)); };
    out.rows = sc.map(([name, px]) => { const hold = later(px); return { name, px, get: out.alt, hold, vsNothing: r2(out.alt - hold), real: real(out.alt) }; });
    if (c != null && p.value < p.cost) out.recover = r2((p.cost / p.value - 1) * 100);
  } else if (d.type === 'cambiar') {
    const g = growth(s, d.from, amt, y), h = growth(s, d.to, amt, y, 1); notes.push(...new Set([...g.notes, ...h.notes])); out.alt = r2(amt + g.gain);
    if (g.net !== h.net) notes.push('Uno va después de ISR y el otro antes: completa el dato fiscal para compararlos con justicia.');
    out.rows = [{ name: 'Con las tasas registradas', px: null, get: r2(amt + h.gain), gain: h.gain, vsNothing: r2(h.gain - g.gain), real: real(amt + h.gain) }];
  } else { const g = growth(s, d.from, amt, y); notes.push(...g.notes); out.alt = r2(amt + g.gain); out.rows = [{ name: d.type === 'retirar' ? 'Lo usas para ti' : 'Lo gastas', px: null, get: 0, vsNothing: r2(-(amt + g.gain)), real: real(out.alt) }]; }
  if (d.years > 0 && d.years < 1) notes.push('Se compara a un año, que es el plazo mínimo.');
  if ([d.from, d.to].some(i => acc(s, i)?.liq === 'congelada' || O.options(s).find(o => o.id === i)?.termDays)) notes.push('Se supone que el plazo se renueva a la misma tasa.');
  if (infl == null) notes.push('Falta la inflación para ver el resultado en pesos de hoy.');
  return out;
}

// ---------- ¿Tiene sentido? ----------
// amount null = no se puede saber. Nunca supera lo que cabe ni lo que pediste.
export function sense(s, d, max, v) {
  if (d.type === 'mantener') return { amount: 0, verdict: 'mantener', why: ['Es la referencia contra la que se compara todo lo demás.'] };
  if (!isRisk(d)) {
    const why = [], over = max.amount != null && d.amt > max.amount;
    if (over) why.push(`Rebasa ${$(max.amount)}: ${max.limit.toLowerCase()}.`);
    if (d.type === 'vender') why.push('Que haya bajado no basta para vender. La pregunta es si hoy, con lo que sabes, dejó de cumplirse la razón por la que compraste.');
    if (d.type === 'cambiar' && v.rows[0]) why.push(v.rows[0].vsNothing > 0 ? `Ganarías ${$(v.rows[0].vsNothing)} más en ${v.years === 1 ? 'un año' : v.years + ' años'} si las tasas no cambian.` : 'Con las tasas registradas no ganas nada por moverlo.');
    if (['retirar', 'gasto'].includes(d.type) && v.alt != null) why.push(`Dejarlo invertido serían ${$(v.alt)} en ${v.years === 1 ? 'un año' : v.years + ' años'}. Solo tú sabes si lo que compras vale eso.`);
    return { amount: null, verdict: over ? 'rebasa' : 'tu_decision', why };
  }
  const why = [], res = (amount, verdict) => ({ amount, verdict, why });
  if (max.amount == null) { why.push(max.why); return res(null, 'sin_datos'); }
  if (max.amount <= 0) { why.push(`${max.limit}.`); return res(0, 'no_cabe'); }
  if (max.unsure?.length) { why.push(...max.unsure.map(u => `${u.why} ${u.label}: sin comprobar.`), 'Complétalo antes de decidir: el dato viene en la ficha del ETF.'); return res(null, 'sin_comprobar'); }
  if (!(d.thesis || '').trim()) why.push('Escribe tu razón: por qué debería ganar más que dejar el dinero donde está.');
  if (!(d.exitIf || '').trim()) why.push('Escribe qué te haría aceptar que te equivocaste.');
  if (d.base == null || d.pes == null) why.push('Escribe tus escenarios pesimista y base. La app no los inventa.');
  if (why.length) return res(null, 'falta_tesis');
  const b = v.rows.find(r => r.name === 'Base'), p = v.rows.find(r => r.name === 'Pesimista');
  if (p.px > b.px) { why.push('Tu escenario pesimista es mejor que el base: revísalos.'); return res(null, 'falta_tesis'); }
  if (b.vsNothing <= 0) { why.push(`Con tu propio escenario base ganarías ${$(Math.abs(b.vsNothing))} menos que sin hacer nada.`); return res(0, 'sin_ventaja'); }
  why.push(`Arriesgas ${$(pos(-p.gain))} en tu escenario pesimista para ganar ${$(b.vsNothing)} más que sin hacer nada en el base.`);
  // Sin probabilidades validadas no se puede decir que compense arriesgar más de lo que se espera ganar
  if (pos(-p.gain) > b.vsNothing) { why.push('Perderías más de lo que ganarías. Solo se justifica si el escenario base es bastante más probable, y eso no se puede comprobar aquí.'); return res(null, 'desproporcion'); }
  why.push('Es un tope según tus supuestos, no una recomendación. Invertir menos o nada también es una decisión válida.');
  return res(Math.min(max.amount, Math.floor(d.amt)), 'estudiar');
}

// ---------- Todo junto ----------
export function simulate(s, d) {
  const act = G.activeLimits(s), a = apply(s, d), max = maxAllowed(s, d, act), before = measure(s, act);
  if (a.errs.length) return { errs: a.errs, before, max, act };
  // Las mismas reglas en ambos lados: los límites no cambian por simular
  const after = measure(a.s, act), v = versus(s, d), L = act?.values;
  const key = c => c.key, was = Object.fromEntries(before.checks.map(c => [key(c), c])), broken = after.checks.filter(c => c.ok === false && (was[key(c)]?.ok !== false || (['lossIdea', 'lossTotal', 'riskCapital', 'maxCompany', 'maxSector', 'maxInstrument', 'maxInst', 'maxFx', 'maxBusiness'].includes(c.key) ? c.value > was[key(c)].value + 0.01 : c.value < was[key(c)].value - 0.01)));
  const fixed = before.checks.filter(c => c.ok === false && after.checks.find(z => key(z) === key(c))?.ok === true);
  return { errs: [], before, after, act, max, versus: v, sense: sense(s, d, max, v), broken, fixed, notes: [...(['retirar', 'gasto'].includes(d.type) && G.fundNote(s) ? [G.fundNote(s)] : []), ...a.notes, ...(isRisk(d) || d.type === 'cambiar' ? after.severe.notes : []).map(n => n.msg), ...(isRisk(d) && d.type !== 'negocio' && L?.maxCompany != null ? after.missing.filter(m => m.k === 'composicion').map(m => m.msg) : [])], fee: a.fee, tax: a.tax, gain: a.gain ?? null, touches: a.touches ?? null, crisis: { before: crisis(before, L, s), after: crisis(after, L, a.s) }, over: max.amount != null && d.amt > max.amount };
}
