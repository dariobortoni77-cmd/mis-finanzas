// Calibración de la prueba principal (¿el radar ordena bien?). Crea mundos donde se SABE si la calidad paga y cuenta qué concluye el evaluador.
// Uso: node tools/lab-orden.mjs [mundos] [ventaja anual de la calidad] [primera semilla] [quiebras: 1 o 0]
import { world } from '../js/lab/mundo.js';
import { index, view, shift } from '../js/lab/datos.js';
import { scan } from '../js/lab/radar.js';
import { STRATEGIES } from '../js/lab/reglas.js';
import * as Re from '../js/lab/registro.js';
import { judgeOrder } from '../js/lab/evaluacion.js';
const [N = 10, edge = 0, seed0 = 1000, trouble = 0] = process.argv.slice(2).map(Number), out = [], S = { compuesta: STRATEGIES.compuesta };
for (let i = 0; i < N; i++) {
  const ix = index(world({ n: 90, seed: seed0 + i, edge, from: '2020-01-06', to: '2026-12-24', crash: null, docs: false, trouble: !!trouble })), A = '2021-06-28', lab = Re.create(A, { strategies: S });
  for (let d = A; d < '2026-12-20'; d = shift(d, 92)) Re.saveScan(lab, scan(view(ix, d), { strategies: S, sample: 0 }));
  const at = m => judgeOrder(lab, ix, shift(A, Math.ceil((m + 3) * 30.44) + 1)), a = at(36), b = at(60);
  out.push({ v36: a.verdict, v60: b.verdict, order: b.t.mean, sd: b.t.se * Math.sqrt(b.t.n), n: b.t.n, top: b.top });
}
const c = k => out.reduce((m, r) => ({ ...m, [r[k]]: (m[r[k]] || 0) + 1 }), {}), avg = k => out.reduce((t, r) => t + r[k], 0) / N;
console.log(JSON.stringify({ mundos: N, ventaja: edge, quiebras: trouble, a36: c('v36'), a60: c('v60'), alguna: { aporta: out.filter(r => [r.v36, r.v60].includes('aporta')).length, resta: out.filter(r => [r.v36, r.v60].includes('resta')).length }, arriba_menos_abajo: +avg('order').toFixed(3), desv: +avg('sd').toFixed(3), periodos: avg('n'), top: +avg('top').toFixed(4) }));
