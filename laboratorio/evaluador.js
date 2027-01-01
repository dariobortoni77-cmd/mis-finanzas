// Laboratorio para juzgar estrategias sobre muchas empresas. Simula con costos, separa el tiempo y no deja concluir de más. No contiene ninguna estrategia recomendada.
// Para una sola cartera con contabilidad completa ya existe js/motores/laboratorio.js. Este se ocupa de lo que aquel no cubre: universos grandes, liquidez, deslistadas, varias estrategias a la vez y periodos reservados.
import { vista, MES } from './mercado.js';
import { canon, hashOf, intact, sha256 } from '../js/diario.js';
import * as E from './estadistica.js';
// Costos de referencia del simulador, todos supuestos y todos editables. comision: por operación. El diferencial de cada empresa viene de los datos. impacto: raíz de la parte del volumen que ocupa la orden
export const COSTOS = { comision: .0029, impacto: 1, participa: .05, retencion: .1, recuperaQuiebra: null };
const sum = (l, f = x => x) => l.reduce((t, x) => t + f(x), 0);

// estrategia: (V, { tengo }) => [[i, peso]] con pesos que suman 1 o menos. Decide al cierre del día d y se ejecuta al cierre de d + 1
// trampas: para medir cuánto engaña cada error. Nunca se usan al evaluar
export function simula(m, estrategia, { desde = 252, hasta = m.T - 2, cada = MES, capital = 1e6, costos = {}, trampas = {}, meses = MES } = {}) {
  const K = { ...COSTOS, ...costos }, q = new Map(), marcas = [], ops = { compras: 0, ventas: 0, recortadas: 0, costo: 0, deslistadas: 0, girado: 0 }, T = trampas; let caja = capital, pend = null, previo = null, prevD = desde; const px = (i, t) => { for (let k = t; k > t - 10 && k >= 0; k--) { const v = m.px[i * m.T + k]; if (!Number.isNaN(v)) return v; } return null; };
  const vale = t => { let v = caja; for (const [i, n] of q) v += n * (px(i, t) || 0) * m.fx[t]; return v; };
  const ejecuta = t => {
      const total = vale(t), meta = new Map(pend.w.map(([i, w]) => [i, w * total / (px(i, t) * m.fx[t] || NaN)])), l = [...new Set([...q.keys(), ...meta.keys()])].map(i => [i, (meta.get(i) || 0) - (q.get(i) || 0)]).filter(([i, n]) => Number.isFinite(n) && Math.abs(n) > 1e-9 && m.E[i].fin >= t).sort((a, b) => a[1] - b[1]);
      for (let [i, n] of l) {
        const x = m.E[i], p = px(i, t) * m.fx[t], adv = pend.vol(i) * m.fx[t]; if (!(p > 0)) continue; if (!T.sinCostos) { const tope = K.participa * (adv || 0) / p; if (Math.abs(n) > tope) { n = Math.sign(n) * tope; ops.recortadas++; } if (!(Math.abs(n) > 0)) continue; }
        const c = T.sinCostos ? 0 : K.comision + x.dif / 2 + K.impacto * x.vol / Math.sqrt(252) * Math.sqrt(Math.abs(n) * p / adv); if (n > 0) { n = Math.min(n, caja / (p * (1 + c))); if (!(n > 0)) continue; } caja -= n * p + Math.abs(n) * p * c; ops.costo += Math.abs(n) * p * c; ops.girado += Math.abs(n) * p; ops[n > 0 ? 'compras' : 'ventas']++; const z = (q.get(i) || 0) + n; z > 1e-9 ? q.set(i, z) : q.delete(i);
      } pend = null;
  };
  for (let t = desde; t <= hasta; t++) {
    caja *= 1 + m.cetes[t] * .8 / 252; // el efectivo gana CETES menos impuesto y comisión: supuesto
    for (const [i, n] of [...q]) { const x = m.E[i]; for (const s of x.split) if (s.t === t) q.set(i, q.get(i) * s.razon); for (const d of x.div) if (d.t === t) caja += n * d.monto * m.fx[t] * (T.sinCostos ? 1 : 1 - K.retencion); if (x.muerte && x.muerte.t === t) { const p = T.sinDeslistado ? px(i, t) : x.muerte.recupera; caja += q.get(i) * p * m.fx[t]; q.delete(i); ops.deslistadas++; } }
    if (pend && t === pend.t) ejecuta(t);
    if ((t - desde) % cada === 0 && t < hasta) { const V = vista(m, t, { futuro: !!T.futuro }), W = { ...V, viva: T.supervivencia ? i => V.viva(i) && !m.E[i].muerte : V.viva, cambio: T.sinDivisiones ? V.sinCorregir : V.cambio }; const w = estrategia(W, { tengo: [...q.keys()] }); if (sum(w, x => x[1]) > 1 + 1e-9 || w.some(x => !(x[1] >= 0))) throw new Error('Pesos imposibles.'); pend = { t: T.mismoCierre ? t : t + 1, w, vol: i => V.volumen(i) ?? 0 }; if (T.mismoCierre) ejecuta(t); }
    if ((t - desde) % meses === 0) { const v = vale(t); if (previo != null) marcas.push({ t, desde: prevD, r: v / previo - 1, indice: m.ind[t] * m.fx[t] / (m.ind[prevD] * m.fx[prevD]) - 1, cetes: sum([...m.cetes.subarray(prevD + 1, t + 1)]) / 252 * .8, inflacion: m.inpc[t] / m.inpc[prevD] - 1, dolar: m.fx[t] / m.fx[prevD] - 1, etapa: mayoria(m.etapa.subarray(prevD, t)) }); previo = v; prevD = t; }
  } return { marcas, ops: { ...ops, rotacion: ops.girado / 2 / capital / ((hasta - desde) / 252) }, final: previo };
}
const mayoria = l => { const c = [0, 0, 0]; for (const x of l) c[x]++; return c.indexOf(Math.max(...c)); };
export const ETAPAS = ['alcista', 'bajista', 'lateral'];

// ---------- Tiempo ----------
// Desarrollo primero, reserva al final y un hueco en medio tan largo como lo que tarda en conocerse el resultado de una decisión
export function parte(n, { reserva, hueco = 1 }) { if (!(reserva > 0) || n - reserva - hueco < 2) return null; return { desarrollo: [0, n - reserva - hueco], reserva: [n - reserva, n] }; }
// Camina hacia adelante: con lo anterior elige, con lo siguiente se mide. M[estrategia][periodo]
export function camina(M, { aprende, prueba, hueco = 1, elige = r => E.sharpe(r) ?? -Infinity }) { const T = M[0].length, r = [], pasos = []; for (let a = aprende + hueco; a + 1 <= T; a += prueba) { const ini = a - hueco - aprende, s = M.map(x => elige(x.slice(ini, a - hueco))), k = s.indexOf(Math.max(...s)), fin = Math.min(T, a + prueba); r.push(...M[k].slice(a, fin)); pasos.push({ de: ini, a: a - hueco, prueba: [a, fin], elegida: k }); } return { r, pasos, cambios: pasos.filter((p, i) => i && p.elegida !== pasos[i - 1].elegida).length }; }

// ---------- Protocolo: se escribe antes y solo crece ----------
// util: la ventaja anual más chica que te importaría, ya neta de costos. alfa y potencia se fijan aquí, no después de ver. La reserva se abre una sola vez
export const nuevo = () => ({ log: [] });
const agrega = (L, x) => { const e = JSON.parse(JSON.stringify({ n: L.log.length + 1, prev: L.log.at(-1)?.hash || null, ...x })); e.hash = hashOf(e); L.log.push(e); return e; }, de = (L, tipo) => L.log.filter(e => e.tipo === tipo);
export const intacto = L => L.log.every((e, i) => intact(e) && e.n === i + 1 && e.prev === (L.log[i - 1]?.hash || null));
export function protocolo(L, { fecha, hipotesis, contra, util, alfa = .05, potencia = .8, porAnio = 12, reserva, hueco = 1, maxSobreajuste = .1 }) { if (de(L, 'protocolo').length) throw new Error('El protocolo ya está escrito. Cambiarlo es empezar otro laboratorio.'); for (const [k, v] of Object.entries({ hipotesis, contra, fecha })) if (!String(v || '').trim()) throw new Error('Falta ' + k + '.'); if (!(util > 0) || !(reserva > 1)) throw new Error('Falta la ventaja mínima útil o el periodo reservado.'); return agrega(L, { tipo: 'protocolo', fecha, hipotesis, contra, util, alfa, potencia, porAnio, reserva, hueco, maxSobreajuste }); }
// Cada variante probada se anota, también las malas y las que fallaron. r: diferencia neta contra la referencia, SOLO del desarrollo
export function intento(L, { id, regla, r, fallo = null }) { const P = de(L, 'protocolo')[0]; if (!P) throw new Error('Primero se escribe el protocolo.'); if (de(L, 'reserva').length) throw new Error('La reserva ya se abrió: no se pueden agregar intentos.'); if (de(L, 'intento').some(x => x.id === id)) throw new Error('Ese intento ya existe.'); return agrega(L, { tipo: 'intento', id, regla: sha256(canon(regla)), r: fallo ? null : r, fallo }); }
// Qué se puede decir con el desarrollo
export function examina(L) {
  const P = de(L, 'protocolo')[0], I = de(L, 'intento'), ok = I.filter(x => x.r), out = { intentos: I.length, fallidos: I.length - ok.length }; if (!ok.length) return { ...out, estado: 'sinDatos' }; const n = Math.min(...ok.map(x => x.r.length)), M = ok.map(x => x.r.slice(0, n)), s = M.map(r => E.sharpe(r) ?? 0), k = s.indexOf(Math.max(...s)), r = M[k], v = ok.length > 1 ? E.varias(M, { repite: 1000 }) : { p: [1 - E.fi(E.media(r) / E.errorMedia(r))] }, hacen = E.periodos(P.util / P.porAnio, r, { alfa: P.alfa, potencia: P.potencia });
  const o = { ...out, id: ok[k].id, periodos: n, anual: E.media(r) * P.porAnio, p: v.p[k], dsr: ok.length > 1 ? E.dsr(r, s) : E.psr(r), sobreajuste: ok.length > 1 ? E.sobreajuste(M) : null, hacenFalta: hacen, alcanza: n >= hacen, reservaAlcanza: P.reserva >= hacen };
  return { ...o, estado: o.p < P.alfa && o.dsr > 1 - P.alfa && (!o.sobreajuste || o.sobreajuste.pbo <= P.maxSobreajuste) ? 'candidata' : o.alcanza ? 'noAporta' : 'noSeSabe' };
}
// Abre la reserva una vez, para UNA estrategia que ya pasó el desarrollo
export function abreReserva(L, { id, r }) { const P = de(L, 'protocolo')[0], x = examina(L); if (!intacto(L)) throw new Error('El registro fue modificado.'); if (de(L, 'reserva').length) throw new Error('La reserva ya se usó: volver a mirarla la convierte en desarrollo.'); if (x.estado !== 'candidata' || x.id !== id) throw new Error('Solo se abre para la candidata que pasó el desarrollo.'); if (r.length !== P.reserva) throw new Error('La reserva no mide lo que dice el protocolo.'); agrega(L, { tipo: 'reserva', id, r }); return veredicto(L); }
// Resultados de verdad, después de escribir el protocolo. Solo estos no pudieron influir en la regla
export function adelante(L, { id, desde, r }) { const P = de(L, 'protocolo')[0]; if (!(desde > P.fecha)) throw new Error('Hacia adelante empieza después del protocolo.'); return agrega(L, { tipo: 'adelante', id, desde, r }); }
export const NIVEL = { sinDatos: 'Sin datos', noSeSabe: 'No se distingue de la suerte', noAporta: 'Con estos datos, no muestra una ventaja que te importe', candidata: 'Pasó el desarrollo. Falta la reserva', noConfirmada: 'Se cayó en la reserva', historica: 'Evidencia histórica: la reserva la confirma. No es prueba hacia adelante', adelante: 'Evidencia hacia adelante, con los límites que se indican' };
export function veredicto(L) {
  const P = de(L, 'protocolo')[0], x = examina(L), z = de(L, 'reserva')[0], A = de(L, 'adelante').filter(a => a.id === z?.id), juzga = r => { const [a, b] = E.intervalo(r, { nivel: 1 - 2 * P.alfa }); return { periodos: r.length, anual: E.media(r) * P.porAnio, entre: [a * P.porAnio, b * P.porAnio], hacenFalta: E.periodos(P.util / P.porAnio, r, P) }; }; if (!intacto(L)) return { estado: 'invalida', texto: 'El registro fue modificado.' }; if (!z) return { ...x, texto: NIVEL[x.estado] };
  const res = juzga(z.r), ad = A.length ? juzga(A.flatMap(a => a.r)) : null, si = j => j && j.entre[0] > 0, estado = !si(res) ? 'noConfirmada' : ad && ad.periodos >= ad.hacenFalta && si(ad) ? 'adelante' : 'historica'; return { estado, texto: NIVEL[estado], desarrollo: x, reserva: res, adelante: ad };
}
// Cómo le fue en cada etapa. Se informa; no se usa para aprobar: partir la muestra deja muy pocos meses en cada una
export const porEtapa = marcas => ETAPAS.map((nombre, k) => { const l = marcas.filter(x => x.etapa === k); return { nombre, meses: l.length, contraIndice: l.length ? E.media(l.map(x => x.r - x.indice)) * 12 : null, error: l.length > 2 ? E.errorMedia(l.map(x => x.r - x.indice)) * 12 : null }; });
// Real: quita la inflación. Separa cuánto vino del dólar
export const real = marcas => { const k = f => marcas.reduce((t, x) => t * f(x), 1), a = marcas.length / 12; return { nominal: k(x => 1 + x.r) ** (1 / a) - 1, real: k(x => (1 + x.r) / (1 + x.inflacion)) ** (1 / a) - 1, enDolares: k(x => (1 + x.r) / (1 + x.dolar)) ** (1 / a) - 1, indice: k(x => 1 + x.indice) ** (1 / a) - 1, cetes: k(x => 1 + x.cetes) ** (1 / a) - 1 }; };
