// De los archivos del recolector a los motores. Dos funciones separadas a propósito: la oficial nunca lee un archivo histórico, y lo que sale de la del laboratorio lleva simulacion: true, que Portafolio Norte rechaza.
import { DOLAR as USDMXN, diaMx, huellaDe } from './lote.js';
import { DOLAR } from '../motores/precios.js';
// claves: { 'ID-PUBLICO': 'TU-CLAVE' } cuando no se llaman igual. fuentes: el orden de preferencia; las que no estén van después, por nombre
const nombre = (claves, id) => (id === USDMXN ? DOLAR : claves[id] || id), porOrden = fuentes => (a, b) => { const i = f => { const n = fuentes.indexOf(f); return n < 0 ? 1e6 : n; }; return i(a) - i(b) || (a < b ? -1 : a > b ? 1 : 0); };
const arma = (m, extra) => { const { [DOLAR]: dolar = [], ...precios } = m; return { precios, dolar, eventos: {}, ...extra }; };
// Todas las versiones por inversión, día y proveedor, de la más reciente a la primera
function versiones(sobres, claves, acepta) {
  const m = new Map(); for (const { lote: x, lleg, tarde } of sobres) for (const f of x.filas) {
    if (!acepta(x, f)) continue; const t = tarde ? lleg : Date.parse(f.rec), k = nombre(claves, f.id), r = { d: f.d, p: f.p, c: f.c, s: 'recolector', k: diaMx(t), rec: t, ...(f.pub ? { pub: diaMx(f.pub) } : {}), ...(f.disp ? { disp: diaMx(f.disp) } : {}), f: x.f, rc: x.recolector, cl: f.cl, q: f.fc, n: x.n, ...(tarde ? { tarde } : {}) };
    if (!m.has(k)) m.set(k, new Map()); const g = m.get(k); if (!g.has(x.f)) g.set(x.f, new Map()); const h = g.get(x.f); if (!h.has(f.d)) h.set(f.d, []); const l = h.get(f.d), ya = l.find(y => y.p === r.p && y.c === r.c && y.rec <= r.rec); if (!ya || l[0] !== ya) l.push(r); l.sort((a, b) => b.rec - a.rec);
  } return m;
}
// Historial oficial. Cada inversión usa UN proveedor; los demás solo sirven para contrastar. Si difieren más de tol, ese día no se usa hasta aclararlo
// est de cada precio: oficial | confirmado | una_fuente. Se calcula aquí porque la otra fuente puede llegar después
export async function oficial(archivo, { claves = {}, fuentes = [], tol = .01 } = {}) {
  if (archivo.tipo !== 'diario') throw new Error('Portafolio Norte solo usa el archivo diario. El histórico es del laboratorio.'); const { sobres, avisos } = await archivo.lee(), limpios = sobres.filter(s => s.lote.tipo === 'diario' && huellaDe(s.lote) === s.lote.huella), m = versiones(limpios, claves, (x, f) => f.cl === 'cierre'), px = {}, de = {}, alDia = {}, conflictos = [];
  const fin = {}; for (const { lote: x } of limpios) { const d = diaMx(x.cerrado); if (!(fin[x.f] >= d)) fin[x.f] = d; }
  for (const a of avisos) fin[a.cadena.split('/')[2]] = '0000-01-01'; // le faltan lotes: Norte espera a que se reparen, en vez de ejecutar con lo que quedó
  for (const [k, g] of m) {
    const l = [...g.keys()].sort(porOrden(fuentes)), f = l[0]; de[k] = f; alDia[k] = fin[f]; px[k] = [];
    for (const [d, v] of g.get(f)) { const otros = l.slice(1).flatMap(q => g.get(q).get(d)?.slice(0, 1) || []), mal = otros.filter(o => o.c !== v[0].c || Math.abs(o.p / v[0].p - 1) > tol); if (mal.length) { conflictos.push({ clave: k, d, valores: [v[0], ...mal].map(({ f, p, c }) => ({ f, p, c })) }); continue; } const est = v[0].q === 'oficial' ? 'oficial' : otros.length ? 'confirmado' : 'una_fuente', w = v.map(r => ({ ...r, est })); px[k].push(w.length > 1 ? { ...w[0], v: w } : w[0]); } px[k].sort((a, b) => (a.d < b.d ? -1 : 1));
  } return { h: arma(px, { alDia }), fuentes: de, conflictos, avisos };
}
// Historial para experimentos. Supone que cada precio se supo su propio día, así que no demuestra nada sobre lo que Norte sabía
// cl: una sola clase por serie. Mezclar cierres con cierres ajustados inventaría saltos
export async function laboratorio(archivo, { claves = {}, fuentes = [], cl = 'cierre' } = {}) {
  const { sobres, avisos } = await archivo.lee(), m = versiones(sobres, claves, (x, f) => f.cl === cl || f.id === USDMXN), px = {}, de = {}; for (const [k, g] of m) { const f = [...g.keys()].sort(porOrden(fuentes))[0]; de[k] = f; px[k] = [...g.get(f).values()].map(([{ k: _, rec, ...r }]) => r).sort((a, b) => (a.d < b.d ? -1 : 1)); }
  return { h: arma(px, { simulacion: true }), fuentes: de, conflictos: [], avisos };
}
