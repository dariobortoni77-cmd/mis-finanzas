// Portafolio Norte: qué habría pasado si se hubieran seguido TODAS las recomendaciones ejecutables, comparado con lo que hiciste y con no haber movido nada.
//
// Lo que se registra va al diario (diario.js), que solo crece y guarda huellas: una recomendación no se puede fechar antes, editar ni borrar sin que se note.
//   norte_inicio         foto congelada del punto de partida (igual para las tres carteras)
//   norte_recomendacion  con fecha de hoy, precio visto, condiciones y vigencia. Antes de conocer el resultado
//   norte_decision       aceptada, rechazada o pospuesta. No cambia la cartera de Norte
//   norte_ejecucion      ejecutada, vencida o imposible, con el precio y el dólar congelados
// Una orden se ejecuta con el primer precio POSTERIOR al día de la recomendación. Nunca con uno que ya se conocía.
// Nada de aquí opera, mueve dinero ni cambia tus saldos.
import * as C from '../core.js';
import * as DI from '../diario.js';
import * as P from './precios.js';
import * as M from './resultado.js';
import * as F from './portafolio.js';
import * as V from './simulada.js';
const { r2, todayStr, addDays, diffDays, ymd, CASH_USD } = C, sum = (l, f = x => x) => l.reduce((t, x) => t + (f(x) || 0), 0), DIA = /^\d{4}-\d\d-\d\d$/;
export const DECISION = { aceptada: 'Aceptada', rechazada: 'Rechazada', pospuesta: 'Pospuesta' };
export const ESTADO = { pendiente: 'Pendiente', ejecutada: 'Ejecutada', vencida: 'Venció sin cumplirse', imposible: 'No se podía hacer', informativa: 'Solo informativa' };
export const MOTIVO = { falta: 'No había dinero suficiente', sinTitulos: 'No tenía esos títulos', otraMoneda: 'El precio venía en otra moneda', sinCantidad: 'La cantidad resultó cero', noAlcanzaUno: 'No alcanzaba para un título', sinDolar: 'Faltó el tipo de cambio', sinPrecio: 'No hubo precio', precio: 'El precio no cumplió la condición', comprometido: 'Ese dinero ya se había usado en otra operación', sinValor: 'No se pudo valuar la cartera' };
// Solo cuenta lo que conserva su huella
const ev = (s, type) => (s.wealth?.journal || []).filter(e => e.type === type && DI.intact(e)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

// ---------- Registrar ----------
export const ediciones = s => ev(s, 'norte_inicio');
export const actual = (s, id = null) => (id ? ediciones(s).find(e => e.id === id) : ediciones(s).at(-1)) || null;
// Por omisión compara tus cuentas de inversión. costos: los que tú indiques; sin ellos son cero y se avisa
export function inicia(s, dev, { cuentas = s.accounts.filter(a => a.block === 'patrimonio' && a.type === 'inversion' && !a.archived).map(a => a.id), costos = {}, flujos = 'efectivo', h = P.historial(s) } = {}) {
  const T = todayStr(), errs = [], b = C.balances(s, T), pos = [], usd = P.dolar(h, T, 7), m = new Map(); if (!cuentas.length) errs.push('Elige al menos una cuenta de inversión.'); if (!['efectivo', 'proporcional'].includes(flujos)) errs.push('Elige qué hacer con los aportes.'); if (Object.values(costos).some(x => typeof x === 'number' && !(x >= 0 && x < 50))) errs.push('Revisa los costos.');
  for (const p of Object.values(C.holdings(s, T))) if (cuentas.includes(p.acc) && p.qty > 1e-8) m.set(p.ticker, (m.get(p.ticker) || 0) + p.qty); const efectivoUsd = m.get(CASH_USD) || 0; m.delete(CASH_USD);
  for (const [ticker, qty] of m) { const x = P.precio(h, ticker, T, 7); if (!x) errs.push(`Falta un precio reciente de ${ticker}.`); else if (x.c === 'USD' && !usd) errs.push('Falta el tipo de cambio reciente.'); else pos.push({ ticker, qty, precio: x.p, cur: x.c, fecha: x.d, fuente: x.s, fx: x.c === 'USD' ? usd.p : null }); } if (efectivoUsd && !usd) errs.push('Falta el tipo de cambio reciente.');
  const efectivo = r2(sum(cuentas, id => b[id])); if (efectivo < 0) errs.push('El efectivo de esas cuentas es negativo: revísalo antes de empezar.'); if (C.huecos(s, T).some(x => cuentas.includes(x.acc))) errs.push('Hay operaciones por aclarar en esas cuentas: resuélvelas antes de empezar.'); const capital = r2(efectivo + efectivoUsd * (usd?.p || 0) + sum(pos, p => p.qty * p.precio * (p.fx || 1))); if (!(capital > 0)) errs.push('No hay nada invertido todavía.');
  return errs.length ? { errs: [...new Set(errs)] } : { errs, entry: DI.append(s, dev, { type: 'norte_inicio', cuentas, capital, efectivo, efectivoUsd, fx: usd?.p || null, posiciones: pos, costos: { ...V.COSTOS, ...costos }, flujos }) };
}
// x: { accion: 'compra' | 'venta' | 'mantener', ticker, cur, y una de: monto (pesos), qty, pctCartera, pctPosicion; precioMax, precioMin, vigencia, tesis, riesgos, salir, reglas }
// La fecha la pone la app. Mandar una distinta se rechaza
export function recomienda(s, dev, x, { h = P.historial(s) } = {}) {
  const T = todayStr(), errs = [], ini = actual(s), tk = (x.ticker || '').trim().toUpperCase(), ejecutable = ['compra', 'venta'].includes(x.accion), cant = ['monto', 'qty', 'pctCartera', 'pctPosicion'].filter(k => x[k] != null); if (!ini) errs.push('Primero empieza el Portafolio Norte.'); if (x.fecha && x.fecha !== T) errs.push('Una recomendación solo se registra con la fecha de hoy.'); if (!ejecutable && x.accion !== 'mantener') errs.push('Elige qué recomienda.'); if (!(x.tesis || '').trim()) errs.push('Falta la razón.');
  if (ejecutable) { if (!tk || tk === CASH_USD) errs.push('Falta la inversión.'); if (cant.length !== 1 || !(x[cant[0]] > 0) || !Number.isFinite(x[cant[0]]) || (cant[0].startsWith('pct') && x[cant[0]] > 100)) errs.push('Indica una sola cantidad, mayor a cero.'); else if (cant[0] === 'pctPosicion' && x.accion !== 'venta') errs.push('El porcentaje de la posición es para vender.'); if (!DIA.test(x.vigencia || '') || x.vigencia <= T) errs.push('Indica hasta qué día vale, después de hoy.'); for (const k of ['precioMax', 'precioMin']) if (x[k] != null && !(x[k] > 0)) errs.push('Revisa el precio límite.'); if (!['MXN', 'USD'].includes(x.cur)) errs.push('Indica la moneda.'); }
  if (errs.length) return { errs }; const v = tk && P.precio(h, tk, T, 30), f = P.dolar(h, T, 30), t = k => (x[k] || '').trim() || null;
  return { errs, entry: DI.append(s, dev, { type: 'norte_recomendacion', of: ini.id, accion: x.accion, ejecutable, ticker: tk || null, cur: x.cur || null, ...(ejecutable ? { [cant[0]]: x[cant[0]], vigencia: x.vigencia } : {}), precioMax: x.precioMax ?? null, precioMin: x.precioMin ?? null, tesis: t('tesis'), riesgos: t('riesgos'), salir: t('salir'), reglas: x.reglas || null, visto: v ? { p: v.p, c: v.c, d: v.d, s: v.s, fx: f?.p || null } : null }) };
}
export function decide(s, dev, id, decision, razon = '') { const r = ev(s, 'norte_recomendacion').find(e => e.id === id); if (!r) return { errs: ['Esa recomendación no existe.'] }; if (!DECISION[decision]) return { errs: ['Elige qué decidiste.'] }; if (!razon.trim()) return { errs: ['Escribe por qué.'] }; return { errs: [], entry: DI.append(s, dev, { type: 'norte_decision', of: id, decision, razon: razon.trim() }) }; }

// ---------- Estado de cada recomendación ----------
export function recomendaciones(s, { edicion = null, asOf = todayStr() } = {}) {
  const ini = actual(s, edicion); if (!ini) return []; const E = ev(s, 'norte_ejecucion'), D = ev(s, 'norte_decision');
  return ev(s, 'norte_recomendacion').filter(r => r.of === ini.id && r.date <= asOf).map(r => { const l = E.filter(e => e.of === r.id), d = D.filter(e => e.of === r.id && e.date <= asOf), x = l[0] && l[0].fecha <= asOf ? l[0] : null; return { ...r, ejecucion: x, repetida: l.length > 1, estado: !r.ejecutable ? 'informativa' : x ? x.estado : 'pendiente', decision: d.at(-1)?.decision || null, razon: d.at(-1)?.razon || null, decisiones: d }; });
}
// Historial donde mandan los precios ya congelados: corregir después un precio no cambia una ejecución pasada
function fija(s, ini, h) {
  const n = { precios: { ...h.precios }, dolar: h.dolar }, pon = (l, x) => [...(l || []).filter(y => y.d !== x.d), x].sort((a, b) => (a.d < b.d ? -1 : 1)), ids = new Set(ev(s, 'norte_recomendacion').filter(r => r.of === ini.id).map(r => r.id));
  const uno = (k, d, p, c, fx, fd = d) => { n.precios[k] = pon(n.precios[k], { d, p, c, s: 'congelado' }); if (fx > 0) n.dolar = pon(n.dolar, { d: fd, p: fx, c: 'MXN', s: 'congelado' }); }; for (const e of ev(s, 'norte_ejecucion')) if (e.estado === 'ejecutada' && ids.has(e.of)) uno(e.ticker, e.fecha, e.precio, e.cur, e.fx); for (const p of ini.posiciones) uno(p.ticker, ini.date, p.precio, p.cur, p.fx); if (ini.fx > 0) n.dolar = pon(n.dolar, { d: ini.date, p: ini.fx, c: 'MXN', s: 'congelado' }); return n;
}
// Lo que entró y salió de tu cartera real. Las tres carteras reciben exactamente lo mismo, el mismo día
export function flujosReales(s, ini, asOf = todayStr(), h = P.historial(s)) { const m = new Map(); for (const x of M.periodo(s, { desde: ini.date, hasta: asOf, cuentas: ini.cuentas, h }).movs) m.set(x.d, (m.get(x.d) || 0) + x.v); return [...m].map(([fecha, v]) => ({ fecha, monto: r2(v) })).filter(x => x.monto).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)); }
// Dividendos por título, deducidos de los que registraste y confirmaste. extra: otros que vengan con fecha y fuente
export function dividendos(s, ini, asOf = todayStr(), extra = []) {
  const dup = new Set(C.repetidos(s, asOf).map(x => x.id)), g = new Map(), sin = []; for (const t of C.liveTx(s)) { if (t.kind !== 'dividendo' || !t.ticker || t.date <= ini.date || t.date > asOf || dup.has(t.id) || !ini.cuentas.includes(t.acc)) continue; const q = C.heldAt(C.holdings(s, t.date), t.ticker, t.acc)?.qty || 0; if (!(q > 0)) { sin.push({ ticker: t.ticker, fecha: t.date }); continue; } const u = t.cur === 'USD', k = t.ticker + t.date; const ya = g.get(k); if (ya) { if (ya.acc === t.acc) ya.porTitulo += (u ? t.usd : t.amt) / q; } else g.set(k, { acc: t.acc, fecha: t.date, ticker: t.ticker, cur: u ? 'USD' : 'MXN', porTitulo: (u ? t.usd : t.amt) / q, retencionPct: u && t.usd > 0 ? (t.feeUSD || 0) / t.usd * 100 : 0, fx: t.fx || null }); } // dos casas que pagan el mismo dividendo: cuenta una vez por título; dos pagos en la misma casa se suman
  for (const x of extra) if (x.fecha > ini.date && x.fecha <= asOf && !g.has(x.ticker + x.fecha)) g.set(x.ticker + x.fecha, { cur: 'MXN', retencionPct: 0, fx: null, ...x }); return { lista: [...g.values()].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)), sin };
}

// ---------- Reconstruir una cartera simulada ----------
// ops: las ejecuciones congeladas (Norte) o ninguna (mantener). Mismo resultado siempre: no depende de cuándo se consulte
function arma(s, ini, ops, { h, asOf, extra }) {
  const v = V.nueva({ fecha: ini.date, efectivo: ini.efectivo, efectivoUsd: ini.efectivoUsd, fx: ini.fx, posiciones: ini.posiciones, costos: ini.costos }), dv = dividendos(s, ini, asOf, extra), l = [...flujosReales(s, ini, asOf, h).map(x => ({ ...x, o: x.monto > 0 ? 0 : 3 })), ...dv.lista.map(x => ({ ...x, o: 1 })), ...ops.filter(e => e.fecha <= asOf).map((e, i) => ({ ...e, o: 2, i }))].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.o - b.o || (a.i || 0) - (b.i || 0)));
  for (const x of l) paso(v, x, ini, h); return v;
}
function paso(v, x, ini, h) {
  if (x.o === 0) V.aporta(v, { fecha: x.fecha, monto: x.monto, politica: ini.flujos, h }); else if (x.o === 3) V.retira(v, { fecha: x.fecha, monto: -x.monto, h });
  else if (x.o === 1) { const fx = x.fx || P.dolar(h, x.fecha, 7)?.p; if (x.cur === 'USD' && !fx) v.avisos.push({ tipo: 'sinDolar', fecha: x.fecha, texto: `Un dividendo de ${x.ticker} no se pudo pasar a pesos.` }); V.dividendo(v, { ...x, fx }); }
  else { const r = (x.accion === 'venta' ? V.vende : V.compra)(v, { fecha: x.fecha, ticker: x.ticker, precio: x.precio, cur: x.cur, fx: x.fx, qty: x.qty }); if (!r.ok) v.avisos.push({ tipo: 'descuadre', fecha: x.fecha, of: x.of, texto: `Una operación ya ejecutada de ${x.ticker} no cuadra: cambió algo de tu historial.` }); }
}

// ---------- Ejecutar ----------
// Resuelve lo pendiente en orden de fecha y lo congela. Con dos dispositivos vale la primera. Devuelve lo que registró
export function procesa(s, dev, { asOf = todayStr(), h = P.historial(s), edicion = null, extra = [] } = {}) {
  const ini = actual(s, edicion), hechas = []; if (!ini) return hechas; const H = P.hasta(h, asOf);
  for (;;) {
    const l = recomendaciones(s, { edicion: ini.id, asOf }), pend = l.filter(r => r.estado === 'pendiente').map(r => ({ r, x: toca(H, r, asOf) })).filter(q => q.x).sort((a, b) => (a.x.fecha < b.x.fecha ? -1 : a.x.fecha > b.x.fecha ? 1 : a.r.at - b.r.at)); if (!pend.length) return hechas; const { r, x } = pend[0];
    hechas.push(DI.append(s, dev, { type: 'norte_ejecucion', of: r.id, accion: r.accion, ticker: r.ticker, ...(x.estado ? x : ejecuta(s, ini, l, r, x, H, extra)) }));
  }
}
// El primer precio posterior a la recomendación que cumpla la condición. Una venta o compra "a mercado" toma el primero que haya
function toca(h, r, asOf) {
  for (let d = r.date; ;) { const p = P.siguiente(h, r.ticker, d, r.vigencia); if (!p) break; d = p.d; if (p.c !== r.cur) return { estado: 'imposible', fecha: p.d, motivo: 'otraMoneda' }; if ((r.precioMax != null && p.p > r.precioMax) || (r.precioMin != null && p.p < r.precioMin)) continue; const f = r.cur === 'USD' ? P.dolar(h, p.d, 5) : P.dolar(h, p.d, 7); if (r.cur === 'USD' && !f) continue; return { fecha: p.d, precio: p.p, cur: p.c, fuente: p.s, fx: f?.p || null, fxFecha: f?.d || null }; }
  return asOf > r.vigencia ? { estado: 'vencida', fecha: addDays(r.vigencia, 1), motivo: P.siguiente(h, r.ticker, r.date, r.vigencia) ? 'precio' : 'sinPrecio' } : null;
}
const ejecutadas = l => l.filter(r => r.estado === 'ejecutada').map(r => r.ejecucion).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.at - b.at));
function ejecuta(s, ini, l, r, x, h, extra) {
  const H = fija(s, ini, h), v = arma(s, ini, ejecutadas(l), { h: H, asOf: x.fecha, extra }), o = { fecha: x.fecha, ticker: r.ticker, precio: x.precio, cur: x.cur, fx: x.fx }; if (r.qty != null) o.qty = r.qty; else if (r.monto != null) o.monto = r.monto; else if (r.pctPosicion != null) o.fraccion = r.pctPosicion / 100;
  else { const t = V.vale(v, H, x.fecha); if (t == null) return { ...x, estado: 'imposible', motivo: 'sinValor' }; o.monto = t * r.pctCartera / 100; }
  const q = (r.accion === 'venta' ? V.vende : V.compra)(v, o); if (!q.ok) return { ...x, estado: 'imposible', motivo: q.motivo, falta: q.falta ?? null, hay: q.hay ?? null }; const e = { ...x, estado: 'ejecutada', qty: q.qty, comision: q.comision, total: q.total }, ya = ejecutadas(l);
  // Si el precio llegó tarde, no puede usar dinero que otra operación ya ejecutada gastó después
  if (ya.some(y => y.fecha > x.fecha)) { const malas = ops => arma(s, ini, ops, { h: H, asOf: todayStr(), extra }).avisos.filter(a => a.tipo === 'descuadre').length; if (malas([...ya, { ...e, of: r.id, accion: r.accion, ticker: r.ticker }]) > malas(ya)) return { ...x, estado: 'imposible', motivo: 'comprometido' }; }
  return e;
}

// ---------- Las tres carteras ----------
export function carteras(s, { edicion = null, asOf = todayStr(), h = P.historial(s), tol = 7, extra = [] } = {}) {
  const ini = actual(s, edicion); if (!ini) return null; const H = fija(s, ini, h), recs = recomendaciones(s, { edicion: ini.id, asOf }), avisos = [], N = arma(s, ini, ejecutadas(recs), { h: H, asOf, extra }), K = arma(s, ini, [], { h: H, asOf, extra }), flujos = flujosReales(s, ini, asOf, H);
  const mide = (st, cuentas) => { const r = M.periodo(st, { desde: ini.date, hasta: asOf, cuentas, h: H, tol }), t = F.serie(st, { desde: ini.date, hasta: asOf, cuentas, h: H, tol: Math.min(tol, 5) }); return { inicial: r.antes, flujos: r.flujoNeto, valor: r.despues, resultado: r.resultado, firme: r.firme, faltan: r.faltan, simple: M.simple(r), tiempo: M.porTiempo(st, r, { h: H }), dinero: M.porDinero(r), riesgo: F.riesgo(t.puntos), comisiones: r.comisiones, dividendos: r.dividendos, intereses: r.intereses, contribucion: M.contribucion(r), r }; };
  const real = mide(s, ini.cuentas), norte = { ...mide(N.s, [V.CUENTA]), efectivo: V.caja(N), titulos: V.titulos(N), avisos: N.avisos }, mantener = { ...mide(K.s, [V.CUENTA]), efectivo: V.caja(K), titulos: V.titulos(K), avisos: K.avisos };
  const tuyos = new Set(dividendos(s, ini, asOf, extra).lista.map(x => x.ticker)), sinDiv = [...new Set(ejecutadas(recs).filter(e => e.accion === 'compra').map(e => e.ticker))].filter(t => !tuyos.has(t)); if (sinDiv.length) avisos.push({ tipo: 'dividendos', tickers: sinDiv, texto: `No hay dividendos registrados de ${sinDiv.join(', ')}: si pagaron, a Norte le faltan.` });
  if (!ini.costos.comisionPct) avisos.push({ tipo: 'costos', texto: 'Las carteras simuladas no pagan comisiones porque no las indicaste: salen favorecidas.' }); if (real.intereses) avisos.push({ tipo: 'intereses', texto: 'Tu cartera real incluye intereses de tu efectivo; las simuladas no los ganan.' }); if (real.inicial != null && Math.abs(real.inicial - ini.capital) > 1) avisos.push({ tipo: 'inicio', texto: `Tu punto de partida cambió: era $${ini.capital} y ahora tus registros dan $${real.inicial}.` });
  return { inicio: ini, asOf, flujos, real, norte, mantener, pendientes: recs.filter(r => r.estado === 'pendiente'), recomendaciones: recs, avisos, comparacion: compara({ inicial: { real: real.inicial, norte: norte.inicial, mantener: mantener.inicial }, flujos: { real: real.flujos, norte: norte.flujos, mantener: mantener.flujos }, final: { real: real.valor, norte: norte.valor, mantener: mantener.valor }, dias: diffDays(ini.date, asOf) }) };
}
// Compara solo si partieron de lo mismo y recibieron el mismo dinero. inicial y flujos: un número común o uno por cartera
export function compara({ inicial, flujos = 0, final, dias = null, tol = 1 }) {
  const Q = ['real', 'norte', 'mantener'], de = (x, k) => (x !== null && typeof x === 'object' ? x[k] : x), igual = x => Q.every(k => de(x, k) != null && Math.abs(de(x, k) - de(x, 'real')) <= tol); if (Q.some(k => final[k] == null)) return { comparable: false, por: 'Falta el precio de algo en una de las carteras.' }; if (!igual(inicial)) return { comparable: false, por: 'No empezaron con el mismo capital.' }; if (!igual(flujos)) return { comparable: false, por: 'No recibieron los mismos aportes y retiros.' };
  const g = Object.fromEntries(Q.map(k => [k, r2(final[k] - de(inicial, k) - de(flujos, k))])), d = (a, b) => r2(g[a] - g[b]); return { comparable: true, ganancia: g, norteVsReal: d('norte', 'real'), norteVsMantener: d('norte', 'mantener'), realVsMantener: d('real', 'mantener'), orden: [...Q].sort((a, b) => g[b] - g[a]), pronto: dias != null && dias < DI.NOISE_DAYS, dias };
}

// ---------- Evaluar después ----------
// Qué habría pasado con cada recomendación frente a no hacer nada, aceptada o no. Una venta acierta si lo vendido bajó.
// resultado en pesos ya con comisión de entrada. No se calcula lo que no se pudo ejecutar
export function evalua(s, r, { asOf = todayStr(), h = P.historial(s), tol = 7, extra = [] } = {}) {
  const e = r.ejecucion, ini = actual(s, r.of); if (r.estado !== 'ejecutada' || !e || !ini) return { ok: false, por: ESTADO[r.estado] }; if (asOf <= e.fecha) return { ok: false, por: 'Todavía no pasa ni un día.' }; const x = P.precio(h, r.ticker, asOf, tol), f = e.cur === 'USD' ? P.dolar(h, asOf, tol) : { p: 1 }; if (!x || !f || x.c !== e.cur || x.d <= e.fecha) return { ok: false, por: 'Falta un precio posterior.' };
  const salto = P.saltos((h.precios[r.ticker] || []).filter(q => q.d >= e.fecha && q.d <= asOf)); if (salto.length) return { ok: false, por: `El ${salto[0].d} pudo haber una división de títulos.` }; const f0 = e.fx && e.cur === 'USD' ? e.fx : 1, signo = r.accion === 'venta' ? -1 : 1, D = dividendos(s, ini, asOf, extra).lista.filter(d => d.ticker === r.ticker && d.fecha > e.fecha), div = sum(D, d => e.qty * d.porTitulo * (1 - d.retencionPct / 100) * (d.cur === 'USD' ? d.fx || f.p : 1));
  const precio = e.qty * (x.p - e.precio) * f.p, dolar = e.qty * e.precio * (f.p - f0), base = e.qty * e.precio * f0, total = signo * (precio + dolar + div) - e.comision, dias = diffDays(e.fecha, asOf); return { ok: true, dias, pronto: dias < DI.NOISE_DAYS, resultado: r2(total), pct: total / base, partes: { precio: r2(signo * precio), dolar: r2(signo * dolar), dividendos: r2(signo * div), comision: r2(-e.comision) }, mejorQueNada: total > 0, conDividendos: D.length > 0 };
}
// Por plazos, con el precio de ese día y no con el de hoy
export const plazos = (s, r, o = {}) => { const A = o.asOf || todayStr(); return !r.ejecucion || r.estado !== 'ejecutada' ? [] : DI.HORIZONS.map(([k, nombre, d]) => { const due = addDays(r.ejecucion.fecha, d); return { k, nombre, fecha: due, ...(due > A ? { ok: false, por: 'Todavía no llega.' } : evalua(s, r, { ...o, asOf: due })) }; }); };
// Resumen por lo que decidiste. Con pocas recomendaciones maduras no se distingue suerte de habilidad, y se dice
export function balance(s, o = {}) {
  const l = recomendaciones(s, { edicion: o.edicion, asOf: o.asOf }).map(r => ({ r, x: evalua(s, r, o) })), caso = f => { const q = l.filter(f), ok = q.filter(y => y.x.ok); return { total: q.length, medidas: ok.length, mejores: ok.filter(y => y.x.mejorQueNada).length, resultado: ok.length ? r2(sum(ok, y => y.x.resultado)) : null }; }, maduras = l.filter(y => y.x.ok && !y.x.pronto).length;
  return { todas: caso(() => true), aceptadas: caso(y => y.r.decision === 'aceptada'), rechazadas: caso(y => y.r.decision === 'rechazada'), sinDecidir: caso(y => !y.r.decision || y.r.decision === 'pospuesta'), imposibles: l.filter(y => y.r.estado === 'imposible').length, vencidas: l.filter(y => y.r.estado === 'vencida').length, maduras, suficientes: maduras >= 30, detalle: l };
}
// ---------- Integridad ----------
export function integridad(s) {
  const d = DI.verify(s), fallas = [], J = (s.wealth?.journal || []).filter(e => e.type?.startsWith('norte_')), R = new Map(J.filter(e => e.type === 'norte_recomendacion').map(e => [e.id, e])), I = new Set(J.filter(e => e.type === 'norte_inicio').map(e => e.id)), ya = new Set();
  for (const e of J) { const di = (tipo, texto) => fallas.push({ id: e.id, tipo, texto }); if (!DI.intact(e)) di('alterado', 'Este registro fue modificado: no se usa.'); if (Math.abs(diffDays(e.date, ymd(new Date(e.at)))) > 1) di('fecha', 'Su fecha no coincide con la hora en que se guardó.'); if (e.type === 'norte_recomendacion' && !I.has(e.of)) di('huerfano', 'Falta el inicio al que pertenece.');
    if (['norte_ejecucion', 'norte_decision'].includes(e.type)) { const r = R.get(e.of); if (!r) di('huerfano', 'Falta su recomendación.'); else if (e.type === 'norte_ejecucion') { if (e.fecha <= r.date) di('anticipada', 'Se ejecutó con un precio que ya se conocía.'); if (ya.has(e.of)) di('repetida', 'Hay otra ejecución de la misma recomendación: cuenta la primera.'); ya.add(e.of); } } }
  return { ok: d.ok && !fallas.some(f => f.tipo !== 'repetida'), fallas, cadena: d };
}
