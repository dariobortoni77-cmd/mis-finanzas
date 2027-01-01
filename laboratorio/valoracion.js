// Métodos de valoración. Prototipo con empresas ficticias: no recomienda nada y no dice «barato» ni «caro».
// Cada resultado trae { ok, valor (por acción), pasos, avisos, faltan, metodo, entrada, supuestos, huella }: con eso se puede repetir la cuenta.
// Un dato ausente nunca se vuelve cero. Un supuesto nunca se pone solo: si falta, no hay resultado.
import { canon, sha256 } from '../js/diario.js';
const num = x => typeof x === 'number' && Number.isFinite(x), suma = l => l.reduce((a, b) => a + b, 0), mediana = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
const METODOS = new Map(), VERSION = 1;
// f(e, s) => { valor, pasos, avisos } o { por }. pide: lo que tiene que venir
function metodo(id, { e: pideE = [], s: pideS = [] }, f) {
  const g = (e, s = {}) => {
    const base = { metodo: id, version: VERSION, entrada: structuredClone(e), supuestos: structuredClone(s) }, faltan = [...pideE.filter(k => !num(e[k])).map(k => 'dato: ' + k), ...pideS.filter(k => !num(s[k])).map(k => 'supuesto: ' + k)];
    const r = faltan.length ? { por: 'Faltan datos o supuestos.' } : f(e, s), ok = !r.por && num(r.valor), o = { ok, valor: ok ? r.valor : null, ...(ok ? {} : { por: r.por || 'La cuenta no da un número.' }), pasos: r.pasos || {}, avisos: r.avisos || [], faltan: [...faltan, ...(r.faltan || [])], ...base };
    o.huella = sha256(canon({ ...base, valor: o.valor, por: o.por || null })); return o;
  }; METODOS.set(id, g); return g;
}
export function reproduce(r) { const g = METODOS.get(r.metodo); if (!g || r.version !== VERSION) return { ok: false, por: 'Ese método o versión ya no existe.' }; const x = g(r.entrada, r.supuestos); return { ok: x.huella === r.huella, antes: r.valor, ahora: x.valor }; }

// ---------- Flujo de efectivo descontado ----------
// e: ventas, margen (operación), acciones (ya con dilución), deuda, efectivo; perdidas (fiscales por usar), otros (minoritarios y preferentes)
// s: anios, crece, creceFinal, margenFinal, impuesto, ventasPorCapital, costo (WACC), roicFinal; quiebra (probabilidad) y recupera (por acción) si aplica
export const flujo = metodo('flujo', { e: ['ventas', 'margen', 'acciones', 'deuda', 'efectivo'], s: ['anios', 'crece', 'creceFinal', 'margenFinal', 'impuesto', 'ventasPorCapital', 'costo', 'roicFinal'] }, (e, s) => {
  if (!(e.acciones > 0)) return { por: 'Sin acciones no hay valor por acción.' }; if (!(e.ventas > 0)) return { por: 'Sin ventas no hay qué proyectar.' }; if (!(s.costo > s.creceFinal)) return { por: 'El crecimiento final debe ser menor que el costo del dinero: si no, el valor es infinito.' }; if (!(s.ventasPorCapital > 0) || !(s.roicFinal > 0) || !(s.anios >= 1)) return { por: 'Un supuesto no tiene sentido.' };
  const n = Math.round(s.anios), filas = [], avisos = []; let v = e.ventas, pv = 0, perdidas = e.perdidas || 0;
  for (let t = 1; t <= n; t++) {
    const k = n === 1 ? 1 : (t - 1) / (n - 1), g = s.crece + (s.creceFinal - s.crece) * k, m = e.margen + (s.margenFinal - e.margen) * t / n, v1 = v * (1 + g), op = v1 * m; let gravable = Math.max(0, op); if (op < 0) perdidas -= op; else { const u = Math.min(perdidas, gravable); perdidas -= u; gravable -= u; }
    const inv = (v1 - v) / s.ventasPorCapital, f = op - gravable * s.impuesto - inv, d = (1 + s.costo) ** -t; pv += f * d; filas.push({ t, ventas: v1, operacion: op, inversion: inv, flujo: f, presente: f * d }); v = v1;
  }
  const utilidad = v * (1 + s.creceFinal) * s.margenFinal * (1 - s.impuesto), final = utilidad * (1 - s.creceFinal / s.roicFinal) / (s.costo - s.creceFinal), finalPv = final * (1 + s.costo) ** -n, empresa = pv + finalPv, capital = empresa + e.efectivo - e.deuda - (e.otros || 0), q = s.quiebra || 0;
  if (s.roicFinal < s.creceFinal) avisos.push('Crecería más de lo que su rendimiento permite pagar: el valor final sale negativo.'); if (finalPv > .75 * empresa && empresa > 0) avisos.push(`${Math.round(finalPv / empresa * 100)} % del valor está después del año ${n}.`); if (capital < 0) avisos.push('La deuda supera el valor estimado del negocio: a los accionistas no les quedaría nada.'); if (s.margenFinal > e.margen && e.margen < 0) avisos.push('Depende de que deje de perder dinero.'); if (q && !num(s.recupera)) return { por: 'Con probabilidad de quiebra hay que decir cuánto se recuperaría.' };
  const sano = Math.max(0, capital) / e.acciones; return { valor: sano * (1 - q) + (s.recupera || 0) * q, avisos, pasos: { filas, presenteFlujos: pv, valorFinal: final, presenteFinal: finalPv, parteFinal: empresa ? finalPv / empresa : null, empresa, capital, sinQuiebra: sano } };
});

// ---------- DCF inverso: qué tendría que pasar para que el precio de hoy tenga sentido ----------
// Busca todas las soluciones. Crecer no siempre suma valor: puede no haber ninguna o haber dos
export const inverso = metodo('inverso', { e: ['precio'], s: ['desde', 'hasta'] }, (e, s) => {
  const x = s.busca || 'crece', f = v => { const r = flujo(e, { ...s, [x]: v }); return r.ok ? r.valor - e.precio : null; }, N = 400, l = []; if (!(e.precio > 0)) return { por: 'Falta el precio.' }; const faltan = flujo(e, { ...s, [x]: s.desde }).faltan; if (faltan.length) return { por: 'Faltan datos o supuestos.', faltan };
  let a = s.desde, fa = f(a); for (let i = 1; i <= N; i++) { const b = s.desde + (s.hasta - s.desde) * i / N, fb = f(b); if (fa != null && fb != null && (fb === 0 || fa * fb < 0)) { let lo = a, hi = b; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (f(m) * fa > 0) lo = m; else hi = m; } l.push((lo + hi) / 2); } a = b; fa = fb; }
  if (!l.length) return { por: `Ningún valor de ${x} entre ${s.desde} y ${s.hasta} explica el precio, con lo demás igual.` }; return { valor: l[0], pasos: { busca: x, soluciones: l }, avisos: l.length > 1 ? ['Hay más de una respuesta: el precio no alcanza para saber cuál.'] : [] };
});

// ---------- Múltiplos ----------
// e: { base (utilidad, flujo, ventas… de la empresa), deudaNeta, acciones, pares: [{ id, valor, base }] }. s.sobre: 'empresa' (EV) o 'capital' (P)
// Promedio armónico, como en Liu, Nissim y Thomas (2002). El rango sale de quitar un par a la vez, no de un porcentaje inventado
export const multiplos = metodo('multiplos', { e: ['base', 'acciones'] }, (e, s) => {
  if (!['empresa', 'capital'].includes(s.sobre)) return { por: 'Di si el múltiplo es sobre la empresa completa o sobre el capital.' }; if (s.sobre === 'empresa' && !num(e.deudaNeta)) return { por: 'Falta la deuda neta.', faltan: ['dato: deudaNeta'] }; if (!(e.acciones > 0)) return { por: 'Sin acciones no hay valor por acción.' };
  if (!(e.base > 0)) return { por: 'Con una base negativa o cero el múltiplo no significa nada. Usa otro método.' }; const l = (e.pares || []).filter(p => num(p.base) && num(p.valor) && p.base > 0 && p.valor > 0), fuera = (e.pares || []).filter(p => !l.includes(p)).map(p => p.id); if (l.length < 3) return { por: `Quedan ${l.length} empresas comparables; hacen falta 3 para poder quitar una y ver si cambia.` };
  const h = q => q.length / suma(q.map(p => p.base / p.valor)), a = m => (m * e.base - (s.sobre === 'empresa' ? e.deudaNeta : 0)) / e.acciones, m = h(l), sin = l.map((_, i) => a(h(l.filter((_, j) => j !== i)))), c = a(m), avisos = []; if (fuera.length) avisos.push(`Fuera por no tener una base positiva: ${fuera.join(', ')}. Los que quedan son los sanos del grupo.`); if (c < 0) avisos.push('La deuda supera el valor estimado del negocio.');
  return { valor: Math.max(0, c), avisos, pasos: { multiplo: m, usados: l.length, fuera, rango: [Math.max(0, Math.min(...sin)), Math.max(0, ...sin)], multiplos: l.map(p => [p.id, p.valor / p.base]) } };
});
// Contra su propia historia. e: { base, acciones, deudaNeta, precio, historia: [{ d, multiplo }] }
export const historica = metodo('historica', { e: ['base', 'acciones', 'deudaNeta', 'precio'] }, e => {
  if (!(e.base > 0)) return { por: 'Con una base negativa o cero el múltiplo no significa nada.' }; const l = (e.historia || []).filter(x => num(x.multiplo) && x.multiplo > 0).map(x => x.multiplo); if (l.length < 2) return { por: 'No hay historia suficiente para comparar.' }; const hoy = (e.precio * e.acciones + e.deudaNeta) / e.base, a = m => Math.max(0, (m * e.base - e.deudaNeta) / e.acciones), perdidos = (e.historia || []).length - l.length;
  return { valor: a(mediana(l)), avisos: [...(perdidos ? [`${perdidos} fechas sin múltiplo utilizable.`] : []), 'Supone que el negocio y las tasas de interés se parecen a los de antes.'], pasos: { hoy, mediana: mediana(l), menoresQueHoy: l.filter(m => m < hoy).length, total: l.length, rango: [a(Math.min(...l)), a(Math.max(...l))] } };
});

// ---------- Dividendos ----------
// e: dividendo anual por acción, utilidad por acción. s: anios, crece, creceFinal, costo (del capital propio)
export const dividendos = metodo('dividendos', { e: ['dividendo'], s: ['anios', 'crece', 'creceFinal', 'costo'] }, (e, s) => {
  if (!(e.dividendo > 0)) return { por: 'No paga dividendo: este método no aplica.' }; if (!(s.costo > s.creceFinal)) return { por: 'El crecimiento final debe ser menor que el costo del dinero.' }; let d = e.dividendo, pv = 0; for (let t = 1; t <= s.anios; t++) { d *= 1 + s.crece; pv += d * (1 + s.costo) ** -t; } const final = d * (1 + s.creceFinal) / (s.costo - s.creceFinal) * (1 + s.costo) ** -s.anios, avisos = [];
  if (!num(e.utilidad)) avisos.push('No se sabe si la utilidad alcanza para pagar el dividendo.'); else if (e.utilidad <= 0) avisos.push('Paga dividendo sin tener utilidad: puede recortarlo.'); else if (e.dividendo > e.utilidad) avisos.push('Reparte más de lo que gana.'); return { valor: pv + final, avisos, pasos: { presenteDividendos: pv, presenteFinal: final, parteFinal: final / (pv + final) } };
});
// ---------- Bancos y aseguradoras: capital contable más lo que gana por encima de su costo ----------
// e: capital (contable) por acción. s: roe, costo, retiene (parte de la utilidad que no reparte), anios. Después del último año se supone que ya no gana de más
export const exceso = metodo('exceso', { e: ['capital'], s: ['roe', 'costo', 'retiene', 'anios'] }, (e, s) => {
  if (!(e.capital > 0)) return { por: 'Capital contable negativo: este método no aplica.' }; let b = e.capital, pv = 0, k = 1; const filas = []; for (let t = 1; t <= s.anios; t++) { k /= 1 + s.costo; const u = b * s.roe, x = u - b * s.costo, div = u * (1 - s.retiene); pv += x * k; filas.push({ t, capital: b, utilidad: u, exceso: x, dividendo: div }); b += u - div; }
  return { valor: Math.max(0, e.capital + pv), avisos: s.roe < s.costo ? ['Gana menos de lo que cuesta su capital: crecer le resta valor.'] : [], pasos: { filas, capitalFinal: b, presenteExceso: pv } };
});
// ---------- Por activos ----------
// e: { activos: [{ nombre, libros, parte (de 0 a 1, lo que se recuperaría) }], pasivos, acciones }
export const activos = metodo('activos', { e: ['pasivos', 'acciones'] }, e => {
  const l = e.activos || [], malo = l.filter(a => !num(a.libros) || !num(a.parte)); if (!l.length || malo.length) return { por: 'Falta el valor o la parte recuperable de algún activo.', faltan: malo.map(a => 'dato: ' + a.nombre) }; const t = suma(l.map(a => a.libros * a.parte)), c = t - e.pasivos; return { valor: Math.max(0, c) / e.acciones, avisos: [...(c < 0 ? ['Los activos no alcanzan para pagar lo que debe.'] : []), 'No cuenta lo que el negocio ganaría si sigue operando.'], pasos: { recuperable: t, libros: suma(l.map(a => a.libros)), capital: c } };
});
// FIBRAs: renta neta entre tasa de capitalización. e: rentaNeta, otros (efectivo y demás), deuda, acciones
export const inmuebles = metodo('inmuebles', { e: ['rentaNeta', 'otros', 'deuda', 'acciones'], s: ['tasa'] }, (e, s) => { if (!(s.tasa > 0)) return { por: 'La tasa de capitalización debe ser positiva.' }; if (!(e.rentaNeta > 0)) return { por: 'Sin renta neta positiva no aplica.' }; const b = e.rentaNeta / s.tasa, c = b + e.otros - e.deuda; return { valor: Math.max(0, c) / e.acciones, avisos: c < 0 ? ['La deuda supera el valor de los inmuebles.'] : [], pasos: { inmuebles: b, capital: c, deudaSobreInmuebles: e.deuda / b } }; });
// ETFs: no se valoran por flujo propio. Valor de lo que tienen dentro y cuánto de más o de menos se paga. e: precio, activoPorTitulo, costoAnual, dentro: [{ id, peso, utilidadSobrePrecio }]
export const fondo = metodo('fondo', { e: ['precio', 'activoPorTitulo'] }, e => { const l = (e.dentro || []).filter(x => num(x.peso) && num(x.utilidadSobrePrecio)), w = suma(l.map(x => x.peso)), y = suma(l.map(x => x.peso * x.utilidadSobrePrecio)); return { valor: e.activoPorTitulo, avisos: [...(w < .9 ? [`Solo se conoce ${Math.round(w * 100)} % de lo que tiene dentro.`] : []), ...(num(e.costoAnual) ? [] : ['Falta su costo anual.'])], pasos: { sobreprecio: e.precio / e.activoPorTitulo - 1, conocido: w, precioSobreUtilidad: y > 0 ? w / y : null } }; });
// Bono con cupones o CETE. e: nominal, cupon (tasa anual), porAnio (0: sin cupones), plazo en años. s: tasa (rendimiento anual, compuesto porAnio veces; en CETES, simple sobre 360)
export const bono = metodo('bono', { e: ['nominal', 'cupon', 'porAnio', 'plazo'], s: ['tasa'] }, (e, s) => {
  if (!(e.plazo > 0) || !(s.tasa > -1)) return { por: 'Revisa el plazo o la tasa.' }; if (!e.porAnio) { const d = e.plazo * 360, v = e.nominal / (1 + s.tasa * d / 360); return { valor: v, pasos: { duracion: e.plazo, sube1: e.nominal / (1 + (s.tasa + .01) * d / 360) / v - 1 } }; }
  const n = Math.round(e.plazo * e.porAnio), i = y => { let v = 0, w = 0; for (let t = 1; t <= n; t++) { const f = (e.cupon / e.porAnio * e.nominal + (t === n ? e.nominal : 0)) / (1 + y / e.porAnio) ** t; v += f; w += f * t / e.porAnio; } return [v, w / v]; }, [v, d] = i(s.tasa); return { valor: v, pasos: { duracion: d, duracionModificada: d / (1 + s.tasa / e.porAnio), sube1: i(s.tasa + .01)[0] / v - 1 } };
});

// ---------- Qué método sirve para cada tipo ----------
// principal: se intenta primero. apoyo: solo para contrastar. nunca: daría un número sin sentido
export const TIPOS = {
  industrial: { principal: ['flujo', 'multiplos'], apoyo: ['historica', 'inverso', 'dividendos'], nunca: {}, nota: 'En negocios cíclicos usa márgenes de un ciclo completo, no los del mejor año.' },
  tecnologica: { principal: ['flujo', 'inverso'], apoyo: ['multiplos', 'historica'], nunca: { activos: 'Lo que vale casi no está en sus libros.' }, nota: 'Cuenta las acciones que entrega a empleados como costo y como dilución.' },
  financiera: { principal: ['exceso'], apoyo: ['dividendos', 'multiplos'], nunca: { flujo: 'Su deuda es su materia prima: no hay un flujo libre que se pueda separar.', inverso: 'Parte del mismo flujo.' }, nota: 'Múltiplos sobre capital, nunca sobre la empresa completa.' },
  inmobiliaria: { principal: ['inmuebles', 'dividendos'], apoyo: ['multiplos'], nunca: { flujo: 'La depreciación contable distorsiona su utilidad.' }, nota: 'Base de los múltiplos: FFO, no utilidad neta.' },
  sinBeneficios: { principal: ['inverso', 'flujo'], apoyo: ['activos'], nunca: { dividendos: 'No reparte.', historica: 'No hay utilidad con la cual comparar.' }, nota: 'El flujo exige decir la probabilidad de quiebra y cuánto se recuperaría.' },
  fondo: { principal: ['fondo'], apoyo: [], nunca: { flujo: 'No es una empresa.', multiplos: 'No es una empresa.', activos: 'Usa el valor de lo que tiene dentro.' }, nota: '' },
  deuda: { principal: ['bono'], apoyo: [], nunca: { flujo: 'Sus pagos ya están escritos.', multiplos: 'No tiene utilidades.' }, nota: 'El rendimiento prometido no descuenta la posibilidad de impago.' },
};
export function aplica(tipo, id) { const t = TIPOS[tipo]; if (!t) return { ok: false, por: 'Tipo desconocido: primero hay que clasificarla.' }; if (t.nunca[id]) return { ok: false, por: t.nunca[id] }; return { ok: t.principal.includes(id) || t.apoyo.includes(id), papel: t.principal.includes(id) ? 'principal' : t.apoyo.includes(id) ? 'apoyo' : null, ...(t.principal.includes(id) || t.apoyo.includes(id) ? {} : { por: 'No se recomienda para este tipo.' }) }; }

// ---------- Escenarios, sensibilidad y contradicciones ----------
// Tres juegos completos de supuestos. Sin probabilidades: nadie las conoce. Si el orden no cuadra, lo dice
export function escenarios(id, e, { adverso, base, optimista }) { const g = METODOS.get(id), r = { adverso: g(e, adverso), base: g(e, base), optimista: g(e, optimista) }, l = [r.adverso, r.base, r.optimista], avisos = []; if (l.every(x => x.ok) && !(l[0].valor <= l[1].valor && l[1].valor <= l[2].valor)) avisos.push('El escenario adverso no es el peor: revisa los supuestos.'); return { metodo: id, ok: l.every(x => x.ok), ...r, rango: l.every(x => x.ok) ? [Math.min(...l.map(x => x.valor)), Math.max(...l.map(x => x.valor))] : null, avisos }; }
// Mueve un supuesto a la vez. cambios: { crece: [-.02, .02], … }. Ordena por cuánto mueve el resultado
export function sensibilidad(id, e, s, cambios) { const g = METODOS.get(id), c = g(e, s); return { centro: c, filas: Object.entries(cambios).map(([k, [a, b]]) => { const x = g(e, { ...s, [k]: s[k] + a }), y = g(e, { ...s, [k]: s[k] + b }); return { supuesto: k, menos: x.valor, mas: y.valor, mueve: x.ok && y.ok ? Math.abs(y.valor - x.valor) : null, ...(x.ok && y.ok ? {} : { por: x.por || y.por }) }; }).sort((a, b) => (b.mueve ?? Infinity) - (a.mueve ?? Infinity)) }; }
export const tabla = (id, e, s, [kx, vx], [ky, vy]) => vy.map(y => vx.map(x => METODOS.get(id)(e, { ...s, [kx]: x, [ky]: y }).valor));
// Junta métodos sin promediarlos. lista: [{ nombre, rango: [a, b] }]. Si los rangos no se tocan, se contradicen y hay que explicar por qué
export function contrasta(lista, precio = null) {
  const l = lista.filter(x => x.rango && x.rango.every(num)), fuera = lista.filter(x => !l.includes(x)).map(x => ({ nombre: x.nombre, por: x.por || 'Sin resultado' })); if (!l.length) return { estado: 'sinDatos', fuera }; const a = Math.max(...l.map(x => x.rango[0])), b = Math.min(...l.map(x => x.rango[1])), pares = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].rango[0] > l[j].rango[1] || l[j].rango[0] > l[i].rango[1]) pares.push([l[i].nombre, l[j].nombre]);
  return { estado: l.length < 2 ? 'unSoloMetodo' : pares.length ? 'contradicen' : 'compatibles', comun: l.length > 1 && !pares.length && a <= b ? [a, b] : null, todo: [Math.min(...l.map(x => x.rango[0])), Math.max(...l.map(x => x.rango[1]))], chocan: pares, fuera, ...(num(precio) ? { precio, abajoDe: l.filter(x => precio < x.rango[0]).map(x => x.nombre), dentroDe: l.filter(x => precio >= x.rango[0] && precio <= x.rango[1]).map(x => x.nombre), arribaDe: l.filter(x => precio > x.rango[1]).map(x => x.nombre) } : {}) };
}
