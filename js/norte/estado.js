// Lo que Norte guarda de avisos dentro de tus datos cifrados (S.norte). Viaja con la sincronización que ya existe.
//  centro: avisos y qué hiciste con ellos · prefs, con: cada una con su hora · tel: teléfonos que reciben avisos y qué se les programó
import { funde as fundeCentro, vacio as centroVacio } from '../../servicio/dispositivo/centro.js';
export const vacio = () => ({ v: 1, centro: centroVacio(), prefs: { x: null, upd: 0 }, con: { x: null, upd: 0 }, nombres: { x: false, upd: 0 }, tel: {} });
const J = JSON.stringify, gana = (a, b) => (!a ? b : !b ? a : (b.upd || 0) > (a.upd || 0) || ((b.upd || 0) === (a.upd || 0) && J(b) > J(a)) ? b : a);
// v ordena las marcas sin depender de la hora: la más nueva gana aunque la anterior viniera de un reloj adelantado (si no, se reenviaría cada minuto)
const uno = (a, b) => { const r = { ...gana(a, b) }, m = [a?.marca, b?.marca].filter(Boolean).sort((x, y) => (y.v || y.sello || 0) - (x.v || x.sello || 0) || (J(x) < J(y) ? 1 : -1))[0]; if (m) r.marca = m; else delete r.marca; return r; };
// Mismas preferencias: vale el último envío confirmado. Si se perdiera, cada ciclo las volvería a mandar
const conEnvio = (a, b) => { const p = gana(a, b), e = a?.upd === b?.upd ? Math.max(a?.env || 0, b?.env || 0) : 0; return e ? { ...p, env: e } : p; };
export const sella = (previo, x, ahora) => ({ x, upd: Math.max(ahora, (previo?.upd || 0) + 1) }); // lo que cambias ahora gana aunque un reloj haya estado adelantado
// El orden de las copias no altera el resultado
export function fundeNorte(a, b, ahora = Date.now()) {
  if (!a || !b) return a || b; const tel = {}; for (const id of [...new Set([...Object.keys(a.tel || {}), ...Object.keys(b.tel || {})])].sort()) tel[id] = uno(a.tel?.[id], b.tel?.[id]);
  return { v: 1, centro: fundeCentro(a.centro || centroVacio(), b.centro || centroVacio(), ahora), prefs: conEnvio(a.prefs, b.prefs), con: gana(a.con, b.con), nombres: gana(a.nombres, b.nombres), tel };
}
export const telefonos = n => Object.entries(n?.tel || {}).filter(([, t]) => t.sus).map(([id, t]) => ({ id, ...t }));
