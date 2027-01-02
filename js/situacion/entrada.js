// Una sola puerta para registrar: formulario, frase, captura de pantalla, comprobante o estado de cuenta.
// Quien lee (hoy una regla, mañana OCR o IA) solo entrega CAMPOS. Aquí se validan, se pregunta lo que falta y se confirma; nadie más escribe.
//   e = { origen, ref, campos, dudosos: ['monto'], texto, estadoPago, horaDe }   los dos últimos son opcionales
//   horaDe: 'registro' = la hora es de cuando lo anotaste, no de la compra: no sirve para ordenar contra un saldo del mismo día
//   normaliza(s, e, respuestas)   solo lee: qué se registraría, qué falta, qué hay que preguntar y cómo cambian tus saldos
//   confirma(s, dev, e, {...})    todo o nada, con diario y deshacer. La misma entrada dos veces, o en dos dispositivos, queda una vez
//   guarda(s, dev, e)             la deja por revisar: no toca ningún saldo
// Los movimientos son los de siempre (core.js) y los estados de cuenta los concilia conciliacion.js: aquí no hay otra contabilidad.
import { copiaDe } from '../diario.js';
import * as C from '../core.js';
import * as G from '../registro.js';
import * as PR from '../parser.js';
import * as CO from '../conciliacion.js';
import { parecen } from '../parecidos.js';
import { hash, hash2 } from '../dobles.js';
import { opera, historial, deshecho } from './cambios.js';
import { HORA, efecto, cuenta, dentro, saldoAl, claveSust, sirveDe, confirmada, orden } from './cortes.js';
import { ajustes, explicaDeMas } from './conciliar.js';
const { r2, todayStr, addDays, diffDays } = C, r8 = n => +n.toFixed(8), cents = v => Math.round(v * 100), DIA = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && C.ymd(C.parseD(d)) === d, $ = (n, c = 'MXN') => (c === 'USD' ? 'US$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
export const ORIGENES = { formulario: 'Lo escribiste', texto: 'Una frase tuya', captura: 'Captura de pantalla', comprobante: 'Comprobante', estado_cuenta: 'Estado de cuenta', applepay: 'Apple Pay', atajo: 'Tu atajo', voz: 'Lo dictaste', aviso: 'Aviso del banco', correo: 'Correo del banco', sms: 'SMS del banco' };
// Las que llegan por captura.js usan sus mismos nombres. Ahí "captura" es cualquiera de ellas; aquí, una captura de pantalla
const DE_FUERA = ['applepay', 'atajo', 'voz', 'aviso', 'correo', 'sms'];
export const ESTADO_PAGO = ['autorizada', 'rechazada', 'cancelada', 'devuelta', 'desconocido'], HORA_DE = ['compra', 'registro'];
export const TIPOS = ['gasto', 'ingreso', 'reembolso', 'rendimiento', 'transferencia', 'compra', 'venta', 'dividendo', 'cambio', 'comision'], DE_BOLSA = ['compra', 'venta', 'dividendo', 'cambio', 'comision'];
// Todo lo que puede traer una entrada. Un campo desconocido se rechaza en vez de ignorarse
export const CAMPOS = ['tipo', 'monto', 'moneda', 'tc', 'fecha', 'hora', 'cuenta', 'destino', 'categoria', 'desc', 'comercio', 'msi', 'ticker', 'titulos', 'precio', 'comision', 'dolares', 'direccion', 'pago', 'desde', 'enviado', 'llegaron', 'fechaPago', 'estado', 'payFrom'];
const NUM = ['monto', 'tc', 'titulos', 'precio', 'comision', 'dolares', 'enviado', 'llegaron'], CLAVE = ['tipo', 'monto', 'moneda', 'tc', 'fecha', 'cuenta', 'destino', 'ticker', 'titulos', 'precio', 'comision', 'dolares', 'direccion', 'pago', 'desde', 'enviado', 'llegaron'];
const LLAMA = { tipo: 'qué fue', monto: 'el monto', moneda: 'la moneda', tc: 'el tipo de cambio', fecha: 'la fecha', cuenta: 'la cuenta', destino: 'la cuenta destino', categoria: 'la categoría', ticker: 'qué inversión es', titulos: 'cuántos títulos', dolares: 'cuántos dólares', direccion: 'si compraste o vendiste dólares', desde: 'de qué cuenta salió el dinero', enviado: 'cuántos pesos salieron', llegaron: 'cuántos dólares llegaron', precio: 'el precio', comision: 'la comisión', pago: 'cómo lo pagaste', hora: 'la hora' };
export const limpia = t => String(t || '').replace(/[^\s@]+@[^\s@]+/g, '[correo]').replace(/\d(?:[ -]?\d){7,}/g, '[número]').slice(0, 160); // sin tarjetas, CLABE ni correos
export const idEntrada = e => { const k = `${e.origen}|${e.ref}`; return hash(k) + hash2(k); };
const txId = (e, n) => `ent-${idEntrada(e)}-${n}`, esperaId = e => `esp-${idEntrada(e)}`;
const sub = (a, b) => (b.type === 'credito' ? 'pago_tarjeta' : b.block === 'ahorro' && a.block !== 'ahorro' ? 'ahorro' : b.block === 'patrimonio' && a.block !== 'patrimonio' ? 'inversion' : a.block === 'patrimonio' && b.block !== 'patrimonio' ? 'retiro_capital' : 'general');

// ---------- Validar y preparar ----------
export function normaliza(s, e, respuestas = {}) {
  const out = { errs: [], estado: 'error', txs: [], borrar: [], resolver: [], faltan: [], preguntas: [], supuestos: [...(e?.supuestos || [])], avisos: [], efecto: [] }, fin = (...m) => { out.errs.push(...m); return out; };
  if (!e || !(e.origen in ORIGENES)) return fin('No se sabe de dónde viene este registro.'); if (!e.ref || typeof e.ref !== 'string') return fin('Falta la referencia de este registro.');
  if (e.estadoPago != null && !ESTADO_PAGO.includes(e.estadoPago) || e.horaDe != null && !HORA_DE.includes(e.horaDe)) return fin('No se reconoce el estado del pago o de dónde sale la hora.');
  const c = { ...e.campos, ...respuestas.campos }, raro = Object.keys(c).filter(k => !CAMPOS.includes(k)); if (raro.length) return fin(`No se reconoce: ${raro.join(', ')}.`);
  const ya = previa(s, e); if (ya) return { ...out, ...ya };
  if (e.origen === 'estado_cuenta') return estadoCuenta(s, e, c, respuestas, out);
  for (const k of NUM) if (c[k] != null && c[k] !== '') { if (typeof c[k] === 'boolean' || !isFinite(+c[k]) || +c[k] < 0) out.errs.push(`Revisa ${LLAMA[k]}.`); else c[k] = +c[k]; } else c[k] = null;
  if (c.tipo === 'posicion') return fin('Una inversión que ya tenías no es una compra: se agrega en tu configuración inicial.'); if (c.tipo != null && !TIPOS.includes(c.tipo)) return fin('Ese tipo de registro no existe.');
  if (c.fecha != null && !DIA(c.fecha)) out.errs.push('Esa fecha no existe.'); else if (c.fecha > todayStr()) out.errs.push('Esa fecha todavía no llega.'); if (c.hora && !HORA.test(c.hora)) out.errs.push('La hora no es válida.'); if (c.fechaPago && (!DIA(c.fechaPago) || c.fechaPago > c.fecha)) out.errs.push('La fecha de la transferencia no es válida.'); if (c.moneda) c.moneda = String(c.moneda).toUpperCase(); if (c.ticker) c.ticker = String(c.ticker).trim().toUpperCase();
  for (const k of ['cuenta', 'destino', 'desde']) if (c[k] && (!cuenta(s, c[k]) || cuenta(s, c[k]).del || cuenta(s, c[k]).archived)) out.errs.push(`No existe ${LLAMA[k]}.`); if (out.errs.length) return out;
  const falta = k => { if (!out.faltan.some(f => f.campo === k)) out.faltan.push({ campo: k, texto: `Falta ${LLAMA[k]}.` }); }, pide = (...l) => l.filter(k => c[k] == null || c[k] === '').map(falta).length === 0, pregunta = (id, texto, opciones) => { const r = respuestas[id] ?? respuestas[id.split(':')[0]]; if (r != null && opciones.includes(r)) return r; out.preguntas.push({ id, texto, opciones }); return null; };
  // Lo que el lector no vio con claridad no se usa hasta que tú lo confirmes
  for (const k of e.dudosos || []) if (CLAVE.includes(k) && respuestas.campos?.[k] === undefined) out.preguntas.push({ id: 'campo:' + k, campo: k, texto: `No se leyó con claridad ${LLAMA[k]}. ¿Es ${c[k] ?? 'otro'}?`, opciones: [] });
  if (e.horaDe === 'registro' && c.hora && !respuestas.campos?.hora) { out.anotado = c.hora; out.supuestos.push(`Lo anotaste a las ${c.hora}: puede no ser la hora de la compra.`); c.hora = null; }
  // Apple Pay no dice si el cobro pasó: eso lo sabes tú
  if (e.origen === 'applepay') out.avisos.push('Apple Pay no informa si el pago pasó. Confírmalo solo si se cobró.'); else if (e.estadoPago === 'desconocido') out.avisos.push('No quedó claro si se cobró. Confírmalo solo si pasó.');
  if (['rechazada', 'cancelada'].includes(e.estadoPago)) { const r = pregunta('cobro', `El banco dice que ${e.estadoPago === 'rechazada' ? 'no pasó' : 'se canceló'}. ¿De todos modos te lo cobró?`, ['no', 'si']); if (r === 'no') { out.noPaso = true; out.estado = 'no_paso'; return out; } } if (e.estadoPago === 'devuelta' && c.tipo === 'gasto') { c.tipo = 'reembolso'; out.supuestos.push('Es una devolución: entra dinero.'); }
  const base = { date: c.fecha, ...(c.hora ? { hora: c.hora } : {}), ...(c.desc ? { desc: limpia(c.desc) } : {}), ...(c.comercio ? { merch: limpia(c.comercio) } : {}) }; if (!pide('tipo', 'fecha')) return cierra(out);
  DE_BOLSA.includes(c.tipo) ? bolsa(s, c, base, out, { falta, pide, pregunta }) : simple(s, c, base, out, { falta, pide, respuestas });
  if (out.errs.length || !out.txs.length) return cierra(out);
  cortes(s, c, out, pregunta); if (out.errs.length) return cierra(out);
  repetidos(s, e, out, pregunta); if (out.mismo) return cierra(out);
  for (const t of out.txs) explica(s, t, out, pregunta);
  // Se prueba en una copia, en orden, con las mismas reglas de siempre
  const q = copiaDe(s); for (const id of out.borrar) C.deleteTx(q, id); out.txs = out.txs.map((t, i) => ({ ...t, id: txId(e, i + 1), ent: { o: e.origen }, ...(DE_FUERA.includes(e.origen) ? { src: 'captura', origen: e.origen } : {}) })); for (const t of out.txs) if (t.paga === '#') t.paga = out.txs[0].id;
  for (const t of out.txs) { const err = C.validateTx(q, { ...t, id: undefined }); if (err.length) { if (!out.faltan.length && !out.preguntas.length) out.errs.push(...err); break; } C.addTx(q, { ...t }); }
  if (!out.errs.length) { const a = C.balances(s), b = C.balances(q), h = x => Object.fromEntries(Object.values(C.holdings(x)).map(p => [`${p.acc}|${p.ticker}`, p.qty])), ha = h(s), hb = h(q); for (const x of s.accounts) { const mxn = r2((b[x.id] || 0) - (a[x.id] || 0)), tit = Object.keys({ ...ha, ...hb }).filter(k => k.startsWith(x.id + '|')).map(k => [k.split('|')[1], r8((hb[k] || 0) - (ha[k] || 0))]).filter(y => y[1]); if (mxn || tit.length) out.efecto.push({ acc: x.id, nombre: x.name, mxn, ...Object.fromEntries(tit.filter(y => y[0] === C.CASH_USD).map(y => ['usd', r2(y[1])])), titulos: Object.fromEntries(tit.filter(y => y[0] !== C.CASH_USD)) }); } }
  return cierra(out);
}
const cierra = o => { o.errs = [...new Set(o.errs)]; o.estado = o.errs.length ? 'error' : o.faltan.length ? 'faltan' : o.preguntas.length ? 'preguntas' : 'listo'; return o; };
// ¿Esta misma entrada ya se resolvió?
function previa(s, e) {
  const id = idEntrada(e), l = s.tx.filter(t => t.id.startsWith(`ent-${id}-`)), h = historial({ wealth: { journal: (s.wealth?.journal || []).filter(x => x.datos?.entrada === id) } }).filter(x => ['entrada', 'entrada_misma', 'entrada_no'].includes(x.accion) && !deshecho(s, x.id)).at(-1);
  if (l.some(t => !t.del)) return { estado: 'ya', ids: l.filter(t => !t.del).map(t => t.id) }; if (h && h.datos.estado) return null; /* un archivo se vuelve a comparar: lo ya registrado aparece como igual */
  if (h?.accion === 'entrada_misma') return { estado: 'ya', ids: h.datos.tx ? [h.datos.tx] : [] }; if (h?.accion === 'entrada_no') return { estado: 'ya', ids: [], avisos: ['Dijiste que no se cobró.'] };
  const d = s.tx.find(t => t.id === e.ref); /* confirmada desde la bandeja de siempre */ if (d) return d.del ? { estado: 'quitada', ids: [], avisos: ['Ya lo habías registrado y lo borraste.'] } : { estado: 'ya', ids: [d.id] };
  if (l.length && h) return { estado: 'quitada', ids: [], avisos: ['Ya lo habías registrado y lo borraste. Recupéralo desde Movimientos si lo quieres de vuelta.'] }; return null;
}

function simple(s, c, base, out, { falta, pide, respuestas }) {
  if (c.tipo === 'gasto' && !c.moneda) c.moneda = 'MXN'; c.moneda ||= 'MXN'; const otra = c.moneda !== 'MXN'; let ok = pide('monto', 'cuenta'); if (otra) ok = pide('tc') && ok; if (c.tipo === 'transferencia') ok = pide('destino') && ok; if (['gasto', 'ingreso', 'reembolso'].includes(c.tipo)) ok = pide('categoria') && ok; if (c.monto === 0) { ok = false; falta('monto'); } if (!ok) return;
  const a = cuenta(s, c.cuenta), b = cuenta(s, c.destino); if (c.tipo === 'transferencia' && a.id === b.id) return void out.errs.push('Origen y destino son la misma cuenta.');
  if (c.tipo === 'transferencia' && C.delNegocio(a) !== C.delNegocio(b)) out.avisos.push('Este dinero pasa entre lo personal y el negocio.'); else if (c.tipo !== 'transferencia' && C.delNegocio(a)) out.avisos.push(`${a.name} es del negocio: no cuenta en tus finanzas personales.`);
  const r = G.arma(s, { kind: c.tipo === 'transferencia' ? 'transfer' : c.tipo, amt: c.monto, cur: c.moneda, rate: c.tc, date: c.fecha, hora: c.hora, desc: base.desc, acc: c.cuenta, to: c.destino, sub: b ? sub(a, b) : undefined, cat: c.categoria, extra: { ...(base.merch ? { merch: base.merch } : {}), ...(c.msi ? { msi: +c.msi } : {}) } }); if (r.errs.length) return void out.errs.push(...r.errs); out.txs.push(JSON.parse(JSON.stringify(r.tx)));
}

// ---------- Casa de bolsa ----------
function bolsa(s, c, base, out, { falta, pide, pregunta }) {
  if (!c.cuenta) { const l = s.accounts.filter(a => a.type === 'inversion' && !a.del && !a.archived); if (l.length === 1) { c.cuenta = l[0].id; out.supuestos.push(`En ${l[0].name}, tu única casa de bolsa.`); } } if (!pide('cuenta')) return;
  const a = cuenta(s, c.cuenta); if (a.type !== 'inversion') return void out.errs.push(`${a.name} no es una casa de bolsa.`); const p = { ...base, acc: a.id };
  if (c.tipo === 'cambio') { if (pide('direccion', 'monto', 'dolares')) { if (!['mxn2usd', 'usd2mxn'].includes(c.direccion)) return void out.errs.push('Elige la dirección del cambio.'); out.txs.push({ ...p, kind: 'cambio', dir: c.direccion, amt: r2(c.monto), usd: c.dolares }); } return; }
  // La moneda sale de la inversión que ya tienes; si es nueva, se pregunta: confundir pesos con dólares cambia todo
  if (!c.moneda && c.ticker) { const t = C.liveTx(s).find(t => t.ticker === c.ticker && ['compra', 'posicion'].includes(t.kind)); if (t) { c.moneda = t.cur === 'USD' ? 'USD' : 'MXN'; out.supuestos.push(`En ${c.moneda === 'USD' ? 'dólares' : 'pesos'}, como lo que ya tienes de ${c.ticker}.`); } }
  if (!pide('moneda')) return; if (!['MXN', 'USD'].includes(c.moneda)) return void out.errs.push('Solo pesos o dólares en la casa de bolsa.'); const usd = c.moneda === 'USD', com = c.comision || 0;
  if (c.tipo === 'comision') { if (pide('monto')) out.txs.push(usd ? { ...p, kind: 'comision', cur: 'USD', usd: r2(c.monto), amt: 0 } : { ...p, kind: 'ajuste', sub: 'comision_cta', amt: -r2(c.monto) }); return; }
  if (c.tipo === 'dividendo') { if (pide('ticker', 'monto')) { if (!Object.values(C.holdings(s, c.fecha)).some(h => h.ticker === c.ticker && h.acc === a.id)) out.avisos.push(`No tienes ${c.ticker} registrado en ${a.name}.`); if (!usd && com) return void out.errs.push('En pesos, escribe el dividendo ya sin impuestos.'); out.txs.push(usd ? { ...p, kind: 'dividendo', ticker: c.ticker, cur: 'USD', usd: r2(c.monto), feeUSD: com, amt: 0 } : { ...p, kind: 'dividendo', ticker: c.ticker, amt: r2(c.monto) }); } return; }
  // Compra o venta. monto = sin comisión
  let ok = pide('ticker', 'titulos'); if (c.titulos === 0) { ok = false; falta('titulos'); } if (!c.monto && !c.precio) { falta('monto'); ok = false; } if (!ok) return;
  if (!c.monto) c.monto = r2(c.titulos * c.precio); else if (c.precio) { const calc = r2(c.titulos * c.precio), tol = .01 + .005 * c.titulos, signo = c.tipo === 'compra' ? 1 : -1; if (Math.abs(calc - c.monto) > tol) { const con = com && Math.abs(calc + signo * com - c.monto) <= tol, r = pregunta('total', `${c.titulos} × ${c.precio} da ${$(calc, c.moneda)}, pero el total dice ${$(c.monto, c.moneda)}.`, con ? ['incluye_comision', 'precio', 'monto'] : ['precio', 'monto']); if (!r) return; if (r !== 'monto') c.monto = calc; } }
  const op = { ...p, kind: c.tipo, ticker: c.ticker, qty: c.titulos, ...(usd ? { cur: 'USD', usd: r2(c.monto), feeUSD: com, amt: 0 } : { amt: r2(c.monto), fee: com }) }; if (c.tipo === 'venta') return void out.txs.push(op);
  if (a.corte && dentro(op, a.id, a.corte) === true) return void out.errs.push(contado(a));
  // ¿Con qué dinero? Una compra solo usa el efectivo de la casa de bolsa. Si vino de otra cuenta, eso es una transferencia: aparte y una sola vez
  const total = r2(c.monto + com), mxn = saldoAl(s, a.id, c.fecha, c.hora).saldo, dls = r2(Object.values(C.holdings(s, c.fecha)).find(h => h.acc === a.id && h.ticker === C.CASH_USD)?.qty || 0), hay = usd ? dls : mxn, alcanza = hay + .004 >= total; let pago = c.pago;
  if (pago && !['saldo', 'pesos', 'cuenta'].includes(pago)) return void out.errs.push('No se reconoce cómo lo pagaste.'); if (!pago && c.desde) pago = 'cuenta';
  if (!pago) { if (alcanza) { pago = 'saldo'; out.supuestos.push(`Se paga con ${usd ? 'los dólares' : 'los pesos'} que ya tienes en ${a.name}.`); } else { pago = pregunta('pago', `En ${a.name} hay ${$(hay, c.moneda)} y la compra es de ${$(total, c.moneda)}. ¿De dónde salió el dinero?`, usd ? ['cuenta', 'pesos', 'saldo'] : ['cuenta', 'saldo']); if (!pago) return; } }
  if (pago === 'saldo') { if (!alcanza) return void out.errs.push(`En ${a.name} solo hay ${$(hay, c.moneda)} registrados. Falta un depósito o una conversión: no se compra con dinero que no aparece.`); return void out.txs.push(op); }
  if (pago === 'pesos') { if (!usd) return void out.errs.push('Esta compra ya es en pesos.'); if (!pide('enviado', 'llegaron')) return; if (c.enviado > mxn + .004) return void out.errs.push(`En ${a.name} solo hay ${$(mxn)} en pesos.`); out.txs.push({ ...p, kind: 'cambio', dir: 'mxn2usd', amt: r2(c.enviado), usd: c.llegaron, desc: 'Cambio para la compra' }, op); return; }
  if (!pide('desde')) return; const o = cuenta(s, c.desde); if (o.id === a.id || o.type === 'credito') return void out.errs.push('Elige la cuenta de la que salió el dinero.'); if (C.delNegocio(o) !== C.delNegocio(a)) out.avisos.push('El dinero pasa entre lo personal y el negocio.');
  // ¿Esa transferencia ya está registrada? Entonces se usa esa
  const usado = id => r2(C.liveTx(s).filter(t => t.paga === id).reduce((n, t) => n + (usd ? (t.usd || 0) + (t.feeUSD || 0) : t.amt + (t.fee || 0)), 0)), vale = t => (usd ? (t.usd > 0 && t.usdAt === 'to' ? t.usd : null) : t.usd > 0 ? 0 : t.amt), l = C.liveTx(s).filter(t => t.kind === 'transfer' && t.acc === o.id && t.to === a.id && t.date <= c.fecha && diffDays(t.date, c.fecha) <= 7 && (vale(t) == null || vale(t) - usado(t.id) > .004));
  if (l.length) { const r = pregunta('transferencia', `Ya hay ${l.length === 1 ? `una transferencia de ${$(l[0].amt)} de ${o.name} a ${a.name} del ${l[0].date}` : `${l.length} transferencias de ${o.name} a ${a.name} esos días`}. ¿Es la de esta compra?`, [...l.map(t => t.id), 'otra']); if (!r) return; if (r !== 'otra') { const t = l.find(t => t.id === r); op.paga = t.id; if (usd && !alcanza && vale(t) == null) { if (!pide('llegaron')) return; out.txs.push({ ...p, kind: 'cambio', dir: 'mxn2usd', amt: r2(c.enviado || t.amt), usd: c.llegaron, desc: 'Cambio para la compra' }); } return void out.txs.push(op); } }
  if (usd) { if (c.llegaron == null) { if (c.enviado && c.tc > 0) { c.llegaron = r2(c.enviado / c.tc); out.supuestos.push(`Llegaron ${$(c.llegaron, 'USD')}, a ${c.tc}.`); } else { c.llegaron = total; out.supuestos.push(`Llegaron justo ${$(total, 'USD')}.`); } } if (c.enviado == null && c.tc > 0) c.enviado = r2(c.llegaron * c.tc); if (!pide('enviado')) return; }
  else if (c.enviado == null) { c.enviado = total; out.supuestos.push(`Salieron justo ${$(total)} de ${o.name}.`); }
  const d = c.fechaPago || c.fecha, tr = { ...base, date: d, kind: 'transfer', sub: sub(o, a), acc: o.id, to: a.id, amt: r2(c.enviado), ...(usd ? { usd: c.llegaron, usdAt: 'to' } : {}), desc: `Para comprar ${c.ticker}` }; if (c.fechaPago && c.fechaPago !== c.fecha) delete tr.hora;
  // El mismo dinero, registrado antes como gasto
  const g = C.liveTx(s).find(t => t.kind === 'gasto' && t.acc === o.id && cents(t.amt) === cents(tr.amt) && Math.abs(diffDays(t.date, d)) <= 3); if (g) { const r = pregunta('gasto', `En ${o.name} hay un gasto igual del ${g.date}${g.desc ? ` (${g.desc})` : ''}. ¿Es esta transferencia?`, ['mismo', 'otro']); if (!r) return; if (r === 'mismo') out.borrar.push(g.id); }
  out.txs.push(tr, { ...op, paga: '#' });
}

// ---------- Cortes, repetidos y ajustes ----------
const min = h => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const contado = a => `Ya estaba contado en lo que confirmaste de ${a.name} el ${a.corte.fecha}. Registrarlo otra vez lo duplicaría.`;
// Mismo día que tu última confirmación y sin hora: se pregunta. Si no lo sabes, déjalo por revisar; no toca tu saldo
function confirmo(t, a, k, pregunta) {
  if (!k || t.date !== k.fecha || orden({ ...t, ts: undefined }, a.id, k) != null) return; const r = pregunta('saldo:' + a.id, `Confirmaste ${a.name} ese mismo día${k.hora ? ' a las ' + k.hora : ''}. ¿El saldo que viste ya incluía este movimiento?`, ['si', 'no']); if (r) t.trasConf = { ...t.trasConf, [a.id]: { at: k.at, v: r === 'si' ? 'antes' : 'despues' } };
}
function cortes(s, c, out, pregunta) {
  for (const t of out.txs) for (const id of [...new Set([t.acc, t.to].filter(Boolean))]) {
    const a = cuenta(s, id), k = confirmada(a), rep = a.reported;
    if (!k && rep?.at && rep.ok === false && t.date === rep.date && !(HORA.test(t.hora || '') && HORA.test(rep.visto?.hora || ''))) out.supuestos.push(`Se toma como parte de lo que faltaba en el saldo que confirmaste de ${a.name} ese día. Si pasó después, agrega la hora.`);
    if (!a.corte) { confirmo(t, a, k, pregunta); continue; } let d = dentro(t, id, a.corte); if (d == null) { const r = pregunta('corte:' + id, `Confirmaste ${a.name} ese mismo día${a.corte.hora ? ' a las ' + a.corte.hora : ''}. ¿Ese saldo ya incluía este movimiento?`, ['si', 'no']); if (!r) continue; d = r === 'si'; t.enCorte = { ...t.enCorte, [id]: d }; }
    if (!d) confirmo(t, a, k, pregunta); if (!d) continue; const dls = C.usdDelta(t)?.acc === id;
    if (t.kind === 'transfer' && dls) { delete t.usd; delete t.usdAt; out.avisos.push(`Esos dólares ya estaban en tu saldo inicial de ${a.name}: solo se registra de dónde salieron.`); } else if (dls || ['compra', 'venta'].includes(t.kind)) out.errs.push(contado(a));
  }
}
function repetidos(s, e, out, pregunta) {
  const t = out.txs.at(-1), cara = x => ({ id: x.id, kind: x.kind, amt: x.cur === 'USD' ? x.usd : x.amt, cur: x.cur || 'MXN', acc: x.acc, date: x.date, tx: x }), yo = { ...cara(t), id: '', tx: null }, usados = new Set([t.paga, ...out.borrar]), igual = x => (['compra', 'venta'].includes(t.kind) ? x.kind === t.kind && x.ticker === t.ticker && x.acc === t.acc && Math.abs(x.qty - t.qty) < 1e-6 && Math.abs(diffDays(x.date, t.date)) <= 3 : DE_BOLSA.includes(t.kind) ? x.kind === t.kind && x.acc === t.acc && (x.ticker || '') === (t.ticker || '') && cents(x.usd || x.amt) === cents(t.usd || t.amt) && Math.abs(diffDays(x.date, t.date)) <= 3 : (x.to || '') === (t.to || '') && (C.isDuplicate({ tx: [x] }, t) || !!parecen(yo, cara(x))));
  const l = C.liveTx(s).filter(x => !usados.has(x.id) && x.kind !== 'ajuste' && igual(x)), w = (s.review || []).filter(r => !r.del && r.id !== esperaId(e) && r.id !== e.ref && r.pre?.amt > 0 && r.pre.kind === t.kind && r.pre.acc === t.acc && cents(r.pre.amt) === cents(t.amt) && Math.abs(diffDays(r.date, t.date)) <= 3);
  // Con varios iguales se pregunta por cada uno, del más cercano en hora al más lejano, y se dice cuál es: «el mismo» no puede descartar otra compra legítima
  const hora = x => (HORA.test(x.hora || '') ? x.hora : null), lejos = x => Math.abs(diffDays(x.date, t.date)) * 1440 + (hora(x) && hora(t) ? Math.abs(min(hora(x)) - min(hora(t))) : 720), cerca = (l, f) => l.map(x => ({ x, h: f(x) })).sort((a, b) => lejos(a.h) - lejos(b.h) || (a.x.id < b.x.id ? -1 : 1)).slice(0, 4), cual = h => `del ${h.date}${hora(h) ? ` a las ${hora(h)}` : ''}`;
  for (const { x, h } of cerca(l, x => x)) { const r = pregunta('duplicado:' + x.id, `Ya hay uno igual ${cual(h)}${x.desc ? ` (${x.desc})` : ''}. ¿Es el mismo?`, ['mismo', 'otro']); if (r === 'mismo') { out.mismo = x.id; out.txs = []; out.borrar = []; out.preguntas = []; return; } if (!r) return; }
  for (const { x, h } of cerca(w, r => ({ date: r.date, hora: r.pre.hora || r.entrada?.campos?.hora || r.hora }))) { const r = pregunta('en_espera:' + x.id, `Tienes uno igual por revisar, ${cual(h)} (${x.text}). ¿Es el mismo?`, ['mismo', 'otro']); if (r === 'mismo') out.resolver.push(x.id); if (!r) return; }
}
// Si es de antes de un ajuste provisional, el ajuste no lo conocía: se pregunta, sea del monto que sea. Registrarlo aparte lo contaría dos veces
function explica(s, t, out, pregunta) {
  for (const a of ajustes(s, { todos: true }).filter(a => !a.quitado).sort((x, y) => x.fecha.localeCompare(y.fecha))) { const p = s.tx.find(x => x.id === a.id), v = efecto(t, a.acc), k = claveSust(a.acc); if (t[k] || !v || diffDays(t.date, p.date) > 60 || sirveDe(s, p, t)) continue; const r = pregunta('ajuste:' + a.id, `En ${cuenta(s, a.acc).name} ${a.resta ? `falta explicar ${$(a.resta)} al ${a.fecha}. ¿Es parte de eso?` : `hay un ajuste del ${a.fecha} que ya estaba explicado. ¿Esto también entraba en el saldo que confirmaste ese día?`}${explicaDeMas(a, v) ? ` Quedarían ${$(r2(a.resta - v))} por explicar.` : ''}`, ['si', 'no']); if (r === 'si') t[k] = a.id; else if (r === 'no') t.noSust = [...(t.noSust || []), a.id]; }
}

// ---------- Estado de cuenta ----------
function estadoCuenta(s, e, c, respuestas, out) {
  if (!c.cuenta) { out.faltan.push({ campo: 'cuenta', texto: 'Falta la cuenta.' }); return cierra(out); } if (!c.estado?.rows?.length) { out.errs.push('El estado de cuenta no trae movimientos.'); return cierra(out); }
  const p = CO.plan(s, c.cuenta, c.estado, { payFrom: c.payFrom || null }); if (p.errs.length) { out.errs.push(...p.errs); return cierra(out); } out.plan = p; out.sello = p.stamp; out.avisos.push(...p.notes.map(n => n.text).filter(Boolean)); const r = respuestas.opciones || {}; out.abiertas = p.ask.filter(a => !r[a.id]).length; if (!p.add.length && !p.ask.length && !p.extra.length) out.avisos.push('Todo lo del archivo ya estaba registrado.'); return cierra(out);
}

// ---------- Confirmar ----------
export function confirma(s, dev, e, { confirmado = false, respuestas = {}, ademas = null } = {}) {
  const n = normaliza(s, e, respuestas); if (n.errs.length || ['ya', 'quitada'].includes(n.estado)) return n; if (!confirmado) return { ...n, errs: ['Falta tu confirmación.'] };
  if (n.estado !== 'listo' && !n.noPaso) return { ...n, errs: [...n.faltan, ...n.preguntas].map(x => x.texto) }; const clave = { entrada: idEntrada(e), origen: e.origen, texto: limpia(e.texto), supuestos: n.supuestos }, de = ORIGENES[e.origen], suelta = q => { for (const id of [esperaId(e), e.ref, ...n.resolver]) { const r = (q.review || []).find(r => r.id === id && !r.del); if (r) { r.del = C.now(); r.upd = r.del; } } };
  if (n.noPaso) { const o = opera(s, dev, { accion: 'entrada_no', porque: `${de}: no se cobró`, datos: clave, siempre: true }, q => { suelta(q); return {}; }); return { ...n, ...o, estado: 'no_paso', ids: [] }; }
  if (n.plan) {
    if (!respuestas.sello) return { ...n, errs: ['Revisa primero la vista previa.'] }; let g;
    const o = opera(s, dev, { accion: 'entrada', porque: `${de}: ${cuenta(s, n.plan.acc).name}, del ${n.plan.from} al ${n.plan.to}`, datos: { ...clave, estado: true, acc: n.plan.acc }, siempre: true }, q => { g = CO.apply(q, { ...n.plan, stamp: respuestas.sello }, { choices: respuestas.opciones || {}, skip: respuestas.omite || [], confirmed: true }); if (!g.errs?.length) suelta(q); return { errs: g.errs || [] }; }); return { ...n, ...o, ids: o.errs.length ? [] : g.ids };
  }
  if (n.mismo) { const o = opera(s, dev, { accion: 'entrada_misma', porque: `${de}: era uno que ya tenías`, datos: { ...clave, tx: n.mismo }, siempre: true }, q => { suelta(q); return {}; }); return { ...n, ...o, estado: 'ya', ids: [n.mismo] }; }
  const o = opera(s, dev, { accion: 'entrada', porque: `${de}: ${n.txs.map(t => t.desc || t.ticker || t.cat || C.KIND_LABEL[t.kind]).join(' + ')}`, datos: { ...clave, txs: n.txs.map(t => t.id) } }, q => {
    for (const id of n.borrar) C.deleteTx(q, id);
    for (const t of n.txs) { const era = q.tx.find(x => x.id === t.id); if (era) { C.updateTx(q, t.id, { ...Object.fromEntries(Object.keys(era).filter(k => !['id', 'ts', 'hist', 'upd', 'del'].includes(k)).map(k => [k, undefined])), ...t }); C.restoreTx(q, t.id); } else C.addTx(q, { ...t }); if (t.kind === 'compra' && !q.assets[t.ticker]) q.assets[t.ticker] = { name: t.ticker, cls: 'accion', cur: t.cur || 'MXN' }; } suelta(q); ademas?.(q, n); return {};
  }); return { ...n, ...o, ids: o.errs.length ? [] : n.txs.map(t => t.id) };
}
// Dejarlo para después. Se guarda con todo lo leído, pero no es un movimiento
export function guarda(s, dev, e) {
  const n = normaliza(s, e); if (['ya', 'quitada'].includes(n.estado)) return { errs: [], estado: n.estado }; if (e.origen === 'estado_cuenta') return { errs: ['Un estado de cuenta se revisa completo.'] }; if (!e?.ref || !(e.origen in ORIGENES)) return { errs: n.errs }; const id = esperaId(e), c = e.campos || {}, t = n.estado !== 'error' && n.txs.length === 1 ? n.txs[0] : null, limpio = { ...e, texto: limpia(e.texto), campos: { ...c, ...(c.desc ? { desc: limpia(c.desc) } : {}), ...(c.comercio ? { comercio: limpia(c.comercio) } : {}) } };
  const o = opera(s, dev, { accion: 'espera', porque: `${ORIGENES[e.origen]}: queda por revisar`, datos: { entrada: idEntrada(e) } }, q => { q.review ||= []; const r = q.review.find(r => r.id === id), x = { id, text: limpia(e.texto || c.desc || ORIGENES[e.origen]), date: DIA(c.fecha) ? c.fecha : todayStr(), at: C.now(), entrada: limpio, pre: t ? { ...t } : { kind: c.tipo === 'transferencia' ? 'transfer' : TIPOS.includes(c.tipo) ? c.tipo : 'gasto', amt: +c.monto > 0 && (c.moneda || 'MXN') === 'MXN' ? r2(c.monto) : null, acc: c.cuenta || null }, why: [...n.faltan, ...n.preguntas].map(f => f.texto)[0] || 'Falta tu confirmación.' }; if (!r) q.review.push(x); else if (!r.del) Object.assign(r, x, { at: r.at, upd: C.now() }); return {}; }); return { ...o, estado: 'espera', pendiente: id };
}
export const enEspera = s => (s.review || []).filter(r => !r.del && r.entrada).map(r => ({ id: r.id, entrada: r.entrada, ...normaliza(s, r.entrada) }));

// ---------- De una frase a campos ----------
// Reglas, sin IA. Lo que no se dijo queda vacío o se marca como supuesto; no se inventa
const plano = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), N = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)', num = x => (x == null ? null : +x.replace(/,/g, ''));
// Por su nombre completo primero: "Banco Uno" son dos palabras comunes y la búsqueda de siempre las ignora
const dicho = (s, t) => s.accounts.filter(a => !a.archived && !a.del && ` ${t} `.replace(/[^a-z0-9ñ]+/g, ' ').includes(` ${plano(a.name).replace(/[^a-z0-9ñ]+/g, ' ').trim()} `)).sort((a, b) => b.name.length - a.name.length)[0] || PR.findAccount(s, t);
export function deTexto(s, texto, { ref, base } = {}) {
  const p = PR.parse(s, texto, base), t = plano(texto), usd = /\b(dolares|dolar|usd|dlls|dls)\b/.test(t), pesos = /\b(pesos|mxn)\b/.test(t), dicha = dicho(s, t), sup = [], c = { fecha: p.date, desc: p.desc };
  if (['compra', 'venta'].includes(p.kind)) {
    const casa = s.accounts.filter(a => a.type === 'inversion' && !a.archived), m = t.match(new RegExp(`\\b(?:compre|compro|vendi|vendo|compra de|venta de)\\s+(?:de\\s+)?${N}(?!\\s*(?:pesos|dolares|usd|mxn))`)), q = t.match(new RegExp(`${N}\\s*(?:acciones|titulos|acc)\\b`)), pr = t.match(new RegExp(`\\ba\\s+\\$?\\s*${N}|${N}\\s*(?:pesos|dolares|usd)?\\s*(?:cada un[oa]|c/u|por titulo)`)), to = t.match(new RegExp(`\\b(?:por|en|total(?: de)?)\\s+\\$?\\s*${N}`)), co = t.match(new RegExp(`comision(?:es)?\\s*(?:de|fue)?\\s*\\$?\\s*${N}`));
    Object.assign(c, { tipo: p.kind, ticker: p.ticker, titulos: num(q?.[1] ?? m?.[1]), precio: num(pr?.[1] ?? pr?.[2]), monto: num(to?.[1]), comision: num(co?.[1]), moneda: usd && !pesos ? 'USD' : pesos && !usd ? 'MXN' : null, cuenta: casa.find(a => dicha?.id === a.id)?.id || (casa.length === 1 ? casa[0].id : null) });
    if (/\bya (tenia|estaban?|habia)\b|\bmi saldo\b/.test(t)) c.pago = 'saldo'; const d = t.match(/\b(?:desde|transferi(?:do|endo)?(?: dinero)? de|con dinero de|pagad[oa] (?:de|desde))\s+(.+)$/), o = d && dicho(s, d[1]); if (d && o?.type !== 'inversion') { c.pago = 'cuenta'; c.desde = o?.id || null; } // si no se reconoce la cuenta, se pregunta
  } else {
    if (p.kind !== 'transfer' && dicha) p.acc = dicha.id;
    Object.assign(c, { tipo: p.kind === 'transfer' ? 'transferencia' : p.kind, monto: p.amt ?? null, cuenta: p.acc || null, destino: p.to || null, categoria: p.cat || null, ticker: p.ticker || null, moneda: usd && !pesos ? 'USD' : 'MXN' }); const nom = id => cuenta(s, id)?.name;
    if (p.kind !== 'transfer' && p.acc && dicha?.id !== p.acc) sup.push(`En ${nom(p.acc)}: no dijiste la cuenta.`); if (p.kind === 'transfer') sup.push(`De ${nom(p.acc) || '?'} a ${nom(p.to) || '?'}.`); if (p.confidence === 'baja') sup.push(`Categoría: ${p.cat}.`); if (p.amt != null && !/\d/.test(t)) sup.push(`El monto es el de siempre: ${$(p.amt)}.`);
  }
  return { origen: 'texto', ref: ref || null, texto, campos: c, supuestos: sup };
}
