// Ensayo local (simulador oficial): corre cada escenario y muestra resultado y filas leídas/escritas.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { arma, CORRIDAS, esquema, HISTORIA, universo, RONDAS, TODOS } from './arma.mjs';
const A = arma(); console.log(A.tam);
const base = { modules: true, compatibilityDate: '2026-12-01' }, todos = RONDAS[process.argv[2]] ?? TODOS, M0 = Math.floor(Date.UTC(2026, 11, 28) / 6e4);
const mf = new Miniflare(convertV4MiniflareOptions({ workers: [
  ...todos.map(([n, vs, paso]) => ({ ...base, name: n, modules: [{ type: 'ESModule', path: 'worker.js', contents: A.worker }],
    bindings: { ESCENARIO: n, VARIANTES: vs, PASO: String(paso), M0: String(M0), EXTERNO: 'https://registry.npmjs.org/knex', ...A.secretos },
    d1Databases: { REAL: 'real', HIST: 'hist' }, serviceBindings: { PROVEEDOR: 'proveedor' }, durableObjects: n === 'objeto' ? { OBJ: { className: 'Nocturno', useSQLite: true } } : {} })),
  { ...base, name: 'proveedor', modules: [{ type: 'ESModule', path: 'proveedor.js', contents: A.proveedor }, ...Object.entries(A.modulos).map(([p, c]) => ({ type: 'Data', path: p.slice(2), contents: c }))] }] }));
const real = await mf.getD1Database('REAL', todos[0][0]), hist = await mf.getD1Database('HIST', todos[0][0]);
for (const d of [real, hist]) for (const s of (esquema + ';' + CORRIDAS).split(';')) if (s.trim()) await d.prepare(s).run();
const t = A.modulos['./a.json.bin'].toString();
console.log('universo', (await real.prepare(universo()).bind(t, 1500).run()).meta.rows_written, (await hist.prepare(universo()).bind(t, 100).run()).meta.rows_written, 'historia', (await hist.prepare(HISTORIA).bind(t).run()).meta.rows_written);
await hist.prepare(`INSERT INTO sesiones VALUES (251, '2026-12-25', 11500, 'simulado', '')`).run();
for (const [n, , paso] of todos) { const w = await mf.getWorker(n); for (let i = 0; i < (n === 'partes' ? 11 : 6); i++) await w.scheduled({ scheduledTime: new Date((M0 + i * paso) * 6e4), cron: '* * * * *' }); }
for (const r of (await real.prepare('SELECT esc, var, fria, estado, fin - inicio ms, det FROM corridas').all()).results) console.log(Object.values(r).join(' | '));
console.log((await real.prepare('SELECT k, count(*) n, count(DISTINCT id) d FROM cierres GROUP BY k').all()).results, (await hist.prepare('SELECT count(*) n FROM metricas').all()).results);
await mf.dispose();
