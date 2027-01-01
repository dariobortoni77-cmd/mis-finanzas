// Cómo está formado el portafolio: posiciones, pesos, reparto, empresas dentro de los ETFs, concentración, riesgo, liquidez y simulaciones.
// Solo lee. Las simulaciones trabajan en una copia y nunca cambian saldos. No recomienda nada.
// Regla común: lo que no se sabe aparece como "Sin dato" o como un rango; los repartos siempre suman el total.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import * as D from '../decisiones.js';
import * as P from './precios.js';
import * as M from './resultado.js';
import { metaOf, isFund } from '../riesgo.js';
const { r2, todayStr, diffDays, CASH_USD } = C, sum = (l, f = x => x) => l.reduce((t, x) => t + (f(x) || 0), 0), acc = (s, id) => s.accounts.find(a => a.id === id);
export const SIN = 'Sin dato';
const efectivo = (s, tk) => tk === CASH_USD || s.assets[tk]?.cls === 'efectivo';

// ---------- Posiciones y pesos ----------
// Hoy usa los mismos precios que la app; en una fecha pasada, los de esa fecha. valor null: falta su precio (y entonces no hay pesos)
export function posiciones(s, { asOf = todayStr(), cuentas = M.deInversion(s), h = null, tol = 7 } = {}) {
  const hoy = asOf >= todayStr(); h ||= P.historial(s); const en = new Set(cuentas), b = C.balances(s, asOf), faltan = new Set(), filas = [];
  for (const p of Object.values(C.holdings(s, asOf))) {
    if (!en.has(p.acc) || Math.abs(p.qty) < 1e-8) continue; const cash = p.ticker === CASH_USD, u = hoy ? null : cash ? P.dolar(h, asOf, tol) : P.precio(h, p.ticker, asOf, tol), f = u && u.c === 'USD' && !cash ? P.dolar(h, asOf, tol) : null;
    const valor = hoy ? p.value : efectivo(s, p.ticker) && !cash ? r2(p.qty) : !u || (u.c === 'USD' && !cash && !f) ? null : r2(p.qty * u.p * (f?.p ?? 1)); if (valor == null) faltan.add(p.ticker);
    const costo = p.costPending ? null : p.cost, a = acc(s, p.acc), fecha = hoy ? (cash ? s.fx.USD?.date : p.priceDate) : u?.d; filas.push({ ticker: p.ticker, nombre: s.assets[p.ticker]?.name || p.ticker, acc: p.acc, cuenta: a.name, inst: a.inst || a.name, efectivo: efectivo(s, p.ticker), moneda: p.usd.any ? 'USD' : 'MXN', qty: p.qty, costo, promedio: costo == null ? null : costo / p.qty, costoUsd: p.usd.any && p.usd.costKnown ? r2(p.usd.cost) : null, valor, ganancia: valor == null || costo == null ? null : r2(valor - costo), pct: valor == null || !(costo > 0) ? null : valor / costo - 1, realizada: r2(p.realized), dividendos: r2(p.dividends), fecha: fecha || null, edad: fecha ? Math.max(0, diffDays(fecha, asOf)) : null });
  }
  const mxn = r2(sum(cuentas, id => b[id])), parcial = r2(mxn + sum(filas, f => f.valor)), total = faltan.size ? null : parcial, todo = hoy ? { v: Object.values(C.holdings(s, asOf)).some(p => p.qty > 0 && p.value == null && M.deTodo(s).includes(p.acc)) ? null : C.blockTotals(s, asOf).neto } : M.valor(s, asOf, { cuentas: M.deTodo(s), h, tol });
  const pesa = f => { f.peso = f.valor == null || !(total > 0) ? null : f.valor / total; f.pesoPatrimonio = f.valor == null || !(todo.v > 0) ? null : f.valor / todo.v; return f; }; filas.forEach(pesa);
  const g = new Map(); for (const f of filas) { if (!g.has(f.ticker)) g.set(f.ticker, []); g.get(f.ticker).push(f); } const junta = (l, k) => (l.some(x => x[k] == null) ? null : r2(sum(l, x => x[k])));
  const agregadas = [...g].map(([ticker, l]) => { const o = { ticker, nombre: l[0].nombre, efectivo: l[0].efectivo, moneda: l.some(x => x.moneda === 'USD') ? 'USD' : 'MXN', casas: l.length, qty: +sum(l, x => x.qty).toFixed(6), costo: junta(l, 'costo'), valor: junta(l, 'valor'), realizada: junta(l, 'realizada'), dividendos: junta(l, 'dividendos'), fecha: l.map(x => x.fecha).sort()[0], filas: l }; o.promedio = o.costo == null ? null : o.costo / o.qty; o.ganancia = o.valor == null || o.costo == null ? null : r2(o.valor - o.costo); o.pct = o.valor == null || !(o.costo > 0) ? null : o.valor / o.costo - 1; return pesa(o); });
  const orden = (a, b) => (b.valor || 0) - (a.valor || 0) || (a.ticker < b.ticker ? -1 : 1); return { asOf, total, parcial, efectivoMxn: mxn, patrimonio: todo.v, filas: filas.sort(orden), agregadas: agregadas.sort(orden), faltan: [...faltan], ok: !faltan.size };
}

// ---------- Empresas dentro de los ETFs ----------
export const VIEJA = 90; // días a partir de los cuales se avisa que una composición puede haber cambiado
export const esFondo = (s, tk) => isFund(metaOf(s, tk).kind) || s.assets[tk]?.cls === 'etf' || Object.values(s.etfWeights?.[tk] || {}).some(x => x?.pct > 0);
// Lo que se conoce de un ETF. resto: la parte sin detalle. cada: lo más que podría pesar ahí una empresa que no aparece. Abre ETFs dentro de ETFs
export function abre(s, tk, { asOf = null, via = [] } = {}) {
  const l = Object.entries(s.etfWeights?.[tk] || {}).filter(x => x[1]?.pct > 0 && (!asOf || !x[1].date || x[1].date <= asOf)), suma = sum(l, x => x[1].pct), nada = { lista: new Map(), resto: 1, cada: Math.min(1, (metaOf(s, tk).top || 100) / 100), fecha: null, anidado: false, imposible: suma > 100.5 };
  if (!l.length || suma > 100.5 || via.includes(tk) || via.length > 3) return nada;
  const k = Math.max(1, suma / 100), o = { ...nada, resto: Math.max(0, 1 - suma / 100), lista: new Map(), fecha: l.map(x => x[1].date || '').sort()[0] || null, sinFecha: l.some(x => !x[1].date) }; o.cada = Math.min(o.resto, nada.cada);
  for (const [t, x] of l) { const w = x.pct / 100 / k; if (t !== tk && esFondo(s, t)) { const d = abre(s, t, { asOf, via: [...via, tk] }); for (const [q, v] of d.lista) o.lista.set(q, (o.lista.get(q) || 0) + v * w); o.resto += d.resto * w; o.cada += d.cada * w; o.anidado = true; if (d.fecha && (!o.fecha || d.fecha < o.fecha)) o.fecha = d.fecha; } else if (t === tk) { o.resto += w; o.cada += w; } else o.lista.set(t, (o.lista.get(t) || 0) + w); }
  return o;
}
// Cuánto tienes de cada empresa: directo + lo que hay dentro de tus ETFs. El dinero del ETF se reparte, no se suma otra vez: empresas + sin detalle = invertido
export function exposicion(s, pos = posiciones(s)) {
  const E = new Map(), notas = [], fondos = [], de = t => { if (!E.has(t)) E.set(t, { empresa: t, nombre: s.assets[t]?.name || t, directo: 0, indirecto: 0, via: [] }); return E.get(t); }; let sinDetalle = 0;
  const l = pos.agregadas.filter(p => !p.efectivo && p.valor != null), total = sum(l, p => p.valor); if (pos.faltan.length) notas.push(`Falta el precio de ${pos.faltan.join(', ')}: no está incluido.`);
  for (const p of l) {
    if (!esFondo(s, p.ticker)) { de(p.ticker).directo += p.valor; continue; } const a = abre(s, p.ticker, { asOf: pos.asOf }); fondos.push({ ticker: p.ticker, valor: p.valor, ...a }); sinDetalle += p.valor * a.resto;
    for (const [t, w] of a.lista) { const o = de(t); o.indirecto += p.valor * w; o.via.push({ etf: p.ticker, peso: w, valor: r2(p.valor * w), fecha: a.fecha }); }
    if (a.imposible) notas.push(`Los pesos registrados de ${p.ticker} suman más de 100%: no se usaron.`); else if (!a.lista.size) notas.push(`No se sabe qué hay dentro de ${p.ticker}.`); else if (!a.fecha || a.sinFecha) notas.push(`Falta la fecha de la composición de ${p.ticker}.`); else if (diffDays(a.fecha, pos.asOf) > VIEJA) notas.push(`La composición de ${p.ticker} es del ${a.fecha}.`);
  }
  const empresas = [...E.values()].map(o => { const v = o.directo + o.indirecto, max = Math.min(total, v + sum(fondos, f => (f.lista.has(o.empresa) && !f.anidado ? 0 : f.valor * f.cada))); return { ...o, directo: r2(o.directo), indirecto: r2(o.indirecto), valor: r2(v), maximo: r2(max), peso: total > 0 ? v / total : null, pesoMaximo: total > 0 ? max / total : null }; }).sort((a, b) => b.valor - a.valor || (a.empresa < b.empresa ? -1 : 1));
  return { total: r2(total), empresas, sinDetalle: r2(sinDetalle), fondos: fondos.map(f => ({ ticker: f.ticker, valor: f.valor, conocido: 1 - f.resto, fecha: f.fecha })), ocultaMaxima: r2(sum(fondos, f => f.valor * f.cada)), notas };
}
// Qué parte del dinero de dos ETFs está en lo mismo. Rango cuando no se conocen completos
export function solape(s, a, b) { const x = abre(s, a), y = abre(s, b); if (!x.lista.size || !y.lista.size) return null; const min = sum([...x.lista], ([t, w]) => Math.min(w, y.lista.get(t) || 0)); return { min, max: Math.min(1, min + x.resto + y.resto) }; }

// ---------- Reparto ----------
// campo: 'instrumento' | 'tipo' | 'empresa' | 'sector' | 'moneda' | 'pais' | 'inst' | 'cuenta'. Siempre suma el total
export const CAMPOS = ['instrumento', 'tipo', 'empresa', 'sector', 'moneda', 'pais', 'inst', 'cuenta'];
export function distribucion(s, campo, pos = posiciones(s)) {
  if (!CAMPOS.includes(campo)) throw new Error('Reparto desconocido: ' + campo); const m = new Map(), pon = (k, v) => v && m.set(k, (m.get(k) || 0) + v), CASH = 'Efectivo', en = pos.filas.filter(f => f.valor != null);
  if (['inst', 'cuenta'].includes(campo)) { for (const x of cuentasDe(s, pos)) pon(campo === 'inst' ? x.inst : x.nombre, x.valor); }
  else {
    pon(campo === 'moneda' ? 'MXN' : campo === 'pais' ? 'México' : CASH, pos.efectivoMxn);
    for (const f of en) { const q = metaOf(s, f.ticker); if (f.efectivo) { pon(campo === 'moneda' ? f.moneda : CASH, f.valor); continue; }
      if (campo === 'instrumento') pon(f.ticker, f.valor); else if (campo === 'tipo') pon(q.kind || SIN, f.valor); else if (campo === 'pais') pon(s.assets[f.ticker]?.pais || SIN, f.valor); else if (campo === 'moneda') pon(q.usd === true || (q.usd == null && f.moneda === 'USD') ? 'USD' : q.usd === false ? 'MXN' : SIN, f.valor); }
    if (['empresa', 'sector'].includes(campo)) { const e = exposicion(s, pos); for (const c of e.empresas) pon(campo === 'empresa' ? c.empresa : metaOf(s, c.empresa).sector || SIN, c.valor); for (const f of e.fondos) { const q = metaOf(s, f.ticker), v = f.valor * (1 - f.conocido); pon(campo === 'empresa' ? 'Dentro de ETFs, sin detalle' : q.kind === 'etf_tema' && q.sector ? q.sector : q.kind === 'etf_amplio' ? 'Repartido entre sectores' : SIN, v); } }
  }
  const total = sum([...m.values()]), filas = [...m].map(([clave, v]) => ({ clave, valor: r2(v), peso: total > 0 ? v / total : null })).sort((a, b) => b.valor - a.valor || (a.clave < b.clave ? -1 : 1)); return { campo, total: r2(total), filas, sinDato: filas.find(f => f.clave === SIN)?.peso || 0, faltan: pos.faltan };
}
function cuentasDe(s, pos) { const m = new Map(), b = C.balances(s, pos.asOf), ids = new Set([...pos.filas.map(f => f.acc), ...M.deInversion(s)]); for (const id of ids) { const a = acc(s, id); m.set(id, { id, nombre: a.name, inst: a.inst || a.name, valor: (b[id] || 0) + sum(pos.filas.filter(f => f.acc === id), f => f.valor) }); } return [...m.values()]; }
// Concentración. hhi: 1 = todo en una sola cosa. efectivas: a cuántas partes iguales equivale. No dice si es mucho o poco: eso lo deciden tus límites
export function concentracion(valores) { const v = valores.filter(x => x > 0).sort((a, b) => b - a), t = sum(v); if (!(t > 0)) return { n: 0, hhi: null, efectivas: null, mayor: null, tres: null, cinco: null }; const hhi = sum(v, x => (x / t) ** 2); return { n: v.length, hhi, efectivas: 1 / hhi, mayor: v[0] / t, tres: sum(v.slice(0, 3)) / t, cinco: sum(v.slice(0, 5)) / t }; }
export function diversificacion(s, pos = posiciones(s)) { const e = exposicion(s, pos); return { instrumentos: concentracion(pos.agregadas.filter(p => !p.efectivo).map(p => p.valor)), instituciones: concentracion(distribucion(s, 'inst', pos).filas.map(f => f.valor)), empresaMayor: e.empresas[0] ? { empresa: e.empresas[0].empresa, peso: e.empresas[0].peso, maximo: Math.max(...e.empresas.map(x => x.pesoMaximo), e.total > 0 ? e.ocultaMaxima / e.total : 0) } : null, sinDetalle: e.total > 0 ? e.sinDetalle / e.total : 0, notas: e.notas }; }

// ---------- Riesgo pasado ----------
// Mínimos técnicos para que el número signifique algo. No son reglas de inversión
export const MINIMO = { cambios: 20, dias: 60 };
// Índice de la cartera (empieza en 1) sin el efecto de aportes ni retiros, en los días con precios de todo
export function serie(s, { desde = null, hasta = todayStr(), cuentas = M.deInversion(s), h = P.historial(s), tol = 3 } = {}) {
  const r = M.periodo(s, { desde, hasta, cuentas, h, tol }), tks = new Set(C.liveTx(s).filter(t => t.ticker && cuentas.includes(t.acc)).map(t => t.ticker)), ini = desde || r.movs[0]?.d, out = []; if (!ini) return { puntos: [], exacto: true, saltados: 0 };
  const dias = [...new Set([...[...tks].flatMap(t => (h.precios[t] || []).map(x => x.d)), ...h.dolar.map(x => x.d), ini])].filter(d => d >= ini && d <= hasta).sort(); let i = 1, v0 = null, d0 = null, exacto = true, saltados = 0;
  for (const d of dias) { const x = M.valor(s, d, { cuentas, h, tol }); if (x.v == null) { saltados++; continue; }
    if (v0 != null) { const f = r.movs.filter(m => m.d > d0 && m.d <= d), n = diffDays(d0, d), otro = f.some(m => m.d < d), neto = sum(f, m => m.v), base = v0 + sum(f, m => m.v * Math.min(1, (diffDays(m.d, d) + (m.v > 0 ? 1 : 0)) / n)); if (otro) exacto = false; const y = v0 > .005 && !otro ? M.tramo(s, { base: v0, d, v: x.v, neto, cuentas, h, tol }) : null; if (y?.mismoDia) exacto = false; if (y) i *= y.k; else if (base > .005) i *= 1 + (x.v - v0 - neto) / base; else if (v0 <= .005 && !out.some(p => p.v > .005)) out.length = 0; }
    out.push({ d, i, v: x.v }); v0 = x.v; d0 = d; }
  return { puntos: out.filter((p, k) => p.v > .005 || k > 0), exacto, saltados };
}
// Tiempo entre dos días, en años. Con precios de lunes a viernes cuentan los días hábiles (252 al año): el fin de semana no mueve el precio. Si también los hay en fin de semana, 365
const esFinde = d => [0, 6].includes(C.parseD(d).getDay());
function reloj(puntos) { if (puntos.filter(p => esFinde(p.d)).length * 10 >= puntos.length) return (a, b) => diffDays(a, b) / 365; return (a, b) => { const n = diffDays(a, b), s = Math.floor(n / 7); let k = s * 5; for (let d = C.addDays(a, s * 7); d < b;) { d = C.addDays(d, 1); if (!esFinde(d)) k++; } return Math.max(k, 1) / 252; }; }
// Sirve para cualquier serie [{ d, i }]: una cartera, una inversión o una estrategia simulada
export function riesgo(puntos) {
  const t = reloj(puntos), l = puntos.filter(p => p.i > 0), dias = l.length ? diffDays(l[0].d, l.at(-1).d) : 0, x = l.slice(1).map((p, k) => ({ r: Math.log(p.i / l[k].i), t: t(l[k].d, p.d), n: diffDays(l[k].d, p.d) })).filter(q => q.t > 0), notas = [], o = { cambios: x.length, dias, volatilidad: null, caida: null, notas };
  if (puntos.length && l.length < puntos.length) notas.push('Hubo un momento en que perdió todo su valor.');
  if (x.length >= MINIMO.cambios && dias >= MINIMO.dias) { const mu = sum(x, q => q.r) / sum(x, q => q.t); o.volatilidad = Math.sqrt(sum(x, q => (q.r - mu * q.t) ** 2 / q.t) / (x.length - 1)); } else notas.push(`Para medir cuánto sube y baja hacen falta ${MINIMO.cambios} cambios de precio en ${MINIMO.dias} días o más; hay ${x.length} en ${dias}.`);
  const w = puntos.slice(puntos.findIndex(p => p.i > 0)).filter(p => p.i >= 0); // aquí sí cuenta haber llegado a cero
  if (l.length && w.length > 1) { let pico = w[0], peor = { pct: 0, pico: null, valle: null }; for (const p of w) { if (p.i >= pico.i) pico = p; else if (p.i / pico.i - 1 < peor.pct - 1e-12) peor = { pct: p.i / pico.i - 1, pico, valle: p }; }
    const max = l.reduce((a, p) => (p.i > a.i ? p : a)), rec = peor.valle && w.find(p => p.d > peor.valle.d && p.i >= peor.pico.i); o.caida = peor.valle ? { pct: peor.pct, pico: peor.pico.d, valle: peor.valle.d, recuperada: rec?.d || null, diasBajando: diffDays(peor.pico.d, peor.valle.d), diasRecuperando: rec ? diffDays(peor.valle.d, rec.d) : null } : { pct: 0, pico: null, valle: null, recuperada: null, diasBajando: 0, diasRecuperando: null }; o.desdeMaximo = w.at(-1).i / max.i - 1; }
  const hueco = Math.max(0, ...x.map(q => q.n)); o.hueco = hueco; if (hueco > 10) notas.push(`Hay hasta ${hueco} días seguidos sin precios: la caída real pudo ser mayor.`); return o;
}

// ---------- Liquidez ----------
// Cada peso en un solo renglón. Vender no es inmediato ni garantiza el precio de hoy: por eso va aparte
export function liquidez(s, { asOf = todayStr(), cuentas = M.deTodo(s) } = {}) {
  const b = C.balances(s, asOf), t = { hoy: 0, dolares: 0, vender: 0, plazo: 0, debe: 0 }, plazos = [], sinPrecio = []; for (const id of cuentas) { const a = acc(s, id), v = b[id] || 0; if (v < 0) t.debe += v; else if (a.liq === 'congelada') { t.plazo += v; if (v) plazos.push({ acc: id, nombre: a.name, monto: v, vence: a.maturity || null, vencido: !!a.maturity && a.maturity <= asOf }); } else t.hoy += v; }
  for (const p of Object.values(C.holdings(s, asOf))) if (cuentas.includes(p.acc) && p.qty > 1e-8) { const fijo = acc(s, p.acc).liq === 'congelada'; if (p.value == null) sinPrecio.push(p.ticker); else if (fijo) { t.plazo += p.value; plazos.push({ acc: p.acc, nombre: p.ticker, monto: p.value, vence: acc(s, p.acc).maturity || null, vencido: false }); } else t[efectivo(s, p.ticker) ? 'dolares' : 'vender'] += p.value; }
  const o = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r2(v)])); return { ...o, total: r2(sum(Object.values(t))), plazos: plazos.sort((x, y) => ((x.vence || '9') < (y.vence || '9') ? -1 : 1)), sinPrecio };
}

// ---------- Simular una operación ----------
// d: { tipo: 'mantener' | 'compra' | 'venta' | 'ventaTotal', ticker, monto o qty, cuenta (dónde se vende o de dónde sale), comisionPct, tasa (impuesto por ganancia), clase y usd si es nueva }
// Para compararla contra tus límites aprobados usa decisiones.js (simulate); aquí solo se mide
export const resumen = s => { const pos = posiciones(s); return { pos, total: pos.total, patrimonio: pos.patrimonio, diversificacion: diversificacion(s, pos), exposicion: exposicion(s, pos), liquidez: liquidez(s) }; };
export function simula(s0, d) {
  const antes = resumen(s0), fin = (s, x = {}) => ({ errs: [], notas: [], comision: 0, impuesto: 0, ganancia: null, ...x, antes, despues: resumen(s), copia: s }), mal = (...errs) => ({ errs, antes });
  // Una comisión negativa o una tasa imposible regalaría dinero en la simulación
  const malos = [['comisionPct', x => x >= 0 && x < 100, 'La comisión debe estar entre 0 y 100%.'], ['tasa', x => x >= 0 && x <= 100, 'El impuesto debe estar entre 0 y 100%.'], ['monto', x => x > 0 && Number.isFinite(x), 'Escribe un monto mayor a cero.'], ['qty', x => x > 0 && Number.isFinite(x), 'Escribe una cantidad mayor a cero.']].filter(([k, ok]) => d[k] != null && !(typeof d[k] === 'number' && ok(d[k]))).map(q => q[2]); if (malos.length) return mal(...malos);
  if (d.tipo === 'mantener') return fin(D.clone(s0)); const tk = (d.ticker || '').trim().toUpperCase();
  if (d.tipo === 'compra') { const ya = C.heldAll(C.holdings(s0), tk), u = ya ? ya.value / ya.qty : null, x = D.apply(s0, { type: ya ? 'incrementar' : 'comprar', ticker: tk, amt: d.monto ?? (u ? d.qty * u * (1 + (d.comisionPct || 0) / 100) : 0), from: d.cuenta, feePct: d.comisionPct || 0, kind: d.clase, usd: d.usd, name: d.nombre, top: d.top }); return x.errs.length ? mal(...x.errs) : fin(x.s, { comision: x.fee, notas: x.notes }); }
  if (!['venta', 'ventaTotal'].includes(d.tipo)) return mal('Elige qué quieres simular.');
  // Venta: primero donde tienes más títulos; cada casa conserva su propio costo
  const s = D.clone(s0), T = todayStr(), casas = Object.values(C.holdings(s)).filter(p => p.ticker === tk && p.qty > 1e-8 && (!d.cuenta || p.acc === d.cuenta)).sort((a, b) => b.qty - a.qty); if (!casas.length || efectivo(s, tk)) return mal('Elige una inversión que tengas.'); if (casas.some(p => p.value == null)) return mal(`Falta el precio de ${tk}.`);
  const hay = sum(casas, p => p.qty), vale = sum(casas, p => p.value), todo = d.tipo === 'ventaTotal', quiere = todo ? hay : d.qty ?? hay * (d.monto / vale); if (!(quiere > 0) || !Number.isFinite(quiere)) return mal('Escribe cuánto quieres vender.'); if (quiere > hay + 1e-6) return mal(`Solo tienes ${+hay.toFixed(6)} títulos de ${tk}.`);
  const k = (d.comisionPct || 0) / 100, fx = s.fx.USD?.rate, notas = [], antesR = new Map(casas.map(p => [p.acc, p.realized])); let falta = quiere, comision = 0, bruto = 0, ganancia = 0, sabe = true, impuesto = 0; const vendidas = [];
  for (const p of casas) { const q = Math.min(p.qty, falta); if (q <= 1e-9) break; falta -= q; const v = r2(p.value * q / p.qty), fee = r2(v * k); comision += fee; bruto += v; vendidas.push(p.acc); if (p.usd.any) { if (!(fx > 0)) return mal('Falta el tipo de cambio del dólar.'); C.addTx(s, { kind: 'venta', cur: 'USD', acc: p.acc, ticker: tk, qty: q, usd: v / fx, feeUSD: fee / fx, fx, amt: v, date: T, otra: true }); } else C.addTx(s, { kind: 'venta', acc: p.acc, ticker: tk, qty: q, amt: v, fee, date: T, otra: true }); if (p.costPending) sabe = false; }
  const H = C.holdings(s); for (const a of vendidas) ganancia += C.heldAt(H, tk, a).realized - antesR.get(a); if (!sabe) { ganancia = null; notas.push('No se conoce lo que pagaste: no se puede saber la ganancia ni su impuesto.'); } else if (ganancia > 0 && d.tasa == null) notas.push('No se descontó impuesto por la ganancia: escribe tu tasa para estimarlo.');
  if (ganancia > 0 && d.tasa > 0) { impuesto = r2(ganancia * d.tasa / 100); const a = vendidas[0]; if (casas[0].usd.any) C.addTx(s, { kind: 'cambio', dir: 'usd2mxn', acc: a, usd: impuesto / fx, amt: impuesto, date: T, otra: true }); R.addCost(s, { acc: a, sub: 'isr', amt: impuesto }); }
  if (casas[0].usd.any) notas.push('Lo que recibes queda en dólares en tu casa de bolsa.'); return fin(s, { bruto: r2(bruto), comision: r2(comision), impuesto, ganancia: ganancia == null ? null : r2(ganancia), neto: r2(bruto - comision - impuesto), notas });
}
// ---------- Simular una caída ----------
// Tus supuestos, no un pronóstico. x: { mercado: -20, dolar: -10, porTicker: { AAA: -40 }, porTipo: { cripto: -60 }, porEmpresa: { AAA: -30 } } en por ciento
// Gana lo más específico: ticker, tipo, mercado. porEmpresa también baja los ETFs que la tengan, según su peso. Para el escenario severo de la app: riesgo.js (stress)
export function sacude(s, x, pos = posiciones(s)) {
  const nums = [x.mercado, x.dolar, ...['porTicker', 'porTipo', 'porEmpresa'].flatMap(k => Object.values(x[k] || {}))].filter(n => n != null); if (nums.some(n => typeof n !== 'number' || !Number.isFinite(n))) return { supuesto: true, errs: ['Escribe porcentajes válidos.'], despues: null, cambio: null, filas: [], notas: [] };
  const c = n => Math.max(-1, (n || 0) / 100), fx = c(x.dolar), filas = [], notas = []; let despues = pos.efectivoMxn, peor = pos.efectivoMxn;
  for (const p of pos.agregadas) { if (p.valor == null) continue; const q = metaOf(s, p.ticker), en = p.moneda === 'USD' || q.usd === true, duda = !en && !p.efectivo && q.usd == null && fx !== 0;
    let k = p.efectivo ? 0 : x.porTicker?.[p.ticker] != null ? c(x.porTicker[p.ticker]) : q.kind && x.porTipo?.[q.kind] != null ? c(x.porTipo[q.kind]) : c(x.mercado); if (!p.efectivo && x.porEmpresa && x.porTicker?.[p.ticker] == null) { if (!esFondo(s, p.ticker)) k = x.porEmpresa[p.ticker] != null ? c(x.porEmpresa[p.ticker]) : k; else { const a = abre(s, p.ticker); for (const [t, n] of Object.entries(x.porEmpresa)) k += (a.lista.get(t) || 0) * (c(n) - k); } }
    const v = p.valor * (1 + k) * (en ? 1 + fx : 1), w = duda ? Math.min(v, v * (1 + fx)) : v; despues += v; peor += w; if (duda) notas.push(`Falta decir si ${p.ticker} depende del dólar.`); filas.push({ ticker: p.ticker, antes: p.valor, despues: r2(v), cambio: r2(v - p.valor), pct: v / p.valor - 1 }); }
  const cambio = r2(despues - pos.parcial); if (pos.faltan.length) notas.push(`Falta el precio de ${pos.faltan.join(', ')}: no está incluido.`); return { supuesto: true, antes: pos.parcial, despues: r2(despues), cambio, pct: pos.parcial > 0 ? cambio / pos.parcial : null, pctPatrimonio: pos.patrimonio > 0 ? cambio / pos.patrimonio : null, peor: r2(peor), paraRecuperar: cambio < 0 && despues > 0 ? pos.parcial / despues - 1 : null, filas: filas.sort((a, b) => a.cambio - b.cambio), notas };
}
