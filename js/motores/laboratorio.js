// Laboratorio de estrategias con dinero ficticio. Aparte de tus datos y del Portafolio Norte: vive en su propio registro, que solo crece.
// Base técnica, no recomendaciones: las estrategias de aquí son ejemplos triviales para probar el motor.
//
// Cómo evita engañarse:
//   la configuración y la huella de la regla se registran antes de correr; cambiar una regla obliga a darle otra versión
//   la estrategia solo ve precios hasta ese día y sus órdenes se ejecutan con el precio de un día POSTERIOR
//   lo que falla, lo descartado y cada repetición se conservan y se cuentan al comparar
// La regla es código propio de Norte, no texto de terceros: esto no es un entorno aislado para ejecutar código ajeno.
import { addDays, diffDays, r2, todayStr } from '../core.js';
import { canon, hashOf, intact, sha256, NOISE_DAYS } from '../diario.js';
import * as P from './precios.js';
import * as M from './resultado.js';
import * as F from './portafolio.js';
import * as V from './simulada.js';
const REGLAS = new Map(), DIA = /^\d{4}-\d\d-\d\d$/, copia = x => JSON.parse(JSON.stringify(x)), fijo = x => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(fijo); } return x; };
export const ESTADOS = { creado: 'Sin correr', terminado: 'Terminó', fallido: 'Falló', sin_datos: 'Faltaron datos', descartado: 'Descartado' };

// ---------- Reglas con versión ----------
// { id, version, nombre, params (valores por omisión), decide(ctx) => [orden] }
// ctx: { fecha, dia (0, 1, 2…), precios(ticker) => historial hasta hoy, dolar, efectivo: { mxn, usd }, titulos, valor, params, memoria }
// orden: { accion: 'compra' | 'venta', ticker, y una de: monto (pesos), qty, fraccion (venta), pctCartera; precioMax, precioMin, dias (vigencia, 10 si no se dice) }
export function regla(x) {
  if (!x.id || !(x.version > 0) || typeof x.decide !== 'function') throw new Error('A la regla le falta id, versión o decide.'); const k = `${x.id}@${x.version}`, huella = sha256(canon({ k, codigo: x.decide.toString(), params: x.params || {} })), ya = REGLAS.get(k); if (ya && ya.huella !== huella) throw new Error(`${k} ya existe y es distinta: dale otra versión.`);
  if (!ya) REGLAS.set(k, { ...x, params: fijo(copia(x.params || {})), clave: k, huella }); return k;
}
export const reglas = () => [...REGLAS.values()].map(({ clave, nombre, huella, params, ejemplo }) => ({ clave, nombre, huella, params, ejemplo: !!ejemplo }));

// ---------- Registro ----------
export const nuevo = () => ({ log: [] });
function agrega(L, x) { const e = copia({ n: L.log.length + 1, prev: L.log.at(-1)?.hash || null, at: Date.now(), date: todayStr(), ...x }); e.hash = hashOf(e); L.log.push(e); return e; }
export function verifica(L) { const mal = L.log.filter((e, i) => !intact(e) || e.n !== i + 1 || e.prev !== (L.log[i - 1]?.hash || null)).map(e => e.n); return { ok: !mal.length, mal, total: L.log.length }; }
// x: { nombre, hipotesis, regla: 'id@1', params, capital, universo: [ticker], costos, desde, aportes: [{ fecha, monto }], politica }
export function crea(L, x) {
  const errs = [], g = REGLAS.get(x.regla); if (!g) errs.push('Esa regla no existe.'); if (!(x.nombre || '').trim()) errs.push('Falta el nombre.'); if (!(x.hipotesis || '').trim()) errs.push('Escribe qué esperas que pase, antes de correrlo.'); if (!(x.capital > 0) || !Number.isFinite(x.capital)) errs.push('Falta el capital ficticio.'); if (!x.universo?.length) errs.push('Falta en qué puede invertir.'); if (!DIA.test(x.desde || '')) errs.push('Falta la fecha de inicio.'); if ((x.aportes || []).some(a => !DIA.test(a.fecha || '') || !Number.isFinite(a.monto) || !a.monto || a.fecha <= x.desde)) errs.push('Revisa los aportes: deben ser posteriores al inicio.'); if (['comisionPct', 'cambioPct'].some(k => x.costos?.[k] != null && !(typeof x.costos[k] === 'number' && x.costos[k] >= 0 && x.costos[k] < 50))) errs.push('Revisa los costos.'); if (errs.length) return { errs };
  // Con fechas que ya pasaron es una prueba hacia atrás: la regla pudo ajustarse a lo que ya se sabía
  return { errs, experimento: agrega(L, { tipo: 'experimento', id: 'e' + (L.log.length + 1), nombre: x.nombre.trim(), hipotesis: x.hipotesis.trim(), regla: g.clave, huella: g.huella, params: { ...g.params, ...(x.params || {}) }, capital: r2(x.capital), universo: [...new Set(x.universo)].sort(), costos: { ...V.COSTOS, ...(x.costos || {}) }, desde: x.desde, aportes: [...(x.aportes || [])].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)), politica: x.politica || 'efectivo', modo: x.desde < todayStr() ? 'historico' : 'adelante' }) };
}
export function descarta(L, id, motivo) { if (!L.log.some(e => e.tipo === 'experimento' && e.id === id)) return { errs: ['Ese experimento no existe.'] }; if (!(motivo || '').trim()) return { errs: ['Escribe por qué.'] }; return { errs: [], entry: agrega(L, { tipo: 'descarte', of: id, motivo: motivo.trim() }) }; }
export const experimentos = L => L.log.filter(e => e.tipo === 'experimento').map(e => { const c = L.log.filter(x => x.tipo === 'corrida' && x.of === e.id), d = L.log.find(x => x.tipo === 'descarte' && x.of === e.id); return { ...e, corridas: c, ultima: c.at(-1) || null, descarte: d || null, estado: d ? 'descartado' : c.at(-1)?.estado || 'creado' }; });

// ---------- Correr ----------
// Simula sin guardar. Con los mismos datos siempre da lo mismo
export function simula(e, { h, hasta, dividendos = [] }) {
  const g = REGLAS.get(e.regla), fin = (estado, x = {}) => ({ estado, hasta, ...x }); if (!g || g.huella !== e.huella) return fin('fallido', { error: 'La regla cambió desde que se registró el experimento.' });
  const falta = e.universo.filter(t => !h.precios[t]?.some(x => x.d <= hasta)); if (falta.length) return fin('sin_datos', { error: `Sin precios de ${falta.join(', ')}.` }); const corte = P.hasta({ precios: Object.fromEntries(e.universo.map(t => [t, h.precios[t]])), dolar: h.dolar, ...(h.simulacion ? { simulacion: true } : {}) }, hasta), ev = Object.fromEntries(e.universo.filter(t => h.eventos?.[t]?.length).map(t => [t, h.eventos[t]])), datos = sha256(canon({ corte: { precios: corte.precios, dolar: corte.dolar }, ...(Object.keys(ev).length ? { eventos: ev } : {}), dividendos: dividendos.filter(d => d.fecha <= hasta) })), salto = e.universo.flatMap(t => P.casos({ precios: corte.precios, eventos: ev }, t, { desde: e.desde }).filter(x => P.sinAclarar([x])).map(x => `${t} el ${x.d} (${x.razon})`)); if (salto.length) return fin('sin_datos', { datos, error: `Saltos de precio que pudieron ser una división, sin aclarar o sin ajustar: ${salto.join(', ')}.` });
  const v = V.nueva({ fecha: e.desde, efectivo: e.capital, costos: e.costos }), ordenes = [], libro = [], cola = [...e.aportes].filter(a => a.fecha <= hasta), memoria = {}, dv = dividendos.filter(d => d.fecha > e.desde && d.fecha <= hasta && e.universo.includes(d.ticker)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const dias = [...new Set([...e.universo.flatMap(t => corte.precios[t].map(x => x.d)), ...cola.map(a => a.fecha), ...dv.map(d => d.fecha)])].filter(d => d >= e.desde).sort(), nota = (o, estado, x = {}) => libro.push({ ...o, estado, ...x }); let abiertas = [], dia = 0, error = null;
  for (const d of dias) {
    const H = P.comoSeSabia(corte, d); // ni precios de mañana ni correcciones que llegaron después
    while (dv[0]?.fecha === d) { const x = dv.shift(); V.dividendo(v, { ...x, fx: x.fx || P.dolar(H, d, 7)?.p }); }
    while (cola[0]?.fecha === d) { const a = cola.shift(); a.monto > 0 ? V.aporta(v, { fecha: d, monto: a.monto, politica: e.politica, h: H }) : V.retira(v, { fecha: d, monto: -a.monto, h: H }); }
    V.alDia(v, H, d);
    // Órdenes de días anteriores, con el precio de hoy
    const siguen = []; for (const o of abiertas) { const p = P.precio(H, o.ticker, d, 0), f = P.dolar(H, d, 5)?.p; if (d > o.vence) { nota(o, 'vencida'); continue; } if (!p || (o.precioMax != null && p.p > o.precioMax) || (o.precioMin != null && p.p < o.precioMin) || (p.c === 'USD' && !f)) { siguen.push(o); continue; }
      const q = { fecha: d, ticker: o.ticker, precio: p.p, cur: p.c, fx: f, qty: o.qty, monto: o.monto, fraccion: o.fraccion }; if (o.pctCartera != null) { const t = V.vale(v, H, d); if (t == null) { nota(o, 'rechazada', { motivo: 'sinValor', fecha: d }); continue; } q.monto = t * o.pctCartera / 100; } const r = (o.accion === 'venta' ? V.vende : V.compra)(v, q); nota(o, r.ok ? 'ejecutada' : 'rechazada', { fecha: d, ...(r.ok ? { qty: r.qty, precio: r.precio, cur: r.cur, fx: r.fx, comision: r.comision, total: r.total } : { motivo: r.motivo, falta: r.falta ?? null }) }); } abiertas = siguen;
    if (d === dias.at(-1) && d === hasta) break; // el último día ya no puede ejecutar nada nuevo
    try {
      const l = g.decide({ fecha: d, dia: dia++, precios: t => fijo(copia(H.precios[t] || [])), dolar: P.dolar(H, d, 7)?.p ?? null, efectivo: V.caja(v), titulos: V.titulos(v), valor: V.vale(v, H, d), params: fijo(copia(e.params)), memoria }) || []; if (!Array.isArray(l)) throw new Error('La regla no devolvió una lista de órdenes.');
      for (const o of l) { const q = { n: ordenes.length + 1, pedida: d, vence: addDays(d, o.dias || 10), accion: o.accion, ticker: o.ticker }, c = ['monto', 'qty', 'fraccion', 'pctCartera'].filter(k => o[k] != null); for (const k of [...c, 'precioMax', 'precioMin']) if (o[k] != null) q[k] = o[k]; ordenes.push(q); if (!['compra', 'venta'].includes(o.accion) || !e.universo.includes(o.ticker) || c.length !== 1 || !(o[c[0]] > 0) || !Number.isFinite(o[c[0]]) || (o.fraccion != null && (o.accion !== 'venta' || o.fraccion > 1))) nota(q, 'rechazada', { motivo: 'invalida', fecha: d }); else abiertas.push(q); }
    } catch (x) { error = `El ${d}: ${x.message}`; break; }
  }
  for (const o of abiertas) nota(o, hasta > o.vence ? 'vencida' : 'pendiente'); const r = M.periodo(v.s, { hasta, cuentas: [V.CUENTA], h: corte }), x = { datos, operaciones: libro, pendientesDeAporte: cola.length, avisos: v.avisos, cartera: v }; if (error) return fin('fallido', { ...x, error }); if (!r.ok) return fin('sin_datos', { ...x, error: 'Falta un precio reciente al final.' });
  const s = F.serie(v.s, { hasta, cuentas: [V.CUENTA], h: corte, tol: 5 }), rk = F.riesgo(s.puntos), t = M.porTiempo(v.s, r, { h: corte }), hechas = libro.filter(o => o.estado === 'ejecutada'), suma = l => l.reduce((a, b) => a + b, 0), dura = diffDays(e.desde, hasta), medio = s.puntos.length ? suma(s.puntos.map(p => p.v)) / s.puntos.length : 0;
  return fin('terminado', { ...x, conocimiento: h.simulacion || Object.values(corte.precios).some(l => l.some(r => !r.k)) ? 'supuesto' : 'registrado', puntos: s.puntos, metricas: { valor: r.despues, aportado: r.flujoNeto, resultado: r.resultado, tiempo: t.pct, tiempoAnual: t.anual ?? null, dinero: M.porDinero(r).pct, volatilidad: rk.volatilidad, caida: rk.caida?.pct ?? null, caidaDias: rk.caida?.diasBajando ?? null, recuperada: rk.caida?.recuperada ?? null, comisiones: r.comisiones, dividendos: r.dividendos, operaciones: hechas.length, rechazadas: libro.filter(o => o.estado === 'rechazada').length, vencidas: libro.filter(o => o.estado === 'vencida').length, rotacion: medio > 0 ? suma(hechas.map(o => o.total)) / medio : null, dias: dura, pronto: dura < NOISE_DAYS, noCubierto: v.noCubierto } });
}
// Una regla que depende de algo de fuera (una variable, la hora, el azar) da otra cosa con los mismos datos. La huella no lo ve; repetir la cuenta sí
const igual = (a, b) => a.estado === b.estado && canon(a.metricas ?? null) === canon(b.metricas ?? null) && canon(a.operaciones ?? []) === canon(b.operaciones ?? []);
function estable(L, e, r, o) {
  const mal = { ...r, estado: 'fallido', metricas: null, error: 'Con los mismos datos la regla dio otro resultado: depende de algo que no está en sus parámetros.' }; if (r.estado !== 'terminado') return r; if (!igual(r, simula(e, o))) return mal;
  const c = L.log.filter(x => x.tipo === 'corrida' && x.of === e.id && x.estado === 'terminado').at(-1); if (!c) return r; const z = simula(e, { ...o, hasta: c.hasta }); return z.datos === c.datos && !igual(z, copia(c)) ? mal : r;
}
// Corre y deja constancia, salga bien o mal. Correrlo otra vez no borra lo anterior
export function corre(L, id, o) { const e = L.log.find(x => x.tipo === 'experimento' && x.id === id); if (!e) return { errs: ['Ese experimento no existe.'] }; if (!intact(e)) return { errs: ['El experimento fue modificado después de registrarse.'] }; const r = estable(L, e, simula(e, o), o), { cartera, puntos, operaciones = [], ...resto } = r; agrega(L, { tipo: 'corrida', of: id, ...resto, operaciones }); return { errs: [], ...r }; }
// Vuelve a calcular una corrida y comprueba que da lo mismo con los mismos datos
export function reproduce(L, n, o) { const c = L.log.find(e => e.tipo === 'corrida' && e.n === n), e = L.log.find(x => x.tipo === 'experimento' && x.id === c?.of); if (!c || !e) return { ok: false, por: 'No existe.' }; const r = simula(e, { ...o, hasta: c.hasta }); if (r.datos !== c.datos) return { ok: false, por: 'Los datos ya no son los mismos.' }; return { ok: igual(copia(r), c) }; }

// ---------- Comparar ----------
// Cada experimento cuenta con su corrida más larga, no con la última ni con la que convenga. Solo entre corridas con el mismo capital, aportes, fechas y datos. Siempre dice cuántas se intentaron: con muchas, alguna gana por azar
export function compara(L, ids = null, orden = 'tiempo') {
  const larga = e => e.corridas.filter(c => c.estado === 'terminado').reduce((a, c) => (!a || c.hasta > a.hasta ? c : a), null), todos = experimentos(L).map(e => (e.estado === 'terminado' ? { ...e, ultima: larga(e) } : e)), l = todos.filter(e => !ids || ids.includes(e.id)), corto = e => e.ultima?.metricas?.noCubierto > 0, ok = l.filter(e => e.ultima?.estado === 'terminado' && !corto(e)), base = ok[0], clave = e => canon([e.capital, e.aportes, e.desde, e.ultima.hasta]), misma = ok.filter(e => clave(e) === clave(base)), fila = e => ({ id: e.id, nombre: e.nombre, regla: e.regla, modo: e.modo, estado: e.estado, corridas: e.corridas.length, fines: new Set(e.corridas.map(c => c.hasta)).size, hasta: e.ultima?.hasta || null, metricas: e.ultima?.metricas || null, error: e.ultima?.error || (corto(e) ? `No pudo cubrir $${e.ultima.metricas.noCubierto} de retiros: movió menos dinero que los demás.` : null), motivo: e.descarte?.motivo || null }), notas = [];
  if (l.some(corto)) notas.push('Algún experimento no pudo cubrir sus retiros: no entra en el orden.'); if (ok.some(e => new Set(e.corridas.map(c => c.hasta)).size > 1)) notas.push('Algún experimento se corrió con varias fechas finales: se usa la más larga, porque elegir cuándo terminar cambia quién gana.');
  if (misma.length < ok.length) notas.push('Algunos experimentos tienen otro capital, aportes o fechas: no entran en el orden.'); if (new Set(misma.map(e => canon([e.universo, e.ultima.datos]))).size > 1) notas.push('No todos usaron los mismos instrumentos o datos.'); if (todos.length > 1) notas.push(`Se han intentado ${todos.length} experimentos y ${todos.reduce((a, e) => a + e.corridas.length, 0)} corridas: el mejor puede serlo por azar.`); if (misma.some(e => e.modo === 'historico')) notas.push('Los históricos usan fechas que ya se conocían: valen menos que los que corren hacia adelante.'); if (misma.some(e => e.ultima.metricas.pronto)) notas.push('Menos de un año no basta para juzgar una estrategia.');
  if (misma.some(e => e.ultima.conocimiento === 'supuesto')) notas.push('Usan precios que no consta cuándo se conocieron: es un experimento, no el historial de Norte.');
  const val = e => e.ultima.metricas[orden]; return { orden, filas: misma.sort((a, b) => (val(b) ?? -Infinity) - (val(a) ?? -Infinity) || a.n - b.n).map(fila), fuera: l.filter(e => !misma.includes(e)).map(fila), intentados: todos.length, notas };
}

// ---------- Ejemplos para probar el motor. No son estrategias recomendadas ----------
regla({ id: 'ejemplo-efectivo', version: 1, nombre: 'Ejemplo: no invertir', ejemplo: true, decide: () => [] });
regla({ id: 'ejemplo-mantener', version: 1, nombre: 'Ejemplo: comprar partes iguales y mantener', ejemplo: true, params: { tickers: [] }, decide: c => (c.dia === 0 ? c.params.tickers.map(t => ({ accion: 'compra', ticker: t, monto: c.efectivo.mxn / c.params.tickers.length })) : []) });
regla({ id: 'ejemplo-periodica', version: 1, nombre: 'Ejemplo: comprar lo mismo cada cierto tiempo', ejemplo: true, params: { ticker: null, monto: 0, cada: 30 }, decide: c => { const u = c.memoria.ultima; if (u && (Date.parse(c.fecha) - Date.parse(u)) / 864e5 < c.params.cada) return []; if (c.efectivo.mxn < c.params.monto) return []; c.memoria.ultima = c.fecha; return [{ accion: 'compra', ticker: c.params.ticker, monto: c.params.monto }]; } });
