// Ficha de decisión: lo que se sabía, por qué, qué podría salir mal y cuánto cabe en TU situación, escrito antes de decidir.
// Se guarda en el diario con su cadena de huellas: la original nunca se reescribe; cada cambio es un registro nuevo con su motivo.
//
// No es el Portafolio Norte simulado (js/motores/norte.js). Aquel mide si las recomendaciones acertaron, sin tu dinero; esto es una propuesta
// para ti, con tus límites. Usan registros distintos y ninguno escribe en el otro. paraPortafolio() entrega solo lo público, sin cantidades.
// Nada aquí compra, vende, mueve dinero ni cambia saldos o límites. Tampoco hay estrategias: solo el formato y sus comprobaciones.
import * as C from '../core.js';
import * as D from '../decisiones.js';
import * as G from '../riesgo.js';
import { append, intact } from '../diario.js';
import { dinero, estados } from '../situacion/estado.js';
const { r2, todayStr, addDays } = C, DIA = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && C.ymd(C.parseD(d)) === d, txt = v => (typeof v === 'string' ? v.trim() : '') || null, lista = v => (Array.isArray(v) ? v : v ? [v] : []).map(txt).filter(Boolean), pos = v => typeof v === 'number' && isFinite(v) && v > 0, $ = n => '$' + n.toLocaleString('es-MX', { maximumFractionDigits: 2 });
export const ACCIONES = { compra: 'Comprar', venta: 'Vender', mantener: 'Mantener', nada: 'No hacer nada' }, RESPUESTAS = { aceptada: 'Aceptada', rechazada: 'Rechazada', pospuesta: 'Pospuesta' };
export const CAMPOS = ['accion', 'instrumento', 'evidencia', 'motivos', 'seNota', 'estrategia', 'supuestos', 'riesgos', 'contra', 'horizonte', 'entrada', 'salida', 'rango', 'cantidad', 'escenarios', 'metodo', 'costos', 'alternativas', 'noHacerNada', 'vigencia', 'cuenta'];
const TIPO = { ficha: 'ficha_decision', cambio: 'ficha_cambio', respuesta: 'ficha_respuesta', retiro: 'ficha_retiro', operacion: 'ficha_operacion' };
const ev = (s, t) => (s.wealth?.journal || []).filter(e => e.type === t && intact(e)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)), mueve = x => ['compra', 'venta'].includes(x.accion);

// ---------- Validar ----------
// errs: no se puede guardar. faltan: se guarda, pero no permite concluir
function limpia(x, antes = []) {
  const errs = [], raro = Object.keys(x).filter(k => !CAMPOS.includes(k)); if (raro.length) return { errs: [`No se reconoce: ${raro.join(', ')}.`] }; const T = todayStr(), i = x.instrumento || {}, conocida = new Map(antes.map(e => [llave(e), e.recibida]));
  for (const k of ['evidencia', 'escenarios']) if (x[k] != null && !(Array.isArray(x[k]) && x[k].every(e => e && typeof e === 'object' && !Array.isArray(e)))) return { errs: [`«${k}» debe ser una lista de registros.`] }; for (const k of ['instrumento', 'seNota', 'rango', 'cantidad', 'costos']) if (x[k] != null && (typeof x[k] !== 'object' || Array.isArray(x[k]))) return { errs: [`Revisa «${k}»: no tiene la forma esperada.`] };
  if (!ACCIONES[x.accion]) errs.push('Elige qué propone.'); const q = { accion: x.accion, instrumento: txt(i.ticker) || txt(i.nombre) ? { ticker: txt(i.ticker)?.toUpperCase() || null, nombre: txt(i.nombre), cur: i.cur || null, kind: i.kind || null, usd: i.usd ?? null, sector: txt(i.sector) } : null };
  if (q.instrumento && q.instrumento.cur && !['MXN', 'USD'].includes(q.instrumento.cur)) errs.push('Solo pesos o dólares.'); if (mueve(x) && !(q.instrumento?.ticker && q.instrumento.cur)) errs.push('Falta la inversión y su moneda.');
  // "fecha" es la que dice la fuente; "recibida" la pone Norte y es la que cuenta para saber qué se sabía
  q.evidencia = (x.evidencia || []).map(e => { const z = { de: txt(e.de), dato: txt(e.dato), fecha: e.fecha || null, enlace: txt(e.enlace) }; if (!z.de || !z.dato) errs.push('Cada evidencia necesita su fuente y qué dice.'); if (z.fecha && !DIA(z.fecha)) errs.push('Una fecha de la evidencia no existe.'); if (z.fecha > T) errs.push(`«${z.de}» tiene una fecha futura: no se podía saber.`); return { ...z, recibida: conocida.get(llave(z)) || T }; });
  for (const k of ['motivos', 'supuestos', 'riesgos', 'contra', 'entrada', 'salida', 'alternativas']) q[k] = lista(x[k]); for (const k of ['estrategia', 'metodo', 'noHacerNada']) q[k] = txt(x[k]); q.cuenta = x.cuenta || null;
  q.seNota = x.seNota ? { dato: txt(x.seNota.dato), para: x.seNota.para } : null; if (q.seNota && (!q.seNota.dato || !DIA(q.seNota.para) || q.seNota.para <= T)) errs.push('Di qué dato mostraría si se cumplió y para qué fecha, después de hoy.');
  q.horizonte = x.horizonte ?? null; if (q.horizonte != null && !DIA(q.horizonte)) errs.push('El horizonte es una fecha.'); q.vigencia = x.vigencia ?? null; if (q.vigencia != null && !DIA(q.vigencia)) errs.push('La vigencia es una fecha.'); if (mueve(x) && !(q.vigencia > T)) errs.push('Indica hasta qué día vale, después de hoy.'); if (q.horizonte && q.horizonte <= T) errs.push('El horizonte debe ser después de hoy.'); else if (q.horizonte && q.vigencia && q.horizonte < q.vigencia) errs.push('El horizonte no puede terminar antes que la vigencia.');
  q.rango = x.rango ? { min: x.rango.min ?? 0, max: x.rango.max } : null; if (q.rango && (!pos(q.rango.max) || !(typeof q.rango.min === 'number' && q.rango.min >= 0) || q.rango.min > q.rango.max)) errs.push('Revisa el rango en pesos.');
  const c = x.cantidad; q.cantidad = null; if (c) { const t = c.titulos != null; if (!mueve(x)) errs.push('Mantener o no hacer nada no lleva cantidad.'); else if (t ? !pos(c.titulos) || !pos(c.precio) || q.instrumento?.cur === 'USD' && !pos(c.tc) : !pos(c.monto)) errs.push(t ? 'Para proponer títulos hacen falta el precio y, en dólares, el tipo de cambio.' : 'Revisa la cantidad.'); else { const monto = r2(t ? c.titulos * c.precio * (q.instrumento?.cur === 'USD' ? c.tc : 1) : c.monto); q.cantidad = { monto, ...(t ? { titulos: c.titulos, precio: c.precio, ...(c.tc ? { tc: c.tc } : {}) } : {}) }; if (!q.rango) errs.push('Falta el rango de inversión.'); else if (monto < q.rango.min - .005 || monto > q.rango.max + .005) errs.push(`La cantidad (${$(monto)}) queda fuera del rango.`); } }
  q.costos = x.costos ? { comision: x.costos.comision ?? null, impuestos: txt(x.costos.impuestos), otros: txt(x.costos.otros) } : null; if (q.costos?.comision != null && !(q.costos.comision >= 0)) errs.push('Revisa la comisión.');
  // Resultados posibles en proporción: -0.2 es perder 20 %. Una probabilidad sin método es un invento
  q.escenarios = (x.escenarios || []).map(e => ({ nombre: txt(e.nombre), r: e.r, ...(e.p != null ? { p: e.p } : {}) })); if (q.escenarios.some(e => !e.nombre || typeof e.r !== 'number' || !isFinite(e.r) || e.r < -1)) errs.push('Cada escenario necesita nombre y resultado; no se puede perder más del 100 %.'); const con = q.escenarios.filter(e => e.p != null); if (con.length && !q.metodo) errs.push('No se aceptan probabilidades sin decir con qué método se calcularon.'); if (con.length && (con.length !== q.escenarios.length || con.some(e => !(e.p >= 0 && e.p <= 1)) || Math.abs(con.reduce((n, e) => n + e.p, 0) - 1) > 1e-6)) errs.push('Las probabilidades deben estar en todos los escenarios y sumar 100 %.');
  return { errs: [...new Set(errs)], q };
}
const llave = e => [e.de, e.dato, e.fecha || ''].join('|');
const PIDE = [['motivos', 'por qué'], ['evidencia', 'evidencia con su fuente'], ['estrategia', 'a qué estrategia pertenece'], ['supuestos', 'qué se está suponiendo'], ['riesgos', 'los riesgos'], ['contra', 'el mejor argumento en contra'], ['horizonte', 'el horizonte'], ['salida', 'qué haría cambiar de opinión'], ['costos', 'costos e impuestos'], ['alternativas', 'contra qué se comparó'], ['noHacerNada', 'qué pasa si no haces nada'], ['seNota', 'qué dato mostraría si se cumplió']], MUEVE = [['entrada', 'las condiciones de entrada'], ['rango', 'el rango de inversión'], ['cantidad', 'la cantidad'], ['escenarios', 'qué pasa si sale mal, normal o bien']];
// Lo que impide usarla como conclusión
function fondo(q) {
  const faltan = [...PIDE, ...(mueve(q) ? MUEVE : [])].filter(([k]) => q[k] == null || Array.isArray(q[k]) && !q[k].length).map(([, t]) => t), graves = []; if (q.costos && (q.costos.comision == null || !q.costos.impuestos)) faltan.push('cuánto cuesta y qué impuestos paga');
  for (const e of q.evidencia) if (!e.fecha) faltan.push(`la fecha de «${e.de}»`); if (q.escenarios.length) { if (!q.escenarios.some(e => e.r < 0)) graves.push('Ningún escenario pierde dinero: no es realista.'); } if (q.costos?.comision > 0 && q.cantidad && q.costos.comision >= q.cantidad.monto) graves.push(`La comisión (${$(q.costos.comision)}) es igual o mayor que la operación.`); return { faltan, graves };
}

// ---------- Tu situación ese día ----------
// Se congela con la ficha. Si no se sabe cuánto puedes invertir, no hay cantidad que valga
// Lo aceptado y vigente que todavía no compras ya tiene ese dinero destinado: no se cuenta otra vez
function comprometido(s, menos) {
  const live = new Map(C.liveTx(s).map(t => [t.id, t])); return fichas(s).filter(f => f.id !== menos && f.ficha.accion === 'compra' && f.respuesta?.respuesta === 'aceptada' && !f.vencida && f.estado !== 'retirada').map(f => ({ id: f.id, ticker: f.ficha.instrumento.ticker, monto: r2(Math.max(0, (f.ficha.cantidad?.monto ?? f.ficha.rango?.max ?? 0) - f.operaciones.reduce((n, i) => n + (live.get(i)?.amt || 0), 0))) })).filter(f => f.monto > 0);
}
// Títulos de ventas aceptadas y vigentes que todavía no haces
function porVender(s, tk, unidad, menos) {
  const live = new Map(C.liveTx(s).map(t => [t.id, t])); return r6(fichas(s).filter(f => f.id !== menos && f.ficha.accion === 'venta' && f.ficha.instrumento.ticker === tk && f.respuesta?.respuesta === 'aceptada' && !f.vencida && f.estado !== 'retirada').reduce((n, f) => { const c = f.ficha.cantidad, q = c?.titulos ?? (c && unidad ? c.monto / unidad : 0); return n + Math.max(0, q - f.operaciones.reduce((m, i) => m + (live.get(i)?.qty || 0), 0)); }, 0));
}
const r6 = n => Math.round(n * 1e6) / 1e6;
// Todo lo que ya aceptaste, hecho a la vez en una copia: efectivo, empresa, sector, instrumento, dólar y pérdida posible se miden juntos.
// Los topes son los que tú apruebes en tus límites; aquí no se define ninguno. Sin límites se muestran las cifras, sin juzgarlas
const mide = s => { const m = D.measure(s), b = C.balances(s), x = G.exposures(s), pct = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v > 0).map(([k, v]) => [k, { monto: v, pct: x.P > 0 ? r2(v / x.P * 100) : 0 }])); return { efectivo: Object.fromEntries(s.accounts.filter(a => !a.del && !a.archived && a.type !== 'credito' && !C.delNegocio(a)).map(a => [a.id, r2(b[a.id] || 0)])), patrimonio: x.P, enRiesgo: x.risky, perdidaSevera: m.severe.lost, empresa: pct(x.company), sector: pct(x.sector), instrumento: pct(x.instrument), dolarPct: r2(m.usdPct), faltan: [...new Set(x.missing.map(f => f.msg))], limites: m.checks }; };
export function conjunto(s, { menos = null, mas = null } = {}) {
  const l = comprometido(s, menos), f = mas && lee(s, mas); if (f && f.ficha.accion === 'compra' && !l.some(x => x.id === mas)) l.push({ id: mas, ticker: f.ficha.instrumento.ticker, monto: f.ficha.cantidad?.monto ?? f.ficha.rango?.max ?? 0 }); let q = s; const sin = [];
  for (const x of l) { const g = lee(s, x.id).ficha, tiene = Object.values(C.holdings(q)).some(p => p.ticker === x.ticker && p.qty > 1e-8), r = D.apply(q, { type: tiene ? 'incrementar' : 'comprar', ticker: x.ticker, name: g.instrumento.nombre, kind: g.instrumento.kind, usd: g.instrumento.usd, sector: g.instrumento.sector, from: g.cuenta, amt: x.monto }); if (r.errs.length) sin.push({ id: x.id, ticker: x.ticker, monto: x.monto, porque: r.errs[0] }); else q = r.s; }
  return { fichas: l, monto: r2(l.reduce((n, x) => n + x.monto, 0)), sin, estado: q, antes: mide(s), despues: sin.length ? null : l.length ? mide(q) : mide(s) };
}
function situacion(s, q, id = null) {
  const filas = estados(s), d = dinero(s), bloqueos = []; const base = { fecha: todayStr(), capacidad: { nivel: d.capacidad.nivel, valor: d.capacidad.valor, faltan: d.capacidad.faltan.map(f => `${f.nombre ? f.nombre + ': ' : ''}${f.porque}`) }, patrimonio: { nivel: d.patrimonio.nivel, valor: d.patrimonio.valor }, tope: null }; if (!mueve(q)) return { ...base, bloqueos };
  const tk = q.instrumento.ticker, h = Object.values(C.holdings(s)).filter(p => p.ticker === tk && p.qty > 1e-8 && !C.delNegocio(s.accounts.find(a => a.id === p.acc))), monto = q.rango?.max ?? q.cantidad?.monto ?? null; base.tienes = r2(h.reduce((n, p) => n + p.qty, 0) * 1e6) / 1e6;
  const suya = h.map(p => s.assets?.[tk]?.cur || s.prices?.[tk]?.cur || (p.usd?.any ? 'USD' : 'MXN')).find(Boolean); if (suya && suya !== q.instrumento.cur) bloqueos.push(`${tk} está en ${suya}, no en ${q.instrumento.cur}.`);
  if (q.accion === 'venta') { const f = filas.filter(x => x.ticker === tk && !x.negocio && ['pendiente', 'desactualizado'].includes(x.estado)); if (!h.length) bloqueos.push(`No tienes ${tk}.`); else if (q.cantidad?.titulos > base.tienes + 1e-6) bloqueos.push(`Solo tienes ${base.tienes} títulos de ${tk}.`); if (h.length && q.cantidad && q.cantidad.titulos == null) { const vale = h.some(p => p.value == null) ? null : r2(h.reduce((n, p) => n + p.value, 0)); base.vale = vale; if (vale == null) bloqueos.push(`No se sabe cuánto vale ${tk}: indica los títulos.`); else if (q.cantidad.monto > vale + .005) bloqueos.push(`Lo que tienes de ${tk} vale ${$(vale)}.`); } const unidad = base.tienes && h.every(p => p.value != null) ? h.reduce((n, p) => n + p.value, 0) / base.tienes : null, mia = q.cantidad?.titulos ?? (q.cantidad && unidad ? q.cantidad.monto / unidad : 0), otras = porVender(s, tk, unidad, id); base.porVender = otras; if (otras && mia <= base.tienes + 1e-6 && mia + otras > base.tienes + 1e-6) bloqueos.push(`Ya aceptaste vender ${r6(otras)} de ${tk}: con esta serían ${r6(mia + otras)} y tienes ${base.tienes}.`); if (f.length) bloqueos.push(`${tk}: ${f[0].motivo}`); return { ...base, bloqueos }; }
  if (d.capacidad.nivel === 'insuficiente') bloqueos.push(`No se sabe cuánto puedes invertir. ${base.capacidad.faltan[0]}`); else if (monto > d.capacidad.valor + .005) bloqueos.push(`Hoy puedes invertir hasta ${$(d.capacidad.valor)} sin tocar lo apartado.`);
  const otras = comprometido(s, id), ya = r2(otras.reduce((n, f) => n + f.monto, 0)); base.comprometido = { monto: ya, fichas: otras.map(f => f.id) }; if (ya && d.capacidad.nivel !== 'insuficiente' && monto <= d.capacidad.valor + .005 && monto + ya > d.capacidad.valor + .005) bloqueos.push(`Ya aceptaste compras por ${$(ya)}: con esta serían ${$(r2(monto + ya))} y hoy puedes invertir hasta ${$(d.capacidad.valor)}.`);
  // Tus límites aprobados, con el cálculo de siempre. Sin límites no se supone uno
  const op = { type: h.length ? 'incrementar' : 'comprar', ticker: tk, from: q.cuenta, kind: q.instrumento.kind, usd: q.instrumento.usd, sector: q.instrumento.sector, amt: q.cantidad?.monto || monto || 0 }, t = D.maxAllowed(s, op); base.tope = { monto: t.amount ?? null, limite: t.limit || null, porque: t.why || null };
  if (t.amount == null) bloqueos.push(t.why || 'No se pudo comprobar contra tus límites.'); else if (monto > t.amount + .005) bloqueos.push(`Tus límites permiten hasta ${$(t.amount)} (${t.limit}).`);
  else if (otras.length) { const j = conjunto(s, { menos: id }); if (j.sin.length) bloqueos.push(`No se pudo comprobar junto con ${j.sin[0].ticker}, que ya aceptaste: ${j.sin[0].porque}`); else { const u = D.maxAllowed(j.estado, { ...op, type: Object.values(C.holdings(j.estado)).some(p => p.ticker === tk && p.qty > 1e-8) ? 'incrementar' : 'comprar' }); base.topeConjunto = { monto: u.amount ?? null, limite: u.limit || null, porque: u.why || null }; if (u.amount == null) bloqueos.push(u.why || 'No se pudo comprobar junto con lo que ya aceptaste.'); else if (monto > u.amount + .005) bloqueos.push(`Junto con los ${$(ya)} que ya aceptaste, caben ${$(u.amount)} (${u.limit}).`); } }
  return { ...base, bloqueos };
}

// ---------- Guardar ----------
export function crea(s, dev, x) { const r = limpia(x); if (r.errs.length) return r; const e = append(s, dev, { type: TIPO.ficha, ficha: r.q, situacion: situacion(s, r.q) }); return { errs: [], id: e.id, entry: e }; }
const canon = v => JSON.stringify(v, (k, y) => (y && typeof y === 'object' && !Array.isArray(y) ? Object.fromEntries(Object.keys(y).sort().map(i => [i, y[i]])) : y));
// Cambia solo lo que indiques. Guarda antes, después y por qué, y vuelve a mirar tu situación de hoy
export function cambia(s, dev, id, x, motivo) {
  const f = lee(s, id); if (!f) return { errs: ['Esa ficha no existe.'] }; if (!txt(motivo)) return { errs: ['Escribe por qué cambió.'] }; if (f.estado === 'retirada') return { errs: ['Esa ficha ya se retiró. Haz una nueva.'] }; if (x.instrumento && f.ficha.instrumento?.ticker && txt(x.instrumento.ticker)?.toUpperCase() !== f.ficha.instrumento.ticker || x.accion && x.accion !== f.ficha.accion) return { errs: ['Otra inversión o la acción contraria es otra ficha.'] };
  const r = limpia({ ...f.ficha, ...x }, f.ficha.evidencia); if (r.errs.length) return r; const k = CAMPOS.filter(c => c in x && canon(r.q[c] ?? null) !== canon(f.ficha[c] ?? null)); if (!k.length && !f.version.cruzado) return { errs: ['No cambió nada.'] };
  const e = append(s, dev, { type: TIPO.cambio, of: id, sobre: f.version.id, motivo: txt(motivo), antes: Object.fromEntries(k.map(c => [c, f.ficha[c] ?? null])), despues: Object.fromEntries(k.map(c => [c, r.q[c] ?? null])), situacion: situacion(s, r.q, id) }); return { errs: [], id: e.id, campos: k };
}
export function responde(s, dev, id, respuesta, razon) {
  const f = lee(s, id); if (!f) return { errs: ['Esa ficha no existe.'] }; if (!RESPUESTAS[respuesta]) return { errs: ['Elige qué decidiste.'] }; if (!txt(razon)) return { errs: ['Escribe por qué.'] }; if (f.estado === 'retirada') return { errs: ['Esa ficha ya se retiró.'] }; if (respuesta === 'aceptada' && f.vencida) return { errs: ['Ya venció: revísala con datos de hoy antes de aceptarla.'] }; if (f.respuesta?.respuesta === respuesta && f.respuesta.version === f.version.id) return { errs: ['Ya estaba registrada así.'] };
  // Tú decides, aunque no cumpla: queda escrito lo que faltaba
  const e = append(s, dev, { type: TIPO.respuesta, of: id, version: f.version.id, respuesta, razon: txt(razon), pendientes: [...new Set([...f.graves, ...f.faltan.map(t => `Falta ${t}.`), ...f.bloqueos, ...(respuesta === 'aceptada' ? situacion(s, f.ficha, id).bloqueos : [])])], ...(f.respuesta ? { cambia: f.respuesta.id } : {}) }); return { errs: [], id: e.id, avisos: e.pendientes };
}
export function retira(s, dev, id, motivo) { const f = lee(s, id); if (!f) return { errs: ['Esa ficha no existe.'] }; if (!txt(motivo)) return { errs: ['Escribe por qué.'] }; if (f.estado === 'retirada') return { errs: ['Ya estaba retirada.'] }; return { errs: [], id: append(s, dev, { type: TIPO.retiro, of: id, motivo: txt(motivo) }).id }; }
// Liga una operación que TÚ ya registraste. No la crea
export function liga(s, dev, id, tx) {
  const f = lee(s, id), t = C.liveTx(s).find(t => t.id === tx); if (!f || !t) return { errs: ['Esa ficha o esa operación no existe.'] }; if (t.kind !== f.ficha.accion || t.ticker !== f.ficha.instrumento?.ticker) return { errs: ['Esa operación no corresponde a la ficha.'] }; if (t.date < f.creada) return { errs: ['Esa operación es anterior a la ficha: no pudo salir de ella.'] }; if (ev(s, TIPO.operacion).some(e => e.tx === tx)) return { errs: ['Esa operación ya está ligada a una ficha.'] };
  const suma = r2(t.amt + f.operaciones.reduce((n, i) => n + (C.liveTx(s).find(x => x.id === i)?.amt || 0), 0)), max = f.ficha.rango?.max, avisos = max != null && suma > max + .005 ? [`Lo operado (${$(suma)}) pasa del máximo que decía la ficha (${$(max)}).`] : []; if (f.respuesta?.respuesta !== 'aceptada') avisos.push('No habías aceptado esta ficha.');
  return { errs: [], id: append(s, dev, { type: TIPO.operacion, of: id, tx, avisos }).id, avisos };
}

// ---------- Leer ----------
export function versiones(s, id) {
  const o = ev(s, TIPO.ficha).find(e => e.id === id); if (!o) return []; const out = [{ id: o.id, at: o.at, fecha: o.date, ficha: o.ficha, situacion: o.situacion, motivo: null, campos: [] }];
  for (const e of ev(s, TIPO.cambio).filter(e => e.of === id)) { const u = out.at(-1); out.push({ id: e.id, at: e.at, fecha: e.date, ficha: { ...u.ficha, ...e.despues }, situacion: e.situacion, motivo: e.motivo, campos: Object.keys(e.despues), antes: e.antes, cruzado: e.sobre !== u.id }); } return out; // cruzado: dos dispositivos la cambiaron sin verse
}
export function lee(s, id, { asOf = todayStr() } = {}) {
  const l = versiones(s, id); if (!l.length) return null; const v = l.at(-1), q = v.ficha, z = limpiaYa(q), { faltan, graves } = fondo(q); graves.push(...z); const re = ev(s, TIPO.respuesta).filter(e => e.of === id), r = re.at(-1) || null, ret = ev(s, TIPO.retiro).find(e => e.of === id), bloqueos = [...v.situacion.bloqueos], vencida = mueve(q) && !!q.vigencia && asOf > q.vigencia; if (v.cruzado) graves.push('Dos dispositivos la cambiaron a la vez: revísala completa.');
  const firme = !faltan.length && !graves.length && !bloqueos.length && !vencida && !ret;
  return { id, creada: l[0].fecha, ficha: q, version: v, versiones: l.length, situacion: v.situacion, respuesta: r, respuestas: re, desactualizada: !!r && r.version !== v.id, operaciones: ev(s, TIPO.operacion).filter(e => e.of === id).map(e => e.tx).filter(t => C.liveTx(s).some(x => x.id === t)), faltan, graves, bloqueos, vencida, retiro: ret?.motivo || null, estado: ret ? 'retirada' : vencida ? 'vencida' : firme ? 'completa' : 'sin_conclusion', propuesta: firme && mueve(q) ? { accion: q.accion, ...q.instrumento, ...q.cantidad, rango: q.rango } : null };
}
// Un cambio hecho en otro dispositivo puede dejar la cantidad fuera del rango
const limpiaYa = q => (q.cantidad && q.rango && (q.cantidad.monto < q.rango.min - .005 || q.cantidad.monto > q.rango.max + .005) ? ['La cantidad quedó fuera del rango.'] : []);
export const fichas = (s, o = {}) => ev(s, TIPO.ficha).map(e => lee(s, e.id, o)).reverse();
// ¿Sigue valiendo con lo que se sabe hoy? No cambia la ficha: avisa
export function revisa(s, id) { const f = lee(s, id); if (!f) return null; const hoy = situacion(s, f.ficha, id), nuevos = hoy.bloqueos.filter(b => !f.bloqueos.includes(b)); return { id, vencida: f.vencida, antes: f.situacion, hoy, avisos: [...(f.vencida ? [`Venció el ${f.ficha.vigencia}.`] : []), ...nuevos], sigue: f.estado === 'completa' && !hoy.bloqueos.length }; }
// Lo único que podría pasar al portafolio simulado: ni tu situación, ni tu cuenta, ni cantidades, ni tu respuesta. No lo registra
export function paraPortafolio(s, id) { const f = lee(s, id); if (!f) return null; const q = f.ficha; return { accion: q.accion === 'nada' ? 'mantener' : q.accion, ticker: q.instrumento?.ticker || null, cur: q.instrumento?.cur || null, vigencia: q.vigencia, tesis: q.motivos.join(' '), riesgos: q.riesgos.join(' '), salir: q.salida.join(' ') }; }
