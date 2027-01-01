// Cuando las reglas no bastan: compara la pregunta con ejemplos ya clasificados y ofrece opciones. No adivina en silencio y nunca elige IA sola.
//   directo   la regla y los ejemplos coinciden, y el camino es local o dato público → se contesta
//   opciones  hasta 3, en orden, para tocar una. «Leer documentos» (IA) solo aparece como opción, con su vista previa
import { clasifica, empresas } from './preguntas.js'; import { llano } from '../evaluacion-ia/lexico.js';
const CAMINO = { L: 'local', D: 'dato', I: 'ia', N: 'no', P: 'aclarar' }, VACIAS = new Set('el la los las un una de del en a al y o que se me mi mis le lo es ha he con por para si no su'.split(' '));
const limpia = t => { let l = llano(t); for (const e of empresas(t)) l += ' ' + e.toLowerCase(); return l.replace(/\b(?:nvidia|apple|microsoft|amazon|google|meta|tesla|intel|walmart|coca-cola|oracle|disney|netflix|costco|visa|nvda|aapl|msft|amzn|googl|tsla|intc|wmt|ko|orcl|dis|nflx|cost|v)\b/g, ' empresax ').replace(/[^a-z0-9%& ]+/g, ' ').replace(/\s+/g, ' ').trim(); };
const rasgos = (t, ref) => { const o = new Map(), mas = (k, n) => o.set(k, (o.get(k) || 0) + n), l = limpia(t); for (const w of l.split(' ')) { if (!VACIAS.has(w)) mas('w' + w.slice(0, 5), 2); } for (let i = 0; i + 4 <= l.length; i++) mas('g' + l.slice(i, i + 4), .5); if (ref) mas('ref' + ref.que, 6); return o; };
export const lee = texto => texto.split('\n').filter(r => r.trim() && r[0] !== '#').map(r => { const [e, x, q] = r.split('|'), [k, tema] = e.split(':'); return { camino: CAMINO[k], tema, ref: x === '-' ? null : { que: x.split(':')[0], id: x.split(':').slice(1).join(':') }, q }; });
export function guia(ejemplos) {
  const E = ejemplos.map(e => ({ ...e, r: rasgos(e.q, e.ref) })), df = new Map(); for (const e of E) for (const k of e.r.keys()) df.set(k, (df.get(k) || 0) + 1); const peso = k => Math.log(1 + E.length / (1 + (df.get(k) || 0))), norma = r => Math.sqrt([...r].reduce((t, [k, n]) => t + (n * peso(k)) ** 2, 0)) || 1; for (const e of E) e.n = norma(e.r);
  return (pregunta, ref = null, x = {}) => {
    const regla = clasifica(pregunta, ref, x), r = rasgos(pregunta, ref), n = norma(r), V = new Map(); for (const e of E) { let s = 0; for (const [k, a] of r) { const b = e.r.get(k); if (b) s += a * b * peso(k) ** 2; } s /= n * e.n; const k = e.camino + ':' + e.tema; if (s > (V.get(k) || 0)) V.set(k, s); }
    if (regla.camino !== 'aclarar') { const k = regla.camino + ':' + regla.tema; V.set(k, (V.get(k) || 0) + (regla.camino === 'ia' && regla.tema === 'explica' ? .1 : .3)); }
    const l = [...V].sort((a, b) => b[1] - a[1]).map(([k, s]) => ({ camino: k.split(':')[0], tema: k.split(':')[1], s })), [a, b] = l, junto = a && regla.camino === a.camino && regla.tema === a.tema, claro = a && junto && a.s > .5 && a.s - (b?.s || 0) > .15;
    if (claro && ['local', 'dato'].includes(a.camino)) return { ...regla, modo: 'directo' }; if (regla.camino === 'no' || (claro && a.camino === 'no')) return { ...regla, camino: 'no', tema: a.camino === 'no' ? a.tema : regla.tema, modo: 'directo' };
    return { modo: 'opciones', empresas: regla.empresas, periodo: regla.periodo, opciones: l.filter(y => y.camino !== 'aclarar').slice(0, 3).map(({ camino, tema }) => ({ camino, tema })) };
  };
}
