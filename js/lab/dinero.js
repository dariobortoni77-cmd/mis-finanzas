// Radar de tu dinero. No calcula nada nuevo: junta lo que ya encuentran cuentas.js, tarjetas.js y optimizador.js, quita lo repetido
// y lo separa en hoy, vigilar y descartado. Solo lee: no mueve saldos, no cambia límites y no sale del dispositivo.
import * as C from '../core.js';
import * as O from '../optimizador.js';
import * as A from '../cuentas.js';
import * as T from '../tarjetas.js';
import * as G from '../riesgo.js';
import { cfg, costs } from '../rendimientos.js';
const { r2, todayStr, diffDays, addDays } = C, pesos = T.pesos;
export const SOON = 30; // días para considerar algo próximo a vencer
export const AREAS = { ocioso: 'Dinero improductivo', vence: 'Tasas por vencer', comision: 'Comisiones evitables', mejora: 'Mejor rendimiento', riesgo: 'Riesgo que se puede bajar', dato: 'Datos por confirmar' };

export function moneyRadar(s, { asOf = todayStr(), seen = [], quiet = 90 } = {}) {
  const out = [], min = r2((cfg(s, 'minGain', 0) || 0) * 12), add = x => out.push({ yearly: null, steps: [], change: null, due: null, why: '', ...x });
  const rv = A.review(s, { asOf }), covered = new Set(), merged = new Set(), W = { ahorro: 'Tu ahorro', patrimonio: 'Tu capital patrimonial', cotidiano: 'Tu dinero de todos los días' };
  // 1. Dónde está tu dinero: la revisión por bloques manda, porque ya respeta topes, seguros, liquidez y tus límites
  for (const p of rv.pools) {
    if (['vacio'].includes(p.verdict)) continue; const name = W[p.block], id = 'cuentas:' + p.block;
    if (p.change) {
      covered.add(p.block); const idle = p.moves.length && p.moves.every(m => !(m.from.rate > 0)), old = p.verdict === 'confirmar', to = [...new Set(p.moves.map(m => m.to.name))].join(' y '), amt = r2(p.moves.reduce((t, m) => t + m.amount, 0));
      // Una promoción que hoy paga más se aprovecha hasta su último día: es un solo aviso con fecha, no dos
      const stay = p.change !== 'proteger' && p.moves.filter(m => m.from.promoEnd >= asOf && diffDays(asOf, m.from.promoEnd) <= 120 && m.from.rate > m.to.rate), end = stay?.length ? stay.map(m => m.from.promoEnd).sort()[0] : null;
      if (end) { const n = diffDays(asOf, end), f = stay[0].from; merged.add(f.name); add({ id, area: 'vence', status: old || n > SOON ? 'vigilar' : 'hoy', title: `La tasa de ${f.name} termina en ${n} días`, why: `Paga ${f.rate}% y bajará a ${f.rateAfter}%. Déjalo ahí hasta ese día y luego muévelo a ${to}.`, yearly: p.pick.yearly, tax: p.afterTax, amt, due: end, steps: p.moves.map(m => `${pesos(m.amount)} de ${m.from.name} a ${m.to.name}, desde el ${end}`), conds: [...p.conds, ...(f.limit && amt > f.limit ? [`Lo que pasa de ${pesos(f.limit)} ya gana menos: esa parte puede moverse hoy.`] : [])], change: old ? p.confirm[0] : n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null }); continue; }
      add({ id, area: p.change === 'proteger' ? 'riesgo' : idle ? 'ocioso' : 'mejora', status: old ? 'vigilar' : 'hoy', title: idle ? `${pesos(amt)} casi no rinden` : p.change === 'proteger' ? `${name}: hay un riesgo que puedes bajar` : `${name} podría rendir más`, why: p.change === 'proteger' ? p.reasons[0] : `Moviendo ${pesos(amt)} a ${to}.`, yearly: p.pick.yearly, tax: p.afterTax, amt, steps: p.moves.map(m => `${pesos(m.amount)} de ${m.from.name} a ${m.to.name}`), conds: p.conds, change: old ? p.confirm[0] : null });
    } else if (p.verdict === 'falta_informacion') { covered.add(p.block); add({ id, area: 'dato', status: 'vigilar', title: `${name}: falta información`, why: p.reasons[0], change: 'Registrar ese dato para poder comparar.' }); }
    else if (p.verdict === 'por_confirmar') add({ id, area: 'dato', status: 'vigilar', title: `${name}: confirma las tasas`, why: 'Con lo registrado no conviene moverlo, pero hay datos viejos.', change: p.confirm[0] });
    else if (p.verdict === 'conservar' && p.amount) {
      const alt = [p.one, p.combo].filter(q => q && q !== p.now).sort((a, b) => b.gain - a.gain)[0], need = Math.max(min, 1), rate = need / p.amount * 100; covered.add(p.block);
      add({ id, area: 'mejora', status: 'descartada', title: `${name}: mejor no lo muevas`, why: p.reasons[0], change: `Que aparezca un lugar igual de seguro que pague al menos ${(Math.max(.01, rate - (alt && alt.yearly > 0 ? alt.yearly / p.amount * 100 : 0))).toFixed(2)} puntos más que lo mejor que tienes registrado.` });
    }
  }
  // 2. Lo que la revisión no ve: vencimientos, requisitos, efectivo en casa de bolsa y seguros
  const AREA = { promo_vence: 'vence', requisito: 'mejora', sin_rendir: 'ocioso', excedente: 'ocioso', proteccion: 'riesgo', concentracion: 'riesgo', falta_tasa: 'dato', dato_viejo: 'dato', diferencia: 'mejora', promo_sin_usar: 'mejora', real_negativo: 'mejora' }, block = x => s.accounts.find(a => x.title.includes(a.name))?.block;
  for (const x of O.opportunities(s, asOf)) {
    const pool = ['excedente', 'diferencia', 'promo_sin_usar', 'real_negativo', 'falta_tasa', 'dato_viejo'].includes(x.type) || x.type === 'sin_rendir' && !/^Efectivo sin rendir/.test(x.title); if (pool && covered.has(block(x))) continue; // son los mismos pesos
    if (x.type === 'promo_vence' && [...merged].some(n => x.title.includes(n))) continue;
    if (x.type === 'proteccion' && out.some(o => o.area === 'riesgo' && /protegido/.test(o.why || ''))) continue;
    if (['real_negativo', 'dato_viejo'].includes(x.type) && out.some(o => o.area === 'dato')) continue;
    const need = !!x.limits.length && ['falta_tasa', 'dato_viejo', 'concentracion'].includes(x.type), wait = x.stale || x.pending || need || x.type === 'real_negativo' || x.type === 'sin_rendir' && x.yearly == null;
    add({ id: `${x.type}:${x.title}`, area: AREA[x.type] || 'mejora', status: x.trivial ? 'descartada' : wait ? 'vigilar' : 'hoy', title: x.title, why: x.why, yearly: x.yearly, loses: x.type === 'promo_vence' || x.type === 'requisito', steps: x.conds, change: x.trivial ? `Que deje más de ${pesos(min / 12)} al mes, el mínimo que elegiste.` : x.type === 'concentracion' ? `Que baje de ${cfg(s, 'maxConc', 50)}%. Es información, no una instrucción de mover dinero.` : wait ? x.limits[0] || 'Confirmar los datos.' : null });
  }
  // 3. Plazos: dinero que se libera y promociones que terminan más adelante
  const bal = C.balances(s, asOf);
  for (const a of s.accounts) { if (a.archived || !(bal[a.id] >= 1)) continue; const d = a.maturity || null, n = d && diffDays(asOf, d);
    if (d && n >= 0) add({ id: 'plazo:' + a.id + d, area: 'vence', status: n <= SOON ? 'hoy' : 'vigilar', title: n ? `${a.name} vence en ${n} ${n === 1 ? 'día' : 'días'}` : `${a.name} vence hoy`, why: `Son ${pesos(bal[a.id])}. Decide antes si lo renuevas: muchas instituciones lo hacen solas con la tasa del día.`, due: d, change: n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null });
    else if (a.promoEnd && !merged.has(a.name) && a.promoEnd > addDays(asOf, SOON) && diffDays(asOf, a.promoEnd) <= 120) add({ id: 'promo:' + a.id + a.promoEnd, area: 'vence', status: 'vigilar', title: `La tasa de ${a.name} termina en ${diffDays(asOf, a.promoEnd)} días`, why: a.rateAfter == null ? 'No se sabe cuánto pagará después.' : `Bajará a ${a.rateAfter}%.`, due: a.promoEnd, change: `Pasará a la lista de hoy cuando falten ${SOON} días.` }); }
  // 4. Tarjetas y comisiones
  const c = T.compareCards(s, { asOf }), cv = c.verdict;
  if (cv === 'primero_deuda') add({ id: 'tarjetas', area: 'comision', status: 'hoy', title: 'Paga primero tu saldo con intereses', why: c.reasons[0], yearly: c.current?.interest || null, first: true });
  else if (c.change) add({ id: 'tarjetas', area: 'comision', status: cv === 'confirmar' ? 'vigilar' : 'hoy', title: T.VERDICTS[c.change], why: c.reasons[0] || '', yearly: c.pick.diff, change: cv === 'confirmar' ? c.confirm[0] : null });
  else if (cv === 'conservar') add({ id: 'tarjetas', area: 'comision', status: 'descartada', title: 'Tus tarjetas: no cambies nada', why: c.reasons[0], change: 'Que cambie tu gasto, una anualidad o aparezca una tarjeta mejor.' });
  else if (['falta_informacion', 'por_confirmar'].includes(cv)) add({ id: 'tarjetas', area: 'dato', status: 'vigilar', title: 'Tarjetas: faltan datos', why: c.reasons[0], change: c.confirm[0] || c.reasons[0] });
  const paid = costs(s, asOf, addDays(asOf, -365)).comision_cta; if (paid > 0) add({ id: 'comisiones', area: 'comision', status: paid < min ? 'descartada' : 'hoy', title: `Pagaste ${pesos(paid)} en comisiones de cuentas`, why: 'En los últimos 12 meses. Pregunta si hay una versión sin comisión o cómo evitarla.', yearly: paid, change: paid < min ? `Que pasen de ${pesos(min)} al año.` : null });
  // 5. Tus límites aprobados
  const act = G.activeLimits(s); if (act?.usable) for (const k of G.check(s, act).filter(k => k.ok === false)) add({ id: 'limite:' + k.key, area: 'riesgo', status: 'hoy', title: `Rebasaste un límite: ${k.label}`, why: 'Es un aviso. Tus límites no se cambian solos.' });
  // Lo que ya viste y no cambió se queda callado
  const mute = new Map(seen.map(x => [x.id, x])), list = out.map(x => { const p = mute.get(x.id), quietNow = p && diffDays(p.date, asOf) < quiet && !x.first && !(x.due && diffDays(asOf, x.due) <= 7) && x.status === p.status && !(x.yearly != null && p.yearly != null && Math.abs(x.yearly - p.yearly) > Math.max(min, Math.abs(p.yearly) * .25)); return { ...x, quiet: !!quietNow }; });
  const rank = x => (x.first ? 1e12 : 0) + (x.due && diffDays(asOf, x.due) <= SOON ? 1e9 : 0) + (x.area === 'riesgo' ? 1e8 : 0) + (x.yearly || 0); list.sort((a, b) => rank(b) - rank(a) || a.title.localeCompare(b.title));
  const pick = k => list.filter(x => x.status === k && !x.quiet); return { asOf, hoy: pick('hoy'), vigilar: pick('vigilar'), descartada: pick('descartada'), quiet: list.filter(x => x.quiet), nothing: !pick('hoy').length };
}
