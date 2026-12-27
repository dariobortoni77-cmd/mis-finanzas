// Registro del laboratorio: solo crece. Guarda TODO lo que el radar vio, también lo que descartó y una muestra al azar, con lo que se sabía ese día.
// Misma idea y mismas huellas que el diario de decisiones, pero en su propio lugar: aquí nunca entra tu dinero real.
import { hashOf, intact, canon, sha256 } from '../diario.js';
import { days } from '../mercado/instrumentos.js';
import { COSTOS, STRATEGIES, valuesOf, versionOf } from './reglas.js';
export const DECISIONS = { aceptada: 'Aceptada', rechazada: 'Rechazada', vigilar: 'En observación' };
export const DECIDE = 30; // días para decidir; después cuenta como ignorada. Decidir tarde sería decidir viendo el resultado.
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function append(lab, date, x) {
  if (!ISO.test(date || '')) return { errs: ['Falta la fecha.'] };
  const last = lab.log.at(-1); if (last && date < last.date) return { errs: ['No se puede agregar algo con fecha anterior a lo ya registrado.'] };
  const e = JSON.parse(JSON.stringify({ seq: lab.log.length + 1, prev: last?.hash || null, date, ...x })); e.id = sha256(`${e.seq}|${e.prev}|${canon(x)}`).slice(0, 16); e.hash = hashOf(e); lab.log.push(e);
  return { errs: [], entry: e };
}
// El protocolo se escribe ANTES de ver resultados: qué se mide, contra qué, a qué plazo y cuándo se permite concluir
export const PROTOCOL = { group: 'hoy', strategy: 'compuesta', horizon: 365, bench: 'sp', against: 'control', reviews: [36, 60], alpha: .05, useful: .02, order: { horizon: 91 }, amount: 10000, capital: 100000, slots: 10 };
export function create(date, { protocol = {}, over = {}, strategies = STRATEGIES, costs = COSTOS } = {}) {
  const lab = { log: [] }, p = { ...PROTOCOL, ...protocol }; append(lab, date, { type: 'protocolo', protocol: p, rules: valuesOf(over), ver: versionOf(valuesOf(over), strategies), strategies: Object.fromEntries(Object.entries(strategies).map(([k, s]) => [k, { label: s.label, w: s.w, shown: s.shown }])), costs }); return lab;
}
export const protocol = lab => lab.log.find(e => e.type === 'protocolo');
export const sheetOf = (lab, i) => i.sheet || i.sheetOf && lab.log.find(e => e.id === i.sheetOf)?.sheet || null;
export const ideas = lab => lab.log.filter(e => e.type === 'idea');

const brief = f => f && { pro: f.pro.slice(0, 6), con: f.con.slice(0, 6), missing: f.missing, uncertainty: f.uncertainty, moat: f.moat, oneSided: f.oneSided, src: f.src };
export function saveScan(lab, sc) {
  const head = append(lab, sc.date, { type: 'revision', ver: sc.ver, total: sc.total, eligible: sc.eligible, reasons: sc.reasons, stale: sc.stale, cetes: sc.cetes, ranks: sc.ranks, found: Object.fromEntries(Object.entries(sc.strategies).map(([k, r]) => [k, { hoy: r.hoy.length, vigilar: r.vigilar.length, repeated: r.repeated.length }])) }); if (head.errs.length) return head;
  const out = [], first = new Map(); for (const r of Object.values(sc.strategies)) for (const g of ['hoy', 'vigilar', 'descartada', 'control']) for (const { sheet, ...i } of r[g]) { // la misma ficha se guarda una sola vez por revisión
    const known = first.get(i.key), e = append(lab, sc.date, { type: 'idea', scan: head.entry.id, ver: sc.ver, ...i, ...(sheet && known ? { sheetOf: known } : { sheet: brief(sheet) }) }).entry; if (sheet && !known) first.set(i.key, e.id); out.push(e);
  }
  return { errs: [], entry: head.entry, ideas: out };
}
// Avisos de la vigilancia: solo los días en que hubo algo
export const logWatch = (lab, date, w) => append(lab, date, { type: 'aviso', since: w.since, checked: w.checked, incomplete: w.incomplete, events: w.events.map(({ id, key, kind, t, at, deep }) => ({ id, key, kind, t, at, deep })) });
// Una idea tuya o de tus finanzas. kind 'tasa' mide pesos por intereses, no precio.
export function addIdea(lab, date, x) {
  const e = []; if (!x.name) e.push('Escribe qué oportunidad es.'); if (x.kind === 'tasa' ? !(x.amt > 0) || x.toRate == null || x.fromRate == null || !(x.days > 0) : !x.key) e.push(x.kind === 'tasa' ? 'Faltan el monto, las dos tasas o el plazo.' : 'Falta la clave de la inversión.');
  return e.length ? { errs: e } : append(lab, date, { type: 'idea', group: 'propia', strategy: x.kind === 'tasa' ? 'dinero' : 'propia', why: [], ...x, date });
}
// seen: lo que se veía al decidir (precio y fecha). Se congela aunque sea distinto de lo que se sabía al detectarla.
export function decide(lab, id, status, { reason = '', date, seen = null } = {}) {
  const i = ideas(lab).find(e => e.id === id), errs = []; if (!i) return { errs: ['Esa idea no existe.'] };
  if (!DECISIONS[status]) errs.push('Elige qué decides.'); if (['control', 'descartada'].includes(i.group)) errs.push('Esta idea está solo para comparar: no se decide sobre ella.');
  if (['aceptada', 'rechazada'].includes(status) && !reason.trim()) errs.push('Escribe por qué: es lo que después permite aprender algo.');
  return errs.length ? { errs } : append(lab, date, { type: 'decision', of: id, status, reason: reason.trim() || null, seen, late: days(i.date, date) > DECIDE });
}
export function indexDecisions(lab) { const m = new Map(); for (const e of lab.log) if (e.type === 'decision' && !e.late) m.set(e.of, e); return m; }
export function statusOf(lab, i, asOf, dec = indexDecisions(lab)) { const d = dec.get(i.id); return d ? d.status : ['control', 'descartada'].includes(i.group) ? 'comparacion' : days(i.date, asOf) > DECIDE ? 'ignorada' : 'pendiente'; }
// Lo que el radar necesita recordar para no repetirse
export function past(lab, asOf) { const dec = indexDecisions(lab); return ideas(lab).filter(i => i.key).map(i => ({ key: i.key, strategy: i.strategy, group: i.group, date: i.date, price: i.price, decision: statusOf(lab, i, asOf, dec) })); }

export function verify(lab) {
  const bad = []; lab.log.forEach((e, n) => { const p = lab.log[n - 1]; if (!intact(e) || e.seq !== n + 1 || e.prev !== (p?.hash || null) || p && e.date < p.date) bad.push(e.id); });
  return { ok: !bad.length, count: lab.log.length, bad, last: lab.log.at(-1)?.hash || null }; // guarda "last" en otro lado para notar también un final recortado
}

// ---------- Cambiar una regla ----------
// Usarlo de verdad exige datos reales, que la prueba principal lo demuestre y tu autorización
export function activate(lab, date, { authorized = false, verdict = null, data = 'ficticio' } = {}) { const errs = []; if (data !== 'real') errs.push('Solo se ha probado con datos inventados.'); if (verdict !== 'aporta') errs.push('La prueba no ha demostrado que aporte.'); if (authorized !== true) errs.push('Falta tu autorización.'); return errs.length ? { errs } : append(lab, date, { type: 'activacion' }); }
// Una propuesta corre en paralelo, sin mostrarse. Adoptarla exige el tiempo del protocolo y tu autorización escrita. Nada se cambia solo.
export function propose(lab, date, { change, hypothesis, seenData = true }) {
  const errs = []; if (!change || !Object.keys(change).length || Object.keys(change).some(k => !(k in protocol(lab).rules))) errs.push('Di qué regla cambiaría y a cuánto.'); if (!(hypothesis || '').trim()) errs.push('Escribe por qué mejoraría, antes de probarlo.');
  return errs.length ? { errs } : append(lab, date, { type: 'propuesta', change, hypothesis: hypothesis.trim(), seenData, tries: lab.log.filter(e => e.type === 'propuesta').length + 1 });
}
export function adopt(lab, date, id, { authorized = false, verdict = null } = {}) {
  const p = lab.log.find(e => e.id === id && e.type === 'propuesta'), errs = []; if (!p) return { errs: ['Esa propuesta no existe.'] };
  if (days(p.date, date) < protocol(lab).protocol.reviews[0] * 30) errs.push(`Falta tiempo: una regla nueva se prueba ${protocol(lab).protocol.reviews[0]} meses antes de adoptarse.`);
  if (verdict !== 'aporta') errs.push('La prueba no ha demostrado que sea mejor.'); if (authorized !== true) errs.push('Falta tu autorización.');
  return errs.length ? { errs } : append(lab, date, { type: 'cambio', of: id, change: p.change });
}
export const rulesNow = lab => lab.log.filter(e => e.type === 'cambio').reduce((r, e) => ({ ...r, ...e.change }), protocol(lab).rules);
