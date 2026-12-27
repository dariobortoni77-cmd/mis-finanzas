// ¿El radar aporta valor? Se mide con reglas escritas antes, contra empresas elegidas al azar en las mismas fechas y contando todas las ideas.
// Aquí no hay ninguna función que cambie reglas, límites ni estrategias: solo informa.
import { days, shift, median, view } from './datos.js';
import { INDEX } from './mundo.js';
import { outcome, trade } from './virtual.js';
import { ideas, protocol, statusOf, indexDecisions } from './registro.js';
export const HORIZONS = [[91, '3 meses'], [182, '6 meses'], [365, '1 año'], [730, '2 años']];
const mean = l => (l.length ? l.reduce((t, x) => t + x, 0) / l.length : null), sd = l => { const m = mean(l); return l.length > 1 ? Math.sqrt(l.reduce((t, x) => t + (x - m) ** 2, 0) / (l.length - 1)) : null; };

// Una misma empresa detectada dos veces durante el mismo plazo es la misma apuesta: solo cuenta la primera
export function rows(lab, ix, asOf, horizon = protocol(lab).protocol.horizon) {
  const P = protocol(lab), dec = indexDecisions(lab), last = new Map(), out = [];
  for (const i of ideas(lab)) {
    if (i.date > asOf) continue; const k = [i.strategy, i.group, i.key || i.id].join('|'), prev = last.get(k), dup = prev && days(prev, i.date) < horizon; if (!dup) last.set(k, i.date);
    out.push({ i, dup: !!dup, decision: statusOf(lab, i, asOf, dec), o: dup ? null : outcome(ix, i, { asOf, horizon, amt: P.protocol.amount, costs: P.costs }) });
  }
  return out;
}
export const measured = r => !r.dup && ['cerrada', 'salio', 'sin_resolver'].includes(r.o.status) && r.o.ret != null && r.o.vs[r.i.kind === 'tasa' ? 'origen' : 'sp'] != null;
// ...pero lo que salió de la bolsa solo se cuenta cuando vence su plazo; antes adelantaría puras malas noticias
const due = (r, asOf, h) => measured(r) && shift(r.i.date, h) <= asOf;
// Cada idea debe estar en alguna parte. Si no cuadra, el informe no vale.
export function census(rs, asOf, h) {
  const c = { total: rs.length, medidas: 0, abiertas: 0, repetidas: 0, sin_entrada: 0, sin_dato: 0, salieron: 0, sin_resolver: 0 };
  for (const r of rs) { if (r.dup) c.repetidas++; else if (due(r, asOf, h)) { c.medidas++; if (r.o.status === 'salio') c.salieron++; if (r.o.status === 'sin_resolver') c.sin_resolver++; } else if (r.o.status === 'sin_entrada') c.sin_entrada++; else if (r.o.status === 'sin_dato' || r.o.status === 'cerrada') c.sin_dato++; else c.abiertas++; }
  c.ok = c.medidas + c.abiertas + c.repetidas + c.sin_entrada + c.sin_dato === c.total; return c;
}

export function summary(l) { // l: filas ya medidas
  const v = l.map(r => r.o.vs.sp).filter(x => x != null), ret = l.map(r => r.o.ret);
  return { n: l.length, ret: mean(ret), median: median(ret), vs: { sp: mean(v), cetes: mean(l.map(r => r.o.vs.cetes).filter(x => x != null)), origen: mean(l.map(r => r.o.vs.origen).filter(x => x != null)) }, beat: v.length ? v.filter(x => x > 0).length / v.length : null, worst: ret.length ? Math.min(...ret) : null, best: ret.length ? Math.max(...ret) : null };
}
// Aciertos y errores con la misma vara para todos: contra el S&P 500, después de costos, al plazo escrito en el protocolo. La franja "util" es empate.
export function verdictOf(r, util) { const x = r.o.vs.sp; return Math.abs(x) <= util ? 'empate' : x > 0 ? 'gano' : 'perdio'; }
// strategy: solo las ideas de esa estrategia y las tuyas; las retadoras repiten empresas e inflarían las cuentas
export function outcomes(rs, asOf, h, util, strategy = 'compuesta') {
  const m = rs.filter(r => due(r, asOf, h) && r.i.kind !== 'tasa' && [strategy, 'propia'].includes(r.i.strategy)), g = (f, v) => m.filter(r => f(r) && verdictOf(r, util) === v), hoy = r => r.i.group === 'hoy', desc = r => r.i.group === 'descartada', no = r => ['hoy', 'vigilar'].includes(r.i.group) && ['rechazada', 'ignorada'].includes(r.decision), azar = r => r.i.group === 'control';
  const box = f => ({ n: m.filter(f).length, gano: g(f, 'gano').length, empate: g(f, 'empate').length, perdio: g(f, 'perdio').length });
  return { radar: box(hoy), descartes: box(desc), noTomadas: box(no), aceptadas: box(r => r.decision === 'aceptada'), azar: box(azar), missed: g(r => desc(r) || no(r), 'gano').sort((a, b) => b.o.vs.sp - a.o.vs.sp), errors: g(hoy, 'perdio').sort((a, b) => a.o.vs.sp - b.o.vs.sp) };
}
export function groupBy(rs, f, asOf, h) { const m = new Map(); for (const r of rs) if (due(r, asOf, h)) { const k = f(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m].map(([k, l]) => ({ k, ...summary(l) })); }

// ---------- Prueba ----------
// Probabilidad de dos colas de la t de Student (integración numérica)
export function tTest(xs) { const n = xs.length, m = mean(xs), s = sd(xs); if (n < 2) return { n, mean: m, p: null, lo: null, hi: null }; if (!(s > 0)) return { n, mean: m, p: m === 0 ? 1 : 0, lo: m, hi: m }; const se = s / Math.sqrt(n), t = Math.abs(m / se); return { n, mean: m, se, t, p: tail(t, n - 1) }; }
// Área de la cola con x = √df·tan(θ): integral de cos^(df−1)
function tail(t, df) { const N = 400, S = (a, b) => { const h = (b - a) / N; let s = 0; for (let i = 0; i <= N; i++) s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * Math.cos(a + i * h) ** (df - 1); return s * h / 3; }, a = Math.atan(t / Math.sqrt(df)); return Math.min(1, S(a, Math.PI / 2) / S(0, Math.PI / 2)); }
export function tCrit(p, df) { let lo = 0, hi = 1e4; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (tail(m, df) > p) lo = m; else hi = m; } return (lo + hi) / 2; }

// Diferencia contra el azar. Ideas de fechas cercanas comparten el mismo pedazo de mercado, así que no son pruebas independientes:
// se agrupan en bloques tan largos como el plazo y cada bloque cuenta como UNA observación.
export function versusRandom(a, b, start, horizon) {
  const C = new Map(), I = new Map(), put = (m, k, x) => m.set(k, [...(m.get(k) || []), x]); for (const r of b) put(C, r.i.date, r.o.ret); for (const r of a) if (C.has(r.i.date)) put(I, r.i.date, r.o.ret); // solo contra el azar del MISMO día
  const B = new Map(); for (const [d, l] of I) put(B, Math.floor(days(start, d) / horizon), mean(l) - mean(C.get(d))); return { blocks: [...B.values()].map(mean), ideas: a.length, control: b.length };
}
export const VERDICTS = { sin_datos: 'Todavía no hay resultados', pronto: 'Aún es pronto para saber', no_se_sabe: 'No se puede distinguir de la suerte', aporta: 'Hay evidencia de que aporta', no_aporta: 'No aporta lo suficiente', resta: 'Resta: elegir al azar fue mejor' };
// Fecha hasta la que se permite mirar para concluir: la última revisión ya cumplida. Entre revisiones el veredicto no se mueve.
const stage = (lab, asOf, h) => { const P = protocol(lab), end = P.protocol.reviews.map(m => shift(P.date, Math.ceil((m + Math.ceil(h / 30.44)) * 30.44))), k = end.filter(d => d <= asOf).length; return { k, at: k ? end[k - 1] : null, next: k < end.length ? { date: end[k], left: Math.ceil(days(asOf, end[k]) / 30.44) } : null }; };
export function judge(lab, ix, asOf, { strategy, rs } = {}) {
  const P = protocol(lab), p = P.protocol, st = strategy || p.strategy, h = p.horizon, all = (rs || rows(lab, ix, asOf, h)).filter(r => r.i.strategy === st), get = g => all.filter(r => r.i.group === g && due(r, asOf, h)), a = get(p.group), b = get(p.against), c = census(all, asOf, h);
  // Solo se concluye en las fechas escritas al inicio. Mirar cada semana y detenerse cuando sale bien fabrica aciertos.
  const { k, at, next } = stage(lab, asOf, h), tests = 2 * p.reviews.length * Object.keys(P.strategies).length, alpha = p.alpha / tests, seen = l => l.filter(r => !at || shift(r.i.date, h) <= at), v = versusRandom(seen(a), seen(b), P.date, h), t = tTest(v.blocks), out = { strategy: st, n: a.length, control: b.length, diff: a.length && b.length ? mean(a.map(r => r.o.ret)) - mean(b.map(r => r.o.ret)) : null, blocks: v.blocks, alpha, tests, census: c, at, next, radar: summary(a), azar: summary(b) };
  if (!c.ok) return { ...out, verdict: 'no_se_sabe', why: 'Las ideas no cuadran: falta explicar qué pasó con algunas.' };
  if (!a.length || !b.length) return { ...out, verdict: 'sin_datos', why: 'Ninguna idea ha cumplido su plazo.' };
  if (!k) return { ...out, verdict: 'pronto', why: `Se acordó no concluir antes del ${next.date}. Faltan ${next.left} meses.` };
  if (t.n < 3) return { ...out, verdict: 'pronto', why: 'Hay menos de tres períodos independientes.' };
  const q = tCrit(alpha, t.n - 1), lo = t.mean - q * (t.se || 0), hi = t.mean + q * (t.se || 0), verdict = lo > 0 ? 'aporta' : hi < 0 ? 'resta' : hi < p.useful ? 'no_aporta' : 'no_se_sabe';
  return { ...out, t, lo, hi, verdict, why: { aporta: 'La ventaja contra el azar es mayor que lo que explicaría la suerte.', resta: 'Elegir al azar dio mejor resultado, más allá de la suerte.', no_aporta: `Aun en el mejor caso, la ventaja es menor a ${p.useful * 100} puntos.`, no_se_sabe: 'La diferencia cabe dentro de lo que produce la suerte.' }[verdict] };
}
// Cuántos períodos independientes harían falta para notar una ventaja, dada la variación observada (80% de las veces)
export function needed(edge, spread, alpha) { for (let n = 3; n <= 200; n++) if (edge / (spread / Math.sqrt(n)) >= tCrit(alpha, n - 1) + .84) return n; return null; }

// ---------- Prueba principal: ¿ordena bien? ----------
// Tres ideas por revisión son muy pocas para distinguir habilidad de suerte. El radar también califica a todas las demás, así que se mide
// si las mejor calificadas rindieron más que las peores. Se mide en dinero, no en lugares: comparar lugares premia a las acciones tranquilas
// aunque no ganen más (se comprobó con mundos sin ventaja; ver tools/lab-orden.mjs).
const place = l => { const s = l.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = []; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j][0] === s[i][0]) j++; for (let k = i; k < j; k++) out[s[k][1]] = (i + j - 1) / 2; i = j; } return out; };
// Cuánto más rindió la mitad de arriba que la de abajo, dando más peso a los extremos
export function spreadOf(scores, rets) { const x = place(scores), m = mean(x), up = x.reduce((t, v) => t + Math.max(0, v - m), 0); return up ? x.reduce((t, v, i) => t + (v - m) / up * rets[i], 0) : null; }
// Una acción tranquila cae menos cuando el mercado baja y sube menos cuando sube. Eso no es acertar: se resta. Lo detectó la revisión independiente:
// sin esto, un mercado a la baja hacía parecer hábil al radar 6 a 8 de cada 100 veces, aunque no supiera nada.
export const BETA = { sessions: 250, min: 60 };
export function betaOf(v, key, idx = v.recent(INDEX, BETA.sessions + 1)) { // solo con precios anteriores a la fecha
  const m = new Map(idx.map(x => [x.date, x.value])), s = v.recent(key, BETA.sessions + 1).filter(x => m.has(x.date)), a = [], b = []; for (let i = 1; i < s.length; i++) { a.push(s[i].value / s[i - 1].value - 1); b.push(m.get(s[i].date) / m.get(s[i - 1].date) - 1); }
  if (a.length < BETA.min) return null; const x = mean(a), y = mean(b); let c = 0, w = 0; for (let i = 0; i < a.length; i++) { c += (a[i] - x) * (b[i] - y); w += (b[i] - y) ** 2; } return w > 0 ? c / w : null;
}
// Lo que rindió el mercado de más que lo seguro, en dólares: el tipo de cambio afecta igual a todas y no se mezcla aquí
export function marketMove(ix, date, to) {
  const s = ix.series(INDEX); if (!s) return null; const i = s.d.findIndex(d => d > date); let j = i; if (i < 0) return null; while (j + 1 < s.d.length && s.d[j + 1] <= to) j++; if (days(s.d[j], to) > 10) return null;
  const div = (ix.st.events[INDEX]?.dividends || []).filter(x => x.ex > s.d[i] && x.ex <= s.d[j]).reduce((t, x) => t + x.amount, 0), T = ix.macro('tbill'), k = T.d.filter(d => d <= date).length, rate = k ? T.v[k - 1] / 100 : null; return { ret: (s.v[j] + div) / s.v[i] - 1 - (rate || 0) * days(s.d[i], s.d[j]) / 365, rate };
}
export function judgeOrder(lab, ix, asOf, { strategy } = {}) {
  const P = protocol(lab), p = P.protocol, h = p.order.horizon, st = strategy || p.strategy, list = [], { k, at, next } = stage(lab, asOf, h), until = at || asOf; let free = null, lost = 0, noBeta = 0, noRate = false, open = 0;
  // Solo fechas que no se enciman: así cada una es una prueba aparte
  for (const e of lab.log) {
    if (e.type !== 'revision' || e.ver !== P.ver || !e.ranks?.[st] || free && e.date < free || shift(e.date, h) > until) continue;
    const got = Object.entries(e.ranks[st]).map(([key, s]) => ({ key, s, o: trade(ix, { key, date: e.date, to: shift(e.date, h), amt: p.amount, asOf: until, costs: { ...P.costs, gain: 0 } }) })), l = got.filter(x => x.o.ret != null); lost += got.length - l.length; if (l.length < 15) continue; const mk = marketMove(ix, e.date, shift(e.date, h)); if (!mk) continue; free = shift(e.date, h);
    noRate ||= mk.rate == null; const v = view(ix, e.date), idx = v.recent(INDEX, BETA.sessions + 1); for (const x of l) { const b = betaOf(v, x.key, idx); if (b == null) noBeta++; const h0 = (b ?? 1) * mk.ret; x.r = x.o.ret - h0; x.hi = (x.o.best ?? x.o.ret) - h0; if (x.o.best != null) open++; }
    const r = spreadOf(l.map(x => x.s), l.map(x => x.r)); if (r == null) continue; const top = [...l].sort((a, b) => b.s - a.s).slice(0, Math.ceil(l.length / 5)); list.push({ date: e.date, n: l.length, spread: r, best: spreadOf(l.map(x => x.s), l.map(x => x.hi)), raw: spreadOf(l.map(x => x.s), l.map(x => x.o.ret)), top: mean(top.map(x => x.r)) - mean(l.map(x => x.r)) });
  }
  const alpha = p.alpha / 2 / p.reviews.length, t = tTest(list.map(x => x.spread)), out = { strategy: st, list, lost, open, noBeta, noRate, alpha, t, top: mean(list.map(x => x.top)), at, next };
  if (!list.length) return { ...out, verdict: 'sin_datos', why: 'Ninguna revisión ha cumplido tres meses.' };
  if (!k || t.n < 6) return { ...out, verdict: 'pronto', why: k ? 'Hay menos de seis períodos independientes.' : `Se acordó no concluir antes del ${next.date}. Faltan ${next.left} meses.` };
  const q = tCrit(alpha, t.n - 1), lo = t.mean - q * (t.se || 0), hi = t.mean + q * (t.se || 0), verdict = lo > 0 ? 'aporta' : hi < 0 ? 'resta' : hi < p.useful * h / 365 ? 'no_aporta' : 'no_se_sabe';
  // Empresas de las que no se sabe cuánto se recuperó: si suponer lo mejor cambia la conclusión, no hay conclusión
  if (open) { const u = tTest(list.map(x => x.best)), w = q * (u.se || 0), other = u.mean - w > 0 ? 'aporta' : u.mean + w < 0 ? 'resta' : u.mean + w < p.useful * h / 365 ? 'no_aporta' : 'no_se_sabe'; if (other !== verdict) return { ...out, lo, hi, verdict: 'no_se_sabe', why: `La respuesta depende de ${open} casos sin precio final. Hay que confirmarlos.` }; }
  return { ...out, lo, hi, verdict, why: { aporta: 'Las mejor calificadas rindieron más que las demás, por encima de lo que explicarían la suerte y el movimiento del mercado.', resta: 'Las mejor calificadas rindieron menos que las demás.', no_aporta: `Aun en el mejor caso, su orden daría menos de ${p.useful * 100} puntos al año.`, no_se_sabe: 'Su orden todavía no se distingue de uno hecho al azar.' }[verdict] };
}

// ---------- Qué se puede aprender ----------
// Observaciones con su muestra. Nunca acciones: cambiar una regla pasa por propose() y adopt() en el registro.
export function lessons(lab, ix, asOf, rs = rows(lab, ix, asOf)) {
  const P = protocol(lab), h = P.protocol.horizon, m = rs.filter(r => due(r, asOf, h) && r.i.kind !== 'tasa'), ctl = m.filter(r => r.i.group === 'control' && r.i.strategy === P.protocol.strategy), out = [];
  const by = new Map(); for (const r of m) if (r.i.strategy === P.protocol.strategy && r.i.group === 'descartada' && r.i.sampled === 'azar') { const k = r.i.why[0]?.rule; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [k, l] of by) out.push({ about: 'descarte', rule: k, n: l.length, enough: l.length >= 30, diff: ctl.length ? mean(l.map(r => r.o.ret)) - mean(ctl.map(r => r.o.ret)) : null, dead: l.filter(r => ['salio', 'sin_resolver'].includes(r.o.status)).length });
  const s = lab.log.filter(e => e.type === 'revision'); out.push({ about: 'fuente', n: s.length, stale: s.filter(e => e.stale).length, enough: s.length >= 10 });
  const q = s.filter(e => !e.stale), id = P.protocol.strategy; out.push({ about: 'silencio', n: q.length, nothing: q.filter(e => !e.found[id]?.hoy).length, enough: q.length >= 10 });
  const d = lab.log.filter(e => e.type === 'decision'); out.push({ about: 'proceso', n: d.length, late: d.filter(e => e.late).length, enough: d.length >= 10 });
  return out.sort((a, b) => b.n - a.n);
}
