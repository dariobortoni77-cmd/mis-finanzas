// Fechas, topes y tareas programadas de las tres bases. D0 = día de carga (00:00 UTC); noches 1 a 7 en los días siguientes.
import { buildSync } from 'esbuild'; import fs from 'node:fs';
export const E = new URL('../estado/', import.meta.url).pathname; fs.mkdirSync(E, { recursive: true });
const src = new URL('../src/', import.meta.url).pathname, DIA = 864e5;
export const BASES = ['principal', 'fallas', 'crecimiento'], HORAS = { principal: 90, fallas: 150, crecimiento: 210 };
// Reparto fijo: la suma nunca pasa de 70% de cada cuota de la cuenta (100,000 escrituras, 5 millones de lecturas, 100,000 solicitudes, 13,000 GB-s, 5 GB)
export const TOPES = { principal: { l: 1e6, e: 2e4, sol: 6000, gbs: 600, bytes: 6e7 }, fallas: { l: 1e6, e: 2e4, sol: 6000, gbs: 600, bytes: 6e7 }, crecimiento: { l: 15e5, e: 3e4, sol: 6000, gbs: 600, bytes: 3e8 } };
export const config = (b, D0) => ({ D0, HORA: HORAS[b], CIERRE: D0 + 8 * DIA + 12 * 36e5, RITMO: 12000, TOPE: TOPES[b] });
export function crons(b, D0) { // de D0 a la noche 7, con día y mes. Principal: una expresión por mes; las otras, una combinada
  const m = {}; for (let i = 0; i <= 8; i++) { const d = new Date(D0 + i * DIA); (m[d.getUTCMonth() + 1] ??= []).push(d.getUTCDate()); }
  const h = HORAS[b] / 60 | 0, hs = `${h}-${h + 2}`, r = a => a.length > 1 ? `${a[0]}-${a.at(-1)}` : `${a[0]}`;
  if (b === 'principal') return Object.entries(m).map(([k, a]) => `30 ${hs} ${r(a)} ${k} *`);
  return [`30 ${hs} ${Object.values(m).map(r).join(',')} ${Object.keys(m).join(',')} *`];
}
export function toca(expr, t) { const d = new Date(t), v = [d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1]; return expr.split(' ').slice(0, 4).every((c, i) => c.split(',').some(x => { if (x === '*') return true; const [a, z] = x.split('-').map(Number); return v[i] >= a && v[i] <= (z ?? a); })); }
export function compila(b, ensayo) {
  const r = buildSync({ entryPoints: [src + (ensayo ? 'ensayo.js' : b + '.js')], alias: ensayo ? { servicio: src + b + '.js' } : {}, bundle: true, format: 'esm', write: false, external: ['cloudflare:*'], logLevel: 'warning' });
  return r.outputFiles[0].text;
}
