// Base intercambiable. Cuatro puertos que se eligen por separado: datos, noticias, ia y almacen. El resto de Norte solo conoce estas funciones.
// Cambiar de proveedor es cambiar la configuración; agregar uno es escribir su adaptador. Aquí no hay direcciones, claves ni proveedores reales.
//
// Configuración:  { datos: { usar: ['a', 'b'], vigencia: 5, tol: .01, resoluciones: [] }, noticias: { usar: [] }, ia: { usar: [] }, almacen: { usar: ['memoria'] }, presupuesto: { tope: 0 }, autorizaciones: [] }
//   usar: en orden de preferencia. Lista vacía = apagado, que es como empieza todo. Una configuración que no se entiende no arranca.
//   resoluciones: [{ huella, origen, motivo }] para un conflicto entre fuentes que ya revisaste. autorizaciones: ver privacidad.js
// Adaptador: { id, condiciones: 'leídas', tarifa, permisos: { guardar, sincronizar, dias, enviarIA }, limites: { porDia, porMes }, fuente: { clase, de, autoridad }, ...lo de su puerto }
//   tarifa                         → ver presupuesto.js. Sin tarifa conocida no se llama, sea del puerto que sea
//   fuente.clase                   → 'oficial' (solo para lo que enumera en de: ['dolar|USDMXN', 'tasa']), 'secundaria' o 'no_verificada', que es lo que vale si no dice nada
//   datos.trae({ que, id, dia })   → [{ id, fecha, valor, unidad, origen, provisional?, publicado?, disponible? }]; si no existe, []. Cuándo se recibió lo anota este puerto con su reloj; si el adaptador manda recibido, no se usa. También { filas, crudo }: crudo es la respuesta original. Se busca cada dato en ella; si dice otra cosa, se rechaza todo, y sin crudo nada queda confirmado
//   precio                         → 'cierre' o 'ajustado' (por divisiones o dividendos): qué clase de precio entrega cuando se le pide 'cierre'. Lo declara quien leyó sus condiciones; sin eso no se confirma ni llega a los motores
//   simbolos                       → { USDMXN: 'SF00000' }: cómo llama ese proveedor a cada identificador, si no es igual
//   noticias.trae({ id, desde })   → [{ titulo, url, publicado, medio, empresas: [], origen }]
//   ia.lee({ tarea, documentos })  → { motor, version, consumo: { ent, sal }, fichas: [] }, y además tope(pedido) y version
//   almacen                        → ver almacen.js
// Un error puede traer tipo: 'cuota' | 'caido' | 'formato' | 'tiempo'. El mensaje original nunca se muestra ni se guarda: podría contener una clave.
// Días en UTC.
import { canon } from '../diario.js';
import * as A from './almacen.js';
import * as B from './presupuesto.js';
import * as I from './ficha.js';
import * as V from './privacidad.js';
import { dia, instante, ubica, CONCEPTO, CONCEPTOS, PESO } from './traza.js';
import { sella } from './recibo.js';
export const PUERTOS = { datos: ['trae'], noticias: ['trae'], ia: ['lee', 'tope'], almacen: ['pon', 'dame', 'lista', 'borra'] };
export const APAGADO = { datos: { usar: [] }, noticias: { usar: [] }, ia: { usar: [] }, almacen: { usar: [] }, presupuesto: { tope: 0 }, autorizaciones: [] };
export const POR = { apagado: 'Está apagado.', caido: 'No respondió.', tiempo: 'Tardó demasiado.', formato: 'Respondió algo que no se entiende.', cuota: 'Se acabó su cupo.', pausa: 'Falló varias veces: descansa un rato.', vacio: 'No lo tiene.', viejo: 'Su dato es viejo.', incompleto: 'Le faltan días.', provisional: 'Su dato es provisional.', tope: 'Llegaría al tope de gasto.', sinTarifa: 'No se conoce su precio.', tarifaVieja: 'Su precio se revisó hace más de 30 días.', facturable: 'Dice costar cero, pero podría cobrar al pasarse de lo gratuito.', sinMaximo: 'No se sabe cuánto podría gastar, o dice menos de lo posible.', libro: 'No se pudo anotar el gasto: no se envía.', rechazada: 'Su respuesta no se pudo comprobar.', ambiguo: 'Da varias cifras para lo mismo: no se usa ninguna.', privado: 'El documento no está marcado como público o contiene datos privados.', tarea: 'Esa tarea no está en la lista.', permiso: 'Quien entregó el documento no permite enviarlo a una IA.', almacen: 'El almacén no respondió.', excedido: 'Gastó más de lo que dijo: queda detenido.' };
const dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, limpio = x => JSON.parse(JSON.stringify(x)), texto = x => typeof x === 'string' && x.trim().length > 0;
const RESERVADOS = ['norte', 'usuario', 'app'], PERMISOS = ['guardar', 'sincronizar', 'dias', 'enviarIA'], permisosValidos = p => p == null || (typeof p === 'object' && Object.keys(p).every(k => PERMISOS.includes(k)) && ['guardar', 'sincronizar', 'enviarIA'].every(k => p[k] === undefined || typeof p[k] === 'boolean') && A.diasValidos(p.dias));
const fuenteValida = f => f == null || (typeof f === 'object' && Object.keys(f).every(k => ['clase', 'de', 'autoridad'].includes(k)) && PESO.includes(f.clase) && (f.clase !== 'oficial' || (texto(f.autoridad) && Array.isArray(f.de) && f.de.length > 0 && f.de.every(texto))));
// Una fuente es oficial de algo, no de todo: un banco central lo es de su tipo de cambio, no del precio de una acción
export const claseDe = (a, que, id) => { const f = a?.fuente; if (!f || !fuenteValida(f)) return 'no_verificada'; if (f.clase !== 'oficial') return f.clase; return f.de.includes(que) || f.de.includes(`${que}|${id}`) ? 'oficial' : 'secundaria'; };
const enlace = u => { try { const x = new URL(u); if (x.protocol !== 'https:' || x.username || x.password) return null; x.hash = ''; return x.href; } catch { return null; } };
const falla = (tipo, x = {}) => Object.assign(new Error(tipo), { tipo, propio: true }, x);

export function registro() {
  const m = Object.fromEntries(Object.keys(PUERTOS).map(k => [k, new Map()]));
  return {
    agrega(puerto, a) {
      const e = []; if (!Object.hasOwn(PUERTOS, puerto)) e.push('Ese puerto no existe.'); else {
        if (!a?.id || typeof a.id !== 'string' || !/^[\w-]{1,40}$/.test(a.id)) e.push('Falta su nombre.'); else { if (RESERVADOS.includes(a.id.toLowerCase())) e.push('Ese nombre está reservado.'); if (m[puerto].has(a.id)) e.push('Ya hay uno con ese nombre.'); }
        if (a?.condiciones !== 'leídas') e.push('No se han leído sus condiciones.'); for (const f of PUERTOS[puerto]) if (typeof a?.[f] !== 'function') e.push(`Le falta ${f}.`); if (puerto === 'ia' && !texto(a?.version)) e.push('Le falta su versión.');
        if (!permisosValidos(a?.permisos)) e.push('Sus permisos no se entienden.'); if (!B.limitesValidos(a?.limites)) e.push('Sus límites no se entienden.'); if (a?.tarifa != null && !B.tarifaValida(a.tarifa)) e.push('Su tarifa no se entiende.'); if (!fuenteValida(a?.fuente)) e.push('Su clase de fuente no se entiende.'); if (a?.precio != null && !CONCEPTOS.includes(a.precio)) e.push('Su clase de precio no se entiende.');
      } if (e.length) throw new Error(e.join(' ')); m[puerto].set(a.id, a); return this;
    },
    dame: (p, id) => m[p].get(id) || null, lista: p => [...m[p].keys()],
    // El mismo nombre en dos puertos: vale lo más estricto
    permisos: o => { if (o === 'norte') return { guardar: true, sincronizar: true, enviarIA: false }; const l = ['datos', 'noticias', 'ia'].map(p => m[p].get(o)).filter(Boolean); if (!l.length || !l.every(a => permisosValidos(a.permisos))) return {}; const t = k => l.every(a => a.permisos?.[k] === true); return { guardar: t('guardar'), sincronizar: t('sincronizar'), enviarIA: t('enviarIA'), dias: Math.min(...l.map(a => a.permisos?.dias ?? Infinity)) }; }
  };
}

const OPCIONES = { datos: ['usar', 'vigencia', 'tol', 'resoluciones'], noticias: ['usar'], ia: ['usar'], almacen: ['usar'], presupuesto: ['tope'] }, enRango = (x, a, b) => typeof x === 'number' && x >= a && x <= b;
function revisaConfig(c, R) {
  const mal = t => { throw new Error(t); }; for (const k of Object.keys(c)) if (!Object.hasOwn(APAGADO, k)) mal(`La configuración tiene algo desconocido: ${k}.`);
  for (const [p, l] of Object.entries(OPCIONES)) for (const k of Object.keys(c[p])) if (!l.includes(k)) mal(`La configuración de ${p} tiene algo desconocido: ${k}.`); for (const p of Object.keys(PUERTOS)) { if (!Array.isArray(c[p].usar) || new Set(c[p].usar).size !== c[p].usar.length) mal(`La lista de ${p} no se entiende.`); for (const id of c[p].usar) if (!R.dame(p, id)) mal(`No existe ${id} para ${p}.`); }
  if (c.almacen.usar.length > 1) mal('El almacén es uno solo.'); if (!enRango(c.datos.vigencia ?? 5, 0, 3660)) mal('La vigencia no es un número de días.'); if (!enRango(c.datos.tol ?? .01, 0, .5)) mal('La tolerancia no se entiende.'); if (!Array.isArray(c.autorizaciones) || !Array.isArray(c.datos.resoluciones ?? [])) mal('Las autorizaciones o resoluciones no se entienden.'); if (!enRango(c.presupuesto.tope ?? 0, 0, 1e6)) mal('El tope de gasto no es un número.');
}
// Días hábiles sin dato entre el primero y el último (o desde que se pidió). Puede haber festivos: por eso es un aviso y no un error
function huecos(filas, desde = null) { const hay = new Set(filas.map(f => f.fecha)), o = []; for (let t = Date.parse(desde && desde < filas[0].fecha ? desde : filas[0].fecha), z = Date.parse(filas.at(-1).fecha); t <= z; t += 864e5) { const d = new Date(t), k = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 && !hay.has(k)) o.push(k); } return o; }

// reloj: milisegundos. libro: dónde se lleva el gasto (presupuesto.js); uno compartido si hay varios aparatos.
// catalogo: () => [identificadores que se pueden pedir]; sin él, cualquiera con forma pública. Pedir solo lo que tienes ya dice qué tienes: conviene una lista amplia y comparar en el aparato.
// privado: () => lo que nunca debe salir (privacidad.js, deEstado). Sin él, no se envía nada a una IA ni a un almacén externo. traza: una de traza.js; si se da, cada dato usado queda registrado con su original
export function monta(config, R, { reloj = Date.now, libro = null, pausa = 15 * 6e4, espera = 2e4, privado = null, catalogo = null, traza = null } = {}) {
  const c = Object.fromEntries(Object.entries(APAGADO).map(([k, v]) => [k, Array.isArray(v) ? config?.[k] ?? v : { ...v, ...(config?.[k] || {}) }])); for (const k of Object.keys(config || {})) c[k] ??= config[k]; revisaConfig(c, R); if (c.presupuesto.tope > 0 && !libro) throw new Error('Un tope de gasto necesita un libro que dure: en memoria se olvidaría al cerrar.'); if (!enRango(pausa, 0, 864e5) || !enRango(espera, 1, 6e5)) throw new Error('La pausa o la espera no se entienden.');
  const gasto = B.control({ libro: libro || B.libro(), tope: c.presupuesto.tope ?? 0, reloj }), salud = new Map(), iso = () => new Date(reloj()).toISOString(), hoy = () => iso().slice(0, 10), sal = k => { if (!salud.has(k)) salud.set(k, { seguidas: 0, hasta: 0, detenido: false }); return salud.get(k); };
  const malo = (h, tipo) => { h.seguidas++; h.cuota = tipo === 'cuota'; if (h.cuota) h.hasta = Date.parse(hoy()) + 864e5; else if (h.seguidas >= 3) { h.hasta = reloj() + pausa; h.seguidas = 0; } };
  const aTiempo = async hace => { let t; try { return await Promise.race([Promise.resolve().then(hace), new Promise((_, no) => { t = setTimeout(() => no(falla('tiempo')), espera); })]); } finally { clearTimeout(t); } };
  // ÚNICA salida hacia un proveedor, sea del puerto que sea: salud → gasto apartado → cupo → envío → cobro → lectura. lee(r) revisa la respuesta; si falla, es culpa del proveedor.
  // Nunca devuelve el mensaje del proveedor ni una falla distinta de las de POR
  async function llama(p, a, { maximo = {}, hace, lee, minimo, piso }) {
    const h = sal(p + a.id); if (h.detenido) throw falla('excedido'); if (h.hasta > reloj()) throw falla(h.cuota ? 'cuota' : 'pausa'); let ap, g = null; try { ap = await gasto.aparta(a, maximo, piso); } catch { throw falla('libro'); } if (!ap.ok) throw falla(ap.por);
    let cabe = false; try { cabe = await gasto.cupo(a); if (!cabe) await gasto.suelta(ap); } catch { throw falla('libro'); } if (!cabe) throw falla('cuota');
    const cobra = async (...x) => { try { g = await gasto.cierra(ap, ...x); if (g.excedido) h.detenido = true; } catch { g = { real: ap.max }; } return g.real; }; // si no se pudo anotar, sigue apartado completo
    let r; try { r = await aTiempo(hace); } catch (e) { const tipo = ['cuota', 'caido', 'formato', 'tiempo'].includes(e?.tipo) ? e.tipo : 'caido', costo = await cobra(null); malo(h, tipo); throw falla(tipo, { costo }); }
    let v, tipo = null, extra = {}; try { r = limpio(r); } catch { r = undefined; } const costo = await cobra(r?.consumo, minimo?.(r)); try { v = lee(r); } catch (e) { tipo = e?.propio ? e.tipo : 'formato'; extra = e?.extra || {}; } if (tipo) { malo(h, tipo); throw falla(tipo, { costo, ...extra }); } h.seguidas = 0; return { v, costo };
  }
  const nota = (id, e) => { if (!e?.propio) throw e; return { id, por: e.tipo, ...(e.costo ? { costo: e.costo } : {}), ...(e.rechazadas != null ? { rechazadas: e.rechazadas } : {}) }; };
  const sobre = (estado, x, intentos) => ({ estado, ...x, intentos, por: estado === 'apagado' ? POR.apagado : null });
  // Sin la lista de lo privado no se puede revisar nada, así que nada sale
  const mio = () => { let x = null; try { x = privado?.(); } catch { /* sigue sin lista */ } return x && Array.isArray(x.textos) && Array.isArray(x.cifras) ? x : null; }, revisa = t => { const p = mio(); return p ? V.busca(t, p) : ['falta la lista de lo privado']; };
  // Un almacén que no es local también cuesta y también recibe datos: pasa por lo mismo que los demás
  const a0 = c.almacen.usar[0], crudo = a0 ? R.dame('almacen', a0) : null, externo = crudo && crudo.lugar !== 'local';
  const porPuerta = f => async (...x) => { if (!externo) return aTiempo(() => crudo[f](...x)); if (f === 'pon') { const [k, r] = x, q = [...new Set([...revisa(k), ...revisa(canon(r.v))])]; if (r.origenes.includes('norte') || r.origenes.some(o => !R.permisos(o).guardar) || q.length) { if (!V.autorizado(c.autorizaciones, a0, V.huella([k, r.v]), hoy())) throw falla('privado'); } } let v; await llama('almacen', crudo, { hace: async () => { v = await crudo[f](...x); return null; }, lee: () => null }); return v; };
  const almacen = crudo ? A.conReglas({ id: a0, ...Object.fromEntries(PUERTOS.almacen.map(f => [f, porPuerta(f)])) }, { permisos: R.permisos, reloj }) : null;

  // --- Datos
  const vig = x => { const v = x ?? c.datos.vigencia ?? 5; if (!enRango(v, 0, 3660)) throw new Error('La vigencia no es un número de días.'); return v; };
  const limites = () => { const l = catalogo?.(); if (catalogo && !Array.isArray(l)) throw new Error('El catálogo no se entiende.'); return { privado: mio(), catalogo: l || null }; };
  function pedido({ vigencia, tol, ...x }) { const q = V.solicitud('datos', { ...x, dia: x.dia ?? hoy() }, limites()); if (q.dia > hoy()) throw new Error('Ese día todavía no llega.'); return q; } // vigencia y tol se usan aquí y no salen
  const numeros = (x, o = new Set()) => { if (typeof x === 'number') o.add(x); else if (typeof x === 'string') { const n = Number(x.replace(/,/g, '')); if (x.trim() && Number.isFinite(n)) o.add(n); } else if (x && typeof x === 'object') for (const v of Object.values(x)) numeros(v, o); return o; };
  function limpiaDatos(r, a, { id, dia: d, que }) {
    const crudo = r && !Array.isArray(r) ? r.crudo : undefined, l = Array.isArray(r) ? r : r?.filas; if (!Array.isArray(l)) throw falla('formato'); const estan = crudo === undefined ? null : numeros(crudo), busca = crudo === undefined ? null : ubica(crudo), simbolo = a.simbolos?.[id] ?? id, dia1 = new Map(), ambiguas = [], concepto = que === 'cierre' ? a.precio ?? null : null; let unidad = null;
    const rec = new Date(reloj()).toISOString(); // la hora de llegada es la nuestra, nunca la que diga el conector
    for (const f of l) { const ok = f && f.id === id && dia(f.fecha) && f.fecha <= d && typeof f.valor === 'number' && Number.isFinite(f.valor) && (!['cierre', 'dolar'].includes(que) || f.valor > 0) && texto(f.unidad) && f.origen === a.id && rec.slice(0, 10) >= f.fecha && (unidad == null || f.unidad === unidad) && (!dia1.has(f.fecha) || dia1.get(f.fecha).valor === f.valor) && (!estan || estan.has(f.valor)); if (!ok) throw falla('formato'); const pub = f.publicado == null ? null : instante(f.publicado), disp = f.disponible == null ? null : instante(f.disponible), T = [pub, disp, rec].filter(Boolean); if ((f.publicado != null && !pub) || (f.disponible != null && !disp) || T.some((t, i) => (i ? t < T[i - 1] : t.slice(0, 10) < f.fecha))) throw falla('formato');
      const donde = busca?.({ ...f, concepto: concepto || undefined }, simbolo) || null; if (donde?.mal) throw falla('formato'); unidad = f.unidad; if (donde?.ambiguo) { ambiguas.push({ id, fecha: f.fecha, origen: a.id, concepto, unidad, valores: donde.ambiguo }); continue; } dia1.set(f.fecha, { id, fecha: f.fecha, valor: f.valor, unidad, recibido: rec, origen: a.id, clase: claseDe(a, que, id), rutas: donde?.rutas || null, ...(que === 'cierre' ? { concepto: donde?.duda ? null : concepto } : {}), ...(donde?.supuesto ? { supuesto: true } : {}), ...(donde?.duda ? { duda: true } : {}), ...(pub ? { publicado: pub } : {}), ...(disp ? { disponible: disp } : {}), ...(f.provisional ? { provisional: true } : {}) }); }
    const filas = [...dia1.values()].sort((x, y) => (x.fecha < y.fecha ? -1 : 1)); return { filas, ambiguas: [...new Map(ambiguas.map(z => [z.fecha, z])).values()], crudo: crudo === undefined ? null : crudo }; // con un solo renglón imposible no se confía en los demás
  }
  async function pregunta(q) { const l = [], it = [], amb = []; for (const n of c.datos.usar) { const a = R.dame('datos', n); try { const { v, costo } = await llama('datos', a, { hace: () => a.trae({ ...q }), lee: r => limpiaDatos(r, a, q) }); it.push({ id: n, por: v.filas.length ? null : v.ambiguas.length ? 'ambiguo' : 'vacio', ...(costo ? { costo } : {}) }); amb.push(...v.ambiguas); if (v.filas.length) l.push({ origen: n, ...v }); } catch (e) { it.push(nota(n, e)); } } return { l, it, amb }; }
  const llave = f => [f.fecha, f.unidad, f.concepto ?? ''].join('|'); // un cierre no se compara con un cierre ajustado
  // Compara TODOS los días que tengan en común, no solo el último: una serie ajustada por división coincide hoy y difiere antes
  function compara(l, tol) {
    const por = new Map(), un = new Set(), cl = new Set(); for (const { filas } of l) for (const f of filas) { un.add(f.unidad); cl.add(f.concepto); if (f.provisional) continue; const k = llave(f); if (!por.has(k)) por.set(k, []); por.get(k).push({ fecha: f.fecha, origen: f.origen, valor: f.valor, unidad: f.unidad, clase: f.clase }); }
    let dif = 0, comunes = 0; const mal = []; for (const [, v] of [...por].sort()) { if (v.length < 2) continue; comunes++; const n = v.map(x => x.valor), b = Math.max(...n.map(Math.abs)), x = b ? (Math.max(...n) - Math.min(...n)) / b : 0; dif = Math.max(dif, x); if (x > tol) mal.push(...v); }
    return { estado: mal.length ? 'difieren' : comunes ? 'coinciden' : 'sin_contraste', diferencia: dif, comunes, discrepancias: mal, unidades: un.size > 1, clases: cl.size > 1 };
  }
  const tolerancia = t => { const v = t ?? c.datos.tol ?? .01; if (!enRango(v, 0, .5)) throw new Error('La tolerancia no se entiende.'); return v; };
  // Une cada fila con su original. reservas: lo que impide darla por confirmada. Una fuente oficial se basta sola en lo suyo; cualquier otra necesita que alguien más lo diga
  function rastro({ origen, filas, crudo, estado }, q, l) {
    const a = R.dame('datos', origen), otras = new Set(l.filter(z => z.origen !== origen).flatMap(z => z.filas.filter(f => !f.provisional && f.rutas).map(llave))), limpia = filas.map(({ rutas, supuesto, duda, ...f }) => sella({ ...f, estado, reservas: [...(rutas ? [] : ['No se encontró en la respuesta original del proveedor.']), ...(estado === 'viejo' ? ['Es un dato viejo.'] : []), ...(estado === 'incompleto' ? ['A su serie le faltan días.'] : []), ...(f.provisional ? ['Es provisional.'] : []), ...(f.clase !== 'oficial' && !otras.has(llave(f)) ? ['Solo lo dice una fuente.'] : []), ...(duda ? ['La respuesta original no deja claro si el precio está ajustado.'] : []), ...(q.que === 'cierre' && !f.concepto ? ['No consta si es un cierre o un cierre ajustado.'] : []), ...(supuesto ? ['La respuesta original no dice qué clase de precio es.'] : [])] }, f.recibido)); if (!traza) return { filas: limpia, aviso: null };
    try {
      const cont = { que: q.que, filas: filas.map(({ id, fecha, valor, unidad, concepto }) => ({ id, fecha, valor, unidad, ...(concepto ? { concepto } : {}) })), ...(crudo ? { crudo } : {}) }, o = traza.original({ origen, clase: claseDe(a, q.que, q.id), fecha: filas.at(-1).fecha, recibido: filas.map(f => f.recibido).sort().at(-1), contenido: cont }), al = a.simbolos?.[q.id] ?? null;
      return { filas: limpia.map((f, i) => { const r = filas[i].rutas, rutas = r ? Object.fromEntries(Object.entries(r).map(([k, p]) => [k, 'crudo/' + p])) : Object.fromEntries([['valor', 'valor'], ['unidad', 'unidad'], ['fecha', 'fecha'], ['entidad', 'id']].map(([k, c]) => [k, `filas/${i}/${c}`])); return sella({ ...f, traza: traza.dato({ de: o, entidad: f.id, alias: r ? al : null, reservas: f.reservas, valor: f.valor, unidad: f.unidad, fecha: f.fecha, concepto: f.concepto || null, rutas }) }, f.recibido); }), aviso: null };
    } catch { return { filas: [], aviso: 'No se pudo registrar de dónde sale: se recibió después de la fecha de corte o no coincide con su original.' }; }
  }
  const datos = {
    // estado: vigente | incompleto | provisional | viejo | en_conflicto | sin_datos | apagado. filas de UN solo proveedor: nunca se mezclan para completar.
    // Pregunta a todos los encendidos y los compara. Si difieren no entrega filas: entrega las discrepancias y su huella, para que tú decidas cuál usar
    async trae(x) {
      const q = pedido(x), v = vig(x.vigencia), tol = tolerancia(x.tol), nada = { entidad: q.id, filas: [], origen: null, clase: null, contraste: 'sin_contraste', discrepancias: [], ambiguas: [], avisos: [] }; if (!c.datos.usar.length) return sobre('apagado', nada, []); const { l, it, amb } = await pregunta(q); if (amb.length) { nada.ambiguas = amb.map(z => ({ ...z, ...(traza ? { traza: traza.discrepancia({ que: q.que, entidad: q.id, valores: z.valores.map(valor => ({ fecha: z.fecha, origen: z.origen, valor, unidad: z.unidad, concepto: z.concepto })) }) } : {}) })); nada.avisos = amb.map(z => `${z.origen} da varias cifras para el ${z.fecha} (${z.valores.join(', ')}): no se usa ninguna.`); } if (!l.length) return sobre(amb.length ? 'en_conflicto' : 'sin_datos', nada, it);
      for (const z of l) { const u = z.filas.at(-1); z.huecos = ['cierre', 'dolar'].includes(q.que) ? huecos(z.filas, q.desde) : []; z.estado = dias(u.fecha, q.dia) > v ? 'viejo' : u.provisional ? 'provisional' : z.ambiguas.length || z.huecos.length > Math.max(2, z.filas.length * .1) ? 'incompleto' : 'vigente'; const i = it.find(i => i.id === z.origen); if (z.estado !== 'vigente') i.por = z.estado; if (z.estado === 'viejo') i.fecha = u.fecha; }
      const R0 = ['vigente', 'incompleto', 'provisional', 'viejo'], cmp = compara(l, tol), avisos = [...nada.avisos]; let e = [...l].sort((a, b) => R0.indexOf(a.estado) - R0.indexOf(b.estado) || (a.estado === 'viejo' ? (a.filas.at(-1).fecha < b.filas.at(-1).fecha ? 1 : -1) : 0))[0];
      if (cmp.unidades) avisos.push('Las fuentes usan monedas o unidades distintas: no se compararon.'); if (cmp.clases) avisos.push('Las fuentes entregan clases de precio distintas (cierre, cierre ajustado o sin decir): no se compararon.'); if (cmp.estado === 'sin_contraste') avisos.push('Solo lo dice una fuente.');
      if (cmp.estado === 'difieren') { const h = V.huella([q.que, q.id, cmp.discrepancias]), res = (c.datos.resoluciones || []).find(z => z?.huella === h && texto(z.motivo) && l.some(y => y.origen === z.origen)); let nodo = null; if (traza) nodo = traza.discrepancia({ que: q.que, entidad: q.id, valores: cmp.discrepancias }); const d = { contraste: 'difieren', diferencia: cmp.diferencia, discrepancias: cmp.discrepancias, huella: h, ...(nodo ? { traza: nodo } : {}) }; if (!res) return sobre('en_conflicto', { ...nada, ...d, avisos: [...avisos, 'Las fuentes no coinciden. No se usa ninguna hasta que se aclare.'] }, it); e = l.find(y => y.origen === res.origen); avisos.push(`Las fuentes no coinciden. Se usa ${res.origen} porque lo decidiste: ${res.motivo}`); Object.assign(cmp, { d }); }
      if (e.huecos.length) avisos.push(`Faltan ${e.huecos.length} días hábiles. Alguno puede ser festivo.`); if (e.estado === 'viejo') avisos.push('El dato es viejo.'); if (e.estado === 'provisional') avisos.push('El último dato es provisional.'); const t = rastro(e, q, l); if (t.aviso) return sobre('sin_datos', { ...nada, avisos: [...avisos, t.aviso] }, it);
      return sobre(e.estado, { ...nada, contraste: cmp.estado, ...(cmp.d || {}), filas: t.filas, origen: e.origen, clase: e.filas[0].clase, concepto: CONCEPTO[e.filas[0].concepto] || null, huecos: e.huecos, avisos }, it);
    },
    // Solo dice si coinciden. No promedia ni escoge
    async contrasta(x) { const q = pedido(x), tol = tolerancia(x.tol), { l, it, amb } = await pregunta(q), r = compara(l, tol); return { estado: r.estado, ambiguas: amb, clases: r.clases, diferencia: r.diferencia, comunes: r.comunes, discrepancias: r.discrepancias, valores: l.map(z => { const { rutas, supuesto, duda, ...f } = z.filas.at(-1); return sella(f, f.recibido); }), intentos: it }; }
  };
  const noticias = {
    async trae(x) {
      const q = V.solicitud('noticias', x, limites()), { id, desde } = q, it = [], l = new Map(), T = reloj() + 3e5; if (!c.noticias.usar.length) return sobre('apagado', { filas: [] }, it); // aquí sí se juntan: son distintas, cada una con su origen
      for (const n of c.noticias.usar) { const a = R.dame('noticias', n); try { const { v, costo } = await llama('noticias', a, { hace: () => a.trae({ ...q }), lee: r => { if (!Array.isArray(r)) throw falla('formato'); const bien = []; let quitadas = 0; for (const x of r) { const u = enlace(x?.url), p = instante(x?.publicado); if (!u || !texto(x.titulo) || !texto(x.medio) || !Array.isArray(x.empresas) || x.origen !== a.id || !p || Date.parse(p) > T || p.slice(0, 10) < desde) { quitadas++; continue; } bien.push({ recibido: new Date(reloj()).toISOString(), titulo: x.titulo.trim().slice(0, 300), url: u, publicado: p, medio: x.medio.trim().slice(0, 80), empresas: x.empresas.filter(e => typeof e === 'string'), origen: a.id, clase: claseDe(a, 'noticia', id) }); } if (r.length && !bien.length) throw falla('formato', { extra: {} }); return { bien, quitadas }; } }); for (const x of v.bien) if (!l.has(x.url)) l.set(x.url, x); it.push({ id: n, por: v.bien.length ? null : 'vacio', quitadas: v.quitadas, ...(costo ? { costo } : {}) }); } catch (e) { it.push(nota(n, e)); } }
      const filas = [...l.values()].sort((x, y) => Date.parse(y.publicado) - Date.parse(x.publicado)), todos = it.every(i => !i.por || i.por === 'vacio'); return sobre(filas.length ? (todos ? 'vigente' : 'incompleto') : todos ? 'sin_noticias' : it.some(i => i.por === 'vacio') ? 'incompleto' : 'sin_datos', { filas }, it);
    }
  };
  // Qué impide enviar esto a una IA. Devuelve la huella que habría que autorizar, sin repetir el dato privado
  function revisaEnvio({ tarea, documentos }) { const ped = V.solicitud('ia', { tarea, documentos }), por = new Set(); if (!V.TAREAS.includes(tarea)) por.add('tarea'); const motivos = new Set(); for (const d of documentos) { if (d.publico !== true) { por.add('privado'); motivos.add('no marcado como público'); } if (!d.origen || R.permisos(d.origen).enviarIA !== true) por.add('permiso'); for (const m of revisa(d.texto)) { por.add('privado'); motivos.add(m); } } return { ok: !por.size, por: [...por], motivos: [...motivos].sort(), huella: V.huella(ped), pedido: ped }; }
  const ia = {
    revisaEnvio: x => { const { pedido: _, ...r } = revisaEnvio(x); return r; },
    // estado: leido | sin_ia | apagado. Sin IA confiable se entregan los documentos sin interpretar; lo demás de Norte sigue funcionando
    async lee({ tarea, documentos }) {
      const it = [], avisos = [], sin = e => sobre(e, { fichas: [], frases: [], confirmadas: [], motor: null, documentos: documentos.map(d => d.id), avisos }, it); if (!tarea || !documentos?.length || documentos.some(d => !texto(d?.id) || typeof d.texto !== 'string') || new Set(documentos.map(d => d.id)).size !== documentos.length) throw new Error('Falta la tarea o los documentos.'); if (!c.ia.usar.length) return sin('apagado');
      const rev = revisaEnvio({ tarea, documentos }), ped = rev.pedido, docs = documentos.map(({ id, texto }) => ({ id, texto })), cambia = (l, de, a) => (Array.isArray(l) ? l.map(f => { const i = f && typeof f === 'object' ? de.findIndex(d => d.id === f.doc) : -1; return i < 0 ? { ...f, doc: null } : { ...f, doc: a[i].id }; }) : l), largo = docs.reduce((t, d) => t + d.texto.length, 0), guardable = almacen && documentos.every(d => d.origen), quien = {}, // Con traza, cada ficha queda unida a su documento. Si el documento no trae cuándo se publicó y se recibió, no se registra
        traz = f => { const d = documentos.find(d => d.id === f.doc); if (!traza || !d?.fecha || !d.recibido) return f; try { const o = traza.original({ origen: d.origen, clase: claseDe(R.dame('noticias', d.origen) || R.dame('datos', d.origen), 'noticia'), fecha: d.fecha, recibido: d.recibido, contenido: d.texto, url: d.url || null }); return { ...f, traza: traza.interpreta({ de: o, ficha: f, ...quien }) }; } catch { avisos.push('Una ficha no se pudo unir a su documento.'); return f; } },
        da = q => ({ fichas: q.fichas.map(traz), frases: q.fichas.map(I.frase), confirmadas: I.confirmadas(q.fichas, docs), fuentes: documentos.map(d => ({ id: d.id, origen: d.origen || null, clase: claseDe(R.dame('noticias', d.origen) || R.dame('datos', d.origen), 'noticia') })) });
      for (const n of c.ia.usar) {
        const a = R.dame('ia', n); if (!rev.ok && (rev.por.includes('tarea') || !V.autorizado(c.autorizaciones, n, rev.huella, hoy()))) { it.push({ id: n, por: rev.por[0], motivos: rev.motivos, huella: rev.huella }); continue; }
        const clave = `ia:${n}:${a.version}:${rev.huella.slice(0, 32)}`; if (guardable) { let ya = null; try { ya = await almacen.dame(clave); } catch { avisos.push('No se pudo leer el almacén.'); } const q = ya && I.acepta(cambia(ya.fichas, ped.documentos, docs), docs); if (q?.ok) { Object.assign(quien, { motor: ya.motor, version: ya.version }); it.push({ id: n, por: null, guardada: true }); return sobre('leido', { motor: ya.motor, version: ya.version, ...da(q), rechazadas: [], costo: 0, avisos }, it); } }
        let maximo = null; try { maximo = a.tope(limpio(ped)); } catch { maximo = null; } if (!maximo || typeof maximo !== 'object') { it.push({ id: n, por: 'sinMaximo' }); continue; }
        try {
          // Ningún texto se lee con menos de una unidad por cada 20 letras: un consumo menor no es creíble y se cobra el máximo
          const { v, costo } = await llama('ia', a, { maximo, piso: { ent: largo / 20, sal: 1 }, minimo: r => ({ ent: Math.max(1, largo / 20), sal: Math.max(1, canon(r?.fichas ?? null).length / 20) }), hace: () => a.lee(limpio(ped)), lee: r => { if (!r || !texto(r.motor) || r.version !== a.version) throw falla('formato'); const q = I.acepta(cambia(r.fichas, ped.documentos, docs), docs); if (!q.ok) throw falla('rechazada', { extra: { rechazadas: q.rechazadas.length } }); return { motor: r.motor, version: r.version, q }; } });
          Object.assign(quien, { motor: v.motor, version: v.version }); it.push({ id: n, por: null, costo }); let guardado = false; if (guardable) { const g = await almacen.pon(clave, { motor: v.motor, version: v.version, fichas: cambia(v.q.fichas.map(I.cruda), docs, ped.documentos) }, [n, ...new Set(documentos.map(d => d.origen))]); guardado = g.ok; if (!g.ok) avisos.push('La respuesta llegó, pero no se guardó.'); } return sobre('leido', { motor: v.motor, version: v.version, ...da(v.q), rechazadas: v.q.rechazadas, costo, guardado, avisos }, it);
        } catch (e) { it.push(nota(n, e)); }
      }
      return sin('sin_ia');
    }
  };
  return { datos, noticias, ia, almacen, hora: iso, estado: () => Object.fromEntries([...salud].map(([k, v]) => [k, { ...v }])), encendidos: Object.fromEntries(Object.keys(PUERTOS).map(p => [p, [...c[p].usar]])) };
}
