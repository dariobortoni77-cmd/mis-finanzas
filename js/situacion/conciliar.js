// Conciliar: lo que Norte espera contra lo que tú ves, cuenta por cuenta, con fecha y hora.
// Señala posibles causas; nunca elige una por ti ni crea ingresos, gastos, ganancias o pérdidas para que cuadre.
//   compara(s, x)            solo lee
//   registra(s, dev, x)      guarda tu confirmación, cuadre o no
//   provisional(s, dev, x)   "no sé qué fue": un ajuste que NO es ingreso ni gasto y que espera al movimiento real
//   sustituye / vincula      el movimiento real toma el lugar del ajuste: el saldo no se mueve dos veces
//   corrige / quita          arreglar un registro, con su motivo
// Todo queda en el diario y se deshace con cambios.js. Las pistas salen de cierre-datos.js (explica), que ya usa la app.
// Un estado de cuenta completo se sigue conciliando con conciliacion.js: aquí solo se compara una cifra.
import * as C from '../core.js';
import * as T from '../tarjetas.js';
import * as X from '../cierre-datos.js';
import { hash, hash2 } from '../dobles.js';
import { opera, historial } from './cambios.js';
import { HORA, saldoAl, efecto, cuenta, dentro, partes, corregido, faltaba, claveSust, sirveDe, confirmada, orden, porAclarar } from './cortes.js';
const { r2, todayStr, addDays, diffDays } = C, num = v => (v === '' || v == null || !isFinite(+v) ? null : +v), cents = v => Math.round(v * 100), sum = (l, f) => r2(l.reduce((a, x) => a + f(x), 0)), r8 = n => +n.toFixed(8);
const DIA = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && C.ymd(C.parseD(d)) === d, $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
export const CATEGORIAS = { faltante: 'Movimiento que falta', cargo_pendiente: 'Cargo que tu banco aún no aplica', transferencia: 'Transferencia entre tus cuentas', pago_tarjeta: 'Pago de tarjeta', interes: 'Intereses', comision: 'Comisión', dividendo: 'Dividendo', conversion: 'Cambio de moneda', corte: 'Diferencia de fecha u hora', duplicado: 'Posible duplicado', provisional: 'Ajuste provisional', error: 'Error al registrar' };
export const CERCA = { dias: 3, cambio: .15, dividendo: .15 }; // solo para preguntar; nunca deciden
const name = t => t.desc || t.cat || t.ticker || C.KIND_LABEL[t.kind], sinCobrar = (s, a, d) => (a.type === 'credito' ? C.cardStatus(s, a.id, d).msiPending || 0 : 0);
const hastaHora = (s, d, h) => (HORA.test(h || '') ? { ...s, tx: s.tx.filter(t => !(t.date === d && HORA.test(t.hora || '') && t.hora > h)) } : s);

// ---------- Posibles causas del efectivo en pesos ----------
const DE = { por_revisar: 'faltante', fijo: 'faltante', habitual: 'faltante', intereses: 'interes', ajuste: 'provisional', doble: 'duplicado', dedo: 'error', al_reves: 'error', otra_cuenta: 'error' };
const HACER = { doble: 'quitar', dedo: 'corregir', al_reves: 'corregir', otra_cuenta: 'mover', por_revisar: 'confirmar_pendiente', fijo: 'registrar', habitual: 'registrar', intereses: 'registrar', ajuste: 'sustituir' };
function causas(s, a, dif, fecha, e) {
  const acc = a.id, out = [], live = C.liveTx(s), luego = new Set(e.luego), bueno = X.confirmadas(s, acc, fecha).filter(x => !x.dif).at(-1), add = (cat, texto, monto, x = {}) => out.push({ cat, texto, monto: r2(monto), exacto: cents(monto) === cents(dif), ...x });
  const tarjeta = b => a.type === 'credito' || b?.type === 'credito';
  for (const p of X.explica(s, acc, dif, { asOf: fecha, desde: bueno?.date || null })) {
    if (luego.has(p.tx)) continue; const t = p.tx && live.find(t => t.id === p.tx), cat = p.tipo === 'entre_cuentas' ? (tarjeta(cuenta(s, p.acc)) ? 'pago_tarjeta' : 'transferencia') : p.tipo === 'sobra' ? (diffDays(t.date, fecha) <= CERCA.dias ? 'cargo_pendiente' : 'error') : DE[p.tipo];
    add(cat, p.texto, p.amt, { exacto: p.exacto, fecha: p.date, hacer: HACER[p.tipo] || (cat === 'cargo_pendiente' ? 'esperar' : 'revisar'), ...(p.tx ? { tx: p.tx } : {}), ...(p.review ? { pendiente: p.review } : {}), ...(p.recur ? { fijo: p.recur } : {}), ...(p.acc ? { otra: p.acc } : {}) });
  }
  // Ese mismo día y sin hora: pudo pasar después de que viste el saldo. O al revés: tiene fecha posterior y el banco ya lo traía
  for (const q of e.dudas) add('corte', `${name(live.find(t => t.id === q.tx))} es de ese día y no tiene hora: pudo pasar después.`, -q.v, { tx: q.tx, hacer: 'poner_hora' });
  for (const t of live) if (t.date > fecha && diffDays(fecha, t.date) <= CERCA.dias || luego.has(t.id)) { const v = efecto(t, acc); if (v) add('corte', `${name(t)} tiene fecha del ${t.date}${t.hora ? ' a las ' + t.hora : ''}: tu banco pudo aplicarlo antes.`, v, { tx: t.id, hacer: 'corregir' }); }
  // Dinero que salió de otra cuenta tuya y quedó como gasto (o entró como ingreso): allá ya se descontó
  for (const t of live) if (t.acc !== acc && !t.to && ['gasto', 'ingreso'].includes(t.kind) && t.date <= fecha && diffDays(t.date, fecha) <= 45 && efecto(t, t.acc) === -dif) add(tarjeta(cuenta(s, t.acc)) ? 'pago_tarjeta' : 'transferencia', `${name(t)} está como ${t.kind} en ${cuenta(s, t.acc)?.name}. ¿Era dinero que pasaste a esta cuenta?`, dif, { tx: t.id, otra: t.acc, hacer: 'convertir' });
  if (dif < 0) {
    const cobro = live.filter(t => t.acc === acc && (t.tag === 'comision' || t.sub === 'comision_cta') && cents(efecto(t, acc)) === cents(dif) && t.date < fecha).at(-1); if (cobro) add('comision', `El ${cobro.date} te cobraron una comisión igual.`, dif, { hacer: 'registrar' });
    for (const c of T.cards(s).filter(c => c.acc === acc && c.fee > 0)) { const v = r2(c.fee * (c.feeIva === true ? 1 : 1.16)); // feeIva: la cifra ya trae el IVA
      if (cents(v) === cents(-dif)) add('comision', `Es lo que cuesta la anualidad de ${c.name}.`, dif, { hacer: 'registrar' }); }
    if (a.type === 'credito') { const c = C.cardStatus(s, acc, fecha); if (c.known && c.toPay > 0 && c.payDate < fecha) add('interes', `Venció un pago el ${c.payDate}: podrían ser intereses. Revísalo en tu estado de cuenta.`, dif, { exacto: false, hacer: 'registrar' }); }
  }
  for (const x of dividendos(s, acc, dif, fecha, 'MXN')) out.push(x);
  const v = new Set(); return out.filter(x => { const k = [x.cat, x.tx || x.pendiente || x.fijo || x.texto].join('|'); return !v.has(k) && v.add(k); }).sort((x, y) => y.exacto - x.exacto);
}
// Un pago parecido a los anteriores de algo que tienes. Es una pista: el monto real lo dice tu casa de bolsa
function dividendos(s, acc, dif, fecha, cur) {
  if (!(dif > 0)) return []; const out = [], h = Object.values(C.holdings(s, fecha)).filter(p => p.acc === acc && p.qty > 0 && p.ticker !== C.CASH_USD);
  for (const p of h) { const l = C.liveTx(s).filter(t => t.kind === 'dividendo' && t.ticker === p.ticker && t.acc === acc && t.date < fecha && (t.cur === 'USD') === (cur === 'USD')), u = l.sort((a, b) => a.date.localeCompare(b.date)).at(-1); if (!u) continue; const v = cur === 'USD' ? r2(u.usd - (u.feeUSD || 0)) : u.amt; if (Math.abs(v - dif) <= v * CERCA.dividendo) out.push({ cat: 'dividendo', texto: `${p.ticker} te pagó ${v} ${cur} el ${u.date}.`, monto: r2(dif), exacto: false, ticker: p.ticker, hacer: 'registrar' }); }
  return out;
}
// Varias causas que juntas dan justo la diferencia. Hasta tres, sin repetir movimiento
function juntas(l, dif) {
  const u = l.filter(x => !x.exacto && x.monto && (x.tx || x.pendiente || x.fijo)).slice(0, 14), out = [], k = x => x.tx || x.pendiente || x.fijo;
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) { if (k(u[i]) === k(u[j])) continue; const d = cents(u[i].monto) + cents(u[j].monto); if (d === cents(dif)) out.push([u[i], u[j]]); for (let n = j + 1; n < u.length; n++) if (k(u[n]) !== k(u[i]) && k(u[n]) !== k(u[j]) && d + cents(u[n].monto) === cents(dif)) out.push([u[i], u[j], u[n]]); }
  return out.sort((a, b) => a.length - b.length).slice(0, 5);
}

// ---------- Comparar ----------
// x: { acc, fecha, hora, fuente, saldo, dolares, titulos: { TICKER: cantidad }, completo }. En una tarjeta, saldo = lo que debes hoy sin mensualidades futuras.
// completo: la lista trae TODOS tus títulos; lo que no aparezca se compara contra cero
export function compara(s, x) {
  const a = cuenta(s, x.acc), fecha = x.fecha || todayStr(), hora = x.hora || null, errs = [], filas = []; if (!a || a.del) return { errs: ['Esa cuenta no existe.'], filas }; const casa = a.type === 'inversion';
  if (!DIA(fecha) || fecha > todayStr()) errs.push('La fecha no es válida.'); if (hora && !HORA.test(hora)) errs.push('La hora no es válida.'); const saldo = num(x.saldo), usd = num(x.dolares), tit = Object.entries(x.titulos || {}).map(([k, v]) => [k.trim().toUpperCase(), num(v)]);
  if (saldo == null && usd == null && !tit.length && !x.completo) errs.push('Escribe lo que ves en tu cuenta.'); if (!casa && (usd != null || tit.length)) errs.push('Solo una casa de bolsa tiene títulos o dólares.'); if (tit.some(([, v]) => v == null || v < 0) || usd < 0) errs.push('Una cantidad no es válida.'); if (errs.length) return { errs, filas };
  const fila = (que, moneda, esperado, real, dif, l, e = {}) => { const ex = l.filter(c => c.exacto), m = dif && !ex.length ? juntas(l, dif) : []; filas.push({ que, moneda, esperado, real, dif, causas: dif ? l : [], combinaciones: m, estado: !dif ? 'cuadra' : ex.length === 1 ? 'una_causa' : ex.length > 1 || m.length > 1 ? 'varias_causas' : m.length ? 'una_causa' : 'sin_explicar', ...e }); };
  if (saldo != null) { const e = saldoAl(s, a.id, fecha, hora), real = r2(a.type === 'credito' ? -saldo - sinCobrar(s, a, fecha) : saldo), dif = r2(real - e.saldo); fila('efectivo', 'MXN', e.saldo, real, dif, dif ? causas(s, a, dif, fecha, e) : [], { dudas: e.dudas, despues: e.despues }); }
  if (casa && (usd != null || tit.length || x.completo)) {
    const h = Object.values(C.holdings(hastaHora(s, fecha, hora), fecha)).filter(p => p.acc === a.id), de = k => h.find(p => p.ticker === k)?.qty || 0, mxn = filas[0]?.dif || 0, ref = s.fx.USD?.rate;
    if (usd != null) { const e = r2(de(C.CASH_USD)), dif = r2(usd - e), l = dif ? dividendos(s, a.id, dif, fecha, 'USD') : []; filas.push({ que: 'dolares', moneda: 'USD', esperado: e, real: r2(usd), dif, causas: l, combinaciones: [], estado: dif ? 'sin_explicar' : 'cuadra' }); }
    const q = new Map(tit); if (x.completo) for (const p of h) if (p.ticker !== C.CASH_USD && p.qty > 1e-8 && !q.has(p.ticker)) q.set(p.ticker, 0);
    for (const [k, v] of q) { const e = r8(de(k)), dif = r8(v - e), ok = Math.abs(dif) < 1e-6; filas.push({ que: k, moneda: 'titulos', esperado: e, real: v, dif: ok ? 0 : dif, causas: [], combinaciones: [], estado: ok ? 'cuadra' : 'sin_explicar' }); }
    const fU = filas.find(f => f.que === 'dolares'), fM = filas.find(f => f.que === 'efectivo'), mal = filas.filter(f => f.moneda === 'titulos' && f.dif);
    // Pesos que bajan y dólares que suben (o al revés): una conversión. Una sola para los dos renglones
    if (fU?.dif && fM?.dif && Math.sign(fU.dif) !== Math.sign(fM.dif)) { const tc = Math.abs(mxn / fU.dif); if (ref > 0 && Math.abs(tc / ref - 1) <= CERCA.cambio) for (const f of [fU, fM]) { f.causas.unshift({ cat: 'conversion', texto: `Parece un cambio de ${$(Math.abs(mxn))} por US${$(Math.abs(fU.dif))} a ${tc.toFixed(4)}.`, monto: f.dif, exacto: true, hacer: 'registrar', borrador: { kind: 'cambio', acc: a.id, dir: fU.dif > 0 ? 'mxn2usd' : 'usd2mxn', amt: r2(Math.abs(mxn)), usd: Math.abs(fU.dif), date: fecha } }); f.estado = f.causas.filter(c => c.exacto).length > 1 ? 'varias_causas' : 'una_causa'; } }
    for (const f of mal) {
      const caja = [fU, fM].find(c => c?.dif && Math.sign(c.dif) !== Math.sign(f.dif)), c = f.dif > 0 ? 'compra' : 'venta'; f.causas.push({ cat: 'faltante', texto: caja && mal.length === 1 ? `Falta una ${c} de ${Math.abs(f.dif)} ${f.que}: el efectivo cambió ${caja.dif} ${caja.moneda}.` : `Falta una ${c} de ${Math.abs(f.dif)} ${f.que}, una división o un traspaso de otra casa.`, monto: f.dif, exacto: false, hacer: 'registrar' });
      for (const p of Object.values(C.holdings(s, fecha))) if (p.ticker === f.que && p.acc !== a.id && p.qty > 0) f.causas.push({ cat: 'error', texto: `También tienes ${f.que} en ${cuenta(s, p.acc)?.name}: revisa en cuál se registró.`, monto: f.dif, exacto: false, otra: p.acc, hacer: 'mover' });
    }
  }
  return { errs, acc: a.id, nombre: a.name, fecha, hora, fuente: x.fuente || 'Lo escribiste tú', filas, cuadra: filas.every(f => !f.dif) };
}

// ---------- Guardar lo que confirmaste ----------
const guardaEn = (q, x, r) => {
  const a = cuenta(q, x.acc), f = r.filas.find(f => f.que === 'efectivo');
  if (a.type !== 'inversion') { const k = X.confirmaSaldo(q, a.id, r2(a.type === 'credito' ? +x.saldo - f.despues : +x.saldo + f.despues), { asOf: r.fecha }); if (!k.ok) return k.errs; a.reported.visto = { saldo: +x.saldo, hora: r.hora, fuente: r.fuente }; return []; }
  if (a.revisada && (a.revisada.fecha > r.fecha || a.revisada.fecha === r.fecha && (a.revisada.hora || '') > (r.hora || ''))) return [`Ya confirmaste una más reciente, del ${a.revisada.fecha}.`];
  a.revisada = { fecha: r.fecha, hora: r.hora, fuente: r.fuente, at: C.now(), saldo: num(x.saldo), dolares: num(x.dolares), titulos: Object.fromEntries(Object.entries(x.titulos || {}).map(([k, v]) => [k.trim().toUpperCase(), +v])), completo: !!x.completo }; a.upd = C.now(); return [];
};
const resumen = r => ({ acc: r.acc, fecha: r.fecha, hora: r.hora, fuente: r.fuente, filas: r.filas.map(f => ({ que: f.que, moneda: f.moneda, esperado: f.esperado, real: f.real, dif: f.dif, causas: [...new Set(f.causas.map(c => c.cat))] })) });
export function registra(s, dev, x, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const r = compara(s, x); if (r.errs.length) return r;
  const o = opera(s, dev, { accion: 'conciliacion', porque: r.cuadra ? `${r.nombre} cuadra al ${r.fecha}` : `${r.nombre} no cuadra al ${r.fecha}`, datos: resumen(r), siempre: true }, q => ({ errs: guardaEn(q, x, r) })); return { ...r, ...o };
}
// Diferencias vivas, calculadas otra vez con lo que hay hoy: si ya registraste lo que faltaba, desaparecen solas
export function abiertas(s, { asOf = todayStr() } = {}) {
  const out = []; for (const a of s.accounts) {
    if (a.del || a.archived) continue;
    if (a.type !== 'inversion') { const u = X.confirmadas(s, a.id, asOf).at(-1); if (u?.dif) out.push({ acc: a.id, nombre: a.name, que: 'efectivo', moneda: 'MXN', fecha: u.date, dif: u.dif }); continue; }
    const v = a.revisada; if (!v || v.fecha > asOf) continue; const k = confirmada(a), r = compara({ ...s, tx: s.tx.filter(t => t.date !== k.fecha || orden(t, a.id, k) === 'antes') }, { ...v, acc: a.id, hora: v.hora }); for (const f of r.filas) if (f.dif) out.push({ acc: a.id, nombre: a.name, que: f.que, moneda: f.moneda, fecha: v.fecha, dif: f.dif });
  }
  return out;
}

// ---------- Ajuste provisional ----------
const ATRAS = 60; // días hacia atrás en que se busca lo que faltaba
export const idProvisional = (acc, fecha, hora) => `prov-${acc}-${fecha}${hora ? 'T' + hora.replace(':', '') : ''}`;
export function provisional(s, dev, x, { confirmado = false, nota = '' } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const r = compara(s, x); if (r.errs.length) return r; const f = r.filas.find(f => f.que === 'efectivo'), otras = r.filas.filter(f => f.que !== 'efectivo' && f.dif); if (!f?.dif) return { ...r, errs: [otras.length ? 'Los títulos y los dólares no se ajustan: la diferencia queda visible hasta que registres la operación.' : 'Ya cuadra: no hace falta un ajuste.'] };
  let id = idProvisional(r.acc, r.fecha, r.hora), n = 2; const b = id; while (s.tx.some(t => t.id === id)) id = `${b}-${n++}`;
  const o = opera(s, dev, { accion: 'provisional', porque: `Ajuste provisional de ${$(f.dif)} en ${r.nombre}: falta saber qué fue`, datos: { ...resumen(r), nota: nota || null } }, q => { C.addTx(q, { id, kind: 'ajuste', sub: 'conciliacion', acc: r.acc, amt: f.dif, prov: f.dif, auto: f.dif, conoce: q.tx.filter(t => t.acc === r.acc && t.prov != null || !t.del && (t[claveSust(r.acc)] || t.date <= r.fecha && diffDays(t.date, r.fecha) <= ATRAS && efecto(t, r.acc))).map(t => t.id), date: r.fecha, ...(r.hora ? { hora: r.hora } : {}), desc: 'Ajuste provisional: falta saber qué fue', ...(nota ? { nota } : {}) }); return { ajuste: id, errs: guardaEn(q, x, r) }; }); return { ...r, ...o };
}
// Cada ajuste: cuánto faltaba, cuánto ya se explicó y cuánto queda. "excedido": se explicó de más, casi siempre por un duplicado
export function ajustes(s, { todos = false } = {}) {
  return s.tx.filter(t => t.prov != null && (todos || !t.del || t.auto === 0)).map(p => { const l = partes(s, p), ex = r2(sum(l, x => x.v) + corregido(p)), falta = faltaba(s, p), resta = r2(falta - ex), quitado = !!p.del && p.auto !== 0; return { id: p.id, acc: p.acc, fecha: p.date, faltaba: falta, explicado: ex, resta: quitado ? 0 : resta, partes: l.map(x => ({ tx: x.t.id, v: x.v, fecha: x.t.date, desc: name(x.t) })), excedido: !quitado && !!resta && Math.sign(resta) !== Math.sign(falta), quitado, nota: p.nota || null }; }).filter(x => todos || x.resta);
}
const vivo = (s, id) => s.tx.find(t => t.id === id && t.prov != null && !(t.del && t.auto !== 0));
const llave = t => hash([t.kind, t.sub || '', r2(t.amt), t.date, t.acc, t.to || '', t.ticker || ''].join('|')) + hash2(C.normTxt(t.cat || ''));
// El movimiento real toma el lugar del ajuste, completo o en partes. Registrar lo mismo en dos dispositivos deja uno
export function sustituye(s, dev, ajuste, movs, { confirmado = false, otro = false, deMas = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const p = vivo(s, ajuste); if (!p) return { errs: ['Ese ajuste ya no existe.'] }; const l = [movs].flat(); if (!l.length) return { errs: ['Falta el movimiento real.'] };
  return opera(s, dev, { accion: 'sustituye', porque: `Ya se sabe qué fue: ${l.map(name).join(', ')}`, datos: { ajuste, acc: p.acc } }, q => {
    const errs = [], ids = []; for (const m of l) {
      const t = { ...m, amt: r2(m.amt) }, no = sirveDe(q, p, t); if (no) { errs.push(no); continue; } const e = C.validateTx(q, t); if (e.length) { errs.push(...e); continue; }
      const ya = C.liveTx(q).find(z => !ids.includes(z.id) && C.isDuplicate({ tx: [z] }, t)); if (ya && !otro) { errs.push(`Ya hay uno igual el ${ya.date}. Si es ese, lígalo al ajuste en vez de registrarlo otra vez.`); continue; }
      let id = `sus-${hash(ajuste)}-${llave(t)}`, n = 2; const b = id; while (q.tx.some(z => z.id === id)) id = `${b}-${n++}`; C.addTx(q, { ...t, id, [claveSust(p.acc)]: ajuste }); ids.push(id);
    }
    const x = ajustes(q, { todos: true }).find(y => y.id === ajuste); if (!errs.length && x.excedido && !deMas) errs.push(`Explica más de lo que faltaba: sobran ${$(-x.resta)}.`); return { errs, ids, resta: x.resta };
  });
}
// Ya lo habías registrado por separado: se liga para que no cuente además del ajuste
export function vincula(s, dev, ajuste, tx, { confirmado = false, deMas = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const p = vivo(s, ajuste), t = C.liveTx(s).find(t => t.id === tx); if (!p || !t) return { errs: ['Ese ajuste o ese movimiento ya no existe.'] }; if (t[claveSust(p.acc)]) return { errs: ['Ese movimiento ya explica un ajuste de esta cuenta.'] }; const no = t.prov != null || t.kind === 'ajuste' ? 'Un ajuste no explica a otro.' : sirveDe(s, p, t); if (no) return { errs: [no] };
  return opera(s, dev, { accion: 'vincula', porque: `${name(t)} era lo que faltaba`, datos: { ajuste, tx, acc: p.acc } }, q => { C.updateTx(q, tx, { [claveSust(p.acc)]: ajuste }); const x = ajustes(q, { todos: true }).find(y => y.id === ajuste); return { errs: x.excedido && !deMas ? [`Explica más de lo que faltaba: sobran ${$(-x.resta)}.`] : [], resta: x.resta }; });
}
// Movimientos que el ajuste no conocía y que son de antes: los registraste después, o estaban en otro dispositivo. Solo pregunta.
// Puede ser mayor o de signo contrario: un ajuste de +300 puede esconder un ingreso de 700 y un gasto de 400
export const desconocido = (p, t) => (p.conoce ? !p.conoce.includes(t.id) : (t.ts || 0) > (p.ts || 0));
export const explicaDeMas = (a, v) => Math.sign(v) !== Math.sign(a.resta) || Math.abs(v) > Math.abs(a.resta) + .004;
export function sugiere(s) {
  const out = []; for (const a of ajustes(s, { todos: true }).filter(a => !a.quitado)) { const p = s.tx.find(t => t.id === a.id); for (const t of C.liveTx(s)) { if (t[claveSust(p.acc)] || t.kind === 'ajuste' || t.noSust?.includes(a.id) || !desconocido(p, t) || diffDays(t.date, p.date) > ATRAS || sirveDe(s, p, t)) continue; const v = efecto(t, p.acc), deMas = explicaDeMas(a, v); out.push({ ajuste: a.id, tx: t.id, v, exacto: cents(v) === cents(a.resta), deMas, queda: r2(a.resta - v), texto: `${name(t)} (${$(v)}) no estaba cuando hiciste el ajuste. ¿Era parte de lo que faltaba?${deMas ? ` Quedarían ${$(r2(a.resta - v))} por explicar.` : ''}` }); } }
  return out.sort((x, y) => y.exacto - x.exacto || x.deMas - y.deMas);
}

// «No, es aparte»: no se vuelve a preguntar por ese par
export function noEra(s, dev, ajuste, tx, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const p = vivo(s, ajuste), t = C.liveTx(s).find(t => t.id === tx); if (!p || !t) return { errs: ['Ese ajuste o ese movimiento ya no existe.'] }; if (t[claveSust(p.acc)] === ajuste) return { errs: ['Ese movimiento explica el ajuste. Deshaz eso primero.'] };
  return opera(s, dev, { accion: 'no_era', porque: `${name(t)} es aparte del ajuste`, datos: { ajuste, tx, acc: p.acc } }, q => { C.updateTx(q, tx, { noSust: [...new Set([...(t.noSust || []), ajuste])] }); return {}; });
}

// Dices si ya estaba en el saldo, si pasó después, o a qué hora fue. Si no lo sabes, se queda pendiente
export { porAclarar };
export function aclara(s, dev, { acc, tx }, r, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const l = porAclarar(s).filter(x => x.acc === acc && x.tx === tx), t = C.liveTx(s).find(t => t.id === tx), a = cuenta(s, acc); if (!l.length) return { errs: ['Ese movimiento ya no necesita aclararse.'] }; const hora = r?.hora; if (hora ? !HORA.test(hora) : !['incluido', 'despues'].includes(r)) return { errs: ['Elige si ya estaba incluido, si pasó después, o escribe la hora.'] };
  return opera(s, dev, { accion: 'aclara', porque: hora ? `${name(t)} fue a las ${hora}` : `${name(t)} ${r === 'incluido' ? 'ya estaba en' : 'pasó después de'} lo que confirmaste de ${a.name}`, datos: { tx, acc, respuesta: r } }, q => {
    const k = confirmada(a), ini = l.some(x => x.que === 'inicio'); let v = r; if (hora) { C.updateTx(q, tx, { hora }); const u = q.tx.find(t => t.id === tx), q2 = ini ? dentro(u, acc, a.corte) : orden(u, acc, k); if (q2 == null) return { errs: ['Con esa hora todavía no se sabe: el saldo no tiene hora, o es la misma.'] }; v = (ini ? q2 : q2 === 'antes') ? 'incluido' : 'despues'; }
    if (ini && v === 'incluido' && (C.usdDelta(t)?.acc === acc || ['compra', 'venta'].includes(t.kind))) { C.deleteTx(q, tx); return { quitado: true }; } // esos títulos o dólares ya están en tu inicio: dos veces sobran
    const x = {}; if (!hora && ini) x.enCorte = { ...t.enCorte, [acc]: v === 'incluido' }; if (!hora && k && t.date === k.fecha) x.trasConf = { ...t.trasConf, [acc]: { at: k.at, v: v === 'incluido' ? 'antes' : 'despues' } }; if (Object.keys(x).length) C.updateTx(q, tx, x); return {};
  });
}

// ---------- Corregir y quitar ----------
// ajuste: si esa corrección explica un ajuste provisional, el ajuste se reduce en lo mismo y el saldo no se mueve
function arregla(s, dev, tx, accion, motivo, ajuste, f) {
  const t = C.liveTx(s).find(t => t.id === tx), p = ajuste ? vivo(s, ajuste) : null; if (!t) return { errs: ['Ese movimiento no existe.'] }; if (!String(motivo || '').trim()) return { errs: ['Escribe por qué lo cambias.'] }; if (ajuste && !p) return { errs: ['Ese ajuste ya no existe.'] }; if (t.auto != null) return { errs: ['Ese monto lo calcula Norte. Corrige el saldo inicial o explica el ajuste.'] }; if (p && t[claveSust(p.acc)]) return { errs: ['Ese movimiento ya explica un ajuste: corrígelo sin ligarlo otra vez.'] }; if (p) { const no = sirveDe(s, p, { ...t, acc: t.acc }); if (no && efecto(t, p.acc)) return { errs: [no] }; }
  return opera(s, dev, { accion, porque: motivo.trim(), datos: { tx, acc: t.acc, ajuste: ajuste || null } }, q => { const e = f(q, t); if (e?.length) return { errs: e }; if (p) { const n = C.liveTx(q).find(z => z.id === tx), d = r2((n ? efecto(n, p.acc) : 0) - efecto(t, p.acc)); if (!d) return { errs: ['Esa corrección no cambia la cuenta del ajuste.'] }; C.updateTx(q, p.id, { ['corr:' + tx]: r2((p['corr:' + tx] || 0) + d) }); } return {}; });
}
export const corrige = (s, dev, tx, cambio, { confirmado = false, motivo = '', ajuste = null } = {}) => (!confirmado ? { errs: ['Falta tu confirmación.'] } : arregla(s, dev, tx, 'corrige', motivo, ajuste, (q, t) => { const c = Object.fromEntries(Object.entries(cambio).filter(([k]) => !['id', 'ts', 'hist', 'prov', 'auto', 'sab', 'conoce', 'noSust', 'trasConf'].includes(k) && !/^(sust|corr):/.test(k))), e = C.validateTx(q, { ...t, ...c }); if (e.length) return e; C.updateTx(q, tx, c); }));
export const quita = (s, dev, tx, { confirmado = false, motivo = '', ajuste = null } = {}) => (!confirmado ? { errs: ['Falta tu confirmación.'] } : arregla(s, dev, tx, 'quita', motivo, ajuste, q => { const e = C.alBorrar(q, tx); if (e.length) return e; C.deleteTx(q, tx); }));
// Todo lo que pasó con una cuenta, en orden
export const deCuenta = (s, acc) => historial(s).filter(e => e.datos?.acc === acc || e.cambios.some(c => c.l === 'tx' && s.tx.some(t => t.id === c.id && (t.acc === acc || t.to === acc))));
