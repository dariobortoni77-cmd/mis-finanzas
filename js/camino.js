// Mi camino: proyecciones de tu patrimonio, metas y qué las adelanta o las atrasa. Solo lee; nada de aquí es una garantía.
// Los supuestos salen de tus datos (lo que ganas, gastas y te pagan hoy) o los escribes tú. La app no inventa rendimientos.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
import * as B from './reparto.js';
import * as T from './tarjetas.js';
import { facts } from './confianza.js';
import { proyecta, mesesA, aporteExtra, tasaNecesaria, enTexto, MAX } from './tiempo.js';
const { r2, todayStr, addDays, monthOf } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0));
export const HORIZONTES = [3, 6, 12, 36, 60, 120, 240];           // meses
export const HITOS = [1e6, 2e6, 5e6, 1e7, 2e7, 5e7];              // primer millón y siguientes
export const ESCENARIOS = { cons: 'Conservador', base: 'Base', fav: 'Favorable' };
export const AVISO = 'Son cuentas con supuestos, no una promesa. Los rendimientos, la inflación y tus ingresos van a cambiar.';
export const conf = s => { const c = R.cfg(s, 'camino') || {}; return { base: c.base === 'patrimonio' ? 'patrimonio' : 'neto', varPct: c.varPct ?? null, varFav: c.varFav ?? null, nac: /^\d{4}-\d\d$/.test(c.nac || '') ? c.nac : null, disfruta: c.disfruta > 0 ? Math.min(100, c.disfruta) : 0, esc: c.esc || {}, metas: c.metas || [] }; };
export const guarda = (s, x) => R.setCfg(s, 'camino', { ...(R.cfg(s, 'camino') || {}), ...x });

// Las ventas y gastos dentro de tu negocio no son tuyos: cuenta solo lo que te pagas y registras como ingreso personal. Los saldos personales no cambian
export const AVISO_NEGOCIO = 'Las ventas y gastos dentro de tu negocio no se cuentan. Si una transferencia del negocio fue tu pago, bórrala y registra dos movimientos del mismo monto: un ingreso "Negocio – sueldo" en tu cuenta y un gasto en la del negocio. Así tus saldos quedan igual y no se cuenta dos veces.';
export function soloPersonal(s) { const n = new Set(s.accounts.filter(a => a.block === 'negocio').map(a => a.id)), va = t => !(['ingreso', 'gasto', 'reembolso'].includes(t.kind) && n.has(t.acc)); return n.size && !s.tx.every(va) ? { ...s, tx: s.tx.filter(va) } : s; }
// Solo hace falta avisarlo si pasas dinero del negocio a tus cuentas: puede ser tu pago o una devolución, y la app no lo sabe
export const avisoNegocio = (s0, s) => (s !== s0 && s0.tx.some(t => !t.del && t.kind === 'transfer' && t.sub !== 'negocio_dev' && C.blockOf(s0, t.acc) === 'negocio' && C.blockOf(s0, t.to) !== 'negocio') ? [AVISO_NEGOCIO] : []);

// ---------- Cuánto sumas al mes ----------
// Mitad más floja, mes típico y mitad más fuerte de TUS meses completos. Lo de una sola vez no cuenta: no se puede proyectar.
// Lo que se junta en años es el promedio, no el mes típico: con meses malos o un gasto anual, el típico promete de más. Se usa el menor de los dos
const mitades = l => { const a = l.slice().sort((x, y) => x - y), n = a.length, h = Math.max(1, Math.floor(n / 2)), m = n >> 1, prom = z => r2(sum(z) / z.length), tipico = r2(n % 2 ? a[m] : (a[m - 1] + a[m]) / 2), promedio = prom(a); return { cons: prom(a.slice(0, h)), base: Math.min(tipico, promedio), fav: prom(a.slice(-h)), tipico, promedio, irregular: tipico - promedio > Math.abs(tipico) * .1 }; };
export function ahorroMensual(s, base = 'neto', asOf = todayStr(), h = B.record(soloPersonal(s), asOf)) {
  if (!h.months) return { n: 0, why: 'No hay un mes completo registrado: escribe cuánto sumas al mes.' };
  const l = h.rows.map(r => (base === 'patrimonio' ? (m => r2(m.invested + m.direct - m.capOut - sum(m.txs.filter(t => C.blockOf(s, t.acc) === 'patrimonio'), t => t.amt)))(C.monthStats(s, r.ym)) : r2(r.income - r.expense)));
  return { n: h.months, ...mitades(l), rows: h.rows.map((r, i) => ({ ym: r.ym, v: l[i] })), poco: h.months < B.MIN_MONTHS, extra: h.extra, why: base === 'patrimonio' ? 'Lo que de verdad llegó a tu capital cada mes.' : 'Tus ingresos que se repiten menos tus gastos, mes por mes.' };
}
// ---------- Cuánto rinde hoy todo tu dinero, junto ----------
// Cada cuenta con su tasa, tope, promoción y retención; lo que no rinde cuenta como 0%. Año 1 y años siguientes por separado, porque las promociones se acaban
export function rendimientoHoy(s, base = 'neto', varPct = null, asOf = todayStr(), lay = K.layers(s, asOf)) {
  const v = C.accountValues(s, asOf), m = O.marketOf(s), rows = [], notas = new Set(), falta = []; let neto = true;
  for (const a of s.accounts) {
    if (a.archived || a.type === 'credito' || !(base === 'patrimonio' ? ['patrimonio'] : ['cotidiano', 'ahorro', 'patrimonio']).includes(a.block)) continue;
    const efectivo = pos(v[a.id].cash), q = { id: a.id, name: a.name, amt: efectivo, y1: 0, y2: 0, tipo: 'quieto' };
    if (a.type === 'ahorro' && efectivo > 0) {
      const o = O.fromAccount(s, a), e = O.earn(o, efectivo, 365, m, asOf), f = O.earn(o, efectivo, 365, m, addDays(asOf, 365));
      if (e.gross == null) falta.push(`La tasa de ${a.name}: se cuenta 0%.`);
      else { q.tipo = 'tasa'; q.y1 = e.net ?? e.gross; q.y2 = f.net ?? f.gross; if (e.net == null) { neto = false; falta.push(`Los impuestos de ${a.name}: va antes de ISR.`); } if (O.isStale(o, asOf)) falta.push(`Confirmar que la tasa de ${a.name} siga vigente.`); [...e.notes, ...f.notes].forEach(n => notas.add(`${a.name}: ${n}`)); if (a.promoEnd && a.rateAfter == null) falta.push(`Cuánto paga ${a.name} después del ${a.promoEnd}: desde ese día se cuenta 0%.`); }
    }
    if (q.amt) rows.push(q);
    const inv = sum(lay.rows.filter(r => r.acc === a.id && r.ticker && !r.usdCash), r => r.amt), usd = sum(lay.rows.filter(r => r.acc === a.id && r.usdCash), r => r.amt), otro = r2(pos(v[a.id].value) - efectivo - inv - usd);
    if (inv > 0) rows.push({ id: a.id, name: `Inversiones en ${a.name}`, amt: inv, y1: r2(inv * (varPct || 0) / 100), y2: r2(inv * (varPct || 0) / 100), tipo: 'variable' });
    if (r2(usd + pos(otro)) > 0.01) rows.push({ id: a.id, name: `Otros en ${a.name}`, amt: r2(usd + pos(otro)), y1: 0, y2: 0, tipo: 'quieto' });
  }
  // Año por año hasta que se acaba la última promoción o plazo; de ahí en adelante, la tasa que queda. Una promoción de 18 meses no se proyecta a 20 años
  const fines = s.accounts.filter(a => rows.some(r => r.id === a.id && r.tipo === 'tasa') && a.promoEnd > asOf).map(a => C.diffDays(asOf, a.promoEnd)), años = Math.min(10, Math.max(1, Math.ceil(Math.max(0, ...fines) / 365))) + 1;
  for (const q of rows) { q.y = [q.y1]; const a = q.tipo === 'tasa' && s.accounts.find(x => x.id === q.id); for (let i = 1; i < años; i++) { const g = a && O.earn(O.fromAccount(s, a), q.amt, 365, m, addDays(asOf, 365 * i)); q.y.push(g ? g.net ?? g.gross : q.y1); } q.y2 = q.y.at(-1); }
  const total = sum(rows, r => r.amt), variable = sum(rows.filter(r => r.tipo === 'variable'), r => r.amt), pct = k => (total > 0 ? sum(rows, r => r[k]) / total * 100 : 0);
  if (variable > 0 && varPct == null) falta.push('Cuánto supones que rendirán tus inversiones: mientras tanto se cuentan en 0%.');
  return { total, variable, y1: sum(rows, r => r.y1), y2: sum(rows, r => r.y2), tasa1: pct('y1'), tasa2: pct('y2'), tasas: Array.from({ length: años }, (_, i) => (total > 0 ? sum(rows, r => r.y[i]) / total * 100 : 0)), neto, rows, falta, notas: [...notas] };
}

// ---------- Deuda que cobra intereses ----------
// Solo la que tú registraste como saldo que financias, con su tasa e IVA. Sin tasa no se proyecta: se avisa. Nunca más de lo que hoy debe esa tarjeta.
// ya: intereses que ya están entre tus gastos típicos; se devuelven al ahorro para no descontarlos dos veces
export const esInteres = (s, t) => t.kind === 'gasto' && (t.tag === 'interes' || C.blockOf(s, t.acc) != null && s.accounts.find(a => a.id === t.acc)?.type === 'credito' && /\binteres/.test(C.normTxt(t.desc || '')));
export function deudaCara(s, asOf = todayStr(), rows = B.record(s, asOf).rows) {
  const bal = C.balances(s, asOf), iva = T.ivaOf(s), l = [], falta = [], mine = T.cards(s).filter(c => c.acc && s.accounts.some(a => a.id === c.acc && !a.archived));
  for (const c of mine) { const debe = pos(-(bal[c.acc] || 0)), amt = r2(Math.min(debe, c.carry || 0)); if (!(amt > 0)) continue; if (c.rate == null) falta.push(`La tasa de interés de ${c.name}: sus intereses no se descuentan y la proyección sale mejor de lo que será.`); else l.push({ id: c.acc, name: c.name, amt, tasa: r2(c.rate * (1 + iva / 100)) }); }
  const pago = R.cfg(s, 'payFull'), debe = s.accounts.some(a => a.type === 'credito' && !a.archived && bal[a.id] < 0);
  if (pago === false && !l.length && !falta.length && debe) falta.push('Cuánto financias de tus tarjetas y a qué tasa: esos intereses no se descuentan.'); else if (pago == null && !l.length && !falta.length && debe) falta.push('Si pagas intereses de tarjeta: aquí no se descuentan.');
  const ids = new Set(l.map(d => d.id)), n = rows.length, ya = l.length && n ? r2(sum(C.liveTx(s).filter(t => ids.has(t.acc) && esInteres(s, t) && rows.some(r => r.ym === monthOf(t.date))), t => t.amt) / n) : 0;
  return { list: l, total: sum(l, d => d.amt), anual: r2(sum(l, d => d.amt * d.tasa / 100)), ya, falta };
}

// ---------- Supuestos completos ----------
export function supuestos(s, { asOf = todayStr(), base = conf(s).base } = {}) {
  const c = conf(s), lay = K.layers(s, asOf), infl = R.inflation(s), ah = ahorroMensual(s, base, asOf), falta = [], esc = {}, ini = base === 'patrimonio' ? lay.patrimonio : lay.neto, cara = base === 'patrimonio' ? { list: [], total: 0, anual: 0, ya: 0, falta: [] } : deudaCara(s, asOf);
  const rinde = { cons: rendimientoHoy(s, base, Math.min(0, c.varPct ?? 0), asOf, lay), base: rendimientoHoy(s, base, c.varPct, asOf, lay), fav: rendimientoHoy(s, base, Math.max(c.varFav ?? -Infinity, c.varPct ?? 0), asOf, lay) };
  // Si cambias solo el escenario base, los otros dos se mueven con él y conservan su distancia: nunca queda el favorable debajo del base
  const ub = c.esc.base || {}, dA = ub.aporte == null ? 0 : ub.aporte - (ah.base ?? 0), dT = [1, 2].map(i => (ub.tasa == null ? 0 : ub.tasa - rinde.base['tasa' + i]));
  for (const k of Object.keys(ESCENARIOS)) {
    const u = c.esc[k] || {}, q = rinde[k], tuyo = [];
    for (const [f, n] of [['aporte', 'aportación'], ['tasa', 'rendimiento'], ['infl', 'inflación']]) if (u[f] != null) tuyo.push(n);
    esc[k] = { tasas: q.tasas.map((t, i) => u.tasa ?? (ub.tasa == null ? t : t + ub.tasa - rinde.base.tasas[i])), name: ESCENARIOS[k], monthly: u.aporte ?? r2((ah[k] ?? 0) + dA + (ub.aporte == null ? cara.ya : 0)), tasa1: u.tasa ?? q.tasa1 + dT[0], tasa2: u.tasa ?? q.tasa2 + dT[1], infl: u.infl ?? ub.infl ?? infl, tuyo };
  }
  if (!ah.n && Object.values(c.esc).every(u => u?.aporte == null)) falta.push(ah.why); else if (ah.poco) falta.push(`Solo hay ${ah.n} ${ah.n === 1 ? 'mes completo' : 'meses completos'}: tu ahorro mensual todavía no es confiable.`);
  if (ah.irregular && c.esc.base?.aporte == null) falta.push(`Tus meses cambian mucho: en uno típico te quedan ${T.pesos(ah.tipico)}, pero el promedio es ${T.pesos(ah.promedio)}. Se usa el promedio.`);
  const viejos = facts(s, { asOf }).filter(x => ['inflacion', 'precio', 'saldo'].includes(x.area) && ['desactualizado', 'contradictorio'].includes(x.state) && (x.area === 'inflacion' || x.weight > 0) && !(x.area === 'saldo' && C.blockOf(s, x.id.slice(6)) === 'negocio')); if (viejos.length) falta.push(`Datos por actualizar: ${viejos.slice(0, 3).map(x => x.what).join(', ')}${viejos.length > 3 ? ` y ${viejos.length - 3} más` : ''}.`);
  falta.push(...avisoNegocio(s, soloPersonal(s)));
  if (infl == null) falta.push('La inflación anual: sin ella no se puede decir cuánto compraría ese dinero.');
  falta.push(...rinde.base.falta); if (lay.estimated) falta.push('El precio de alguna inversión: se usó su costo.');
  falta.push(...cara.falta); if (rinde.base.variable > 0 && c.varPct > 0) falta.push('El impuesto al vender tus inversiones: depende de tu caso y no se descuenta.');
  // Lo que más limita manda: sin saber cuánto sumas, lo demás es solo una ilustración
  const nivel = !(ini > 0) && !ah.n ? 'sin_datos' : !ah.n || infl == null ? 'parcial' : falta.length ? 'provisional' : 'completo';
  return { asOf, base, ini, ah, rinde, esc, infl: esc.base.infl, falta: [...new Set(falta)], nivel, disfruta: c.disfruta, conf: c, lay, deuda: cara, antesIsr: !rinde.base.neto };
}
// Entrada del proyector para un escenario. cambio: { monthly, once, rate, desde, enjoyPct, monthlyFn } se SUMA a lo que ya hay
export function entrada(z, k = 'base', cambio = {}) {
  const e = z.esc[k], d = cambio.desde || 1, dr = cambio.rate || 0;
  return { start: r2(z.ini + (z.deuda?.total || 0)), deudas: z.deuda?.list || [], rate: m => e.tasas[Math.min(e.tasas.length - 1, Math.floor((m - 1) / 12))] + (m >= d ? dr : 0), monthly: m => e.monthly + (m >= d ? cambio.monthly || 0 : 0) + (cambio.monthlyFn ? cambio.monthlyFn(m) : 0), infl: cambio.infl ?? e.infl, once: cambio.once || [], enjoyPct: cambio.enjoyPct ?? z.disfruta };
}

// ---------- Edad ----------
export function mesesAEdad(s, edad, asOf = todayStr()) {
  const { nac } = conf(s), n = d => +d.slice(0, 4) * 12 + +d.slice(5, 7); if (nac) return { m: n(nac) + Math.round(edad * 12) - n(asOf), exacto: true };
  return s.settings.age > 0 ? { m: Math.round((edad - s.settings.age) * 12), exacto: false } : null;
}
export const fechaEn = (asOf, m) => { const t = +asOf.slice(0, 4) * 12 + +asOf.slice(5, 7) - 1 + m; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };

// ---------- Metas ----------
// { id, name, amt, real, edad | fecha: 'AAAA-MM' }  real: el monto está en pesos de hoy
export function guardaMeta(s, x, id = null) {
  const errs = []; if (!(x.amt > 0)) errs.push('Escribe un monto mayor a cero.'); if (x.fecha && !/^\d{4}-(0[1-9]|1[0-2])$/.test(x.fecha)) errs.push('La fecha no es válida.'); if (x.edad != null && !(x.edad > 0 && x.edad < 120)) errs.push('La edad no es válida.');
  if (errs.length) return { errs }; const l = conf(s).metas, q = { id: id || C.uid(), name: (x.name || '').trim() || 'Meta de patrimonio', amt: r2(x.amt), real: !!x.real, ...(x.edad != null ? { edad: x.edad } : x.fecha ? { fecha: x.fecha } : {}) };
  guarda(s, { metas: l.some(m => m.id === id) ? l.map(m => (m.id === id ? q : m)) : [...l, q] }); return { errs, meta: q };
}
export const quitaMeta = (s, id) => guarda(s, { metas: conf(s).metas.filter(m => m.id !== id) });
export function metas(s, z = supuestos(s)) {
  const l = [], tg = R.cfg(s, 'target'), p = B.prefs(s);
  if (tg > 0 && z.base === 'patrimonio') { const n = d => +d.slice(0, 4) * 12 + +d.slice(5, 7); l.push({ id: 'target', name: 'Tu meta de capital', amt: tg, real: false, m: p.years ? n(p.yearsFrom || z.asOf) + Math.round(p.years * 12) - n(z.asOf) : null }); }
  for (const h of HITOS.filter(h => h > z.ini).slice(0, 4)) l.push({ id: 'hito:' + h, name: h === 1e6 ? 'Tu primer millón' : `${h / 1e6} millones`, amt: h, real: false, m: null, hito: true });
  for (const q of z.conf.metas) { const e = q.edad != null ? mesesAEdad(s, q.edad, z.asOf) : null, f = q.fecha ? +q.fecha.slice(0, 4) * 12 + +q.fecha.slice(5, 7) - (+z.asOf.slice(0, 4) * 12 + +z.asOf.slice(5, 7)) : null; l.push({ ...q, m: e ? e.m : f, ...(q.edad != null && !e ? { falta: 'Escribe tu mes y año de nacimiento.' } : {}), aprox: !!e && !e.exacto }); }
  return l.map(q => evalua(z, q));
}
function evalua(z, q) {
  if (q.real && z.infl == null) return { ...q, why: 'Falta la inflación para una meta en pesos de hoy.', llega: {} };
  const llega = Object.fromEntries(Object.keys(ESCENARIOS).map(k => { const m = mesesA(q.amt, entrada(z, k), { enReal: q.real }); return [k, { m, texto: enTexto(m), fecha: m == null ? null : fechaEn(z.asOf, m) }]; })), o = { ...q, llega };
  if (q.m > 0) { const p = entrada(z), x = aporteExtra(q.amt, q.m, p, { enReal: q.real }), fin = proyecta({ ...p, months: q.m }).at(-1); Object.assign(o, { extra: x, aporte: x == null ? null : r2(z.esc.base.monthly + x), tendrias: q.real ? fin.real : fin.v, tasa: x > 0 ? tasaNecesaria(q.amt, q.m, p, { enReal: q.real }) : null, vencida: false, ruta: x == null ? [] : ruta(z, q, x) }); }
  else if (q.m != null) o.vencida = true;
  return o;
}
// Metas anuales: cuánto tendrías que llevar al cerrar cada año para llegar a tiempo
const ruta = (z, q, extra) => { const p = entrada(z, 'base', { monthly: extra }), l = proyecta({ ...p, months: q.m }), mes = +z.asOf.slice(5, 7), out = []; for (let m = 12 - mes, y = +z.asOf.slice(0, 4); m <= q.m; m += 12, y++) if (m > 0) out.push({ year: y, v: l[m].v, real: l[m].real }); return out; };

// ---------- Qué adelanta o atrasa ----------
// Meses que se mueve una meta con un cambio. dif < 0 = llegas antes. null = en alguno de los dos no se llega
export function efecto(z, cambio, meta, k = 'base') {
  const enReal = !!meta.real, a = mesesA(meta.amt, entrada(z, k), { enReal }), b = mesesA(meta.amt, entrada(z, k, cambio), { enReal });
  return { antes: a, despues: b, dif: a == null || b == null ? null : b - a, nunca: b == null && a != null, posible: a == null && b != null };
}
export function palancas(s, z, meta) {
  const ap = z.esc.base.monthly, paso = Math.max(100, Math.round(Math.abs(ap) / 1000) * 100) || 500, st = G.stress(s, 'fuerte'), l = [];
  const add = (id, name, c, nota = null) => l.push({ id, name, ...efecto(z, c, meta), nota });
  add('mas', `Sumar $${paso.toLocaleString('es-MX')} más al mes`, { monthly: paso }); add('menos', `Sumar $${paso.toLocaleString('es-MX')} menos al mes`, { monthly: -paso });
  add('tasaMas', 'Un punto más de rendimiento al año', { rate: 1 }, 'Más rendimiento casi siempre exige más riesgo.'); add('tasaMenos', 'Un punto menos de rendimiento al año', { rate: -1 });
  if (z.infl != null && meta.real) { add('inflMas', 'Un punto más de inflación', { infl: z.esc.base.infl + 1 }); }
  add('gozo', 'Disfrutar todos tus rendimientos', { enjoyPct: 100 }); add('nogozo', 'Reinvertir todos tus rendimientos', { enjoyPct: 0 });
  if (st.lost > 0) add('caida', 'Una baja fuerte de tus inversiones hoy', { once: [{ m: 0, amt: -Math.min(st.lost, pos(z.ini)) }] }, `${st.why}. Sin recuperación.`);
  return l;
}
// Reinvertir o disfrutar, con lo que cuesta y lo que da
export function gozoOReinversion(z, months = 240, pcts = [0, 25, 50, 100]) {
  const cero = proyecta({ ...entrada(z, 'base', { enjoyPct: 0 }), months }).at(-1);
  return pcts.map(p => { const x = proyecta({ ...entrada(z, 'base', { enjoyPct: p }), months }).at(-1); return { pct: p, v: x.v, real: x.real, disfrutado: x.disfrutado, cuesta: r2(cero.v - x.v), costoNeto: r2(cero.v - x.v - x.disfrutado) }; });
}

// ---------- Todo junto ----------
export function camino(s, { asOf = todayStr(), base, edades = [] } = {}) {
  const z = supuestos(s, { asOf, base }), cortes = [...HORIZONTES.map(m => ({ m, name: enTexto(m) })), ...edades.map(e => ({ e, q: mesesAEdad(s, e, asOf) })).filter(x => x.q?.m > 0 && x.q.m <= MAX).map(x => ({ m: x.q.m, name: `A los ${x.e} años`, edad: x.e, aprox: !x.q.exacto }))].sort((a, b) => a.m - b.m);
  const fin = Math.max(...cortes.map(c => c.m)), esc = Object.fromEntries(Object.keys(ESCENARIOS).map(k => { const l = proyecta({ ...entrada(z, k), months: fin }); return [k, { ...z.esc[k], at: cortes.map(c => ({ ...c, ...l[c.m] })) }]; }));
  return { ...z, esc, cortes, metas: metas(s, z), aviso: AVISO };
}
