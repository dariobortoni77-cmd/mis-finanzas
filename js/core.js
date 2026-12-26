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
  ['Entretenimiento', 'd'], ['Salud', 'n'], ['Educación', 'n'], ['Regalos', 'd'], ['Otros gastos', 'd']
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
  dividendo: 'Dividendo', ajuste: 'Ajuste de saldo', posicion: 'Posición inicial'
};

// ---------- Estado ----------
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
    // 'posicion': inversión que ya tenías; no mueve efectivo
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
  const txs = liveTx(s).filter(t => (t.kind === 'compra' || t.kind === 'venta' || t.kind === 'dividendo' || t.kind === 'posicion') && (!upTo || t.date <= upTo))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'posicion' ? -1 : 0) - (b.kind === 'posicion' ? -1 : 0) || a.ts - b.ts);
  for (const t of txs) {
    const k = t.ticker;
    const p = h[k] ||= { ticker: k, acc: t.acc, qty: 0, cost: 0, realized: 0, dividends: 0, fees: 0, buys: 0, sells: 0, history: [],
      // Seguimiento en dólares: costo histórico en USD y valor base (al empezar a usar la app o al comprar) en USD y MXN
      usd: { cost: 0, costKnown: true, costMxnKnown: true, base: 0, baseMxn: 0, any: false } };
    p.history.push(t);
    const u = p.usd, preQty = p.qty;
    if (t.cur === 'USD' && (t.kind === 'posicion' || t.kind === 'compra')) {
      u.any = true;
      const cUsd = t.kind === 'posicion' ? t.costUSD : t.usd;
      if (cUsd > 0) u.cost = r2(u.cost + cUsd); else u.costKnown = false;
      if (t.kind === 'posicion') { if (!(t.cost > 0)) u.costMxnKnown = false; u.base = +(u.base + (t.valIniUSD || 0)).toFixed(6); u.baseMxn = r2(u.baseMxn + (t.valIni || 0)); }
      else { u.base = r2(u.base + (t.usd || 0)); u.baseMxn = r2(u.baseMxn + t.amt + (t.fee || 0)); }
    }
    if (t.kind === 'venta' && u.any && preQty > 0) {
      const f = 1 - Math.min(t.qty, preQty) / preQty;
      u.cost = r2(u.cost * f); u.base = r2(u.base * f); u.baseMxn = r2(u.baseMxn * f);
    }
    if (t.kind === 'posicion') {
      // Costo conocido: costo histórico. Desconocido: se usa el valor al registrarla y se marca pendiente.
      p.qty += t.qty; p.cost = r2(p.cost + (t.cost > 0 ? t.cost : (t.valIni || 0)));
      if (!(t.cost > 0)) p.costPending = true;
    } else if (t.kind === 'compra') {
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
    p.unrealized = p.value == null || p.costPending ? null : r2(p.value - p.cost);
    p.pct = p.value == null || !p.cost || p.costPending ? null : (p.value - p.cost) / p.cost;
    // Dólares: separa el rendimiento del activo del efecto del tipo de cambio
    const u = p.usd;
    if (u.any && cur === 'USD' && pr && p.qty > 0) {
      u.price = pr.price; u.value = r2(p.qty * pr.price); u.fx = fx || null;
      u.avg = u.costKnown && p.qty ? u.cost / p.qty : null;
      u.pnl = u.costKnown ? r2(u.value - u.cost) : null;                        // ganancia del activo en USD (histórica)
      u.pnlPct = u.costKnown && u.cost ? u.pnl / u.cost : null;
      if (fx) {
        // Desde la base (al registrarla o comprarla): efecto del activo vs efecto cambiario
        // (suman exactamente el cambio en pesos: valor de hoy − valor base en pesos)
        const baseNow = r2(u.base * fx);
        u.sinceAsset = r2(p.value - baseNow);
        u.sinceFx = r2(baseNow - u.baseMxn);
        // Histórico en pesos solo si se conoce el tipo de cambio de compra
        u.histFx = u.costKnown && u.costMxnKnown ? r2(u.cost * fx - p.cost) : null;
      }
    }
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
  const tot = { cotidiano: 0, ahorro: 0, patrimonio: 0, negocio: 0, deuda: 0, estimated: false };
  for (const a of s.accounts) {
    const x = v[a.id];
    if (!(a.block in tot)) continue;
    if (a.type === 'credito') { tot.deuda = r2(tot.deuda - Math.min(0, x.value)); tot[a.block] = r2(tot[a.block] + Math.max(0, x.value)); continue; }
    tot[a.block] = r2(tot[a.block] + x.value);
    if (x.estimated) tot.estimated = true;
  }
  tot.neto = r2(tot.cotidiano + tot.ahorro + tot.patrimonio - tot.deuda);
  tot.netoConNegocio = r2(tot.neto + tot.negocio); // vista consolidada: negocio a costo
  return tot;
}

// Flujo de capital del bloque patrimonial: separa capital original,
// aportaciones, retiros y rendimientos. Rendimiento = valor − aportaciones netas.
export function patrimonyFlows(s, from = null, to = null) {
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
  // Si no se sabe el capital original de alguna cuenta o el costo de alguna posición, el rendimiento
  // solo es confiable desde que usas la app: el histórico es desconocido
  const histUnknown = s.accounts.some(a => a.block === 'patrimonio' && a.capUnknown && !a.archived) || Object.values(h).some(p => p.costPending && p.qty > 0 && blockOf(s, p.acc) === 'patrimonio');
  return { value, netContrib, returns, withdrawable, flows: f, unrealized: r2(unreal), realized: r2(realized), estimated: tot.estimated, histUnknown };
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

// Empareja ocurrencias esperadas con movimientos reales. Cada movimiento cumple
// UNA sola ocurrencia de UN solo fijo. Primero cuentan los movimientos ligados al fijo
// (recur = id); sin liga, solo si coinciden tipo, categoría, monto (±20%) y fecha, y
// ningún otro fijo activo comparte esa categoría salvo que el nombre del fijo aparezca
// en la descripción. Devuelve pendientes y los ids de movimientos usados.
const normTxt = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function matchRecurring(s, from, to) {
  const txs = liveTx(s);
  const pending = [], used = new Set();
  const active = s.recurring.filter(r => r.active);
  const leftOf = new Map();
  // Fijos con movimientos ligados primero, para que no les "roben" el movimiento
  for (const pass of ['linked', 'loose']) {
    for (const r of active) {
      const win = r.freq === 'weekly' ? 3 : 6;
      const occ = occurrences(r, addDays(from, -win), to);
      const shared = active.filter(x => x.kind === r.kind && x.cat === r.cat).length > 1;
      const words = normTxt(r.name).split(/\s+/).filter(w => w.length > 3);
      const cands = txs.filter(t => {
        if (used.has(t.id) || t.kind !== r.kind) return false;
        if (pass === 'linked') return t.recur === r.id;
        if (t.recur) return false;
        if (t.cat !== r.cat) return false;
        if (Math.abs(t.amt - r.amt) > Math.max(1, r.amt * 0.2)) return false;
        if (shared && !words.some(w => normTxt(t.desc).includes(w))) return false;
        return true;
      }).sort((a, b) => a.date.localeCompare(b.date));
      const left = pass === 'linked' ? occ : leftOf.get(r.id);
      const still = [];
      for (const o of left) {
        let best = null, bd = 99;
        for (const t of cands) { if (used.has(t.id)) continue; const dd = Math.abs(diffDays(o, t.date)); if (dd <= win && dd < bd) { bd = dd; best = t; } }
        if (best) used.add(best.id); else still.push(o);
      }
      leftOf.set(r.id, still);
    }
  }
  for (const r of active) for (const o of leftOf.get(r.id)) if (o >= from) pending.push({ r, date: o, amt: r.amt });
  return { pending: pending.sort((a, b) => a.date.localeCompare(b.date)), used };
}
export const pendingRecurring = (s, from, to) => matchRecurring(s, from, to).pending;

// ---------- Mes ----------
export function monthStats(s, ym, uptoDay = null) {
  const from = monthStart(ym);
  const to = uptoDay ? ym + '-' + pad(Math.min(uptoDay, daysInMonth(ym))) : monthEnd(ym);
  const st = { income: 0, expense: 0, refunds: 0, saved: 0, invested: 0, fromSavings: 0, fromPatrimony: 0, byCat: {}, incByCat: {}, txs: [] };
  for (const t of liveTx(s)) {
    if (t.date < from || t.date > to) continue;
    const bA = blockOf(s, t.acc), bT = t.to ? blockOf(s, t.to) : null;
    if (t.kind === 'ingreso' && bA !== 'patrimonio') { st.income += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
    if (t.kind === 'ingreso' && bA === 'patrimonio' && /^Negocio|Sueldo|Apoyo/.test(t.cat || '')) { st.income += t.amt; st.incByCat[t.cat] = (st.incByCat[t.cat] || 0) + t.amt; }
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
  let liquid = 0, cardDebt = 0, msiLater = 0;
  const lines = [];
  for (const a of s.accounts) {
    if (a.archived) continue;
    if (a.type === 'credito') {
      // Se resta lo que vas a pagar hasta el próximo corte; las mensualidades MSI posteriores son compromisos futuros
      const c = cardStatus(s, a.id, date);
      cardDebt += Math.max(0, r2(c.debt - c.msiLater));
      msiLater += c.msiLater;
      continue;
    }
    if (a.block !== 'cotidiano') continue;
    if (a.type === 'debito' || a.type === 'efectivo' || a.type === 'ahorro') liquid += b[a.id];
  }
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
  return { liquid: r2(liquid), cardDebt: r2(cardDebt), msiLater: r2(msiLater), pendExp, pendInc, savePend, now, projected, week, daysLeft, lines, pend };
}

// ---------- Tarjetas de crédito ----------
// Fecha de corte del mes ym (día ajustado al fin de mes)
const cutOf = (ym, day) => ym + '-' + pad(Math.min(day, daysInMonth(ym)));
// Último corte en o antes de date
export function lastCut(acc, date) {
  const day = acc.cutDay || 1;
  let ym = monthOf(date), c = cutOf(ym, day);
  if (c > date) { ym = prevMonth(ym); c = cutOf(ym, day); }
  return c;
}
export const nextCut = (acc, date) => { const day = acc.cutDay || 1; let ym = monthOf(date), c = cutOf(ym, day); if (c <= date) c = cutOf(nextMonth(ym), day); return c; };
// Fecha límite de pago del estado de cuenta que cerró en `cut`
export function payDateFor(acc, cut) {
  if (!acc.payDay) return addDays(cut, 20);
  const ym = monthOf(cut);
  return acc.payDay > (acc.cutDay || 1) ? cutOf(ym, acc.payDay) : cutOf(nextMonth(ym), acc.payDay);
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
export function cardStatus(s, accId, date = todayStr()) {
  const acc = accById(s, accId);
  const txs = liveTx(s).filter(t => t.acc === accId || t.to === accId);
  const schedule = [];
  for (const t of txs) if (t.kind === 'gasto' && t.acc === accId && t.msi > 1) for (const x of msiSchedule(acc, t)) schedule.push({ ...x, t });
  for (const m of acc.msiPrev || []) if (m.left > 0 && m.monthly > 0) for (const x of prevMsiSchedule(acc, m)) schedule.push({ ...x, prev: m });
  const debtAt = d => -(balances(s, d)[accId] || 0);
  const unbilled = d => r2(schedule.filter(x => x.cut > d).reduce((a, x) => a + x.amt, 0));
  const debt = r2(debtAt(date));
  const known = !!acc.cutDay;
  const cut = lastCut(acc, date), nCut = nextCut(acc, date);
  const msiPending = unbilled(date);
  const msiNext = r2(schedule.filter(x => x.cut > date && x.cut <= nCut).reduce((a, x) => a + x.amt, 0));
  const msiLater = r2(msiPending - msiNext);
  // Estado de cuenta del último corte: deuda a esa fecha sin las mensualidades MSI que aún no se cobraban
  // Si capturaste el pago de tu último estado de cuenta (por ejemplo, al empezar), ese dato manda
  const atCut = acc.stmt && acc.stmt.cut === cut ? r2(acc.stmt.amt) : r2(Math.max(0, debtAt(cut) - unbilled(cut)));
  const paid = r2(txs.filter(t => t.date > cut && t.date <= date && ((t.kind === 'transfer' && t.to === accId) || (t.kind === 'reembolso' && t.acc === accId))).reduce((a, t) => a + t.amt, 0));
  const toPay = r2(Math.max(0, atCut - paid));
  const periodCharges = r2(Math.max(0, debt - msiPending - toPay));
  return {
    known, debt, cut, payDate: payDateFor(acc, cut), nextCut: nCut, nextPayDate: payDateFor(acc, nCut),
    atCut, paid, toPay, periodCharges, msiPending, msiNext, msiLater,
    nextStatement: r2(Math.max(0, debt - msiLater - toPay)), // estimado del próximo estado de cuenta
    // Mensualidades MSI comprometidas por corte futuro
    upcoming: Object.entries(schedule.filter(x => x.cut > date).reduce((m, x) => { m[x.cut] = r2((m[x.cut] || 0) + x.amt); return m; }, {})).sort().map(([cut, amt]) => ({ cut, payDate: payDateFor(acc, cut), amt })),
    plans: [...txs.filter(t => t.kind === 'gasto' && t.acc === accId && t.msi > 1).map(t => ({ desc: t.desc || t.cat, total: t.amt, n: t.msi, left: msiSchedule(acc, t).filter(x => x.cut > date).length, monthly: r2(t.amt / t.msi) })),
      ...(acc.msiPrev || []).map(m => ({ desc: m.desc, total: r2(m.monthly * m.left), n: m.left, left: prevMsiSchedule(acc, m).filter(x => x.cut > date).length, monthly: m.monthly }))].filter(p => p.left > 0)
  };
}

// ---------- Proyección de cierre de mes ----------
export function monthProjection(s, date = todayStr()) {
  const ym = monthOf(date), day = parseD(date).getDate(), dim = daysInMonth(ym);
  const st = monthStats(s, ym, day);
  const fixedUsed = matchRecurring(s, monthStart(ym), date).used;
  const variable = st.txs.filter(t => !t.recur && !fixedUsed.has(t.id) && !(t.msi > 1)).reduce((x, t) => x + t.amt, 0);
  const pend = pendingRecurring(s, addDays(date, 1), monthEnd(ym));
  const pendExp = pend.filter(p => p.r.kind === 'gasto').reduce((x, p) => x + p.amt, 0);
  const pendInc = pend.filter(p => p.r.kind === 'ingreso').reduce((x, p) => x + p.amt, 0);
  const daily = day > 0 ? variable / day : 0;
  const expense = r2(st.expense + daily * (dim - day) + pendExp);
  const income = r2(st.income + pendInc);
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
  for (const p of Object.values(h)) { if (!p.qty || s.assets[p.ticker]?.cls === 'efectivo') continue; const v = p.value ?? p.cost; total += v; direct[p.ticker] = v; }
  const real = { ...direct };
  for (const [etf, w] of Object.entries(s.etfWeights)) {
    if (!direct[etf]) continue;
    for (const [tk, x] of Object.entries(w)) { if (!x.pct) continue; real[tk] = (real[tk] || 0) + direct[etf] * x.pct / 100; }
  }
  return { total: r2(total), direct, real };
}

// ---------- Interés de cuentas de ahorro ----------
// Estimación con tasa anual capitalizable diariamente (sin impuestos).
export function savingsYield(balance, annualPct) {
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
  if (t.kind === 'posicion') {
    // Inversión que ya tenías: no mueve efectivo
    if (!t.ticker) e.push('Escribe el ticker.');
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
  if (t.kind === 'venta') { const p = holdings(s)[t.ticker]; const have = (p?.qty || 0) + (t.id && s.tx.find(x => x.id === t.id)?.kind === 'venta' ? s.tx.find(x => x.id === t.id).qty : 0); if (t.qty > have + 1e-8) e.push(`Solo tienes ${have} títulos de ${t.ticker}.`); }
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
  const generated = r2(p.value - start - newNet + f.retirosRend + f.gastosPagados);
  let fxEff = 0, assetEff = 0, mxnPos = 0;
  for (const x of Object.values(h)) {
    if (!pat(accById(s, x.acc)) || !x.qty) continue;
    if (x.usd.any && x.usd.sinceFx != null) { fxEff += x.usd.sinceFx; assetEff += x.usd.sinceAsset; }
    else if (x.value != null) mxnPos += x.value - (x.history.filter(t => t.kind === 'posicion').reduce((a, t) => a + (t.valIni || t.cost || 0), 0) + x.history.filter(t => t.kind === 'compra').reduce((a, t) => a + t.amt + (t.fee || 0), 0));
  }
  return {
    value: p.value, start, capKnown, capUnknown: [...unknown], histKnown,
    newContrib: newNet, generated, retired: r2(f.retirosRend + f.gastosPagados), reinvested: r2(generated - f.retirosRend - f.gastosPagados),
    interest: f.intereses, dividends: f.dividendos, realized: p.realized,
    assetEffect: r2(assetEff + mxnPos), fxEffect: r2(fxEff), estimated: p.estimated
  };
}

// Reparto de un monto entre opciones de ahorro (Cajitas): primero la de mayor tasa, respetando límites.
// options: [{ name, rate, limit }] — todo configurable por el usuario.
export function allocateSavings(amount, options) {
  const opts = options.filter(o => o.rate > 0).map(o => ({ ...o })).sort((a, b) => b.rate - a.rate);
  let left = amount; const out = [];
  for (const o of opts) {
    if (left <= 0) break;
    const put = o.limit > 0 ? Math.min(left, o.limit) : left;
    left = r2(left - put);
    out.push({ ...o, amount: r2(put), yld: savingsYield(put, o.rate) });
  }
  const tot = k => r2(out.reduce((x, o) => x + (o.yld?.[k] || 0), 0));
  return { rows: out, unallocated: r2(left), monthly: tot('monthly'), yearly: tot('yearly') };
}

// Cambios en cierres de meses pasados
export function monthSignature(s, ym) { const m = monthStats(s, ym); return [m.income, m.expense, m.saved, m.invested].join('/'); }

// ---------- Marcas de cambio (para sincronizar sin perder ediciones) ----------
export const STAMP_ARRAYS = ['accounts', 'recurring', 'goals', 'review'];
export const STAMP_MAPS = ['settings', 'budgets', 'catClass', 'customCats', 'prices', 'fx', 'assets', 'etfWeights', 'learn'];
const sansUpd = x => JSON.stringify({ ...x, upd: 0 });
// Compara con la última versión guardada y marca la hora en lo que cambió
export function stampChanges(prev, cur) {
  if (!prev) return;
  const t = now();
  for (const k of STAMP_ARRAYS) {
    const pm = new Map((prev[k] || []).map(x => [x.id, sansUpd(x)]));
    for (const x of cur[k] || []) if (pm.get(x.id) !== sansUpd(x)) x.upd = t;
  }
  cur.stamps ||= {};
  for (const k of STAMP_MAPS) if (JSON.stringify(prev[k] ?? null) !== JSON.stringify(cur[k] ?? null)) cur.stamps[k] = t;
}
