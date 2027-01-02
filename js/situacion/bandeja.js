// Todo lo que espera tu confirmación, venga de donde venga, con el mismo trato: confirmar, corregir o cancelar.
// captura.js sigue siendo el transporte (lee, limpia y no repite entregas); aquí cada captura se vuelve una entrada de entrada.js,
// que es la única que registra. Así Apple Pay, el atajo, el dictado, un comprobante o el formulario hacen las mismas preguntas.
// No usa red ni activa nada: recibe() trabaja con el texto que se le entregue.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import * as Cap from '../captura.js';
import { learn } from '../parser.js';
import * as N from './entrada.js';
import { opera, deshace } from './cambios.js';
const AVISO = ['aviso', 'correo', 'sms'], KIND = { transfer: 'transferencia' }, vivo = (s, id) => s.tx.some(t => t.id === id && !t.del), norma = t => C.normTxt(t || '').replace(/\s+/g, ' ').trim();

// De una captura a la entrada común. La referencia es el id de la captura: entregarla dos veces, o confirmarla en dos equipos, queda una vez
export function deCaptura(s, r) {
  const c = r.cap, x = Cap.entiende(s, { id: r.id, ...c }), t = { ...x.tx, ...r.edit }, sup = [], claro = /mxn|mx\$|pesos/i.test(`${c.monto || ''} ${c.texto || ''}`);
  if (x.cur === 'MXN' && !claro && t.amt > 0) sup.push('Se toma como pesos: no venía la moneda.'); if (x.sug?.por === 'costumbre') sup.push(`Categoría: la que usas en ${t.merch || 'ese comercio'}.`); else if (x.sug && x.sug.por !== 'elegida') sup.push('La categoría es una sugerencia.');
  // En un iPhone con región de Estados Unidos los pesos llegan como MX$ y los dólares como $: si esa tarjeta ya llegó con MX$, "$" solo no basta
  const tj = norma(c.tarjeta), raro = x.cur === 'MXN' && !claro && /\$/.test(c.monto || '') && !r.corr?.moneda && tj && (s.review || []).some(q => q.id !== r.id && norma(q.cap?.tarjeta) === tj && /mx\$/i.test(q.cap.monto || '')); if (raro) sup.push('Esa tarjeta suele llegar como MX$: aquí "$" podría ser dólares.');
  const campos = { tipo: KIND[t.kind] || t.kind, monto: x.orig != null ? Math.abs(x.orig) : t.amt ?? null, moneda: x.cur, fecha: t.date, hora: t.hora || null, cuenta: t.acc || null, destino: t.to || null, categoria: t.cat || null, desc: t.desc || null, comercio: t.merch || null }; if (t.ticker) Object.assign(campos, { ticker: t.ticker, titulos: t.qty ?? null }); if (campos.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(campos.hora)) campos.hora = null;
  // Solo la hora de Apple Pay se acerca a la de la compra. La del atajo, el dictado o un correo es la de cuando llegó
  const estadoPago = c.origen === 'applepay' ? 'desconocido' : !AVISO.includes(c.origen) ? null : x.estado === 'rechazada' ? 'rechazada' : x.estado === 'cancelada' ? 'cancelada' : x.estado === 'duda' ? 'desconocido' : t.kind === 'reembolso' ? 'devuelta' : 'autorizada';
  return { origen: c.origen, ref: r.id, campos: { ...campos, ...r.corr }, dudosos: raro ? ['moneda'] : [], supuestos: sup, texto: r.text, horaDe: c.origen === 'applepay' || r.corr?.hora ? 'compra' : 'registro', ...(estadoPago ? { estadoPago } : {}) };
}
const deItem = (s, r) => (r.entrada ? { ...r.entrada, campos: { ...r.entrada.campos, ...r.corr } } : r.cap ? deCaptura(s, r) : { ...N.deTexto(s, r.text || '', { ref: r.id, base: r.date }), horaDe: 'registro' });
// Las capturas nuevas entran a esperar. Ningún saldo cambia
export const recibe = Cap.recibe;
export const pendientes = s => (s.review || []).filter(r => !r.del && !vivo(s, r.id)).sort((a, b) => (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1)).map(r => { const e = deItem(s, r); return { id: r.id, origen: e.origen, de: N.ORIGENES[e.origen], fecha: r.date, texto: r.text, tarjeta: r.cap?.tarjeta || null, entrada: e, ...N.normaliza(s, e) }; });
const busca = (s, id) => (s.review || []).find(r => r.id === id && !r.del);
// Corregir no registra: cambia lo que se propone y lo vuelve a revisar
export function corrige(s, dev, id, campos) {
  const r = busca(s, id); if (!r) return { errs: ['Ese pendiente ya se resolvió.'] }; const raro = Object.keys(campos).filter(k => !N.CAMPOS.includes(k)); if (raro.length) return { errs: [`No se reconoce: ${raro.join(', ')}.`] };
  return opera(s, dev, { accion: 'corrige_pendiente', porque: `Corregiste un pendiente: ${Object.keys(campos).join(', ')}`, datos: { pendiente: id } }, q => { const x = busca(q, id); x.corr = { ...x.corr, ...campos }; x.upd = C.now(); return {}; });
}
export function confirma(s, dev, id, { confirmado = false, respuestas = {}, ademas = null } = {}) {
  const r = busca(s, id); if (!r) return { errs: ['Ese pendiente ya se resolvió.'] }; const e = deItem(s, r), tarjeta = norma(r.cap?.tarjeta);
  // La próxima vez ya sabe la cuenta de esa tarjeta y la categoría. Se deshace junto con el registro
  return N.confirma(s, dev, e, { confirmado, respuestas, ademas: (q, n) => { ademas?.(q, n); const t = n.txs[0]; if (!r.cap || !t) return; if (tarjeta && !r.cap.cuenta && Cap.cuentaDeTarjeta(q, tarjeta) !== t.acc) R.setCfg(q, 'pago:' + tarjeta, t.acc); if (t.kind === 'gasto' && t.desc) learn(q, t.desc, t.cat, t.acc); } });
}
export function cancela(s, dev, id) { const r = busca(s, id); if (!r) return { errs: ['Ese pendiente ya se resolvió.'] }; return opera(s, dev, { accion: 'descarta', porque: `Descartaste: ${r.text || 'un pendiente'}`, datos: { pendiente: id } }, q => { const x = busca(q, id); x.del = C.now(); x.upd = x.del; return {}; }); }
export { deshace };
