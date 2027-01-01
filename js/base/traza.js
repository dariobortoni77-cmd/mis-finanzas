// De dónde sale cada cifra y cada afirmación: original → dato → cálculo → estimación. Una interpretación sale de un original y nunca entra a un cálculo.
// Un dato se compara con su original al registrarlo: cifra, unidad, fecha y entidad. Lo que no se pudo comparar queda escrito y se hereda a todo lo que lo use.
// Los cálculos se hacen aquí mismo con fórmulas registradas, así que se pueden repetir. corte (día UTC): no se acepta nada publicado ni recibido después.
import { canon, sha256 } from '../diario.js';
import { examina, cruda } from './ficha.js';
export const ETIQUETA = { original: 'original', dato: 'dato', textual: 'dato leído de un texto', calculo: 'cálculo', estimacion: 'estimación', interpretacion: 'interpretación', discrepancia: 'fuentes que no coinciden', falta: 'falta' };
export const CLASE = { oficial: 'Fuente oficial', secundaria: 'Fuente secundaria', no_verificada: 'Fuente no verificada' }, PESO = ['oficial', 'secundaria', 'no_verificada'];
const DIA = /^\d{4}-\d\d-\d\d$/, alto = (c, m) => { if (!c) throw new Error(m); }, copia = x => JSON.parse(JSON.stringify(x));
export const dia = d => typeof d === 'string' && DIA.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
// Un instante completo, con zona. "ayer", un número o una fecha sola no dicen cuándo se recibió
export const instante = t => (typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(t) && dia(t.slice(0, 10)) && !Number.isNaN(Date.parse(t)) ? new Date(t).toISOString() : null);
const une = t => String(t).normalize('NFC').replace(/\s+/g, ' ').trim(), llano = t => une(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), huella = c => sha256(typeof c === 'string' ? c : canon(c));
// ruta: 'filas/3/valor'. Lo que hay ahí en el original, o undefined
const enRuta = (c, ruta) => { let x = c; for (const k of String(ruta).split('/')) { if (x == null || typeof x !== 'object' || !Object.hasOwn(x, k)) return undefined; x = x[k]; } return x; };
// Cifras escritas en un texto, con su escala: "1,200.5", "4%", "300 millones". Una coma dudosa se lee de las dos formas
const ESCALA = [[/^\s*(mil millones|billion|bn)(?![a-z])/, 1e9], [/^\s*(millones|millon|million|mm|mdp|mdd)(?![a-z])/, 1e6], [/^\s*(mil|thousand)(?![a-z])/, 1e3]];
export function cifras(t) { const l = llano(t), o = []; for (const m of l.matchAll(/(?<![\w.,])[-−]?\$?\d+(?:[.,]\d+)*/g)) { const b = m[0].replace('−', '-').replace('$', ''), r = l.slice(m.index + m[0].length), e = ESCALA.find(([x]) => x.test(r))?.[1] || 1, f = new Set(); if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(b)) f.add(Number(b.replace(/,/g, ''))); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(b)) f.add(Number(b.replace(/\./g, '').replace(',', '.'))); if (/^-?\d+(\.\d+)?$/.test(b)) f.add(Number(b)); if (/^-?\d+,\d+$/.test(b)) f.add(Number(b.replace(',', '.'))); o.push({ valores: [...f].map(v => v * e), pct: /^\s*(%|por ciento|percent)/.test(r), texto: m[0] }); } return o; }
const igual = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), UNIDAD = { MXN: /\bmxn\b|pesos|\bmdp\b|m\.n\./, USD: /\busd\b|us\$|dolares|dollars|\bmdd\b/, '%': /%|por ciento|percent/ };

// Cómo escriben los proveedores una cifra o un día: "1,234.5", "08/01/2027", milisegundos.
// Un instante puede ser otro día según la zona. Si es medianoche en UTC, Nueva York o México, es ese día; si no, solo vale cuando las tres coinciden
const aNumero = v => { if (typeof v === 'number') return v; if (typeof v !== 'string' || !/^\s*-?[\d,]+(\.\d+)?\s*$/.test(v)) return NaN; return Number(v.replace(/,/g, '')); };
const ZONAS = ['America/New_York', 'America/Mexico_City'].map(z => new Intl.DateTimeFormat('en-CA', { timeZone: z })), deInstante = t => { const d = new Date(t); if (Number.isNaN(+d)) return []; const u = d.toISOString().slice(0, 10), antes = new Date(+d - 1), l = [[u, antes.toISOString().slice(0, 10)], ...ZONAS.map(z => [z.format(d), z.format(antes)])], m = l.find(([a, b]) => a !== b); return m ? [m[0]] : l.every(([a]) => a === u) ? [u] : []; };
function diasDe(x) { if (typeof x === 'number') return x > 1e11 && x < 1e13 ? deInstante(x) : x > 1e8 && x < 1e11 ? deInstante(x * 1000) : []; if (typeof x !== 'string') return []; if (dia(x)) return [x]; const m = x.match(/^(\d\d)\/(\d\d)\/(\d{4})$/); if (m) return [`${m[3]}-${m[2]}-${m[1]}`].filter(dia); if (/^\d{4}-\d\d-\d\dT/.test(x)) return /Z$/.test(x) ? deInstante(x) : [x.slice(0, 10)].filter(dia); return []; }
// ---------- Clases de precio ----------
// Un cierre, un cierre ajustado (por divisiones o dividendos), un último precio, una apertura o un máximo del mismo día son cifras distintas. Se reconocen por el nombre del campo, de lo que lo contiene o de un renglón que dice qué es.
//   generico: el nombre no lo dice ("value"). otro: apertura, máximo, mínimo, promedio, cierre anterior… nunca es el cierre de ese día
export const CONCEPTOS = ['cierre', 'ajustado'], CONCEPTO = { cierre: 'cierre', ajustado: 'cierre ajustado' };
const NOMBRE = k => String(k).replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
export function claseDeCampo(k) {
  const n = NOMBRE(k); if (/^(adj|adjusted|split_adjusted|total_return|ajustado)(_(c|close|closing|price|precio|cierre|last|value|valor))*$|^(close|cierre|price|precio|closing_price|precio_de_cierre)_(adj|adjusted|ajustado)$/.test(n)) return 'ajustado';
  if (/^(c|close|cierre|closing|closing_price|close_price|precio_cierre|precio_de_cierre|official_close|unadjusted_close|raw_close|close_raw|close_unadjusted)$/.test(n)) return 'cierre'; if (/^(price|precio|last|last_price|ultimo|ultimo_precio)$/.test(n)) return 'ultimo'; if (/^(value|valor|dato|obs_value)$/.test(n)) return 'generico';
  return /^(o|h|l|vw|open|high|low|apertura|maximo|minimo|vwap|average|avg|promedio|mid|bid|ask|volume|volumen|(prev|previous|prior|last)_(close|day_close|price)|cierre_anterior|pre_market|premarket|after_hours|afterhours|post_market)$/.test(n) ? 'otro' : null;
}
// Busca por su cuenta dónde está cada dato en la respuesta original, sin creerle al adaptador: el renglón con esa fecha, y en él un campo que se llame como un precio o valor.
// Una clave de serie propia de la fuente ("SF00000") no dice que sea otra cosa: queda sin confirmar hasta declararla en simbolos.
const ES = { fecha: /^(d|t|date|day|time|timestamp|datetime|fecha|dia|period_end)$/i, entidad: /^(id|t|s|symbol|ticker|code|key|clave|serie|series|idserie|series_id|emisora)$/i, unidad: /^(cur|currency|currency_name|moneda|unidad|unit)$/i, que: /^(field|campo|metric|measure|concept|concepto|type|tipo|price_type|name|nombre)$/i };
// ---------- ¿Está ajustado? ----------
// Una respuesta puede decirlo en cualquier parte: { adjusted: 1, rows }, { meta: { adjusted: true }, rows }, { adjustment: 'splits' }, { adjustments: { splits: true } } o en una nota. → true ajustado · false sin ajustar · 'duda' habla de ajustes y no se entiende · null no dice nada
const SOBRE = /(^|_)(un|retro|back)?(adj|adjust\w*|ajust\w*)(_|$)/, HECHO = /(^|_)(splits?|dividends?|corporate_actions?|divisiones|dividendos)_(applied|included|aplicad[oa]s|incluid[oa]s)(_|$)/, SINAJ = /(^|_)(un(adj|adjust\w*)|raw|sin_ajust\w*|no_ajust\w*|not_adjust\w*)(_|$)/, CRUDO = /(^|_)(unadjusted|unadj|raw)(_|$)/;
const siNo = v => (v === true || v === 1 || (typeof v === 'string' && /^\s*(true|yes|y|si|sí|1)\s*$/i.test(v)) ? true : v === false || v === 0 || (typeof v === 'string' && /^\s*(false|no|n|0|none|null|raw|unadjusted|ninguno|sin ajustar)?\s*$/i.test(v)) ? false : null);
const TEXTO = /adjust|ajust/i, NIEGA = /unadjust|(not|non|no|sin|without|never)[\s_-]+(been\s+|split[\s_-]+|están?\s+)?(adjust|ajust)|(adjust|ajust)\w*["']?\s*[=:]\s*["']?(false|0|no|none)\b/i;
function aviso(k, v) {
  const n = NOMBRE(k); if (v == null || /factor|ratio|coef|razon/.test(n)) return null;
  // "splits_applied: true" dice que está ajustado. "included" puede querer decir que la lista viene aparte: no se adivina
  if (HECHO.test(n) && siNo(v) !== null) return siNo(v) ? (/applied|aplicad/.test(n) ? true : 'duda') : null;
  // Notas dentro de una lista: cada una cuenta; si no dicen lo mismo, no se entiende
  if (Array.isArray(v) && !SOBRE.test(n) && !SINAJ.test(n)) { const q = [...new Set(v.filter(x => typeof x === 'string').map(x => aviso(k, x)).filter(x => x !== null))]; return q.length > 1 ? 'duda' : q[0] ?? null; }
  if (SOBRE.test(n) || SINAJ.test(n)) {
    const al = x => (x === null || x === 'duda' ? x : SINAJ.test(n) ? !x : x); if (claseDeCampo(k) && Number.isFinite(aNumero(v)) && !(/^(adj|adjusted|split_adjusted|ajustado)$/.test(n) && siNo(v) !== null)) return null; // ese campo es un precio
    if (Array.isArray(v)) return v.length ? 'duda' : null; if (typeof v === 'object') { const q = Object.values(v).map(siNo); return q.includes(true) ? al(true) : q.length && q.every(x => x === false) ? al(false) : q.length && !claseDeCampo(k) ? 'duda' : null; }
    const q = siNo(v); return q !== null ? al(q) : typeof v === 'string' ? (/^\s*(all|both|splits?|dividends?|splits?\W+(and\W+)?dividends?|adj(usted)?|ajustado|total[ _]return)\s*$/i.test(v) ? al(true) : 'duda') : 'duda';
  }
  return typeof v === 'string' && TEXTO.test(v) && !claseDeCampo(k) ? (ES.que.test(k) || /(^|_)(series|price|value|data)_(type|kind)$/.test(n) ? { ajustado: true, cierre: false }[claseDeCampo(v)] ?? (NIEGA.test(v) ? false : 'duda') : NIEGA.test(v) ? false : 'duda') : null;
}
function renglones(crudo) {
  const por = new Map(), todos = [], avisos = [], ve = (x, ruta, sobre) => { if (!x || typeof x !== 'object') return; const yo = { ...sobre };
    if (!Array.isArray(x)) {
      for (const [k, v] of Object.entries(x)) { if (k.includes('/')) continue; if (typeof v !== 'string') continue; const p = [...ruta, k].join('/'); if (ES.unidad.test(k)) yo.unidad = { p, v: v.toUpperCase(), r: v }; else if (ES.entidad.test(k) && !diasDe(v).length) yo.entidad = { p, v, cierta: /^(symbol|ticker|emisora)$/i.test(k) }; if (ES.que.test(k) && claseDeCampo(v)) yo.clase = claseDeCampo(v); }
      for (const [k, v] of Object.entries(x)) { const q = aviso(k, v); if (q !== null) avisos.push({ en: ruta, q, de: yo.entidad?.cierta ? yo.entidad.v : null }); }
      const valores = Object.entries(x).filter(([k, v]) => !k.includes('/') && Number.isFinite(aNumero(v)) && aviso(k, v) === null).map(([k, v]) => ({ p: [...ruta, k].join('/'), v: aNumero(v), c: claseDeCampo(k), crudo: CRUDO.test(NOMBRE(k)) })).filter(z => z.c && z.c !== 'otro').map(z => ({ ...z, c: ['generico', 'ultimo'].includes(z.c) && yo.clase ? yo.clase : z.c === 'cierre' && yo.clase === 'ajustado' ? 'ajustado' : z.c })).filter(z => z.c !== 'otro' && yo.clase !== 'otro');
      if (valores.length) for (const [k, v] of Object.entries(x)) if (ES.fecha.test(k)) for (const d of diasDe(v)) { const z = { fecha: [...ruta, k].join('/'), en: ruta, valores, ...yo }; if (!por.has(d)) por.set(d, []); por.get(d).push(z); todos.push(z); }
    }
    for (const [k, v] of Object.entries(x)) if (!k.includes('/')) { const c = Array.isArray(x) ? null : claseDeCampo(k); ve(v, [...ruta, k], c && v && typeof v === 'object' ? { ...yo, clase: c } : yo); } };
  ve(crudo, [], {});
  // Un aviso vale para los renglones que están dentro del objeto más cercano que tenga alguno: el de "meta" vale para toda la respuesta; el de una empresa, para la suya
  const dentro = (z, en) => en.every((k, i) => z.en[i] === k), conFilas = en => { let q = en; while (q.length && !todos.some(z => dentro(z, q))) q = q.slice(0, -1); return q; }; for (const a of avisos) a.en = conFilas(a.en);
  const dicen = z => { const l = avisos.filter(a => dentro(z, a.en)), suya = z.entidad?.v; return [...new Set(l.filter(a => !(a.de && suya && a.de !== suya && l.some(b => b.de === suya))).map(a => a.q))]; };
  for (const z of todos) { const q = dicen(z), si = q.length === 1 && q[0] === true, no = q.length === 1 && q[0] === false, hayAj = z.valores.some(v => v.c === 'ajustado'); z.valores = z.valores.map(v => (v.c === 'ajustado' ? { ...v, duda: no } : !q.length || no || v.crudo ? v : si && !hayAj ? { ...v, c: 'ajustado' } : { ...v, duda: true })); }
  por.avisa = avisos.some(a => a.q !== false); return por;
}
const cabe = (z, u) => !z.unidad || !/^[A-Z]{3}$/.test(z.unidad.v) || z.unidad.v === u;
// De los renglones que hablan de eso ese día, las cifras de la clase pedida. Si el renglón dice "close", su "price" no cuenta como cierre. Sin clase pedida (un tipo de cambio, una tasa), cualquiera menos la ajustada
function candidatas(l, concepto) {
  const de = c => l.flatMap(z => z.valores.filter(v => c.includes(v.c)).map(v => ({ ...z, valor: v }))); if (concepto === 'ajustado') return de(['ajustado']); const c = de(['cierre']); if (c.length) return c; const g = de(['generico']); return g.length ? g : de(['ultimo']);
}
// duda: no queda claro si está ajustado (la respuesta se contradice o lo menciona sin que se entienda). Nadie debe tratarlo como cierre
// → f => { rutas } si está · { mal } si la respuesta dice otra cosa · { ambiguo: [cifras] } si da varias para lo mismo: no se escoge ninguna · null si no se encontró (queda sin confirmar)
// f: { id, fecha, valor, unidad, concepto? }. nombres: cómo puede llamarse esa entidad en la respuesta
export function ubica(crudo) {
  const por = renglones(crudo); return (f, simbolo = f.id) => {
    const nada = por.avisa && f.concepto ? { duda: true } : null, todos = por.get(f.fecha) || [], l = todos.filter(z => !z.entidad || z.entidad.v === simbolo); if (!l.length) return todos.length && todos.every(z => z.entidad.cierta) ? { mal: 'entidad' } : nada;
    const u = l.filter(z => cabe(z, f.unidad)); if (!u.length) return { mal: 'unidad' }; const q = candidatas(u, f.concepto || null); if (!q.length) return { mal: 'concepto' }; const n = [...new Set(q.map(z => z.valor.v))]; if (!n.includes(f.valor)) return { mal: u.some(z => z.valores.some(v => v.v === f.valor)) ? 'concepto' : 'valor' }; if (n.length > 1) return { ambiguo: n.sort((a, b) => a - b) };
    const z = q.find(z => z.valor.v === f.valor); return { rutas: { valor: z.valor.p, fecha: z.fecha, ...(z.entidad ? { entidad: z.entidad.p } : {}), ...(z.unidad?.r === f.unidad ? { unidad: z.unidad.p } : {}) }, ...(f.concepto && z.valor.c !== f.concepto ? { supuesto: true } : {}), ...(f.concepto && q.some(z => z.valor.duda) ? { duda: true } : {}) };
  };
}
// Las cifras distintas que da un original para lo mismo que dice un dato
function varias(x, c) { if (!c || typeof c !== 'object') return false; const l = (renglones(c).get(x.fecha) || []).filter(z => (!z.entidad || [x.entidad, x.alias].includes(z.entidad.v)) && cabe(z, x.unidad)); return new Set(candidatas(l, x.concepto || null).map(z => z.valor.v)).size > 1; }
// Compara un dato con el contenido de su original. Si contradice, no entra. Devuelve lo que no se pudo comprobar
export function compara(x, c) {
  const falta = []; if (x.tipo === 'dato') {
    const v = enRuta(c, x.rutas.valor), campo = claseDeCampo(x.rutas.valor.split('/').at(-1)); alto(aNumero(v) === x.valor, 'La cifra no es la que está en el original.'); if (x.concepto) { const por = c && typeof c === 'object' ? renglones(c) : new Map(), q = (por.get(x.fecha) || []).flatMap(z => z.valores).find(z => z.p === x.rutas.valor), es = q ? q.c : campo; alto(es !== 'otro' && !(CONCEPTOS.includes(es) && es !== x.concepto), 'Ese campo es otra clase de precio.'); if (q ? q.duda : por.avisa) falta.push('si el precio está ajustado'); }
    for (const k of ['unidad', 'fecha', 'entidad', ...(x.periodo ? ['periodo'] : [])]) { if (!x.rutas[k]) { falta.push(k); continue; } const q = enRuta(c, x.rutas[k]); alto(k === 'fecha' ? diasDe(q).includes(x.fecha) : q === (k === 'entidad' ? x.alias ?? x.entidad : x[k]), `La ${k} no es la que está en el original.`); }
    // Los cuatro del mismo renglón: juntar el precio de una fila con la fecha de otra también es un error
    const padre = r => r.split('/').slice(0, -1).join('/'), base = padre(x.rutas.valor); for (const k of ['unidad', 'fecha', 'entidad', 'periodo']) if (x.rutas[k]) { const p = padre(x.rutas[k]); alto(p === base || p === '' || base.startsWith(p + '/'), `La ${k} es de otro renglón.`); }
    if (varias(x, c)) falta.push('cuál de las cifras que da la fuente es la correcta'); return falta;
  }
  const t = une(typeof c === 'string' ? c : canon(c)), cita = une(x.cita); alto(cita.length >= 8 && t.includes(cita), 'La cita no está en el original.'); const i = t.indexOf(cita), l = z => z != null && /[\p{L}\p{N}]/u.test(z); alto(!(l(t[i - 1]) && l(cita[0])) && !(l(t[i + cita.length]) && l(cita.at(-1))) && !(/[\d.,]/.test(t[i - 1] || '') && /\d/.test(cita[0])) && !(/\d/.test(cita.at(-1)) && /^[.,]?\d/.test(t.slice(i + cita.length))), 'La cita corta una palabra o una cifra.');
  const n = cifras(cita), q = n.filter(z => z.valores.some(v => igual(v, x.valor))); alto(q.length, 'La cifra no está en la cita.'); if (n.length > 1) falta.push('cifra'); const u = UNIDAD[x.unidad], lc = llano(cita); if (x.unidad === '%' ? !q.some(z => z.pct) : q.some(z => z.pct)) alto(false, 'La unidad no es la de la cita.'); for (const [k, R] of Object.entries(UNIDAD)) if (k !== x.unidad && k !== '%' && u && x.unidad !== '%' && R.test(lc) && !u.test(lc)) alto(false, 'La unidad no es la de la cita.'); if (!u || !u.test(lc)) falta.push('unidad');
  if (!lc.includes(x.fecha)) falta.push('fecha'); if (!` ${lc.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${llano(x.entidad).replace(/[^a-z0-9]+/g, ' ').trim()} `)) falta.push('entidad'); if (x.periodo && !lc.includes(llano(x.periodo))) falta.push('periodo'); return falta;
}

export function nueva({ corte, formulas = {}, previo = [], contenidos = {} }) {
  alto(dia(corte), 'Falta la fecha de corte.'); const N = new Map(copia(previo)), F = new Map(Object.entries(formulas)), K = new Map(Object.entries(contenidos)), idDe = c => c.tipo[0] + sha256(canon(c)).slice(0, 20), pon = x => { const c = copia(x), id = idDe(c); N.set(id, c); return id; }, da = id => { const x = N.get(id); alto(x, 'Esa evidencia no está registrada.'); return x; };
  const evalua = (f, de) => { const g = F.get(f); alto(g, `La fórmula ${f} no existe.`); const v = g.fn(...de.map(i => { const x = da(i); return { valor: x.valor, unidad: x.unidad, fecha: x.fecha, entidad: x.entidad || null }; })); alto(v && Number.isFinite(v.valor) && v.unidad, `La fórmula ${f} no dio un número con unidad.`); return { valor: v.valor, unidad: v.unidad }; };
  const clase = x => (x.tipo === 'original' ? x.clase : (x.de || []).map(i => clase(da(i))).sort((a, b) => PESO.indexOf(b) - PESO.indexOf(a))[0] || null); // la peor de sus fuentes
  const clasesDe = x => (x.concepto ? [x.concepto] : (x.de || []).flatMap(i => clasesDe(da(i))));
  const textual = x => x.tipo === 'textual' || (x.de || []).some(i => textual(da(i)));
  // Por qué algo no está confirmado, hasta su origen
  const dudas = id => { const x = da(id), o = new Set(); if (x.tipo === 'textual') o.add('Una cifra se leyó de un texto: falta confirmarla con un dato.'); if (x.sin?.length) o.add(`No se pudo comprobar: ${x.sin.join(', ')}.`); for (const q of x.reservas || []) o.add(q); if (x.tipo === 'interpretacion' && x.estado !== 'confirmada') o.add('Es una interpretación no confirmada.'); if (x.tipo === 'discrepancia') o.add('Las fuentes no coinciden.'); if (x.tipo === 'falta') o.add('Falta un dato.'); if (x.tipo === 'original' && x.clase === 'no_verificada') o.add('La fuente no está verificada.'); for (const i of x.de || []) for (const d of dudas(i)) o.add(d); return [...o]; };
  // Reglas de forma, iguales al registrar y al abrir una traza guardada
  function forma(x) {
    alto(x && typeof x === 'object' && Object.hasOwn(ETIQUETA, x.tipo), 'Tipo desconocido.'); for (const i of x.de || []) alto(N.has(i), 'Falta su evidencia.'); const de = (x.de || []).map(da);
    if (x.tipo === 'original') { alto(x.origen && dia(x.fecha) && instante(x.recibido) && PESO.includes(x.clase), 'Falta el origen o la fecha.'); alto(x.fecha <= corte, 'Se publicó después de la fecha de corte.'); alto(x.recibido.slice(0, 10) <= corte, 'Se recibió después de la fecha de corte.'); alto(x.recibido.slice(0, 10) >= x.fecha, 'Se recibió antes de publicarse.'); }
    if (['dato', 'textual'].includes(x.tipo)) { alto(de.length === 1 && de[0].tipo === 'original', 'Un dato sale de un original.'); alto(Number.isFinite(x.valor) && x.unidad && x.entidad && dia(x.fecha) && (x.tipo === 'textual' ? x.cita : x.rutas?.valor), 'El dato está incompleto.'); alto(x.concepto === undefined || CONCEPTOS.includes(x.concepto), 'Esa clase de precio no existe.'); alto(x.fecha <= corte, 'El dato es posterior a la fecha de corte.'); alto(x.fecha <= de[0].fecha, 'El dato es posterior a su original.'); }
    if (x.formula) { alto(de.length, 'Un cálculo necesita datos.'); for (const y of de) alto(['dato', 'textual', 'calculo', 'estimacion'].includes(y.tipo), 'Una interpretación, un original o una discrepancia no puede entrar a un cálculo.'); alto(x.tipo === 'estimacion' || (!F.get(x.formula)?.estima && !de.some(y => y.tipo === 'estimacion')), 'Es una estimación, no un cálculo.'); alto(new Set(de.flatMap(clasesDe)).size < 2, 'Un cálculo no mezcla cierre con cierre ajustado.'); } else alto(x.tipo !== 'calculo', 'Un cálculo necesita fórmula.');
    if (x.tipo === 'interpretacion') alto(de.length === 1 && de[0].tipo === 'original' && x.motor && x.version && ['confirmada', 'no_confirmada'].includes(x.estado), 'Una interpretación necesita su original y qué motor la hizo.');
  }
  const registra = x => { forma(copia(x)); return pon(x); };
  const T = {
    corte,
    // contenido: lo que entregó la fuente, completo. Se guarda solo su huella; el contenido queda en memoria para comparar
    original({ origen, fecha, recibido, contenido, url = null, clase: c = 'no_verificada' }) { alto(origen && dia(fecha) && instante(recibido), 'Falta el origen o la fecha.'); alto(contenido != null, 'Falta el contenido del original.'); const id = registra({ tipo: 'original', origen, clase: c, fecha, recibido: instante(recibido), url, huella: huella(contenido) }); K.set(id, typeof contenido === 'string' ? contenido : copia(contenido)); return id; },
    // Estructurado: rutas { valor, unidad, fecha, entidad, periodo? } dentro del original. periodo: a qué lapso corresponde, si la cifra no es de un solo día. concepto: 'cierre' o 'ajustado', si es un precio. alias: cómo llama la fuente a esa entidad. reservas: lo que quien lo entrega sabe que le falta (viejo, una sola fuente…); impiden confirmarlo. De un texto: cita. Si la fuente no dice la unidad, se omite su ruta y queda "sin comprobar"
    dato({ de, entidad, valor, unidad, fecha, periodo = null, concepto = null, alias = null, reservas = [], rutas = null, cita = null }) { const o = da(de); alto(o.tipo === 'original', 'Un dato sale de un original.'); alto(!!rutas !== !!cita, 'Hace falta la ruta o la cita, una de las dos.'); alto(K.has(de), 'Falta el contenido del original para comparar.'); const x = { tipo: cita ? 'textual' : 'dato', de: [de], entidad, valor, unidad, fecha, ...(periodo ? { periodo } : {}), ...(concepto ? { concepto } : {}), ...(alias && alias !== entidad ? { alias } : {}), ...(reservas.length ? { reservas: [...reservas] } : {}), ...(cita ? { cita: une(cita) } : { rutas: { ...rutas } }) }; forma(x); return registra({ ...x, sin: compara(x, K.get(de)) }); },
    supuesto({ valor, unidad, por }) { alto(Number.isFinite(valor) && unidad && por, 'Un supuesto necesita valor, unidad y razón.'); return registra({ tipo: 'estimacion', de: [], valor, unidad, fecha: corte, por }); },
    calcula(formula, de) { alto(Array.isArray(de) && de.length, 'Un cálculo necesita datos.'); const q = de.map(da), fechas = q.map(x => x.fecha).sort(), tipo = F.get(formula)?.estima || q.some(x => x.tipo === 'estimacion') ? 'estimacion' : 'calculo'; forma({ tipo, de, formula }); return registra({ tipo, de, formula, ...evalua(formula, de), fecha: fechas.at(-1), desde: fechas[0] }); },
    // El estado no se recibe: se vuelve a comprobar la ficha contra el contenido del original
    interpreta({ de, ficha, motor, version }) { alto(da(de).tipo === 'original' && motor && version, 'Una interpretación necesita su original y qué motor la hizo.'); alto(typeof K.get(de) === 'string', 'Falta el texto del original para comparar.'); const f = cruda(ficha), e = examina(f, [{ id: f.doc, texto: K.get(de) }]); alto(e.estado !== 'rechazada', `La interpretación no corresponde al original. ${e.por[0]}`); return registra({ tipo: 'interpretacion', de: [de], ficha: f, estado: e.estado, motivos: e.por, motor, version }); },
    // Fuentes que no coinciden: se conservan todas. Nada puede calcularse con esto
    discrepancia({ que, entidad, valores }) { alto(que && entidad && Array.isArray(valores) && valores.length, 'Falta qué no coincide.'); return registra({ tipo: 'discrepancia', de: [], que, entidad, valores }); },
    falta: que => registra({ tipo: 'falta', de: [], que }), dame: id => copia(da(id)),
    explica(id) { const x = da(id), e = x.tipo === 'calculo' && textual(x) ? 'cálculo con una cifra leída de un texto' : x.tipo === 'interpretacion' && x.estado !== 'confirmada' ? 'interpretación no confirmada' : ETIQUETA[x.tipo], d = dudas(id); return { id, etiqueta: e, fuente: clase(x), confirmado: !d.length, dudas: d, ...copia(x), de: (x.de || []).map(i => T.explica(i)) }; },
    origenes: id => { const x = da(id); return x.tipo === 'original' ? [x.origen] : [...new Set((x.de || []).flatMap(T.origenes))].sort(); }, clase: id => clase(da(id)), confirmado: id => !dudas(id).length,
    // La puerta de toda decisión o recomendación. Con una sola evidencia sin confirmar, no hay conclusión automática.
    // Una interpretación, aun confirmada, nunca basta: dice lo que dice un texto, no que sea cierto. Va en lecturas para que una persona la revise
    sustenta(ids) { const mal = [], lecturas = (Array.isArray(ids) ? ids : []).filter(id => N.get(id)?.tipo === 'interpretacion'); for (const id of Array.isArray(ids) ? ids : []) { const d = N.has(id) ? dudas(id) : ['No está registrada.']; if (lecturas.includes(id)) d.push('Es una interpretación: la tiene que revisar una persona.'); if (d.length) mal.push({ id, por: d }); } const n = Array.isArray(ids) ? ids.length : 0; return { ok: n > 0 && !mal.length, mal, lecturas, por: n ? null : 'No hay evidencia.' }; },
    // contenidos: { id del original: su contenido }. sinContenido: lo que no se pudo volver a comparar porque ya no se tiene el original
    verifica(extra = {}) {
      const mal = [], sinContenido = new Set(); for (const [id, x] of N) { const m = por => mal.push({ id, por }); if (idDe(x) !== id) { m('cambió'); continue; } try { forma(x); } catch (e) { m(e.message); continue; } if (x.formula) { try { const v = evalua(x.formula, x.de); if (v.valor !== x.valor || v.unidad !== x.unidad) m('no se repite'); } catch { m('no se puede repetir'); } }
        const o = x.tipo === 'original' ? id : ['dato', 'textual', 'interpretacion'].includes(x.tipo) ? x.de[0] : null; if (!o) continue; const c = Object.hasOwn(extra, o) ? extra[o] : K.get(o); if (c === undefined) { sinContenido.add(o); continue; }
        if (x.tipo === 'original') { if (huella(c) !== x.huella) m('el original cambió'); } else if (x.tipo === 'interpretacion') { const e = examina(x.ficha, [{ id: x.ficha?.doc, texto: c }]); if (e.estado !== x.estado) m('no corresponde a su original'); } else { try { if (canon(compara(x, c)) !== canon(x.sin)) m('no corresponde a su original'); } catch { m('no corresponde a su original'); } } }
      return { ok: !mal.length, mal, sinContenido: [...sinContenido] };
    },
    exporta: () => copia([...N]), contenidos: () => copia(Object.fromEntries(K))
  }; return T;
}
// Vuelve a abrir una traza guardada. Si algo cambió o falta, no se usa nada. Sin los contenidos se abre, y dice qué no pudo comparar
export function carga(l, o) { let T; try { T = nueva({ ...o, previo: l }); } catch { return { ok: false, mal: [{ id: null, por: 'no se entiende' }] }; } const v = T.verifica(); return v.ok ? { ok: true, traza: T, sinContenido: v.sinContenido } : { ok: false, mal: v.mal }; }
