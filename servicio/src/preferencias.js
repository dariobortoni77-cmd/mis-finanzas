// Preferencias de avisos. Las edita el dispositivo y las obedece el servicio: ambos usan esta misma validación.
// No contienen nada financiero: solo horarios, días, temas y límites. Las horas son minutos desde medianoche, hora de México.
export const MODOS = ['avisar', 'centro', 'apagado'];           // notificación · solo en el centro de Norte · nada
export const CADA = [0, 1, 7];                                   // días mínimos entre avisos del mismo tema (una alerta grave no espera)
export const TEMAS = { pagos: 'Pagos y vencimientos', mercado: 'Mercado', dolar: 'Dólar', tasas: 'Tasas', sistema: 'Funcionamiento de Norte', reporte: 'Reportes' };
const S = [1, 2, 3, 4, 5];
export const BASE = { v: 1, pausa: false, horario: { desde: 450, hasta: 1290 }, dias: [0, 1, 2, 3, 4, 5, 6], gravesSiempre: false, max: { dia: 2, semana: 6 },
  temas: { pagos: { modo: 'avisar', cada: 0 }, mercado: { modo: 'avisar', cada: 1 }, dolar: { modo: 'avisar', cada: 7 }, tasas: { modo: 'centro', cada: 7 }, sistema: { modo: 'avisar', cada: 7 } },
  reportes: { matutino: { activo: true, aviso: false, min: 420, dias: S }, nocturno: { activo: false, aviso: false, min: 1230, dias: S }, semanal: { activo: true, aviso: true, min: 540, dias: [6] } } };
const obj = x => x && typeof x === 'object' && !Array.isArray(x), solo = (x, ks) => obj(x) && Object.keys(x).every(k => ks.includes(k)), min = x => Number.isInteger(x) && x >= 0 && x < 1440, ent = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, dias = l => Array.isArray(l) && l.length > 0 && l.length <= 7 && new Set(l).size === l.length && l.every(d => ent(d, 0, 6));
const une = (a, b) => { if (!obj(a)) return b === undefined ? structuredClone(a) : b; const r = {}; for (const k of Object.keys(a)) r[k] = une(a[k], obj(b) ? b[k] : undefined); return r; };
export const completa = x => une(BASE, x || {});
export function revisa(x) { // → texto del error, o null
  if (!solo(x, Object.keys(BASE)) || x.v !== 1) return 'Formato no reconocido'; for (const k of ['temas', 'reportes']) if (x[k] !== undefined && !solo(x[k], Object.keys(BASE[k]))) return 'Tema o reporte no reconocido';
  for (const k of ['horario', 'max']) if (x[k] !== undefined && !solo(x[k], Object.keys(BASE[k]))) return 'Formato no reconocido'; for (const t of Object.values(x.temas || {})) if (!solo(t, ['modo', 'cada'])) return 'Formato no reconocido'; for (const t of Object.values(x.reportes || {})) if (!solo(t, ['activo', 'aviso', 'min', 'dias'])) return 'Formato no reconocido';
  const p = completa(x); if ([p.pausa, p.gravesSiempre, ...Object.values(p.reportes).flatMap(r => [r.activo, r.aviso])].some(b => typeof b !== 'boolean')) return 'Formato no reconocido';
  if (!min(p.horario.desde) || !min(p.horario.hasta) || p.horario.hasta - p.horario.desde < 120) return 'El horario debe abarcar al menos dos horas'; if (!dias(p.dias)) return 'Elige al menos un día';
  if (!ent(p.max.dia, 1, 4) || !ent(p.max.semana, 1, 20)) return 'El límite debe ser de 1 a 4 al día y de 1 a 20 por semana'; if (Object.values(p.temas).some(t => !MODOS.includes(t.modo) || !CADA.includes(t.cada))) return 'Frecuencia no reconocida';
  for (const r of Object.values(p.reportes)) { if (!min(r.min) || !dias(r.dias)) return 'Horario de reporte no válido'; if (r.activo && r.aviso && (r.min < p.horario.desde || r.min > p.horario.hasta - 60)) return 'Un reporte con aviso debe quedar dentro de tu horario de avisos'; } return null;
}
