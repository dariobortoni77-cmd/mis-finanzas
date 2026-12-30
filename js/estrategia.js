// Tu política de inversión: qué mezcla quieres, para qué y cuándo conviene revisar. Los límites siguen en riesgo.js; aquí nada los cambia.
// La app no propone porcentajes: los escribes tú. Solo calcula cómo acercarte con dinero NUEVO, sin vender, y avisa qué revisar.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
import * as D from './decisiones.js';
import { liquidez } from './liquidez.js';
import { situation } from './reparto.js';
const { r2, todayStr, diffDays } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

export const CLASES = {
  liquidez: { name: 'Efectivo y cuentas con rendimiento', riesgo: false, usd: false }, plazo: { name: 'CETES, pagarés y plazos', riesgo: false, usd: false }, dolares: { name: 'Efectivo en dólares', riesgo: true, usd: true },
  mx: { name: 'Acciones y ETFs de México', riesgo: true, usd: false }, eu: { name: 'Acciones y ETFs de Estados Unidos', riesgo: true, usd: true }, intl: { name: 'Acciones y ETFs de otros países', riesgo: true, usd: true }, fibra: { name: 'FIBRAs', riesgo: true, usd: false }
};
// Cómo se llega desde México a cada mercado y qué hay que revisar. Sin tasas: cambian y dependen de tu caso
export const ACCESO = {
  mx: { via: 'Casa de bolsa mexicana', moneda: 'MXN', revisa: ['Comisión por operación', 'ISR por ganancia y por dividendos', 'Liquidez del instrumento'] },
  sic: { via: 'Sistema Internacional de Cotizaciones (SIC), en pesos', moneda: 'MXN con riesgo de dólar', revisa: ['Diferencia entre compra y venta', 'Que haya operaciones frecuentes', 'Retención en el extranjero sobre dividendos', 'Tipo de cambio implícito'] },
  directo: { via: 'Intermediario en el extranjero', moneda: 'USD', revisa: ['Que esté autorizado y qué seguro tiene', 'Costo de cambiar pesos a dólares', 'Tú declaras el impuesto', 'Impuesto sucesorio de Estados Unidos'] }
};
export const EXCLUIDO = 'Sin criptomonedas ni operaciones del mismo día.';
export const conf = s => ({ objetivo: '', horizonte: null, mezcla: null, banda: null, cadaMeses: null, zona: {}, condiciones: [], v: 0, ...(R.cfg(s, 'estrategia') || {}) });
// Guardar crea una versión nueva; las anteriores quedan para saber con qué reglas decidiste
export function guarda(s, x) {
  const c = conf(s), n = { ...c, ...x }, errs = [];
  if (n.mezcla) { const l = Object.entries(n.mezcla).filter(([, p]) => p > 0); if (l.some(([k]) => !CLASES[k])) errs.push(`Hay una clase que no está permitida. ${EXCLUIDO}`); if (Object.values(n.mezcla).some(p => !(p >= 0))) errs.push('Los porcentajes no pueden ser negativos.'); if (Math.abs(sum(l, e => e[1]) - 100) > .01) errs.push(`Tu mezcla suma ${sum(l, e => e[1])}%: debe sumar 100%.`); n.mezcla = Object.fromEntries(l); }
  for (const [k, t] of [['banda', 'El margen'], ['horizonte', 'El horizonte'], ['cadaMeses', 'La frecuencia de revisión']]) if (n[k] != null && !(n[k] > 0)) errs.push(`${t} debe ser mayor a cero.`); if (errs.length) return { errs };
  const { hist = [], ...antes } = c; R.setCfg(s, 'estrategia', { ...n, v: c.v + 1, desde: todayStr(), hist: c.v ? [...hist, antes].slice(-20) : [] }); return { errs: [], v: c.v + 1 };
}
export const revisada = (s, asOf = todayStr()) => R.setCfg(s, 'estrategia', { ...conf(s), rev: asOf });

// ---------- Cómo estás hoy ----------
export function mezclaHoy(s, asOf = todayStr()) {
  const lay = K.layers(s, asOf), c = conf(s), by = Object.fromEntries(Object.keys(CLASES).map(k => [k, 0])), sin = [], fuera = [];
  for (const r of lay.rows.filter(r => r.block === 'patrimonio' && r.amt > 0)) {
    const a = s.accounts.find(x => x.id === r.acc); if (r.usdCash) { by.dolares += r.amt; continue; } if (!r.ticker) { by[a?.liq === 'congelada' ? 'plazo' : 'liquidez'] += r.amt; continue; }
    const m = G.metaOf(s, r.ticker); if (m.kind === 'cripto') { fuera.push({ ticker: r.ticker, amt: r.amt }); continue; } const z = m.kind === 'fibra' ? 'fibra' : c.zona[r.ticker]; if (z && CLASES[z]) by[z] += r.amt; else sin.push({ ticker: r.ticker, amt: r.amt });
  }
  for (const k in by) by[k] = r2(by[k]); const total = r2(sum(Object.values(by)) + sum(sin, x => x.amt) + sum(fuera, x => x.amt)); return { total, by, sin, fuera, pct: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, total > 0 ? v / total * 100 : 0])), falta: sin.map(x => `Di de qué país es ${x.ticker}.`) };
}

// ---------- Acercarte con dinero nuevo ----------
// Reparte la aportación donde falta más, en proporción a lo que falta. Nunca propone vender. Lo que rebasa un límite tuyo se queda sin invertir
export function aporta(s, amt, { asOf = todayStr(), mensual = null } = {}) {
  const c = conf(s), h = mezclaHoy(s, asOf); if (!c.mezcla) return { errs: ['Primero escribe la mezcla que quieres.'] }; if (!(amt > 0)) return { errs: ['Escribe cuánto vas a aportar.'] }; if (h.sin.length) return { errs: h.falta };
  const fin = h.total + amt, d = Object.keys(CLASES).map(k => ({ k, hoy: h.by[k], meta: (c.mezcla[k] || 0) / 100 * fin })).map(x => ({ ...x, falta: pos(x.meta - x.hoy) })), F = d.reduce((t, x) => t + x.falta, 0);
  let left = Math.round(amt * 100); const rows = d.filter(x => x.falta > 0).map(x => { const e = amt * 100 * x.falta / F; return { ...x, c: Math.floor(e), r: e - Math.floor(e) }; }); left -= rows.reduce((t, x) => t + x.c, 0); for (const x of rows.slice().sort((a, b) => b.r - a.r || a.k.localeCompare(b.k))) if (left > 0) { x.c++; left--; }
  const act = G.activeLimits(s), L = act?.usable ? act.values : null, x = G.exposures(s, asOf), notas = [], em = L ? G.emergency(s, L) : null; const SEV = { dolares: G.STRESS.severa.fx, fibra: 1, mx: 1, eu: 1, intl: 1 }; // sin saber qué comprarás se supone lo peor: que pueda valer cero
  let usaP = L ? pos(Math.min(L.lossTotal, G.capacity(s, L).amount ?? L.lossTotal) - G.stress(s, 'severa', x).lost) : 0, usaR = L ? pos(L.riskCapital - x.risky) : 0, usaFx = L?.maxFx != null ? pos(L.maxFx / 100 * fin - x.usd) : Infinity, espera = 0;
  for (const r of rows) { r.pide = r.amt = r.c / 100; const q = CLASES[r.k]; if (q.riesgo) { let tope = Infinity, why = null; const baja = (v, w) => { if (v < tope) { tope = v; why = w; } }; if (!L) baja(0, 'aún no apruebas tus límites de riesgo'); else { if (em?.missing > 0 || em?.target == null) baja(0, 'tu fondo de emergencia va primero'); if (r.k !== 'dolares') baja(usaR, 'llegas a tu límite de capital en inversiones que suben y bajan'); baja(usaP / SEV[r.k], 'llegas a tu pérdida máxima total'); if (r.k !== 'dolares') baja(L.lossIdea, 'llegas a tu pérdida máxima en una inversión, si compras una sola'); if (q.usd) baja(usaFx, 'llegas a tu límite en dólares'); } if (r.amt > tope) { const corte = r2(r.amt - tope); r.amt = r2(tope); espera = r2(espera + corte); notas.push(`${$(corte)} de ${q.name} no se proponen: ${why}.`); } if (L) usaP = pos(usaP - r.amt * SEV[r.k]); if (L && r.k !== 'dolares') usaR = pos(usaR - r.amt); if (q.usd) usaFx = pos(usaFx - r.amt); } delete r.c; delete r.r; }
  // Amarrar dinero a plazo con el fondo incompleto también lo deja sin poder usarse
  const fondo = situation(s, asOf).em.missing || 0; for (const r of rows) if (r.k === 'plazo' && fondo > 0 && r.amt > 0) { espera = r2(espera + r.amt); notas.push(`${$(r.amt)} de ${CLASES.plazo.name} no se proponen: a tu fondo de emergencia le faltan ${$(fondo)} y ahí no podrías usarlos.`); r.amt = 0; }
  const lq = liquidez(s, { asOf }), hay = r2(lq.hoy + (lq.falta > 0 ? 0 : lq.crecer)); if (amt > hay + .01) notas.unshift(`De tu cuenta de gastos hoy puedes comprometer ${$(hay)}. Aporta el resto solo cuando ya lo tengas${lq.falta > 0 ? `: te faltan ${$(lq.falta)} para tus próximos pagos` : ''}.`);
  // Con aportaciones iguales, cuándo dejas de tener de más en alguna clase
  const m = mensual || amt, tarda = Math.max(0, ...d.filter(x => x.hoy > 0).map(x => (c.mezcla[x.k] > 0 ? (x.hoy / (c.mezcla[x.k] / 100) - h.total) / m : Infinity)));
  return { errs: [], amt, hay, rows: rows.filter(r => r.pide > 0).map(r => ({ ...r, name: CLASES[r.k].name })), espera, notas, antes: h.pct, despues: Object.fromEntries(d.map(x => [x.k, (x.hoy + (rows.find(r => r.k === x.k)?.amt || 0)) / fin * 100])), aportes: isFinite(tarda) && !(espera > 0) ? Math.ceil(tarda - 1e-9) : null, nota: espera > 0 ? 'Mientras una parte siga detenida no se puede decir cuándo llegas a tu mezcla.' : isFinite(tarda) ? null : 'Tienes algo que no está en tu mezcla: con aportaciones baja su peso, pero nunca llega a cero.' };
}

// ---------- Riesgo combinado ----------
// Todo junto: qué pasa si cae todo a la vez, y cuánto se parece lo que tienes
export function combinado(s, asOf = todayStr()) {
  const x = G.exposures(s, asOf), top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, v]) => ({ name, v, pct: x.P > 0 ? v / x.P * 100 : 0 })), f = G.stress(s, 'fuerte', x), g = G.stress(s, 'severa', x);
  return { total: x.P, riesgo: x.risky, empresas: top(x.company), maxEmpresa: G.mostIn(x), sectores: top(x.sector), instituciones: top(x.inst), instrumentos: top(x.instrument), dolares: x.P > 0 ? x.usd / x.P * 100 : 0, fuerte: f, severa: g, falta: x.missing.map(m => m.msg), indirecta: x.funds.flatMap(q => Object.entries(q.w).map(([e, w]) => ({ empresa: e, por: q.t, amt: r2(q.value * w / 100) }))).sort((a, b) => b.amt - a.amt) };
}

// ---------- Qué justificaría revisar ----------
// Condiciones que TÚ escribes por inversión. Se cumplen o no; ninguna ordena vender
export const TIPOS = { baja: 'Baja más de este % desde lo que pagaste', sube: 'Sube más de este % desde lo que pagaste', peso: 'Pesa más de este % de tu capital', fecha: 'Llega esta fecha', hecho: 'Pasa esto (lo revisas tú)' };
export function condicion(s, x, id = null) { const c = conf(s), num = ['baja', 'sube', 'peso'].includes(x.tipo); if (!TIPOS[x.tipo] || (num ? !(x.v > 0) : !x.v)) return { errs: ['Completa la condición.'] }; const q = { id: id || C.uid(), ticker: (x.ticker || '').toUpperCase(), tipo: x.tipo, v: x.v, why: x.why || '' }; R.setCfg(s, 'estrategia', { ...c, condiciones: [...c.condiciones.filter(y => y.id !== id), q] }); return { errs: [], c: q }; }
export function revisar(s, asOf = todayStr()) {
  const c = conf(s), h = mezclaHoy(s, asOf), H = C.holdings(s, asOf), out = [], add = (id, title, why, nivel = 'revisar') => out.push({ id, title, why, nivel });
  for (const q of G.check(s).filter(q => q.ok === false)) add('limite:' + q.key, `Rebasas un límite: ${q.label}`, 'Es tu regla. Revisa antes de aportar más ahí.', 'limite');
  if (c.mezcla && c.banda) for (const k of Object.keys(CLASES)) { const dif = h.pct[k] - (c.mezcla[k] || 0); if (h.total > 0 && Math.abs(dif) > c.banda) add('mezcla:' + k, `${CLASES[k].name}: ${Math.round(h.pct[k])}% y querías ${c.mezcla[k] || 0}%`, dif > 0 ? 'Dirige tus próximas aportaciones a lo demás.' : 'Tus próximas aportaciones pueden ir aquí.'); }
  for (const q of c.condiciones) { const p = q.ticker ? C.heldAll(H, q.ticker) : null; if (q.ticker && !p?.qty) continue; const g = p && !p.costPending && p.cost > 0 && p.value != null ? (p.value / p.cost - 1) * 100 : null, w = p?.value != null && h.total > 0 ? p.value / h.total * 100 : null;
    if (['baja', 'sube'].includes(q.tipo) && g == null || q.tipo === 'peso' && w == null) { add('falta:' + q.id, `No se puede comprobar una condición de ${q.ticker}`, 'Falta su precio o lo que pagaste.', 'dato'); continue; } const si = q.tipo === 'baja' ? g <= -q.v : q.tipo === 'sube' ? g >= q.v : q.tipo === 'peso' ? w > q.v : q.tipo === 'fecha' ? asOf >= q.v : false;
    if (si) add('cond:' + q.id, `${q.ticker || 'Tu estrategia'}: se cumplió una condición tuya`, `${TIPOS[q.tipo].replace('este %', q.v + '%')}. ${q.why || ''} ¿Sigue siendo cierta la razón por la que invertiste?`); else if (q.tipo === 'hecho') add('hecho:' + q.id, `${q.ticker || 'Tu estrategia'}: ¿ya pasó "${q.v}"?`, q.why, 'pregunta'); }
  const base = c.rev || c.desde; if (c.cadaMeses && base && diffDays(base, asOf) > c.cadaMeses * 30.4) add('periodo', 'Toca revisar tu estrategia', `La última vez fue el ${base}.`); for (const x of h.fuera) add('fuera:' + x.ticker, `${x.ticker} no entra en tu estrategia`, EXCLUIDO, 'limite');
  return out;
}
// Aportar a una inversión contra no hacer nada: lo resuelve el simulador de siempre
export const contraNada = (s, d) => D.simulate(s, d);
