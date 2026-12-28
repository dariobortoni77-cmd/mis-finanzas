// ¿Funciona todo? Cuatro renglones: sincronización, fuentes, reportes y avisos. Solo interpreta; no llama a nadie.
// estado: bien · atencion (sigue útil, pero incompleto o viejo) · falla (algo no te va a llegar) · apagado (tú no lo activaste)
import { lastClose, shift, holiday } from '../mercado/instrumentos.js';
const MIN = 6e4, H = 36e5, DIA = 864e5, ORDEN = { falla: 3, atencion: 2, bien: 1, apagado: 0 };
export const hace = ms => { const m = Math.max(0, Math.round(ms / MIN)); return m < 2 ? 'hace un momento' : m < 90 ? `hace ${m} min` : m < 36 * 60 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
const F = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }), f = d => F.format(new Date(d + 'T00:00:00Z'));
export const ruedasDe = (m, a, b) => { let n = 0; for (let d = shift(a, 1); d <= b && n < 99; d = shift(d, 1)) if (![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) && !holiday(m, d)) n++; return n; };
// Hasta cuándo un dato se considera al día. usa: aún sirve, marcado como viejo. Más allá, no se usa como actual.
export const VIGENCIA = { precio: { bien: 1, usa: 5 }, dolar: { bien: 5, usa: 15 }, tasas: { bien: 14, usa: 35 }, inflacion: { bien: 50, usa: 80 } };
export const nivel = (k, n) => (n == null ? 'falta' : n <= VIGENCIA[k].bien ? 'bien' : n <= VIGENCIA[k].usa ? 'viejo' : 'vencido');

// x: { ahora, enLinea, sync: { activo, last, err }, con, E: índice del servicio, alterado, err, macro: { fix, cetes28, inflacion }, mx, reporte, avisos }
export function diagnostico(x) {
  const r = [], pon = (id, titulo, estado, texto, accion = null, detalle = []) => r.push({ id, titulo, estado, texto, accion, detalle }), t = x.ahora, E = x.E;
  const s = x.sync; if (!s.activo) pon('sync', 'Sincronización', 'apagado', 'Tus datos están solo en este dispositivo.', 'sincronizar');
  else if (s.err) pon('sync', 'Sincronización', 'falla', s.err, 'sincronizar', s.last ? [`Última vez: ${hace(t - s.last)}.`] : []); else if (!s.last) pon('sync', 'Sincronización', 'atencion', 'Aún no se completa la primera vez.', 'sincronizar');
  else if (t - s.last > DIA) pon('sync', 'Sincronización', 'atencion', `Sin sincronizar desde ${hace(t - s.last)}.`, 'sincronizar'); else pon('sync', 'Sincronización', 'bien', `Al día, ${hace(t - s.last)}.`);

  if (!x.con) { pon('fuentes', 'Fuentes', 'apagado', 'El servicio de datos no está conectado.', 'conexion'); pon('reportes', 'Reportes', 'atencion', 'Se arman aquí con tus datos, sin mercado.'); pon('avisos', 'Avisos', 'apagado', 'Necesitan el servicio de datos.', 'conexion'); return cierra(r); }
  const d = [], mal = [], ojo = []; let vive = true; // fuentes
  if (x.alterado) mal.push('Los datos recibidos no son auténticos. Norte los rechazó y conserva los últimos válidos.');
  if (!E) mal.push(x.enLinea ? 'Todavía no llega ningún dato del servicio.' : 'Sin internet y sin datos guardados.');
  else {
    const h = (t - E.hecho) / H, ciego = x.err || !x.enLinea; /* desconectado, no se sabe cómo está el servicio */ if (h > 26 && ciego) mal.push(`${x.enLinea ? 'No se ha podido consultar el servicio' : 'Sin internet'}. Lo último recibido es de ${hace(t - E.hecho)}.`); else if (h > 48) { mal.push(`El servicio lleva ${Math.floor(h / 24)} días sin señales.`); vive = false; } else if (h > 26) ojo.push(`El servicio no da señales desde ${hace(t - E.hecho)}.`); else if (ciego) ojo.push(`Sin conexión. Se usa lo recibido ${hace(t - E.hecho)}.`);
    const N = { massive: 'Estados Unidos', eodhd: 'México', banxico: 'Banxico', github: 'el repositorio intermediario' }; for (const [k, e] of Object.entries(E.proveedores || {})) if (e !== 'bien') (['clave', 'pide pago'].includes(e) ? mal : ojo).push(e === 'clave' ? `${N[k] || k}: el permiso venció o no es válido.` : e === 'pide pago' ? `${N[k] || k}: el proveedor pide pago. Norte no paga nada; usa lo ya guardado.` : `${N[k] || k}: reintentando.`);
    const u = E.us?.ult ? ruedasDe('US', E.us.ult, lastClose('US', t)) : null, linea = (n, k, v, fecha, cuando) => { const e = nivel(k, v); d.push(`${n}: ${fecha ? f(fecha) : 'sin datos'}${e === 'viejo' ? ' · atrasado' : e === 'vencido' ? ' · ya no se usa como actual' : ''}`); if (e === 'viejo') ojo.push(`${n}: último dato del ${f(fecha)}.`); if (e === 'vencido' || e === 'falta') (cuando || mal).push(e === 'falta' ? `${n}: aún sin datos.` : `${n}: sin datos desde el ${f(fecha)}.`); };
    linea('Precios de Estados Unidos', 'precio', u, E.us?.ult, u == null ? ojo : mal); const di = k => (x.macro?.[k] ? Math.round((t - Date.parse(x.macro[k])) / DIA) : null); linea('Dólar', 'dolar', di('fix'), x.macro?.fix, ojo); linea('CETES', 'tasas', di('cetes28'), x.macro?.cetes28, ojo); linea('Inflación', 'inflacion', di('inflacion'), x.macro?.inflacion, ojo);
    if (x.mx) linea('Precios de México', 'precio', ruedasDe('MX', x.mx, lastClose('SIC', t)), x.mx, ojo); if (E.consumo?.estado && E.consumo.estado !== 'normal') ojo.push('El servicio redujo su actividad para no rebasar el plan gratuito.');
  }
  pon('fuentes', 'Fuentes', mal.length ? 'falla' : ojo.length ? 'atencion' : 'bien', mal[0] || ojo[0] || 'Todo al día.', mal.length || ojo.length ? 'reintentar' : null, [...mal, ...ojo].slice(1).concat(d));

  const p = x.reporte; if (!p) pon('reportes', 'Reportes', 'apagado', 'No tienes reportes activos.'); else if (p.recibido) pon('reportes', 'Reportes', 'bien', p.fecha ? `El más reciente es del ${f(p.fecha)}.` : 'El primero llegará a su hora.'); else pon('reportes', 'Reportes', 'atencion', `El del ${f(p.fecha)} no llegó del servicio. Se armó aquí, sin mercado.`, 'reintentar');

  const a = x.avisos, sin = 'Tus pagos siguen visibles al abrir Norte.';
  if (a.pausa) pon('avisos', 'Avisos', 'apagado', 'Los pusiste en pausa.'); else if (!a.telefonos.length) pon('avisos', 'Avisos', 'apagado', 'Ningún teléfono activado.', 'activar');
  else if (a.aqui && a.permiso !== 'granted') pon('avisos', 'Avisos', 'falla', 'El permiso está apagado en este iPhone. Actívalo en Ajustes > Notificaciones.', 'activar', [sin]);
  else {
    const m = [], o = [], det = []; if (!vive) m.push('El servicio que los envía no da señales.'); if (a.anulados) o.push('Hay un cambio en tus pagos sin enviar. Si llega un aviso viejo, este iPhone lo corrige.');
    if (a.atorado) o.push(`Los recordatorios no se han podido actualizar: ${a.atorado}. Un pago nuevo o cambiado aún no tiene aviso.`);
    for (const q of a.telefonos) { const n = q.nombre || q.id; if (q.rechazo) m.push(q.rechazo === 'Fecha adelantada' ? 'El reloj de un dispositivo está adelantado. Revisa su hora.' : `El servicio no aceptó los recordatorios de ${n}: ${q.rechazo.toLowerCase()}.`); else if (q.baja) m.push(`${n} dejó de recibir avisos. Abre Norte ahí para renovarlos, o quítalo de la lista si ya no lo usas.`); else if (!q.sello) o.push(`Los recordatorios de ${n} aún no se envían.`); else if (!(q.recibido >= q.sello) && t - q.sello > 90 * MIN) o.push(`El servicio aún no confirma los recordatorios de ${n}.`); else det.push(`${n}: ${q.recibido >= q.sello ? 'confirmado por el servicio' : 'enviado, por confirmar'}, ${hace(t - q.sello)}.`); if (q.hasta && q.hasta < shift(new Date(t).toISOString().slice(0, 10), 30)) o.push(`Los recordatorios de ${n} cubren solo hasta el ${f(q.hasta)}.`); }
    if (E?.sinEntregar) o.push('Un aviso importante no se pudo entregar en los últimos tres días.'); pon('avisos', 'Avisos', m.length ? 'falla' : o.length ? 'atencion' : 'bien', m[0] || o[0] || 'Recordatorios programados.', m.length || o.length ? 'reintentar' : null, [...[...m, ...o].slice(1), ...det, ...(m.length ? [sin] : [])]);
  } return cierra(r);
}
const cierra = r => { const peor = r.reduce((a, b) => (ORDEN[b.estado] > ORDEN[a] ? b.estado : a), 'apagado'); return { peor, filas: r, resumen: peor === 'falla' ? r.find(x => x.estado === 'falla').texto : peor === 'atencion' ? r.find(x => x.estado === 'atencion').texto : peor === 'bien' ? 'Todo funciona.' : 'Sin conectar.' }; };
