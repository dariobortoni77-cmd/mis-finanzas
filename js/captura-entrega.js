// Cómo entra a Norte lo que juntó el atajo: pegando o eligiendo el archivo. Los dos pasos ocurren en el dispositivo; nada viaja por internet.
import { recibe, listas, lee, MAX } from './captura.js';
export const RECIBIDO = 'norte-recibido'; // sin datos: le dice al atajo que ya puede vaciar lo entregado. Si nunca le llega, el atajo no borra nada
// Debe llamarse desde un toque: el iPhone pide permiso para pegar. Al terminar vacía el portapapeles para que no quede copiado (ni en tu Mac)
const vivo = s => (typeof s === 'function' ? s() : s); // la app pasa una función: mientras el iPhone pide permiso puede llegar una sincronización
export async function pega(s, { portapapeles = navigator.clipboard } = {}) {
  let t; try { t = await portapapeles.readText(); } catch (e) { return { error: 'No se pudo pegar. Elige el archivo.' }; }
  const v = lee(t); if (!v.capturas.length && !v.ajenas) return { error: 'No hay gastos copiados. Corre primero tu atajo "Entregar a Norte".' }; // no era para Norte: no se toca
  const r = recibe(vivo(s), t); return { ...r, limpia: () => portapapeles.writeText(RECIBIDO).catch(() => {}) }; // limpiar solo después de guardar
}
export async function archivos(s, files) {
  const out = { nuevas: [], repetidas: 0, viejas: 0, malas: [], ajenas: 0 };
  for (const f of files) { if (f.size > MAX.texto) { out.malas.push(`${f.name}: es demasiado grande.`); continue; } const q = await f.text(), r = recibe(vivo(s), q); out.nuevas.push(...r.nuevas); out.repetidas += r.repetidas; out.viejas += r.viejas; out.malas.push(...r.malas); out.ajenas += r.ajenas; }
  return out;
}
export const copiaListas = (s, { portapapeles = navigator.clipboard } = {}) => portapapeles.writeText(JSON.stringify(listas(s)));
