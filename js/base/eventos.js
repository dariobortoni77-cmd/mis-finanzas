// Contrato del recolector para lo que no es precio: «norte-eventos» v1. Divisiones y dividendos, con la misma cadena, huella y hora de llegada que «norte-precios» (lote.js). Va en su propia cadena: los precios no cambian de formato.
//   { formato, version, recolector, tipo: 'eventos', f, n, previo, cerrado, crudo, filas, sin, huella }
//   filas  [{ id, e, d, de, a, monto, c, pago, cl, anula, fc, rec, pub }]   siempre todos los campos; null en lo que no aplica
//     e 'division'    d: primer día en que el precio ya es el nuevo. de, a: títulos viejos → nuevos (1 → 2 es «2 a 1»)
//     e 'dividendo'   d: fecha ex. monto por título, antes de impuestos, en los títulos de ese día. c: moneda. pago: día de pago o null. cl: 'ordinario' | 'especial' | 'reembolso' (devolución de capital) | null si la fuente no lo dice
//     anula: true     ese aviso se retiró. Corregir o anular es otra fila en un lote posterior; la anterior queda
// Un aviso puede ser de un día que todavía no llega. Nada de aquí cambia títulos, precios ni saldos: solo se propone, y tú confirmas.
import { sha256, canon } from '../diario.js';
import { esDia, esInstante, huellaDe, cadena, cabezaDe, diaMx, MARGEN, FUENTES, POR } from './lote.js';
export { huellaDe, cadena, cabezaDe, MARGEN, diaMx };
export const FORMATO = 'norte-eventos', VERSION = 1, TIPOS = ['eventos'], CLASES = ['ordinario', 'especial', 'reembolso'], LEJOS = 400, SIN_INDICE = true;
const CAMPOS = ['formato', 'version', 'recolector', 'tipo', 'f', 'n', 'previo', 'cerrado', 'crudo', 'filas', 'sin', 'huella'], FILA = ['id', 'e', 'd', 'de', 'a', 'monto', 'c', 'pago', 'cl', 'anula', 'fc', 'rec', 'pub'], SIN = ['id', 'd', 'por'];
const ID = /^[A-Z0-9][A-Z0-9.-]{0,19}$/, NOMBRE = /^[a-z0-9][a-z0-9_-]{0,23}$/, HEX = /^[0-9a-f]{64}$/, exactas = (x, l) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === l.length && l.every(k => k in x), pos = v => typeof v === 'number' && Number.isFinite(v) && v > 0, nulos = (f, l) => l.every(k => f[k] === null);
const claveDe = f => [f.id, f.e, f.d, f.cl].join('|');
export function revisa(x, { cabeza = null, ahora = Date.now() } = {}) {
  if (!exactas(x, CAMPOS)) return ['campos']; const e = new Set(), di = (mal, por) => { if (mal) e.add(por); };
  if (x.formato !== FORMATO || x.version !== VERSION) return ['formato']; di(!NOMBRE.test(x.recolector) || !NOMBRE.test(x.f) || !TIPOS.includes(x.tipo), 'cadena'); di(x.crudo !== null && !HEX.test(x.crudo), 'crudo'); di(!Number.isSafeInteger(x.n) || x.n < 1 || (x.previo === null) !== (x.n === 1) || (x.previo !== null && !HEX.test(x.previo)), 'orden');
  if (!Array.isArray(x.filas) || !Array.isArray(x.sin) || !esInstante(x.cerrado)) return [...e, 'campos']; di(x.huella !== huellaDe(x), 'huella'); di(Date.parse(x.cerrado) > ahora + MARGEN, 'futuro'); di(cabeza ? x.n !== cabeza.n + 1 || x.previo !== cabeza.huella : x.n !== 1, 'orden'); di(cabeza && x.cerrado <= cabeza.cerrado, 'reloj');
  const ya = new Set(); for (const f of x.filas) {
    if (!exactas(f, FILA)) { e.add('fila'); continue; } const div = f.e === 'division', dv = f.e === 'dividendo'; di(!ID.test(f.id) || !(div || dv) || !esDia(f.d) || typeof f.anula !== 'boolean' || !FUENTES.includes(f.fc), 'fila');
    di(div && (!pos(f.de) || !pos(f.a) || f.de === f.a || !nulos(f, ['monto', 'c', 'pago', 'cl'])), 'fila'); di(dv && (!pos(f.monto) || !['MXN', 'USD'].includes(f.c) || !nulos(f, ['de', 'a']) || !(f.cl === null || CLASES.includes(f.cl)) || !(f.pago === null || (esDia(f.pago) && f.pago >= f.d))), 'fila'); di(ya.has(claveDe(f)), 'repetida'); ya.add(claveDe(f));
    if (!esInstante(f.rec) || !(f.pub === null || esInstante(f.pub))) { e.add('fechas'); continue; } di(f.rec > x.cerrado || (cabeza && f.rec <= cabeza.cerrado), 'recepcion'); di(f.pub !== null && f.pub > f.rec, 'fechas'); di(Date.parse(f.d) > Date.parse(f.rec) + LEJOS * 864e5, 'fechas');
  } for (const s of x.sin) di(!exactas(s, SIN) || !(s.id === '*' || ID.test(s.id)) || !esDia(s.d) || !POR.includes(s.por), 'sin'); return [...e];
}
export function arma({ recolector, f, cabeza = null, cerrado, crudo = null, filas = [], sin = [] }) {
  const base = { de: null, a: null, monto: null, c: null, pago: null, cl: null, anula: false, pub: null }, x = JSON.parse(JSON.stringify({ formato: FORMATO, version: VERSION, recolector, tipo: 'eventos', f, n: (cabeza?.n || 0) + 1, previo: cabeza?.huella || null, cerrado, crudo, filas: filas.map(q => ({ ...base, ...q })), sin })); x.huella = sha256(canon((({ huella, ...y }) => y)(x)));
  const e = revisa(x, { cabeza, ahora: Date.parse(cerrado) }); if (e.length) throw Object.assign(new Error('El lote no cumple el formato: ' + e.join(', ')), { errs: e }); return x;
}

// Lo vigente de cada aviso según cada proveedor, y si coinciden. Dos que se contradicen no proponen nada
// → [{ id, e, d, ..., fuentes: [..], conflicto, anulado, rec }]
export function vigentes(sobres, { ahora = Infinity } = {}) {
  const m = new Map(); for (const { lote: x, lleg, tarde } of [...sobres].filter(s => s.lote.formato === FORMATO).sort((a, b) => (a.lote.cerrado < b.lote.cerrado ? -1 : 1))) for (const f of x.filas) { const rec = tarde ? lleg : Date.parse(f.rec); if (rec > ahora) continue; const k = claveDe(f); if (!m.has(k)) m.set(k, new Map()); m.get(k).set(x.f, { ...f, rec, f: x.f }); }
  const dice = f => (f.e === 'division' ? [f.a / f.de] : [f.monto, f.c]).join('|'), cerca = (a, b) => dice(a) === dice(b) || (a.e === 'dividendo' && a.c === b.c && Math.abs(a.monto / b.monto - 1) < .005) || (a.e === 'division' && Math.abs(a.a / a.de / (b.a / b.de) - 1) < 1e-6);
  const l = [...m.values()].map(g => { const t = [...g.values()], v = t.filter(f => !f.anula), a = v[0] || t[0]; return { ...a, recs: Object.fromEntries((v.length ? v : t).map(f => [f.f, f.rec])), fuentes: [...new Set((v.length ? v : t).map(f => f.f))].sort(), fc: t.some(f => f.fc === 'oficial' && !f.anula) ? 'oficial' : a.fc, anulado: !v.length, conflicto: v.length > 0 && (v.length < t.length || v.some(f => !cerca(f, a))) }; });
  // La misma división con fechas vecinas es una contradicción, no dos divisiones. También si la mueve la misma fuente sin retirar la anterior
  const dias = (x, y) => Math.abs(Date.parse(y.d) - Date.parse(x.d)) / 864e5; for (const x of l) if (x.e === 'division' && !x.anulado && l.some(y => y !== x && !y.anulado && y.id === x.id && y.e === 'division' && cerca(x, y) && dias(x, y) <= 7)) x.conflicto = true;
  // Dividendos: sumar dos avisos del mismo contaría el dinero dos veces. Son dos de verdad solo si una misma fuente los dio juntos, o con clases y montos distintos.
  // Mismo día y monto, uno sin clase: es el mismo, y se junta. Montos que no cuadran, clase cambiada o días vecinos: no se usa ninguno
  const D = l.filter(x => x.e === 'dividendo' && !x.anulado), fuera = new Set(), comunes = (x, y) => x.fuentes.filter(f => y.fuentes.includes(f)), juntos = (x, y) => { const c = comunes(x, y); return c.length > 0 && c.some(f => x.recs[f] === y.recs[f]); };
  for (const x of D) if (x.cl === null) { const y = D.find(z => z.cl !== null && z.id === x.id && z.d === x.d && cerca(x, z) && !juntos(x, z)); if (y) { y.fuentes = [...new Set([...y.fuentes, ...x.fuentes])].sort(); y.recs = { ...x.recs, ...y.recs }; y.pago ??= x.pago; if (x.fc === 'oficial') y.fc = 'oficial'; if (x.conflicto) y.conflicto = true; fuera.add(x); } }
  const choca = (x, y) => { if (x.d !== y.d) return cerca(x, y) && dias(x, y) <= 4; if (juntos(x, y)) return false; return !comunes(x, y).length || x.cl === null || y.cl === null || cerca(x, y); };
  const Q = D.filter(x => !fuera.has(x)); for (const x of Q) if (Q.some(y => y !== x && y.id === x.id && choca(x, y))) x.conflicto = true;
  return l.filter(x => !fuera.has(x)).map(({ recs, ...x }) => x).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));
}
