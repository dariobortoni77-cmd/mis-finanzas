// Radar de mercado. Primero descarta, luego ordena contra su sector y solo entonces investiga a fondo.
// "Nada que hacer" es un resultado normal: hay requisitos absolutos y no un "top 10" obligatorio.
import { median, days } from './datos.js';
import { metrics, scenarios, sheet, bn } from './ficha.js';
import { REGLAS, STRATEGIES, valuesOf, versionOf } from './reglas.js';
import { measure } from '../mercado/rendimiento.js';
import { sha256 } from '../diario.js';
const x1 = n => (n === Infinity ? 'sin utilidad' : (Math.round(n * 10) / 10).toString().replace('-', '−')), pc = n => x1(n * 100) + '%';
export const STATUS = { hoy: 'Interesante hoy', vigilar: 'Para vigilar', descartada: 'Descartada', control: 'Comparación al azar', propia: 'Agregada por ti' };

// Motivos para no seguir. Cada uno dice qué tendría que cambiar.
function excluded(v, x, r) {
  const m = x.m, o = [], add = (rule, t, change) => o.push({ rule, t, change });
  if (!x.k.any) { add('sin_reportes', 'No hay reportes financieros.', 'Que publique sus reportes.'); return o; }
  if (m.price == null) { add('sin_precio', 'No tiene un precio de los últimos 7 días.', 'Que vuelva a cotizar con normalidad.'); return o; }
  if (x.sector === 'Financiero') { add('financiera', 'Bancos y aseguradoras necesitan otras medidas que todavía no existen aquí.', 'Que se agregue un análisis propio para financieras.'); return o; }
  if (days(m.end, v.date) > r.maxAge) add('reporte_viejo', `Su último reporte es de ${m.end}.`, 'Que publique un reporte nuevo.');
  if (x.px.obs != null && !x.px.ok || x.px.odd) add('precio_dudoso', x.px.why, 'Que se confirme el dato del precio.');
  else if (!x.px.ok || x.px.obs < r.minDays) add('poca_historia', 'Tiene menos de un año de precios.', 'Que cumpla un año cotizando.');
  if (m.cap == null) add('sin_valor', 'No se sabe cuántas acciones tiene.', 'Que publique sus acciones en circulación.');
  else if (m.cap < r.minCap) add('chica', `Vale ${bn(m.cap)} en bolsa.`, `Que valga más de ${bn(r.minCap)}.`);
  if (m.lev != null && m.lev > r.maxDebt) add('deuda', m.lev === Infinity ? 'Tiene deuda y no gana para pagarla.' : `Debe ${x1(m.lev)} años de utilidad.`, `Que baje a ${r.maxDebt} años o menos.`);
  if (m.cover != null && m.cover < r.minCover) add('intereses', `Su utilidad cubre sus intereses ${x1(m.cover)} veces.`, `Que los cubra al menos ${r.minCover} veces.`);
  const f = m.hist.at(-1), neg = f?.cfo != null && f.capex != null && f.cfo - f.capex < 0; if (neg && m.fcf != null && m.fcf < 0) add('sin_efectivo', 'Lleva dos períodos gastando más efectivo del que genera.', 'Que vuelva a generar efectivo.');
  if (m.dilution != null && m.dilution * 100 > r.maxDilution) add('dilucion', `Sus acciones aumentan ${pc(m.dilution)} al año.`, `Que aumenten menos de ${r.maxDilution}% al año.`);
  if (Math.abs(m.op ?? 0) > 1 || Math.abs(m.fcfM ?? 0) > 1 || m.mult != null && m.mult < .5) add('dato_dudoso', 'Alguna de sus cifras no es creíble.', 'Que se confirme contra su reporte original.');
  const need = ['ebit', 'ev', 'fcf', 'roic', 'lev'].filter(k => m[k] == null); if (need.length && !o.length) add('incompleta', 'Faltan datos para compararla con justicia.', 'Que se complete su información financiera.');
  return o;
}
// Lugar de 0 a 100 dentro del grupo; los empates comparten lugar
function ranks(list, get) { const a = list.map((x, i) => [get(x), i]).filter(([y]) => y != null && !isNaN(y)).sort((p, q) => p[0] - q[0]), out = Array(list.length).fill(null); for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j][0] === a[i][0]) j++; const r = a.length > 1 ? (i + j - 1) / 2 / (a.length - 1) * 100 : 50; for (; i < j; i++) out[a[i][1]] = r; } return out; }
const mean = l => { const a = l.filter(x => x != null); return a.length ? a.reduce((t, x) => t + x, 0) / a.length : null; };

export function universe(v, rules = valuesOf()) {
  const all = v.members().map(b => { const { m, k } = metrics(v, b.key), s = v.recent(b.key, 253), px = measure(s, 380, { minObs: 60 }), ago = s.at(-22)?.value; return { ...b, m, k, px: { ...px, list: undefined }, mom: s.length >= 252 && ago ? ago / s[0].value - 1 : null, vol: px.vol ?? null }; });
  for (const x of all) x.out = excluded(v, x, rules);
  const ok = all.filter(x => !x.out.length), sect = {};
  for (const n of new Set(all.map(x => x.sector))) { const l = ok.filter(x => x.sector === n); sect[n] = { n: l.length, growth: median(l.map(x => x.m.growth3)), op: median(l.map(x => x.m.op)), mult: median(l.map(x => x.m.mult)) }; }
  const groups = new Map(); for (const x of ok) { const g = sect[x.sector].n >= 8 ? x.sector : '*'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); } // sector con pocas empresas: se comparan entre todas
  for (const l of groups.values()) { const R = { ey: x => x.m.ey, fy: x => x.m.fy, roic: x => x.m.roic, op: x => x.m.op, lev: x => -x.m.lev, mom: x => x.mom, vol: x => (x.vol == null ? null : -x.vol) }, r = Object.fromEntries(Object.entries(R).map(([k, f]) => [k, ranks(l, f)])); l.forEach((x, i) => { x.fam = { valor: mean([r.ey[i], r.fy[i]]), calidad: mean([r.roic[i], r.op[i], r.lev[i]]), tendencia: r.mom[i], estable: r.vol[i] }; }); }
  return { all, ok, sect };
}
export function score(fam, w) { let t = 0, s = 0; for (const [k, p] of Object.entries(w)) { if (fam[k] == null) return null; t += p; s += p * fam[k]; } return s / t; }

// A qué precio pasaría los requisitos, recalculando los escenarios. null = ni con 80% de descuento.
function priceToPass(m, sector, test) {
  for (let c = .99; c >= .2; c -= .01) { const cap = m.cap * c, ev = cap + m.netDebt, q = { ...m, cap, ev, mult: ev > 0 ? ev / m.ebit : null }, s = scenarios(q, sector); if (s.ok && test(s)) return m.price * c; }
  return null;
}
// Requisitos absolutos de una idea "para hoy"
// Los escenarios van en dólares: se comparan con la tasa segura en dólares. Si falta, con CETES, que exige más porque también paga la inflación mexicana.
function gates(x, sector, r, cetes, safe) {
  const s = scenarios(x.m, sector), o = [], base = s => s.base.annual * 100 > (safe ?? cetes), adv = s => s.adverse.total * 100 > -r.worstLoss;
  if (cetes == null) return { s, o: [{ rule: 'sin_cetes', t: 'Falta la tasa de CETES para comparar.', change: 'Actualizar la tasa de CETES.' }] };
  if (!s.ok) return { s, o: [{ rule: 'sin_escenarios', t: s.why, change: 'Que vuelva a ganar dinero con su operación y publique los datos completos.' }] };
  if (!base(s)) { const p = priceToPass(x.m, sector, base); o.push({ rule: 'precio', price: p, t: `En el escenario base daría ${pc(s.base.annual)} al año, menos que ${safe != null ? 'los bonos cortos de EE. UU.' : 'CETES'} (${x1(safe ?? cetes)}%).`, change: p ? `Que baje a unos US$${p.toFixed(2)} (hoy US$${x.m.price.toFixed(2)}), o que sus ventas crezcan más rápido.` : 'Que sus ventas o su margen crezcan: ni con 80% de descuento alcanzaría.' }); }
  if (!adv(s)) { const p = priceToPass(x.m, sector, adv); o.push({ rule: 'adverso', price: p, t: `En el escenario adverso perderías ${pc(-s.adverse.total)}.`, change: p ? `Que baje a unos US$${p.toFixed(2)} (hoy US$${x.m.price.toFixed(2)}).` : 'Que baje su deuda o se estabilice su margen.' }); }
  if (x.m.restated?.some(f => f.val < f.first)) o.push({ rule: 'correccion', t: 'Corrigió a la baja cifras ya publicadas.', change: 'Que pase un año completo sin nuevas correcciones.' });
  return { s, o };
}
// Muestra al azar pero reproducible: nadie puede escoger después cuáles entraron
export const draw = (list, n, seed) => list.map(x => [sha256(seed + '|' + x.key), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, n).map(x => x[1]);

// quick: revisión semanal entre dos mensuales. Busca ideas nuevas igual, pero sin estrategias calladas ni muestras de comparación.
// past: ideas ya registradas [{ key, strategy, group, date, decision, price }]
export function scan(v, { over = {}, strategies = STRATEGIES, past = [], evidence = {}, sample = 3, quick = false } = {}) {
  const r = valuesOf(over), ver = versionOf(r, strategies), u = universe(v, r), cetes = v.macro('cetes28', 21)?.value ?? null, out = { date: v.date, ver, cetes, total: u.all.length, eligible: u.ok.length, reasons: {}, strategies: {}, stale: null, ranks: {} };
  for (const x of u.all) for (const e of x.out.slice(0, 1)) out.reasons[e.rule] = (out.reasons[e.rule] || 0) + 1;
  // Si a buena parte del mercado le falta precio, el problema es la fuente: no se propone nada
  const lost = (out.reasons.sin_precio || 0) + (out.reasons.precio_dudoso || 0); if (u.all.length && lost / u.all.length > .2) out.stale = `A ${lost} de ${u.all.length} empresas les falta un precio confiable. Hoy no se propone nada hasta que la fuente se recupere.`;
  if (cetes == null) out.stale ||= 'Falta la tasa de CETES. Sin ella no hay contra qué comparar.';
  const cache = new Map(), full = x => { if (!cache.has(x.key)) cache.set(x.key, sheet(v, x, { rules: r, sector: u.sect[x.sector], evidence: evidence[x.key] })); return cache.get(x.key); };
  for (const [id, st] of Object.entries(strategies)) {
    if (quick && !st.shown) continue;
    const mine = past.filter(p => p.strategy === id), res = { hoy: [], vigilar: [], descartada: [], control: [], repeated: [] }, taken = new Set();
    const open = (key, groups, dates = 365) => mine.filter(p => p.key === key && groups.includes(p.group) && days(p.date, v.date) < dates).at(-1);
    const list = u.ok.map(x => ({ x, s: score(x.fam, st.w) })).sort((a, b) => (b.s ?? -1) - (a.s ?? -1) || (a.x.key < b.x.key ? -1 : 1));
    const item = (group, x, s, why, extra = {}) => ({ group, strategy: id, key: x.key, name: x.name, symbol: x.symbol, sector: x.sector, kind: x.kind, date: v.date, score: s == null ? null : Math.round(s), fam: x.fam && Object.fromEntries(Object.entries(x.fam).map(([k, y]) => [k, y == null ? null : Math.round(y)])), price: x.m.price, priceDate: x.m.priceDate, why, ...extra });
    // El lugar de TODAS las revisadas, no solo de las que se muestran: es lo que permite saber si el orden sirve
    if (!out.stale && st.shown) out.ranks[id] = Object.fromEntries(list.filter(y => y.s != null).map(y => [y.x.key, Math.round(y.s * 10) / 10]));
    const near = [];
    if (!out.stale) for (const { x, s } of list) {
      if (s == null) continue;
      if (s < r.watchScore) { near.push({ x, s }); continue; }
      const g = gates(x, u.sect[x.sector], r, cetes, v.macro('tbill', 21)?.value ?? null), f = st.shown ? full(x) : null, why = [...g.o]; if (s < r.minScore) why.unshift({ rule: 'lugar', t: `Está en el lugar ${Math.round(s)} de 100 contra su sector.`, change: `Que suba a ${r.minScore}. Lo que más la frena: ${weakest(x.fam, st.w)}.` });
      if (f?.uncertainty.level === 'alta') why.push({ rule: 'incertidumbre', t: 'Hay demasiada incertidumbre en su información.', change: f.uncertainty.why[0] });
      const group = why.length ? 'vigilar' : 'hoy', prev = open(x.key, [group, 'hoy']);
      // Repeticiones: una idea abierta no se vuelve a proponer. Si la rechazaste o la dejaste pasar, regresa tras el silencio o con un cambio importante
      let news = null; if (prev) { const drop = 1 - x.m.price / (priceThen(v, prev) || x.m.price), report = x.m.filed > prev.date; const quietOver = days(prev.date, v.date) >= r.quiet, up = prev.group === 'vigilar' && group === 'hoy'; news = up ? 'Ya cumple lo que le faltaba.' : group === 'hoy' && ['rechazada', 'ignorada'].includes(prev.decision) && drop * 100 >= r.move && report ? `Bajó ${pc(drop)} y publicó un reporte nuevo.` : group === 'hoy' && ['rechazada', 'ignorada'].includes(prev.decision) && quietOver && report ? 'Pasó el tiempo de silencio y hay un reporte nuevo.' : null; // Aunque no se repita, se anota qué le falta HOY: el precio que se espera se recalcula con cada revisión
        if (!news) { res.repeated.push({ key: x.key, name: x.name, since: prev.date, group: prev.group, now: group, price: x.m.price, need: why.length === 1 && why[0].price || null, why: why.map(w => w.rule) }); taken.add(x.key); continue; } }
      if (group === 'hoy') { const full3 = res.hoy.length >= r.maxIdeas, sec = res.hoy.some(h => h.sector === x.sector); if (full3 || sec) { res.vigilar.push(item('vigilar', x, s, [{ rule: 'cupo', t: full3 ? `Ya hay ${r.maxIdeas} ideas nuevas en esta revisión.` : 'Ya hay una idea de su mismo sector en esta revisión.', change: 'Nada en la empresa: se verá en la siguiente revisión.' }], { sheet: f, scen: g.s, news })); taken.add(x.key); continue; } }
      res[group].push(item(group, x, s, why, { sheet: f, scen: g.s, news })); taken.add(x.key);
    }
    // Descartes: las que casi pasan y una muestra al azar de todos los motivos. Elegir solo "las que casi" daría una foto favorable.
    const seed = v.date + ver + id, bad = u.all.filter(x => x.out.length && x.m.price != null && !open(x.key, ['descartada'])), low = near.filter(n => !open(n.x.key, ['descartada']));
    if (!out.stale && !quick) {
      for (const x of draw(bad, sample, seed + 'd')) res.descartada.push(item('descartada', x, null, x.out, { sampled: 'azar', sheet: st.shown ? full(x) : null }));
      for (const n of low.slice(0, 1)) res.descartada.push(item('descartada', n.x, n.s, [{ rule: 'lugar', t: `Está en el lugar ${Math.round(n.s)} de 100 contra su sector.`, change: `Que suba a ${r.watchScore} para vigilarla. Lo que más la frena: ${weakest(n.x.fam, st.w)}.` }], { sampled: 'cercana', sheet: st.shown ? full(n.x) : null }));
      const free = u.ok.filter(x => !res.hoy.some(h => h.key === x.key) && !open(x.key, ['control'])); for (const x of draw(free, sample, seed + 'c')) res.control.push(item('control', x, score(x.fam, st.w), []));
    }
    res.nothing = !res.hoy.length; out.strategies[id] = res;
  }
  return out;
}
const priceThen = (v, p) => p.price && v.splits(p.key).filter(s => s.date > p.date).reduce((x, s) => x * s.from / s.to, p.price);
const NAMES = { valor: 'su precio', calidad: 'la calidad del negocio', tendencia: 'su tendencia', estable: 'cuánto varía' };
const weakest = (fam, w) => NAMES[Object.keys(w).sort((a, b) => fam[a] - fam[b])[0]];

// ¿Las ideas dependen de un número en particular? Mueve cada regla y cuenta cuántas ideas cambian.
export function sensitivity(v, pct = .2, opt = {}) {
  const main = Object.fromEntries(Object.entries(opt.strategies || STRATEGIES).filter(([, s]) => s.shown)), id = Object.keys(main)[0], big = { maxIdeas: 1e6 }, get = o => new Set(scan(v, { strategies: main, over: { ...big, ...o }, sample: 0 }).strategies[id].hoy.map(h => h.key)), base = get({});
  return { base: base.size, rows: ['minCap', 'maxDebt', 'minCover', 'maxDilution', 'minScore', 'worstLoss'].map(k => { const f = d => { const s = get({ [k]: REGLAS[k].v * (1 + d) }); return { n: s.size, changed: [...s].filter(x => !base.has(x)).length + [...base].filter(x => !s.has(x)).length }; }; return { k, label: REGLAS[k].label, less: f(-pct), more: f(pct) }; }) };
}
