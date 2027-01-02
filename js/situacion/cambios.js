// Cada cambio se aplica completo o no se aplica, queda explicado en el diario (con su cadena de huellas) y se puede deshacer aunque cierres la app.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { append, intact, copiaDe } from '../diario.js';
import { alinea, claveSust } from './cortes.js';
import { conoce } from './repetidos.js';
const LISTAS = { tx: s => s.tx, accounts: s => s.accounts, recurring: s => s.recurring, goals: s => s.goals, review: s => s.review || [], plans: s => s.wealth?.plans || [] }, MAPAS = { prices: s => s.prices, fx: s => s.fx, assets: s => s.assets, cfg: s => s.wealth?.cfg || {}, learn: s => s.learn || {}, budgets: s => s.budgets || {} };
const NO = new Set(['upd', 'hist', 'horas', 'rec', 'fu', 'ts']), canon = v => (v === undefined ? 'nada' : JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(i => [i, x[i]])) : x))), igual = (a, b) => a === b || canon(a) === canon(b), copia = v => (v === undefined ? null : structuredClone(v));
const dato = (l, x) => (l === 'cfg' && x ? { v: x.v, date: x.date ?? null } : x); // un ajuste guardado trae además su hora
// Qué cambió, dato por dato
function difiere(a, b) {
  const out = [];
  for (const [l, f] of Object.entries(LISTAS)) {
    const era = new Map(f(a).map(x => [x.id, x]));
    for (const y of f(b)) {
      const x = era.get(y.id); if (!x) { out.push({ l, id: y.id, op: 'alta' }); continue; } if (x === y) continue;
      const k = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => !NO.has(k) && !(k === 'del' ? !!x.del === !!y.del : igual(x[k], y[k]))); if (!k.length) continue;
      out.push({ l, id: y.id, op: x.del && !y.del ? 'recupera' : !x.del && y.del ? 'baja' : 'edita', antes: Object.fromEntries(k.map(i => [i, copia(x[i])])), despues: Object.fromEntries(k.map(i => [i, copia(y[i])])) });
    }
  }
  for (const [l, f] of Object.entries(MAPAS)) for (const k of new Set([...Object.keys(f(b)), ...(l === 'budgets' ? Object.keys(f(a)) : [])])) if (!igual(dato(l, f(a)[k]), dato(l, f(b)[k]))) out.push({ l, id: k, op: 'mapa', antes: copia(dato(l, f(a)[k])), despues: copia(dato(l, f(b)[k])) });
  return out;
}
const pasa = (s, q) => { for (const k of Object.keys(s)) if (!(k in q)) delete s[k]; Object.assign(s, q); };
// fn trabaja sobre una copia: si algo falla, tu información queda intacta
export function opera(s, dev, { accion, porque, datos = null, siempre = false }, fn) {
  const q = copiaDe(s), r = fn(q) || {}; if (r.errs?.length) return { ...r, errs: r.errs, id: null, cambios: [] };
  { const habia = new Set(s.tx.map(t => t.id)); for (const t of q.tx) if (!habia.has(t.id) && !t.del && !t.sab && t.kind !== 'ajuste' && t.kind !== 'posicion') t.sab = conoce(q, t); } // qué parecidos ya se conocían aquí
  const cambios = difiere(s, q), al = alinea(q); if (!cambios.length && !al.cambios.length && !siempre) return { ...r, errs: [], id: null, cambios: [], alineados: al };
  const e = append(q, dev, { type: 'situacion', accion, porque, datos: typeof datos === 'function' ? datos(q, r) : datos, cambios, alineados: al.cambios }); pasa(s, q);
  return { ...r, errs: [], id: e.id, cambios, alineados: al, deshacer: () => deshace(s, dev, e.id) };
}
export const historial = (s, accion = null) => (s.wealth?.journal || []).filter(e => e.type === 'situacion' && (!accion || e.accion === accion) && intact(e)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
// Un solo registro, sin comprobar todo el diario
export const registro = (s, id) => (s.wealth?.journal || []).find(e => e.id === id && e.type === 'situacion' && intact(e));
export const deshecho = (s, id) => historial(s, 'deshacer').some(e => e.of === id);
// Deshace una acción completa. Si algo de lo que tocó cambió después, no lo pisa: lo dice
export function deshace(s, dev, id) {
  const e = registro(s, id); if (!e || e.accion === 'deshacer') return { errs: ['Ese cambio no existe.'] }; if (deshecho(s, id)) return { errs: ['Ese cambio ya se deshizo.'] };
  const q = copiaDe(s), errs = [], antes = C.huecos(q).length;
  for (const c of [...e.cambios].reverse()) {
    if (c.op === 'mapa') { const m = MAPAS[c.l](q); if (!igual(dato(c.l, m[c.id]) ?? null, c.despues ?? null)) continue; /* un precio o tipo de cambio más nuevo se queda */ if (c.l === 'cfg') R.setCfg(q, c.id, structuredClone(c.antes?.v ?? null), c.antes?.date ?? undefined); else if (c.antes == null) delete m[c.id]; else m[c.id] = structuredClone(c.antes); continue; }
    const x = LISTAS[c.l](q).find(y => y.id === c.id); if (!x) { errs.push('Parte de ese cambio ya no está: quizá restauraste una copia.'); continue; }
    if (c.op === 'alta') {
      if (c.l === 'tx' && x.prov != null && (C.liveTx(q).some(t => t[claveSust(x.acc)] === x.id) || Object.entries(x).some(([k, v]) => k.startsWith('corr:') && v))) { errs.push('Ese ajuste ya tiene movimientos que lo explican. Deshaz primero esos.'); continue; }
      if (x.del) continue;
      if (c.l === 'tx') C.deleteTx(q, x.id); else { if (c.l === 'accounts' && ajenos(q, x, e).length) errs.push(`${x.name} ya tiene movimientos posteriores.`); x.del = C.now(); if (c.l === 'accounts') x.archived = true; if (c.l === 'recurring') x.active = false; x.upd = C.now(); }
      continue;
    }
    if (Object.keys(c.despues).some(k => (k === 'del' ? !!x.del !== !!c.despues.del : !igual(x[k] ?? null, c.despues[k] ?? null)))) { errs.push('Eso cambió después. Corrígelo directamente para no perder lo nuevo.'); continue; }
    const p = Object.fromEntries(Object.entries(c.antes).filter(([k]) => k !== 'del').map(([k, v]) => [k, v == null ? undefined : structuredClone(v)]));
    if (c.l === 'tx') { if (Object.keys(p).length) C.updateTx(q, x.id, p); if (c.op === 'baja') C.restoreTx(q, x.id); if (c.op === 'recupera') C.deleteTx(q, x.id); }
    else { for (const [k, v] of Object.entries(p)) if (v === undefined) delete x[k]; else x[k] = v; if (c.op === 'baja') delete x.del; if (c.op === 'recupera') x.del = C.now(); x.upd = C.now(); }
  }
  if (!errs.length && C.huecos(q).length > antes) errs.push('Dejaría una venta sin su compra o dólares gastados que no estaban. Deshaz primero lo que vino después.');
  if (errs.length) return { errs: [...new Set(errs)] };
  const al = alinea(q); append(q, dev, { type: 'situacion', accion: 'deshacer', of: id, porque: `Deshiciste: ${e.porque}`, cambios: [], alineados: al.cambios }); pasa(s, q); return { errs: [] };
}
const ajenos = (s, a, e) => { const mios = new Set(e.cambios.filter(c => c.l === 'tx').map(c => c.id)); return C.liveTx(s).filter(t => (t.acc === a.id || t.to === a.id) && !mios.has(t.id) && !(t.kind === 'ajuste' && /^(ini|inr)-/.test(t.id))); };
// En palabras: qué pasó, cuándo, en qué dispositivo y qué movimientos tocó
export const explica = (s, id) => { const e = registro(s, id); return e ? { at: e.at, fecha: e.date, dev: e.dev, accion: e.accion, porque: e.porque, deshecho: deshecho(s, id), detalle: e.cambios.map(c => ({ ...c, nombre: nombre(s, c) })), alineados: e.alineados || [] } : null; };
const nombre = (s, c) => { const x = LISTAS[c.l]?.(s).find(y => y.id === c.id); return x ? x.name || x.desc || x.cat || x.ticker || c.id : c.id; };
