// ¿Qué tan al día está cada dato? Para cada cuenta, inversión y fuente: cuándo se actualizó, cuándo la confirmaste, de dónde sale,
// hasta qué día llega, en qué estado está y qué diferencias quedan. Y con eso: ¿alcanza para decidir?
// Solo lee. Los hechos salen de confianza.js y cierre-datos.js, que ya usa la app; aquí se juntan con los cortes y la conciliación.
//
//  confirmado     lo viste hoy y nada cambió después
//  calculado      tu última confirmación más lo que registraste
//  estimado       lleva días sin movimientos ni confirmación, o falta confirmar un rendimiento: puede faltar algo
//  pendiente      hay una diferencia, algo por revisar o un dato que nunca se capturó
//  desactualizado pasó demasiado tiempo para apoyarse en él
import * as C from '../core.js';
import * as K from '../confianza.js';
import * as X from '../cierre-datos.js';
import * as P from '../capas.js';
import * as LQ from '../liquidez.js';
import { abiertas, ajustes } from './conciliar.js';
import { dobles, efecto, porAclarar } from './cortes.js';
import { repetidos } from './repetidos.js';
const { r2, todayStr, diffDays } = C, sum = (l, f) => r2(l.reduce((a, x) => a + (f(x) || 0), 0)), DIARIAS = ['debito', 'credito', 'efectivo'], SEMANA = 7, peor = ['confirmado', 'calculado', 'estimado', 'desactualizado', 'pendiente'];
export const ESTADOS = { confirmado: 'Confirmado', calculado: 'Calculado', estimado: 'Estimado', pendiente: 'Pendiente', desactualizado: 'Desactualizado' };
export const masDebil = l => l.reduce((a, x) => (peor.indexOf(x) > peor.indexOf(a) ? x : a), 'confirmado');
const DE = { verificado: 'confirmado', calculado: 'calculado', estimado: 'estimado', pendiente: 'pendiente', desactualizado: 'desactualizado', contradictorio: 'pendiente', desconocido: 'pendiente' };
const dia = at => (at ? C.ymd(new Date(at)) : null), hace = n => (n === 1 ? '1 día' : `${n} días`);

function confirmacion(a, asOf) {
  const l = []; if (a.type === 'inversion') { if (a.revisada) l.push({ fecha: a.revisada.fecha, hora: a.revisada.hora, at: a.revisada.at, fuente: a.revisada.fuente }); } else if (a.reported?.amt != null) l.push({ fecha: a.reported.date, hora: a.reported.visto?.hora || null, at: a.reported.at || null, fuente: a.reported.visto?.fuente || 'Tu banco' });
  if (a.corte && !(a.type === 'inversion' && (a.porConfirmar || []).length)) l.push({ fecha: a.corte.fecha, hora: a.corte.hora, at: a.corte.at, fuente: a.corte.fuente }); return l.filter(x => x.fecha <= asOf).sort((x, y) => x.fecha.localeCompare(y.fecha) || (x.at || 0) - (y.at || 0)).at(-1) || null;
}
// Cada fila: { id, tipo, nombre, valor, moneda, actualizado, confirmado, fuente, efectiva, estado, motivo, diferencias, critico }
export function estados(s, { asOf = todayStr() } = {}) {
  const facts = K.facts(s, { asOf }), f = new Map(facts.map(x => [x.id, x])), cd = new Map(X.datos(s, { asOf }).cuentas.map(c => [c.acc, c])), dif = abiertas(s, { asOf }), aj = ajustes(s), dob = dobles(s), rep = repetidos(s), acl = porAclarar(s), live = C.liveTx(s).filter(t => t.date <= asOf), bal = C.balances(s, asOf), filas = [];
  for (const a of s.accounts.filter(a => !a.del && !a.archived)) {
    const c = cd.get(a.id), conf = confirmacion(a, asOf), mios = live.filter(t => t.acc === a.id || t.to === a.id), regs = mios.filter(t => !(t.kind === 'ajuste' && /^inicial/.test(t.sub || '')) && t.kind !== 'posicion' && t.auto == null), ult = regs.map(t => t.date).sort().at(-1) || null, at = Math.max(0, conf?.at || 0, ...mios.map(t => t.upd || t.ts || 0)), efectiva = [conf?.fecha, ult].filter(Boolean).sort().at(-1) || null, D = [], por = [];
    for (const x of dif.filter(x => x.acc === a.id)) D.push({ que: x.que, moneda: x.moneda, dif: x.dif, fecha: x.fecha, texto: `No cuadraba el ${x.fecha}.` }); for (const x of aj.filter(x => x.acc === a.id)) D.push({ que: 'ajuste', moneda: 'MXN', dif: x.resta, fecha: x.fecha, ajuste: x.id, texto: x.excedido ? 'Un ajuste quedó explicado de más: falta otro movimiento en sentido contrario, o hay un duplicado.' : 'Hay un ajuste provisional sin explicar.' });
    // Los ajustes que se hicieron con la app de siempre también tapan un movimiento perdido
    for (const x of (c?.ajustes || []).filter(x => !aj.some(y => y.id === x.tx))) { const t = s.tx.find(t => t.id === x.tx); if (t?.prov == null) D.push({ que: 'ajuste', moneda: 'MXN', dif: x.amt, fecha: x.date, ajuste: x.tx, texto: 'Un ajuste cuadró la cuenta sin explicar qué faltaba.' }); }
    for (const x of dob.filter(x => x.acc === a.id)) D.push({ que: 'doble', dif: null, tx: x.tx, texto: x.porque }); for (const x of rep.filter(x => x.acc === a.id || x.to === a.id)) D.push({ que: 'repetido', moneda: 'MXN', dif: x.mxn[a.id] ? r2(-x.mxn[a.id]) : null, tx: x.id, con: x.con, texto: x.texto }); for (const x of acl.filter(x => x.acc === a.id)) D.push({ que: 'aclarar', moneda: 'MXN', dif: x.v || null, fecha: x.fecha, tx: x.tx, texto: x.texto }); for (const x of a.porConfirmar || []) D.push({ que: 'falta', dif: null, texto: x.porque });
    for (const r of (s.review || []).filter(r => !r.del && r.date <= asOf && (r.pre?.acc === a.id || r.pre?.to === a.id))) D.push({ que: 'por_revisar', moneda: 'MXN', dif: r.pre.amt > 0 ? r2(efecto(r.pre, a.id)) || null : null, fecha: r.date, pendiente: r.id, texto: `Por revisar: ${r.text}` });
    if (a.type !== 'credito' && (bal[a.id] || 0) < -.005) D.push({ que: 'negativo', dif: null, texto: 'Quedó en negativo: falta un ingreso o sobra un cargo.' });
    const quieta = conf ? diffDays(efectiva, asOf) : null, edad = conf ? diffDays(conf.fecha, asOf) : null, movio = conf && regs.some(t => t.date > conf.fecha), callada = c?.motivos.find(m => m.k === 'silencio'), ahorro = a.type === 'ahorro' ? C.savingsEstimate(s, a.id, asOf) : null; let estado;
    if (!mios.length && !a.corte) { estado = 'pendiente'; por.push('No tiene saldo inicial.'); } else if (D.length) { estado = 'pendiente'; por.push(D[0].texto); }
    else if (callada) { estado = 'desactualizado'; por.push(callada.texto); }
    else if (edad != null && edad > K.LIFE.saldo && (movio || edad > K.LIFE.saldo * 3)) { estado = 'desactualizado'; por.push(`La confirmaste hace ${hace(edad)}.`); }
    else if (edad === 0 && !movio) { estado = 'confirmado'; por.push('La confirmaste hoy.'); }
    else if (DIARIAS.includes(a.type) && (quieta ?? (ult ? diffDays(ult, asOf) : 0)) > SEMANA) { estado = 'estimado'; por.push(`Lleva ${hace(quieta ?? diffDays(ult, asOf))} sin movimientos ni confirmación: puede faltar algo.`); }
    else if (ahorro?.pending > 0) { estado = 'estimado'; por.push(`Faltan por confirmar unos ${ahorro.pending} de rendimientos.`); }
    else { estado = 'calculado'; por.push(conf ? `Confirmada el ${conf.fecha}${movio ? ', más lo que registraste' : ''}.` : 'Nunca se ha comparado con el saldo real.'); }
    filas.push({ id: 'cuenta:' + a.id, tipo: 'cuenta', acc: a.id, nombre: a.name, negocio: C.delNegocio(a), valor: mios.length || a.corte ? r2(bal[a.id] || 0) : null, moneda: 'MXN', actualizado: at ? { at, fecha: dia(at) } : null, confirmado: conf, fuente: conf?.fuente || (mios.length ? 'Lo que registraste' : null), efectiva, estado, motivo: por[0], diferencias: D });
  }
  for (const p of Object.values(C.holdings(s, asOf)).filter(p => p.qty > 1e-8)) {
    const a = s.accounts.find(a => a.id === p.acc); if (!a || a.del || a.archived) continue; const cu = filas.find(x => x.acc === a.id && x.tipo === 'cuenta'), usd = p.ticker === C.CASH_USD, px = f.get(usd ? 'dolar' : 'precio:' + p.ticker), co = f.get('costo:' + p.key), D = dif.filter(x => x.acc === a.id && x.que === (usd ? 'dolares' : p.ticker)).map(x => ({ que: 'titulos', moneda: x.moneda, dif: x.dif, fecha: x.fecha, texto: `No cuadraba el ${x.fecha}.` })), conf = cu?.confirmado;
    for (const x of p.huecos || []) D.push({ que: 'hueco', dif: null, tx: x.id, texto: 'Hay una operación que no cuadra con lo que tenías.' }); const tit = D.length ? 'pendiente' : !conf ? 'calculado' : diffDays(conf.fecha, asOf) > K.LIFE.saldo * 3 ? 'desactualizado' : conf.fecha === asOf ? 'confirmado' : 'calculado', pre = px ? DE[px.state] : 'pendiente', estado = masDebil([tit, pre]), ops = p.history || [], at = Math.max(0, conf?.at || 0, ...ops.map(t => t.upd || t.ts || 0));
    filas.push({ id: `inversion:${p.acc}:${p.ticker}`, tipo: 'inversion', acc: a.id, ticker: p.ticker, nombre: usd ? `Dólares en ${a.name}` : p.ticker, negocio: C.delNegocio(a), titulos: p.qty, valor: p.value, moneda: 'MXN', actualizado: at ? { at, fecha: dia(at) } : null, confirmado: conf, fuente: px?.src || null, efectiva: px?.at || null, estado, motivo: D[0]?.texto || (pre === estado && px?.why ? px.why : px?.at ? `Precio del ${px.at}.` : 'Falta su precio.'), diferencias: D, partes: { titulos: tit, precio: pre, costo: p.costPending ? 'pendiente' : co ? DE[co.state] : 'calculado' } });
  }
  for (const x of facts.filter(x => ['dolar', 'tasa', 'tarjeta', 'movs', 'inflacion', 'isr', 'udi', 'fijos'].includes(x.area) && !x.id.startsWith('movs:inv:'))) filas.push({ id: 'fuente:' + x.id, tipo: 'fuente', nombre: x.what, valor: x.value, actualizado: x.checked ? { at: null, fecha: x.checked } : null, confirmado: x.checked ? { fecha: x.checked, fuente: x.src } : null, fuente: x.src, efectiva: x.at, estado: DE[x.state], motivo: x.why || '', diferencias: x.state === 'contradictorio' ? [{ que: x.area, dif: x.dif ?? null, texto: x.why }] : [] });
  const cola = (s.review || []).filter(r => !r.del); if (cola.length) { const u = cola.map(r => r.date).sort(); filas.push({ id: 'fuente:por_revisar', tipo: 'fuente', nombre: 'Registros por revisar', valor: cola.length, actualizado: null, confirmado: null, fuente: 'Capturas e importaciones', efectiva: u.at(-1), estado: 'pendiente', motivo: `${cola.length} esperan tu confirmación; el más antiguo es del ${u[0]}.`, diferencias: [] }); }
  return filas;
}

// ---------- ¿Alcanza para concluir? ----------
// suficiente · con_reserva (se sabe cuánto falta por aclarar: se descuenta) · insuficiente (no des una conclusión)
export const PARA = { gastar: 'Saber cuánto puedes gastar', invertir: 'Saber cuánto puedes invertir', patrimonio: 'Saber cuánto tienes', rendimiento: 'Saber cuánto has ganado' };
export function puede(s, para, { asOf = todayStr(), filas = estados(s, { asOf }) } = {}) {
  if (!PARA[para]) throw new Error('Propósito desconocido'); const tipo = id => s.accounts.find(a => a.id === id), faltan = [], dudas = []; let margen = 0, n = 0; const no = (x, porque) => faltan.push({ id: x.id, nombre: x.nombre, porque }), casi = (x, porque) => dudas.push({ id: x.id, nombre: x.nombre, porque });
  const usa = x => { if (x.negocio) return false; const a = tipo(x.acc); if (x.tipo === 'cuenta') return para === 'patrimonio' || para === 'rendimiento' && a.block === 'patrimonio' || ['gastar', 'invertir'].includes(para) && (a.block === 'cotidiano' || a.type === 'credito' || para === 'invertir' && a.type === 'inversion'); if (x.tipo === 'inversion') return ['patrimonio', 'rendimiento'].includes(para); return ['gastar', 'invertir'].includes(para) && (x.id.startsWith('fuente:tarjeta:') && x.id.slice(15) in Object.fromEntries(s.accounts.map(a => [a.id, 1])) || x.id === 'fuente:fijos:vencidos'); };
  for (const x of filas.filter(usa)) {
    if (x.tipo !== 'fuente') n++; const ciego = x.diferencias.find(d => d.dif == null || d.moneda && d.moneda !== 'MXN');
    if (x.id === 'fuente:fijos:vencidos') { casi(x, x.motivo); continue; } // ya se apartan completos: se avisa, no se bloquea
    if (ciego) { no(x, ciego.texto); continue; } if (x.estado === 'desactualizado' || x.estado === 'pendiente' && !x.diferencias.length) { no(x, x.motivo); continue; }
    if (x.diferencias.length) {
      // Un ajuste ya dejó el saldo como el del banco: falta saber qué fue, pero la cifra sirve. Lo que no cuadra o espera confirmación sí puede mover el saldo
      const no_ = sum(x.diferencias.filter(d => !['ajuste', 'por_revisar'].includes(d.que)), d => Math.abs(d.dif)), espera = sum(x.diferencias.filter(d => d.que === 'por_revisar'), d => Math.abs(d.dif)), m = Math.max(no_, espera); margen = r2(margen + m); casi(x, m ? `${x.motivo} Son ${m} por aclarar.` : x.motivo);
    } else if (x.estado === 'estimado') casi(x, x.motivo);
    if (para === 'rendimiento' && x.tipo === 'inversion' && x.partes.costo === 'pendiente') no(x, 'No se sabe cuánto costó.'); if (para === 'rendimiento' && x.tipo === 'cuenta' && tipo(x.acc).capUnknown) no(x, 'No se sabe cuánto aportaste.');
  }
  if (!n) faltan.push({ id: null, nombre: null, porque: 'Todavía no hay cuentas registradas para esto.' }); return { para, nivel: faltan.length ? 'insuficiente' : dudas.length ? 'con_reserva' : 'suficiente', margen, faltan, dudas };
}

// ---------- Cinco cosas distintas que se confunden ----------
export function dinero(s, { asOf = todayStr() } = {}) {
  const filas = estados(s, { asOf }), mias = s.accounts.filter(a => !a.del && !a.archived && !C.delNegocio(a)), b = C.balances(s, asOf), lista = f => mias.filter(f).map(a => ({ acc: a.id, nombre: a.name, monto: r2(b[a.id] || 0) })), caja = l => ({ total: sum(l, x => x.monto), cuentas: l }), lay = P.layers(s, asOf), t = C.blockTotals(s, asOf), av = C.available(s, asOf), h = Object.values(C.holdings(s, asOf)), usd = h.filter(p => p.ticker === C.CASH_USD && mias.some(a => a.id === p.acc));
  const g = puede(s, 'gastar', { asOf, filas }), pt = puede(s, 'patrimonio', { asOf, filas }), ci = puede(s, 'invertir', { asOf, filas }), pors = ['compromiso', 'emergencia', 'metas', 'disfrutar', 'oportunidad'], res = Object.fromEntries(pors.map(k => [k, lay.by[k]]));
  const l = LQ.liquidez(s, { asOf }), faltan = [...ci.faltan]; if (!l.sabe) faltan.push({ id: 'vivir', nombre: 'Gastos indispensables', porque: 'Todavía no se sabe cuánto necesitas al mes para vivir.' });
  // Invertir: lo que queda de tu dinero diario después de pagos y gastos, más los pesos sin destino que ya están en tu casa de bolsa. Lo dudoso se descuenta. Tu ahorro no se ofrece
  const diario = LQ.comprometible(s, lay, l), apartado = sum(lay.rows.filter(r => r.liquid && r.block === 'cotidiano' && r.purpose === 'oportunidad'), r => r.amt), casa = sum(lay.rows.filter(r => r.liquid && !r.ticker && r.block === 'patrimonio' && ['libre', 'oportunidad'].includes(r.purpose) && mias.find(a => a.id === r.acc)?.type === 'inversion'), r => r.amt), sinCubrir = Math.max(0, r2(l.falta - apartado)), valor = Math.max(0, r2(diario + casa - sinCubrir - ci.margen)), bien = !faltan.length;
  return {
    asOf, banco: caja(lista(a => ['debito', 'ahorro'].includes(a.type))), efectivo: caja(lista(a => a.type === 'efectivo')), casaDeBolsa: { ...caja(lista(a => a.type === 'inversion')), dolares: sum(usd, p => p.qty), dolaresEnPesos: usd.some(p => p.value == null) ? null : sum(usd, p => p.value) },
    disponible: { valor: g.nivel === 'insuficiente' ? null : av.now, calculado: av.now, partes: av.lines, ...g }, reservas: { total: sum(pors, k => res[k]), por: res, sinCubrir: lay.short },
    patrimonio: { valor: pt.nivel === 'insuficiente' ? null : t.neto, calculado: t.neto, deuda: t.deuda, negocioAparte: t.negocio, ...pt },
    capacidad: { ...ci, nivel: bien ? ci.nivel : 'insuficiente', valor: bien ? valor : null, calculado: valor, faltan, partes: bien || l.sabe ? { diario, casa, sinCubrir, margen: ci.margen } : null, dolares: sum(usd, p => p.qty) }
  };
}
// Lo que más ayuda a ponerse al día, lo de mayor monto primero. Para volver después de una semana o un mes sin registrar
export function ponerseAlDia(s, { asOf = todayStr(), max = 5, filas = estados(s, { asOf }) } = {}) {
  const l = filas.filter(x => ['pendiente', 'desactualizado', 'estimado'].includes(x.estado) && (x.tipo !== 'fuente' || ['fuente:dolar', 'fuente:fijos:vencidos', 'fuente:por_revisar'].includes(x.id))), peso = x => (x.tipo === 'cuenta' ? 2 : 1) * (1 + Math.sqrt(Math.abs(x.tipo === 'fuente' ? 0 : x.valor || 0))) * (1 + peor.indexOf(x.estado));
  return { total: l.length, faltan: l.sort((a, b) => peso(b) - peso(a) || a.id.localeCompare(b.id)).slice(0, max).map(x => ({ id: x.id, nombre: x.nombre, estado: x.estado, porque: x.motivo, desde: x.efectiva, hacer: x.id === 'fuente:por_revisar' ? 'revisar' : x.id === 'fuente:fijos:vencidos' ? 'registrar_fijos' : x.tipo === 'cuenta' ? 'confirmar_saldo' : 'actualizar_precio' })) };
}
