// Tus ingresos: qué tan estables son, de quién dependen, si crecen y qué te conviene más: ganar más, gastar menos o que tu dinero rinda más.
import * as C from './core.js';
import * as B from './reparto.js';
import * as X from './camino.js';
import { proyecta, enTexto, saldo } from './tiempo.js';
const { r2, todayStr } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), med = l => { const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null; }, $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

export const { AVISO_NEGOCIO, soloPersonal, avisoNegocio } = X;
// Lo que podrías usar sin vender ni romper plazos: sin lo que debes ni lo comprometido, aunque el compromiso no quepa en su cuenta
export function usable(lay) {
  const filas = lay.rows.filter(r => r.liquid && !r.ticker), suyo = x => x.purpose === 'compromiso' && ![x.why, x.name].includes('Por pagar de tarjetas'), comprometido = r2(sum(filas.filter(suyo), r => r.amt) + sum(lay.short.filter(suyo), x => x.missing));
  return { filas, comprometido, neto: r2(sum(filas, r => r.amt) - comprometido - lay.debt) };
}
export function analiza(s0, asOf = todayStr()) {
  const s = soloPersonal(s0);
  const h = B.record(s, asOf), z = B.situation(s, asOf), n = h.months, falta = avisoNegocio(s0, s); if (!n) return { n: 0, fuentes: [], falta: ['Falta un mes completo con ingresos.', ...falta] };
  const tot = sum(h.sources, x => x.avg), fuentes = h.sources.map(f => { const v = h.rows.filter(r => !r.empty).map(r => r.by[f.name] || 0), m = med(v), dev = m > 0 ? med(v.map(x => Math.abs(x - m))) / m * 100 : null; return { ...f, pct: tot > 0 ? f.avg / tot * 100 : 0, de: n, variacion: dev, minimo: Math.min(...v), cada: f.months === n ? 'Todos los meses' : `${f.months} de ${n} meses` }; });
  const inc = h.rows.filter(r => !r.empty).map(r => r.income), mid = med(inc), varia = mid > 0 ? med(inc.map(x => Math.abs(x - mid))) / mid * 100 : null; if (n < B.GOOD_MONTHS) falta.push(`Con ${n} ${n === 1 ? 'mes' : 'meses'} no se puede saber si tus ingresos crecen: hacen falta ${B.GOOD_MONTHS}.`);
  // Crecimiento: mitad reciente contra mitad anterior. Con ingresos semanales, un mes de cinco pagos no es crecer: se compara por pago
  let crece = null; if (n >= B.GOOD_MONTHS) { const k = n >> 1, semanal = s.recurring.find(r => r.active && !r.del && r.kind === 'ingreso' && r.freq === 'weekly' && h.main?.name === r.cat), ps = semanal ? h.rows.filter(r => !r.empty).map(r => { const c = C.occurrences({ ...semanal, start: null }, r.ym + '-01', C.monthEnd(r.ym)).length; return r.income / c; }) : inc, a = med(ps.slice(0, k)), b = med(ps.slice(-k)); crece = { antes: r2(a), ahora: r2(b), pct: a > 0 ? r2((b / a - 1) * 100) : null, porPago: !!semanal, meses: k }; }
  const sinPrincipal = h.main ? r2(sum(h.sources, x => x.avg) - h.main.avg) : 0, need = z.need, hueco = need == null ? null : pos(r2(need - sinPrincipal)), liquido = pos(usable(z.lay).neto);
  const ah = X.ahorroMensual(s, 'neto', asOf, h);
  return { n, fuentes, principal: h.main, tipico: mid, promedio: r2(sum(inc) / inc.length), bajo: Math.min(...inc), alto: Math.max(...inc), varia, extra: h.extra, crece, dependencia: h.main ? { nombre: h.main.name, pct: tot > 0 ? h.main.avg / tot * 100 : 0, quedaria: sinPrincipal, hueco, meses: hueco > 0 ? r2(liquido / hueco) : null } : null, ahorro: { ...ah, tasa: mid > 0 ? r2(ah.base / mid * 100) : null, maximo: need == null ? null : r2(mid - need) }, falta };
}
// ---------- Ganar más, gastar menos o rendir más ----------
// Mismo esfuerzo en pesos al mes para las dos primeras; un punto de rendimiento para la tercera. impuestoPct: el que tú pagas sobre un ingreso nuevo
export function compara(s, { alMes = 1000, puntos = 1, impuestoPct = null, meses = 120, asOf = todayStr() } = {}) {
  const z = X.supuestos(s, { asOf }), base = proyecta({ ...X.entrada(z), months: meses }), neto = r2(alMes * (1 - (impuestoPct || 0) / 100)), h = B.record(s, asOf), gusto = h.fun || 0, metas = X.metas(s, z).filter(m => !m.why && !m.falta), meta = metas.find(m => !m.hito) || metas[0];
  const f = (id, name, c, nota) => { const l = proyecta({ ...X.entrada(z, 'base', c), months: meses }); return { id, name, año: meses < 12 ? null : r2(saldo(l[12]) - saldo(base[12])), fin: r2(saldo(l.at(-1)) - saldo(base.at(-1))), ...(meta ? { retraso: X.efecto(z, c, meta) } : {}), nota }; };
  const rows = [f('ingreso', `Ganar ${$(alMes)} más al mes`, { monthly: neto }, impuestoPct == null ? 'Antes de impuestos: escribe tu tasa si aplica.' : `${$(neto)} después de impuestos.`), f('ahorro', `Gastar ${$(alMes)} menos al mes`, { monthly: Math.min(alMes, gusto) }, gusto < alMes ? `Solo gastas ${$(gusto)} fuera de lo indispensable: ese es el máximo.` : 'No paga impuestos y empieza hoy, pero tiene un límite: lo que gastas.'), f('rendimiento', `${puntos} ${puntos === 1 ? 'punto' : 'puntos'} más de rendimiento`, { rate: puntos }, 'Más rendimiento suele exigir más riesgo o más plazo.')];
  // Cuánto dinero necesitas para que un punto de rendimiento pese lo mismo que ese ingreso
  const igual = r2(neto * 12 / (puntos / 100)), mejor = rows.slice().sort((a, b) => b.fin - a.fin || a.id.localeCompare(b.id))[0]; return { rows, meta: meta || null, igual, tengo: z.ini, equivale: z.ini > 0 ? r2(neto * 12 / z.ini * 100) : null, mejor: mejor.fin > 0 ? mejor.id : null, meses, plazo: enTexto(meses), nivel: z.nivel, falta: z.falta, aviso: X.AVISO, texto: z.ini > 0 ? `Con ${$(z.ini)}, ganar ${$(neto)} más al mes equivale el primer año a ${r2(neto * 12 / z.ini * 100)} puntos más de rendimiento. Un punto pesaría lo mismo cuando tengas ${$(igual)}.` : 'Con poco capital, lo que más pesa es cuánto sumas cada mes.' };
}
// Oportunidades de ingreso como las entiende el motor. ingreso: lo que esperas al mes; siempre inciertas
export const comoOportunidad = (x, { prueba = 12 } = {}) => ({ id: 'ingreso:' + x.id, title: x.name, kind: 'ingreso', nature: 'ganancia_incierta', source: 'Ingresos', days: prueba * 30, uses: x.uses || [], benefit: { net: x.alMes == null ? null : r2(x.alMes * 12 * (1 - (x.impuestoPct || 0) / 100) - (x.costo || 0)), cost: x.costo || 0, certainty: 'incierto' }, effort: { once: x.horasUnicas ?? null, monthly: x.horas ?? null }, risk: { loss: x.costo ?? null, why: 'Lo que gastarías si no funciona.' } });
