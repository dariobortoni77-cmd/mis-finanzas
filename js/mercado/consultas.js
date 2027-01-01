// Decide qué pedir, agrupa y respeta los límites gratuitos. Solo recibe claves de emisoras y fechas:
// cantidades, costos y saldos no son parámetros, así que no pueden salir del dispositivo.
// Lo que guarda es memoria de trabajo para no repetir consultas: reemplaza precios y no anota cuándo llegaron. NO es un historial y Norte no lo lee: lo descargado entra al archivo por aLotes.js. Los cierres diarios los pide el recolector.
import { shift, days, lastClose, holiday } from './instrumentos.js';
import { PROVIDERS, ROUTES, MACRO } from './proveedores.js';

// closed: feriados confirmados · wait: cuándo volver a pedir lo que llegó vacío · cont: páginas pendientes · changes: correcciones del proveedor
export const emptyStore = () => ({ px: {}, events: {}, macro: {}, closed: {}, got: {}, usage: {}, wait: {}, cont: {}, changes: [], rev: 2, facts: {} });
const pxOf = (st, prov, key) => st.px[prov]?.[key] || {};
const last = o => { let m = null; for (const d in o || {}) if (!m || d > m) m = d; return m; }, first = o => { let m = null; for (const d in o || {}) if (!m || d < m) m = d; return m; };
const maxDate = l => l.sort().at(-1);
const uniq = l => [...new Map(l.map(i => [i.key, i])).values()];
const HOUR = 36e5, WINDOW = 10, HOLES = 14, REFRESH = 90, FAR = 20, NEVER = 9e15; // días hacia atrás que se repasan, hueco máximo que se llena día por día, y cada cuánto se relee toda la historia
const isWeekend = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());

// Cada valor del SIC necesita también su valor de EE. UU. y el dólar: es lo que permite estimar y separar el efecto cambiario
export const expand = ins => uniq(ins.flatMap(i => (i.under ? [i, i.under] : [i])));

// ---------- Vacío no significa feriado ----------
// Una respuesta vacía se vuelve a pedir con pausas crecientes. "hours" agotadas: no se insiste más con esa fecha, o cada "tail" horas.
const resting = (st, k, now) => (st.wait?.[k]?.next || 0) > now;
function miss(st, k, now, hours, tail = 0) { const w = (st.wait ||= {})[k] ||= { n: 0, t0: now }; w.next = w.n < hours.length ? now + hours[w.n] * HOUR : tail ? now + tail * HOUR : NEVER; w.n++; w.t = now; }
const DAY_RETRY = [1, 2, 4, 8, 12, 24, 24], KEY_RETRY = [3, 20], MACRO_RETRY = [1, 2, 4];
const off = (st, market, d) => isWeekend(d) || !!st.closed[market]?.includes(d);
// Feriado solo si está en la lista de fechas conocidas, o si ya hay una sesión posterior con precios y ese día sigue vacío cinco días después
function isClosed(st, prov, market, d, now) { return holiday(market, d) || now - (st.wait?.[`${prov}:*${market}:${d}`]?.t0 || now) >= 120 * HOUR && Object.entries(st.px[prov] || {}).some(([k, o]) => k.split(':')[1] === market && last(o) > d); }
// La fecha que toca pedir: la más reciente que no sea feriado ni esté en pausa
function target(st, prov, market, d, now, groups) {
  for (let n = 0; n < 12; n++, d = shift(d, -1)) if (!off(st, market, d) && !(groups ? resting(st, `${prov}:*${market}:${d}`, now) : holiday(market, d))) return d;
  return null;
}

// needs: { instruments, macro:[ids], history: días deseados o 0, events: bool }
export function plan(st, needs, now, { providers = PROVIDERS, routes = ROUTES, skip = [] } = {}) {
  const ins = expand(needs.instruments || []), calls = [], none = [], route = (r, op, ok = () => true) => (routes[r] || []).map(id => providers[id]).find(p => p && !skip.includes(p.id) && p.ops.includes(op) && ok(p));
  const push = (p, c, pr) => calls.push({ prov: p.id, pr, ...c }), bare = ({ symbol, market, key }) => ({ symbol, market, key });
  const singles = [], failed = (p, op, id) => resting(st, `falla:${p.id}:${op}:${id}`, now);
  for (const market of new Set(ins.map(i => i.market))) {
    const p = route(market, 'day', p => p.markets.includes(market)), here = ins.filter(i => i.market === market);
    if (!p) { none.push(...here.map(i => i.key)); continue; }
    const top = lastClose(market, now), date = target(st, p.id, market, top, now, p.groups), lack = (i, d) => !pxOf(st, p.id, i.key)[d] && !resting(st, `${p.id}:${i.key}:${d}`, now), lastOf = i => last(pxOf(st, p.id, i.key)), h = needs.history ? Math.min(needs.history, p.historyDays || needs.history) : 0;
    if (!date) continue;
    const want = here.filter(i => lack(i, date)).map(bare);
    if (p.groups) {
      if (want.length) push(p, { op: 'day', market, date, want }, 1);
      // Huecos: días en que no se abrió la app o en que faltó una emisora
      for (let d = shift(date, -1); days(d, date) <= HOLES; d = shift(d, -1)) { if (off(st, market, d) || holiday(market, d) || resting(st, `${p.id}:*${market}:${d}`, now)) continue; const w = here.filter(i => first(pxOf(st, p.id, i.key)) < d && first(pxOf(st, p.id, i.key)) && lack(i, d)).map(bare); if (w.length) push(p, { op: 'day', market, date: d, want: w }, 3); }
    }
    // Historia: la primera vez, cuando se pide un período más largo, cada 90 días, o si quedó un hueco demasiado largo para llenarlo día por día
    const due = i => { const k = `${p.id}:${i.key}`, g = st.got['series:' + k], l = lastOf(i), gap = p.groups ? st.got['hueco:' + k] || (l && days(l, date) > HOLES ? l : null) : null, start = shift(date, -h), more = h && (!g || g > date || !(st.got['desde:' + k] <= shift(start, 7))); return (gap || more || h && days(g, date) >= REFRESH) && !resting(st, `${p.id}:serie:${i.key}`, now) && !failed(p, 'series', i.key) ? { from: maxDate([gap && gap < start ? gap : h ? start : gap, shift(date, -(p.historyDays || 3650))]), pr: gap || more ? 4 : 6 } : null; };
    if (!p.groups) for (const w of want) if (!resting(st, `${p.id}:${w.key}`, now)) { // por emisora: la misma petición trae también los días anteriores, así un cierre tardío o corregido se repara solo; y si falta la historia, viene completa sin gastar otra
      const i = here.find(x => x.key === w.key), l = lastOf(i), all = due(i), from = [shift(date, -WINDOW), l || date, all?.from || date].sort()[0]; singles.push([p, { op: 'day', market, date, from: maxDate([from, shift(date, -(p.historyDays || 365))]), want: [w], ...(all ? { full: all.from } : {}) }, st.wait?.[`${p.id}:${w.key}`]?.n || 0, l || '']);
    }
    for (const i of here) { const d = !p.groups && lack(i, date) ? null : due(i); if (d) push(p, { op: 'series', symbol: i.symbol, market, key: i.key, from: d.from, to: date }, d.pr); }
  }
  // Las que fallan pasan al final para no bloquear a las demás. Si no alcanza el límite, primero la más atrasada, sea del mercado que sea
  for (const [p, c] of singles.sort((a, b) => a[2] - b[2] || a[3].localeCompare(b[3]))) push(p, c, 1);
  const ids = (needs.macro || []).filter(id => MACRO[id]), pm = route('macro', 'macro');
  if (ids.length && pm) {
    let day = lastClose('BMV', now); while (isWeekend(day) || holiday('BMV', day)) day = shift(day, -1);
    const old = ids.filter(id => st.got['macro:' + id] !== day && !resting(st, `macro:${id}:${day}`, now));
    // una petición con todas las series; una nueva pide su historia y las demás repasan los últimos días por si hubo correcciones
    const h = shift(day, -(needs.history || 40)), isNew = id => !last(st.macro[id]) || needs.history && !(st.got['desde:macro:' + id] <= shift(h, 7)), fresh = [...new Set([...old, ...ids.filter(id => isNew(id) && !resting(st, `macro:${id}:${day}`, now))])].filter(isNew), seen = old.filter(id => !isNew(id));
    for (const [l, from] of [[seen, seen.map(id => shift(last(st.macro[id]), -WINDOW)).sort()[0]], [fresh, h]]) for (let k = 0; k < l.length; k += pm.maxSeries || 1) push(pm, { op: 'macro', ids: l.slice(k, k + (pm.maxSeries || 1)), from: from > day ? day : from, to: day }, 2);
  }
  const pe = needs.events && route('events', 'events');
  if (pe) {
    const us = ins.filter(i => pe.markets.includes(i.market));
    if (us.length) { let day = lastClose('US', now); while (off(st, 'US', day)) day = shift(day, -1);
      for (const what of ['splits', 'dividends']) {
        const id = i => what + ':' + i.key, info = i => st.events[i.key] || {}, upTo = i => info(i)[what] && info(i).at?.[what], late = i => !upTo(i) || upTo(i) > day || days(upTo(i), day) > FAR || (info(i).since?.[what] ?? '') > (needs.since || ''); // con mucho atraso, revisar todo el mercado costaría más que preguntar por cada una
        for (const i of us) { const f = info(i).full?.[what], stale = !f || days(f, day) >= REFRESH; if ((late(i) || stale) && !failed(pe, 'events', id(i))) push(pe, { op: 'events', what, symbol: i.symbol, key: i.key, from: needs.since || null, to: day }, late(i) ? 3 : 5); }
        const old = us.filter(i => !late(i) && upTo(i) < day);
        if (old.length && !failed(pe, 'events', what + ':*')) push(pe, { op: 'events', what, symbol: null, from: shift(old.map(upTo).sort()[0], -WINDOW), to: day, want: old.map(({ symbol, key }) => ({ symbol, key })) }, 1); // novedades de todo el mercado, sin decir cuáles interesan
      } }
  }
  // Estados financieros: solo de las empresas que se pidan (las finalistas), y cada tantos días: cambian cuatro veces al año
  const pf = needs.facts?.length && route('facts', 'facts');
  if (pf) for (const f of needs.facts) { const d = lastClose('US', now), g = st.got['facts:' + f.key]; if (!f.cik) none.push(f.key); else if ((!g || days(g, d) >= (needs.factsEvery || 7)) && !failed(pf, 'facts', f.key)) push(pf, { op: 'facts', key: f.key, cik: f.cik, date: d }, 5); }
  return { calls: calls.sort((a, b) => a.pr - b.pr), none };
}

const dayUTC = now => new Date(now).toISOString().slice(0, 10);
export function room(st, p, now) {
  const u = st.usage[p.id] || {}, d = u.day === dayUTC(now) ? u.used : 0, m = (u.stamps || []).filter(t => t <= now && now - t < 6e4).length;
  return Math.min(p.perDay == null ? Infinity : p.perDay - d, p.perMinute == null ? Infinity : p.perMinute - m);
}
function spend(st, p, now, n) { const u = st.usage[p.id] ||= {}; if (u.day !== dayUTC(now)) { u.day = dayUTC(now); u.used = 0; } u.used += n; u.stamps = [...(u.stamps || []).filter(t => t <= now && now - t < 6e4), ...Array(n).fill(now)]; }

// Estados financieros: un dato corregido no reemplaza al anterior; se guardan los dos, cada uno con su fecha de publicación
const mergeFacts = (a = [], b = []) => [...new Map([...a, ...b].map(x => [[x.c, x.start, x.end, x.filed].join(), x])).values()];
// En lo demás, una corrección del proveedor sustituye al dato anterior y queda anotada
const note = (st, x) => { (st.changes ||= []).push(x); if (st.changes.length > 60) st.changes.shift(); };
function save(st, c, r, now) {
  const on = dayUTC(now), top = c.date || c.to, low = c.from || null, inside = d => d <= top && (!low || d >= low), before = c.op === 'day' && !c.from ? c.want.map(w => [w.key, last(pxOf(st, c.prov, w.key))]) : [];
  for (const x of r.px || []) { if (c.op === 'day' && !c.from ? x.date !== c.date : !inside(x.date)) continue; const o = (st.px[c.prov] ||= {})[x.key] ||= {}, was = o[x.date]; if (was > 0 && Math.abs(x.close / was - 1) > 1e-4) note(st, { on, key: x.key, what: 'precio', date: x.date, was, now: x.close }); o[x.date] = x.close; }
  for (const [k, l] of before) if (l && days(l, c.date) > HOLES && pxOf(st, c.prov, k)[c.date]) st.got[`hueco:${c.prov}:${k}`] ||= l; // no se olvida hasta que llegue la serie
  for (const x of r.macro || []) if (inside(x.date)) { const o = st.macro[x.id] ||= {}, was = o[x.date]; if (was != null && was !== x.value) note(st, { on, key: x.id, what: 'serie', date: x.date, was, now: x.value }); o[x.date] = x.value; }
  if (c.op === 'day') for (const w of c.want) { const k = `${c.prov}:${w.key}:${c.date}`; if (pxOf(st, c.prov, w.key)[c.date]) { delete st.wait?.[k]; delete st.wait?.[`${c.prov}:${w.key}`]; } else miss(st, k, now, KEY_RETRY); }
  // Una historia vacía no cuenta como recibida; tampoco si a la consulta del día solo le llegaron los últimos días: se pide aparte
  if (c.op === 'series' || c.full) { const w = c.key || c.want[0].key, k = `${c.prov}:${w}`, short = c.full && days(r.px?.map(x => x.date).sort()[0] || top, top) <= HOLES; if (r.px?.length && !short) { st.got['series:' + k] = top; const f = c.full || c.from; if (!(st.got['desde:' + k] < f)) st.got['desde:' + k] = f; delete st.got['hueco:' + k]; delete st.wait[`${c.prov}:serie:${w}`]; } if (c.op === 'series' && !(last(pxOf(st, c.prov, w)) > shift(top, -HOLES))) miss(st, `${c.prov}:serie:${w}`, now, [24, 72, 240, 720]); }
  if (c.op === 'macro') for (const id of c.ids) { const k = `macro:${id}:${c.to}`; if (MACRO[id].every > 1 || st.macro[id]?.[c.to] != null || (st.wait?.[k]?.n || 0) >= MACRO_RETRY.length) st.got['macro:' + id] = c.to; else miss(st, k, now, MACRO_RETRY); if (r.macro?.some(x => x.id === id) && !(st.got['desde:macro:' + id] < c.from)) st.got['desde:macro:' + id] = c.from; }
  if (c.op === 'facts') { (st.facts ||= {})[c.key] = mergeFacts(st.facts[c.key], r.facts); st.got['facts:' + c.key] = c.date; }
  if (c.op === 'events') {
    const k = c.what === 'splits' ? 'splits' : 'dividends', rows = r[c.what === 'splits' ? 'splits' : 'divs'] || [], who = c.want || [{ symbol: c.symbol, key: c.key }], dt = x => x.date || x.ex, id = x => (k === 'splits' ? x.date : [x.ex, x.amount, x.type || '', x.pay || ''].join()), brief = l => (k === 'splits' ? l.map(x => `${x.from}:${x.to}`).join() || null : l.length ? ((n, u) => (u === 'USD' ? n : `${n} ${u}`))(l.reduce((t, x) => t + x.amount, 0), l[0].cur || 'USD') : null);
    for (const w of who) {
      const e = st.events[w.key] ||= { prov: c.prov }, had = e[k] || [], got = rows.filter(x => x.symbol === w.symbol), trust = c.symbol ? got.length : r.seen; // si no llegó nada de nada, no se borra lo conocido
      const keep = trust ? had.filter(x => !inside(dt(x))) : had, next = [...new Map([...keep, ...got].map(x => [id(x), x])).values()].sort((a, b) => dt(a).localeCompare(dt(b)));
      if (e[k]) for (const d of new Set([...had, ...next].map(dt))) { const a = brief(had.filter(x => dt(x) === d)), b = brief(next.filter(x => dt(x) === d)); if (a != null && a !== b) note(st, { on, key: w.key, what: k === 'splits' ? 'split' : 'dividendo', date: d, was: a, now: b }); }
      e[k] = next; if (c.symbol) { (e.full ||= {})[k] = c.to; (e.since ||= {})[k] = c.from || ''; } (e.at ||= {})[k] = c.to; e.to = [e.at?.splits, e.at?.dividends].every(Boolean) ? [e.at.splits, e.at.dividends].sort()[0] : '';
    }
  }
}
const FIELDS = ['px', 'splits', 'divs', 'macro', 'facts'], PAGES = 60, PER_CALL = [400, 404, 422]; // errores de una sola consulta: el proveedor sigue sirviendo para las demás
function clean(st, now) { for (const k in st.wait || {}) if (now - st.wait[k].t > 45 * 24 * HOUR || st.wait[k].t > now) delete st.wait[k]; for (const k in st.cont || {}) if (now - st.cont[k].t > 168 * HOUR || st.cont[k].t > now) delete st.cont[k]; }

// transport(call, path) → respuesta cruda del proveedor. En pruebas es simulado; en producción será el servidor propio.
// Puede lanzar un error con "status" (código HTTP). call.cursor: página siguiente de la misma consulta.
const busy = new WeakMap();
export async function run(st, ...rest) { const before = busy.get(st), mine = (async () => { await before?.catch(() => {}); return work(st, ...rest); })(); busy.set(st, mine); return mine; } // dos aperturas a la vez no gastan doble
async function work(st, needs, now, { transport, providers = PROVIDERS, routes = ROUTES, maxSteps = 8 } = {}) {
  const done = [], failed = [], skip = []; let deferred = [], calls = 0; st.wait ||= {}; st.cont ||= {}; st.changes ||= []; const ill = {}, tooSoon = new Set(); // un 403 puede ser "ese día aún no": se prueba el anterior una vez. Si también falla, es la clave y se deja al proveedor
  clean(st, now);
  if (st.rev !== 2) { st.closed = {}; st.rev = 2; } // versiones anteriores podían guardar feriados falsos
  for (let step = 0; step < maxSteps; step++) {
    const todo = plan(st, needs, now, { providers, routes, skip }).calls.filter(c => !failed.some(f => f.id === sig(c))); deferred = []; let moved = false;
    for (const c0 of todo) {
      const p = providers[c0.prov], id = sig(c0), old = st.cont[id], c = old ? { ...c0, to: old.to } : c0, cost = p.cost(c), who = c.symbol || c.op === 'facts' ? c.key : !p.groups && c.want?.length === 1 ? c.want[0].key : null, rest = c.op === 'day' ? who && `${p.id}:${who}` : c.op === 'macro' ? null : `falla:${p.id}:${c.op}:${c.what ? c.what + ':' : ''}${who || '*'}`;
      if (skip.includes(p.id) || failed.some(f => f.id === id)) continue;
      const all = old ? { ...old.rows } : {}; let cursor = old?.cursor || null, n = old?.n || 0, r = null, stop = false;
      try {
        do {
          if (room(st, p, now) < cost) { if (cursor) st.cont[id] = { cursor, to: c.to, rows: all, n, t: now }; deferred.push(c); stop = true; break; }
          spend(st, p, now, cost); calls++; const q = cursor ? { ...c, cursor } : c; r = p.parse(q, await transport(q, p.path(q))); n++;
          for (const f of FIELDS) if (r[f]) { all.seen = (all.seen || 0) + r[f].length; const mine = c.op === 'events' && c.want ? r[f].filter(x => c.want.some(w => w.symbol === x.symbol)) : r[f]; all[f] = [...(all[f] || []), ...mine]; } // de una lista de todo el mercado solo se guarda lo tuyo
          if (r.next && (r.next === cursor || n >= PAGES)) throw new Error('formato'); cursor = r.next || null;
        } while (cursor);
        if (stop) continue;
        delete st.cont[id];
        if (c.op === 'day' && !all.px?.length && r.empty && p.groups) { // día completo sin precios: ¿feriado o todavía no se publica?
          const k = `${p.id}:*${c.market}:${c.date}`; if (isClosed(st, p.id, c.market, c.date, now)) { (st.closed[c.market] ||= []).push(c.date); delete st.wait[k]; } else miss(st, k, now, DAY_RETRY, 24); moved = true;
        } else { if (c.op === 'day' && p.groups) delete st.wait[`${p.id}:*${c.market}:${c.date}`]; save(st, c, all, now); if (rest) delete st.wait[rest]; if (c.full && !st.got[`series:${p.id}:${who}`]) moved = true; }
        done.push({ prov: c.prov, op: c.op, cost });
      } catch (e) {
        delete st.cont[id]; const bad = e?.message === 'formato', early = c.op === 'day' && p.groups && e?.status === 403 && !tooSoon.has(p.id) && !!tooSoon.add(p.id), alone = early || PER_CALL.includes(e?.status) || bad && (!!who || c.op === 'events'); if (who) (ill[p.id] ||= new Set()).add(who);
        failed.push({ id, prov: c.prov, op: c.op, why: bad ? 'La respuesta no tuvo el formato esperado' : 'No respondió' }); // sin mensaje del proveedor: podría traer la clave
        if (early) miss(st, `${p.id}:*${c.market}:${c.date}`, now, DAY_RETRY, 24);
        if (rest && !old) miss(st, rest, now, alone ? [6, 24, 72, 168, 168] : [0, 0, 0, 1, 1, 6, 24, 24, 24, 24]); // si caducó una página pendiente, se empieza de nuevo sin castigo
        if (!alone && (!who || ill[p.id].size > 1)) skip.push(p.id); moved = true; // una emisora que falla no detiene al proveedor; dos distintas, sí
      }
    }
    if (!moved) break;
  }
  return { done, failed, deferred: deferred.map(c => ({ prov: c.prov, op: c.op, keys: c.want?.map(w => w.key) || (c.key ? [c.key] : c.ids) })), calls };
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
