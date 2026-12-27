// Mercado ficticio. Fórmula fija: el mismo día produce siempre el mismo archivo, así los cálculos se pueden rehacer después.
export const HIST = 504, TOTAL = 11500, DIAS = HIST + 8;
export const azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const clave = i => 'X' + L[i / 17576 | 0] + L[(i / 676 | 0) % 26] + L[(i / 26 | 0) % 26] + L[i % 26];
export const fecha = d => new Date(Date.UTC(2030, 0, 1) + d * 864e5).toISOString().slice(0, 10); // calendario inventado, fuera de fechas reales
const mercado = (() => { const r = azar(20270101); return Array.from({ length: DIAS + 1 }, () => (r() + r() + r() - 1.5) * 0.012); })();
// Cada empresa tiene precio inicial, tendencia, sensibilidad, volatilidad y secuencia propias. Se avanza día a día y se recuerda el último, para no recalcular todo.
let M = null;
function avanza(hasta) {
  if (!M || M.d > hasta) {
    M = { d: 0, r: [], c: new Float64Array(TOTAL + 1), o: new Float64Array(TOTAL + 1), v: new Float64Array(TOTAL + 1), p: [] };
    for (let i = 0; i <= TOTAL; i++) { const r = azar(1e6 + i * 7919); M.r.push(r); M.c[i] = 6 + r() * 300; const beta = 0.3 + r() * 1.4, vol = 0.004 + r() * 0.03, m = (r() - 0.45) * 0.0014; M.p.push([beta, vol, m, i < 1600 || i === TOTAL ? 3e6 * (1 + r() * 9) : 2e4 * (1 + r() * 20)]); }
  }
  for (let i = 0; i <= TOTAL && M.d < hasta; i++) { const r = M.r[i], [beta, vol, m, tam] = M.p[i]; let c = M.c[i], o = c, v = 0;
    for (let d = M.d + 1; d <= hasta; d++) { o = c * (1 + (r() - 0.5) * vol * 0.4); c *= Math.exp(m + beta * mercado[d] + (r() + r() + r() - 1.5) * vol * 1.15); v = tam * (0.6 + r()); } M.c[i] = c; M.o[i] = o; M.v[i] = v; }
  M.d = hasta;
}
const n2 = x => Math.round(x * 1e4) / 1e4;
// Sucesos de la semana (d = 504 + noche)
export const SUCESOS = { baja: { i: 40, d: HIST + 3 }, alta: { i: TOTAL, d: HIST + 2 }, renombre: { i: 41, d: HIST + 4, a: 'XNEW' }, sinOperar: { i: 42, d: HIST + 5 }, absurdo: { i: 43, d: HIST + 6 } };
export function dia(d) {
  avanza(d); const S = SUCESOS, results = [], renombres = d === S.renombre.d ? [{ de: clave(S.renombre.i), a: S.renombre.a }] : [];
  for (let i = 0; i < TOTAL + (d >= S.alta.d ? 1 : 0); i++) {
    if (i === S.baja.i && d >= S.baja.d || i === S.sinOperar.i && d === S.sinOperar.d) continue;
    let o = M.o[i], c = M.c[i], v = M.v[i]; if (i === S.absurdo.i && d === S.absurdo.d) c *= 10;
    results.push({ T: i === S.renombre.i && d >= S.renombre.d ? S.renombre.a : clave(i), v: Math.round(v), o: n2(o), c: n2(c), h: n2(Math.max(o, c) * 1.01), l: n2(Math.min(o, c) * 0.99), t: d, n: 100 + i % 900 });
  }
  return { queryCount: results.length, resultsCount: results.length, adjusted: true, status: 'OK', sesion: d, fecha: fecha(d), renombres, altas: d === S.alta.d ? [clave(S.alta.i)] : [], results };
}
