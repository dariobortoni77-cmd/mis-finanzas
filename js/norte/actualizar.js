// Actualizar saldos, sin dibujo: lo que Norte espera, lo que confirmaste, la diferencia, las preguntas abiertas y cómo resolverlas.
// Junta el centro de actualización y la conciliación. No calcula saldos.
import { CASH_USD } from '../core.js';
import * as CE from '../situacion/centro.js';
import * as Q from '../situacion/conciliar.js';
import * as R from '../situacion/repetidos.js';
import { categorias, cuenta as laCuenta } from './catalogo.js';
import { numero, hoy } from './formato.js';
const VISTO = 'Lo viste en tu cuenta', usd = f => f.posiciones.find(p => p.ticker === CASH_USD)?.titulos || 0;
const fila = f => ({ acc: f.acc, nombre: f.nombre, tipo: f.tipo, negocio: f.negocio, deuda: f.deuda, espera: f.esperado, dolares: usd(f), confirmado: f.confirmado, origen: f.origen, dif: f.dif, compara: f.dif == null || (f.dif === 0 && (!f.confirmado || f.confirmado.inicial)) ? 'sin' : f.dif === 0 ? 'cuadra' : 'difiere', confianza: f.confianza, etiqueta: f.etiqueta, motivo: f.motivo, otras: f.otras.map(o => ({ que: o.que, dif: o.dif })), titulos: f.posiciones.filter(p => p.ticker !== CASH_USD).map(p => ({ ticker: p.ticker, titulos: p.titulos })) });
export const cuentas = s => CE.filas(s).map(fila), primeroPendientes = (a, b) => (b.confianza === 'pendiente') - (a.confianza === 'pendiente');
// Varias a la vez: primero se compara y solo después, con tu toque, se guarda. lista: [{ acc, saldo }] tal como se escribió
export function compara(s, dev, lista, { fecha, hora } = {}) {
  const l = lista.map(x => ({ acc: x.acc, saldo: numero(x.saldo), fecha: fecha || hoy(), hora: hora || null, fuente: VISTO })); if (l.some(x => x.saldo != null && !isFinite(x.saldo))) return { errs: ['Revisa los saldos: escribe solo números.'] }; if (!l.some(x => x.saldo != null)) return { errs: ['Escribe al menos un saldo.'] };
  return { errs: [], lista: l, filas: CE.confirmaVarias(s, dev, l).res.filter(r => !r.saltada).map(r => ({ acc: r.acc, nombre: r.nombre, error: r.errs[0] || null, cuadra: !!r.cuadra, dif: r.errs.length || r.cuadra ? null : r.filas[0].dif })) };
}
export const guardaVarias = (s, dev, lista, o) => CE.confirmaVarias(s, dev, lista, o);

// ---------- Preguntas ----------
const OPCIONES = { aclarar: [['incluido', 'Ya estaba incluido'], ['despues', 'Pasó después']], repetido: [['mismo', 'Es el mismo'], ['dos', 'Son dos']], sugerencia: [['era', 'Sí, era eso'], ['aparte', 'No, es aparte']] };
export const preguntas = (s, acc = null) => CE.preguntas(s, acc).filter(x => x.que !== 'ajuste').map(x => ({ id: x.id, que: x.que, texto: x.texto, opciones: OPCIONES[x.que].map(([id, texto]) => ({ id, texto })) }));
export function responde(s, dev, id, r, o) {
  const x = CE.preguntas(s).find(q => q.id === id); if (!x) return { errs: ['Esa pregunta ya no aplica.'] }; const con = (t, q) => ({ ...q, texto: t });
  if (x.que === 'aclarar' && ['incluido', 'despues'].includes(r)) return con('Aclarado.', Q.aclara(s, dev, x, r, o)); if (x.que === 'repetido' && r === 'mismo') return con('Queda uno.', R.esElMismo(s, dev, x.par, o)); if (x.que === 'repetido' && r === 'dos') return con('Anotado.', R.sonDos(s, dev, x.par, o));
  if (x.que === 'sugerencia' && r === 'era') return con('El ajuste se redujo.', Q.vincula(s, dev, x.ajuste, x.tx, { ...o, deMas: x.deMas })); if (x.que === 'sugerencia' && r === 'aparte') return con('Anotado.', Q.noEra(s, dev, x.ajuste, x.tx, o)); return { errs: ['Elige una respuesta.'] };
}

// ---------- Una cuenta ----------
const base = f => (f.confirmado && !f.confirmado.inicial ? { acc: f.acc, saldo: f.confirmado.saldo, fecha: f.confirmado.fecha, hora: f.confirmado.hora, fuente: f.origen } : null);
export function cuenta(s, acc) {
  const f = CE.filas(s).find(x => x.acc === acc); if (!f) return null; const b = base(f), ef = f.dif && b ? Q.compara(s, b).filas?.[0] : null;
  return { ...fila(f), inversion: f.tipo === 'inversion', explica: f.dif && b ? { causas: (ef?.causas || []).slice(0, 5).map(c => ({ texto: c.texto, exacto: !!c.exacto })), falta: ef && { tipo: ef.dif < 0 ? 'gasto' : 'ingreso', monto: Math.abs(ef.dif), cuenta: acc, fecha: f.confirmado.fecha } } : null, ajustes: Q.ajustes(s).filter(x => x.acc === acc).map(x => ({ id: x.id, fecha: x.fecha, faltaba: x.faltaba, resta: x.resta, tipo: x.resta < 0 ? 'gasto' : 'ingreso', categorias: categorias(s, x.resta < 0 ? 'gasto' : 'ingreso') })) };
}
// titulos: { CLAVE: lo escrito }. Lo que no escribiste no se confirma
export function confirma(s, dev, acc, { saldo, fecha, hora, fuente, dolares, titulos = {} }, o) {
  const t = Object.fromEntries(Object.entries(titulos).map(([k, v]) => [k, numero(v)]).filter(([, v]) => v != null)), d = numero(dolares);
  return Q.registra(s, dev, { acc, saldo: numero(saldo), fecha, hora: hora || null, fuente: String(fuente || '').trim() || VISTO, ...(Object.keys(t).length ? { titulos: t } : {}), ...(d != null ? { dolares: d } : {}) }, o);
}
export function ajusteProvisional(s, dev, acc, o) { const f = CE.filas(s).find(x => x.acc === acc), b = f && base(f); return b ? Q.provisional(s, dev, b, o) : { errs: ['Primero confirma el saldo de esa cuenta.'] }; }
// El movimiento real toma el lugar del ajuste; el saldo no cambia
export function explicaAjuste(s, dev, id, { tipo, monto, categoria, desc, fecha }, o) { const x = Q.ajustes(s).find(a => a.id === id); if (!x || !laCuenta(s, x.acc)) return { errs: ['Ese ajuste ya no está pendiente.'] }; return Q.sustituye(s, dev, id, { kind: tipo, amt: numero(monto), cat: categoria, desc, acc: x.acc, date: fecha }, o); }
