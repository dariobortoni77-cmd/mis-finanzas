// Lo que pide atención hoy. Va aparte de tus tarjetas y cambia sola: no se ordena a mano, pero tampoco mueve ni quita lo que acomodaste.
// No calcula ni aconseja inversiones: junta avisos.js, el centro de actualización, lo que espera confirmación y los cambios de tu situación.
import * as C from '../core.js';
import * as A from '../avisos.js';
import { pendientes } from '../situacion/bandeja.js';
import { preguntas, porCompletar } from '../situacion/centro.js';
import { abiertas } from '../situacion/conciliar.js';
import { toca } from '../situacion/recordatorio.js';
import * as PF from './perfil.js';
const n = (k, a, b) => `${k} ${k === 1 ? a : b}`, YA = new Set(['bandeja', 'dobles', 'app:conciliar']); // ya salen aquí con su propia fila
export const MAX = { telefono: 3, computadora: 6 };
// ir: a dónde lleva. fuerza: un pago o una diferencia no se puede posponer desde aquí
export function prioridades(s, { asOf = C.todayStr(), ahora = Date.now(), avisado = null, equipo = 'telefono' } = {}) {
  const l = [], add = (id, prio, titulo, cuerpo, ir, x = {}) => l.push({ id, prio, titulo, cuerpo, ir, ...x }); if (!s.accounts.some(a => !a.del && !a.archived)) return { lista: [{ id: 'empezar', prio: 3, titulo: 'Configura tus cuentas', cuerpo: 'Con tus saldos de hoy basta para empezar.', ir: 'configurar' }], mas: 0 };
  for (const p of A.pagos(s, asOf, 7)) if (!p.enTarjeta) { const d = C.diffDays(asOf, p.fecha); add('pago:' + p.id, d <= 2 ? 4 : 3, p.nombre, `${d === 0 ? 'Es hoy' : d === 1 ? 'Es mañana' : `En ${d} días`}${p.monto == null ? '. Su monto todavía no se sabe' : ''}.`, 'pagos', { monto: p.monto, fecha: p.fecha }); }
  for (const x of A.avisos(s, { asOf }).pendientes) if (!YA.has(x.id) && !/^(app:tarjeta|paso:tarjeta)/.test(x.id) && x.prio === 3) add('aviso:' + x.id, 3, x.titulo, x.cuerpo, 'avisos');
  const dif = new Set(abiertas(s, { asOf }).map(x => x.acc)).size; if (dif) add('diferencias', 3, `${n(dif, 'cuenta no cuadra', 'cuentas no cuadran')}`, 'Puedes resolverlo o dejarlo pendiente.', 'actualizar'); const q = preguntas(s).filter(x => x.que !== 'ajuste').length; if (q) add('preguntas', 3, n(q, 'pregunta por contestar', 'preguntas por contestar'), 'Hasta entonces, tus saldos no cambian por eso.', 'actualizar');
  const b = pendientes(s).length; if (b) add('pendientes', 2, n(b, 'registro espera tu confirmación', 'registros esperan tu confirmación'), 'No cuentan en tus saldos.', 'registrar'); const r = toca(s, { ahora, avisado }); if (r.vigente) add('silencio', 2, `${r.dias} días sin registrar nada`, r.tipo === 'sin_movimientos' ? r.texto : '¿Falta algo, o no hubo movimientos?', 'silencio', { desde: r.desde, hasta: r.hasta, toca: r.toca });
  for (const x of PF.pendientes(s, asOf)) add('situacion:' + x.que, 2, `Tu situación cambió: revisa ${x.texto.toLowerCase()}`, x.porque, 'perfil'); const f = porCompletar(s).filter(x => !x.opcional).length; if (f) add('completar', 1, n(f, 'dato por completar', 'datos por completar'), 'Puedes hacerlo cuando lo tengas.', 'configurar');
  const v = new Set(), o = l.filter(x => !v.has(x.id) && v.add(x.id)).sort((x, y) => y.prio - x.prio || (x.fecha || '9').localeCompare(y.fecha || '9') || (x.id < y.id ? -1 : 1)), max = MAX[equipo] || 3; return { lista: o.slice(0, max), mas: Math.max(0, o.length - max), todas: o };
}
