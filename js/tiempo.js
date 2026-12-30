// El tiempo sobre el dinero: un solo proyector mes por mes para Mi camino, ingresos pasivos y simuladores.
// Son cuentas sobre supuestos, nunca pronósticos: aquí no hay azar, IA ni tasas escritas en el código. No lee ni cambia tus datos.
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, pos = n => Math.max(0, n);
export const mensual = anual => Math.pow(1 + anual / 100, 1 / 12) - 1;   // tasa anual (%) → factor de un mes
export const real = (tasa, infl) => ((1 + tasa / 100) / (1 + infl / 100) - 1) * 100;
const mensual0 = t => pos(t) / 1200; // las tarjetas cobran la tasa anual entre 12 sobre lo que debes
const fn = x => (typeof x === 'function' ? x : () => x);

// start: con cuánto empiezas · rate: % anual neto (o m => %) · monthly: lo que sumas al final del mes m (o m => pesos; puede ser negativo)
// once: [{ m, amt }] entradas o salidas de una sola vez · enjoyPct: % del rendimiento de cada mes que se gasta
// infl: % anual o null. index: las aportaciones suben con la inflación.
// deudas: [{ amt, tasa }] con tasa anual (%) CONOCIDA, IVA incluido. Crecen cada mes y se pagan con lo que sumas, primero la más cara; lo ya ahorrado no se toca.
//   start es lo que tienes sin restarlas; v ya va neto de ellas. Lo que no se sabe cuánto cobra no entra aquí: se avisa.
// v nunca baja de cero: lo que no alcanza se acumula en falta, porque sería deuda. Lo que entra después paga primero esa deuda (sin intereses: no se inventa su tasa).
export function proyecta({ start, months, rate, monthly = 0, infl = null, enjoyPct = 0, once = [], index = false, deudas = [] }) {
  const tasa = fn(rate), aporta = fn(monthly), e = Math.min(100, pos(enjoyPct)) / 100, pm = infl == null ? null : mensual(infl), extra = {};
  for (const x of once) extra[x.m] = (extra[x.m] || 0) + x.amt;
  let v = pos(start), puesto = start - deudas.reduce((t, d) => t + pos(d.amt), 0), gen = 0, gozo = 0, falta = pos(-start), defl = 1;
  const debe = deudas.filter(d => d.amt > 0).map(d => ({ amt: d.amt, i: mensual0(d.tasa) })).sort((a, b) => b.i - a.i), total = () => debe.reduce((t, d) => t + d.amt, 0); let intereses = 0;
  const abona = x => { for (const d of debe) if (x > 0 && d.amt > 0) { const p = Math.min(x, d.amt); d.amt -= p; x -= p; puesto += p; } return x; };
  const pts = [], pon = m => { const d = total(), n = v - d; pts.push({ m, v: r2(pos(n)), real: pm == null ? null : r2(pos(n) / defl), puesto: r2(puesto), generado: r2(gen), disfrutado: r2(gozo), falta: r2(falta + pos(-n)), deuda: r2(d), intereses: r2(intereses) }); };
  const paga = x0 => { const x = x0 > 0 ? abona(x0) : x0, n = v - falta + x; puesto += x; v = pos(n); falta = pos(-n); };
  if (extra[0]) paga(extra[0]); pon(0);
  for (let m = 1; m <= months; m++) {
    for (const d of debe) { const k = d.amt * d.i; d.amt += k; intereses += k; }
    const y = v * mensual(tasa(m)), usa = pos(y) * e; if (pm != null) defl *= 1 + pm;
    v += y - usa; gen += y; gozo += usa; paga(aporta(m) * (index && pm != null ? defl : 1) + (extra[m] || 0)); pon(m);
  }
  return pts;
}
// Lo que de verdad cambia entre dos proyecciones: lo que tienes menos lo que faltó. Sin esto, con déficit todo parece dar igual porque v no baja de cero
export const saldo = p => r2(p.v - p.falta);
export const deHoy = (n, meses, infl) => (infl == null ? null : r2(n / Math.pow(1 + infl / 100, meses / 12))); // pesos de dentro de unos meses, en pesos de hoy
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
  const fin = r => { const l = proyecta({ ...p, rate: r, months }).at(-1); return (enReal ? l.real : l.v) - l.falta; };
  if (fin(0) >= meta) return 0; if (fin(100) < meta) return null;
  let lo = 0, hi = 100; for (let i = 0; i < 60; i++) { const x = (lo + hi) / 2; if (fin(x) >= meta) hi = x; else lo = x; } return Math.ceil(hi * 100) / 100;
}
export const enTexto = m => (m == null ? 'más de 60 años' : m === 0 ? 'ya' : m < 24 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${Math.round(m / 12 * 10) / 10} años`);
