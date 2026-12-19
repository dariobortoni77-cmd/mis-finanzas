// Motor contable de Mis finanzas.
// Todo cálculo de saldos, patrimonio y disponible vive aquí, con fórmulas
// explícitas y sin IA. Funciona en el navegador y en Node (pruebas).

// ---------- Utilidades de fecha y dinero ----------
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
export const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
export const r2 = n => Math.round(n * 100) / 100;
let _last = 0;
// Reloj estrictamente creciente: ordena cambios aunque ocurran en el mismo milisegundo
export const now = () => (_last = Math.max(Date.now(), _last + 1));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- Catálogos ----------
export const BLOCKS = {
  cotidiano: 'Dinero cotidiano',
  ahorro: 'Ahorro personal',
  patrimonio: 'Capital patrimonial'
};

export const ACC_TYPES = {
  debito: 'Cuenta de débito',
  credito: 'Tarjeta de crédito',
  efectivo: 'Efectivo',
  ahorro: 'Ahorro / Cajita',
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
  ['Entretenimiento', 'd'], ['Salud', 'n'], ['Educación', 'n'], ['Regalos', 'd'], ['Otros gastos', 'd']
];
export const INCOME_CATS = ['Sueldo', 'Apoyo familiar', 'FuelNow – sueldo', 'FuelNow – utilidades', 'Otros ingresos'];

// Subtipos de transferencia (no son ingreso ni gasto)
export const TRANSFER_SUBS = {
  general: 'Transferencia',
  pago_tarjeta: 'Pago de tarjeta',
  deposito_efectivo: 'Depósito de efectivo',
  ahorro: 'Ahorro',
  inversion: 'Aportación a inversión',
  retiro_rend: 'Retiro de rendimientos',
  retiro_capital: 'Retiro de capital',
  fuelnow_aport: 'Aportación de capital a FuelNow',
  fuelnow_prest: 'Préstamo a FuelNow',
  fuelnow_dev: 'Devolución de FuelNow'
};

export const KIND_LABEL = {
  gasto: 'Gasto', ingreso: 'Ingreso', transfer: 'Transferencia', rendimiento: 'Rendimiento',
  reembolso: 'Reembolso', compra: 'Compra de inversión', venta: 'Venta de inversión',
  dividendo: 'Dividendo', ajuste: 'Ajuste de saldo'
};

// ---------- Estado ----------
export function emptyState() {
  return {
    v: 1,
    setupDone: false,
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
    log: []
  };
}

export const liveTx = s => s.tx.filter(t => !t.del);
const accById = (s, id) => s.accounts.find(a => a.id === id);
export const blockOf = (s, id) => accById(s, id)?.block;

// ---------- Saldos ----------
// Efecto de cada tipo de movimiento sobre el efectivo de las cuentas.
// Las tarjetas de crédito llevan saldo negativo = deuda.
export function txEffects(t) {
  const e = [];
  switch (t.kind) {
    case 'gasto': e.push([t.acc, -t.amt]); break;
    case 'ingreso': case 'rendimiento': case 'reembolso': case 'dividendo': e.push([t.acc, t.amt]); break;
    case 'transfer': e.push([t.acc, -t.amt], [t.to, t.amt]); break;
    case 'compra': e.push([t.acc, -(t.amt + (t.fee || 0))]); break;
    case 'venta': e.push([t.acc, t.amt - (t.fee || 0)]); break;
    case 'ajuste': e.push([t.acc, t.amt]); break; // amt con signo
  }
  return e;
}

export function balances(s, upTo = null) {
  const b = Object.fromEntries(s.accounts.map(a => [a.id, 0]));
  for (const t of liveTx(s)) {
    if (upTo && t.date > upTo) continue;
    for (const [id, v] of txEffects(t)) if (id in b) b[id] = r2(b[id] + v);
  }
  return b;
}

// ---------- Inversiones (posiciones por costo promedio) ----------
export function holdings(s, upTo = null) {
  const h = {};
  const txs = liveTx(s).filter(t => (t.kind === 'compra' || t.kind === 'venta' || t.kind === 'dividendo') && (!upTo || t.date <= upTo))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  for (const t of txs) {
    const k = t.ticker;
    const p = h[k] ||= { ticker: k, acc: t.acc, qty: 0, cost: 0, realized: 0, dividends: 0, fees: 0, buys: 0, sells: 0, history: [] };
    p.history.push(t);
    if (t.kind === 'compra') {
      p.qty += t.qty; p.cost = r2(p.cost + t.amt + (t.fee || 0)); p.fees = r2(p.fees + (t.fee || 0)); p.buys++;
    } else if (t.kind === 'venta') {
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      const q = Math.min(t.qty, p.qty);
      const basis = r2(avg * q);
      p.realized = r2(p.realized + (t.amt - (t.fee || 0)) - basis);
      p.cost = r2(p.cost - basis); p.qty = +(p.qty - q).toFixed(8); p.fees = r2(p.fees + (t.fee || 0)); p.sells++;
      if (p.qty <= 1e-8) { p.qty = 0; p.cost = 0; }
    } else {
      p.dividends = r2(p.dividends + t.amt);
    }
  }
  for (const p of Object.values(h)) {
    p.avg = p.qty > 0 ? p.cost / p.qty : 0; // MXN por título
    const pr = s.prices[p.ticker];
    const cur = pr?.cur || s.assets[p.ticker]?.cur || 'USD';
    const fx = cur === 'MXN' ? 1 : s.fx[cur]?.rate;
    p.cur = cur;
    p.priceDate = pr?.date || null;
    p.price = pr?.price ?? null;
    p.value = (pr && fx) ? r2(p.qty * pr.price * fx) : null; // null = sin precio confirmado
    p.unrealized = p.value == null ? null : r2(p.value - p.cost);
    p.pct = p.value == null || !p.cost ? null : (p.value - p.cost) / p.cost;
  }
  return h;
}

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
  const tot = { cotidiano: 0, ahorro: 0, patrimonio: 0, deuda: 0, estimated: false };
  for (const a of s.accounts) {
    const x = v[a.id];
    if (a.type === 'credito') { tot.deuda = r2(tot.deuda - Math.min(0, x.value)); tot[a.block] = r2(tot[a.block] + Math.max(0, x.value)); continue; }
    tot[a.block] = r2(tot[a.block] + x.value);
    if (x.estimated) tot.estimated = true;
  }
  tot.neto = r2(tot.cotidiano + tot.ahorro + tot.patrimonio - tot.deuda);
  return tot;
}

// Flujo de capital del bloque patrimonial: separa capital original,
// aportaciones, retiros y rendimientos. Rendimiento = valor − aportaciones netas.
export function patrimonyFlows(s, from = null, to = null) {
  const f = { original: 0, aportaciones: 0, retirosRend: 0, retirosCap: 0, intereses: 0, dividendos: 0, gastosPagados: 0, ingresosDirectos: 0 };
  for (const t of liveTx(s)) {
    if (from && t.date < from) continue;
    if (to && t.date > to) continue;
    const bA = blockOf(s, t.acc), bT = t.to ? blockOf(s, t.to) : null;
    if (t.kind === 'ajuste' && t.sub === 'inicial' && bA === 'patrimonio') f.original = r2(f.original + t.amt);
    if (t.kind === 'transfer') {
      if (bT === 'patrimonio' && bA !== 'patrimonio') f.aportaciones = r2(f.aportaciones + t.amt);
      if (bA === 'patrimonio' && bT !== 'patrimonio') {
        if (t.sub === 'retiro_rend') f.retirosRend = r2(f.retirosRend + t.amt); else f.retirosCap = r2(f.retirosCap + t.amt);
      }
    }
    if (bA === 'patrimonio') {
      if (t.kind === 'rendimiento') f.intereses = r2(f.intereses + t.amt);
      if (t.kind === 'dividendo') f.dividendos = r2(f.dividendos + t.amt);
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
  const returns = r2(value - netContrib + f.retirosRend + f.gastosPagados);
  // Lo que se puede retirar sin bajar de las aportaciones netas
  const withdrawable = Math.max(0, r2(value - netContrib));
  const h = holdings(s, asOf);
  let unreal = 0, realized = 0;
  for (const p of Object.values(h)) { if (blockOf(s, p.acc) === 'patrimonio') { unreal += p.unrealized || 0; realized += p.realized; } }
  return { value, netContrib, returns, withdrawable, flows: f, unrealized: r2(unreal), realized: r2(realized), estimated: tot.estimated };
}

// ---------- Recurrentes ----------
// freq: 'monthly' (day 1-31), 'weekly' (day 0-6, domingo=0), 'biweekly' (días 15 y último)
export function occurrences(r, from, to) {
  const out = [];
  if (!r.active) return out;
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

// Empareja ocurrencias esperadas con movimientos reales (mismo tipo y categoría,
// cerca de la fecha). Devuelve las ocurrencias aún no cumplidas.
export function pendingRecurring(s, from, to) {
  const txs = liveTx(s);
  const res = [];
  for (const r of s.recurring) {
    if (!r.active) continue;
    const win = r.freq === 'weekly' ? 3 : 6;
    const occ = occurrences(r, addDays(from, -win), to);
    const cands = txs.filter(t => t.kind === r.kind && (t.recur === r.id || (!t.recur && t.cat === r.cat)))
      .map(t => t.date).sort();
    const used = new Set();
    for (const o of occ) {
      let best = -1, bd = 99;
      cands.forEach((d, i) => { if (used.has(i)) return; const dd = Math.abs(diffDays(o, d)); if (dd <= win && dd < bd) { bd = dd; best = i; } });
      if (best >= 0) { used.add(best); continue; }
      if (o >= from) res.push({ r, date: o, amt: r.amt });
    }
  }
  return res.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Mes ----------
export function monthStats(s, ym, uptoDay = null) {
  const from = monthStart(ym);
  const to = uptoDay ? ym + '-' + pad(Math.min(uptoDay, daysInMonth(ym))) : monthEnd(ym);
  const st = { income: 0, expense: 0, refunds: 0, saved: 0, invested: 0, fromSavings: 0, fromPatrimony: 0, byCat: {}, incByCat: {}, txs: [] };
  for (const t of liveTx(s)) {
    if (t.date < from || t.date > to) continue;
    const bA = blockOf(s, t.acc), bT = t.to ? blockOf(s, t.to) : null;
    if (t.kind === 'ingreso' && bA !== 'patrimonio') { st.income += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
    if (t.kind === 'ingreso' && bA === 'patrimonio' && /^FuelNow|Sueldo|Apoyo/.test(t.cat || '')) { st.income += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
    if (t.kind === 'gasto') { st.expense += t.amt; st.byCat[t.cat] = (st.byCat[t.cat] || 0) + t.amt; st.txs.push(t); if (bA === 'patrimonio') st.fromPatrimony += t.amt; if (bA === 'ahorro') st.fromSavings += t.amt; }
    if (t.kind === 'reembolso') { st.expense -= t.amt; st.refunds += t.amt; st.byCat[t.cat] = (st.byCat[t.cat] || 0) - t.amt; }
    if (t.kind === 'transfer') {
      if (bA === 'cotidiano' && bT === 'ahorro') st.saved += t.amt;
      if (bA === 'ahorro' && bT === 'cotidiano') { st.saved -= t.amt; st.fromSavings += t.amt; }
      if (bA !== 'patrimonio' && bT === 'patrimonio') st.invested += t.amt;
      if (bA === 'patrimonio' && bT !== 'patrimonio') st.fromPatrimony += t.amt;
    }
  }
  for (const k of ['income', 'expense', 'refunds', 'saved', 'invested', 'fromSavings', 'fromPatrimony']) st[k] = r2(st[k]);
  st.net = r2(st.income - st.expense);
  st.rate = st.income > 0 ? st.net / st.income : null;
  return st;
}

// ---------- Disponible para gastar ----------
// Fórmula:
//   líquido cotidiano (débito + efectivo del bloque cotidiano)
// − deuda de tarjetas (las compras ya se registraron como gasto; se restan UNA vez)
// − gastos recurrentes pendientes del mes
// − ahorro planeado del mes que falta separar
// = disponible ahora
// + ingresos recurrentes confirmados pendientes del mes = disponible proyectado
export function available(s, date = todayStr()) {
  const b = balances(s, date);
  const ym = monthOf(date), end = monthEnd(ym);
  let liquid = 0, cardDebt = 0;
  const lines = [];
  for (const a of s.accounts) {
    if (a.block !== 'cotidiano' || a.archived) continue;
    if (a.type === 'credito') { const d = -Math.min(0, b[a.id]); if (d) { cardDebt += d; } continue; }
    if (a.type === 'debito' || a.type === 'efectivo' || a.type === 'ahorro') liquid += b[a.id];
  }
  // tarjetas de otros bloques también se pagan con dinero cotidiano
  for (const a of s.accounts) if (a.block !== 'cotidiano' && a.type === 'credito' && !a.archived) cardDebt += -Math.min(0, b[a.id]);
  const pend = pendingRecurring(s, date, end);
  const pendExp = r2(pend.filter(p => p.r.kind === 'gasto').reduce((x, p) => x + p.amt, 0));
  const pendInc = r2(pend.filter(p => p.r.kind === 'ingreso').reduce((x, p) => x + p.amt, 0));
  const st = monthStats(s, ym);
  const target = s.settings.savingsTarget;
  const savePend = target ? Math.max(0, r2(target - st.saved - st.invested)) : 0;
  const now = r2(liquid - cardDebt - pendExp - savePend);
  const projected = r2(now + pendInc);
  const daysLeft = diffDays(date, end) + 1;
  const dow = parseD(date).getDay();
  const daysToSunday = dow === 0 ? 1 : 8 - dow;
  const week = Math.max(0, r2(Math.min(projected, projected / daysLeft * Math.min(daysToSunday, daysLeft))));
  lines.push(['Dinero cotidiano en cuentas', r2(liquid)]);
  if (cardDebt) lines.push(['Por pagar de tarjetas', -r2(cardDebt)]);
  if (pendExp) lines.push(['Gastos fijos que faltan este mes', -pendExp]);
  if (savePend) lines.push(['Ahorro del mes por separar', -savePend]);
  return { liquid: r2(liquid), cardDebt: r2(cardDebt), pendExp, pendInc, savePend, now, projected, week, daysLeft, lines, pend };
}

// ---------- Proyección de cierre de mes ----------
export function monthProjection(s, date = todayStr()) {
  const ym = monthOf(date), day = parseD(date).getDate(), dim = daysInMonth(ym);
  const st = monthStats(s, ym, day);
  const recurIds = new Set(s.recurring.map(r => r.cat));
  const variable = st.txs.filter(t => !t.recur && !(s.recurring.some(r => r.kind === 'gasto' && r.cat === t.cat))).reduce((x, t) => x + t.amt, 0);
  const pend = pendingRecurring(s, addDays(date, 1), monthEnd(ym));
  const pendExp = pend.filter(p => p.r.kind === 'gasto').reduce((x, p) => x + p.amt, 0);
  const pendInc = pend.filter(p => p.r.kind === 'ingreso').reduce((x, p) => x + p.amt, 0);
  const daily = day > 0 ? variable / day : 0;
  const expense = r2(st.expense + daily * (dim - day) + pendExp);
  const income = r2(st.income + pendInc);
  void recurIds;
  return { expense, income, net: r2(income - expense), reliable: day >= 7 };
}

// ---------- Historial de patrimonio (fin de cada mes) ----------
export function patrimonySeries(s, months = 12, date = todayStr()) {
  const out = [];
  let ym = monthOf(date);
  const first = s.created ? monthOf(s.created) : ym;
  const list = [];
  for (let i = 0; i < months; i++) { list.unshift(ym); if (ym <= first) break; ym = prevMonth(ym); }
  for (const m of list) {
    const d = m === monthOf(date) ? date : monthEnd(m);
    const p = patrimony(s, d);
    out.push({ ym: m, value: p.value, contrib: p.netContrib });
  }
  return out;
}

// ---------- Exposición real (acciones + vía ETFs) ----------
export function exposure(s) {
  const h = holdings(s);
  let total = 0; const direct = {};
  for (const p of Object.values(h)) { if (!p.qty) continue; const v = p.value ?? p.cost; total += v; direct[p.ticker] = v; }
  const real = { ...direct };
  for (const [etf, w] of Object.entries(s.etfWeights)) {
    if (!direct[etf]) continue;
    for (const [tk, x] of Object.entries(w)) { if (!x.pct) continue; real[tk] = (real[tk] || 0) + direct[etf] * x.pct / 100; }
  }
  return { total: r2(total), direct, real };
}

// ---------- Interés de Cajita ----------
// Estimación con tasa anual capitalizable diariamente (sin impuestos).
export function cajitaYield(balance, annualPct) {
  if (!annualPct || balance <= 0) return null;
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
export function validateTx(s, t) {
  const e = [];
  if (!(t.amt > 0) && t.kind !== 'ajuste') e.push('El monto debe ser mayor a cero.');
  if (t.kind === 'ajuste' && !t.amt) e.push('El ajuste no puede ser cero.');
  if (!t.date || !/^\d{4}-\d\d-\d\d$/.test(t.date)) e.push('Falta la fecha.');
  if (!accById(s, t.acc)) e.push('Elige una cuenta.');
  if (t.kind === 'transfer') { if (!accById(s, t.to)) e.push('Elige la cuenta destino.'); if (t.to === t.acc) e.push('Origen y destino son la misma cuenta.'); }
  if ((t.kind === 'compra' || t.kind === 'venta') && (!t.ticker || !(t.qty > 0))) e.push('Indica el ticker y cuántos títulos.');
  if (t.kind === 'venta') { const p = holdings(s)[t.ticker]; const have = (p?.qty || 0) + (t.id && s.tx.find(x => x.id === t.id)?.kind === 'venta' ? s.tx.find(x => x.id === t.id).qty : 0); if (t.qty > have + 1e-8) e.push(`Solo tienes ${have} títulos de ${t.ticker}.`); }
  if ((t.kind === 'gasto' || t.kind === 'reembolso' || t.kind === 'ingreso') && !t.cat) e.push('Elige una categoría.');
  return e;
}

// Huella para detectar duplicados al importar
export const fingerprint = t => [t.date, t.kind, r2(t.amt), (t.desc || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 24)].join('|');

export function isDuplicate(s, t) {
  const fp = fingerprint(t);
  return liveTx(s).some(x => x.id !== t.id && x.acc === t.acc && fingerprint(x) === fp);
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
  const t = s.tx.find(x => x.id === id);
  if (!t) return null;
  const before = { ...t }; delete before.hist;
  const at = now();
  t.hist = [...(t.hist || []), { at, before }];
  Object.assign(t, patch, { upd: at });
  if ('amt' in patch) t.amt = r2(t.amt);
  s.log.push({ at: Date.now(), op: 'edición', id });
  return t;
}

export function deleteTx(s, id) { const t = s.tx.find(x => x.id === id); if (t) { t.del = now(); t.upd = t.del; s.log.push({ at: Date.now(), op: 'baja', id }); } return t; }
export function restoreTx(s, id) { const t = s.tx.find(x => x.id === id); if (t) { delete t.del; t.upd = now(); s.log.push({ at: Date.now(), op: 'restaurar', id }); } return t; }

// Conciliación: deja el saldo registrado igual al real con un ajuste transparente.
export function reconcile(s, accId, realBalance, date = todayStr()) {
  const b = balances(s, date)[accId] || 0;
  const diff = r2(realBalance - b);
  if (!diff) return null;
  return addTx(s, { kind: 'ajuste', sub: 'conciliacion', acc: accId, amt: diff, date, desc: 'Conciliación con saldo real' });
}

// Cambios en cierres de meses pasados
export function monthSignature(s, ym) { const m = monthStats(s, ym); return [m.income, m.expense, m.saved, m.invested].join('/'); }
