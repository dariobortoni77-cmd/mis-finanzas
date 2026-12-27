// Autenticidad de lo que pasa por el depósito. GitHub solo guarda: si alguien roba su permiso puede cambiar archivos, pero no puede sellarlos.
// Un secreto que solo tienen el servicio y la bóveda da dos llaves, una por sentido. El sello cubre ruta, fecha y contenido: un archivo no se puede
// modificar, mover a otro nombre ni sustituir por una versión anterior. No oculta nada: el contenido es público o ya viene cifrado.
import { b64u, de64u } from './push.js'; import { aBytes } from './repo.js';
const S = crypto.subtle, enc = new TextEncoder(), memo = new Map();
export class Alterado extends Error { constructor(m) { super(m); this.tipo = 'alterado'; } }
export const secretoNuevo = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
function llave(secreto, de) { // de: 'servicio' o 'dispositivo'
  const k = de + secreto; if (!memo.has(k)) memo.set(k, (async () => { const s = de64u(secreto || ''); if (s.length < 32) throw new Error('falta el secreto del depósito'); return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('norte/' + de) }, await S.importKey('raw', s, 'HKDF', false, ['deriveKey']), { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']); })()); return memo.get(k);
}
const datos = (ruta, t, c) => enc.encode(`${ruta}\n${t}\n${c}`);
export async function autentica(secreto, de, ruta, x, t) { const c = JSON.stringify(x); return { v: 1, t, c, m: b64u(await S.sign('HMAC', await llave(secreto, de), datos(ruta, t, c))) }; }
// desde: fecha del último archivo aceptado de esa ruta
export async function verifica(secreto, de, ruta, j, ahora, desde = 0) {
  const k = await llave(secreto, de); let ok = false; try { ok = j?.v === 1 && Number.isInteger(j.t) && typeof j.c === 'string' && await S.verify('HMAC', k, de64u(j.m), datos(ruta, j.t, j.c)); } catch { /* formato dañado */ }
  if (!ok) throw new Alterado('Archivo no auténtico'); if (j.t < desde) throw new Alterado('Versión anterior'); if (j.t > ahora + 864e5) throw new Alterado('Fecha adelantada'); return { x: JSON.parse(j.c), t: j.t };
}
export const resumen256 = async x => [...new Uint8Array(await S.digest('SHA-256', aBytes(x)))].slice(0, 16).map(n => n.toString(16).padStart(2, '0')).join('');
