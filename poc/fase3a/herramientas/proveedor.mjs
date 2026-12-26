// Proveedor SIMULADO: mismo formato que el resumen diario del mercado, con precios inventados y símbolos falsos.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const N = 11500, DIA = 864e5;
const rnd = s => { let t = s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const norm = s => Math.sqrt(-2 * Math.log(rnd(s) + 1e-12)) * Math.cos(6.283185 * rnd(s ^ 0x5bd1e995));
const nom = i => 'X' + String(i).padStart(5, '0');
const base = Array.from({ length: N }, (_, i) => ({ p: 4 + 300 * rnd(i) ** 3, mu: (rnd(i + 5e5) - 0.45) * 0.0012, sg: 0.007 + 0.03 * rnd(i + 9e5), v: Math.exp(6 + 11 * rnd(i + 2e6)) }));
// precio cerrado = f(día): permite pedir cualquier fecha sin guardar estado.
const precio = (b, i, k) => b.p * Math.exp(b.mu * k + b.sg * (6 * Math.sin(k / 37 + i) + 3 * Math.sin(k / 11 + 2 * i)) + b.sg * 0.8 * norm(i * 7919 + k));
export const dia = f => Math.floor(Date.parse(f + 'T00:00:00Z') / DIA);
export const modo = { tipo: 'normal', veces: 0, plano: false }, vistos = [], avisos = [];
export function sesion(f, extra = {}) {
  const k = dia(f) - 20000, r = [];
  for (let i = 0; i < N; i++) { const b = modo.plano ? { ...base[i], mu: -0.001 } : base[i], c = precio(b, i, k), o = c * (1 + b.sg * 0.3 * norm(i * 31 + k)), m = extra[nom(i)] ?? 1;
    r.push({ T: nom(i), v: Math.round(b.v * Math.exp(0.4 * norm(i * 13 + k))), vw: +((c + o) / 2 * m).toFixed(4), o: +(o * m).toFixed(4), c: +(c * m).toFixed(4), h: +(Math.max(o, c) * 1.004 * m).toFixed(4), l: +(Math.min(o, c) * 0.996 * m).toFixed(4), t: Date.parse(f + 'T21:00:00Z'), n: 100 + i }); }
  return JSON.stringify({ queryCount: N, resultsCount: N, adjusted: true, results: r, status: 'OK', request_id: 'simulado', count: N });
}
let memo = {};
export const servidor = marcos => http.createServer(async (q, s) => {
  const cuerpo = []; for await (const c of q) cuerpo.push(c);
  vistos.push({ url: q.url, metodo: q.method, bytes: Buffer.concat(cuerpo).length });
  if (q.url === '/nada') return s.end('{}');
  if (q.url.startsWith('/push')) { avisos.push({ cab: q.headers, cuerpo: Buffer.concat(cuerpo) }); s.statusCode = 201; return s.end(); }
  if (q.url.startsWith('/frame/')) return s.end(fs.readFileSync(path.join(marcos, path.basename(q.url) + '.json')));
  const f = q.url.match(/\d{4}-\d\d-\d\d/)[0], m = modo.tipo;
  if (m === '500' || (m === 'intermitente' && modo.veces-- > 0)) { s.statusCode = 500; return s.end('x'); }
  if (m === '403') { s.statusCode = 403; return s.end('x'); }
  if (m === 'festivo') return s.end('{"resultsCount":0,"status":"OK"}');
  const key = f + m + modo.plano; const t = memo[key] ??= sesion(f, m === 'salto' ? { [modo.sym]: 3 } : {});
  if (Object.keys(memo).length > 3) memo = { [key]: t };
  if (m === 'danada') return s.end(t.slice(0, 9e5));
  if (m === 'incompleta') { const j = JSON.parse(t); j.results.length = 4000; return s.end(JSON.stringify(j)); }
  s.end(t);
});
