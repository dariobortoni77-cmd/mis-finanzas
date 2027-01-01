// Portafolio Norte: qué habría pasado si se hubieran seguido TODAS las recomendaciones ejecutables, comparado con lo que hiciste y con no haber movido nada.
//
// Lo que se registra va al diario (diario.js), que solo crece y guarda huellas: una recomendación no se puede fechar antes, editar ni borrar sin que se note.
//   norte_inicio         foto congelada del punto de partida (igual para las tres carteras)
//   norte_recomendacion  con fecha de hoy, precio visto, condiciones y vigencia. Antes de conocer el resultado
//   norte_decision       aceptada, rechazada o pospuesta. Cuenta la primera; cambiar de opinión agrega otro registro y no mueve lo ya evaluado
//   norte_ejecucion      ejecutada, vencida o imposible, con el precio y el dólar congelados
//   norte_evento         lo que confirmaste sobre un salto de precio: movimiento real o división, con su fuente
//   norte_evaluacion     cómo iba cada recomendación, y cada cartera, a 7, 30, 90 y 365 días. Si después se corrige un dato se agrega otro que dice qué cambió
// Una orden se ejecuta con el primer precio POSTERIOR al día de la recomendación, conocido después de ella y a tiempo. Ni uno que ya se conocía ni uno escrito semanas más tarde.
// Un historial simulado se rechaza en todas las funciones: los experimentos hacia atrás viven en laboratorio.js y nunca entran a este registro.
// Nada de aquí opera, mueve dinero ni cambia tus saldos.
import * as C from '../core.js';
import * as DI from '../diario.js';
import * as R from '../rendimientos.js';
import * as P from './precios.js';
import * as M from './resultado.js';
import * as F from './portafolio.js';
import * as V from './simulada.js';
import * as D from './divisiones.js';
const { r2, todayStr, addDays, diffDays, ymd, CASH_USD } = C, sum = (l, f = x => x) => l.reduce((t, x) => t + (f(x) || 0), 0), DIA = /^\d{4}-\d\d-\d\d$/;
export const DECISION = { aceptada: 'Aceptada', rechazada: 'Rechazada', pospuesta: 'Pospuesta' };
export const ESTADO = { pendiente: 'Pendiente', ejecutada: 'Ejecutada', vencida: 'Venció sin cumplirse', imposible: 'No se podía hacer', informativa: 'Solo informativa' };
export const MOTIVO = { falta: 'No había dinero suficiente', sinTitulos: 'No tenía esos títulos', otraMoneda: 'El precio venía en otra moneda', sinCantidad: 'La cantidad resultó cero', noAlcanzaUno: 'No alcanzaba para un título', sinDolar: 'Faltó el tipo de cambio', sinPrecio: 'No hubo precio', precio: 'El precio no cumplió la condición', comprometido: 'Ese dinero ya se había usado en otra operación', sinValor: 'No se pudo valuar la cartera', tarde: 'El precio se conoció demasiado tarde' };
// Plazos propios de Norte. Los del diario publicado (91 días) no cambian. tol: qué tan viejo puede ser el precio de ese día
export const PLAZOS = [{ k: '7d', nombre: '7 días', dias: 7, tol: 4 }, { k: '30d', nombre: '30 días', dias: 30, tol: 5 }, { k: '90d', nombre: '90 días', dias: 90, tol: 7 }, { k: '365d', nombre: '1 año', dias: 365, tol: 7 }];
export const GRACIA = 3; // días después de la ejecución en que una decisión todavía se considera tomada sin conocer el resultado
// Solo cuenta lo que conserva su huella. Cada registro se comprueba una vez por carga: al abrir la app o sincronizar son objetos nuevos. integridad() siempre comprueba todo otra vez
const sanos = new WeakMap(), sano = e => { const x = sanos.get(e); if (x && x.hash === e.hash) return x.ok; const ok = DI.intact(e); sanos.set(e, { hash: e.hash, ok }); return ok; };
const ev = (s, type) => (s.wealth?.journal || []).filter(e => e.type === type && sano(e)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

// Todo lo de Norte se guarda por aquí. El sello recuerda cuál fue el último registro de cada dispositivo: sin él, borrar el último no se nota
// Si al guardar falta el registro anterior, el sello nuevo lo sigue recordando: escribir después no borra la huella de lo perdido
const esta = (s, dev, x) => (s.wealth?.journal || []).some(e => e.dev === dev && e.seq === x.seq && e.hash === x.hash);
const perdidos = (s, dev, v) => (v ? [...(v.faltan || []), { seq: v.seq, hash: v.hash }].filter(x => !esta(s, dev, x)) : []);
function guarda(s, dev, x) { const k = 'sello:' + dev, faltan = perdidos(s, dev, R.cfg(s, k)), e = DI.append(s, dev, x); R.setCfg(s, k, { seq: e.seq, hash: e.hash, ...(faltan.length ? { faltan } : {}) }, e.date); return e; }

// ---------- Registrar ----------
export const ediciones = s => ev(s, 'norte_inicio');
export const actual = (s, id = null) => (id ? ediciones(s).find(e => e.id === id) : ediciones(s).at(-1)) || null;
// Por omisión compara tus cuentas de inversión. costos: los que tú indiques; sin ellos son cero y se avisa
export function inicia(s, dev, { cuentas = s.accounts.filter(a => a.block === 'patrimonio' && a.type === 'inversion' && !a.archived).map(a => a.id), costos = {}, flujos = 'efectivo', motivo = '', h = P.historial(s) } = {}) {
  const T = todayStr(), errs = [], previa = actual(s); if (previa && !motivo.trim()) errs.push('Ya hay un Portafolio Norte en marcha: escribe por qué empiezas otro. El anterior se conserva y se sigue midiendo.'); const b = C.balances(s, T), pos = [], usd = P.dolar(h, T, 7), m = new Map(); if (!cuentas.length) errs.push('Elige al menos una cuenta de inversión.'); if (!['efectivo', 'proporcional'].includes(flujos)) errs.push('Elige qué hacer con los aportes.'); if (['comisionPct', 'cambioPct'].some(k => costos[k] != null && !(typeof costos[k] === 'number' && costos[k] >= 0 && costos[k] < 50))) errs.push('Revisa los costos.');
  const z = D.vista(s, h); h = z.h; if (z.pendientes.length) errs.push('Hay una división de títulos por aclarar: resuélvela antes de empezar.');
  for (const p of Object.values(C.holdings(z.s, T))) if (cuentas.includes(p.acc) && p.qty > 1e-8) m.set(p.ticker, (m.get(p.ticker) || 0) + p.qty); const efectivoUsd = m.get(CASH_USD) || 0; m.delete(CASH_USD);
  for (const [ticker, qty] of m) { const x = P.precio(h, ticker, T, 7); if (!x) errs.push(`Falta un precio reciente de ${ticker}.`); else if (x.c === 'USD' && !usd) errs.push('Falta el tipo de cambio reciente.'); else pos.push({ ticker, qty, precio: x.p, cur: x.c, fecha: x.d, fuente: x.s, fx: x.c === 'USD' ? usd.p : null }); } if (h.simulacion) errs.push(P.SIMULADO); if (efectivoUsd && !usd) errs.push('Falta el tipo de cambio reciente.');
  const efectivo = r2(sum(cuentas, id => b[id])); if (efectivo < 0) errs.push('El efectivo de esas cuentas es negativo: revísalo antes de empezar.'); if (C.huecos(s, T).some(x => cuentas.includes(x.acc))) errs.push('Hay operaciones por aclarar en esas cuentas: resuélvelas antes de empezar.'); const capital = r2(efectivo + efectivoUsd * (usd?.p || 0) + sum(pos, p => p.qty * p.precio * (p.fx || 1))); if (!(capital > 0)) errs.push('No hay nada invertido todavía.');
  return errs.length ? { errs: [...new Set(errs)] } : { errs, entry: guarda(s, dev, { type: 'norte_inicio', ...(previa ? { previa: previa.id, motivo: motivo.trim() } : {}), cuentas, capital, efectivo, efectivoUsd, fx: usd?.p || null, posiciones: pos, costos: { ...V.COSTOS, ...costos }, flujos }) };
}
// x: { accion: 'compra' | 'venta' | 'mantener', ticker, cur, y una de: monto (pesos), qty, pctCartera, pctPosicion; precioMax, precioMin, vigencia, tesis, riesgos, salir, reglas }
// La fecha la pone la app. Mandar una distinta se rechaza
export function recomienda(s, dev, x, { h = P.historial(s) } = {}) {
  h = D.vista(s, h).h;
  const T = todayStr(), errs = [], ini = actual(s), tk = (x.ticker || '').trim().toUpperCase(), ejecutable = ['compra', 'venta'].includes(x.accion), cant = ['monto', 'qty', 'pctCartera', 'pctPosicion'].filter(k => x[k] != null); if (h.simulacion) errs.push(P.SIMULADO); if (!ini) errs.push('Primero empieza el Portafolio Norte.'); if (x.fecha && x.fecha !== T) errs.push('Una recomendación solo se registra con la fecha de hoy.'); if (!ejecutable && x.accion !== 'mantener') errs.push('Elige qué recomienda.'); if (!(x.tesis || '').trim()) errs.push('Falta la razón.');
  if (ejecutable) { if (!tk || tk === CASH_USD) errs.push('Falta la inversión.'); if (cant.length !== 1 || !(x[cant[0]] > 0) || !Number.isFinite(x[cant[0]]) || (cant[0].startsWith('pct') && x[cant[0]] > 100)) errs.push('Indica una sola cantidad, mayor a cero.'); else if (cant[0] === 'pctPosicion' && x.accion !== 'venta') errs.push('El porcentaje de la posición es para vender.'); if (!DIA.test(x.vigencia || '') || x.vigencia <= T) errs.push('Indica hasta qué día vale, después de hoy.'); for (const k of ['precioMax', 'precioMin']) if (x[k] != null && !(x[k] > 0)) errs.push('Revisa el precio límite.'); if (!['MXN', 'USD'].includes(x.cur)) errs.push('Indica la moneda.'); }
  if (errs.length) return { errs }; const sabidos = tk ? [...(h.precios[tk] || []).flatMap(q => q.v || [q]), ...(s.prices?.[tk] ? [{ d: s.prices[tk].date, p: s.prices[tk].price }] : [])].filter(q => q.d > T).map(({ d, p }) => ({ d, p })) : [], v = tk && P.precio(h, tk, T, 30), f = P.dolar(h, T, 30), t = k => (x[k] || '').trim() || null;
  return { errs, entry: guarda(s, dev, { type: 'norte_recomendacion', ...(sabidos.length ? { sabidos } : {}), of: ini.id, accion: x.accion, ejecutable, ticker: tk || null, cur: x.cur || null, ...(ejecutable ? { [cant[0]]: x[cant[0]], vigencia: x.vigencia } : {}), precioMax: x.precioMax ?? null, precioMin: x.precioMin ?? null, tesis: t('tesis'), riesgos: t('riesgos'), salir: t('salir'), reglas: x.reglas || null, visto: v ? { p: v.p, c: v.c, d: v.d, s: v.s, fx: f?.p || null } : null }) };
}
// La primera decisión es la que se evalúa. Decidir otra cosa después agrega un registro de cambio, con la original a la vista
export function decide(s, dev, id, decision, razon = '') {
  const r = ev(s, 'norte_recomendacion').find(e => e.id === id); if (!r) return { errs: ['Esa recomendación no existe.'] }; if (!DECISION[decision]) return { errs: ['Elige qué decidiste.'] }; if (!razon.trim()) return { errs: ['Escribe por qué.'] };
  const l = ev(s, 'norte_decision').filter(e => e.of === id), o = original(l), ult = l.at(-1); if (ult?.decision === decision) return { errs: [`Ya estaba registrada como ${DECISION[decision].toLowerCase()}.`] };
  return { errs: [], cambio: !!o && o.decision !== 'pospuesta', entry: guarda(s, dev, { type: 'norte_decision', of: id, decision, razon: razon.trim(), ...(o && o.decision !== 'pospuesta' ? { cambia: o.id } : {}) }) };
}
const original = l => l.find(e => e.decision !== 'pospuesta') || l[0] || null;

// Qué fue un salto de precio. x: { ticker, fecha, tipo: 'mercado' | 'division', razon: '2 a 1' (división), fuente, motivo, titulos? }. No cambia lo guardado: dice si ese tramo cuenta
// titulos (solo división): 'ajustar' si tus movimientos anteriores están en títulos viejos, 'ya' si los escribiste en nuevos. Sin él, el tramo no se calcula (divisiones.js)
// Cambiar de opinión agrega otro registro; el anterior se conserva
export function aclara(s, dev, x) {
  const errs = [], T = todayStr(), tk = (x.ticker || '').trim().toUpperCase(), t = k => (typeof x[k] === 'string' ? x[k].trim() : ''); if (!tk) errs.push('Falta la inversión.'); if (!DIA.test(x.fecha || '') || ymd(C.parseD(x.fecha)) !== x.fecha || x.fecha > T) errs.push('Escribe una fecha que ya haya pasado.'); if (!['mercado', 'division'].includes(x.tipo)) errs.push('Indica si fue un movimiento real o una división.'); if (x.tipo === 'division' && !P.factor(t('razon'))) errs.push('Escribe la razón de la división, por ejemplo «2 a 1».'); if (x.titulos != null && (x.tipo !== 'division' || !['ajustar', 'ya'].includes(x.titulos))) errs.push('Indica si tus movimientos anteriores están en títulos viejos o nuevos.'); if (!t('fuente')) errs.push('Escribe de dónde lo sabes.'); if (errs.length) return { errs };
  const ya = ev(s, 'norte_evento').filter(e => e.ticker === tk && e.fecha === x.fecha).at(-1), razon = x.tipo === 'division' ? t('razon') : null; if (ya && ya.tipo === x.tipo && ya.razon === razon && ya.fuente === t('fuente') && (ya.titulos || null) === (x.titulos || null)) return { errs: ['Eso ya estaba registrado.'] };
  return { errs, cambio: !!ya, entry: guarda(s, dev, { type: 'norte_evento', ticker: tk, fecha: x.fecha, tipo: x.tipo, razon, ...(x.titulos ? { titulos: x.titulos } : {}), fuente: t('fuente'), motivo: t('motivo') || null, ...(ya ? { cambia: ya.id } : {}) }) };
}

// ---------- Estado de cada recomendación ----------
// decision: la original. decisionActual: la última. tardia: se decidió cuando ya se veía el resultado, así que no demuestra criterio
export function recomendaciones(s, { edicion = null, asOf = todayStr() } = {}) {
  const ini = actual(s, edicion); if (!ini) return []; const por = type => { const m = new Map(); for (const e of ev(s, type)) m.has(e.of) ? m.get(e.of).push(e) : m.set(e.of, [e]); return m; }, E = por('norte_ejecucion'), D = por('norte_decision');
  return ev(s, 'norte_recomendacion').filter(r => r.of === ini.id && r.date <= asOf).map(r => {
    const l = E.get(r.id) || [], d = (D.get(r.id) || []).filter(e => e.date <= asOf), x = l[0] && l[0].fecha <= asOf ? l[0] : null, o = original(d), cambios = o ? d.slice(d.indexOf(o) + 1) : [];
    return { ...r, ejecucion: x, repetida: l.length > 1, estado: !r.ejecutable ? 'informativa' : x ? x.estado : 'pendiente', decision: o?.decision || null, razon: o?.razon || null, decisionActual: d.at(-1)?.decision || null, cambios, tardia: !!o && x?.estado === 'ejecutada' && o.date > addDays(x.fecha, GRACIA), decisiones: d };
  });
}
// Historial donde mandan los precios ya congelados: corregir después un precio no cambia una ejecución pasada
function fija(s, ini, h) {
  const n = { ...h, precios: { ...h.precios } }, pon = (l, x) => [...(l || []).filter(y => y.d !== x.d), x].sort((a, b) => (a.d < b.d ? -1 : 1)), ids = new Set(ev(s, 'norte_recomendacion').filter(r => r.of === ini.id).map(r => r.id));
  const uno = (k, d, p, c, fx, fd = d) => { n.precios[k] = pon(n.precios[k], { d, p, c, s: 'congelado' }); if (fx > 0) n.dolar = pon(n.dolar, { d: fd, p: fx, c: 'MXN', s: 'congelado' }); }; for (const e of ev(s, 'norte_ejecucion')) if (e.estado === 'ejecutada' && ids.has(e.of)) uno(e.ticker, e.fecha, e.precio, e.cur, e.fx); for (const p of ini.posiciones) uno(p.ticker, ini.date, p.precio, p.cur, p.fx); if (ini.fx > 0) n.dolar = pon(n.dolar, { d: ini.date, p: ini.fx, c: 'MXN', s: 'congelado' }); return n;
}
// Lo que entró y salió de tu cartera real. Las tres carteras reciben exactamente lo mismo, el mismo día
export function flujosReales(s, ini, asOf = todayStr(), h = P.historial(s)) { const m = new Map(); for (const x of M.periodo(s, { desde: ini.date, hasta: asOf, cuentas: ini.cuentas, h }).movs) m.set(x.d, (m.get(x.d) || 0) + x.v); return [...m].map(([fecha, v]) => ({ fecha, monto: r2(v) })).filter(x => x.monto).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)); }
// Dividendos por título, deducidos de los que registraste y confirmaste. extra: otros que vengan con fecha y fuente
// Se reparten entre los títulos con que empezó ese día: lo que compras o vendes ese mismo día no cambia cuánto pagó cada uno
export function dividendos(s, ini, asOf = todayStr(), extra = []) {
  const dup = new Set(C.repetidos(s, asOf).map(x => x.id)), g = new Map(), sin = [], tx = C.liveTx(s), tenia = t => (C.heldAt(C.holdings(s, addDays(t.date, -1)), t.ticker, t.acc)?.qty || 0) + sum(tx.filter(x => x.kind === 'posicion' && x.date === t.date && x.acc === t.acc && x.ticker === t.ticker), x => x.qty);
  for (const t of tx) {
    if (t.kind !== 'dividendo' || !t.ticker || t.date <= ini.date || t.date > asOf || dup.has(t.id) || !ini.cuentas.includes(t.acc)) continue; const q = tenia(t); if (!(q > 1e-8)) { sin.push({ ticker: t.ticker, fecha: t.date }); continue; } const u = t.cur === 'USD', k = t.ticker + t.date, n = u ? t.usd : t.amt, ya = g.get(k);
    // Dos casas que pagan el mismo dividendo: cuenta una vez por título. Dos pagos en la misma casa se suman
    if (!ya) g.set(k, { acc: t.acc, fecha: t.date, ticker: t.ticker, cur: u ? 'USD' : 'MXN', porTitulo: n / q, retencionPct: u && t.usd > 0 ? (t.feeUSD || 0) / t.usd * 100 : 0, fx: t.fx || null }); else if (ya.acc === t.acc) ya.porTitulo += n / q;
  }
  for (const x of extra) if (x.fecha > ini.date && x.fecha <= asOf && !g.has(x.ticker + x.fecha)) g.set(x.ticker + x.fecha, { cur: 'MXN', retencionPct: 0, fx: null, ...x }); return { lista: [...g.values()].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)), sin };
}
// Tramos en que una cartera simulada tiene algo que tú no: ahí sus dividendos no se pueden deducir de los tuyos
function aCiegas(s, ini, sim, desde, asOf, lista) {
  const qty = (tx, tk, en) => { const m = new Map(); for (const t of tx) if (t.ticker === tk && en.includes(t.acc) && ['compra', 'posicion', 'venta'].includes(t.kind) && t.date <= asOf) m.set(t.date, (m.get(t.date) || 0) + (t.kind === 'venta' ? -t.qty : t.qty)); return m; }, out = [];
  for (const [tk, otros] of sim) {
    const a = qty(C.liveTx(s), tk, ini.cuentas), b = qty(otros, tk, [V.CUENTA]), dias = [...new Set([...a.keys(), ...b.keys(), desde])].sort(); let x = 0, y = 0, d0 = null; const fin = d => { if (d0 && d > d0 && !lista.some(q => q.ticker === tk && q.fecha > d0 && q.fecha <= d)) out.push({ ticker: tk, desde: d0, hasta: d }); d0 = null; };
    for (const d of dias) { x += a.get(d) || 0; y += b.get(d) || 0; if (d < desde) continue; const falta = y > 1e-8 && x <= 1e-8; if (falta && !d0) d0 = d; else if (!falta && d0) fin(d); } fin(asOf);
  } return out;
}

// ---------- Reconstruir una cartera simulada ----------
// ops: las ejecuciones congeladas (Norte) o ninguna (mantener). Mismo resultado siempre: no depende de cuándo se consulte
// El mismo día: primero el dividendo (es de quien ya tenía los títulos), luego lo que entra, las órdenes y lo que sale
function arma(s, ini, ops, { h, asOf, extra }) {
  const v = V.nueva({ fecha: ini.date, efectivo: ini.efectivo, efectivoUsd: ini.efectivoUsd, fx: ini.fx, posiciones: ini.posiciones, costos: ini.costos }), dv = dividendos(s, ini, asOf, extra), l = [...flujosReales(s, ini, asOf, h).map(x => ({ ...x, o: x.monto > 0 ? 1 : 3 })), ...dv.lista.map(x => ({ ...x, o: 0 })), ...ops.filter(e => e.fecha <= asOf).map((e, i) => ({ ...e, o: 2, i }))].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.o - b.o || (a.i || 0) - (b.i || 0)));
  for (const x of l) { V.alDia(v, h, x.fecha); paso(v, x, ini, h); } V.alDia(v, h, asOf); return v;
}
function paso(v, x, ini, h) {
  if (x.o === 1) V.aporta(v, { fecha: x.fecha, monto: x.monto, politica: ini.flujos, h }); else if (x.o === 3) V.retira(v, { fecha: x.fecha, monto: -x.monto, h });
  else if (x.o === 0) { const fx = x.fx || P.dolar(h, x.fecha, 7)?.p; if (x.cur === 'USD' && !fx) v.avisos.push({ tipo: 'sinDolar', fecha: x.fecha, texto: `Un dividendo de ${x.ticker} no se pudo pasar a pesos.` }); V.dividendo(v, { ...x, fx }); }
  else { const r = (x.accion === 'venta' ? V.vende : V.compra)(v, { fecha: x.fecha, ticker: x.ticker, precio: x.precio, cur: x.cur, fx: x.fx, qty: x.qty }); if (!r.ok) v.avisos.push({ tipo: 'descuadre', fecha: x.fecha, of: x.of, texto: `Una operación ya ejecutada de ${x.ticker} no cuadra: cambió algo de tu historial.` }); }
}

// ---------- Ejecutar ----------
// Resuelve lo pendiente en orden de fecha y lo congela. Con dos dispositivos vale la primera. Sin edicion, atiende todas: empezar otra no abandona las órdenes de la anterior. Devuelve lo que registró
export function procesa(s, dev, { asOf = todayStr(), h = P.historial(s), edicion = null, extra = [] } = {}) {
  if (!edicion) return ediciones(s).flatMap(e => procesa(s, dev, { asOf, h, edicion: e.id, extra }));
  const hechas = [], H = P.oficial(h, asOf < todayStr() ? asOf : todayStr()), ini = actual(s, edicion); if (!ini) return hechas;
  for (;;) {
    const l = recomendaciones(s, { edicion: ini.id, asOf }), pend = l.filter(r => r.estado === 'pendiente').map(r => ({ r, x: toca(H, r, asOf) })).filter(q => q.x).sort((a, b) => (a.x.fecha < b.x.fecha ? -1 : a.x.fecha > b.x.fecha ? 1 : a.r.at - b.r.at)); if (!pend.length) return hechas; const { r, x } = pend[0];
    hechas.push(guarda(s, dev, { type: 'norte_ejecucion', of: r.id, accion: r.accion, ticker: r.ticker, ...(x.estado ? x : ejecuta(s, ini, l, r, x, H, extra)) }));
  }
}
// El primer precio posterior a la recomendación que cumpla la condición. Una venta o compra "a mercado" toma el primero que haya
// Solo en la moneda de la orden: que tú la hayas comprado en pesos no impide ejecutar una orden en dólares
function toca(h, r, asOf) {
  let otra = false, tarde = false, no = false; const al = h.alDia?.[r.ticker], alF = r.cur === 'USD' ? h.alDia?.[P.DOLAR] : null; // hasta dónde se ha leído al recolector, si cubre esta inversión
  for (const x of h.precios[r.ticker] || []) {
    if (x.d <= r.date || x.d > r.vigencia) continue; const l = x.v || [x]; if (!l.some(q => q.c === r.cur)) { otra = true; continue; } const p = P.aTiempo(x, { despues: r.date, cur: r.cur, sin: r.sabidos }); if (!p) { tarde = true; continue; }
    if ((r.precioMax != null && p.p > r.precioMax) || (r.precioMin != null && p.p < r.precioMin)) { no = true; continue; } if ((al && (p.rc ? x.d > al : x.d >= al)) || (alF && x.d >= alF)) return null; const f = cambio(h, x.d, r.cur === 'USD' ? 5 : 7); if (r.cur === 'USD' && !f) continue;
    return { fecha: x.d, precio: p.p, cur: p.c, fuente: p.s, ...(p.pub ? { publicado: p.pub } : {}), ...(p.disp ? { disponible: p.disp } : {}), conocido: p.k, fx: f?.p || null, fxFecha: f?.d || null, fxConocido: f?.k || null };
  }
  return asOf <= r.vigencia || (al && al <= r.vigencia) ? null : otra && !no && !tarde ? { estado: 'imposible', fecha: addDays(r.vigencia, 1), motivo: 'otraMoneda' } : { estado: 'vencida', fecha: addDays(r.vigencia, 1), motivo: no ? 'precio' : tarde ? 'tarde' : 'sinPrecio' };
}
// El dólar más cercano a ese día que se conoció a tiempo
function cambio(h, d, tol) { for (let i = h.dolar.length - 1; i >= 0; i--) { const x = h.dolar[i]; if (x.d > d) continue; if (diffDays(x.d, d) > tol) return null; const y = P.aTiempo(x); if (y) return y; } return null; }
const ejecutadas = l => l.filter(r => r.estado === 'ejecutada').map(r => r.ejecucion).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.at - b.at));
function ejecuta(s, ini, l, r, x, h, extra) {
  const H = fija(s, ini, h), v = arma(s, ini, ejecutadas(l), { h: H, asOf: x.fecha, extra }), o = { fecha: x.fecha, ticker: r.ticker, precio: x.precio, cur: x.cur, fx: x.fx }; if (r.qty != null) o.qty = r.qty; else if (r.monto != null) o.monto = r.monto; else if (r.pctPosicion != null) o.fraccion = r.pctPosicion / 100;
  // El tamaño también se calcula con lo que se sabía al conocer el precio, no con correcciones posteriores
  else { const t = V.vale(v, fija(s, ini, P.comoSeSabia(h, x.conocido || x.fecha)), x.fecha) ?? V.vale(v, H, x.fecha); if (t == null) return { ...x, estado: 'imposible', motivo: 'sinValor' }; o.monto = t * r.pctCartera / 100; }
  const q = (r.accion === 'venta' ? V.vende : V.compra)(v, o); if (!q.ok) return { ...x, estado: 'imposible', motivo: q.motivo, falta: q.falta ?? null, hay: q.hay ?? null }; const e = { ...x, estado: 'ejecutada', qty: q.qty, comision: q.comision, total: q.total }, ya = ejecutadas(l);
  // Si el precio llegó tarde, no puede usar dinero que otra operación ya ejecutada gastó después
  if (ya.some(y => y.fecha > x.fecha)) { const malas = ops => arma(s, ini, ops, { h: H, asOf: todayStr(), extra }).avisos.filter(a => a.tipo === 'descuadre').length; if (malas([...ya, { ...e, of: r.id, accion: r.accion, ticker: r.ticker }]) > malas(ya)) return { ...x, estado: 'imposible', motivo: 'comprometido' }; }
  return e;
}

// ---------- Las tres carteras ----------
// riesgo: false se salta la serie diaria, que es lo más lento y no cambia la comparación
export function carteras(s, { edicion = null, asOf = todayStr(), h = P.historial(s), tol = 7, extra = [], riesgo = true } = {}) {
  P.exigeReal(h); const ini = actual(s, edicion); if (!ini) return null; const H = fija(s, ini, h), recs = recomendaciones(s, { edicion: ini.id, asOf }), avisos = [], N = arma(s, ini, ejecutadas(recs), { h: H, asOf, extra }), K = arma(s, ini, [], { h: H, asOf, extra }), flujos = flujosReales(s, ini, asOf, H);
  const mide = (st, cuentas) => { const r = M.periodo(st, { desde: ini.date, hasta: asOf, cuentas, h: H, tol }), t = riesgo && F.serie(st, { desde: ini.date, hasta: asOf, cuentas, h: H, tol: Math.min(tol, 5) }); return { inicial: r.antes, flujos: r.flujoNeto, valor: r.despues, resultado: r.resultado, firme: r.firme, faltan: r.faltan, simple: M.simple(r), tiempo: M.porTiempo(st, r, { h: H }), dinero: M.porDinero(r), riesgo: t ? F.riesgo(t.puntos) : null, comisiones: r.comisiones, dividendos: r.dividendos, intereses: r.intereses, contribucion: M.contribucion(r), r }; };
  const real = mide(s, ini.cuentas), norte = { ...mide(N.s, [V.CUENTA]), efectivo: V.caja(N), titulos: V.titulos(N), avisos: N.avisos }, mantener = { ...mide(K.s, [V.CUENTA]), efectivo: V.caja(K), titulos: V.titulos(K), avisos: K.avisos };
  const dv = dividendos(s, ini, asOf, extra), de = v => titulosDe(v).map(t => [t, v.s.tx]), ciego = { norte: aCiegas(s, ini, de(N), ini.date, asOf, dv.lista), mantener: aCiegas(s, ini, de(K), ini.date, asOf, dv.lista) }, ciegos = [...new Set([...ciego.norte, ...ciego.mantener].map(x => x.ticker))]; if (ciegos.length) avisos.push({ tipo: 'dividendos', tickers: ciegos, tramos: ciego, texto: `No tuviste ${ciegos.join(', ')} todo el tiempo que las carteras simuladas: si pagaron dividendos entonces, les faltan.` });
  const sinDueno = [...new Set(dv.sin.map(x => x.ticker))]; if (sinDueno.length) avisos.push({ tipo: 'dividendoSinTitulos', tickers: sinDueno, texto: `Cobraste dividendos de ${sinDueno.join(', ')} en días en que ya no la tenías: no se sabe cuánto pagó cada título y las simuladas no los reciben.` });
  if (real.r.impuestos) avisos.push({ tipo: 'impuestos', monto: real.r.impuestos, texto: `Tu cartera real ya pagó $${real.r.impuestos} de impuestos; las simuladas no pagan: salen favorecidas.` }); else if ([norte, real].some(c => c.r.realizada > 0)) avisos.push({ tipo: 'impuestos', monto: 0, texto: 'Hubo ventas con ganancia y no hay impuestos descontados en ninguna cartera.' });
  if (real.r.dudas.length) avisos.push({ tipo: 'porAclarar', n: real.r.dudas.length, monto: real.r.porAclarar, texto: 'Tu cartera real tiene operaciones por aclarar: su resultado puede cambiar.' });
  // Un salto sin aclarar mueve el valor de quien tenía esa inversión: las cifras son provisionales. Con una división confirmada, están mal y no se comparan
  const tuvo = (st, c) => P.sinAclarar([c]) && (C.heldAll(C.holdings(st, c.desde), c.ticker)?.qty || 0) > 1e-8, todos = [...new Set([...titulosDe(N), ...titulosDe(K), ...Object.values(C.holdings(s, asOf)).concat(Object.values(C.holdings(s, ini.date))).filter(p => ini.cuentas.includes(p.acc)).map(p => p.ticker)])], saltos = todos.flatMap(t => P.casos(H, t, { desde: ini.date, hasta: asOf })).filter(c => [s, N.s, K.s].some(st => tuvo(st, c))), division = saltos.find(c => c.estado === 'division');
  if (saltos.length) avisos.push({ tipo: 'saltos', casos: saltos, texto: saltos.map(P.diSalto).join(' ') });
  const anteriores = ediciones(s).filter(e => e.id !== ini.id && e.date <= asOf); if (anteriores.length) avisos.push({ tipo: 'ediciones', ids: anteriores.map(e => e.id), texto: `Hay ${anteriores.length === 1 ? 'otro Portafolio Norte registrado' : `otros ${anteriores.length} Portafolios Norte registrados`}: su resultado también cuenta para juzgar.` });
  const corregidos = ejecutadas(recs).filter(e => { const x = h.precios[e.ticker]?.find(q => q.d === e.fecha), y = x && (x.v || [x]).find(q => q.c === e.cur); return y && Math.abs(y.p - e.precio) > 1e-9; }); if (corregidos.length) avisos.push({ tipo: 'precioCorregido', of: corregidos.map(e => e.of), texto: `Se corrigió el precio de ${[...new Set(corregidos.map(e => e.ticker))].join(', ')} después de ejecutar: la ejecución conserva el que se conocía.` });
  if (!ini.costos.comisionPct) avisos.push({ tipo: 'costos', texto: 'Las carteras simuladas no pagan comisiones porque no las indicaste: salen favorecidas.' }); if (real.intereses) avisos.push({ tipo: 'intereses', texto: 'Tu cartera real incluye intereses de tu efectivo; las simuladas no los ganan.' }); if (real.inicial != null && Math.abs(real.inicial - ini.capital) > 1) avisos.push({ tipo: 'inicio', texto: `Tu punto de partida cambió: era $${ini.capital} y ahora tus registros dan $${real.inicial}.` });
  const comparacion = compara({ inicial: { real: real.inicial, norte: norte.inicial, mantener: mantener.inicial }, flujos: { real: real.flujos, norte: norte.flujos, mantener: mantener.flujos }, final: { real: real.valor, norte: norte.valor, mantener: mantener.valor }, dias: diffDays(ini.date, asOf), sesgos: avisos.filter(a => SESGO.includes(a.tipo)).map(a => a.tipo) });
  return { inicio: ini, asOf, flujos, real, norte, mantener, pendientes: recs.filter(r => r.estado === 'pendiente'), recomendaciones: recs, avisos, division: division || null, comparacion: division ? { comparable: false, por: P.diSalto(division) } : { ...comparacion, ...(comparacion.comparable ? { provisional: saltos.length > 0 } : {}) } };
}
const titulosDe = v => [...new Set(v.s.tx.filter(t => t.ticker && t.ticker !== CASH_USD && ['compra', 'posicion'].includes(t.kind)).map(t => t.ticker))];
// Lo que hace que las carteras no sean del todo equivalentes. Con alguno de estos, una diferencia pequeña no demuestra nada
const SESGO = ['saltos', 'dividendos', 'dividendoSinTitulos', 'impuestos', 'porAclarar', 'costos', 'intereses', 'inicio'];
// Compara solo si partieron de lo mismo y recibieron el mismo dinero. inicial y flujos: un número común o uno por cartera
export function compara({ inicial, flujos = 0, final, dias = null, tol = 1, sesgos = [] }) {
  const Q = ['real', 'norte', 'mantener'], de = (x, k) => (x !== null && typeof x === 'object' ? x[k] : x), igual = x => Q.every(k => de(x, k) != null && Math.abs(de(x, k) - de(x, 'real')) <= tol); if (Q.some(k => final[k] == null)) return { comparable: false, por: 'Falta el precio de algo en una de las carteras.' }; if (!igual(inicial)) return { comparable: false, por: 'No empezaron con el mismo capital.' }; if (!igual(flujos)) return { comparable: false, por: 'No recibieron los mismos aportes y retiros.' };
  const g = Object.fromEntries(Q.map(k => [k, r2(final[k] - de(inicial, k) - de(flujos, k))])), d = (a, b) => r2(g[a] - g[b]); return { comparable: true, ganancia: g, norteVsReal: d('norte', 'real'), norteVsMantener: d('norte', 'mantener'), realVsMantener: d('real', 'mantener'), orden: [...Q].sort((a, b) => g[b] - g[a]), pronto: dias != null && dias < DI.NOISE_DAYS, dias, sesgos };
}

// ---------- Evaluar después ----------
// Qué habría pasado con cada recomendación frente a no hacer nada, aceptada o no, y frente a lo que tú hiciste con esa misma inversión.
// Una venta acierta si lo vendido bajó. resultado en pesos, ya con comisión de entrada. No se calcula lo que no se pudo ejecutar
export function evalua(s, r, { asOf = todayStr(), h = P.historial(s), tol = 7, extra = [], dv = null } = {}) {
  P.exigeReal(h); const e = r.ejecucion, ini = actual(s, r.of); if (r.estado !== 'ejecutada' || !e || !ini) return { ok: false, por: ESTADO[r.estado] }; if (asOf <= e.fecha) return { ok: false, por: 'Todavía no pasa ni un día.' }; const x = P.precio(h, r.ticker, asOf, tol, e.cur), f = e.cur === 'USD' ? P.dolar(h, asOf, tol) : { p: 1 }; if (!x || !f || x.d <= e.fecha) return { ok: false, excluida: 'sinPrecio', por: 'Falta un precio posterior.' };
  const q = P.casos(h, r.ticker, { desde: e.fecha, hasta: x.d, cur: e.cur, inicio: e.precio }), malo = P.sinAclarar(q);
  const f0 = e.fx && e.cur === 'USD' ? e.fx : 1, signo = r.accion === 'venta' ? -1 : 1, D = (dv || dividendos(s, ini, asOf, extra)).lista.filter(d => d.ticker === r.ticker && d.fecha <= asOf), pago = (q, desde) => sum(D.filter(d => d.fecha > desde), d => q * d.porTitulo * (1 - d.retencionPct / 100) * (d.cur === 'USD' ? d.fx || f.p : 1)), div = pago(e.qty, e.fecha);
  const precio = e.qty * (x.p - e.precio) * f.p, dolar = e.qty * e.precio * (f.p - f0), base = e.qty * e.precio * f0, total = signo * (precio + dolar + div) - e.comision, dias = diffDays(e.fecha, asOf);
  // Lo que tú hiciste con esa inversión desde esta recomendación hasta la siguiente de la misma, medido igual: contra no haber operado. Así ninguna operación tuya se cuenta en dos recomendaciones
  const otra = ev(s, 'norte_recomendacion').find(q => q.of === r.of && q.ejecutable && q.ticker === r.ticker && q.at > r.at), tras = (t, q) => t.date > q.date || (t.date === q.date && t.ts > q.at), mias = C.liveTx(s).filter(t => ['compra', 'venta'].includes(t.kind) && t.ticker === r.ticker && ini.cuentas.includes(t.acc) && t.date <= x.d && tras(t, r) && !(otra && tras(t, otra))), dudosas = new Set(mias.length ? C.huecos(s, asOf).map(q => q.id) : []), pesos = t => (t.cur === 'USD' ? (t.fx || P.dolar(h, t.date, 7)?.p || NaN) : 1);
  const mio = sum(mias, t => { const u = t.cur === 'USD', k = pesos(t), sg = t.kind === 'venta' ? -1 : 1; return Number.isNaN(k) ? 0 : sg * (t.qty * x.p * f.p - (u ? t.usd : t.amt) * k + pago(t.qty, t.date)) - (u ? t.feeUSD || 0 : t.fee || 0) * k; }), tuyo = mias.some(t => dudosas.has(t.id) || Number.isNaN(pesos(t))) ? null : r2(mio), neto = sum(mias, t => (t.kind === 'venta' ? -t.qty : t.qty));
  const hizo = !mias.length ? 'nada' : Math.abs(neto) < 1e-8 ? 'entróYSalió' : Math.sign(neto) === signo ? 'loMismo' : 'loContrario', ciego = aCiegas(s, ini, [[r.ticker, [{ kind: 'compra', ticker: r.ticker, acc: V.CUENTA, qty: e.qty, date: e.fecha }]]], e.fecha, asOf, D).length > 0;
  // No se esconde: queda pendiente, dice por qué y cuánto sería si el movimiento fue real
  if (malo) return { ok: false, excluida: malo.estado === 'division' ? 'division' : 'saltoPorConfirmar', por: P.diSalto(malo), salto: malo, siReal: malo.estado === 'division' ? null : { resultado: r2(total), pct: total / base } };
  return { ok: true, ...(q.length ? { saltos: q } : {}), dias, pronto: dias < DI.NOISE_DAYS, precioFinal: x.p, precioFecha: x.d, precioConocido: x.k || x.d, fx: e.cur === 'USD' ? f.p : null, resultado: r2(total), pct: total / base, partes: { precio: r2(signo * precio), dolar: r2(signo * dolar), dividendos: r2(signo * div), comision: r2(-e.comision) }, mejorQueNada: total > 0, hizo, tuyo, contraTi: tuyo == null ? null : r2(total - tuyo), conDividendos: div > 0, faltanDividendos: ciego };
}
// ---------- Evaluaciones congeladas ----------
// A los 7, 30, 90 y 365 días se guarda el resultado en el diario. Lo guardado no cambia: si después se corrige un precio o un movimiento, se agrega otro registro con lo nuevo, lo de antes y qué cambió
const CAMBIA = ['precioFinal', 'fx', 'resultado', 'tuyo', 'real', 'norte', 'mantener'], distinto = (a, b) => CAMBIA.filter(k => (a[k] == null) !== (b[k] == null) || Math.abs((a[k] || 0) - (b[k] || 0)) > .05), suyas = (s, of, asOf) => ev(s, 'norte_evaluacion').filter(e => e.of === of && e.date <= asOf);
const cual = (l, k) => { const q = l.filter(e => e.plazo === k), o = q.find(e => !e.corrige) || q[0]; return o ? { original: o, vigente: q.filter(e => e.corrige).at(-1) || o } : null; };
export function congela(s, dev, { asOf = todayStr(), h = P.historial(s), extra = [] } = {}) {
  P.exigeReal(h); // con un salto sin aclarar no se congela nada: se hará cuando se aclare
  const out = [], pon = (of, z, fecha, datos) => { const ya = cual(suyas(s, of, '9999-12-31'), z.k)?.vigente, q = ya ? distinto(ya, datos) : []; if (ya && !q.length) return; out.push(guarda(s, dev, { type: 'norte_evaluacion', of, plazo: z.k, fecha, ...(ya ? { corrige: ya.id, cambio: q, antes: Object.fromEntries(q.map(k => [k, ya[k] ?? null])) } : {}), ...datos })); };
  for (const ini of ediciones(s)) {
    if (addDays(ini.date, PLAZOS[0].dias) >= asOf) continue; const dv = dividendos(s, ini, asOf, extra);
    for (const r of recomendaciones(s, { edicion: ini.id, asOf })) if (r.estado === 'ejecutada') for (const z of PLAZOS) { const fecha = addDays(r.ejecucion.fecha, z.dias); if (fecha >= asOf) break; const { ok, partes, saltos, ...x } = evalua(s, r, { asOf: fecha, h, tol: z.tol, dv }); if (ok) pon(r.id, z, fecha, { ambito: 'recomendacion', ...x }); }
    for (const z of PLAZOS) { const fecha = addDays(ini.date, z.dias); if (fecha >= asOf) break; const { comparacion: c, real, norte, mantener } = carteras(s, { edicion: ini.id, asOf: fecha, h, tol: z.tol, extra, riesgo: false }); if (c.comparable && !c.provisional) pon(ini.id, z, fecha, { ambito: 'cartera', ...c.ganancia, sesgos: c.sesgos, tiempo: { real: real.tiempo.pct, norte: norte.tiempo.pct, mantener: mantener.tiempo.pct } }); }
  } return out;
}
// Lo que conviene llamar al abrir la app y al guardar un precio: conserva los precios, ejecuta lo pendiente y congela las evaluaciones que ya tocan
export function actualiza(s, dev, o = {}) { P.exigeReal(o.h); P.anota(s); const h = P.historial(s), z = D.vista(s, o.h || h, { asOf: o.asOf });
  if (z.aplicadas.length) { const l = D.escribe(s, z, (v, H) => { procesa(v, dev, { ...o, h: H }); congela(v, dev, { ...o, h: H }); }, (s, x) => guarda(s, dev, x)); return { ejecuciones: l.filter(e => e.type === 'norte_ejecucion'), evaluaciones: l.filter(e => e.type === 'norte_evaluacion') }; }
  return { ejecuciones: procesa(s, dev, { h, ...o }), evaluaciones: congela(s, dev, { h, ...o }) }; }
const enPlazo = (s, of, desde, A, calcula) => { const l = suyas(s, of, A); return PLAZOS.map(z => { const fecha = addDays(desde, z.dias), x = { k: z.k, nombre: z.nombre, fecha }, g = cual(l, z.k); return g ? { ...x, ...g.vigente, ok: true, congelada: true, corregida: g.vigente !== g.original, original: g.original } : { ...x, congelada: false, ...(fecha > A ? { ok: false, por: 'Todavía no llega.' } : calcula(fecha, z)) }; }); };
// Por plazos, con el precio de ese día y no con el de hoy. congelada: ya está en el diario. corregida: hubo un cambio posterior; original conserva lo primero
export const plazos = (s, r, o = {}) => (!r.ejecucion || r.estado !== 'ejecutada' ? [] : enPlazo(s, r.id, r.ejecucion.fecha, o.asOf || todayStr(), (fecha, z) => evalua(s, r, { ...o, asOf: fecha, tol: z.tol })).map(z => { if (!z.congelada) return z; const e = r.ejecucion, m = P.sinAclarar(P.casos(o.h || (o = { ...o, h: P.historial(s) }).h, r.ticker, { desde: e.fecha, hasta: z.precioFecha || z.fecha, cur: e.cur, inicio: e.precio })); return m ? { k: z.k, nombre: z.nombre, fecha: z.fecha, congelada: true, corregida: z.corregida, original: z.original, ok: false, excluida: m.estado === 'division' ? 'division' : 'saltoPorConfirmar', por: P.diSalto(m), salto: m } : z; }));
// Las tres carteras a los mismos plazos desde que empezó
export const cortes = (s, o = {}) => { const ini = actual(s, o.edicion); return !ini ? [] : enPlazo(s, ini.id, ini.date, o.asOf || todayStr(), (fecha, z) => { const c = carteras(s, { ...o, edicion: ini.id, asOf: fecha, tol: z.tol, riesgo: false }).comparacion; return c.comparable ? { ok: true, ...c.ganancia, sesgos: c.sesgos, ...(c.provisional ? { provisional: true } : {}) } : { ok: false, por: c.por }; }).map(z => { const h = z.congelada && (o.h || P.historial(s)); if (!h || !Object.values(h.eventos || {}).flat().some(e => e.tipo === 'division' && e.d > ini.date && e.d <= z.fecha)) return z; const c = carteras(s, { ...o, h, edicion: ini.id, asOf: z.fecha, tol: PLAZOS.find(p => p.k === z.k).tol, riesgo: false }); return c.division ? { k: z.k, nombre: z.nombre, fecha: z.fecha, congelada: true, corregida: z.corregida, original: z.original, ok: false, excluida: 'division', por: c.comparacion.por } : z; }); };
export const EXCLUIDA = { saltoPorConfirmar: 'Un salto de precio sin confirmar', division: 'Una división de títulos confirmada', sinPrecio: 'Falta un precio posterior' };
// Resumen por lo que decidiste al principio. Con pocas recomendaciones maduras no se distingue suerte de habilidad, y se dice
export function balance(s, o = {}) {
  const A = o.asOf || todayStr(), ini = actual(s, o.edicion), h = o.h || P.historial(s), q = { ...o, h, dv: ini && dividendos(s, ini, A, o.extra) }, l = recomendaciones(s, { edicion: o.edicion, asOf: A }).map(r => ({ r, x: evalua(s, r, q), plazos: plazos(s, r, q) }));
  const junta = (l, de) => { const ok = l.map(de).filter(x => x?.ok), ti = ok.filter(x => x.contraTi != null); return { total: l.length, medidas: ok.length, excluidas: l.map(de).filter(x => x?.excluida).length, mejores: ok.filter(x => x.resultado > 0).length, resultado: ok.length ? r2(sum(ok, x => x.resultado)) : null, tuyo: ti.length ? r2(sum(ti, x => x.tuyo)) : null, contraTi: ti.length ? r2(sum(ti, x => x.contraTi)) : null, mejoresQueTu: ti.filter(x => x.contraTi > 0).length, peoresQueTu: ti.filter(x => x.contraTi < 0).length }; };
  const G = { todas: () => true, aceptadas: y => !y.r.tardia && y.r.decision === 'aceptada', rechazadas: y => !y.r.tardia && y.r.decision === 'rechazada', tardias: y => y.r.tardia && y.r.decision !== 'pospuesta', sinDecidir: y => !y.r.decision || y.r.decision === 'pospuesta' }, grupos = de => Object.fromEntries(Object.entries(G).map(([k, f]) => [k, junta(l.filter(f), de)])), maduras = l.filter(y => y.x.ok && !y.x.pronto).length, avisos = [];
  const cambiadas = l.filter(y => y.r.cambios.length), corregidas = l.reduce((t, y) => t + y.plazos.filter(z => z.corregida).length, 0), tardias = l.filter(G.tardias).length, ciegas = l.filter(y => y.x.faltanDividendos).length;
  if (cambiadas.length) avisos.push(`Cambiaste de decisión en ${cambiadas.length}: cuenta la primera.`); if (tardias) avisos.push(`En ${tardias} decidiste cuando ya se veía el resultado: van aparte.`); if (corregidas) avisos.push(`${corregidas === 1 ? 'Una evaluación cambió' : `${corregidas} evaluaciones cambiaron`} porque se corrigió un dato: la original se conserva.`); if (ciegas) avisos.push('No se conocen los dividendos de lo que nunca tuviste: esos resultados pueden estar incompletos.');
  // Lo ejecutado que no entró en las cifras, con su motivo. Callarlo haría ver mejor (o peor) a Norte
  const fuera = l.filter(y => y.x.excluida).map(({ r, x }) => ({ id: r.id, ticker: r.ticker, accion: r.accion, fecha: r.ejecucion.fecha, motivo: x.excluida, por: x.por, siReal: x.siReal || null, ...(x.salto?.corregido ? { corregido: x.salto.corregido } : {}) })), cuantas = k => fuera.filter(x => x.motivo === k).length, pend = fuera.filter(x => x.motivo === 'saltoPorConfirmar'), excluidas = { total: fuera.length, porMotivo: Object.fromEntries(Object.keys(EXCLUIDA).map(k => [k, cuantas(k)])), siReales: pend.length ? r2(sum(pend, x => x.siReal.resultado)) : null, lista: fuera }, revisar = l.filter(y => y.x.ok && y.x.saltos?.some(q => q.revisar));
  const son = (n, a, b) => `${n} ${n === 1 ? a : b}`; if (pend.length) avisos.push(`${son(pend.length, 'recomendación ejecutada quedó pendiente', 'recomendaciones ejecutadas quedaron pendientes')} por un salto de precio sin confirmar. Si fue un movimiento real, su resultado es ${excluidas.siReales < 0 ? '−' : ''}$${Math.abs(excluidas.siReales)} y no está sumado.`); const tuyos = pend.filter(x => x.corregido).length; if (tuyos) avisos.push(`En ${son(tuyos, 'pendiente', 'pendientes')} el salto aparece junto a un precio que corregiste tú. Revisa que no sea un error: mientras tanto, ese resultado no está en el total.`); if (cuantas('division')) avisos.push(`${son(cuantas('division'), 'quedó fuera', 'quedaron fuera')} por una división de títulos confirmada.`); if (cuantas('sinPrecio')) avisos.push(`${son(cuantas('sinPrecio'), 'quedó fuera', 'quedaron fuera')} porque falta un precio posterior.`); if (revisar.length) avisos.push(`${son(revisar.length, 'incluye un cambio', 'incluyen cambios')} de precio muy fuerte: cuenta como movimiento real. Revisa que no haya sido una división.`);
  return { ...grupos(y => y.x), fuera: excluidas, porRevisar: revisar.map(y => y.r.id), plazos: PLAZOS.map((z, i) => ({ k: z.k, nombre: z.nombre, ...grupos(y => y.plazos[i]) })), imposibles: l.filter(y => y.r.estado === 'imposible').length, vencidas: l.filter(y => y.r.estado === 'vencida').length, cambiadas: cambiadas.length, corregidas, maduras, suficientes: maduras >= 30, avisos, detalle: l };
}
// Todos los Portafolios Norte que se han empezado, no solo el último
export const historia = (s, o = {}) => ediciones(s).filter(e => e.date <= (o.asOf || todayStr())).map(e => ({ id: e.id, desde: e.date, motivo: e.motivo || null, comparacion: carteras(s, { ...o, edicion: e.id, riesgo: false }).comparacion, balance: balance(s, { ...o, edicion: e.id }) }));
// De qué necesita Norte un precio y desde cuándo no lo tiene, aunque nunca lo hayas comprado
export function precisa(s, { asOf = todayStr(), h = P.historial(s), dias = 7 } = {}) { P.exigeReal(h); const t = P.seguidas(s, asOf); for (const e of ediciones(s)) { if (e.date > asOf) continue; const H = fija(s, e, h), de = ops => V.titulos(arma(s, e, ops, { h: H, asOf, extra: [] })); for (const x of [...de(ejecutadas(recomendaciones(s, { edicion: e.id, asOf }))), ...de([])]) { t.add(x.ticker); if (x.cur === 'USD') t.add(P.DOLAR); } } return [...t].sort().map(k => ({ ticker: k, ultimo: (k === P.DOLAR ? P.dolar(h, asOf, 1e5) : P.precio(h, k, asOf, 1e5))?.d || null })).filter(x => !x.ultimo || diffDays(x.ultimo, asOf) >= dias); }
// ---------- Integridad ----------
export function integridad(s) {
  const d = DI.verify(s), fallas = [], J = (s.wealth?.journal || []).filter(e => e.type?.startsWith('norte_')), RE = new Map(J.filter(e => e.type === 'norte_recomendacion').map(e => [e.id, e])), I = new Set(J.filter(e => e.type === 'norte_inicio').map(e => e.id)), ya = new Set();
  for (const e of J) { const di = (tipo, texto) => fallas.push({ id: e.id, tipo, texto }); if (!DI.intact(e)) di('alterado', 'Este registro fue modificado: no se usa.'); if (Math.abs(diffDays(e.date, ymd(new Date(e.at)))) > 1) di('fecha', 'Su fecha no coincide con la hora en que se guardó.'); if (e.type === 'norte_recomendacion' && !I.has(e.of)) di('huerfano', 'Falta el inicio al que pertenece.');
    if (['norte_ejecucion', 'norte_decision'].includes(e.type)) { const r = RE.get(e.of); if (!r) di('huerfano', 'Falta su recomendación.'); else if (e.type === 'norte_ejecucion') { if (e.fecha <= r.date) di('anticipada', 'Se ejecutó con un precio que ya se conocía.'); if (e.estado === 'ejecutada' && e.conocido && (e.conocido <= r.date || diffDays(e.fecha, e.conocido) > P.TARDE)) di('anticipada', 'Se ejecutó con un precio que no se conoció a tiempo.'); if (e.estado === 'ejecutada' && !e.conocido) di('anticipada', 'No consta cuándo se conoció su precio.'); if ([e.conocido, e.fxConocido].some(k => k > e.date)) di('anticipada', 'Se ejecutó con un precio que todavía no se conocía al registrarla.'); if (ya.has(e.of)) di('repetida', 'Hay otra ejecución de la misma recomendación: cuenta la primera.'); ya.add(e.of); } } }
  const ids = new Map(J.map(e => [e.id, e])); for (const e of J) if (e.type === 'norte_evaluacion') { const di = (tipo, texto) => fallas.push({ id: e.id, tipo, texto }); if (!RE.has(e.of) && !I.has(e.of)) di('huerfano', 'Falta lo que evalúa.'); if (e.fecha >= e.date) di('anticipada', 'Se evaluó antes de tiempo.'); if (e.corrige && !ids.has(e.corrige)) di('huerfano', 'Falta la evaluación que corrige.'); }
  for (const e of J) if (e.type === 'norte_decision' && RE.has(e.of) && e.at < RE.get(e.of).at - 6e5) fallas.push({ id: e.id, tipo: 'fecha', texto: 'La decisión es anterior a la recomendación.' });
  // El sello de cada dispositivo recuerda su último registro
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) if (k.startsWith('sello:') && perdidos(s, k.slice(6), x?.v).length) fallas.push({ id: null, tipo: 'falta', texto: 'Falta un registro que un dispositivo ya había guardado.' });
  return { ok: d.ok && !fallas.some(f => f.tipo !== 'repetida'), fallas, cadena: d };
}
