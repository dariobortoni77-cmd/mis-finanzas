// Motor contable de Mis finanzas.
// Todo cálculo de saldos, patrimonio y disponible vive aquí, con fórmulas
// explícitas y sin IA. Funciona en el navegador y en Node (pruebas).

// ---------- Utilidades de fecha y dinero ----------
import * as CA from './campos.js';
export { datosDe as camposDe, conRenglon, necesitaVerificar } from './campos.js';
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const todayStr = () => ymd(new Date());
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
export const monthOf = s => s.slice(0, 7);
export const daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const monthStart = ym => ym + '-01';
export const monthEnd = ym => ym + '-' + pad(daysInMonth(ym));
export const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
export const nextMonth = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
// Días de calendario entre dos fechas. En UTC no hay horario de verano que redondear y no se crean objetos
const dia = s => { const [y, m, d] = s.split('-'); return Date.UTC(+y, m - 1, +d); };
export const diffDays = (a, b) => Math.round((dia(b) - dia(a)) / 864e5);
export const r2 = n => Math.round(n * 100) / 100;
let _last = 0;
// Reloj estrictamente creciente: ordena cambios aunque ocurran en el mismo milisegundo
export const now = () => (_last = Math.max(Date.now(), _last + 1));
// Al importar se crean cientos en el mismo milisegundo: dentro de uno no se repite ninguno. Dos movimientos con el mismo id se unirían en uno al sincronizar
let uidMs = 0; const uidYa = new Set();
export const uid = () => { const t = Date.now(); if (t !== uidMs) { uidMs = t; uidYa.clear(); } let r; do r = Math.random().toString(36).slice(2, 7); while (uidYa.has(r)); uidYa.add(r); return t.toString(36) + r; };

// ---------- Catálogos ----------
export const BLOCKS = {
  cotidiano: 'Dinero cotidiano',
  ahorro: 'Ahorro personal',
  patrimonio: 'Capital patrimonial',
  negocio: 'Negocio propio'   // separado: no es capital patrimonial ni dinero personal
};

export const ACC_TYPES = {
  debito: 'Cuenta de débito',
  credito: 'Tarjeta de crédito',
  efectivo: 'Efectivo',
  ahorro: 'Ahorro / inversión con rendimiento',
  inversion: 'Casa de bolsa',
  negocio: 'Participación en negocio',
  otro: 'Otro activo'
};

// clase: n = necesario, d = discrecional
export const EXPENSE_CATS = [
  ['Comida', 'n'], ['Restaurantes', 'd'], ['Salidas y bares', 'd'], ['Gasolina', 'n'],
  ['Transporte', 'n'], ['Gimnasio', 'n'], ['Entrenamiento', 'n'], ['Suplementos', 'n'],
  ['Competencias', 'd'], ['Equipo deportivo', 'd'], ['Cuidado personal', 'n'], ['Ropa', 'd'],
  ['Viajes', 'd'], ['Suscripciones', 'd'], ['Celular', 'n'], ['Compras personales', 'd'],
  ['Entretenimiento', 'd'], ['Salud', 'n'], ['Educación', 'n'], ['Regalos', 'd'], ['Otros gastos', 'd'],
  ['Deporte', 'n'], ['Hogar', 'n']
];
export const INCOME_CATS = ['Sueldo', 'Apoyo familiar', 'Negocio – sueldo', 'Negocio – utilidades', 'Otros ingresos'];

// Subtipos de transferencia (no son ingreso ni gasto)
export const TRANSFER_SUBS = {
  general: 'Transferencia',
  pago_tarjeta: 'Pago de tarjeta',
  deposito_efectivo: 'Depósito de efectivo',
  ahorro: 'Ahorro',
  inversion: 'Aportación a inversión',
  retiro_rend: 'Retiro de rendimientos',
  retiro_capital: 'Retiro de capital',
  negocio_aport: 'Aportación de capital al negocio',
  negocio_prest: 'Préstamo al negocio',
  negocio_dev: 'Devolución del negocio'
};

export const KIND_LABEL = {
  gasto: 'Gasto', ingreso: 'Ingreso', transfer: 'Transferencia', rendimiento: 'Rendimiento',
  reembolso: 'Reembolso', compra: 'Compra de inversión', venta: 'Venta de inversión',
  dividendo: 'Dividendo', ajuste: 'Ajuste de saldo', posicion: 'Posición inicial', cambio: 'Cambio de moneda', comision: 'Comisión'
};

// ---------- Estado ----------
// Vive aparte (no en settings) para que un dispositivo con una versión anterior lo conserve sin entenderlo
export const emptyWealth = () => ({ refs: [], reserves: [], products: [], cfg: {}, plans: [], limits: [], journal: [], cards: [], insts: [] });
export function emptyState() {
  return {
    v: 1,
    setupDone: false,
    resetAt: 0,          // última vez que se borró o restauró todo: esa versión manda al sincronizar
    stamps: {},          // hora del último cambio de cada sección de configuración
    created: todayStr(),
    settings: { privacy: false, defaultAcc: null, savingsTarget: null, smallTicket: 200 },
    catClass: Object.fromEntries(EXPENSE_CATS),
    customCats: [],
    accounts: [],
    tx: [],
    review: [],          // frases del atajo por revisar
    recurring: [],
    budgets: {},
    prices: {},          // TICKER -> {price, cur, date}
    fx: {},              // 'USD' -> {rate, date}
    assets: {},          // TICKER -> {name, cls, cur}
    etfWeights: {},      // ETF -> {TICKER: {pct, date}}
    goals: [],
    learn: {},           // palabra -> {cat, acc}
    log: [],
    wealth: emptyWealth() // capital de referencia, reservas, instrumentos y parámetros del motor de rendimientos
  };
}

// ¿Este gasto es indispensable? Manda lo que marcaste en él; si no, la clase de su categoría
export const esNec = (s, t) => (t.ess ? t.ess === 'n' : s.catClass[t.cat] === 'n');
export const liveTx = s => unaVez(s, 'vivos', () => s.tx.filter(t => !t.del), l => l.slice());
// Lo que se vende, se gasta o está programado DENTRO de tu negocio no es tuyo: tuyo es lo que te pagas y entra a una cuenta personal. Sirve para movimientos y fijos
// Una tarjeta es tuya aunque la uses para el negocio, salvo que digas que la paga el negocio (paga: 'negocio'): entonces ni su deuda ni sus compras son tuyas
export const delNegocio = a => a?.block === 'negocio' && (a.type !== 'credito' || a.paga === 'negocio');
export const esMio = (s, x) => !delNegocio(accById(s, x.acc));
const accById = (s, id) => s.accounts.find(a => a.id === id);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const blockOf = (s, id) => accById(s, id)?.block;

// ---------- Saldos ----------
// Efecto de cada tipo de movimiento sobre el efectivo de las cuentas.
// Las tarjetas de crédito llevan saldo negativo = deuda.
export function txEffects(t) {
  const e = [];
  if (t.cur === 'USD' && ['compra', 'venta', 'dividendo', 'comision'].includes(t.kind)) return e; // se mueve el efectivo en USD
  if (t.kind === 'cambio') return [[t.acc, t.dir === 'mxn2usd' ? -t.amt : t.amt]];
  if (t.kind === 'transfer' && t.usd > 0) return t.usdAt === 'to' ? [[t.acc, -t.amt]] : [[t.to, t.amt]];
  switch (t.kind) {
    case 'gasto': e.push([t.acc, -t.amt]); break;
    case 'ingreso': case 'rendimiento': case 'reembolso': case 'dividendo': e.push([t.acc, t.amt]); break;
    case 'transfer': e.push([t.acc, -t.amt], [t.to, t.amt]); break;
    case 'compra': e.push([t.acc, -(t.amt + (t.fee || 0))]); break;
    case 'venta': e.push([t.acc, t.amt - (t.fee || 0)]); break;
    case 'ajuste': e.push([t.acc, t.amt]); break; // amt con signo
    // 'posicion': inversión que ya tenías; no mueve efectivo
  }
  return e;
}

// Dibujar Inicio pedía los mismos saldos más de cien veces. Mientras dura UN dibujo, y solo para tus datos reales (no para copias de una simulación),
// se calculan una vez por fecha. Al terminar se olvida: nunca queda un saldo viejo guardado
let memo = null;
export const enUnDibujo = (s, f) => { if (memo) return f(); memo = { s, m: new Map() }; try { return f(); } finally { memo = null; } };
const unaVez = (s, k, f, copia) => { if (memo?.s !== s) return f(); const n = `${k}|${s.tx.length}|${s.accounts.length}`; if (!memo.m.has(n)) memo.m.set(n, f()); return copia(memo.m.get(n)); };
export const balances = (s, upTo = null) => unaVez(s, 'saldos|' + upTo, () => saldos(s, upTo), b => ({ ...b }));
// El saldo de UNA cuenta en muchas fechas: mismo orden y mismo redondeo que balances(), sin recorrer las demás cuentas cada vez
export function saldoDe(s, acc, txs = liveTx(s)) { const l = []; for (const t of txs) for (const [id, v] of txEffects(t)) if (id === acc) l.push([t.date, v]); return d => { let b = 0; for (const [f, v] of l) if (!d || f <= d) b = r2(b + v); return b; }; }
function saldos(s, upTo) {
  const b = Object.fromEntries(s.accounts.map(a => [a.id, 0]));
  for (const t of liveTx(s)) {
    if (upTo && t.date > upTo) continue;
    for (const [id, v] of txEffects(t)) if (id in b) b[id] = r2(b[id] + v);
  }
  return b;
}

// ---------- Inversiones (posiciones por costo promedio) ----------
// En pesos: costo promedio en MXN (como antes). En dólares (t.cur === 'USD'):
//  - el efectivo en USD de cada casa de bolsa es la posición 'USD';
//  - comprar, vender, cobrar dividendos, pagar comisiones, cambiar o depositar/retirar dólares es UN registro;
//  - cada posición lleva su costo en USD (siempre que se conozca) y en MXN solo si se conoce el tipo de cambio de origen;
//  - "base" = valor al registrarla o al comprarla (USD y MXN), para separar desde entonces el efecto del precio y el cambiario.
export const CASH_USD = 'USD';
const r6 = n => +(+n).toFixed(6);
const USD_KINDS = ['compra', 'venta', 'dividendo', 'comision'];
const touchesUsd = t => (t.cur === 'USD' && (USD_KINDS.includes(t.kind) || t.kind === 'posicion')) || t.kind === 'cambio' || (t.kind === 'transfer' && t.usd > 0);
// Dólares en efectivo que mueve un registro, y en qué cuenta
export function usdDelta(t) {
  const fee = t.feeUSD || 0, at = (usd, acc = t.acc) => ({ acc, usd });
  if (t.kind === 'cambio') return at(t.dir === 'mxn2usd' ? t.usd : -t.usd);
  if (t.kind === 'transfer') return t.usd > 0 ? (t.usdAt === 'to' ? at(t.usd, t.to) : at(-t.usd)) : null;
  if (t.cur !== 'USD') return null;
  return t.kind === 'compra' ? at(-(t.usd + fee)) : t.kind === 'comision' ? at(-t.usd) : t.kind === 'venta' || t.kind === 'dividendo' ? at(t.usd - fee) : null;
}
export const holdings = (s, upTo = null) => unaVez(s, 'posiciones|' + upTo, () => posiciones(s, upTo), h => structuredClone(h));
function posiciones(s, upTo) {
  const h = {};
  const txs = liveTx(s).filter(t => (['compra', 'venta', 'dividendo', 'posicion'].includes(t.kind) || touchesUsd(t)) && (!upTo || t.date <= upTo))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'posicion' ? -1 : 0) - (b.kind === 'posicion' ? -1 : 0) || a.ts - b.ts);
  // Una fila por inversión Y casa de bolsa. La primera conserva la clave de siempre (VOO); las demás llevan su cuenta (VOO@cuenta)
  const rowAt = {}, id = (k, acc) => k + '|' + acc;
  const get = (k, acc) => rowAt[id(k, acc)] ||= h[h[k] ? k + '@' + acc : k] = { key: h[k] ? k + '@' + acc : k, ticker: k, acc, qty: 0, cost: 0, realized: 0, dividends: 0, fees: 0, buys: 0, sells: 0, history: [], sold: [], huecos: [], debe: 0,
    usd: { any: false, cost: 0, costKnown: true, base: 0, baseMxn: 0, baseKnown: true, realized: 0, realizedKnown: true, dividends: 0, fees: 0, rsAsset: 0, rsFx: 0, rsKnown: true } };
  // Quita la fracción f de una posición en USD y devuelve su costo y su base
  const take = (p, f) => {
    const u = p.usd; f = Math.min(1, Math.max(0, f));
    const part = { usd: r6(u.cost * f), costKnown: u.costKnown, mxn: p.costPending ? null : r2(p.cost * f), base: r6(u.base * f), baseMxn: u.baseKnown ? r2(u.baseMxn * f) : null };
    u.cost = r6(u.cost - part.usd); u.base = r6(u.base - part.base);
    if (part.mxn != null) p.cost = r2(p.cost - part.mxn);
    if (part.baseMxn != null) u.baseMxn = r2(u.baseMxn - part.baseMxn);
    return part;
  };
  const add = (p, usdCost, costKnown, mxnCost, base, baseMxn) => {
    const u = p.usd; u.any = true;
    u.cost = r6(u.cost + usdCost); if (!costKnown) u.costKnown = false;
    if (mxnCost == null) p.costPending = true; else p.cost = r2(p.cost + mxnCost);
    u.base = r6(u.base + base);
    if (baseMxn == null) u.baseKnown = false; else u.baseMxn = r2(u.baseMxn + baseMxn);
  };
  // Resultado realizado desde la base, separado en precio y tipo de cambio (mxnIn = pesos que se obtuvieron)
  const realizeSince = (p, mxnIn, part, fx) => {
    if (!(fx > 0) || part.baseMxn == null || mxnIn == null) { p.usd.rsKnown = false; return; }
    p.usd.rsFx = r2(p.usd.rsFx + part.base * fx - part.baseMxn);
    p.usd.rsAsset = r2(p.usd.rsAsset + mxnIn - part.base * fx);
  };
  // Registros viejos: antes se podía vender (o gastar dólares) desde una casa lo que estaba en otra. Esos títulos se toman
  // de las demás en ese momento, para que el total siempre cuadre. Con los dólares, que sí pueden quedar un tiempo en
  // negativo por fechas en desorden, solo se toma lo que a la cuenta le falta al final.
  const lack = {}, plus = (k, acc, n) => { lack[id(k, acc)] = (lack[id(k, acc)] || 0) + n; };
  for (const t of txs) {
    if (t.kind === 'posicion' && t.ticker === CASH_USD) plus(CASH_USD, t.acc, t.qty);
    const d = usdDelta(t); if (d) plus(CASH_USD, d.acc, d.usd);
  }
  const bring = (p, want) => {
    const cash = p.ticker === CASH_USD; let x = want - p.qty; if (cash) x = Math.min(x, -(lack[id(p.ticker, p.acc)] || 0)); if (!(x > 1e-6)) return null;
    const tr = { q: 0, mxn: 0, usd: 0 }; // lo que se tomó y lo que había costado
    for (const o of Object.values(h)) {
      if (x <= 1e-9) break; if (o === p || o.ticker !== p.ticker || !(o.qty > 0)) continue;
      const q = Math.min(o.qty, x), f = q / o.qty, a = o.usd, b = p.usd, paga = cash && p.debe > 0 ? Math.min(p.debe, q) / q : 0, mv = (from, to, k, r) => { const v = r(from[k] * f); from[k] = r(from[k] - v); to[k] = r(to[k] + v * (1 - paga)); }; p.debe = r6(p.debe - paga * q);
      tr.q = r6(tr.q + q); tr.mxn += o.cost * f; tr.usd += a.cost * f; mv(o, p, 'cost', r2); mv(a, b, 'cost', r6); mv(a, b, 'base', r6); mv(a, b, 'baseMxn', r2);
      b.any ||= a.any; b.costKnown &&= a.costKnown; b.baseKnown &&= a.baseKnown; if (o.costPending) p.costPending = true;
      o.qty = +(o.qty - q).toFixed(8); p.qty = +(p.qty + q).toFixed(8); x -= q; if (cash) lack[id(p.ticker, p.acc)] += q;
    }
    return tr.q > (cash ? .005 : 1e-6) ? tr : null;
  };
  const cashOf = acc => { const c = get(CASH_USD, acc); c.usd.any = true; return c; };
  // Dólares que salen sin que hubiera suficientes a esa fecha: no se sabe cuántos pesos costaron. Nunca se toman como gratis
  const spend = (t, usd) => {
    const c = cashOf(t.acc), tr = bring(c, usd); if (tr) c.huecos.push({ tipo: 'usdCasa', id: t.id, date: t.date, acc: t.acc, kind: t.kind, ticker: t.ticker || CASH_USD, falta: tr.q, tenia: r6(c.qty - tr.q) }); const falta = r6(usd - Math.max(0, c.qty)), part = take(c, c.qty > 0 ? usd / c.qty : 1); c.qty = r6(c.qty - usd);
    if (falta > .005) { part.mxn = part.baseMxn = null; c.debe = r6(c.debe + falta); c.huecos.push({ tipo: 'usd', id: t.id, date: t.date, acc: t.acc, kind: t.kind, ticker: t.ticker || CASH_USD, falta, tenia: r6(usd - falta) }); }
    return { c, part, tr };
  };
  // Dólares que entran. Los que tapan un faltante anterior ya se gastaron: sus pesos no son costo de los que quedan
  const entra = (c, usd, mxn) => { const paga = Math.min(c.debe, usd), f = usd > 0 ? 1 - paga / usd : 1; c.debe = r6(c.debe - paga); add(c, r6(usd * f), true, mxn == null ? (f > 0 ? null : 0) : r2(mxn * f), r6(usd * f), mxn == null ? (f > 0 ? null : 0) : r2(mxn * f)); c.qty = r6(c.qty + usd); };
  // Títulos vendidos que no estaban registrados: esa parte no tiene costo conocido y no se cuenta como ganancia
  const vende = (p, t, q, net) => { const falta = +(t.qty - q).toFixed(8); if (!(falta > 1e-6)) return net; const suyo = net * q / t.qty; p.realizedPending = true; p.usd.rsKnown = false; p.huecos.push({ tipo: 'titulos', id: t.id, date: t.date, acc: t.acc, kind: t.kind, ticker: p.ticker, falta, tenia: q, cur: t.cur === 'USD' ? 'USD' : 'MXN', amt: r2(net - suyo), fx: t.fx > 0 ? t.fx : null }); return suyo; };
  // Títulos que salieron de otra casa, o una venta idéntica a otra: el total cuadra, pero la ganancia no está demostrada. Se aparta; una pérdida sí se cuenta
  const vistas = new Set(), exceso = (rep, tr, q, net, costo, suyo) => (rep ? Math.max(0, net - costo) : tr && q > 0 ? Math.max(0, net * tr.q / q - suyo) : 0);
  const repetida = t => { if (t.otra) return false; const k = [t.date, t.ticker, t.acc, t.qty, t.kind, t.usd, t.kind === 'venta' && t.cur === 'USD' ? '' : t.amt].join('|'), ya = vistas.has(k); vistas.add(k); return ya; }; // la que ya confirmaste no cuenta en ningún orden
  const duda = (p, t, q, tr, rep, mxn) => {
    if (!tr && !rep) return; p.realizedPending = true; p.usd.rsKnown = false; const x = { id: t.id, date: t.date, acc: t.acc, kind: t.kind, ticker: p.ticker };
    if (tr) p.huecos.push({ ...x, tipo: 'casa', falta: tr.q, tenia: r6(q - tr.q), mxn: rep ? 0 : r2(mxn) }); if (rep) p.huecos.push({ ...x, tipo: 'repetida', falta: 0, tenia: q, mxn: r2(mxn) });
  };
  // La app no guarda la hora. Si en un mismo día algo sale antes de que entre, se toma el orden en que sí alcanza
  const tengo = (k, acc) => rowAt[id(k, acc)]?.qty || 0, corto = t => { if (t.kind === 'venta' && tengo(t.ticker, t.acc) < t.qty - 1e-6) return true; const d = usdDelta(t); return !!d && d.usd < 0 && tengo(CASH_USD, d.acc) < -d.usd - .005; };
  const dias = new Map(); for (const t of txs) dias.has(t.date) ? dias.get(t.date).push(t) : dias.set(t.date, [t]);
  const enOrden = function* () { for (const l of dias.values()) while (l.length) { const i = l.length > 1 ? l.findIndex(t => !corto(t)) : 0; yield l.splice(Math.max(0, i), 1)[0]; } };
  for (const t of enOrden()) {
    const fx = t.fx > 0 ? t.fx : null;
    if (t.kind === 'cambio' || t.kind === 'transfer') {
      // Pesos ↔ dólares: el tipo de cambio efectivo es pesos / dólares, una sola conversión
      const inUsd = t.kind === 'cambio' ? t.dir === 'mxn2usd' : t.usdAt === 'to';
      const acc = t.kind === 'cambio' ? t.acc : inUsd ? t.to : t.acc;
      const c = cashOf(acc); c.history.push(t);
      if (inUsd) entra(c, t.usd, t.amt);
      else {
        // Convertir dólares es venderlos: si eran de otra casa o la conversión es idéntica a otra, su ganancia también espera
        const { part, tr } = spend(t, t.usd), rep = t.kind === 'cambio' && repetida(t) && part.mxn != null, aparte = part.mxn == null ? 0 : r2(exceso(rep, tr, t.usd, t.amt, part.mxn, tr?.mxn));
        if (tr || rep) { c.realizedPending = true; c.usd.rsKnown = false; } if (tr) c.huecos.at(-1).mxn = rep ? 0 : aparte; if (rep) c.huecos.push({ id: t.id, date: t.date, acc: t.acc, kind: t.kind, ticker: CASH_USD, tipo: 'repetida', falta: 0, tenia: t.usd, mxn: aparte });
        if (part.mxn != null) { const res = r2(t.amt - part.mxn - aparte); c.realized = r2(c.realized + res); c.sold.push({ id: t.id, date: t.date, res }); } else c.realizedPending = true;
        realizeSince(c, t.amt, part, t.amt / t.usd);
      }
      continue;
    }
    const k = t.ticker || CASH_USD;
    // Un dividendo cobrado en otra cuenta es de la inversión que lo pagó
    const p = (t.kind === 'dividendo' && !rowAt[id(k, t.acc)] && Object.values(h).find(x => x.ticker === k)) || get(k, t.acc);
    p.history.push(t); const vende1 = t.kind === 'venta', tr = vende1 ? bring(p, t.qty) : null, rep = vende1 && repetida(t);
    if (t.cur === 'USD') {
      const u = p.usd; u.any = true;
      const fee = t.feeUSD || 0;
      if (t.kind === 'posicion') {
        if (k === CASH_USD) p.debe = r6(p.debe - Math.min(p.debe, t.qty)); p.qty = r6(p.qty + t.qty);
        add(p, t.costUSD > 0 ? t.costUSD : 0, t.costUSD > 0, t.cost > 0 ? t.cost : null, t.valIniUSD || 0, t.valIni > 0 ? t.valIni : null);
      } else if (t.kind === 'compra') {
        // Se paga con el efectivo en USD de la cuenta: el costo incluye la comisión; no es gasto personal
        const tot = r6(t.usd + fee);
        const { part } = spend(t, tot);
        p.qty = r6(p.qty + t.qty);
        add(p, tot, true, part.mxn, tot, part.baseMxn);
        u.fees = r2(u.fees + fee); p.buys++;
      } else if (t.kind === 'venta') {
        // Solo la diferencia contra el costo promedio es ganancia; el resto es recuperación de capital
        const q = Math.min(t.qty, p.qty), f = p.qty > 0 ? q / p.qty : 0, total = r6(t.usd - fee), net = vende(p, t, q, total);
        const part = take(p, f);
        p.qty = r6(p.qty - q); if (p.qty <= 1e-8) p.qty = 0;
        if (part.costKnown) u.realized = r2(u.realized + net - part.usd - exceso(rep, tr, q, net, part.usd, tr?.usd)); else u.realizedKnown = false;
        const cam = fx || s.fx.USD?.rate || 0, aparte = exceso(rep && q > 0, tr, q, net * cam, part.mxn ?? part.usd * cam, part.mxn != null ? tr?.mxn : (tr?.usd || 0) * cam); duda(p, t, q, tr, rep && q > 0, aparte);
        if (fx && part.mxn != null) { const res = r2(net * fx - part.mxn - aparte); p.realized = r2(p.realized + res); p.sold.push({ id: t.id, date: t.date, res }); } else p.realizedPending = true;
        realizeSince(p, fx ? net * fx : null, part, fx);
        entra(cashOf(t.acc), total, fx ? r2(total * fx) : null);
        u.fees = r2(u.fees + fee); p.sells++;
      } else if (t.kind === 'dividendo') {
        // Dividendo neto de retención: entra al efectivo en USD
        const net = r6(t.usd - fee);
        u.dividends = r2(u.dividends + net); if (fx) p.dividends = r2(p.dividends + net * fx);
        entra(cashOf(t.acc), net, fx ? r2(net * fx) : null);
      } else if (t.kind === 'comision') {
        const { c, part } = spend(t, t.usd);
        c.usd.fees = r2(c.usd.fees + t.usd);
        realizeSince(c, 0, part, fx);
      }
      continue;
    }
    if (t.kind === 'posicion') {
      // Costo conocido: costo histórico. Desconocido: se usa el valor al registrarla y se marca pendiente.
      p.qty += t.qty; p.cost = r2(p.cost + (t.cost > 0 ? t.cost : (t.valIni || 0)));
      if (!(t.cost > 0)) p.costPending = true;
    } else if (t.kind === 'compra') {
      p.qty += t.qty; p.cost = r2(p.cost + t.amt + (t.fee || 0)); p.fees = r2(p.fees + (t.fee || 0)); p.buys++;
      // Compra en pesos de una posición que también tiene títulos en dólares: su base sube igual, no es ganancia
      if (p.usd.any && p.usd.baseKnown) { p.usd.baseMxn = r2(p.usd.baseMxn + t.amt + (t.fee || 0)); p.usd.rsKnown = false; }
    } else if (t.kind === 'venta') {
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      const q = Math.min(t.qty, p.qty);
      const basis = r2(avg * q), net = vende(p, t, q, t.amt - (t.fee || 0)), aparte = r2(exceso(rep && q > 0, tr, q, net, basis, tr?.mxn));
      duda(p, t, q, tr, rep && q > 0, aparte); p.realized = r2(p.realized + net - basis - aparte);
      if (p.costPending) p.realizedPending = true; // costo original desconocido: el resultado solo es desde que la registraste
      p.sold.push({ id: t.id, date: t.date, res: r2(net - basis - aparte) });
      p.cost = r2(p.cost - basis); p.qty = +(p.qty - q).toFixed(8); p.fees = r2(p.fees + (t.fee || 0)); p.sells++;
      if (p.qty <= 1e-8) { p.qty = 0; p.cost = 0; }
    } else {
      p.dividends = r2(p.dividends + t.amt);
    }
  }
  for (const p of Object.values(h)) {
    if (!p.huecos.length) delete p.huecos; delete p.debe; // solo se ven cuando algo no cuadra
    const isCash = p.ticker === CASH_USD && p.usd.any;
    p.avg = p.qty > 0 ? p.cost / p.qty : 0; // MXN por título
    const pr = isCash ? { price: 1, cur: 'USD', date: s.fx.USD?.date || null } : s.prices[p.ticker];
    const cur = isCash ? 'USD' : pr?.cur || s.assets[p.ticker]?.cur || (p.usd.any ? 'USD' : 'USD');
    const fx = cur === 'MXN' ? 1 : s.fx[cur]?.rate;
    p.cur = cur;
    p.priceDate = pr?.date || null;
    p.price = pr?.price ?? null;
    p.value = (pr && fx) ? r2(p.qty * pr.price * fx) : null; // null = sin precio confirmado
    p.unrealized = p.value == null || p.costPending ? null : r2(p.value - p.cost);
    p.pct = p.value == null || !p.cost || p.costPending ? null : (p.value - p.cost) / p.cost;
    // Dólares: separa el rendimiento del activo del efecto del tipo de cambio
    const u = p.usd;
    if (u.any && cur === 'USD' && pr) {
      u.price = pr.price; u.value = r2(p.qty * pr.price); u.fx = fx || null;
      u.avg = u.costKnown && p.qty ? u.cost / p.qty : null;
      u.pnl = u.costKnown ? r2(u.value - u.cost) : null;                        // no realizada en USD
      u.pnlPct = u.costKnown && u.cost ? u.pnl / u.cost : null;
      u.sinceAsset = u.sinceFx = u.histFx = null;
      if (fx && u.baseKnown && u.rsKnown) {
        // Desde la base (al registrarla o comprarla); suman exactamente el cambio en pesos
        const baseNow = r2(u.base * fx);
        u.sinceAsset = r2(p.value - baseNow + u.rsAsset);
        u.sinceFx = r2(baseNow - u.baseMxn + u.rsFx);
      }
      // Histórico en pesos solo si se conoce el tipo de cambio de origen
      if (fx && u.costKnown && !p.costPending) u.histFx = r2(u.cost * fx - p.cost);
    }
  }
  return h;
}
// La fila de una inversión en una casa de bolsa
export const heldAt = (h, tk, accId) => Object.values(h).find(p => p.ticker === tk && p.acc === accId) || null;
// Una inversión sumando todas las casas donde la tienes; la cuenta es la que más títulos tiene
export function heldAll(h, tk) {
  const l = Object.values(h).filter(p => p.ticker === tk && p.qty > 0).sort((a, b) => b.qty - a.qty); if (l.length < 2) return l[0] || null;
  const add = f => l.reduce((x, p) => x + f(p), 0), pend = l.some(p => p.costPending), value = l.some(p => p.value == null) ? null : r2(add(p => p.value)), cost = r2(add(p => p.cost)), qty = r6(add(p => p.qty));
  return { ...l[0], qty, cost, value, costPending: pend, avg: cost / qty, unrealized: value == null || pend ? null : r2(value - cost), usd: { ...l[0].usd, any: l.some(p => p.usd.any) }, rows: l };
}
// Salidas que no cuadran a su fecha: ventas de títulos que no estaban registrados y operaciones con dólares que todavía no entraban.
// También títulos o dólares que se tomaron de otra casa de bolsa y ventas idénticas (t.otra: ya dijiste que son dos).
// Pasa si se borra o se cambia una compra ya vendida, o si dos dispositivos registran la misma venta. Solo se avisa: nada se corrige solo
export const huecos = (s, upTo = null) => Object.values(holdings(s, upTo)).flatMap(p => p.huecos || []).sort((a, b) => a.date.localeCompare(b.date));
export const deTitulos = x => !x.tipo.startsWith('usd');
// Lo que no se puede demostrar que sea ganancia, en pesos: puede ser capital, una venta repetida o de otra casa
export const porAclarar = (s, x, cam = x.fx || s.fx.USD?.rate || 0) => (x.mxn != null ? x.mxn : !deTitulos(x) ? 0 : x.cur === 'USD' ? x.amt * cam : x.amt);
const sinCompra = (s, l) => r2(l.filter(x => blockOf(s, x.acc) === 'patrimonio').reduce((t, x) => t + porAclarar(s, x), 0));
// Intereses, dividendos y retiros en dólares idénticos (mismo día, cuenta, inversión y monto). Pueden ser dos de verdad o el mismo anotado en dos dispositivos.
// Solo señala: no cambia saldos ni quita nada. Se confirma igual que una venta, con otra: true.
// dudoso: los pesos que no se pueden dar por ganados hasta aclararlo. null: falta el tipo de cambio para saberlo
const COBROS = t => t.kind === 'rendimiento' || t.kind === 'dividendo' || (t.kind === 'transfer' && t.usd > 0 && t.usdAt !== 'to');
export function repetidos(s, upTo = null) {
  const vistos = new Map(), out = []; let h = null;
  for (const t of liveTx(s).filter(t => COBROS(t) && !t.otra && (!upTo || t.date <= upTo)).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts || (a.id < b.id ? -1 : 1))) {
    const usd = t.cur === 'USD' || t.kind === 'transfer', k = [t.date, t.kind, t.acc, t.to || '', t.ticker || '', usd ? 'USD' : 'MXN', usd ? t.usd : t.amt, usd ? t.feeUSD || 0 : '', t.kind === 'transfer' ? t.amt : ''].join('|'), con = vistos.get(k);
    if (!con) { vistos.set(k, [t.id]); continue; }
    let dudoso = t.amt; if (t.kind === 'dividendo' && usd) { const f = t.fx > 0 ? t.fx : s.fx.USD?.rate; dudoso = f > 0 ? r2((t.usd - (t.feeUSD || 0)) * f) : null; }
    if (t.kind === 'transfer') { h ||= holdings(s, upTo); const v = Object.values(h).flatMap(p => p.sold).find(x => x.id === t.id); dudoso = v ? Math.max(0, v.res) : null; } // de un retiro solo la ganancia cambiaria es duda
    out.push({ tipo: t.kind === 'rendimiento' ? 'interes' : t.kind === 'dividendo' ? 'dividendo' : 'retiroUsd', id: t.id, con: [...con], date: t.date, acc: t.acc, ticker: t.ticker || (t.kind === 'transfer' ? CASH_USD : null), cur: usd ? 'USD' : 'MXN', monto: usd ? t.usd : t.amt, dudoso }); con.push(t.id);
  }
  return out;
}
// Efectivo en dólares de una cuenta
export const usdCash = (s, accId) => heldAt(holdings(s), CASH_USD, accId)?.qty || 0;

// Valor de una cuenta = efectivo + posiciones a precio de mercado (si hay precio).
// Si falta un precio, se usa el costo y se marca como estimado.
export function accountValues(s, upTo = null) {
  const b = balances(s, upTo), h = holdings(s, upTo);
  const out = {};
  for (const a of s.accounts) out[a.id] = { cash: b[a.id] || 0, pos: 0, value: b[a.id] || 0, estimated: false };
  for (const p of Object.values(h)) {
    if (!out[p.acc] || p.qty === 0) continue;
    const v = p.value ?? p.cost;
    out[p.acc].pos = r2(out[p.acc].pos + v);
    out[p.acc].value = r2(out[p.acc].value + v);
    if (p.value == null) out[p.acc].estimated = true;
  }
  return out;
}

// ---------- Bloques y patrimonio ----------
export function blockTotals(s, upTo = null) {
  const v = accountValues(s, upTo);
  const tot = { cotidiano: 0, ahorro: 0, patrimonio: 0, negocio: 0, deuda: 0, estimated: false };
  for (const a of s.accounts) {
    const x = v[a.id];
    if (!(a.block in tot)) continue;
    if (a.type === 'credito' && !delNegocio(a)) { const b = a.block === 'negocio' ? 'cotidiano' : a.block /* la pagas tú: su saldo a favor también es tuyo */; tot.deuda = r2(tot.deuda - Math.min(0, x.value)); tot[b] = r2(tot[b] + Math.max(0, x.value)); continue; }
    tot[a.block] = r2(tot[a.block] + x.value);
    if (x.estimated) tot.estimated = true;
  }
  tot.neto = r2(tot.cotidiano + tot.ahorro + tot.patrimonio - tot.deuda);
  tot.netoConNegocio = r2(tot.neto + tot.negocio); // vista consolidada: negocio a costo
  return tot;
}

// Flujo de capital del bloque patrimonial: separa capital original,
// aportaciones, retiros y rendimientos. Rendimiento = valor − aportaciones netas.
export const patrimonyFlows = (s, from = null, to = null) => unaVez(s, `flujos|${from}|${to}`, () => flujos(s, from, to), f => ({ ...f }));
function flujos(s, from, to) {
  const f = { original: 0, inicialRend: 0, aportaciones: 0, retirosRend: 0, retirosCap: 0, intereses: 0, dividendos: 0, gastosPagados: 0, ingresosDirectos: 0 };
  for (const t of liveTx(s)) {
    if (from && t.date < from) continue;
    if (to && t.date > to) continue;
    const bA = blockOf(s, t.acc), bT = t.to ? blockOf(s, t.to) : null;
    if (t.kind === 'ajuste' && t.sub === 'inicial' && bA === 'patrimonio') f.original = r2(f.original + t.amt);
    // Rendimientos que ya traía la cuenta al empezar: no son capital aportado
    if (t.kind === 'ajuste' && t.sub === 'inicial_rend' && bA === 'patrimonio') f.inicialRend = r2(f.inicialRend + t.amt);
    // Posiciones que ya tenías: su costo es capital aportado (o su valor al registrarlas si no sabes el costo)
    if (t.kind === 'posicion' && bA === 'patrimonio') f.original = r2(f.original + (t.cost > 0 ? t.cost : (t.valIni || 0)));
    if (t.kind === 'transfer') {
      if (bT === 'patrimonio' && bA !== 'patrimonio') f.aportaciones = r2(f.aportaciones + t.amt);
      if (bA === 'patrimonio' && bT !== 'patrimonio') {
        if (t.sub === 'retiro_rend') f.retirosRend = r2(f.retirosRend + t.amt); else f.retirosCap = r2(f.retirosCap + t.amt);
      }
    }
    if (bA === 'patrimonio') {
      if (t.kind === 'rendimiento') f.intereses = r2(f.intereses + t.amt);
      if (t.kind === 'dividendo') f.dividendos = r2(f.dividendos + (t.cur === 'USD' ? (t.fx > 0 ? (t.usd - (t.feeUSD || 0)) * t.fx : 0) : t.amt));
      // Un gasto pagado directo desde patrimonio es un retiro de facto
      if (t.kind === 'gasto') f.gastosPagados = r2(f.gastosPagados + t.amt);
      if (t.kind === 'reembolso') f.gastosPagados = r2(f.gastosPagados - t.amt);
      if (t.kind === 'ingreso') f.ingresosDirectos = r2(f.ingresosDirectos + t.amt);
    }
  }
  return f;
}

export function patrimony(s, asOf = todayStr()) {
  const tot = blockTotals(s, asOf);
  const f = patrimonyFlows(s, null, asOf);
  // Aportaciones netas = capital original + aportaciones + ingresos depositados directo − retiros de capital
  const netContrib = r2(f.original + f.aportaciones + f.ingresosDirectos - f.retirosCap);
  const value = tot.patrimonio;
  // Rendimiento acumulado (incluye lo ya retirado como rendimiento y lo gastado directo)
  const h = holdings(s, asOf), ajeno = sinCompra(s, Object.values(h).flatMap(p => p.huecos || [])); // no se cuenta como ganancia
  const returns = r2(value - netContrib + f.retirosRend + f.gastosPagados - ajeno);
  // Lo que se puede retirar sin bajar de las aportaciones netas
  const withdrawable = Math.max(0, r2(value - netContrib - ajeno));
  let unreal = 0, realized = 0;
  for (const p of Object.values(h)) { if (blockOf(s, p.acc) === 'patrimonio') { unreal += p.unrealized || 0; realized += p.realized; } }
  // Si no se sabe el capital original de alguna cuenta o el costo de alguna posición, el rendimiento
  // solo es confiable desde que usas la app: el histórico es desconocido
  const histUnknown = s.accounts.some(a => a.block === 'patrimonio' && a.capUnknown && !a.archived) || Object.values(h).some(p => p.huecos && blockOf(s, p.acc) === 'patrimonio') || Object.values(h).some(p => p.costPending && p.qty > 0 && blockOf(s, p.acc) === 'patrimonio');
  return { value, netContrib, returns, withdrawable, flows: f, unrealized: r2(unreal), realized: r2(realized), estimated: tot.estimated, histUnknown, ...(ajeno ? { sinCompra: ajeno } : {}) };
}

// ---------- Recurrentes ----------
// freq: 'monthly' (day 1-31), 'weekly' (day 0-6, domingo=0), 'biweekly' (días 15 y último)
export function occurrences(r, from, to) {
  const out = [];
  if (!r.active) return out;
  if (r.end && r.end < to) to = r.end; // un pago que se acaba (los de un préstamo)
  const start = r.start && r.start > from ? r.start : from;
  if (start > to) return out;
  if (r.freq === 'weekly') {
    let d = parseD(start);
    while (d.getDay() !== r.day) d.setDate(d.getDate() + 1);
    while (ymd(d) <= to) { out.push(ymd(d)); d.setDate(d.getDate() + 7); }
  } else {
    let ym = monthOf(start);
    while (ym <= monthOf(to)) {
      const days = r.freq === 'biweekly' ? [15, daysInMonth(ym)] : [Math.min(r.day, daysInMonth(ym))];
      for (const dd of days) { const ds = ym + '-' + pad(dd); if (ds >= start && ds <= to) out.push(ds); }
      ym = nextMonth(ym);
    }
  }
  return out;
}

// Empareja ocurrencias esperadas con movimientos reales. Cada movimiento cumple
// UNA sola ocurrencia de UN solo fijo. Primero cuentan los movimientos ligados al fijo
// (recur = id); sin liga, solo si coinciden tipo, categoría, monto (±20%) y fecha, y
// ningún otro fijo activo comparte esa categoría salvo que el nombre del fijo aparezca
// en la descripción. Devuelve pendientes y los ids de movimientos usados.
//
// Un GASTO fijo que venció sin registrarse sigue pendiente (late) hasta que lo registras, lo resuelves o quitas el fijo,
// aunque pasen semanas. Desde FIJOS_DESDE (igual en todos los dispositivos: nada anterior aparece como vencido):
//  · Un pago registrado para una fecha (t.due) cubre esa fecha. Si es menor, queda pendiente la diferencia.
//  · Un pago ligado al fijo, o que trae su nombre completo, sin fecha: cubre la que acaba de vencer; si no, la vencida más
//    antigua; si no, la más cercana de los próximos 14 días o de ese mismo mes. Con 80% o más del monto la cubre; con 50 a 80% deja la
//    diferencia; con menos de la mitad o más del doble no es ese pago.
//  · Sin liga ni nombre, solo cuenta un gasto parecido (±20%) de la misma categoría y cerca de la fecha.
// Lo que decides vive en wealth.cfg (fijos.js): "fijo:<id>:<fecha>" = 'no' (resuelta) o { pagado } (ese total la completa,
// mientras los pagos registrados lo sumen) y "fijo:<id>:antes" = cómo era el
// fijo hasta cierta fecha, para que editarlo no cambie lo que ya debías: [{ hasta, freq, day, amt }].
export const FIJOS_DESDE = '2026-12-01';
// El mes anterior se mira solo para reconocer sus propios pagos, hechos hasta 10 días tarde
const SOMBRA = addDays(FIJOS_DESDE, -35), TARDE = 10, PRONTO = 14;
const winOf = r => (r.freq === 'weekly' ? 3 : 6);
export function fijoOcc(s, r, from, to) {
  const near = addDays(from, -winOf(r)); if (r.kind !== 'gasto' || to < FIJOS_DESDE) return occurrences(r, near, to).map(date => ({ date, amt: r.amt, left: r.amt }));
  const cfg = s.wealth?.cfg || {}, get = k => cfg[`fijo:${r.id}:${k}`]?.v, out = []; let lo = near < SOMBRA ? near : SOMBRA;
  for (const x of [...(get('antes') || []), { ...r, hasta: null }]) {
    const end = x.hasta && x.hasta <= to ? addDays(x.hasta, -1) : to; if (end < lo) continue;
    for (const date of occurrences({ ...r, freq: x.freq, day: x.day }, lo, end)) { const v = get(date); out.push({ date, freq: x.freq, amt: x.amt, left: x.amt, done: v === 'no', enough: v?.pagado || 0 }); }
    if (!x.hasta || x.hasta > to) break; lo = x.hasta > lo ? x.hasta : lo;
  }
  return out;
}
export const normTxt = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// ¿El texto nombra ese fijo? Las palabras cortas (luz, gas) deben venir completas: "gasté" no es "gas"
export function nameHits(name, text) {
  const l = normTxt(name).split(/[^a-z0-9ñ]+/).filter(Boolean), long = l.filter(w => w.length > 3), w = long.length ? long : l.filter(w => w.length > 1), t = normTxt(text), whole = new Set(t.split(/[^a-z0-9ñ]+/)), has = x => (x.length > 3 ? t.includes(x) : whole.has(x));
  return { hits: w.filter(has).length, of: w.length };
}
export const names = (name, text, all = false) => { const n = nameHits(name, text); return n.hits > 0 && (!all || n.hits === n.of); };
// Sin fecha escrita, un monto muy distinto no es el pago de ese fijo
export const likeFixed = (amt, due) => amt >= due * 0.5 && amt <= due * 2;
export function matchRecurring(s, from, to) {
  // En un orden fijo: dos dispositivos con los mismos datos deben llegar a lo mismo
  const pending = [], late = [], used = new Set(), old = addDays(from < SOMBRA ? from : SOMBRA, -45);
  const txs = liveTx(s).filter(t => (t.kind === 'gasto' || t.kind === 'ingreso') && (t.due || t.date >= old)).sort((a, b) => cmp(a.date, b.date) || (a.ts || 0) - (b.ts || 0) || cmp(a.id, b.id));
  const active = s.recurring.filter(r => r.active && !r.del).sort((a, b) => cmp(a.id, b.id)), plan = new Map(active.map(r => [r.id, fijoOcc(s, r, from, to)]));
  const isNew = (r, o) => r.kind === 'gasto' && o.date >= SOMBRA, close = (t, o) => Math.abs(t.amt - o.left) <= Math.max(1, o.left * 0.2);
  // Reparte los pagos ligados (o con el nombre completo) entre las fechas de un gasto fijo, en el orden explicado arriba
  const cover = (r, pays, open, linked) => {
    const win = o => winOf(o.freq ? o : r), key = t => t.due || t.date, edits = s.wealth?.cfg?.[`fijo:${r.id}:antes`]?.v || [], until = d => edits.find(e => e.hasta > d)?.hasta || '9';
    for (const t of pays.sort((a, b) => key(a).localeCompare(key(b)) || a.date.localeCompare(b.date))) {
      if (used.has(t.id)) continue;
      const d = key(t), gap = o => Math.abs(diffDays(o.date, d)), min = l => l.sort((a, b) => gap(a) - gap(b) || b.date.localeCompare(a.date))[0];
      const l = open.filter(o => o.left > 0 && (t.due || likeFixed(t.amt, o.left)));
      let o;
      if (t.due) {
        // Si ya no existe esa fecha porque cambiaste el fijo, la más parecida; primero entre las de antes del cambio
        const like = l => min(l.filter(o => gap(o) <= win(o) || (o.freq === 'monthly' && monthOf(o.date) === monthOf(d))));
        o = l.find(o => o.date === d) || like(l.filter(o => o.date < until(t.date))) || like(l);
      }
      else {
        // Lo pagado antes de cambiar el fijo es de las fechas de antes
        const mine = l.filter(o => o.date < until(d)), soon = o => (linked ? PRONTO : win(o));
        o = min(mine.filter(o => o.date <= d && gap(o) <= win(o))) || mine.find(o => o.date < d && o.date >= FIJOS_DESDE && !o.done)
          || min(mine.filter(o => (o.date < d ? o.date < FIJOS_DESDE && gap(o) <= TARDE : gap(o) <= soon(o) || (linked && o.freq === 'monthly' && monthOf(o.date) === monthOf(d)))))
          || min(l.filter(o => o.date > d && gap(o) <= win(o))); // recién cambiado el día: la primera fecha nueva, si está cerca
      }
      if (!o) continue;
      used.add(t.id); o.left = o.done || (t.due ? t.amt >= o.left - 1 : close(t, o) || t.amt >= o.left) ? 0 : r2(o.left - t.amt);
      if (o.enough && o.amt - o.left >= o.enough - 0.01) o.left = 0;
    }
  };
  // Fijos con movimientos ligados primero, para que no les "roben" el movimiento
  for (const pass of ['linked', 'loose']) {
    for (const r of active) {
      const occ = plan.get(r.id).filter(o => o.left > 0), shared = active.filter(x => x.kind === r.kind && x.cat === r.cat).length > 1;
      const cands = txs.filter(t => !used.has(t.id) && t.kind === r.kind && (pass === 'linked' ? t.recur === r.id : !t.recur && t.cat === r.cat));
      const fresh = occ.filter(o => isNew(r, o));
      if (fresh.length) cover(r, pass === 'linked' ? cands.slice() : cands.filter(t => names(r.name, t.desc, true)), fresh, pass === 'linked');
      for (const o of pass === 'linked' ? occ.filter(o => !isNew(r, o)) : occ.filter(o => o.left > 0)) {
        let best = null, bd = 99;
        for (const t of cands) {
          if (used.has(t.id) || (pass === 'loose' && (!close(t, o) || (shared && !names(r.name, t.desc))))) continue;
          const dd = Math.abs(diffDays(o.date, t.date)); if (dd <= winOf(o.freq ? o : r) && dd < bd) { bd = dd; best = t; }
        }
        if (best) { used.add(best.id); o.left = 0; }
      }
    }
  }
  // amt es lo que falta; full, el monto completo de esa fecha
  for (const r of active) for (const o of plan.get(r.id)) {
    if (!(o.left > 0) || o.done) continue; const p = { r, date: o.date, amt: o.left, ...(o.left < o.amt ? { full: o.amt } : {}) };
    if (o.date >= from) pending.push(p); else if (r.kind === 'gasto' && o.date >= FIJOS_DESDE) late.push({ ...p, late: true });
  }
  const byDate = (a, b) => a.date.localeCompare(b.date);
  return { pending: pending.sort(byDate), late: late.sort(byDate), used, plan };
}
export const pendingRecurring = (s, from, to) => matchRecurring(s, from, to).pending;
// Gastos fijos que vencieron antes de esa fecha y siguen sin registrarse ni resolverse
// Los fijos tuyos, con tus movimientos. Lo que pagaste desde el negocio solo cubre un fijo tuyo si lo ligaste: un gasto parecido del negocio no cuenta
export const misFijos = (s, from, to) => unaVez(s, `fijos|${from}|${to}`, () => fijosDe(s, from, to), x => ({ pending: x.pending.map(p => ({ ...p })), late: x.late.map(p => ({ ...p })), used: new Set(x.used), plan: new Map([...x.plan].map(([k, l]) => [k, l.map(o => ({ ...o }))])) }));
const fijosDe = (s, from, to) => { if (!s.accounts.some(a => a.block === 'negocio')) return matchRecurring(s, from, to); const recurring = s.recurring.filter(r => esMio(s, r)), mios = new Set(recurring.map(r => r.id)); return matchRecurring({ ...s, recurring, tx: s.tx.filter(t => t.kind === 'transfer' || esMio(s, t) || mios.has(t.recur)) }, from, to); };
// Y los que paga el negocio: con sus movimientos, y con los tuyos si los ligaste
export const fijosNegocio = (s, from, to) => { const recurring = s.recurring.filter(r => !esMio(s, r)), ids = new Set(recurring.map(r => r.id)); return matchRecurring({ ...s, recurring, tx: s.tx.filter(t => t.kind !== 'transfer' && !esMio(s, t) || ids.has(t.recur)) }, from, to); };
export const overdueRecurring = (s, date = todayStr()) => misFijos(s, date, monthEnd(monthOf(date))).late;

// ---------- Mes ----------
// Ingresos que no se repiten (bono, regalo, venta de algo, préstamo que te devuelven). Manda lo que tú marques (t.once).
// Sin marca, se deduce con criterios de esta app, y las pantallas lo avisan. Se repite lo que:
//   · es sueldo o apoyo, está ligado a un ingreso fijo o su categoría tiene uno activo
//   · llegó en al menos 3 meses y en más de 3 de cada 4 registrados
//   · llegó en 2 meses o más y no tienes otra fuente que se repita (ingresos variables)
// Fuera de sueldo, apoyos e ingresos fijos, un depósito mayor a 3 veces lo usual del último año se toma como de una
// sola vez, salvo que se haya repetido en 3 meses. guess: categorías que se tomaron como habituales por ser las únicas.
export const STEADY_CATS = ['Sueldo', 'Apoyo familiar', 'Negocio – sueldo'];
export function extraIncome(s, asOf = todayStr()) {
  const l = liveTx(s).filter(t => t.kind === 'ingreso' && t.date <= asOf && esMio(s, t)), cur = monthOf(asOf), from = monthOf(addDays(asOf, -365)), done = t => monthOf(t.date) < cur && monthOf(t.date) >= from;
  const all = new Set(liveTx(s).filter(t => ['ingreso', 'gasto'].includes(t.kind) && t.date <= asOf && done(t) && esMio(s, t)).map(t => monthOf(t.date))).size, seen = {}, amts = {};
  const year = addDays(asOf, -365);
  for (const t of l) if (t.once !== true) { if (t.date > year) (amts[t.cat] ||= []).push(t.amt); if (done(t)) (seen[t.cat] ||= new Set()).add(monthOf(t.date)); }
  const fixed = new Set(s.recurring.filter(r => !r.del && r.active && r.kind === 'ingreso' && esMio(s, r)).map(r => r.cat)), n = c => seen[c]?.size || 0;
  const sure = c => STEADY_CATS.includes(c) || fixed.has(c), steady = c => sure(c) || (n(c) >= 3 && n(c) > all * 0.75);
  const none = !l.some(t => t.date > year && t.once !== true && (t.once === false || t.recur || steady(t.cat)));
  const usual = c => { const a = (amts[c] || []).slice().sort((x, y) => x - y); return a.length >= 3 ? a[(a.length - 1) >> 1] : Infinity; };
  const big = t => t.amt > usual(t.cat) * 3, often = c => new Set(l.filter(t => t.cat === c && t.once !== true && t.date > year && big(t)).map(t => monthOf(t.date))).size >= 3;
  const out = new Set(l.filter(t => (t.once != null ? t.once : !t.recur && (!(steady(t.cat) || (none && n(t.cat) >= 2)) || (!sure(t.cat) && big(t) && !often(t.cat))))).map(t => t.id));
  out.guess = none ? [...new Set(l.filter(t => t.date > year && !out.has(t.id)).map(t => t.cat))] : [];
  return out;
}
export const monthStats = (s, ym, uptoDay = null) => rangeStats(s, monthStart(ym), uptoDay ? ym + '-' + pad(Math.min(uptoDay, daysInMonth(ym))) : monthEnd(ym));
// Las mismas reglas para cualquier periodo: el mes, la semana y los meses completos siempre cuadran entre sí
export const rangeStats = (s, from, to) => unaVez(s, `rango|${from}|${to}`, () => rango(s, from, to), x => ({ ...x, byCat: { ...x.byCat }, incByCat: { ...x.incByCat }, txs: x.txs.slice() }));
function rango(s, from, to) {
  const st = { need: 0, income: 0, expense: 0, refunds: 0, saved: 0, invested: 0, capOut: 0, direct: 0, fromSavings: 0, fromPatrimony: 0, byCat: {}, incByCat: {}, txs: [] };
  for (const t of liveTx(s)) {
    if (t.date < from || t.date > to) continue;
    const bA = blockOf(s, t.acc), bT = t.to ? blockOf(s, t.to) : null;
    if (t.kind !== 'transfer' && !esMio(s, t)) continue; // ventas y gastos del negocio
    if (t.kind === 'ingreso' && bA !== 'patrimonio') { st.income += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
    if (t.kind === 'ingreso' && bA === 'patrimonio' && /^Negocio|Sueldo|Apoyo/.test(t.cat || '')) { st.income += t.amt; st.direct += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
    if (t.kind === 'gasto') { st.expense += t.amt; if (esNec(s, t)) st.need += t.amt; st.byCat[t.cat] = (st.byCat[t.cat] || 0) + t.amt; st.txs.push(t); if (bA === 'patrimonio') st.fromPatrimony += t.amt; if (bA === 'ahorro') st.fromSavings += t.amt; }
    if (t.kind === 'reembolso') { st.expense -= t.amt; if (esNec(s, t)) st.need -= t.amt; st.refunds += t.amt; st.byCat[t.cat] = (st.byCat[t.cat] || 0) - t.amt; }
    if (t.kind === 'transfer') {
      if (bA === 'cotidiano' && bT === 'ahorro') st.saved += t.amt;
      if (bA === 'ahorro' && bT === 'cotidiano') { st.saved -= t.amt; st.fromSavings += t.amt; }
      if (bA !== 'patrimonio' && bT === 'patrimonio') st.invested += t.amt;
      if (bA === 'patrimonio' && bT !== 'patrimonio') { st.fromPatrimony += t.amt; if (t.sub !== 'retiro_rend') st.capOut += t.amt; }
    }
  }
  for (const k of ['need', 'income', 'expense', 'refunds', 'saved', 'invested', 'capOut', 'direct', 'fromSavings', 'fromPatrimony']) st[k] = r2(st[k]);
  // Lo que de verdad se sumó a tu patrimonio: sacar capital y regresarlo no es inversión nueva
  st.investedNet = Math.max(0, r2(st.invested + st.direct - st.capOut));
  st.net = r2(st.income - st.expense);
  st.rate = st.income > 0 ? st.net / st.income : null;
  return st;
}

// ---------- Dinero que ya apartaste para algo ----------
// Lo que asignaste (compromisos, emergencia, oportunidades) sobre cuentas líquidas, sin pasar del saldo real.
// Lo usan "Disponible para gastar" y "Disponible para disfrutar": un peso con destino no se ofrece otra vez.
// Cuánto sumaste este mes a una asignación (capas.js guarda en was cómo empezó el mes)
export const freshOf = (p, ym) => (p.kind === 'compromiso' || p.goal ? 0 : Math.max(0, r2((p.amt || 0) - (p.was?.ym === ym ? p.was.amt : p.at && monthOf(ymd(new Date(p.at))) === ym ? 0 : p.amt || 0))));
export function setAside(s, date = todayStr(), first = null) {
  const b = balances(s, date), out = { acc: {}, daily: { compromiso: 0, emergencia: 0, oportunidad: 0 }, pat: { compromiso: 0, emergencia: 0, oportunidad: 0 }, opp: {}, short: [] }, left = {}; let fresh = 0;
  const ok = a => a && !a.archived && a.liq !== 'congelada' && ['debito', 'efectivo', 'ahorro', 'inversion'].includes(a.type);
  for (const a of s.accounts) if (ok(a)) left[a.id] = Math.max(0, b[a.id] || 0);
  // Tarjetas y gastos fijos del mes salen primero del dinero cotidiano
  let owed = first || 0; if (owed > 0) for (const a of s.accounts) if (a.block === 'cotidiano' && left[a.id] > 0) { const x = Math.min(left[a.id], owed); left[a.id] = r2(left[a.id] - x); owed = r2(owed - x); }
  const l = (s.wealth?.plans || []).filter(p => !p.del && !p.done && !p.goal), rank = { compromiso: 0, emergencia: 1, oportunidad: 2 };
  for (const p of l.sort((x, y) => rank[x.kind] - rank[y.kind] || (x.kind === 'compromiso' ? String(x.date).localeCompare(String(y.date)) : 0) || x.at - y.at)) {
    const a = accById(s, p.acc), x = r2(Math.min(left[p.acc] || 0, p.amt || 0)), g = a?.block === 'cotidiano' ? out.daily : a?.block === 'patrimonio' ? out.pat : null;
    if (x > 0) { left[p.acc] = r2(left[p.acc] - x); out.acc[p.acc] = r2((out.acc[p.acc] || 0) + x); if (p.kind === 'oportunidad') out.opp[p.acc] = r2((out.opp[p.acc] || 0) + x); if (g) g[p.kind] = r2(g[p.kind] + x); }
    if (p.amt > x) out.short.push({ kind: p.kind, acc: p.acc, block: a?.block, date: p.date, name: p.name, at: p.at, missing: r2(p.amt - x) });
    if (a?.block === 'cotidiano') fresh = r2(fresh + Math.min(x, freshOf(p, monthOf(date))));
  }
  const t = g => r2(g.compromiso + g.emergencia + g.oportunidad);
  return { ...out, fresh, dailyTotal: t(out.daily), patTotal: t(out.pat) };
}

// ---------- Disponible para gastar ----------
// Fórmula:
//   líquido cotidiano (débito + efectivo del bloque cotidiano)
// − deuda de tarjetas (las compras ya se registraron como gasto; se restan UNA vez)
// − gastos recurrentes pendientes del mes y los que vencieron sin registrarse (de este mes o de anteriores)
// − ahorro planeado del mes que falta separar
// − lo que asignaste a compromisos, emergencia u oportunidades dentro de esas cuentas
// = disponible ahora
// + ingresos recurrentes confirmados pendientes del mes = disponible proyectado
export function available(s, date = todayStr()) {
  const b = balances(s, date);
  const ym = monthOf(date), end = monthEnd(ym);
  let liquid = 0, cardDebt = 0, msiLater = 0;
  const lines = [];
  for (const a of s.accounts) {
    if (delNegocio(a) || a.archived && !(a.type === 'credito' && b[a.id] < -.01)) continue; // archivar una tarjeta no borra lo que debes
    if (a.type === 'credito') {
      // Se resta lo que vas a pagar hasta el próximo corte; las mensualidades MSI posteriores son compromisos futuros
      const c = cardStatus(s, a.id, date);
      cardDebt += Math.max(0, r2(c.debt - c.msiLater));
      msiLater += c.msiLater;
      continue;
    }
    if (a.block !== 'cotidiano' || a.liq === 'congelada') continue; // a plazo: es tuyo, pero hoy no se puede usar
    if (a.type === 'debito' || a.type === 'efectivo' || a.type === 'ahorro') liquid += b[a.id];
  }
  const { pending, late } = misFijos(s, date, end), pend = [...late, ...pending], lateExp = r2(late.reduce((x, p) => x + p.amt, 0));
  const pendExp = r2(pend.filter(p => p.r.kind === 'gasto').reduce((x, p) => x + p.amt, 0));
  const pendInc = r2(pend.filter(p => p.r.kind === 'ingreso').reduce((x, p) => x + p.amt, 0));
  const st = monthStats(s, ym);
  const target = s.settings.savingsTarget, aside = setAside(s, date, r2(cardDebt + pendExp));
  const savePend = target ? Math.max(0, r2(target - st.saved - st.investedNet - aside.fresh)) : 0;
  const now = r2(liquid - cardDebt - pendExp - savePend - aside.dailyTotal);
  // Un compromiso de este mes que aún no está cubierto se pagará con lo que falta recibir
  const dueNow = r2(aside.short.filter(x => x.kind === 'compromiso' && x.block === 'cotidiano' && x.date <= end).reduce((x, y) => x + y.missing, 0));
  const projected = r2(now + pendInc - dueNow);
  const daysLeft = diffDays(date, end) + 1;
  const dow = parseD(date).getDay();
  const daysToSunday = dow === 0 ? 1 : 8 - dow;
  const week = Math.max(0, r2(Math.min(now, projected, projected / daysLeft * Math.min(daysToSunday, daysLeft)))) /* nunca más de lo que ya tienes */;
  lines.push(['Dinero cotidiano en cuentas', r2(liquid)]);
  if (cardDebt) lines.push(['Por pagar de tarjetas', -r2(cardDebt)]);
  if (lateExp) lines.push(['Gastos fijos vencidos sin registrar', -lateExp]);
  if (r2(pendExp - lateExp)) lines.push(['Gastos fijos que faltan este mes', -r2(pendExp - lateExp)]);
  if (savePend) lines.push(['Ahorro del mes por separar', -savePend]);
  if (aside.daily.compromiso) lines.push(['Apartado para compromisos', -aside.daily.compromiso]);
  if (aside.daily.emergencia) lines.push(['Apartado para emergencias', -aside.daily.emergencia]);
  if (aside.daily.oportunidad) lines.push(['Apartado para oportunidades', -aside.daily.oportunidad]);
  return { aside, dueNow, liquid: r2(liquid), cardDebt: r2(cardDebt), msiLater: r2(msiLater), pendExp, lateExp, pendInc, savePend, now, projected, week, daysLeft, lines, pend };
}

// ---------- Tarjetas de crédito ----------
// Fecha de corte del mes ym (día ajustado al fin de mes)
const cutOf = (ym, day) => ym + '-' + pad(Math.min(day, daysInMonth(ym)));
// Si tu banco cambió las fechas, cada corte usa las que tenía ese día: ciclos = [{ hasta, cutDay, payDay }], de la más vieja a la más nueva.
// Un corte hasta el día del cambio es de las anteriores; el primero de las nuevas es el siguiente. Nadie más debe calcular cortes ni fechas de pago
const tramos = acc => [...(acc.ciclos || []), { hasta: '9999-12-31', cutDay: acc.cutDay, payDay: acc.payDay }];
const cuandoCorta = (day, date) => { const ym = monthOf(date), c = cutOf(ym, day || 1); return c > date ? cutOf(prevMonth(ym), day || 1) : c; };
const sigueCorte = (day, date) => { const ym = monthOf(date), c = cutOf(ym, day || 1); return c <= date ? cutOf(nextMonth(ym), day || 1) : c; };
// Último corte en o antes de date
export function lastCut(acc, date) {
  const l = tramos(acc); let i = l.findIndex(x => date <= x.hasta), d = date;
  for (; ; i--) { const c = cuandoCorta(l[i].cutDay, d); if (!i || c > l[i - 1].hasta) return c; d = l[i - 1].hasta; }
}
export function nextCut(acc, date) {
  const l = tramos(acc); let i = l.findIndex(x => date <= x.hasta), d = date;
  for (; ; i++) { const c = sigueCorte(l[i].cutDay, d); if (c <= l[i].hasta) return c; d = l[i].hasta; }
}
// Fecha límite de pago del estado de cuenta que cerró en `cut`
export function payDateFor(acc, cut) {
  const { cutDay, payDay } = tramos(acc).find(x => cut <= x.hasta); if (!payDay) return addDays(cut, 20);
  const ym = monthOf(cut);
  return payDay > (cutDay || 1) ? cutOf(ym, payDay) : cutOf(nextMonth(ym), payDay);
}
// Mensualidades MSI: [{cut, amt}] — la k-ésima se cobra en el k-ésimo corte desde la compra (inclusive)
export function msiSchedule(acc, t) {
  const n = Math.round(t.msi), out = [];
  const base = Math.floor(t.amt / n * 100) / 100;
  let c = lastCut(acc, t.date) === t.date ? t.date : nextCut(acc, t.date);
  for (let k = 0; k < n; k++) {
    out.push({ cut: c, amt: k === n - 1 ? r2(t.amt - base * (n - 1)) : base });
    c = nextCut(acc, c);
  }
  return out;
}
// MSI que ya traías al empezar: mensualidad y cuántas faltan, a partir del siguiente corte
function prevMsiSchedule(acc, m) {
  const out = []; let c = nextCut(acc, m.since || '1900-01-01');
  for (let k = 0; k < m.left; k++) { out.push({ cut: c, amt: m.monthly }); c = nextCut(acc, c); }
  return out;
}
// ---------- Compras a meses devueltas ----------
// La compra que devuelve un reembolso: la que tú ligaste (de) o, sin ligar, la única de esa tarjeta por el mismo monto exacto. Si hay dos iguales no se adivina
const compraDe = (txs, r, vuelto) => { if (r.de) { const p = txs.find(t => t.id === r.de && t.kind === 'gasto'); return !p ? [] : p.grp ? txs.filter(t => t.kind === 'gasto' && t.grp === p.grp) : [p]; } const l = txs.filter(t => t.kind === 'gasto' && t.date <= r.date && Math.abs(t.amt - r.amt) < .005 && !vuelto.has(t.id) && diffDays(t.date, r.date) <= 400); return l.length === 1 ? l : []; };
// Mensualidades de la tarjeta y lo que cada reembolso les quita. Un reembolso cancela primero las que faltan por cobrar, de la última a la próxima; solo lo que sobra baja lo ya cobrado.
// { l: [{ cut, amt, t, quita: [{ date, amt }] }], usado: Map(reembolso → cuánto fue a mensualidades), vuelto: Map(compra → total devuelto), deMsi: Map(reembolso → cuánto era de compras a meses) }
export function planMsi(s, accId) {
  const acc = accById(s, accId), txs = liveTx(s).filter(t => t.acc === accId && (t.kind === 'gasto' || t.kind === 'reembolso')).sort((a, b) => cmp(a.date, b.date) || (a.ts || 0) - (b.ts || 0) || cmp(a.id, b.id)), l = [], usado = new Map(), vuelto = new Map(), deMsi = new Map();
  for (const t of txs) if (t.kind === 'gasto' && t.msi > 1) for (const x of msiSchedule(acc, t)) l.push({ ...x, t, quita: [] });
  for (const r of txs) if (r.kind === 'reembolso' && r.amt > 0) {
    let left = r.amt; const de = compraDe(txs, r, vuelto), ids = new Set(de.map(t => t.id));
    for (const t of de) { const v = Math.min(left, r2(t.amt - (vuelto.get(t.id) || 0))); if (v > 0) { vuelto.set(t.id, r2((vuelto.get(t.id) || 0) + v)); left = r2(left - v); if (t.msi > 1) deMsi.set(r.id, r2((deMsi.get(r.id) || 0) + v)); } }
    left = r.amt; for (const x of l.filter(x => ids.has(x.t.id) && x.cut > r.date).sort((a, b) => cmp(b.cut, a.cut))) { const v = Math.min(left, r2(x.amt - x.quita.reduce((a, q) => a + q.amt, 0))); if (v > 0) { x.quita.push({ date: r.date, amt: v }); left = r2(left - v); } }
    if (left < r.amt) usado.set(r.id, r2(r.amt - left));
  }
  return { l, usado, vuelto, deMsi };
}
// Compras de esa tarjeta que un reembolso puede devolver: primero las de meses, luego las más recientes
export function porDevolver(s, accId, date = todayStr(), menos = null) {
  const { vuelto } = planMsi(menos ? { ...s, tx: s.tx.filter(t => t.id !== menos) } : s, accId);
  return liveTx(s).filter(t => t.kind === 'gasto' && t.acc === accId && t.date <= date && diffDays(t.date, date) <= 400 && r2(t.amt - (vuelto.get(t.id) || 0)) > 0).map(t => ({ t, queda: r2(t.amt - (vuelto.get(t.id) || 0)) })).sort((a, b) => (b.t.msi > 1) - (a.t.msi > 1) || cmp(b.t.date, a.t.date));
}
// Cuánto valía esa mensualidad un día: antes de la devolución, completa
const vale = (x, d) => r2(x.amt - (x.quita || []).reduce((a, q) => a + (q.date <= d ? q.amt : 0), 0));
// Mensualidades que se cobran después del próximo corte, sin las que ya pagaste por adelantado. Las de antes de la app van como las escribiste: su total ya está en el saldo.
// Lo demás que debes es lo más que pueden sumar las compras nuevas. Archivar la tarjeta no las cancela
export function mensualidades(s, accId, date = todayStr()) {
  const c = cardStatus(s, accId, date), previas = {}; let antes = 0; for (const m of accById(s, accId).msiPrev || []) if (m.left > 0 && m.monthly > 0) for (const x of prevMsiSchedule(accById(s, accId), m)) if (x.cut > date) { previas[x.cut] = r2((previas[x.cut] || 0) + x.amt); antes = r2(antes + x.amt); }
  let queda = Math.max(0, r2(c.debt - antes)); return c.upcoming.filter(u => u.cut > c.nextCut).map(u => { const p = previas[u.cut] || 0, n = Math.min(queda, r2(u.amt - p)); queda = r2(queda - n); return { cut: u.cut, amt: r2(p + n) }; });
}
export const cardStatus = (s, accId, date = todayStr(), plan = null) => (plan ? tarjeta(s, accId, date, plan) : unaVez(s, `tarjeta|${accId}|${date}`, () => tarjeta(s, accId, date, planMsi(s, accId)), x => structuredClone(x)));
function tarjeta(s, accId, date, plan) {
  const acc = accById(s, accId);
  const txs = liveTx(s).filter(t => t.acc === accId || t.to === accId);
  const schedule = [...plan.l], usado = plan.usado;
  for (const m of acc.msiPrev || []) if (m.left > 0 && m.monthly > 0) for (const x of prevMsiSchedule(acc, m)) schedule.push({ ...x, prev: m });
  const saldo = saldoDe(s, accId, txs), debtAt = d => -(saldo(d) || 0);
  // Lo que compraste a meses después de d aún no era deuda ese día: restarlo borraría lo que ya debías
  const unbilled = d => r2(schedule.filter(x => x.cut > d && !(x.t && x.t.date > d)).reduce((a, x) => a + vale(x, d), 0));
  const debt = r2(debtAt(date));
  const known = !!acc.cutDay;
  const cut = lastCut(acc, date), nCut = nextCut(acc, date);
  const msiPending = unbilled(date), porVenir = schedule.filter(x => x.cut > date && !(x.t?.date > date) && vale(x, date) > 0);
  const msiNext = r2(porVenir.filter(x => x.cut <= nCut).reduce((a, x) => a + vale(x, date), 0));
  const msiLater = r2(msiPending - msiNext);
  // Estado de cuenta del último corte: deuda a esa fecha sin las mensualidades MSI que aún no se cobraban
  // Si capturaste el pago de tu último estado de cuenta (por ejemplo, al empezar), ese dato manda
  const atCut = acc.stmt && acc.stmt.cut === cut ? r2(acc.stmt.amt) : r2(Math.max(0, debtAt(cut) - unbilled(cut)));
  const paid = r2(txs.filter(t => t.date > cut && t.date <= date && ((t.kind === 'transfer' && t.to === accId) || (t.kind === 'reembolso' && t.acc === accId))).reduce((a, t) => a + t.amt - (usado.get(t.id) || 0), 0));
  const toPay = r2(Math.max(0, atCut - paid));
  const periodCharges = r2(Math.max(0, debt - msiPending - toPay));
  return {
    known, debt, cut, payDate: payDateFor(acc, cut), nextCut: nCut, nextPayDate: payDateFor(acc, nCut),
    atCut, paid, toPay, periodCharges, msiPending, msiNext, msiLater,
    nextStatement: r2(Math.max(0, debt - msiLater - toPay)), // estimado del próximo estado de cuenta
    // Mensualidades MSI comprometidas por corte futuro
    upcoming: Object.entries(porVenir.reduce((m, x) => { m[x.cut] = r2((m[x.cut] || 0) + vale(x, date)); return m; }, {})).sort().map(([cut, amt]) => ({ cut, payDate: payDateFor(acc, cut), amt })),
    plans: [...txs.filter(t => t.kind === 'gasto' && t.acc === accId && t.msi > 1).map(t => ({ desc: t.desc || t.cat, total: t.amt, n: t.msi, left: porVenir.filter(x => x.t === t).length, monthly: r2(t.amt / t.msi) })),
      ...(acc.msiPrev || []).map(m => ({ desc: m.desc, total: r2(m.monthly * m.left), n: m.left, left: prevMsiSchedule(acc, m).filter(x => x.cut > date).length, monthly: m.monthly }))].filter(p => p.left > 0)
  };
}

// Tu banco cambió las fechas: lo que ya había cortado conserva las suyas. corrige: las de hoy estaban mal escritas; los cambios anteriores del banco sí ocurrieron y se quedan.
// Si al corregir quedan las mismas que antes del último cambio, ese cambio nunca existió
export function cambiaFechas(s, accId, cutDay, payDay, date = todayStr(), corrige = false) {
  const a = accById(s, accId); if (a.cutDay === cutDay && a.payDay === payDay) return;
  if (corrige) { const l = [...(a.ciclos || [])]; while (l.length && l.at(-1).cutDay === cutDay && l.at(-1).payDay === payDay) l.pop(); if (l.length) a.ciclos = l; else delete a.ciclos; }
  else if (a.cutDay && a.payDay && a.ciclos?.at(-1)?.hasta !== date) a.ciclos = [...(a.ciclos || []), { hasta: date, cutDay: a.cutDay, payDay: a.payDay }];
  a.cutDay = cutDay; a.payDay = payDay;
}
const pagado = (s, accId, desde, hasta, ajustes, usado) => r2(liveTx(s).filter(t => t.date > desde && t.date <= hasta && ((t.kind === 'transfer' && t.to === accId) || ((t.kind === 'reembolso' || (ajustes && t.kind === 'ajuste')) && t.acc === accId && t.amt > 0))).reduce((a, t) => a + t.amt - (usado.get(t.id) || 0), 0));
// Estados de cuenta ya cerrados que siguen sin cubrirse, del más viejo al más nuevo, cada uno con lo suyo: lo que pagas cubre primero el más viejo
function sinCubrir(s, a, date, ajustes, plan) {
  const l = [], hoy = cardStatus(s, a.id, date, plan); let c = hoy, tope = r2(Math.max(0, hoy.debt - hoy.msiPending)); // nunca más de lo que hoy debes
  const debe = c => Math.min(tope, Math.max(0, r2(c.atCut - pagado(s, a.id, c.cut, date, ajustes, plan.usado)))); let left = debe(c);
  for (let i = 0; i < 24 && left > 0; i++) {
    const previo = a.stmt?.cut === c.cut ? null : cardStatus(s, a.id, addDays(c.cut, -1), plan), antes = previo ? Math.min(left, debe(previo)) : 0; // antes de lo que escribiste no se sabe
    if (r2(left - antes) > 0) l.unshift({ cut: c.cut, payDate: c.payDate, amt: r2(left - antes) }); if (!previo) break; c = previo; left = antes;
  }
  if (left > 0 && l.length && a.stmt?.cut !== c.cut) l[0].amt = r2(l[0].amt + left); return l;
}
// Única lectura de cuánto y cuándo pagar una tarjeta. Todas las secciones salen de aquí.
// vencido: { amt, since } · partes: lo que ya cortó y no vence, de lo más próximo a lo más lejano · amt y fecha: lo primero que hay que atender
export function pagoTarjeta(s, accId, date = todayStr()) {
  const a = accById(s, accId); if (!a?.cutDay || !a.payDay) return { conocida: false, vencido: null, partes: [], amt: 0, fecha: null };
  s = { ...s, tx: liveTx(s).filter(t => t.acc === accId || t.to === accId) }; const plan = planMsi(s, accId); // solo lo de esta tarjeta, y sus mensualidades se calculan una vez
  // Un ajuste de saldo puede quitar un vencido, pero no reduce lo que Norte te pide pagar: no se sabe si fue un pago
  const orden = q => sinCubrir(s, a, date, q, plan).sort((x, y) => x.payDate.localeCompare(y.payDate)), v = orden(true).filter(x => x.payDate < date), partes = orden(false).filter(x => x.payDate >= date), vencido = v.length ? { amt: r2(v.reduce((t, x) => t + x.amt, 0)), since: v[0].payDate } : null;
  // El total por vencer es el de cardStatus (respeta lo que escribiste de tu estado de cuenta); aquí solo se reparte por fecha
  const c = cardStatus(s, accId, date, plan), total = r2(c.toPay - (vencido?.amt || 0)); if (total > 0 && !partes.length && c.payDate >= date) partes.push({ cut: c.cut, payDate: c.payDate, amt: 0 });
  let falta = r2(total - partes.reduce((t, x) => t + x.amt, 0)); for (const x of partes) { const y = Math.max(0, r2(x.amt + falta)); falta = r2(falta + x.amt - y); x.amt = y; } while (partes.length && !partes[0].amt) partes.shift(); for (let i = partes.length - 1; i > 0; i--) if (partes[i].payDate === partes[i - 1].payDate) { partes[i - 1].amt = r2(partes[i - 1].amt + partes[i].amt); partes.splice(i, 1); }
  return { conocida: true, vencido, partes, amt: vencido ? vencido.amt : partes[0]?.amt || 0, fecha: vencido ? vencido.since : partes[0]?.payDate || null };
}
// Lo que falta de un estado de cuenta cuya fecha límite ya pasó, aunque ya haya otro corte. since: la fecha límite más antigua sin cubrir
export const cardOverdue = (s, accId, date = todayStr()) => pagoTarjeta(s, accId, date).vencido;

// ---------- Proyección de cierre de mes ----------
export function monthProjection(s, date = todayStr()) {
  const ym = monthOf(date), day = parseD(date).getDate(), dim = daysInMonth(ym);
  const st = monthStats(s, ym, day);
  const fixedUsed = misFijos(s, monthStart(ym), date).used;
  const variable = st.txs.filter(t => !t.recur && !fixedUsed.has(t.id) && !(t.msi > 1)).reduce((x, t) => x + t.amt, 0);
  const m = misFijos(s, addDays(date, 1), monthEnd(ym)), pend = [...m.late, ...m.pending]; // lo vencido también está por salir
  const pendExp = pend.filter(p => p.r.kind === 'gasto').reduce((x, p) => x + p.amt, 0);
  const pendInc = pend.filter(p => p.r.kind === 'ingreso').reduce((x, p) => x + p.amt, 0);
  const daily = day > 0 ? variable / day : 0;
  const expense = r2(st.expense + daily * (dim - day) + pendExp);
  const income = r2(st.income + pendInc);
  return { expense, income, net: r2(income - expense), reliable: day >= 7 };
}

// ---------- Historial de patrimonio (fin de cada mes) ----------
// La app guarda un solo precio por inversión, el más reciente. De antes solo hay evidencia en los cierres semanales, que anotan los precios de ese día.
// y, desde motores/precios.js, un cierre por mes de cada inversión y del dólar (px:CLAVE:AAAA-MM) y las correcciones por día (pxc:CLAVE:AAAA-MM-DD).
// Un fin de mes usa el último precio anotado ese mes (de 31 días o menos). Si no lo hay, el valor no se sabe: no se rellena con el precio de hoy
const VIEJO = 31;
export function patrimonyAt(s, d) {
  const p = patrimony(s, d); if (d >= todayStr()) return { value: p.value, contrib: p.netContrib, sinPrecio: [] };
  const sirve = x => !!x && x <= d && diffDays(x, d) <= VIEJO, fotos = Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('cierre:') && x?.v?.pos && x.v.date <= d && x.v.date >= monthStart(monthOf(d))).map(([, x]) => x.v).sort((a, b) => b.date.localeCompare(a.date));
  const mes = monthOf(d), cerrado = k => { const v = s.wealth?.cfg?.[`px:${k}:${mes}`]?.v; const c = Object.entries(s.wealth?.cfg || {}).filter(([i, x]) => i.startsWith(`pxc:${k}:${mes}`) && x?.v?.p > 0 && sirve(x.v.d)).map(([, x]) => x.v).sort((a, b) => (a.d < b.d ? 1 : -1))[0]; return c && !(v?.p > 0 && sirve(v.d) && v.d > c.d) ? c : v?.p > 0 && sirve(v.d) ? v : null; };
  const unidad = q => {
    const l = [], m = cerrado(q.ticker), dl = m?.c === 'USD' ? cerrado('$') : null; if (q.ticker === CASH_USD && cerrado('$')) l.push({ d: cerrado('$').d, v: cerrado('$').p }); else if (m && (m.c === 'MXN' || dl)) l.push({ d: m.d, v: m.p * (dl?.p ?? 1) });
    for (const f of fotos) { const x = Object.entries(f.pos).find(([k, x]) => k.split('@')[0] === q.ticker && x.q > 0 && x.p > 0 && sirve(x.d))?.[1]; if (x && (x.fx === 0 && !x.us || f.usd > 0)) { l.push({ d: x.d, v: x.v / x.q }); break; } }
    const fx = q.cur === 'MXN' ? 1 : sirve(s.fx[q.cur]?.date) ? s.fx[q.cur].rate : null; if (q.price > 0 && fx && sirve(q.priceDate)) l.push({ d: q.priceDate, v: q.price * fx });
    return l.sort((a, b) => b.d.localeCompare(a.d))[0]?.v ?? null;
  };
  let value = p.value; const sinPrecio = new Set(); for (const q of Object.values(holdings(s, d))) { if (Math.abs(q.qty) < 1e-8 || blockOf(s, q.acc) !== 'patrimonio') continue; const u = unidad(q); if (u == null) sinPrecio.add(q.ticker); else value = r2(value - (q.value ?? q.cost) + r2(q.qty * u)); }
  return { value: sinPrecio.size ? null : value, contrib: p.netContrib, sinPrecio: [...sinPrecio] };
}
export function patrimonySeries(s, months = 12, date = todayStr()) {
  const out = [];
  let ym = monthOf(date);
  const first = s.created ? monthOf(s.created) : ym;
  const list = [];
  for (let i = 0; i < months; i++) { list.unshift(ym); if (ym <= first) break; ym = prevMonth(ym); }
  for (const m of list) {
    const d = m === monthOf(date) ? date : monthEnd(m);
    out.push({ ym: m, ...patrimonyAt(s, d) });
  }
  return out;
}

// ---------- Exposición real (acciones + vía ETFs) ----------
export function exposure(s) {
  const h = holdings(s);
  let total = 0; const direct = {};
  for (const p of Object.values(h)) { if (!p.qty || p.ticker === CASH_USD || s.assets[p.ticker]?.cls === 'efectivo') continue; const v = p.value ?? p.cost; total += v; direct[p.ticker] = (direct[p.ticker] || 0) + v; }
  const real = { ...direct };
  for (const [etf, w] of Object.entries(s.etfWeights)) {
    if (!direct[etf]) continue;
    for (const [tk, x] of Object.entries(w)) { if (!x.pct) continue; real[tk] = (real[tk] || 0) + direct[etf] * x.pct / 100; }
  }
  return { total: r2(total), direct, real };
}

// ---------- Interés de cuentas de ahorro ----------
// Estimación con tasa anual capitalizable diariamente (sin impuestos). Con tope, lo que lo rebasa gana la otra tasa (o nada, si no se sabe).
export function savingsYield(balance, annualPct, limit = null, overPct = null) {
  if (!annualPct || balance <= 0) return null;
  if (limit > 0) {
    let g = 0; const day = () => { const B = balance + g, i = Math.min(B, limit); return (i * annualPct + (B - i) * (overPct || 0)) / 36500; }, daily = r2(day()); let monthly = 0;
    for (let d = 1; d <= 365; d++) { g += day(); if (d === 30) monthly = r2(g); }
    return { daily, monthly, yearly: r2(g) };
  }
  const rd = annualPct / 100 / 365;
  return { daily: r2(balance * rd), monthly: r2(balance * (Math.pow(1 + rd, 30) - 1)), yearly: r2(balance * (Math.pow(1 + rd, 365) - 1)) };
}

// ---------- Proyección compuesta ----------
export function project({ start, monthly, annualPct, inflPct = 0, years }) {
  const rm = Math.pow(1 + annualPct / 100, 1 / 12) - 1;
  let v = start, contrib = start;
  const pts = [{ y: 0, v, contrib }];
  for (let m = 1; m <= years * 12; m++) {
    v = v * (1 + rm) + monthly; contrib += monthly;
    if (m % 12 === 0) pts.push({ y: m / 12, v: r2(v), contrib: r2(contrib), real: r2(v / Math.pow(1 + inflPct / 100, m / 12)) });
  }
  return pts;
}

// ---------- Validación de movimientos ----------
// Operaciones en dólares: un solo registro mueve efectivo en USD, títulos y costos
export const isUsdOp = t => (t.cur === 'USD' && USD_KINDS.includes(t.kind)) || t.kind === 'cambio' || (t.kind === 'transfer' && t.usd > 0);
// Se vende desde la casa donde están los títulos
function tooMany(h, t) {
  const have = heldAt(h, t.ticker, t.acc)?.qty || 0; if (!(t.qty > have + 1e-8)) return [];
  return [`Solo tienes ${have} títulos de ${t.ticker}${(heldAll(h, t.ticker)?.qty || 0) > have ? ' en esa cuenta. Elige la casa de bolsa donde los tienes' : ''}.`];
}
function validateUsd(s, t) {
  const e = [], s2 = t.id ? { ...s, tx: s.tx.filter(x => x.id !== t.id) } : s; // al editar, sin el propio registro
  const h = holdings(s2), money = n => 'US$' + (+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!t.date || !/^\d{4}-\d\d-\d\d$/.test(t.date)) e.push('Falta la fecha.');
  const usdAcc = t.kind === 'transfer' ? (t.usdAt === 'to' ? t.to : t.acc) : t.acc;
  if (accById(s, usdAcc)?.type !== 'inversion') e.push('Elige la cuenta de casa de bolsa.');
  const cash = heldAt(h, CASH_USD, usdAcc)?.qty || 0;
  const need = n => { if (n > cash + 1e-6 && !noPide(s, t)) e.push(`Solo tienes ${money(cash)} en efectivo en dólares. Registra primero el depósito o la conversión.`); };
  if (!(t.usd > 0)) e.push('Escribe el monto en dólares.');
  if (t.feeUSD < 0) e.push('La comisión no puede ser negativa.');
  if (t.kind === 'compra') { if (!t.ticker || !(t.qty > 0)) e.push('Indica el ticker y cuántos títulos.'); else need(t.usd + (t.feeUSD || 0)); }
  if (t.kind === 'venta') { if (!t.ticker || !(t.qty > 0)) e.push('Indica el ticker y cuántos títulos.'); else if (!noPide(s, t)) e.push(...tooMany(h, t)); if ((t.feeUSD || 0) > t.usd) e.push('La comisión es mayor que la venta.'); }
  if (t.kind === 'dividendo' && (t.feeUSD || 0) >= t.usd) e.push('La retención no puede ser mayor que el dividendo.');
  if (t.kind === 'comision') need(t.usd);
  if (t.kind === 'cambio' || t.kind === 'transfer') {
    if (!(t.amt > 0)) e.push('Escribe el monto en pesos.');
    if (t.kind === 'cambio' && !['mxn2usd', 'usd2mxn'].includes(t.dir)) e.push('Elige la dirección del cambio.');
    if (t.kind === 'transfer') { if (!accById(s, t.to) || !accById(s, t.acc)) e.push('Elige las dos cuentas.'); if (t.to === t.acc) e.push('Origen y destino son la misma cuenta.'); }
    if ((t.kind === 'cambio' && t.dir === 'usd2mxn') || (t.kind === 'transfer' && t.usdAt !== 'to')) need(t.usd);
  }
  return e;
}
// Una posición se lleva en una sola moneda: mezclarlas falsearía su costo promedio
const heldIn = (s, t, usd) => liveTx(s).some(x => x.id !== t.id && x.ticker === t.ticker && ['compra', 'posicion'].includes(x.kind) && (x.cur === 'USD') === usd);
// Lo que un cambio dejaría sin cuadrar y hoy sí cuadra. Lo que ya estaba mal no impide registrar ni corregir otra cosa
const DE_INVERSION = t => !!t && (['compra', 'venta', 'posicion', 'dividendo'].includes(t.kind) || touchesUsd(t));
function nuevosHuecos(s, tx, propio) {
  const dia = d => d.split('-').reverse().join('/'), usd = n => 'US$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const junta = q => { const m = new Map(); for (const x of huecos(q)) { const k = deTitulos(x) + x.id, y = m.get(k); m.set(k, y ? { ...y, falta: r6(y.falta + x.falta), tenia: Math.min(y.tenia, x.tenia), casa: true } : { ...x, casa: x.tipo.toLowerCase().endsWith('casa') }); } return m; }, antes = junta(s);
  return [...junta({ ...s, tx })].filter(([k, x]) => x.falta > (antes.get(k)?.falta || 0) + (deTitulos(x) ? 1e-6 : .005)).map(([, x]) => {
    const op = { compra: 'compra', venta: 'venta', comision: 'comisión', cambio: 'conversión', transfer: 'transferencia' }[x.kind], de = x.ticker === CASH_USD ? 'en dólares' : 'de ' + x.ticker, ahi = x.casa ? ' en esa casa de bolsa' : '';
    if (deTitulos(x)) return x.id === propio ? `El ${dia(x.date)} solo tenías ${x.tenia} títulos de ${x.ticker}${ahi}. Revisa la fecha o registra antes la compra.` : `La venta de ${x.ticker} del ${dia(x.date)} se quedaría sin la compra de ${x.falta} títulos${ahi} y su ganancia sería falsa. Corrige o borra primero esa venta.`;
    return x.id === propio ? `El ${dia(x.date)} solo tenías ${usd(x.tenia)} en efectivo en dólares${ahi}. Revisa la fecha o registra antes el depósito.` : `La ${op} ${de} del ${dia(x.date)} se quedaría sin ${usd(x.falta)}${ahi} para pagarse. Corrígela o bórrala primero.`;
  });
}
// Corregir algo que ya no cuadraba, sin sacar más que antes, siempre se puede
const noPide = (s, t) => { const y = t.id && s.tx.find(x => x.id === t.id && !x.del); return !!y && y.kind === t.kind && y.acc === t.acc && y.ticker === t.ticker && (t.kind === 'venta' ? t.qty <= y.qty : (t.usd || 0) + (t.feeUSD || 0) <= (y.usd || 0) + (y.feeUSD || 0)); };
const cuadra = (s, t) => { const ya = t.id && s.tx.find(x => x.id === t.id); if (!DE_INVERSION(t) && !DE_INVERSION(ya)) return []; const y = { ts: now(), ...(ya || {}), ...t, id: t.id || '(nuevo)' }; delete y.del; return nuevosHuecos(s, ya ? s.tx.map(x => (x === ya ? y : x)) : [...s.tx, y], y.id); };
// Por qué no conviene borrar un movimiento. Vacío: se puede
export const alBorrar = (s, id) => (DE_INVERSION(s.tx.find(x => x.id === id)) ? nuevosHuecos(s, s.tx.filter(x => x.id !== id), id) : []);
export function validateTx(s, t) { const e = valida(s, t); return e.length ? e : cuadra(s, t); }
// Un monto infinito o un día que no existe (31 de febrero) no se puede sumar ni ordenar
const real = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && ymd(parseD(d)) === d, NUMEROS = ['amt', 'qty', 'usd', 'fee', 'feeUSD', 'fx', 'cost', 'costUSD', 'valIni', 'valIniUSD'];
function valida(s, t) {
  if (NUMEROS.some(k => Math.abs(+t[k]) === Infinity)) return ['Hay un monto infinito: escríbelo de nuevo.'];
  if (/^\d{4}-\d\d-\d\d$/.test(t.date || '') && !real(t.date)) return ['Esa fecha no existe.'];
  if (isUsdOp(t)) {
    const e = validateUsd(s, t);
    if (['compra', 'venta'].includes(t.kind) && t.ticker && heldIn(s, t, false)) e.push(`${t.ticker} está registrada en pesos: usa "Registrar compra o venta".`);
    return e;
  }
  const e = [];
  if (['compra', 'venta'].includes(t.kind) && t.ticker && heldIn(s, t, true)) e.push(`${t.ticker} está registrada en dólares: usa "Operación en dólares".`);
  if (t.kind === 'posicion') {
    // Inversión que ya tenías: no mueve efectivo
    if (!t.ticker) e.push('Escribe el ticker.');
    if (t.ticker && t.ticker !== CASH_USD && heldIn(s, t, t.cur !== 'USD')) e.push(`${t.ticker} ya está registrada en ${t.cur === 'USD' ? 'pesos' : 'dólares'}. Una inversión se lleva en una sola moneda.`);
    if (!(t.qty > 0)) e.push('Indica cuántos títulos tienes.');
    if (!(t.cost > 0) && !(t.valIni > 0)) e.push('Escribe el costo promedio o el precio actual.');
    if (!t.date || !/^\d{4}-\d\d-\d\d$/.test(t.date)) e.push('Falta la fecha.');
    if (accById(s, t.acc)?.type !== 'inversion') e.push('Elige la cuenta de inversión.');
    return e;
  }
  if (!(t.amt > 0) && t.kind !== 'ajuste') e.push('El monto debe ser mayor a cero.');
  if (t.kind === 'ajuste' && !t.amt) e.push('El ajuste no puede ser cero.');
  if (!t.date || !/^\d{4}-\d\d-\d\d$/.test(t.date)) e.push('Falta la fecha.');
  if (!accById(s, t.acc)) e.push('Elige una cuenta.');
  if (t.kind === 'transfer') { if (!accById(s, t.to)) e.push('Elige la cuenta destino.'); if (t.to === t.acc) e.push('Origen y destino son la misma cuenta.'); }
  if ((t.kind === 'compra' || t.kind === 'venta') && (!t.ticker || !(t.qty > 0))) e.push('Indica el ticker y cuántos títulos.');
  if (t.kind === 'venta' && !noPide(s, t)) e.push(...tooMany(holdings(t.id ? { ...s, tx: s.tx.filter(x => x.id !== t.id) } : s), t));
  if ((t.kind === 'gasto' || t.kind === 'reembolso' || t.kind === 'ingreso') && !t.cat) e.push('Elige una categoría.');
  if (t.msi != null && t.msi !== 0) {
    if (t.kind !== 'gasto' || accById(s, t.acc)?.type !== 'credito') e.push('Los meses sin intereses solo aplican a compras con tarjeta de crédito.');
    else if (!(Number.isInteger(t.msi) && t.msi >= 2 && t.msi <= 48)) e.push('Los meses sin intereses deben ser entre 2 y 48.');
  }
  return e;
}

// Huella exacta (se guarda en los movimientos importados)
export const fingerprint = t => [t.date, t.kind, r2(t.amt), (t.desc || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 24)].join('|');

// Posible duplicado al registrar: misma cuenta (y destino), tipo, monto y día, sin importar la descripción
export function isDuplicate(s, t) {
  return liveTx(s).some(x => x.id !== t.id && x.acc === t.acc && (x.to || null) === (t.to || null) && x.kind === t.kind && r2(x.amt) === r2(t.amt) && x.date === t.date);
}

// ---------- Operaciones con historial ----------
export function addTx(s, t) {
  const at = now();
  const x = { id: uid(), ts: at, ...t, amt: r2(t.amt) };
  s.tx.push(x);
  s.log.push({ at, op: 'alta', id: x.id });
  return x;
}

export function updateTx(s, id, patch) {
  { const { hist, horas, rec, id: _i, ts, ...rest } = patch; patch = rest; } // el historial solo crece: el formulario trae uno viejo
  const t = s.tx.find(x => x.id === id);
  if (!t) return null;
  const before = { ...t }; delete before.hist; delete before.horas; delete before.rec;
  const at = now();
  t.hist = [...(t.hist || []), { at, before }];
  Object.assign(t, patch, { upd: at }); for (const k of Object.keys(patch)) if (patch[k] === undefined) delete t[k]; // lo que se manda vacío se quita: elegir "de contado" borra los meses
  if ('amt' in patch) t.amt = r2(t.amt);
  s.log.push({ at: Date.now(), op: 'edición', id });
  return t;
}

export function deleteTx(s, id) { const t = s.tx.find(x => x.id === id); if (t) { t.del = now(); t.upd = t.del; s.log.push({ at: Date.now(), op: 'baja', id }); } return t; }
export function restoreTx(s, id) { const t = s.tx.find(x => x.id === id); if (t) { delete t.del; t.upd = now(); s.log.push({ at: Date.now(), op: 'restaurar', id }); } return t; }

// Conciliación: deja el saldo registrado igual al real con un ajuste transparente.
// mode: 'ajuste' (sin clasificar, por omisión) | 'rendimiento' | 'aportacion' | 'retiro'.
// Aportación y retiro necesitan la otra cuenta (other) y el tipo de transferencia (sub).
export function reconcile(s, accId, realBalance, date = todayStr(), mode = 'ajuste', other = null, sub = null) {
  const b = balances(s, date)[accId] || 0;
  const diff = r2(realBalance - b);
  if (!diff) return null;
  if (mode === true) mode = 'rendimiento';
  if (mode === 'rendimiento' && diff > 0) return addTx(s, { kind: 'rendimiento', acc: accId, amt: diff, date, desc: 'Rendimientos (cuadre con saldo real)' });
  if (mode === 'aportacion' && diff > 0 && other) return addTx(s, { kind: 'transfer', sub: sub || 'inversion', acc: other, to: accId, amt: diff, date, desc: 'Aportación (cuadre con saldo real)' });
  if (mode === 'retiro' && diff < 0 && other) return addTx(s, { kind: 'transfer', sub: sub || 'retiro_rend', acc: accId, to: other, amt: -diff, date, desc: 'Retiro (cuadre con saldo real)' });
  return addTx(s, { kind: 'ajuste', sub: 'conciliacion', acc: accId, amt: diff, date, desc: 'Conciliación con saldo real' });
}

// Saldo calculado vs. saldo reportado por la institución. No corrige nada: solo compara y sugiere.
export function reconRows(s, asOf = todayStr()) {
  const v = accountValues(s, asOf), h = holdings(s, asOf);
  return s.accounts.filter(a => !a.archived).map(a => {
    const x = v[a.id], calc = a.type === 'inversion' ? x.value : x.cash;
    const rep = a.reported || null;
    const diff = rep ? r2(rep.amt - calc) : null;
    let hint = '';
    if (diff) {
      const up = diff > 0;
      if (a.type === 'ahorro') hint = up ? 'Probablemente rendimientos que aún no registras.' : 'Un retiro, comisión o retención de impuestos sin registrar.';
      else if (a.type === 'inversion') {
        const dates = Object.values(h).filter(p => p.acc === a.id && p.qty > 0).map(p => p.priceDate).filter(Boolean).sort();
        hint = `Precios o tipo de cambio desactualizados${dates.length ? ` (precios del ${dates[0]})` : ''}, rendimientos del efectivo, dividendos o comisiones sin registrar.`;
      } else if (a.type === 'credito') hint = 'Cargos o pagos sin registrar, o cargos que el banco aún no aplica.';
      else hint = up ? 'Un ingreso o reembolso sin registrar.' : 'Un gasto sin registrar.';
    }
    return { acc: a, calc, estimated: a.type === 'inversion' && x.estimated, reported: rep?.amt ?? null, date: rep?.date || null, diff, hint };
  });
}

// Convierte el saldo global de una casa de bolsa en sus componentes, sin crear dinero ni rendimientos:
// el saldo inicial se reemplaza por el efectivo en pesos y cada posición se registra como "posición inicial"
// (no mueve efectivo). Así el valor de la cuenta sale de sus componentes y no se duplica.
// comp = { fx, mxnCash, usdCash, rows: [{ ticker, cls, market, qty, avgUSD, priceUSD, fxBuy }] }
export function splitBalance(s, accId, comp) {
  const a = accById(s, accId);
  const errs = [];
  if (a?.type !== 'inversion') errs.push('Solo aplica a cuentas de casa de bolsa.');
  const ini = liveTx(s).find(t => t.acc === accId && t.kind === 'ajuste' && t.sub === 'inicial');
  if (!ini) errs.push('Esta cuenta no tiene saldo inicial que desglosar. Agrega tus posiciones una por una.');
  if (Object.values(holdings(s)).some(p => p.acc === accId && p.qty > 0)) errs.push('La cuenta ya tiene posiciones: agrégalas o edítalas una por una.');
  const rows = (comp.rows || []).filter(r => r.ticker);
  const needFx = rows.length || comp.usdCash > 0;
  if (needFx && !(comp.fx > 0)) errs.push('Escribe el tipo de cambio de hoy.');
  for (const r of rows) {
    if (!(r.qty > 0)) errs.push(`Indica los títulos de ${r.ticker}.`);
    if (!(r.priceUSD > 0)) errs.push(`Indica el precio actual de ${r.ticker} en dólares.`);
  }
  if (!(comp.mxnCash >= 0)) errs.push('Indica el efectivo en pesos (0 si no tienes).');
  if (errs.length) return { errs };
  const fx = comp.fx || null, d = ini.date, today = todayStr();
  const otherCash = r2((balances(s)[accId] || 0) - ini.amt);
  const newIni = r2(comp.mxnCash - otherCash);
  // Mismo redondeo que la valuación de posiciones, para que el total cuadre al centavo
  const lots = rows.map(r => ({ ...r, ticker: r.ticker.toUpperCase(), valUSD: +(r.qty * r.priceUSD).toFixed(6), valMXN: r2(r.qty * r.priceUSD * fx) }));
  if (comp.usdCash > 0) lots.push({ ticker: 'USD', cls: 'efectivo', market: 'Efectivo', qty: comp.usdCash, avgUSD: 1, priceUSD: 1, valUSD: r2(comp.usdCash), valMXN: r2(comp.usdCash * fx), fxBuy: null });
  const total = r2(comp.mxnCash + lots.reduce((x, l) => x + l.valMXN, 0));
  const before = r2(accountValues(s)[accId].value);
  if (comp.dryRun) return { total, before, diff: r2(total - before), newIni };
  updateTx(s, ini.id, { amt: newIni, desc: 'Saldo inicial (efectivo en pesos, desglosado)' });
  for (const l of lots) {
    const x = { kind: 'posicion', ticker: l.ticker, qty: l.qty, acc: accId, date: d, desc: 'Posición inicial (desglose del saldo)', amt: 0, cur: 'USD', valIniUSD: l.valUSD, valIni: l.valMXN, fxIni: fx };
    if (l.avgUSD > 0) x.costUSD = r2(l.qty * l.avgUSD);
    if (x.costUSD && l.fxBuy > 0) { x.cost = r2(x.costUSD * l.fxBuy); x.fxBuy = l.fxBuy; }
    addTx(s, x);
    s.assets[l.ticker] = { ...(s.assets[l.ticker] || {}), name: s.assets[l.ticker]?.name || (l.ticker === 'USD' ? 'Efectivo en dólares' : l.ticker), cls: l.cls || 'accion', market: l.market || 'EE.UU.', cur: 'USD' };
    s.prices[l.ticker] = { price: l.priceUSD, cur: 'USD', date: today };
  }
  if (fx) s.fx.USD = { rate: fx, date: today };
  return { total, before, diff: r2(total - before), newIni };
}

// Rendimientos del capital patrimonial separados por origen. Nunca supone que el saldo inicial fue capital aportado.
export function patrimonyBreakdown(s, asOf = todayStr()) {
  const f = patrimonyFlows(s, null, asOf), p = patrimony(s, asOf), h = holdings(s, asOf);
  const pat = a => a && a.block === 'patrimonio';
  let start = 0, capKnown = 0, histKnown = 0;
  const unknown = new Set();
  for (const t of liveTx(s)) {
    if (t.date > asOf) continue;
    const a = accById(s, t.acc); if (!pat(a)) continue;
    if (t.kind === 'ajuste' && (t.sub === 'inicial' || t.sub === 'inicial_rend')) {
      start = r2(start + t.amt);
      if (t.sub === 'inicial_rend') histKnown = r2(histKnown + t.amt);
      else if (a.capUnknown) unknown.add(a.name); else capKnown = r2(capKnown + t.amt);
    }
    if (t.kind === 'posicion') {
      const v = t.valIni > 0 ? t.valIni : (t.cost || 0);
      start = r2(start + v);
      if (t.cost > 0) { capKnown = r2(capKnown + t.cost); histKnown = r2(histKnown + v - t.cost); }
      else unknown.add(`${t.ticker} (${a.name})`);
    }
  }
  const newNet = r2(f.aportaciones + f.ingresosDirectos - f.retirosCap);
  // Lo generado desde que usas la app, incluido lo que ya retiraste o gastaste
  const generated = r2(p.value - start - newNet + f.retirosRend + f.gastosPagados - (p.sinCompra || 0));
  let fxEff = 0, assetEff = 0, mxnPos = 0, splitUnknown = false;
  for (const x of Object.values(h)) {
    if (!pat(accById(s, x.acc))) continue;
    if (x.usd.any) { if (x.usd.sinceFx != null) { fxEff += x.usd.sinceFx; assetEff += x.usd.sinceAsset; } else if (x.qty || x.usd.rsAsset || !x.usd.rsKnown) splitUnknown = true; continue; }
    if (!x.qty) continue;
    if (x.value != null) mxnPos += x.value - (x.history.filter(t => t.kind === 'posicion').reduce((a, t) => a + (t.valIni || t.cost || 0), 0) + x.history.filter(t => t.kind === 'compra').reduce((a, t) => a + t.amt + (t.fee || 0), 0));
  }
  // Retirable sin afectar el capital original: solo si se conoce todo el capital (ya descuenta pérdidas y retiros previos)
  const v = accountValues(s, asOf);
  const liquidNow = r2(s.accounts.filter(a => pat(a) && !a.archived).reduce((x, a) => x + (a.type === 'ahorro' ? (a.liq === 'congelada' ? 0 : Math.max(0, v[a.id].cash)) : a.type === 'inversion' ? Math.max(0, v[a.id].cash) : 0), 0));
  const withdrawable = p.histUnknown ? null : p.withdrawable;
  return {
    withdrawable, withdrawableNow: withdrawable == null ? null : Math.min(withdrawable, liquidNow), liquidNow,
    value: p.value, start, capKnown, capUnknown: [...unknown], histKnown,
    newContrib: newNet, generated, retired: r2(f.retirosRend + f.gastosPagados), reinvested: r2(generated - f.retirosRend - f.gastosPagados),
    interest: f.intereses, dividends: f.dividendos, realized: p.realized,
    assetEffect: r2(assetEff + mxnPos), fxEffect: r2(fxEff), splitUnknown, estimated: p.estimated
  };
}

// ---------- Ahorro con rendimiento: tasa vigente y rendimiento estimado ----------
// Historial de tasas: [{ rate, from }]. La tasa de un día es la última que entró en vigor antes o ese día.
export const rateHistory = a => (a.rateHist?.length ? a.rateHist : a.rate ? [{ rate: a.rate, from: a.rateDate || '0000-01-01' }] : []).slice().sort((x, y) => x.from.localeCompare(y.from));
export const rateAt = (a, d) => rateHistory(a).filter(x => x.from <= d).at(-1)?.rate ?? null;
export function setRate(a, rate, from = todayStr()) {
  const hs = rateHistory(a).filter(x => x.from !== from);
  if (rate != null) hs.push({ rate, from });
  a.rateHist = hs.sort((x, y) => x.from.localeCompare(y.from));
  const cur = rateAt(a, todayStr()) ?? a.rateHist.at(-1)?.rate ?? null;
  a.rate = cur; a.rateDate = a.rateHist.filter(x => x.from <= todayStr()).at(-1)?.from || from;
}
export const CALC_METHODS = { diaria: 'Interés diario que se suma cada día', mensual: 'Interés diario que se paga cada mes' };
// Estimación matemática desde la última conciliación confirmada. Nunca crea movimientos.
// Los rendimientos reales registrados después de confirmar se descuentan del estimado: no se duplican.
export function savingsEstimate(s, accId, asOf = todayStr()) {
  const a = accById(s, accId);
  if (!a || a.type !== 'ahorro') return null;
  const touches = t => txEffects(t).some(([id]) => id === accId);
  const txs = liveTx(s).filter(t => t.date <= asOf && touches(t));
  let conf = a.confirmed;
  if (!conf) { const first = txs.map(t => t.date).sort()[0]; if (!first) return null; conf = { amt: balances(s, first)[accId] || 0, date: first, at: 0, auto: true }; }
  const after = t => t.date > conf.date || (t.date === conf.date && (t.ts || 0) > (conf.at || 0) && !conf.auto);
  const isRend = t => t.kind === 'rendimiento' && t.acc === accId;
  const realSince = r2(txs.filter(t => isRend(t) && after(t)).reduce((x, t) => x + t.amt, 0));
  const realTotal = r2(txs.filter(isRend).reduce((x, t) => x + t.amt, 0));
  const reg = balances(s, asOf)[accId] || 0;
  const method = CALC_METHODS[a.calc] ? a.calc : null;
  const out = { confirmed: { amt: conf.amt, date: conf.date, auto: !!conf.auto }, registered: reg, realSince, realTotal, method, req: a.req || null, partial: false, est: null, pending: null, projected: null, accumulated: null };
  if (!method) return out; // método desconocido: no se inventa
  const flows = {};
  for (const t of txs) if (after(t) && !isRend(t)) for (const [id, v] of txEffects(t)) if (id === accId) flows[t.date] = r2((flows[t.date] || 0) + v);
  let bal = r2(conf.amt + (flows[conf.date] || 0)), cap = 0, unpaid = 0, d = conf.date;
  while (d < asOf) {
    d = addDays(d, 1);
    bal = r2(bal + (flows[d] || 0));
    const rate = rateAt(a, d);
    if (rate == null) { out.partial = true; continue; }
    const B = Math.max(0, bal + cap + (method === 'diaria' ? unpaid : 0));
    const inLim = a.limit > 0 ? Math.min(B, a.limit) : B, over = B - inLim;
    let i = inLim * rate / 100 / 365;
    if (over > 0) { if (a.rateOver != null) i += over * a.rateOver / 100 / 365; else out.partial = true; }
    unpaid += i;
    if (method === 'mensual' && monthOf(addDays(d, 1)) !== monthOf(d)) { cap += unpaid; unpaid = 0; }
  }
  out.est = r2(cap + unpaid);
  out.pending = Math.max(0, r2(out.est - realSince));
  out.projected = r2(reg + out.pending);
  out.accumulated = r2(realTotal + out.pending);
  return out;
}
// Marca el saldo de la institución como confirmado (solo cuando coincide con lo registrado)
export function confirmBalance(s, accId, amt, date = todayStr()) {
  const a = accById(s, accId);
  if (!a || r2((balances(s, date)[accId] || 0) - amt) !== 0) return false;
  a.confirmed = { amt: r2(amt), date, at: now() };
  return true;
}

// Reparto de un monto entre opciones de ahorro: primero la de mayor tasa, respetando límites.
// options: [{ name, rate, limit }] — todo configurable por el usuario.
export function allocateSavings(amount, options) {
  const opts = options.filter(o => o.rate > 0).map(o => ({ ...o })).sort((a, b) => b.rate - a.rate);
  let left = amount; const out = [];
  for (const o of opts) {
    if (left <= 0) break;
    const put = o.limit > 0 ? Math.min(left, o.limit) : left;
    left = r2(left - put);
    out.push({ ...o, amount: r2(put), yld: savingsYield(put, o.rate, o.limit) });
  }
  const tot = k => r2(out.reduce((x, o) => x + (o.yld?.[k] || 0), 0));
  return { rows: out, unallocated: r2(left), monthly: tot('monthly'), yearly: tot('yearly') };
}

// Cambios en cierres de meses pasados
export function monthSignature(s, ym) { const m = monthStats(s, ym); return [m.income, m.expense, m.saved, m.invested].join('/'); }

// ---------- Marcas de cambio (para sincronizar sin perder ediciones) ----------
export const STAMP_ARRAYS = ['accounts', 'recurring', 'goals', 'review'];
export const STAMP_MAPS = ['settings', 'budgets', 'catClass', 'customCats', 'prices', 'fx', 'assets', 'etfWeights', 'learn'];
// Secciones donde cada dato lleva su propia hora ('budgets/Comida'), para que cambiar uno aquí no borre otro cambiado allá
export const STAMP_KEYED = ['settings', 'budgets', 'catClass', 'prices', 'fx', 'assets', 'etfWeights'];
// La 2.1 y anteriores solo marcan la sección completa. Esa hora ('budgets/*') vale para todos sus datos
export function keyFloor(st, k) {
  let top = 0; for (const n in st) if (n.startsWith(k + '/')) top = Math.max(top, st[n] || 0);
  return (st[k] || 0) > top ? st[k] : st[k + '/*'] || 0;
}
const sansUpd = x => JSON.stringify({ ...x, upd: 0, fu: 0 });
// Compara con la última versión guardada y marca la hora en lo que cambió.
// La hora nueva siempre es mayor que la que ya tenía ese dato: si el reloj del otro dispositivo va
// adelantado, tu edición posterior no se descarta al sincronizar.
// abierto: lo que había al abrir una hoja, si mientras tanto llegaron cambios de otro dispositivo (ver campos.js)
export function stampChanges(prev, cur, abierto = null) {
  if (!prev) return;
  const de = (s, k) => (['products', 'plans', 'cards', 'insts'].includes(k) ? s?.wealth?.[k] : s?.[k]) || [], porId = l => new Map(l.map(x => [x.id, x]));
  if (abierto) {
    const nota = (tipo, id, campo, v, l, at, clave, x) => { const w = cur.wealth ||= { refs: [], reserves: [], products: [], cfg: {} }, k = `choque:${tipo}:${id}:${campo}:${clave}`; if (!w.cfg?.[k]) w.cfg = { ...w.cfg, [k]: { v: { tipo, id, campo, nombre: x?.name || null, gano: v ?? null, perdio: l ?? null, at, ...(x?.fecha ? { fecha: x.fecha } : {}) }, date: null, upd: now() } }; };
    for (const k of CA.TIPOS) { const a = porId(de(abierto, k)), p = porId(de(prev, k)); for (const x of de(cur, k)) if (a.has(x.id) && p.has(x.id)) CA.respeta(k, a.get(x.id), p.get(x.id), x, (...c) => nota(k, x.id, ...c)); }
    for (const k of STAMP_KEYED) if (abierto[k] && prev[k] && cur[k]) CA.respetaMapa(abierto[k], prev[k], cur[k], CA.SECCIONES.includes(k) ? (i, v, l, _, h) => nota('seccion', k, i, v, l, now(), h) : null);
    if (abierto.wealth?.cfg && prev.wealth?.cfg && cur.wealth?.cfg) CA.respetaMapa(abierto.wealth.cfg, prev.wealth.cfg, cur.wealth.cfg, (k, v, l, fecha, h) => { if (CA.avisaCfg(k)) nota('cfg', k, '=', v, l, now(), h, { fecha }); });
  }
  // Al restaurar, todo lo que cambia lleva la hora de ese guardado. resetFin dice hasta qué hora fue la restauración: lo de después sí son ediciones tuyas
  const restaura = (cur.resetAt || 0) > (prev.resetAt || 0), fin = !restaura && cur.resetFin?.r === cur.resetAt ? cur.resetFin.t : 0, t = Math.max(now(), fin + 1), after = old => Math.max(t, (old || 0) + 1), last = x => Math.max(x.upd || 0, x.ts || 0, x.del || 0);
  const each = (a, b, f) => { const m = new Map((a || []).map(x => [x.id, x])); for (const x of b || []) { const o = m.get(x.id); if (o !== x && (!o || sansUpd(o) !== sansUpd(x))) f(x, o); } };
  for (const k of STAMP_ARRAYS) each(prev[k], cur[k], (x, o) => { x.upd = after(o?.upd); });
  // horas: [hora de esta versión, horas de las versiones que ya se conocían]. rec: cuándo lo recuperaste. Con eso, al unir se sabe si quien borró había visto lo último (sync.js)
  each(prev.tx, cur.tx, (x, o) => {
    if (!o) { if (fin && last(x) <= fin) x.ts = t; return; }
    if (last(x) <= last(o) || last(x) <= fin) x.upd = after(last(o));
    const l = [last(o), o.rec || 0, ...(o.horas || []), ...(o.hist || []).map(h => h.before?.upd || h.before?.ts || 0).reverse()], yo = last(x);
    x.horas = [yo, ...[...new Set(l)].filter(n => n > 0 && n !== yo).sort((a, b) => b - a)].slice(0, 20);
    if (x.del) delete x.rec; else if (o.del && !restaura) x.rec = yo;
  });
  for (const k of ['refs', 'reserves', 'products', 'plans', 'cards', 'insts']) each(prev.wealth?.[k], cur.wealth?.[k], (x, o) => { if (o && (x.upd || 0) <= (o.upd || 0)) x.upd = after(o.upd); });
  for (const [k, x] of Object.entries(cur.wealth?.cfg || {})) { const o = prev.wealth?.cfg?.[k]; if (x && o && (x.upd || 0) <= (o.upd || 0) && sansUpd(o) !== sansUpd(x)) x.upd = after(o.upd); }
  // Hora por dato: así dos dispositivos pueden cambiar cosas distintas del mismo elemento sin pisarse
  for (const k of CA.TIPOS) { const p = porId(de(prev, k)); for (const x of de(cur, k)) { const o = p.get(x.id); if (o) CA.marca(k, o, x, t); } }
  for (const [k, x] of Object.entries(cur.wealth?.cfg || {})) { const o = prev.wealth?.cfg?.[k]; if (x && o !== x) CA.marcaCfg(k, o, x, t); }
  const st = cur.stamps ||= {}, ps = prev.stamps || {}, diff = (a, b) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  for (const k of STAMP_MAPS) {
    if (!diff(prev[k], cur[k])) continue;
    const f = keyFloor({ ...ps, ...st }, k); st[k] = after(Math.max(ps[k] || 0, st[k] || 0));
    if (STAMP_KEYED.includes(k) && f) st[k + '/*'] = f;
    if (STAMP_KEYED.includes(k)) for (const i of new Set([...Object.keys(prev[k] || {}), ...Object.keys(cur[k] || {})])) if (diff(prev[k]?.[i], cur[k]?.[i])) { const n = k + '/' + i; st[n] = Math.max(st[k], (ps[n] || 0) + 1, (st[n] || 0) + 1); if (CA.SECCIONES.includes(k)) { const w = cur.wealth ||= { refs: [], reserves: [], products: [], cfg: {} }, o = w.cfg?.campos, v = { ...o?.v }; CA.marcaSeccion(v, n, prev[k]?.[i], cur[k]?.[i], st[n]); w.cfg = { ...w.cfg, campos: { v, date: null, upd: Math.max(st[n], (o?.upd || 0) + 1) } }; } }
  }
  if (restaura) { let m = t; const mira = x => { if (x && typeof x === 'object') m = Math.max(m, x.upd || 0, x.ts || 0, x.del || 0); }; for (const l of [...STAMP_ARRAYS.map(k => cur[k]), cur.tx, ...['products', 'plans', 'cards', 'insts'].map(k => cur.wealth?.[k]), Object.values(cur.wealth?.cfg || {})]) (l || []).forEach(mira); for (const v of Object.values(st)) m = Math.max(m, v || 0); cur.resetFin = { r: cur.resetAt, t: m }; }
}
