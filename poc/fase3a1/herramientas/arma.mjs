// Compila los Workers y genera los archivos ficticios. Todo queda en estado/, fuera del repositorio.
import { buildSync } from 'esbuild'; import fs from 'node:fs'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
import { sesion } from '../../fase3a/herramientas/proveedor.mjs';
export const E = new URL('../estado/', import.meta.url).pathname; fs.mkdirSync(E, { recursive: true });
const src = new URL('../src/', import.meta.url).pathname;
export function arma() {
  const a = sesion('2026-12-28'), j = JSON.parse(a);
  const b = JSON.stringify({ ...j, results: j.results.concat(j.results.slice(0, 5000).map(r => ({ ...r, T: 'Y' + r.T.slice(1) }))) });
  const inc = JSON.stringify({ ...j, results: j.results.slice(0, 4000) }), z = x => zlib.gzipSync(x, { level: 6 });
  const modulos = { './a.json.bin': Buffer.from(a), './a.json.gz.bin': z(a), './b.json.gz.bin': z(b), './incompleta.json.gz.bin': z(inc) };
  buildSync({ entryPoints: [src + 'proveedor.js', src + 'worker.js'], bundle: true, format: 'esm', outdir: E, loader: { '.sql': 'text' }, external: ['cloudflare:*', '*.bin'], logLevel: 'warning' });
  const x = b => Buffer.from(b).toString('base64url'), ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const secretos = { LLAVE: x(crypto.randomBytes(32)), PUSH_SUS: JSON.stringify({ endpoint: 'https://aviso.invalid/x', keys: { p256dh: x(ua.getPublicKey()), auth: x(crypto.randomBytes(16)) } }),
    VAPID_JWK: JSON.stringify(crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' })) };
  return { proveedor: fs.readFileSync(E + 'proveedor.js', 'utf8'), worker: fs.readFileSync(E + 'worker.js', 'utf8'), modulos, secretos, tam: Object.fromEntries(Object.entries(modulos).map(([k, v]) => [k, v.length]).concat([['b', b.length]])) };
}
export const CORRIDAS = 'CREATE TABLE IF NOT EXISTS corridas (n INTEGER PRIMARY KEY, esc TEXT, var TEXT, m INTEGER, prog INTEGER, inicio INTEGER, fin INTEGER, fria INTEGER, estado TEXT, det TEXT); CREATE TABLE IF NOT EXISTS partes (fecha TEXT, p INTEGER, n INTEGER, PRIMARY KEY (fecha, p))';
export const esquema = fs.readFileSync(new URL('../../fase3a/esquema.sql', import.meta.url), 'utf8');
export const HISTORIA = fs.readFileSync(src + 'worker.js', 'utf8').match(/HISTORIA = `([^`]+)`/)[1];
export const universo = n => fs.readFileSync(new URL('../../fase3a/src/sql.js', import.meta.url), 'utf8').match(/UNIVERSO = `([^`]+)`/)[1];
// Escenarios: [nombre, variantes, cada cuántos minutos, D1]
export const RONDAS = {
  1: [['control', 'x', 1], ['mover', 'a.gz,b.gz', 1], ['interpretar', 'a.gz', 1], ['carga', 'a.gz,a.gz,b.gz', 2], ['noche', 'a.gz', 2]],
  2: [['externo', 'x', 1], ['mitad', 'm2,m4', 1], ['aviso', 'x', 1], ['objeto', 'a.gz,a.gz,a.gz,quema', 2], ['quema', '2e7,5e7,1e8,3e8', 1]],
  3: [['fallas', 'danada,incompleta,500,festivo', 1]],
  4: [['partes', 'x', 1], ['objeto', 'escala', 5]]
};
export const TODOS = Object.values(RONDAS).flat().filter((e, i, l) => l.findIndex(x => x[0] === e[0]) === i);
