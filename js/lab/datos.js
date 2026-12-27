// Vista del mercado en una fecha. Es la única puerta a los datos para el radar, las fichas y la investigación:
// lo que todavía no se había publicado ese día no se puede pedir. Usa el mismo almacén que N3 (px, macro, events, facts).
import { ROUTES } from '../mercado/proveedores.js';
import { shift, days } from '../mercado/instrumentos.js';
export { shift, days };
export const sum = l => l.reduce((t, x) => t + x, 0), r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const median = l => { const a = l.filter(x => x != null && isFinite(x)).sort((x, y) => x - y), n = a.length; return !n ? null : n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
export const quantile = (l, p) => { const a = l.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!a.length) return null; const i = (a.length - 1) * p, k = Math.floor(i); return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); };

// Días que tarda en publicarse cada serie después de su fecha. La inflación de un mes se conoce el mes siguiente.
export const LAG = { inpc: 40, inflacion: 40 };
const last = (d, date) => { let lo = 0, hi = d.length; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m] <= date) lo = m + 1; else hi = m; } return lo; }; // cuántos hay hasta esa fecha

export function index(st) {
  const px = new Map(), macro = {}, arr = o => { const d = Object.keys(o).sort(); return { d, v: d.map(k => o[k]) }; };
  const series = key => { if (!px.has(key)) { const prov = (ROUTES[key.split(':')[1]] || []).find(p => st.px[p]?.[key]); px.set(key, prov ? { ...arr(st.px[prov][key]), prov } : null); } return px.get(key); }; // nunca mezcla proveedores
  return { st, series, macro: id => (macro[id] ||= arr(st.macro[id] || {})) };
}
export function view(ix, date) {
  const ev = key => ix.st.events[key] || {}, memo = new Map();
  const v = {
    date,
    closes(key) { const s = ix.series(key); if (!s) return { d: [], v: [] }; const n = last(s.d, date); return { d: s.d.slice(0, n), v: s.v.slice(0, n), prov: s.prov }; },
    price(key, max = 7) { const s = ix.series(key); if (!s) return null; const n = last(s.d, date); return n && days(s.d[n - 1], date) <= max ? { date: s.d[n - 1], value: s.v[n - 1], prov: s.prov } : null; },
    // Precio de un día pasado, en acciones de hoy (splits ya ocurridos)
    priceAt(key, d) { const s = ix.series(key); if (!s || d > date) return null; const n = last(s.d, d); return n && days(s.d[n - 1], d) <= 10 ? v.splits(key).reduce((x, q) => (q.date > s.d[n - 1] ? x * q.from / q.to : x), s.v[n - 1]) : null; },
    // Últimos n cierres comparables: solo con los splits ya ocurridos en esa fecha
    recent(key, n) { const s = ix.series(key); if (!s) return []; const e = last(s.d, date), a = Math.max(0, e - n), sp = v.splits(key), out = []; for (let i = a; i < e; i++) { let x = s.v[i]; for (const q of sp) if (q.date > s.d[i]) x *= q.from / q.to; out.push({ date: s.d[i], value: x }); } return out; },
    macro(id, max = 45) { const s = ix.macro(id), n = last(s.d, LAG[id] ? shift(date, -LAG[id]) : date); return n && days(s.d[n - 1], date) <= max + (LAG[id] || 0) ? { date: s.d[n - 1], value: s.v[n - 1] } : null; },
    splits: key => (ev(key).splits || []).filter(x => x.date <= date),
    divs: key => (ev(key).dividends || []).filter(x => x.ex <= date),
    gone: key => (ev(key).gone?.date <= date ? ev(key).gone : null), // salió de la bolsa
    members: () => (ix.st.members || []).filter(m => m.from <= date && !v.gone(m.key)), // el universo de ese día, no el de los que sobrevivieron
    facts(key) { if (!memo.has(key)) memo.set(key, known((ix.st.facts?.[key] || []).filter(f => f.filed <= date))); return memo.get(key); },
    docs: key => (ix.st.docs?.[key] || []).filter(x => x.filed <= date),
  };
  return v;
}

// ---------- Estados financieros ----------
const span = f => days(f.start, f.end) + 1, near = (a, b, t = 8) => Math.abs(days(a, b)) <= t;
// De cada período se usa la última versión publicada hasta esa fecha, y se conserva la primera para notar correcciones
const POSITIVE = ['revenue', 'shares'], NONNEG = ['debt', 'cash'], sane = f => typeof f.val === 'number' && Number.isFinite(f.val) && !(POSITIVE.includes(f.c) && f.val <= 0) && !(NONNEG.includes(f.c) && f.val < 0); // un dato imposible se trata como faltante
function known(raw) {
  const list = raw.filter(sane);
  const by = new Map(); for (const f of [...list].sort((a, b) => (a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : 0))) { const k = [f.c, f.start, f.end].join(), p = by.get(k); by.set(k, p ? { ...f, first: p.first ?? p.val } : f); }
  const l = [...by.values()].sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0)), byC = {}; for (const f of l) (byC[f.c] ||= []).push(f); const of = c => byC[c] || [];
  return { list: l, any: l.length > 0, of, restated: l.filter(f => f.first != null && Math.abs(f.val - f.first) > Math.abs(f.first) * 0.05), end: l.reduce((m, f) => (f.end > m ? f.end : m), ''), filed: l.reduce((m, f) => (f.filed > m ? f.filed : m), '') };
}
export const annual = (k, c) => k.of(c).filter(f => f.start && span(f) >= 350 && span(f) <= 380);
export const instant = (k, c) => k.of(c).filter(f => !f.start).at(-1) || null;
// Últimos doce meses. Las empresas publican acumulados del año: año completo + acumulado actual − mismo acumulado del año anterior.
export function ttm(k, c) {
  const fy = annual(k, c).at(-1); if (!fy) return null;
  const y = k.of(c).filter(f => f.start && span(f) < 300 && near(shift(fy.end, 1), f.start) && f.end > fy.end).at(-1); if (!y) return { val: fy.val, end: fy.end, filed: fy.filed, form: fy.form, base: 'año' };
  const p = k.of(c).find(f => f.start && near(f.start, shift(y.start, -365)) && near(f.end, shift(y.end, -365)));
  return p ? { val: fy.val + y.val - p.val, end: y.end, filed: y.filed, form: y.form, base: '12 meses' } : { val: fy.val, end: fy.end, filed: fy.filed, form: fy.form, base: 'año' };
}
