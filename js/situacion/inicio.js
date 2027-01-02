// Situación inicial: llevar a Norte lo que ya tienes, sin inventar lo que falta.
// Sirve para quien empieza y para quien ya usa Norte: lo que ya está registrado no se vuelve a crear; se compara.
//   revisa(s)        qué hay y qué falta
//   prepara(s, p)    vista previa: no cambia nada
//   aplica(s, dev, p, { confirmado: true })   guarda todo o nada; repetirlo no duplica
//   fotografia(s) / congela(s, dev)           patrimonio inicial, con lo que no se sabe
//
// Una posición que ya tenías entra como "posicion": no es una compra, no gasta efectivo y no cuenta como ganancia.
import { copiaDe } from '../diario.js';
import * as C from '../core.js';
import * as K from '../capas.js';
import * as X from '../cierre-datos.js';
import { hash, hash2, dobles as parecidos } from '../dobles.js';
import { opera, historial, deshecho } from './cambios.js';
import { HORA, alinea, saldoAl, cuenta, dobles, idInicial, idRend } from './cortes.js';
const { r2, todayStr } = C, num = v => (v === '' || v == null || !isFinite(+v) ? null : +v), pos = v => num(v) > 0, norma = x => C.normTxt(x).replace(/\s+/g, ' ').trim(), sum = (l, f) => r2(l.reduce((a, x) => a + (f(x) || 0), 0));
const DIA = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && C.ymd(C.parseD(d)) === d, clave = (p, x) => p + hash(norma(x)) + hash2(norma(x));
export const TIPOS = {
  banco: { type: 'debito', block: 'cotidiano' }, efectivo: { type: 'efectivo', block: 'cotidiano' }, apartado: { type: 'ahorro', block: 'ahorro' }, tarjeta: { type: 'credito', block: 'cotidiano' },
  prestamo: { type: 'credito', block: 'cotidiano' }, casa: { type: 'inversion', block: 'patrimonio' }, dolares: { type: 'inversion', block: 'ahorro' }, otro: { type: 'otro', block: 'patrimonio' }, negocio: { type: 'negocio', block: 'negocio' }
};
export const idCuenta = x => x.cuenta || clave('cta-', x.clave || ''), idPosicion = (acc, tk) => `pos-${acc}-${tk}`;
const conDolares = a => a?.type === 'inversion';

// ---------- Lo que ya tienes en Norte ----------
export function revisa(s, { asOf = todayStr() } = {}) {
  const live = C.liveTx(s), bal = C.balances(s, asOf), h = Object.values(C.holdings(s, asOf)).filter(p => p.qty > 1e-8), doble = dobles(s);
  const cuentas = s.accounts.filter(a => !a.del && !a.archived).map(a => {
    const mios = live.filter(t => t.acc === a.id || t.to === a.id), ini = mios.filter(t => t.acc === a.id && (t.kind === 'posicion' || t.kind === 'ajuste' && ['inicial', 'inicial_rend'].includes(t.sub))), dia = a.corte?.fecha || ini.map(t => t.date).sort()[0] || null, mov = mios.filter(t => !ini.includes(t)), faltan = [], rep = X.confirmadas(s, a.id, asOf).at(-1);
    if (!dia) faltan.push(mov.length ? 'Tiene movimientos, pero no un saldo inicial.' : 'No tiene saldo inicial.');
    // Con un corte de este motor, lo anterior ya se compensa. En una cuenta de antes no se toca: se señala
    const antes = dia && !a.corte ? mov.filter(t => t.date < dia).map(t => t.id) : [];
    if (antes.length) faltan.push(`Hay ${antes.length} con fecha anterior al saldo inicial del ${dia}: podrían estar contados dos veces.`);
    for (const x of doble.filter(d => d.acc === a.id)) faltan.push(x.porque);
    if (a.capUnknown) faltan.push('No se sabe cuánto de ese dinero aportaste y cuánto son rendimientos.');
    if (a.type === 'credito' && !a.prestamo && !(a.cutDay && a.payDay)) faltan.push('Faltan el día de corte y el de pago.');
    for (const p of h.filter(p => p.acc === a.id && p.costPending)) faltan.push(`No se sabe cuánto costó ${p.ticker === C.CASH_USD ? 'ese efectivo en dólares, en pesos' : p.ticker}.`);
    for (const x of a.porConfirmar || []) faltan.push(x.porque);
    return { acc: a.id, nombre: a.name, tipo: a.type, negocio: C.delNegocio(a), saldo: r2(bal[a.id] || 0), desde: dia, corte: a.corte || null, historial: a.historial || null, movimientos: mov.length, primero: mov.map(t => t.date).sort()[0] || null, ultimo: mov.map(t => t.date).sort().at(-1) || null, antes, confirmado: rep ? { fecha: rep.date, saldo: rep.amt, dif: rep.dif } : null, faltan };
  });
  return { modo: live.length || cuentas.length ? 'existente' : 'nuevo', cuentas, posiciones: h.map(p => ({ acc: p.acc, ticker: p.ticker, titulos: p.qty, costo: p.costPending ? null : p.cost, costoUSD: p.usd.any && p.usd.costKnown ? r2(p.usd.cost) : null })), recurrentes: s.recurring.filter(r => r.active && !r.del).length, duplicados: parecidos(s), huecos: C.huecos(s, asOf), foto: inicial(s) };
}

// ---------- Validar y traducir ----------
// pregunta(id, texto, opciones): sin respuesta no se aplica. No se elige por ti
function posicion(a, x, c, tc, fuera, avisos, pregunta, errs) {
  const tk = String(x.ticker || '').trim().toUpperCase(), q = num(x.titulos), usd = (x.moneda || 'MXN') === 'USD', prom = num(x.promedio), com = num(x.comisiones), pre = num(x.precio), no = porque => { fuera.push({ ticker: tk || '(sin nombre)', titulos: q, porque }); return null; };
  if (!tk) { errs.push(`En ${a.name} hay una inversión sin nombre.`); return null; } if (!(q > 0)) return no(`Falta cuántos títulos de ${tk} tienes.`);
  if ([x.promedio, x.costo, x.comisiones, x.precio].some(v => num(v) < 0)) { errs.push(`${tk}: un costo o precio no puede ser negativo.`); return null; }
  // Costo = lo que pagaste, con comisiones. Si no se sabe si el promedio ya las trae, se pregunta
  let costo = num(x.costo), dePromedio = prom > 0 ? r2(prom * q) : null, suma = 0;
  if (com > 0) { const r = x.comisionesIncluidas ?? pregunta(`comision|${a.id}|${tk}`, `¿El costo de ${tk} ya incluye los ${com} de comisión?`, ['si', 'no']); if (r == null) return null; suma = r === true || r === 'si' ? 0 : com; }
  if (costo > 0 && dePromedio > 0 && Math.abs(costo - dePromedio) > q * .005 + .01) { const r = pregunta(`costo|${a.id}|${tk}`, `${tk}: el costo total (${costo}) y títulos por promedio (${dePromedio}) no coinciden. ¿Cuál es el bueno?`, ['total', 'promedio']); if (r == null) return null; if (r === 'promedio') costo = dePromedio; }
  costo = costo > 0 ? costo : dePromedio; if (costo > 0) costo = r2(costo + suma); else costo = null;
  const t = { kind: 'posicion', ticker: tk, qty: q, amt: 0, acc: a.id, date: c.fecha, desc: 'Posición inicial', ...(c.hora ? { hora: c.hora } : {}), ...(com > 0 ? { com } : {}) };
  if (!usd) { if (costo) t.cost = costo; if (pre > 0) t.valIni = r2(pre * q); if (!costo && !pre) return no(`De ${tk} no se sabe ni lo que costó ni su precio: anótalo cuando tengas uno de los dos.`); if (!costo) avisos.push(`${tk}: sin costo, su ganancia se cuenta desde el ${c.fecha}.`); return t; }
  // En dólares hacen falta pesos para sumarlo a tu patrimonio: costo de entonces o valor de hoy. Nunca se usa el dólar de hoy como si fuera el de la compra
  t.cur = 'USD'; if (costo) t.costUSD = costo; const fxc = num(x.tcCompra), mxn = num(x.costoMxn); if (mxn > 0) t.cost = r2(mxn); else if (costo && fxc > 0) { t.cost = r2(costo * fxc); t.fxBuy = fxc; }
  if (pre > 0 && tc > 0) { t.valIniUSD = +(pre * q).toFixed(6); t.valIni = r2(pre * q * tc); t.fxIni = tc; }
  if (!t.cost && !t.valIni) return no(`De ${tk} falta el precio de hoy con el tipo de cambio, o lo que te costó en pesos.`);
  if (!t.cost) avisos.push(`${tk}: no se sabe cuántos pesos costó. Su ganancia en pesos se cuenta desde el ${c.fecha}.`); return t;
}
const VACIO = { cuentas: [], recurrentes: [], compromisos: [], reservas: [], metas: [] };
export const HISTORIAL = { completo: 'Tengo todo el historial', parcial: 'Solo una parte', no: 'No lo tengo por ahora' };
// Trabaja sobre q (una copia). Devuelve lo que se haría, las dudas y los errores
function arma(q, p0, resp) {
  const p = { ...VACIO, ...p0 }, errs = [], preguntas = [], avisos = [], filas = [], diferencias = [], usadas = new Set(), hoy = todayStr(), tc = num(p.tipoCambio), at = C.now();
  const pregunta = (id, texto, opciones, extra = {}) => { const r = resp[id]; if (opciones.includes(r)) return r; preguntas.push({ id, texto, opciones, ...extra }); return null; };
  if (p.tipoCambio != null && !(tc > 0)) errs.push('El tipo de cambio no es válido.');
  for (const x of p.cuentas) {
    const T = TIPOS[x.tipo], nombre = String(x.nombre || '').trim(); let a = x.cuenta ? cuenta(q, x.cuenta) : cuenta(q, idCuenta(x));
    if (x.cuenta && !a) { errs.push(`La cuenta ${nombre || x.cuenta} ya no existe.`); continue; } if (!x.cuenta && !x.clave) { errs.push(`${nombre || 'Una cuenta'}: falta su identificador.`); continue; }
    if (!a && (!T || !nombre)) { errs.push(!nombre ? 'Hay una cuenta sin nombre.' : `${nombre}: elige qué tipo de cuenta es.`); continue; }
    if (!a) {
      // Una cuenta con el mismo nombre y tipo ya registrada: casi siempre es la misma
      const ya = q.accounts.find(b => !b.del && !b.archived && b.type === T.type && norma(b.name) === norma(nombre) && C.delNegocio(b) === (x.propio === 'negocio') && !usadas.has(b.id));
      if (ya) { const r = pregunta(`misma|${x.clave}`, `Ya tienes "${ya.name}". ¿Es la misma cuenta?`, ['si', 'no'], { acc: ya.id }); if (r == null) continue; if (r === 'si') a = ya; }
    }
    const id = a?.id || idCuenta(x); if (usadas.has(id)) { errs.push(`${nombre || a?.name}: aparece dos veces.`); continue; } usadas.add(id);
    const nueva = !a; if (nueva) {
      a = { id, name: nombre.slice(0, 40), inst: x.inst || nombre, type: T.type, block: T.block }; if (x.bloque && ['cotidiano', 'ahorro', 'patrimonio'].includes(x.bloque)) a.block = x.bloque;
      if (x.propio === 'negocio') { a.block = 'negocio'; if (a.type === 'credito' && x.paga !== 'yo') a.paga = 'negocio'; }
      if (x.tipo === 'prestamo') a.prestamo = true; for (const [k, v] of [['cutDay', x.diaCorte], ['payDay', x.diaPago], ['rate', x.tasa], ['limit', x.limite]]) if (pos(v)) a[k] = +v; if (a.rate) a.rateDate = DIA(x.fecha) ? x.fecha : hoy; q.accounts.push(a);
    } else if (a.del) { errs.push(`${a.name}: la quitaste. Recupérala antes de confirmarla.`); continue; }
    if (x.historial != null) { if (!(x.historial in HISTORIAL)) { errs.push(`${nombre || a.name}: elige si tienes su historial.`); continue; } a.historial = x.historial; }
    const c = { fecha: x.fecha || p.fecha || hoy, hora: x.hora || null, fuente: x.fuente || 'Lo escribiste tú', at }; if (!DIA(c.fecha) || c.fecha > hoy) { errs.push(`${a.name}: la fecha del saldo no es válida.`); continue; } if (c.hora && !HORA.test(c.hora)) { errs.push(`${a.name}: la hora no es válida.`); continue; }
    if (c.fecha === hoy && c.hora && c.hora > C.pad(new Date().getHours()) + ':' + C.pad(new Date().getMinutes())) { errs.push(`${a.name}: la hora todavía no llega.`); continue; }
    const deuda = a.type === 'credito', raw = num(x.saldo), saldo = raw == null ? null : r2(deuda ? -raw : raw), mov = C.liveTx(q).filter(t => t.acc === id || t.to === id), viejo = mov.some(t => t.kind === 'posicion' || t.kind === 'ajuste' && ['inicial', 'inicial_rend'].includes(t.sub)) || !!a.corte, fila = { acc: id, nombre: a.name, nueva, corte: c, saldo };
    if (x.moneda === 'USD' && !conDolares(a)) { errs.push(`${a.name}: registra los dólares como cuenta en dólares o en tu casa de bolsa.`); continue; }
    // Empezó incompleta: solo se agrega lo que había quedado pendiente, con la fecha de ahora
    if (a.corte && a.porConfirmar?.length) {
      const quedan = [], listos = [], fuera = []; for (const f of a.porConfirmar) {
        if (!f.ticker) { if (saldo == null) quedan.push(f); else { a.corte = { ...c, base: saldo, ...(a.corte.cap != null ? { cap: a.corte.cap } : {}) }; alinea(q); listos.push('efectivo'); } continue; }
        const y = (x.posiciones || []).find(y => String(y.ticker || '').trim().toUpperCase() === f.ticker); if (!y || C.liveTx(q).some(t => t.ticker === f.ticker && t.acc === id)) { if (!y) quedan.push(f); continue; }
        const t = posicion(a, y, c, tc, fuera, avisos, pregunta, errs); if (t) { const e = C.validateTx(q, t); if (e.length) { errs.push(`${t.ticker}: ${e[0]}`); continue; } C.addTx(q, { ...t, id: idPosicion(id, t.ticker) }); const usd = t.cur === 'USD'; q.assets[t.ticker] ||= { name: y.nombre || t.ticker, cls: y.clase || 'accion', cur: usd ? 'USD' : 'MXN' }; if (pos(y.precio) && !(q.prices[t.ticker]?.date > c.fecha)) q.prices[t.ticker] = { price: +y.precio, cur: usd ? 'USD' : 'MXN', date: c.fecha }; listos.push(t.ticker); }
      }
      if (listos.length) { const f = [...quedan, ...fuera]; if (f.length) a.porConfirmar = f; else delete a.porConfirmar; filas.push({ ...fila, estado: f.length ? 'incompleta' : 'completada', completo: listos, faltan: f.map(y => y.porque) }); continue; }
    }
    // Ya tenía su inicio: no se crea otro. Se compara y la diferencia pasa a la conciliación
    if (viejo) {
      const igual = a.corte && a.corte.fecha === c.fecha && (a.corte.hora || null) === c.hora && saldo != null && r2(a.corte.base) === saldo; if (igual) { filas.push({ ...fila, estado: 'ya_estaba' }); continue; }
      const e = saldoAl(q, id, c.fecha, c.hora), dif = saldo == null ? null : r2(saldo - e.saldo); filas.push({ ...fila, estado: dif ? 'diferencia' : dif === 0 ? 'cuadra' : 'sin_saldo', esperado: e.saldo, dif }); if (dif) diferencias.push({ acc: id, fecha: c.fecha, hora: c.hora, real: saldo, esperado: e.saldo, dif });
      if ((x.posiciones || []).length || x.dolares) avisos.push(`${a.name} ya tiene su inicio: los títulos y dólares se comparan en la conciliación, no se agregan otra vez.`); continue;
    }
    if (deuda && raw < 0) avisos.push(`${a.name}: se toma como saldo a tu favor.`); if (!deuda && saldo < 0) avisos.push(`${a.name}: empieza en negativo.`);
    const fuera = []; if (saldo == null && !conDolares(a)) { a.needsBal = true; fuera.push({ porque: 'Falta su saldo inicial.' }); } else {
      delete a.needsBal; const cap = num(x.capital), crece = ['ahorro', 'inversion'].includes(a.type); a.corte = { fecha: c.fecha, hora: c.hora, base: saldo ?? 0, fuente: c.fuente, at };
      if (saldo == null) fuera.push({ porque: 'Falta su efectivo en pesos.' });
      if (crece && cap != null) { if (cap < 0 || cap > (saldo ?? 0)) { errs.push(`${a.name}: lo que aportaste no puede ser mayor que el saldo.`); continue; } a.corte.cap = r2(cap); a.capKnown = true; delete a.capUnknown; } else if (crece && a.block === 'patrimonio' && saldo > 0) a.capUnknown = true;
      // Las mensualidades y los pagos que faltan ya están dentro de lo que debes: solo se dice cuándo tocan
      const ms = (x.meses || []).map(m => ({ desc: m.nombre || 'Compra a meses', monthly: r2(num(m.mensualidad) || 0), left: num(m.faltan), since: c.fecha })); if (ms.some(m => !(m.monthly > 0 && Number.isInteger(m.left) && m.left > 0))) { errs.push(`${a.name}: revisa las mensualidades.`); continue; }
      if (x.tipo === 'prestamo' && pos(x.restan)) { const n = +x.restan, pago = num(x.pago), debe = -(saldo ?? 0); if (!Number.isInteger(n) || !a.cutDay) { errs.push(`${a.name}: falta el día de pago o cuántos pagos quedan.`); continue; } ms.push({ desc: a.name, monthly: Math.floor(debe / n * 100) / 100, left: n, since: c.fecha }); const inter = pago > 0 ? r2(pago * n - debe) : null; if (inter == null || inter < 0) avisos.push(`${a.name}: no se sabe cuánto pagarás de intereses.`); else if (inter > 0) { avisos.push(`${a.name}: quedan ${inter} de intereses por pagar. No son deuda de hoy y se reparten parejo entre los pagos.`); p.recurrentes = [...p.recurrentes, { clave: `interes|${id}`, nombre: `Intereses de ${a.name}`, tipo: 'gasto', monto: r2(inter / n), cuenta: id, dia: a.payDay || a.cutDay, categoria: 'Otros gastos', estimado: true, hasta: n }]; } }
      if (ms.length) { const t = sum(ms, m => m.monthly * m.left); if (t > -(saldo ?? 0) + .01) { errs.push(`${a.name}: las mensualidades suman más de lo que debes.`); continue; } a.msiPrev = ms; }
      alinea(q);
      const d = x.dolares, lista = [...(x.posiciones || [])]; if (d && num(d.monto) > 0) lista.push({ ticker: 'USD', titulos: d.monto, moneda: 'USD', promedio: 1, precio: 1, costoMxn: d.costoMxn, tcCompra: d.tcCompra }); if ((lista.length) && !conDolares(a)) { errs.push(`${a.name}: las inversiones y los dólares van en una casa de bolsa.`); continue; } const vistos = new Set();
      for (const y of lista) {
        const t = posicion(a, y, c, tc, fuera, avisos, pregunta, errs); if (!t) continue; if (vistos.has(t.ticker)) { errs.push(`${t.ticker} aparece dos veces en ${a.name}.`); continue; } vistos.add(t.ticker); const e = C.validateTx(q, t); if (e.length) { errs.push(`${t.ticker}: ${e[0]}`); continue; } C.addTx(q, { ...t, id: idPosicion(id, t.ticker) });
        const usd = t.cur === 'USD'; q.assets[t.ticker] ||= t.ticker === 'USD' ? { name: 'Efectivo en dólares', cls: 'efectivo', market: 'Efectivo', cur: 'USD' } : { name: y.nombre || t.ticker, cls: y.clase || 'accion', cur: usd ? 'USD' : 'MXN' };
        if (t.ticker !== 'USD' && pos(y.precio) && !(q.prices[t.ticker]?.date > c.fecha)) q.prices[t.ticker] = { price: +y.precio, cur: usd ? 'USD' : 'MXN', date: c.fecha };
      }
    }
    if (fuera.length) a.porConfirmar = fuera; else delete a.porConfirmar; filas.push({ ...fila, estado: fuera.length ? 'incompleta' : 'nueva', faltan: fuera.map(f => f.porque) });
  }
  if (tc > 0 && !(q.fx.USD?.date > (p.fecha || hoy))) q.fx.USD = { rate: tc, date: p.fecha || hoy };
  const de = x => (q.accounts.some(a => a.id === x && !a.del) ? x : cuenta(q, idCuenta({ clave: x }))?.id || null);
  for (const r of p.recurrentes) {
    const id = clave('fijo-', r.clave || ''), acc = de(r.cuenta), f = r.frecuencia || 'monthly', x = { id, name: String(r.nombre || '').trim(), kind: r.tipo, cat: r.categoria || (r.tipo === 'ingreso' ? 'Otros ingresos' : 'Otros gastos'), amt: r2(num(r.monto) || 0), acc, freq: f, day: num(r.dia), active: true, start: r.desde || p.fecha || hoy, ...(r.estimado ? { estimado: true } : {}) };
    if (!['weekly', 'biweekly', 'monthly'].includes(f)) { errs.push(`${x.name}: solo se repite cada semana, quincena o mes. Si es una vez al año, anótalo como compromiso con fecha.`); continue; }
    if (!r.clave || !x.name || !['ingreso', 'gasto'].includes(x.kind) || !(x.amt > 0) || !acc || (x.day == null && f !== 'biweekly')) { errs.push(`${x.name || 'Un pago que se repite'}: falta el monto, la cuenta o el día.`); continue; } x.day ??= 15;
    if (r.hasta) x.end = C.occurrences(x, x.start, C.addDays(x.start, 32 * r.hasta + 32))[r.hasta - 1];
    const ya = q.recurring.find(y => y.id === id); if (ya) { if (ya.del || !ya.active) avisos.push(`${ya.name}: lo habías quitado y se queda así.`); filas.push({ fijo: id, nombre: x.name, estado: 'ya_estaba' }); continue; }
    const gemelo = q.recurring.find(y => y.active && !y.del && y.kind === x.kind && norma(y.name) === norma(x.name)); if (gemelo) { const e = pregunta(`fijo|${r.clave}`, `Ya tienes "${gemelo.name}" por ${gemelo.amt}. ¿Es el mismo?`, ['si', 'no']); if (e == null) continue; if (e === 'si') { filas.push({ fijo: gemelo.id, nombre: x.name, estado: 'ya_estaba' }); continue; } }
    q.recurring.push(x); filas.push({ fijo: id, nombre: x.name, estado: 'nuevo' });
  }
  for (const m of p.compromisos) {
    const id = clave('pago-', m.clave || ''); if ((q.wealth?.plans || []).some(y => y.id === id)) { filas.push({ compromiso: id, nombre: m.nombre, estado: 'ya_estaba' }); continue; }
    const r = m.clave ? K.savePlan(q, { kind: 'compromiso', name: m.nombre, amt: num(m.monto), date: m.fecha, acc: de(m.cuenta) }) : { errs: ['falta su identificador.'] }; if (r.errs.length) { errs.push(`${m.nombre || 'Un pago'}: ${r.errs[0]}`); continue; } r.plan.id = id; filas.push({ compromiso: id, nombre: m.nombre, estado: 'nuevo' });
  }
  for (const m of p.metas) {
    const id = clave('meta-', m.clave || ''); if (q.goals.some(y => y.id === id)) { filas.push({ meta: id, nombre: m.nombre, estado: 'ya_estaba' }); continue; } const costo = num(m.costo), ap = num(m.apartado) || 0, nom = String(m.nombre || '').trim();
    if (!m.clave || !nom || !(costo > 0) || !DIA(m.fecha)) { errs.push(`${nom || 'Una meta'}: falta el nombre, cuánto cuesta o para cuándo.`); continue; } if (ap < 0) { errs.push(`${nom}: lo apartado no puede ser negativo.`); continue; } q.goals.push({ id, name: nom.slice(0, 60), cost: r2(costo), date: m.fecha, saved: r2(ap), created: hoy, upd: at }); filas.push({ meta: id, nombre: nom, estado: 'nuevo' });
  }
  for (const m of p.reservas) {
    const id = clave('reserva-', m.clave || ''), que = m.tipo === 'oportunidad' ? 'Listo para invertir' : 'Fondo de emergencia'; if ((q.wealth?.plans || []).some(y => y.id === id)) { filas.push({ reserva: id, nombre: que, estado: 'ya_estaba' }); continue; }
    const r = m.clave && ['emergencia', 'oportunidad'].includes(m.tipo) ? K.savePlan(q, { kind: m.tipo, amt: num(m.monto), acc: de(m.cuenta) }) : { errs: ['elige para qué es.'] }; if (r.errs.length) { errs.push(`${que}: ${r.errs[0]}`); continue; } r.plan.id = id; filas.push({ reserva: id, nombre: que, estado: 'nuevo' });
  }
  if (p.reservas.length || p.metas.length) errs.push(...sobran(q));
  return { errs, preguntas, avisos, filas, diferencias };
}
// Apartar es ponerle nombre a dinero que ya tienes, no agregar otro. Lo apartado en una cuenta no puede pasar de lo que hay en ella
function sobran(q) {
  const b = C.balances(q), out = [], en = {}; for (const r of K.plans(q)) if (r.acc && r.kind !== 'compromiso') en[r.acc] = r2((en[r.acc] || 0) + r.amt); for (const [acc, v] of Object.entries(en)) { const a = cuenta(q, acc), hay = Math.max(0, b[acc] || 0); if (!a.needsBal && v > hay + .004) out.push(`En ${a.name} hay ${hay} y quieres apartar ${v}.`); }
  const ah = q.accounts.filter(a => !a.del && !a.archived && a.block === 'ahorro'), hay = sum(ah, a => Math.max(0, b[a.id] || 0) - (en[a.id] || 0)), m = sum(q.goals.filter(g => !g.del), g => g.saved); if (m > hay + .004 && !ah.some(a => a.needsBal)) out.push(`Tus metas dicen que ya apartaste ${m}, y en tus cuentas de ahorro quedan ${Math.max(0, hay)} sin otro destino.`); return out;
}
export function prepara(s, p, respuestas = {}) { const q = copiaDe(s), r = arma(q, p, respuestas); return { ...r, listo: !r.errs.length && !r.preguntas.length, foto: fotografia(q) }; }
export function aplica(s, dev, p, { confirmado = false, respuestas = {} } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const v = prepara(s, p, respuestas); if (v.errs.length) return v; if (v.preguntas.length) return { ...v, errs: ['Hay preguntas sin contestar.'] };
  return opera(s, dev, { accion: 'inicio', porque: 'Registraste tu situación inicial', datos: (q, r) => ({ filas: r.filas, avisos: r.avisos, diferencias: r.diferencias }) }, q => { const r = arma(q, p, respuestas); if (r.filas.some(f => ['nueva', 'nuevo', 'incompleta'].includes(f.estado))) q.setupDone = true; q.settings.defaultAcc ||= q.accounts.find(a => !a.del && a.type === 'debito' && a.block === 'cotidiano')?.id || null; return r; });
}
// Lo que no sabías al empezar. No mueve el saldo ni el punto de partida
//   { acc } con { diaCorte, diaPago, limite, tasa, capital, historial } · { tx } de una posición inicial con { costo, costoMxn }
export function completa(s, dev, { acc, tx }, x, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const DIAS = { diaCorte: 'cutDay', diaPago: 'payDay', limite: 'limit', tasa: 'rate' }, raro = Object.keys(x).filter(k => !(tx ? ['costo', 'costoMxn'] : [...Object.keys(DIAS), 'capital', 'historial']).includes(k)); if (raro.length) return { errs: [`No se reconoce: ${raro.join(', ')}.`] }; const a = cuenta(s, acc), t = tx && C.liveTx(s).find(t => t.id === tx && t.kind === 'posicion'); if (tx ? !t : !a || a.del) return { errs: ['Eso ya no existe.'] };
  return opera(s, dev, { accion: 'completa', porque: `Completaste un dato de ${t ? t.ticker : a.name}`, datos: { acc: t ? t.acc : acc, campos: Object.keys(x) } }, q => {
    if (t) { const c = {}, usd = t.cur === 'USD'; if (x.costo != null) { if (!pos(x.costo)) return { errs: ['Escribe cuánto te costó.'] }; c[usd ? 'costUSD' : 'cost'] = r2(+x.costo); } if (x.costoMxn != null) { if (!usd || !pos(x.costoMxn)) return { errs: ['Revisa cuántos pesos te costó.'] }; c.cost = r2(+x.costoMxn); } const e = C.validateTx(q, { ...t, ...c }); if (e.length) return { errs: e }; C.updateTx(q, tx, c); return {}; }
    const b = cuenta(q, acc); for (const [k, v] of Object.entries(x)) {
      if (k === 'historial') { if (!(v in HISTORIAL)) return { errs: ['Elige si tienes su historial.'] }; b.historial = v; continue; } if (k === 'capital') { const c = num(v); if (!b.corte || c == null || c < 0 || c > b.corte.base) return { errs: ['Lo que aportaste no puede ser mayor que el saldo inicial.'] }; b.corte = { ...b.corte, cap: r2(c) }; b.capKnown = true; delete b.capUnknown; continue; }
      if (!pos(v) || /^dia/.test(k) && !(Number.isInteger(+v) && +v <= 31)) return { errs: ['Revisa ese dato.'] }; b[DIAS[k]] = +v; if (k === 'tasa') b.rateDate = todayStr();
    } b.upd = C.now(); return {};
  });
}
// Corregir un corte equivocado (otro saldo, fecha u hora). Lo anterior queda en el diario
export function corrigeCorte(s, dev, acc, x, motivo = '') {
  const a = cuenta(s, acc); if (!a?.corte) return { errs: ['Esa cuenta no tiene un corte inicial que corregir.'] }; const mal = Object.keys(x).filter(k => !['fecha', 'hora', 'base', 'cap', 'fuente'].includes(k)); if (mal.length) return { errs: [`No se reconoce: ${mal.join(', ')}.`] }; const n = { ...a.corte, ...x, at: C.now() }; n.base = num(n.base); if (n.base == null || !DIA(n.fecha) || n.fecha > todayStr() || n.hora && !HORA.test(n.hora)) return { errs: ['Revisa el saldo, la fecha y la hora.'] };
  if (n.cap != null && (n.cap < 0 || n.cap > n.base)) return { errs: ['Lo que aportaste no puede ser mayor que el saldo.'] }; if (n.fecha !== a.corte.fecha && C.liveTx(s).some(t => t.kind === 'posicion' && t.acc === acc)) return { errs: ['Esa cuenta tiene títulos del mismo corte. Corrige primero sus posiciones.'] };
  return opera(s, dev, { accion: 'corrige_corte', porque: motivo || `Corregiste el saldo inicial de ${a.name}` }, q => { cuenta(q, acc).corte = n; });
}

// ---------- Fotografía inicial ----------
// Cada parte con su propia fecha. "efectiva" es el corte más reciente: antes de ese día no todas las cuentas tenían un saldo conocido
export function fotografia(s, { asOf = todayStr() } = {}) {
  const r = revisa(s, { asOf }), v = C.accountValues(s, asOf), h = Object.values(C.holdings(s, asOf)).filter(p => p.qty > 1e-8), t = C.blockTotals(s, asOf), dias = r.cuentas.map(c => c.desde).filter(Boolean).sort();
  const cuentas = r.cuentas.map(c => ({ acc: c.acc, nombre: c.nombre, negocio: c.negocio, fecha: c.desde, hora: c.corte?.hora || null, fuente: c.corte?.fuente || null, efectivo: v[c.acc].cash, inversiones: v[c.acc].pos, valor: v[c.acc].value, estimado: v[c.acc].estimated, sabe: !!c.desde, faltan: c.faltan }));
  return { asOf, desde: dias[0] || null, efectiva: dias.at(-1) || null, cuentas, personal: { neto: t.neto, cotidiano: t.cotidiano, ahorro: t.ahorro, patrimonio: t.patrimonio, deuda: t.deuda }, negocio: t.negocio, posiciones: h.map(p => ({ acc: p.acc, ticker: p.ticker, titulos: p.qty, costo: p.costPending ? null : p.cost, valor: p.value, sinPrecio: p.value == null })), tipoCambio: s.fx.USD || null, completa: cuentas.length > 0 && cuentas.every(c => c.sabe && !c.estimado) && s.accounts.every(a => !a.porConfirmar?.length), estimada: t.estimated, faltan: cuentas.flatMap(c => c.faltan.map(f => `${c.nombre}: ${f}`)) };
}
const vivas = s => historial(s, 'foto_inicial').filter(e => !deshecho(s, e.id));
// La primera manda. Una corrección posterior se guarda como otra versión: la original no se reescribe
export const inicial = s => { const l = vivas(s); return l.length ? { ...l[0].datos, id: l[0].id, at: l[0].at, versiones: l.length, ultima: l.at(-1).datos } : null; };
export function congela(s, dev, { confirmado = false, asOf = todayStr(), motivo = '' } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const ya = vivas(s), f = fotografia(s, { asOf }); if (!f.cuentas.length) return { errs: ['Todavía no hay cuentas que fotografiar.'] }; if (f.efectiva > asOf) return { errs: [`Hay una cuenta con saldo del ${f.efectiva}: la fotografía no puede ser anterior.`] };
  if (ya.length && !motivo.trim()) return { errs: ['Ya hay una fotografía inicial. Escribe por qué la corriges.'] };
  return opera(s, dev, { accion: 'foto_inicial', porque: motivo || 'Fotografía inicial de tu patrimonio', datos: { ...f, version: ya.length + 1 }, siempre: true }, () => ({ foto: f }));
}
export { idInicial, idRend };
