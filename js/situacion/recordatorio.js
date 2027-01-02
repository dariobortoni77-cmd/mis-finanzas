// ¿Hace cuánto no registras ni confirmas nada? Regla local: solo dice si toca recordarlo. No programa avisos, no usa red ni servicios.
// Una página instalada en el iPhone no puede avisar estando cerrada: por ahora el recordatorio se ve al abrir Norte.
import * as C from '../core.js';
import { opera, historial, deshecho } from './cambios.js';
export const ZONA = 'America/Monterrey', HORA = 18, DIAS = 2;
const fmt = z => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export function enZona(at, zona = ZONA) { const p = Object.fromEntries(fmt(zona).formatToParts(new Date(at)).map(x => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, hora: +p.hour, min: +p.minute, seg: +p.second }; }
// El instante en que en esa zona son las "hora" de ese día
export function instante(dia, hora, zona = ZONA) { const quiere = Date.parse(`${dia}T${C.pad(hora)}:00:00Z`); let at = quiere; for (let i = 0; i < 3; i++) { const z = enZona(at, zona), va = Date.parse(`${z.dia}T${C.pad(z.hora)}:${C.pad(z.min)}:${C.pad(z.seg)}Z`); if (va === quiere) break; at += quiere - va; } return at; }
const cfgs = { activo: true, dias: DIAS, hora: HORA };
// Lo último que hiciste tú: registrar, confirmar un saldo o decir que no hubo movimientos. Que llegue una captura o que Norte calcule algo no cuenta
// Lo que trae fecha futura viene de un reloj adelantado: no calla el recordatorio
export function ultimaActividad(s, ahora = Infinity) {
  const l = []; for (const t of s.tx) if (t.auto == null && t.ts) l.push(t.ts); for (const a of s.accounts) for (const x of [a.reported?.at, a.revisada?.at, a.corte?.at]) if (x) l.push(x);
  for (const e of historial(s)) if (!['espera', 'deshacer'].includes(e.accion) && !deshecho(s, e.id)) l.push(e.at); const v = l.filter(x => x <= ahora + 3e5); return v.length ? Math.max(...v) : null;
}
// Dos días completos sin actividad: si lo último fue un lunes, toca el miércoles a las 18:00 de Monterrey.
// avisado: el instante del último recordatorio mostrado en este dispositivo. Se recuerda una vez por periodo de silencio, no cada día
export function toca(s, { ahora = Date.now(), avisado = null, pref = {}, zona = ZONA } = {}) {
  const p = { ...cfgs, ...pref }, u = ultimaActividad(s, ahora); if (!p.activo) return { toca: false, porque: 'Lo tienes apagado.', ultima: u, cuando: null }; if (!s.accounts.some(a => !a.del && !a.archived) || u == null) return { toca: false, porque: 'Todavía no empiezas a registrar.', ultima: u, cuando: null };
  const z = enZona(u, zona), cuando = instante(C.addDays(z.dia, p.dias), p.hora, zona), desde = C.addDays(z.dia, 1), hasta = C.addDays(enZona(ahora, zona).dia, enZona(ahora, zona).hora >= p.hora ? 0 : -1);
  if (ahora < cuando) return { toca: false, porque: 'Registraste o confirmaste hace poco.', ultima: u, cuando }; return { toca: !(avisado >= cuando), vigente: true, porque: avisado >= cuando ? 'Ya se te recordó.' : '', ultima: u, cuando, dias: C.diffDays(z.dia, enZona(ahora, zona).dia), desde, hasta, texto: 'No hay registros ni confirmaciones recientes. ¿Falta algo, o no hubo movimientos?' };
}
// "No hubo movimientos": queda anotado para esos días. No confirma ningún saldo ni impide registrar después algo que se te pasó
export function sinMovimientos(s, dev, { desde, hasta }, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; if (!/^\d{4}-\d\d-\d\d$/.test(desde || '') || !/^\d{4}-\d\d-\d\d$/.test(hasta || '') || desde > hasta || hasta > C.todayStr()) return { errs: ['Revisa esas fechas.'] };
  const hay = C.liveTx(s).filter(t => t.date >= desde && t.date <= hasta && t.auto == null && !['ajuste', 'posicion'].includes(t.kind)).length; if (hay) return { errs: [`En esos días hay ${hay === 1 ? 'un movimiento registrado' : `${hay} movimientos registrados`}.`] };
  const w = (s.review || []).filter(r => !r.del && r.date >= desde && r.date <= hasta && !s.tx.some(t => t.id === r.id && !t.del)).length; if (w) return { errs: [`${w === 1 ? 'Hay un registro' : `Hay ${w} registros`} de esos días por confirmar. Revísalo primero en Registrar.`], porRevisar: w };
  return opera(s, dev, { accion: 'sin_movimientos', porque: desde === hasta ? `Sin movimientos el ${desde}` : `Sin movimientos del ${desde} al ${hasta}`, datos: { desde, hasta }, siempre: true }, () => ({}));
}
export const diasSinMovimientos = s => historial(s, 'sin_movimientos').filter(e => !deshecho(s, e.id)).map(e => ({ id: e.id, desde: e.datos.desde, hasta: e.datos.hasta, despues: C.liveTx(s).filter(t => t.date >= e.datos.desde && t.date <= e.datos.hasta && t.auto == null).length }));
