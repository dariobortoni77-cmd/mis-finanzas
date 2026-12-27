// ¿Se puede confiar en el evaluador? Crea mundos ficticios donde se SABE si hay habilidad y cuenta cuántas veces acierta.
// Uso: node tools/lab-calibracion.mjs [mundos] [ventaja anual de la calidad] [primera semilla]
import { world } from '../js/lab/mundo.js';
import { index, view, days, shift } from '../js/lab/datos.js';
import { scan } from '../js/lab/radar.js';
import * as Re from '../js/lab/registro.js';
import { rows, judge, measured, tTest } from '../js/lab/evaluacion.js';
const [N = 10, edge = 0, seed0 = 100] = process.argv.slice(2).map(Number), out = [];
for (let i = 0; i < N; i++) {
  const w = world({ n: 90, seed: seed0 + i, edge, from: '2016-01-04', to: '2026-12-24', crash: null, docs: false }), ix = index(w), lab = Re.create('2017-06-28');
  for (let y = 2017; y <= 2026; y++) for (let m = 1; m <= 12; m += 1) { const d = `${y}-${String(m).padStart(2, '0')}-28`; if (d < '2017-06-28' || d > '2026-12-20') continue; Re.saveScan(lab, scan(view(ix, d), { past: Re.past(lab, d) })); }
  const T = '2026-12-24', rs = rows(lab, ix, T), main = rs.filter(r => r.i.strategy === 'compuesta'), verd = [];
  for (const m of [36, 60]) { const at = shift('2017-06-28', Math.ceil((m + 12) * 30.44) + 1), r2 = rows(lab, ix, at); verd.push(judge(lab, ix, at, { rs: r2 }).verdict); }
  // Método ingenuo: revisar cada trimestre contra el S&P 500, idea por idea, y festejar la primera vez que p < 0.05
  let naive = false; for (let q = shift('2018-09-30', 0); q < T; q = shift(q, 91)) { const l = main.filter(r => r.i.group === 'hoy' && measured(r) && shift(r.i.date, 365) <= q).map(r => r.o.vs.sp); if (l.length > 5) { const t = tTest(l); if (t.p < .05 && t.mean > 0) naive = true; } }
  const j = judge(lab, ix, T, { rs }); out.push({ seed: seed0 + i, verd, naive, n: j.n, diff: j.diff, blocks: j.blocks, final: j.verdict });
}
console.log(JSON.stringify(out));
