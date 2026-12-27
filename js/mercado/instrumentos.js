// Qué se tiene: emisora + mercado + moneda. "VOO" a secas no identifica nada: en EE. UU. vale dólares y en el SIC, pesos.
export const MARKETS = {
  US: { label: 'Estados Unidos', cur: 'USD', tz: 'America/New_York', ready: 24 * 60 }, // hora local en minutos desde la que hay cierre. En EE. UU., hasta el día siguiente: el plan gratuito de Massive lo publica pasada la medianoche (según su documentación; falta confirmarlo con una respuesta real)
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
  if (market === 'SIC' && under != null && !SYMBOL.test(String(under).trim().toUpperCase())) errs.push('La clave de Estados Unidos no es válida');
  if (errs.length) return { errs, ins: null };
  const ins = { symbol: s, market, cur: m.cur, kind };
  // Título del SIC: qué valor de EE. UU. representa y cuántos de esos equivalen a uno de aquí
  if (market === 'SIC') Object.assign(ins, { under: { symbol: String(under ?? s).trim().toUpperCase(), market: 'US', cur: 'USD', kind }, ratio });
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

// ---------- Feriados ----------
// Es una ayuda para no gastar consultas, no la verdad: si un día aparece con precios, los precios mandan. Un cierre extraordinario se confirma al consultar.
const nth = (y, m, wd, n) => { const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), d = 1 + (wd - f + 7) % 7 + (n - 1) * 7; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
const lastMon = (y, m) => { let d = shift(`${m === 12 ? y + 1 : y}-${String(m % 12 + 1).padStart(2, '0')}-01`, -1); while (new Date(d + 'T00:00:00Z').getUTCDay() !== 1) d = shift(d, -1); return d; };
export function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`; }
const memo = new Map();
function calendar(market, y) {
  const k = market + y; if (memo.has(k)) return memo.get(k); const e = easter(y), out = new Set();
  if (market === 'US') { // sábado se recorre al viernes y domingo al lunes, salvo Año Nuevo en sábado
    const obs = (d, back = true) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w === 0) out.add(shift(d, 1)); else if (w === 6) { if (back) out.add(shift(d, -1)); } else out.add(d); };
    obs(`${y}-01-01`, false); if (y >= 2022) obs(`${y}-06-19`); obs(`${y}-07-04`); obs(`${y}-12-25`); for (const d of [nth(y, 1, 1, 3), nth(y, 2, 1, 3), shift(e, -2), lastMon(y, 5), nth(y, 9, 1, 1), nth(y, 11, 4, 4)]) out.add(d);
  } else for (const d of [`${y}-01-01`, nth(y, 2, 1, 1), nth(y, 3, 1, 3), shift(e, -3), shift(e, -2), `${y}-05-01`, `${y}-09-16`, `${y}-11-02`, nth(y, 11, 1, 3), `${y}-12-12`, `${y}-12-25`]) out.add(d); // México: falta cotejar con la lista oficial de cada año
  memo.set(k, out); return out;
}
export const holiday = (market, d) => calendar(market === 'US' ? 'US' : 'MX', +d.slice(0, 4)).has(d);
