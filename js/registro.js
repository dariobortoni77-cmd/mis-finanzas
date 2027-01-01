// Registro rápido: arma y guarda el movimiento, sugiere según lo anterior, divide y repite. Sin pantalla; no inventa datos que falten.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './categorias.js';
const { r2 } = C;
export const MONEDAS = { MXN: 'Pesos', USD: 'Dólares', EUR: 'Euros', CAD: 'Dólares canadienses', GBP: 'Libras', JPY: 'Yenes' };
export const TIPOS = { fijo: 'Fijo', variable: 'Variable', extra: 'Extraordinario' };
export const horaDe = (d = new Date()) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

// ---------- Teclado ----------
export function tecla(v, k) {
  if (k === 'borra') return v.slice(0, -1); if (k === '.') return v.includes('.') ? v : (v || '0') + '.'; if (!/^\d$/.test(k)) return v;
  const [e, d] = v.split('.'); if (d != null) return d.length < 2 ? v + k : v; return e === '0' ? k : e.length < 8 ? v + k : v;
}

// ---------- Moneda ----------
// Último tipo de cambio que tú registraste. Nunca se supone uno
export function cambio(s, cur) {
  const l = C.liveTx(s).filter(t => t.orig?.cur === cur && t.orig.rate > 0).sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0)).at(-1), f = s.fx?.[cur];
  const ops = [l && { rate: l.orig.rate, date: l.date }, f?.rate > 0 && { rate: f.rate, date: f.date || null }].filter(Boolean); return ops.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).at(-1) || null;
}

// ---------- Con qué pagaste ----------
const GRUPO = { credito: 'Tarjetas de crédito', debito: 'Débito y cuentas', ahorro: 'Ahorro', otro: 'Débito y cuentas', efectivo: 'Efectivo', inversion: 'Inversiones', negocio: 'Negocio' }, ORDEN = ['Tarjetas de crédito', 'Débito y cuentas', 'Efectivo', 'Ahorro', 'Inversiones', 'Negocio'];
// uso: gasto | transferencia (pago a otra persona) | ingreso | desde | hacia. Solo cuentas que ya registraste
export function metodos(s, uso = 'gasto', { asOf = C.todayStr(), menos = null } = {}) {
  const plazo = a => a.liq === 'congelada' && !(a.maturity && a.maturity <= asOf), vale = { gasto: a => !['inversion', 'negocio'].includes(a.type) && !plazo(a), transferencia: a => ['debito', 'ahorro', 'otro'].includes(a.type) && !plazo(a), ingreso: a => !['credito', 'negocio'].includes(a.type), desde: a => a.type !== 'credito' && !plazo(a), hacia: () => true }[uso];
  const n = K.usos(s, 'acc', asOf, uso === 'ingreso' ? 'ingreso' : ['desde', 'hacia'].includes(uso) ? 'transfer' : 'gasto'), l = s.accounts.filter(a => !a.archived && !a.del && (!a.hidden || n[a.id]) && a.id !== menos && vale(a));
  const base = a => [a.inst && K.norma(a.inst) !== K.norma(a.name) ? a.inst : '', { debito: 'Débito', ahorro: a.liq === 'congelada' ? 'Ahorro a plazo' : 'Ahorro' }[a.type] || C.ACC_TYPES[a.type]].filter(Boolean).join(' · '), igual = (a, b) => K.norma(a.name) === K.norma(b.name) && base(a) === base(b);
  const filas = l.map((a, i) => { const g = l.filter(b => igual(a, b)); return { id: a.id, name: a.name, sub: base(a) + (g.length > 1 ? a.cutDay && g.filter(b => b.cutDay === a.cutDay).length === 1 ? ` · corta el ${a.cutDay}` : ` · ${g.indexOf(a) + 1} de ${g.length} con este nombre` : ''), type: a.type, grupo: GRUPO[a.type] || GRUPO.otro, usos: n[a.id] || 0, i }; });
  return ORDEN.map(g => ({ grupo: g, l: filas.filter(f => f.grupo === g).sort((a, b) => b.usos - a.usos || a.i - b.i) })).filter(g => g.l.length);
}

// ---------- Sugerencias por lo que ya registraste ----------
const mayoria = (l, f) => { const n = new Map(); let k = 0; for (const t of l) { const v = f(t); if (v == null || v === '') continue; k++; n.set(v, (n.get(v) || 0) + 1); } const [v, c] = [...n].sort((a, b) => b[1] - a[1])[0] || []; return c >= 2 && c * 2 > l.length ? { v, n: c, de: l.length } : null; };
export function usual(s, cat, asOf = C.todayStr(), kind = 'gasto') { const l = C.liveTx(s).filter(t => t.kind === kind && t.cat === cat && t.date <= asOf && t.date > C.addDays(asOf, -180)).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0)).slice(0, 10), m = mayoria(l, t => t.acc), a = m && s.accounts.find(x => x.id === m.v); return a && !a.archived ? { acc: m.v, n: m.n, de: m.de } : null; }
export const comercios = s => { const n = new Map(); for (const t of C.liveTx(s)) if (t.merch) { const k = K.norma(t.merch), x = n.get(k) || { name: t.merch, n: 0 }; x.n++; x.name = t.merch; n.set(k, x); } return [...n.values()].sort((a, b) => b.n - a.n).map(x => x.name); };
export const etiquetas = s => { const n = {}; for (const t of C.liveTx(s)) for (const k of t.tags || []) n[k] = (n[k] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a]); };
// Con menos de dos casos, o sin mayoría, no sugiere nada
export function sugiere(s, t) {
  const k = K.norma(t.merch || t.desc), l = C.liveTx(s).filter(x => x.id !== t.id && x.kind === t.kind), mios = k ? l.filter(x => K.norma(x.merch) === k || K.norma(x.desc) === k).slice(-20) : [], porCat = l.filter(x => x.cat === t.cat).slice(-20), out = [];
  const pon = (campo, m, base) => { if (m && (t[campo] ?? null) !== m.v) out.push({ campo, v: m.v, n: m.n, de: m.de, base }); };
  pon('cat', mayoria(mios, x => x.cat), 'comercio');
  for (const c of ['tipo', 'ess']) pon(c, mayoria(mios, x => x[c]) || (t[c] ? null : mayoria(porCat, x => x[c])), mayoria(mios, x => x[c]) ? 'comercio' : 'categoria');
  const tg = mayoria(mios, x => (x.tags?.length ? JSON.stringify([...x.tags].sort()) : null)); if (tg && !(t.tags || []).length) out.push({ campo: 'tags', v: JSON.parse(tg.v), n: tg.n, de: tg.de, base: 'comercio' });
  return out;
}

// ---------- Guardar ----------
// b: { kind, amt (en la moneda elegida), cur, rate, cat, acc, to, sub, date, hora, via, extra }
export function arma(s, b) {
  const errs = [], otra = b.cur && b.cur !== 'MXN'; if (!(b.amt > 0)) errs.push('Escribe el monto.'); if (otra && !(b.rate > 0)) errs.push('Escribe a cuántos pesos te cobraron cada unidad.');
  const x = { kind: b.kind || 'gasto', ...(b.extra || {}), amt: otra ? r2(b.amt * (b.rate || 0)) : r2(b.amt || 0), date: b.date || C.todayStr(), acc: b.acc }; if (b.hora) x.hora = b.hora; if (b.desc) x.desc = b.desc;
  if (otra && b.rate > 0) x.orig = { cur: b.cur, amt: r2(b.amt), rate: b.rate };
  if (x.kind === 'transfer') { x.to = b.to; x.sub = b.sub || 'general'; } else x.cat = b.cat; if (x.kind === 'gasto' && b.via) x.via = b.via;
  if (!errs.length) errs.push(...C.validateTx(s, x)); return { tx: x, errs };
}

// ---------- Dividir entre categorías ----------
// Cada parte es un gasto normal con el mismo grupo: así cada categoría recibe lo suyo y el total no se cuenta dos veces
export const grupo = (s, t) => (t.grp ? C.liveTx(s).filter(x => x.grp === t.grp) : [t]);
export function partesMal(total, l) {
  if (l.length < 2) return 'Escribe al menos dos partes.'; if (l.some(p => !(p.amt > 0) || !p.cat)) return 'Cada parte necesita categoría y un monto mayor a cero.'; if (new Set(l.map(p => p.cat)).size < l.length) return 'Repetiste una categoría.';
  const suma = r2(l.reduce((a, p) => a + r2(p.amt), 0)); return suma !== r2(total) ? `Las partes suman $${suma.toLocaleString('es-MX')} y el gasto es de $${r2(total).toLocaleString('es-MX')}.` : null;
}
export function divide(s, id, partes) {
  const t = s.tx.find(x => x.id === id && !x.del), l = (partes || []).filter(p => p.amt); if (!t || t.kind !== 'gasto') return { errs: ['Solo se dividen gastos.'] };
  if (t.recur) return { errs: ['Es el pago de un gasto fijo: no se puede dividir.'] }; if (t.grp && grupo(s, t).length > 1) return { errs: ['Ya está dividido.'] }; const mal = partesMal(t.amt, l); if (mal) return { errs: [mal] };
  const grp = 'g' + C.uid(), { id: _, ts, upd, hist, imp, rev, src, fotos, orig, ess, ...base } = t, prop = p => (orig ? { orig: { ...orig, amt: r2(orig.amt * p.amt / t.amt) } } : {});
  const antes = { ...t }; C.updateTx(s, id, { amt: r2(l[0].amt), cat: l[0].cat, grp, ...prop(l[0]) }); const nuevos = l.slice(1).map(p => C.addTx(s, { ...base, amt: r2(p.amt), cat: p.cat, grp, de: id, ...prop(p) }));
  return { grp, ids: [id, ...nuevos.map(x => x.id)], deshace: () => { for (const x of nuevos) C.deleteTx(s, x.id); C.updateTx(s, id, { amt: antes.amt, cat: antes.cat, grp: null, orig: antes.orig || null }); } };
}
export function une(s, id) { const t = s.tx.find(x => x.id === id && !x.del), l = t ? grupo(s, t) : []; if (l.length < 2) return false; const q = l.find(x => x.imp || x.fotos?.length) || t, sm = f => r2(l.reduce((a, x) => a + f(x), 0)); C.updateTx(s, q.id, { amt: sm(x => x.amt), grp: null, de: null, cat: t.cat, ...(q.orig ? { orig: { ...q.orig, amt: sm(x => x.orig?.amt || 0) } } : {}) }); for (const x of l) if (x.id !== q.id) C.deleteTx(s, x.id); return q.id; }

// ---------- Hacerlo recurrente ----------
export function repite(s, id, freq) {
  const t = s.tx.find(x => x.id === id && !x.del); if (!t || !['gasto', 'ingreso'].includes(t.kind)) return { err: 'Solo se repiten gastos e ingresos.' }; if (t.recur) return { err: 'Ya está ligado a un fijo.' }; if (t.grp) return { err: 'Está dividido entre categorías: crea el fijo desde Presupuesto.' }; if (t.msi > 1) return { err: 'Una compra a meses ya tiene sus mensualidades.' }; if (!['monthly', 'biweekly', 'weekly'].includes(freq)) return { err: 'Elige cada cuándo.' };
  const d = C.parseD(t.date), ult = C.daysInMonth(C.monthOf(t.date)), toca = freq !== 'biweekly' || d.getDate() === 15 || d.getDate() === ult, r = { id: C.uid(), name: (t.merch || t.desc || K.nombre(s, t.cat)).slice(0, 40), kind: t.kind, amt: t.amt, acc: t.acc, cat: t.cat, freq, day: freq === 'weekly' ? d.getDay() : freq === 'biweekly' ? 15 : d.getDate(), active: true, start: toca ? t.date : C.addDays(t.date, 1) };
  s.recurring.push(r); if (toca) C.updateTx(s, id, { recur: r.id, ...(t.kind === 'gasto' ? { due: t.date } : {}) });
  return { id: r.id, deshace: () => { const x = s.recurring.find(y => y.id === r.id); if (x) x.active = false; if (toca) C.updateTx(s, id, { recur: null, due: null }); } };
}
