// Casos reservados nuevos, escritos después de leer solo la documentación de f8bf420 / 603d648, antes de ver su código
import { real, dia, estado } from './referencia.mjs';
const M = l => new Map(l.map(e => [e.id, e])), I = (c, m, f = '2026-02-01') => ({ hace: 'inicial', c, m, f }), R = (ref, d = 0) => ({ hace: 'registra', ref, d }), S = { hace: 'separa' }, U = { hace: 'une' };
const g = (id, f, m, c, desc) => ({ id, f, t: 'gasto', m, c, desc }), i = (id, f, m, c, desc) => ({ id, f, t: 'ingreso', m, c, desc }), tr = (id, f, m, c, a, desc = 'TRASPASO') => ({ id, f, t: 'transfer', m, c, a, desc });
const ini = [I('nu', 2000000), I('banorte', 5000000), I('efe', 800000), I('bbva', 0), I('gbm', 3000000)], INI = { nu: 2000000, banorte: 5000000, efe: 800000, bbva: 0, gbm: 3000000 };
export const CASOS = []; const caso = (n, w, pasos) => CASOS.push({ n, mundo: M(w), pasos: [...ini, ...pasos] }), A = (w, c, f, d = 0) => ({ hace: 'ajusta', c, f, real: real(M(w), INI[c], c, f), d });
const g1 = g('a', '2026-02-05', 5500, 'nu', 'CAFE'), g2 = { ...g1, id: 'b' }, g3 = { ...g1, id: 'c' }, t1 = tr('t', '2026-02-06', 90000, 'banorte', 'nu'), t2 = { ...t1, id: 'u' }, n1 = i('n', '2026-02-07', 150000, 'banorte', 'NOMINA'), n2 = { ...n1, id: 'o' };
// Dos compras legítimas iguales, una en cada equipo: deben quedar las dos
caso('dos gastos legítimos idénticos, uno por equipo', [g1, g2], [S, R('a', 0), R('b', 1), U]);
caso('dos transferencias legítimas idénticas, una por equipo', [t1, t2], [S, R('t', 0), R('u', 1), U]);
caso('dos ingresos legítimos idénticos, uno por equipo', [n1, n2], [S, R('n', 0), R('o', 1), U]);
caso('cada equipo anota las dos compras iguales: quedan dos, no cuatro', [g1, g2], [S, R('a', 0), R('b', 0), R('a', 1), R('b', 1), U]);
caso('un equipo anota dos iguales y el otro solo una de ellas', [g1, g2], [S, R('a', 0), R('b', 0), R('b', 1), U]);
caso('tres iguales: una común y una propia en cada equipo', [g1, g2, g3], [S, R('a', 0), R('b', 0), R('a', 1), R('c', 1), U]);
caso('mismo ingreso en los dos equipos', [n1], [S, R('n', 0), R('n', 1), U]);
caso('misma transferencia en los dos equipos', [t1], [S, R('t', 0), R('t', 1), U]);
const rd = { id: 'r', f: '2026-02-08', t: 'rend', m: 3100, c: 'nu', desc: 'RENDIMIENTO' }, rb = { id: 'rb', f: '2026-02-09', t: 'reembolso', m: 8800, c: 'nu', desc: 'DEVOLUCION' }, cp = { id: 'k', f: '2026-02-10', t: 'compra', m: 200000, fee: 500, c: 'gbm', tk: 'AAA', q: 2, desc: 'Compra' }, vt = { id: 'v', f: '2026-02-12', t: 'venta', m: 90000, fee: 250, c: 'gbm', tk: 'AAA', q: 1, desc: 'Venta' }, ca = { id: 'x', f: '2026-02-10', t: 'cambio', m: 360000, usd: 20000, c: 'gbm', desc: 'Cambio' };
caso('mismo rendimiento en los dos equipos', [rd], [S, R('r', 0), R('r', 1), U]);
caso('misma devolución en los dos equipos', [rb], [S, R('r' + 'b', 0), R('rb', 1), U]);
caso('misma compra de títulos en los dos equipos', [cp], [S, R('k', 0), R('k', 1), U]);
caso('misma venta de títulos en los dos equipos', [cp, vt], [R('k'), S, R('v', 0), R('v', 1), U]);
caso('mismo cambio a dólares en los dos equipos', [ca], [S, R('x', 0), R('x', 1), U]);
const pt = tr('p', '2026-02-18', 40000, 'banorte', 'bbva', 'PAGO TARJETA'); caso('mismo pago de tarjeta a mano en los dos equipos', [pt], [S, R('p', 0), R('p', 1), U]);
// Duplicado y ajuste
{ const w = [g('a', '2026-02-05', 70000, 'nu', 'RENTA'), g('b', '2026-02-06', 20000, 'nu', 'LUZ')];
  caso('ajuste antes de separarse; los dos anotan el gasto que faltaba', w, [A(w, 'nu', '2026-02-10'), S, R('a', 0), R('a', 1), U]);
  caso('ajuste en un equipo, los dos anotan después el mismo gasto', w, [S, A(w, 'nu', '2026-02-10'), R('a', 0), R('a', 1), U]);
  caso('ajuste en los dos equipos y cada uno anota un gasto distinto', w, [S, A(w, 'nu', '2026-02-10'), A(w, 'nu', '2026-02-10', 1), R('a', 0), R('b', 1), U]);
  caso('ajuste en los dos equipos y los dos anotan todo', w, [S, A(w, 'nu', '2026-02-10'), A(w, 'nu', '2026-02-10', 1), R('a', 0), R('b', 0), R('a', 1), R('b', 1), U]); }
{ const w = [g('a', '2026-02-09', 40000, 'efe', 'X'), i('n', '2026-02-09', 70000, 'efe', 'Y')];
  caso('ajuste +300 del mismo día que esconde +700 y -400', w, [A(w, 'efe', '2026-02-09'), R('n'), R('a')]); caso('igual, primero el gasto', w, [A(w, 'efe', '2026-02-09'), R('a'), R('n')]);
  const z = [...w, g('z', '2026-02-10', 40000, 'efe', 'X')]; caso('ajuste y después un gasto igual de un día posterior: no lo toca', z, [A(w, 'efe', '2026-02-09'), R('z')]); }
// Transferencia con ajustes en los dos lados
{ const w = [t1, g('q', '2026-02-05', 12000, 'nu', 'SUPER')]; const aa = [A(w, 'nu', '2026-02-10'), A(w, 'banorte', '2026-02-10')];
  caso('transferencia que explica los dos ajustes', w, [...aa, R('t'), R('q')]); caso('y luego se borra la transferencia: regresan los dos ajustes', w, [...aa, R('t'), R('q'), { hace: 'borra', ref: 't' }]);
  caso('los dos equipos anotan esa transferencia', w, [...aa, S, R('t', 0), R('t', 1), U]);
  caso('un ajuste antes y otro después de la fecha de la transferencia', w, [A(w, 'nu', '2026-02-10'), A(w, 'banorte', '2026-02-04'), R('t')]); }
// Importación en un equipo, mano en el otro
{ const w = [n1, t1, g('q', '2026-02-05', 12000, 'banorte', 'SUPER')], e = (c, d) => ({ hace: 'importa', c, filas: estado(M(w), c, '2026-02-01', '2026-02-28'), d });
  caso('todo a mano en un equipo y estado de cuenta en el otro', w, [S, R('n', 0), R('t', 0), R('q', 0), e('banorte', 1), U]); caso('cada equipo importa un banco', w, [S, e('banorte', 0), e('nu', 1), U]); caso('los dos equipos importan los dos bancos', w, [S, e('banorte', 0), e('nu', 0), e('nu', 1), e('banorte', 1), U]);
  caso('a mano en un equipo; el otro importa los dos bancos', w, [S, R('t', 0), e('nu', 1), e('banorte', 1), U]); }
// Rondas sucesivas: lo contestado no vuelve a pasar
caso('dos rondas de desconexión con compras iguales', [g1, g2, g3], [S, R('a', 0), R('b', 1), U, S, R('c', 1), U]);
caso('tercera ronda: se repite una ya resuelta', [g1, g2], [S, R('a', 0), R('a', 1), U, S, R('b', 0), R('b', 1), U]);
// Historias al azar con montos REPETIDOS a propósito, a mano, dos equipos y anotaciones dobles
export function azar(k) { let n = k * 104729 + 7; const r = () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }, q = m => Math.floor(r() * m), F = x => dia('2026-02-01', x), w = []; const mo = [5500, 12000, 30000, 90000];
  for (let j = 0; j < 8 + q(12); j++) { const f = F(1 + q(20)), c = ['nu', 'banorte', 'efe'][q(3)], m = mo[q(4)], d = ['CAFE', 'SUPER', 'GAS'][q(3)], z = q(10); w.push(z < 6 ? g('e' + j, f, m, c, d) : z < 8 ? i('e' + j, f, m, c, 'PAGO') : tr('e' + j, f, m, c, c === 'nu' ? 'banorte' : 'nu')); }
  const pasos = [...ini]; let sep = false, hechos = new Set(); for (let s = 4; s <= 24; s += 4) { if (!sep && r() < .6) { pasos.push(S); sep = true; } for (const e of w) if (e.f <= F(s) && !hechos.has(e.id) && r() < .6) { hechos.add(e.id); const d = sep ? q(2) : 0; pasos.push(R(e.id, d)); if (sep && r() < .35) pasos.push(R(e.id, 1 - d)); } if (r() < .35) pasos.push(A(w, ['nu', 'banorte', 'efe'][q(3)], F(s), sep ? q(2) : 0)); if (sep && r() < .6) { pasos.push(U); sep = false; } } if (sep) pasos.push(U); return { n: 'azar ' + k, mundo: M(w), pasos, azar: true }; }
