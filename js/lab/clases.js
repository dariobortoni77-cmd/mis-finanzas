// Cada tipo de inversión se revisa con sus propias preguntas. Un ETF no se juzga por utilidades y una FIBRA no se juzga por su utilidad neta.
// No hay calificación única ni orden entre tipos distintos. Cada respuesta es un dato con su lado: a favor, en contra, neutral o falta.
// Donde se puede, se compara contra algo natural (su propia historia, CETES, inflación, 1 vez) y no contra un porcentaje inventado.
import { YEARS } from './ficha.js';
import { open } from './exposicion.js';
const n1 = n => (Math.round(n * 10) / 10).toLocaleString('es-MX').replace('-', '−'), n2 = n => (Math.round(n * 100) / 100).toLocaleString('es-MX').replace('-', '−'), pc = n => n1(n * 100) + '%', p2 = n => n2(n * 100) + '%', $ = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('es-MX'), mean = l => l.reduce((t, x) => t + x, 0) / l.length, ok = (...x) => x.every(v => typeof v === 'number' && Number.isFinite(v));
export const CLASES = {
  etf_amplio: { label: 'ETF amplio', not: 'No se analizan sus utilidades ni se intenta adivinar cuándo comprar: su resultado es el del índice menos sus costos.' },
  etf_tema: { label: 'ETF de un sector o tema', not: 'No sustituye a un ETF amplio: pocas empresas y muy parecidas entre sí.' },
  accion_us: { label: 'Acción de EE. UU.', not: 'Que la empresa sea buena no basta: importa cuánto se paga por ella.' },
  accion_mx: { label: 'Acción mexicana', not: 'No se compara con el sector de EE. UU.: cambian la inflación, las tasas y qué tan fácil es vender.' },
  fibra: { label: 'FIBRA', not: 'No se usa su utilidad neta: incluye avalúos de los inmuebles que no son dinero.' },
  financiera: { label: 'Banco o aseguradora', off: 'Todavía no hay un análisis propio: su deuda es su materia prima y las medidas normales engañan.' },
  apalancado: { label: 'ETF apalancado o inverso', off: 'Se reinicia cada día: aunque el índice termine igual, puede perder. No se evalúa como inversión de largo plazo.' },
  otro: { label: 'Sin análisis', off: 'No hay criterios para este tipo. No se evalúa con los de otro.' },
};
export function classify(i) {
  if (i.kind === 'etf') return i.leveraged || i.inverse ? 'apalancado' : i.broad === true ? 'etf_amplio' : i.broad === false ? 'etf_tema' : 'otro';
  if (i.kind === 'fibra') return 'fibra'; if (i.kind !== 'accion') return 'otro'; if (i.sector === 'Financiero') return 'financiera';
  return i.home === 'MX' ? 'accion_mx' : i.home === 'US' ? 'accion_us' : 'otro'; // home: de dónde es la empresa, no dónde se compra. NVIDIA en el SIC sigue siendo de EE. UU.
}
const box = () => { const rows = []; return { rows, add: (k, label, need, f) => { const r = need.every(v => v != null && !(typeof v === 'number' && Number.isNaN(v))) ? f() : null; rows.push(r ? { k, label, ...r } : { k, label, side: 'falta', t: 'Falta el dato.' }); } }; };

// ---------- ETF ----------
// d: { expense, fund:[rendimientos anuales], index:[los del índice], spread, distYield, wht (retención a dividendos), indexName }
function etf(d, x, broad) {
  const { rows, add } = box(), comp = x.funds ? open(x.funds, d.issuer) : null, amt = x.amount || 100000;
  add('costo', 'Cuánto cobra', [d.expense], () => ({ value: d.expense, side: 'neutral', t: `${p2(d.expense)} al año: ${$(d.expense * amt)} por cada ${$(amt)}.` }));
  add('seguimiento', 'Si de verdad copia a su índice', [d.fund?.length || null, d.index?.length || null, d.expense], () => { if (d.fund.length !== d.index.length) return null; const gap = mean(d.fund.map((r, i) => r - d.index[i])), extra = -gap - d.expense; return { value: gap, side: extra > d.expense + .001 ? 'contra' : extra <= .0005 ? 'favor' : 'neutral', t: `En ${d.fund.length} años quedó ${p2(Math.abs(gap))} al año ${gap < 0 ? 'abajo' : 'arriba'} de su índice. Cobra ${p2(d.expense)}.` }; });
  add('entrar', 'Costo de entrar y salir', [d.spread], () => ({ value: d.spread, side: 'neutral', t: `${$(d.spread * amt)} por cada ${$(amt)}, más la comisión de tu casa de bolsa.` }));
  add('impuesto', 'Lo que se queda en impuestos sobre dividendos', [d.distYield, d.wht], () => ({ value: d.distYield * d.wht, side: 'neutral', t: `Reparte ${p2(d.distYield)} y le retienen ${pc(d.wht)}: ${p2(d.distYield * d.wht)} al año. ${d.expense != null && d.distYield * d.wht > d.expense ? 'Es más de lo que cobra el fondo.' : ''}`.trim() }));
  add('reparto', 'Qué tan repartido está', [comp], () => { const top = comp.list[0], ten = comp.list.slice(0, 10).reduce((t, h) => t + h.w, 0), s2 = comp.list.reduce((t, h) => t + h.w ** 2, 0), eff = 1 / (s2 + comp.rest * comp.each); return { value: eff, side: broad ? 'neutral' : 'contra', t: `Las 10 más grandes son ${pc(ten)}. La mayor, ${top.name}, es ${pc(top.w)}. Se comporta como si fueran ${comp.rest > 0 ? 'al menos ' : ''}${Math.floor(eff)} empresas del mismo tamaño.` }; });
  return rows;
}
// Entre ETFs que siguen el MISMO índice sí hay una comparación justa: el costo total según cuánto tiempo lo tengas
export function cheapest(list, years) { if (new Set(list.map(d => d.indexName)).size !== 1) return { ok: false, why: 'Solo se comparan ETFs que siguen el mismo índice.' }; const bad = list.filter(d => !ok(d.expense, d.spread, d.distYield, d.wht)); if (bad.length) return { ok: false, why: `Faltan datos de ${bad.map(d => d.name).join(', ')}.` }; return { ok: true, rows: list.map(d => ({ name: d.name, yearly: d.expense + d.distYield * d.wht + d.spread / years })).sort((a, b) => a.yearly - b.yearly) }; }

// ---------- Acciones ----------
// Al revés: qué tendría que pasar para que el precio de hoy rinda lo mismo que lo seguro. Evita discutir si "está cara".
export function needed(m, sc, hurdle) { if (!sc?.ok || !(m.rev > 0) || m.cap == null || hurdle == null || !(sc.base.margin > 0) || !(sc.base.mult > 0)) return null; const dil = Math.max(0, m.dilution || 0), eq = m.cap * Math.max(0, (1 + hurdle) ** YEARS - Math.max(0, m.fcf || 0) / m.cap * YEARS) * (1 + dil) ** YEARS, rev = (eq + (m.netDebt || 0)) / (sc.base.margin * sc.base.mult); return rev > 0 ? { growth: (rev / m.rev) ** (1 / YEARS) - 1, margin: sc.base.margin, mult: sc.base.mult } : null; }
function accion(d, x, mx) {
  const { rows, add } = box(), m = d.m || {}, g = m.growth3, infl = x.inflation, safe = mx ? x.cetes : x.tbill ?? x.cetes, need = needed(m, d.scen, safe);
  add('precio', 'Qué tendría que pasar para que valga la pena', [need, g], () => ({ value: need.growth, side: need.growth > Math.max(g, 0) + .02 ? 'contra' : need.growth < g - .02 ? 'favor' : 'neutral', t: `Para rendir lo mismo que ${mx ? 'CETES' : x.tbill != null ? 'los bonos cortos de EE. UU.' : 'CETES, sin contar el dólar,'} sus ventas tendrían que crecer ${pc(need.growth)} al año. En los últimos ${m.years || 3} crecieron ${pc(g)}.` }));
  add('crecimiento', mx ? 'Si crece más que la inflación' : 'Si crece', mx ? [g, infl] : [g], () => { const real = mx ? (1 + g) / (1 + infl) - 1 : g; return { value: real, side: real > .02 ? 'favor' : real < 0 ? 'contra' : 'neutral', t: mx ? `Sus ventas ${real >= 0 ? 'crecieron' : 'bajaron'} ${pc(Math.abs(real))} al año ya sin inflación.` : `Sus ventas ${g >= 0 ? 'crecieron' : 'bajaron'} ${pc(Math.abs(g))} al año.` }; });
  add('capital', 'Cuánto gana con lo que invierte', mx ? [m.roic, x.cetes] : [m.roic], () => { const h = mx ? x.cetes : .08; return { value: m.roic, side: m.roic > h * 1.5 ? 'favor' : m.roic < h ? 'contra' : 'neutral', t: `De cada $100 metidos al negocio gana ${n1(m.roic * 100)} al año.${mx ? ` CETES paga ${n1(x.cetes * 100)} sin riesgo.` : ''}` }; });
  add('efectivo', 'Si sus utilidades son dinero', [m.conv], () => ({ value: m.conv, side: m.conv >= 1 ? 'favor' : m.conv < .7 ? 'contra' : 'neutral', t: `De cada $100 de utilidad entraron ${n1(m.conv * 100)} en efectivo.` }));
  add('deuda', 'Si puede con su deuda', [m.lev], () => ({ value: m.lev, side: m.lev <= 1 ? 'favor' : m.lev > 3 ? 'contra' : 'neutral', t: m.lev === Infinity ? 'No gana para pagarla.' : m.lev <= 0 ? 'Tiene más efectivo que deuda.' : `Le tomaría ${n1(m.lev)} años de utilidad pagarla.` }));
  add('clientes', 'De cuántos clientes depende', [d.topClients], () => ({ value: d.topClients, side: d.topClients > .5 ? 'contra' : 'neutral', t: `Sus clientes más grandes son ${pc(d.topClients)} de sus ventas.` }));
  if (mx) {
    add('moneda', 'Si debe en la moneda en que cobra', [d.debtUsd, d.salesUsd], () => ({ value: d.debtUsd - d.salesUsd, side: d.debtUsd > d.salesUsd + .1 ? 'contra' : 'favor', t: `Debe ${pc(d.debtUsd)} en dólares y cobra ${pc(d.salesUsd)} en dólares.${d.debtUsd > d.salesUsd + .1 ? ' Si el dólar sube, su deuda pesa más.' : ''}` }));
    add('vender', 'Qué tan fácil sería vender', [d.daily, x.amount], () => ({ value: x.amount / d.daily, side: x.amount / d.daily > .1 ? 'contra' : 'neutral', t: `Se operan ${$(d.daily)} al día. Tu monto sería ${x.amount / d.daily < .001 ? 'una parte mínima' : pc(x.amount / d.daily)} de eso.` }));
    add('control', 'Quién decide', [d.control], () => ({ value: d.control, side: 'neutral', t: d.control > .5 ? `Un grupo tiene ${pc(d.control)} de los votos: decide solo.` : `El mayor grupo tiene ${pc(d.control)} de los votos.` }));
  } else add('dentro', 'Cuánto tienes ya por tus ETFs', [x.already], () => ({ value: x.already, side: 'neutral', t: x.already > 0 ? `Ya es ${pc(x.already)} de lo que tienes, contando tus ETFs.` : 'No la tienes, ni dentro de tus ETFs.' }));
  return rows;
}

// ---------- FIBRA ----------
// d: { price, certs, certsBefore, noi, affo, affoBefore, dist, capitalBack, nav, debt, cash, assets, ltvBefore, interest, occ, occBefore, expiring12, debt24 }  montos de 12 meses
function fibra(d, x) {
  const { rows, add } = box(), cap = ok(d.price, d.certs) ? d.price * d.certs : null, per = ok(d.affo, d.certs) ? d.affo / d.certs : null, was = ok(d.affoBefore, d.certsBefore) ? d.affoBefore / d.certsBefore : null, ltv = ok(d.debt, d.assets) ? d.debt / d.assets : null;
  add('reparto', 'Si lo que reparte lo gana', [d.dist, d.affo], () => { const k = d.affo > 0 ? d.dist / d.affo : Infinity; return { value: k, side: k > 1 ? 'contra' : 'favor', t: k === Infinity ? 'Reparte sin generar dinero.' : k > 1 ? `Repartió $${n2(k * 100)} por cada $100 que generó: la diferencia sale de deuda, ventas o tu propio capital.` : `Repartió $${n2(k * 100)} de cada $100 que generó.` }; });
  add('devolucion', 'Qué parte es devolución de tu dinero', [d.capitalBack, d.dist], () => ({ value: d.capitalBack / d.dist, side: 'neutral', t: `${pc(d.capitalBack / d.dist)} de lo que pagó fue reembolso de capital. No es ganancia: se trata distinto en impuestos.` }));
  add('rinde', 'Cuánto genera por lo que cuesta', [per, x.cetes, d.price], () => { const y = per / d.price; return { value: y, side: y < x.cetes ? 'contra' : 'favor', t: `Genera ${pc(y)} de su precio al año, y CETES paga ${pc(x.cetes)}. ${y < x.cetes ? 'Solo compensa si sus rentas o su precio suben.' : 'Ese extra es el pago por el riesgo.'}` }; });
  add('crece', 'Si cada certificado genera más', [per, was, x.inflation], () => { const g = per / was - 1; return { value: g, side: g > x.inflation ? 'favor' : g < 0 ? 'contra' : 'neutral', t: `Por certificado generó ${pc(Math.abs(g))} ${g >= 0 ? 'más' : 'menos'} que el año anterior; la inflación fue ${pc(x.inflation)}.` }; });
  add('inmuebles', 'A qué tasa se pagan sus inmuebles', [d.noi, cap, d.debt, d.cash], () => { const c = d.noi / (cap + d.debt - d.cash); return { value: c, side: 'neutral', t: `Al precio de hoy, sus inmuebles dejan ${pc(c)} al año antes de deuda.` }; });
  add('avaluo', 'Precio contra avalúo', [d.price, d.nav], () => ({ value: d.price / d.nav - 1, side: 'neutral', t: `Cuesta ${pc(Math.abs(d.price / d.nav - 1))} ${d.price < d.nav ? 'menos' : 'más'} que el avalúo que ella misma publica. Un descuento no es ganga por sí solo.` }));
  add('deuda', 'Cuánto debe', [ltv, d.ltvBefore], () => ({ value: ltv, side: ltv > d.ltvBefore + .02 ? 'contra' : ltv < d.ltvBefore - .02 ? 'favor' : 'neutral', t: `Debe ${pc(ltv)} del valor de sus inmuebles; hace un año, ${pc(d.ltvBefore)}.` }));
  add('vence', 'Deuda que vence en dos años', [d.debt24, d.debt, d.cash], () => ({ value: d.debt24 / d.debt, side: d.debt24 > d.cash + (d.affo || 0) ? 'contra' : 'neutral', t: `Vence ${pc(d.debt24 / d.debt)} de su deuda.${d.debt24 > d.cash + (d.affo || 0) ? ' Es más que su efectivo y lo que genera en un año: tendrá que refinanciar.' : ''}` }));
  add('ocupacion', 'Qué tan ocupada está', [d.occ, d.occBefore], () => ({ value: d.occ, side: d.occ < d.occBefore - .01 ? 'contra' : d.occ > d.occBefore + .01 ? 'favor' : 'neutral', t: `${pc(d.occ)} rentado; hace un año, ${pc(d.occBefore)}.` }));
  add('contratos', 'Rentas que vencen este año', [d.expiring12], () => ({ value: d.expiring12, side: 'neutral', t: `${pc(d.expiring12)} de sus rentas se renegocia en 12 meses.` }));
  return rows;
}

// Una ficha con la misma forma para todos, pero preguntas distintas. Nunca dice si comprar.
export function assess(ins, d = {}, x = {}) {
  const cls = classify(ins), C = CLASES[cls]; if (C.off) return { cls, label: C.label, name: ins.name, ok: false, why: C.off, rows: [], missing: [] };
  const rows = cls.startsWith('etf') ? etf({ ...d, issuer: ins.issuer }, x, cls === 'etf_amplio') : cls === 'fibra' ? fibra(d, x) : accion(d, x, cls === 'accion_mx'), get = s => rows.filter(r => r.side === s), miss = get('falta');
  return { cls, label: C.label, name: ins.name, ok: miss.length <= rows.length / 2, why: miss.length > rows.length / 2 ? 'Falta más de la mitad de la información.' : null, not: C.not, rows, pro: get('favor'), con: get('contra'), missing: miss.map(r => r.label), oneSided: get('favor').length >= 3 && !get('contra').length ? 'No apareció nada en contra. Eso no significa que no exista.' : null };
}
export const comparable = (a, b) => (a.cls === b.cls ? { ok: true } : { ok: false, why: `${a.label} y ${b.label} se evalúan con preguntas distintas. Solo tiene sentido compararlos en costo, riesgo, plazo y cuánto se repiten con lo que ya tienes.` });
