// ¿Cuánto valor aporta Norte? Registra propuesta, respuesta y resultado en el diario (solo se agrega, con huella).
// Reglas: cuenta únicamente lo aceptado y aplicado, contra no hacer nada, dentro de un año y descontando lo que habrías
// hecho igual. Dos resultados que usan el mismo dinero o el mismo ahorro nunca se suman. Lo estimado, lo incierto y lo
// que no hiciste se muestran aparte. La fórmula del beneficio la pone el motor (measure): aquí no se calcula finanzas.
import * as C from './core.js';
import * as R from './rendimientos.js';
import { append, intact } from './diario.js';
const { r2, todayStr, addDays, diffDays } = C, num = v => (v == null || v === '' || !isFinite(+v) ? null : +v), sum = (l, f) => r2(l.reduce((a, x) => a + f(x), 0)), YMD = /^\d{4}-\d\d-\d\d$/;

export const ANSWERS = { aceptada: 'Aceptada', rechazada: 'Rechazada', aplazada: 'Para después' };
export const NATURES = { gasto_evitado: 'Gastos evitados', rendimiento_extra: 'Rendimiento adicional', ingreso_extra: 'Ingreso adicional', ahorro_extra: 'Ahorro adicional', ganancia_incierta: 'Inversiones con riesgo', proteccion: 'Protección' };
// Solo esto es dinero que no tendrías sin el cambio. Ahorrar más es tu mismo dinero en otro lugar, un ingreso extra
// cuesta tu trabajo y una inversión con riesgo pudo salir al revés: se muestran, pero no se presumen como ganancia de Norte
export const COUNTS = ['gasto_evitado', 'rendimiento_extra'];
export const CREDIT = { norte: ['Lo hice por Norte', 1], parte: ['Ya lo estaba pensando', .5], igual: ['Lo habría hecho igual', 0] };
// Razones de un toque: dicen de qué se puede aprender y de qué no
export const REASONS = { conviene: 'Me conviene', poco: 'Es poco dinero', trabajo: 'Es mucho trámite', liquidez: 'No quiero amarrar mi dinero', riesgo: 'No me da confianza', interes: 'No me interesa este tema', despues: 'Ahora no' };
export const WINDOW = 365; // después de un año el beneficio ya es tu costumbre: hay que proponerlo de nuevo

const all = (s, type) => (s.wealth?.journal || []).filter(e => e.type === type && intact(e)).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
export const proposals = s => { const ans = group(all(s, 'respuesta')), app = group(all(s, 'aplicada')), res = group(all(s, 'resultado')); return all(s, 'propuesta').map(p => { const l = ans[p.id] || [], a = l.at(-1) || null, x = (app[p.id] || []).at(-1) || null, r = res[p.id] || [], old = new Set(r.map(q => q.fix).filter(Boolean)); return { ...p, answer: a, answers: l, applied: x && !x.off && a?.status === 'aceptada' ? x : null, results: r.filter(q => !old.has(q.id)), status: a?.status || 'pendiente' }; }); };
const group = l => { const o = {}; for (const e of l) (o[e.of] ||= []).push(e); return o; };
const get = (s, id) => proposals(s).find(p => p.id === id);

// o: la oportunidad tal como la entrega el motor. Se congela con lo que se sabía ese día
export function propose(s, dev, o, { asOf = todayStr() } = {}) {
  const e = [], nat = o?.benefit?.nature ?? o?.nature; if (!o?.id || !o.title) e.push('A la propuesta le falta su nombre.'); if (!NATURES[nat]) e.push('No se sabe de qué tipo es el beneficio.'); if (!o?.now) e.push('Falta qué pasa si no haces nada.'); if (e.length) return { errs: e };
  const same = proposals(s).filter(p => p.key === o.id).at(-1), b = o.benefit || {}, net = num(b.antesDeTiempo ?? b.net); // tu tiempo se muestra, pero no es dinero que salga
  // La misma propuesta sin contestar, o ya aceptada y vigente, no se registra dos veces
  if (same && ((same.status === 'pendiente' && same.benefit.net === net) || (same.applied && addDays(same.applied.date, WINDOW) >= asOf))) return { errs: [], entry: same, again: true };
  return { errs: [], entry: append(s, dev, { type: 'propuesta', date: asOf, key: o.id, title: String(o.title).slice(0, 160), kind: o.kind || null, group: o.group || null, uses: (o.uses || []).map(u => ({ pool: u.pool, amt: num(u.amt) })), days: num(o.days), now: o.now, benefit: { gross: num(b.gross), tax: num(b.tax), cost: num(b.cost), net, certainty: b.certainty || 'estimado', nature: nat }, nature: nat, hecho: o.hecho || null, alternatives: (o.alternatives || []).slice(0, 4), risk: o.risk || null, effort: o.effort || null, needs: o.needs || [], trust: o.trust || null }) };
}
export function answer(s, dev, id, { status, reason = '', code = null, later = null, asOf = todayStr() }) {
  const p = get(s, id); if (!p) return { errs: ['Esa propuesta no existe.'] }; if (!ANSWERS[status]) return { errs: ['Elige qué decidiste.'] };
  if (p.applied && status !== 'aceptada') return { errs: ['Ya la aplicaste. Si te arrepentiste, márcala como deshecha.'] }; if (code && !REASONS[code]) return { errs: ['Esa razón no existe.'] }; if (!reason.trim() && !code) return { errs: ['Escribe o elige una razón.'] };
  return { errs: [], entry: append(s, dev, { type: 'respuesta', of: id, date: asOf, status, reason: (reason.trim() || REASONS[code]).slice(0, 300), code, later }) };
}
export function applied(s, dev, id, { date = todayStr(), credit = null, asOf = todayStr() } = {}) {
  const p = get(s, id); if (p?.status !== 'aceptada') return { errs: ['Primero acepta la propuesta.'] }; if (p.applied) return { errs: ['Ya estaba aplicada.'] };
  if (!YMD.test(date) || date > asOf || date < p.date) return { errs: ['La fecha debe estar entre la propuesta y hoy.'] }; if (!CREDIT[credit]) return { errs: ['Dime si lo habrías hecho sin Norte.'] };
  return { errs: [], entry: append(s, dev, { type: 'aplicada', of: id, date, credit }) };
}
// Dejaste de hacerlo: lo medido hasta hoy se conserva
export function undone(s, dev, id, reason = '') { const p = get(s, id); return p?.applied ? { errs: [], entry: append(s, dev, { type: 'aplicada', of: id, date: p.applied.date, credit: p.applied.credit, off: todayStr(), reason }) } : { errs: ['No estaba aplicada.'] }; }
// x: { from, to, net, cost, tax, how: 'comprobado'|'estimado', why }. net ya es contra no hacer nada y puede ser negativo. fix: corrige otro resultado
export function result(s, dev, id, x, { asOf = todayStr() } = {}) {
  const p = get(s, id), net = num(x.net), was = p && last(s, id), e = []; if (!was) return { errs: ['Primero dime cuándo la aplicaste.'] };
  if (!YMD.test(x.from || '') || !YMD.test(x.to || '') || x.from > x.to || x.to > asOf) e.push('Revisa las fechas del resultado.'); else if (x.from < was.date) e.push('El resultado no puede empezar antes de aplicarla.'); else if (x.to > addDays(was.date, WINDOW)) e.push('Solo se mide el primer año.'); else if (was.off && x.to > was.off) e.push('Ya habías dejado de hacerlo.');
  if (net == null) e.push('Todavía no se puede medir.'); if (!['comprobado', 'estimado'].includes(x.how)) e.push('Di si está comprobado o es una estimación.');
  if (!e.length && p.results.some(r => r.id !== x.fix && r.from <= x.to && x.from <= r.to)) e.push('Ya hay un resultado para esas fechas.'); if (e.length) return { errs: e };
  // Sin ver el dinero en tus registros no es comprobado; lo incierto tampoco lo es, porque no se sabe cuánto fue suerte
  const how = p.benefit.nature === 'ganancia_incierta' || !(x.why || '').trim() ? 'estimado' : x.how;
  return { errs: [], entry: append(s, dev, { type: 'resultado', of: id, date: asOf, from: x.from, to: x.to, net: r2(net), cost: num(x.cost) || 0, tax: num(x.tax), how, why: (x.why || '').trim() || null, fix: x.fix || null }) };
}
const last = (s, id) => all(s, 'aplicada').filter(e => e.of === id).at(-1);
export const dejada = (s, id) => !!last(s, id)?.off; // la aplicaste y después dejaste de hacerlo

// ---------- Resumen ----------
export function value(s, { asOf = todayStr(), from = null } = {}) {
  const ps = proposals(s), lines = [], out = [], cross = (a, b) => a.from <= b.to && b.from <= a.to;
  for (const p of ps) { const a = last(s, p.id); if (!a) continue; for (const r of p.results) if (r.to <= asOf && (!from || r.from >= from)) lines.push({ p, r, id: r.id, from: r.from, to: r.to, share: CREDIT[a.credit]?.[1] ?? 0, credit: a.credit, at: a.date }); }
  lines.sort((a, b) => a.at.localeCompare(b.at) || a.from.localeCompare(b.from) || a.p.at - b.p.at || a.r.at - b.r.at || a.id.localeCompare(b.id)); const keep = [], drop = (l, why) => out.push({ ...l, why });
  for (const l of lines) {
    // El mismo ahorro, o dos caminos que se excluyen: queda el de menor beneficio, para no exagerar
    const clash = keep.find(k => cross(k, l) && (k.p.key === l.p.key || (l.p.group && k.p.group === l.p.group)));
    if (clash) { if (l.r.net < clash.r.net) { keep.splice(keep.indexOf(clash), 1); drop(clash, 'Es el mismo beneficio que otra propuesta.'); } else { drop(l, 'Es el mismo beneficio que otra propuesta.'); continue; } }
    // El mismo dinero en dos lugares a la vez
    const twice = l.r.net > 0 && (l.p.uses || []).find(u => u.amt > 0 && u.pool && over(s, u.pool, l, [...keep.filter(k => cross(k, l) && k.p.id !== l.p.id), l]));
    if (twice) { drop(l, 'Usa el mismo dinero que otra propuesta.'); continue; } keep.push(l);
  }
  const val = l => r2(l.r.net * (l.r.net > 0 ? l.share : 1)); // de lo que salió mal, Norte carga con todo
  const by = Object.fromEntries(Object.keys(NATURES).map(k => { const q = keep.filter(l => l.p.benefit.nature === k); return [k, { comprobado: sum(q.filter(l => l.r.how === 'comprobado'), val), estimado: sum(q.filter(l => l.r.how === 'estimado'), val), n: q.length }]; }));
  const own = keep.filter(l => l.share < 1 && l.r.net > 0), cost = costs(s, { asOf, from }), good = sum(COUNTS, k => by[k].comprobado), est = sum(COUNTS, k => by[k].estimado), pend = ps.filter(p => p.applied && !p.results.length);
  return { by, proven: good, estimated: est, cost, net: r2(good - cost.money), lines: keep.map(l => ({ ...l, counted: val(l) })), excluded: out, ownMerit: sum(own, l => l.r.net * (1 - l.share)), losses: keep.filter(l => l.r.net < 0).map(l => ({ title: l.p.title, net: l.r.net, how: l.r.how })),
    // Lo que no hiciste no es una pérdida ni una ganancia: se cuenta cuántas fueron, no cuánto
    missed: ps.filter(p => ['rechazada', 'aplazada'].includes(p.status)).map(p => ({ title: p.title, status: p.status, reason: p.answer.reason, expected: p.benefit.net })), unmeasured: pend.length, counts: Object.fromEntries(['pendiente', ...Object.keys(ANSWERS)].map(k => [k, ps.filter(p => p.status === k).length])), accuracy: accuracy(ps, asOf), verdict: verdict(good, est, cost, keep.length, pend.length) };
}
// ¿Lo que comprometen juntas rebasa lo que había en esa cuenta (o llegó ese mes)?
function over(s, pool, l, group) {
  const need = sum(group, k => sum((k.p.uses || []).filter(u => u.pool === pool), u => u.amt || 0)); if (group.length < 2 || !group.slice(0, -1).some(k => (k.p.uses || []).some(u => u.pool === pool))) return false;
  const [k, id] = [pool.slice(0, pool.indexOf(':')), pool.slice(pool.indexOf(':') + 1)], first = group.map(g => g.p.date).sort()[0]; if (k === 'flujo') return need > (/^\d{4}-\d\d$/.test(id) ? C.monthStats(s, id).income : 0) + .01; return need > Math.max(0, C.balances(s, first)[id] || 0) + .01;
}
// Lo esperado contra lo medido, en el mismo número de días. Con menos de cinco no se saca una conclusión
function accuracy(ps) { const l = ps.filter(p => p.results.length && p.benefit.net > 0).map(p => { const d = p.results.reduce((a, r) => a + diffDays(r.from, r.to) + 1, 0); return { exp: p.benefit.net * d / 365, got: sum(p.results, r => r.net) }; }), exp = sum(l, x => x.exp), got = sum(l, x => x.got); return { n: l.length, expected: exp, got, ratio: l.length >= 5 && exp > 0 ? r2(got / exp) : null }; }

// Costo de mantener Norte: dinero cada mes y, aparte, tu tiempo. cfg 'costoNorte' = [{ name, monthly, minutes, from, to }]
export const setCosts = (s, l) => { const bad = l.some(c => !c.name || !((num(c.monthly) ?? 0) >= 0) || !((num(c.minutes) ?? 0) >= 0) || !YMD.test(c.from || '') || (c.to && c.to < c.from)); if (bad) return 'Revisa el costo: nombre, monto y desde cuándo.'; R.setCfg(s, 'costoNorte', l); return null; };
export function costs(s, { asOf = todayStr(), from = null } = {}) {
  const l = R.cfg(s, 'costoNorte'); let money = 0, minutes = 0; for (const c of l || []) { const a = from && from > c.from ? from : c.from, b = c.to && c.to < asOf ? c.to : asOf, d = Math.max(0, diffDays(a, b) + 1); money += (num(c.monthly) || 0) * 12 / 365 * d; minutes += (num(c.minutes) || 0) * 12 / 365 * d; }
  const h = num(R.cfg(s, 'horaValor')?.v ?? R.cfg(s, 'horaValor')); return { known: l != null, money: r2(money), hours: r2(minutes / 60), time: h > 0 ? r2(minutes / 60 * h) : null };
}
const pesos = n => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('es-MX');
function verdict(good, est, cost, n, pend) {
  if (!n) return pend ? `Aplicaste ${pend} ${pend === 1 ? 'propuesta' : 'propuestas'} y todavía no hay un resultado medido.` : 'Todavía no hay resultados: Norte no ha demostrado su valor.';
  const c = cost.known ? cost.money : 0, x = good - c, tail = est ? ` Hay ${pesos(est)} más que son estimación.` : ''; if (!cost.known) return `Comprobado: ${pesos(good)}. Falta registrar cuánto te cuesta Norte.${tail}`;
  return x > 0 ? `Comprobado: ${pesos(good)}, menos ${pesos(c)} de costo. Norte te ha dejado ${pesos(x)}.${tail}` : `Comprobado: ${pesos(good)}, contra ${pesos(c)} de costo. Norte todavía no se paga solo.${tail}`;
}
