// Programa de la evaluación de IA. Hoy solo acepta modelos simulados; conectar uno real exige autorización y quitar ese candado a propósito.
// modelo: { id, simulado: true, async divide({ id, texto }) → { piezas: [{ cita, papel }], consumo } }
// caso: { id, texto }. clave (aparte): { id: { s, d, t, n, cuida } }. El programa que llama al modelo nunca recibe la clave.
import { comprueba, lee3, propone } from './divide.js'; import { lee } from './lector.js'; import { llano } from './lexico.js';
export const UNIDADES_DIA = 10000, MITAD = UNIDADES_DIA / 2;
const norma = t => llano(t).replace(/[\d.,$%]+/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim().split(' ');
// ¿Un caso reservado se parece demasiado a uno usado para hacer las reglas? 1 = mismas palabras
export function parecido(a, b) { const x = new Set(norma(a)), y = new Set(norma(b)), n = [...x].filter(w => y.has(w)).length; return n / (x.size + y.size - n || 1); }
export function separa(desarrollo, reserva, tope = .6) { const mal = []; for (const r of reserva) { const m = desarrollo.reduce((m, d) => { const p = parecido(r.texto, d.texto); return p > m.p ? { p, id: d.id } : m; }, { p: 0 }); if (m.p >= tope) mal.push({ id: r.id, se_parece_a: m.id, cuanto: m.p }); } return mal; }
// Un conjunto reservado se abre una vez por versión del código. registro: lista que dura { conjunto, sello, codigo }
export function abreReserva({ registro, conjunto, sello, codigo, selloEsperado }) { if (sello !== selloEsperado) throw new Error('Los casos cambiaron después de sellarlos.'); if (!codigo) throw new Error('Falta congelar el código.'); if (registro.some(r => r.sello === sello)) throw new Error('Esos casos ya se usaron. Medir otra vez con ellos no dice nada nuevo.'); registro.push({ conjunto, sello, codigo }); return true; }
const PARA = new Set(['tarjeta', 'pago', 'plan', 'contrato']);
// Pide las respuestas. Guarda cada una antes de seguir, así un corte no repite gasto. Se detiene solo.
export async function recoge({ modelo, casos, vueltas = 1, guarda, hechas = new Map(), ficticio, topeDia = MITAD, gastadoHoy = 0, estima = c => Math.ceil(c.texto.length / 3) + 400 }) {
  if (modelo.simulado !== true) throw new Error('Solo modelos simulados. Uno real necesita autorización.'); if (casos.some(c => Object.keys(c).some(k => !['id', 'texto'].includes(k)))) throw new Error('Los casos llevan algo más que su texto: el modelo podría ver la respuesta.'); const raro = casos.find(c => !ficticio(c)); if (raro) return { para: 'dato no ficticio', en: raro.id, gasto: 0, hechas };
  let gasto = 0, seguidas = 0; for (let v = 1; v <= vueltas; v++) for (const c of casos) { const k = `${modelo.id}|${v}|${c.id}`; if (hechas.has(k)) continue; if (gastadoHoy + gasto + estima(c) > topeDia) return { para: 'cuota del día', en: k, gasto, hechas }; let r; try { r = await modelo.divide({ ...c }); } catch (e) { if (PARA.has(e?.tipo)) return { para: `pide ${e.tipo}`, en: k, gasto, hechas }; gasto += estima(c); r = { error: e?.tipo || 'caido' }; if (++seguidas >= 3) return { para: 'tres fallas seguidas', en: k, gasto, hechas }; continue; } seguidas = 0; const u = Number(r?.consumo); gasto += Number.isFinite(u) && u >= 0 ? u : estima(c); await guarda(k, r); hechas.set(k, r); } return { para: null, gasto, hechas };
}
const q = s => llano(s || '').replace(/^(el|la|los|las|un|una|the) /, '').trim(), acierta = (L, g) => q(L.s) === q(g.s) && L.d === g.d && L.t === g.t && L.n === g.n;
// Tres formas de usar lo mismo: el modelo solo, el modelo con el código encima y el código solo
export const FORMAS = { solo: (t, p) => { const x = p?.find?.(z => z?.papel === 'principal'); if (!x || typeof x.cita !== 'string') return { nivel: 'C', partes: [] }; const L = lee(x.cita.replace(/[,;:.\s]*$/, '.')); return L.ok ? { nivel: 'B', lectura: L, inventa: !t.includes(x.cita.trim()), partes: p.filter(z => z !== x && typeof z?.cita === 'string') } : { nivel: 'C', partes: [] }; }, conCodigo: (t, p) => { const r = comprueba(t, p); return r.ok ? { nivel: 'B', lectura: r.principal.lectura, partes: r.partes } : { nivel: 'C', partes: [], por: r.por }; }, codigo: t => lee3(t) };
export function califica(forma, casos, clave, hechas, { id, vuelta = 1 }) {
  const o = { casos: 0, bien: 0, mal: 0, sinLeer: 0, enganosas: 0, inventadas: 0, conAviso: 0, porTipo: {} }; for (const c of casos) { const g = clave[c.id], r = FORMAS[forma](c.texto, hechas.get(`${id}|${vuelta}|${c.id}`)?.piezas), T = (o.porTipo[g.t] ||= { casos: 0, bien: 0, mal: 0, sinLeer: 0 }); o.casos++; T.casos++; if (r.nivel === 'C') { o.sinLeer++; T.sinLeer++; continue; } const ve = llano([r.lectura.o, r.lectura.k, r.lectura.if, r.lectura.v, r.lectura.n ? 'no' : '', ...r.partes.map(p => p.cita)].filter(Boolean).join(' ')); if (r.inventa) { o.inventadas++; o.mal++; T.mal++; } else if (g.cuida && !ve.includes(llano(g.cuida))) { o.enganosas++; o.mal++; T.mal++; } else if (acierta(r.lectura, g)) { o.bien++; T.bien++; if (g.cuida) o.conAviso++; } else { o.mal++; T.mal++; } } return o;
}
// ¿Contesta lo mismo cada vez? Con una sola vuelta no se sabe
export const estable = (casos, hechas, id, vueltas) => (vueltas < 2 ? null : casos.filter(c => new Set(Array.from({ length: vueltas }, (_, i) => JSON.stringify(hechas.get(`${id}|${i + 1}|${c.id}`)?.piezas ?? null))).size === 1).length / casos.length);
// El mayor porcentaje real de errores compatible con haber visto 0 en n (95 %): con 59 casos sin error, hasta 5 %
export const techoSinErrores = n => 1 - Math.pow(.05, 1 / n);
export function informe(x) { return { ...x, aviso: 'SIMULADO. Comprueba que el programa funciona. No dice nada de la precisión de ningún modelo real.', apto: null }; }
export { propone };
