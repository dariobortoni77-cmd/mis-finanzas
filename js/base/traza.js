// De dónde sale cada cifra y cada afirmación: original → dato → cálculo → estimación. Una interpretación sale de un original y nunca entra a un cálculo.
// Los cálculos se hacen aquí mismo con fórmulas registradas, así que se pueden repetir y comprobar. corte: no se acepta evidencia publicada después de ese día.
import { canon, sha256 } from '../diario.js';
export const ETIQUETA = { original: 'original', dato: 'dato', textual: 'dato en texto', calculo: 'cálculo', estimacion: 'estimación', interpretacion: 'interpretación', falta: 'falta' };
const DIA = /^\d{4}-\d\d-\d\d$/, dia = d => DIA.test(d || '') && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d, alto = (c, m) => { if (!c) throw new Error(m); };
export function nueva({ corte, formulas = {}, previo = [] }) {
  alto(dia(corte), 'Falta la fecha de corte.'); const N = new Map(JSON.parse(JSON.stringify(previo))), F = new Map(Object.entries(formulas)), pon = x => { const c = JSON.parse(JSON.stringify(x)), id = c.tipo[0] + sha256(canon(c)).slice(0, 20); N.set(id, c); return id; }, da = id => { const x = N.get(id); alto(x, 'Esa evidencia no está registrada.'); return x; };
  const evalua = (f, de) => { const g = F.get(f); alto(g, `La fórmula ${f} no existe.`); const v = g.fn(...de.map(i => { const x = da(i); return { valor: x.valor, unidad: x.unidad, fecha: x.fecha }; })); alto(v && Number.isFinite(v.valor) && v.unidad, `La fórmula ${f} no dio un número con unidad.`); return { valor: v.valor, unidad: v.unidad }; };
  const T = {
    corte, original({ origen, fecha, recibido, contenido, url = null }) { alto(origen && dia(fecha) && recibido, 'Falta el origen o la fecha.'); alto(fecha <= corte, 'Se publicó después de la fecha de corte.'); return pon({ tipo: 'original', origen, fecha, recibido, url, huella: sha256(typeof contenido === 'string' ? contenido : canon(contenido)) }); },
    // ruta: en qué parte del original está. cita: si se leyó de un texto
    dato({ de, valor, unidad, fecha, ruta, cita = null }) { alto(da(de).tipo === 'original', 'Un dato sale de un original.'); alto(Number.isFinite(valor) && unidad && ruta && dia(fecha), 'El dato está incompleto.'); alto(fecha <= corte, 'El dato es posterior a la fecha de corte.'); return pon({ tipo: cita ? 'textual' : 'dato', de: [de], valor, unidad, fecha, ruta, cita }); },
    supuesto({ valor, unidad, por }) { alto(Number.isFinite(valor) && unidad && por, 'Un supuesto necesita valor, unidad y razón.'); return pon({ tipo: 'estimacion', de: [], valor, unidad, fecha: corte, por }); },
    calcula(formula, de) { for (const i of de) alto(['dato', 'textual', 'calculo', 'estimacion'].includes(da(i).tipo), 'Una interpretación o un original no puede entrar a un cálculo.'); alto(de.length, 'Un cálculo necesita datos.'); const fechas = de.map(i => da(i).fecha).sort(); return pon({ tipo: F.get(formula)?.estima || de.some(i => da(i).tipo === 'estimacion') ? 'estimacion' : 'calculo', de, formula, ...evalua(formula, de), fecha: fechas.at(-1), desde: fechas[0] }); },
    interpreta({ de, ficha, motor, version }) { alto(da(de).tipo === 'original' && motor && version, 'Una interpretación necesita su original y qué motor la hizo.'); return pon({ tipo: 'interpretacion', de: [de], ficha, motor, version }); },
    falta: que => pon({ tipo: 'falta', de: [], que }), dame: id => JSON.parse(JSON.stringify(da(id))),
    explica(id) { const x = da(id); return { id, etiqueta: ETIQUETA[x.tipo], ...JSON.parse(JSON.stringify(x)), de: (x.de || []).map(i => T.explica(i)) }; }, origenes: id => { const x = da(id); return x.tipo === 'original' ? [x.origen] : [...new Set((x.de || []).flatMap(T.origenes))].sort(); },
    // Repite los cálculos y comprueba las huellas. contenidos: { id del original: su contenido } si todavía se tiene
    verifica(contenidos = {}) { const mal = []; for (const [id, x] of N) { if (x.tipo[0] + sha256(canon(x)).slice(0, 20) !== id) mal.push({ id, por: 'cambió' }); else if (x.formula) { try { const v = evalua(x.formula, x.de); if (v.valor !== x.valor || v.unidad !== x.unidad) mal.push({ id, por: 'no se repite' }); } catch { mal.push({ id, por: 'no se puede repetir' }); } } if (x.tipo === 'original' && id in contenidos) { const c = contenidos[id]; if (sha256(typeof c === 'string' ? c : canon(c)) !== x.huella) mal.push({ id, por: 'el original cambió' }); } } return { ok: !mal.length, mal }; },
    exporta: () => JSON.parse(JSON.stringify([...N]))
  }; return T;
}
// Vuelve a abrir una traza guardada. Si algo cambió, no se usa nada
export function carga(l, o) { const T = nueva({ ...o, previo: l }), v = T.verifica(); return v.ok ? { ok: true, traza: T } : { ok: false, mal: v.mal }; }
