// De lo que entiende un proveedor (proveedores.js, parse) a los lotes del archivo. Es el único camino de lo descargado: la memoria de consultas.js sirve para decidir qué pedir, no es un historial, porque reemplaza y no guarda cuándo llegó.
// Los cierres de cada día los trae el recolector; aquí solo series descargadas después (tipo 'historico', para el laboratorio) y avisos de divisiones y dividendos.
// recibido: el instante en que llegó la respuesta, con el reloj de quien pidió. Lo que diga el proveedor sobre eso no se usa
import * as L from '../base/lote.js';
import * as E from '../base/eventos.js';
import { DOLAR } from '../base/lote.js';
// Nombre público de un instrumento. El mismo título en otro mercado es otro instrumento, con otra moneda: VOO (dólares) y VOO.SIC (pesos). null: su clave no cabe en el contrato
export const idDe = i => { const id = i.market === 'US' ? i.symbol : `${i.symbol}.${i.market}`; return /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(id) && id !== DOLAR ? id : null; };
// { 'VOO.SIC': 'VOO' }: de nombres públicos a tus claves. lista: [{ ins, clave }]. Se niega si dos instrumentos caerían en la misma inversión
export function claves(lista) { const o = {}, ya = new Map(); for (const { ins, clave } of lista) { const id = idDe(ins); if (!id) throw new Error(`${ins.symbol} no se puede nombrar en el archivo.`); if (ya.has(clave) && ya.get(clave) !== id) throw new Error(`${ya.get(clave)} y ${id} no pueden ser la misma inversión (${clave}).`); ya.set(clave, id); o[id] = clave; } return o; }
const ya = (rec, ahora) => { if (!L.esInstante(rec) || Date.parse(rec) > ahora) throw new Error('Falta cuándo llegó la respuesta.'); return rec; };
// px: [{ key, date, close }] de una serie. ajustado: si el proveedor ya corrigió divisiones; no se mezcla con cierres
export function historico({ recolector, f, cabeza = null, cerrado, recibido, crudo = null, instrumentos, px, ajustado = false, fc = 'secundaria' }) {
  const rec = ya(recibido, Date.parse(cerrado)), de = new Map(instrumentos.map(i => [i.key, i])), fuera = [], m = new Map(); for (const x of px) { const i = de.get(x.key), id = i && idDe(i); if (!id || !L.esDia(x.date) || !(x.close > 0) || L.diaMx(rec) < x.date || m.has(id + x.date)) { fuera.push(x); continue; } m.set(id + x.date, { id, d: x.date, p: x.close, c: i.cur, cl: ajustado ? 'ajustado' : 'cierre', fc, rec }); }
  return { lote: L.arma({ recolector, tipo: 'historico', f, cabeza, cerrado, crudo, filas: [...m.values()] }), fuera };
}
const CLASE = { CD: 'ordinario', SC: 'especial', LT: null, ST: null };
// splits: [{ symbol, date, from, to }]  divs: [{ symbol, ex, pay, amount, cur, type }]. conocidos: filas ya escritas vigentes, para no repetir y para anular lo que el proveedor retiró
export function avisos({ recolector, f, cabeza = null, cerrado, recibido, crudo = null, instrumentos, splits = [], divs = [], conocidos = [], completo = false, fc = 'secundaria' }) {
  const rec = ya(recibido, Date.parse(cerrado)), de = new Map(instrumentos.filter(i => i.market === 'US').map(i => [i.symbol, i])), k = x => [x.id, x.e, x.d, x.cl ?? null].join('|'), filas = new Map(), fuera = []; const pon = (x, orig) => { const q = k(x), y = filas.get(q); if (!y) filas.set(q, x); else if (x.e === 'dividendo' && y.c === x.c) y.monto = +(y.monto + x.monto).toFixed(8); else if (x.e === 'division' && Math.abs(x.a / x.de - y.a / y.de) < 1e-9) return; else fuera.push(orig); };
  for (const x of splits) { const i = de.get(x.symbol); if (!i || !L.esDia(x.date) || !(x.from > 0) || !(x.to > 0) || x.from === x.to) { fuera.push(x); continue; } pon({ id: idDe(i), e: 'division', d: x.date, de: x.from, a: x.to, cl: null }, x); } const visto = new Set(); for (const x of divs) { const i = de.get(x.symbol), rep = JSON.stringify(x); if (!i || !L.esDia(x.ex) || !(x.amount > 0) || !['USD', 'MXN'].includes(x.cur)) { fuera.push(x); continue; } if (visto.has(rep)) continue; visto.add(rep); pon({ id: idDe(i), e: 'dividendo', d: x.ex, monto: x.amount, c: x.cur, pago: L.esDia(x.pay || '') && x.pay >= x.ex ? x.pay : null, cl: CLASE[x.type] ?? null }, x); }
  const igual = (a, b) => ['de', 'a', 'monto', 'c', 'pago'].every(q => (a[q] ?? null) === (b[q] ?? null)), C = new Map(conocidos.filter(x => !x.anulado && !x.anula).map(x => [k(x), x])), nuevas = [...filas.values()].filter(x => !C.has(k(x)) || !igual(C.get(k(x)), x)).map(x => ({ ...x, anula: false, fc, rec }));
  // Solo una respuesta con toda la historia demuestra que algo ya no está
  if (completo && filas.size) { const ids = new Set(instrumentos.map(idDe)); for (const [q, x] of C) if (!filas.has(q) && ids.has(x.id)) nuevas.push({ id: x.id, e: x.e, d: x.d, de: x.de ?? null, a: x.a ?? null, monto: x.monto ?? null, c: x.c ?? null, pago: x.pago ?? null, cl: x.cl ?? null, anula: true, fc, rec }); }
  return { lote: nuevas.length ? E.arma({ recolector, f, cabeza, cerrado, crudo, filas: nuevas }) : null, fuera };
}
