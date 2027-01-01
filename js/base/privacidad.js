// Qué puede salir hacia un proveedor externo. Nada sale por omisión: las peticiones se arman con valores de listas cerradas, nunca con texto libre.
// Un documento solo va a una IA si es público, si quien lo entregó permite enviarlo y si no contiene datos privados.
// Lo bloqueado solo pasa con una autorización para ESE contenido exacto y ESE proveedor, con vencimiento.
import { sha256, canon } from '../diario.js';
export const QUE = ['cierre', 'dolar', 'tasa', 'inflacion', 'indicador'];
export const TAREAS = ['leer', 'resumir', 'clasificar']; // el texto de cada instrucción vive en el adaptador: aquí no viaja ninguno
const llano = t => String(t).normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '), digitos = t => t.replace(/\D/g, '');
const luhn = n => { let s = 0; for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return s % 10 === 0; };
const clabe = n => n.length === 18 && (10 - [...n.slice(0, 17)].reduce((t, d, i) => t + ((+d * [3, 7, 1][i % 3]) % 10), 0) % 10) % 10 === +n[17];
const RFC = /(^|[^a-z0-9])[a-zñ&]{4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(-?[a-z0-9]{3}|[hm][a-z]{5}[a-z0-9]\d)([^a-z0-9]|$)/; // RFC de persona o CURP
const PROPIO = /(^|[^a-z])(mi|mis|my)\s+(saldos?|cuentas?|deudas?|ahorros?|nomina|sueldo|salario|tarjetas?|prestamos?|creditos?|inversiones|portafolio|movimientos|gastos|ingresos|patrimonio|balance|balances|account|accounts|savings|debts?|salary|portfolio|holdings|expenses|income|loans?|credit card)([^a-z]|$)/;
// Un identificador público de mercado: corto, en mayúsculas y que no parezca cuenta, RFC ni teléfono
export const idPublico = id => typeof id === 'string' && /^[A-Z0-9][A-Z0-9.&=^-]{0,11}$/.test(id) && /[A-Z]/.test(id) && !/\d{6}/.test(id) && !RFC.test(id.toLowerCase());
const cifra = n => String(Math.round(Math.abs(n) * 100) / 100), claras = n => digitos(cifra(n)).replace(/^0+|0+$/g, '').length;
// Lo privado de la app: cifras poco comunes y nombres o notas de varias palabras. El nombre de un banco solo no cuenta: también aparece en noticias.
export function deEstado(s) {
  const t = new Set(), c = new Set(), ver = (x, k = '') => { if (typeof x === 'number') { if (Number.isFinite(x) && claras(x) >= 4 && !['at', 'upd', 'savedAt', 'seq'].includes(k)) c.add(cifra(x)); } else if (typeof x === 'string') { const l = llano(x).trim(); if (['name', 'note', 'nota', 'desc', 'concepto', 'inst', 'who', 'texto', 'text', 'tesis', 'motivo', 'titular'].includes(k) && l.length >= 6 && /[ \d@]/.test(l)) t.add(l); } else if (x && typeof x === 'object') for (const [q, v] of Object.entries(x)) ver(v, Array.isArray(x) ? k : q); };
  const publico = ['prices', 'fx', 'stamps', 'catClass', 'customCats', 'settings', 'v', 'created']; for (const k of Object.keys(s || {})) if (!publico.includes(k)) ver(s[k], k); return { textos: [...t], cifras: [...c] };
}
const NUMERO = /\d+(?:[.,' ]\d{3})*(?:[.,]\d+)?|\d+/g, formas = m => { const o = new Set(), pon = x => { const n = Number(x); if (Number.isFinite(n)) o.add(cifra(n)); }; pon(m.replace(/[,' ]/g, '')); pon(m.replace(/[.' ]/g, '').replace(',', '.')); return o; };
// Motivos por los que un texto no debería salir. Nunca devuelve el dato encontrado, solo de qué tipo es
export function busca(texto, privado = null) {
  const o = new Set(), t = llano(texto); if (/(?:^|[^a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/.test(t)) o.add('correo'); if (RFC.test(t)) o.add('identificacion'); if (PROPIO.test(t)) o.add('dato propio');
  for (const m of t.match(/\d(?:[ -]?\d){9,}/g) || []) { const n = digitos(m); if (n.length >= 13 && n.length <= 19 && luhn(n)) o.add('tarjeta'); if (clabe(n)) o.add('cuenta'); } if (/(^|[^a-z])(clabe|cuenta|account|iban|tel|telefono|celular|phone|nss)[a-z. ]{0,20}[:#]? ?\+?\(?\d(?:[ ()-]?\d){7,}/.test(t) || /(^|\s)\+\d{1,3}[ -]?\(?\d(?:[ ()-]?\d){7,}/.test(t)) o.add('cuenta o telefono');
  if (privado) { for (const x of privado.textos || []) { const l = llano(x).trim(); if (l && ` ${t.replace(/[^a-z0-9@]+/g, ' ')} `.includes(` ${l.replace(/[^a-z0-9@]+/g, ' ').trim()} `)) o.add('texto tuyo'); } const c = new Set((privado.cifras || []).map(x => cifra(Number(x)))); if (c.size) for (const m of t.match(NUMERO) || []) for (const f of formas(m)) if (c.has(f)) o.add('cifra tuya'); }
  return [...o].sort();
}
export const huella = x => sha256(typeof x === 'string' ? x : canon(x));
// autorizaciones: [{ proveedor, huella, hasta: 'AAAA-MM-DD' }]. Cambiar una letra del contenido exige otra
export const autorizado = (l, proveedor, h, hoy) => (Array.isArray(l) ? l : []).some(a => a && a.proveedor === proveedor && a.huella === h && /^\d{4}-\d\d-\d\d$/.test(a.hasta || '') && a.hasta >= hoy);
