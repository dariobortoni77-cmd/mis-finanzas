// Contrato del recolector: «norte-precios» v1. Lo usan igual quien recoge (arma) y el aparato que lee (revisa). Ejemplos en tests/apoyo/lotes-v1.json.
//
// Un lote es lo que se recibió de UN proveedor en una corrida. Solo se agrega: nunca se reescribe. Una cadena por recolector + tipo + proveedor; borrar un proveedor no toca las demás.
//   { formato, version, recolector, tipo, f, n, previo, cerrado, crudo, filas, sin, huella }
//   tipo     'diario': lo que se fue recibiendo. 'historico': series descargadas después; solo sirven al laboratorio
//   f        proveedor            n, previo   1, 2, 3… y la huella del lote anterior (null en el primero)
//   cerrado  cuándo se escribió   crudo       sha256 de la respuesta original, o null
//   filas    [{ id, d, p, c, cl, fc, rec, pub, disp }]   clave pública, día, precio, moneda, clase de precio, clase de fuente y tres instantes
//            rec: cuándo llegó la respuesta, con el reloj del RECOLECTOR. pub y disp: lo que dijo la fuente, o null. Nunca sustituyen a rec
//   sin      [{ id | '*', d, por }]   lo que no trajo precio, y por qué
//   huella   sha256 del lote sin este campo, con las claves ordenadas
// Una corrección es otra fila del mismo id y día en un lote posterior. Si está confirmado por otra fuente se calcula al leer: escrito aquí quedaría viejo.
// La huella detecta daños y cambios sobre lo ya visto. No es una firma: no prueba que el recolector no se equivocara.
import { sha256, canon } from '../diario.js';
import { recibo } from './recibo.js';
export const FORMATO = 'norte-precios', VERSION = 1, DOLAR = 'USDMXN', MARGEN = 3e5; // 5 minutos entre relojes
export const TIPOS = ['diario', 'historico'], CLASES = ['cierre', 'ajustado', 'ultimo'], FUENTES = ['oficial', 'secundaria', 'no_verificada'], POR = ['cerrado', 'hueco', 'dudoso', 'sin_respuesta'];
const CAMPOS = ['formato', 'version', 'recolector', 'tipo', 'f', 'n', 'previo', 'cerrado', 'crudo', 'filas', 'sin', 'huella'], FILA = ['id', 'd', 'p', 'c', 'cl', 'fc', 'rec', 'pub', 'disp'], SIN = ['id', 'd', 'por'];
const ID = /^[A-Z0-9][A-Z0-9.-]{0,19}$/, NOMBRE = /^[a-z0-9][a-z0-9_-]{0,23}$/, HEX = /^[0-9a-f]{64}$/;
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });
// El día en México de un instante. En UTC, lo recibido después de las 18:00 caería en el día siguiente
export const diaMx = t => fmt.format(new Date(t));
export const esDia = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
export const esInstante = t => typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(t) && !Number.isNaN(Date.parse(t)) && new Date(t).toISOString() === t;
export const huellaDe = ({ huella, ...x }) => sha256(canon(x));
export const cadena = x => `${x.recolector}/${x.tipo}/${x.f}`;
const exactas = (x, l) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === l.length && l.every(k => k in x);

// Qué tiene de malo un lote. cabeza: { n, huella, cerrado } del último de su cadena, o null si es el primero. Lista vacía: está bien
export function revisa(x, { cabeza = null, ahora = Date.now() } = {}) {
  if (!exactas(x, CAMPOS)) return ['campos']; const e = new Set(), di = (mal, por) => { if (mal) e.add(por); };
  if (x.formato !== FORMATO || x.version !== VERSION) return ['formato']; di(!NOMBRE.test(x.recolector) || !NOMBRE.test(x.f) || !TIPOS.includes(x.tipo), 'cadena'); di(x.crudo !== null && !HEX.test(x.crudo), 'crudo'); di(!Number.isSafeInteger(x.n) || x.n < 1 || (x.previo === null) !== (x.n === 1) || (x.previo !== null && !HEX.test(x.previo)), 'orden');
  if (!Array.isArray(x.filas) || !Array.isArray(x.sin) || !esInstante(x.cerrado)) return [...e, 'campos']; di(x.huella !== huellaDe(x), 'huella'); di(Date.parse(x.cerrado) > ahora + MARGEN, 'futuro');
  di(cabeza ? x.n !== cabeza.n + 1 || x.previo !== cabeza.huella : x.n !== 1, 'orden'); di(cabeza && x.cerrado <= cabeza.cerrado, 'reloj');
  const ya = new Set(); for (const f of x.filas) {
    if (!exactas(f, FILA)) { e.add('fila'); continue; } di(!ID.test(f.id) || !esDia(f.d) || typeof f.p !== 'number' || !Number.isFinite(f.p) || f.p <= 0 || !['MXN', 'USD'].includes(f.c) || (f.id === DOLAR && f.c !== 'MXN') || !CLASES.includes(f.cl) || !FUENTES.includes(f.fc), 'fila'); di(x.tipo === 'diario' && f.cl !== 'cierre', 'clase');
    const k = `${f.id}|${f.d}|${x.tipo === 'historico' ? f.cl : ''}`; di(ya.has(k), 'repetida'); ya.add(k); if (!esInstante(f.rec) || [f.pub, f.disp].some(t => t !== null && !esInstante(t))) { e.add('fechas'); continue; }
    di(f.rec > x.cerrado || (cabeza && f.rec <= cabeza.cerrado), 'recepcion'); const T = [f.pub, f.disp, f.rec].filter(Boolean); di(T.some((t, i) => (i ? t < T[i - 1] : diaMx(t) < f.d)), 'fechas');
  }
  for (const s of x.sin) di(!exactas(s, SIN) || !(s.id === '*' || ID.test(s.id)) || !esDia(s.d) || !POR.includes(s.por), 'sin'); return [...e];
}
// Arma el siguiente lote de una cadena. Si algo no cumple, no lo entrega
export function arma({ recolector, tipo = 'diario', f, cabeza = null, cerrado, crudo = null, filas = [], sin = [] }) {
  const x = JSON.parse(JSON.stringify({ formato: FORMATO, version: VERSION, recolector, tipo, f, n: (cabeza?.n || 0) + 1, previo: cabeza?.huella || null, cerrado, crudo, filas: filas.map(q => ({ pub: null, disp: null, ...q })), sin })); x.huella = huellaDe(x);
  const e = revisa(x, { cabeza, ahora: Date.parse(cerrado) }); if (e.length) throw Object.assign(new Error('El lote no cumple el formato: ' + e.join(', ')), { errs: e }); return x;
}
export const cabezaDe = x => ({ n: x.n, huella: x.huella, cerrado: x.cerrado });
// Filas del puerto de datos → filas y huecos de un lote. Solo pasa lo que tiene su recibo: rec sale de ahí, no de lo que diga la fila
// En un lote diario, lo provisional, ajustado o sin clase va en sin. ultima(id, d): la última fila escrita de ese día, para no repetir lo idéntico y conservar su primera recepción
export function deFilas(l, { tipo = 'diario', ultima = () => null } = {}) {
  const filas = [], sin = []; for (const x of l) {
    const rec = recibo(x), cl = x.id === DOLAR ? 'cierre' : CLASES.includes(x.concepto) ? x.concepto : null; if (!rec || !cl || x.provisional || (tipo === 'diario' && cl !== 'cierre')) { sin.push({ id: x.id, d: x.fecha, por: 'dudoso' }); continue; }
    const u = ultima(x.id, x.fecha); if (u && u.p === x.valor && u.c === x.unidad) continue; filas.push({ id: x.id, d: x.fecha, p: x.valor, c: x.unidad, cl, fc: x.clase, rec, pub: x.publicado ?? null, disp: x.disponible ?? null });
  } return { filas, sin };
}
