// Conecta N3 con el servicio propio: es el `transport(call, path)` que espera `run`. Traduce a la forma de cada proveedor, así N3 no cambia.
// Lo único que sale del dispositivo son fechas y números de grupo. Nunca una emisora, cantidad o saldo.
import { PROVIDERS, MACRO } from '../../js/mercado/proveedores.js';
export const CUBETAS = 64;
export const cubeta = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % CUBETAS; };
// Los límites de los proveedores los cuida el servidor; aquí no aplican
export const REMOTOS = Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { ...p, perMinute: null, perDay: null }]));
export function remoto({ base, llave, fetch, reloj = Date.now }) {
  const memo = new Map();
  const trae = (ruta, dura = 10 * 6e4) => { const m = memo.get(ruta); if (m && m.t + dura > reloj()) return m.p; const p = (async () => { const r = await fetch(base + ruta, { headers: { Authorization: 'Bearer ' + llave }, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('servicio ' + r.status); return r.json(); })(); memo.set(ruta, { t: reloj(), p }); p.catch(() => memo.delete(ruta)); return p; };
  const transport = async c => {
    if (c.prov === 'massive' && c.op === 'day') return trae('/v1/us/' + c.date);
    if (c.prov === 'massive' && c.op === 'series') { const h = await trae('/v1/historia/' + cubeta(c.symbol)), i = h.s.indexOf(c.symbol); if (!h.completa) throw new Error('preparando'); return { status: 'OK', results: i < 0 ? [] : h.fechas.flatMap((d, j) => (h.c[i][j] && d >= c.from && d <= c.to ? [{ c: h.c[i][j], t: Date.parse(d + 'T17:00:00Z') }] : [])) }; }
    if (c.op === 'events') {
      const de = c.symbol ? [c.symbol] : c.want.map(w => w.symbol), out = [];
      for (const b of new Set(de.map(cubeta))) { const e = await trae('/v1/eventos/' + b); if (!e.completo) throw new Error('preparando'); for (const x of e[c.what]) if (de.includes(x[0]) && x[1] <= c.to && (!c.from || x[1] >= c.from)) out.push(c.what === 'splits' ? { ticker: x[0], execution_date: x[1], split_from: x[2], split_to: x[3] } : { ticker: x[0], ex_dividend_date: x[1], pay_date: x[2], cash_amount: x[3], currency: x[4] }); }
      return { status: 'OK', results: out };
    }
    const m = await trae('/v1/mexico');
    if (c.prov === 'banxico') return { bmx: { series: c.ids.map(id => ({ idSerie: MACRO[id].sie, datos: Object.entries(m.macro[id] || {}).filter(([d]) => d >= c.from && d <= c.to).map(([d, v]) => ({ fecha: d.split('-').reverse().join('/'), dato: String(v) })) })) } };
    const k = c.op === 'day' ? c.want[0].key : c.key, [a, b] = c.op === 'day' ? [new Date(Date.parse(c.date) - 10 * 864e5).toISOString().slice(0, 10), c.date] : [c.from, c.to]; return Object.entries(m.px[k] || {}).filter(([d]) => d >= a && d <= b).map(([date, close]) => ({ date, close }));
  };
  return { transport, trae };
}
