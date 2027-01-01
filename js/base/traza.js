// De dónde sale cada cifra y cada afirmación: original → dato → cálculo → estimación. Una interpretación sale de un original y nunca entra a un cálculo.
// Un dato se compara con su original al registrarlo: cifra, unidad, fecha y entidad. Lo que no se pudo comparar queda escrito y se hereda a todo lo que lo use.
// Los cálculos se hacen aquí mismo con fórmulas registradas, así que se pueden repetir. corte (día UTC): no se acepta nada publicado ni recibido después.
import { canon, sha256 } from '../diario.js';
import { examina, cruda } from './ficha.js';
export const ETIQUETA = { original: 'original', dato: 'dato', textual: 'dato leído de un texto', calculo: 'cálculo', estimacion: 'estimación', interpretacion: 'interpretación', discrepancia: 'fuentes que no coinciden', falta: 'falta' };
export const CLASE = { oficial: 'Fuente oficial', secundaria: 'Fuente secundaria', no_verificada: 'Fuente no verificada' }, PESO = ['oficial', 'secundaria', 'no_verificada'];
const DIA = /^\d{4}-\d\d-\d\d$/, alto = (c, m) => { if (!c) throw new Error(m); }, copia = x => JSON.parse(JSON.stringify(x));
export const dia = d => typeof d === 'string' && DIA.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
// Un instante completo, con zona. "ayer", un número o una fecha sola no dicen cuándo se recibió
export const instante = t => (typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(t) && dia(t.slice(0, 10)) && !Number.isNaN(Date.parse(t)) ? new Date(t).toISOString() : null);
const une = t => String(t).normalize('NFC').replace(/\s+/g, ' ').trim(), llano = t => une(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), huella = c => sha256(typeof c === 'string' ? c : canon(c));
// ruta: 'filas/3/valor'. Lo que hay ahí en el original, o undefined
const enRuta = (c, ruta) => { let x = c; for (const k of String(ruta).split('/')) { if (x == null || typeof x !== 'object' || !Object.hasOwn(x, k)) return undefined; x = x[k]; } return x; };
// Cifras escritas en un texto, con su escala: "1,200.5", "4%", "300 millones". Una coma dudosa se lee de las dos formas
const ESCALA = [[/^\s*(mil millones|billion|bn)(?![a-z])/, 1e9], [/^\s*(millones|millon|million|mm|mdp|mdd)(?![a-z])/, 1e6], [/^\s*(mil|thousand)(?![a-z])/, 1e3]];
export function cifras(t) { const l = llano(t), o = []; for (const m of l.matchAll(/(?<![\w.,])[-−]?\$?\d+(?:[.,]\d+)*/g)) { const b = m[0].replace('−', '-').replace('$', ''), r = l.slice(m.index + m[0].length), e = ESCALA.find(([x]) => x.test(r))?.[1] || 1, f = new Set(); if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(b)) f.add(Number(b.replace(/,/g, ''))); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(b)) f.add(Number(b.replace(/\./g, '').replace(',', '.'))); if (/^-?\d+(\.\d+)?$/.test(b)) f.add(Number(b)); if (/^-?\d+,\d+$/.test(b)) f.add(Number(b.replace(',', '.'))); o.push({ valores: [...f].map(v => v * e), pct: /^\s*(%|por ciento|percent)/.test(r), texto: m[0] }); } return o; }
const igual = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), UNIDAD = { MXN: /\bmxn\b|pesos|\bmdp\b|m\.n\./, USD: /\busd\b|us\$|dolares|dollars|\bmdd\b/, '%': /%|por ciento|percent/ };

export function nueva({ corte, formulas = {}, previo = [], contenidos = {} }) {
  alto(dia(corte), 'Falta la fecha de corte.'); const N = new Map(copia(previo)), F = new Map(Object.entries(formulas)), K = new Map(Object.entries(contenidos)), idDe = c => c.tipo[0] + sha256(canon(c)).slice(0, 20), pon = x => { const c = copia(x), id = idDe(c); N.set(id, c); return id; }, da = id => { const x = N.get(id); alto(x, 'Esa evidencia no está registrada.'); return x; };
  const evalua = (f, de) => { const g = F.get(f); alto(g, `La fórmula ${f} no existe.`); const v = g.fn(...de.map(i => { const x = da(i); return { valor: x.valor, unidad: x.unidad, fecha: x.fecha, entidad: x.entidad || null }; })); alto(v && Number.isFinite(v.valor) && v.unidad, `La fórmula ${f} no dio un número con unidad.`); return { valor: v.valor, unidad: v.unidad }; };
  // Compara un dato con el contenido de su original. Si contradice, no entra. Devuelve lo que no se pudo comprobar
  function compara(x, c) {
    const falta = []; if (x.tipo === 'dato') {
      const v = enRuta(c, x.rutas.valor); alto(typeof v === 'number' && v === x.valor, 'La cifra no es la que está en el original.');
      for (const k of ['unidad', 'fecha', 'entidad', ...(x.periodo ? ['periodo'] : [])]) { if (!x.rutas[k]) { falta.push(k); continue; } const q = enRuta(c, x.rutas[k]); alto(q === x[k], `La ${k} no es la que está en el original.`); }
      // Los cuatro del mismo renglón: juntar el precio de una fila con la fecha de otra también es un error
      const padre = r => r.split('/').slice(0, -1).join('/'), base = padre(x.rutas.valor); for (const k of ['unidad', 'fecha', 'entidad', 'periodo']) if (x.rutas[k]) { const p = padre(x.rutas[k]); alto(p === base || p === '' || base.startsWith(p + '/'), `La ${k} es de otro renglón.`); } return falta;
    }
    const t = une(typeof c === 'string' ? c : canon(c)), cita = une(x.cita); alto(cita.length >= 8 && t.includes(cita), 'La cita no está en el original.'); const i = t.indexOf(cita), l = z => z != null && /[\p{L}\p{N}]/u.test(z); alto(!(l(t[i - 1]) && l(cita[0])) && !(l(t[i + cita.length]) && l(cita.at(-1))) && !(/[\d.,]/.test(t[i - 1] || '') && /\d/.test(cita[0])) && !(/\d/.test(cita.at(-1)) && /^[.,]?\d/.test(t.slice(i + cita.length))), 'La cita corta una palabra o una cifra.');
    const n = cifras(cita), q = n.filter(z => z.valores.some(v => igual(v, x.valor))); alto(q.length, 'La cifra no está en la cita.'); if (n.length > 1) falta.push('cifra'); const u = UNIDAD[x.unidad], lc = llano(cita); if (x.unidad === '%' ? !q.some(z => z.pct) : q.some(z => z.pct)) alto(false, 'La unidad no es la de la cita.'); for (const [k, R] of Object.entries(UNIDAD)) if (k !== x.unidad && k !== '%' && u && x.unidad !== '%' && R.test(lc) && !u.test(lc)) alto(false, 'La unidad no es la de la cita.'); if (!u || !u.test(lc)) falta.push('unidad');
    if (!lc.includes(x.fecha)) falta.push('fecha'); if (!` ${lc.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${llano(x.entidad).replace(/[^a-z0-9]+/g, ' ').trim()} `)) falta.push('entidad'); if (x.periodo && !lc.includes(llano(x.periodo))) falta.push('periodo'); return falta;
  }
  const clase = x => (x.tipo === 'original' ? x.clase : (x.de || []).map(i => clase(da(i))).sort((a, b) => PESO.indexOf(b) - PESO.indexOf(a))[0] || null); // la peor de sus fuentes
  const textual = x => x.tipo === 'textual' || (x.de || []).some(i => textual(da(i)));
  // Por qué algo no está confirmado, hasta su origen
  const dudas = id => { const x = da(id), o = new Set(); if (x.tipo === 'textual') o.add('Una cifra se leyó de un texto: falta confirmarla con un dato.'); if (x.sin?.length) o.add(`No se pudo comprobar: ${x.sin.join(', ')}.`); if (x.tipo === 'interpretacion' && x.estado !== 'confirmada') o.add('Es una interpretación no confirmada.'); if (x.tipo === 'discrepancia') o.add('Las fuentes no coinciden.'); if (x.tipo === 'falta') o.add('Falta un dato.'); if (x.tipo === 'original' && x.clase === 'no_verificada') o.add('La fuente no está verificada.'); for (const i of x.de || []) for (const d of dudas(i)) o.add(d); return [...o]; };
  // Reglas de forma, iguales al registrar y al abrir una traza guardada
  function forma(x) {
    alto(x && typeof x === 'object' && Object.hasOwn(ETIQUETA, x.tipo), 'Tipo desconocido.'); for (const i of x.de || []) alto(N.has(i), 'Falta su evidencia.'); const de = (x.de || []).map(da);
    if (x.tipo === 'original') { alto(x.origen && dia(x.fecha) && instante(x.recibido) && PESO.includes(x.clase), 'Falta el origen o la fecha.'); alto(x.fecha <= corte, 'Se publicó después de la fecha de corte.'); alto(x.recibido.slice(0, 10) <= corte, 'Se recibió después de la fecha de corte.'); alto(x.recibido.slice(0, 10) >= x.fecha, 'Se recibió antes de publicarse.'); }
    if (['dato', 'textual'].includes(x.tipo)) { alto(de.length === 1 && de[0].tipo === 'original', 'Un dato sale de un original.'); alto(Number.isFinite(x.valor) && x.unidad && x.entidad && dia(x.fecha) && (x.tipo === 'textual' ? x.cita : x.rutas?.valor), 'El dato está incompleto.'); alto(x.fecha <= corte, 'El dato es posterior a la fecha de corte.'); alto(x.fecha <= de[0].fecha, 'El dato es posterior a su original.'); }
    if (x.formula) { alto(de.length, 'Un cálculo necesita datos.'); for (const y of de) alto(['dato', 'textual', 'calculo', 'estimacion'].includes(y.tipo), 'Una interpretación, un original o una discrepancia no puede entrar a un cálculo.'); alto(x.tipo === 'estimacion' || (!F.get(x.formula)?.estima && !de.some(y => y.tipo === 'estimacion')), 'Es una estimación, no un cálculo.'); } else alto(x.tipo !== 'calculo', 'Un cálculo necesita fórmula.');
    if (x.tipo === 'interpretacion') alto(de.length === 1 && de[0].tipo === 'original' && x.motor && x.version && ['confirmada', 'no_confirmada'].includes(x.estado), 'Una interpretación necesita su original y qué motor la hizo.');
  }
  const registra = x => { forma(copia(x)); return pon(x); };
  const T = {
    corte,
    // contenido: lo que entregó la fuente, completo. Se guarda solo su huella; el contenido queda en memoria para comparar
    original({ origen, fecha, recibido, contenido, url = null, clase: c = 'no_verificada' }) { alto(origen && dia(fecha) && instante(recibido), 'Falta el origen o la fecha.'); alto(contenido != null, 'Falta el contenido del original.'); const id = registra({ tipo: 'original', origen, clase: c, fecha, recibido: instante(recibido), url, huella: huella(contenido) }); K.set(id, typeof contenido === 'string' ? contenido : copia(contenido)); return id; },
    // Estructurado: rutas { valor, unidad, fecha, entidad, periodo? } dentro del original. periodo: a qué lapso corresponde, si la cifra no es de un solo día. De un texto: cita. Si la fuente no dice la unidad, se omite su ruta y queda "sin comprobar"
    dato({ de, entidad, valor, unidad, fecha, periodo = null, rutas = null, cita = null }) { const o = da(de); alto(o.tipo === 'original', 'Un dato sale de un original.'); alto(!!rutas !== !!cita, 'Hace falta la ruta o la cita, una de las dos.'); alto(K.has(de), 'Falta el contenido del original para comparar.'); const x = { tipo: cita ? 'textual' : 'dato', de: [de], entidad, valor, unidad, fecha, ...(periodo ? { periodo } : {}), ...(cita ? { cita: une(cita) } : { rutas: { ...rutas } }) }; forma(x); return registra({ ...x, sin: compara(x, K.get(de)) }); },
    supuesto({ valor, unidad, por }) { alto(Number.isFinite(valor) && unidad && por, 'Un supuesto necesita valor, unidad y razón.'); return registra({ tipo: 'estimacion', de: [], valor, unidad, fecha: corte, por }); },
    calcula(formula, de) { alto(Array.isArray(de) && de.length, 'Un cálculo necesita datos.'); const q = de.map(da), fechas = q.map(x => x.fecha).sort(), tipo = F.get(formula)?.estima || q.some(x => x.tipo === 'estimacion') ? 'estimacion' : 'calculo'; forma({ tipo, de, formula }); return registra({ tipo, de, formula, ...evalua(formula, de), fecha: fechas.at(-1), desde: fechas[0] }); },
    // El estado no se recibe: se vuelve a comprobar la ficha contra el contenido del original
    interpreta({ de, ficha, motor, version }) { alto(da(de).tipo === 'original' && motor && version, 'Una interpretación necesita su original y qué motor la hizo.'); alto(typeof K.get(de) === 'string', 'Falta el texto del original para comparar.'); const f = cruda(ficha), e = examina(f, [{ id: f.doc, texto: K.get(de) }]); alto(e.estado !== 'rechazada', `La interpretación no corresponde al original. ${e.por[0]}`); return registra({ tipo: 'interpretacion', de: [de], ficha: f, estado: e.estado, motivos: e.por, motor, version }); },
    // Fuentes que no coinciden: se conservan todas. Nada puede calcularse con esto
    discrepancia({ que, entidad, valores }) { alto(que && entidad && Array.isArray(valores) && valores.length, 'Falta qué no coincide.'); return registra({ tipo: 'discrepancia', de: [], que, entidad, valores }); },
    falta: que => registra({ tipo: 'falta', de: [], que }), dame: id => copia(da(id)),
    explica(id) { const x = da(id), e = x.tipo === 'calculo' && textual(x) ? 'cálculo con una cifra leída de un texto' : x.tipo === 'interpretacion' && x.estado !== 'confirmada' ? 'interpretación no confirmada' : ETIQUETA[x.tipo], d = dudas(id); return { id, etiqueta: e, fuente: clase(x), confirmado: !d.length, dudas: d, ...copia(x), de: (x.de || []).map(i => T.explica(i)) }; },
    origenes: id => { const x = da(id); return x.tipo === 'original' ? [x.origen] : [...new Set((x.de || []).flatMap(T.origenes))].sort(); }, clase: id => clase(da(id)), confirmado: id => !dudas(id).length,
    // La puerta de toda decisión o recomendación. Con una sola evidencia sin confirmar, no hay conclusión automática
    sustenta(ids) { const mal = []; for (const id of Array.isArray(ids) ? ids : []) { const d = N.has(id) ? dudas(id) : ['No está registrada.']; if (d.length) mal.push({ id, por: d }); } const n = Array.isArray(ids) ? ids.length : 0; return { ok: n > 0 && !mal.length, mal, por: n ? null : 'No hay evidencia.' }; },
    // contenidos: { id del original: su contenido }. sinContenido: lo que no se pudo volver a comparar porque ya no se tiene el original
    verifica(extra = {}) {
      const mal = [], sinContenido = new Set(); for (const [id, x] of N) { const m = por => mal.push({ id, por }); if (idDe(x) !== id) { m('cambió'); continue; } try { forma(x); } catch (e) { m(e.message); continue; } if (x.formula) { try { const v = evalua(x.formula, x.de); if (v.valor !== x.valor || v.unidad !== x.unidad) m('no se repite'); } catch { m('no se puede repetir'); } }
        const o = x.tipo === 'original' ? id : ['dato', 'textual', 'interpretacion'].includes(x.tipo) ? x.de[0] : null; if (!o) continue; const c = Object.hasOwn(extra, o) ? extra[o] : K.get(o); if (c === undefined) { sinContenido.add(o); continue; }
        if (x.tipo === 'original') { if (huella(c) !== x.huella) m('el original cambió'); } else if (x.tipo === 'interpretacion') { const e = examina(x.ficha, [{ id: x.ficha?.doc, texto: c }]); if (e.estado !== x.estado) m('no corresponde a su original'); } else { try { if (canon(compara(x, c)) !== canon(x.sin)) m('no corresponde a su original'); } catch { m('no corresponde a su original'); } } }
      return { ok: !mal.length, mal, sinContenido: [...sinContenido] };
    },
    exporta: () => copia([...N]), contenidos: () => copia(Object.fromEntries(K))
  }; return T;
}
// Vuelve a abrir una traza guardada. Si algo cambió o falta, no se usa nada. Sin los contenidos se abre, y dice qué no pudo comparar
export function carga(l, o) { let T; try { T = nueva({ ...o, previo: l }); } catch { return { ok: false, mal: [{ id: null, por: 'no se entiende' }] }; } const v = T.verifica(); return v.ok ? { ok: true, traza: T, sinContenido: v.sinContenido } : { ok: false, mal: v.mal }; }
