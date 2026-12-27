// Qué merece tu atención. Notificación es lo último; casi todo vive en Norte y espera a que lo abras.
//   3 Hoy: algo vence hoy o deja de funcionar · 2 Esta semana · 1 Para saber: nunca notifica ni suma al contador
// Los límites de envío (cuántos al día y a la semana, horario, no repetir) los aplica el servicio: servicio/src/alertas.js.
import * as C from '../../servicio/dispositivo/centro.js';
import { TEMAS } from '../../servicio/src/preferencias.js';
const DIA = 864e5, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA), VISIBLES = 3, JUNTAR = 2, CANSA = 3;

// «hoy» de Mi dinero → avisos. Dos se muestran; si hay más, se juntan en uno. Lo que es riesgo o vence en una semana va siempre aparte.
export function deMejoras(l, hoy) {
  const x = l.map(m => { const n = m.due ? dias(hoy, m.due) : null; return { id: m.id, sev: n != null && n <= 1 ? 3 : m.area === 'riesgo' || (n != null && n <= 7) ? 2 : 1, titulo: m.title, cuerpo: m.why || '', ruta: '#dinero' }; });
  const solos = x.filter(m => m.sev > 1), resto = x.filter(m => m.sev === 1); return [...solos, ...(resto.length > JUNTAR ? [{ id: 'mejoras', sev: 1, nivel: resto.length, titulo: `${resto.length} mejoras posibles en Mi dinero`, cuerpo: 'Sin prisa. Ábrelo cuando tengas tiempo.', ruta: '#dinero' }] : resto)];
}
// Avisos del radar (js/lab/vigilancia.js). Está en fase experimental: solo informa, en una línea, y nunca notifica.
export function deRadar(events = [], { t }) { const l = events.filter(e => e.level === 'importante'); return l.length ? [{ id: 'radar:' + new Date(t).toISOString().slice(0, 10), tema: 'mercado', prio: 1, t, titulo: l.length === 1 ? `${l[0].name}: ${l[0].t}` : `El radar anotó ${l.length} cambios fuera de lo normal`, cuerpo: 'Radar experimental. No es una recomendación.' }] : []; }

// Lo que se ve al abrir: todo lo de hoy, y se completa hasta tres. Lo demás queda a un toque.
export function vista(centro, ahora) { const l = C.lista(centro, ahora), hoy = l.filter(x => x.prio === 3), resto = [...l.filter(x => x.prio === 2), ...l.filter(x => x.prio === 1)], arriba = [...hoy, ...resto.slice(0, Math.max(0, VISIBLES - hoy.length))]; return { arriba, mas: l.length - arriba.length, contador: l.filter(x => x.prio > 1 && !x.leido).length }; }

// Si descartas varias veces el mismo tema, Norte propone callarlo. Nunca lo hace solo, y nunca con los pagos.
export function sugerencia(centro, prefs, ahora) {
  const n = {}; for (const x of centro.l) if (x.tema !== 'pagos' && x.prio < 3 && ahora - (x.t || 0) < 45 * DIA) { const y = (n[x.tema] ||= { d: 0, h: 0 }); if (C.estado(x, ahora) === 'descartado') y.d++; else if (x.resuelto || x.pospuso) y.h++; }
  const t = Object.keys(n).filter(k => n[k].d >= CANSA && !n[k].h && prefs.temas[k]?.modo === 'avisar').sort((a, b) => n[b].d - n[a].d || (a < b ? -1 : 1))[0]; return t ? { tema: t, texto: `Descartaste ${n[t].d} avisos de «${TEMAS[t]}». Puedes dejarlos solo en Norte, sin notificación.` } : null;
}
