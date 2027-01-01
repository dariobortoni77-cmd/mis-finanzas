// Historial de precios y del dólar. Junta toda la evidencia que ya existe y conserva un cierre por mes de cada inversión. No consulta a nadie.
//
// Dónde se guarda (wealth.cfg, cada clave se sincroniza sola; una versión anterior la conserva sin tocarla):
//   px:CLAVE:AAAA-MM   el precio más cercano al fin de ese mes     { p precio, c moneda, d día, s origen, m? hora de una corrección, was? lo que decía antes }
//   px:$:AAAA-MM       lo mismo para el dólar, en pesos
//   pxr:CLAVE          los últimos 12 días con precio               { l: [[día, precio, moneda, origen]] }
// Lo que nadie anotó no se inventa: sin un precio de esos días, la respuesta es null y se dice qué falta.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { RECIENTES } from '../campos.js';
const { r2, todayStr, monthOf, monthEnd, diffDays } = C, DIA = /^\d{4}-\d\d-\d\d$/;
export const DOLAR = '$';
export const ORIGEN = { manual: 'Lo corregiste tú', cierre: 'Precio guardado', actual: 'Tu último precio', foto: 'Cierre semanal', alta: 'Valor al registrarla', operacion: 'Precio de tu operación' };
const RANGO = { manual: 6, cierre: 5, actual: 4, foto: 3, alta: 2, operacion: 1 };
const esEfectivo = (s, tk) => tk === C.CASH_USD || s.assets[tk]?.cls === 'efectivo';

// ---------- Guardar ----------
// Anota el precio vigente de lo que tienes. No se llama sola: la futura interfaz la llamará al guardar un precio. Devuelve lo que cambió.
// Un mes ya cerrado no cambia en silencio: si llega un precio más cercano al fin de ese mes, el anterior queda en was.
export function anota(s, asOf = todayStr()) {
  const out = [], uno = (k, o) => { if (o && o.p > 0 && DIA.test(o.d || '') && o.d <= asOf && guardaMes(s, k, o, asOf) | guardaReciente(s, k, o)) out.push(k); };
  for (const tk of new Set(Object.values(C.holdings(s, asOf)).filter(p => p.qty > 0 && !esEfectivo(s, p.ticker)).map(p => p.ticker))) { const x = s.prices[tk]; if (x) uno(tk, { p: x.price, c: x.cur || 'USD', d: x.date, s: 'cierre' }); }
  const f = s.fx.USD; if (f) uno(DOLAR, { p: f.rate, c: 'MXN', d: f.date, s: 'cierre' }); return out;
}
const limpio = ({ p, c, d, s, m }) => ({ p, c, d, s, ...(m ? { m } : {}) });
function guardaMes(s, k, o, asOf) {
  const key = `px:${k}:${monthOf(o.d)}`, ya = R.cfg(s, key); if (ya && (ya.m || ya.d > o.d || (ya.d === o.d && ya.p === o.p && ya.c === o.c))) return false;
  const cerrado = ya && monthOf(o.d) < monthOf(asOf); R.setCfg(s, key, { ...limpio(o), ...(cerrado || ya?.was ? { was: [...(ya.was || []), ...(cerrado ? [{ ...limpio(ya), at: C.now() }] : [])] } : {}) }, o.d); return true;
}
function guardaReciente(s, k, o) {
  const key = 'pxr:' + k, l = R.cfg(s, key)?.l || [], fila = [o.d, o.p, o.c, o.s], ya = l.find(x => x[0] === o.d); if (ya && ya[1] === o.p && ya[2] === o.c) return false;
  const n = [...l.filter(x => x[0] !== o.d), fila].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-RECIENTES); if (!n.includes(fila)) return false; R.setCfg(s, key, { l: n }, o.d); return true;
}
// Corregir un precio anterior a mano. Lo que decía antes se conserva; manda lo que escribiste
export function corrige(s, k, { date, price, cur = k === DOLAR ? 'MXN' : 'USD', motivo = '' }) {
  const errs = []; if (!(price > 0) || !Number.isFinite(price)) errs.push('Escribe un precio mayor a cero.'); if (!DIA.test(date || '') || C.ymd(C.parseD(date)) !== date || date > todayStr()) errs.push('Escribe una fecha que ya haya pasado.'); if (!motivo.trim()) errs.push('Escribe de dónde salió ese precio.'); if (errs.length) return { errs };
  const key = `px:${k}:${monthOf(date)}`, ya = R.cfg(s, key); R.setCfg(s, key, { p: price, c: cur, d: date, s: 'manual', m: C.now(), por: motivo.trim(), ...(ya ? { was: [...(ya.was || []), { ...limpio(ya), at: C.now() }] } : {}) }, date); return { errs, antes: ya ? limpio(ya) : null };
}

// ---------- Leer ----------
// Un historial: { precios: { CLAVE: [{ d, p, c, s }] }, dolar: [{ d, p, s }] }, del más viejo al más nuevo, un renglón por día (gana la mejor fuente)
// También se puede armar a mano, con datos de un proveedor o inventados: ver tabla()
export function historial(s, { operaciones = true } = {}) {
  const m = {}, pon = (k, d, p, c, o) => { if (!(p > 0) || !Number.isFinite(p) || !DIA.test(d || '') || !c) return; const l = (m[k] ||= new Map()), y = l.get(d); if (!y || RANGO[o] > RANGO[y.s]) l.set(d, { d, p, c, s: o }); };
  for (const [k, x] of Object.entries(s.wealth?.cfg || {})) {
    const v = x?.v; if (!v) continue;
    if (k.startsWith('px:')) pon(k.slice(3, -8), v.d, v.p, v.c, v.m ? 'manual' : 'cierre');
    else if (k.startsWith('pxr:')) for (const r of v.l || []) pon(k.slice(4), r[0], r[1], r[2], 'cierre');
    else if (k.startsWith('cierre:') && v.pos) {
      if (v.usd > 0) pon(DOLAR, v.ud || v.date, v.usd, 'MXN', 'foto');
      // La foto no dice en qué moneda está el precio: se sabe al comparar con el valor en pesos. Si no cuadra con ninguna, no se usa
      for (const [q, y] of Object.entries(v.pos)) { const tk = q.split('@')[0]; if (!(y.q > 0 && y.p > 0) || tk === C.CASH_USD) continue; const u = y.v / y.q / y.p, c = Math.abs(u - 1) < .01 ? 'MXN' : v.usd > 0 && Math.abs(u / v.usd - 1) < .01 ? 'USD' : null; pon(tk, y.d, y.p, c, 'foto'); }
    }
  }
  for (const [tk, x] of Object.entries(s.prices || {})) pon(tk, x?.date, x?.price, x?.cur || 'USD', 'actual'); if (s.fx?.USD) pon(DOLAR, s.fx.USD.date, s.fx.USD.rate, 'MXN', 'actual');
  if (operaciones) for (const t of C.liveTx(s)) {
    if (t.kind === 'cambio' || (t.kind === 'transfer' && t.usd > 0)) pon(DOLAR, t.date, t.amt / t.usd, 'MXN', 'operacion'); else if (t.cur === 'USD' && t.fx > 0) pon(DOLAR, t.date, t.fx, 'MXN', 'operacion');
    if (!t.ticker || esEfectivo(s, t.ticker) || !(t.qty > 0)) continue; const u = t.cur === 'USD';
    if (['compra', 'venta'].includes(t.kind)) pon(t.ticker, t.date, (u ? t.usd : t.amt) / t.qty, u ? 'USD' : 'MXN', 'operacion'); else if (t.kind === 'posicion') pon(t.ticker, t.date, (u ? t.valIniUSD : t.valIni) / t.qty, u ? 'USD' : 'MXN', 'alta');
  }
  return arma(m);
}
const arma = m => { const precios = {}; let dolar = []; for (const [k, l] of Object.entries(m)) { const o = [...l.values()].sort((a, b) => (a.d < b.d ? -1 : 1)); if (k === DOLAR) dolar = o; else precios[k] = o; } return { precios, dolar }; };
// Historial armado a mano: tabla({ AAA: { cur: 'USD', px: { '2026-01-02': 10 } } }, { '2026-01-02': 18 })
export function tabla(px, dolar = {}, origen = 'cierre') {
  const fila = (o, c) => Object.keys(o).filter(d => DIA.test(d) && o[d] > 0 && Number.isFinite(o[d])).sort().map(d => ({ d, p: o[d], c, s: origen }));
  return { precios: Object.fromEntries(Object.entries(px).map(([k, x]) => [k, fila(x.px, x.cur || 'MXN')])), dolar: fila(dolar, 'MXN') };
}
// Último dato con fecha <= d y de no más de tol días. null: no hay
const ultimo = (l, d, tol) => { if (!l?.length || l[0].d > d) return null; let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m].d <= d) a = m; else b = m - 1; } const x = l[a], edad = diffDays(x.d, d); return edad <= tol ? { ...x, edad } : null; };
export const precio = (h, tk, d, tol = 7) => ultimo(h.precios[tk], d, tol);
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
