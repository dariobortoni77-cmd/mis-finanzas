// Lectura SIMULADA de los informes ficticios, para probar el camino de la investigación cualitativa sin usar ninguna IA.
// Con empresas reales, estas frases las propondría una persona o un asistente, y pasarían por la misma comprobación de citas (ficha.js).
const RULES = [[/renuevan su contrato/, 'ventaja', 'favor', 'Sus clientes casi siempre se quedan.'], [/Un solo cliente representa/, 'riesgo', 'contra', 'Depende mucho de un solo cliente.'], [/Ningún cliente representa/, 'riesgo', 'favor', 'No depende de un solo cliente.'], [/deuda vence en los próximos/, 'riesgo', 'contra', 'Tiene pagos fuertes de deuda pronto.'], [/varios meses y volver a certificar/, 'ventaja', 'favor', 'A sus clientes les cuesta trabajo cambiarse.'], [/pocas semanas/, 'ventaja', 'contra', 'A sus clientes les cuesta poco cambiarse.']];
export function read(v, key) {
  const d = v.docs(key).at(-1); if (!d) return [];
  const s = d.text.split(/(?<=\.)\s+/), out = [{ topic: 'modelo', side: 'neutral', claim: s[0], quote: s[0], doc: d.id }];
  for (const q of s.slice(1)) for (const [re, topic, side, claim] of RULES) if (re.test(q)) out.push({ topic, side, claim, quote: q, doc: d.id });
  return out;
}
export const readAll = v => Object.fromEntries(v.members().map(m => [m.key, read(v, m.key)]));
