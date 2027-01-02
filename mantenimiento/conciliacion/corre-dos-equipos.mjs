// node corre.mjs <adaptador> [cuantas al azar]. Cada caso: bien · pregunta (no coincide, pero dejó la duda a la vista) · callado (no coincide y no avisa)
import { CASOS, azar } from './casos-dos-equipos.mjs'; import { espera } from './referencia.mjs'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { crea } = await import(pathToFileURL(resolve(process.argv[2]))), N = +(process.argv[3] || 0), cuenta = { bien: 0, pregunta: 0, callado: 0, error: 0 }, az = { bien: 0, pregunta: 0, callado: 0, error: 0 }; let preguntas = 0;
const compara = (q, e) => { const d = []; for (const k of ['saldo', 'provisional', 'pendiente', 'gasto', 'ingreso', 'titulos']) for (const c of new Set([...Object.keys(e[k]), ...Object.keys(q[k] || {})])) { if (q[k] === undefined) continue; const a = q[k][c] || 0, b = e[k][c] || 0; if (Math.abs(a - b) > 1e-6) d.push(`${k}.${c}: ${a / 100} en vez de ${b / 100}`); } return d; };
for (const c of [...CASOS, ...Array.from({ length: N }, (_, i) => azar(i + +(process.env.DESDE || 1)))]) {
  let r, det = []; try { const n = crea(c); for (const p of c.pasos) n.paso(p); const q = n.lee(); preguntas += q.preguntas || 0; det = compara(q, espera(c.mundo, c.pasos)); if (c.avisoCierre && q.avisoCierre === false) det.push('no avisa que el mes cerrado cambió'); r = !det.length ? 'bien' : q.dudas > 0 ? 'pregunta' : 'callado'; } catch (e) { r = 'error'; det = [e.stack.split('\n').slice(0, 3).join(' ')]; }
  (c.azar ? az : cuenta)[r]++; if (r !== 'bien' && (!c.azar || process.argv[4])) console.log(`${r.toUpperCase()} · ${c.n}\n   ${det.slice(0, 4).join('\n   ')}`);
}
console.log('casos', cuenta, N ? 'azar' : '', N ? az : '', 'preguntas', preguntas);
