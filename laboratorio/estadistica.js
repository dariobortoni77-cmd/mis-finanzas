// Cuentas para no confundir suerte con habilidad. Solo números: no sabe de dónde vienen ni decide nada.
// r: rendimientos por periodo, ya restado lo que se compara (CETES, índice). Nada aquí convierte meses en «prueba»: el número necesario sale de los propios datos.
export const suma = l => { let t = 0; for (const x of l) t += x; return t; }, media = l => suma(l) / l.length;
export const varianza = l => { const m = media(l); let t = 0; for (const x of l) t += (x - m) ** 2; return t / (l.length - 1); }, desv = l => Math.sqrt(varianza(l));
export function azar(semilla) { let a = semilla >>> 0; const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; u.n = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); return u; }
// Normal acumulada (serie y fracción continua) y su inversa por bisección
export function fi(x) { const z = Math.abs(x); let p; if (z < 3) { let t = z, s = z; for (let k = 1; k < 120; k++) { t *= z * z / (2 * k + 1); s += t; if (t < 1e-17 * s) break; } p = .5 + s * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); } else { let f = 0; for (let k = 60; k >= 1; k--) f = k / (z + f); p = 1 - Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) / (z + f); } return x < 0 ? 1 - p : p; }
export function fiInv(p) { if (!(p > 0 && p < 1)) return p <= 0 ? -Infinity : Infinity; let a = -9, b = 9; for (let i = 0; i < 70; i++) { const m = (a + b) / 2; if (fi(m) < p) a = m; else b = m; } return (a + b) / 2; }
export function momentos(r) { const m = media(r), n = r.length; let a = 0, b = 0, c = 0; for (const x of r) { const d = x - m; a += d * d; b += d ** 3; c += d ** 4; } a /= n; return { n, media: m, desv: Math.sqrt(a * n / (n - 1)), sesgo: a ? b / n / a ** 1.5 : 0, curtosis: a ? c / n / a ** 2 : 3 }; }
// Sharpe por periodo. Sortino divide entre la caída bajo el objetivo, contando todos los periodos
export const sharpe = r => { const d = desv(r); return d > 0 ? media(r) / d : null; };
export const sortino = (r, objetivo = 0) => { const d = Math.sqrt(media(r.map(x => Math.min(0, x - objetivo) ** 2))); return d > 0 ? (media(r) - objetivo) / d : null; };
// Varianza de largo plazo (Newey-West): si un mes se parece al anterior, hay menos información de la que parece. q crece con la muestra
export function larga(r, q = Math.floor(4 * (r.length / 100) ** (2 / 9))) { const m = media(r), n = r.length, g = k => { let t = 0; for (let i = k; i < n; i++) t += (r[i] - m) * (r[i - k] - m); return t / n; }; let v = g(0); for (let k = 1; k <= Math.min(q, n - 1); k++) v += 2 * (1 - k / (q + 1)) * g(k); return Math.max(v, 1e-300); }
// Al año: no se multiplica por raíz de 12 sin más (Lo, 2002). Usa la varianza de largo plazo
export const sharpeAnual = (r, porAnio) => media(r) * Math.sqrt(porAnio) / Math.sqrt(larga(r));
export const errorMedia = r => Math.sqrt(larga(r) / r.length);
// Probabilidad de que el Sharpe verdadero supere a uno de referencia (Bailey y López de Prado)
export function psr(r, ref = 0) { const { n, sesgo, curtosis } = momentos(r), s = sharpe(r); if (s == null) return null; const v = 1 - sesgo * s + (curtosis - 1) / 4 * s * s; return v > 0 ? fi((s - ref) * Math.sqrt(n - 1) / Math.sqrt(v)) : null; }
// El mejor Sharpe que saldría de N intentos sin ninguna habilidad. vs: los Sharpe de todos los intentos, también los descartados
export function mejorPorAzar(vs) { const N = vs.length; if (N < 2) return 0; const g = .5772156649015329; return Math.sqrt(varianza(vs)) * ((1 - g) * fiInv(1 - 1 / N) + g * fiInv(1 - 1 / (N * Math.E))); }
export const dsr = (r, vs) => psr(r, mejorPorAzar(vs));
// Cuántos periodos harían falta para notar una ventaja de ese tamaño, con esta variación. alfa: de una cola; potencia: qué tan seguido la notaría si existe
export const periodos = (ventaja, r, { alfa = .05, potencia = .8 } = {}) => ventaja > 0 ? Math.ceil(larga(r) * ((fiInv(1 - alfa) + fiInv(potencia)) / ventaja) ** 2) : Infinity;

// Probabilidad de sobreajuste (CSCV): parte el tiempo en bloques, elige la mejor en una mitad y mira en qué lugar queda en la otra. M[estrategia][periodo]
export function sobreajuste(M, bloques = 10) {
  const N = M.length, T = M[0].length, S = bloques - bloques % 2, w = Math.floor(T / S); if (N < 2 || w < 2) return null; const A = M.map(r => Array.from({ length: S }, (_, b) => { let a = 0, c = 0; for (let t = b * w; t < (b + 1) * w; t++) { a += r[t]; c += r[t] * r[t]; } return [a, c]; })), n = w * S / 2, sh = (a, c) => { const v = c / n - (a / n) ** 2; return v > 1e-18 ? a / n / Math.sqrt(v) : 0; };
  let malas = 0, total = 0, pierde = 0; for (let m = 0; m < 1 << S; m++) { let k = 0; for (let b = 0; b < S; b++) k += m >> b & 1; if (k !== S / 2) continue; let mejor = -Infinity, id = 0; const fuera = []; for (let i = 0; i < N; i++) { let a = 0, c = 0, x = 0, y = 0; for (let b = 0; b < S; b++) if (m >> b & 1) { a += A[i][b][0]; c += A[i][b][1]; } else { x += A[i][b][0]; y += A[i][b][1]; } const s = sh(a, c); fuera.push(sh(x, y)); if (s > mejor) { mejor = s; id = i; } } let lugar = 1; for (const f of fuera) if (f < fuera[id]) lugar++; if (lugar / (N + 1) <= .5) malas++; if (fuera[id] < 0) pierde++; total++; }
  return { pbo: malas / total, pierdeFuera: pierde / total, cortes: total };
}
// Remuestreo por bloques de largo al azar (Politis y Romano). Un solo orden para todas las series: conserva su parecido
export function orden(T, largo, u) { const o = new Int32Array(T); let i = Math.floor(u() * T); for (let t = 0; t < T; t++) { o[t] = i; i = u() < 1 / largo ? Math.floor(u() * T) : (i + 1) % T; } return o; }
// ¿Cuáles ganan de verdad, contando que se probaron todas? Romano y Wolf (2005), por pasos. Devuelve p ajustada por estrategia (una cola)
export function varias(M, { repite = 1000, largo, semilla = 1 } = {}) {
  const N = M.length, T = M[0].length, u = azar(semilla), L = largo || Math.max(2, Math.round(T ** (1 / 3))), m = M.map(media), e = M.map(r => Math.sqrt(larga(r) / T)), t = m.map((x, i) => x / e[i]), B = []; for (let b = 0; b < repite; b++) { const o = orden(T, L, u); B.push(M.map((r, i) => { let s = 0; for (let k = 0; k < T; k++) s += r[o[k]]; return (s / T - m[i]) / e[i]; })); }
  const q = t.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]), p = Array(N); let antes = 0; for (let k = 0; k < N; k++) { const resto = q.slice(k).map(x => x[1]); let c = 0; for (const z of B) { let mx = -Infinity; for (const i of resto) if (z[i] > mx) mx = z[i]; if (mx >= q[k][0]) c++; } antes = Math.max(antes, (c + 1) / (repite + 1)); p[q[k][1]] = antes; } return { p, t, largo: L };
}
// Intervalo de la media por remuestreo de bloques
export function intervalo(r, { nivel = .95, repite = 2000, largo, semilla = 1 } = {}) { const T = r.length, u = azar(semilla), L = largo || Math.max(2, Math.round(T ** (1 / 3))), l = []; for (let b = 0; b < repite; b++) { const o = orden(T, L, u); let s = 0; for (let k = 0; k < T; k++) s += r[o[k]]; l.push(s / T); } l.sort((a, b) => a - b); return [l[Math.floor((1 - nivel) / 2 * repite)], l[Math.ceil((1 + nivel) / 2 * repite) - 1]]; }
// Caída máxima y cuánto tardó en recuperarse, sobre rendimientos por periodo
export function caida(r) { let v = 1, pico = 1, peor = 0, desde = 0, i0 = 0, fin = null, abierta = false, lugar = [0, 0]; r.forEach((x, i) => { v *= 1 + x; if (v >= pico) { if (abierta && fin == null) { fin = i + 1; } pico = v; i0 = i + 1; } else if (v / pico - 1 < peor) { peor = v / pico - 1; lugar = [i0, i + 1]; abierta = true; fin = null; } }); return { peor, pico: lugar[0], valle: lugar[1], recuperada: fin, periodosBajando: lugar[1] - lugar[0], periodosRecuperando: fin == null ? null : fin - lugar[1] }; }
