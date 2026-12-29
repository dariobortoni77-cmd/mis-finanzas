// Ingresos pasivos: qué genera tu dinero, cuánto de eso es tuyo para usar y cuánto capital hace falta para vivirlo sin que se acabe.
// Reutiliza rendimientos.js (lo generado, cobrado, protegido y disponible) y camino.js (tasas de hoy y proyección). Solo lee.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as X from './camino.js';
import { mensual, mesesA, aporteExtra, tasaNecesaria, enTexto, real, MAX } from './tiempo.js';
const { r2, todayStr, addDays, diffDays } = C, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0));
export const ESCALA = [1000, 2500, 5000, 10000, 20000, 50000, 100000]; // al mes, en pesos de hoy

// ---------- Los siete conceptos, sin mezclarlos ----------
export function desglose(s, asOf = todayStr()) {
  const y = R.yields(s, asOf), d = R.distributable(s, asOf), n = R.reinvestNeed(s, asOf), infl = R.inflation(s), rl = infl == null ? null : R.distributable(s, asOf, 'real'), cob = R.confirmedBetween(s, '0000-01-01', asOf);
  const sinHist = y.beforeUnknown?.length > 0, papel = r2(y.unrealizedGain + y.unrealizedLoss), erosion = rl?.index ?? null, out = [], add = (id, name, amt, que, falta = null) => out.push({ id, name, amt: falta ? null : amt, que, falta });
  add('generado', 'Rendimientos generados', y.generated, 'Lo que tu capital ha ganado o perdido desde que usas la app, cobrado o no.');
  add('cobrado', 'Rendimientos cobrados', cob.total, 'Intereses, dividendos y ventas, menos comisiones e impuestos de la cuenta. Ya es dinero.');
  add('papel', 'Ganancias no realizadas', papel, 'Lo que valen de más o de menos tus inversiones hoy. Puede desaparecer: no es ingreso.', y.unrealizedPending.length ? `Falta el costo de ${y.unrealizedPending.join(', ')}.` : null);
  add('reinvertido', 'Rendimientos reinvertidos', y.reinvested, 'Lo ganado que sigue dentro de tu capital.', sinHist ? 'No se sabe cuánto capital habías puesto antes de empezar.' : null);
  // Lo generado se mide desde el inicio y la erosión también: solo se restan si las dos cubren el mismo periodo
  add('real', 'Rendimiento real', erosion == null || sinHist ? null : r2(y.generated - erosion), 'Lo generado menos lo que la inflación le quitó a tu capital.', infl == null ? 'Falta la inflación anual.' : erosion == null ? d.missing[0] || 'No se puede medir contra tu capital.' : sinHist ? 'No se sabe cuánto capital habías puesto antes de empezar.' : rl.basis !== 'historico' ? 'Tu capital protegido se mide desde una referencia posterior: no cubre el mismo periodo que lo generado.' : null);
  add('disponible', 'Disponible para disfrutar', d.available, 'Lo que puedes usar sin tocar el dinero que proteges ni lo que ya tiene destino.', d.available == null ? d.missing[0] : null);
  add('conservar', 'Necesario para conservar tu capital', n.need, n.included ? n.why : 'Lo que hay que dejar para que tu capital protegido compre lo mismo.', n.need == null ? n.why || 'No se puede calcular.' : null);
  return { asOf, rows: out, by: Object.fromEntries(out.map(x => [x.id, x.amt])), calidad: d.quality, limites: d.limits, modo: d.mode, porAnio: n.yearly ?? null };
}

// ---------- Distribuciones no son rentabilidad ----------
// Una inversión puede pagarte dividendos y aun así haberte hecho perder. Aquí se ven juntos
export function distribuciones(s, asOf = todayStr()) {
  const h = C.holdings(s, asOf); return [...new Set(Object.values(h).map(p => p.ticker))].filter(k => k !== C.CASH_USD).map(k => {
    const rows = Object.values(h).filter(q => q.ticker === k), p = rows[0], abiertas = rows.filter(q => q.qty > 0), // incluye lo que ya vendiste: si no, una pérdida desaparecería
      div = sum(rows, q => q.dividends), ventas = sum(rows, q => sum(q.sold || [], x => x.res)), papel = abiertas.some(q => q.unrealized == null) ? null : sum(abiertas, q => q.unrealized), total = papel == null ? null : r2(div + ventas + papel);
    return { ticker: p.ticker, name: s.assets[p.ticker]?.name || p.ticker, distribuido: div, precio: papel == null ? null : r2(ventas + papel), total, cerrada: !abiertas.length, alerta: total != null && div > 0 && total < div ? (total < 0 ? `Te pagó ${pesos(div)}, pero en total llevas ${pesos(total)}: lo que cobraste no es ganancia.` : `De los ${pesos(div)} que te pagó, ${pesos(r2(div - total))} se perdieron en el precio.`) : null };
  }).filter(x => x.distribuido > 0 || x.total != null);
}
const pesos = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// ---------- Cuánto recibes hoy al mes ----------
// cobrado: lo que de verdad cobraste, promedio mensual de hasta un año (sin ventas, que no se repiten). esperado: con tus tasas de hoy, después de ISR si se sabe.
// sostenible: lo que pagan tus cuentas con tasa menos lo que TODO tu capital pierde con la inflación. No cuenta lo que supones que subirán tus inversiones: eso no es un ingreso.
// Sin saber el ISR no se dice cuánto es sostenible: contarlo en cero prometería de más.
// extraordinario: lo ganado al vender en el mismo periodo; papel: lo que valen de más hoy sin vender. Ninguno se repite solo, así que no son ingreso pasivo.
// conSupuesto: la misma cuenta si se cumpliera tu supuesto de rendimiento.
export function hoy(s, asOf = todayStr(), varPct = X.conf(s).varPct) {
  const infl = R.inflation(s), q = X.rendimientoHoy(s, 'patrimonio', varPct, asOf), desde = C.liveTx(s).filter(t => C.blockOf(s, t.acc) === 'patrimonio').map(t => t.date).sort()[0] || null;
  const dias = desde ? Math.min(365, diffDays(desde, asOf) + 1) : 0, c = dias ? R.confirmedBetween(s, addDays(asOf, 1 - dias), asOf) : null, poco = dias < 90, unaVez = dias ? sum(C.liveTx(s).filter(t => ['rendimiento', 'dividendo'].includes(t.kind) && t.once === true && t.date > addDays(asOf, -dias) && t.date <= asOf && C.blockOf(s, t.acc) === 'patrimonio' && t.cur !== 'USD'), t => t.amt) : 0; // un bono de bienvenida no es un ingreso que se repita
  const fijo = r2(q.y1 - sum(q.rows.filter(r => r.tipo === 'variable'), r => r.y1)), esperado = r2(fijo / 12), erosion = infl == null ? null : r2(q.total * infl / 1200);
  return { capital: q.total, cobrado: !c || poco ? null : r2((c.interest + c.dividends - c.costs - unaVez) / dias * 365 / 12), dias, poco, esperado, supuesto: r2(q.y1 / 12), neto: q.neto, erosion, sostenible: erosion == null || !q.neto ? null : pos(r2(sum(q.rows.filter(r => r.tipo !== 'variable'), r => r.y2) / 12 - erosion)), extraordinario: c ? c.realized : null, papel: (y => (y.unrealizedPending.length ? null : r2(y.unrealizedGain + y.unrealizedLoss)))(R.yields(s, asOf)), conSupuesto: erosion == null || !q.neto ? null : pos(r2(q.y2 / 12 - erosion)), tasa: q.tasa2, tasa1: q.tasa1, infl, falta: q.falta, rinde: q };
}

// ---------- Capital necesario ----------
// real: cada mes retiras lo mismo en poder de compra y tu capital también lo conserva. nominal: tu capital se queda en los mismos pesos y cada año compra menos.
// null = con esa tasa no hay capital que alcance: retirar algo lo iría consumiendo
export function capital(alMes, tasaNeta, infl) {
  const rn = mensual(tasaNeta), w = infl == null ? null : (1 + rn) / (1 + mensual(infl)) - 1;
  return { real: w > 1e-9 ? Math.ceil(alMes / w) : null, nominal: rn > 1e-9 ? Math.ceil(alMes / rn) : null, realPct: infl == null ? null : real(tasaNeta, infl) };
}
// La mejor tasa que ya registraste, con seguro o respaldo del gobierno, vigente y sin requisitos por confirmar. Neta de ISR
export function mejorSegura(s, monto = 100000, asOf = todayStr()) {
  const m = O.marketOf(s), l = O.options(s).filter(o => o.rate > 0 && ['ipab', 'gobierno', 'prosofipo'].includes(o.guarantee) && !o.variable && !O.isStale(o, asOf) && !o.promoEnd && !(o.req && o.reqOk !== true) && !(o.limit > 0 && o.limit < monto)).map(o => ({ o, e: O.earn({ ...o, held: 0 }, monto, 365, m, asOf) })).filter(x => x.e.net != null).sort((a, b) => b.e.net - a.e.net)[0];
  return l ? { name: l.o.name, tasa: l.e.net / monto * 100, guarantee: l.o.guarantee } : null;
}
// ---------- Metas progresivas ----------
// La que sigue, no la más grande: solo las que faltan, hasta tres, más las que tú escribas
export function metas(s, { asOf = todayStr(), meses = null, propias = R.cfg(s, 'pasivos')?.metas || [], z = X.supuestos(s, { asOf, base: 'patrimonio' }) } = {}) {
  const h = hoy(s, asOf), segura = mejorSegura(s, Math.max(1e5, h.capital), asOf), tasa = z.esc.base.tasa2, lista = [...new Set([...ESCALA, ...propias.filter(x => x > 0)])].sort((a, b) => a - b), ahora = h.sostenible ?? 0;
  const faltan = lista.filter(x => x > ahora), ver = [...new Set([...faltan.slice(0, 3), ...propias.filter(x => x > ahora)])].sort((a, b) => a - b);
  const filas = ver.map(x => meta(z, x, { tasa, segura, meses }));
  return { hoy: h, tasa, segura, cumplidas: lista.filter(x => x <= ahora), siguiente: filas[0] || null, filas, falta: z.falta, nivel: z.nivel, z };
}
export function meta(z, alMes, { tasa = z.esc.base.tasa2, segura = null, meses = null, infl = z.infl } = {}) {
  const c = capital(alMes, tasa, infl), k = c.real, p = X.entrada(z), e = Object.fromEntries(Object.keys(X.ESCENARIOS).map(q => { const cq = capital(alMes, z.esc[q].tasa2, z.esc[q].infl).real, m = cq == null ? null : mesesA(cq, X.entrada(z, q), { enReal: true }); return [q, { capital: cq, m, texto: cq == null ? 'no se sostiene' : enTexto(m) }]; }));
  const o = { alMes, tasa, realPct: c.realPct, capital: k, nominal: c.nominal, avance: k ? Math.min(1, pos(z.ini) / k) : null, esc: e, antesIsr: !!z.antesIsr, avisos: z.antesIsr ? ['Falta saber cuánto ISR te retienen: el capital necesario será mayor que este.'] : [], conSegura: segura ? (q => ({ ...segura, capital: q, m: q == null ? null : mesesA(q, { ...p, rate: segura.tasa }, { enReal: true }) }))(capital(alMes, segura.tasa, infl).real) : null };
  if (infl == null) o.avisos.push('Falta la inflación: solo se sabe el capital en pesos, que cada año compraría menos.');
  else if (k == null) o.avisos.push(`Tu dinero gana ${pc(tasa)} neto y la inflación es ${pc(infl)}: con esa diferencia ningún capital sostiene un retiro para siempre. Primero hay que mejorar dónde está.`);
  if (meses > 0 && k) { const x = aporteExtra(k, meses, p, { enReal: true }), t = tasaNecesaria(k, meses, p, { enReal: true }); Object.assign(o, { meses, extra: x, aporte: x == null ? null : r2(z.esc.base.monthly + x), tasaPedida: x > 0 ? t : null });
    if (x > 0) o.avisos.push(`${t == null ? 'Ningún rendimiento razonable alcanza' : `Sin aportar más necesitarías ${pc(t)} neto al año, contra ${pc(tasa)} de hoy`}. Buscar esa diferencia con más riesgo no es un plan: lo que está en tus manos es aportar más o dar más tiempo.`); }
  return o;
}
const pc = n => `${Math.round(n * 10) / 10}%`;
// Cómo cambian el capital y el plazo si te equivocas en los supuestos. isr: puntos de capital que se retienen de más
export function sensibilidad(z, alMes, tasa = z.esc.base.tasa2) {
  const caso = (name, dt, di) => { const t = tasa + dt, i = z.infl == null ? null : Math.max(0, z.infl + di), c = capital(alMes, t, i).real; return { name, tasa: t, infl: i, capital: c, meses: c == null ? null : mesesA(c, X.entrada(z, 'base', { rate: dt, infl: i }), { enReal: true }) }; };
  return [caso('Como hoy', 0, 0), caso('Rinde 1 punto más', 1, 0), caso('Rinde 1 punto menos', -1, 0), caso('Rinde 2 puntos menos', -2, 0), caso('Inflación 1 punto más alta', 0, 1), caso('Inflación 1 punto más baja', 0, -1), caso('Medio punto más de impuestos', -.5, 0)];
}
