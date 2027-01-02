// Cómo se leen y se escriben fechas y cantidades. Sin página: sirve igual para cualquier diseño.
import * as C from '../core.js';
export const hoy = () => C.todayStr(), ayer = () => C.addDays(hoy(), -1), ahora = () => { const d = new Date(); return C.pad(d.getHours()) + ':' + C.pad(d.getMinutes()); }, nuevoId = () => C.uid();
export const pesos = n => (n == null ? '—' : (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }));
export const fecha = d => (d ? C.parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: d.slice(0, 4) === hoy().slice(0, 4) ? undefined : 'numeric' }) : '—');
export const momento = at => new Date(at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }), hora = at => new Date(at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
// Los motores escriben las fechas como 2027-01-31; aquí se leen como "31 ene"
export const claro = t => String(t ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, fecha);
// Lo escrito en un campo de cantidad. Vacío es null («no lo dije»), nunca cero. Lo que no es número queda NaN para que el motor lo rechace
export const numero = v => (v === '' || v == null ? null : +String(v).replace(/[$,\s]/g, ''));
// Efectivo que puede tener pesos y dólares a la vez
export const conDolares = (mxn, usd) => [usd ? `US${pesos(usd)}` : '', mxn || !usd ? pesos(mxn) : ''].filter(Boolean).join(' + ');
