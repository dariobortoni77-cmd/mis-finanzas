// ¿Qué aceleraría más mi crecimiento?: ganar más, ahorrar más, que tu dinero rinda más o pagar menos costos.
// No hay calificaciones inventadas: se compara dinero al final, con tus datos, y se dice qué tendría que ser cierto para que cambie la respuesta.
// Reutiliza camino (supuestos), tiempo (proyección), ingresos, pasivos y liquidez. Solo lee: nada se guarda ni se mueve.
import * as C from './core.js';
import * as B from './reparto.js';
import * as R from './rendimientos.js';
import * as X from './camino.js';
import * as PA from './pasivos.js';
import * as O from './optimizador.js';
import * as G from './riesgo.js';
import { soloPersonal, avisoNegocio } from './ingresos.js';
import { liquidez, DIAS } from './liquidez.js';
import { proyecta, enTexto, saldo, deHoy } from './tiempo.js';
const { r2, todayStr, addDays, diffDays } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });
export const PLAZOS = [12, 60, 120, 240];

// Comisiones, anualidades e intereses que de verdad pagaste en un año, por mes. El ISR no es un costo que puedas dejar de pagar
export function costos(s, asOf = todayStr()) {
  const cerrada = new Set(s.accounts.filter(a => a.archived).map(a => a.id)), l = C.liveTx(s).filter(t => t.date <= asOf), ini = l.map(t => t.date).sort()[0], meses = ini ? Math.min(12, Math.max(1, diffDays(ini, asOf) / 30.4)) : 0, y = l.filter(t => t.date > addDays(asOf, -365) && !cerrada.has(t.acc)); // lo de una cuenta archivada ya no se paga
  const intereses = sum(y.filter(t => X.esInteres(s, t)), t => t.amt), comisiones = r2(sum(y.filter(t => t.kind === 'gasto' && t.cat === 'Comisiones' && !X.esInteres(s, t)), t => t.amt) - sum(y.filter(t => t.kind === 'ajuste' && t.sub === 'comision_cta'), t => t.amt));
  const fuera = -sum(y.filter(t => t.kind === 'ajuste' && t.sub === 'comision_cta'), t => t.amt); // las que cobra una cuenta no son un gasto registrado: no están en lo que gastas de más
  return { intereses, comisiones, fuera: meses ? r2(pos(fuera) / meses) : 0, meses: Math.round(meses), alMes: meses ? r2((intereses + comisiones) / meses) : 0, soloComisiones: meses ? r2(comisiones / meses) : 0 };
}
// x: ingreso y ahorro (al mes), puntos (de rendimiento), costo (al mes), impuestoPct, horas (al mes), empieza (meses para lograr el ingreso)
export function acelera(s0, x = {}, { asOf = todayStr(), plazo = 120 } = {}) {
  const s = soloPersonal(s0);
  const v = { ingreso: 1000, ahorro: null, puntos: 1, costo: null, impuestoPct: null, horas: null, empieza: 0, ...Object.fromEntries(Object.entries(x).filter(([, y]) => y != null)) }, errs = [];
  for (const [k, n] of [['ingreso', 'El ingreso'], ['ahorro', 'El ahorro'], ['puntos', 'Los puntos'], ['costo', 'El costo'], ['horas', 'Las horas'], ['empieza', 'Los meses']]) if (v[k] != null && !(v[k] >= 0)) errs.push(`${n} no puede ser negativo.`); if (v.puntos > 100) errs.push('Más de 100 puntos de rendimiento al año no es un supuesto útil.'); if (v.impuestoPct != null && !(v.impuestoPct >= 0 && v.impuestoPct < 100)) errs.push('El impuesto debe estar entre 0 y 99%.'); if (errs.length) return { errs };
  const z = X.supuestos(s, { asOf }), h = B.record(s, asOf), liq = liquidez(s, { asOf }), co = costos(s, asOf), falta = [...z.falta, ...avisoNegocio(s0, s)], meta = (l => l.find(m => !m.hito) || l[0] || null)(X.metas(s, z).filter(m => !m.why && !m.falta)); if (z.nivel === 'sin_datos') return { errs: [], estado: 'sin_datos', rows: [], falta };
  // Tope real de cada palanca: no puedes ahorrar más de lo que gastas de más, ni dejar de pagar costos que no pagas
  const conDeuda = z.deuda.total > 0, topeAh = h.months ? r2(h.fun || 0) : null, pideAh = v.ahorro ?? v.ingreso, ah = topeAh == null ? pideAh : Math.min(pideAh, topeAh), topeCo = conDeuda ? co.soloComisiones : co.alMes, cost = Math.min(v.costo ?? topeCo, topeCo);
  const neto = r2(v.ingreso * (1 - (v.impuestoPct || 0) / 100)), desde = v.empieza + 1, camb = { ingreso: (n = neto, d = desde) => ({ monthlyFn: m => (m >= d ? n : 0) }), ahorro: () => ({ monthly: ah }), rendimiento: () => ({ rate: v.puntos }), costos: () => ({ monthly: cost }) };
  const memo = {}, valor = (c, k, m) => saldo(proyecta({ ...X.entrada(z, k, c), months: m }).at(-1)), base = (k, m) => (memo[k + m] ??= valor({}, k, m)), suma = (c, k = 'base', m = plazo) => r2(valor(c, k, m) - base(k, m));
  // Solo es de bajo riesgo si TODO tu dinero cabe en esa opción, con su tope y dentro de lo que cubre el seguro
  const todo = Math.max(1e5, z.ini), segura = PA.mejorSegura(s, todo, asOf), cubre = segura && O.coverage(segura.guarantee, O.marketOf(s)), hoyTasa = z.esc.base.tasa2, sinRiesgo = segura != null && cubre != null && todo <= cubre && hoyTasa + v.puntos <= segura.tasa + 1e-9, baja = G.stress(s, 'severa').lost;
  const fila = (id, name, c, o) => ({ id, name, fin: Object.fromEntries(PLAZOS.map(m => [m, suma(c, 'base', m)])), total: suma(c), real: deHoy(suma(c), plazo, z.infl), meta: meta ? X.efecto(z, c, meta) : null, ...o });
  const rows = [
    fila('ingreso', `Ganar ${$(v.ingreso)} más al mes`, camb.ingreso(), { alMes: neto, tope: null, impuesto: v.impuestoPct == null ? 'Sin calcular: escribe cuánto pagarías.' : `Te quedarían ${$(neto)} al mes.`, riesgo: 'Que no lo consigas o no dure. No arriesgas lo que ya tienes si no pones dinero.', esfuerzo: v.horas == null ? 'Escribe las horas al mes.' : v.horas ? `${v.horas} horas al mes: ${$(r2(neto / v.horas))} por hora.` : 'Sin horas extra.', tiempo: v.empieza ? `Empieza en ${enTexto(v.empieza)}.` : 'Supone que empieza el próximo mes.', evidencia: 'supuesto', porHora: v.horas > 0 ? r2(neto / v.horas) : null }),
    fila('ahorro', `Ahorrar ${$(ah)} más al mes`, camb.ahorro(), { alMes: ah, tope: topeAh, limitada: ah < pideAh, impuesto: 'No paga impuestos.', riesgo: 'Bajo: solo que no lo sostengas.', esfuerzo: topeAh == null ? 'No se sabe cuánto gastas fuera de lo indispensable.' : `Tu máximo es ${$(topeAh)}: todo lo que gastas fuera de lo indispensable.`, tiempo: 'Puede empezar este mes.', evidencia: topeAh == null ? 'supuesto' : 'registrado' }),
    fila('rendimiento', `${v.puntos} ${v.puntos === 1 ? 'punto' : 'puntos'} más de rendimiento`, camb.rendimiento(), { alMes: r2(pos(z.ini) * v.puntos / 1200), tope: null, impuesto: z.antesIsr ? 'Va antes de ISR: falta tu tasa de retención.' : z.rinde.base.variable > 0 ? 'El de tus cuentas ya está descontado; el de vender inversiones, no.' : 'Se toma como rendimiento ya después de ISR.', riesgo: sinRiesgo ? 'Bajo: tienes registrada una opción garantizada que lo alcanzaría con todo tu dinero.' : `Mayor: ninguna opción garantizada que registraste lo alcanza con todo tu dinero. Podrías perder.${baja > 0 ? ` Con lo que ya tienes invertido, una baja severa te costaría ${$(baja)}.` : ''}`, esfuerzo: 'Poco: comparar y mover una vez.', tiempo: 'Se nota poco al principio y más con los años.', evidencia: sinRiesgo ? 'registrado' : 'supuesto', sinRiesgo }),
    fila('costos', cost > 0 ? `Dejar de pagar ${$(cost)} al mes en costos` : 'Reducir costos', camb.costos(), { alMes: cost, tope: topeCo, limitada: v.costo > topeCo, impuesto: 'No paga impuestos.', riesgo: 'Casi ninguno.', esfuerzo: 'Poco: cambiar o cancelar una vez.', tiempo: 'Desde el siguiente cobro.', evidencia: 'registrado', detalle: co, vacia: !(topeCo > 0) })
  ];
  // Tus comisiones ya están dentro de lo que gastas de más: ahorrar todo eso y además dejar de pagarlas sería contarlas dos veces
  const fuera = Math.min(cost, co.fuera), dentro = r2(cost - fuera), juntos = topeAh == null ? ah + cost : r2(Math.max(dentro, Math.min(ah + dentro, topeAh)) + fuera), todas = (k = 'base', m = plazo) => suma({ monthly: juntos, rate: v.puntos, monthlyFn: camb.ingreso().monthlyFn }, k, m), orden = l => l.slice().sort((a, b) => b.total - a.total || a.id.localeCompare(b.id)), [pri, seg] = orden(rows), hay = pri.total > .5;
  // ¿Aguanta la respuesta? Se repite con otros supuestos y se dice cuáles la cambian
  const cambia = [], prueba = (label, k, o = {}) => { const g = orden(rows.map(r => ({ ...r, total: suma(o[r.id] || camb[r.id](), k) })))[0]; if (g.id !== pri.id) cambia.push({ label, gana: g.id, name: g.name }); };
  if (hay) { prueba('En tus meses flojos', 'cons'); prueba('En el escenario favorable', 'fav'); prueba('Si el ingreso es la mitad', 'base', { ingreso: camb.ingreso(neto / 2) }); prueba('Si el ingreso tarda un año más', 'base', { ingreso: camb.ingreso(neto, desde + 12) }); if (v.puntos) prueba('Si el rendimiento no mejora', 'base', { rendimiento: {} }); }
  // Hasta qué impuesto seguiría ganando el ingreso: así no hace falta suponer una tasa
  const bruto = suma(camb.ingreso(v.ingreso)), otra = orden(rows.filter(r => r.id !== 'ingreso'))[0], topeImp = bruto > 0 && bruto > otra.total ? r2((1 - pos(otra.total) / bruto) * 100) : null;
  // Cuánto de cada palanca iguala a la primera
  const igual = r2(z.ini > 0 && v.puntos > 0 ? neto * 1200 / z.ini : 0), primero = [];
  if (z.deuda.total > 0) primero.push(`Antes que nada, tu deuda con intereses: te cuesta ${$(z.deuda.anual)} al año.`); if (liq.falta > 0) primero.push(`Te faltan ${$(liq.falta)} para cubrir ${DIAS} días con dinero que ya tienes. Lo que sumes va primero ahí, no a invertir.`); const em = B.situation(s, asOf).em; if (em.missing > 0) primero.push(`A tu fondo de emergencia le faltan ${$(em.missing)}. Buscar más rendimiento con riesgo viene después.`);
  if (h.months < B.MIN_MONTHS) falta.push(`Con ${B.MIN_MONTHS} meses completos se sabría mejor cuánto puedes ahorrar.`);
  const why = !hay ? ['Con estos números ninguna palanca cambia tu patrimonio.'] : [`En ${enTexto(plazo)} sumaría ${$(pri.total)}. La siguiente, "${seg.name}", ${$(seg.total)}.`, ...(pri.id === 'ingreso' && v.impuestoPct == null ? [topeImp >= 99.5 ? 'Falta tu impuesto, pero ninguna otra se acerca.' : `Falta tu impuesto. Seguiría primero mientras pagues menos de ${Math.floor(topeImp)}%.`] : []), ...(pri.id === 'rendimiento' && !pri.sinRiesgo ? ['Pero exige más riesgo: no es una mejora segura.'] : []), ...(z.ini > 0 && v.puntos > 0 ? [`Con ${$(z.ini)}, ganar ${$(neto)} más al mes pesa el primer año como ${Math.round(igual * 10) / 10} puntos de rendimiento.`] : [])];
  const provisional = z.nivel !== 'completo' || pri.id === 'ingreso' && v.impuestoPct == null || cambia.length > 0;
  return { errs: [], estado: !hay ? 'nada' : provisional ? 'provisional' : 'firme', rows: orden(rows), primera: hay ? pri.id : null, segunda: hay ? seg.id : null, porPlazo: PLAZOS.map(m => { const g = rows.slice().sort((a, b) => b.fin[m] - a.fin[m] || a.id.localeCompare(b.id))[0]; return { m, id: g.fin[m] > .5 ? g.id : null, name: g.name, v: g.fin[m], real: deHoy(g.fin[m], m, z.infl) }; }), todas: todas(), todasReal: deHoy(todas(), plazo, z.infl), infl: z.infl, cambia, topeImpuesto: topeImp, puntosIguales: igual, primero, why, meta, plazo, entrada: v, sinCambios: r2(base('base', plazo)), nivel: z.nivel, falta: [...new Set(falta)], aviso: X.AVISO, costos: co };
}
