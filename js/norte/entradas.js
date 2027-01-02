// Todo lo que llega de fuera entra por aquí a «Por revisar»: portapapeles y archivos del atajo (Apple Pay, widget, avisos del banco) y fotos.
// Reutiliza captura-entrega.js (transporte) y situacion/bandeja.js (revisar y confirmar). Nada cambia un saldo sin tu confirmación, y nada usa red.
import * as C from '../core.js';
import * as T from '../captura-entrega.js';
import { reduce } from '../comprobantes.js';
import * as B from '../situacion/bandeja.js';
import * as N from '../situacion/entrada.js';
export const MONEDAS = [['USD', 'Dólares'], ['EUR', 'Euros'], ['GBP', 'Libras'], ['CAD', 'Dólares canadienses'], ['BRL', 'Reales'], ['JPY', 'Yenes'], ['COP', 'Pesos colombianos'], ['ARS', 'Pesos argentinos']], FOTO_MAX = 25e6;
// Lo que se sabe del cobro, dicho en la lista sin tener que abrirlo
export const PAGO = { rechazada: 'El banco dice que no pasó', cancelada: 'El banco dice que se canceló', devuelta: 'Es una devolución', desconocido: 'No se sabe si se cobró' };
// ya: lo leído en el instante del toque. s es una función: mientras el iPhone pide permiso puede llegar una sincronización
export const delPortapapeles = (s, ya, escribe = t => navigator.clipboard.writeText(t)) => T.pega(s, { portapapeles: { readText: () => ya, writeText: async t => escribe(t) } });
export const deArchivos = (s, files) => T.archivos(s, files);
export function resumen(r) { const n = (k, a, b) => `${k} ${k === 1 ? a : b}`; return [r.nuevas.length ? `${n(r.nuevas.length, 'registro espera', 'registros esperan')} tu confirmación.` : 'No llegó nada nuevo.', r.repetidas ? `${n(r.repetidas, 'ya estaba', 'ya estaban')}.` : '', r.viejas ? `${n(r.viejas, 'es demasiado viejo', 'son demasiado viejos')}.` : '', r.malas?.length ? `${n(r.malas.length, 'renglón no se entendió', 'renglones no se entendieron')}.` : ''].filter(Boolean).join(' '); }

// ---------- Fotos ----------
// Norte no lee la imagen. Una captura de pantalla de Apple Pay muestra que lo intentaste, no que el banco lo aprobó: entra con el estado desconocido
const huella = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
export async function deFoto(s, dev, file, origen, fotos, achica = reduce) {
  if (!file) return { errs: ['Elige la foto.'] }; if (!['comprobante', 'captura'].includes(origen)) return { errs: ['Elige qué es la foto.'] }; if (file.size > FOTO_MAX) return { errs: ['Esa foto es demasiado grande.'] }; if (!fotos.puede()) return { errs: ['Para guardar fotos, primero protege Norte con una contraseña, en Ajustes.'] };
  const ref = 'f' + await huella(await file.arrayBuffer()), ya = [...s.tx, ...(s.review || []).map(r => r.entrada || {})].some(x => x.foto === ref || x.fotos?.includes(ref)); if (ya) return { errs: [], ya: true };
  let b; try { b = await achica(file); } catch (e) { return { errs: ['No se pudo abrir esa imagen.'] }; } await fotos.guarda(ref, b);
  return N.guarda(s, dev, { origen, ref, foto: ref, campos: { tipo: 'gasto', fecha: C.todayStr() }, supuestos: [], texto: origen === 'captura' ? 'Captura de pantalla' : 'Foto de un recibo', horaDe: 'registro', ...(origen === 'captura' ? { estadoPago: 'desconocido' } : {}) });
}
// Confirmar un pendiente con foto deja la foto en el movimiento
export function confirma(s, dev, id, o) { const foto = (s.review || []).find(r => r.id === id && !r.del)?.entrada?.foto; return B.confirma(s, dev, id, { ...o, ademas: foto ? (q, n) => { const t = q.tx.find(x => x.id === n.txs[0]?.id); if (t) t.fotos = [...new Set([...(t.fotos || []), foto])]; } : null }); }
