// Historial de precios y del dólar. Junta toda la evidencia que ya existe y conserva un cierre por mes de cada inversión. No consulta a nadie.
//
// Cada precio tiene dos fechas: d, el día al que corresponde, y k, el día en que se conoció. Corregir hoy un precio de marzo no significa que en marzo ya se supiera.
//
// Dónde se guarda (wealth.cfg, cada clave se sincroniza sola; una versión anterior la conserva sin tocarla):
//   px:CLAVE:AAAA-MM      el precio más cercano al fin de ese mes     { p precio, c moneda, d día, s origen, k conocido, was? lo que decía antes }
//   px:$:AAAA-MM          lo mismo para el dólar, en pesos
//   pxr:CLAVE             los últimos 12 días con precio               { l: [[día, precio, moneda, origen, conocido]] }
//   pxd:CLAVE:AAAA-MM     todos los días de lo que Norte recomendó, lo tengas o no: sin eso no se puede saber si acertó
//   pxf:CLAVE             el último precio que llegó con fecha futura   { d, p }. Cuando llegue ese día no se dará por bueno
//   pxc:CLAVE:AAAA-MM-DD  la corrección de un día. Va aparte: nunca ocupa el lugar del cierre ni borra lo que decía antes
// Lo que nadie anotó no se inventa: sin un precio de esos días, la respuesta es null y se dice qué falta.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { RECIENTES } from '../campos.js';
const { r2, todayStr, monthOf, monthEnd, diffDays } = C, DIA = /^\d{4}-\d\d-\d\d$/;
export const DOLAR = '$';
export const ORIGEN = { manual: 'Lo corregiste tú', cierre: 'Precio guardado', actual: 'Tu último precio', foto: 'Cierre semanal', alta: 'Valor al registrarla', operacion: 'Precio de tu operación' };
const RANGO = { congelado: 7, manual: 6, cierre: 5, actual: 4, foto: 3, alta: 2, operacion: 1 };
const esEfectivo = (s, tk) => tk === C.CASH_USD || s.assets[tk]?.cls === 'efectivo';

// ---------- Guardar ----------
export const SEGUIR = 380; // días que se conserva el detalle diario desde que vence una recomendación: alcanza para evaluarla a un año
// Lo que Norte recomendó hace poco. Si es en dólares, también el dólar
export function seguidas(s, asOf = todayStr()) { const o = new Set(); for (const e of s.wealth?.journal || []) if (e.type === 'norte_recomendacion' && e.ticker && e.date <= asOf && diffDays(e.vigencia || e.date, asOf) <= SEGUIR) { o.add(e.ticker); if (e.cur === 'USD') o.add(DOLAR); } return o; }
const adelantado = (s, k, d, p) => { const f = R.cfg(s, 'pxf:' + k); return f?.d === d && f.p === p; };
// Anota los precios vigentes: lo que tienes, lo que vendiste y lo que solo se recomendó. No se llama sola: la futura interfaz la llamará al guardar un precio. Devuelve lo que cambió.
// Un mes ya cerrado no cambia en silencio: si llega un precio más cercano al fin de ese mes, el anterior queda en was.
export function anota(s, asOf = todayStr()) {
  // Un precio escrito antes de su propia fecha no es evidencia, aunque ese día ya haya llegado
  const aTiempoDe = (d, hora) => d >= todayStr() || !(hora > 1e12) || C.ymd(new Date(hora)) >= d;
  const out = [], sigue = seguidas(s, asOf), uno = (k, o) => { if (o?.d > todayStr() && o.p > 0) { R.setCfg(s, 'pxf:' + k, { d: o.d, p: o.p }, o.d); return; } if (o && o.d <= asOf && !adelantado(s, k, o.d, o.p) && guarda(s, k, o, asOf, sigue)) out.push(k); };
  for (const [tk, x] of Object.entries(s.prices || {})) if (x && !esEfectivo(s, tk) && aTiempoDe(x.date, s.stamps?.['prices/' + tk])) uno(tk, { p: x.price, c: x.cur || 'USD', d: x.date, s: 'cierre' });
  const f = s.fx?.USD; if (f && aTiempoDe(f.date, s.stamps?.['fx/USD'])) uno(DOLAR, { p: f.rate, c: 'MXN', d: f.date, s: 'cierre' }); return out;
}
// Un solo precio que llega de otra parte, sin tocar los de la app
export function observa(s, k, { date, price, cur = k === DOLAR ? 'MXN' : 'USD' }) { const T = todayStr(); return date <= T && guarda(s, k, { p: price, c: cur, d: date, s: 'cierre' }, T, seguidas(s, T)); }
const fila = o => [o.d, o.p, o.c, o.s, o.k], limpio = ({ p, c, d, s, k }) => ({ p, c, d, s, ...(k ? { k } : {}) }), igual = (a, b) => !!a && a.p === b.p && a.c === b.c;
function guarda(s, k, o, asOf, sigue) {
  if (!(o.p > 0) || !Number.isFinite(o.p) || !DIA.test(o.d || '') || !o.c) return false; o = { ...o, k: todayStr() };
  // Ese día ya tenía otro precio y ya pasó: es una corrección, no un dato nuevo
  const ya = guardado(s, k, o.d); if (ya && !igual(ya, o) && o.k > o.d) { const c = R.cfg(s, claveC(k, o.d)); if (c && (c.s === 'manual' || igual(c, o))) return false; return corregir(s, k, o, ya, 'Se guardó otro precio para ese día'); }
  const m = guardaMes(s, k, o, asOf), r = guardaReciente(s, k, o), d = sigue.has(k) && guardaDiario(s, k, o); return m || r || d;
}
const claveC = (k, d) => `pxc:${k}:${d}`, deFila = r => r && { d: r[0], p: r[1], c: r[2], s: r[3], k: r[4] };
function guardado(s, k, d) { const m = R.cfg(s, `px:${k}:${monthOf(d)}`), en = q => deFila(R.cfg(s, q)?.l?.find(r => r[0] === d)); return en(`pxd:${k}:${monthOf(d)}`) || en('pxr:' + k) || (m?.d === d ? m : null) || m?.was?.find(w => w.d === d) || null; }
function corregir(s, k, o, ya, por) { const key = claveC(k, o.d), c = R.cfg(s, key), was = [...(c ? [...(c.was || []), limpio(c)] : ya ? [limpio(ya)] : [])]; R.setCfg(s, key, { ...limpio(o), m: C.now(), por, ...(was.length ? { was } : {}) }, o.d); return true; }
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
// v: todas las versiones de ese día, si hubo más de una. conocido: solo lo que ya se sabía ese día
// También se puede armar a mano, con datos de un proveedor o inventados: ver tabla()
const mejor = (a, b) => RANGO[b.s] - RANGO[a.s] || (a.k < b.k ? 1 : a.k > b.k ? -1 : 0);
export function historial(s, { operaciones = true, conocido = null } = {}) {
  // Un precio no se puede conocer antes de su propia fecha: lo anotado por adelantado no es evidencia
  const m = {}, pon = (k, d, p, c, o, kn) => { if (!(p > 0) || !Number.isFinite(p) || !DIA.test(d || '') || !c) return; kn ||= d; if (kn < d || (conocido && kn > conocido)) return; const l = (m[k] ||= new Map()); if (!l.has(d)) l.set(d, []); if (!l.get(d).some(x => x.p === p && x.c === c && RANGO[x.s] >= RANGO[o] && x.k <= kn)) l.get(d).push({ d, p, c, s: o, k: kn }); };
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) {
    const v = x?.v; if (!v) continue;
    if (k.startsWith('px:')) for (const r of [v, ...(v.was || [])]) pon(k.slice(3, -8), r.d, r.p, r.c, 'cierre', r.k);
    else if (k.startsWith('pxc:')) for (const r of [...(v.was || []), v]) pon(k.slice(4, -11), r.d, r.p, r.c, r.s === 'manual' ? 'manual' : 'cierre', r.k);
    else if (k.startsWith('pxr:') || k.startsWith('pxd:')) for (const r of v.l || []) pon(k.startsWith('pxr:') ? k.slice(4) : k.slice(4, -8), r[0], r[1], r[2], 'cierre', r[4]);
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
    const at = t.upd || t.ts, kn = at > 1e12 ? C.ymd(new Date(at)) : t.date; // cuándo se registró o se cambió
    if (t.kind === 'cambio' || (t.kind === 'transfer' && t.usd > 0)) pon(DOLAR, t.date, t.amt / t.usd, 'MXN', 'operacion', kn); else if (t.cur === 'USD' && t.fx > 0) pon(DOLAR, t.date, t.fx, 'MXN', 'operacion', kn);
    if (!t.ticker || esEfectivo(s, t.ticker) || !(t.qty > 0)) continue; const u = t.cur === 'USD';
    if (['compra', 'venta'].includes(t.kind)) pon(t.ticker, t.date, (u ? t.usd : t.amt) / t.qty, u ? 'USD' : 'MXN', 'operacion', kn); else if (t.kind === 'posicion') pon(t.ticker, t.date, (u ? t.valIniUSD : t.valIni) / t.qty, u ? 'USD' : 'MXN', 'alta', kn);
  }
  const precios = {}; let dolar = []; for (const [k, l] of Object.entries(m)) { const o = [...l.values()].map(v => { v.sort(mejor); return v.length > 1 ? { ...v[0], v } : v[0]; }).sort((a, b) => (a.d < b.d ? -1 : 1)); if (k === DOLAR) dolar = o; else precios[k] = o; } return { precios, dolar };
}
// Lo que sirve para ejecutar una orden: un precio conocido a más tardar unos días después de su fecha y DESPUÉS de dar la orden.
// Un precio escrito semanas más tarde puede ser cierto, pero ya se sabía cómo terminó la historia
export const TARDE = 7;
export const aTiempo = (x, { despues = null, cur = null, sin = [] } = {}) => (x.v || [x]).filter(r => (!cur || r.c === cur) && (!r.k || ((!despues || r.k > despues) && diffDays(r.d, r.k) <= TARDE)) && !sin.some(y => y.d === r.d && y.p === r.p))[0] || null;
// El estado de la app como estaba ese día: sin movimientos posteriores y con los precios de entonces. Una copia; no cambia el original
export function enFecha(s, d, h = historial(s)) {
  const prices = {}, f = dolar(h, d, 7); for (const [k, x] of Object.entries(s.prices || {})) if (esEfectivo(s, k)) prices[k] = x; for (const k of Object.keys(h.precios)) { const x = precio(h, k, d, 7); if (x) prices[k] = { price: x.p, cur: x.c, date: x.d }; }
  const fx = { ...s.fx }; if (f) fx.USD = { rate: f.p, date: f.d }; else delete fx.USD; return { ...s, tx: s.tx.filter(t => t.date <= d), prices, fx };
}
// Historial armado a mano: tabla({ AAA: { cur: 'USD', px: { '2026-01-02': 10 } } }, { '2026-01-02': 18 })
export function tabla(px, dolar = {}, origen = 'cierre') {
  const fila = (o, c) => Object.keys(o).filter(d => DIA.test(d) && o[d] > 0 && Number.isFinite(o[d])).sort().map(d => ({ d, p: o[d], c, s: origen }));
  return { precios: Object.fromEntries(Object.entries(px).map(([k, x]) => [k, fila(x.px, x.cur || 'MXN')])), dolar: fila(dolar, 'MXN') };
}
// Último dato con fecha <= d y de no más de tol días. null: no hay
const ultimo = (l, d, tol) => { if (!l?.length || l[0].d > d) return null; let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m].d <= d) a = m; else b = m - 1; } const x = l[a], edad = diffDays(x.d, d); return edad <= tol ? { ...x, edad } : null; };
// cur: solo en esa moneda. Una operación tuya en pesos no tapa el precio en dólares de la misma inversión
export const precio = (h, tk, d, tol = 7, cur = null) => { const x = ultimo(h.precios[tk], d, tol); if (!cur || !x || x.c === cur) return x; for (let i = h.precios[tk].length - 1; i >= 0; i--) { const y = h.precios[tk][i]; if (y.d > d) continue; const edad = diffDays(y.d, d); if (edad > tol) return null; const z = (y.v || [y]).find(r => r.c === cur); if (z) return { ...z, edad }; } return null; };
// Un historial con lo que ya se conocía el día d: sin precios posteriores y sin correcciones que llegaron después
const sabido = (x, d) => (!x.v ? (x.k > d ? null : x) : x.v.find(r => !(r.k > d)) || null);
export const comoSeSabia = (h, d) => { const f = l => l.flatMap(x => { const y = x.d <= d && sabido(x, d); return y ? [y] : []; }); return { precios: Object.fromEntries(Object.entries(h.precios).map(([k, l]) => [k, f(l)])), dolar: f(h.dolar) }; };
export const dolar = (h, d, tol = 7) => ultimo(h.dolar, d, tol);
// Primer dato con fecha > d y <= hasta: sirve para ejecutar una orden sin usar precios que ya se conocían
export const siguiente = (h, tk, d, hasta = '9999-12-31') => { const l = tk === DOLAR ? h.dolar : h.precios[tk]; const x = l?.find(x => x.d > d); return x && x.d <= hasta ? x : null; };
// Un historial donde todavía no existe nada posterior a d
export const hasta = (h, d) => ({ precios: Object.fromEntries(Object.entries(h.precios).map(([k, l]) => [k, l.filter(x => x.d <= d)])), dolar: h.dolar.filter(x => x.d <= d) });

// Qué tan completo está: meses con cierre y meses sin ninguno, desde que tuviste cada inversión
export function cobertura(s, asOf = todayStr(), h = historial(s), tol = 31) {
  const out = [], tx = C.liveTx(s).filter(t => t.date <= asOf && t.ticker && !esEfectivo(s, t.ticker) && ['compra', 'posicion'].includes(t.kind)), ini = {}; for (const t of tx) if (!ini[t.ticker] || t.date < ini[t.ticker]) ini[t.ticker] = t.date;
  for (const [tk, d0] of Object.entries(ini)) { const faltan = [], hay = []; for (let ym = monthOf(d0); ym < monthOf(asOf); ym = C.nextMonth(ym)) { const d = monthEnd(ym); if (!((C.heldAll(C.holdings(s, d), tk)?.qty || 0) > 0)) continue; (precio(h, tk, d, tol) && precio(h, tk, d, tol).d >= C.monthStart(ym) ? hay : faltan).push(ym); } out.push({ ticker: tk, desde: d0, hay, faltan }); }
  return out;
}
// Un salto con forma de división de títulos (2 a 1, 3 a 1…) en pocos días. Norte no las registra todavía: se avisa y no se calcula rendimiento con ese tramo
const RAZONES = [2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 50];
export function saltos(l, dias = 10) { return (l || []).slice(1).flatMap((x, i) => { const a = l[i], k = a.p / x.p; if (a.c !== x.c || diffDays(a.d, x.d) > dias || a.s === 'operacion' || x.s === 'operacion') return []; const n = RAZONES.find(r => Math.abs(k / r - 1) < .03 || Math.abs(k * r - 1) < .03); return n ? [{ desde: a.d, d: x.d, razon: k > 1 ? `${n} a 1` : `1 a ${n}` }] : []; }); }
export const pesos = (h, o, d, tol = 7) => { if (!o) return null; if (o.c === 'MXN') return { v: o.p, f: null }; const f = dolar(h, d, tol); return f ? { v: o.p * f.p, f: f.p, fd: f.d } : null; };
export { r2 };
