// Centro de notificaciones. Vive en la bóveda cifrada y se sincroniza con el resto de Norte; el servicio no lo conoce.
// Cada aviso guarda cuándo se leyó, descartó, pospuso o resolvió. Con esas horas, dos dispositivos se combinan sin perder nada.
import { completa } from '../src/preferencias.js'; import { TEXTO } from './informe.js';
export const PRIO = { 3: 'Importante', 2: 'Por revisar', 1: 'Informativo' }, vacio = () => ({ v: 1, l: [] }); const DIA = 864e5, MAX = 300;
const u = (...a) => Math.max(0, ...a.map(x => x || 0));
export const estado = (x, ahora) => (x.resuelto > u(x.t, x.empeoro) ? 'resuelto' : x.descartado > u(x.t, x.empeoro) ? 'descartado' : x.pospuesto > ahora ? 'pospuesto' : 'pendiente');
export const leido = x => (x.leido || 0) >= u(x.t, x.empeoro);

// items: [{ id, tema, prio, titulo, cuerpo, nivel, t, ruta, vivo }] ; vivo: mientras la condición exista seguirá apareciendo en la lista de origen
export function recibe(c, items, ahora, prefs, fuentes = []) {
  const P = completa(prefs), m = new Map(c.l.map(x => [x.id, { ...x }])); for (const i of items) {
    if (P.temas[i.tema]?.modo === 'apagado') continue; const x = m.get(i.id), n = i.nivel || 0; if (!x) m.set(i.id, { id: i.id, tema: i.tema, prio: i.prio, titulo: i.titulo, cuerpo: i.cuerpo || '', nivel: n, t: Math.min(i.t || ahora, ahora), act: ahora, ...(i.ruta ? { ruta: i.ruta } : {}), ...(i.vivo ? { vivo: i.vivo } : {}) });
    else { const otra = !!x.resuelto && !!i.vivo && ahora - x.resuelto > 2 * DIA, peor = i.prio > x.prio || (x.nivel > 0 && n >= x.nivel * 1.5) || otra; // «vence en 2 días» cambia cada día: la hora del texto evita que la copia anterior regrese al sincronizar. Si dos relojes no coinciden en el día, no se corrigen uno al otro sin parar
      if ((x.titulo !== i.titulo || x.cuerpo !== (i.cuerpo || '')) && !(x.act && Math.abs(ahora - x.act) < 10 * 6e4)) Object.assign(x, { titulo: i.titulo, cuerpo: i.cuerpo || '', act: Math.max(ahora, (x.act || 0) + 1) }); if (x.solo && i.vivo) { x.resuelto = 0; x.recuperado = ahora; delete x.solo; } /* se deshizo el pago */ if (peor) Object.assign(x, { prio: i.prio, nivel: n, empeoro: ahora, ...(otra ? { ep: ahora } : {}) }); } }
  const hay = new Set(items.map(i => i.id)); for (const x of m.values()) if (x.vivo && fuentes.includes(x.vivo) && !hay.has(x.id) && estado(x, ahora) !== 'resuelto') { x.resuelto = ahora; x.solo = true; } // pagado o corregido: se resuelve solo
  return limpia({ v: 1, l: [...m.values()] }, ahora);
}
export function marca(c, ids, accion, ahora, hasta) { const s = new Set([].concat(ids)); return { ...c, l: c.l.map(x => { if (!s.has(x.id)) return x; const T = u(ahora, u(x.t, x.empeoro) + 1), y = { ...x, leido: T }; if (accion === 'noleido') return { ...x, leido: 0, noleido: T }; if (accion === 'descartar') y.descartado = T; if (accion === 'resolver') { y.resuelto = T; delete y.solo; } if (accion === 'posponer') { y.pospuesto = hasta; y.pospuso = T; } if (accion === 'recuperar') { y.descartado = 0; y.resuelto = 0; y.pospuesto = 0; y.recuperado = T; } return y; }) }; }
export const leeTodo = (c, ahora) => marca(c, c.l.filter(x => estado(x, ahora) === 'pendiente').map(x => x.id), 'leer', ahora);
export function lista(c, ahora, { ver = 'pendiente', tema } = {}) { const g = { pendiente: ['pendiente'], despues: ['pospuesto'], historial: ['resuelto', 'descartado'] }[ver]; return c.l.filter(x => g.includes(estado(x, ahora)) && (!tema || x.tema === tema)).map(x => ({ ...x, estado: estado(x, ahora), leido: leido(x) })).sort((a, b) => (ver === 'pendiente' ? b.prio - a.prio || a.leido - b.leido : 0) || u(b.t, b.empeoro) - u(a.t, a.empeoro) || (a.id < b.id ? -1 : 1)); }
export function cuenta(c, ahora) { const p = lista(c, ahora); return { pendientes: p.length, sinLeer: p.filter(x => !x.leido).length, importantes: p.filter(x => x.prio === 3).length }; }
// Une dos copias: por campo gana la acción más reciente. El orden no altera el resultado
// Gravedad: gana la vez más reciente que volvió a ocurrir (ep), luego la más grave. Si los dos dispositivos notaron lo mismo, vale la PRIMERA hora:
// así, lo que ya descartaste en uno no regresa porque el otro lo notó más tarde.
const grave = (a, b) => { const k = [u(a.ep) - u(b.ep), a.prio - b.prio, u(a.nivel) - u(b.nivel), u(b.empeoro) - u(a.empeoro)].find(x => x); return k >= 0 || k === undefined ? a : b; };
const texto = (a, b) => (u(a.act) - u(b.act) || (JSON.stringify([a.titulo, a.cuerpo]) >= JSON.stringify([b.titulo, b.cuerpo]) ? 1 : -1)) > 0 ? a : b;
function uno(a, b) {
  const n = texto(a, b), g = grave(a, b), max = k => u(a[k], b[k]), r = { ...n, t: Math.min(a.t, b.t), prio: g.prio, nivel: g.nivel }; if (g.empeoro) r.empeoro = g.empeoro; else delete r.empeoro;
  for (const k of ['ep', 'act', 'noleido', 'recuperado', 'pospuso', 'leido', 'descartado', 'resuelto']) if (max(k)) r[k] = max(k); else delete r[k];
  if (r.noleido >= u(r.leido)) r.leido = 0; if (r.recuperado) for (const k of ['descartado', 'resuelto']) if (u(r[k]) < r.recuperado) r[k] = 0; const p = u(a.pospuso) - u(b.pospuso) || u(a.pospuesto) - u(b.pospuesto), q = p >= 0 ? a : b; if (q.pospuesto && !(r.recuperado > u(q.pospuso))) r.pospuesto = q.pospuesto; else delete r.pospuesto;
  if ((a.solo || !a.resuelto) && (b.solo || !b.resuelto) && r.resuelto) r.solo = true; else delete r.solo; return r;
}
export function funde(a, b, ahora) { const m = new Map(a.l.map(x => [x.id, x])); for (const x of b.l) m.set(x.id, m.has(x.id) ? uno(m.get(x.id), x) : x); return limpia({ v: 1, l: [...m.values()] }, ahora); }
export function limpia(c, ahora) { const v = x => ['pendiente', 'pospuesto'].includes(estado(x, ahora)), viejo = x => ahora - u(x.t, x.empeoro, x.resuelto, x.descartado); const l = c.l.filter(x => viejo(x) < (v(x) ? 180 : 90) * DIA).sort((a, b) => v(b) - v(a) || viejo(a) - viejo(b) || (a.id < b.id ? -1 : 1)).slice(0, MAX); return { v: 1, l: l.sort((a, b) => (a.id < b.id ? -1 : 1)) }; }

// De dónde salen los avisos. pub: archivo de informes del servicio; pagos, atender: lo que ya calcula Norte con la bóveda abierta
export function junta({ pub = { informes: [], avisos: [] }, pagos = [], atender = [], hoy }) {
  const n = f => Math.round((Date.parse(f) - Date.parse(hoy)) / 864e5), di = k => (k < 0 ? `venció hace ${-k} día${k === -1 ? '' : 's'}` : k === 0 ? 'vence hoy' : k === 1 ? 'vence mañana' : `vence en ${k} días`);
  const nuevo = t => t > Date.parse(hoy) - 60 * DIA; return [...pub.avisos.filter(a => nuevo(a.t)).map(a => ({ id: 'm:' + a.id, tema: a.tema, prio: a.grav, nivel: a.nivel, t: a.t, titulo: TEXTO[a.clave]?.(a.dato) || 'Una fuente de datos necesita revisión.' })),
    ...pub.informes.filter(i => i.tipo === 'semanal' && nuevo(i.hecho)).map(i => ({ id: 'r:' + i.id, tema: 'reporte', prio: 1, t: i.hecho, titulo: 'Reporte semanal', cuerpo: 'Listo para leer.', ruta: '#reporte/' + i.id })),
    ...pagos.filter(p => n(p.fecha) <= 3).map(p => ({ id: `p:${p.id}:${p.fecha}`, tema: 'pagos', prio: n(p.fecha) <= 0 ? 3 : 2, titulo: p.nombre, cuerpo: di(n(p.fecha))[0].toUpperCase() + di(n(p.fecha)).slice(1), vivo: 'pagos', ruta: p.ruta })),
    ...atender.map(r => ({ id: 'a:' + r.id, tema: r.tema || 'pagos', prio: r.sev, nivel: r.nivel, titulo: r.titulo, cuerpo: r.cuerpo, vivo: 'atender', ruta: r.ruta }))];
}
