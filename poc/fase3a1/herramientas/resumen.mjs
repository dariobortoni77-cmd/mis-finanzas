// Une la analítica de Cloudflare (CPU real) con la bitácora de cada corrida. node herramientas/resumen.mjs [archivo]
import fs from 'node:fs'; import { RONDAS, TODOS } from './arma.mjs';
const { g, c } = JSON.parse(fs.readFileSync(process.argv[2] || new URL('../estado/medido.json', import.meta.url)));
const conf = Object.fromEntries(TODOS.map(e => [e[0], e])), q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.ceil(p * a.length) - 1)] : NaN, f = x => Number.isFinite(x) ? x.toFixed(1) : '-';
const filas = [], usados = new Set();
for (const x of g) {
  const t = Date.parse(x.t); let r = null; // corrida cuyo intervalo queda más cerca de la hora registrada
  for (const k of c) if (k.esc === x.s && !usados.has(k.n)) { const d = Math.min(Math.abs(k.inicio - t), Math.abs(k.fin - t)); if (d < 5000 && (!r || d < r.d)) r = { d, k }; }
  if (r && x.n === 1) usados.add(r.k.n);
  const e = conf[x.s], vs = e?.[1].split(','), m = Math.floor(t / 6e4);
  filas.push({ ...x, v: r?.k.var ?? (e ? vs[Math.floor(m / e[2]) % vs.length] : ''), fria: r ? r.k.fria : '?', completa: r ? JSON.parse(r.k.det).completa : undefined, sinBitacora: !r });
}
const tabla = (nom, a) => { const o = a.map(x => x.c).sort((x, y) => x - y), st = {}; for (const x of a) st[x.st] = (st[x.st] || 0) + x.n;
  console.log([nom.padEnd(26), 'n=' + String(a.reduce((s, x) => s + (x.muestra === 1 ? x.n : 1), 0)).padStart(3), 'P50', f(q(o, .5)), 'P90', f(q(o, .9)), 'P99', f(q(o, .99)), 'máx', f(o.at(-1)), '>10ms', a.filter(x => x.c > 10).length, JSON.stringify(st)].join('  ')); };
for (const s of [...Object.keys(conf), 'proveedor']) for (const v of new Set(filas.filter(x => x.s === s).map(x => x.v))) {
  const a = filas.filter(x => x.s === s && x.v === v); tabla(`${s} ${v}`, a); if (s === 'proveedor') continue;
  for (const [n, y] of [['   frío', 1], ['   caliente', 0], ['   sin bitácora', '?']]) { const b = a.filter(x => x.fria === y); if (b.length) tabla(n, b); }
}
console.log('grupos con más de 1 corrida:', g.filter(x => x.n > 1).length, '| muestreo distinto de 1:', g.filter(x => x.muestra !== 1).length);
const ret = c.map(k => k.inicio - k.prog).sort((a, b) => a - b); console.log('retraso ms  P50', q(ret, .5), 'P90', q(ret, .9), 'P99', q(ret, .99), 'máx', ret.at(-1), 'n', ret.length);
const rep = {}; for (const k of c) rep[k.esc + k.prog] = (rep[k.esc + k.prog] || 0) + 1; console.log('tareas repetidas en el mismo minuto:', Object.values(rep).filter(x => x > 1).length);
for (const e of Object.keys(conf)) { const m = c.filter(k => k.esc === e).map(k => k.prog / 6e4), p = conf[e][2]; if (m.length) console.log(' ', e, 'corridas', m.length, 'esperadas', (Math.max(...m) - Math.min(...m)) / p + 1, 'errores', c.filter(k => k.esc === e && k.estado !== 'ok').length); }
let l = 0, w = 0; for (const k of c) { const d = JSON.parse(k.det); for (const z of [d.d1, d.c, d.r]) if (z?.l) { l += z.l; w += z.e; } } console.log('D1 en corridas: leídas', l, 'escritas', w);
