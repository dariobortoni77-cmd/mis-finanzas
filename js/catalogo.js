// Catálogo actualizable: de dónde sale cada dato, qué hay que volver a verificar y cómo cargar condiciones de un archivo.
// Ninguna fuente oficial ofrece recompensas ni tasas de ahorro en un formato que se pueda leer solo: se capturan con su enlace
// y su fecha. Lo único incluido es el comparativo público de Banxico (anualidad y CAT), en data/, con su fecha.
import * as C from './core.js';
import * as O from './optimizador.js';
import * as T from './tarjetas.js';
import * as A from './cuentas.js';
import { wealth } from './rendimientos.js';
const { todayStr, diffDays } = C, norm = t => C.normTxt(t || '').trim(), YMD = /^\d{4}-\d\d-\d\d$/;

export const SOURCES = [
  { name: 'Banco de México · Comparativo de tarjetas', url: 'https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp', what: 'Anualidad y CAT de las tarjetas más usadas. Se actualiza cada seis meses.' },
  { name: 'CONDUSEF · Tarjetas de crédito', url: 'https://tarjetas.condusef.gob.mx/index.php', what: 'Comparador y simulador de tarjetas.' },
  { name: 'CONDUSEF · Buró de Entidades Financieras', url: 'https://www.buro.gob.mx', what: 'Quejas, sanciones y comisiones por institución.' },
  { name: 'CNBV · Capitalización y alertas tempranas', url: 'https://www.cnbv.gob.mx/PRENSA/Paginas/Alertas-Tempranas.aspx', what: 'Categoría de capitalización (1 a 4) de bancos y SOFIPOs.' },
  { name: 'CNBV · Entidades supervisadas', url: 'https://www.cnbv.gob.mx/Paginas/busquedaentidades.aspx', what: 'Confirma que la institución esté autorizada antes de depositar.' },
  { name: 'IPAB', url: 'https://www.gob.mx/ipab', what: 'Qué productos bancarios están protegidos y hasta cuánto.' },
  { name: 'Cetesdirecto', url: 'https://www.cetesdirecto.com', what: 'Tasas y plazos de CETES, BONDDIA y otros valores del gobierno.' },
  { name: 'Banco de México · Tasas, UDI e inflación', url: 'https://www.banxico.org.mx/SieInternet/', what: 'Valor de la UDI, resultado de subastas e inflación.' },
  { name: 'La institución', url: null, what: 'Folleto, carátula del contrato y términos del programa de recompensas: es la única fuente de recompensas, topes, tasas de ahorro y promociones.' }
];

// Todo lo que conviene volver a verificar, lo más viejo primero
export function pending(s, asOf = todayStr()) {
  const out = [], add = (kind, id, name, verified, max, url) => { const age = verified ? diffDays(verified, asOf) : null; if (age == null || age > max) out.push({ kind, id, name, age, url: url || null }); };
  for (const c of T.cards(s)) add('tarjeta', c.id, c.name, c.verified, T.staleDays(s), c.url);
  for (const o of O.options(s)) if (!o.legacy) add(o.own ? 'cuenta' : 'instrumento', o.own ? o.acc : o.id, o.name, o.verified, O.STALE_DAYS, o.url);
  for (const i of A.institutions(s)) add('institucion', i.id, i.name, i.asOf || i.verified, A.INST_STALE, i.url);
  return out.sort((a, b) => (b.age ?? 1e9) - (a.age ?? 1e9) || a.name.localeCompare(b.name));
}

// ---------- Comparativo de Banxico ----------
let cache = null;
export async function banxico(get = fetch) {
  if (cache) return cache;
  const r = await get('./data/tarjetas-banxico.json'); if (!r.ok) throw new Error('No se pudo abrir el comparativo.');
  return (cache = parseBanxico(await r.json()));
}
export const parseBanxico = d => ({ ...d, list: d.tarjetas.map(([g, name, fee, cat]) => ({ name, fee, cat, segment: d.segmentos[g] })) });
export function search(cat, q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  return cat.list.filter(c => { const n = norm(c.name); return w.every(x => n.includes(x)); }).slice(0, 12);
}
// Solo llena lo que publica la fuente; las recompensas quedan vacías a propósito
export const fromBanxico = (c, cat) => ({ name: c.name, kind: 'credito', fee: c.fee, feePer: 'anual', feeIva: false, cat: c.cat, url: cat.url, verified: cat.datosAl, note: `Anualidad y CAT: Banco de México, datos al ${cat.datosAl} (${c.segment}).` });

// ---------- Cargar condiciones de un texto ----------
export const TEMPLATE = JSON.stringify({
  tarjetas: [{ name: 'Nombre de la tarjeta', inst: 'Institución', kind: 'credito', reward: 'cashback | puntos | ninguna', pointValue: null, base: null, rules: [{ cats: ['Restaurantes'], rate: null, capUnits: null, capSpend: null, over: 'base | nada', until: null }], exclude: [], msiEarn: null, capMonth: null, capYear: null, minMonth: null, minRedeem: null, expiry: null, fee: null, feePer: 'anual | mensual', feeIva: null, waive: { type: 'gasto | requisito', amt: null, text: null }, rate: null, cat: null, reqs: null, until: null, url: 'https://pagina-oficial', verified: 'AAAA-MM-DD' }],
  cuentas: [{ name: 'Nombre del instrumento', inst: 'Institución', kind: 'ahorro', rate: null, termDays: 0, limit: null, rateOver: null, min: null, promoEnd: null, rateAfter: null, req: null, tax: 'retencion | exento', guarantee: 'ipab | prosofipo | gobierno | ninguna', url: 'https://pagina-oficial', verified: 'AAAA-MM-DD' }]
}, null, 1);
// Revisa sin guardar. Cada elemento necesita enlace seguro y fecha; nunca reemplaza un dato más reciente.
export function readCatalog(s, text) {
  const out = { ok: [], bad: [], err: null };
  if (String(text || '').length > 300000) return { ...out, err: 'El texto es demasiado grande.' };
  let d; try { d = JSON.parse(text); } catch (e) { return { ...out, err: 'El texto no tiene el formato del catálogo. Usa la plantilla.' }; }
  const lists = [['tarjeta', d?.tarjetas], ['cuenta', d?.cuentas]]; if (!lists.some(([, l]) => Array.isArray(l) && l.length)) return { ...out, err: 'No hay tarjetas ni cuentas en el texto.' };
  const seen = new Set();
  for (const [kind, l] of lists) for (const x of Array.isArray(l) ? l.slice(0, 300) : []) {
    const name = typeof x?.name === 'string' ? x.name.trim() : '', no = why => out.bad.push({ name: name || 'Sin nombre', why });
    if (!name) { no('No tiene nombre.'); continue; }
    if (typeof x.url !== 'string' || !/^https:\/\//i.test(x.url)) { no('Falta el enlace a la fuente oficial (https).'); continue; }
    if (!YMD.test(x.verified || '') || isNaN(Date.parse(x.verified)) || x.verified > todayStr()) { no('Falta una fecha de verificación válida.'); continue; }
    const k = kind + norm(name) + '|' + norm(x.inst); if (seen.has(k)) { no('Está repetida en el texto.'); continue; } seen.add(k);
    const old = kind === 'tarjeta' ? T.cards(s).find(c => norm(c.name) === norm(name) && (!x.inst || !c.inst || norm(c.inst) === norm(x.inst))) : O.options(s).find(o => !o.own && !o.legacy && norm(o.name) === norm(name) && norm(o.inst) === norm(x.inst));
    if (old?.verified && old.verified > x.verified) { no('Ya tienes un dato más reciente.'); continue; }
    // Lo tuyo no se toca: a qué cuenta corresponde, saldo que financias, qué beneficios usas y qué requisitos cumples
    let item, errs;
    if (kind === 'tarjeta') {
      const keep = old ? { acc: old.acc, carry: old.carry, useShare: old.useShare, reqOk: old.reqOk, pointValue: old.pointValue ?? x.pointValue } : { acc: null, carry: null, useShare: null, reqOk: null };
      const given = Object.fromEntries(Object.entries(x).filter(([, v]) => v != null));
      item = T.normalizeCard({ ...(old || {}), ...given, ...keep, src: 'archivo' });
      if (item.waive) item.waive.ok = old?.waive && old.waive.text === item.waive.text ? old.waive.ok : null;
      item.benefits = item.benefits.map(b => ({ ...b, used: old?.benefits.find(q => norm(q.name) === norm(b.name))?.used ?? null }));
      errs = T.validateCard(item);
    } else { item = O.normalize({ ...(old || {}), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v != null)), reqOk: old && old.req === (x.req ?? old.req) ? old.reqOk : null, src: 'archivo' }); errs = O.validateProduct(item); }
    if (errs.length) { no(errs[0]); continue; }
    out.ok.push({ kind, item, id: old?.id || null, name, action: old ? 'Actualiza' : 'Nueva' });
  }
  return out;
}
export function applyCatalog(s, read) {
  const w = wealth(s), before = { cards: w.cards || [], products: w.products || [] }; let n = 0;
  for (const r of read.ok) { const q = r.kind === 'tarjeta' ? T.saveCard(s, r.item, r.id) : O.saveProduct(s, r.item, r.id); if (!q.errs.length) n++; }
  return { n, before };
}
// Deshacer deja una marca más reciente, para que el otro dispositivo también lo deshaga
export function undoCatalog(s, before) {
  const w = wealth(s), t = C.now();
  for (const k of ['cards', 'products']) w[k] = (w[k] || []).map(x => { const o = before[k].find(q => q.id === x.id); if (o === x) return x; const upd = Math.max(t, (x.upd || 0) + 1); return o ? { ...o, upd } : { ...x, del: t, upd }; });
}
