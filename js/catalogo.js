// Catálogo actualizable: de dónde sale cada dato, qué hay que volver a verificar y cómo cargar condiciones de un archivo.
// Las recompensas y las tasas de ahorro se capturan con su enlace y su fecha. Banxico tiene una API de tarjetas que se pide por
// solicitud y firma; la app no la usa. Lo único incluido es el comparativo público de Banxico (anualidad y CAT), en data/, con su fecha.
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
  for (const c of T.cards(s)) { const l = T.staleParts(s, c, asOf); if (l.length) { const p = l.find(p => p.age == null) || l.sort((a, b) => b.age - a.age)[0]; out.push({ kind: 'tarjeta', id: c.id, name: c.name, age: p.age, url: (p.at && p.at === c.feeAt ? c.feeUrl : c.url) || null }); } }
  for (const o of O.options(s)) if (!o.legacy) add(o.own ? 'cuenta' : 'instrumento', o.own ? o.acc : o.id, o.name, o.verified, O.STALE_DAYS, o.url);
  for (const i of A.institutions(s)) add('institucion', i.id, i.name, i.asOf || i.verified, A.INST_STALE, i.url);
  return out.sort((a, b) => (b.age ?? 1e9) - (a.age ?? 1e9) || a.name.localeCompare(b.name));
}

// Un dato publicado hace más de lo permitido no se renueva por ser "el último": se puede consultar, pero es histórico
export function age(cat, s, asOf = todayStr()) { const days = diffDays(cat.datosAl, asOf); return { days, date: cat.datosAl, historic: days > T.staleDays(s) }; }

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
// Solo llena lo que publica la fuente, con la fecha de la fuente. Las recompensas quedan vacías y con su propia fecha
export const fromBanxico = (c, cat) => ({ name: c.name, kind: 'credito', fee: c.fee, feePer: 'anual', feeIva: false, cat: c.cat, feeAt: cat.datosAl, feeUrl: cat.url, note: `Anualidad y CAT: Banco de México, datos al ${cat.datosAl} (${c.segment}).` });

// ---------- Cargar condiciones de un texto ----------
export const TEMPLATE = JSON.stringify({
  tarjetas: [{ name: 'Nombre de la tarjeta', inst: 'Institución', kind: 'credito', reward: 'cashback | puntos | ninguna', pointValue: null, base: null, rules: [{ cats: ['Restaurantes'], rate: null, capUnits: null, capSpend: null, over: 'base | nada', until: null }], exclude: [], msiEarn: null, capMonth: null, capYear: null, minMonth: null, minRedeem: null, expiry: null, fee: null, feePer: 'anual | mensual', feeIva: null, waive: { type: 'gasto | requisito', amt: null, text: null }, rate: null, cat: null, reqs: null, until: null, url: 'https://pagina-oficial', verified: 'AAAA-MM-DD' }],
  cuentas: [{ name: 'Nombre del instrumento', inst: 'Institución', kind: 'ahorro', rate: null, termDays: 0, limit: null, rateOver: null, min: null, promoEnd: null, rateAfter: null, req: null, tax: 'retencion | exento', guarantee: 'ipab | prosofipo | gobierno | ninguna', url: 'https://pagina-oficial', verified: 'AAAA-MM-DD' }]
}, null, 1);
// Revisa sin guardar. Cada elemento necesita enlace seguro y fecha; nunca reemplaza un dato más reciente.
// Un dato con formato distinto se rechaza: si "1,500" se ignorara, una tarjeta con tope parecería no tenerlo
const N = 'number', B = 'boolean', T0 = 'string', D = 'fecha', one = o => Object.keys(o);
const RULE = { cats: 'categorias', rate: N, capUnits: N, capSpend: N, over: one(T.OVERS), until: D };
const CARD = { name: T0, inst: T0, kind: one(T.KINDS), reward: one(T.REWARDS), pointValue: N, base: N, rules: [RULE], exclude: 'categorias', msiEarn: B, capMonth: N, capYear: N, minMonth: N, minRedeem: N, expiry: N, fee: N, feePer: ['anual', 'mensual'], feeIva: B, waive: { type: ['gasto', 'requisito'], amt: N, text: T0 }, firstFree: B, otherFees: N, rate: N, cat: N, benefits: [{ name: T0, value: N }], welcome: N, welcomeReq: T0, reqs: T0, until: D, note: T0, url: T0, verified: D };
const ACCOUNT = { name: T0, inst: T0, kind: one(O.KINDS), rate: N, rateMax: N, freq: one(O.FREQS), termDays: N, limit: N, rateOver: N, min: N, promoEnd: D, rateAfter: N, req: T0, rateNoReq: N, penalty: T0, tax: one(O.TAXES), guarantee: one(O.GUARANTEES), variable: B, base: N, url: T0, verified: D };
const MINE = ['acc', 'carry', 'useShare', 'reqOk', 'used', 'ok', 'src', 'id']; // si vienen, se ignoran: eso lo decides tú
const LABEL = { inst: 'Institución', kind: 'Tipo', reward: 'Recompensas', pointValue: 'Valor del punto', base: 'Recompensa normal', rules: 'Categorías bonificadas', exclude: 'Excluidas', msiEarn: 'Recompensas a meses', capMonth: 'Tope al mes', capYear: 'Tope al año', minMonth: 'Compra mínima al mes', minRedeem: 'Mínimo para canjear', expiry: 'Vencen en meses', fee: 'Anualidad o comisión', feePer: 'Se cobra', feeIva: 'Incluye IVA', waive: 'Cómo evitarla', firstFree: 'Primer año gratis', otherFees: 'Otras comisiones', rate: 'Tasa anual (%)', cat: 'CAT (%)', benefits: 'Beneficios', welcome: 'Bono de bienvenida', welcomeReq: 'Condición del bono', reqs: 'Requisitos', until: 'Vigente hasta', rateMax: 'Tasa máxima (%)', freq: 'Pago', termDays: 'Plazo en días', limit: 'Tope de saldo', rateOver: 'Tasa arriba del tope (%)', min: 'Mínimo', promoEnd: 'Promoción hasta', rateAfter: 'Tasa después (%)', req: 'Requisito', rateNoReq: 'Tasa sin requisito (%)', penalty: 'Penalización', tax: 'Impuestos', guarantee: 'Protección', variable: 'Rendimiento variable' };
const isObj = v => v && typeof v === 'object' && !Array.isArray(v), isDate = v => typeof v === 'string' && YMD.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
// Devuelve qué está mal, o null. Las categorías se ajustan a como se llaman en la app.
function wrong(x, shape, cats, path = '') {
  if (!isObj(x)) return `${path || 'El elemento'} no tiene el formato de la plantilla.`;
  for (const [k, v] of Object.entries(x)) {
    if (v == null || MINE.includes(k)) continue;
    const t = Object.hasOwn(shape, k) ? shape[k] : null, at = path + k;
    if (!t) return `No se reconoce el dato "${at}".`;
    if (t === N && !(typeof v === N && isFinite(v) && v >= 0 && v <= 1e9)) return `"${at}" debe ser un número, sin comas ni signos.`;
    if (t === B && typeof v !== B) return `"${at}" debe ser true o false.`;
    if (t === T0 && (typeof v !== T0 || v.length > 2000)) return `"${at}" debe ser un texto.`;
    if (t === D && !isDate(v)) return `"${at}" debe ser una fecha AAAA-MM-DD.`;
    if (t === 'categorias') {
      if (!Array.isArray(v)) return `"${at}" debe ser una lista de categorías.`;
      for (let i = 0; i < v.length; i++) { const c = cats.find(q => norm(q) === norm(typeof v[i] === T0 ? v[i] : '')); if (!c) return `La categoría "${String(v[i]).slice(0, 40)}" no existe en la app.`; v[i] = c; }
    } else if (Array.isArray(t) && isObj(t[0])) { if (!Array.isArray(v)) return `"${at}" debe ser una lista.`; for (const q of v) { const e = wrong(q, t[0], cats, at + '.'); if (e) return e; } }
    else if (Array.isArray(t)) { if (!t.includes(v)) return `"${at}" debe ser: ${t.join(', ')}.`; }
    else if (isObj(t)) { const e = wrong(v, t, cats, at + '.'); if (e) return e; }
  }
  if (shape === ACCOUNT && x.termDays != null && !Number.isInteger(x.termDays)) return '"termDays" debe ser un número entero de días.';
  if (shape === ACCOUNT && x.base != null && ![360, 365].includes(x.base)) return '"base" son los días del año con que calcula la institución: 360 o 365.';
  if (path.endsWith('benefits.') && !(x.name || '').trim()) return 'Hay un beneficio sin nombre.';
  if (shape === ACCOUNT && x.limit === 0) return '"limit" no puede ser 0. Si no hay tope, déjalo en null.';
  return null;
}
export const LABELS = LABEL;
export const show = (k, v) => {
  if (v == null || (Array.isArray(v) && !v.length)) return 'sin dato';
  if (v === true || v === false) return v ? 'sí' : 'no';
  if (k === 'rules') return v.map(r => `${r.cats.join(', ')}: ${r.rate}${r.capUnits != null ? `, tope ${r.capUnits} al mes` : ''}${r.capSpend != null ? `, hasta $${r.capSpend} de gasto` : ''}${r.over === 'nada' ? ', arriba del tope nada' : ''}${r.until ? `, hasta ${r.until}` : ''}`).join('; ');
  if (k === 'benefits') return v.map(b => `${b.name}${b.value != null ? ` $${b.value}` : ''}`).join(', ');
  if (k === 'waive') return v.type === 'gasto' ? `gasto de $${v.amt}` : v.text || 'cumpliendo una condición';
  if (['fee', 'otherFees', 'welcome', 'limit', 'min', 'minMonth', 'pointValue'].includes(k)) return '$' + v;
  return Array.isArray(v) ? v.join(', ') : String((k === 'guarantee' ? O.GUARANTEES[v]?.label : k === 'reward' ? T.REWARDS[v] : k === 'tax' ? O.TAXES[v] : k === 'freq' ? O.FREQS[v] : k === 'kind' ? T.KINDS[v] || O.KINDS[v] : null) || v);
};
const changesOf = (old, item, kind) => Object.keys(LABEL).filter(k => k in item && !(k === 'base' && kind === 'cuenta') && (old ? JSON.stringify(show(k, old[k])) !== JSON.stringify(show(k, item[k])) : item[k] != null && item[k] !== false && !(Array.isArray(item[k]) && !item[k].length))).map(k => (old ? `${LABEL[k]}: ${show(k, old[k])} → ${show(k, item[k])}` : `${LABEL[k]}: ${show(k, item[k])}`));
const COSTS = ['fee', 'feePer', 'feeIva', 'waive', 'firstFree', 'otherFees', 'rate', 'cat'], PERKS = Object.keys(CARD).filter(k => !COSTS.includes(k) && !['name', 'inst', 'kind', 'url', 'verified', 'note'].includes(k));
export function readCatalog(s, text, cats = [...C.EXPENSE_CATS.map(c => c[0]), ...(s.customCats || [])]) {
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
    const bad = wrong(x, kind === 'tarjeta' ? CARD : ACCOUNT, cats); if (bad) { no(bad); continue; }
    const k = kind + norm(name) + '|' + norm(x.inst); if (seen.has(k)) { no('Está repetida en el texto.'); continue; } seen.add(k);
    const old = kind === 'tarjeta' ? T.cards(s).find(c => norm(c.name) === norm(name) && (!x.inst || !c.inst || norm(c.inst) === norm(x.inst))) : O.options(s).find(o => !o.own && !o.legacy && norm(o.name) === norm(name) && norm(o.inst) === norm(x.inst));
    // Cada grupo conserva su fecha. Un texto más viejo que un grupo no lo toca, y uno incompleto no lo vuelve reciente:
    // solo renueva la fecha si trae el dato principal y todas las condiciones de ese grupo que ya tenías
    const src = kind === 'tarjeta' ? { ...x } : x, skipped = [], lacks = [], drop = l => { for (const k of l) delete src[k]; }, has = l => l.some(k => src[k] != null), set = v => v != null && v !== false && !(Array.isArray(v) && !v.length);
    const renews = (main, l) => { if (!main) return false; const m = old ? l.filter(k => set(old[k]) && src[k] == null) : []; lacks.push(...m); return !m.length; };
    let costs = false, rest = false; const feeDate = old && !old.feeUndated ? old.feeAt || old.verified : null;
    if (kind === 'tarjeta') {
      if (old && has(COSTS) && feeDate > x.verified) { drop(COSTS); skipped.push('la anualidad y los costos'); }
      if (old && has(PERKS) && old.verified > x.verified) { drop(PERKS); skipped.push('las recompensas y condiciones'); }
      if (skipped.length && !has(COSTS) && !has(PERKS)) { no('Ya tienes un dato más reciente.'); continue; }
      costs = renews(src.fee != null, ['waive', 'otherFees']); rest = renews(src.reward === 'ninguna' || (src.base != null && !!(src.reward || old?.reward)), src.reward === 'ninguna' ? [] : ['rules', 'exclude', 'msiEarn', 'capMonth', 'capYear', 'minMonth', 'minRedeem', 'expiry', 'until']);
    } else { if (old?.verified > x.verified) { no('Ya tienes un dato más reciente.'); continue; } rest = renews(x.rate != null, ['limit', 'rateOver', 'min', 'promoEnd', 'rateAfter', 'req', 'rateNoReq']); }
    // Lo tuyo no se toca: a qué cuenta corresponde, saldo que financias, qué beneficios usas y qué requisitos cumples
    let item, errs;
    if (kind === 'tarjeta') {
      const keep = old ? { acc: old.acc, carry: old.carry, useShare: old.useShare, reqOk: old.reqOk, pointValue: old.pointValue ?? x.pointValue } : { acc: null, carry: null, useShare: null, reqOk: null };
      const given = Object.fromEntries(Object.entries(src).filter(([, v]) => v != null));
      item = T.normalizeCard({ ...(old || {}), ...given, ...keep, src: 'archivo' });
      if (item.waive) item.waive.ok = old?.waive && old.waive.text === item.waive.text ? old.waive.ok : null;
      // Cuánto vale para ti un beneficio lo decides tú: si ya lo habías puesto, se queda tu valor
      item.benefits = item.benefits.map(b => { const q = old?.benefits.find(q => norm(q.name) === norm(b.name)); return { ...b, value: q?.value ?? b.value, used: q?.used ?? null }; });
      if (old) item.benefits.push(...old.benefits.filter(q => !item.benefits.some(b => norm(b.name) === norm(q.name)))); // los que tú anotaste y el texto no menciona se quedan
      item.verified = rest ? x.verified : old?.verified ?? null; if (!rest) item.url = old?.url ?? null;
      // La fecha de los costos solo se guarda aparte cuando difiere de la general; si no se conoce, se dice
      const at = costs ? x.verified : feeDate, url = costs ? x.url : old?.feeUrl || old?.url || null, cost = item.fee != null;
      item.feeUndated = cost && !at && !!item.verified; item.feeAt = cost && at && at !== item.verified ? at : null; item.feeUrl = item.feeAt ? url : null;
      errs = T.validateCard(item);
    } else { item = O.normalize({ ...(old || {}), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v != null)), reqOk: old && old.req === (x.req ?? old.req) ? old.reqOk : null, src: 'archivo' }); if (!rest) { item.verified = old?.verified ?? null; item.url = old?.url ?? x.url; } errs = O.validateProduct(item); }
    if (errs.length) { no(errs[0]); continue; }
    out.ok.push({ kind, item, id: old?.id || null, name, action: old ? 'Actualiza' : 'Nueva', changes: changesOf(old, item, kind), only: [skipped.length ? `No se usó ${skipped.join(' ni ')}: ya tienes algo más reciente.` : '', (kind === 'tarjeta' ? costs && rest : rest) ? '' : costs ? 'Renueva solo la fecha de la anualidad y los costos.' : rest ? 'Renueva solo la fecha de las recompensas y condiciones.' : 'No renueva ninguna fecha: el texto trae datos sueltos.', lacks.length ? `No menciona lo que ya tenías en: ${lacks.map(k => LABEL[k] || k).join(', ')}.` : ''].filter(Boolean).join(' ') || null, date: x.verified, src: x.url });
  }
  return out;
}
export function applyCatalog(s, read) {
  const w = wealth(s), before = [];
  for (const r of read.ok) { const k = r.kind === 'tarjeta' ? 'cards' : 'products', old = (w[k] || []).find(x => x.id === r.id) || null, q = k === 'cards' ? T.saveCard(s, r.item, r.id) : O.saveProduct(s, r.item, r.id), n = q.card || q.product; if (n) before.push({ k, id: n.id, upd: n.upd, old }); }
  return { n: before.length, before };
}
// Deshace solo lo que escribió esta carga, y solo si nadie lo cambió después (por ejemplo, el otro dispositivo).
// Deja una marca más reciente para que el otro dispositivo también lo deshaga.
export function undoCatalog(s, before) {
  const w = wealth(s), t = C.now();
  for (const b of before) w[b.k] = (w[b.k] || []).map(x => { if (x.id !== b.id || x.upd !== b.upd) return x; const upd = Math.max(t, (x.upd || 0) + 1); return b.old ? { ...b.old, upd } : { ...x, del: t, upd }; });
}
