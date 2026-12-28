// Qué trabajo toca y por qué. Solo decide: no consulta, no envía y no gasta. APAGADA: nada la llama todavía.
// Cada trabajo tiene un periodo (día, semana, mes). Un periodo se hace una vez y nunca hacia atrás, aunque cambie el reloj.
// Si estuvo apagada, hace solo el periodo más reciente: lo atrasado se cuenta, no se acumula.
import { local, aUTC } from './turnos.js';
const DIA = 864e5, H = 36e5, sig = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10), dow = f => new Date(f + 'T00:00:00Z').getUTCDay();
// cada: 'dia' (lunes a viernes) | 'semana' (día fijo) | 'mes' (primer día con ese número). ia: usa Claude, así que gasta de tu límite
export const TRABAJOS = {
  mercado: { nombre: 'Vigilancia del mercado', cada: 'dia', min: 18 * 60, peso: 1, vale: 20 }, matutino: { nombre: 'Reporte matutino', cada: 'dia', min: 420, peso: 0, vale: 5 }, nocturno: { nombre: 'Reporte nocturno', cada: 'dia', min: 1230, peso: 0, vale: 9 },
  documentos: { nombre: 'Documentos oficiales de bancos', cada: 'semana', dia: 1, min: 600, peso: 1, vale: 96 }, oportunidades: { nombre: 'Revisión semanal de oportunidades', cada: 'semana', dia: 6, min: 480, peso: 2, vale: 60 }, semanal: { nombre: 'Reporte semanal', cada: 'semana', dia: 6, min: 540, peso: 0, vale: 36, tras: 'oportunidades' },
  negocios: { nombre: 'Negocios e ingresos adicionales', cada: 'mes', dia: 3, min: 600, peso: 3, vale: 24 * 10, ia: true }, mensual: { nombre: 'Reporte mensual', cada: 'mes', dia: 5, min: 540, peso: 0, vale: 24 * 6, tras: 'negocios' },
  profunda: { nombre: 'Investigación profunda', motivo: true, peso: 3, ia: true } };
export const LIMITES = { iaMes: 10, iaDia: 1, intentos: 4, motivos: 20, caduca: 30 * DIA };
export const nueva = () => ({ v: 1, hecho: {}, tope: 0, fallas: {}, motivos: [], vistos: {}, ia: [], saltados: {} });
// El último periodo que ya debió empezar
export function periodo(T, ahora) {
  const f = local(ahora).fecha; for (let i = 0; i < 40; i++) { const d = sig(f, -i), va = T.cada === 'dia' ? ![0, 6].includes(dow(d)) : T.cada === 'semana' ? dow(d) === T.dia : +d.slice(8) === T.dia; if (va && aUTC(d, T.min) <= ahora) return { id: d, t: aUTC(d, T.min) }; } return null;
}
// Motivo público para investigar a fondo: { clave, porque, nivel 1 a 3, doc }. El mismo documento no se investiga dos veces
export function motivo(e, m, ahora) {
  const id = `${m.clave}|${m.doc || m.porque}`; if (!m.clave || !m.porque || e.vistos[id] || e.motivos.some(x => x.id === id)) return false; e.motivos.push({ id, clave: String(m.clave), porque: String(m.porque), nivel: Math.min(3, Math.max(1, m.nivel || 1)), t: ahora });
  e.motivos.sort((a, b) => b.nivel - a.nivel || a.t - b.t); e.motivos.length = Math.min(e.motivos.length, LIMITES.motivos); return true;
}
const iaCabe = (e, ahora, L, van) => { const f = local(ahora).fecha; return e.ia.filter(x => x.f === f).length + van < L.iaDia && e.ia.filter(x => x.f.slice(0, 7) === f.slice(0, 7)).length + van < L.iaMes; }; // van: las que ya salen en esta misma vuelta
// Lo que toca ahora, de lo barato a lo caro. activos: solo corre lo que esté encendido. iaPermitida: autorización tuya aparte
export function toca(e, ahora, { activos = [], iaPermitida = false, limites = LIMITES } = {}) {
  const l = [], por = {}, no = (k, x) => { por[k] = x; }; ahora = Math.max(ahora, e.tope); // reloj atrasado: se queda en lo último visto
  for (const [k, T] of Object.entries(TRABAJOS)) {
    if (!activos.includes(k)) { no(k, 'apagado'); continue; } const F = e.fallas[k]; let id = null, extra = {};
    if (T.motivo) { const m = e.motivos.find(m => ahora - m.t < limites.caduca); if (!m) { no(k, 'sin motivo'); continue; } id = m.id; extra = { motivo: m }; }
    else { const p = periodo(T, ahora); if (!p || (e.hecho[k] && p.id <= e.hecho[k])) { no(k, 'al día'); continue; } if (ahora - p.t > T.vale * H) { no(k, 'ya no sirve: espera el siguiente'); continue; } id = p.id;
      if (T.tras && activos.includes(T.tras)) { const q = periodo(TRABAJOS[T.tras], ahora), listo = !q || (e.hecho[T.tras] || '') >= q.id, F2 = e.fallas[T.tras], rendido = F2?.id === q?.id && F2.n >= limites.intentos; if (!listo && !rendido && ahora - p.t < 3 * H) { no(k, 'espera ' + TRABAJOS[T.tras].nombre.toLowerCase()); continue; } extra = { completo: listo }; } }
    if (F?.id === id) { if (F.n >= limites.intentos) { no(k, 'falló; queda para el siguiente'); continue; } if (ahora < F.hasta) { no(k, 'descansa tras una falla'); continue; } }
    if (T.ia && !iaPermitida) { no(k, 'sin autorización para usar Claude'); continue; } if (T.ia && !iaCabe(e, ahora, limites, l.filter(x => x.ia).length)) { no(k, 'límite de investigaciones'); continue; }
    l.push({ trabajo: k, id, nombre: T.nombre, peso: T.peso, ia: !!T.ia, ...extra });
  }
  return { toca: l.sort((a, b) => a.peso - b.peso), por };
}
// Antes de empezar se aparta el uso de Claude: si se apaga a la mitad, cuenta como usado
export function empieza(e, x, ahora) { e.tope = Math.max(e.tope, ahora); if (x.ia) { e.ia.push({ f: local(e.tope).fecha, k: x.trabajo }); e.ia = e.ia.slice(-60); } }
export function termina(e, x, ahora, { ok, espera = 0 }) {
  e.tope = Math.max(e.tope, ahora); const k = x.trabajo, T = TRABAJOS[k], F = e.fallas[k];
  if (!ok) { const n = F?.id === x.id ? F.n + 1 : 1; e.fallas[k] = { id: x.id, n, hasta: e.tope + Math.max(espera, [0, 15, 60, 240, 720][Math.min(n, 4)] * 6e4) }; if (T.motivo && n >= LIMITES.intentos) quita(e, x.id, e.tope); return; }
  delete e.fallas[k]; if (T.motivo) quita(e, x.id, e.tope); else if (!(e.hecho[k] >= x.id)) { const a = e.hecho[k]; if (a) { let n = 0; for (let d = sig(x.id, -1); d > a && n < 400; d = sig(d, -1)) if (T.cada === 'dia' ? ![0, 6].includes(dow(d)) : T.cada === 'semana' ? dow(d) === T.dia : +d.slice(8) === T.dia) n++; if (n) e.saltados[k] = (e.saltados[k] || 0) + n; } e.hecho[k] = x.id; }
}
function quita(e, id, t) { e.motivos = e.motivos.filter(m => m.id !== id); e.vistos[id] = t; const l = Object.entries(e.vistos).sort((a, b) => b[1] - a[1]); if (l.length > 400) e.vistos = Object.fromEntries(l.slice(0, 400)); }
