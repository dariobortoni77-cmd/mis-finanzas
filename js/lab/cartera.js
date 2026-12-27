// Seguimiento de inversiones que ya se tienen, en SIMULACIÓN. Junta cuatro cosas: las razones con las que se compró, por qué se movió el precio,
// si el negocio se deteriora y si hay concentración. Con eso sugiere una postura para estudiar, nunca una orden, y nunca por el puro precio.
// No tiene límites propios: usa los que TÚ aprobaste. Si no hay límite, no juzga.
import { view, days, median } from './datos.js';
import { metrics } from './ficha.js';
import { valuesOf } from './reglas.js';
import { look, adding } from './exposicion.js';
import { INDEX } from './mundo.js';
const n1 = n => (n === Infinity ? 'más de 99' : (Math.round(n * 10) / 10).toString().replace('-', '−')), pc = n => n1(n * 100) + '%', sg = n => (n > 0 ? '+' : '') + pc(n), bnx = n => (n < 0 ? '−' : '') + 'US$' + n1(Math.abs(n) / 1e6) + ' millones';

// ---------- 1. Razones originales ----------
// Cada razón medible lleva un piso o un techo que sale de la historia de la empresa o de una regla ya escrita. Es una PROPUESTA: cuenta solo si tú la confirmas.
const KINDS = {
  ventas: { get: m => m.growth1, bad: (x, t) => x < t, show: pc, t: 'Que sus ventas no se encojan' },
  margen: { get: m => m.op, bad: (x, t) => x < t, show: pc, t: 'Que conserve su margen de operación' },
  efectivo: { get: m => m.fcf, bad: (x, t) => x < t, show: bnx, t: 'Que siga generando efectivo' },
  deuda: { get: m => m.lev, bad: (x, t) => x > t, show: x => n1(x) + ' años de utilidad', t: 'Que su deuda siga siendo pagable' },
  acciones: { get: m => m.dilution, bad: (x, t) => x > t, show: x => pc(x) + ' al año', t: 'Que no emita muchas acciones' },
};
export function propose(v, key) {
  const { m } = metrics(v, key), r = valuesOf(), out = [], add = (k, limit, why) => { const now = KINDS[k].get(m); if (now != null && limit != null && !KINDS[k].bad(now, limit)) out.push({ k, limit, why, ok: false }); };
  add('ventas', 0, 'Cero: por debajo, vende menos que hace un año.'); if (m.margins?.length >= 3) { const lo = Math.min(...m.margins); add('margen', lo - (Math.max(...m.margins) - lo), `Su peor margen de ${m.margins.length} años, menos lo que suele variar. Cruzar el peor por poco es variación normal.`); }
  add('efectivo', 0, 'Cero: por debajo, gasta más de lo que genera.'); add('deuda', r.maxDebt, 'La misma regla del radar.'); add('acciones', r.maxDilution / 100, 'La misma regla del radar.'); return out;
}
export const thesis = (date, text, conds) => ({ date, text: (text || '').trim(), conds: conds.filter(c => c.ok && KINDS[c.k] && Number.isFinite(c.limit)) });
// Fechas de los últimos reportes distintos: un deterioro se confirma con dos reportes seguidos, no con dos días
export function reports(v, key, n = 4) { const out = []; let d = v.date; const l = v.facts(key).list.filter(f => f.c === 'revenue'); for (const e of [...new Set(l.map(f => f.end))].sort().reverse()) { const f = l.filter(x => x.end === e).map(x => x.filed).sort()[0]; if (f <= d && !out.includes(f)) out.push(f); if (out.length >= n) break; } return out; }
export function check(ix, key, th, date) {
  if (!th?.conds?.length) return { status: 'sin_razones', rows: [], why: 'No hay razones medibles confirmadas.' };
  const v = view(ix, date), R = reports(v, key, 2), at = d => metrics(view(ix, d), key).m, now = at(date), prev = R[1] && at(R[1]);
  const rows = th.conds.map(c => { const K = KINDS[c.k], x = K.get(now), y = prev && K.get(prev), fail = x != null && K.bad(x, c.limit), twice = fail && R[0] > th.date && y != null && K.bad(y, c.limit) && R[1] > th.date; return { k: c.k, t: K.t, limit: K.show(c.limit), value: x == null ? 'Sin dato' : K.show(x), status: x == null ? 'sin_dato' : twice ? 'rota' : fail ? 'en_duda' : 'se_cumple' }; });
  const n = s => rows.filter(r => r.status === s).length; return { status: n('rota') ? 'rota' : n('en_duda') ? 'en_duda' : n('sin_dato') === rows.length ? 'sin_dato' : 'se_cumple', rows, report: R[0] || null, why: null };
}

// ---------- 2. Por qué se movió ----------
// Cuatro niveles que nunca se mezclan. "Comprobado" es solo aritmética (un dividendo, un split, una salida). Lo que coincidió en fechas es "posible":
// que dos cosas pasen el mismo día no prueba que una causara la otra.
export const CAUSE = { comprobado: 'Comprobado', estimado: 'Estimado', posible: 'Posible, sin comprobar', sin_explicar: 'Sin explicar' };
const logs = s => s.slice(1).map((x, i) => Math.log(x.value / s[i].value));
export function explain(ix, { key, since, date, peers = [], notes = [] }) {
  const v = view(ix, date), gone = v.gone(key), out = [], add = (level, t, part = null, src = null) => out.push({ level, t, part, src });
  if (gone && gone.date > since) { add('comprobado', gone.why === 'compra' ? 'Salió de la bolsa porque la compraron.' : 'Dejó de cotizar.'); return { key, since, date, total: null, rows: out, unexplained: null }; }
  const a = v.priceAt(key, since), b = v.price(key); if (!a || !b || b.date <= since) return null; const total = b.value / a - 1; let left = total;
  for (const s of v.splits(key)) if (s.date > since) add('comprobado', `Dividió sus acciones (${s.to} por ${s.from}). No cambia el valor y ya está descontado.`, 0);
  for (const d of v.divs(key)) if (d.ex > since) { const amt = v.splits(key).filter(s => s.date > d.ex).reduce((x, s) => x * s.from / s.to, d.amount), k = -amt / a; add('comprobado', 'Pagó un dividendo: el precio baja más o menos lo mismo que se reparte.', k); left -= k; }
  // Mercado y sector: cuánto se mueve NORMALMENTE junto con ellos, medido antes del movimiento
  const old = v.recent(key, 420).filter(x => x.date <= since).slice(-251), bench = new Map(v.recent(INDEX, 440).map(x => [x.date, x.value])), pair = old.filter(x => bench.has(x.date)); let beta = null;
  if (pair.length > 120) { const x = logs(pair.map(q => ({ value: bench.get(q.date) }))), y = logs(pair), mx = x.reduce((s, q) => s + q, 0) / x.length, my = y.reduce((s, q) => s + q, 0) / y.length; beta = x.reduce((s, q, i) => s + (q - mx) * (y[i] - my), 0) / x.reduce((s, q) => s + (q - mx) ** 2, 0); }
  const i0 = v.priceAt(INDEX, since), i1 = v.price(INDEX)?.value, mk = i0 && i1 ? i1 / i0 - 1 : null;
  if (beta != null && mk != null) { const k = beta * mk; add('estimado', `El mercado se movió ${sg(mk)}. Por lo que suele acompañarlo, eso explicaría ${sg(k)}.`, k); left -= k;
    const others = peers.filter(q => q !== key).map(q => { const p0 = v.priceAt(q, since), p1 = v.price(q)?.value; return p0 && p1 ? p1 / p0 - 1 - mk : null; }).filter(x => x != null); if (others.length >= 5) { const s = median(others); add('estimado', `Las empresas de su sector se movieron ${sg(s)} aparte del mercado.`, s); left -= s; } }
  const k = v.facts(key); if (k.filed > since) add('posible', k.restated.some(f => f.filed > since && f.val < f.first) ? 'Corrigió a la baja cifras publicadas en esos días.' : 'Publicó resultados en esos días.', null, { filed: k.filed, end: k.end });
  for (const d of v.docs(key)) if (d.filed > since && d.filed !== k.filed) add('posible', `Publicó un documento: ${d.title}.`, null, { filed: d.filed, end: d.end });
  for (const n of notes) if (n.source && n.date > since && n.date <= date) add('posible', n.t, null, { filed: n.date, name: n.source }); // noticias: solo con fuente y fecha
  const daily = logs(old), sd = Math.sqrt(daily.reduce((s, x) => s + x * x, 0) / Math.max(1, daily.length)), n = v.recent(key, 420).filter(x => x.date > since).length, normal = sd * Math.sqrt(n) * 2; // dos veces su variación habitual
  add('sin_explicar', !out.some(o => o.level === 'posible') && Math.abs(left) > normal ? 'Esta parte es grande y no hay nada en los datos que la explique. Puede ser una noticia que esta fuente no trae.' : Math.abs(left) <= normal ? 'Esta parte cabe dentro de lo que varía normalmente.' : 'Lo que coincidió en fechas podría explicarla, pero no está comprobado.', left);
  return { key, since, date, total, rows: out, unexplained: left, unusual: Math.abs(left) > normal, causes: out.filter(o => o.level === 'posible').length };
}

// ---------- 3. Deterioro y riesgos ----------
const SIGNS = [['margen', m => m.op, -1, 'Su margen de operación baja', pc], ['ventas', m => m.growth1, -1, 'Sus ventas crecen menos', pc], ['deuda', m => m.lev, 1, 'Su deuda pesa más', n1], ['intereses', m => m.cover, -1, 'Cubre peor sus intereses', n1], ['capital', m => m.roic, -1, 'Gana menos por cada peso invertido en el negocio', pc]];
// Solo cuenta lo que empeora en tres reportes seguidos. Una baja de un trimestre es normal
export function decay(ix, key, date) {
  const v = view(ix, date), R = reports(v, key, 4).reverse(), M = R.map(d => metrics(view(ix, d), key).m), rows = []; if (R.length < 4) return { enough: false, rows, signs: 0 };
  for (const [k, get, dir, t, f] of SIGNS) { const x = M.map(get); if (x.some(q => q == null || !Number.isFinite(q))) continue; if (x.slice(1).every((q, i) => (q - x[i]) * dir > 0)) rows.push({ k, t: `${t} por tercer reporte seguido.`, from: f(x[0]), to: f(x.at(-1)) }); }
  const l = M.at(-1); if (l.fcf < 0 && M.at(-2).fcf < 0) rows.push({ k: 'efectivo', t: 'Gasta más efectivo del que genera, por segundo reporte seguido.', from: bnx(M.at(-2).fcf), to: bnx(l.fcf) });
  // Margen, intereses y capital salen de la misma utilidad: si baja, empeoran los tres. Es UNA señal, no tres
  return { enough: true, rows, signs: new Set(rows.map(r => (['margen', 'intereses', 'capital'].includes(r.k) ? 'utilidad' : r.k))).size };
}
// Riesgos de la cartera completa. limits: { company } en fracción, el que tú aprobaste
export function risks(ix, held, funds, date, { limits = {}, moves = [] } = {}) {
  const pos = held.map(h => ({ key: h.key, issuer: h.issuer || h.key.split(':')[0], name: h.name, sector: h.sector, value: h.value, fund: h.fund })), L = look(pos, funds, { asOf: date }), out = [], add = (k, t, level) => out.push({ k, t, level });
  const top = L.companies[0]; if (top) limits.company == null ? add('concentracion', `${top.name} es ${pc(top.pct)} del total${top.via.length ? ', contando lo que hay dentro de tus ETFs' : ''}. No has aprobado un límite por empresa.`, 'nota') : L.companies.filter(c => c.pctMax > limits.company).forEach(c => add('concentracion', `${c.name} ${c.pct > limits.company ? 'es' : 'podría llegar a'} ${pc(c.pct > limits.company ? c.pct : c.pctMax)} del total. Tu límite es ${pc(limits.company)}.`, c.pct > limits.company ? 'limite' : 'nota'));
  for (const n of L.notes) add('dato', n, 'nota');
  const by = {}; for (const m of moves) if (m?.unusual && m.unexplained < 0) { const s = held.find(h => h.key === m.key)?.sector || 'Sin sector'; (by[s] ||= []).push(m.key); } for (const [s, l] of Object.entries(by)) if (l.length >= 2) add('emergente', `${l.length} de tus inversiones de ${s} cayeron más de lo normal en los mismos días. Puede ser un riesgo del sector, no de una empresa.`, 'nota');
  return { rows: out, look: L };
}

// ---------- 4. Postura simulada ----------
// El deterioro solo, sin que falle ninguna razón, es una alerta que se muestra en contra: en pruebas aparecía en casi todas las empresas sanas tarde o temprano.
export const POSTURE = { mantener: 'Mantener', aumentar: 'Estudiar aumentar', reducir: 'Estudiar reducir', reconsiderar: 'Reconsiderar', sin_datos: 'Faltan datos' };
export function posture(ix, h, date, { held = [], funds = {}, limits = {}, sc = null, move = null, amount = 0 } = {}) {
  const v = view(ix, date), th = check(ix, h.key, h.thesis, date), de = decay(ix, h.key, date), why = [], against = [], done = (p, change) => ({ key: h.key, name: h.name, date, posture: p, label: POSTURE[p], why, against, change, thesis: th, decay: de, simulated: true }), gone = v.gone(h.key);
  if (gone) { why.push('Ya no cotiza.'); return done('reconsiderar', 'Confirma con tu casa de bolsa qué recibiste.'); }
  if (!v.price(h.key) || !v.facts(h.key).any) { why.push('No hay precio reciente o no hay reportes.'); return done('sin_datos', 'Que vuelva a haber información.'); }
  const issuer = h.issuer || h.key.split(':')[0], pos = held.map(x => ({ key: x.key, issuer: x.issuer || x.key.split(':')[0], name: x.name, sector: x.sector, value: x.value, fund: x.fund })), mine = look(pos, funds).companies.find(c => c.issuer === issuer);
  const bad = v.facts(h.key).restated.some(f => f.val < f.first && f.filed > (h.thesis?.date || h.since) && days(f.filed, date) <= 365); if (bad) why.push('Corrigió a la baja cifras que ya había publicado.'); for (const r of th.rows) if (r.status === 'rota') why.push(`Ya no se cumple una de tus razones, en dos reportes seguidos: ${r.t.toLowerCase()} (${r.value}; tu límite, ${r.limit}).`); if (de.signs >= 2 && ['en_duda', 'rota', 'sin_razones'].includes(th.status)) for (const r of de.rows) why.push(r.t);
  if (why.length) { if (move?.unexplained > 0) against.push('Su precio subió a pesar de eso.'); if (th.status === 'se_cumple') against.push('Las razones que confirmaste todavía se cumplen.'); return done('reconsiderar', 'Leer su último reporte y decidir si volverías a comprarla hoy.'); }
  const over = limits.company != null && mine && mine.pct > limits.company; if (over) { why.push(`Es ${pc(mine.pct)} del total, contando tus ETFs. Tu límite es ${pc(limits.company)}.`); against.push('El negocio no muestra deterioro: el motivo es solo el tamaño.', 'Vender puede generar impuestos y comisiones.'); return done('reducir', 'Que pese menos porque agregas dinero a otras inversiones.'); }
  for (const r of th.rows) if (r.status === 'en_duda') against.push(`Una de tus razones falló en el último reporte: ${r.t.toLowerCase()} (${r.value}). Se confirma o se descarta con el siguiente.`); for (const r of de.rows) against.push(r.t);
  // Aumentar exige TODO: razones vivas, que el radar la elegiría hoy sin saber que la tienes, límite aprobado con espacio y ningún movimiento raro sin explicar
  const r = sc?.strategies?.compuesta, pick = r && (r.hoy.some(i => i.key === h.key) || r.repeated.some(i => i.key === h.key && i.now === 'hoy')), room = limits.company != null && amount > 0 && !adding(pos, funds, { key: h.key, issuer, name: h.name, sector: h.sector, value: amount }, { limit: limits.company }).over.some(o => o.issuer === issuer);
  if (pick && th.status === 'se_cumple' && !against.length && room && !move?.unusual) { why.push('Tus razones se cumplen y pasaría los requisitos del radar aunque no la tuvieras.', `Agregar $${Math.round(amount).toLocaleString('es-MX')} no rebasa tu límite.`); against.push('El radar no ha demostrado que sus elecciones rindan más.'); return done('aumentar', 'Que suba de precio, que falle una razón o que te acerques a tu límite.'); }
  why.push(th.status === 'se_cumple' ? 'Tus razones se siguen cumpliendo.' : th.status === 'en_duda' ? 'Una razón falló una vez. Un solo reporte no basta para cambiar.' : th.status === 'sin_razones' ? 'No hay señales de deterioro. Falta que confirmes por qué la tienes.' : 'No hay un motivo confirmado para cambiar.'); if (move && move.total < 0 && move.unusual) against.push('Cayó más de lo normal. Una caída sola no cambia el negocio, pero conviene saber por qué.');
  if (pick && limits.company == null) against.push('El radar la elegiría hoy, pero sin un límite por empresa no se estudia aumentar.');
  return done('mantener', 'Que falle una de tus razones en dos reportes seguidos o que rebase tu límite.');
}
// Ideas nuevas frente a lo que ya tienes. El radar ordena sin saber qué tienes; aquí solo se marca, para no alterar lo que se está midiendo
export function discover(items, held, funds) { const pos = held.map(x => ({ key: x.key, issuer: x.issuer || x.key.split(':')[0], name: x.name, sector: x.sector, value: x.value, fund: x.fund })), L = look(pos, funds), have = new Set(held.map(h => h.key)); return items.map(i => { const c = L.companies.find(x => x.issuer === i.key.split(':')[0]); return { ...i, outside: !have.has(i.key), via: c ? c.pct : 0, sectorPct: L.total ? (L.sectors[i.sector] || 0) / L.total : 0 }; }); }
// Revisión semanal de lo que se tiene. Queda en el registro para poder medir después si las posturas sirvieron
export function reviewHeld(ix, held, date, { funds = {}, limits = {}, sc = null, since = null, amount = 0 } = {}) {
  const v = view(ix, date), sect = {}; for (const m of v.members()) (sect[m.sector] ||= []).push(m.key); const from = since || held.map(h => h.since).sort()[0], moves = held.filter(h => !h.fund).map(h => explain(ix, { key: h.key, since: from, date, peers: sect[h.sector] || [] }));
  return { date, since: from, rows: held.filter(h => !h.fund).map((h, i) => ({ ...posture(ix, h, date, { held, funds, limits, sc, move: moves[i], amount }), move: moves[i] })), risks: risks(ix, held, funds, date, { limits, moves }) };
}
export const logPostures = (record, lab, r) => record(lab, r.date, { type: 'postura', rows: r.rows.map(x => ({ key: x.key, name: x.name, posture: x.posture, why: x.why })), simulated: true });
