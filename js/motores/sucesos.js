// Divisiones y dividendos que llegan del recolector (base/eventos.js), comparados con lo que tú registraste. Solo propone: confirmar una división (norte.aclara) o registrar un dividendo lo haces tú.
import * as C from '../core.js';
import * as P from './precios.js';
import * as D from './divisiones.js';
import { diaMx } from './registro.js';
import { dueno } from './origenes.js';
const { addDays, diffDays, CASH_USD } = C, sum = (l, f) => l.reduce((t, x) => t + f(x), 0), mios = (avisos, claves) => { const q = dueno(claves); return avisos.flatMap(x => { const ticker = q(x.id); return ticker === null ? [] : [{ ...x, ticker }]; }); };
// 2 → 4 se escribe «2 a 1»
export const razonDe = x => { const k = mcd(x.a, x.de); return `${+(x.a / k).toFixed(4)} a ${+(x.de / k).toFixed(4)}`; };
function mcd(a, b) { if (!Number.isInteger(a) || !Number.isInteger(b)) return 1; while (b) [a, b] = [b, a % b]; return a; }
const fuenteDe = x => `${x.fuentes.join(', ')}${x.fc === 'oficial' ? ' (oficial)' : ''}, recibido el ${diaMx(x.rec)}`;

// Qué hacer con cada división avisada
//   nueva       falta que la confirmes      futura     todavía no llega el día        conflicto  las fuentes no coinciden: no se propone
//   confirmada  ya la registraste igual     distinta   registraste otra cosa de ese día o de días cercanos       retirada   la confirmaste y la fuente se retractó
//   otraCosa    ya dijiste que ese salto fue un movimiento real
// Con estado nueva, propuesta son los datos para norte.aclara. Le falta titulos: eso solo lo sabes tú. precio: si el cambio del precio la respalda ('si', 'no', 'sinDato')
export function divisiones(s, avisos, { claves = {}, h = P.historial(s), asOf = C.todayStr() } = {}) {
  const suyos = tk => C.liveTx(s).some(t => t.ticker === tk) || P.seguidas(s, asOf).has(tk), ev = P.eventos(s); return mios(avisos, claves).filter(x => x.e === 'division').map(x => {
    const { ticker } = x, razon = razonDe(x), f = x.a / x.de, mias = ev[ticker] || [], igual = mias.find(e => e.d === x.d), cerca = mias.find(e => e.tipo === 'division' && Math.abs(diffDays(e.d, x.d)) <= 7), o = { ticker, fecha: x.d, razon, fuentes: x.fuentes, tuya: suyos(ticker) }, ok = e => e?.tipo === 'division' && Math.abs(P.factor(e.razon) / f - 1) < 1e-6;
    if (x.anulado) return ok(igual) ? { ...o, estado: 'retirada' } : null; if (ok(igual)) return { ...o, estado: 'confirmada', titulos: igual.titulos || null }; if (x.conflicto) return { ...o, estado: 'conflicto' }; if (x.d > asOf) return { ...o, estado: 'futura' }; if (igual?.tipo === 'mercado') return { ...o, estado: 'otraCosa' }; if (igual || cerca) return { ...o, estado: 'distinta', registrada: { fecha: (igual || cerca).d, razon: (igual || cerca).razon } };
    const l = (h.precios[ticker] || []).filter(r => !['operacion', 'alta'].includes(r.s)), b = l.find(r => r.d >= x.d), a = b && l.findLast(r => r.d < x.d && r.c === b.c), sirve = a && diffDays(a.d, b.d) <= 35, precio = !sirve ? 'sinDato' : P.cuadra(a.p / b.p, f) ? 'si' : 'no'; return { ...o, estado: 'nueva', precio, propuesta: { ticker, fecha: x.d, tipo: 'division', razon, fuente: fuenteDe(x) } };
  }).filter(Boolean);
}

// Lo que debió pagarte cada dividendo avisado, contra lo que registraste. Un renglón por cuenta
//   registrado   cuadra antes de impuestos     neto       registraste menos: retencion es lo que falta, en %. No se sabe si fue impuesto; se dice
//   falta        no hay registro               pendiente  todavía no llega el día de pago (o no se sabe cuál es)
//   noCuadra     hay registro y no se explica  sinDato    no se puede calcular: por dice el motivo        revisar  devolución de capital: no es ingreso y baja tu costo; esta versión no lo calcula
// Títulos: los que tenías al cerrar el día anterior a la fecha ex. En dólares se compara en dólares. Si te pagaron en pesos (SIC), con el dólar de esos días: aproximado
export const MARGEN = .015, MARGEN_FX = .04, MAXIMA = .35, ESPERA = 20, SIN_PAGO = 45;
export function dividendos(s, avisos, { claves = {}, h = P.historial(s), asOf = C.todayStr() } = {}) {
  const tx = C.liveTx(s).filter(t => t.kind === 'dividendo' && t.ticker && t.date <= asOf), usados = new Set(), out = [], ya = D.confirmadas(s, asOf).filter(e => e.titulos === 'ya'), l = mios(avisos, claves).filter(x => x.e === 'dividendo' && !x.anulado && x.d <= asOf);
  // Con una división avisada sin confirmar, o un salto sin aclarar desde que compraste, tus títulos pueden ser otros
  const avisadas = divisiones(s, avisos, { claves, h, asOf }).filter(e => ['nueva', 'conflicto', 'distinta'].includes(e.estado)), dudas = (tk, z, eva) => { if (z.pendientes.some(e => e.ticker === tk) || avisadas.some(e => e.ticker === tk && e.fecha <= eva)) return true; const d = C.liveTx(s).filter(t => t.ticker === tk).map(t => t.date).sort()[0]; return !!P.sinAclarar(P.casos(z.h, tk, { desde: d, hasta: eva })); };
  // División y fecha ex el mismo día: unas fuentes dan el monto por título viejo y otras por nuevo
  const mismoDia = (tk, d) => (P.eventos(s)[tk] || []).some(e => e.tipo === 'division' && e.d === d) || avisadas.some(e => e.ticker === tk && e.fecha === d);
  // Dos avisos del mismo día (ordinario y especial) suelen pagarse juntos: se comparan sumados
  const g = new Map(); for (const x of l) { const k = [x.ticker, x.d, x.c, x.pago].join('|'); g.has(k) ? g.get(k).push(x) : g.set(k, [x]); }
  for (const [, v] of g) {
    const x = v[0], { ticker } = x, eva = addDays(x.d, -1), z = D.vista(s, h, { asOf: eva }), H = Object.values(C.holdings(z.s, eva)).filter(p => p.ticker === ticker && p.qty > 1e-8 && ticker !== CASH_USD), f = ya.filter(e => e.ticker === ticker && e.d > eva).reduce((t, e) => t * e.factor, 1), monto = sum(v, y => y.monto) / f, dia = x.pago || x.d, limite = addDays(dia, x.pago ? ESPERA : SIN_PAGO);
    for (const p of H) {
      const o = { ticker, acc: p.acc, ex: x.d, pago: x.pago, titulos: p.qty, porTitulo: monto, cur: x.c, bruto: C.r2(p.qty * monto), fuentes: x.fuentes }, sale = (estado, y = {}) => out.push({ ...o, estado, ...y }); if (v.some(y => y.conflicto)) { sale('sinDato', { por: 'Las fuentes no coinciden.' }); continue; } if (v.some(y => y.cl === 'reembolso')) { sale('revisar'); continue; } if (mismoDia(ticker, x.d)) { sale('sinDato', { por: 'Ese mismo día hubo una división y las fuentes no siempre dicen en qué títulos viene el monto.' }); continue; }
      if (dudas(ticker, z, eva)) { sale('sinDato', { por: 'Hay una división por aclarar.' }); continue; } if (p.huecos?.some(q => q.tipo === 'titulos')) { sale('sinDato', { por: 'No se sabe cuántos títulos tenías.' }); continue; }
      const cand = tx.filter(t => t.ticker === ticker && !usados.has(t.id) && t.date >= x.d && t.date <= limite), suyos = cand.filter(t => t.acc === p.acc), q = (suyos.length ? suyos : H.length === 1 ? cand : []).sort((a, b) => Math.abs(diffDays(a.date, dia)) - Math.abs(diffDays(b.date, dia)));
      const mide = t => { const u = t.cur === 'USD', n = u ? t.usd : t.amt + (t.fee || 0); if (u === (x.c === 'USD')) return { r: n / o.bruto, m: MARGEN }; const fx = P.dolar(h, t.date, 7); return fx ? { r: u ? n * fx.p / o.bruto : n / (o.bruto * fx.p), m: MARGEN_FX, aprox: true } : null; };
      if (!q.length) { sale(!x.pago ? (diffDays(x.d, asOf) > SIN_PAGO ? 'falta' : 'pendiente') : x.pago > asOf ? 'pendiente' : 'falta', x.pago && x.pago <= asOf ? { propuesta: { kind: 'dividendo', acc: p.acc, ticker, date: x.pago, cur: x.c, bruto: o.bruto } } : {}); continue; }
      // Primero el que cuadra; si ninguno, el más cercano al día de pago
      const c = q.map(t => ({ t, y: mide(t) })), bien = c.find(({ y }) => y && Math.abs(y.r - 1) <= y.m) || c.find(({ y }) => y && y.r < 1 && y.r >= 1 - MAXIMA - y.m) || c[0]; usados.add(bien.t.id); const y = bien.y, e = { registro: bien.t.id, ...(y?.aprox ? { aproximado: true } : {}) };
      if (!y) sale('sinDato', { ...e, por: 'Falta el tipo de cambio de ese día.' }); else if (Math.abs(y.r - 1) <= y.m) sale('registrado', e); else if (y.r < 1 && y.r >= 1 - MAXIMA - y.m) sale('neto', { ...e, retencion: C.r2((1 - y.r) * 100) }); else sale('noCuadra', { ...e, veces: C.r2(y.r) });
    }
  } return out.sort((a, b) => (a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.ticker < b.ticker ? -1 : 1));
}
