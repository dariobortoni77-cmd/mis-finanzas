// Una sola puerta para la futura interfaz. Junta los motores, comparte el historial de precios y no repite cálculos.
//   const q = abre(s);  q.rendimiento('mes');  q.posiciones();  q.norte();
// Cada respuesta: { ok, datos, faltan: [texto], avisos: [texto] }. ok false: datos puede traer lo que sí se sabe, nunca un cero inventado.
// Solo lee. Si cambia un movimiento o un precio, se abre otra vez.
import * as C from '../core.js';
import * as P from './precios.js';
import * as V from './revision.js';
import * as M from './resultado.js';
import * as F from './portafolio.js';
import * as N from './norte.js';
import * as D from './divisiones.js';
export const PERIODOS = Object.entries(M.PERIODOS).map(([clave, [nombre]]) => ({ clave, nombre }));
export const REPARTOS = F.CAMPOS;
const AVISO = { fxLejano: 'Una operación usó un tipo de cambio de otros días: puede variar cuánto se debe al dólar y cuánto al precio.', altaACosto: 'Una inversión se registró sin su valor de ese día: se tomó lo que costó.' };
export const texto = f => (f.que === 'dolar' ? f.igual ? `El dólar no se ha actualizado desde el ${f.igual}.` : f.fecha ? `Falta el tipo de cambio de alrededor del ${f.fecha}.` : 'Falta el tipo de cambio de una operación.' : f.igual ? `El precio de ${f.ticker} no se ha actualizado desde el ${f.igual}.` : `Falta el precio de ${f.ticker} de alrededor del ${f.fecha}.`);
const unicos = l => [...new Set(l.filter(Boolean))], da = (ok, datos, faltan = [], avisos = []) => ({ ok, datos, faltan: unicos(faltan), avisos: unicos(avisos) });

// h: otro historial real, por ejemplo P.une(P.historial(s), el del recolector)
export function abre(original, { asOf = C.todayStr(), h: dado = P.historial(original) } = {}) {
  // Con divisiones confirmadas, todo se calcula en los títulos de ese día sobre una copia. Sin ellas, s es el original
  const z = D.vista(original, P.exigeReal(dado), { asOf }), s = z.s, av = z.avisos.map(a => a.texto), falla = z.avisos.find(a => a.tipo === 'norteAntes');
  const h = P.hasta(z.h, asOf), m = new Map(), una = (k, f) => { if (!m.has(k)) m.set(k, f()); return m.get(k); }, per = p => (typeof p === 'string' ? M.rango(p, asOf) : { tipo: 'libre', tol: 7, ...p }), ll = (...a) => JSON.stringify(a), pos = () => una('pos', () => F.posiciones(s, { asOf, h }));
  // Con una fecha pasada, todo lo que no pide historial trabaja sobre la app como estaba ese día
  const en = () => una('en', () => (asOf < C.todayStr() ? P.enFecha(s, asOf, h) : s));
  const crudo = (p, cuentas = M.deInversion(s)) => una(ll('r', per(p), cuentas), () => M.periodo(s, { ...per(p), cuentas, h })), avisa = r => [...r.avisos.map(a => AVISO[a]), r.dudas.length && `Hay ${r.dudas.length} ${r.dudas.length === 1 ? 'registro' : 'registros'} por aclarar: no se cuentan como ganancia.`, r.realizadaIncompleta && 'Hay ventas de las que no se sabe el costo.'];
  const mide = r => ({ desde: r.desde, hasta: r.hasta, antes: r.antes, despues: r.despues, cambio: r.cambio, flujos: r.flujos, flujoNeto: r.flujoNeto, resultado: r.resultado, parcial: r.ok ? null : r.parcial, partes: { precio: r.precio, dolar: r.dolar, sinSeparar: r.sinSeparar, intereses: r.intereses, dividendos: r.dividendos, retenciones: -r.retenciones, comisiones: -r.comisiones, impuestos: -r.impuestos }, realizada: r.realizadaIncompleta ? null : r.realizada, noRealizada: r.noRealizada, porAclarar: r.porAclarar, pct: { simple: M.simple(r), tiempo: M.porTiempo(s, r, { h }), dinero: M.porDinero(r) }, firme: r.firme });
  const sale = (r, datos = mide(r)) => da(r.ok, datos, r.faltan.map(texto), avisa(r)), grupo = (p, campo) => una(ll('g', per(p), campo), () => { const l = M.porCuenta(s, { ...per(p), h }, campo); return da(l.every(g => g.r.ok), l.map(g => ({ clave: g.clave, cuentas: g.cuentas, ok: g.r.ok, ...mide(g.r) })), l.flatMap(g => g.r.faltan.map(texto)), l.flatMap(g => avisa(g.r))); });
  return {
    asOf, historial: h,
    // Divisiones de títulos: cuáles se ajustaron, cuáles esperan y qué precios no se usaron
    divisiones: () => da(!z.pendientes.length, { aplicadas: z.aplicadas, pendientes: z.pendientes, fuera: z.fuera }, z.pendientes.map(x => `${x.ticker}, ${x.d}: ${x.texto}`), av),
    // ¿Puedo confiar en las cifras?
    revision: () => una('rev', () => { const l = V.revisa(s, { asOf, h }); return da(!l.some(x => x.nivel === 'bloquea'), { resumen: V.resumen(l), lista: l }); }), separado: () => una('sep', () => da(true, V.separado(en(), { asOf }))), cobertura: () => una('cob', () => da(true, P.cobertura(s, asOf, h))),
    // ¿Cuánto gané? p: una clave de PERIODOS o { desde, hasta }
    rendimiento: (p = 'mes', cuentas) => sale(crudo(p, cuentas)), periodos: () => Object.fromEntries(PERIODOS.map(({ clave }) => [clave, sale(crudo(clave))])), porCuenta: p => grupo(p || 'mes', 'acc'), porInstitucion: p => grupo(p || 'mes', 'inst'),
    porInversion: (p = 'mes') => { const r = crudo(p); return sale(r, M.agrupa(r)); }, porMoneda: (p = 'mes') => { const r = crudo(p); return sale(r, M.agrupa(r, 'moneda')); }, contribucion: (p = 'mes') => { const r = crudo(p); return sale(r, M.contribucion(r)); }, apreciacion: (ticker, p = 'mes') => { const q = per(p), d = q.desde || h.precios[ticker]?.[0]?.d, a = d ? M.apreciacion(h, ticker, d, q.hasta, q.tol) : { ok: false, por: 'No hay precios guardados.' }; return da(a.ok, a, [a.por]); },
    impuestos: (p = 'anioActual', tasas = {}) => { const r = crudo(p), i = M.impuestosEstimados(r, tasas); return da(!i.falta.length, i, i.falta.map(x => `Falta: ${x}.`)); },
    // ¿Cuánto creció mi patrimonio y por qué?
    patrimonio: (p = 'mes') => { const r = una(ll('pat', per(p)), () => M.patrimonial(s, { ...per(p), h })); return sale(r, { ...mide(r), explica: r.explica }); },
    // ¿Qué tengo y qué tan repartido está?
    posiciones: () => { const x = pos(); return da(x.ok, x, x.faltan.map(t => `Falta el precio de ${t}.`)); }, reparto: campo => { const x = una('d' + campo, () => F.distribucion(s, campo, pos())); return da(pos().ok && !x.sinDato, x, [...pos().faltan.map(t => `Falta el precio de ${t}.`), x.sinDato && 'Falta clasificar algunas inversiones.']); },
    exposicion: () => { const x = una('exp', () => F.exposicion(s, pos())); return da(pos().ok && !x.sinDetalle, x, x.sinDetalle ? ['No se conoce todo lo que hay dentro de tus ETFs.'] : [], x.notas); }, diversificacion: () => da(pos().ok, una('div', () => F.diversificacion(s, pos()))), liquidez: () => da(true, una('liq', () => F.liquidez(en(), { asOf }))),
    riesgo: (p = 'anio', cuentas = M.deInversion(s)) => una(ll('rk', per(p), cuentas), () => { const q = per(p), x = F.serie(s, { desde: q.desde, hasta: q.hasta, cuentas, h }), k = F.riesgo(x.puntos); return da(k.volatilidad != null && !!k.caida, { ...k, puntos: x.puntos }, k.notas, [!x.exacto && 'Hubo aportes o retiros en días sin precio: es una aproximación.', x.saltados && `Se saltaron ${x.saltados} días con precios incompletos.`]); }),
    // ¿Y si…? Nunca cambia tus datos
    simula: d => { const x = F.simula(en(), d); return da(!x.errs.length, x, x.errs, x.notas || []); }, sacude: x => { const r = F.sacude(s, x, pos()); return da(pos().ok && !r.errs, r, r.errs || [], r.notas); },
    // ¿Y si hubiera seguido a Norte?
    norte: edicion => una('norte' + (edicion || ''), () => { const x = N.carteras(s, { edicion, asOf, h }); if (!x) return da(false, null, ['Todavía no empieza el Portafolio Norte.']); if (falla) x.comparacion = { comparable: false, por: falla.texto }; const b = N.balance(s, { edicion, asOf, h }), otras = N.ediciones(s).length > 1 ? N.historia(s, { asOf, h }) : []; return da(x.comparacion.comparable, { ...x, balance: b, cortes: N.cortes(s, { edicion, asOf, h }), ediciones: otras, integridad: N.integridad(original), precisa: N.precisa(s, { asOf, h }) }, [x.comparacion.por, ...[x.real, x.norte, x.mantener].flatMap(c => c.faltan.map(texto))], [...x.avisos.map(a => a.texto), ...x.norte.avisos.map(a => a.texto), ...b.avisos, x.comparacion.pronto && 'Todavía es pronto: menos de un año dice poco sobre la calidad de las recomendaciones.']); })
  };
}
