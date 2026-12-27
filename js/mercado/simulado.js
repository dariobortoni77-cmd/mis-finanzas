// Proveedores simulados: responden con la forma documentada de cada uno y precios inventados. Sin red.
import { shift } from './instrumentos.js';
import { MACRO } from './proveedores.js';
const wk = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
export function simulator({ from = '2023-01-02', to = '2026-12-31', closed = { US: [], MX: [] }, splits = {}, divs = {}, base = { VOO: 500, NVDA: 1000 }, only = null, gone = [], fail = {}, basis = 0.001 } = {}) {
  const px = {}, fix = {}, log = []; let seed = 42; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
  for (const s in base) { let p = base[s]; px[s] = {}; for (let d = from; d <= to; d = shift(d, 1)) { const sp = splits[s]?.find(x => x.date === d); if (sp) p *= sp.from / sp.to; if (wk(d) || closed.US.includes(d)) continue; p *= 1 + rnd() * 0.02; px[s][d] = Math.round(p * 1e4) / 1e4; } }
  let f = 17; for (let d = from; d <= to; d = shift(d, 1)) if (!wk(d) && !closed.MX.includes(d)) { f *= 1 + rnd() * 0.008; fix[d] = Math.round(f * 1e4) / 1e4; }
  const prev = (o, d) => { for (let i = 0; i < 9; i++, d = shift(d, -1)) if (o[d]) return o[d]; }, mx = (s, d) => (wk(d) || closed.MX.includes(d) ? null : Math.round(prev(px[s], d) * prev(fix, d) * (1 + basis) * 1e4) / 1e4), range = (a, b) => { const l = []; for (let d = a; d <= b; d = shift(d, 1)) l.push(d); return l; }, ts = d => Date.parse(d + 'T05:00:00Z');
  const macro = { fix: d => fix[d], udi: d => 8 + (Date.parse(d) - Date.parse(from)) / 864e5 * 0.001, inpc: d => (d.endsWith('-01') ? Math.round((130 + (Date.parse(d) - Date.parse(from)) / 864e5 * 0.015) * 1000) / 1000 : null), inflacion: d => (d.endsWith('-01') ? 4 : null) };
  const answer = {
    massive(c) {
      if (c.op === 'day') return { status: 'OK', results: Object.keys(px).filter(s => px[s][c.date]).map(s => ({ T: s, c: px[s][c.date], t: ts(c.date) })) };
      if (c.op === 'series') return { status: 'OK', results: range(c.from, c.to).filter(d => px[c.symbol]?.[d]).map(d => ({ c: px[c.symbol][d], t: ts(d) })) };
      const src = c.what === 'splits' ? splits : divs, k = c.what === 'splits' ? 'date' : 'ex';
      return { status: 'OK', results: Object.keys(src).filter(s => !c.symbol || s === c.symbol).flatMap(s => src[s].filter(x => x[k] <= c.to && (!c.from || x[k] >= c.from)).map(x => (c.what === 'splits' ? { ticker: s, execution_date: x.date, split_from: x.from, split_to: x.to } : { ticker: s, ex_dividend_date: x.ex, pay_date: x.pay, cash_amount: x.amount, currency: 'USD' }))) };
    },
    eodhd(c) { const w = c.op === 'day' ? c.want[0] : c, [a, b] = c.op === 'day' ? [c.date, c.date] : [c.from, c.to]; return range(a, b).map(d => ({ date: d, close: px[w.symbol] && !gone.includes(w.symbol) ? (w.market === 'US' ? px[w.symbol][d] : mx(w.symbol, d)) : null })).filter(x => x.close).map(x => ({ ...x, adjusted_close: x.close * 0.9 })); },
    banxico(c) { return { bmx: { series: c.ids.map(id => ({ idSerie: MACRO[id].sie, datos: range(c.from, c.to).map(d => [d, id.startsWith('cetes') ? (new Date(d + 'T00:00:00Z').getUTCDay() === 4 ? 7 : null) : macro[id](d)]).filter(([d, v]) => v != null || wk(d)).map(([d, v]) => ({ fecha: d.split('-').reverse().join('/'), dato: v == null ? 'N/E' : String(v) })) })) } }; },
  };
  return { px, fix, mx, log, transport: async (c, path) => { log.push({ prov: c.prov, op: c.op, path }); if (fail[c.prov] === 'caido') throw new Error('timeout con clave=SECRETO'); if (fail[c.prov] === 'formato') return { error: 'x' }; return answer[c.prov](c); } };
}
