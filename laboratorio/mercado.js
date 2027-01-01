// Mercado inventado para probar herramientas: quiebras, compras, divisiones, dividendos, reportes atrasados y corregidos, dólar, inflación y etapas de mercado.
// Las malas noticias llegan de golpe y el riesgo de quiebra se paga con rendimiento esperado: con ventaja 0, ninguna empresa rinde más que otra en promedio.
// Lo que aquí gane o pierda una estrategia NO dice nada del mundo real. Sirve porque se conoce la verdad: se sabe qué empresas cambiaron y cuánta ventaja existe (ventaja = 0: ninguna).
import { azar } from './estadistica.js';
export const MES = 21, TRI = 63, SECTORES = 11;
const acota = (x, a, b) => Math.min(b, Math.max(a, x));
// ventaja: rendimiento extra anual por cada desviación de calidad. cambios: parte de las empresas con un salto verdadero en su negocio
export function mercado({ n = 500, anios = 10, semilla = 1, ventaja = 0, cambios = .1, sectoresEnTendencia = 2 } = {}) {
  const T = anios * 252, u = azar(semilla), px = new Float32Array(n * T).fill(NaN), E = [], ind = new Float64Array(T), fx = new Float64Array(T), inpc = new Float64Array(T), cetes = new Float64Array(T), etapa = new Uint8Array(T), mk = new Float64Array(T);
  // Etapas: 0 alcista, 1 bajista, 2 lateral
  const P = [[.12, .13], [-.25, .28], [.02, .12]]; let e = 0, f = 18, p = 100, c = .08; for (let t = 0; t < T; t++) { if (u() < 1 / [750, 200, 300][e]) e = (e + 1 + (u() < .5 ? 1 : 0)) % 3; etapa[t] = e; mk[t] = P[e][0] / 252 + P[e][1] / Math.sqrt(252) * u.n(); f *= Math.exp(.02 / 252 + .11 / Math.sqrt(252) * u.n() - .25 * mk[t]); fx[t] = f; p *= 1 + (.045 + .01 * u.n()) / 252; inpc[t] = p; c = acota(c + .004 / Math.sqrt(252) * u.n(), .03, .13); cetes[t] = c; }
  const tend = new Map(); while (tend.size < sectoresEnTendencia) tend.set(Math.floor(u() * SECTORES), TRI * (6 + Math.floor(u() * Math.max(1, anios * 4 - 12)))); const secMk = Array.from({ length: SECTORES }, () => Float32Array.from({ length: T }, () => .07 / Math.sqrt(252) * u.n()));
  for (let i = 0; i < n; i++) {
    const inicio = u() < .75 ? 0 : Math.floor(u() * T * .8), sector = Math.floor(u() * SECTORES), tam = Math.exp(Math.log(8e8) + 1.9 * u.n()), q = u.n(), vol = acota(.38 - .035 * Math.log(tam / 8e8) + .05 * u.n(), .16, .9), beta = acota(1 + .3 * u.n(), .2, 2), acc0 = tam / (10 + 90 * u()), deuda0 = Math.exp(.9 * u.n() - .6), paga = u() < .4 && q > -.5;
    const x = { i, id: 'F' + String(i).padStart(5, '0'), emisor: 'E' + String(i).padStart(5, '0'), sector, inicio, fin: T, calidad: q, vol, beta, dif: acota(.0009 * (tam / 1e10) ** -.38, .0002, .06), rota: acota(.006 * Math.exp(.5 * u.n()), .0008, .04), rep: [], div: [], split: [], eventos: [], cambio: null, muerte: null, acc: acc0 };
    if (u() < cambios) { const t0 = inicio + TRI * (6 + Math.floor(u() * 1e3) % Math.max(1, Math.floor((T - inicio) / TRI) - 8)); if (t0 < T - 2 * TRI) x.cambio = { t: t0, signo: u() < .5 ? 1 : -1 }; }
    // Riesgo de desaparecer: más si es mala y debe mucho
    const h = acota(.025 * Math.exp(-.9 * q + .35 * deuda0), .002, .35) / 252, ha = .03 / 252; let v = tam / acc0, acc = acc0, a = 1, ventas = tam * Math.exp(.5 * u.n() - .3) / 4, margen = .1 + .05 * q + .02 * u.n(), caja = 0, muere = null; const deuda = tam * .25 * deuda0;
    for (let t = inicio; t < T; t++) {
      if (muere == null && t > inicio + TRI) { const z = u(); if (z < h) muere = { t: t + 40 + Math.floor(u() * 40), dia: t, tipo: 'quiebra', baja: .6 + .35 * u() }; else if (z < h + ha) muere = { t: t + 30, dia: t, tipo: 'compra', baja: -.25 }; }
      const post = x.cambio && t >= x.cambio.t ? x.cambio.signo : 0; let r = beta * mk[t] + secMk[sector][t] + vol / Math.sqrt(252) * u.n() + (ventaja * acota(q, -2.5, 2.5)) / 252 + (post && t === x.cambio.t + TRI + 20 ? Math.log(1 + post * .12) : 0) + (muere || t <= inicio + TRI ? 0 : .775 * h - .25 * ha); if (muere?.dia === t) r += Math.log(1 - muere.baja); v *= Math.exp(r - vol * vol / 504);
      const k = t - inicio; if (paga && k % TRI === 30) { const d = v * .005 * (1 + .2 * u.n()); if (d > 0) { v -= d; x.div.push({ t, monto: d }); } }
      if (v > 400 || (v < 2 && !muere)) { const m = v > 400 ? [2, 3, 1.5, 4][Math.floor(u() * 4)] : .1; x.split.push({ t, razon: m }); v /= m; acc *= m; a *= m; }
      if (!(u() < .002)) px[i * T + t] = v; if (k % TRI === TRI - 1) {
        const g = .012 + .012 * q + (post ? .06 * post : 0) + (tend.has(sector) && t >= tend.get(sector) ? .05 : 0) + .035 * u.n(); ventas *= Math.exp(g); margen += .25 * (.1 + .05 * q + post * .07 - margen) + .012 * u.n(); caja = ventas * margen * (.85 + .25 * u.n()); const pub = t + 18 + Math.floor(u() * 22) + (u() < .03 ? 45 : 0), y = { fin: t, pub, ventas, operacion: ventas * margen, flujo: caja, deuda: deuda * (1 + .1 * u.n()), acciones: acc, v: 1 }; x.rep.push(y);
        if (u() < .04) { const m = .85 + .1 * u(); x.rep.push({ ...y, pub: pub + 40 + Math.floor(u() * 120), ventas: y.ventas * m, operacion: y.operacion * m * .8, v: 2 }); }
      }
      if (u() < .012) x.eventos.push({ t, tipo: ['contrato', 'directivo', 'emision', 'litigio', 'rutina', 'rutina', 'rutina'][Math.floor(u() * 7)], id: `${x.id}-${t}` });
      if (muere && t >= muere.t) { x.fin = t; x.muerte = { t, tipo: muere.tipo, recupera: muere.tipo === 'quiebra' ? v * 2 * u() : v }; break; }
    }
    x.rep.sort((a, b) => a.pub - b.pub || a.v - b.v); x.accFin = acc; E.push(x);
  }
  // Índice: peso por tamaño, con dividendos, incluye a los que murieron hasta su último día
  const fac = E.map(x => { let k = 1, j = 0; const s = x.split; return t => { if (j && s[j - 1].t > t) { j = 0; k = 1; } while (j < s.length && s[j].t <= t) k *= s[j++].razon; return k; }; }); let I = 100; const prev = new Float64Array(n).fill(NaN); for (let t = 0; t < T; t++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { const x = E[i], q = px[i * T + t]; if (Number.isNaN(q)) continue; const w = q * fac[i](t) * x.acc, d = prev[i]; if (d > 0) { const dv = x.div.length && x.div.find(y => y.t === t); a += d; b += w + (dv ? dv.monto * fac[i](t) * x.acc : 0); } prev[i] = w; } for (const x of E) if (x.fin === t && x.muerte) prev[x.i] = NaN; if (a > 0) I *= b / a; ind[t] = I; }
  return { n, T, px, E, ind, fx, inpc, cetes, etapa, tendencias: tend, semilla, ventaja };
}
// La única puerta a los datos: pedir algo posterior al día de la vista es un error, no un descuido silencioso
export function vista(m, d, { futuro = false } = {}) {
  const mira = t => { if (t > d && !futuro) throw new Error(`Dato del futuro: se pidió el día ${t} desde el ${d}.`); return t; }, precio = (i, t = d, tol = 5) => { mira(t); for (let k = t; k > t - tol && k >= 0; k--) { const v = m.px[i * m.T + k]; if (!Number.isNaN(v)) return v; } return null; };
  const V = { d, n: m.n, sector: i => m.E[i].sector, viva: i => m.E[i].inicio <= d && m.E[i].fin >= d, precio,
    // Rendimiento ya corregido por divisiones y dividendos conocidos ese día
    cambio(i, a, b = d) { mira(b); const x = precio(i, a), y = precio(i, b); if (!x || !y) return null; let k = 1, s = 0; for (const q of m.E[i].split) if (q.t > a && q.t <= b) k *= q.razon; for (const q of m.E[i].div) if (q.t > a && q.t <= b) s += q.monto / x; return y * k / x - 1 + s; },
    sinCorregir: (i, a, b = d) => { mira(b); const x = precio(i, a), y = precio(i, b); return x && y ? y / x - 1 : null; },
    // Último dato conocido de cada trimestre, tal como se publicó hasta hoy
    reportes(i) { const o = new Map(); for (const r of m.E[i].rep) if (futuro ? r.fin <= d : r.pub <= d) { const z = o.get(r.fin); if (!z || r.v > z.v) o.set(r.fin, r); } return [...o.values()].sort((a, b) => a.fin - b.fin); },
    eventos: (i, desde) => m.E[i].eventos.filter(e => e.t > desde && e.t <= d), diferencial: i => m.E[i].dif,
    volumen(i) { const r = V.reportes(i).at(-1), p = precio(i); return r && p ? r.acciones * p * m.E[i].rota : null; } }; return V;
}
