// De los archivos del recolector a los motores. Dos funciones separadas a propósito: la oficial nunca lee un archivo histórico, y lo que sale de la del laboratorio lleva simulacion: true, que Portafolio Norte rechaza.
import { DOLAR as USDMXN, diaMx, cadena } from './lote.js';
import { DOLAR } from '../motores/precios.js';
// claves: { 'ID-PUBLICO': 'TU-CLAVE' } cuando no se llaman igual. fuentes: el orden de preferencia; las que no estén van después, por nombre
const nombre = (claves, id) => (id === USDMXN ? DOLAR : claves[id] || id), porOrden = fuentes => (a, b) => { const i = f => { const n = fuentes.indexOf(f); return n < 0 ? 1e6 : n; }; return i(a) - i(b) || (a < b ? -1 : a > b ? 1 : 0); };
// Dos instrumentos distintos no pueden ser la misma inversión: el VOO de Estados Unidos en dólares y el del SIC en pesos se mezclarían como si uno corrigiera al otro
const sinMezcla = claves => { const ya = new Map(); for (const [id, k] of Object.entries(claves)) { if (ya.has(k)) throw new Error(`${ya.get(k)} y ${id} no pueden ser la misma inversión (${k}).`); ya.set(k, id); } };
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
// ids (públicos) y desde: solo esas inversiones y, si se dicen, desde ese día, sin abrir todo el archivo. desde necesita ids. El resultado de cada una es el mismo
export async function oficial(archivo, { claves = {}, fuentes = [], tol = .01, ids = null, desde = null } = {}) {
  if (archivo.tipo !== 'diario') throw new Error('Portafolio Norte solo usa el archivo diario. El histórico es del laboratorio.'); if (desde && !ids) throw new Error('Para leer desde un día hay que decir de cuáles inversiones.'); sinMezcla(claves); const leido0 = ids ? await archivo.consulta({ ids, desde }) : await archivo.lee(), { sobres, avisos } = leido0, limpios = sobres.filter(s => s.lote.tipo === 'diario'), m = versiones(limpios, claves, (x, f) => f.cl === 'cierre'), px = {}, de = {}, alDia = {}, conflictos = [];
  // Hasta dónde se leyó cada inversión: solo cuentan las cadenas que la cubren (la traen, o dicen por qué no). Otro recolector del mismo proveedor que no la sigue no demuestra nada
  const fin = {}, cubre = {}, rotos = new Set(avisos.map(a => a.cadena.split('/')[2])); if (ids) { for (const [c, t] of Object.entries(leido0.fin)) fin[c] = diaMx(t); for (const [id, l] of Object.entries(leido0.cubre)) for (const c of l) ((cubre[c.split('/')[2]] ||= {})[nombre(claves, id)] ||= new Set()).add(c); } else for (const { lote: x } of limpios) { const c = cadena(x), d = diaMx(x.cerrado); if (!(fin[c] >= d)) fin[c] = d; for (const { id } of [...x.filas, ...x.sin]) if (id !== '*') ((cubre[x.f] ||= {})[nombre(claves, id)] ||= new Set()).add(c); }
  // Con lotes dañados o un reloj por aclarar, Norte espera en vez de ejecutar o dar por vencido con lo que quedó
  const leido = (f, k) => (rotos.has(f) ? '0000-01-01' : [...cubre[f][k]].map(c => fin[c]).sort().at(-1)); // le faltan lotes: Norte espera a que se reparen, en vez de ejecutar con lo que quedó
  const dieron = {}; for (const [id, l] of Object.entries(leido0.tienen || {})) (dieron[nombre(claves, id)] ||= []).push(...l); for (const k of Object.keys(dieron)) if (!m.has(k)) m.set(k, new Map());
  for (const [k, g] of m) {
    const l = [...new Set([...g.keys(), ...(dieron[k] || [])])].sort(porOrden(fuentes)), f = l[0]; de[k] = f; if (!g.has(f)) { px[k] = []; alDia[k] = leido(f, k); continue; } alDia[k] = leido(f, k); px[k] = [];
    for (const [d, v] of g.get(f)) { const otros = l.slice(1).flatMap(q => g.get(q)?.get(d)?.slice(0, 1) || []), mal = otros.filter(o => o.c !== v[0].c || Math.abs(o.p / v[0].p - 1) > tol); if (mal.length) { conflictos.push({ clave: k, d, valores: [v[0], ...mal].map(({ f, p, c }) => ({ f, p, c })) }); continue; } const est = v[0].q === 'oficial' ? 'oficial' : otros.length ? 'confirmado' : 'una_fuente', w = v.map(r => ({ ...r, est })); px[k].push(w.length > 1 ? { ...w[0], v: w } : w[0]); } px[k].sort((a, b) => (a.d < b.d ? -1 : 1));
  } return { h: arma(px, { alDia }), fuentes: de, conflictos, avisos };
}
// Historial para experimentos. Supone que cada precio se supo su propio día, así que no demuestra nada sobre lo que Norte sabía
// cl: una sola clase por serie. Mezclar cierres con cierres ajustados inventaría saltos
export async function laboratorio(archivo, { claves = {}, fuentes = [], cl = 'cierre', ids = null, desde = null } = {}) {
  sinMezcla(claves); const { sobres, avisos } = ids ? await archivo.consulta({ ids }) : await archivo.lee(), m = versiones(sobres, claves, (x, f) => f.cl === cl || f.id === USDMXN), px = {}, de = {}; for (const [k, g] of m) { const f = [...g.keys()].sort(porOrden(fuentes))[0]; de[k] = f; px[k] = [...g.get(f).values()].map(([{ k: _, rec, ...r }]) => r).filter(x => !desde || x.d >= desde).sort((a, b) => (a.d < b.d ? -1 : 1)); }
  return { h: arma(px, { simulacion: true }), fuentes: de, conflictos: [], avisos };
}
