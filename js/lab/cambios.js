// Cambiar una regla o usar el radar de verdad. El veredicto lo calcula este archivo; nadie puede traerlo escrito.
import { create, propose, protocol, verify, official, record } from './registro.js';
import { STRATEGIES } from './reglas.js';
import { judgeOrder, tTest, tCrit } from './evaluacion.js';
export { propose };
// Cada propuesta se prueba en su propio laboratorio, desde hoy. Entre más propuestas haya, más exigente es cada una: probar muchas y quedarse con la mejor también engaña.
export const alphaFor = tries => protocol({ log: create('2000-01-01').log }).protocol.alpha / (tries + 1);
export function trial(lab, id, date, o = {}) { const p = lab.log.find(e => e.id === id && e.type === 'propuesta'); return p ? create(date, { strategies: STRATEGIES, ...o, over: { ...protocol(lab).rules, ...p.change }, protocol: { ...protocol(lab).protocol, alpha: alphaFor(p.tries) }, of: id }) : null; }
export function adopt(lab, date, id, { authorized = false, trial: t = null, ix = null } = {}) {
  const p = lab.log.find(e => e.id === id && e.type === 'propuesta'); if (!p) return { errs: ['Esa propuesta no existe.'] }; if (!t || !ix || protocol(t)?.of !== id) return { errs: ['Falta la prueba de esa propuesta.'] }; const errs = [], P = protocol(t);
  if (!verify(t).ok || !verify(lab).ok) errs.push('El registro fue alterado.'); if (!official(t) || !official(lab)) errs.push('La prueba usa fechas pasadas: solo cuenta lo registrado el mismo día.'); if (P.date < p.date || P.protocol.alpha > alphaFor(p.tries) + 1e-12 || Object.entries(p.change).some(([k, v]) => P.rules[k] !== v)) errs.push('La prueba no corresponde a la propuesta.');
  const a = judgeOrder(t, ix, date), b = judgeOrder(lab, ix, date), m = new Map(b.list.map(x => [x.date, x.spread])), d = a.list.filter(x => m.has(x.date)).map(x => x.spread - m.get(x.date)), s = tTest(d);
  if (a.verdict !== 'aporta') errs.push('La prueba no ha demostrado que esas reglas aporten.'); if (!(d.length >= 6 && s.mean - tCrit(P.protocol.alpha, d.length - 1) * (s.se || 0) > 0)) errs.push('No ha demostrado ser mejor que las reglas de hoy en las mismas fechas.'); if (authorized !== true) errs.push('Falta tu autorización.');
  return errs.length ? { errs } : record(lab, date, { type: 'cambio', of: id, change: p.change, next: protocol(t).hash }); // desde aquí manda el laboratorio de la prueba, que conserva su propia historia
}
export function readiness(lab, ix, date, { data = 'ficticio' } = {}) { const m = []; if (data !== 'real') m.push('Trabaja con datos inventados.'); if (!verify(lab).ok) m.push('El registro fue alterado.'); if (!official(lab)) m.push('Su historia se reconstruyó: solo cuenta lo registrado el mismo día.'); if (!ix || judgeOrder(lab, ix, date).verdict !== 'aporta') m.push('No ha demostrado que su orden sea mejor que el azar.'); return m; }
export function activate(lab, ix, date, { authorized = false, data = 'ficticio' } = {}) { const errs = readiness(lab, ix, date, { data }); if (authorized !== true) errs.push('Falta tu autorización.'); return errs.length ? { errs } : record(lab, date, { type: 'activacion' }); }
export function mode(lab, ix, date, o = {}) { const miss = readiness(lab, ix, date, o); if (!lab.log.some(e => e.type === 'activacion')) miss.push('No lo has autorizado.'); return { live: !miss.length, label: miss.length ? 'Experimental' : 'Activo', miss }; }
