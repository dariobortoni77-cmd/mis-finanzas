// Mundo ficticio para probar el laboratorio. Empresas, precios y estados financieros inventados, con lo que complica la vida real:
// quiebras, compras, splits, correcciones contables, reportes atrasados y datos faltantes.
// "edge" es cuánto gana de más al año, en verdad, una empresa de buena calidad. Con 0 nadie puede tener habilidad: sirve para comprobar
// que el evaluador no la inventa.
import { shift, days } from '../mercado/instrumentos.js';
import { emptyStore } from '../mercado/consultas.js';
export function rng(seed) { let a = seed >>> 0; const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); return { u, g, pick: l => l[Math.floor(u() * l.length)] }; }
const SECT = { Software: { m: .24, gm: .7, k: 1 }, Salud: { m: .18, gm: .6, k: 1.2 }, Consumo: { m: .11, gm: .38, k: 1.6 }, Industria: { m: .13, gm: .34, k: 1.8 }, Energía: { m: .14, gm: .4, k: 2 }, Financiero: { m: .28, gm: null, k: 4 } };
const DOES = { Software: 'vende programas por suscripción a empresas', Salud: 'fabrica equipo médico y sus consumibles', Consumo: 'produce y distribuye artículos para el hogar', Industria: 'fabrica componentes para maquinaria', Energía: 'opera ductos y almacenamiento de energía', Financiero: 'otorga créditos y capta depósitos' };
const A = ['Nor', 'Vel', 'Tru', 'Cam', 'Ori', 'Lum', 'Pra', 'Sol', 'Ter', 'Alt', 'Bru', 'Den'], B = ['tia', 'mar', 'vex', 'dora', 'liza', 'nova', 'gen', 'quil', 'rena', 'bex'];
export const INDEX = 'IND500:US:USD', round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

export function world({ seed = 7, n = 80, from = '2021-01-04', to = '2026-12-24', edge = 0, crash = '2024-08-05', docs = true, trouble = true } = {}) {
  const R = rng(seed), st = emptyStore(), D = []; for (let d = from; d <= to; d = shift(d, 1)) if (![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) && !/-(01-01|07-04|12-25)$/.test(d)) D.push(d);
  Object.assign(st, { members: [], docs: {}, px: { massive: {} }, facts: {} });
  const px = st.px.massive, mk = D.map(d => (crash && d >= crash && days(crash, d) < 30 ? -.011 : .08 / 252) + R.g() * .0095);
  // Economía
  let fx = 18, r = 9; st.macro = { fix: {}, cetes28: {}, inpc: {} };
  D.forEach(d => { fx *= Math.exp(R.g() * .006); st.macro.fix[d] = round(fx); if (new Date(d + 'T00:00:00Z').getUTCDay() === 4) { r = Math.max(4, r + R.g() * .05 - .004); st.macro.cetes28[d] = round(r, 2); } });
  for (let d = from.slice(0, 7), k = 130; d <= to.slice(0, 7); k *= 1 + .0032 + R.g() * .001) { st.macro.inpc[d + '-01'] = round(k, 3); const [y, m] = d.split('-').map(Number); d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; }
  let ip = 400; px[INDEX] = {}; const idiv = []; D.forEach((d, i) => { ip *= Math.exp(mk[i]); if (i % 63 === 40) { idiv.push({ symbol: 'IND500', ex: d, pay: d, amount: round(ip * .0033), cur: 'USD' }); ip *= 1 - .0033; } px[INDEX][d] = round(ip); });
  st.events[INDEX] = { dividends: idiv, splits: [] };
  const Q0 = +from.slice(0, 4) - 4, names = new Set();
  for (let i = 0; i < n; i++) {
    let name; do name = R.pick(A) + R.pick(B) + (i > 90 ? ' ' + (i % 9 + 1) : ''); while (names.has(name)); names.add(name);
    const sector = Object.keys(SECT)[i % 6], S = SECT[sector], sym = name.replace(/ /g, '').slice(0, 4).toUpperCase() + i, key = `${sym}:US:USD`, q = R.g(), fate = trouble ? R.u() : 1, quirk = trouble ? R.u() : 1;
    const dies = fate < .05 ? 'quiebra' : fate < .09 ? 'compra' : null, dieAt = dies ? Math.floor(D.length * (.35 + R.u() * .5)) : -1;
    // Resultados trimestrales
    const F = [], gr = .05 + q * .025 + R.g() * .02, lev = Math.max(0, 1.6 - q * .8 + R.g() * .9); let rev = (.6 + R.u() * 9) * 1e9, sh = (80 + R.u() * 600) * 1e6, m = Math.max(.02, S.m + q * .035 + R.g() * .02), eq = 0;
    const shg = -.01 + R.u() * .03 - q * .004, cut = quirk < .04 ? D[Math.floor(D.length * .6)] : null, late = D.at(-1); let cash = rev * .1;
    const add = (c, start, end, val, filed, form) => { if (!cut || filed <= cut) F.push({ c, start, end, val: Math.round(val), filed, form }); };
    let q4 = null;
    for (let y = Q0; ; y++) {
      const acc = {}; let stop = false;
      for (let k = 0; k < 4; k++) {
        const end = [`${y}-03-31`, `${y}-06-30`, `${y}-09-30`, `${y}-12-31`][k], filed = shift(end, k === 3 ? 58 : 36), form = k === 3 ? '10-K' : '10-Q'; if (filed > late) { stop = true; break; }
        rev *= 1 + gr / 4 + R.g() * .012; m += (S.m + q * .035 - m) * .1 + R.g() * .008; const dying = dies === 'quiebra' && D[dieAt] && days(end, D[dieAt]) < 540; if (dying) m -= .05;
        const e = rev * m, da = rev * .04, debt = Math.max(0, lev * Math.max(rev * S.m, 1) * 4 * 1.2), int = debt * .055 / 4, net = (e - int) * (e > int ? .79 : 1), cfo = net + da + rev * R.g() * .012, capex = rev * (.045 - q * .004); sh *= 1 + shg / 4; cash = Math.max(rev * .05, cash + (cfo - capex) * .3); eq = rev * 4 / S.k * .9 + cash - debt * .4;
        const v = { revenue: rev, ...(S.gm ? { gross: rev * (S.gm + q * .03 + R.g() * .004) } : {}), ebit: e, net, interest: int, da, cfo, capex };
        for (const c in v) { acc[c] = (acc[c] || 0) + v[c]; if (quirk > .04 && quirk < .08 && c === 'capex') continue; if (k !== 1 || c !== 'da') { add(c, `${y}-01-01`, end, acc[c], filed, form); } else add(c, `${y}-01-01`, end, acc[c], filed, form); if (k > 0 && k < 3 && !['cfo', 'capex', 'da'].includes(c)) add(c, shift([, `${y}-03-31`, `${y}-06-30`][k], 1), end, v[c], filed, form); }
        for (const [c, x] of [['debt', debt], ['cash', cash], ['equity', eq], ['shares', sh]]) add(c, null, end, x, filed, form);
        q4 = { e: e * 4, debt, cash, sh, end };
        // Corrección contable: seis meses después publican de nuevo el año con menos utilidad
        if (k === 3 && quirk > .08 && quirk < .13 && y === +from.slice(0, 4) + 1) { const f2 = shift(filed, 180); add('net', `${y}-01-01`, end, acc.net * .78, f2, '10-K/A'); add('ebit', `${y}-01-01`, end, acc.ebit * .8, f2, '10-K/A'); }
      }
      if (stop) break;
    }
    // Precio: arranca en un múltiplo de sus utilidades de entonces y camina con el mercado, su ruido y, si existe, su ventaja
    const at0 = F.filter(f => f.filed <= from), g0 = c => at0.filter(f => f.c === c && f.end.endsWith('12-31')).at(-1)?.val || 0, mult = 15 * Math.exp(R.g() * .32 + q * .08), beta = .75 + R.u() * .5, vol = Math.max(.14, .27 - q * .04 + R.g() * .05) / Math.sqrt(252);
    let p = Math.max(6, (Math.max(g0('ebit'), g0('revenue') * .03) * mult - g0('debt') + g0('cash')) / (g0('shares') || 1e8)); const P = px[key] = {}, E = st.events[key] = { splits: [], dividends: [] }, splitAt = R.u() < .12 ? Math.floor(D.length * (.2 + R.u() * .6)) : -1, pays = R.u() < .55, ratio = R.pick([2, 3, 4]);
    let sf = 1;
    for (let j = 0; j < D.length; j++) {
      if (j === dieAt) { E.gone = { date: D[j], why: dies, value: dies === 'compra' ? round(p, 2) : R.u() < .5 ? 0 : null }; break; }
      p *= Math.exp(beta * mk[j] + R.g() * vol - vol * vol / 2 + edge * q / 252 + (dies === 'quiebra' && dieAt - j < 180 ? -.017 : 0) + (dies === 'compra' && dieAt - j === 20 ? .2 : 0));
      if (j === splitAt && p > 30) { p /= ratio; sf *= ratio; E.splits.push({ symbol: sym, date: D[j], from: 1, to: ratio }); }
      if (pays && j % 63 === 20 + i % 30) { const a = p * .004; E.dividends.push({ symbol: sym, ex: D[j], pay: shift(D[j], 14), amount: round(a), cur: 'USD' }); p -= a; }
      P[D[j]] = round(p);
    }
    // Las acciones en circulación publicadas después del split ya vienen multiplicadas
    for (const s of E.splits) for (const f of F) if (f.c === 'shares' && f.filed >= s.date) f.val = Math.round(f.val * s.to / s.from);
    st.facts[key] = F; st.members.push({ key, symbol: sym, name, sector, kind: 'accion', cik: 9e9 + i, from });
    if (docs) { const l = F.filter(f => f.c === 'revenue' && f.start.endsWith('01-01') && f.end.endsWith('12-31')); st.docs[key] = l.map(f => ({ id: `${sym}-${f.end.slice(0, 4)}`, form: f.form, title: `Informe anual ${f.end.slice(0, 4)} (ficticio)`, end: f.end, filed: f.filed, text: `${name} ${DOES[sector]}. ${q > .5 ? 'Nueve de cada diez clientes renuevan su contrato cada año.' : q < -.5 ? 'Un solo cliente representa 31% de las ventas.' : 'Ningún cliente representa más de 10% de las ventas.'} ${lev > 2 ? 'Una parte importante de la deuda vence en los próximos dos años.' : 'La deuda vence de forma escalonada.'} Cambiar de proveedor le toma al cliente ${q > 0 ? 'varios meses y volver a certificar sus procesos' : 'pocas semanas'}.` })); }
  }
  st.dates = D; return st;
}
