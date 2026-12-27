// Mitad personal del reporte. Corre solo en el dispositivo, con la bóveda abierta. No calcula finanzas: recibe lo que ya calcula la app
// (pagos de core.js, recomendaciones de insights.js, límites de riesgo.js, precios de N3) y decide qué mostrar y qué omitir.
const pct = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${(Math.abs(x) * 100).toFixed(1)}%`, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const cuando = n => (n < 0 ? `venció hace ${-n} día${n === -1 ? '' : 's'}` : n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const VE = { matutino: 3, nocturno: 1, semanal: 14 }, TITULO = { matutino: 'Buenos días', nocturno: 'Cierre del día', semanal: 'Tu semana' };
const f = d => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
export const TEXTO = { 'mercado:caida': d => `El mercado de Estados Unidos bajó ${pct(d.cambio).slice(1)} el ${f(d.fecha)}. No exige hacer nada por sí solo.`, dolar: d => `El dólar cambió ${pct(d.cambio)} desde el ${f(d.desde)}.`, tasas: d => `CETES a 28 días: ${d.tasa}%, ${d.cambio > 0 ? 'subió' : 'bajó'} ${Math.abs(d.cambio).toFixed(2)} puntos.`, 'sistema:datos-us': d => `Los precios de Estados Unidos siguen en ${f(d.fecha)}.`, 'sistema:datos-mx': d => `Los datos de México siguen en ${f(d.fecha)}.`, 'sistema:consumo': () => 'Norte redujo su actividad para no rebasar el plan gratuito.' };
// personal: { pagos:[{id,nombre,fecha}], atender:[{id,sev,titulo}], posiciones:[{nombre,cambio}] } ; visto: { clave: nivel } del reporte anterior
export function componer(pub, personal = {}, visto = {}) {
  const ahora = {}, sec = [], atender = []; let sigue = 0; const nuevo = (k, nivel, texto) => { ahora[k] = nivel; if (visto[k] !== undefined && visto[k] >= nivel) sigue++; else atender.push({ k, nivel, texto }); };
  for (const p of personal.pagos || []) { const n = dias(pub.fecha, p.fecha); if (n <= VE[pub.tipo]) nuevo(`pago:${p.id}:${p.fecha}`, n < 0 ? 3 : n <= 1 ? 2 : 1, `${p.nombre}: ${cuando(n)}`); }
  for (const r of personal.atender || []) if (r.sev >= 2 || pub.tipo === 'semanal') nuevo('app:' + r.id, r.sev, r.titulo);
  for (const h of pub.hechos) if (h.grav >= 2) nuevo(h.clave, h.grav, TEXTO[h.clave]?.(h.dato) || (h.dato?.que ? `Una fuente de datos necesita revisión: ${h.dato.que}.` : 'Hay un cambio en los datos de mercado.'));
  atender.sort((a, b) => b.nivel - a.nivel); const max = pub.tipo === 'semanal' ? 7 : 3;
  sec.push({ t: 'Por atender', l: atender.length ? [...atender.slice(0, max).map(x => x.texto), ...(atender.length > max ? [`Y ${atender.length - max} más en la app.`] : [])] : ['Nada que hacer.'] });
  if (sigue) sec.push({ t: 'Sin cambios', l: [`${sigue} pendiente${sigue > 1 ? 's' : ''} que ya conoces.`] });
  const m = pub.mercado; if (pub.tipo !== 'matutino' && m) { const mov = (personal.posiciones || []).filter(p => p.cambio != null && Math.abs(p.cambio) >= (pub.tipo === 'semanal' ? 0.05 : 0.03)).sort((a, b) => Math.abs(b.cambio) - Math.abs(a.cambio)).slice(0, 5).map(p => `${p.nombre}: ${pct(p.cambio)}`);
    sec.push({ t: 'Mercado', l: [...m.refs.filter(r => r.cambio != null).map(r => `${r.s}: ${pct(r.cambio)}${pub.tipo === 'semanal' ? ' en la semana' : ''}`), ...mov] }); }
  if (pub.tipo === 'semanal') { const x = pub.macro, l = []; if (x.fix) l.push(`Dólar FIX: $${x.fix.valor.toFixed(2)}`); if (x.cetes28) l.push(`CETES 28 días: ${x.cetes28.valor}%`); if (x.inflacion) l.push(`Inflación anual: ${x.inflacion.valor}%`); if (l.length) sec.push({ t: 'Referencias', l }); }
  const pie = m ? `Precios al ${m.fecha}${m.atrasado ? ' (atrasados)' : ''}.` : 'Sin precios de mercado todavía.';
  return { id: pub.id, titulo: TITULO[pub.tipo], sec, pie, hayAlgo: atender.length > 0, visto: ahora };
}
