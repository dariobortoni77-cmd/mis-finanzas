// La configuración a medias. Cada renglón se guarda por separado en tus ajustes (cifrado y sincronizado como lo demás): puedes cerrar Norte,
// seguir otro día o en otro dispositivo, y si agregas una cuenta en cada uno quedan las dos. Nada de esto es un saldo hasta que confirmas.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { hash } from '../dobles.js';
import { TIPOS } from './inicio.js';
export const SECCIONES = ['cuentas', 'recurrentes', 'compromisos', 'reservas', 'metas'], PASOS = ['cuentas', 'inversiones', 'tarjetas', 'recurrentes', 'reservas', 'metas', 'revisar'];
const P = 'inicio:', RE = /^inicio:(cuentas|recurrentes|compromisos|reservas|metas):(.+)$/, num = v => (v === '' || v == null || !isFinite(+v) ? null : +v);
export function lee(s) {
  const o = Object.fromEntries(SECCIONES.map(k => [k, []])); for (const [k, x] of Object.entries(s.wealth?.cfg || {})) { const m = RE.exec(k); if (m && x.v) o[m[1]].push({ ...x.v, clave: m[2] }); }
  for (const k of SECCIONES) o[k].sort((a, b) => (a.n || 0) - (b.n || 0) || (a.clave < b.clave ? -1 : 1)); return { ...o, tipoCambio: R.cfg(s, P + 'dolar'), paso: R.cfg(s, P + 'paso') || PASOS[0], respuestas: R.cfg(s, P + 'respuestas') || {}, terminado: R.cfg(s, P + 'terminado') || null };
}
export function pon(s, sec, x) { if (!SECCIONES.includes(sec)) throw new Error('Sección desconocida'); s.setupDone = true; /* un equipo "sin configurar" cede todo al otro al sincronizar (sync.js): un borrador a medias se perdería */ const clave = x.clave || C.uid(), { clave: _, ...v } = x; R.setCfg(s, `${P}${sec}:${clave}`, { ...v, n: x.n || C.now() }); return clave; }
export const quita = (s, sec, clave) => R.setCfg(s, `${P}${sec}:${clave}`, null);
export const marca = (s, k, v) => { if (!['dolar', 'paso', 'respuestas', 'terminado'].includes(k)) throw new Error('Dato desconocido'); R.setCfg(s, P + k, v); };
// Lo que ya se puede registrar, y lo que falta. Un renglón a medias no detiene a los demás: se queda en el borrador
export function plan(s) {
  const d = lee(s), faltan = [], usa = (sec, x, ok, texto) => { if (!ok) faltan.push({ sec, clave: x.clave, nombre: x.nombre || '', texto }); return ok; }, limpio = ({ n, clave, ...x }) => ({ clave, ...x });
  const cuentas = d.cuentas.filter(x => usa('cuentas', x, x.nombre?.trim() && TIPOS[x.tipo], 'Falta su nombre o qué tipo de cuenta es.')).map(limpio), hay = new Set(cuentas.map(x => x.clave)), en = x => hay.has(x.cuenta) || s.accounts.some(a => a.id === x.cuenta && !a.del);
  for (const x of cuentas) { if (num(x.saldo) == null) faltan.push({ sec: 'cuentas', clave: x.clave, nombre: x.nombre, texto: 'Falta su saldo.', despues: true }); if (x.tipo === 'tarjeta' && !(x.diaCorte && x.diaPago)) faltan.push({ sec: 'cuentas', clave: x.clave, nombre: x.nombre, texto: 'Faltan el día de corte y el de pago.', despues: true }); }
  const recurrentes = d.recurrentes.filter(x => usa('recurrentes', x, x.nombre?.trim() && num(x.monto) > 0 && en(x) && (num(x.dia) != null || x.frecuencia === 'biweekly'), 'Falta el monto, la cuenta o el día.')).map(limpio), compromisos = d.compromisos.filter(x => usa('compromisos', x, x.nombre?.trim() && num(x.monto) > 0 && en(x) && x.fecha, 'Falta el monto, la cuenta o la fecha.')).map(limpio);
  const conSaldo = x => en(x) && (() => { const c = cuentas.find(c => c.clave === x.cuenta); return !c || num(c.saldo) != null; })(), reservas = d.reservas.filter(x => usa('reservas', { nombre: 'Dinero apartado', ...x }, x.tipo && num(x.monto) > 0 && conSaldo(x), 'Falta el monto, o la cuenta todavía no tiene saldo.')).map(limpio), metas = d.metas.filter(x => usa('metas', x, x.nombre?.trim() && num(x.costo) > 0 && x.fecha, 'Falta cuánto cuesta o para cuándo.')).map(limpio);
  return { plan: { cuentas, recurrentes, compromisos, reservas, metas, ...(num(d.tipoCambio) > 0 ? { tipoCambio: num(d.tipoCambio) } : {}) }, faltan, respuestas: d.respuestas, vacio: !cuentas.length };
}
// Para saber si algo del borrador cambió desde la última vez que lo registraste
export const huella = s => hash(JSON.stringify(plan(s).plan));
