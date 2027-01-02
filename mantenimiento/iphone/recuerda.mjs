// Regla de referencia de los recordatorios. Solo decide: no envía, no programa y no usa red. El reloj siempre entra como dato.
//   toca({ ahora, aparato, e, aj, enviados }) -> [{ clave, tipo, texto, dentro }]
//   ahora      milisegundos.   aparato  zona horaria del teléfono en ese momento.   aj  ajustes.   enviados  Map clave -> ms
//   texto      lo que se ve con el teléfono bloqueado: sin montos, nombres, cuentas ni fechas.   dentro  el detalle, solo dentro de Norte
// e = { actividad: [ms] lo que la persona registró, confirmó o marcó "sin movimientos" (lo automático NO cuenta),
//       porRevisar: n, saldos: ms de la última revisión completa, pagos: [{ id, fecha, nombre, pagado }], alertas: [{ id, activa }], novedades: n }
export const AJUSTES = { zona: 'America/Monterrey', hora: 18, sinRegistrar: 2, repite: [2, 4, 7], semana: { dia: 0, cada: 7 }, matutino: null, nocturno: null, pagos: [3, 1, 0], silencio: [21.5, 8], maxDia: 2 };
const F = new Map(), fmt = z => F.get(z) || F.set(z, new Intl.DateTimeFormat('en-CA', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })).get(z);
const YA = new Map();
export const local = (ms, z) => { const k = z + ms; let v = YA.get(k); if (!v) { if (YA.size > 2e5) YA.clear(); YA.set(k, v = calcula(ms, z)); } return v; };
const calcula = (ms, z) => { const p = Object.fromEntries(fmt(z).formatToParts(ms).map(x => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, h: +p.hour + p.minute / 60 }; };
const N = d => Date.parse(d + 'T00:00:00Z') / 864e5, semana = d => Math.floor((N(d) + 4) / 7), dow = d => (N(d) + 4) % 7; // 0 = domingo

export function toca({ ahora, aparato = null, e, aj = AJUSTES, enviados = new Map() }) {
  const A = { ...AJUSTES, ...aj }, { dia, h } = local(ahora, A.zona), suyo = local(ahora, aparato || A.zona).h, [ini, fin] = A.silencio, l = [];
  if (ini > fin ? suyo >= ini || suyo < fin : suyo >= ini && suyo < fin) return []; // de noche donde está la persona: espera a la mañana
  const ult = Math.max(0, ...e.actividad.filter(t => t <= ahora)), base = ult || e.desde || ahora, sin = N(dia) - N(local(base, A.zona).dia);
  // El recordatorio de las 18:00 sigue vigente hasta la mañana siguiente si a esa hora era de noche para la persona
  const corte = h >= A.hora ? sin : sin - 1, paso = A.repite.filter(n => n <= corte).at(-1), cada = corte > A.repite.at(-1) ? A.repite.at(-1) * Math.floor(corte / A.repite.at(-1)) : paso;
  if (corte >= A.sinRegistrar && cada) l.push({ clave: `registro|${local(base, A.zona).dia}|${cada}`, tipo: 'registro', dentro: e.porRevisar ? `Llevas ${sin} días sin confirmar. Hay ${e.porRevisar} por revisar.` : `Llevas ${sin} días sin registrar. ¿Hubo gastos o ingresos?`, acciones: e.porRevisar ? ['Revisar', 'Después'] : ['Registrar', 'No hubo movimientos', 'Después'] });
  if (h >= A.hora && dow(dia) === A.semana.dia && (!e.saldos || N(dia) - N(local(e.saldos, A.zona).dia) >= A.semana.cada - 1)) l.push({ clave: `saldos|${semana(dia)}`, tipo: 'saldos', dentro: 'Toca comparar tus saldos.' });
  for (const p of e.pagos || []) { const q = N(p.fecha) - N(dia); if (!p.pagado && A.pagos.includes(q) && h >= 9) l.push({ clave: `pago|${p.id}|${p.fecha}|${q}`, tipo: 'pago', urge: q <= 1, dentro: `${p.nombre}: ${q === 0 ? 'vence hoy' : q === 1 ? 'vence mañana' : `vence en ${q} días`}.` }); }
  for (const x of e.alertas || []) if (x.activa) l.push({ clave: `alerta|${x.id}|${x.desde}`, tipo: 'alerta', dentro: x.texto || 'Se cumplió una alerta tuya.' }); // una por cruce; no se repite mientras siga cumplida
  for (const [k, t] of [['matutino', A.matutino], ['nocturno', A.nocturno]]) if (t != null && h >= t && h < t + 3 && e.novedades > 0) l.push({ clave: `${k}|${dia}`, tipo: k, dentro: 'Tu resumen está listo.' });
  const nuevos = l.filter(x => !enviados.has(x.clave)); if (!nuevos.length) return [];
  const hoy = [...enviados.values()].filter(t => local(t, A.zona).dia === dia).length, lugar = A.maxDia - new Set([...enviados].filter(([, t]) => local(t, A.zona).dia === dia).map(([, t]) => t)).size;
  if (hoy && lugar <= 0 && !nuevos.some(x => x.urge)) return []; // un pago que vence hoy o mañana nunca se calla
  return nuevos.map(x => ({ ...x, texto: 'Norte: tienes algo por revisar.' })); // todo lo de ese momento va en UN solo aviso
}
// "No hubo movimientos": cuenta como actividad de hoy. No crea movimientos en cero, no confirma saldos y no impide que llegue algo atrasado
export const sinMovimientos = (e, ahora) => ({ ...e, actividad: [...e.actividad, ahora], vacios: [...(e.vacios || []), ahora] });

// Lo que puede saber un atajo SIN Norte y sin internet: solo cuándo anotaste algo con él y la fecha que Norte le dejó al entregar
export const tocaAtajo = ({ ahora, zona = AJUSTES.zona, ultima, avisado }) => { const { dia, h } = local(ahora, zona), sin = N(dia) - N(local(ultima, zona).dia); return h >= 18 && sin >= 2 && avisado !== dia && [2, 4, 7].concat(sin % 7 ? [] : sin).includes(sin); };
