// Mitad pública de cada reporte: hechos de mercado iguales para cualquiera. Lo personal se agrega en el dispositivo (dispositivo/informe.js).
import { lastClose, days, shift, holiday } from '../../js/mercado/instrumentos.js';
// Umbrales de seguimiento, no reglas de inversión. Se ajustan aquí.
export const UMBRAL = { caida: 0.03, caidaGrave: 0.05, dolar: 0.03, tasa: 0.25, atrasoUS: 2, atrasoMacro: 6 };
const habiles = (a, b) => { let n = 0; for (let d = shift(a, 1); d <= b; d = shift(d, 1)) if (![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) n++; return n; };
const ult = o => Object.keys(o || {}).sort().slice(-6).map(d => ({ d, v: o[d] })), DIA = 864e5;

// Lo que cambió en series públicas. También decide los sobres con condición. us: ruedas de la más nueva a la más vieja
export function medidas({ us, macro, refs, seguidas = true }) {
  const [a, b] = us, r = refs[0], m = {}; if (seguidas && a && b && a.precio(r) && b.precio(r)) m.mercado = { x: a.precio(r) / b.precio(r) - 1, fecha: a.fecha, ref: r };
  const f = ult(macro.fix); if (f.length > 1) m.dolar = { x: f.at(-1).v / f[0].v - 1, fecha: f.at(-1).d, desde: f[0].d }; const c = ult(macro.cetes28); if (c.length > 1) m.tasas = { x: +(c.at(-1).v - c.at(-2).v).toFixed(4), fecha: c.at(-1).d, tasa: c.at(-1).v }; return m;
}
export function hechos({ ahora, us, seguidas, macro, refs, salud, consumo, informes = [], prefs, alterado }) {
  const h = [], pon = (clave, tema, grav, nivel, dato, hasta = ahora + 2 * DIA) => h.push({ clave, tema, grav, nivel, dato, hasta });
  const espera = lastClose('US', ahora), a = us[0], f = ult(macro.fix), M = medidas({ us, macro, refs, seguidas }), { mercado: m, dolar: d, tasas: t } = M;
  if (m && m.x <= -UMBRAL.caida && days(m.fecha, espera) <= 4) pon('mercado:caida', 'mercado', m.x <= -UMBRAL.caidaGrave ? 3 : 2, -m.x * 100, { ref: m.ref, cambio: m.x, fecha: m.fecha }, Date.parse(m.fecha + 'T00:00:00Z') + 4 * DIA);
  if (d && Math.abs(d.x) >= UMBRAL.dolar) pon('dolar', 'dolar', 2, Math.abs(d.x) * 100, { cambio: d.x, desde: d.desde, fecha: d.fecha }); if (t && Math.abs(t.x) >= UMBRAL.tasa) pon('tasas', 'tasas', 2, Math.abs(t.x), { cambio: t.x, tasa: t.tasa, fecha: t.fecha });
  if (a && habiles(a.fecha, espera) >= UMBRAL.atrasoUS + 1) pon('sistema:datos-us', 'sistema', 2, habiles(a.fecha, espera), { fecha: a.fecha }); // +1: un feriado no es atraso
  if (f.length && days(f.at(-1).d, lastClose('BMV', ahora)) > UMBRAL.atrasoMacro) pon('sistema:datos-mx', 'sistema', 2, days(f.at(-1).d, lastClose('BMV', ahora)), { fecha: f.at(-1).d });
  for (const [id, p] of Object.entries(salud.prov)) if (p.fallas && ['clave', 'pide pago'].includes(p.tipo)) pon('sistema:' + id, 'sistema', 2, 1, { que: p.tipo });
  if (alterado && ahora - alterado.t < 2 * DIA) pon('sistema:deposito', 'sistema', 2, 1, { n: alterado.n }); if (consumo.estado !== 'normal') pon('sistema:consumo', 'sistema', consumo.estado === 'detenido' ? 2 : 1, Math.round(consumo.peor.parte * 100), { que: consumo.peor.que });
  for (const i of informes) if (prefs.reportes[i.tipo].aviso) pon('informe:' + i.id, 'informe', 2, 0, { id: i.id }, i.t + (i.tipo === 'semanal' ? 36 : 4) * 36e5);
  return h;
}
export function publico(turno, { ahora, us, usAntes, macro, refs, hechos }) {
  const base = turno.tipo === 'semanal' ? usAntes : us[1], a = us[0], m = {};
  for (const k of Object.keys(macro)) { const l = ult(macro[k]); if (l.length) m[k] = { valor: l.at(-1).v, fecha: l.at(-1).d, antes: l.at(-2)?.v ?? null }; }
  const amp = a && base ? a.amplitud(base) : null, espera = lastClose('US', ahora);
  return { v: 1, id: turno.id, tipo: turno.tipo, fecha: turno.fecha, hecho: ahora,
    mercado: a ? { fecha: a.fecha, /* último cierre confirmado */ pendiente: a.fecha < espera && !holiday('US', espera) ? espera : null, /* ya cerró, pero nadie lo ha confirmado: no se muestra ningún precio de ese día */ desde: base?.fecha ?? null, atrasado: habiles(a.fecha, espera) > 1, /* uno solo puede ser feriado; la fecha siempre se muestra */ amplitud: amp, refs: refs.filter(s => a.precio(s)).map(s => ({ s, precio: a.precio(s), cambio: base?.precio(s) ? a.precio(s) / base.precio(s) - 1 : null })) } : null,
    macro: m, hechos: hechos.filter(h => h.tema !== 'informe').map(({ clave, tema, grav, dato }) => ({ clave, tema, grav, dato })) };
}
