// Horarios de los reportes en hora de Ciudad de México
export const ZONA = 'America/Mexico_City';
const F = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function local(t) { const p = Object.fromEntries(F.formatToParts(new Date(t)).map(x => [x.type, x.value])), fecha = `${p.year}-${p.month}-${p.day}`; return { fecha, min: +p.hour * 60 + +p.minute, dia: new Date(fecha + 'T00:00:00Z').getUTCDay() }; }
export function aUTC(fecha, min) { const q = Date.parse(fecha + 'T00:00:00Z') + min * 6e4, d = x => { const l = local(x); return Date.parse(l.fecha + 'T00:00:00Z') + l.min * 6e4 - x; }; return q - d(q - d(q)); }
// Horas durante las que todavía tiene sentido prepararlo. Uno atrasado más que eso se omite, no se acumula. El horario viene de las preferencias.
const VALE = { matutino: 5, nocturno: 9, semanal: 36 }; import { BASE } from './preferencias.js'; const activos = r => Object.entries(r).filter(([, T]) => T.activo);
const sig = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), dow = f => new Date(f + 'T00:00:00Z').getUTCDay();
export function pendientes(ahora, reportes = BASE.reportes) {
  const f = local(ahora).fecha, l = []; for (const [tipo, T] of activos(reportes)) for (let i = 0; i <= 2; i++) { const d = sig(f, -i); if (!T.dias.includes(dow(d))) continue; const t = aUTC(d, T.min); if (t <= ahora) { if (ahora - t < VALE[tipo] * 36e5) l.push({ id: `${d}:${tipo}`, tipo, fecha: d, t }); break; } } return l;
}
export function proximo(ahora, reportes = BASE.reportes) { const f = local(ahora).fecha; let m = Infinity; for (const [, T] of activos(reportes)) for (let i = 0; i < 8; i++) { const d = sig(f, i), t = aUTC(d, T.min); if (T.dias.includes(dow(d)) && t > ahora) { m = Math.min(m, t); break; } } return m; }
