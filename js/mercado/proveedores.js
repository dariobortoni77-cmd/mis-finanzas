// Contrato de proveedor. Cada uno solo sabe tres cosas: qué cubre, cómo se pide y cómo se lee su respuesta.
// El resto de la app usa registros normalizados, así que cambiar de proveedor es cambiar una entrada de ROUTES.
// Aquí no hay claves ni direcciones completas: la clave la agrega el servidor propio al enviar.
//
// Operaciones: day (cierres de un día), series (historia de una emisora), events (splits y dividendos), macro (series económicas), facts (estados financieros)
// parse devuelve next cuando hay más páginas (el cursor, nunca el enlace) y { px:[{key,date,close}], splits:[{symbol,date,from,to}], divs:[{symbol,ex,pay,amount,cur}], macro:[{id,date,value}], facts:[{c,start,end,val,filed,form}] }
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?[\d,]+(\.\d+)?$/.test(v.trim()) ? Number(v.replace(/,/g, '')) : NaN; return Number.isFinite(n) ? n : null; };
const list = (raw, k) => { const l = k ? raw?.[k] : raw; if (l == null && raw?.status === 'OK') return []; if (!Array.isArray(l)) throw new Error('formato'); return l; };
const q = o => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

// Página siguiente: del enlace del proveedor solo se toma el cursor. El enlace completo puede traer la clave y otra dirección.
const nextOf = raw => { if (!raw?.next_url) return null; let c = null; try { c = new URL(raw.next_url).searchParams.get('cursor'); } catch { /* enlace dañado */ } if (!c) throw new Error('formato'); return c; };
const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });

export const massive = {
  id: 'massive', label: 'Massive', markets: ['US'], ops: ['day', 'series', 'events'], perMinute: 5, perDay: null, historyDays: 730, groups: true, quality: 'cierre',
  cost: () => 1,
  path(c) {
    if (c.op === 'day') return `/v2/aggs/grouped/locale/us/market/stocks/${c.date}?${q({ adjusted: false })}`; // un solo pedido trae todo el mercado: no revela qué tienes
    if (c.op === 'series' && c.cursor) return `/v2/aggs/ticker/${c.symbol}/range/1/day/${c.from}/${c.to}?${q({ cursor: c.cursor })}`;
    if (c.op === 'series') return `/v2/aggs/ticker/${c.symbol}/range/1/day/${c.from}/${c.to}?${q({ adjusted: false, limit: 50000 })}`;
    if (c.cursor) return `/v3/reference/${c.what}?${q({ cursor: c.cursor })}`;
    const f = c.what === 'splits' ? 'execution_date' : 'ex_dividend_date'; return `/v3/reference/${c.what}?${q({ ticker: c.symbol, [f + '.gte']: c.from, [f + '.lte']: c.to, limit: 1000 })}`;
  },
  parse(c, raw) {
    const r = list(raw, 'results'), out = {};
    if (c.op === 'day') { const want = new Map(c.want.map(i => [i.symbol, i.key])); const same = x => !num(x.t) || NY.format(new Date(x.t)) === c.date, ok = !r.length || same(r[0]); out.px = ok ? r.filter(x => want.has(x.T) && num(x.c) > 0 && same(x)).map(x => ({ key: want.get(x.T), date: c.date, close: num(x.c) })) : []; out.empty = !r.length || !ok; } // si contesta con otro día, ese día aún no está
    else if (c.op === 'series') out.px = r.filter(x => num(x.c) > 0 && num(x.t)).map(x => ({ key: c.key, date: NY.format(new Date(x.t)), close: num(x.c) }));
    else {
      if (c.what === 'splits') out.splits = r.filter(x => ISO.test(x.execution_date) && x.split_from !== x.split_to && num(x.split_from) > 0 && num(x.split_to) > 0).map(x => ({ symbol: x.ticker, date: x.execution_date, from: num(x.split_from), to: num(x.split_to) }));
      else out.divs = r.filter(x => ISO.test(x.ex_dividend_date) && num(x.cash_amount) > 0).map(x => ({ symbol: x.ticker, ex: x.ex_dividend_date, pay: ISO.test(x.pay_date) ? x.pay_date : null, amount: num(x.cash_amount), cur: x.currency || 'USD', type: x.dividend_type || null }));
    }
    out.next = nextOf(raw);
    return out;
  },
};

// Experimental: no se ha comprobado que sus precios de México sean cierres oficiales y sus distribuciones de FIBRAs no cuadran.
export const eodhd = {
  id: 'eodhd', label: 'EODHD', experimental: true, markets: ['SIC', 'BMV', 'US'], ops: ['day', 'series'], perMinute: null, perDay: 20, historyDays: 365, groups: false, quality: 'aproximado',
  cost: () => 1,
  code: i => `${i.symbol}.${i.market === 'US' ? 'US' : 'MX'}`,
  path(c) { return `/api/eod/${this.code(c.op === 'day' ? c.want[0] : c)}?${q({ from: c.from || c.date, to: c.to || c.date, fmt: 'json' })}`; },
  parse(c, raw) { const key = c.op === 'day' ? c.want[0].key : c.key, r = list(raw); return { px: r.filter(x => ISO.test(x.date) && num(x.close) > 0).map(x => ({ key, date: x.date, close: num(x.close) })), empty: !r.length }; }, // close sin ajustar, nunca adjusted_close
};

// Claves del SIE de Banxico, leídas en su sitio para el plan maestro. Falta confirmar SP1 (INPC) antes de conectar.
export const MACRO = {
  fix: { sie: 'SF43718', label: 'Dólar FIX', every: 1 }, udi: { sie: 'SP68257', label: 'Valor de la UDI', every: 1 },
  cetes28: { sie: 'SF43936', label: 'CETES 28 días', every: 7 }, cetes91: { sie: 'SF43939', label: 'CETES 91 días', every: 7 }, cetes182: { sie: 'SF43942', label: 'CETES 182 días', every: 7 }, cetes364: { sie: 'SF43945', label: 'CETES 364 días', every: 14 },
  inflacion: { sie: 'SP30578', label: 'Inflación anual', every: 31 }, inpc: { sie: 'SP1', label: 'INPC', every: 31 },
};
export const banxico = {
  id: 'banxico', label: 'Banco de México', markets: [], ops: ['macro'], perMinute: 40, perDay: 10000, historyDays: null, groups: true, quality: 'oficial', maxSeries: 20,
  cost: () => 1,
  path: c => `/SieAPIRest/service/v1/series/${c.ids.map(i => MACRO[i].sie).join(',')}/datos/${c.from}/${c.to}`,
  parse(c, raw) {
    const by = new Map(c.ids.map(i => [MACRO[i].sie, i])), macro = [];
    for (const s of list(raw?.bmx, 'series')) for (const d of by.has(s.idSerie) ? s.datos || [] : []) { const [dd, mm, yy] = String(d.fecha).split('/'), date = `${yy}-${mm}-${dd}`, value = num(d.dato); if (ISO.test(date) && value != null) macro.push({ id: by.get(s.idSerie), date, value }); } // "N/E" no es cero
    return { macro };
  },
};
// Estados financieros por empresa. Lo indispensable es "filed": el día en que el dato se hizo público.
// Cada concepto puede venir con etiquetas distintas según la empresa y el año; se toma la primera que exista para ese período.
export const FACTS = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'], gross: ['GrossProfit'], ebit: ['OperatingIncomeLoss'], net: ['NetIncomeLoss'], interest: ['InterestExpense'],
  da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization'], cfo: ['NetCashProvidedByUsedInOperatingActivities'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment'],
  debt: ['DebtLongtermAndShorttermCombinedAmount', 'LongTermDebt'], cash: ['CashAndCashEquivalentsAtCarryingValue'], equity: ['StockholdersEquity'], shares: ['CommonStockSharesOutstanding', 'EntityCommonStockSharesOutstanding'],
};
export const sec = {
  id: 'sec', label: 'SEC (EDGAR)', markets: ['US'], ops: ['facts'], perMinute: 300, perDay: null, historyDays: null, groups: false, quality: 'oficial',
  cost: () => 1,
  path: c => `/api/xbrl/companyfacts/CIK${String(c.cik).padStart(10, '0')}.json`,
  parse(c, raw) {
    if (!raw?.facts || typeof raw.facts !== 'object') throw new Error('formato');
    const tags = { ...raw.facts.dei, ...raw.facts['us-gaap'] }, facts = [];
    for (const [k, names] of Object.entries(FACTS)) {
      const seen = new Set();
      for (const n of names) { const mine = []; for (const [unit, l] of Object.entries(tags[n]?.units || {})) if (unit === 'USD' || unit === 'shares') for (const x of Array.isArray(l) ? l : []) { const val = num(x.val), per = `${x.start || ''}|${x.end}`; if (ISO.test(x.end) && ISO.test(x.filed) && x.filed >= x.end && val != null && !seen.has(per)) mine.push({ per, c: k, start: ISO.test(x.start) ? x.start : null, end: x.end, val, filed: x.filed, form: x.form || null }); } for (const m of mine) { seen.add(m.per); delete m.per; facts.push(m); } }
    }
    return { facts, empty: !facts.length };
  },
};
export const PROVIDERS = { massive, eodhd, banxico, sec };
// Orden de preferencia por necesidad. Sustituir un proveedor es editar esta tabla y agregar su adaptador.
export const ROUTES = { US: ['massive', 'eodhd'], SIC: ['eodhd'], BMV: ['eodhd'], events: ['massive'], macro: ['banxico'], facts: ['sec'] };

const OPS = ['day', 'series', 'events', 'macro', 'facts'];
export function checkProvider(p) {
  const e = [];
  if (!p?.id || !p.label) e.push('Falta identificación');
  if (!Array.isArray(p?.ops) || !p.ops.length || p.ops.some(o => !OPS.includes(o))) e.push('Operaciones no válidas');
  for (const f of ['path', 'parse', 'cost']) if (typeof p?.[f] !== 'function') e.push('Falta ' + f);
  if (!['oficial', 'cierre', 'aproximado'].includes(p?.quality)) e.push('Falta la calidad del dato');
  if (p?.perMinute === undefined || p?.perDay === undefined) e.push('Faltan los límites de uso');
  return e;
}
