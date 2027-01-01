// Divisiones de títulos (2 a 1, 3 a 2, o inversas: 1 a 10). No cambia nada de lo guardado: arma una VISTA en memoria con todo en los títulos del día que se pregunta, y los motores de siempre calculan sobre ella.
//
// Antes de la división: títulos × razón, precio ÷ razón. El dinero (lo que pagaste, cobraste y recibiste de dividendos) no cambia, así que el costo por título queda dividido solo.
// Solo se aplica lo que confirmaste (norte_evento, con su fuente) diciendo además cómo están tus títulos:
//   titulos: 'ajustar'   tus movimientos anteriores están en títulos viejos: se convierten
//   titulos: 'ya'        ya los escribiste en títulos nuevos: solo se convierten los precios
// Sin ese dato la división se trata como siempre: ese tramo no se calcula. Y si algo no cuadra queda pendiente, con su motivo. Nunca se aplica a medias.
// La fecha es el primer día en que el precio ya es el nuevo.
import * as C from '../core.js';
import * as P from './precios.js';
import { intact, hashOf } from '../diario.js';
const { addDays, diffDays, CASH_USD } = C, lejos = (a, b) => Math.abs(Math.log(a / b)), OPERA = ['operacion', 'alta'], CERCA = 35;
export const POR = { noCuadra: 'El precio no cambió como dice esa división.', yaEscritos: 'Algunos movimientos anteriores parecen ya escritos en títulos nuevos.', sinAjustar: 'Dijiste que tus movimientos ya estaban en títulos nuevos, pero algunos parecen seguir en los viejos.', aMano: 'Hay un movimiento de esos días que parece agregar o quitar a mano los títulos de la división: se contarían dos veces.' };
// Las que se pueden aplicar hasta ese día, de la más vieja a la más nueva
export const confirmadas = (s, asOf = C.todayStr()) => Object.entries(P.eventos(s)).flatMap(([ticker, l]) => l.filter(e => e.tipo === 'division' && ['ajustar', 'ya'].includes(e.titulos) && e.d <= asOf).map(e => ({ ticker, d: e.d, razon: e.razon, factor: P.factor(e.razon), titulos: e.titulos, fuente: e.fuente, id: e.id, at: e.at }))).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));

// ---------- Precios ----------
// Lo que se conocía antes de la división está en títulos viejos. Lo del recolector también: su contrato solo admite cierres sin ajustar. Lo que llegó después pudo venir ya ajustado: se compara con el precio seguro más cercano y, si no está claro, no se usa
function precios(h, e) {
  const f = e.factor, T = f > 1 ? f : 1 / f, filas = (h.precios[e.ticker] || []).flatMap(x => x.v || [x]), fuera = [], viejo = r => (OPERA.includes(r.s) ? e.titulos === 'ajustar' : r.rc || (r.k && r.k < e.d) ? true : null);
  const seguras = filas.filter(r => r.d < e.d && viejo(r) === true), nuevas = filas.filter(r => r.d >= e.d && !OPERA.includes(r.s));
  // La hoja de precios fecha hoy todos los precios, también los que no cambiaste: el mismo número de antes no es un precio nuevo
  const arrastrada = r => r.d >= e.d && !r.rc && !OPERA.includes(r.s) && diffDays(e.d, r.d) <= CERCA && T >= 1.25 && seguras.some(q => q.c === r.c && q.p === r.p && diffDays(q.d, e.d) <= CERCA), ref = r => { const m = [...seguras.filter(q => q.c === r.c).map(q => [q.d, q.p]), ...nuevas.filter(q => q.c === r.c && !arrastrada(q)).map(q => [q.d, q.p * f])].map(([d, p]) => [Math.abs(diffDays(d, r.d)), p]).sort((a, b) => a[0] - b[0])[0]; return m && m[0] <= 120 ? m[1] : null; };
  const pasa = r => {
    if (r.d >= e.d) { if (arrastrada(r)) { fuera.push({ ...r, ticker: e.ticker, por: 'arrastrado' }); return null; } return r; }
    let v = viejo(r); if (v === false) return r; if (v === null) { const q = ref(r), cabe = Math.abs(Math.log(f)) / 3; v = q == null ? null : lejos(r.p, q) <= cabe ? true : lejos(r.p, q / f) <= cabe ? false : null; if (v === null) { fuera.push({ ...r, ticker: e.ticker, por: 'noSeSabe' }); return null; } } return v ? { ...r, p: r.p / f, sinDividir: r.sinDividir ?? r.p } : r;
  };
  const l = (h.precios[e.ticker] || []).flatMap(x => { const v = (x.v || [x]).map(({ v: _, ...r }) => pasa(r)).filter(Boolean); return !v.length ? [] : [v.length > 1 ? { ...v[0], v } : v[0]]; });
  return { l, fuera, seguras: seguras.filter(r => !OPERA.includes(r.s)), nuevas: nuevas.filter(r => !arrastrada(r)) };
}
// Por qué no se puede aplicar, o null
function estorba(s, e, p) {
  const f = e.factor; for (const c of ['MXN', 'USD']) { const a = p.seguras.filter(r => r.c === c).at(-1), x = p.nuevas.find(r => r.c === c); if (a && x && diffDays(a.d, x.d) <= CERCA && Math.abs(Math.log(f)) > P.CABE && !P.cuadra(a.p / x.p, f)) return 'noCuadra'; } if (!s) return null;
  const suyas = C.liveTx(s).filter(t => t.ticker === e.ticker), por = t => (t.cur === 'USD' ? t.usd : t.amt) / t.qty, cabe = Math.abs(Math.log(f)) / 3;
  for (const t of suyas) { if (!['compra', 'venta'].includes(t.kind) || t.date >= e.d || !(t.qty > 0) || !(por(t) > 0)) continue; const c = t.cur === 'USD' ? 'USD' : 'MXN', q = p.seguras.filter(r => r.c === c && Math.abs(diffDays(r.d, t.date)) <= 10).sort((a, b) => Math.abs(diffDays(a.d, t.date)) - Math.abs(diffDays(b.d, t.date)))[0]; if (!q) continue; if (e.titulos === 'ajustar' ? lejos(por(t), q.p / f) <= cabe : lejos(por(t), q.p) <= cabe) return e.titulos === 'ajustar' ? 'yaEscritos' : 'sinAjustar'; }
  if (e.titulos === 'ajustar') for (const t of suyas) {
    if (!['compra', 'venta', 'posicion'].includes(t.kind) || !(t.qty > 0) || diffDays(e.d, t.date) < -5 || diffDays(e.d, t.date) > 60) continue; const tenia = C.heldAt(C.holdings(s, addDays(t.date < e.d ? t.date : e.d, -1)), e.ticker, t.acc)?.qty || 0, x = tenia * (f - 1) * (t.kind === 'venta' ? -1 : 1); if (!(x > 1e-8) || Math.abs(t.qty / x - 1) > .01) continue;
    const q = p.nuevas[0]?.p ?? (p.seguras.at(-1)?.p || 0) / f, pagado = (t.cur === 'USD' ? t.usd : t.amt) || 0; if (t.kind === 'posicion' || !(pagado / t.qty > q * .5)) return 'aMano';
  } return null;
}

// ---------- Tus movimientos y los registros de Norte ----------
const dia = e => (e.type === 'norte_ejecucion' ? e.fecha : e.type === 'norte_evaluacion' ? e.precioFecha || e.fecha : e.date);
// Un registro del diario en otros títulos. k: × títulos y ÷ precio. Lo congelado sigue congelado: esto es una copia
function registro(x, e, k, tickerDe) {
  const tk = x.ticker || tickerDe(x.of), suyo = tk === e.ticker, q = v => (v > 0 ? v * k : v), p = v => (v > 0 ? v / k : v);
  if (x.type === 'norte_inicio') return x.date < e.d && x.posiciones?.some(y => y.ticker === e.ticker) ? { ...x, posiciones: x.posiciones.map(y => (y.ticker === e.ticker ? { ...y, qty: q(y.qty), precio: p(y.precio) } : y)) } : x; if (!suyo) return x;
  if (x.type === 'norte_recomendacion') { const o = { ...x }; if (x.visto?.d < e.d) o.visto = { ...x.visto, p: p(x.visto.p) }; if (x.sabidos) o.sabidos = x.sabidos.map(y => (y.d < e.d ? { ...y, p: p(y.p) } : y)); if (x.date < e.d) { if (x.qty != null) o.qty = q(x.qty); o.precioMax = p(x.precioMax); o.precioMin = p(x.precioMin); } return o; }
  if (!(dia(x) < e.d)) return x; if (x.type === 'norte_ejecucion') return { ...x, ...(x.qty != null ? { qty: q(x.qty) } : {}), ...(x.precio != null ? { precio: p(x.precio) } : {}) }; if (x.type === 'norte_evaluacion' && x.precioFinal != null) return { ...x, precioFinal: p(x.precioFinal) }; return x;
}
const tickers = s => { const m = new Map((s.wealth?.journal || []).filter(x => x.type === 'norte_recomendacion').map(x => [x.id, x.ticker])); return id => m.get(id) || null; };
function estado(s, e) {
  const f = e.factor, de = tickers(s), cfg = { ...s.wealth?.cfg }; for (const [k, x] of Object.entries(cfg)) { const v = x?.v; if (!k.startsWith('cierre:') || !v?.pos || !Object.keys(v.pos).some(i => i.split('@')[0] === e.ticker)) continue; cfg[k] = { ...x, v: { ...v, pos: Object.fromEntries(Object.entries(v.pos).map(([i, y]) => [i, i.split('@')[0] === e.ticker && (y.d || v.date) < e.d ? { ...y, q: y.q * f, p: y.p / f } : y])) } }; }
  // La huella se calcula otra vez solo para la copia, y solo si la original estaba intacta: un registro alterado sigue sin contar
  return { ...s, tx: e.titulos !== 'ajustar' ? s.tx : s.tx.map(t => (t.ticker === e.ticker && t.date < e.d && ['compra', 'venta', 'posicion'].includes(t.kind) && t.qty > 0 ? { ...t, qty: +(t.qty * f).toFixed(8) } : t)), wealth: { ...s.wealth, cfg, journal: (s.wealth?.journal || []).map(x => { const y = registro(x, e, f, de); if (y === x || !intact(x)) return x; return { ...y, hash: hashOf(y) }; }) } };
}
// Los precios guardados dentro del estado también quedan en títulos nuevos, para que nadie mezcle unos con otros
function conPrecios(s, h, tks) {
  const cfg = {}, prices = { ...s.prices }, mes = /^(px[crdf]?|reg):(.+?)(?::\d{4}-\d\d(?:-\d\d)?)?(?::[^:]+)?$/; for (const [k, x] of Object.entries(s.wealth.cfg)) if (!tks.has(mes.exec(k)?.[2])) cfg[k] = x;
  for (const tk of tks) { const l = h.precios[tk] || []; for (const r of l) if (!OPERA.includes(r.s)) cfg[`px:${tk}:${r.d.slice(0, 7)}`] = { v: { p: r.p, c: r.c, d: r.d, s: 'cierre', k: r.k }, date: r.d, upd: 1 }; const a = s.prices?.[tk], u = l.findLast(r => !OPERA.includes(r.s) && (!a || r.d <= a.date)); if (a && u) prices[tk] = { ...a, price: u.p, cur: u.c, date: u.d }; else delete prices[tk]; }
  const o = { ...s, prices, log: [...(s.log || [])], stamps: { ...s.stamps }, wealth: { ...s.wealth, cfg } }; o[P.VISTA] = h; return o;
}

// { s, h, aplicadas, pendientes, fuera, avisos }. Sin divisiones que aplicar devuelve exactamente los mismos s y h
export function vista(s, h = P.historial(s), { asOf = C.todayStr() } = {}) {
  const todas = confirmadas(s, asOf), aplicadas = [], pendientes = [], fuera = [], avisos = []; let S = s, H = h; if (!todas.length || s[P.VISTA]) return { s, h, aplicadas, pendientes, fuera, avisos }; const mal = new Set();
  for (const e of todas) {
    // Si una anterior de la misma inversión quedó pendiente, las siguientes esperan: cada una parte de la anterior
    if (mal.has(e.ticker)) { pendientes.push({ ...e, por: 'espera', texto: 'Espera a que se aclare una división anterior.' }); continue; } const p = precios(H, e), por = estorba(S, e, p); if (por) { mal.add(e.ticker); pendientes.push({ ...e, por, texto: POR[por] }); continue; }
    const antes = C.heldAll(C.holdings(S, addDays(e.d, -1)), e.ticker)?.qty || 0; H = { ...H, precios: { ...H.precios, [e.ticker]: p.l }, eventos: { ...H.eventos, [e.ticker]: (H.eventos?.[e.ticker] || []).filter(x => !(x.tipo === 'division' && x.d === e.d)) } }; S = estado(S, e); aplicadas.push(e); fuera.push(...p.fuera);
    const q = antes * (e.titulos === 'ajustar' ? e.factor : 1); if (Math.abs(antes - Math.round(antes)) < 1e-8 && Math.abs(q - Math.round(q)) > 1e-6) avisos.push({ tipo: 'fraccion', ticker: e.ticker, d: e.d, titulos: q, texto: `La división de ${e.ticker} deja ${C.r2(q)} títulos. Si tu casa de bolsa te pagó la fracción, regístralo como venta.` });
    const nn = (s.wealth?.journal || []).filter(x => intact(x) && x.at < e.at && ((x.type === 'norte_ejecucion' && x.ticker === e.ticker && x.estado === 'ejecutada' && x.fecha >= e.d) || (x.type === 'norte_inicio' && x.date >= e.d && x.posiciones?.some(y => y.ticker === e.ticker)))); if (nn.length) avisos.push({ tipo: 'norteAntes', ticker: e.ticker, d: e.d, ids: nn.map(x => x.id), texto: `El Portafolio Norte registró operaciones de ${e.ticker} después de la división y antes de que la confirmaras: sus títulos pueden estar mal contados y esa comparación no es confiable.` });
  }
  for (const r of fuera) if (!avisos.some(a => a.tipo === r.por && a.ticker === r.ticker)) avisos.push({ tipo: r.por, ticker: r.ticker, texto: r.por === 'arrastrado' ? `Un precio de ${r.ticker} con fecha posterior a la división es el mismo de antes: no se usa.` : `No se sabe si algunos precios viejos de ${r.ticker} ya estaban ajustados: no se usan.` });
  return !aplicadas.length ? { s, h, aplicadas, pendientes, fuera: [], avisos: [] } : { s: conPrecios(S, H, new Set(aplicadas.map(e => e.ticker))), h: H, aplicadas, pendientes, fuera, avisos };
}
// Solo precios, para el laboratorio o una gráfica. divisiones: [{ ticker, d, razon }]
export function historial(h, divisiones, asOf = '9999-12-31') {
  let H = h; const pendientes = [], mal = new Set(); for (const x of [...divisiones].sort((a, b) => (a.d < b.d ? -1 : 1))) { const e = { titulos: 'ajustar', ...x, factor: P.factor(x.razon) }; if (e.d > asOf) continue; const p = e.factor && precios(H, e), por = !p ? 'noCuadra' : mal.has(e.ticker) ? 'espera' : estorba(null, e, p); if (por) { mal.add(e.ticker); pendientes.push({ ...x, por }); continue; } H = { ...H, precios: { ...H.precios, [e.ticker]: p.l }, eventos: { ...H.eventos, [e.ticker]: (H.eventos?.[e.ticker] || []).filter(y => !(y.tipo === 'division' && y.d === e.d)) } }; } return { h: H, pendientes };
}
// Dividendos por título: los de antes de la división se pagaron por título viejo
export const porTitulo = (l, aplicadas) => l.map(x => aplicadas.reduce((t, e) => (t.ticker === e.ticker && t.fecha < e.d ? { ...t, porTitulo: t.porTitulo / e.factor } : t), x));
// Ejecuta f sobre la vista y guarda en el estado original lo que f haya registrado, cada cosa en los títulos de su propio día
export function escribe(s, v, f, guarda) {
  const n = v.s.wealth.journal.length; f(v.s, v.h); const de = tickers(v.s), out = []; for (const x of v.s.wealth.journal.slice(n)) { const y = [...v.aplicadas].reverse().reduce((t, e) => registro(t, e, 1 / e.factor, de), x), { id, at, upd, dev, seq, prev, date, rules, hash, ...datos } = y; out.push(guarda(s, datos)); } return out;
}
