// Configuración inicial, sin dibujo: el borrador por pasos, lo que falta, cómo quedaría y la confirmación.
// Nada del borrador cuenta como saldo hasta confirmar.
import * as C from '../core.js';
import * as B from '../situacion/borrador.js';
import * as I from '../situacion/inicio.js';
import { porCompletar } from '../situacion/centro.js';
import { numero } from './formato.js';
export const PASOS = [['cuentas', 'Cuentas'], ['inversiones', 'Inversiones'], ['tarjetas', 'Tarjetas y deudas'], ['recurrentes', 'Se repite'], ['reservas', 'Apartado'], ['metas', 'Metas'], ['revisar', 'Revisar']].map(([id, nombre]) => ({ id, nombre }));
export const CUENTA = { banco: 'Cuenta de banco', efectivo: 'Efectivo', apartado: 'Ahorro o apartado', dolares: 'Cuenta en dólares' }, DEUDA = { tarjeta: 'Tarjeta de crédito', prestamo: 'Préstamo' }, HISTORIAL = I.HISTORIAL;
const MAL = ['Revisa las cantidades: escribe solo números.'], BIEN = { errs: [] };
export function borrador(s) { const d = B.lee(s), i = Math.max(0, PASOS.findIndex(p => p.id === d.paso)); return { paso: PASOS[i].id, i, anterior: PASOS[i - 1]?.id || null, siguiente: PASOS[i + 1]?.id || null, todas: d.cuentas, cuentas: d.cuentas.filter(x => x.tipo in CUENTA || !x.tipo), casas: d.cuentas.filter(x => x.tipo === 'casa'), deudas: d.cuentas.filter(x => x.tipo in DEUDA), recurrentes: d.recurrentes, compromisos: d.compromisos, reservas: d.reservas, metas: d.metas, tipoCambio: d.tipoCambio ?? null }; }
export const vaA = (s, paso) => B.marca(s, 'paso', paso);
// Un renglón a medias se acepta; una cantidad que no es número, no
function pon(s, sec, x) { if ([x.saldo, x.monto, x.costo, x.apartado, x.titulos, x.precio].some(v => v != null && (!isFinite(v) || (v < 0 && sec !== 'cuentas')))) return { errs: MAL }; B.pon(s, sec, x); return BIEN; }
const t = v => String(v || '').trim();
// era: el renglón que se edita ({} si es nuevo). f: lo escrito, con la cuenta ya como su clave
export const guarda = {
  cuenta: (s, era, f) => { const usd = f.tipo === 'dolares', v = numero(f.saldo); return v != null && !isFinite(v) ? { errs: MAL } : pon(s, 'cuentas', { ...era, nombre: t(f.nombre), tipo: f.tipo, propio: f.propio, saldo: usd ? 0 : v, dolares: usd && v ? { monto: v, costoMxn: numero(f.costo) } : undefined, fecha: f.fecha, hora: f.hora || null, historial: f.historial, fuente: 'Lo viste en tu cuenta' }); },
  casa: (s, era, f) => pon(s, 'cuentas', { ...era, tipo: 'casa', nombre: t(f.nombre), saldo: numero(f.saldo), fecha: f.fecha, hora: f.hora || null, historial: f.historial }),
  posicion: (s, casa, f) => { const ticker = t(f.ticker).toUpperCase(), q = casa.posiciones || [], x = { ticker, titulos: numero(f.titulos), promedio: numero(f.promedio), precio: numero(f.precio), moneda: f.moneda, costoMxn: numero(f.costoMxn) }; if (q.some(p => p.ticker === ticker)) return { errs: [`${ticker} ya está en ${casa.nombre}.`] }; if ([x.titulos, x.promedio, x.precio, x.costoMxn].some(v => v != null && !(isFinite(v) && v >= 0))) return { errs: MAL }; return pon(s, 'cuentas', { ...casa, posiciones: [...q, x] }); },
  sinPosicion: (s, casa, i) => pon(s, 'cuentas', { ...casa, posiciones: casa.posiciones.filter((_, j) => j !== i) }),
  deuda: (s, era, f) => pon(s, 'cuentas', { ...era, nombre: t(f.nombre), tipo: f.tipo, propio: f.propio, saldo: numero(f.saldo), diaCorte: numero(f.diaCorte), diaPago: numero(f.diaPago), limite: numero(f.limite), tasa: numero(f.tasa), fecha: f.fecha, hora: f.hora || null, historial: f.historial }),
  recurrente: (s, era, f) => pon(s, 'recurrentes', { ...era, nombre: t(f.nombre), tipo: f.tipo, monto: numero(f.monto), cuenta: f.cuenta || null, frecuencia: f.frecuencia, dia: numero(f.dia) }),
  compromiso: (s, era, f) => pon(s, 'compromisos', { ...era, nombre: t(f.nombre), monto: numero(f.monto), fecha: f.fecha, cuenta: f.cuenta || null }),
  reserva: (s, era, f) => pon(s, 'reservas', { ...era, tipo: f.tipo, monto: numero(f.monto), cuenta: f.cuenta || null }),
  meta: (s, era, f) => pon(s, 'metas', { ...era, nombre: t(f.nombre), costo: numero(f.costo), fecha: f.fecha, apartado: numero(f.apartado) ?? 0 }),
  tipoCambio: (s, v) => { const x = numero(v); if (x != null && !(x > 0 && isFinite(x))) return { errs: ['Revisa el tipo de cambio.'] }; B.marca(s, 'dolar', x); return BIEN; }
};
export const quita = (s, sec, x) => { B.quita(s, sec, x.clave); return { errs: [], deshacer: () => { B.pon(s, sec, x); return []; } }; };

// ---------- Revisar y confirmar ----------
const ETI = { si: 'Sí', no: 'No', total: 'El total', promedio: 'El promedio' };
export function revision(s) {
  const p = B.plan(s), r = I.prepara(s, p.plan, { ...p.respuestas }), f = r.foto, foto = I.inicial(s), vivas = new Set(s.accounts.filter(a => !a.del).map(a => a.id)), hecho = !!foto && B.lee(s).terminado === B.huella(s) && p.plan.cuentas.every(c => vivas.has(I.idCuenta(c)));
  return { hecho, puede: !p.vacio && !r.errs.length && !r.preguntas.length, errs: r.errs, preguntas: r.preguntas.map(q => ({ id: q.id, texto: q.texto, opciones: q.opciones.map(o => ({ id: o, texto: ETI[o] || o })) })), cuentas: f.cuentas.filter(c => !c.negocio).map(c => ({ nombre: c.nombre, sabe: !!c.sabe, fecha: c.fecha || null, hora: c.hora || null, valor: c.sabe ? c.valor : null })), neto: f.personal.neto, negocio: f.cuentas.some(c => c.negocio) ? f.negocio : null, despues: p.faltan.map(x => `${x.nombre ? `${x.nombre}: ` : ''}${x.texto}`), avisos: r.avisos, confirmada: foto && { fecha: foto.asOf, neto: foto.personal.neto } };
}
export const contesta = (s, id, o) => B.marca(s, 'respuestas', { ...B.lee(s).respuestas, [id]: o });
export function confirma(s, dev, o) { const marca = B.huella(s), p = B.plan(s), a = I.aplica(s, dev, p.plan, { ...o, respuestas: { ...p.respuestas } }); if (a.errs.length) return a; if (!I.inicial(s)) I.congela(s, dev, o); B.marca(s, 'terminado', marca); return a; }

// ---------- Por completar ----------
// Completar no mueve el punto de partida
export function pendientes(s) {
  const l = porCompletar(s); return { hay: !!l.length, pide: l.filter(x => !x.opcional && !(/^No tiene saldo/.test(x.texto) && l.some(y => y.acc === x.acc && /^Falta su saldo/.test(y.texto)))).map(x => ({ nombre: x.nombre, texto: x.texto })), opcional: l.filter(x => x.opcional).map(x => x.nombre), tarjetas: s.accounts.filter(a => !a.del && a.type === 'credito' && !a.prestamo && !(a.cutDay && a.payDay)).map(a => ({ acc: a.id, nombre: a.name })), posiciones: C.liveTx(s).filter(x => x.kind === 'posicion' && !x.cost && !x.costUSD).map(x => ({ tx: x.id, ticker: x.ticker, titulos: x.qty })) };
}
export const completaTarjeta = (s, dev, acc, f, o) => I.completa(s, dev, { acc }, { diaCorte: numero(f.corte), diaPago: numero(f.pago) }, o), completaCosto = (s, dev, tx, f, o) => I.completa(s, dev, { tx }, { costo: numero(f.costo) }, o);
