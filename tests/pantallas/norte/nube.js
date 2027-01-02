// La nube de la prueba: vive en este navegador, bajo su propio nombre. Recibe solo lo que js/sync.js ya cifró. Con ?sin-nube responde como sin internet
import { nube } from '../../apoyo/nube-prueba.js';
const P = 'norte-nube-prueba/';
export function redPrueba() {
  const archivos = { get: k => { const t = localStorage.getItem(P + k); return t ? JSON.parse(t) : undefined; }, set: (k, v) => localStorage.setItem(P + k, JSON.stringify(v)), *[Symbol.iterator]() { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P)) yield [k.slice(P.length), JSON.parse(localStorage.getItem(k))]; } } };
  const propia = nube({ archivos }); return async (u, o) => { if (!navigator.onLine) throw new TypeError('sin red'); const f = globalThis.__nubePrueba; return f ? f(u, o) : propia.red(u, o); }; // __nubePrueba: las pruebas ponen aquí una nube común a dos dispositivos
}
