// BASE: carpeta con js/base y js/motores (rama base-intercambiable). Sin ella no se puede probar la puerta real
import { createHash } from 'node:crypto'; import path from 'node:path';
import * as D from '../calendario.js'; import * as Rr from '../recolector.js'; import * as S from '../simulado.js'; import * as A from '../almacen.js';
export { D, S, A }; export const BASE = path.resolve(process.env.BASE || '../base'); export const sha = t => createHash('sha256').update(t).digest('hex');
export const [U, RC, P, N, C, PU, L, LT] = await Promise.all(['base/puertos', 'base/recibo', 'motores/precios', 'motores/norte', 'core', 'base/puente', 'motores/laboratorio', 'base/lote'].map(f => import(`${BASE}/js/${f}.js`)));
export const abre = Rr.abre, utc = (d, h = '12:30') => Date.parse(`${d}T${h}:00Z`);
// Reloj que se mueve a mano y avanza un milisegundo por lectura
export const reloj = ms => { const r = () => r.ms++; r.ms = ms; r.pon = x => { r.ms = x; }; return r; };
export function arma({ prov = 'uno', ids, que = 'cierre', responde, rel, almacen = A.memoria(), inicio, mercado = 'EU', unidad = 'USD', ...x }) {
  const p = S.proveedor({ id: prov, responde, reloj: rel, que, unidad, ...x }), r = U.registro(); r.agrega('datos', p.adaptador); const puerto = U.monta({ datos: { usar: [prov] } }, r, { reloj: rel, pausa: 0 }).datos;
  return { p, almacen, rec: Rr.recolector({ lote: LT, prov, mercado, instrumentos: ids.map(id => ({ id, que })), puerto, fuente: p.fuente, almacen, reloj: rel, sha, inicio }) };
}
export const cadena = prov => `rc1/diario/${prov}`, lotes = async (almacen, prov) => (await abre({ lote: LT, cadena: cadena(prov), almacen })).lotes;
// Todas las versiones de cada precio, de la primera a la última
export const versiones = l => { const m = new Map(); for (const x of l) for (const f of x.filas) { const q = `${f.id}|${f.d}`; if (!m.has(q)) m.set(q, []); m.get(q).push({ ...f, k: LT.diaMx(f.rec), n: x.n }); } return m; };
