// Decide qué merece una notificación. Lo usan el servidor (hechos públicos) y el dispositivo (hechos personales).
// Hecho: { clave, tema, grav: 1 informativo | 2 importante | 3 grave, nivel: número que crece si empeora, hasta: ms en que deja de importar }
// Todo hecho aparece en el reporte; notificar es la excepción.
import { local } from './turnos.js';
export const REGLAS = { maxDia: 1, maxSemana: 4, desde: 7.5, hasta: 21.5, empeora: 1.5, rearme: 48 * 36e5, apagados: [] };
export const memoria = () => ({ claves: {}, envios: [] });
const DIA = 864e5;

export function decide(mem0, hechos, ahora, reglas = {}) {
  const R = { ...REGLAS, ...reglas }, mem = structuredClone(mem0), por = {}, listos = [];
  for (const h of hechos) {
    const m = mem.claves[h.clave] ||= {}; m.visto = ahora;
    if (R.apagados.includes(h.tema)) por[h.clave] = 'tema apagado';
    else if (h.grav < 2) por[h.clave] = 'solo reporte';
    else if (h.hasta && h.hasta <= ahora) por[h.clave] = 'ya no aplica';
    else if (m.avisado && !(h.grav > m.grav || (h.nivel > 0 && h.nivel >= m.nivel * R.empeora))) por[h.clave] = 'ya avisado';
    else listos.push(h);
  }
  // Una condición que desaparece dos días seguidos puede volver a avisar; una que parpadea, no
  for (const [k, m] of Object.entries(mem.claves)) if (ahora - m.visto > R.rearme) delete mem.claves[k];
  mem.envios = mem.envios.filter(t => ahora - t < 7 * DIA);
  if (!listos.length) return { aviso: null, mem, por };
  const L = local(ahora), hora = L.min / 60, hoy = mem.envios.filter(t => local(t).fecha === L.fecha).length;
  const freno = hora < R.desde || hora >= R.hasta ? 'horario de descanso' : hoy >= R.maxDia ? 'límite diario' : mem.envios.length >= R.maxSemana && !listos.some(h => h.grav === 3) ? 'límite semanal' : null;
  if (freno) { for (const h of listos) por[h.clave] = freno; return { aviso: null, mem, por }; } // no se marca: puede salir después si sigue vigente
  listos.sort((a, b) => b.grav - a.grav || (a.clave < b.clave ? -1 : 1));
  for (const h of listos) { Object.assign(mem.claves[h.clave], { avisado: ahora, grav: h.grav, nivel: h.nivel || 0 }); por[h.clave] = 'enviado'; }
  mem.envios.push(ahora);
  return { aviso: { claves: listos.map(h => h.clave), temas: [...new Set(listos.map(h => h.tema))], grav: listos[0].grav, hasta: Math.min(...listos.map(h => h.hasta || ahora + DIA)) }, mem, por };
}
// Texto genérico: no menciona montos, emisoras ni nada tuyo, porque se ve con el teléfono bloqueado
export function texto(aviso) {
  if (aviso.temas.length === 1 && aviso.temas[0] === 'informe') return { titulo: 'Norte', cuerpo: 'Tu reporte está listo.' };
  const n = aviso.claves.length; return { titulo: 'Norte', cuerpo: aviso.grav === 3 ? 'Hay algo importante que conviene revisar hoy.' : n > 1 ? `Hay ${n} novedades por revisar.` : 'Hay una novedad por revisar.' };
}
