// Mitad personal del reporte. Corre solo en el dispositivo, con la bóveda abierta. No calcula finanzas: recibe lo que ya calcula la app
// (pagos de core.js, recomendaciones de insights.js, límites de riesgo.js, precios de N3) y decide qué mostrar y qué omitir.
import { holiday } from '../../js/mercado/instrumentos.js';
const pct = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${(Math.abs(x) * 100).toFixed(1)}%`, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const cuando = n => (n < 0 ? `venció hace ${-n} día${n === -1 ? '' : 's'}` : n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const VE = { matutino: 3, nocturno: 1, semanal: 14 }, TITULO = { matutino: 'Buenos días', nocturno: 'Cierre del día', semanal: 'Tu semana' };
const f = d => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
export const TEXTO = { 'sistema:deposito': () => 'Alguien cambió archivos en el repositorio intermediario. Norte los rechazó; conviene cambiar el permiso.', 'mercado:caida': d => `El mercado de Estados Unidos bajó ${pct(d.cambio).slice(1)} el ${f(d.fecha)}. No exige hacer nada por sí solo.`, dolar: d => `El dólar cambió ${pct(d.cambio)} desde el ${f(d.desde)}.`, tasas: d => `CETES a 28 días: ${d.tasa}%, ${d.cambio > 0 ? 'subió' : 'bajó'} ${Math.abs(d.cambio).toFixed(2)} puntos.`, 'sistema:datos-us': d => `Los precios de Estados Unidos siguen en ${f(d.fecha)}.`, 'sistema:datos-mx': d => `Los datos de México siguen en ${f(d.fecha)}.`, 'sistema:consumo': () => 'Norte redujo su actividad para no rebasar el plan gratuito.' };
// personal: { pagos:[{id,nombre,fecha}], atender:[{id,sev,titulo}], posiciones:[{nombre,cambio}] } ; visto: { clave: nivel } del reporte anterior
export function componer(pub, personal = {}, visto = {}) {
  const ahora = {}, sec = [], atender = []; let sigue = 0; const nuevo = (k, nivel, texto) => { ahora[k] = nivel; if (visto[k] !== undefined && visto[k] >= nivel) sigue++; else atender.push({ k, nivel, texto }); };
  for (const p of personal.pagos || []) { const n = dias(pub.fecha, p.fecha); if (n <= VE[pub.tipo]) nuevo(`pago:${p.id}:${p.fecha}`, n < 0 ? 3 : n <= 1 ? 2 : 1, `${p.nombre}: ${cuando(n)}`); }
  for (const r of personal.atender || []) if (r.sev >= 2 || pub.tipo === 'semanal') nuevo('app:' + r.id, r.sev, r.titulo);
  for (const h of pub.hechos) if (h.grav >= 2) nuevo(h.clave, h.grav, TEXTO[h.clave]?.(h.dato) || (h.dato?.que ? `Una fuente de datos necesita revisión: ${h.dato.que}.` : 'Hay un cambio en los datos de mercado.'));
  atender.sort((a, b) => b.nivel - a.nivel); const max = pub.tipo === 'semanal' ? 7 : 3, m = pub.mercado, D = personal.dia, noche = pub.tipo === 'nocturno', din = personal.fmt || (n => '$' + Math.round(n).toLocaleString('es-MX'));
  if (noche && D) { // cierre personal del día: gastos, presupuesto y pagos. Sin precios
    const cats = D.cat.slice(0, 3).map(c => `${c.nombre} ${din(c.monto)}`).join(', ');
    sec.push({ t: 'Hoy', l: [D.n || D.total ? `${din(D.total)} en ${D.n} gasto${D.n === 1 ? '' : 's'}${D.cat.length > 1 ? ': ' + cats : D.cat.length ? ', ' + D.cat[0].nombre : ''}.` : 'Sin gastos registrados hoy.', `Este mes: ${din(D.mes)}.`] });
    if (D.hayPresupuesto) sec.push({ t: 'Presupuesto', l: D.presupuesto.length ? D.presupuesto.slice(0, 4).map(b => (b.over ? `${b.cat}: ${din(-b.left)} por encima de ${din(b.budget)}` : `${b.cat}: quedan ${din(b.left)} de ${din(b.budget)}`)) : ['Todo dentro de lo previsto.'] });
    const pr = (personal.pagos || []).map(p => ({ ...p, n: dias(pub.fecha, p.fecha) })).filter(p => p.n <= 7).slice(0, 5); sec.push({ t: 'Próximos pagos', l: pr.length ? pr.map(p => `${p.nombre}: ${cuando(p.n)}${p.monto ? ', ' + din(p.monto) : ''}`) : ['Ninguno en los próximos siete días.'] });
  }
  const at = noche && D ? atender.filter(x => !x.k.startsWith('pago:')) : atender; // los pagos ya aparecen en su sección
  if (!(noche && D) || at.length) sec.push({ t: noche ? 'Novedades' : 'Por atender', l: at.length ? [...at.slice(0, max).map(x => x.texto), ...(at.length > max ? [`Y ${at.length - max} más en la app.`] : [])] : ['Nada que hacer.'] });
  if (sigue) sec.push({ t: 'Sin cambios', l: [`${sigue} pendiente${sigue > 1 ? 's' : ''} que ya conoces.`] });
  if (!noche && m) { const mov = (personal.posiciones || []).filter(p => p.cambio != null && Math.abs(p.cambio) >= (pub.tipo === 'semanal' ? 0.05 : 0.03)).sort((a, b) => Math.abs(b.cambio) - Math.abs(a.cambio)).slice(0, 5).map(p => `${p.nombre}: ${pct(p.cambio)}`);
    sec.push({ t: `Mercado, cierre del ${f(m.fecha)}`, l: [...m.refs.filter(r => r.cambio != null).map(r => `${r.s}: ${pct(r.cambio)}${pub.tipo === 'semanal' ? ' en la semana' : ''}`), ...mov] }); }
  if (pub.tipo === 'semanal') { const x = pub.macro, l = []; if (x.fix) l.push(`Dólar FIX: $${x.fix.valor.toFixed(2)}`); if (x.cetes28) l.push(`CETES 28 días: ${x.cetes28.valor}%`); if (x.inflacion) l.push(`Inflación anual: ${x.inflacion.valor}%`); if (l.length) sec.push({ t: 'Referencias', l }); }
  const habil = d => ![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) && !holiday('US', d); // un precio sin confirmar nunca se muestra: se dice que falta
  const pie = noche ? (habil(pub.fecha) ? 'El cierre de hoy en Estados Unidos aún no está confirmado. Irá en tu reporte de la mañana.' : '') : !m ? 'Sin precios de mercado todavía.' : m.pendiente ? `El cierre del ${f(m.pendiente)} aún no está confirmado. Se muestra el último confirmado.` : 'Cierre confirmado.';
  return { id: pub.id, titulo: TITULO[pub.tipo], sec, pie, hayAlgo: atender.length > 0, visto: ahora };
}
// Si el servicio no responde, el reporte personal de la noche se arma igual
export const sinServicio = (tipo, fecha) => ({ v: 1, id: `${fecha}:${tipo}`, tipo, fecha, mercado: null, macro: {}, hechos: [] });
