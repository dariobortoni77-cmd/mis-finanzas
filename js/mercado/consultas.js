// Decide qué pedir, agrupa y respeta los límites gratuitos. Solo recibe claves de emisoras y fechas:
// cantidades, costos y saldos no son parámetros, así que no pueden salir del dispositivo.
import { shift, days, lastClose } from './instrumentos.js';
import { PROVIDERS, ROUTES, MACRO } from './proveedores.js';

export const emptyStore = () => ({ px: {}, events: {}, macro: {}, closed: {}, got: {}, usage: {}, facts: {} });
const pxOf = (st, prov, key) => st.px[prov]?.[key] || {};
const last = o => Object.keys(o || {}).sort().at(-1) || null;
const uniq = l => [...new Map(l.map(i => [i.key, i])).values()];

// Cada valor del SIC necesita también su valor de EE. UU. y el dólar: es lo que permite estimar y separar el efecto cambiario
export const expand = ins => uniq(ins.flatMap(i => (i.under ? [i, i.under] : [i])));
function closedDay(st, market, d) { while (st.closed[market]?.includes(d)) d = shift(d, -1); while ([0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) || st.closed[market]?.includes(d)) d = shift(d, -1); return d; }

// needs: { instruments, macro:[ids], history: días deseados o 0, events: bool }
export function plan(st, needs, now, { providers = PROVIDERS, routes = ROUTES, skip = [] } = {}) {
  const ins = expand(needs.instruments || []), calls = [], none = [], route = (r, op, ok = () => true) => (routes[r] || []).map(id => providers[id]).find(p => p && !skip.includes(p.id) && p.ops.includes(op) && ok(p));
  const push = (p, c, pr) => calls.push({ prov: p.id, pr, ...c });
  for (const market of new Set(ins.map(i => i.market))) {
    const p = route(market, 'day', p => p.markets.includes(market)), here = ins.filter(i => i.market === market), date = closedDay(st, market, lastClose(market, now));
    if (!p) { none.push(...here.map(i => i.key)); continue; }
    const want = here.filter(i => !pxOf(st, p.id, i.key)[date] && st.got[`day:${p.id}:${i.key}`] !== date).map(({ symbol, market, key }) => ({ symbol, market, key }));
    if (want.length) for (const w of p.groups ? [want] : want.sort((a, b) => (last(pxOf(st, p.id, a.key)) || '').localeCompare(last(pxOf(st, p.id, b.key)) || '')).map(x => [x])) push(p, { op: 'day', market, date, want: w }, 1); // si no alcanza el límite, primero el más atrasado
    const h = needs.history ? Math.min(needs.history, p.historyDays || needs.history) : 0;
    if (h) for (const i of here) if (!st.got[`series:${p.id}:${i.key}`]) push(p, { op: 'series', symbol: i.symbol, market, key: i.key, from: shift(date, -h), to: date }, 4);
  }
  const ids = (needs.macro || []).filter(id => MACRO[id]), pm = route('macro', 'macro');
  if (ids.length && pm) {
    const day = closedDay(st, 'MX', lastClose('BMV', now)), old = ids.filter(id => st.got['macro:' + id] !== day);
    // una petición con todas las series; una nueva pide su historia y las demás solo lo reciente
    const fresh = old.filter(id => !last(st.macro[id])), seen = old.filter(id => last(st.macro[id])), h = shift(day, -(needs.history || 40));
    for (const [l, from] of [[seen, seen.map(id => shift(last(st.macro[id]), 1)).sort()[0]], [fresh, h]]) for (let k = 0; k < l.length; k += pm.maxSeries || 1) push(pm, { op: 'macro', ids: l.slice(k, k + (pm.maxSeries || 1)), from: from > day ? day : from, to: day }, 2);
  }
  const pe = needs.events && route('events', 'events');
  if (pe) {
    const us = ins.filter(i => pe.markets.includes(i.market));
    if (us.length) { const day = closedDay(st, 'US', lastClose('US', now)), old = us.filter(i => st.events[i.key]?.to && st.events[i.key].to < day);
      for (const what of ['splits', 'dividends']) {
        for (const i of us.filter(i => !st.events[i.key]?.[what])) push(pe, { op: 'events', what, symbol: i.symbol, key: i.key, from: needs.since || null, to: day }, 3);
        if (old.length) push(pe, { op: 'events', what, symbol: null, from: old.map(i => st.events[i.key].to).sort()[0], to: day, want: old.map(({ symbol, key }) => ({ symbol, key })) }, 1); // novedades de todo el mercado, sin decir cuáles interesan
      } }
  }
  // Estados financieros: solo de las empresas que se pidan (las finalistas), y cada tantos días: cambian cuatro veces al año
  const pf = needs.facts?.length && route('facts', 'facts');
  if (pf) for (const f of needs.facts) { const d = lastClose('US', now), g = st.got['facts:' + f.key]; if (!f.cik) none.push(f.key); else if (!g || days(g, d) >= (needs.factsEvery || 7)) push(pf, { op: 'facts', key: f.key, cik: f.cik, date: d }, 5); }
  return { calls: calls.sort((a, b) => a.pr - b.pr), none };
}

const dayUTC = now => new Date(now).toISOString().slice(0, 10);
export function room(st, p, now) {
  const u = st.usage[p.id] || {}, d = u.day === dayUTC(now) ? u.used : 0, m = (u.stamps || []).filter(t => now - t < 6e4).length;
  return Math.min(p.perDay == null ? Infinity : p.perDay - d, p.perMinute == null ? Infinity : p.perMinute - m);
}
function spend(st, p, now, n) { const u = st.usage[p.id] ||= {}; if (u.day !== dayUTC(now)) { u.day = dayUTC(now); u.used = 0; } u.used += n; u.stamps = [...(u.stamps || []).filter(t => now - t < 6e4), ...Array(n).fill(now)]; }

// Un dato corregido no reemplaza al anterior: se guardan los dos, cada uno con su fecha de publicación
const mergeFacts = (a = [], b = []) => [...new Map([...a, ...b].map(x => [[x.c, x.start, x.end, x.filed].join(), x])).values()];
function save(st, c, r) {
  for (const x of r.px || []) ((st.px[c.prov] ||= {})[x.key] ||= {})[x.date] = x.close;
  for (const x of r.macro || []) (st.macro[x.id] ||= {})[x.date] = x.value;
  if (c.op === 'day' && r.px?.length) for (const w of c.want) st.got[`day:${c.prov}:${w.key}`] = c.date; // si no vino en un día con sesión, no se vuelve a gastar en él
  if (c.op === 'facts') { (st.facts ||= {})[c.key] = mergeFacts(st.facts[c.key], r.facts); st.got['facts:' + c.key] = c.date; }
  if (c.op === 'series') st.got[`series:${c.prov}:${c.key}`] = c.to;
  if (c.op === 'macro') for (const id of c.ids) st.got['macro:' + id] = c.to;
  if (c.op === 'events') {
    const k = c.what === 'splits' ? 'splits' : 'dividends', rows = r[c.what === 'splits' ? 'splits' : 'divs'] || [], who = c.want || [{ symbol: c.symbol, key: c.key }], id = x => [x.symbol, x.date || x.ex, x.from ?? x.amount, x.to ?? ''].join();
    for (const w of who) { const e = st.events[w.key] ||= { prov: c.prov }; const l = [...(e[k] || []), ...rows.filter(x => x.symbol === w.symbol)]; e[k] = [...new Map(l.map(x => [id(x), x])).values()].sort((a, b) => (a.date || a.ex).localeCompare(b.date || b.ex)); if (r.partial) e.partial = true; (e.at ||= {})[k] = c.to; e.to = [e.at?.splits, e.at?.dividends].every(Boolean) ? [e.at.splits, e.at.dividends].sort()[0] : ''; }
  }
}

// transport(call, path) → respuesta cruda del proveedor. En pruebas es simulado; en producción será el servidor propio.
export async function run(st, needs, now, { transport, providers = PROVIDERS, routes = ROUTES, maxSteps = 8 } = {}) {
  const done = [], failed = [], skip = []; let deferred = [];
  for (let step = 0; step < maxSteps; step++) {
    const todo = plan(st, needs, now, { providers, routes, skip }).calls.filter(c => !failed.some(f => f.id === sig(c))); deferred = []; let moved = false;
    for (const c of todo) {
      const p = providers[c.prov], cost = p.cost(c);
      if (skip.includes(p.id)) continue;
      if (room(st, p, now) < cost) { deferred.push(c); continue; }
      spend(st, p, now, cost);
      try {
        const r = p.parse(c, await transport(c, p.path(c)));
        // Día sin ningún precio: feriado si el proveedor trae todo el mercado; si es por emisora, solo se retrocede para esa consulta
        if (c.op === 'day' && !r.px?.length) { if (r.empty && p.groups) { (st.closed[c.market] ||= []).push(c.date); moved = true; } else for (const w of c.want) st.got[`day:${c.prov}:${w.key}`] = c.date; }
        save(st, c, r); done.push({ prov: c.prov, op: c.op, cost });
      } catch (e) { failed.push({ id: sig(c), prov: c.prov, op: c.op, why: e?.message === 'formato' ? 'La respuesta no tuvo el formato esperado' : 'No respondió' }); skip.push(p.id); moved = true; } // sin mensaje del proveedor: podría traer la clave
    }
    if (!moved) break;
  }
  return { done, failed, deferred: deferred.map(c => ({ prov: c.prov, op: c.op, keys: c.want?.map(w => w.key) || (c.key ? [c.key] : c.ids) })), calls: done.length + failed.length };
}
const sig = c => [c.prov, c.op, c.date || c.from, c.what, c.key || c.want?.map(w => w.key).join() || c.ids?.join()].join('|');

export const at = (o, date, max = 7) => { const d = Object.keys(o || {}).filter(x => x <= date).sort().at(-1); return d && days(d, date) <= max ? { date: d, value: o[d] } : null; };

// Precio para mostrar, con su origen. Una serie nunca mezcla proveedores; aquí solo se elige de cuál tomar el último dato.
export function quote(st, i, date, { providers = PROVIDERS, routes = ROUTES, tol = 0.03 } = {}) {
  const opts = (routes[i.market] || []).map(id => ({ id, p: providers[id], x: at(pxOf(st, id, i.key), date, 1e4) })).filter(o => o.p && o.x), limits = [];
  let est = null;
  if (i.under) { const u = quote(st, i.under, date, { providers, routes }), f = u && at(st.macro.fix, u.date); if (u && f) est = { price: u.price * f.value * i.ratio, date: u.date, prov: u.prov + '+banxico', quality: 'estimado' }; }
  const best = opts.sort((a, b) => b.x.date.localeCompare(a.x.date))[0];
  let r = best ? { price: best.x.value, date: best.x.date, prov: best.id, quality: best.p.quality } : est;
  if (!r) return null;
  if (best && est && est.date === r.date && Math.abs(r.price / est.price - 1) > tol) { limits.push('El precio no coincide con el de Estados Unidos en pesos. Confírmalo en tu casa de bolsa.'); r.doubt = true; }
  if (r.quality === 'aproximado') limits.push('Precio de un proveedor en prueba.');
  if (r.quality === 'estimado') limits.push('Estimado con el precio de Estados Unidos y el dólar FIX. Sirve para seguimiento, no para operar.');
  return { ...r, cur: i.cur, age: days(r.date, date), limits };
}
