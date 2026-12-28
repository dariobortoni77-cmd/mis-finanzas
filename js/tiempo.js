// El tiempo sobre el dinero: un solo proyector mes por mes para Mi camino, ingresos pasivos y simuladores.
// Son cuentas sobre supuestos, nunca pronósticos: aquí no hay azar, IA ni tasas escritas en el código. No lee ni cambia tus datos.
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, pos = n => Math.max(0, n);
export const mensual = anual => Math.pow(1 + anual / 100, 1 / 12) - 1;   // tasa anual (%) → factor de un mes
export const real = (tasa, infl) => ((1 + tasa / 100) / (1 + infl / 100) - 1) * 100;
const fn = x => (typeof x === 'function' ? x : () => x);

// start: con cuánto empiezas · rate: % anual neto (o m => %) · monthly: lo que sumas al final del mes m (o m => pesos; puede ser negativo)
// once: [{ m, amt }] entradas o salidas de una sola vez · enjoyPct: % del rendimiento de cada mes que se gasta
// infl: % anual o null. index: las aportaciones suben con la inflación.
// v nunca baja de cero: lo que no alcanza se acumula en falta, porque sería deuda. Lo que entra después paga primero esa deuda (sin intereses: no se inventa su tasa).
export function proyecta({ start, months, rate, monthly = 0, infl = null, enjoyPct = 0, once = [], index = false }) {
  const tasa = fn(rate), aporta = fn(monthly), e = Math.min(100, pos(enjoyPct)) / 100, pm = infl == null ? null : mensual(infl), extra = {};
  for (const x of once) extra[x.m] = (extra[x.m] || 0) + x.amt;
  let v = pos(start), puesto = start, gen = 0, gozo = 0, falta = pos(-start), defl = 1;
  const pts = [], pon = m => pts.push({ m, v: r2(v), real: pm == null ? null : r2(v / defl), puesto: r2(puesto), generado: r2(gen), disfrutado: r2(gozo), falta: r2(falta) });
  const paga = x => { const n = v - falta + x; puesto += x; v = pos(n); falta = pos(-n); };
  if (extra[0]) paga(extra[0]); pon(0);
  for (let m = 1; m <= months; m++) {
    const y = v * mensual(tasa(m)), usa = pos(y) * e; if (pm != null) defl *= 1 + pm;
    v += y - usa; gen += y; gozo += usa; paga(aporta(m) * (index && pm != null ? defl : 1) + (extra[m] || 0)); pon(m);
  }
  return pts;
}
export const MAX = 720; // 60 años: más allá, decir una fecha no significa nada
// Primer mes en que llegas a la meta. enReal: la meta está en pesos de hoy. null = no se llega en 60 años
export function mesesA(meta, p, { enReal = false, max = MAX } = {}) {
  if (enReal && p.infl == null) return null;
  const x = proyecta({ ...p, months: max }).find(q => (enReal ? q.real : q.v) >= meta - 0.005 && !(q.falta > 0)); return x ? x.m : null;
}
// Cuánto sumar cada mes, además de lo que ya sumas, para llegar en `months`. 0 = ya alcanza. null = no se puede calcular
export function aporteExtra(meta, months, p, { enReal = false } = {}) {
  if (!(months > 0) || (enReal && p.infl == null)) return null; const base = fn(p.monthly || 0);
  const fin = x => { const l = proyecta({ ...p, months, monthly: m => base(m) + x }).at(-1); return (enReal ? l.real : l.v) - l.falta; };
  if (fin(0) >= meta - 0.005) return 0;
  let lo = 0, hi = Math.max(1, meta); for (let i = 0; i < 40 && fin(hi) < meta; i++) hi *= 2; if (fin(hi) < meta) return null;
  for (let i = 0; i < 60; i++) { const x = (lo + hi) / 2; if (fin(x) >= meta) hi = x; else lo = x; }
  return Math.ceil(hi * 100 - 1e-6) / 100;
}
// Rendimiento anual neto que haría falta para llegar sin aportar más. null = ni con 100% anual
export function tasaNecesaria(meta, months, p, { enReal = false } = {}) {
  if (!(months > 0) || (enReal && p.infl == null)) return null;
  const fin = r => { const l = proyecta({ ...p, rate: r, months }).at(-1); return enReal ? l.real : l.v; };
  if (fin(0) >= meta) return 0; if (fin(100) < meta) return null;
  let lo = 0, hi = 100; for (let i = 0; i < 60; i++) { const x = (lo + hi) / 2; if (fin(x) >= meta) hi = x; else lo = x; } return Math.ceil(hi * 100) / 100;
}
export const enTexto = m => (m == null ? 'más de 60 años' : m === 0 ? 'ya' : m < 24 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${Math.round(m / 12 * 10) / 10} años`);
