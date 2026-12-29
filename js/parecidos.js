// Un solo criterio para "¿esto ya está?": capturas entre sí, contra lo registrado y contra lo importado del banco.
// Solo señala: nunca borra, nunca junta. Dos compras iguales y legítimas siempre se pueden registrar las dos.
// La conciliación con un estado de cuenta (conciliacion.js) empareja después con su propia regla de ±3 días, y ve estas compras como registradas.
import * as C from './core.js';
import { parecido } from './dobles.js';
const cents = v => Math.round(v * 100), KIND = { reembolso: 'in', ingreso: 'in', gasto: 'out' };
export const SEG = { repetida: 90, misma: 1200 }; // el mismo origen dos veces en 90 s; dos orígenes distintos en 20 min
const BANCO = 3, MANO = 1, SMS = new Set(['aviso', 'correo', 'sms']);

// a, b: { id, kind, amt, cur, acc, date, at, origen, tx }. Devuelve por qué se parecen, o null
export function parecen(a, b) {
  if (a.id === b.id || !(a.amt > 0) || cents(a.amt) !== cents(b.amt) || (a.cur || 'MXN') !== (b.cur || 'MXN') || KIND[a.kind] !== KIND[b.kind] || (a.acc && b.acc && a.acc !== b.acc)) return null;
  const s = a.at && b.at ? Math.abs(a.at - b.at) / 1000 : null, dias = Math.abs(C.diffDays(a.date, b.date));
  if (a.origen && b.origen) {
    if (a.origen === b.origen) return s != null && s <= SEG.repetida ? { por: 'repetida', peso: 2, texto: 'Llegó dos veces casi al mismo tiempo.' } : null;
    // Un aviso del banco puede tardar; lo que escribiste a mano también
    const lejos = SMS.has(a.origen) || SMS.has(b.origen) || a.origen === 'atajo' || b.origen === 'atajo' || a.origen === 'voz' || b.origen === 'voz';
    return s != null && s <= SEG.misma ? { por: 'misma', peso: 3, texto: 'Hay otra captura igual, de otro origen, casi a la misma hora.' } : lejos && dias <= MANO ? { por: 'misma', peso: 1, texto: 'Hay otra captura igual ese día, de otro origen.' } : null;
  }
  const t = a.tx || b.tx; if (!t) return null;
  if (t.src === 'import') return dias <= BANCO ? { por: 'banco', peso: 2, texto: 'Tu banco ya trajo un movimiento igual en esos días.' } : null;
  return dias <= MANO ? { por: 'registrado', peso: 2, texto: 'Ya registraste uno igual.' } : null;
}
// Uno registrado explica UNA captura de cada origen (la de Apple Pay y también el aviso del banco): si compraste dos cafés iguales y registraste uno, el segundo sale limpio
// ya(id, origen): ¿ese ya explicó otra captura de ese origen? dos(i, id): ya dijiste que son dos compras
export function reparte(caps, otros, ya = () => false, dos = () => false) {
  const all = []; caps.forEach((a, i) => { otros.forEach((b, j) => { const p = parecen(a, b); if (p && !ya(b.id, a.origen) && !dos(i, b.id)) all.push({ i, j: 'o' + j, b, p, d: a.at && b.at ? Math.abs(a.at - b.at) : 1e12 }); }); caps.forEach((b, j) => { if (j < i) { const p = parecen(a, b); if (p && !ya(b.id, a.origen) && !dos(i, b.id)) all.push({ i, j: 'c' + j, b, p, d: Math.abs((a.at || 0) - (b.at || 0)) }); } }); });
  // Una de cada pareja queda limpia (la primera); la otra lleva la pregunta
  for (const x of all) { const c = caps[x.i], t = x.b.tx; x.n = t ? parecido(c.merch || c.desc, t.merch || t.desc) : 0; x.f = Math.abs(C.diffDays(c.date, x.b.date)); } // con la hora empatada (el banco no la trae): el mismo comercio y luego el día más cercano
  all.sort((x, y) => y.p.peso - x.p.peso || x.d - y.d || y.n - x.n || x.f - y.f || x.i - y.i || (x.j < y.j ? -1 : 1)); const usado = new Set(), out = new Map();
  for (const { i, j, b, p } of all) { const k = j + caps[i].origen; if (out.has(i) || usado.has(k)) continue; out.set(i, { con: b.id, registrado: !!b.tx, ...p }); usado.add(k); }
  return out;
}
