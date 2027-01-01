// Qué puede salir hacia un proveedor externo. Nada sale por omisión: las peticiones se arman con valores de listas cerradas, nunca con texto libre.
// Un documento solo va a una IA si es público, si quien lo entregó permite enviarlo y si no contiene datos privados.
// Lo bloqueado solo pasa con una autorización para ESE contenido exacto y ESE proveedor, con vencimiento.
import { sha256, canon } from '../diario.js';
import { claras, coincide } from './cantidades.js';
export const QUE = ['cierre', 'dolar', 'tasa', 'inflacion', 'indicador'];
export const TAREAS = ['leer', 'resumir', 'clasificar']; // el texto de cada instrucción vive en el adaptador: aquí no viaja ninguno
const llano = t => String(t).normalize('NFKC').replace(/[\p{Cf}\u034f]/gu, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '), digitos = t => t.replace(/\D/g, '');
const luhn = n => { let s = 0; for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return s % 10 === 0; };
const clabe = n => n.length === 18 && (10 - [...n.slice(0, 17)].reduce((t, d, i) => t + ((+d * [3, 7, 1][i % 3]) % 10), 0) % 10) % 10 === +n[17];
const RFC = /(^|[^a-z0-9])[a-zñ&]{4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(-?[a-z0-9]{3}|[hm][a-z]{5}[a-z0-9]\d)([^a-z0-9]|$)/; // RFC de persona o CURP
const PROPIO = /(^|[^a-z])(mi|mis|my)\s+(saldos?|cuentas?|deudas?|ahorros?|nomina|sueldo|salario|tarjetas?|prestamos?|creditos?|inversiones|portafolio|movimientos|gastos|ingresos|patrimonio|balance|balances|account|accounts|savings|debts?|salary|portfolio|holdings|expenses|income|loans?|credit card)([^a-z]|$)/;
// Identificadores públicos de mercado. Se reconocen por su dígito verificador o por su etiqueta y su forma; un número suelto nunca se da por público
const valor36 = t => [...t].map(c => parseInt(c, 36)).join('');
export const isin = t => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(t) && luhn(valor36(t));
export const lei = t => /^[A-Z0-9]{18}\d\d$/.test(t) && [...valor36(t)].reduce((r, c) => (r * 10 + +c) % 97, 0) === 1;
const SERIE = /^S[A-Z]\d{1,6}$/; // series del banco central
// Se quitan antes de buscar cuentas, tarjetas y teléfonos. NO antes de buscar lo tuyo: si uno coincide con un dato tuyo, se detiene igual
const sinPublicos = t => t.replace(/(?<![a-z0-9])[a-z]{2}[a-z0-9]{9}\d(?![a-z0-9])/g, m => (isin(m.toUpperCase()) ? ' ' : m)).replace(/(?<![a-z0-9])[a-z0-9]{18}\d\d(?![a-z0-9])/g, m => (/[a-z]/.test(m) && lei(m.toUpperCase()) ? ' ' : m))
  .replace(/(?<![a-z0-9])cik[ :#=]*(?:no\.? |num\.? )?(0{3}\d{7}|\d{1,7})(?!\d)/g, ' ').replace(/(?<!\d)0{3}\d{7}-\d\d-\d{6}(?!\d)/g, ' ').replace(/\/edgar\/data\/\d{1,7}\/0{3}\d{15}(?!\d)/g, ' ');
// Lo que se puede pedir: corto, en mayúsculas y que no parezca cuenta, RFC ni teléfono
export const idPublico = id => typeof id === 'string' && (isin(id) || SERIE.test(id) || (/^[A-Z0-9][A-Z0-9.&=^-]{0,11}$/.test(id) && /[A-Z]/.test(id) && !/\d{6}/.test(id) && !RFC.test(id.toLowerCase())));
const cifra = n => String(Math.round(Math.abs(n) * 100) / 100);
// Lo privado de la app: todo texto o cifra que no sea público ni un código interno. Las cifras, si son poco comunes; los textos, si tienen varias palabras.
// El nombre de un banco solo no cuenta: también aparece en noticias.
const PUBLICO = ['prices', 'fx', 'stamps', 'catClass', 'customCats', 'settings', 'v', 'created', 'log'], CODIGO = ['id', 'hash', 'prev', 'date', 'dev', 'kind', 'type', 'acc', 'from', 'to', 'ticker', 'cat', 'sub', 'cur', 'vigencia', 'fecha', 'created', 'of', 'ref', 'at', 'upd', 'savedAt', 'seq', 'rules', 'block'];
export function deEstado(s) {
  const t = new Set(), c = new Set(), ver = (x, k = '') => { if (CODIGO.includes(k) && (x === null || typeof x !== 'object')) return; if (typeof x === 'number') { if (Number.isFinite(x) && claras(x) >= 4) c.add(cifra(x)); } else if (typeof x === 'string') { const l = llano(x).trim(); if (l.length >= 6 && /[ \d@]/.test(l) && !/^\d{4}-\d\d(-\d\d.*)?$|^[0-9a-f]{20,}$/.test(l)) t.add(l); } else if (x && typeof x === 'object') for (const [q, v] of Object.entries(x)) ver(v, Array.isArray(x) ? k : q); };
  for (const k of Object.keys(s || {})) if (!PUBLICO.includes(k)) ver(s[k], k); return { textos: [...t], cifras: [...c] };
}
const NUMERO = /\d+(?:[.,' ]\d{3})*(?:[.,]\d+)?|\d+/g, formas = m => { const o = new Set(), pon = x => { const n = Number(x); if (Number.isFinite(n)) o.add(cifra(n)); }; pon(m.replace(/[,' ]/g, '')); pon(m.replace(/[.' ]/g, '').replace(',', '.')); return o; };
const fichas = t => t.replace(/[^a-z0-9@]+/g, ' ').trim().split(' ').filter(Boolean), LARGO = 5; // de un texto largo basta con cinco palabras seguidas
// Motivos por los que un texto no debería salir. Nunca devuelve el dato encontrado, solo de qué tipo es
export function busca(texto, privado = null) {
  const o = new Set(), t = llano(texto), p = sinPublicos(t); if (/(?:^|[^a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/.test(t)) o.add('correo'); if (RFC.test(t)) o.add('identificacion'); if (PROPIO.test(t)) o.add('dato propio');
  for (const m of p.match(/\d(?:[ -]?\d){9,}/g) || []) { const n = digitos(m); if (n.length >= 13 && n.length <= 19 && luhn(n)) o.add('tarjeta'); if (clabe(n)) o.add('cuenta'); } if (/(^|[^a-z])(clabe|cuenta|account|iban|tel|telefono|celular|phone|nss)[a-z. ]{0,20}[:#]? ?\+?\(?\d(?:[ ()-]?\d){7,}/.test(p) || /(^|\s)\+\d{1,3}[ -]?\(?\d(?:[ ()-]?\d){7,}/.test(p)) o.add('cuenta o telefono');
  if (/(?<![\d.,$])(?:\(?\d{2,3}\)?[ .-]?)\d{3,4}[ .-]?\d{4}(?![\d]|[.,]\d)/.test(p) && (p.match(/(?<![\d.,$])\(?\d{2,3}\)?[ .-]?\d{3,4}[ .-]?\d{4}(?![\d]|[.,]\d)/g) || []).some(m => digitos(m).length === 10)) o.add('telefono');
  if (privado) {
    const w = fichas(t), series = new Map(), hay = l => { const n = l.length; if (!series.has(n)) { const q = new Set(); for (let i = 0; i + n <= w.length; i++) q.add(w.slice(i, i + n).join(' ')); series.set(n, q); } return series.get(n).has(l.join(' ')); };
    for (const x of privado.textos || []) { const l = fichas(llano(x)); if (!l.length) continue; if (l.length <= LARGO ? hay(l) : l.some((_, i) => i + LARGO <= l.length && hay(l.slice(i, i + LARGO)))) { o.add('texto tuyo'); break; } }
    // Con o sin centavos, y también con los dígitos separados uno a uno
    const c = new Set(), d = new Set(); for (const x of privado.cifras || []) { const n = Math.abs(Number(x)); if (!Number.isFinite(n)) continue; for (const v of [n, Math.trunc(n), Math.round(n)]) if (claras(v) >= 4) { c.add(cifra(v)); d.add(digitos(cifra(v))); d.add(digitos(v.toFixed(2))); } }
    if (c.size) { for (const m of t.match(NUMERO) || []) for (const f of formas(m)) if (c.has(f)) o.add('cifra tuya'); for (const m of t.match(/(?<!\d)\d(?:[^a-z0-9]{1,3}\d(?!\d))+/g) || []) if (d.has(digitos(m))) o.add('cifra tuya'); if (!o.has('cifra tuya') && coincide(t, privado.cifras)) o.add('cifra tuya'); }
  }
  return [...o].sort();
}
// ---------- Lo único que puede salir en una solicitud ----------
// Cada solicitud se arma aquí, campo por campo, desde listas cerradas. Un campo que no está en la lista detiene todo: no se quita en silencio, porque quien lo puso creyó que podía salir.
// Lo personal (qué tienes, cuánto, por qué preguntas) no tiene dónde viajar. Se pide el dato público y la comparación con lo tuyo se hace en el aparato.
export const CAMPOS = { datos: ['que', 'id', 'dia', 'desde'], noticias: ['id', 'desde'], ia: ['tarea', 'documentos'], documento: ['id', 'texto'] };
const solo = (x, l) => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('La solicitud no se entiende.'); const k = Object.keys(x).find(k => !l.includes(k)); if (k !== undefined) throw new Error('La solicitud trae un campo que no puede salir.'); return x; };
const DIA = /^\d{4}-\d\d-\d\d$/, fecha = d => typeof d === 'string' && DIA.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
// privado: si se da, tampoco sale un identificador que contenga una cifra o un texto tuyo. catalogo: si se da, solo sale lo que está en él
const publico = (id, { privado = null, catalogo = null }) => { if (!idPublico(id) || (catalogo && !catalogo.includes(id))) return false; if (!privado) return true; const c = new Set((privado.cifras || []).flatMap(x => [digitos(cifra(x)), String(Math.trunc(Math.abs(x))), String(Math.round(Math.abs(x)))]).filter(x => x.replace(/^0+|0+$/g, '').length >= 4)), t = fichas(llano(id)).join(' '); return !(id.match(/\d{4,}/g) || []).some(x => c.has(x)) && !(privado.textos || []).some(x => fichas(llano(x)).join(' ') === t); };
export function solicitud(puerto, x, o = {}) {
  solo(x, CAMPOS[puerto] || []); const mal = () => { throw new Error('Falta qué dato, de quién o de qué día.'); };
  if (puerto === 'datos') { if (!QUE.includes(x.que) || !publico(x.id, o) || !fecha(x.dia) || (x.desde != null && (!fecha(x.desde) || x.desde > x.dia))) mal(); return Object.freeze({ que: x.que, id: x.id, dia: x.dia, ...(x.desde != null ? { desde: x.desde } : {}) }); }
  if (puerto === 'noticias') { if (!publico(x.id, o) || !fecha(x.desde)) mal(); return Object.freeze({ id: x.id, desde: x.desde }); }
  // Los documentos viajan numerados: su nombre en el aparato no sale
  if (puerto === 'ia') return Object.freeze({ tarea: x.tarea, documentos: Object.freeze(x.documentos.map((d, i) => Object.freeze({ id: `d${i + 1}`, texto: String(d.texto) }))) });
  throw new Error('Ese puerto no existe.');
}
export const huella = x => sha256(typeof x === 'string' ? x : canon(x));
// autorizaciones: [{ proveedor, huella, hasta: 'AAAA-MM-DD' }]. Cambiar una letra del contenido exige otra
export const autorizado = (l, proveedor, h, hoy) => (Array.isArray(l) ? l : []).some(a => a && a.proveedor === proveedor && a.huella === h && /^\d{4}-\d\d-\d\d$/.test(a.hasta || '') && a.hasta >= hoy);
