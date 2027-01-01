// Historial de precios y del dólar. Junta toda la evidencia que ya existe y conserva un cierre por mes de cada inversión. No consulta a nadie.
//
// Cada precio tiene hasta cuatro fechas, y ninguna se deduce de otra:
//   d     el día al que corresponde
//   pub   el día en que la fuente lo publicó, si lo dice
//   disp  el día en que se pudo obtener, si se sabe
//   k     el día en que Norte lo conoció. Corregir hoy un precio de marzo no significa que en marzo ya se supiera
// Siempre d <= pub <= disp <= k. Un historial con simulacion: true supone que cada precio se supo a tiempo: sirve para experimentos (laboratorio.js) y Portafolio Norte lo rechaza.
//
// Dónde se guarda (wealth.cfg, cada clave se sincroniza sola; una versión anterior la conserva sin tocarla):
//   px:CLAVE:AAAA-MM      el precio más cercano al fin de ese mes     { p precio, c moneda, d día, s origen, k conocido, was? lo que decía antes }
//   px:$:AAAA-MM          lo mismo para el dólar, en pesos
//   pxr:CLAVE             los últimos 12 días con precio               { l: [[día, precio, moneda, origen, conocido, publicado?, disponible?]] }
//   pxd:CLAVE:AAAA-MM     todos los días de lo que Norte recomendó, lo tengas o no: sin eso no se puede saber si acertó
//   reg:CLAVE:AAAA-MM:DISPOSITIVO   el registro permanente (registro.js): cada precio recibido, con su hora y su huella. Solo crece. Sin él, un precio se puede ver pero Portafolio Norte no ejecuta con él
//   pxf:CLAVE             el último precio que llegó con fecha futura   { d, p }. Cuando llegue ese día no se dará por bueno
//   pxc:CLAVE:AAAA-MM-DD  la corrección de un día. Va aparte: nunca ocupa el lugar del cierre ni borra lo que decía antes
// Lo que nadie anotó no se inventa: sin un precio de esos días, la respuesta es null y se dice qué falta.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { RECIENTES } from '../campos.js';
import { intact } from '../diario.js';
import * as G from './registro.js';
import { origenDe, puede } from './origenes.js';
const { r2, todayStr, monthOf, monthEnd, diffDays } = C, DIA = /^\d{4}-\d\d-\d\d$/;
export const DOLAR = '$';
export const ORIGEN = { manual: 'Lo corregiste tú', cierre: 'Precio guardado', actual: 'Tu último precio', recolector: 'Cierre recibido de la fuente', foto: 'Cierre semanal', alta: 'Valor al registrarla', operacion: 'Precio de tu operación' };
const RANGO = { congelado: 7, manual: 6, recolector: 5.5, cierre: 5, actual: 4, foto: 3, alta: 2, operacion: 1 };
const esEfectivo = (s, tk) => tk === C.CASH_USD || s.assets[tk]?.cls === 'efectivo';

// ---------- Guardar ----------
export const SEGUIR = 380; // días que se conserva el detalle diario desde que vence una recomendación: alcanza para evaluarla a un año
// Lo que Norte recomendó hace poco. Si es en dólares, también el dólar
export function seguidas(s, asOf = todayStr()) { const o = new Set(); for (const e of s.wealth?.journal || []) if (e.type === 'norte_recomendacion' && e.ticker && e.date <= asOf && diffDays(e.vigencia || e.date, asOf) <= SEGUIR) { o.add(e.ticker); if (e.cur === 'USD') o.add(DOLAR); } return o; }
const adelantado = (s, k, d, p) => { const f = R.cfg(s, 'pxf:' + k); return f?.d === d && f.p === p; };
// Anota los precios vigentes: lo que tienes, lo que vendiste y lo que solo se recomendó. No se llama sola: la futura interfaz la llamará al guardar un precio. Devuelve lo que cambió.
// Un mes ya cerrado no cambia en silencio: si llega un precio más cercano al fin de ese mes, el anterior queda en was.
// dev: qué dispositivo lo recibió
export function anota(s, asOf = todayStr(), dev = null) {
  // Un precio escrito antes de su propia fecha no es evidencia, aunque ese día ya haya llegado
  const aTiempoDe = (d, hora) => d >= todayStr() || !(hora > 1e12) || C.ymd(new Date(hora)) >= d;
  const out = [], sigue = seguidas(s, asOf), uno = (k, o) => { if (o?.d > todayStr() && o.p > 0) { R.setCfg(s, 'pxf:' + k, { d: o.d, p: o.p }, o.d); return; } if (o && o.d <= asOf && !adelantado(s, k, o.d, o.p) && guarda(s, k, { ...o, q: dev }, asOf, sigue)) out.push(k); };
  for (const [tk, x] of Object.entries(s.prices || {})) if (x && !esEfectivo(s, tk) && aTiempoDe(x.date, s.stamps?.['prices/' + tk])) uno(tk, { p: x.price, c: x.cur || 'USD', d: x.date, s: 'cierre' });
  const f = s.fx?.USD; if (f && aTiempoDe(f.date, s.stamps?.['fx/USD'])) uno(DOLAR, { p: f.rate, c: 'MXN', d: f.date, s: 'cierre' }); return out;
}
// La app NO usa esto: registraría con la hora de hoy también los precios que ya estaban. En cada guardado usa anotaEscritos (precios-escritos.js), que solo registra lo que cambió. Queda para pruebas y experimentos
export function alGuardar(s, dev = null) { try { return anota(s, todayStr(), dev); } catch (e) { return []; } }
// Un solo precio que llega de otra parte, sin tocar los de la app
// publicado y disponible: los días que dijo la fuente. Cuándo lo conoció Norte no se recibe: es hoy
export function observa(s, k, { date, price, cur = k === DOLAR ? 'MXN' : 'USD', publicado = null, disponible = null }) { const T = todayStr(), f = [date, publicado, disponible, T].filter(x => x != null); if (f.some((x, i) => !DIA.test(x) || (i && x < f[i - 1]))) return false; return guarda(s, k, { p: price, c: cur, d: date, s: 'cierre', ...(publicado ? { pub: publicado } : {}), ...(disponible ? { disp: disponible } : {}) }, T, seguidas(s, T)); }
const fila = o => [o.d, o.p, o.c, o.s, o.k, ...(o.pub || o.disp ? [o.pub || null, o.disp || null] : [])], limpio = ({ p, c, d, s, k, pub, disp }) => ({ p, c, d, s, ...(k ? { k } : {}), ...(pub ? { pub } : {}), ...(disp ? { disp } : {}) }), igual = (a, b) => !!a && a.p === b.p && a.c === b.c;
function guarda(s, k, o, asOf, sigue) {
  if (!(o.p > 0) || !Number.isFinite(o.p) || !DIA.test(o.d || '') || !o.c) return false; o = { ...o, k: todayStr() };
  // Ese día ya tenía otro precio y ya pasó: es una corrección, no un dato nuevo
  const ya = guardado(s, k, o.d); if (ya && !igual(ya, o) && o.k > o.d) { const c = R.cfg(s, claveC(k, o.d)); if (c && (c.s === 'manual' || igual(c, o))) return false; return corregir(s, k, o, ya, 'Se guardó otro precio para ese día'); }
  const g = G.agrega(s, k, o);
  const m = guardaMes(s, k, o, asOf), r = guardaReciente(s, k, o), d = sigue.has(k) && guardaDiario(s, k, o); return !!(g || m || r || d);
}
const claveC = (k, d) => `pxc:${k}:${d}`, deFila = r => r && { d: r[0], p: r[1], c: r[2], s: r[3], k: r[4], pub: r[5], disp: r[6] };
function guardado(s, k, d) { const m = R.cfg(s, `px:${k}:${monthOf(d)}`), en = q => deFila(R.cfg(s, q)?.l?.find(r => r[0] === d)); return en(`pxd:${k}:${monthOf(d)}`) || en('pxr:' + k) || (m?.d === d ? m : null) || m?.was?.find(w => w.d === d) || null; }
function corregir(s, k, o, ya, por) { G.agrega(s, k, { ...o, co: por, ...(o.s === 'manual' ? { m: 1 } : {}) }); const key = claveC(k, o.d), c = R.cfg(s, key), was = [...(c ? [...(c.was || []), limpio(c)] : ya ? [limpio(ya)] : [])]; R.setCfg(s, key, { ...limpio(o), m: C.now(), por, ...(was.length ? { was } : {}) }, o.d); return true; }
function guardaMes(s, k, o, asOf) {
  const key = `px:${k}:${monthOf(o.d)}`, ya = R.cfg(s, key); if (ya && (ya.d > o.d || (ya.d === o.d && igual(ya, o)))) return false;
  const cerrado = ya && monthOf(o.d) < monthOf(asOf); R.setCfg(s, key, { ...limpio(o), ...(cerrado || ya?.was ? { was: [...(ya.was || []), ...(cerrado ? [limpio(ya)] : [])] } : {}) }, o.d); return true;
}
const mete = (l, o) => { const ya = l.find(x => x[0] === o.d); return ya && ya[1] === o.p && ya[2] === o.c ? null : [...l.filter(x => x[0] !== o.d), fila(o)].sort((a, b) => (a[0] < b[0] ? -1 : 1)); };
function guardaReciente(s, k, o) { const key = 'pxr:' + k, n = mete(R.cfg(s, key)?.l || [], o)?.slice(-RECIENTES); if (!n?.some(r => r[0] === o.d)) return false; R.setCfg(s, key, { l: n }, o.d); return true; }
function guardaDiario(s, k, o) { const key = `pxd:${k}:${monthOf(o.d)}`, n = mete(R.cfg(s, key)?.l || [], o); if (!n) return false; R.setCfg(s, key, { l: n }, o.d); return true; }
// Corregir un precio anterior a mano. Cambia solo ese día: el cierre del mes y los demás precios siguen igual. Lo que decía antes se conserva
export function corrige(s, k, { date, price, cur = k === DOLAR ? 'MXN' : 'USD', motivo = '' }) {
  const errs = []; if (!(price > 0) || !Number.isFinite(price)) errs.push('Escribe un precio mayor a cero.'); if (!DIA.test(date || '') || C.ymd(C.parseD(date)) !== date || date > todayStr()) errs.push('Escribe una fecha que ya haya pasado.'); if (!motivo.trim()) errs.push('Escribe de dónde salió ese precio.'); if (errs.length) return { errs };
  const ya = R.cfg(s, claveC(k, date)) || guardado(s, k, date); corregir(s, k, { p: price, c: cur, d: date, s: 'manual', k: todayStr() }, ya, motivo.trim()); return { errs, antes: ya ? limpio(ya) : null };
}

// ---------- Leer ----------
// Un historial: { precios: { CLAVE: [{ d, p, c, s, k, v? }] }, dolar: [{ d, p, s, k }] }, del más viejo al más nuevo, un renglón por día (gana la mejor fuente)
// eventos: { CLAVE: [{ d, tipo: 'mercado' | 'division', razon, fuente }] }, lo que confirmaste sobre un salto de precio. dudoso: no consta cuándo se conoció
// v: todas las versiones de ese día, si hubo más de una. conocido: solo lo que ya se sabía ese día
// También se puede armar a mano, con datos de un proveedor o inventados: ver tabla()
const mejor = (a, b) => RANGO[b.s] - RANGO[a.s] || (a.k < b.k ? 1 : a.k > b.k ? -1 : (b.rec || 0) - (a.rec || 0));
// Una copia armada por divisiones.js ya trae su historial, en títulos nuevos
export const VISTA = Symbol('vista');
export function historial(s, { operaciones = true, conocido = null } = {}) {
  if (s[VISTA]) { if (conocido || !operaciones) throw new Error('Pide ese historial al estado original, no a la vista con divisiones.'); return s[VISTA]; }
  // Un precio no se puede conocer antes de su propia fecha: lo anotado por adelantado no es evidencia
  const m = {}, reg = new Set(), pon = (k, d, p, c, o, kn, pub, disp, rec = null) => { if (!(p > 0) || !Number.isFinite(p) || !DIA.test(d || '') || !c) return; if (!rec && reg.has([k, d, p, c].join('|'))) return; const dudoso = !rec; kn ||= d; if (kn < d || (conocido && kn > conocido)) return; const l = (m[k] ||= new Map()); if (!l.has(d)) l.set(d, []); const ya = l.get(d), igual = x => !!x && x.p === p && x.c === c && RANGO[x.s] >= RANGO[o] && x.k <= kn; if (!(rec ? igual(ya.at(-1)) : ya.some(igual))) ya.push({ d, p, c, s: o, k: kn, ...(pub ? { pub } : {}), ...(disp ? { disp } : {}), ...(rec?.r ? { rec: rec.r } : {}), ...(rec?.cl ? { cl: rec.cl } : {}), ...(dudoso ? { dudoso } : {}) }); };
  // Del registro llegan en orden: volver a un precio anterior (150, 110, 150) es otra corrección, no un repetido
  // Primero el registro: es lo único que demuestra cuándo llegó cada precio. De lo demás se sabe el precio, no su recepción
  const R0 = G.filas(s).filter(r => r.duda !== 'alterada').sort((a, b) => !!a.duda - !!b.duda); for (const r of R0) { const o = r.m ? 'manual' : 'cierre'; if (r.duda) { pon(r.clave, r.d, r.p, r.c, o, r.k, r.pub, r.disp); continue; } pon(r.clave, r.d, r.p, r.c, o, r.k, r.pub, r.disp, r); reg.add([r.clave, r.d, r.p, r.c].join('|')); }
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) {
    const v = x?.v; if (!v) continue;
    if (k.startsWith('px:')) for (const r of [v, ...[...(v.was || [])].reverse()]) pon(k.slice(3, -8), r.d, r.p, r.c, 'cierre', r.k, r.pub, r.disp);
    else if (k.startsWith('pxc:')) for (const r of [v, ...[...(v.was || [])].reverse()]) pon(k.slice(4, -11), r.d, r.p, r.c, r.s === 'manual' ? 'manual' : 'cierre', r.k, r.pub, r.disp);
    else if (k.startsWith('pxr:') || k.startsWith('pxd:')) for (const r of v.l || []) pon(k.startsWith('pxr:') ? k.slice(4) : k.slice(4, -8), r[0], r[1], r[2], 'cierre', r[4], r[5], r[6]);
    else if (k.startsWith('cierre:') && v.pos) {
      if (v.usd > 0) pon(DOLAR, v.ud || v.date, v.usd, 'MXN', 'foto', v.date);
      // La foto no dice en qué moneda está el precio: se sabe al comparar con el valor en pesos. Si no cuadra con ninguna, no se usa
      for (const [q, y] of Object.entries(v.pos)) { const tk = q.split('@')[0]; if (!(y.q > 0 && y.p > 0) || tk === C.CASH_USD) continue; const u = y.v / y.q / y.p, c = Math.abs(u - 1) < .01 ? 'MXN' : v.usd > 0 && Math.abs(u / v.usd - 1) < .01 ? 'USD' : null; pon(tk, y.d, y.p, c, 'foto', v.date); }
    }
  }
  // El precio de la app no dice cuándo se escribió: lo dice la hora del último cambio de esa clave. Sin ella, se sabe desde hoy
  const actual = (k, d, p, c, hora) => { if (!adelantado(s, k, d, p) && !(m[k]?.get(d) || []).some(x => x.p === p && x.c === c)) pon(k, d, p, c, 'actual', hora > 1e12 ? C.ymd(new Date(hora)) : todayStr()); };
  for (const [tk, x] of Object.entries(s.prices || {})) actual(tk, x?.date, x?.price, x?.cur || 'USD', s.stamps?.['prices/' + tk]); if (s.fx?.USD) actual(DOLAR, s.fx.USD.date, s.fx.USD.rate, 'MXN', s.stamps?.['fx/USD']);
  if (operaciones) for (const t of C.liveTx(s)) {
    const at = t.upd || t.ts, kn = at > 1e12 ? C.ymd(new Date(at)) : null; // cuándo se registró o se cambió
    if (t.kind === 'cambio' || (t.kind === 'transfer' && t.usd > 0)) pon(DOLAR, t.date, t.amt / t.usd, 'MXN', 'operacion', kn); else if (t.cur === 'USD' && t.fx > 0) pon(DOLAR, t.date, t.fx, 'MXN', 'operacion', kn);
    if (!t.ticker || esEfectivo(s, t.ticker) || !(t.qty > 0)) continue; const u = t.cur === 'USD';
    if (['compra', 'venta'].includes(t.kind)) pon(t.ticker, t.date, (u ? t.usd : t.amt) / t.qty, u ? 'USD' : 'MXN', 'operacion', kn); else if (t.kind === 'posicion') pon(t.ticker, t.date, (u ? t.valIniUSD : t.valIni) / t.qty, u ? 'USD' : 'MXN', 'alta', kn);
  }
  const precios = {}; let dolar = []; for (const [k, l] of Object.entries(m)) { const o = [...l.values()].map(v => { v.sort(mejor); return v.length > 1 ? { ...v[0], v } : v[0]; }).sort((a, b) => (a.d < b.d ? -1 : 1)); if (k === DOLAR) dolar = o; else precios[k] = o; } return { precios, dolar, eventos: eventos(s) };
}
// Lo que sirve para ejecutar una orden: un precio conocido a más tardar unos días después de su fecha y DESPUÉS de dar la orden.
// Un precio escrito semanas más tarde puede ser cierto, pero ya se sabía cómo terminó la historia
export const TARDE = 7;
// Si hubo varias versiones, vale la PRIMERA conocida: es la que habría visto quien miró ese día. Con la última, dos aparatos que abren en días distintos ejecutarían a precios distintos. Para valuar sí manda la última
const primero = (a, b) => !!b.rc - !!a.rc || (a.k < b.k ? -1 : a.k > b.k ? 1 : (a.rec || 0) - (b.rec || 0));
export const aTiempo = (x, { despues = null, cur = null, sin = [] } = {}) => (x.v || [x]).filter(r => (!cur || r.c === cur) && (!r.k || ((!despues || r.k > despues) && diffDays(r.d, r.k) <= TARDE)) && !sin.some(y => y.d === r.d && y.p === r.p)).sort(primero)[0] || null;
// El estado de la app como estaba ese día: sin movimientos posteriores y con los precios de entonces. Una copia; no cambia el original
export function enFecha(s, d, h = historial(s)) {
  const prices = {}, f = dolar(h, d, 7); for (const [k, x] of Object.entries(s.prices || {})) if (esEfectivo(s, k)) prices[k] = x; for (const k of Object.keys(h.precios)) { const x = precio(h, k, d, 7); if (x) prices[k] = { price: x.p, cur: x.c, date: x.d }; }
  const fx = { ...s.fx }; if (f) fx.USD = { rate: f.p, date: f.d }; else delete fx.USD; return { ...s, tx: s.tx.filter(t => t.date <= d), prices, fx };
}
// Historial armado a mano. No dice cuándo se conoció cada precio, así que solo sirve para cálculos y experimentos, no para Portafolio Norte: tabla({ AAA: { cur: 'USD', px: { '2026-01-02': 10 } } }, { '2026-01-02': 18 })
export function tabla(px, dolar = {}, origen = 'cierre') {
  const fila = (o, c) => Object.keys(o).filter(d => DIA.test(d) && o[d] > 0 && Number.isFinite(o[d])).sort().map(d => ({ d, p: o[d], c, s: origen }));
  return { precios: Object.fromEntries(Object.entries(px).map(([k, x]) => [k, fila(x.px, x.cur || 'MXN')])), dolar: fila(dolar, 'MXN'), simulacion: true };
}
// Último dato con fecha <= d y de no más de tol días. null: no hay
const ultimo = (l, d, tol) => { if (!l?.length || l[0].d > d) return null; let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m].d <= d) a = m; else b = m - 1; } const x = l[a], edad = diffDays(x.d, d); return edad <= tol ? { ...x, edad } : null; };
// cur: solo en esa moneda. Una operación tuya en pesos no tapa el precio en dólares de la misma inversión
export const precio = (h, tk, d, tol = 7, cur = null) => { const x = ultimo(h.precios[tk], d, tol); if (!cur || !x || x.c === cur) return x; for (let i = h.precios[tk].length - 1; i >= 0; i--) { const y = h.precios[tk][i]; if (y.d > d) continue; const edad = diffDays(y.d, d); if (edad > tol) return null; const z = (y.v || [y]).find(r => r.c === cur); if (z) return { ...z, edad }; } return null; };
// Un historial con lo que ya se conocía el día d: sin precios posteriores y sin correcciones que llegaron después
// En una simulación no se sabe cuándo lo habrías conocido: se supone el día en que estuvo disponible o, si no consta, el de su publicación o el suyo
const filtra = (h, f) => ({ ...h, precios: Object.fromEntries(Object.entries(h.precios).map(([k, l]) => [k, f(l)])), dolar: f(h.dolar) });
export const comoSeSabia = (h, d) => { const cuando = h.simulacion ? r => r.disp || r.pub || r.d : r => r.k; return filtra(h, l => l.flatMap(x => { const y = x.d <= d && (x.v || [x]).find(r => !(cuando(r) > d)); return y ? [y] : []; })); };
// Lo único que puede usar Portafolio Norte para ejecutar: precios con fecha de conocimiento comprobada, conocidos hasta ese día y con sus fechas en orden
export const SIMULADO = 'Ese historial es una simulación: supone cuándo se conoció cada precio. Portafolio Norte solo usa lo que de verdad se sabía; para experimentar está el laboratorio.';
export const exigeReal = h => { if (h?.simulacion) throw new Error(SIMULADO); return h; };
const sin = ({ v, ...r }) => r, probado = (r, d, h) => { if (!puede(origenDe(r, h), 'ejecutar') || r.dudoso || !r.k || r.k > d) return false; const f = [r.d, r.pub, r.disp, r.k].filter(Boolean); return f.every((x, i) => DIA.test(x) && (!i || x >= f[i - 1])); };
export const oficial = (h, d) => filtra(exigeReal(h), l => l.flatMap(x => { if (x.d > d) return []; const v = (x.v || [x]).filter(r => probado(r, d, h)); return !v.length ? [] : [{ ...sin(v[0]), ...(v.length > 1 ? { v } : {}) }]; }));
// Une el historial de la app con el oficial del recolector (base/historiales.js). Los dos tienen que ser reales: uno de laboratorio se rechaza
// alDia: hasta cuándo se ha leído la cadena de cada inversión. Norte espera a tenerla completa antes de ejecutar o dar por vencida una orden: así dos aparatos llegan a lo mismo
export function une(h, otro) {
  exigeReal(h); exigeReal(otro); const junta = (a = [], b = []) => { const m = new Map(); for (const x of [...a, ...b]) { if (!m.has(x.d)) m.set(x.d, []); m.get(x.d).push(...(x.v || [x])); } return [...m.values()].map(v => { v.sort(mejor); return v.length > 1 ? { ...sin(v[0]), v } : v[0]; }).sort((x, y) => (x.d < y.d ? -1 : 1)); };
  const precios = {}; for (const k of new Set([...Object.keys(h.precios), ...Object.keys(otro.precios)])) precios[k] = junta(h.precios[k], otro.precios[k]); return { ...h, precios, dolar: junta(h.dolar, otro.dolar), eventos: { ...otro.eventos, ...h.eventos }, alDia: { ...h.alDia, ...otro.alDia } };
}
export const dolar = (h, d, tol = 7) => ultimo(h.dolar, d, tol);
// Primer dato con fecha > d y <= hasta: sirve para ejecutar una orden sin usar precios que ya se conocían
export const siguiente = (h, tk, d, hasta = '9999-12-31') => { const l = tk === DOLAR ? h.dolar : h.precios[tk]; const x = l?.find(x => x.d > d); return x && x.d <= hasta ? x : null; };
// Un historial donde todavía no existe nada posterior a d
export const hasta = (h, d) => ({ ...h, precios: Object.fromEntries(Object.entries(h.precios).map(([k, l]) => [k, l.filter(x => x.d <= d)])), dolar: h.dolar.filter(x => x.d <= d) });

// Qué tan completo está: meses con cierre y meses sin ninguno, desde que tuviste cada inversión
export function cobertura(s, asOf = todayStr(), h = historial(s), tol = 31) {
  const out = [], tx = C.liveTx(s).filter(t => t.date <= asOf && t.ticker && !esEfectivo(s, t.ticker) && ['compra', 'posicion'].includes(t.kind)), ini = {}; for (const t of tx) if (!ini[t.ticker] || t.date < ini[t.ticker]) ini[t.ticker] = t.date;
  for (const [tk, d0] of Object.entries(ini)) { const faltan = [], hay = []; for (let ym = monthOf(d0); ym < monthOf(asOf); ym = C.nextMonth(ym)) { const d = monthEnd(ym); if (!((C.heldAll(C.holdings(s, d), tk)?.qty || 0) > 0)) continue; (precio(h, tk, d, tol) && precio(h, tk, d, tol).d >= C.monthStart(ym) ? hay : faltan).push(ym); } out.push({ ticker: tk, desde: d0, hay, faltan }); }
  return out;
}

// ---------- Saltos de precio ----------
// Un cambio grande entre dos precios seguidos puede ser una división (2 a 1, 3 a 2, o inversa: 1 a 10), un movimiento de verdad o las dos cosas el mismo día: 2 a 1 con una subida de 4 % deja 100 en 52. El precio solo no lo dice. No se adivina.
//   porConfirmar  pudo ser una división y nadie lo ha aclarado: lo que dependa de ese tramo queda pendiente, a la vista y contado
//   mercado       confirmaste que fue un movimiento real: cuenta completo, gane o pierda. Con revisar: nadie lo confirmó, pero es lo más probable; cuenta y se señala
//   division      confirmaste que fue una división. movimiento: lo que de verdad cambió, ya sin la división. Si además dijiste cómo están tus títulos, divisiones.js ajusta todo antes y ese tramo ya no aparece aquí; si no, no se suma
// Se trata igual una subida que una caída: dejar pendientes solo las caídas haría ver mejor a Norte.
export const FUERTE = 1.35; // de 100 a 74, o al revés. De aquí en adelante cabe una división 3 a 2 o mayor con hasta 10 % de movimiento propio, así que no se exige una forma exacta
export const VISIBLE = 1.2; // de 100 a 83, o de 100 a 120. Aquí cabe una 3 a 2, 4 a 3 o 5 a 4 con un movimiento propio mayor, pero casi siempre es el mercado: cuenta y se señala
export const SEGUIDOS = 35; // hasta un cierre mensual y el siguiente. Con más días de por medio un cambio así es común: cuenta como movimiento y se señala
// Las divisiones pequeñas (4 a 3, 5 a 4) se parecen a un movimiento normal: solo se preguntan si la forma es casi exacta (±2 %) y pasó en una semana. De 6 a 5 para abajo el precio no da ninguna pista: hace falta el aviso de la emisora
const PEQUENAS = [[4 / 3, 4, 3], [1.25, 5, 4]], CORTO = 7, RAZONES = [...PEQUENAS, [1.5, 3, 2], [2.5, 5, 2], ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 100].map(n => [n, n, 1])], lejos = (a, b) => Math.abs(Math.log(a / b));
const razonDe = k => { const r = Math.max(k, 1 / k), [, a, b] = RAZONES.reduce((m, x) => (lejos(r, x[0]) < lejos(r, m[0]) ? x : m)); return k > 1 ? `${a} a ${b}` : `${b} a ${a}`; };
// Una división confirmada cuadra con el cambio si lo explica al menos en parte, o si lo que sobra cabe en un movimiento de un día (hasta 25 %).
export const CABE = .23, cuadra = (k, f) => lejos(k, f) < Math.abs(Math.log(k)) || lejos(k, f) <= CABE;
// Lo que confirmaste, tomado del diario: solo registros con su huella intacta. Vale el último; los anteriores se conservan
export function eventos(s) { const o = {}; for (const e of (s.wealth?.journal || []).filter(e => e.type === 'norte_evento' && intact(e)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) (o[e.ticker] ||= new Map()).set(e.fecha, { d: e.fecha, tipo: e.tipo, razon: e.razon || null, fuente: e.fuente, id: e.id, at: e.at, ...(e.titulos ? { titulos: e.titulos } : {}) }); return Object.fromEntries(Object.entries(o).map(([k, m]) => [k, [...m.values()].sort((a, b) => (a.d < b.d ? -1 : 1))])); }
// Saltos de una inversión entre dos fechas, ya clasificados. inicio: el precio congelado con que empieza, si lo hay; así se nota también una serie que se reescribió ajustada
// corregido: uno de los dos precios lo cambiaste tú a mano después; el salto puede ser un error de captura
const tuya = (x, c) => { const v = x.v?.filter(r => r.c === c && r.s !== 'operacion') || [], antes = v[0]?.s === 'manual' && v.find(r => r.p !== v[0].p); return antes ? { fecha: x.d, antes: antes.p, ahora: v[0].p } : null; };
export function casos(h, tk, { desde = null, hasta = '9999-12-31', cur = null, inicio = null, dias = SEGUIDOS } = {}) {
  const ev = h.eventos?.[tk] || [], out = []; for (const c of cur ? [cur] : ['MXN', 'USD']) {
    const l = (h.precios[tk] || []).flatMap(x => { const r = x.d <= hasta && (!desde || (inicio ? x.d > desde : x.d >= desde)) && (x.v || [x]).find(r => r.c === c && r.s !== 'operacion'); return r ? [{ ...r, mano: tuya(x, c) }] : []; }); if (inicio && desde) l.unshift({ d: desde, p: inicio, c });
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], x = l[i], k = a.p / x.p, r = Math.max(k, 1 / k), n = diffDays(a.d, x.d), fuerte = r >= FUERTE - 1e-9, chica = PEQUENAS.some(q => Math.abs(r / q[0] - 1) < .02), en = ev.filter(e => e.d > a.d && e.d <= x.d), div = en.filter(e => e.tipo === 'division'), f = div.reduce((t, e) => t * factor(e.razon), 1), real = en.findLast(e => e.tipo === 'mercado'), o = { ticker: tk, desde: a.d, d: x.d, antes: a.p, despues: x.p, cur: c, cambio: x.p / a.p - 1, razon: r >= VISIBLE - 1e-9 ? razonDe(k) : null, ...(x.mano || a.mano ? { corregido: x.mano || a.mano } : {}) };
      if (div.length && cuadra(k, f)) out.push({ ...o, estado: 'division', razon: div.map(e => e.razon).join(' y '), fuente: div.at(-1).fuente, movimiento: f * x.p / a.p - 1 });
      // Confirmaron una división que no cuadra con estos precios: no se usa a medias. Si el precio casi no cambió, la serie ya venía ajustada y se mide normal
      else if (div.length && Math.abs(Math.log(k)) > CABE) out.push({ ...o, estado: 'porConfirmar', razon: o.razon || div.at(-1).razon, noCuadra: div.map(e => e.razon).join(' y ') });
      else if (real) { if (o.razon) out.push({ ...o, estado: 'mercado', fuente: real.fuente }); }
      else if (fuerte ? n <= dias : chica && n <= CORTO) out.push({ ...o, estado: 'porConfirmar' });
      else if (fuerte || (o.razon && n <= dias)) out.push({ ...o, estado: 'mercado', revisar: true });
    }
  } return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}
// '2 a 1' o '2:1' → 2; '3 a 2' → 1.5; '1 a 10' → 0.1: por cuánto se dividió el precio. null: no se entiende
export const factor = r => { const m = /^(\d{1,4}(?:\.\d+)?)(?: a | ?: ?)(\d{1,4}(?:\.\d+)?)$/.exec(r || ''), f = m ? m[1] / m[2] : null; return f > 0 && Number.isFinite(f) && f !== 1 ? f : null; };
export const sinAclarar = l => l.find(x => x.estado === 'division') || l.find(x => x.estado === 'porConfirmar') || null;
export const diSalto = x => (x.estado === 'division' ? `El ${x.d} hubo una división de títulos (${x.razon}), según ${x.fuente}. Sin ella, el precio cambió ${x.movimiento < 0 ? '−' : '+'}${Math.abs(r2(x.movimiento * 100))} %. Falta decir cómo están tus títulos para ajustarlos, así que ese tramo no se calcula.` : `El ${x.d} pasó de ${r2(x.antes)} a ${r2(x.despues)}. ${x.noCuadra ? `La división confirmada (${x.noCuadra}) no cuadra con ese cambio` : `Pudo ser un movimiento real, una división de títulos (${x.razon}) o las dos cosas`}: falta confirmarlo.${x.corregido ? ` El precio del ${x.corregido.fecha} lo corregiste tú: antes decía ${r2(x.corregido.antes)}. Revisa que no sea un error.` : ''}`);
export const pesos = (h, o, d, tol = 7) => { if (!o) return null; if (o.c === 'MXN') return { v: o.p, f: null }; const f = dolar(h, d, tol); return f ? { v: o.p * f.p, f: f.p, fd: f.d } : null; };
export { r2 };
