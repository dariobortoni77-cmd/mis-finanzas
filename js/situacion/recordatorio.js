// ¿Hace cuánto no registras ni confirmas nada? Regla local: solo dice si toca recordarlo. No programa avisos, no usa red ni servicios.
// Una página instalada en el iPhone no puede avisar estando cerrada: por ahora el recordatorio se ve al abrir Norte.
import * as C from '../core.js';
import { cfg, setCfg } from '../rendimientos.js';
import { opera, historial, deshecho } from './cambios.js';
import { intact } from '../diario.js';
export const ZONA = 'America/Monterrey', HORA = 18, DIAS = [2, 4, 7], CADA = 7;
const fmt = z => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export function enZona(at, zona = ZONA) { const p = Object.fromEntries(fmt(zona).formatToParts(new Date(at)).map(x => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, hora: +p.hour, min: +p.minute, seg: +p.second }; }
// El instante en que en esa zona son las "hora" de ese día
export function instante(dia, hora, zona = ZONA) { const quiere = Date.parse(`${dia}T${C.pad(hora)}:00:00Z`); let at = quiere; for (let i = 0; i < 3; i++) { const z = enZona(at, zona), va = Date.parse(`${z.dia}T${C.pad(z.hora)}:${C.pad(z.min)}:${C.pad(z.seg)}Z`); if (va === quiere) break; at += quiere - va; } return at; }
const BASE = { activo: true, dias: DIAS, cada: CADA, hora: HORA }, CLAVE = 'recordatorio', ent = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
// Cuándo recordártelo. Es tuyo, no de un dispositivo: se sincroniza. Cambiarlo no cuenta como actividad
export const preferencia = s => { const p = { ...BASE, ...(cfg(s, CLAVE) || {}) }; return revisa(p).length ? { ...BASE, activo: p.activo !== false } : p; }; // algo guardado que no se entiende no rompe Inicio
function revisa(p) {
  const errs = []; if (typeof p.activo !== 'boolean') errs.push('Di si lo quieres o no.'); if (!Array.isArray(p.dias) || !p.dias.length || p.dias.length > 6 || !p.dias.every(d => ent(d, 1, 90)) || p.dias.some((d, i) => i && d <= p.dias[i - 1])) errs.push('Escribe los días de menor a mayor, por ejemplo 2, 4, 7.');
  if (!(p.cada === 0 || ent(p.cada, 1, 90))) errs.push('Después, cada cuántos días: de 1 a 90, o 0 para no insistir.'); if (!ent(p.hora, 0, 23)) errs.push('La hora va de 0 a 23.'); return errs;
}
export function prefiere(s, dev, x, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const p = { ...preferencia(s), ...x }, errs = revisa(p); if (errs.length) return { errs };
  return opera(s, dev, { accion: 'recordatorio', porque: p.activo ? `Recordatorio: días ${p.dias.join(', ')}${p.cada ? ` y después cada ${p.cada}` : ''}, a las ${p.hora}:00` : 'Apagaste el recordatorio' }, q => { setCfg(q, CLAVE, { activo: p.activo, dias: p.dias, cada: p.cada, hora: p.hora }); return {}; });
}
// Lo último que hiciste tú, y qué fue. Registrar y decir «no hubo movimientos» no son lo mismo: lo segundo es tu palabra, no un registro.
// Que llegue una captura, que Norte calcule algo o que cambies un ajuste no cuenta. Lo que trae fecha futura viene de un reloj adelantado: tampoco calla el recordatorio
const AJUSTES = new Set(['espera', 'deshacer', 'recordatorio', 'presupuesto', 'fijo', 'fijo_quita', 'corrige_pendiente', 'situacion_cambia', 'situacion_revisada']), CONFIRMA = new Set(['conciliacion', 'provisional', 'inicio', 'foto_inicial', 'completa', 'corrige_corte']);
export function actividad(s, ahora = Infinity) {
  let u = null; const va = (at, tipo, x = {}) => { if (at && at <= ahora + 3e5 && (!u || at > u.at || at === u.at && tipo === 'registro')) u = { at, tipo, ...x }; };
  for (const t of s.tx) if (t.auto == null && t.ts) va(t.ts, t.kind === 'ajuste' || t.kind === 'posicion' ? 'confirmacion' : 'registro'); for (const a of s.accounts) for (const x of [a.reported?.at, a.revisada?.at, a.corte?.at]) va(x, 'confirmacion');
  // Del más nuevo al más viejo: en cuanto uno es anterior a lo ya encontrado, los demás no pueden cambiar la respuesta
  const l = (s.wealth?.journal || []).filter(e => e.type === 'situacion' && !AJUSTES.has(e.accion) && e.at <= ahora + 3e5).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  for (const e of l) { if (u && e.at < u.at) break; if (intact(e) && !deshecho(s, e.id)) va(e.at, e.accion === 'sin_movimientos' ? 'sin_movimientos' : CONFIRMA.has(e.accion) ? 'confirmacion' : 'registro', e.accion === 'sin_movimientos' ? { hasta: e.datos.hasta } : {}); } return u;
}
export const ultimaActividad = (s, ahora = Infinity) => actividad(s, ahora)?.at ?? null;
// Los días sin actividad en que toca: 2, 4, 7 y después 14, 21, 28… Un solo recordatorio aunque se hayan pasado varios mientras no abrías
function avisos(p, hoy) { let ult = null, sig = null; const ve = n => { if (n <= hoy) ult = n; else sig ??= n; }; p.dias.forEach(ve); const fin = p.dias.at(-1); if (p.cada && hoy >= fin) { ult = fin + Math.floor((hoy - fin) / p.cada) * p.cada; sig = ult + p.cada; } return { ult, sig }; }
// Dos días completos sin actividad: si lo último fue un lunes, toca el miércoles a las 18:00 de Monterrey; luego el viernes, el lunes y cada siete días.
// avisado: el instante del último recordatorio que atendiste en este dispositivo
export function toca(s, { ahora = Date.now(), avisado = null, pref = {}, zona = ZONA } = {}) {
  const p = { ...preferencia(s), ...pref }, a = actividad(s, ahora), u = a?.at ?? null, no = (porque, cuando = null) => ({ toca: false, vigente: false, porque, ultima: u, tipo: a?.tipo || null, cuando, siguiente: cuando }); if (!p.activo) return no('Lo tienes apagado.'); if (!s.accounts.some(q => !q.del && !q.archived) || u == null) return no('Todavía no empiezas a registrar.');
  const z = enZona(u, zona), h = enZona(ahora, zona), dias = C.diffDays(z.dia, h.dia), k = avisos(p, dias - (h.hora >= p.hora ? 0 : 1)), en = n => (n == null ? null : instante(C.addDays(z.dia, n), p.hora, zona)), siguiente = en(k.sig); if (k.ult == null) return no('Registraste o confirmaste hace poco.', siguiente);
  const cuando = en(k.ult), dicho = a.tipo === 'sin_movimientos' && a.hasta < z.dia ? a.hasta : z.dia, desde = C.addDays(dicho, 1), hasta = C.addDays(h.dia, h.hora >= p.hora ? 0 : -1);
  return { toca: !(avisado >= cuando), vigente: true, porque: avisado >= cuando ? 'Ya se te recordó.' : '', ultima: u, tipo: a.tipo, cuando, siguiente, dia: k.ult, dias, desde, hasta, texto: a.tipo === 'sin_movimientos' ? `Hace ${dias} días confirmaste que no hubo movimientos. ¿Y desde entonces?` : 'No hay registros ni confirmaciones recientes. ¿Falta algo, o no hubo movimientos?' };
}
// "No hubo movimientos": queda anotado para esos días. No confirma ningún saldo ni impide registrar después algo que se te pasó
export function sinMovimientos(s, dev, { desde, hasta }, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; if (!/^\d{4}-\d\d-\d\d$/.test(desde || '') || !/^\d{4}-\d\d-\d\d$/.test(hasta || '') || desde > hasta || hasta > C.todayStr()) return { errs: ['Revisa esas fechas.'] };
  const hay = C.liveTx(s).filter(t => t.date >= desde && t.date <= hasta && t.auto == null && !['ajuste', 'posicion'].includes(t.kind)).length; if (hay) return { errs: [`En esos días hay ${hay === 1 ? 'un movimiento registrado' : `${hay} movimientos registrados`}.`] };
  const w = (s.review || []).filter(r => !r.del && r.date >= desde && r.date <= hasta && !s.tx.some(t => t.id === r.id && !t.del)).length; if (w) return { errs: [`${w === 1 ? 'Hay un registro' : `Hay ${w} registros`} de esos días por confirmar. Revísalo primero en Registrar.`], porRevisar: w };
  return opera(s, dev, { accion: 'sin_movimientos', porque: desde === hasta ? `Sin movimientos el ${desde}` : `Sin movimientos del ${desde} al ${hasta}`, datos: { desde, hasta }, siempre: true }, () => ({}));
}
export const diasSinMovimientos = s => historial(s, 'sin_movimientos').filter(e => !deshecho(s, e.id)).map(e => ({ id: e.id, desde: e.datos.desde, hasta: e.datos.hasta, despues: C.liveTx(s).filter(t => t.date >= e.datos.desde && t.date <= e.datos.hasta && t.auto == null).length }));
