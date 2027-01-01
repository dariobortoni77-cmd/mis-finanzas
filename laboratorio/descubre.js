// Descubrimiento: de miles de empresas, cuáles vale la pena investigar esta semana y por qué. No dice si comprar, no da calificación ni precio objetivo: eso es de otra etapa.
// Tres etapas separadas. 1) descubrir: aquí. 2) investigar: produce una ficha con evidencia. 3) evaluar: valoracion.js y el riesgo de la cartera. Cada una recibe solo lo que la anterior declara.
// Entrada de cada pasada (solo lo nuevo): { d, empresas: [{ id, emisor, sector, precio, volumen }] vivas, reportes: [{ id, fin, pub, ventas, operacion, v }], eventos: [{ id, d, tipo, ref }] }. volumen: dinero operado al día, en pesos
import { canon, sha256 } from '../js/diario.js';
const med = l => { if (!l.length) return null; const s = Float64Array.from(l).sort(), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }, mad = (l, m) => (med(l.map(x => Math.abs(x - m))) || 0) * 1.4826 || null;
export const MOTIVOS = { ventas: 'Sus ventas cambiaron de ritmo, comparado con su propio pasado y su sector', margen: 'Su margen cambió, comparado con su propio pasado y su sector', evento: 'Hubo un acontecimiento de la empresa', sector: 'Su sector completo está cambiando y ella se mueve con él', vuelta: 'Le toca revisión general: hace tiempo que no se mira' };
export const AJUSTES = {
  capacidad: 40,        // investigaciones por pasada: lo decide tu tiempo y presupuesto, no el mercado
  control: .1,          // parte escogida al azar, para saber si los motivos sirven más que la suerte
  posicion: 1e5, participa: .01, dias: 1, // de aquí sale la liquidez mínima: lo que piensas invertir ÷ la parte del mercado que aceptas ser ÷ los días para salir
  minimo: 50, maximo: 200, quieto: 91, // lista de vigilancia: tamaño y días sin motivos nuevos para salir
  reabre: 180,          // días para volver a investigar el mismo motivo sin evidencia nueva
  previos: 4, seguidos: 2, importa: ['contrato', 'directivo', 'emision', 'litigio'],
};
export const liquidez = a => a.posicion / a.participa / a.dias;
export const nuevo = (ajustes = {}) => ({ a: { ...AJUSTES, ...ajustes }, d: null, rep: new Map(), sen: new Map(), hecho: new Map(), mirada: new Map(), lista: new Map(), vistos: new Set(), cuenta: { pasadas: 0, recalculadas: 0, reportes: 0, repetidos: 0, conError: 0 } });
const buena = r => r && Number.isFinite(r.ventas) && r.ventas > 0 && Number.isFinite(r.operacion) && r.pub >= r.fin;

// Recalcula una empresa. Solo se llama si llegó algo nuevo de ella
function senales(l, a) {
  const n = l.length, k = a.seguidos; if (n < a.previos + k + 1) return null; const g = [], m = l.map(r => r.operacion / r.ventas); for (let i = 1; i < n; i++) g.push(Math.log(l[i].ventas / l[i - 1].ventas)); const dif = x => { const u = x.slice(-k), p = x.slice(Math.max(0, x.length - k - 8), -k); return u.reduce((t, y) => t + y, 0) / k - med(p); }; return { fin: l[n - 1].fin, ventas: dif(g), margen: dif(m), crece: g.slice(-k).reduce((t, y) => t + y, 0) / k };
}
// Una pasada. Devuelve qué investigar, en orden de turno (no de mérito). azar: () => 0..1, para la parte al azar
export function pasa(E, entra, azar) {
  const { a } = E, { d } = entra; if (E.d != null && !(d > E.d)) throw new Error('Esa pasada ya se hizo o es anterior.'); const viva = new Map(entra.empresas.map(x => [x.id, x])), toca = new Set(), min = liquidez(a), errores = [];
  for (const r of entra.reportes) { if (r.pub > d) throw new Error('Un reporte del futuro.'); if (!buena(r)) { E.cuenta.conError++; errores.push({ id: r.id, por: 'reporte incompleto o imposible' }); continue; } const l = E.rep.get(r.id) || [], j = l.findIndex(x => x.fin === r.fin), v = r.v || 1; if (j >= 0 && (l[j].v || 1) >= v) { E.cuenta.repetidos++; continue; } const y = { fin: r.fin, pub: r.pub, ventas: r.ventas, operacion: r.operacion, v }; j >= 0 ? (l[j] = y) : l.push(y); l.sort((p, q) => p.fin - q.fin); if (l.length > 24) l.shift(); E.rep.set(r.id, l); toca.add(r.id); E.cuenta.reportes++; }
  for (const id of toca) { const s = senales(E.rep.get(id), a); E.cuenta.recalculadas++; s ? E.sen.set(id, s) : E.sen.delete(id); }
  // Comparación con su sector: mediana y dispersión robusta. Los sectores chicos usan la de todos
  const ref = {}, sirve = x => x.precio > 0 && x.volumen >= min, pob = entra.empresas.filter(x => E.sen.has(x.id)); for (const q of ['ventas', 'margen', 'crece']) { const todo = pob.map(x => E.sen.get(x.id)[q]), m0 = med(todo) ?? 0, s0 = mad(todo, m0) || 1, g = new Map(); for (const x of pob) (g.get(x.sector) || g.set(x.sector, []).get(x.sector)).push(E.sen.get(x.id)[q]); ref[q] = { m0, s0, n: todo.length, de: new Map([...g].map(([k, l]) => { const m = l.length >= 20 ? med(l) : m0; return [k, { m, s: (l.length >= 20 && mad(l, m)) || s0, n: l.length }]; })) }; }
  const z = (q, x) => { const r = ref[q].de.get(x.sector); return (E.sen.get(x.id)[q] - r.m) / r.s; }, colas = Object.fromEntries(Object.keys(MOTIVOS).map(k => [k, []])), libre = (x, motivo, ev) => { const h = E.hecho.get(x.emisor + '|' + motivo); return !h || (h.ev !== ev && d - h.d >= (motivo === 'evento' ? 0 : 28)) || d - h.d >= a.reabre; };
  const pon = (x, motivo, orden, evidencia) => { const ev = sha256(canon(evidencia)).slice(0, 16); if (libre(x, motivo, ev)) colas[motivo].push({ x, orden, evidencia, ev }); };
  const aptas = entra.empresas.filter(sirve); for (const id of toca) { const x = viva.get(id); if (!x || !sirve(x) || !E.sen.has(id)) continue; const s = E.sen.get(id); for (const q of ['ventas', 'margen']) { const y = z(q, x); pon(x, q, Math.abs(y), { fin: s.fin, cambio: +s[q].toFixed(4), rareza: +y.toFixed(1), sentido: y > 0 ? 'mejora' : 'empeora' }); } }
  for (const e of entra.eventos) { const x = viva.get(e.id); if (!x || !sirve(x) || !a.importa.includes(e.tipo) || E.vistos.has(e.ref)) continue; E.vistos.add(e.ref); pon(x, 'evento', e.d, { tipo: e.tipo, ref: e.ref, d: e.d }); }
  // Sector: su mediana contra la de los demás, medida en errores de la propia mediana. Se informa aparte y propone a las que ya crecen con él
  const tend = [...ref.crece.de].map(([k, r]) => ({ sector: k, empresas: r.n, rareza: r.n >= 20 ? (r.m - ref.crece.m0) / (1.2533 * r.s / Math.sqrt(r.n)) : 0, crece: r.m })).filter(t => Math.abs(t.rareza) > 4); const ts = new Set(tend.map(t => t.sector)); for (const x of aptas) if (ts.has(x.sector) && toca.has(x.id) && E.sen.has(x.id)) pon(x, 'sector', Math.abs(z('crece', x)), { sector: x.sector, fin: E.sen.get(x.id).fin });
  for (const x of aptas) if (!E.mirada.has(x.emisor) || d - E.mirada.get(x.emisor) > a.reabre) pon(x, 'vuelta', d - (E.mirada.get(x.emisor) ?? -1e6), { desde: E.mirada.get(x.emisor) ?? null });
  for (const k in colas) colas[k].sort((p, q) => q.orden - p.orden || (p.x.id < q.x.id ? -1 : 1));
  // Por turnos entre motivos: no hay pesos entre ellos porque nada los justifica todavía. La misma empresa (aunque tenga varias series) sale una vez, con todos sus motivos
  const sale = new Map(), anota = (c, motivo) => { const h = sale.get(c.x.emisor); E.hecho.set(c.x.emisor + '|' + motivo, { d, ev: c.ev }); if (h) { h.motivos.push({ motivo, ...c.evidencia }); return false; } sale.set(c.x.emisor, { id: c.x.id, emisor: c.x.emisor, d, motivos: [{ motivo, ...c.evidencia }] }); return true; }, nAzar = Math.round(a.capacidad * a.control), cupo = a.capacidad - nAzar;
  const turno = Object.keys(MOTIVOS), ix = Object.fromEntries(turno.map(k => [k, 0])); for (let vacias = 0, t = 0; sale.size < cupo && vacias < turno.length; t++) { const k = turno[t % turno.length], c = colas[k][ix[k]++]; if (!c) { vacias++; continue; } vacias = 0; anota(c, k); }
  const resto = aptas.filter(x => !sale.has(x.emisor)); for (let k = 0; k < nAzar && resto.length; k++) { const [x] = resto.splice(Math.floor(azar() * resto.length), 1); if (sale.has(x.emisor)) { k--; continue; } sale.set(x.emisor, { id: x.id, emisor: x.emisor, d, motivos: [{ motivo: 'azar' }] }); }
  const out = [...sale.values()]; for (const o of out) E.mirada.set(o.emisor, d); vigila(E, entra, out, aptas); E.d = d; E.cuenta.pasadas++;
  return { investigar: out, pendientes: Object.fromEntries(turno.map(k => [k, Math.max(0, colas[k].length - ix[k])])), sectores: tend, aptas: aptas.length, sinLiquidez: entra.empresas.length - aptas.length, sinHistoria: aptas.filter(x => !E.sen.has(x.id)).length, errores };
}
// Lista de vigilancia: lo tuyo siempre; lo demás entra con un motivo y sale cuando pasa mucho tiempo sin motivos nuevos. Si sobra gente, sale lo más quieto. Estar en la lista no es una recomendación
function vigila(E, { d, empresas, tengo = [] }, out, aptas) {
  const { a, lista } = E, vivas = new Set(empresas.map(x => x.id)), ok = new Set(aptas.map(x => x.id)), mia = new Set(tengo); for (const id of tengo) if (!lista.has(id)) lista.set(id, { entra: d, motivo: d, por: 'tuya' }); for (const o of out) { const fuerte = o.motivos.some(m => !['vuelta', 'azar'].includes(m.motivo)); if (fuerte) { const y = lista.get(o.id); lista.set(o.id, { entra: y?.entra ?? d, motivo: d, por: o.motivos[0].motivo }); } }
  const quieto = () => [...lista].filter(([id]) => !mia.has(id)).sort((p, q) => p[1].motivo - q[1].motivo || (p[0] < q[0] ? -1 : 1)); for (const [id, y] of quieto()) if (!vivas.has(id) || !ok.has(id) || (d - y.motivo > a.quieto && lista.size > a.minimo)) lista.delete(id); for (const [id] of quieto()) { if (lista.size <= a.maximo) break; lista.delete(id); }
  for (const o of out) { if (lista.size >= a.minimo) break; if (!lista.has(o.id)) lista.set(o.id, { entra: d, motivo: d, por: 'revision' }); }
}
