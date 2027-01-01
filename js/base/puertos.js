// Base intercambiable. Cuatro puertos que se eligen por separado: datos, noticias, ia y almacen. El resto de Norte solo conoce estas funciones.
// Cambiar de proveedor es cambiar la configuración; agregar uno es escribir su adaptador. Aquí no hay direcciones, claves ni proveedores reales.
//
// Configuración:  { datos: { usar: ['a', 'b'], vigencia: 5 }, noticias: { usar: [] }, ia: { usar: [] }, almacen: { usar: ['memoria'] }, presupuesto: { tope: 0 } }
//   usar: en orden de preferencia. Lista vacía = apagado, que es como empieza todo.
// Adaptador: { id, condiciones: 'leídas', permisos: { guardar, sincronizar, dias }, limites: { porDia, porMes }, ...lo de su puerto }
//   datos.trae({ que, id, dia })   → [{ id, fecha, valor, unidad, recibido, origen, provisional? }]; si no existe, []
//   noticias.trae({ id, desde })   → [{ titulo, url, publicado, medio, empresas: [], origen }]
//   ia.lee({ tarea, documentos })  → { motor, version, consumo: { ent, sal }, fichas: [] }, y además tope(pedido) y tarifa
//   almacen                        → ver almacen.js
// Un error puede traer tipo: 'cuota' | 'caido' | 'formato' | 'tiempo'. El mensaje original nunca se muestra ni se guarda: podría contener una clave.
import { sha256, canon } from '../diario.js';
import * as A from './almacen.js';
import * as B from './presupuesto.js';
import * as I from './ficha.js';
export const PUERTOS = { datos: ['trae'], noticias: ['trae'], ia: ['lee', 'tope'], almacen: ['pon', 'dame', 'lista', 'borra'] };
export const APAGADO = { datos: { usar: [] }, noticias: { usar: [] }, ia: { usar: [] }, almacen: { usar: [] }, presupuesto: { tope: 0 } };
export const POR = { apagado: 'Está apagado.', caido: 'No respondió.', tiempo: 'Tardó demasiado.', formato: 'Respondió algo que no se entiende.', cuota: 'Se acabó su cupo.', pausa: 'Falló varias veces: descansa un rato.', vacio: 'No lo tiene.', viejo: 'Su dato es viejo.', tope: 'Llegaría al tope de gasto.', sinTarifa: 'No se conoce su precio.', tarifaVieja: 'Su precio se revisó hace más de 30 días.', sinMaximo: 'No se sabe cuánto podría gastar.', rechazada: 'Su respuesta no se pudo comprobar.', privado: 'El documento no está marcado como público.', excedido: 'Gastó más de lo que dijo: queda detenido.' };
const DIA = /^\d{4}-\d\d-\d\d$/, dia = d => DIA.test(d || '') && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d, dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const enlace = u => { try { const x = new URL(u); if (x.protocol !== 'https:' || x.username || x.password) return null; x.hash = ''; return x.href; } catch { return null; } };
const falla = (tipo, x = {}) => Object.assign(new Error(tipo), { tipo }, x);

export function registro() {
  const m = Object.fromEntries(Object.keys(PUERTOS).map(k => [k, new Map()]));
  return { agrega(puerto, a) { const e = []; if (!PUERTOS[puerto]) e.push('Ese puerto no existe.'); else { if (!a?.id || !/^[\w-]{1,40}$/.test(a.id)) e.push('Falta su nombre.'); if (a?.condiciones !== 'leídas') e.push('No se han leído sus condiciones.'); for (const f of PUERTOS[puerto]) if (typeof a?.[f] !== 'function') e.push(`Le falta ${f}.`); if (a?.id && m[puerto].has(a.id)) e.push('Ya hay uno con ese nombre.'); } if (e.length) throw new Error(e.join(' ')); m[puerto].set(a.id, a); return this; },
    dame: (p, id) => m[p].get(id) || null, lista: p => [...m[p].keys()], permisos: o => { const l = ['datos', 'noticias', 'ia'].map(p => m[p].get(o)).filter(Boolean); if (o === 'norte') return { guardar: true, sincronizar: true }; if (!l.length) return {}; return { guardar: l.every(a => a.permisos?.guardar === true), sincronizar: l.every(a => a.permisos?.sincronizar === true), dias: Math.min(...l.map(a => a.permisos?.dias ?? Infinity)) }; } };
}

// reloj: milisegundos. libro: dónde se lleva el gasto (presupuesto.js); uno compartido si hay varios aparatos
export function monta(config, R, { reloj = Date.now, libro = null, pausa = 15 * 6e4, espera = 2e4 } = {}) {
  const c = Object.fromEntries(Object.entries(APAGADO).map(([k, v]) => [k, { ...v, ...(config?.[k] || {}) }])), gasto = B.control({ libro: libro || B.libro(), tope: c.presupuesto.tope, reloj }), salud = new Map(), hoy = () => new Date(reloj()).toISOString().slice(0, 10), iso = () => new Date(reloj()).toISOString();
  for (const p of Object.keys(PUERTOS)) for (const id of c[p].usar) if (!R.dame(p, id)) throw new Error(`No existe ${id} para ${p}.`); if (c.almacen.usar.length > 1) throw new Error('El almacén es uno solo.'); if (c.presupuesto.tope > 0 && !libro) throw new Error('Un tope de gasto necesita un libro que dure: en memoria se olvidaría al cerrar.');
  const a0 = c.almacen.usar[0], almacen = a0 ? A.conReglas(R.dame('almacen', a0), { permisos: R.permisos, reloj }) : null, sal = k => { if (!salud.has(k)) salud.set(k, { seguidas: 0, hasta: 0, detenido: false }); return salud.get(k); };
  // Un intento. Anota fallas; con tres seguidas descansa. Nunca devuelve el mensaje del proveedor
  async function intenta(p, a, hace) {
    const h = sal(p + a.id); if (h.detenido) throw falla('excedido'); if (h.hasta > reloj()) throw falla(h.cuota ? 'cuota' : 'pausa'); if (!(await gasto.cupo(a))) throw falla('cuota', { sinEnviar: true }); let t;
    try { const r = await Promise.race([Promise.resolve().then(hace), new Promise((_, no) => { t = setTimeout(() => no(falla('tiempo')), espera); })]); return r; } catch (e) { const tipo = ['cuota', 'caido', 'formato', 'tiempo'].includes(e?.tipo) ? e.tipo : 'caido'; malo(h, tipo); throw falla(tipo); } finally { clearTimeout(t); }
  }
  const malo = (h, tipo) => { h.seguidas++; h.cuota = tipo === 'cuota'; if (h.cuota) h.hasta = Date.parse(hoy()) + 864e5; else if (h.seguidas >= 3) { h.hasta = reloj() + pausa; h.seguidas = 0; } }, bueno = (p, a) => { sal(p + a.id).seguidas = 0; };
  const sobre = (estado, x, intentos) => ({ estado, ...x, intentos, por: estado === 'apagado' ? POR.apagado : null });

  const datos = {
    // estado: vigente | provisional | viejo | sin_datos | apagado. filas de UN solo proveedor: nunca se mezclan para completar
    async trae({ que, id, dia: d = hoy(), vigencia = c.datos.vigencia ?? 5 }) {
      if (!que || !id || !dia(d)) throw new Error('Falta qué dato, de quién o de qué día.'); const it = []; let viejo = null; if (!c.datos.usar.length) return sobre('apagado', { filas: [], origen: null }, it);
      for (const n of c.datos.usar) { const a = R.dame('datos', n); try { const r = await intenta('datos', a, () => a.trae({ que, id, dia: d })), filas = limpiaDatos(r, { a, id, d, que }); bueno('datos', a); if (!filas.length) { it.push({ id: n, por: 'vacio' }); continue; } const u = filas.at(-1); if (dias(u.fecha, d) > vigencia) { it.push({ id: n, por: 'viejo', fecha: u.fecha }); if (!viejo || u.fecha > viejo.filas.at(-1).fecha) viejo = { filas, origen: n }; continue; } it.push({ id: n, por: null }); return sobre(u.provisional ? 'provisional' : 'vigente', { filas, origen: n }, it); } catch (e) { if (!e.tipo) throw e; it.push({ id: n, por: e.tipo }); } }
      return viejo ? sobre('viejo', viejo, it) : sobre('sin_datos', { filas: [], origen: null }, it);
    },
    // Pregunta a todos y dice si coinciden. No promedia ni escoge
    async contrasta({ que, id, dia: d = hoy(), tol = .01 }) { const l = []; for (const n of c.datos.usar) { const a = R.dame('datos', n); try { const f = limpiaDatos(await intenta('datos', a, () => a.trae({ que, id, dia: d })), { a, id, d, que }).at(-1); bueno('datos', a); if (f) l.push(f); } catch (e) { if (!e.tipo) throw e; } } const q = l.filter(f => f.fecha === l[0].fecha && f.unidad === l[0].unidad && !f.provisional); if (q.length < 2) return { estado: 'sin_contraste', valores: l }; const v = q.map(f => f.valor), dif = Math.max(...v) - Math.min(...v), base = Math.max(...v.map(Math.abs)); return { estado: dif <= tol * base ? 'coinciden' : 'difieren', diferencia: base ? dif / base : 0, valores: l }; }
  };
  function limpiaDatos(r, { a, id, d, que }) {
    if (!Array.isArray(r)) { malo(sal('datos' + a.id), 'formato'); throw falla('formato'); } const T = reloj() + 3e5, dia1 = new Map(); let mal = 0, unidad = null;
    for (const f of r) { const ok = f && f.id === id && dia(f.fecha) && f.fecha <= d && typeof f.valor === 'number' && Number.isFinite(f.valor) && (!['cierre', 'dolar'].includes(que) || f.valor > 0) && typeof f.unidad === 'string' && f.unidad && f.origen === a.id && Date.parse(f.recibido) <= T && (unidad == null || f.unidad === unidad) && (!dia1.has(f.fecha) || dia1.get(f.fecha).valor === f.valor); if (!ok) { mal++; continue; } unidad = f.unidad; dia1.set(f.fecha, { id, fecha: f.fecha, valor: f.valor, unidad, recibido: f.recibido, origen: a.id, ...(f.provisional ? { provisional: true } : {}) }); }
    if (mal) { malo(sal('datos' + a.id), 'formato'); throw falla('formato'); } return [...dia1.values()].sort((x, y) => (x.fecha < y.fecha ? -1 : 1)); // con un solo renglón imposible no se confía en los demás
  }
  const noticias = {
    async trae({ id, desde }) {
      if (!id || !dia(desde)) throw new Error('Falta de quién o desde cuándo.'); const it = [], l = new Map(), T = reloj() + 3e5; if (!c.noticias.usar.length) return sobre('apagado', { filas: [] }, it); // aquí sí se juntan: son distintas, cada una con su origen
      for (const n of c.noticias.usar) { const a = R.dame('noticias', n); try { const r = await intenta('noticias', a, () => a.trae({ id, desde })); if (!Array.isArray(r)) { malo(sal('noticias' + a.id), 'formato'); throw falla('formato'); } bueno('noticias', a); let k = 0, quitadas = 0; for (const x of r) { const u = enlace(x?.url), p = Date.parse(x?.publicado); if (!u || !x.titulo?.trim?.() || !x.medio || !Array.isArray(x.empresas) || x.origen !== a.id || !(p <= T) || x.publicado.slice(0, 10) < desde) { quitadas++; continue; } if (l.has(u)) { k++; continue; } l.set(u, { titulo: x.titulo.trim().slice(0, 300), url: u, publicado: x.publicado, medio: x.medio, empresas: x.empresas.filter(e => typeof e === 'string'), origen: a.id }); k++; } it.push({ id: n, por: k || !r.length ? (r.length ? null : 'vacio') : 'formato', quitadas }); } catch (e) { if (!e.tipo) throw e; it.push({ id: n, por: e.tipo }); } }
      const filas = [...l.values()].sort((x, y) => Date.parse(y.publicado) - Date.parse(x.publicado)); return sobre(filas.length ? (it.every(i => !i.por || i.por === 'vacio') ? 'vigente' : 'incompleto') : it.some(i => i.por === 'vacio') ? 'sin_noticias' : 'sin_datos', { filas }, it);
    }
  };
  const ia = {
    // estado: leido | sin_ia | apagado. Sin IA confiable se entregan los documentos sin interpretar; lo demás de Norte sigue funcionando
    async lee({ tarea, documentos }) {
      const it = [], sin = (e, x = {}) => sobre(e, { fichas: [], frases: [], motor: null, documentos: documentos.map(d => d.id), ...x }, it); if (!tarea || !documentos?.length || documentos.some(d => !d.id || typeof d.texto !== 'string') || new Set(documentos.map(d => d.id)).size !== documentos.length) throw new Error('Falta la tarea o los documentos.'); if (!c.ia.usar.length) return sin('apagado'); if (documentos.some(d => d.publico !== true)) { it.push({ id: null, por: 'privado' }); return sin('sin_ia'); }
      const docs = documentos.map(({ id, texto }) => ({ id, texto })), ped = { tarea, documentos: docs };
      for (const n of c.ia.usar) { const a = R.dame('ia', n), clave = `ia:${n}:${a.version}:${sha256(canon(ped)).slice(0, 32)}`, ya = almacen && (await almacen.dame(clave)); if (ya) { const q = I.acepta(ya.fichas, docs); if (q.ok) { it.push({ id: n, por: null, guardada: true }); return sobre('leido', { ...ya, fichas: q.fichas, frases: q.fichas.map(I.frase), rechazadas: [], costo: 0 }, it); } }
        const h = sal('ia' + n); if (h.detenido || h.hasta > reloj()) { it.push({ id: n, por: h.detenido ? 'excedido' : h.cuota ? 'cuota' : 'pausa' }); continue; } const ap = await gasto.aparta(a, a.tope(structuredClone(ped))); if (!ap.ok) { it.push({ id: n, por: ap.por }); continue; } let r = null, por = null, enviado = true; try { r = await intenta('ia', a, () => a.lee(structuredClone(ped))); } catch (e) { if (!e.tipo) { await gasto.cierra(ap, null); throw e; } por = e.tipo; enviado = !e.sinEnviar; }
        const g = await gasto.cierra(ap, enviado ? r?.consumo : { ent: 0, sal: 0 }); if (g.excedido) h.detenido = true; if (!por && (r?.motor == null || r.version !== a.version)) { por = 'formato'; malo(h, por); } const q = por ? null : I.acepta(r.fichas, docs); if (q && !q.ok) { por = 'rechazada'; malo(h, por); } if (por) { it.push({ id: n, por, costo: g.real, ...(q ? { rechazadas: q.rechazadas.length } : {}) }); continue; } bueno('ia', a); it.push({ id: n, por: null, costo: g.real });
        const o = { motor: r.motor, version: r.version, fichas: q.fichas }; if (almacen && documentos.every(d => d.origen)) await almacen.pon(clave, o, [n, ...new Set(documentos.map(d => d.origen))]); return sobre('leido', { ...o, frases: q.fichas.map(I.frase), rechazadas: q.rechazadas, costo: g.real }, it); }
      return sin('sin_ia');
    }
  };
  return { datos, noticias, ia, almacen, hora: iso, estado: () => Object.fromEntries([...salud].map(([k, v]) => [k, { ...v }])), encendidos: Object.fromEntries(Object.keys(PUERTOS).map(p => [p, [...c[p].usar]])) };
}
