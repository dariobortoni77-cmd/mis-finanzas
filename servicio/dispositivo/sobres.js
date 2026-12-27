// Recordatorios de pago y alertas personales sin contarle nada al servicio. El dispositivo escribe el aviso, lo cifra para el iPhone
// que lo va a recibir y entrega el sobre cerrado con su fecha. Al cambiar un pago, Norte rehace los sobres sola: no hay nada que exportar.
import { cifra, b64u, mensaje } from '../src/push.js'; import { completa } from '../src/preferencias.js'; import { local, aUTC } from '../src/turnos.js'; import { CLARO, MAX_SOBRES, UMBRALES } from '../src/buzon.js';
const DIA = 864e5, mas = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10), corta = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s), une = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l.at(-1));
export const VISTA = 45; // días que cubre cada entrega; se renueva al abrir Norte

// pagos: [{ id, nombre, fecha }] pendientes. discreto: no menciona nombres en la pantalla bloqueada
export function planea({ pagos = [], condiciones = [], prefs, ahora, antes = [1, 0], hora = 540, discreto = true, avisoFinal = true }) {
  const P = completa(prefs), hoy = local(ahora).fecha, min = Math.min(Math.max(hora, P.horario.desde), P.horario.hasta - 60), por = new Map(), l = [], fin = d => Math.min(aUTC(d, min) + 12 * 36e5, aUTC(d, P.horario.hasta)); /* «mañana» no puede llegar mañana */ if (P.temas.pagos.modo !== 'avisar') return [];
  for (const p of pagos) for (const n of antes) { const d = mas(p.fecha, -n), t = aUTC(d, min); if (fin(d) > ahora && d <= mas(hoy, VISTA)) /* uno de hoy que quizá no salió sigue en pie; el servicio no lo repite */ por.set(d, [...(por.get(d) || []), { ...p, n }]); }
  for (const [d, ps] of [...por].sort()) { const di = n => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`), g = [...new Set(ps.map(p => p.n))].sort((a, b) => a - b), t = aUTC(d, min); // un solo aviso por día aunque venzan varios
    l.push({ id: 'd-' + d, cuando: t, vence: fin(d), titulo: 'Norte', cuerpo: discreto ? (ps.length > 1 ? `Tienes ${ps.length} pagos por revisar.` : `Tienes un pago por revisar para ${di(ps[0].n)}.`) : g.map(n => { const s = `${corta(une(ps.filter(p => p.n === n).map(p => corta(p.nombre, 40))), 180)}: ${di(n)}.`; return s[0].toUpperCase() + s.slice(1); }).join(' ') }); }
  for (const c of condiciones) if (UMBRALES[c.serie]?.includes(c.umbral)) l.push({ id: `c-${c.serie}-${String(c.umbral).replace('.', '')}-${hoy}`, si: { serie: c.serie, umbral: c.umbral, desde: hoy }, vence: ahora + VISTA * DIA, titulo: 'Norte', cuerpo: corta(c.texto, 200) });
  const ultimo = mas(hoy, VISTA + 1), r = l.slice(0, MAX_SOBRES - 1); if (avisoFinal && (pagos.length || condiciones.length)) { const t = aUTC(l.length > r.length ? mas(local(r.findLast(x => x.cuando).cuando).fecha, 1) : ultimo, min); r.push({ id: 'f-' + local(t).fecha, cuando: t, vence: t + 5 * DIA, titulo: 'Norte', cuerpo: 'Abre Norte para mantener tus recordatorios al día.' }); } return r;
}
export async function sella(sus, l, ruta) { const out = []; for (const { titulo, cuerpo, ...s } of l) out.push({ ...s, cuerpo: b64u(await cifra(sus, mensaje({ id: s.id, titulo, cuerpo, ruta }), null, CLARO)) }); return { v: 1, sus: { endpoint: sus.endpoint, keys: { p256dh: sus.keys.p256dh, auth: sus.keys.auth } }, sobres: out }; }
// Se llama al abrir Norte y al cambiar un pago. Solo rehace si cambió algo o pasó una semana. marca se guarda en la bóveda.
export async function actualiza({ deposito, id, sus, ruta, marca = {}, ...x }) {
  let l = planea(x); const prev = marca.condiciones || {}, hoy = local(x.ahora).fecha; // una condición ya armada conserva su identidad una semana, para no volver a avisar cada vez que se abre Norte
  const cond = {}; l = l.map(s => { if (!s.si) return s; const k = `${s.si.serie}-${s.si.umbral}`, d = prev[k] && Date.parse(hoy) - Date.parse(prev[k]) < 7 * DIA ? prev[k] : hoy; cond[k] = d; return { ...s, id: s.id.replace(hoy, d), si: { ...s.si, desde: d } }; });
  const h = JSON.stringify([sus.endpoint, sus.keys.p256dh, l.filter(s => !s.id.startsWith('f-')).map(s => [s.id, s.cuando, s.cuerpo])]); if (marca.h === h && x.ahora - marca.t < 7 * DIA) return { marca, cambio: false };
  await deposito.buzon(id, await sella(sus, l, ruta)); return { marca: { h, t: x.ahora, condiciones: cond }, cambio: true };
}
