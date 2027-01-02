// Capturas que llegan de fuera (Apple Pay, el atajo, voz, avisos del banco). Todas esperan en "Por revisar" (s.review):
// se sincronizan y se cifran como todo lo demás, y NO cambian ningún saldo hasta que las confirmas.
// Este archivo no usa red, no guarda llaves y nunca registra por su cuenta.
import * as C from './core.js';
import * as R from './rendimientos.js';
import { money } from './estado-cuenta.js';
import { parse, learn } from './parser.js';
import { reparte } from './parecidos.js';
import { claves, nombre as etiqueta } from './categorias.js';
const { todayStr, addDays, ymd } = C, norm = t => C.normTxt(t || '').replace(/\s+/g, ' ').trim();
export const ORIGEN = { applepay: 'Apple Pay', atajo: 'Tu atajo', voz: 'Lo dictaste', aviso: 'Aviso del banco', correo: 'Correo del banco', sms: 'SMS del banco' };
export const MAX = { texto: 1e6, capturas: 1000, campo: 300 }, GUARDA = 120; // días que se recuerda una captura ya resuelta
export const VERSION = 1;
const CAMPOS = ['id', 'origen', 'fecha', 'monto', 'comercio', 'tarjeta', 'cuenta', 'categoria', 'texto', 'lista', 'tipo'], TIPO = ['gasto', 'ingreso', 'reembolso'];

// ---------- Leer lo que dejó el atajo ----------
// Un renglón por captura, en JSON. Si uno quedó a medias por un corte, se avisa y los demás sí entran
export function lee(texto) {
  const x = String(texto ?? ''), out = [], malas = []; let ajenas = 0; if (x.length > MAX.texto) return { capturas: [], malas: ['El archivo es demasiado grande.'], ajenas: 0 };
  for (let i = 0; i < x.length && out.length < MAX.capturas;) {
    const a = x.indexOf('{', i); if (a < 0) break; let n = 0, q = false, j = a, corte = -1;
    for (; j < x.length; j++) { const c = x[j]; if (q) { if (c === '\\') j++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === '{') n++; else if (c === '}' && !--n) break; if (corte < 0 && c === '\n' && /^\s*\{\s*"/.test(x.slice(j, j + 40))) corte = j; }
    let o = null; if (j < x.length) try { o = JSON.parse(x.slice(a, j + 1)); } catch (e) { /* a medias */ }
    if (o && typeof o === 'object') { const c = +o.v > VERSION ? null : limpia(o); if (c === AJENO) ajenas++; else if (c) out.push(c); else malas.push('Un renglón que no se entendió.'); i = j + 1; }
    else { malas.push('Un renglón a medias.'); i = corte > a ? corte : j < x.length ? j + 1 : x.length; }
  }
  return { capturas: out, malas, ajenas };
}
// De un aviso, correo o SMS se guarda solo monto, comercio, tarjeta y si pasó o no. El texto completo nunca entra a Norte:
// ahí podría venir un código de seguridad, un saldo o el nombre de otra persona. Lo dudoso con monto no se tira: queda por revisar
const AJENO = {}, BANCO = ['aviso', 'correo', 'sms'], DUDA = 'Aviso por revisar';
const SECRETO = /\b(?:tu|su) (?:nuevo )?(?:c[oó]digo|clave|nip|pin|tok[eé]n)\b|c[oó]digo (?:es|de (?:seguridad|verificaci|acceso|confirmaci))|clave din[aá]mica|para (?:autorizar|confirmar)|no (?:lo |la )?compartas|verification code|one.?time|contraseñ|inici(?:o|aste|ar) (?:de )?sesi/i;
const OTRO = /\btransfer(?:i|encia)|\bspei\b|te envi[oó]|\benviaste\b|\btu env[ií]o de\b|\b(?:recibiste|recibimos|registramos|abonamos)\b|\babono\b|te deposit|\bpag(?:o|aste)\b.{0,60}(?:(?<!cargo )\ba|\bde|\bde la|\ba la) (?:tu )?(?:tarjeta|tdc)\b/i;
const HECHA = /\bcompraste\b|\bcompra (?:aprobada|autorizada|realizada|(?:[a-záéíóú]+ )?(?:por|de|en|con|fue))\b|\b(?:tu|una|la) compra\b|\busaste\b|transacci[oó]n|\boperaci[oó]n|\bautoriz(?:ó|amos|ad)|domiciliaci|\bcargo (?:de|por|en|a)\b|\bpagaste\b|\bpago (?:de|por|en|con)\b|\bconsumo\b|\bpurchase\b|\bcharge/i, ANUNCIO = /descuento|pr[oó]xim[oa]|oferta|promoci|preaprobad|pr[eé]st[ao]mo|l[ií]nea de cr[eé]dito|gana(?:r|ste)?\b|sorteo|estado de cuenta|fecha l[ií]mite/i;
function minimo(c) {
  const lugar = lugarEn(c.texto) || (c.comercio || '').slice(0, 80), quita = lugar.length > 2 ? lugar : null, t = quita ? `${c.texto || ''} ${c.comercio || ''}`.split(quita).join(' ') : `${c.texto || ''} ${c.comercio || ''}`, dev = RE.dev.test(t);
  if (SECRETO.test(`${t} ${c.monto || ''}`) || SECRETO.test(c.comercio || '') || (OTRO.test(t) && !dev)) return false; // un comercio puede llamarse "El Código"; una entrega de código, no
  const m = montoEn(c.texto) || montoEn(c.monto) || (/^\s*\$?\s*-?[\d.,]+\s*$/.test(c.monto || '') ? c.monto : ''), hecha = !c.texto || HECHA.test(t); if (!hecha && !dev && ANUNCIO.test(t)) return false;
  if (!m && !(hecha && lugar)) return false; const est = !hecha && !dev ? DUDA : RE.fallo.test(t) ? 'Compra rechazada' : RE.cancel.test(t) ? 'Compra cancelada' : dev ? 'Devolución' : 'Compra';
  const sano = x => (/\$|\d{5,}|saldo/i.test(x) || /^[\d\s]*$/.test(x) ? '' : x), pon = (k, v) => { if (v) c[k] = v; else delete c[k]; }; pon('comercio', est === DUDA ? '' : sano(lugar)); pon('monto', m); pon('tarjeta', (q => (q.length <= 40 && !/\$|saldo/i.test(q) && !SECRETO.test(q) ? q.replace(/\d{5,}/g, d => d.slice(-4)) : ''))(c.tarjeta || '')); if (c.cuenta && !/^[\w-]{1,48}$/.test(c.cuenta)) delete c.cuenta; if (c.categoria && /\$|\d{4}/.test(c.categoria)) delete c.categoria;
  c.texto = est; return true;
}
function limpia(o) {
  const c = {}; for (const k of CAMPOS) { const v = o[k]; if (v != null && typeof v !== 'object') { const t = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, MAX.campo); if (t) c[k] = t; } }
  if (c.tipo && !TIPO.includes(c.tipo = norm(c.tipo))) return null; // un tipo desconocido no se supone gasto
  if (!ORIGEN[c.origen] || !(c.monto || c.texto || c.comercio)) return null; const at = Date.parse(c.fecha || ''); if (!isFinite(at)) return null;
  c.id = 'cap-' + (c.id ? c.id.replace(/[^\w-]/g, '').slice(0, 48) : huella(JSON.stringify(c))); if (BANCO.includes(c.origen) && !minimo(c)) return AJENO; return c;
}
const huella = s => { let a = 5381, b = 0x811c9dc5; for (const c of s) { const k = c.charCodeAt(0); a = ((a << 5) + a + k) >>> 0; b = Math.imul(b ^ k, 0x01000193) >>> 0; } return a.toString(36) + b.toString(36); };

// ---------- Entender ----------
const MON = [[/us\$|\busd\b|\bdlls?\b|d[oó]lares/i, 'USD'], [/€|\beur\b|euros?/i, 'EUR'], [/£|\bgbp\b/i, 'GBP'], [/ca\$|\bcad\b/i, 'CAD'], [/r\$|\bbrl\b/i, 'BRL'], [/¥|\bjpy\b/i, 'JPY'], [/\bcop\b/i, 'COP'], [/\bars\b/i, 'ARS']];
export const moneda = t => (/mx\$|\bmxn\b|\$\s*mx/i.test(t || '') ? 'MXN' : MON.find(([re]) => re.test(t || ''))?.[1] || 'MXN');
// Según la región del iPhone, los miles pueden venir con espacio y el signo antes de la moneda
const cifra = t => { const x = String(t || '').replace(/(\d)[ \u00a0\u202f](?=\d{3}(?:\D|$))/g, '$1'), m = x.match(/\d[\d.,']*/), n = m ? money(m[0].replace(/[.,]$/, '')) : null; return n && /[-\u2212(]\s*(?:[a-z]{0,3}\$|[a-z]{3}|[€£¥])?\s*$/i.test(x.slice(0, m.index)) ? -n : n; };
const RE = { fallo: /rechazad|declinad|no (?:fue )?(?:aprobad|autorizad)|declined|fondos insuficientes|no pudimos/i, cancel: /cancelad|anulad|reversad|reverso|voided/i, dev: /devoluci|reembols|refund|te devolvi|bonificaci/i };
// En un aviso el monto suele ser el que lleva "$"; así no se confunde con los últimos cuatro dígitos de la tarjeta
// Un saldo, un límite o una comisión no son la compra
const montoEn = t => { const x = String(t || ''), CIF = /(?:(?:mxn|usd|eur|[a-z]{0,3}\$|€|£|¥)\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|mxn\b|usd\b|eur\b|pesos\b|d[oó]lares))|\b\d[\d,]*\.\d\d\b/gi; for (const m of x.matchAll(CIF)) if (!/(?:saldo|disponible|l[ií]mite|te quedan?|m[ií]nimo|comisi[oó]n|cashback)[^.$\d]{0,25}$/i.test(x.slice(0, m.index))) return m[0].replace(/[.,]+$/, ''); return ''; };
const lugarEn = t => String(t || '').match(/\ben\s+(?!tu\b|la\b|el\b|favor\b|cuenta\b|l[ií]nea\b|tarjeta\b)([^.,;\n]{2,40}?)(?=\s+(?:con|por|el|a las|fue|usando)\b|[.,;\n]|$)/i)?.[1]?.trim() || '';
// Qué cuenta es cada tarjeta, como la nombra Apple Pay o el banco. Solo se aprende cuando tú confirmas
const PAGO = t => 'pago:' + t; export const cuentaDeTarjeta = (s, t) => R.cfg(s, PAGO(norm(t)));
// La clave de una categoría nunca cambia; renombrarla solo cambia su etiqueta (cfg 'cat:<clave>')
const clave = (s, x) => { const l = claves(s); return l.includes(x) ? x : l.find(k => norm(etiqueta(s, k)) === norm(x)) || null; };
function cuentaDe(s, c) {
  const vivas = s.accounts.filter(a => !a.archived && a.type !== 'inversion' && a.type !== 'negocio'); if (c.cuenta) return vivas.find(a => a.id === c.cuenta)?.id || null;
  const t = norm(c.tarjeta); if (!t) return null; const ya = cuentaDeTarjeta(s, t); if (vivas.some(a => a.id === ya)) return ya;
  const w = a => norm(`${a.name} ${a.inst || ''}`).split(/[^a-z0-9ñ]+/).filter(q => q.length > 1 && !/^(tarjeta|credito|debito|cuenta|de|la|el|banco)$/.test(q)), l = vivas.map(a => ({ a, n: new Set(w(a).filter(q => new RegExp(`(^|[^a-z0-9ñ])${q}([^a-z0-9ñ]|$)`).test(t))).size })).filter(q => q.n).sort((x, y) => y.n - x.n);
  return l.length && (l.length === 1 || l[0].n > l[1].n) ? l[0].a.id : null; // dos que podrían ser: se pregunta
}
// Tu propia costumbre en ese comercio, por nombre exacto. Una corrección tuya cuenta enseguida: mandan las dos últimas si coinciden; si no hay mayoría, se pregunta.
// Solo sugiere categoría: no toca presupuestos, límites ni lo que marcaste como indispensable
export function costumbre(s) {
  const m = new Map(); for (const t of C.liveTx(s)) if (['gasto', 'reembolso'].includes(t.kind) && t.cat && !t.grp) { const k = norm(t.merch || t.desc); if (k) m.has(k) ? m.get(k).push(t) : m.set(k, [t]); }
  return lugar => { const l = (m.get(norm(lugar)) || []).sort((a, b) => a.date.localeCompare(b.date) || (a.upd || a.ts || 0) - (b.upd || b.ts || 0)).slice(-10).map(t => t.cat); if (!l.length) return null; const n = q => l.filter(x => x === q).length, u = l.at(-1), cat = l.length === 1 || u === l.at(-2) ? u : [...new Set(l)].find(q => n(q) * 2 > l.length); return cat ? { cat, n: n(cat), de: l.length } : { cat: null, de: l.length }; };
}
// Captura -> borrador del movimiento, con lo que falta. No adivina: lo que no se sabe se pregunta
export function entiende(s, c, usual = costumbre(s)) {
  const at = Date.parse(c.fecha), date = /^\d{4}-\d\d-\d\d/.test(c.fecha) ? c.fecha.slice(0, 10) : ymd(new Date(at)), aviso = ['aviso', 'correo', 'sms'].includes(c.origen), libre = c.texto || '', falta = [], notas = []; let sug = null;
  const libreAtajo = libre && !aviso && !c.monto, p = libreAtajo ? parse(s, libre, date) : null, crudo = c.monto || (aviso ? montoEn(libre) : ''), cur = moneda(crudo || (libreAtajo ? libre : '')), lugar = c.comercio || (aviso ? lugarEn(libre) : ''), n = p ? p.amt : cifra(crudo);
  const tx = { kind: 'gasto', amt: n == null ? null : Math.abs(n) || null, date: p?.date || date, desc: (lugar || (libreAtajo ? libre : '')).slice(0, 80), cat: c.categoria ? clave(s, c.categoria) : null, merch: lugar.slice(0, 80) || null, hora: c.fecha.match(/T(\d\d:\d\d)/)?.[1] || null, acc: cuentaDe(s, c) };
  if (p) { if (p.kind !== 'gasto' && p.kind !== 'reembolso') { for (const k of ['kind', 'cat', 'acc', 'to', 'sub', 'recur', 'ticker', 'qty']) if (p[k] != null) tx[k] = p[k]; } else { tx.kind = p.kind; tx.cat ||= p.confidence === 'baja' ? null : p.cat; tx.acc ||= nombrada(s, libre) || null; if (p.recur) tx.recur = p.recur; } }
  if (c.tipo && c.tipo !== tx.kind) { tx.kind = c.tipo; for (const k of ['to', 'sub', 'ticker', 'qty']) delete tx[k]; } if (c.tipo === 'ingreso') tx.cat = C.INCOME_CATS.find(k => norm(k) === norm(c.categoria || tx.cat)) || null;
  const todo = `${libre} ${c.comercio || ''}`; let estado = 'ok';
  if (aviso && RE.fallo.test(todo)) estado = 'rechazada'; else if (aviso && RE.cancel.test(todo)) estado = 'cancelada'; else if ((aviso && RE.dev.test(todo)) || (n < 0 && c.origen === 'applepay')) tx.kind = 'reembolso';
  if (aviso && c.texto === DUDA) { estado = 'duda'; notas.push('No quedó claro si fue una compra.'); }
  if (estado === 'rechazada') notas.push('El banco dice que no pasó.'); if (estado === 'cancelada') notas.push('Se canceló: revisa si la compra sigue pendiente.');
  if (cur !== 'MXN') { notas.push(`Fue en ${cur}: escribe los pesos que te cobró el banco.`); tx.amt = null; }
  if (['gasto', 'reembolso'].includes(tx.kind)) { if (tx.cat) sug = c.categoria ? { por: 'elegida' } : { por: 'texto' }; else if (lugar) { const u = usual(lugar); if (u) { tx.cat = u.cat; if (u.cat) sug = { por: 'costumbre', n: u.n, de: u.de }; else notas.push('En este comercio has usado varias categorías.'); } else { const q = parse({ ...s, learn: {} }, `gasté 1 en ${lugar.toLowerCase()}`, date); if (q.confidence === 'alta' && q.kind === 'gasto') { tx.cat = q.cat; sug = { por: 'nombre' }; } } } if (tx.cat) tx.cat = clave(s, tx.cat); }
  if (!(tx.amt > 0)) falta.push('monto'); if (!tx.acc) falta.push('cuenta'); if (['gasto', 'reembolso'].includes(tx.kind) && !tx.cat) falta.push('categoria');
  for (const k in tx) if (tx[k] == null) delete tx[k];
  return { tx, falta, notas, estado, sug: tx.cat ? sug : null, cur, orig: cur !== 'MXN' ? n : null, at };
}
// Solo cuenta si la dijiste: la que Norte supone por costumbre se pregunta
const nombrada = (s, texto) => { const t = norm(texto), a = cuentaDe(s, { tarjeta: texto }); if (a) return a; const de = /\befectivo\b/.test(t) ? 'efectivo' : /\bcredito\b/.test(t) ? 'credito' : /\bdebito\b/.test(t) ? 'debito' : null, l = de ? s.accounts.filter(q => !q.archived && q.type === de) : []; return l.length === 1 ? l[0].id : null; };

// ---------- Bandeja ----------
const FALTA = { monto: 'el monto', cuenta: 'la cuenta', categoria: 'la categoría' }, junta = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
const vivo = (s, id) => s.tx.some(t => t.id === id && !t.del);
// Entregar dos veces lo mismo, desde uno o dos dispositivos, no crea nada nuevo: cada captura tiene su propio id
export function recibe(s, texto) {
  const { capturas, malas, ajenas } = lee(texto), hay = new Set([...s.review.map(r => r.id), ...s.tx.map(t => t.id)]), nuevas = [], corte = Date.now() - GUARDA * 864e5;
  // Lo más nuevo que ya se había entregado: algo antiguo pero posterior nunca llegó (una ausencia larga) y sí entra
  const ultima = Math.max(0, ...s.review.filter(r => r.cap).map(r => r.at || 0), ...s.tx.filter(t => t.src === 'captura').map(t => Date.parse(t.date + 'T00:00:00') || 0)); let repetidas = 0, viejas = 0;
  for (const c of capturas) {
    if (hay.has(c.id)) { repetidas++; continue; } if (Date.parse(c.fecha) < corte && Date.parse(c.fecha) <= ultima) { viejas++; continue; } hay.add(c.id);
    const e = entiende(s, c), { id, ...cap } = c, r = { id, date: e.tx.date, at: e.at, text: [e.orig != null ? `${e.orig} ${e.cur}` : e.tx.amt ? '$' + e.tx.amt.toLocaleString('es-MX') : '', e.tx.desc || c.texto || ORIGEN[c.origen]].filter(Boolean).join(' · ').slice(0, 120), why: ORIGEN[c.origen] + (e.falta.length ? `. Falta ${junta(e.falta.map(k => FALTA[k]))}` : ''), src: 'captura', cap, pre: { ...e.tx, src: 'captura', origen: c.origen }, upd: C.now() };
    s.review.push(r); nuevas.push(r);
  }
  // Lo resuelto hace mucho se olvida; lo pendiente, nunca
  s.review = s.review.filter(r => !(r.cap && r.del && r.at < corte && r.at < ultima));
  return { nuevas, repetidas, viejas, malas, ajenas };
}
// Una compra dividida en categorías (mismo grp) se compara por su total
const grupos = l => { const g = new Map(), out = []; for (const t of l) { const x = t.grp && g.get(t.grp); if (x) x.amt = C.r2(x.amt + t.amt); else { const y = t.grp ? { ...t } : t; if (t.grp) g.set(t.grp, y); out.push(y); } } return out; };
const abiertas = s => s.review.filter(r => r.cap && !r.del && !vivo(s, r.id)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
// Cada pendiente con su borrador al día, lo que falta y a cuál se parece. "listo" = se puede confirmar junto con otras
export function pendientes(s) {
  const usual = costumbre(s), l = abiertas(s).map(r => { const e = entiende(s, { id: r.id, ...r.cap }, usual), tx = { ...e.tx, ...r.edit }; return { id: r.id, origen: r.cap.origen, at: r.at, tx, falta: ['monto', 'cuenta', 'categoria'].filter(k => (k === 'monto' ? !(tx.amt > 0) : k === 'cuenta' ? !tx.acc : ['gasto', 'reembolso'].includes(tx.kind) && !tx.cat)), notas: e.notas, estado: e.estado, sug: r.edit?.cat ? null : e.sug, tarjeta: r.cap.tarjeta || null, cur: e.cur, orig: e.orig, sonDos: r.sonDos || [] }; });
  const caps = l.map(p => ({ ...p.tx, id: p.id, amt: p.orig ?? p.tx.amt, cur: p.cur, at: p.at, origen: p.origen })), de = r => s.review.find(q => q.id === r);
  // Lo ya resuelto como "es la misma" no vuelve a explicar otra captura
  const usados = new Set(s.review.filter(r => r.cap && r.con).map(r => r.con + '|' + r.cap.origen)), min = l.length ? addDays(l.reduce((m, p) => (p.tx.date < m ? p.tx.date : m), l[0].tx.date), -4) : '9999', otros = grupos(C.liveTx(s).filter(t => t.date >= min && ['gasto', 'reembolso', 'ingreso'].includes(t.kind))).map(t => ({ id: t.id, kind: t.kind, amt: t.amt, acc: t.acc, date: t.date, at: de(t.id)?.at, origen: t.src === 'captura' ? t.origen : null, tx: t }));
  const par = reparte(caps, otros, (id, o) => usados.has(id + '|' + o), (i, id) => l[i].sonDos.includes(id));
  return l.map((p, i) => { const parecido = par.get(i) || null; return { ...p, parecido, listo: !p.falta.length && !parecido && p.estado === 'ok' }; });
}
const de = (s, id) => s.review.find(r => r.id === id && r.cap), marca = r => { r.upd = Math.max(C.now(), (r.upd || 0) + 1); };
export function edita(s, id, x) { const r = de(s, id); if (!r) return false; r.edit = { ...r.edit, ...x }; r.pre = { ...r.pre, ...x }; marca(r); return true; }
// El movimiento lleva el id de la captura: si la confirmas en el iPhone y en la Mac sin internet, al sincronizar queda uno
export function confirma(s, id, x = {}, { aprende: enseña = true } = {}) {
  const p = pendientes(s).find(q => q.id === id); if (!p) return { errs: ['Esa captura ya se resolvió.'] };
  const tx = { ...p.tx, ...x }, r = de(s, id); if (!tx.cat && ['gasto', 'reembolso'].includes(tx.kind)) return { errs: ['Elige la categoría.'] }; const errs = C.validateTx(s, tx); if (errs.length) return { errs };
  const viejo = s.tx.find(t => t.id === id), extra = { src: 'captura', origen: p.origen, ...(p.orig != null ? { orig: { cur: p.cur, amt: p.orig, date: p.tx.date, rate: Math.round(tx.amt / p.orig * 1e4) / 1e4 } } : {}) }, antes = { del: r.del, learn: JSON.stringify(s.learn || {}) };
  if (viejo) { C.updateTx(s, id, { ...tx, ...extra }); C.restoreTx(s, id); } else C.addTx(s, { ...tx, ...extra, id });
  r.del = C.now(); marca(r); if (enseña && tx.kind === 'gasto' && tx.desc) learn(s, tx.desc, tx.cat, tx.acc); // la próxima vez ya sabe la categoría y la cuenta
  const t = norm(r.cap.tarjeta), tenia = t ? cuentaDeTarjeta(s, t) : null, aprende = t && !r.cap.cuenta && tenia !== tx.acc; if (aprende) R.setCfg(s, PAGO(t), tx.acc);
  return { errs: [], id, deshacer() { C.deleteTx(s, id); delete r.del; marca(r); s.learn = JSON.parse(antes.learn); if (aprende) R.setCfg(s, PAGO(t), tenia); } };
}
// Solo las que no tienen dudas. Las demás se quedan esperando, con su motivo
export function confirmaTodas(s, ids = null) {
  const hechas = [], quedan = []; for (const p of pendientes(s)) { if (ids && !ids.includes(p.id)) continue; if (!p.listo) { quedan.push(p.id); continue; } const r = confirma(s, p.id); if (r.errs.length) quedan.push(p.id); else hechas.push(r); }
  return { ids: hechas.map(r => r.id), quedan, deshacer() { for (const r of [...hechas].reverse()) r.deshacer(); } };
}
// "Es la misma": esta captura se cierra y queda anotado con cuál. No borra ningún movimiento ni la otra captura
export function esLaMisma(s, id, con) { const r = de(s, id); if (!r || !con || con === id) return null; r.del = C.now(); r.con = con; marca(r); return () => { delete r.del; delete r.con; marca(r); }; }
export function sonDos(s, id, con) { const r = de(s, id); if (!r) return null; const antes = r.sonDos; r.sonDos = [...new Set([...(antes || []), con])]; marca(r); return () => { if (antes) r.sonDos = antes; else delete r.sonDos; marca(r); }; }
export function descarta(s, id) { const r = de(s, id); if (!r) return null; r.del = C.now(); marca(r); return () => { delete r.del; marca(r); }; }

// ---------- Listas para el atajo ----------
// Solo nombres y un identificador sin significado: ni saldos, ni bancos, ni montos. El atajo la guarda y no hay que configurarla dos veces
export function listas(s) {
  const min = addDays(todayStr(), -90), uso = {}; for (const t of C.liveTx(s)) if (t.date >= min && t.kind === 'gasto') { uso[t.cat] = (uso[t.cat] || 0) + 1; uso[t.acc] = (uso[t.acc] || 0) + 1; }
  const por = (a, b) => (uso[b] || 0) - (uso[a] || 0), cats = Object.fromEntries(claves(s).sort(por).map(k => [etiqueta(s, k), k])), accs = s.accounts.filter(a => !a.archived && ['debito', 'credito', 'efectivo', 'ahorro'].includes(a.type)).sort((a, b) => por(a.id, b.id)), cuentas = {};
  for (const a of accs) { let n = a.name, i = 2; while (cuentas[n]) n = `${a.name} ${i++}`; cuentas[n] = a.id; }
  return { version: version(s), categorias: cats, cuentas };
}
// Cambia al agregar, quitar o renombrar; no al cambiar el orden por uso
const version = s => huella(JSON.stringify([claves(s).map(k => k + etiqueta(s, k)).sort(), s.accounts.filter(a => !a.archived && ['debito', 'credito', 'efectivo', 'ahorro'].includes(a.type)).map(a => a.id + a.name).sort()])).slice(0, 8);
export const listaVieja = s => { const u = s.review.filter(r => r.cap?.lista).sort((a, b) => b.at - a.at)[0]; return !!u && u.cap.lista !== version(s); };
