// Ocultar cantidades no es difuminarlas: lo que se oculta no llega a la página (ni a títulos, etiquetas, gráficas, avisos o lectores de pantalla).
// Regla: todo dato que se inserta en html`…` se oculta, salvo lo que se marque como público con pub(). Un descuido oculta de más, nunca de menos.
export const OCULTO = '••••', GENERICO = 'Hay algo por revisar. Muestra tus cantidades para verlo.';
class Html { constructor(t) { this.t = t; } toString() { return this.t; } }
class Publico { constructor(t) { this.t = t; } }
export const esc = t => String(t ?? '').replace(/[&<>"'`]/g, c => `&#${c.charCodeAt(0)};`), pub = x => new Publico(x), junta = l => new Html(l.map(x => (x instanceof Html ? x.t : '')).join(''));
export function vista(oculta) {
  const no = () => oculta() !== false; // ante la duda, oculto
  const uno = x => (x == null || x === false || x === true ? '' : x instanceof Html ? x.t : x instanceof Publico ? esc(x.t) : Array.isArray(x) ? x.map(uno).join('') : no() ? OCULTO : esc(x));
  return {
    html: (p, ...v) => new Html(p.reduce((a, t, i) => a + t + (i < v.length ? uno(v[i]) : ''), '')), oculta: no,
    // Un mensaje con cifras o nombres se cambia por uno que no dice nada
    mensaje: (x, otro = GENERICO) => (no() ? pub(otro) : x), cuantos: n => (no() ? pub('•') : n), tono: c => (no() ? pub('') : pub(c)), // el color también dice si subió o bajó
    // Mismo orden siempre: ordenar por monto diría cuál es la cuenta más grande
    orden: (l, por, neutro) => [...l].sort(no() ? (a, b) => (neutro(a) < neutro(b) ? -1 : 1) : por),
    // El dibujo de una gráfica es el dato. Oculta, ni siquiera se calcula
    grafica: dibuja => (no() ? new Html('<div class="tapada" role="img" aria-label="Gráfica oculta"></div>') : dibuja()), nombre: (x, i, que = 'Cuenta') => (no() ? pub(`${que} ${i + 1}`) : x)
  };
}
// Para integrarlo en pantallas que todavía no usan html`…`: copia un texto quitando todo lo que parezca dato
export const tapa = t => String(t ?? '').replace(/(?:[−–-]\s*)?(?:(?:us|mx|ca)?\$|€|£|\b(?:usd|mxn|eur)\b\s*)?\s*\d[\d.,]*\s*(?:%|(?:k|m|mil|millones|mdp|pesos|d[oó]lares|usd|mxn)\b)?/gi, m => (/^\s/.test(m) ? ' ' : '') + OCULTO + (/\s$/.test(m) ? ' ' : ''));
