// Registrar, sin dibujo: lo escrito, una frase, lo que llega del atajo, fotos e importaciones se vuelven la misma entrada y se confirman igual.
// Reutiliza situacion/entrada.js y situacion/bandeja.js. Nada cambia un saldo sin { confirmado: true }, que solo debe salir de un toque tuyo.
import * as N from '../situacion/entrada.js';
import * as B from '../situacion/bandeja.js';
import * as E from '../estado-cuenta.js';
import * as ENT from './entradas.js';
import { liga } from './plan.js';
import { categorias, cuenta } from './catalogo.js';
import { hoy, nuevoId, numero } from './formato.js';
export { resumen, delPortapapeles, deArchivos, MONEDAS, PAGO } from './entradas.js';
export const TIPOS = { gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Transferencia', reembolso: 'Devolución', compra: 'Compra de inversión', venta: 'Venta de inversión' };
const OP = { si: 'Sí', no: 'No', mismo: 'Es el mismo', otro: 'Es otro', otra: 'Es otra', saldo: 'De lo que ya tenía ahí', cuenta: 'De otra cuenta', pesos: 'Cambié pesos', precio: 'Vale el precio', monto: 'Vale el total', incluye_comision: 'El total ya trae la comisión', corregir: 'Corregir el mío', transferencia: 'Es una transferencia', omitir: 'No registrar', devolucion: 'Sí, es su devolución', reembolso: 'Es una devolución', borrar: 'Borrar el mío', conservar: 'Conservarlo', confirmar: 'Confirmarlo', comision: 'Es una comisión' };
export const nueva = (campos = {}) => ({ origen: 'formulario', ref: nuevoId(), campos: { tipo: 'gasto', fecha: hoy(), ...campos }, supuestos: [] });
export const deFrase = (s, frase, porVoz = false) => (String(frase || '').trim() ? { errs: [], entrada: { ...N.deTexto(s, frase, { ref: nuevoId() }), origen: porVoz ? 'voz' : 'texto', horaDe: 'registro' } } : { errs: ['Escribe o dicta qué fue.'] });

// ---------- Formulario ----------
// Qué campos tocan según lo que fue
export function formulario(s, campos) { const t = campos.tipo, bolsa = ['compra', 'venta'].includes(t), cat = ['gasto', 'ingreso', 'reembolso'].includes(t); return { bolsa, cuentas: bolsa ? 'inversion' : 'normal', destino: t === 'transferencia', desde: t === 'compra', categorias: cat ? categorias(s, t === 'ingreso' ? 'ingreso' : 'gasto') : null, otraMoneda: !bolsa && t !== 'transferencia' }; }
// escrito: lo que hay en los campos, con las cuentas ya como identificador. oculto: lo vacío no se ve, no es que lo borraras
export function lee(antes, escrito, { oculto = false } = {}) {
  const f = escrito, bolsa = ['compra', 'venta'].includes(antes.tipo), k = { ...antes, tipo: f.tipo, monto: numero(f.monto), cuenta: f.cuenta ?? null, fecha: f.fecha, hora: f.hora || null, desc: f.desc || null };
  if ('categoria' in f) k.categoria = f.categoria || null; if ('destino' in f) k.destino = f.destino ?? null; if ('divisa' in f) { k.moneda = f.divisa || null; k.tc = f.divisa && f.divisa !== 'MXN' ? numero(f.tc) : null; }
  if (bolsa) { Object.assign(k, { ticker: f.ticker?.trim().toUpperCase() || null, titulos: numero(f.titulos), precio: numero(f.precio), comision: numero(f.comision), moneda: f.moneda || null }); if (f.desde) { k.pago = 'cuenta'; k.desde = f.desde; } }
  if (oculto) for (const q in antes) if (!k[q] && antes[q] != null) k[q] = antes[q]; return k;
}
// Deja la entrada con lo nuevo. Si ya esperaba en la bandeja, la corrección se guarda ahí
export function corrige(s, dev, entrada, campos, id = null) {
  if (id) { const r = B.corrige(s, dev, id, campos); return r.errs.length ? r : { ...r, entrada: B.pendientes(s).find(p => p.id === id)?.entrada || entrada }; }
  entrada.campos = campos; if (campos.hora) entrada.horaDe = 'compra'; return { errs: [], entrada };
}

// ---------- Revisar y confirmar ----------
export function revisa(s, entrada, respuestas = {}) {
  const v = N.normaliza(s, entrada, respuestas), c = entrada.campos; return {
    estado: v.estado, mismo: !!v.mismo, cerrado: (v.estado === 'ya' && !v.mismo) || v.estado === 'quitada', listo: !!v.mismo || ['listo', 'no_paso'].includes(v.estado), origen: N.ORIGENES[entrada.origen], foto: entrada.foto || null,
    que: { tipo: TIPOS[c.tipo] || null, monto: c.monto ?? null, moneda: c.moneda && c.moneda !== 'MXN' ? c.moneda : null, ticker: c.ticker || null, titulos: c.titulos ?? null, desc: c.desc || c.comercio || null, fecha: c.fecha || null, hora: v.anotado ? null : c.hora || null },
    efecto: v.efecto.map(q => ({ nombre: q.nombre, mxn: q.mxn || 0, usd: q.usd || 0, titulos: { ...q.titulos } })), notas: [...v.supuestos, ...v.avisos], errs: v.errs, faltan: v.faltan.map(f => f.texto),
    preguntas: v.preguntas.map(q => ({ id: q.id, clase: q.id.split(':')[0], texto: q.texto, opciones: q.campo ? [{ id: 'asi', texto: 'Sí, así es', campo: q.campo }] : q.opciones.map(o => ({ id: o, texto: OP[o] || null })) }))
  };
}
// Contestar no registra nada: solo cambia lo que se va a confirmar
export const contesta = (entrada, respuestas, q, o) => (o.campo ? { ...respuestas, campos: { ...respuestas.campos, [o.campo]: entrada.campos[o.campo] } } : { ...respuestas, [q.id]: o.id });
// fijo: { clave, tipo } cuando este movimiento paga un compromiso
export function confirma(s, dev, { entrada, id = null, respuestas = {}, fijo = null }, o) { const k = { ...o, respuestas }, r = id ? ENT.confirma(s, dev, id, k) : N.confirma(s, dev, entrada, { ...k, ademas: fijo ? liga(fijo.clave, fijo.tipo) : null }); return { ...r, texto: r.estado === 'no_paso' ? 'Descartado: no se cobró.' : r.estado === 'ya' ? 'Ya estaba registrado. Queda uno.' : 'Registrado.' }; }
export const paraDespues = (s, dev, entrada) => N.guarda(s, dev, entrada), descarta = (s, dev, id) => B.cancela(s, dev, id);

// ---------- Bandeja ----------
export const pendientes = s => B.pendientes(s).map(q => ({ id: q.id, entrada: q.entrada, texto: q.texto, de: q.de, fecha: q.fecha, cobro: ENT.PAGO[q.entrada.estadoPago] || null, falta: q.faltan[0]?.texto || q.preguntas[0]?.texto || null }));
export async function deFoto(s, dev, file, origen, fotos) { const r = await ENT.deFoto(s, dev, file, origen, fotos); return r.errs.length || r.ya ? r : { ...r, entrada: B.pendientes(s).find(p => p.id === r.pendiente)?.entrada }; }

// ---------- Estados de cuenta ----------
// s es una función: mientras se lee el archivo puede llegar una sincronización
export async function deEstado(s, acc, file) {
  const a = cuenta(s(), acc); if (!a) return { errs: ['Elige primero de qué cuenta es.'] }; if (!file) return { errs: ['Elige el archivo.'] };
  try { const estado = await E.readFile(new Uint8Array(await file.arrayBuffer()), { card: a.type === 'credito' }), entrada = { origen: 'estado_cuenta', ref: `${file.name}|${file.size}`, campos: { cuenta: acc, estado } }, n = N.normaliza(s(), entrada); return n.errs.length ? { errs: n.errs } : { errs: [], entrada, previa: previa(n) }; } catch (e) { return { errs: [e.message] }; }
}
const previa = ({ plan: p, sello }) => { const pide = a => ({ id: a.id, desc: a.row?.desc || a.desc || '', monto: a.row ? a.row.v : a.v, texto: a.text, opciones: a.options.map(o => ({ id: o, texto: OP[o] || o })) }); return { sello, ya: p.same.length, nuevos: p.add.map(a => ({ desc: a.row.desc, fecha: a.row.date, monto: a.row.v })), preguntas: [...p.ask, ...p.extra].map(pide) }; };
export const confirmaEstado = (s, dev, { entrada, previa: v, opciones = {} }, o) => N.confirma(s, dev, entrada, { ...o, respuestas: { opciones, sello: v.sello } });
