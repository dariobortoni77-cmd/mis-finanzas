// Diario de decisiones. Solo se agrega: nada se edita ni se borra. Una corrección es un registro nuevo
// que apunta al original. Cada registro guarda la huella (SHA-256) de su contenido y la del anterior del
// mismo dispositivo, así un cambio posterior se nota. No impide que alguien con acceso a todo rehaga la
// cadena completa: detecta errores y ediciones, no es una firma.
import * as C from './core.js';
import * as R from './rendimientos.js';
const { r2, todayStr, addDays, diffDays, uid, now } = C;

// SHA-256 síncrono (la versión del navegador es asíncrona y el diario se verifica al fusionar)
const KS = [], H0 = []; for (let n = 2; H0.length < 8 || KS.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (!p) continue; const f = x => ((x - Math.floor(x)) * 4294967296) | 0; if (H0.length < 8) H0.push(f(Math.sqrt(n))); KS.push(f(Math.cbrt(n))); }
export function sha256(text) {
  const b = new TextEncoder().encode(text), n = ((b.length + 8) >> 6) + 1, w = new Uint32Array(n * 16), h = Int32Array.from(H0), W = new Int32Array(64), rr = (x, k) => (x >>> k) | (x << (32 - k));
  b.forEach((c, i) => { w[i >> 2] |= c << (24 - (i % 4) * 8); }); w[b.length >> 2] |= 0x80 << (24 - (b.length % 4) * 8); w[n * 16 - 1] = b.length * 8; w[n * 16 - 2] = Math.floor(b.length / 536870912);
  for (let i = 0; i < n; i++) {
    let [a, B, c, d, e, f, g, q] = h;
    for (let t = 0; t < 64; t++) {
      if (t < 16) W[t] = w[i * 16 + t]; else { const x = W[t - 15], y = W[t - 2]; W[t] = (W[t - 16] + (rr(x, 7) ^ rr(x, 18) ^ (x >>> 3)) + W[t - 7] + (rr(y, 17) ^ rr(y, 19) ^ (y >>> 10))) | 0; }
      const t1 = (q + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + KS[t] + W[t]) | 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & B) ^ (a & c) ^ (B & c))) | 0;
      q = g; g = f; f = e; e = (d + t1) | 0; d = c; c = B; B = a; a = (t1 + t2) | 0;
    }
    [a, B, c, d, e, f, g, q].forEach((v, j) => { h[j] = (h[j] + v) | 0; });
  }
  return [...h].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
// Texto canónico: mismas claves en el mismo orden en cualquier dispositivo
export const canon = x => (x === null || typeof x !== 'object' ? JSON.stringify(x ?? null) : Array.isArray(x) ? `[${x.map(canon).join(',')}]` : `{${Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',')}}`);
export const hashOf = e => { const { hash, ...rest } = e; return sha256(canon(rest)); };
// Comprobar la huella cuesta mucho más que comparar texto. Se recuerda el contenido exacto ya comprobado: si cambia una sola letra, se vuelve a calcular
const comprobado = new Map();
export const intact = e => { if (!e?.hash) return false; const t = JSON.stringify(e); if (comprobado.get(e.hash) === t) return true; if (hashOf(e) !== e.hash) return false; if (comprobado.size >= 30000) comprobado.clear(); comprobado.set(e.hash, t); return true; };

export const RULES = 1; // versión de las reglas con las que se calculó
export const STATUS = { aceptada: 'Aceptada', rechazada: 'Rechazada', ignorada: 'Ignorada', vigilar: 'En observación' };
export const HORIZONS = [['1s', '1 semana', 7], ['1m', '1 mes', 30], ['3m', '3 meses', 91], ['6m', '6 meses', 182], ['1a', '1 año', 365], ['2a', '2 años', 730], ['3a', '3 años', 1095], ['5a', '5 años', 1825]];
export const NOISE_DAYS = 365; // antes de un año el resultado dice poco sobre la calidad de la decisión
export const BENCH = { sp: 'ETF del S&P 500', cetes: 'CETES', nada: 'No hacer nada', cat: 'Referencia de su categoría' };

const all = s => s.wealth?.journal || [];
// Copia de trabajo. El diario es casi todo el tamaño y sus registros nunca se modifican: se comparten en vez de copiarse uno por uno
export const copiaDe = s => { const j = s?.wealth?.journal; if (!j) return structuredClone(s); const q = structuredClone({ ...s, wealth: { ...s.wealth, journal: [] } }); q.wealth.journal = j.slice(); return q; };
// También la usa impacto.js: así las propuestas y sus resultados quedan en la misma cadena de huellas
export function append(s, dev, x) {
  const mine = all(s).filter(e => e.dev === dev).sort((a, b) => a.seq - b.seq), last = mine.at(-1), at = now();
  // Copia profunda: lo guardado no cambia aunque después cambie el objeto original
  const e = JSON.parse(JSON.stringify({ id: uid(), at, upd: at, dev, seq: (last?.seq || 0) + 1, prev: last?.hash || null, date: todayStr(), rules: RULES, ...x }));
  e.hash = hashOf(e); const w = R.wealth(s); w.journal = [...all(s), e]; s.log.push({ at, op: 'diario', id: e.id });
  return e;
}
const num = v => (v == null || v === '' || !isFinite(+v) ? null : +v);
// ctx: lo que se sabía ese día (precios con fecha, límites, simulación). Se congela aquí.
export function record(s, dev, x) {
  const errs = [], t = k => (x[k] || '').trim() || null;
  if (!STATUS[x.status]) errs.push('Elige qué decidiste.');
  if (!t('title')) errs.push('Escribe qué oportunidad era.');
  if (x.status !== 'ignorada' && !t('reason')) errs.push('Escribe por qué lo decidiste.');
  if (x.status === 'aceptada' && !t('thesis')) errs.push('Escribe tu razón: es lo que después permitirá saber si acertaste por las razones correctas.');
  if (num(x.amt) < 0 || num(x.price) < 0) errs.push('El monto y el precio no pueden ser negativos.');
  if (errs.length) return { errs };
  return { errs, entry: append(s, dev, { type: 'decision', status: x.status, kind: x.kind || null, title: t('title'), ticker: (t('ticker') || '').toUpperCase() || null, amt: num(x.amt), thesis: t('thesis'), exitIf: t('exitIf'), risks: t('risks'), alternatives: t('alternatives'), reason: t('reason'), info: t('info'), price: num(x.price), cur: x.cur || 'MXN', fx: num(x.fx), years: num(x.years), scen: { pes: num(x.pes), base: num(x.base), opt: num(x.opt) }, bench: { sp: num(x.bench?.sp), cetes: num(x.bench?.cetes), nada: num(x.bench?.nada), cat: num(x.bench?.cat), catName: (x.bench?.catName || '').trim() || null }, ctx: x.ctx || null }) };
}
export function correct(s, dev, id, text) {
  if (!all(s).some(e => e.id === id && e.type === 'decision')) return { errs: ['Ese registro no existe.'] };
  if (!(text || '').trim()) return { errs: ['Escribe la corrección.'] };
  return { errs: [], entry: append(s, dev, { type: 'correccion', of: id, text: text.trim() }) };
}
export const entries = s => all(s).filter(e => e.type === 'decision').sort((a, b) => b.at - a.at);
export const related = (s, id, type = null) => all(s).filter(e => e.of === id && (!type || e.type === type)).sort((a, b) => a.at - b.at);

// ---------- Seguimiento ----------
export function followups(s, e, asOf = todayStr()) {
  const done = related(s, e.id, 'seguimiento');
  return HORIZONS.map(([k, label, days]) => { const due = addDays(e.date, days), f = done.filter(x => x.h === k).at(-1) || null; return { k, label, days, due, done: f, status: f ? 'hecho' : due > asOf ? 'futuro' : HORIZONS.some(q => q[2] > days && addDays(e.date, q[2]) <= asOf) ? 'perdido' : 'pendiente', noise: days < NOISE_DAYS }; });
}
// Pendientes para mostrar: solo el horizonte más reciente vencido de cada decisión (sin saturar)
export const dueNow = (s, asOf = todayStr()) => entries(s).map(e => ({ e, f: followups(s, e, asOf).filter(f => f.status === 'pendiente').at(-1) })).filter(x => x.f && e2(x, s));
const e2 = (x, s) => !followups(s, x.e).some(f => f.done && f.days > x.f.days);
// x: { price, fx, div (dividendos por título), sp, cetes, cat, thesis: 'sigue'|'cambio'|'nose', note }
export function follow(s, dev, id, h, x) {
  const e = all(s).find(q => q.id === id && q.type === 'decision'), hz = HORIZONS.find(q => q[0] === h);
  if (!e || !hz) return { errs: ['Ese registro no existe.'] };
  if (addDays(e.date, hz[2]) > todayStr()) return { errs: ['Todavía no llega esa fecha.'] };
  // El precio de hoy no sirve para llenar un plazo que ya quedó atrás
  if (HORIZONS.some(q => q[2] > hz[2] && addDays(e.date, q[2]) <= todayStr())) return { errs: ['Ese plazo ya pasó. Registra el más reciente.'] };
  const px = num(x.price);
  if (e.price != null && (px == null || px < 0)) return { errs: ['Escribe el precio actual (0 si perdió todo su valor).'] };
  return { errs: [], entry: append(s, dev, { type: 'seguimiento', of: id, h, days: diffDays(e.date, todayStr()), price: num(x.price), fx: num(x.fx), div: num(x.div), bench: { sp: num(x.sp), cat: num(x.cat), cetes: num(x.cetes) }, thesis: x.thesis || 'nose', note: (x.note || '').trim() || null }) };
}
// Resultado total en pesos: precio, dividendos y tipo de cambio. null = falta un dato, no se inventa
export function evaluate(e, f) {
  const y = f.days / 365, ratio = (a, b) => (a > 0 && b != null ? b / a : null), px = ratio(e.price, f.price == null ? null : f.price + (f.div || 0)), fx = e.cur === 'USD' ? ratio(e.fx, f.fx) : 1;
  const pct = px == null || fx == null ? null : r2((px * fx - 1) * 100), rate = r => (r == null ? null : r2((Math.pow(1 + r / 100, y) - 1) * 100));
  const sp = ratio(e.bench.sp, f.bench.sp), cat = ratio(e.bench.cat, f.bench.cat), bench = { sp: sp == null ? null : r2((sp - 1) * 100), cetes: rate(f.bench.cetes ?? e.bench.cetes), nada: rate(e.bench.nada), cat: cat == null ? null : r2((cat - 1) * 100) };
  return { pct, bench, vs: Object.fromEntries(Object.entries(bench).map(([k, b]) => [k, pct == null || b == null ? null : r2(pct - b)])), noise: f.days < NOISE_DAYS, days: f.days, gainMxn: pct != null && e.amt && e.status === 'aceptada' ? r2(e.amt * pct / 100) : null };
}
// Resumen sin conclusiones: con pocas decisiones no se distingue suerte de habilidad
export function summary(s) {
  const l = entries(s), by = Object.fromEntries(Object.keys(STATUS).map(k => [k, l.filter(e => e.status === k).length])), mature = l.filter(e => related(s, e.id, 'seguimiento').some(f => f.days >= NOISE_DAYS)).length;
  return { total: l.length, by, mature, enough: mature >= 30, due: dueNow(s).length };
}

// ---------- Integridad ----------
export function verify(s) {
  const l = all(s), bad = l.filter(e => !intact(e)).map(e => e.id), gaps = [], forks = [];
  for (const dev of new Set(l.map(e => e.dev))) {
    const m = l.filter(e => e.dev === dev).sort((a, b) => a.seq - b.seq || a.at - b.at), hs = new Set(m.map(e => e.hash)), seen = new Set();
    for (const e of m) { if (e.prev ? !hs.has(e.prev) : e.seq !== 1) gaps.push(e.id); if (seen.has(e.seq)) forks.push(e.id); seen.add(e.seq); }
  }
  return { ok: !bad.length && !gaps.length, count: l.length, bad, gaps, forks };
}
