// Lo que Norte guarda de avisos dentro de tus datos cifrados (S.norte). Viaja con la sincronización que ya existe.
//  centro: avisos y qué hiciste con ellos · prefs, con: cada una con su hora · tel: teléfonos que reciben avisos y qué se les programó
import { funde as fundeCentro, vacio as centroVacio } from '../../servicio/dispositivo/centro.js';
export const vacio = () => ({ v: 1, centro: centroVacio(), prefs: { x: null, upd: 0 }, con: { x: null, upd: 0 }, nombres: { x: false, upd: 0 }, tel: {} });
const J = JSON.stringify, gana = (a, b) => (!a ? b : !b ? a : (b.upd || 0) > (a.upd || 0) || ((b.upd || 0) === (a.upd || 0) && J(b) > J(a)) ? b : a);
const uno = (a, b) => { const r = { ...gana(a, b) }, m = [a?.marca, b?.marca].filter(Boolean).sort((x, y) => (y.sello || 0) - (x.sello || 0) || (J(x) < J(y) ? 1 : -1))[0]; if (m) r.marca = m; else delete r.marca; return r; };
// El orden de las copias no altera el resultado
export function fundeNorte(a, b, ahora = Date.now()) {
  if (!a || !b) return a || b; const tel = {}; for (const id of [...new Set([...Object.keys(a.tel || {}), ...Object.keys(b.tel || {})])].sort()) tel[id] = uno(a.tel?.[id], b.tel?.[id]);
  return { v: 1, centro: fundeCentro(a.centro || centroVacio(), b.centro || centroVacio(), ahora), prefs: gana(a.prefs, b.prefs), con: gana(a.con, b.con), nombres: gana(a.nombres, b.nombres), tel };
}
export const telefonos = n => Object.entries(n?.tel || {}).filter(([, t]) => t.sus).map(([id, t]) => ({ id, ...t }));
