// Resultado de las inversiones y del patrimonio entre dos fechas. Solo lee: no guarda, no mueve dinero y no usa internet.
//
// Tres preguntas que no son la misma:
//   ¿cuánto creció mi patrimonio?      cambio     = después − antes
//   ¿cuánto dinero metí o saqué?       flujos     = aportes, retiros, ingresos, gastos, altas…
//   ¿cuánto ganaron mis inversiones?   resultado  = precio + dólar + intereses + dividendos − retenciones − comisiones − impuestos
// Siempre: cambio = resultado + flujos. Si no cuadra al centavo, residuo lo dice (y las pruebas lo exigen en cero).
//
// Cómo se separa el dólar: entre dos operaciones la cantidad no cambia, así que cada tramo es
//   dólar = cantidad × precio anterior × cambio del dólar     precio = cantidad × cambio del precio × dólar nuevo
// y los tramos se suman. Lo vendido deja de moverse con el dólar el día que se vendió.
//
// Lo que no se puede demostrar no cuenta como ganancia: va a porAclarar. Lo que no tiene precio de esas fechas da null, nunca cero.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import * as P from './precios.js';
import { metaOf } from '../riesgo.js';
import { esMia } from '../cierre.js';
const { r2, todayStr, addDays, diffDays, monthOf, CASH_USD } = C, sum = (l, f = x => x) => l.reduce((t, x) => t + (f(x) || 0), 0);
const acc = (s, id) => s.accounts.find(a => a.id === id);
export const deInversion = s => s.accounts.filter(a => a.block === 'patrimonio').map(a => a.id);
export const deTodo = s => s.accounts.filter(esMia).map(a => a.id);

// ---------- Periodos ----------
// tol: días de antigüedad que se aceptan en un precio. Es una tolerancia técnica (fines de semana, puentes), no una regla de inversión
export const PERIODOS = { dia: ['Último día', 5], semana: ['7 días', 5], mes: ['Un mes', 7], trimestre: ['Tres meses', 10], anio: ['Un año', 15], mesActual: ['Este mes', 7], trimestreActual: ['Este trimestre', 10], anioActual: ['Este año', 15], inicio: ['Desde el inicio', 7] };
const atras = (d, n) => { let ym = monthOf(d); for (let i = 0; i < n; i++) ym = C.prevMonth(ym); return `${ym}-${C.pad(Math.min(+d.slice(8), C.daysInMonth(ym)))}`; };
export function rango(tipo, asOf = todayStr()) {
  const ym = monthOf(asOf), y = asOf.slice(0, 4), q = `${y}-${C.pad(Math.floor((+ym.slice(5) - 1) / 3) * 3 + 1)}`;
  const desde = { dia: () => addDays(asOf, -1), semana: () => addDays(asOf, -7), mes: () => atras(asOf, 1), trimestre: () => atras(asOf, 3), anio: () => atras(asOf, 12), mesActual: () => addDays(ym + '-01', -1), trimestreActual: () => addDays(q + '-01', -1), anioActual: () => `${y - 1}-12-31`, inicio: () => null }[tipo];
  if (!desde) throw new Error('Periodo desconocido: ' + tipo); return { tipo, desde: desde(), hasta: asOf, tol: PERIODOS[tipo][1] };
}

// ---------- Valor en una fecha ----------
// Con precios de esa fecha, no con los de hoy. v: null si falta alguno; faltan dice cuáles; edad: días del dato más viejo que se usó
export function valor(s, d, { cuentas = deInversion(s), h = P.historial(s), tol = 7 } = {}) {
  const en = new Set(cuentas), b = C.balances(s, d), faltan = []; let v = sum(cuentas, id => b[id]), edad = 0; const caja = r2(v);
  for (const p of Object.values(C.holdings(s, d))) { if (!en.has(p.acc) || Math.abs(p.qty) < 1e-8) continue; const u = unidad(s, h, p.ticker, d, tol); if (!u) { faltan.push(falta(h, p.ticker, d, tol)); continue; } v += p.qty * u.m; edad = Math.max(edad, u.edad); }
  return { v: faltan.length ? null : r2(v), parcial: r2(v), caja, faltan, edad };
}
// Una unidad en pesos ese día. m pesos, u dólares, f tipo de cambio (u y f: null si no se pueden separar)
function unidad(s, h, tk, d, tol) {
  if (tk === CASH_USD) { const f = P.dolar(h, d, tol); return f && { m: f.p, u: 1, f: f.p, edad: f.edad, dp: null, df: f.d }; }
  if (s.assets[tk]?.cls === 'efectivo' && !h.precios[tk]) return { m: 1, u: null, f: null, edad: 0, dp: d, df: null };
  const x = P.precio(h, tk, d, tol); if (!x) return null; if (x.c === 'MXN') return { m: x.p, u: null, f: null, edad: x.edad, dp: x.d, df: null };
  const f = P.dolar(h, d, tol); return f && { m: x.p * f.p, u: x.p, f: f.p, edad: Math.max(x.edad, f.edad), dp: x.d, df: f.d };
}
const falta = (h, tk, d, tol) => ({ ticker: tk, fecha: d, que: tk === CASH_USD || P.precio(h, tk, d, tol) ? 'dolar' : 'precio' });

// ---------- Resultado de un periodo ----------
// desde: cierre de ese día (no se incluye lo que pasó ese día); null = desde el principio. hasta: se incluye.
export function periodo(s, { desde = null, hasta = todayStr(), cuentas = deInversion(s), h = P.historial(s), tol = 7 } = {}) {
  const en = new Set(cuentas), H0 = desde ? Object.values(C.holdings(s, desde)) : [], H1 = Object.values(C.holdings(s, hasta)), B0 = desde ? C.balances(s, desde) : {}, B1 = C.balances(s, hasta);
  const L = C.liveTx(s).filter(t => t.date <= hasta && (!desde || t.date > desde)).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const movs = [], dudas = [], faltan = [], avisos = new Set(), filas = new Map();
  const fila = (tk, a) => { const k = tk + '|' + a; if (!filas.has(k)) filas.set(k, { ticker: tk, acc: a, dentro: en.has(a), q0: 0, q1: 0, q: 0, pt: null, usd: false, precio: 0, dolar: 0, sinSeparar: 0, dividendos: 0, retenciones: 0, comisiones: 0, porAclarar: 0, traspasos: 0, comprado: 0, vendido: 0, altas: 0 }); return filas.get(k); };
  const mov = (d, v, tipo, t) => { if (Math.abs(v) > 1e-9) movs.push({ d, v, tipo, id: t?.id || null }); };
  // Tipo de cambio de una operación: el suyo, el de esos días o, si no hay, uno lejano (se avisa; solo cambia cuánto se atribuye a cada cosa, no el total)
  const fxs = new Map(), fx = t => { if (!fxs.has(t.id)) { let f = t.fx > 0 ? t.fx : P.dolar(h, t.date, 5)?.p; if (!f) { f = P.dolar(h, t.date, 400)?.p || h.dolar.find(x => x.d > t.date)?.p || null; if (f) avisos.add('fxLejano'); } fxs.set(t.id, f); } return fxs.get(t.id); };
  let sinDolar = false; const conFx = (t, usd) => { const f = fx(t); if (!f) { if (usd) sinDolar = true; return 0; } return usd * f; };

  for (const p of H0) Object.assign(fila(p.ticker, p.acc), { q0: p.qty, q: p.qty, c0: p.costPending ? null : p.cost }); for (const p of H1) Object.assign(fila(p.ticker, p.acc), { q1: p.qty, c1: p.costPending ? null : p.cost, p1: p });
  const enUsd = new Set([...L, ...C.liveTx(s)].filter(t => t.ticker && t.cur === 'USD').map(t => t.ticker));
  for (const f of filas.values()) if (f.ticker !== CASH_USD) {
    f.u0 = f.q0 > 1e-8 ? unidad(s, h, f.ticker, desde, tol) : null; f.u1 = f.q1 > 1e-8 ? unidad(s, h, f.ticker, hasta, tol) : null; f.usd = enUsd.has(f.ticker) || f.u0?.u != null || f.u1?.u != null; f.pt = f.u0;
    f.falta = f.q0 > 1e-8 && !f.u0 ? falta(h, f.ticker, desde, tol) : f.q1 > 1e-8 && !f.u1 ? falta(h, f.ticker, hasta, tol) : null;
  }
  // Mueve la fila hasta un punto nuevo (precio y dólar de ese momento) con la cantidad que tenía, y luego cambia la cantidad
  const avanza = (f, pt, dq = 0) => { const a = f.pt; if (a && Math.abs(f.q) > 1e-9) { if (a.u != null && pt.u != null) { f.dolar += f.q * a.u * (pt.f - a.f); f.precio += f.q * pt.f * (pt.u - a.u); } else if (!f.usd) f.precio += f.q * (pt.m - a.m); else f.sinSeparar += f.q * (pt.m - a.m); } f.pt = pt; f.q += dq; };
  const punto = (f, t, total, enDolares) => { const c = fx(t); if (enDolares) { if (!c) sinDolar = true; const u = total / t.qty; return { u, f: c || 0, m: u * (c || 0) }; } const m = total / t.qty; return f.usd && c ? { m, u: m / c, f: c } : { m, u: null, f: null }; };

  // ---------- Operaciones con títulos ----------
  const ORDEN = { posicion: 0, compra: 1, venta: 2 }, ops = L.filter(t => t.kind in ORDEN && t.ticker && t.ticker !== CASH_USD).sort((a, b) => a.date.localeCompare(b.date) || ORDEN[a.kind] - ORDEN[b.kind] || a.ts - b.ts);
  for (const t of ops) {
    const usd = t.cur === 'USD', f = fila(t.ticker, t.acc), total = t.kind !== 'posicion' ? (usd ? t.usd : t.amt) : usd ? t.valIniUSD || t.costUSD || 0 : t.valIni || t.cost || 0;
    let pt = punto(f, t, total, usd);
    if (t.kind === 'posicion') {
      if (usd && t.valIni > 0) pt = { ...pt, m: t.valIni / t.qty, f: pt.u ? t.valIni / t.qty / pt.u : pt.f }; // el valor en pesos que se registró manda sobre el calculado
      if (!(usd ? t.valIniUSD > 0 || t.valIni > 0 : t.valIni > 0)) avisos.add('altaACosto'); const v = pt.m * t.qty; avanza(f, pt, t.qty); f.altas += v; if (f.dentro) mov(t.date, v, 'altas', t); continue;
    }
    const com = usd ? conFx(t, t.feeUSD || 0) : t.fee || 0; f.comisiones += com;
    if (t.kind === 'compra') { avanza(f, pt, t.qty); f.comprado += pt.m * t.qty; continue; }
    let falto = t.qty - Math.max(0, f.q); // lo que no tenía en esa casa: primero se toma de las otras, como en core.js
    for (const o of filas.values()) { if (!(falto > 1e-6)) break; if (o === f || o.ticker !== f.ticker || !(o.q > 1e-8)) continue; const x = Math.min(o.q, falto), v = x * pt.m; avanza(o, pt, -x); o.traspasos -= v; avanza(f, pt, x); f.traspasos += v; if (o.dentro !== f.dentro) mov(t.date, f.dentro ? v : -v, 'traspasos', t); falto -= x; }
    const hay = falto > 1e-6 ? t.qty - falto : t.qty; avanza(f, pt, -hay); f.vendido += pt.m * hay;
    if (falto > 1e-6) { const v = falto * pt.m; f.porAclarar += v; if (f.dentro) { mov(t.date, v, 'porAclarar', t); dudas.push({ tipo: 'ventaSinCompra', id: t.id, date: t.date, acc: t.acc, ticker: t.ticker, monto: r2(v) }); } }
  }
  for (const f of filas.values()) if (f.ticker !== CASH_USD) {
    const d = f.q1 - f.q; if (Math.abs(d) > 1e-6 && f.pt) { const v = d * f.pt.m; f.traspasos += v; f.q += d; if (f.dentro) mov(hasta, v, 'traspasos'); } // cuál casa prestó los títulos se decide en core.js: aquí solo se ajusta el reparto
    if (f.u1 && f.pt) avanza(f, f.u1);
    // El mismo precio al principio y al final no demuestra que no cambió: nadie lo actualizó
    if (!f.falta && f.q0 > 1e-8 && f.q1 > 1e-8 && !ops.some(t => t.ticker === f.ticker)) { if (f.u0.dp === f.u1.dp && f.u0.dp) f.falta = { ticker: f.ticker, fecha: hasta, que: 'precio', igual: f.u0.dp }; else if (f.u1.df && f.u0.df === f.u1.df) f.falta = { ticker: f.ticker, fecha: hasta, que: 'dolar', igual: f.u0.df }; }
  }

  // ---------- Dinero que entra, sale y se cobra ----------
  const rep = new Map(C.repetidos(s, hasta).map(x => [x.id, x])), T = { intereses: 0, comisionesCuenta: 0, impuestos: 0 }, usdMx = new Map(), porCta = new Map(), cta = a => { if (!porCta.has(a)) porCta.set(a, { intereses: 0, comisiones: 0, impuestos: 0 }); return porCta.get(a); };
  const casa = a => { const f = fila(CASH_USD, a); if (!usdMx.has(a)) usdMx.set(a, { dq: 0, mx: 0 }); return [f, usdMx.get(a)]; };
  for (const t of L) {
    // Dólares en efectivo: entran y salen a sus pesos de ese día. La diferencia contra lo que valen al final es del dólar
    const d = C.usdDelta(t); if (d) { const [, m] = casa(d.acc); m.dq += d.usd; m.mx += ['cambio', 'transfer'].includes(t.kind) ? Math.sign(d.usd) * t.amt : conFx(t, d.usd); }
    if (t.kind === 'posicion' && t.ticker === CASH_USD) { const [f, m] = casa(t.acc), v = t.valIni > 0 ? t.valIni : conFx(t, t.qty); m.dq += t.qty; m.mx += v; f.altas += v; if (f.dentro) mov(t.date, v, 'altas', t); continue; }
    if (t.kind === 'transfer') {
      const a = en.has(t.acc), b = en.has(t.to); if (a === b) continue; const otra = acc(s, a ? t.to : t.acc); mov(t.date, a ? -t.amt : t.amt, C.delNegocio(otra) && cuentas.length && cuentas.some(id => C.blockOf(s, id) !== 'patrimonio') ? 'negocio' : a ? 'retiros' : 'aportes', t);
      if (a && t.usd > 0 && rep.has(t.id)) duda(rep.get(t.id)); continue;
    }
    if (!en.has(t.acc)) continue;
    if (t.kind === 'dividendo') {
      const usd = t.cur === 'USD', f = filas.get(t.ticker + '|' + t.acc) || [...filas.values()].find(x => x.ticker === t.ticker && x.dentro) || fila(t.ticker || '—', t.acc), bruto = usd ? conFx(t, t.usd) : t.amt, ret = usd ? conFx(t, t.feeUSD || 0) : 0;
      if (rep.has(t.id)) { const v = bruto - ret; f.porAclarar += v; mov(t.date, v, 'porAclarar', t); dudas.push({ ...rep.get(t.id), monto: r2(v) }); } else { f.dividendos += bruto; f.retenciones += ret; }
    } else if (t.kind === 'rendimiento') { if (rep.has(t.id)) { mov(t.date, t.amt, 'porAclarar', t); dudas.push({ ...rep.get(t.id), monto: t.amt }); } else { T.intereses += t.amt; cta(t.acc).intereses += t.amt; } }
    else if (t.kind === 'comision') { const v = conFx(t, t.usd); T.comisionesCuenta += v; cta(t.acc).comisiones += v; }
    else if (t.kind === 'ingreso') mov(t.date, t.amt, 'ingresos', t); else if (t.kind === 'gasto') mov(t.date, -t.amt, 'gastos', t); else if (t.kind === 'reembolso') mov(t.date, t.amt, 'gastos', t);
    else if (t.kind === 'ajuste') { if (t.sub === 'isr') { T.impuestos -= t.amt; cta(t.acc).impuestos -= t.amt; } else if (t.sub === 'comision_cta') { T.comisionesCuenta -= t.amt; cta(t.acc).comisiones -= t.amt; } else mov(t.date, t.amt, ['inicial', 'inicial_rend'].includes(t.sub) ? 'altas' : 'ajustes', t); }
  }
  function duda(x) { if (x.dudoso > 0) { const f = fila(CASH_USD, x.acc); f.aparta = (f.aparta || 0) + x.dudoso; } dudas.push({ ...x, monto: x.dudoso }); }
  for (const f of filas.values()) if (f.ticker === CASH_USD) {
    const m = usdMx.get(f.acc) || { dq: 0, mx: 0 }, f0 = f.q0 && P.dolar(h, desde, tol), f1 = f.q1 && P.dolar(h, hasta, tol); f.usd = true; f.u0 = f0 ? { m: f0.p, df: f0.d } : null; f.u1 = f1 ? { m: f1.p, df: f1.d } : null;
    if ((Math.abs(f.q0) > .005 && !f0) || (Math.abs(f.q1) > .005 && !f1)) { f.falta = falta(h, CASH_USD, f0 || !f.q0 ? hasta : desde, tol); continue; }
    if (f0 && f1 && f0.d === f1.d && Math.abs(f.q0) > .005 && !m.dq && Math.abs(f.q1) > .005) f.falta = { ticker: CASH_USD, fecha: hasta, que: 'dolar', igual: f0.d };
    const d = f.q1 - f.q0 - m.dq, v1 = f.q1 * (f1?.p || 0), v = Math.abs(d) > .005 ? d * (f1?.p || P.dolar(h, hasta, 400)?.p || 0) : 0; f.traspasos += v; if (f.dentro) mov(hasta, v, 'traspasos'); f.dolar += v1 - f.q0 * (f0?.p || 0) - m.mx - v;
  }
  // Ventas y conversiones que no cuadran (core.js): su ganancia espera. Nunca se aparta más de lo que esa inversión ganó en el periodo
  for (const x of C.huecos(s, hasta)) if (x.mxn > 0 && en.has(x.acc) && (!desde || x.date > desde)) { const f = fila(x.ticker, x.acc); f.aparta = (f.aparta || 0) + x.mxn; f.cuando = x.date; dudas.push({ ...x, monto: x.mxn }); } else if (en.has(x.acc) && (!desde || x.date > desde) && x.tipo !== 'titulos') dudas.push({ ...x, monto: null });
  for (const f of filas.values()) if (f.aparta > 0) { const g = f.precio + f.dolar + f.sinSeparar, k = Math.max(0, Math.min(f.aparta, g)); if (k > 0) { for (const c of ['precio', 'dolar', 'sinSeparar']) f[c] *= 1 - k / g; f.porAclarar += k; if (f.dentro) mov(f.cuando || hasta, k, 'porAclarar'); } }

  // ---------- Totales ----------
  const out = [...filas.values()].filter(f => f.dentro && (Math.abs(f.q0) > 1e-8 || Math.abs(f.q1) > 1e-8 || f.comprado || f.vendido || f.altas || f.dividendos || f.porAclarar || Math.abs(f.dolar) > .005)).map(f => {
    const o = { ticker: f.ticker, acc: f.acc, qAntes: f.q0, q: f.q1, antes: f.u0 ? r2(f.q0 * f.u0.m) : f.q0 ? null : 0, despues: f.u1 ? r2(f.q1 * f.u1.m) : Math.abs(f.q1) > 1e-8 ? null : 0, enDolares: f.usd, dolarDentro: !f.usd && metaOf(s, f.ticker).usd === true, falta: f.falta || null }, no = !!f.falta || (sinDolar && f.usd);
    for (const k of ['comprado', 'vendido', 'altas', 'dividendos', 'retenciones', 'comisiones', 'porAclarar', 'traspasos']) o[k] = r2(f[k]); for (const k of ['precio', 'dolar', 'sinSeparar']) o[k] = no ? null : r2(f[k]);
    o.resultado = no ? null : r2(f.precio + f.dolar + f.sinSeparar + f.dividendos - f.retenciones - f.comisiones); o.exacto = no ? null : f.precio + f.dolar + f.sinSeparar + f.dividendos - f.retenciones - f.comisiones;
    if (f.ticker !== CASH_USD) { o.realizada = r2(sum((f.p1?.sold || []).filter(x => !desde || x.date > desde), x => x.res)); o.realizadaIncompleta = !!f.p1?.realizedPending; o.costo = f.c1 ?? null; o.noRealizada = f.q1 <= 1e-8 ? 0 : f.c1 != null && o.despues != null ? r2(o.despues - f.c1) : null; const n0 = f.q0 <= 1e-8 ? 0 : f.c0 != null && o.antes != null ? r2(o.antes - f.c0) : null; o.cambioNoRealizada = o.noRealizada == null || n0 == null ? null : r2(o.noRealizada - n0); }
    return o;
  }).sort((a, b) => Math.abs(b.resultado || 0) - Math.abs(a.resultado || 0) || (a.ticker + a.acc < b.ticker + b.acc ? -1 : 1));
  for (const f of out) if (f.falta) faltan.push(f.falta); const ok = !faltan.length && !sinDolar; if (sinDolar) faltan.push({ ticker: CASH_USD, fecha: null, que: 'dolar' });
  const val = (bal, k) => (out.some(f => f[k] == null) ? null : r2(sum(cuentas, id => bal[id]) + sum(out, f => f[k]))), antes = desde ? val(B0, 'antes') : 0, despues = val(B1, 'despues'), TIPOS = ['aportes', 'retiros', 'ingresos', 'gastos', 'negocio', 'altas', 'ajustes', 'porAclarar', 'traspasos'], flujos = Object.fromEntries(TIPOS.map(k => [k, r2(sum(movs.filter(m => m.tipo === k), m => m.v))]));
  const partes = f => r2(sum(out, f)), fijo = T.intereses - T.comisionesCuenta - T.impuestos, exacto = sum(out, f => f.exacto) + fijo, neto = sum(movs, m => m.v);
  const o = { desde, hasta, tol, cuentas: [...cuentas], ok, firme: ok && !dudas.length, antes, despues, cambio: antes == null || despues == null ? null : r2(despues - antes), flujos, flujoNeto: r2(neto), resultado: ok ? r2(exacto) : null, parcial: r2(exacto),
    precio: ok ? partes(f => f.precio) : null, dolar: ok ? partes(f => f.dolar) : null, sinSeparar: ok ? partes(f => f.sinSeparar) : null, intereses: r2(T.intereses), dividendos: partes(f => f.dividendos), retenciones: partes(f => f.retenciones), impuestos: r2(T.impuestos), comisiones: r2(T.comisionesCuenta + sum(out, f => f.comisiones)),
    porAclarar: flujos.porAclarar, dudas, faltan, avisos: [...avisos], movs: movs.sort((a, b) => a.d.localeCompare(b.d)), filas: out, porCuenta: Object.fromEntries([...porCta].map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([i, n]) => [i, r2(n)]))])) };
  o.realizada = r2(sum(out, f => f.realizada)); o.realizadaIncompleta = out.some(f => f.realizadaIncompleta); o.noRealizada = out.some(f => f.noRealizada === null) ? null : r2(sum(out, f => f.noRealizada)); o.residuo = ok && o.cambio != null ? r2(o.cambio - exacto - neto) : null; return o;
}

// ---------- Porcentajes ----------
// Simple (Dietz): resultado entre el capital que en promedio estuvo trabajando. Sirve con pocos precios; es una aproximación
// Lo que entra un día trabaja desde ese día; lo que sale, hasta ese día. Así un aporte grande no reparte su ganancia entre el dinero que había antes
const inicioDe = r => r.desde || (r.movs[0]?.d ?? r.hasta);
export function capitalMedio(r) { if (r.antes == null) return null; const a = inicioDe(r), n = diffDays(a, r.hasta); return r.antes + sum(r.movs, m => m.v * (n > 0 ? Math.min(1, (diffDays(m.d, r.hasta) + (m.v > 0 ? 1 : 0)) / n) : 1)); }
export const simple = r => { const k = capitalMedio(r); return r.resultado == null || !(k > .005) ? null : r.resultado / k; };
// Cuánto creció el dinero entre base y v, si el día d entró o salió neto. Con dinero nuevo se parte en dos: lo que ya había, hasta el momento del aporte
// (al precio en que se compró ese día o al cierre), y todo junto desde ahí. Un retiro cuenta al cierre. null: no se puede medir
export function tramo(s, { base, d, v, neto, cuentas, h, tol }) {
  if (!(neto > 0)) return base > .005 ? { k: (v - neto) / base, mismoDia: false } : Math.abs(v - neto) <= .01 ? { k: 1, vacio: true } : null;
  let previo = base > .005 ? antesDe(s, d, { cuentas, h, tol }) : 0; if (base > .005 && !(previo > 0)) previo = base; const pos = v / (previo + neto); return { k: (base > .005 ? previo / base : 1) * pos, mismoDia: Math.abs(pos - 1) > 1e-6 };
}
function antesDe(s, d, { cuentas, h, tol }) {
  const en = new Set(cuentas), ayer = addDays(d, -1), b = C.balances(s, ayer), marca = new Map(); let v = sum(cuentas, id => b[id]);
  for (const t of C.liveTx(s).filter(t => t.date === d && t.kind === 'compra' && t.qty > 0).sort((a, b) => a.ts - b.ts)) if (!marca.has(t.ticker)) { const f = t.cur === 'USD' ? t.fx || P.dolar(h, d, tol)?.p : 1; if (f) marca.set(t.ticker, (t.cur === 'USD' ? t.usd : t.amt) / t.qty * f); }
  for (const p of Object.values(C.holdings(s, ayer))) { if (!en.has(p.acc) || Math.abs(p.qty) < 1e-8) continue; const m = marca.get(p.ticker) ?? unidad(s, h, p.ticker, d, tol)?.m; if (m == null) return null; v += p.qty * m; } return v;
}
// Ponderado por tiempo: cómo le fue a la inversión, sin que importe cuándo metiste dinero. Necesita el valor en cada fecha con aportes o retiros
export function porTiempo(s, r, { h = P.historial(s), tol = r.tol } = {}) {
  if (!r.ok) return { pct: null, por: 'Faltan precios al principio o al final.', faltan: r.faltan }; const por = new Map(); for (const m of r.movs) por.set(m.d, (por.get(m.d) || 0) + m.v);
  const fechas = [...por.keys()].filter(d => d < r.hasta).sort(), tramos = [], faltan = []; let base = r.antes, d0 = r.desde, edad = 0, k = 1, junto = false;
  const pasa = (d, v, f) => { const x = tramo(s, { base, d, v, neto: f, cuentas: r.cuentas, h, tol }); if (x && !x.vacio) { k *= x.k; junto ||= x.mismoDia; tramos.push({ desde: base > .005 ? d0 : d, hasta: d, pct: x.k - 1 }); } else if (!x && tramos.length) k = NaN; base = v; d0 = d; };
  for (const d of fechas) { const x = valor(s, d, { cuentas: r.cuentas, h, tol }); if (x.v == null) { faltan.push(...x.faltan); continue; } edad = Math.max(edad, x.edad); if (!faltan.length) pasa(d, x.v, por.get(d)); }
  if (faltan.length) return { pct: null, por: 'Falta el precio de algunos días en que entró o salió dinero.', faltan }; pasa(r.hasta, r.despues, por.get(r.hasta) || 0);
  if (!tramos.length || !Number.isFinite(k) || k < 0) return { pct: null, por: 'No hubo dinero invertido durante todo el periodo.', faltan: [] };
  const dias = diffDays(tramos[0].desde, r.hasta); if (dias < 1) return { pct: null, por: 'Hace falta al menos un día.', faltan: [] }; return { pct: k - 1, anual: dias >= 365 ? k ** (365 / dias) - 1 : null, dias, tramos, exacto: edad === 0 && !junto, mismoDia: junto, edad, firme: r.firme };
}
// Ponderado por dinero (TIR): cómo te fue a ti, contando cuándo metiste y sacaste. Solo se anualiza con un año o más
export function porDinero(r) {
  if (!r.ok) return { pct: null, por: 'Faltan precios al principio o al final.' }; const a = inicioDe(r), fl = new Map(); const pon = (d, v) => fl.set(d, (fl.get(d) || 0) + v); pon(a, -r.antes); for (const m of r.movs) pon(m.v > 0 && m.d > a ? addDays(m.d, -1) : m.d, -m.v); pon(r.hasta, r.despues);
  const l = [...fl].filter(x => Math.abs(x[1]) > .005).sort((x, y) => (x[0] < y[0] ? -1 : 1)), dias = l.length ? diffDays(l[0][0], r.hasta) : 0; if (dias < 1) return { pct: null, por: 'Hace falta al menos un día.' };
  const t = tir(l); if (t == null) return { pct: null, por: 'Con estos movimientos no hay una sola tasa que los explique.' }; return { pct: (1 + t) ** (dias / 365) - 1, anual: dias >= 365 ? t : null, dias, firme: r.firme };
}
// Tasa anual que iguala lo que entró y lo que salió. Si hay más de una solución posible, null: escoger una sería inventar
export function tir(flujos) {
  if (!flujos.some(f => f[1] < 0) || !flujos.some(f => f[1] > 0)) return null; const t0 = flujos[0][0], e = flujos.map(([d, v]) => [diffDays(t0, d) / 365, v]), T = e.at(-1)[0] || 1;
  // g(x) con x = crecimiento del periodo completo: mismo resultado, sin números enormes cuando son pocos días
  const g = x => sum(e, ([t, v]) => v * x ** (-t / T)), R0 = []; let a = 1e-4, ga = g(a); for (let i = 1; i <= 600; i++) { const b = 1e-4 * 10 ** (i * 8 / 600), gb = g(b); if (gb === 0 || ga * gb < 0) R0.push([a, b]); a = b; ga = gb; }
  if (R0.length !== 1) return null; let [lo, hi] = R0[0]; const s0 = Math.sign(g(lo)) || 1; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === s0) lo = m; else hi = m; } return ((lo + hi) / 2) ** (1 / T) - 1;
}

// ---------- Agrupar y repartir ----------
// campo: 'ticker' | 'acc' | 'moneda'. Suma filas ya calculadas; una sin precio deja su grupo en null
export function agrupa(r, campo = 'ticker') {
  const m = new Map(), K = ['antes', 'despues', 'comprado', 'vendido', 'altas', 'precio', 'dolar', 'sinSeparar', 'dividendos', 'retenciones', 'comisiones', 'porAclarar', 'traspasos', 'exacto', 'realizada', 'noRealizada'];
  for (const f of r.filas) { const k = campo === 'moneda' ? (f.enDolares ? 'USD' : 'MXN') : f[campo]; if (!m.has(k)) m.set(k, { clave: k, filas: [] }); m.get(k).filas.push(f); }
  return [...m.values()].map(g => { for (const k of K) g[k] = g.filas.some(f => f[k] === null) ? null : r2(sum(g.filas, f => f[k])); g.resultado = g.exacto; delete g.exacto; g.faltan = g.filas.filter(f => f.falta).map(f => f.falta); return g; });
}
// Cuánto aportó cada inversión al resultado. puntos: parte del rendimiento simple; todos suman el total. Los intereses y costos de las cuentas van en su propio renglón
export function contribucion(r) {
  const k = capitalMedio(r), de = v => (v == null || !(k > .005) ? null : v / k), filas = agrupa(r).map(g => ({ ticker: g.clave, resultado: g.resultado, puntos: de(g.resultado), precio: g.precio, dolar: g.dolar })), cta = r2(r.intereses - r.impuestos - sum(Object.values(r.porCuenta), c => c.comisiones));
  if (Math.abs(cta) > .005) filas.push({ ticker: null, nombre: 'Intereses y costos de las cuentas', resultado: cta, puntos: de(cta) }); return { ok: r.ok, total: r.resultado, pct: simple(r), filas: filas.sort((a, b) => Math.abs(b.resultado || 0) - Math.abs(a.resultado || 0)) };
}
// Cuánto cambió el precio de un instrumento, lo tengas o no: en su moneda, por el dólar y en pesos
export function apreciacion(h, tk, desde, hasta, tol = 7) {
  const a = P.precio(h, tk, desde, tol), b = P.precio(h, tk, hasta, tol); if (!a || !b || a.d === b.d || a.c !== b.c) return { ok: false, por: !a || !b ? 'Falta un precio de esas fechas.' : a.c !== b.c ? 'Sus precios están en monedas distintas.' : 'No hay un precio nuevo.' };
  const s = P.saltos(h.precios[tk].filter(x => x.d >= a.d && x.d <= b.d)); if (s.length) return { ok: false, por: `El ${s[0].d} cambió como si hubiera una división de títulos (${s[0].razon}). Confírmalo antes de calcular.`, saltos: s };
  const propia = b.p / a.p - 1; if (a.c === 'MXN') return { ok: true, moneda: 'MXN', propia, dolar: null, pesos: propia, desde: a.d, hasta: b.d }; const f = P.dolar(h, desde, tol), g = P.dolar(h, hasta, tol), dolar = f && g && f.d !== g.d ? g.p / f.p - 1 : null;
  return { ok: true, moneda: 'USD', propia, dolar, pesos: dolar == null ? null : (1 + propia) * (1 + dolar) - 1, desde: a.d, hasta: b.d };
}
// Impuestos estimados, siempre aparte de los registrados. Sin tu tasa, o con una imposible, no hay estimación
const tasa = x => (typeof x === 'number' && x >= 0 && x <= 100 ? x : null);
export const impuestosEstimados = (r, { ganancia: g0 = null, dividendos: d0 = null } = {}, ganancia = tasa(g0), dividendos = tasa(d0)) => ({ estimado: true, ventas: ganancia == null || r.realizadaIncompleta ? null : r2(Math.max(0, r.realizada) * ganancia / 100), dividendos: dividendos == null ? null : r2(Math.max(0, r.dividendos * dividendos / 100 - r.retenciones)), registrados: r2(r.impuestos + r.retenciones), falta: [ganancia == null && 'tasa por ganancia', dividendos == null && 'tasa por dividendos', r.realizadaIncompleta && 'costo de lo vendido'].filter(Boolean) });
// Todo tu patrimonio: crecimiento, dinero que entró o salió e inversiones, por separado
export function patrimonial(s, o = {}) {
  const r = periodo(s, { ...o, cuentas: deTodo(s) }), inv = r.ok ? r2(r.precio + r.dolar + r.sinSeparar) : null;
  return { ...r, explica: { inversiones: inv, intereses: r.intereses, dividendos: r2(r.dividendos - r.retenciones), costos: r2(-r.comisiones - r.impuestos), gastos: r.flujos.gastos, ingresos: r.flujos.ingresos, otros: r2(r.flujos.altas + r.flujos.ajustes + r.flujos.negocio + r.flujos.aportes + r.flujos.retiros + r.flujos.traspasos), porAclarar: r.flujos.porAclarar } };
}
// Por cada cuenta o institución, con sus propios aportes y retiros (un traspaso entre cuentas tuyas sí cuenta aquí)
export function porCuenta(s, o = {}, campo = 'acc') { const g = new Map(); for (const id of o.cuentas || deInversion(s)) { const a = acc(s, id), k = campo === 'inst' ? a.inst || a.name : id; g.set(k, [...(g.get(k) || []), id]); } return [...g].map(([k, cuentas]) => { const r = periodo(s, { ...o, cuentas }); return { clave: k, cuentas, r, pct: simple(r) }; }); }
