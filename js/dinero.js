// Mi dinero: una sola lista de qué mejorar hoy, qué vigilar y qué conviene dejar igual.
// No repite cálculos: junta lo que ya encuentran cuentas.js, tarjetas.js, optimizador.js y riesgo.js, quita lo repetido y pone
// el beneficio en pesos después de impuestos y costos. Solo lee: no mueve saldos ni cambia límites.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as A from './cuentas.js';
import * as T from './tarjetas.js';
import * as G from './riesgo.js';
import { layers } from './capas.js';
const { r2, todayStr, diffDays, addDays } = C, pesos = T.pesos, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0));
const norm = t => C.normTxt(t || '').trim(), insured = o => ['ipab', 'prosofipo'].includes(o.guarantee);
export const SOON = 30, QUIET = 90; // días para "próximo a vencer" y para callar lo que elegiste no ver
export const AREAS = { ocioso: 'Dinero improductivo', vence: 'Por vencer', comision: 'Comisiones y costos', mejora: 'Mejor rendimiento', riesgo: 'Riesgo', dato: 'Falta un dato' };
const BLOCK = { ahorro: 'Tu ahorro', patrimonio: 'Tu capital', cotidiano: 'Lo que no usas de tu dinero diario' };
export const moveCost = s => pos(R.cfg(s, 'moveCost', 0) || 0);
export const minYear = s => r2((R.cfg(s, 'minGain', 0) || 0) * 12);

// Beneficio de un año: lo que ganarías de más, menos el ISR adicional, menos lo que cuesta moverlo una vez.
// tax null = no se sabe el impuesto: la cifra va antes de ISR y así se muestra.
function benefit(gross, net, cost) { const known = net != null, base = known ? net : gross, y = r2(base - cost); return { gross: r2(gross), tax: known ? r2(gross - net) : null, cost: r2(cost), yearly: y, monthly: r2(y / 12), afterTax: known }; }
const safety = (rows, m) => { const g = [...new Set(rows.map(r => r.o.guarantee))]; return g.includes(undefined) || g.includes(null) ? 'Una parte sigue donde no has indicado la protección.' : g.includes('ninguna') ? 'Una parte sigue sin seguro de depósito, como hoy.' : m.udi > 0 || !g.some(k => k !== 'gobierno') ? 'Lo que se mueve queda dentro del monto protegido.' : 'Falta el valor de la UDI para confirmar el monto protegido.'; };
const access = rows => { const t = rows.filter(r => r.o.termDays > 0); return t.length ? `${t.map(r => `${pesos(r.amount)} quedarían a ${r.o.termDays} días`).join(' y ')}. Lo demás sigue disponible.` : 'Todo sigue disponible cuando lo necesites.'; };

export function myMoney(s, { asOf = todayStr(), seen = R.cfg(s, 'moneySeen', []) || [], quiet = QUIET } = {}) {
  const out = [], min = minYear(s), fee = moveCost(s), m = O.marketOf(s), lay = layers(s, asOf), bal = C.balances(s, asOf), rv = A.review(s, { asOf });
  const add = x => out.push({ benefit: null, loses: false, steps: [], conds: [], change: null, due: null, why: '', adds: false, to: null, ...x });
  const merged = new Set(), moving = new Set(), usedOpt = {}, usedIns = {}, insKey = o => norm(o.inst || o.name) + '|' + o.guarantee;
  const ending = o => o.promoEnd && o.promoEnd >= asOf;

  // 1. Dónde está tu dinero. La revisión de cuentas manda: ya respeta topes, seguros, liquidez, fondos y tus límites
  for (const p of rv.pools) {
    const name = BLOCK[p.block], id = 'cuentas:' + p.block;
    if (p.change) {
      const amt = sum(p.moves, v => v.amount), to = [...new Set(p.moves.map(v => v.to.name))].join(' y '), idle = p.moves.every(v => !(v.from.rate > 0)), old = p.confirm.length > 0, protect = p.change === 'proteger';
      for (const v of p.moves) { moving.add(v.from.name); usedOpt[v.to.id] = r2((usedOpt[v.to.id] || 0) + v.amount); usedIns[insKey(v.to)] = r2((usedIns[insKey(v.to)] || 0) + v.amount); usedIns[insKey(v.from)] = r2((usedIns[insKey(v.from)] || 0) - v.amount); }
      const g = sum(p.pick.rows, r => r.e.gross) - sum(p.now.rows, r => r.e.gross), b = benefit(g, p.afterTax ? p.pick.yearly : null, fee * p.moves.length), small = !protect && b.yearly < Math.max(min, .01);
      const steps = p.moves.map(v => `${pesos(v.amount)} de ${v.from.name} a ${v.to.name}`), extra = { benefit: b, amt, steps, conds: p.conds, keep: access(p.pick.rows), safe: safety(p.pick.rows, m), to: 'cuentas' };
      if (small) { add({ ...extra, id, area: 'mejora', status: 'descartada', title: `${name}: mejor no lo muevas`, why: `Moverlo costaría ${pesos(b.cost)} y dejaría ${pesos(b.yearly)} al año.`, change: 'Que cueste menos moverlo o que la diferencia de tasas crezca.', benefit: null }); continue; }
      // Una promoción que hoy paga más se aprovecha hasta su último día: un solo aviso, con fecha
      const stay = protect ? [] : p.moves.filter(v => ending(v.from) && diffDays(asOf, v.from.promoEnd) <= 120 && v.from.rate > v.to.rate);
      if (stay.length) {
        const f = stay.slice().sort((a, c) => a.from.promoEnd.localeCompare(c.from.promoEnd))[0].from, end = f.promoEnd, n = diffDays(asOf, end), over = f.limit ? pos(r2(f.balance - f.limit)) : 0; for (const v of stay) merged.add(v.from.name);
        add({ ...extra, id, area: 'vence', status: old || n > SOON ? 'vigilar' : 'hoy', title: `La tasa de ${f.name} termina ${n ? `en ${n} ${n === 1 ? 'día' : 'días'}` : 'hoy'}`, why: `Paga ${f.rate}%${f.rateAfter == null ? '' : ` y bajará a ${f.rateAfter}%`}. Lo que hoy gana esa tasa puede quedarse hasta el ${end}; después convendría ${to}.`, due: end, conds: [...p.conds, ...(over >= 1 && f.rateOver != null ? [`${pesos(over)} están arriba de su tope y ganan ${f.rateOver}%: esa parte puede moverse desde hoy.`] : [])], change: old ? p.confirm.join(' ') : n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null }); continue;
      }
      add({ ...extra, id, adds: !protect, area: protect ? 'riesgo' : idle ? 'ocioso' : 'mejora', status: old && !protect ? 'vigilar' : 'hoy', title: protect ? `${name}: hay un riesgo que puedes bajar` : idle ? `${pesos(amt)} no están rindiendo` : `${name} podría rendir más`, why: protect ? p.reasons[0] : `Moviendo ${pesos(amt)} a ${to}.`, change: old ? p.confirm.join(' ') : null });
    } else if (p.verdict === 'falta_informacion') add({ id, area: 'dato', status: 'vigilar', title: `${name}: falta información`, why: p.reasons[0], change: 'Registrar ese dato para poder comparar.', to: 'cuentas' });
    else if (p.verdict === 'por_confirmar') add({ id, area: 'dato', status: 'vigilar', title: `${name}: confirma las tasas`, why: 'Con lo registrado no conviene moverlo, pero hay datos viejos.', change: p.confirm.join(' '), to: 'cuentas' });
    else if (p.verdict === 'conservar' && p.amount) add({ id, area: 'mejora', status: 'descartada', title: `${name}: mejor no lo muevas`, why: p.reasons.join(' '), change: 'Que aparezca un lugar igual de seguro con mejor tasa, o que cambie la que tienes.', to: 'cuentas' });
  }

  // 2. Efectivo dentro de la casa de bolsa. Lo apartado para oportunidades se queda ahí, y lo que tiene destino no se va a plazo
  for (const { acc } of R.working(s, asOf).rows) {
    if (acc.type !== 'inversion') continue; const rows = lay.rows.filter(r => r.acc === acc.id && r.liquid && !r.ticker && r.amt > 0), free = sum(rows.filter(r => r.purpose === 'libre'), r => r.amt), opp = sum(rows.filter(r => r.purpose === 'oportunidad'), r => r.amt), id = 'efectivo:' + acc.id; if (free < 1) continue;
    const fits = O.options(s).filter(o => o.rate > 0 && !o.legacy && (insured(o) || o.guarantee === 'gobierno') && !o.variable && (!o.own || o.block === 'patrimonio') && !(o.own && o.termDays) && !(o.promoEnd && o.promoEnd < asOf) && !(o.req && o.reqOk !== true) && !(o.termDays > 365) && (o.guarantee === 'gobierno' || A.assess(s, o.inst || o.name, asOf).level !== 'alerta')).map(o => {
      const has = r2((o.balance || 0) + (usedOpt[o.id] || 0)), cov = O.coverage(o.guarantee, m), room = Math.min(o.limit ? o.limit - has : Infinity, cov == null ? Infinity : cov === Infinity ? Infinity : cov - O.instTotal(s, o.inst || o.name, o.guarantee) - (usedIns[insKey(o)] || 0)), v = r2(Math.min(free, room));
      if (v < 1 || o.min && has + v < o.min) return null; const e = O.earn(has > 0 ? { ...o, held: has } : o, v, 365, m, asOf); return { o, v, e, b: benefit(e.gross, e.net, fee) };
    }).filter(Boolean), net = fits.every(f => f.b.afterTax), val = f => (net ? f.b.yearly : f.e.gross - fee);
    // Sin fondo de emergencia definido no se propone plazo, igual que en tus cuentas
    const lock = lay.rows.some(r => r.purpose === 'emergencia') || R.cfg(s, 'liquidKeep') === 0, best = fits.filter(f => lock || !f.o.termDays).sort((a, c) => val(c) - val(a))[0], left = opp > 0 ? ` Los ${pesos(opp)} de tu fondo de oportunidades se quedan ahí.` : '';
    if (!best) { add({ id, area: 'ocioso', status: 'vigilar', title: `${pesos(free)} sin rendir en ${acc.name}`, why: `Es efectivo sin rendimiento registrado.${left}`, change: 'Registrar un lugar con seguro o respaldo del gobierno, y su tasa, para calcular el beneficio.', to: 'comparar' }); continue; }
    const small = best.b.yearly < Math.max(min, .01), conf = [...(O.isStale(best.o, asOf) ? [`Confirma que la tasa de ${best.o.name} siga vigente.`] : []), ...(best.b.afterTax ? [] : ['Falta un dato de impuestos.']), ...(insured(best.o) && O.coverage(best.o.guarantee, m) == null ? ['Agrega el valor de la UDI para saber cuánto queda protegido.'] : []), ...(best.o.guarantee === 'prosofipo' && A.assess(s, best.o.inst || best.o.name, asOf).level !== 'ok' ? [A.assess(s, best.o.inst || best.o.name, asOf).why] : [])];
    if (!small) { usedOpt[best.o.id] = r2((usedOpt[best.o.id] || 0) + best.v); usedIns[insKey(best.o)] = r2((usedIns[insKey(best.o)] || 0) + best.v); }
    add({ id, area: 'ocioso', adds: true, status: small ? 'descartada' : conf.length ? 'vigilar' : 'hoy', title: `${pesos(free)} sin rendir en ${acc.name}`, why: small ? `Moverlo dejaría ${pesos(best.b.yearly)} al año.` : `Es efectivo sin rendimiento registrado.${left}`, benefit: small ? null : best.b, amt: best.v, steps: small ? [] : [`${pesos(best.v)} de ${acc.name} a ${best.o.name}`], conds: ['Si tu casa de bolsa ya paga algo por ese efectivo, el beneficio es menor.', ...(best.o.promoEnd ? [`${best.o.name}: la tasa termina el ${best.o.promoEnd}.`] : [])], keep: access([{ o: best.o, amount: best.v }]), safe: safety([{ o: best.o }], m), change: small ? 'Que junte más efectivo o suba la tasa.' : conf.join(' ') || null });
  }

  // 3. Lo que la revisión no ve: requisitos, promociones, seguro, concentración. Las que mueven dinero ya salieron arriba
  const AREA = { promo_vence: 'vence', requisito: 'vence', proteccion: 'riesgo', concentracion: 'riesgo', dato_viejo: 'dato', real_negativo: 'riesgo' }, act = G.activeLimits(s), broke = act?.usable ? G.check(s, act).filter(k => k.ok === false) : [];
  for (const x of O.opportunities(s, asOf)) {
    if (!AREA[x.type] || x.type === 'promo_vence' && [...merged].some(n => x.title.includes(n))) continue;
    if (x.type === 'real_negativo' && [...moving].some(n => x.title.startsWith(n + ' crece'))) continue; // ya se propone moverlo
    if (x.type === 'proteccion' && out.some(o => o.area === 'riesgo' && /protegido/.test(o.why))) continue;
    if (x.type === 'dato_viejo' && out.some(o => o.area === 'dato' || o.change && o.change.includes(x.title.replace('Confirma la tasa de ', '')))) continue;
    if (x.type === 'concentracion' && broke.some(k => k.key === 'maxInst')) continue;
    const info = x.type === 'concentracion' || x.type === 'real_negativo', wait = info || x.type === 'dato_viejo', b = x.yearly == null ? null : { gross: x.yearly, tax: null, cost: 0, yearly: x.yearly, monthly: r2(x.yearly / 12), afterTax: false };
    add({ id: `${x.type}:${x.title.replace(/[\d$,%.]+/g, '#')}`, area: AREA[x.type], status: x.trivial ? 'descartada' : wait ? 'vigilar' : 'hoy', title: x.title, why: x.why, benefit: b, loses: !!b, conds: x.type === 'promo_vence' || x.type === 'requisito' ? x.conds : [], change: x.trivial ? `Que sean más de ${pesos(min / 12)} al mes, el mínimo que elegiste.` : x.type === 'concentracion' ? 'Es información, no una instrucción de mover dinero.' : x.type === 'real_negativo' ? 'Que suba la tasa o baje la inflación.' : x.limits[0] || null });
  }

  // 4. Fechas: plazos que se liberan y promociones que terminan más adelante
  for (const a of s.accounts) {
    if (a.archived || !(bal[a.id] >= 1)) continue; const d = a.maturity || null, n = d ? diffDays(asOf, d) : null;
    if (d && n >= 0) add({ id: 'plazo:' + a.id + d, area: 'vence', status: n <= SOON ? 'hoy' : 'vigilar', title: n ? `${a.name} vence en ${n} ${n === 1 ? 'día' : 'días'}` : `${a.name} vence hoy`, why: `Son ${pesos(bal[a.id])}. Decide antes si lo renuevas: algunas instituciones lo hacen solas con la tasa del día.`, due: d, change: n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null, to: 'comparar' });
    else if (a.promoEnd && !merged.has(a.name) && a.promoEnd > addDays(asOf, SOON) && diffDays(asOf, a.promoEnd) <= 120) add({ id: 'promo:' + a.id + a.promoEnd, area: 'vence', status: 'vigilar', title: `La tasa de ${a.name} termina en ${diffDays(asOf, a.promoEnd)} días`, why: a.rateAfter == null ? 'No se sabe cuánto pagará después.' : `Bajará a ${a.rateAfter}%.`, due: a.promoEnd, change: `Pasará a la lista de hoy cuando falten ${SOON} días.` });
  }

  // 5. Tarjetas y comisiones
  const c = T.compareCards(s, { asOf }), cv = c.verdict, year = y => ({ gross: y, tax: 0, cost: 0, yearly: r2(y), monthly: r2(y / 12), afterTax: true });
  if (cv === 'primero_deuda') add({ id: 'tarjetas', area: 'comision', status: 'hoy', title: 'Paga primero tu saldo con intereses', why: c.reasons[0], benefit: c.current?.interest ? year(c.current.interest) : null, loses: true, first: true, to: 'tarjetas' });
  else if (c.change) add({ id: 'tarjetas', area: 'comision', adds: true, status: cv === 'confirmar' ? 'vigilar' : 'hoy', title: T.VERDICTS[c.change], why: `Considera recompensas, anualidad con IVA y beneficios que sí usas.${c.locked.length ? ` ${c.reasons.find(x => /no se puede dejar/.test(x)) || ''}` : ''}`, benefit: year(c.pick.diff), change: cv === 'confirmar' ? c.confirm.join(' ') : null, to: 'tarjetas' });
  else if (cv === 'conservar') add({ id: 'tarjetas', area: 'comision', status: 'descartada', title: 'Tus tarjetas: no cambies nada', why: c.reasons[0], change: 'Que cambie tu gasto, una anualidad o aparezca una mejor.', to: 'tarjetas' });
  else if (['falta_informacion', 'por_confirmar'].includes(cv)) add({ id: 'tarjetas', area: 'dato', status: 'vigilar', title: 'Tarjetas: faltan datos', why: c.reasons[0], change: c.confirm.join(' ') || 'Completar sus condiciones.', to: 'tarjetas' });
  const paid = R.costs(s, asOf, addDays(asOf, -365)).comision_cta; if (paid > 0) add({ id: 'comisiones', area: 'comision', status: paid < min ? 'descartada' : 'hoy', title: `Pagaste ${pesos(paid)} en comisiones de cuentas`, why: 'En los últimos 12 meses. Pregunta si hay una versión sin comisión o cómo evitarla.', benefit: year(paid), loses: true, change: paid < min ? `Que pasen de ${pesos(min)} al año.` : null });

  // 6. Tus límites aprobados
  for (const k of broke) add({ id: 'limite:' + k.key, area: 'riesgo', status: 'hoy', title: k.key === 'emergencia' ? 'Tu fondo de emergencia está incompleto' : k.key === 'liquidMin' ? 'Tienes menos efectivo del que quieres a la mano' : `Rebasaste un límite: ${k.label}`, why: ['emergencia', 'liquidMin'].includes(k.key) ? `Tienes ${pesos(k.value)} de ${pesos(k.limit)}. Va antes que buscar más rendimiento.` : k.u === '%' ? `Estás en ${r2(k.value)}% y tu límite es ${k.limit}%. Tus límites no se cambian solos.` : 'Tus límites no se cambian solos.' });

  // Lo que elegiste no ver se queda callado, salvo que cambie, urja o sea una deuda con intereses
  const mute = new Map(seen.map(x => [x.id, x])), list = out.map(x => { const p = mute.get(x.id), y = x.benefit?.yearly ?? null; return { ...x, quiet: !!p && diffDays(p.date, asOf) < quiet && !x.first && x.status === p.status && !(x.due && diffDays(asOf, x.due) <= 7) && !(y != null && Math.abs(y - (p.y ?? 0)) > Math.max(min, Math.abs(p.y ?? 0) * .25)) }; });
  const rank = x => (x.first ? 1e12 : 0) + (x.id === 'limite:emergencia' ? 1e11 : 0) + (x.due && diffDays(asOf, x.due) <= SOON ? 1e9 : 0) + (x.area === 'riesgo' ? 1e8 : 0) + (x.benefit?.yearly || 0); list.sort((a, b) => rank(b) - rank(a) || a.title.localeCompare(b.title));
  const pick = k => list.filter(x => x.status === k && !x.quiet), hoy = pick('hoy');
  // Solo se suman mejoras sobre pesos distintos y con datos vigentes. Comisiones, intereses y fechas futuras se ven aparte
  const later = hoy.filter(x => x.due && !x.loses && x.benefit).map(x => ({ from: x.due, yearly: x.benefit.yearly, monthly: x.benefit.monthly }));
  const adds = hoy.filter(x => x.adds), all = adds.every(x => x.benefit.afterTax), d = lay.dist;
  return { asOf, hoy, vigilar: pick('vigilar'), descartada: pick('descartada'), quiet: list.filter(x => x.quiet), nothing: !hoy.length,
    total: { yearly: sum(adds, x => x.benefit.yearly), monthly: r2(sum(adds, x => x.benefit.yearly) / 12), n: adds.length, afterTax: all, cost: sum(adds, x => x.benefit.cost) },
    later, avoid: sum(hoy.filter(x => x.loses && x.area === 'comision'), x => x.benefit?.yearly), costSet: R.cfg(s, 'moveCost') != null,
    guard: { emergencia: lay.by.emergencia, oportunidad: lay.by.oportunidad, compromiso: lay.by.compromiso, metas: lay.by.metas, disfrutar: lay.by.disfrutar, protegido: d.protected ?? null, limits: !!act?.usable, short: lay.short } };
}
// "No mostrar por ahora": solo guarda qué aviso viste. Vuelve si cambia o a los 90 días
export function snooze(s, x, asOf = todayStr()) { const l = (R.cfg(s, 'moneySeen', []) || []).filter(q => q.id !== x.id && diffDays(q.date, asOf) < QUIET); R.setCfg(s, 'moneySeen', [...l, { id: x.id, date: asOf, status: x.status, y: x.benefit?.yearly ?? null }].slice(-40)); }
export const wake = (s, id = null) => R.setCfg(s, 'moneySeen', id ? (R.cfg(s, 'moneySeen', []) || []).filter(q => q.id !== id) : []);
