// Categorías para registrar rápido. La clave guardada en cada movimiento nunca cambia: renombrar solo cambia la etiqueta.
// El orden se calcula con meses ya cerrados, así que los botones se mueven, como mucho, una vez al mes.
import * as C from './core.js';
import * as R from './rendimientos.js';
export const norma = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
export const ICONOS = {
  comida: 'M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2 1-3 3.5-3 6.500V13h3', gasolina: 'M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3.5 21h13M5 11h10M15 8l3.5 3v6a1.5 1.5 0 0 0 3 0V9l-3-3',
  deporte: 'M6.5 7v10M3.5 9.500v5M17.5 7v10M20.5 9.500v5M6.5 12h11', bolsa: 'M5 8h14l1 13H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1', salidas: 'M5 4h14l-7 8zM12 12v8M8 20h8',
  auto: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.500M17 16v2.5', repite: 'M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5', salud: 'M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10C19.5 15.4 12 20 12 20z',
  tijeras: 'M7 4l9 12M17 4L8 16M9 18.500a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 18.500a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', maleta: 'M4 8h16v12H4zM9 8V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M9 8v12M15 8v12', casa: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  libro: 'M12 6c-2-1.5-5-2-8-1.500V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.500V4.500C17 4 14 4.5 12 6zM12 6v13.5', regalo: 'M4 9h16v4H4zM5.5 13v8h13v-8M12 9v12M12 9S8 9 7.5 6.5 10.5 3.5 12 9zM12 9s4 0 4.5-2.500S13.5 3.5 12 9z', puntos: 'M6 12h.01M12 12h.01M18 12h.01',
  telefono: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2', taza: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h1.500a2.5 2.5 0 0 1 0 5H16M8 3v2.500M12 3v2.5', ropa: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  etiqueta: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', rayo: 'M13 3L5 13h6l-1 8 8-10h-6z', billete: 'M3 7h18v10H3zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', tarjeta: 'M3 6h18v12H3zM3 10h18', banco: 'M4 10l8-6 8 6zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16', nota: 'M9 18V5l10-2v13M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', huella: 'M7 11.500v.01M12 8v.01M17 11.500v.01M12 13c-3 0-5 2.5-5 4.500s2 2 5 2 5 0 5-2-2-4.5-5-4.500z'
};
// [clave, etiqueta corta, icono, clave general]. Con clave general: es más específica y aparece dentro de la otra
const BASE = [
  ['Comida', 'Comida', 'comida'], ['Gasolina', 'Gasolina', 'gasolina'], ['Deporte', 'Deporte', 'deporte'], ['Compras personales', 'Compras', 'bolsa'], ['Entretenimiento', 'Salidas y entretenimiento', 'salidas'], ['Transporte', 'Transporte', 'auto'],
  ['Suscripciones', 'Suscripciones', 'repite'], ['Salud', 'Salud', 'salud'], ['Cuidado personal', 'Cuidado personal', 'tijeras'], ['Viajes', 'Viajes', 'maleta'], ['Hogar', 'Hogar', 'casa'], ['Educación', 'Educación', 'libro'], ['Regalos', 'Regalos', 'regalo'], ['Otros gastos', 'Otros', 'puntos'],
  ['Restaurantes', 'Restaurantes', 'comida', 'Comida'], ['Salidas y bares', 'Salidas y bares', 'salidas', 'Entretenimiento'], ['Gimnasio', 'Gimnasio', 'deporte', 'Deporte'], ['Entrenamiento', 'Entrenamiento', 'deporte', 'Deporte'], ['Suplementos', 'Suplementos', 'deporte', 'Deporte'], ['Competencias', 'Competencias', 'deporte', 'Deporte'], ['Equipo deportivo', 'Equipo deportivo', 'deporte', 'Deporte'], ['Ropa', 'Ropa', 'ropa', 'Compras personales'], ['Celular', 'Celular', 'telefono', 'Suscripciones']
], DE = new Map(BASE.map((b, i) => [b[0], { label: b[1], icon: b[2], madre: b[3] || null, i }]));
export const INGRESO_ICONO = { Sueldo: 'billete', 'Apoyo familiar': 'casa', 'Negocio – sueldo': 'bolsa', 'Negocio – utilidades': 'bolsa', 'Otros ingresos': 'puntos' };
export const MIN_USO = 3;
const mia = (s, k) => { const v = R.cfg(s, 'cat:' + k); return typeof v === 'string' ? { name: v } : v || {}; };
export const nombre = (s, k) => mia(s, k).name || DE.get(k)?.label || k || '';
export const icono = (s, k) => ICONOS[mia(s, k).icon] || ICONOS[DE.get(k)?.icon] || ICONOS[INGRESO_ICONO[k]] || ICONOS.etiqueta;
export const claves = s => [...new Set([...BASE.map(b => b[0]), ...C.EXPENSE_CATS.map(c => c[0]), ...(s.customCats || [])])];
// Usos en los tres meses completos anteriores
export function usos(s, campo = 'cat', asOf = C.todayStr(), kind = 'gasto') {
  const m1 = C.prevMonth(C.monthOf(asOf)), desde = C.monthStart(C.prevMonth(C.prevMonth(m1))), hasta = C.monthEnd(m1), n = {}, visto = new Set();
  for (const t of C.liveTx(s)) if (t.kind === kind && t.date >= desde && t.date <= hasta && !(t.recur && campo === 'cat')) { if (campo === 'acc' && t.grp) { if (visto.has(t.grp)) continue; visto.add(t.grp); } n[t[campo]] = (n[t[campo]] || 0) + 1; }
  return n;
}
export function todas(s, asOf = C.todayStr()) {
  const n = usos(s, 'cat', asOf), man = R.cfg(s, 'cats:orden'), pos = new Map((man || []).map((k, i) => [k, i]));
  const l = claves(s).map((k, i) => { const x = mia(s, k), d = DE.get(k), usa = n[k] || 0; return { key: k, label: nombre(s, k), icon: icono(s, k), madre: d?.madre || null, fav: x.fav || 0, off: x.off ?? (!!d?.madre && usa < MIN_USO), usos: usa, i }; });
  return l.sort((a, b) => (a.fav && b.fav ? a.fav - b.fav : (b.fav ? 1 : 0) - (a.fav ? 1 : 0)) || (man ? (pos.get(a.key) ?? 1e3 + a.i) - (pos.get(b.key) ?? 1e3 + b.i) : b.usos - a.usos || a.i - b.i));
}
export const visibles = (s, asOf) => todas(s, asOf).filter(c => !c.off);
export const especificas = (s, k) => { const m = DE.get(k)?.madre || k; return claves(s).filter(x => DE.get(x)?.madre === m).map(x => ({ key: x, label: nombre(s, x) })); };
const guarda = (s, k, p) => { const x = { ...mia(s, k), ...p }; for (const q of Object.keys(x)) if (x[q] == null) delete x[q]; R.setCfg(s, 'cat:' + k, x); };
export function parecida(s, texto, menos = null) { const q = norma(texto); return q ? claves(s).find(k => k !== menos && [k, nombre(s, k), DE.get(k)?.label].some(x => norma(x) === q)) || null : null; }
// Devuelve { key } o { err }. Si ya existe, la muestra en vez de crear otra igual
export function agrega(s, texto, icon) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 30); if (!norma(t)) return { err: 'Escribe un nombre.' };
  if (C.INCOME_CATS.some(c => norma(c) === norma(t))) return { err: 'Ese nombre ya es un tipo de ingreso.' };
  const ya = parecida(s, t); if (ya) { guarda(s, ya, { off: false }); return { key: ya, ya: true }; }
  s.customCats.push(t); s.catClass[t] = 'd'; guarda(s, t, { icon: icon || 'etiqueta' }); return { key: t };
}
export function edita(s, k, { label, icon }) {
  const t = String(label || '').replace(/\s+/g, ' ').trim().slice(0, 30); if (!norma(t)) return { err: 'Escribe un nombre.' };
  const otra = parecida(s, t, k); if (otra) return { err: `Ya tienes "${nombre(s, otra)}".` };
  guarda(s, k, { name: t === (DE.get(k)?.label || k) ? null : t, ...(icon ? { icon } : {}) }); return { key: k };
}
export const oculta = (s, k, off) => guarda(s, k, { off: !!off });
export const fija = (s, k, si) => guarda(s, k, { fav: si ? Math.max(0, ...claves(s).map(x => mia(s, x).fav || 0)) + 1 : null });
export function mueve(s, k, paso) {
  const v = todas(s), l = v.filter(c => !c.off), i = l.findIndex(c => c.key === k), j = i + paso; if (i < 0 || j < 0 || j >= l.length) return false;
  if (!!l[i].fav !== !!l[j].fav) return false; if (l[i].fav) { const a = l[i].fav; guarda(s, k, { fav: l[j].fav }); guarda(s, l[j].key, { fav: a }); return true; }
  [l[i], l[j]] = [l[j], l[i]]; R.setCfg(s, 'cats:orden', [...l, ...v.filter(c => c.off)].map(c => c.key)); return true;
}
export const automatico = s => !R.cfg(s, 'cats:orden');
export const ordenAutomatico = s => R.setCfg(s, 'cats:orden', null);
