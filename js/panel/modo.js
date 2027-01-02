// Tres formas de usar Norte: normal, con cantidades ocultas y demostración.
// La demostración es otro mundo: otro estado, otro lugar donde guardar y sin permiso de sincronizar, respaldar ni importar. No se copia nada de un lado a otro.
import { validState } from '../vault.js';
export const MODOS = { normal: 'Normal', oculto: 'Ocultar cantidades', demo: 'Demostración' }, DEMO = 'norte-demo/';
// Una caja que solo alcanza sus propias claves. Pedirle otra es un error, no un descuido que pase en silencio
export function caja(prefijo, donde) {
  if (!/^[a-z][a-z-]*\/$/.test(prefijo)) throw new Error('Prefijo inválido'); const k = x => { if (typeof x !== 'string' || !/^[\w.-]+$/.test(x)) throw new Error('Clave inválida'); return prefijo + x; };
  const roto = x => { const t = donde.getItem(k(x)); if (t == null) return false; try { JSON.parse(t); return false; } catch (e) { return true; } };
  return { prefijo, ilegible: roto, crudo: x => donde.getItem(k(x)),
    // Primero copia y luego quita: si no cabe la copia, lo original se queda donde estaba
    aparta: x => { const t = donde.getItem(k(x)); if (t == null) return null; let n = 1; while (donde.getItem(k(`${x}-ilegible-${n}`)) != null) n++; donde.setItem(k(`${x}-ilegible-${n}`), t); donde.removeItem(k(x)); return `${x}-ilegible-${n}`; }, lee: x => { const t = donde.getItem(k(x)); if (t == null) return null; try { return JSON.parse(t); } catch (e) { return null; } }, pon: (x, v) => donde.setItem(k(x), JSON.stringify(v)), borra: x => donde.removeItem(k(x)), vacia: () => { const l = []; for (let i = 0; i < donde.length; i++) { const q = donde.key(i); if (q.startsWith(prefijo)) l.push(q); } for (const q of l) donde.removeItem(q); } };
}
export const memoria = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }; };
const PERMISOS = { sincronizar: 'sincronizar', respaldar: 'crear respaldos', restaurar: 'restaurar un respaldo', importar: 'importar archivos', conectar: 'conectar servicios' };
// real: la caja de tus datos. demo: dónde vive la demostración (memoria o sessionStorage: se borra al cerrar). ejemplo(): arma los datos inventados
export function sesiones({ real, demo = memoria(), ejemplo, nuevo }) {
  if (!real?.prefijo || real.prefijo === DEMO) throw new Error('La demostración no puede usar la caja real'); const aparte = caja(DEMO, demo);
  // Lo que hay guardado existe pero no se entiende: no es lo mismo que empezar de cero, y no se escribe encima
  const danado = c => c.ilegible('estado') || c.lee('estado') != null && !validState(c.lee('estado'));
  const abre = esDemo => {
    const c = esDemo ? aparte : real; let s = c.lee('estado'); if (s && (!validState(s) || !!s.demo !== esDemo)) s = null; /* nunca se abre un estado del otro mundo */ s ||= esDemo ? { ...ejemplo(), demo: true } : nuevo();
    return Object.freeze({
      demo: esDemo, estado: s, prefijo: c.prefijo, danado: () => !esDemo && danado(c),
      guarda(q = s) { if (!!q.demo !== esDemo) throw new Error('Ese estado es del otro modo: no se guarda.'); if (!esDemo && danado(c)) throw new Error('Lo guardado no se puede leer: no se escribe encima.'); c.pon('estado', q); return true; }, lee: k => c.lee(k), pon: (k, v) => { if (k === 'estado') throw new Error('Usa guarda.'); c.pon(k, v); },
      permite: que => !!PERMISOS[que] && !esDemo, exige(que) { if (!PERMISOS[que] || esDemo) throw new Error(`En la demostración no se puede ${PERMISOS[que] || 'hacer eso'}.`); }, termina() { if (esDemo) aparte.vacia(); }
    });
  }; return { normal: () => abre(false), demo: () => abre(true) };
}
// Un respaldo o una copia remota marcada como demostración no entra a tus datos, aunque llegue por error
export const aceptaReal = s => validState(s) && !s.demo;
