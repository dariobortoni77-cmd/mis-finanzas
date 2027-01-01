// Cantidades como las escribe una persona: "48.2 mil", "48.2k", "48 mil 213", "cuarenta y ocho mil doscientos trece", "forty-eight thousand", "cuatro ocho dos uno tres".
// Recibe un texto ya en minúsculas y sin acentos. Devuelve cada cantidad con lo que hace falta para saber si es una versión redondeada de otra.
const V = new Map(), pon = (l, a = 0, k = 1) => l.split(' ').forEach((w, i) => w !== '_' && V.set(w, a + i * k));
pon('cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'); pon('un _ _', 1); pon('una _ _', 1); pon('veintiun veintiuna', 21, 0); pon('treinta cuarenta cincuenta sesenta setenta ochenta noventa', 30, 10);
pon('cien doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos', 100, 100); pon('ciento doscientas trescientas cuatrocientas quinientas seiscientas setecientas ochocientas novecientas', 100, 100);
pon('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'); pon('twenty thirty forty fifty sixty seventy eighty ninety', 20, 10);
const ESCALA = { mil: 1e3, miles: 1e3, thousand: 1e3, thousands: 1e3, k: 1e3, millon: 1e6, millones: 1e6, million: 1e6, millions: 1e6, mdp: 1e6, mdd: 1e6, mm: 1e6, m: 1e6, billion: 1e9, billions: 1e9, bn: 1e9 }, LETRA = ['k', 'm', 'mm', 'bn', 'mdp', 'mdd'], SOLA = ['mil', 'thousand'], MITAD = { medio: .5, media: .5, half: .5, cuarto: .25, quarter: .25 }, UNE = ['y', 'and', 'con', 'a'], PUNTO = ['punto', 'point', 'coma'], DINERO = /^(\$|pesos?|dolares|dolar|dollars?|mxn|usd|dlls|dls|mn|varos|bucks|mdp|mdd)$/;
const NUM = /^\d/, TROZO = /\d+(?:[,.' ]\d{3})+(?:[.,]\d+)?(?!\d)|\d+(?:[.,]\d+)?|[a-z]+|[^\sa-z0-9]/g;
// Una coma o un punto dudosos se leen de las dos formas: 48,213 es cuarenta y ocho mil o cuarenta y ocho con decimales
const lecturas = t => [...new Set([t.replace(/[,' ]/g, ''), t.replace(/[.' ]/g, '').replace(',', '.')].map(Number).filter(Number.isFinite))];
export const claras = n => String(Math.round(Math.abs(n) * 100) / 100).replace(/\D/g, '').replace(/^0+|0+$/g, '').length;
function lee(t, i, forma) {
  let total = 0, cur = null, hecho = false, ult = null, fin = i, escala = false, letras = false; const sig = j => t[j] !== undefined && (V.has(t[j]) || Object.hasOwn(MITAD, t[j]) || NUM.test(t[j]));
  for (let j = i; j < t.length; j++) {
    const w = t[j], e = Object.hasOwn(ESCALA, w) ? ESCALA[w] : 0;
    if (NUM.test(w)) { if (cur !== null) break; const l = lecturas(w); cur = l[forma] ?? l[0]; hecho = false; }
    else if (V.has(w)) { const x = V.get(w); if (cur === null) { cur = x; hecho = true; } else if (hecho && cur > 0 && x > 0 && ((x < 10 && cur % 10 === 0 && cur % 100 !== 10) || (x < 100 && cur % 100 === 0))) cur += x; else break; letras = true; }
    else if (w === 'hundred' && hecho && cur > 0 && cur < 100) cur *= 100;
    else if (e && (!LETRA.includes(w) || NUM.test(t[j - 1] || ''))) { if (cur === null && !(j === i && SOLA.includes(w)) && !(ult === 1e3 && e > 1e3)) break; if (ult && ult > e) total += cur * e; else if (ult && ult <= e && e === 1e3) break; else total = (total + (cur ?? (total ? 0 : 1))) * e; cur = null; ult = e; escala = true; if (!NUM.test(t[j - 1] || '')) letras = true; }
    else if (Object.hasOwn(MITAD, w)) { const q = MITAD[w]; if (j === i) { if (!Object.hasOwn(ESCALA, t[j + 1] || '')) break; cur = q; hecho = false; } else if (cur !== null) cur += q; else if (ult) total += ult * q; else break; letras = true; }
    else if (PUNTO.includes(w) && cur !== null && sig(j + 1)) { let d = '', q = j + 1; for (; q < t.length && (V.has(t[q]) || /^\d+$/.test(t[q])); q++) d += V.get(t[q]) ?? t[q]; if (!d) break; cur += Number('0.' + d); hecho = false; j = q - 1; }
    else if ((UNE.includes(w) && j > i && (sig(j + 1) || (t[j + 1] === 'a' && Object.hasOwn(MITAD, t[j + 2] || '')))) || (w === '-' && V.has(t[j - 1]) && sig(j + 1)) || (w === ',' && cur === null && ult && sig(j + 1))) continue;
    else break;
    fin = j + 1;
  }
  return fin > i ? { v: total + (cur ?? 0), fin, escala, letras } : null;
}
// → [{ v, claras, escala, letras, dinero }]
export function cantidades(texto) {
  const t = texto.replace(/(?<=\d)[’‘`´_·](?=\d{3}(?!\d))/g, "'").match(TROZO) || [], o = []; for (let i = 0; i < t.length;) {
    // Dictada dígito por dígito
    let q = i, d = ''; while (q < t.length && (V.get(t[q]) < 10 || (d && [',', '-'].includes(t[q]) && V.get(t[q + 1]) < 10))) { if (V.has(t[q])) d += V.get(t[q]); q++; } if (d.length >= 4) { o.push({ v: Number(d), claras: claras(Number(d)), escala: false, letras: true, dinero: false }); i = q; continue; }
    const l = [0, 1].map(f => lee(t, i, f)).filter(Boolean); if (!l.length) { i++; continue; }
    const fin = Math.max(...l.map(x => x.fin)), dinero = [t[i - 1], t[i - 2], t[fin], t[fin + 1]].some(w => DINERO.test(w || '')) || DINERO.test(t[fin - 1]); for (const v of new Set(l.map(x => x.v))) o.push({ v, claras: claras(v), escala: l[0].escala, letras: l[0].letras, dinero }); i = fin;
  } return o;
}
// ¿Alguna de las cantidades del texto es una de estas cifras, exacta, recortada o redondeada? Con cuatro cifras claras basta. Con tres, solo si es una cantidad de dinero o abreviada y de mil o más.
// Con una o dos ("casi 50 mil") no se identifica a nadie y se bloquearía cualquier noticia
export function coincide(texto, cifras) {
  const X = cifras.map(Number).filter(Number.isFinite).map(Math.abs), por = new Map(), hay = (g, n) => { if (!por.has(g)) por.set(g, new Set(X.flatMap(x => { const q = x / 10 ** g; return [Math.round(q), Math.trunc(q + 1e-7)]; }))); return por.get(g).has(n); };
  return X.length > 0 && cantidades(texto).some(({ v, claras: c, escala, letras, dinero }) => { if (!(c >= 4 || (c === 3 && v >= 1000 && (escala || letras || dinero)))) return false; const n = String(Math.round(v * 100) / 100), g = n.includes('.') ? n.indexOf('.') + 1 - n.length : /0*$/.exec(n)[0].length; return hay(g, Math.round(v / 10 ** g)); });
}
