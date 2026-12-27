// Decide qué merece una notificación. Hecho: { clave, tema, grav: 1 informativo | 2 importante | 3 grave, nivel: crece si empeora, hasta: ms }
// Hay dos presupuestos separados: los reportes (rutina) nunca gastan el de las alertas, así que no pueden impedir una.
import { local } from './turnos.js'; import { completa } from './preferencias.js';
export const REGLAS = { empeora: 1.5, rearme: 48 * 36e5, rutinaDia: 2, totalDia: 3, trasImportante: 3 * 36e5 };
export const memoria = () => ({ claves: {}, temas: {}, envios: [] }); // envios: [{ t, clase: 'importante' | 'rutina' | 'personal' }]
const DIA = 864e5;

export function decide(mem0, hechos, ahora, prefs) {
  const R = REGLAS, P = completa(prefs), mem = structuredClone(mem0), por = {}, listos = []; mem.envios = mem.envios.filter(e => ahora - e.t < 7 * DIA);
  for (const h of hechos) {
    const m = mem.claves[h.clave] ||= {}, T = P.temas[h.tema]; m.visto = ahora;
    if (T?.modo === 'apagado') por[h.clave] = 'tema apagado'; else if (T?.modo === 'centro' || h.grav < 2) por[h.clave] = 'solo en Norte'; else if (h.hasta && h.hasta <= ahora) por[h.clave] = 'ya no aplica';
    else if (m.avisado && !(h.grav > m.grav || (h.nivel > 0 && h.nivel >= m.nivel * R.empeora))) por[h.clave] = 'ya avisado';
    else if (T?.cada && h.grav < 3 && ahora - (mem.temas[h.tema] || 0) < T.cada * DIA - 2 * 36e5) por[h.clave] = 'frecuencia elegida'; else listos.push(h);
  }
  for (const [k, m] of Object.entries(mem.claves)) if (ahora - m.visto > R.rearme) delete mem.claves[k]; // desaparece dos días: puede volver a avisar. Si parpadea, no
  const L = local(ahora), hoy = c => mem.envios.filter(e => e.clase === c && local(e.t).fecha === L.fecha).length, noche = L.min < P.horario.desde || L.min >= P.horario.hasta;
  const freno = h => { const g = h.grav === 3; if (noche && !(g && P.gravesSiempre)) return 'horario de descanso';
    if (h.tema === 'informe') return hoy('rutina') >= R.rutinaDia ? 'límite de reportes' : mem.envios.filter(e => local(e.t).fecha === L.fecha).length >= R.totalDia ? 'día con muchos avisos' : /* el reporte queda en Norte */ mem.envios.some(e => e.clase !== 'rutina' && ahora - e.t < R.trasImportante) ? 'espera tras una importante' : null; // un teléfono apagado puede guardar solo el último aviso
    if (!g && !P.dias.includes(L.dia)) return 'día sin avisos'; if (hoy('importante') >= P.max.dia + (g ? 1 : 0)) return 'límite diario'; return !g && mem.envios.filter(e => e.clase === 'importante').length >= P.max.semana ? 'límite semanal' : null; };
  const pasan = listos.filter(h => { const f = freno(h); if (f) por[h.clave] = f; return !f; }), imp = pasan.filter(h => h.tema !== 'informe').sort((a, b) => b.grav - a.grav || (a.clave < b.clave ? -1 : 1)), van = imp.length ? imp : pasan;
  if (imp.length) for (const h of pasan) if (h.tema === 'informe') por[h.clave] = 'espera tras una importante'; if (!van.length) return { aviso: null, mem, por };
  for (const h of van) { Object.assign(mem.claves[h.clave], { avisado: ahora, grav: h.grav, nivel: h.nivel || 0 }); mem.temas[h.tema] = ahora; por[h.clave] = 'enviado'; }
  const clase = imp.length ? 'importante' : 'rutina'; mem.envios.push({ t: ahora, clase }); return { aviso: { clase, claves: van.map(h => h.clave), temas: [...new Set(van.map(h => h.tema))], grav: Math.max(...van.map(h => h.grav)), hasta: Math.min(...van.map(h => h.hasta || ahora + DIA)) }, mem, por };
}
// Texto genérico: no menciona montos, emisoras ni nada tuyo, porque se ve con el teléfono bloqueado
export function texto(a) {
  if (a.clase === 'rutina') return { titulo: 'Norte', cuerpo: 'Tu reporte está listo.' };
  const n = a.claves.length; return { titulo: 'Norte', cuerpo: a.grav === 3 ? 'Hay algo importante que conviene revisar hoy.' : n > 1 ? `Hay ${n} novedades por revisar.` : 'Hay una novedad por revisar.' };
}
