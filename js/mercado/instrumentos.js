// Qué se tiene: emisora + mercado + moneda. "VOO" a secas no identifica nada: en EE. UU. vale dólares y en el SIC, pesos.
export const MARKETS = {
  US: { label: 'Estados Unidos', cur: 'USD', tz: 'America/New_York', ready: 20 * 60 + 15 }, // hora local en minutos desde la que hay cierre
  SIC: { label: 'SIC (Bolsa mexicana, valor extranjero)', cur: 'MXN', tz: 'America/Mexico_City', ready: 18 * 60 },
  BMV: { label: 'Bolsa mexicana', cur: 'MXN', tz: 'America/Mexico_City', ready: 18 * 60 },
};
export const KINDS = ['accion', 'etf', 'fibra'];
const SYMBOL = /^[A-Z0-9][A-Z0-9.&-]{0,14}$/;
export const keyOf = i => `${i.symbol}:${i.market}:${i.cur}`;

export function instrument({ symbol, market, cur, kind = 'accion', under = null, ratio = 1 }) {
  const errs = [], m = MARKETS[market], s = String(symbol || '').trim().toUpperCase();
  if (!SYMBOL.test(s)) errs.push('Falta la clave de la emisora');
  if (!m) errs.push('Falta el mercado');
  if (m && cur && cur !== m.cur) errs.push(`En ${m.label} se cotiza en ${m.cur}, no en ${cur}`);
  if (!KINDS.includes(kind)) errs.push('Tipo no reconocido');
  if (!(ratio > 0)) errs.push('La equivalencia debe ser mayor que cero');
  if (errs.length) return { errs, ins: null };
  const ins = { symbol: s, market, cur: m.cur, kind };
  // Título del SIC: qué valor de EE. UU. representa y cuántos de esos equivalen a uno de aquí
  if (market === 'SIC') Object.assign(ins, { under: { symbol: String(under || s).toUpperCase(), market: 'US', cur: 'USD', kind }, ratio });
  ins.key = keyOf(ins); if (ins.under) ins.under.key = keyOf(ins.under);
  return { errs, ins };
}

// Último día con cierre esperado en ese mercado. Los días inhábiles se descubren al consultar (respuesta vacía).
export function lastClose(market, now) {
  const m = MARKETS[market], p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: m.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  let d = `${p.year}-${p.month}-${p.day}`;
  if (+p.hour * 60 + +p.minute < m.ready) d = shift(d, -1);
  return weekday(d);
}
// Las mismas fechas se usan miles de veces: se recuerda el número de día de cada una
const NUM = new Map(), TXT = new Map(), dayNo = d => { let n = NUM.get(d); if (n === undefined) { n = Math.round(Date.parse(d + 'T00:00:00Z') / 864e5); if (NUM.size > 2e4) NUM.clear(); NUM.set(d, n); } return n; };
export const shift = (d, n) => { const k = dayNo(d) + n; let t = TXT.get(k); if (!t) { t = new Date(k * 864e5).toISOString().slice(0, 10); if (TXT.size > 2e4) TXT.clear(); TXT.set(k, t); } return t; };
export const days = (a, b) => dayNo(b) - dayNo(a);
export function weekday(d) { while ([0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = shift(d, -1); return d; }
