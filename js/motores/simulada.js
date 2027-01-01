// Carteras simuladas. Dinero ficticio, pero con la contabilidad de verdad: cada cartera es un estado como el de la app, en memoria,
// y sus resultados los calculan los mismos motores (core.js y resultado.js). Nunca se guarda ni toca tus datos.
// No inventa: sin precio no hay operación, y sin dinero suficiente la orden se rechaza y dice cuánto faltó.
// No maneja divisiones de títulos: los precios deben venir ya ajustados. Un salto con esa forma se avisa (precios.js, saltos).
import * as C from '../core.js';
import * as P from './precios.js';
const { r2, CASH_USD } = C, sum = (l, f = x => x) => l.reduce((t, x) => t + (f(x) || 0), 0), CENT = .005;
export const CUENTA = 'v', FUERA = 'fuera';
// comisionPct: por operación, con IVA. cambioPct: lo que cuesta cambiar de moneda. enteros: solo títulos completos
export const COSTOS = { comisionPct: 0, cambioPct: 0, enteros: false };

export function nueva({ fecha, efectivo = 0, efectivoUsd = 0, fx = null, posiciones = [], costos = {} }) {
  const s = C.emptyState(); s.setupDone = true; s.created = fecha; s.accounts.push({ id: FUERA, name: 'Fuera', type: 'debito', block: 'cotidiano' }, { id: CUENTA, name: 'Cartera', type: 'inversion', block: 'patrimonio' });
  const v = { s, seq: 0, fecha, costos: { ...COSTOS, ...costos }, avisos: [], noCubierto: 0, espera: [] }; if (efectivo) pon(v, { kind: 'transfer', sub: 'inversion', acc: FUERA, to: CUENTA, amt: efectivo, date: fecha });
  for (const p of posiciones) alta(v, p); if (efectivoUsd > 0) alta(v, { ticker: CASH_USD, qty: efectivoUsd, precio: 1, cur: 'USD', fx }); return v;
}
function alta(v, { ticker, qty, precio, cur = 'MXN', fx }) { if (!(qty > 0) || !(precio > 0) || (cur === 'USD' && !(fx > 0))) throw new Error(`Faltan datos para empezar con ${ticker}.`); const usd = qty * precio, m = r2(usd * (cur === 'USD' ? fx : 1)); pon(v, { kind: 'posicion', acc: CUENTA, ticker, qty, cost: m, valIni: m, date: v.fecha, ...(cur === 'USD' ? { cur, costUSD: usd, valIniUSD: usd, fx } : {}) }); }
// Todo entra en orden: una operación con fecha anterior a la última es un error de quien llama, no algo que se acomode
function pon(v, t) { if (t.date < v.fecha) throw new Error(`Fuera de orden: ${t.date} es anterior a ${v.fecha}.`); v.fecha = t.date; const x = C.addTx(v.s, { amt: 0, ...t, otra: true }); x.ts = ++v.seq; x.id = 't' + v.seq; v.s.log = []; return x; }
export const caja = v => ({ mxn: C.balances(v.s)[CUENTA] || 0, usd: C.heldAt(C.holdings(v.s), CASH_USD, CUENTA)?.qty || 0 });
export const titulos = v => Object.values(C.holdings(v.s)).filter(p => p.qty > 1e-8 && p.ticker !== CASH_USD).map(p => ({ ticker: p.ticker, qty: p.qty, cur: p.usd.any ? 'USD' : 'MXN' }));
// Valor con los precios de ese día. null si falta alguno
export function vale(v, h, d, tol = 7) { const c = caja(v), f = P.dolar(h, d, tol)?.p; let t = c.mxn; if (c.usd > CENT) { if (!f) return null; t += c.usd * f; } for (const p of titulos(v)) { const x = P.precio(h, p.ticker, d, tol); if (!x || (x.c === 'USD' && !f)) return null; t += p.qty * x.p * (x.c === 'USD' ? f : 1); } return r2(t); }

const no = (motivo, x = {}) => ({ ok: false, motivo, ...x });
function cambia(v, date, dir, usd, fx) { const k = v.costos.cambioPct / 100; pon(v, { kind: 'cambio', dir, acc: CUENTA, usd, amt: r2(usd * fx * (dir === 'mxn2usd' ? 1 + k : 1 - k)), date }); }
// o: { fecha, ticker, precio, cur, fx, y una de: qty, monto (pesos, con costos incluidos) }
export function compra(v, o) {
  const { fecha, ticker, precio, cur = 'MXN', fx } = o, k = v.costos.comisionPct / 100, e = v.costos.cambioPct / 100, c = caja(v), usd = cur === 'USD'; if (!(precio > 0)) return no('sinPrecio'); if (usd && !(fx > 0)) return no('sinDolar');
  let qty = o.qty; if (qty == null) { const en = usd ? o.monto / fx / (c.usd >= o.monto / fx ? 1 : 1 + e) : o.monto; qty = en / (precio * (1 + k)); } if (v.costos.enteros) qty = Math.floor(qty + 1e-9); if (!(qty > 0) || !Number.isFinite(qty)) return no(v.costos.enteros ? 'noAlcanzaUno' : 'sinCantidad');
  const neto = usd ? qty * precio : r2(qty * precio), com = usd ? neto * k : r2(neto * k), total = neto + com;
  if (usd) { const corto = total - c.usd; if (corto > 1e-6) { const pesos = corto * fx * (1 + e); if (pesos > c.mxn + CENT) return no('falta', { falta: r2(pesos - c.mxn), necesita: r2(total * fx), hay: r2(c.mxn + c.usd * fx) }); cambia(v, fecha, 'mxn2usd', corto, fx); } pon(v, { kind: 'compra', cur, acc: CUENTA, ticker, qty, usd: neto, feeUSD: com, fx, date: fecha }); }
  else { const corto = total - c.mxn; if (corto > CENT) { const u = fx > 0 ? corto / (fx * (1 - e)) : Infinity; if (u > c.usd + 1e-6) return no('falta', { falta: r2(fx > 0 ? corto - c.usd * fx * (1 - e) : corto), necesita: r2(total), hay: r2(c.mxn + (fx > 0 ? c.usd * fx : 0)) }); cambia(v, fecha, 'usd2mxn', u, fx); } pon(v, { kind: 'compra', acc: CUENTA, ticker, qty, amt: neto, fee: com, date: fecha }); }
  return { ok: true, qty, precio, cur, fx: fx ?? null, comision: r2(com * (usd ? fx : 1)), total: r2(total * (usd ? fx : 1)) };
}
// o: { fecha, ticker, precio, cur, fx, y una de: qty, monto (pesos antes de costos), fraccion }
export function vende(v, o) {
  const { fecha, ticker, precio, cur = 'MXN', fx } = o, p = titulos(v).find(x => x.ticker === ticker), usd = cur === 'USD', k = v.costos.comisionPct / 100; if (!p) return no('sinTitulos', { hay: 0 }); if (!(precio > 0)) return no('sinPrecio'); if (usd && !(fx > 0)) return no('sinDolar'); if (p.cur !== cur) return no('otraMoneda');
  let qty = o.qty ?? (o.fraccion != null ? p.qty * o.fraccion : o.monto / (precio * (usd ? fx : 1))); if (v.costos.enteros && o.fraccion !== 1) qty = Math.floor(qty + 1e-9); if (!(qty > 0) || !Number.isFinite(qty)) return no('sinCantidad'); if (qty > p.qty + 1e-6) return no('sinTitulos', { hay: p.qty, falta: qty - p.qty }); qty = Math.min(qty, p.qty);
  const neto = usd ? qty * precio : r2(qty * precio), com = usd ? neto * k : r2(neto * k); pon(v, { kind: 'venta', acc: CUENTA, ticker, qty, date: fecha, ...(usd ? { cur, usd: neto, feeUSD: com, fx } : { amt: neto, fee: com }) }); return { ok: true, qty, precio, cur, fx: fx ?? null, comision: r2(com * (usd ? fx : 1)), total: r2((neto - com) * (usd ? fx : 1)) };
}
// Dinero que entra de fuera. politica: 'efectivo' (se queda ahí) o 'proporcional' (se reparte entre lo que ya hay)
export function aporta(v, { fecha, monto, politica = 'efectivo', h = null }) {
  pon(v, { kind: 'transfer', sub: 'inversion', acc: FUERA, to: CUENTA, amt: monto, date: fecha }); if (politica === 'proporcional') { v.espera.push({ fecha, monto }); alDia(v, h, fecha); } return { ok: true };
}
// Reparte los aportes que esperan, con precios del día del aporte o del primero que llegue después. Comprar con uno anterior sería usar un precio que ya no existía
export const ESPERA = 10;
export function alDia(v, h, hasta) {
  for (const p of [...v.espera]) {
    const quita = () => { v.espera = v.espera.filter(x => x !== p); }, ts = titulos(v); if (!ts.length) { quita(); continue; } const dias = ts.map(x => h.precios[x.ticker]?.find(r => r.d >= p.fecha)?.d); let d = dias.every(Boolean) ? dias.sort().at(-1) : null; if (d && d < v.fecha) d = v.fecha; const tope = C.addDays(p.fecha, ESPERA);
    if (!d || d > hasta || d > tope) { if ((d && d > tope) || hasta > tope) { quita(); v.avisos.push({ tipo: 'sinPrecio', fecha: p.fecha, texto: 'Un aporte se quedó en efectivo: faltaba un precio de esos días.' }); } continue; }
    quita(); const l = conPrecio(v, h, d); if (!l?.length) { v.avisos.push({ tipo: 'sinPrecio', fecha: p.fecha, texto: 'Un aporte se quedó en efectivo: faltaba un precio de esos días.' }); continue; } const t = sum(l, x => x.v); for (const x of l) compra(v, { fecha: d, ticker: x.ticker, precio: x.precio, cur: x.cur, fx: x.fx, monto: Math.min(p.monto * x.v / t, caja(v).mxn) });
  }
}
function conPrecio(v, h, d, tol = 7) { const f = P.dolar(h, d, tol)?.p, out = []; for (const p of titulos(v)) { const x = P.precio(h, p.ticker, d, tol, p.cur); if (!x || (x.c === 'USD' && !f)) return null; out.push({ ticker: p.ticker, qty: p.qty, precio: x.p, cur: x.c, fx: f, v: p.qty * x.p * (x.c === 'USD' ? f : 1) }); } return out; }
// Dinero que sale: primero pesos, luego dólares y, si no alcanza, vende de todo en la misma proporción. Lo que no se pueda cubrir queda dicho
export function retira(v, { fecha, monto, h }) {
  const e = v.costos.cambioPct / 100, k = v.costos.comisionPct / 100, falta = () => monto - caja(v).mxn, f = P.dolar(h, fecha, 7)?.p;
  const deUsd = () => { const u = caja(v).usd; if (falta() > CENT && u > CENT && f) cambia(v, fecha, 'usd2mxn', Math.min(u, (falta() + .01) / (f * (1 - e))), f); }; deUsd();
  if (falta() > CENT) { const l = conPrecio(v, h, fecha); if (l?.length) { const t = sum(l, x => x.v * (1 - k) * (x.cur === 'USD' ? 1 - e : 1)), q = Math.min(1, (falta() + .02) / t); for (const x of l) { const ent = v.costos.enteros; v.costos.enteros = false; vende(v, { fecha, ticker: x.ticker, precio: x.precio, cur: x.cur, fx: x.fx, fraccion: q }); v.costos.enteros = ent; } deUsd(); } else if (l === null) v.avisos.push({ tipo: 'sinPrecio', fecha, texto: 'Para un retiro había que vender y faltaba un precio ese día.' }); }
  const sale = r2(Math.min(monto, caja(v).mxn)), corto = r2(monto - sale); if (sale > 0) pon(v, { kind: 'transfer', sub: 'retiro_capital', acc: CUENTA, to: FUERA, amt: sale, date: fecha }); if (corto > .01) { v.noCubierto = r2(v.noCubierto + corto); v.avisos.push({ tipo: 'noCubierto', fecha, monto: corto, texto: `Faltaron $${corto} para un retiro.` }); } return { ok: corto <= .01, sale, falta: corto };
}
// porTitulo: antes de retención, en su moneda. retencionPct: lo que se retuvo
export function dividendo(v, { fecha, ticker, porTitulo, cur = 'MXN', fx, retencionPct = 0, qty = null }) {
  const q = qty ?? titulos(v).find(x => x.ticker === ticker)?.qty ?? 0; if (!(q > 0) || !(porTitulo > 0)) return { ok: false }; const g = q * porTitulo, ret = g * retencionPct / 100; pon(v, { kind: 'dividendo', acc: CUENTA, ticker, date: fecha, ...(cur === 'USD' ? { cur, usd: g, feeUSD: ret, fx } : { amt: r2(g - ret) }) }); return { ok: true, monto: r2((g - ret) * (cur === 'USD' ? fx || 0 : 1)) };
}
