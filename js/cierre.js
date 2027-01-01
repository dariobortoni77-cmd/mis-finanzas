// Cierre semanal: unos cinco minutos para ver qué pasó con tu dinero, confirmar pocos datos y decidir lo que sigue.
// Reutiliza core (totales), conservado (ahorro), rendimientos (cobrado), confianza (qué tan firme), impacto y diario (decisiones), distribucion (pagos) y paso (acciones).
// Solo lee, salvo guarda(): anota una foto de los totales para poder comparar la semana siguiente. Nunca cambia un saldo.
//
// Por qué hace falta la foto: la app guarda un solo precio por inversión, el más reciente. Sin una foto no se puede saber cuánto valían hace una semana.
// El cambio de tu patrimonio se explica renglón por renglón y suma EXACTO; lo que se registró después con fecha vieja aparece aparte, no se esconde.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as CO from './confianza.js';
import * as I from './impacto.js';
import * as DI from './distribucion.js';
import * as M from './dinero.js';
import * as X from './cierre-datos.js';
import { entries } from './diario.js';
import { conservado, nuevo } from './conservado.js';
import { paso } from './paso.js';
const { r2, todayStr, addDays, diffDays } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0));
const YMD = /^\d{4}-\d\d-\d\d$/, MIO = ['cotidiano', 'ahorro', 'patrimonio'], pesos = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });
// Las mismas cuentas que forman tu patrimonio neto: también una tarjeta tuya que usas para el negocio
export const esMia = a => MIO.includes(a.block) || a.type === 'credito' && !C.delNegocio(a);
export const MAXIMO = 31; // días: una foto más vieja ya no describe "la semana"

// ---------- Foto ----------
export function foto(s, asOf = todayStr()) {
  const mias = new Set(s.accounts.filter(esMia).map(a => a.id)), bal = C.balances(s, asOf), h = Object.values(C.holdings(s, asOf)).filter(p => mias.has(p.acc)), pat = new Set(s.accounts.filter(a => a.block === 'patrimonio').map(a => a.id));
  return { date: asOf, neto: C.blockTotals(s, asOf).neto, caja: r2(sum([...mias], id => bal[id])), inv: sum(h.filter(p => p.qty), p => p.value ?? p.cost), capital: C.patrimony(s, asOf).value, pos: Object.fromEntries(h.filter(p => p.qty || p.usd.any).map(p => [p.key, { q: p.qty, v: r2(p.value ?? p.cost), p: p.price, d: p.priceDate, ...(p.usd.any ? { fx: p.usd.sinceFx ?? null } : p.cur === 'USD' && p.ticker !== C.CASH_USD ? { us: 1 } : { fx: 0 }), a: pat.has(p.acc) ? 1 : 0 }])), usd: s.fx.USD?.rate ?? null, ...(s.fx.USD?.date ? { ud: s.fx.USD.date } : {}) };
}
export const fotos = s => Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('cierre:') && x?.v?.date && YMD.test(x.v.date)).map(([, x]) => x.v).sort((a, b) => a.date.localeCompare(b.date));
export const guarda = (s, asOf = todayStr()) => { const k = 'cierre:' + asOf, was = R.cfg(s, k); R.setCfg(s, k, foto(s, asOf), asOf); return () => R.setCfg(s, k, was, asOf); };
// El periodo empieza donde terminó el cierre anterior: así ningún día se cuenta dos veces ni se queda fuera
export function periodo(s, asOf = todayStr(), desde = null) {
  const f = fotos(s).filter(x => x.date < asOf), ult = f.at(-1) || null; if (desde) return { desde, hasta: asOf, foto: f.find(x => x.date === addDays(desde, -1)) || null };
  return ult && diffDays(ult.date, asOf) <= MAXIMO ? { desde: addDays(ult.date, 1), hasta: asOf, foto: ult } : { desde: addDays(asOf, -6), hasta: asOf, foto: null, vieja: ult?.date || null };
}

// ---------- De dónde viene el cambio de tu patrimonio ----------
// neto(hoy) − neto(foto) = ingresos − gastos + rendimientos − costos + negocio + ajustes + corregido + precio + dólar. Exacto
const INVIERTE = t => ['compra', 'venta', 'cambio'].includes(t.kind) || t.kind === 'transfer' && t.usd > 0;
export function puente(s, f, hasta) {
  if (!f) return null; const ya = foto(s, hasta), mias = new Set(s.accounts.filter(esMia).map(a => a.id)), o = { ingresos: 0, gastos: 0, rendimientos: 0, costos: 0, negocio: 0, ajustes: 0 }; let puesto = 0, enUsd = 0, alta = 0;
  for (const t of C.liveTx(s)) {
    if (t.date <= f.date || t.date > hasta) continue; const x = r2(C.txEffects(t).filter(([id]) => mias.has(id)).reduce((a, [, v]) => a + v, 0));
    if (t.kind === 'posicion') { if (mias.has(t.acc)) { const v = t.valIni > 0 ? t.valIni : t.cost || 0; alta = r2(alta + v); o.ajustes = r2(o.ajustes + v); } continue; }
    if (INVIERTE(t)) { puesto = r2(puesto - x); continue; }
    if (t.kind === 'dividendo' && t.cur === 'USD' && mias.has(t.acc)) { const v = t.fx > 0 ? r2((t.usd - (t.feeUSD || 0)) * t.fx) : 0; enUsd = r2(enUsd + v); o.rendimientos = r2(o.rendimientos + v); continue; }
    if (!x) continue; const k = t.kind === 'ingreso' ? 'ingresos' : ['gasto', 'reembolso'].includes(t.kind) ? 'gastos' : ['rendimiento', 'dividendo'].includes(t.kind) ? 'rendimientos' : t.kind === 'ajuste' && ['isr', 'comision_cta'].includes(t.sub) ? 'costos' : t.kind === 'transfer' ? 'negocio' : 'ajustes'; o[k] = r2(o[k] + x);
  }
  // Lo que hoy dice la app que había ese día, contra lo que decía entonces: es lo que registraste o corregiste después
  const antes = foto(s, f.date), titulos = sum([...new Set([...Object.keys(antes.pos), ...Object.keys(f.pos || {})])], k => { const a = antes.pos[k], b = f.pos?.[k], d = r2((a?.q || 0) - (b?.q || 0)); if (Math.abs(d) < 1e-6) return 0; const p = a?.q ? a.v / a.q : b?.q ? b.v / b.q : 0; return d * p; }), corregido = r2(antes.caja - f.caja + titulos);
  // Lo que entró por una venta sin compra registrada no es ganancia de precio
  const sueltas = sum(C.huecos(s, hasta).filter(x => x.date > f.date && mias.has(x.acc)), x => C.porAclarar(s, x, ya.usd || 0)); o.ajustes = r2(o.ajustes + sueltas);
  const inversion = r2(ya.inv - f.inv - puesto - enUsd - alta - titulos - sueltas), claves = [...new Set([...Object.keys(ya.pos), ...Object.keys(f.pos || {})])];
  // Con dólares tuyos, core ya separa los dos efectos. Lo que compraste en pesos y cotiza en dólares (us) se separa con el precio y el dólar de las dos fotos, solo si no cambiaron los títulos
  const fxDe = k => { const a = ya.pos[k], b = f.pos?.[k]; if (a?.us || b?.us) return a && b && a.q === b.q && b.p > 0 && f.usd > 0 && ya.usd > 0 ? r2(b.q * b.p * (ya.usd - f.usd)) : a?.q || b?.q ? null : 0; if (a && a.fx == null || b && b.fx == null || b && !a && b.fx) return null; return (a?.fx || 0) - (b?.fx || 0); };
  const efectos = claves.map(fxDe), dolar = efectos.some(x => x == null) ? null : sum(efectos), sinPrecio = Object.entries(ya.pos).filter(([k, p]) => p.q > 0 && k.split('@')[0] !== C.CASH_USD && (p.p == null || f.pos?.[k] && p.d === f.pos[k].d)).map(([k]) => k.split('@')[0]);
  return { ...o, corregido, inversion, precio: dolar == null ? null : r2(inversion - dolar), dolar, cambio: r2(ya.neto - f.neto), antes: f.neto, hoy: ya.neto, capital: { antes: f.capital, hoy: ya.capital, cambio: r2(ya.capital - f.capital) }, sinPrecio: [...new Set(sinPrecio)], suma: r2(Object.values(o).reduce((a, b) => a + b, 0) + corregido + inversion) };
}

// ---------- Todo junto ----------
export const SEGUNDOS = { resumen: 45, datos: 0, inversiones: 30, decisiones: 30, compromisos: 40, acciones: 45 };
// Los saldos por comparar y las preguntas salen de cierre-datos.js. Solo entran las que caben en el tiempo
export const POR_CUENTA = 25, MAX_CUENTAS = 3, PARA_DATOS = 110;
export function cierre(s, { asOf = todayStr(), desde = null } = {}) {
  const per = periodo(s, asOf, desde), datos = X.datos(s, { asOf, desde: per.desde }), { hasta } = per, st = C.rangeStats(s, per.desde, hasta), list = CO.facts(s, { asOf }), pasoHoy = paso(s, { asOf }), con = conservado(s, { asOf }), k = R.confirmedBetween(s, per.desde, hasta), pte = puente(s, per.foto, hasta), dentro = d => d >= per.desde && d <= hasta;
  const fuera = C.liveTx(s).filter(t => dentro(t.date) && t.kind === 'rendimiento' && ['ahorro', 'cotidiano'].includes(C.blockOf(s, t.acc)));
  const gastado = -sum(C.liveTx(s).filter(t => dentro(t.date) && t.kind === 'ajuste' && ['isr', 'comision_cta'].includes(t.sub) && ['ahorro', 'cotidiano'].includes(C.blockOf(s, t.acc))), t => t.amt), costos = r2(k.costs + gastado), directo = r2(sum(C.liveTx(s).filter(t => dentro(t.date) && t.kind === 'ingreso' && C.blockOf(s, t.acc) === 'patrimonio'), t => t.amt) - st.direct);
  const rendimientos = { intereses: r2(k.interest + sum(fuera, t => t.amt)), dividendos: k.dividends, ventas: k.realized, costos, cobrado: r2(k.interest + k.dividends + sum(fuera, t => t.amt) - costos), nota: k.realized ? 'La ganancia al vender se muestra aparte: no se repite sola.' : null };
  // Dudas que tocan lo que se ve aquí
  const dudas = list.filter(f => ['saldo', 'movs', 'fijos'].includes(f.area) && ['contradictorio', 'desconocido'].includes(f.state) || f.area === 'movs' && f.fix?.type === 'revisar' || f.area === 'fijos' || f.tapado).map(f => `${f.what}: ${f.why}`), cuentas = datos.cuentas.filter(c => c.revisar && c.confirma), usa = Math.min(cuentas.length, MAX_CUENTAS) * POR_CUENTA; // conciliar pide el estado de cuenta: no cabe en cinco minutos
  let queda = PARA_DATOS - usa; const preguntas = datos.preguntas.filter(q => !['conciliar', 'saldo', 'ajuste'].includes(q.fix?.type) && (queda -= q.secs || 30) >= 0);
  const props = I.proposals(s), val = I.value(s, { asOf, from: per.desde }), decisiones = { respondidas: props.filter(p => p.answer && dentro(p.answer.date)).map(p => ({ title: p.title, status: p.status, reason: p.answer.reason })), aplicadas: props.filter(p => p.applied && dentro(p.applied.date)).map(p => ({ title: p.title, date: p.applied.date })), resultados: props.flatMap(p => p.results.filter(r => dentro(r.date)).map(r => ({ title: p.title, net: r.net, how: r.how }))), diario: entries(s).filter(e => dentro(e.date)).map(e => ({ title: e.title, status: e.status, reason: e.reason })), planes: con.rows.filter(r => dentro(r.date)).map(r => ({ id: r.id, amt: r.amt, aprobado: r.aprobado, realizado: r.realizado, estado: r.estado })), porMedir: datos.impacto.medir.filter(m => m.net != null), valor: val.lines.length ? { comprobado: val.proven, estimado: val.estimated } : null };
  // Lo que viene: pagos, ingresos, fechas de tu dinero y lo que aprobaste y todavía no mueves
  const fin = addDays(hasta, 7), pagos = DI.pagosPorVenir(s, hasta, fin).list.filter(p => (p.fecha || p.date) <= fin) /* el reparto aparta antes lo que se paga después; aquí solo va lo que vence */, rec = C.misFijos(s, addDays(hasta, 1), fin).pending, entra = rec.filter(p => p.r.kind === 'ingreso').map(p => ({ name: p.r.name, date: p.date, amt: p.amt })), cargos = rec.filter(p => p.r.kind === 'gasto' && s.accounts.find(a => a.id === p.r.acc)?.type === 'credito').map(p => ({ name: p.r.name, date: p.date, amt: p.amt }));
  const mm = M.myMoney(s, { asOf }), fechas = [...mm.hoy, ...mm.vigilar].filter(x => x.due && x.due >= hasta && x.due <= fin).map(x => ({ title: x.title, date: x.due })), mover = DI.enPie(s, hasta).filter(p => p.k !== 'disfrutar' && !p.ahi).reduce((m, p) => ({ ...m, [p.k]: r2((m[p.k] || 0) + p.amt) }), {});
  const compromisos = { hasta: fin, pagos, total: sum(pagos, p => p.amt), cargos, entra, entraTotal: sum(entra, p => p.amt), fechas, mover: Object.entries(mover).map(([q, amt]) => ({ key: q, label: DI.PARTES[q], amt })) };
  const ahorro = { ...nuevo(s, per.desde, hasta), planes: con.total, exigencia: con.exigencia }, segs = Object.values(SEGUNDOS).reduce((a, b) => a + b, 0) + usa + sum(preguntas, q => q.secs || 30);
  const enPesos = [...new Set(Object.values(C.holdings(s, asOf)).filter(p => p.qty > 0 && !p.usd.any && p.cur !== 'USD' && ['etf', 'accion'].includes(s.assets[p.ticker]?.cls)).map(p => p.ticker))];
  const avisos = []; if (pte && enPesos.length) avisos.push(`${enPesos.slice(0, 4).join(', ')} se ${enPesos.length > 1 ? 'registran' : 'registra'} en pesos: si depende del dólar, ese efecto va dentro del precio.`); if (!per.foto) avisos.push(per.vieja ? `Tu último cierre fue el ${per.vieja}: es muy viejo para comparar. Al terminar queda guardado este.` : 'Es tu primer cierre: todavía no hay con qué comparar el valor de tu dinero. Al terminar queda guardado.');
  if (pte?.sinPrecio.length) avisos.push(`No actualizaste el precio de ${pte.sinPrecio.slice(0, 4).join(', ')}: su cambio de valor no aparece.`); if (pte && pte.dolar == null) avisos.push('Falta un tipo de cambio de origen: no se puede separar el efecto del dólar.'); if (pte?.corregido) avisos.push(`Registraste o corregiste ${pesos(pte.corregido)} con fecha anterior al último cierre. Se muestra aparte.`);
  return { ...per, asOf, dias: diffDays(per.desde, hasta) + 1, resumen: { ingresos: st.income, gastos: st.expense, neto: st.net, aparte: directo, porCategoria: Object.entries(st.byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, amt]) => ({ name, amt })) }, ahorro, rendimientos, puente: pte, decisiones, compromisos, acciones: { estado: pasoHoy.estado, frase: pasoHoy.frase, principal: pasoHoy.principal, secundarias: pasoHoy.secundarias, falta: pasoHoy.info.falta }, preguntas, cuentas, dudas, nivel: dudas.length ? 'provisional' : 'firme', confirmado: CO.diagnosis(s, { asOf, list }).confirmed, avisos, minutos: Math.max(1, Math.round(segs / 60)), segundos: segs };
}
