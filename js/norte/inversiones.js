// Lleva los datos de mercado de N3 a tus inversiones: precios, dólar, splits y dividendos. No consulta a nadie ni dibuja pantallas.
// Solo escribe precios y tipo de cambio. Títulos y efectivo nunca cambian aquí sin que tú lo confirmes.
import * as C from '../core.js';
import { instrument, shift, days, lastClose } from '../mercado/instrumentos.js'; import { quote, at } from '../mercado/consultas.js'; import { adjust, suspicious, position, measure } from '../mercado/rendimiento.js'; import { ROUTES } from '../mercado/proveedores.js';
import { nivel, ruedasDe } from './diagnostico.js';
export const PARECIDO = 0.15; // tolerancia técnica: si el primer precio automático se aleja más de tu precio, puede ser otra emisora y se pregunta. No es una regla de inversión
const MIRA = 120; // días hacia atrás en que se proponen dividendos
export const FUENTE = { massive: 'Massive', eodhd: 'EODHD', banxico: 'Banco de México', 'massive+banxico': 'estimado con EE. UU. y dólar FIX', 'eodhd+banxico': 'estimado con EE. UU. y dólar FIX' };

const esEfectivo = (s, h) => h.ticker === C.CASH_USD || s.assets[h.ticker]?.cls === 'efectivo';
// Una por inversión, sumando las casas de bolsa donde la tienes: el precio es el mismo en todas
export const posiciones = s => { const h = C.holdings(s); return [...new Set(Object.values(h).map(p => p.ticker))].map(tk => C.heldAll(h, tk)).filter(h => h && !esEfectivo(s, h)); };
const tenias = (s, tk, dia, acc = null) => { const h = C.holdings(s, dia); return (acc ? C.heldAt(h, tk, acc) : C.heldAll(h, tk))?.qty || 0; };
// Sin precio ni moneda anotada, manda cómo se compró: en pesos o en dólares
export const moneda = (s, h) => s.prices[h.ticker]?.cur || s.assets[h.ticker]?.cur || (h.usd.any ? 'USD' : 'MXN');
// En qué mercado buscarla. En dólares, EE. UU.; en pesos, el que anotaste, o SIC y BMV si no se sabe
export function instrumentos(s, h) {
  if (esEfectivo(s, h)) return []; const m = s.assets[h.ticker]?.market, l = moneda(s, h) === 'USD' ? ['US'] : m === 'SIC' || m === 'BMV' ? [m] : m ? [] : ['SIC', 'BMV'];
  return l.map(market => instrument({ symbol: h.ticker, market }).ins).filter(Boolean);
}
const deEU = i => (i.market === 'US' ? i : i.under), serieDe = (st, i) => { const id = (ROUTES[i.market] || []).find(p => Object.keys(st.px[p]?.[i.key] || {}).length); return id ? st.px[id][i.key] : null; };

// ---------- Splits ----------
const resueltos = (s, tk) => s.assets[tk]?.splits || [], convierte = (v, splits, desde, hasta) => splits.filter(x => x.date > desde && x.date <= hasta).reduce((p, x) => p * x.from / x.to, v);
const conocidos = (st, i) => (deEU(i) && st.events[deEU(i).key]?.splits) || [];
// Splits que ocurrieron cuando ya tenías títulos registrados y que no has confirmado
export function splitsPendientes(s, st, hoy, h) {
  const l = [...new Map(instrumentos(s, h).flatMap(i => conocidos(st, i)).map(x => [x.date, x])).values()].filter(x => x.date <= hoy && !resueltos(s, h.ticker).some(y => y.date === x.date));
  return l.map(x => ({ ticker: h.ticker, date: x.date, from: x.from, to: x.to, qty: tenias(s, h.ticker, shift(x.date, -1)) })).filter(x => x.qty > 0).sort((a, b) => a.date.localeCompare(b.date));
}
// ya: la cantidad que registraste ya incluye el split. Si no, desde esa fecha cambian los títulos; el costo total queda igual
export function resuelveSplit(s, { ticker, date, from, to }, ya = false) {
  const a = (s.assets[ticker] ||= {}); if (!(from > 0 && to > 0) || a.splits?.some(x => x.date === date)) return false;
  a.splits = [...(a.splits || []), { date, from, to, ...(ya ? { ya: true } : {}) }].sort((x, y) => x.date.localeCompare(y.date));
  const p = s.prices[ticker]; if (p && p.date < date && !ya) s.prices[ticker] = { ...p, price: +(p.price * from / to).toFixed(6) }; return true;
}

// ---------- Precios ----------
// estado: nuevo (se puede aplicar) · igual · manual (el tuyo es del mismo día o más reciente) · confirmar · split · salto · duda · sin
export function revisa(s, st, ahora, hoy) {
  const filas = posiciones(s).map(h => {
    const tk = h.ticker, act = s.prices[tk] || null, f = { ticker: tk, qty: h.qty, cur: moneda(s, h), actual: act, estado: 'sin', nuevo: null, por: '' }, ins = instrumentos(s, h);
    if (!ins.length) { f.por = s.assets[tk]?.market === 'Otro' ? 'Es de otro mercado: escribe su precio a mano.' : 'Revisa su clave y su mercado, o escribe su precio a mano.'; return f; }
    // Un estimado con el precio de EE. UU. solo vale si dijiste que es del SIC: en la BMV la misma clave puede ser otra empresa
    const l = ins.map(i => ({ i, q: quote(st, i, hoy) })).filter(x => x.q && (x.q.quality !== 'estimado' || s.assets[tk]?.market === 'SIC')).sort((a, b) => b.q.date.localeCompare(a.q.date)), b = l[0];
    if (!b) { f.por = 'Aún no hay datos de esta emisora.'; return f; }
    const { i, q } = b, px = +convierte(q.price, resueltos(s, tk), q.date, hoy).toFixed(6); f.ins = i; f.nuevo = { price: px, cur: i.cur, date: q.date, src: q.prov, q: q.quality }; f.limites = q.limits;
    const p = splitsPendientes(s, st, hoy, h); if (p.length) return { ...f, estado: 'split', split: p[0], por: 'Hubo un split. Confirma tus títulos.' };
    if (act?.date === q.date) {
      const c = (st.changes || []).filter(x => x.what === 'precio' && x.key === i.key && x.date === q.date).at(-1), dif = Math.abs(act.price / px - 1) > 1e-6;
      if (!act.src) return { ...f, estado: 'manual' }; if (!dif) return { ...f, estado: 'igual' };
      // Mismo día y otro valor: solo si el proveedor lo corrigió después, o si un estimado ya tiene precio real. Así dos dispositivos no se corrigen sin fin
      if (act.q === 'estimado' && q.quality !== 'estimado') f.nuevo.rev = c?.on; else if (c && c.on > (act.rev || '')) f.nuevo.rev = c.on; else return { ...f, estado: 'igual' };
    } else if (act?.date > q.date) return { ...f, estado: act.src ? 'igual' : 'manual' };
    if (q.doubt) return { ...f, estado: 'duda', por: 'El precio de México no coincide con el de Estados Unidos en pesos.' };
    const serie = q.quality === 'estimado' ? serieDe(st, i.under) : serieDe(st, i), aj = serie ? adjust(serie, conocidos(st, i)) : [], antes = act && aj.filter(x => x.date <= act.date).at(-1), tramo = aj.filter(x => x.date <= q.date && (!act || x.date >= (antes?.date || act.date)));
    if (act?.src && suspicious(tramo).length) return { ...f, estado: 'salto', por: 'El precio cambió tanto en un día que parece un split sin registrar.' };
    if (!act?.src) { // primera vez: se comprueba que sea la misma emisora comparando con tu precio de esos días
      const ref = antes && days(antes.date, act.date) <= 7 && q.quality !== 'estimado' ? antes.value : px;
      if (!act || act.cur !== i.cur || Math.abs(ref / act.price - 1) > PARECIDO) return { ...f, estado: 'confirmar', por: act ? 'Se aleja del precio que escribiste. Confirma que sea tu inversión.' : 'Confirma que sea tu inversión.' };
    }
    return { ...f, estado: 'nuevo' };
  });
  return { filas, fx: revisaDolar(s, st, hoy) };
}
export const usaDolar = s => Object.values(C.holdings(s)).some(h => h.qty > 0 && (h.ticker === C.CASH_USD || moneda(s, h) === 'USD'));
function revisaDolar(s, st, hoy) {
  const q = at(st.macro.fix, hoy, 1e4), a = s.fx.USD || null; if (!usaDolar(s)) return { estado: 'no', actual: a }; if (!q) return { estado: 'sin', actual: a };
  const n = { rate: q.value, date: q.date, src: 'banxico' }; if (!a || a.date < q.date) return { estado: 'nuevo', actual: a, nuevo: n };
  if (a.date > q.date || !a.src) return { estado: a.src ? 'igual' : 'manual', actual: a, nuevo: n };
  const c = (st.changes || []).filter(x => x.what === 'serie' && x.key === 'fix' && x.date === q.date).at(-1); return a.rate !== n.rate && c && c.on > (a.rev || '') ? { estado: 'nuevo', actual: a, nuevo: { ...n, rev: c.on } } : { estado: 'igual', actual: a, nuevo: n };
}
// Escribe lo que esté listo y lo que confirmaste. Devuelve qué cambió; si nada cambió, no hay que guardar ni sincronizar
export function aplica(s, st, ahora, hoy, confirmados = []) {
  const r = revisa(s, st, ahora, hoy), out = [];
  for (const f of r.filas) if (f.estado === 'nuevo' || (confirmados.includes(f.ticker) && ['confirmar', 'duda', 'salto'].includes(f.estado))) { s.prices[f.ticker] = JSON.parse(JSON.stringify(f.nuevo)); if (!s.assets[f.ticker]?.cur) (s.assets[f.ticker] ||= {}).cur = f.nuevo.cur; out.push(f.ticker); }
  if (r.fx.estado === 'nuevo') { s.fx.USD = r.fx.nuevo; out.push('USD'); } return out;
}
// Cuánto cambiaría tu patrimonio, separado en precio y dólar. Se calcula en una copia
export function efecto(s, st, ahora, hoy, confirmados = []) {
  const v = x => C.patrimony(x).value, a = structuredClone(s), l = aplica(a, st, ahora, hoy, confirmados), b = { ...a, fx: s.fx }, v0 = v(s), v1 = v(a), vp = s.fx.USD ? v(b) : v1;
  return { cambia: l, antes: v0, despues: v1, precio: C.r2(vp - v0), dolar: C.r2(v1 - vp) };
}
// Lo que escribes a mano manda desde ese día. Guardar sin cambiar un precio automático no lo vuelve manual
export function escribe(s, tk, price, cur, hoy) { const p = s.prices[tk]; if (p?.src && p.price === price && p.cur === cur) return false; s.prices[tk] = { price, cur, date: hoy }; return true; }
export function escribeDolar(s, rate, hoy) { const f = s.fx.USD; if (f?.src && f.rate === rate) return false; s.fx.USD = { rate, date: hoy }; return true; }

// ---------- Datos atrasados ----------
// Sirve también para los precios escritos a mano. Usa los mismos límites que el diagnóstico
export function vigencia(s, ahora, hoy) {
  const l = posiciones(s).map(h => { const p = s.prices[h.ticker], m = moneda(s, h) === 'USD' ? 'US' : 'SIC', n = p?.date ? ruedasDe(m === 'US' ? 'US' : 'MX', p.date, lastClose(m, ahora)) : null; return { ticker: h.ticker, date: p?.date || null, auto: !!p?.src, jornadas: n, nivel: nivel('precio', n) }; });
  const u = s.fx.USD, d = u?.date ? Math.max(0, days(u.date, hoy)) : null; return { precios: l, dolar: usaDolar(s) ? { date: u?.date || null, rate: u?.rate || null, auto: !!u?.src, dias: d, nivel: nivel('dolar', d) } : null };
}

// ---------- Dividendos ----------
// Solo propone. El importe es bruto: la retención la dice tu estado de cuenta. Si ya registraste uno de esas fechas, no se vuelve a proponer
const idDiv = d => `${d.ex}|${d.amount}`;
export function dividendos(s, st, hoy) {
  // Cada casa de bolsa paga lo suyo: si la tienes en dos, son dos dividendos
  const out = [], todas = Object.values(C.holdings(s)); for (const h of todas) {
    if (esEfectivo(s, h)) continue; const i = instrumentos(s, h)[0], us = i && (i.market === 'US' ? i : s.assets[h.ticker]?.market === 'SIC' ? i.under : null); if (!us) continue;
    const dos = todas.some(x => x !== h && x.ticker === h.ticker), ident = d => idDiv(d) + (dos ? `|${h.acc}` : '');
    const mios = C.liveTx(s).filter(t => t.kind === 'dividendo' && t.ticker === h.ticker && (!dos || t.acc === h.acc)).sort((a, b) => a.date.localeCompare(b.date)), usado = new Set();
    for (const d of [...(st.events[us.key]?.dividends || [])].sort((a, b) => a.ex.localeCompare(b.ex))) {
      if (d.ex < shift(hoy, -MIRA)) continue; const dia = d.pay || d.ex, t = mios.find(x => !usado.has(x.id) && x.date >= shift(dia, -3) && x.date <= shift(dia, 25)); if (t) { usado.add(t.id); continue; }
      if (s.assets[h.ticker]?.divNo?.some(x => x === idDiv(d) || x === ident(d))) continue;
      const qty = d.ex > hoy ? h.qty : tenias(s, h.ticker, shift(d.ex, -1), h.acc); if (!(qty > 0)) continue; // solo si ya la tenías registrada antes de la fecha de corte
      const bruto = C.r2(qty * d.amount * (i.ratio || 1)), usd = d.cur === 'USD' || !d.cur, f = usd ? at(st.macro.fix, dia <= hoy ? dia : hoy) : null;
      out.push({ id: ident(d), ticker: h.ticker, acc: h.acc, ex: d.ex, pay: d.pay, qty, porTitulo: d.amount, bruto, cur: d.cur || 'USD', enPesos: i.market !== 'US', mxn: f ? C.r2(bruto * f.value) : null, fix: f, estado: d.ex > hoy ? 'proximo' : dia > hoy ? 'por cobrar' : 'por confirmar' });
    }
  } return out.sort((a, b) => (a.pay || a.ex).localeCompare(b.pay || b.ex));
}
export function descartaDividendo(s, tk, id) { const a = (s.assets[tk] ||= {}); a.divNo = [...new Set([...(a.divNo || []), id])].slice(-40); }

// ---------- Rendimiento de una posición ----------
// Lo que la app no calculaba: anual según tus fechas, y en el SIC cuánto fue la inversión y cuánto el dólar. Las fórmulas son las de N3.
export function rendimiento(s, st, tk, hoy) {
  const h = C.heldAll(C.holdings(s), tk), p = s.prices[tk]; if (!h || esEfectivo(s, h) || !(p?.price > 0)) return { ok: false, why: 'Falta el precio actual.' };
  const usd = p.cur === 'USD', l = [], sp = resueltos(s, tk).filter(x => !x.ya);
  for (const t of C.liveTx(s).filter(t => t.ticker === tk && t.date <= hoy)) {
    const u = t.cur === 'USD', m = u ? t.usd : t.amt, fee = (u ? t.feeUSD : t.fee) || 0; if (u !== usd) return { ok: false, why: 'Tiene movimientos en otra moneda que la de su precio.' };
    if (t.kind === 'posicion') { const c = u ? t.costUSD : t.cost; if (!(c > 0)) return { ok: false, why: 'Falta lo que pagaste por tu posición inicial.' }; if (!t.acqDate) return { ok: false, why: 'Falta la fecha de compra de tu posición inicial.' }; if (sp.some(x => x.date > t.acqDate && x.date <= t.date)) return { ok: false, why: 'Hubo un split entre la compra y su registro.' }; l.push({ type: 'compra', date: t.acqDate, qty: t.qty, price: c / t.qty }); }
    else if (t.kind === 'compra' || t.kind === 'venta') l.push({ type: t.kind, date: t.date, qty: t.qty, price: m / t.qty, fee }); else if (t.kind === 'dividendo') l.push({ type: 'dividendo', date: t.date, gross: m, tax: u ? fee : null });
  }
  // En dólares se mide en dólares: el efecto del tipo de cambio ya lo separa la app
  const i = usd ? { cur: 'MXN' } : instrumentos(s, h)[0] || { cur: 'MXN' }, r = position(i, l, { splits: sp, price: p.price, priceDate: hoy, asOf: hoy, fix: st?.macro.fix || {}, under: i.under && st ? serieDe(st, i.under) || {} : null }); if (!r.ok) return r;
  const ins = instrumentos(s, h)[0], serie = ins && st && serieDe(st, ins), m = serie && measure(adjust(serie, conocidos(st, ins)), 30);
  return { ok: true, cur: usd ? 'USD' : 'MXN', dias: r.days, neto: r.net, pct: r.pct, anual: r.annual, partes: i.under && r.separable && r.qty > 0 ? { activo: r.asset, dolar: r.fx, local: r.basis } : null, mes: m?.ok && m.full ? { cambio: m.change, desde: m.from, hasta: m.to } : null };
}
