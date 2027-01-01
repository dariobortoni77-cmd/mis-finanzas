// Reglas de juguete para probar el laboratorio. NO son estrategias propuestas: los cortes son arbitrarios a propósito.
const mejores = (l, n) => { const s = l.filter(x => x[1] != null && Number.isFinite(x[1])).sort((a, b) => b[1] - a[1]).slice(0, n); return s.map(([i]) => [i, 1 / s.length]); }, vivas = (V, min = 0) => { const o = []; for (let i = 0; i < V.n; i++) if (V.viva(i) && (!min || (V.volumen(i) || 0) >= min)) o.push(i); return o; };
export const azarDe = (u, n = 30, min = 5e5) => V => { const l = vivas(V, min), o = new Set(); while (o.size < Math.min(n, l.length)) o.add(l[Math.floor(u() * l.length)]); return [...o].map(i => [i, 1 / o.size]); };
export const impulso = ({ n = 30, atras = 252, salta = 21, min = 5e5 } = {}) => V => mejores(vivas(V, min).map(i => [i, V.cambio(i, Math.max(0, V.d - atras), V.d - salta)]), n);
export const margen = ({ n = 30, min = 5e5 } = {}) => V => mejores(vivas(V, min).map(i => { const r = V.reportes(i).at(-1); return [i, r ? r.operacion / r.ventas : null]; }), n);
export const baratas = ({ n = 30, min = 5e5 } = {}) => V => mejores(vivas(V, min).map(i => { const r = V.reportes(i).at(-1), p = V.precio(i); return [i, r && p ? r.operacion / (r.acciones * p) : null]; }), n);
export const caidas = ({ n = 30, atras = 252, min = 5e5 } = {}) => V => mejores(vivas(V, min).map(i => { const c = V.cambio(i, Math.max(0, V.d - atras)); return [i, c == null ? null : -c]; }), n);
// Compra lo que mejoró su margen entre los dos últimos reportes: la más sensible a usar un reporte antes de que se publique
export const mejora = ({ n = 30, min = 5e5 } = {}) => V => mejores(vivas(V, min).map(i => { const r = V.reportes(i), a = r.at(-1), b = r.at(-3); return [i, a && b ? a.operacion / a.ventas - b.operacion / b.ventas : null]; }), n);
