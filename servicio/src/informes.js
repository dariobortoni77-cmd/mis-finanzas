// Mitad pública de cada reporte: hechos de mercado iguales para cualquiera. Lo personal se agrega en el dispositivo (dispositivo/informe.js).
import { lastClose, days, shift } from '../../js/mercado/instrumentos.js';
// Umbrales de seguimiento, no reglas de inversión. Se ajustan aquí.
export const UMBRAL = { caida: 0.03, caidaGrave: 0.05, dolar: 0.03, tasa: 0.25, atrasoUS: 2, atrasoMacro: 6 };
const habiles = (a, b) => { let n = 0; for (let d = shift(a, 1); d <= b; d = shift(d, 1)) if (![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) n++; return n; };
const ult = o => Object.keys(o || {}).sort().slice(-6).map(d => ({ d, v: o[d] })), DIA = 864e5;

// us: últimas ruedas, de la más nueva a la más vieja [{ fecha, precio(símbolo) , amplitud? }]
export function hechos({ ahora, us, macro, refs, salud, consumo, informes = [], avisarDe = ['semanal'] }) {
  const h = [], pon = (clave, tema, grav, nivel, dato, hasta = ahora + 2 * DIA) => h.push({ clave, tema, grav, nivel, dato, hasta });
  const espera = lastClose('US', ahora), a = us[0], b = us[1], ref = refs[0];
  if (a && b && a.precio(ref) && b.precio(ref)) { const x = a.precio(ref) / b.precio(ref) - 1; if (x <= -UMBRAL.caida && days(a.fecha, espera) <= 4) pon('mercado:caida', 'mercado', x <= -UMBRAL.caidaGrave ? 3 : 2, -x * 100, { ref, cambio: x, fecha: a.fecha }, Date.parse(a.fecha + 'T00:00:00Z') + 4 * DIA); }
  const f = ult(macro.fix); if (f.length > 1) { const x = f.at(-1).v / f[0].v - 1; if (Math.abs(x) >= UMBRAL.dolar) pon('dolar', 'dolar', 2, Math.abs(x) * 100, { cambio: x, desde: f[0].d, fecha: f.at(-1).d }); }
  const c = ult(macro.cetes28); if (c.length > 1) { const x = c.at(-1).v - c.at(-2).v; if (Math.abs(x) >= UMBRAL.tasa) pon('tasas', 'tasas', 2, Math.abs(x), { cambio: x, tasa: c.at(-1).v, fecha: c.at(-1).d }); }
  if (a && habiles(a.fecha, espera) >= UMBRAL.atrasoUS + 1) pon('sistema:datos-us', 'sistema', 2, habiles(a.fecha, espera), { fecha: a.fecha }); // +1: un feriado no es atraso
  if (f.length && days(f.at(-1).d, lastClose('BMV', ahora)) > UMBRAL.atrasoMacro) pon('sistema:datos-mx', 'sistema', 2, days(f.at(-1).d, lastClose('BMV', ahora)), { fecha: f.at(-1).d });
  for (const [id, p] of Object.entries(salud.prov)) if (p.fallas && ['clave', 'pide pago'].includes(p.tipo)) pon('sistema:' + id, 'sistema', 2, 1, { que: p.tipo });
  if (consumo.estado !== 'normal') pon('sistema:consumo', 'sistema', consumo.estado === 'detenido' ? 2 : 1, Math.round(consumo.peor.parte * 100), { que: consumo.peor.que });
  for (const i of informes) if (avisarDe.includes(i.tipo)) pon('informe:' + i.id, 'informe', 2, 0, { id: i.id }, i.t + (i.tipo === 'semanal' ? 36 : 4) * 36e5);
  return h;
}
export function publico(turno, { ahora, us, usAntes, macro, refs, hechos }) {
  const base = turno.tipo === 'semanal' ? usAntes : us[1], a = us[0], m = {};
  for (const k of Object.keys(macro)) { const l = ult(macro[k]); if (l.length) m[k] = { valor: l.at(-1).v, fecha: l.at(-1).d, antes: l.at(-2)?.v ?? null }; }
  const amp = a && base ? a.amplitud(base) : null, espera = lastClose('US', ahora);
  return { v: 1, id: turno.id, tipo: turno.tipo, fecha: turno.fecha, hecho: ahora,
    mercado: a ? { fecha: a.fecha, desde: base?.fecha ?? null, atrasado: a.fecha < espera, amplitud: amp, refs: refs.filter(s => a.precio(s)).map(s => ({ s, precio: a.precio(s), cambio: base?.precio(s) ? a.precio(s) / base.precio(s) - 1 : null })) } : null,
    macro: m, hechos: hechos.filter(h => h.tema !== 'informe').map(({ clave, tema, grav, dato }) => ({ clave, tema, grav, dato })) };
}
