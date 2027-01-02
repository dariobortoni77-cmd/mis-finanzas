// Centro de actualización: una fila por cuenta con lo que Norte espera, lo que confirmaste, de dónde salió, cuánto difieren y qué puedes hacer.
// No calcula saldos ni concilia: junta estado.js, conciliar.js y cortes.js. Dejar una diferencia pendiente también es una respuesta válida.
import * as C from '../core.js';
import { estados, ESTADOS } from './estado.js';
import * as Q from './conciliar.js';
import { repetidos } from './repetidos.js';
import { historial, deshace } from './cambios.js';
import { intact } from '../diario.js';
import { revisa } from './inicio.js';
const { r2, todayStr } = C, num = v => (v === '' || v == null || !isFinite(+v) ? null : +v), cuenta = (s, id) => s.accounts.find(a => a.id === id);
// En una tarjeta se compara lo que debes hoy, sin las mensualidades que todavía no se facturan
const visto = (s, a, v, asOf) => (v == null ? null : a.type === 'credito' ? r2(-v - (C.cardStatus(s, a.id, asOf).msiPending || 0)) || 0 : v);
const ultima = a => { const c = a.corte && { saldo: a.type === 'credito' ? r2(-a.corte.base) || 0 : a.corte.base, fecha: a.corte.fecha, hora: a.corte.hora, fuente: a.corte.fuente, at: a.corte.at, inicial: true }, r = a.type === 'inversion' ? a.revisada && { saldo: a.revisada.saldo, fecha: a.revisada.fecha, hora: a.revisada.hora, fuente: a.revisada.fuente, at: a.revisada.at } : a.reported?.amt != null && { saldo: a.reported.visto?.saldo ?? a.reported.amt, fecha: a.reported.date, hora: a.reported.visto?.hora || null, fuente: a.reported.visto?.fuente || 'Tu banco', at: a.reported.at || 0 }; return [c, r].filter(Boolean).sort((x, y) => x.fecha.localeCompare(y.fecha) || x.at - y.at).at(-1) || null; };
export const ACCIONES = { confirmar: 'Confirmar saldo', explicar: 'Ver qué pudo pasar', ajustar: 'Ajuste provisional', sustituir: 'Ya sé qué fue', aclarar: 'Aclarar', repetido: '¿Es el mismo?', revisar: 'Revisar pendientes', completar: 'Completar', historial: 'Ver historial' };
const POR = { ajuste: 'sustituir', aclarar: 'aclarar', repetido: 'repetido', por_revisar: 'revisar', falta: 'completar' };
export function filas(s, { asOf = todayStr() } = {}) {
  const inv = estados(s, { asOf }), dif = Q.abiertas(s, { asOf }); return inv.filter(x => x.tipo === 'cuenta').map(x => {
    const a = cuenta(s, x.acc), u = ultima(a), l = dif.filter(d => d.acc === a.id), ef = l.find(d => d.que === 'efectivo'), acc = ['confirmar']; if (l.length) acc.push('explicar'); if (ef) acc.push('ajustar'); for (const d of x.diferencias) if (POR[d.que] && !acc.includes(POR[d.que])) acc.push(POR[d.que]); acc.push('historial');
    return { acc: a.id, nombre: a.name, tipo: a.type, negocio: x.negocio, deuda: a.type === 'credito', esperado: visto(s, a, x.valor, asOf), confirmado: u ? { saldo: u.saldo ?? null, fecha: u.fecha, hora: u.hora || null, inicial: !!u.inicial } : null, actualizado: x.actualizado?.fecha || null, origen: u?.fuente || x.fuente || null, dif: ef ? (a.type === 'credito' ? r2(-ef.dif) : ef.dif) : u?.saldo != null ? 0 : null, otras: l.filter(d => d !== ef), confianza: x.estado, etiqueta: ESTADOS[x.estado], motivo: x.motivo, diferencias: x.diferencias, posiciones: inv.filter(y => y.tipo === 'inversion' && y.acc === a.id), acciones: acc };
  });
}
// Varias a la vez. Cada cuenta se guarda por separado: si una tiene un error, las demás no se pierden. Sin confirmar, solo compara
export function confirmaVarias(s, dev, lista, { confirmado = false } = {}) {
  const res = []; for (const x of lista) { if (num(x.saldo) == null && num(x.dolares) == null && !Object.keys(x.titulos || {}).length) { res.push({ acc: x.acc, nombre: cuenta(s, x.acc)?.name, errs: [], saltada: true }); continue; } const r = confirmado ? Q.registra(s, dev, x, { confirmado: true }) : Q.compara(s, x); res.push({ ...r, acc: x.acc, nombre: cuenta(s, x.acc)?.name }); }
  const ids = res.map(r => r.id).filter(Boolean); return { res, cuadran: res.filter(r => !r.errs.length && !r.saltada && r.cuadra).length, difieren: res.filter(r => !r.errs.length && !r.saltada && !r.cuadra).length, errores: res.filter(r => r.errs.length).length, ids, deshacer: () => [...ids].reverse().flatMap(id => deshace(s, dev, id).errs) };
}
// Todas las preguntas abiertas de una cuenta, o de todas, en un solo lugar
export function preguntas(s, acc = null) {
  const de = x => !acc || x === acc, out = []; for (const x of Q.porAclarar(s)) if (de(x.acc)) out.push({ que: 'aclarar', id: `aclarar|${x.acc}|${x.tx}`, ...x }); for (const x of repetidos(s)) if (de(x.acc) || de(x.to)) out.push({ ...x, que: 'repetido', tx: x.id, id: `repetido|${x.id}|${x.con}`, par: { id: x.id, con: x.con } });
  for (const x of Q.sugiere(s)) { const a = s.tx.find(t => t.id === x.ajuste); if (de(a.acc)) out.push({ que: 'sugerencia', id: `sugerencia|${x.ajuste}|${x.tx}`, ...x, acc: a.acc }); } for (const x of Q.ajustes(s)) if (de(x.acc)) out.push({ que: 'ajuste', ...x, ajuste: x.id, id: `ajuste|${x.id}`, texto: `Ajuste provisional del ${x.fecha}: falta saber qué fue.` }); return out;
}
// Lo que pasó con una cuenta (o con todas), de lo último a lo primero, y si se puede deshacer
// Solo se comprueban los que se van a mostrar: con años de uso, revisar todo el diario para enseñar 60 renglones tardaba segundos
export function traza(s, acc = null, max = Infinity) {
  const de = acc && new Set(s.tx.filter(t => t.acc === acc || t.to === acc).map(t => t.id)), nulos = new Set(historial(s, 'deshacer').map(e => e.of)), out = [];
  const l = (s.wealth?.journal || []).filter(e => e.type === 'situacion' && (!acc || e.datos?.acc === acc || e.cambios?.some(c => c.l === 'tx' && de.has(c.id)))).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (let i = l.length; i-- && out.length < max;) { const e = l[i]; if (!intact(e)) continue; out.push({ id: e.id, at: e.at, accion: e.accion, texto: e.porque, dispositivo: e.dev || null, datos: e.datos, deshecho: nulos.has(e.id), puede: e.accion !== 'deshacer' && !nulos.has(e.id) }); } return out;
}
// Lo que quedó sin saberse al empezar. Nada de esto impide usar Norte
export const porCompletar = s => revisa(s).cuentas.flatMap(c => [...c.faltan.map(t => ({ acc: c.acc, nombre: c.nombre, texto: t })), ...(['parcial', 'no'].includes(c.historial) ? [{ acc: c.acc, nombre: c.nombre, texto: 'Su historial anterior está incompleto.', opcional: true }] : [])]);
