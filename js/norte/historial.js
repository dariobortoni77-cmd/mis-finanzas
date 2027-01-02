// Lo que ha pasado, sin dibujo: movimientos, cambios que se pueden deshacer y preguntas con reglas (sin IA ni internet).
import * as C from '../core.js';
import { traza } from '../situacion/centro.js';
import { deshace as quita } from '../situacion/cambios.js';
import { answer } from '../insights.js';
// Lo que tenías al empezar no es un movimiento
export function movimientos(s, { busca = '', max = 60 } = {}) {
  const q = C.normTxt(busca), nom = new Map(s.accounts.map(a => [a.id, a.name])), l = C.liveTx(s).filter(t => t.kind !== 'posicion' && !/^inicial/.test(t.sub || '')).filter(t => !q || C.normTxt(`${t.desc || ''} ${t.cat || ''} ${nom.get(t.acc)}`).includes(q)).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
  return { total: l.length, lista: l.slice(0, max).map(t => ({ id: t.id, tipo: t.kind, texto: t.desc || t.cat || t.ticker || C.KIND_LABEL[t.kind], fecha: t.date, cuenta: nom.get(t.acc) || '', destino: t.to ? nom.get(t.to) || '' : null, monto: t.kind === 'gasto' ? -t.amt : t.amt || t.usd })) };
}
// El punto de partida se deshace desde su propia pantalla, no desde una lista
export const cambios = (s, { acc = null, max = 60 } = {}) => traza(s, acc, max).map(x => ({ id: x.id, at: x.at, texto: x.texto, deshecho: x.deshecho, puede: x.puede && !(acc ? ['foto_inicial'] : ['foto_inicial', 'inicio']).includes(x.accion) }));
export const deshace = (s, dev, id, { confirmado = false } = {}) => (confirmado ? quita(s, dev, id) : { errs: ['Falta tu confirmación.'] });
export function responde(s, pregunta) { const no = { title: 'No supe responder eso.' }; try { const r = answer(s, pregunta) || no; return { titulo: r.title, lineas: r.lines || [] }; } catch (e) { return { titulo: no.title, lineas: [] }; } }
