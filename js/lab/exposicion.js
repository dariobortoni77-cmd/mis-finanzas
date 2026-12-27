// Cuánto tienes de cada empresa contando lo que hay dentro de tus ETFs. Lo que no se conoce se acota, nunca se supone cero.
// positions: [{ key, issuer, name, value }] (issuer: la empresa o el fondo; la misma en EE. UU., en el SIC y en sus distintas series)
// funds: { issuer: { asOf, complete, holdings: [{ issuer, name, sector, w }] } }  w: fracción. Si no está completa, deben ser las MÁS GRANDES.
import { days } from '../mercado/instrumentos.js';
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, sum = (l, f = x => x) => l.reduce((t, x) => t + f(x), 0);
export const STALE = 90;
// Composición limpia: junta series de la misma empresa y abre fondos dentro de fondos (con tope, por si se apuntan entre sí)
export function open(funds, id, depth = 0) {
  const f = funds[id]; if (!f?.holdings?.length || depth > 3) return null; const m = new Map(), unk = []; let bad = false;
  const add = (h, w) => { const o = m.get(h.issuer) || { issuer: h.issuer, name: h.name, sector: h.sector || null, w: 0 }; o.w += w; m.set(h.issuer, o); };
  for (const h of f.holdings) { if (!(h.w > 0)) { bad ||= h.w < 0 || h.w == null; continue; } const inner = funds[h.issuer] ? open(funds, h.issuer, depth + 1) : null; if (inner) { for (const x of inner.list) add(x, x.w * h.w); if (inner.rest > 0) unk.push({ total: inner.rest * h.w, each: inner.each * h.w }); } else if (funds[h.issuer]) unk.push({ total: h.w, each: h.w }); else add(h, h.w); }
  const listed = sum(f.holdings, h => Math.max(0, h.w || 0)); if (bad || listed > 1.02) return null; // pesos imposibles: se trata como desconocida
  const own = f.complete ? 0 : Math.max(0, 1 - listed), small = Math.min(...f.holdings.filter(h => h.w > 0).map(h => h.w)); if (own > 0) unk.push({ total: own, each: Math.min(own, small) });
  // each: lo más que podría pesar una empresa que no aparece. rest: todo lo que no se sabe
  return { list: [...m.values()].sort((a, b) => b.w - a.w), rest: sum(unk, x => x.total), each: sum(unk, x => x.each), asOf: f.asOf || null, listedAll: !!f.complete };
}
export function look(positions, funds, { asOf = null } = {}) {
  const total = sum(positions, p => p.value), C = new Map(), notes = [], F = []; let blind = 0;
  const co = (id, name, sector) => { if (!C.has(id)) C.set(id, { issuer: id, name, sector: sector || null, direct: 0, via: [] }); const c = C.get(id); c.sector ||= sector || null; return c; };
  const byFund = new Map(); for (const p of positions) { if (!(p.value > 0)) continue; if (p.fund || funds[p.issuer]) { const o = byFund.get(p.issuer) || { issuer: p.issuer, name: p.name, value: 0 }; o.value += p.value; byFund.set(p.issuer, o); } else co(p.issuer, p.name, p.sector).direct += p.value; }
  for (const f of byFund.values()) {
    const o = open(funds, f.issuer); if (!o) { blind += f.value; F.push({ ...f, rest: f.value, each: f.value, list: [] }); notes.push(`No se conoce lo que hay dentro de ${f.name}: podría ser cualquier empresa.`); continue; }
    if (asOf && o.asOf && days(o.asOf, asOf) > STALE) notes.push(`Lo que hay dentro de ${f.name} es de hace ${days(o.asOf, asOf)} días.`); if (!o.asOf) notes.push(`Falta la fecha de lo que hay dentro de ${f.name}.`);
    for (const h of o.list) co(h.issuer, h.name, h.sector).via.push({ fund: f.name, issuer: f.issuer, value: f.value * h.w }); F.push({ ...f, rest: f.value * o.rest, each: f.value * o.each, list: o.list }); }
  // Lo máximo posible: lo conocido más lo que podría esconderse en la parte no publicada de cada ETF
  const companies = [...C.values()].map(c => { const known = c.direct + sum(c.via, v => v.value), max = known + sum(F, f => (f.list.some(h => h.issuer === c.issuer) && f.each < f.rest ? 0 : f.each)); return { ...c, known: r2(known), max: r2(Math.min(total, max)), pct: total ? known / total : 0, pctMax: total ? Math.min(total, max) / total : 0 }; }).sort((a, b) => b.known - a.known || (a.issuer < b.issuer ? -1 : 1));
  const sectors = {}; for (const c of companies) { const k = c.sector || 'Sin sector'; sectors[k] = r2((sectors[k] || 0) + c.known); }
  const unknown = r2(sum(F, f => f.rest)); return { total: r2(total), companies, sectors, unknown, blind: r2(blind), notes, hidden: F.length ? r2(sum(F, f => f.each)) : 0 };
}
// Cuánto comparten dos ETFs: la parte del dinero que está en lo mismo. Rango si no se conocen completos.
export function overlap(funds, a, b) { const x = open(funds, a), y = open(funds, b); if (!x || !y) return null; const m = new Map(y.list.map(h => [h.issuer, h.w])), known = sum(x.list, h => Math.min(h.w, m.get(h.issuer) || 0)); return { min: known, max: Math.min(1, known + x.rest + y.rest) }; }
// Qué cambiaría al agregar dinero. limit: el que TÚ aprobaste (fracción). Sin límite no se juzga, solo se muestra.
export function adding(positions, funds, p, { limit = null, asOf = null } = {}) {
  const a = look(positions, funds, { asOf }), b = look([...positions, p], funds, { asOf }), was = new Map(a.companies.map(c => [c.issuer, c])), rows = b.companies.map(c => ({ issuer: c.issuer, name: c.name, before: was.get(c.issuer)?.pct || 0, after: c.pct, afterMax: c.pctMax, added: r2(c.known - (was.get(c.issuer)?.known || 0)), funds: c.via.length })).filter(x => x.added > 0).sort((x, y) => y.after - x.after);
  const over = limit == null ? [] : b.companies.filter(c => c.pctMax > limit).map(c => ({ issuer: c.issuer, name: c.name, pct: c.pct, pctMax: c.pctMax, sure: c.pct > limit })); return { rows, over, judged: limit != null, notes: b.notes, look: b };
}
// Para el motor de riesgo de la app, que ya compara contra tus límites: mismos campos que etfWeights y "top"
export function toWeights(funds, id) { const o = open(funds, id); return o ? { weights: Object.fromEntries(o.list.map(h => [h.issuer, Math.round(h.w * 1e4) / 100])), top: Math.round(Math.max(o.list[0]?.w || 0, o.each) * 1e4) / 100, asOf: o.asOf } : null; }
