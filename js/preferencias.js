// Qué prefieres, aprendido de tus propias respuestas y siempre explicado. Solo sirve para ordenar u ocultar propuestas.
// No puede cambiar límites de riesgo, estrategia ni reglas: este módulo no importa ni escribe nada de eso.
// Lo que tú dices manda sobre lo aprendido. Con poca evidencia no se concluye nada.
import * as C from './core.js';
import * as R from './rendimientos.js';
import { proposals } from './impacto.js';
const { r2, todayStr, addDays } = C, KEY = 'prefs'; // cfg 'prefs:<clave>' = { v } dicho por ti, o { olvida: hora }
export const MIN = 5, DAYS = 365;
export const LABELS = { minBenefit: 'Beneficio mínimo al mes', effort: 'Horas que aceptas dedicar', liquidity: 'Días que aceptas amarrar dinero', noticeRate: 'Frecuencia de avisos', kinds: 'Temas que te interesan', cats: 'Gastos que valoras' };
export const NOTICE = { normal: 'Normal', menos: 'Menos avisos', minimo: 'Solo lo importante' };
// El mínimo por mes ya existe en Mi dinero (minGain): es el mismo dato, no otro
const said = (s, k) => { const m = R.cfg(s, `${KEY}:${k}`), g = k === 'minBenefit' ? R.cfg(s, 'minGain') : null; return g != null ? { ...m, v: g } : m; }, pesos = n => '$' + Math.round(n).toLocaleString('es-MX');

// El corte que mejor separa lo que aceptas de lo que rechazas por esa razón. Si no se separan bien, no se concluye
function cut(yes, no, high) { // high: true si aceptas valores altos (beneficio); false si aceptas bajos (horas, días)
  if (yes.length < 2 || no.length < 2 || yes.length + no.length < MIN) return null; const vals = [...new Set([...yes, ...no])].sort((a, b) => a - b); let best = null;
  for (let i = 1; i < vals.length; i++) { const c = (vals[i - 1] + vals[i]) / 2, err = high ? yes.filter(v => v < c).length + no.filter(v => v > c).length : yes.filter(v => v > c).length + no.filter(v => v < c).length; if (!best || err < best.err) best = { err, lo: vals[i - 1], hi: vals[i] }; }
  return best && best.err <= (yes.length + no.length) * .2 ? { v: high ? best.lo : best.hi, err: best.err } : null; // del lado prudente: oculta de menos, no de más
}
export function learned(s, { asOf = todayStr() } = {}) {
  const from = addDays(asOf, -DAYS), out = {}, l = proposals(s).filter(p => p.answer && p.answer.date > from && p.answer.date <= asOf && p.answer.status !== 'aplazada'), ev = k => { const f = said(s, k)?.olvida || 0; return l.filter(p => p.answer.at > f); };
  const put = (k, value, n, why, source) => { const m = said(s, k); out[k] = m && 'v' in m ? { value: m.v, n, why: 'Lo elegiste tú.', source: 'dicho', learned: value } : { value, n, why, source }; }, none = (k, n, def = null) => put(k, def, n, `Todavía no hay suficientes respuestas (${n} de ${MIN}).`, 'sin evidencia');
  const yes = (k, f) => ev(k).filter(p => p.status === 'aceptada').map(f).filter(v => v != null), no = (k, code, f) => ev(k).filter(p => p.status === 'rechazada' && p.answer.code === code).map(f).filter(v => v != null);
  for (const [k, code, f, high, say] of [['minBenefit', 'poco', p => p.benefit.net, true, (c, y, n) => `Rechazaste por poco dinero ${n} propuestas de hasta ${pesos(c.v)} al año y aceptaste ${y} de más.`], ['effort', 'trabajo', p => p.effort?.once ?? null, false, (c, y, n) => `Rechazaste por trámite ${n} propuestas de ${c.v} horas o más y aceptaste ${y} de menos.`], ['liquidity', 'liquidez', p => p.days, false, (c, y, n) => `Rechazaste ${n} propuestas que amarraban tu dinero ${c.v} días o más y aceptaste ${y} de menos.`]]) {
    const y = yes(k, f), n = no(k, code, f), c = cut(y, n, high); if (c) put(k, k === 'minBenefit' ? r2(c.v / 12) : r2(c.v), y.length + n.length, say(c, y.length, n.length), 'aprendido'); else none(k, y.length + n.length);
  }
  { // Avisos que dejaste para después sin mirarlos ni responder
    const f = said(s, 'noticeRate')?.olvida ? C.ymd(new Date(said(s, 'noticeRate').olvida)) : '0', q = (R.cfg(s, 'moneySeen', []) || []).filter(x => x.date > f && x.date > addDays(asOf, -90) && x.date <= asOf).length, a = ev('noticeRate').filter(p => p.answer.date > addDays(asOf, -90)).length, n = q + a; if (n >= 8 && q / n >= .75) put('noticeRate', 'menos', n, `En tres meses ocultaste ${q} de ${n} avisos.`, 'aprendido'); else put('noticeRate', 'normal', n, n >= 8 ? 'Atiendes la mayoría de los avisos.' : `Todavía no hay suficientes avisos (${n} de 8).`, n >= 8 ? 'aprendido' : 'sin evidencia'); }
  { const g = {}; for (const p of ev('kinds')) if (p.kind && p.benefit.nature !== 'proteccion') { const o = g[p.kind] ||= { yes: 0, no: 0, n: 0 }; o.n++; if (p.status === 'aceptada') o.yes++; else if (p.answer.code === 'interes') o.no++; }
    const v = Object.fromEntries(Object.entries(g).filter(([, o]) => o.n >= 3).map(([k, o]) => [k, o.no >= 3 && o.no / o.n >= .75 ? 'poco' : o.yes / o.n >= .6 ? 'mucho' : 'normal'])), t = Object.entries(v).filter(([, x]) => x !== 'normal'), n = Object.values(g).reduce((a, o) => a + o.n, 0); if (t.length) put('kinds', v, n, t.map(([k, x]) => (x === 'poco' ? `Dijiste ${g[k].no} de ${g[k].n} veces que "${k}" no te interesa.` : `Aceptaste ${g[k].yes} de ${g[k].n} propuestas de "${k}".`)).join(' '), 'aprendido'); else none('kinds', n, {}); }
  // Qué gastos valoras no se adivina de cuánto gastas: solo cuenta lo que tú digas
  put('cats', [], 0, 'Elige qué gastos disfrutas para que Norte no te los cuestione.', 'sin evidencia');
  return out;
}
export function set(s, k, v) {
  if (!LABELS[k]) return 'Esa preferencia no existe.'; if (['minBenefit', 'effort', 'liquidity'].includes(k) && !(+v >= 0 && isFinite(+v))) return 'Escribe un número.'; if (k === 'noticeRate' && !NOTICE[v]) return 'Elige una opción.'; if (k === 'cats' && !Array.isArray(v)) return 'Elige de la lista.'; if (k === 'kinds' && (typeof v !== 'object' || !v)) return 'Elige de la lista.';
  if (k === 'minBenefit') R.setCfg(s, 'minGain', r2(+v)); else R.setCfg(s, `${KEY}:${k}`, { v }); return null;
}
// Borra lo que dijiste y lo aprendido hasta hoy: empieza de cero
export const forget = (s, k) => { if (!LABELS[k]) return; if (k === 'minBenefit' && R.cfg(s, 'minGain') != null) R.setCfg(s, 'minGain', null); R.setCfg(s, `${KEY}:${k}`, { olvida: C.now() }); };

// Ordena sin tocar cifras. Lo de protección y lo que evita una pérdida nunca se oculta ni baja
export function tune(list, prefs) {
  const keep = o => (o.benefit?.nature ?? o.nature) === 'proteccion' || o.urgent || o.urgente, why = o => {
    if (keep(o)) return null; const b = o.benefit?.net, h = o.effort?.once, { minBenefit: m, effort: e, liquidity: q, kinds: k } = prefs;
    if (m?.value != null && b != null && b < m.value * 12) return `Deja menos de ${pesos(m.value)} al mes.`; if (q?.value != null && o.days != null && o.days > 0 && (q.source === 'dicho' ? o.days > q.value : o.days >= q.value)) return `Amarra tu dinero ${o.days} días.`; if (e?.value != null && h != null && (e.source === 'dicho' ? h > e.value : h >= e.value)) return `Pide ${h} horas.`; if (o.kind && k?.value?.[o.kind] === 'poco') return 'Es un tema que no te interesa.'; return null; };
  const rows = list.map((o, i) => ({ o, i, hidden: why(o) })), up = o => (o.kind && prefs.kinds?.value?.[o.kind] === 'mucho' && !keep(o) ? 1 : 0);
  // Solo desempata: el orden del motor manda, y un tema que te gusta sube como mucho un lugar
  const show = rows.filter(r => !r.hidden); for (let i = 1; i < show.length; i++) if (up(show[i].o) && !up(show[i - 1].o) && !keep(show[i - 1].o) && !show[i - 1].moved) { [show[i - 1], show[i]] = [show[i], show[i - 1]]; show[i - 1].moved = show[i].moved = true; }
  return { show: show.map(r => r.o), hidden: rows.filter(r => r.hidden).map(r => ({ item: r.o, why: r.hidden })) };
}
