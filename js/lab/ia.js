// Las reglas alrededor de una IA. Aquí NO se llama a ninguna: esto decide qué puede salir, cuánto se puede gastar y qué respuesta se acepta.
// La IA solo lee y argumenta sobre textos públicos. No calcula, no ve tu dinero, no cambia límites y no opera: no existe un campo donde pedirlo.
import { qualitative } from './ficha.js';
// Dólares por millón de tokens y por mil búsquedas. Consultado el 27 dic 2026 en platform.claude.com/docs/en/about-claude/pricing
export const PRICES = { lector: { in: .1, out: .5, long: { over: 1e5, in: .5, out: 2.5 } }, analista: { in: 4, out: 20 }, search: 10 / 1000, checked: '2026-12-27' };
export const cost = (role, u) => { const p = PRICES[role], r = p.long && u.in > p.long.over ? p.long : p; return (u.in * r.in + u.out * r.out) / 1e6 + (u.searches || 0) * PRICES.search; };
// Lo más que puede costar cada paso. Se aparta antes de empezar; al terminar se cobra lo real.
export const STEPS = [
  { id: 'leer', role: 'lector', max: { in: 100000, out: 4000 }, does: 'Copia frases textuales de los reportes. No opina.' },
  { id: 'buscar', role: 'analista', max: { in: 30000, out: 2000, searches: 5 }, does: 'Busca noticias públicas que expliquen el aviso.' },
  { id: 'argumentar', role: 'analista', max: { in: 12000, out: 5000 }, does: 'Ordena los argumentos usando solo frases ya comprobadas.' },
  { id: 'refutar', role: 'analista', max: { in: 12000, out: 5000 }, does: 'En otra conversación, sin ver la conclusión, busca lo que la contradice.' },
];
export const worst = (steps = STEPS) => steps.reduce((t, s) => t + cost(s.role, s.max), 0);

// ---------- Lo que puede salir ----------
// Lista cerrada. Un campo de más detiene la solicitud en lugar de filtrarse en silencio.
const FIELDS = { symbol: /^[A-Z0-9.&-]{1,12}$/, name: /^[^\d$]{2,80}$/, kind: /^(accion_us|accion_mx|fibra|etf_amplio|etf_tema)$/, asOf: /^\d{4}-\d{2}-\d{2}$/ }, WHY = ['reporte', 'correccion', 'dividendo', 'sin_dividendo', 'precio', 'umbral', 'atraso'];
export function request(o) {
  const extra = Object.keys(o).filter(k => !(k in FIELDS) && k !== 'why' && k !== 'docs'); if (extra.length) throw new Error(`No puede salir: ${extra.join(', ')}`);
  for (const k in FIELDS) if (typeof o[k] !== 'string' || !FIELDS[k].test(o[k])) throw new Error(`Dato no permitido en ${k}`);
  if (!Array.isArray(o.why) || !o.why.length || o.why.some(w => !WHY.includes(w))) throw new Error('El motivo debe ser uno de la lista'); if (!Array.isArray(o.docs) || o.docs.some(d => typeof d !== 'string' || !/^[\w.:-]{1,80}$/.test(d))) throw new Error('Los documentos se piden por su clave pública');
  return { ...o, why: [...new Set(o.why)].sort(), docs: [...new Set(o.docs)].sort() };
}
// Misma pregunta sobre los mismos documentos: se reutiliza la respuesta y no se paga dos veces
export const idOf = r => JSON.stringify([r.symbol, r.docs, r.why]);

// ---------- Consumo ----------
// limit: { month } en dólares, autorizado por ti. Sin autorización es 0 y no sale nada.
export const ledger = () => ({ rows: [] });
const amount = r => (r.real == null ? r.held : r.real), inMonth = (l, d) => l.rows.filter(r => r.date.slice(0, 7) === d.slice(0, 7));
export const spent = (l, date) => inMonth(l, date).reduce((t, r) => t + amount(r), 0);
export function reserve(l, date, id, limit, usd = worst()) {
  if (!(limit?.month > 0)) return { ok: false, why: 'La investigación automática está apagada: no has autorizado un gasto.' }; if (l.rows.some(r => r.id === id && r.real != null && r.done)) return { ok: false, cached: true, why: 'Ya se investigó con estos mismos documentos.' }; if (l.rows.some(r => r.id === id && r.real == null)) return { ok: false, why: 'Ya está en curso.' };
  if (!(usd > 0) || spent(l, date) + usd > limit.month) return { ok: false, why: 'Se llegó al tope del mes. La vigilancia sigue; la investigación espera.' }; const row = { id, date, held: usd, real: null, done: false }; l.rows.push(row); return { ok: true, row };
}
// Si algo falla sin decir cuánto gastó, se cobra lo apartado: nunca se supone que fue gratis
export function settle(row, uses, done = true) { row.real = uses ? uses.reduce((t, u) => t + cost(u.role, u), 0) : row.held; row.done = done; return row; }

// ---------- Lo que se acepta ----------
// "Vende programas a empresas" describe un negocio; "vende antes de que baje" es una orden. Es un filtro de palabras: ayuda, pero la protección real es que no existe ningún botón ni campo de operación.
const ACTION = /(?:momento|hora|buen(?:a|os)? \w*|conviene|hay que|recomiend\w+|sugier\w+|mejor|deb\w+|puedes) (?:de |para |a )?(?:comprar|vender|entrar|salir|invertir)|(?:^|[.,;:¡(]\s*)(?:compra|vende|compre|venda|cómpra\w+|vénde\w+)(?:$|[.!]| (?:ahora|ya|hoy|antes|cuando|todo|más|esta|la acción|acciones|si)(?=$|[^a-záéíóúñ]))|(?:^|[^a-záéíóúñ])(?:debes|deberías|recomend(?:amos|able|ación)|recomiend[oa]n?|te conviene|precio objetivo|garantizad\w+|strong buy|buy now|sell now)(?=$|[^a-záéíóúñ])/i, SHAPE = ['topic', 'side', 'claim', 'quote', 'doc'];
export function accept(v, key, answer) {
  const why = []; if (!answer || !Array.isArray(answer.args) || !Array.isArray(answer.against)) return { ok: false, args: [], rejected: [], why: ['La respuesta no tiene la forma acordada.'] };
  const extra = Object.keys(answer).filter(k => !['args', 'against', 'unknown'].includes(k)); if (extra.length) why.push(`Trae campos que no se pidieron y se ignoran: ${extra.join(', ')}.`);
  const all = [...answer.args, ...answer.against.map(e => ({ ...e, side: 'contra' }))], fine = [], bad = [];
  for (const e of all) { const no = !e || typeof e !== 'object' ? 'No es un argumento.' : SHAPE.some(k => typeof e[k] !== 'string') ? 'Está incompleto.' : !['favor', 'contra', 'neutral'].includes(e.side) ? 'No dice de qué lado está.' : e.claim.length > 220 ? 'Es demasiado largo.' : ACTION.test(e.claim) ? 'Pide una acción en lugar de dar información.' : null; no ? bad.push({ ...(typeof e === 'object' ? e : {}), why: no }) : fine.push(Object.fromEntries(SHAPE.map(k => [k, e[k]]))); }
  const q = qualitative(v, key, fine), seen = new Set(), args = q.ok.filter(e => { const k = e.doc.id + e.quote; return seen.has(k) ? false : seen.add(k); }), rejected = [...bad, ...q.rejected], con = args.filter(e => e.side === 'contra').length;
  // Mucho rechazo significa que inventó: se tira completa, no solo lo malo
  if (all.length && rejected.length / all.length > .25) return { ok: false, args: [], rejected, why: [...why, 'Más de una cuarta parte no se pudo comprobar. Se descarta completa.'] };
  if (!args.length) return { ok: false, args, rejected, why: [...why, 'No trae nada comprobable.'] }; if (!con) why.push('No trae argumentos en contra comprobables. Se muestra incompleta.'); if (new Set(args.map(e => e.doc.id)).size === 1) why.push('Todo sale de un solo documento.');
  return { ok: true, complete: con > 0, args, rejected, why, unknown: (Array.isArray(answer.unknown) ? answer.unknown : []).filter(x => typeof x === 'string' && x.length < 220 && !ACTION.test(x)).slice(0, 5) };
}
