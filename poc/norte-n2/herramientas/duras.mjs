// Pruebas duras sobre la base principal, partiendo de la historia ya cargada. Cada caso termina comparado contra la corrida limpia.
import fs from 'node:fs'; import { E } from './config.mjs'; import { corre, D0 } from './local.mjs';
const DIA = 864e5, limpia = JSON.parse(fs.readFileSync(E + 'ensayo.json')).find(x => x.b === 'principal'), une = (r, p) => p.huella + JSON.stringify(r.met.find(m => m.n === p.n)), ref = Object.fromEntries(limpia.pub.map(p => [p.n, une(limpia, p)])), semillas = +(process.argv[2] ?? 24);
await corre('principal', { hasta: D0 + DIA - 1, dir: 'dia0' });
const base = { de: 'dia0', desde: D0 + DIA };
const casos = [...Array.from({ length: semillas }, (_, i) => [`muertes al azar ${i + 1}`, { ...base, env: { AZAR: String(i + 1) }, reintenta: i % 2 === 0 }, 7]),
  ...Array.from({ length: 6 }, (_, i) => [`muertes extremas ${i + 1}`, { ...base, env: { AZAR: String(200 + i), FUERZA: '12' } }, null]),
  ['carga inicial con muertes al azar', { env: { AZAR: '99', FUERZA: '0.3' } }, 7], ['una noche entera sin tareas programadas', { ...base, sinCron: t => Math.floor((t - D0) / DIA) === 3 }, 7],
  ['proveedor muerto desde la noche 2', { ...base, env: { MUERTA: '2' } }, 1]];
let mal = 0, agotados = 0, muertes = 0; const uno = async ([nom, x, esperadas], i) => {
  const r = await corre('principal', { ...x, dir: 'caso' + i }), iguales = r.pub.filter(p => une(r, p) === ref[p.n]).length, corto = r.uso.filter(u => { const c = r.cuenta[u.dia]; return c && (u.l < c.l || u.e < c.e); }).length, maxE = Math.max(...r.uso.map(u => u.e));
  const tope = r.errores.filter(e => e.res === 'pausa por cuota').length, det = r.estado.find(e => e.k === 5)?.v, ok = iguales === r.pub.length && (esperadas === null || iguales === esperadas) && !corto && !r.alarmasTrasCierre; const agoto = !ok && iguales === r.pub.length && !corto && !r.alarmasTrasCierre && r.noches.filter(n => n.etapa === 'fallida').length === 7 - r.pub.length; agotados += agoto; mal += !ok && !agoto; muertes += r.muertes;
  if (!ok || !/azar \d/.test(nom)) console.dir([ok ? 'BIEN' : agoto ? 'AGOTÓ REINTENTOS, sin error' : 'MAL ', nom, { publicadas: r.pub.length, iguales, muertes: r.muertes, diasMalContados: corto, maxEscrituras: maxE, pausas: tope, detenida: det, alarmasTrasCierre: r.alarmasTrasCierre, noches: r.noches.map(n => n.etapa[0]).join('') }], { breakLength: Infinity });
  if (!ok && !agoto) for (const e of r.errores.slice(-4)) console.log('   ', JSON.stringify(e));
  fs.rmSync(E + 'bases/caso' + i, { recursive: true, force: true }); };
const cola = casos.map((c, i) => [c, i]); await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await uno(...cola.shift()); }));
console.log(`${casos.length - mal - agotados} de ${casos.length} casos bien, ${agotados} agotaron reintentos sin error, ${mal} mal; ${muertes} muertes provocadas`); process.exit(mal ? 1 : 0);
