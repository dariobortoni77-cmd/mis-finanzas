// Resumen al abrir, lista de avisos y archivo de Calendario. No calcula finanzas ni crea recomendaciones: junta lo que ya dicen
// paso.js, insights.js, core.js y la bandeja, quita lo repetido y recuerda qué pediste dejar para después. No usa internet.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as PS from './paso.js';
import * as P from './pendientes.js';
import * as Cap from './captura.js';
import * as H from './choques.js';
import * as CI from './cierre.js';
import * as DO from './dobles.js';
import { pagosPorVenir } from './distribucion.js';
import { learned } from './preferencias.js';
import { recommendations, fmt } from './insights.js';
const { todayStr, addDays, diffDays, r2 } = C;
export const PRIO = { 3: 'Importante', 2: 'Por revisar', 1: 'Cuando puedas' }, DIAS = 7, LUEGO = { 1: 'Mañana', 7: 'En una semana', 30: 'En un mes' };
const K = id => 'aviso:' + id, plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// ---------- Pagos con fecha ----------
// La lista es la de distribucion.js (fijos, tarjetas, mensualidades y compromisos), sin lo vencido, que ya es un aviso.
// Un fijo cargado a la tarjeta no se paga ese día: sale con su estado de cuenta. Sin monto: ese estado de cuenta aún no cierra
export function pagos(s, asOf = todayStr(), dias = DIAS) {
  const fin = addDays(asOf, dias), cta = new Map(s.accounts.map(a => [a.id, a])), fijo = new Map(s.recurring.map(r => [r.id, r])), con = a => a?.type === 'credito', l = [], ya = new Set(), nombre = a => `Pago de ${a.name}`;
  for (const p of pagosPorVenir(s, asOf, fin, { directo: true }).list) {
    const [de, que] = p.id.split('|'), a = cta.get(de), fecha = p.fecha || p.date; if (p.vencido || fecha < asOf || fecha > fin || (con(a) && !(a.cutDay && a.payDay))) continue; const abierto = con(a) && ['sig', 'msi'].includes(que);
    if (con(a)) { if (abierto && ya.has(de + fecha)) continue; ya.add(de + fecha); } l.push({ id: `${p.id}|${fecha}`, nombre: con(a) ? nombre(a) : p.name, fecha, monto: abierto ? null : p.amt, enTarjeta: con(cta.get(fijo.get(de)?.acc)) });
  }
  for (const a of s.accounts) {
    if (!con(a) || a.archived || !a.payDay) continue; const pon = (fecha, monto) => { if (fecha <= fin && !ya.has(a.id + fecha)) { ya.add(a.id + fecha); l.push({ id: `${a.id}|${fecha}`, nombre: nombre(a), fecha, monto, enTarjeta: false }); } };
    if (!a.cutDay) { const d = r2(-(C.balances(s, asOf)[a.id] || 0)), dia = m => `${m}-${String(Math.min(a.payDay, C.daysInMonth(m))).padStart(2, '0')}`, m = C.monthOf(asOf); if (d > 0) pon(dia(m) < asOf ? dia(C.nextMonth(m)) : dia(m), d); continue; } // sin corte solo se conoce la siguiente fecha
    // Una tarjeta en uso tendrá más estados de cuenta; una guardada en el cajón no genera recordatorios
    if (C.liveTx(s).some(t => t.acc === a.id && t.kind === 'gasto' && t.date > addDays(asOf, -90) && t.date <= asOf)) for (let k = C.nextCut(a, asOf), f; (f = C.payDateFor(a, k)) <= fin; k = C.nextCut(a, k)) pon(f, null);
  }
  return l.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre));
}

// ---------- Avisos ----------
// { id, prio, titulo, cuerpo, monto, luego: se puede dejar para después, ir }. ir: { paso } | { rec } | 'bandeja' | 'choques' | 'dobles' | 'cierre' | 'atajo' | 'calendario'
function fuentes(s, asOf, p) {
  const l = [], add = x => l.push({ cuerpo: '', monto: null, luego: true, ...x });
  // Mejoras y datos menores ya tienen su pantalla: aquí solo lo que pide atención
  for (const x of p.todas) if (x.nivel <= 5 || x.nivel === 7 || x.nivel === 9) add({ id: 'paso:' + x.id, prio: x.nivel <= 3 ? 3 : x.nivel <= 5 ? 2 : 1, pago: x.tipo === 'obligacion', titulo: x.title, cuerpo: x.why, monto: x.monto, luego: PS.POSPONE.includes(x.tipo), ir: { paso: x } });
  const de = new Set(p.todas.filter(x => x.nivel <= 2).flatMap(x => [x.id, 'tarjeta:' + x.cuenta])), hayTarjeta = p.todas.some(x => x.nivel <= 2 && /^(tarjeta:|compromiso:Por pagar)/.test(x.id));
  for (const r of recommendations(s, asOf, 99)) {
    // Lo mismo dicho por "Tu próximo mejor paso" no se repite; tasas y precios sin fecha los pide el cierre de la semana
    if (['tasa', 'precios'].includes(r.id) || de.has(r.id) || (r.id === 'vencidos' && p.todas.some(x => x.id === 'vencidos')) || (r.id.startsWith('tarjeta:') && hayTarjeta && p.todas.some(x => x.nivel <= 2 && (x.cuenta === r.id.slice(8) || x.id === r.id))) || (r.id === 'cierre-mes' && p.todas.some(x => x.nivel <= 2 && /^(compromiso:|liquidez$)/.test(x.id)))) continue;
    const pago = /^(tarjeta:|vencidos$)/.test(r.id); add({ id: 'app:' + r.id, pago, prio: pago || r.kind === 'alerta' ? 3 : r.kind === 'aviso' ? 2 : 1, titulo: r.title, cuerpo: r.why, monto: r.monto ?? null, luego: !pago, ir: { rec: r } });
  }
  const b = P.pendientes(s); if (b.length) { const q = P.resumen(b); add({ id: 'bandeja', prio: 2, titulo: plural(b.length, 'movimiento por confirmar', 'movimientos por confirmar'), cuerpo: `${q.total ? `Suman ${fmt(q.total)}. ` : ''}No cambian tus saldos hasta que los confirmes.`, monto: b.length, ir: 'bandeja' }); }
  const db = DO.dobles(s); if (db.length) add({ id: 'dobles', prio: 3, titulo: db.length === 1 ? 'Quizá un movimiento está dos veces' : `Quizá ${db.length} movimientos están dos veces`, cuerpo: `Suman ${fmt(db.reduce((t, x) => t + x.amt, 0))}. Uno lo registraste tú y otro llegó del banco.`, monto: db.length, luego: false, ir: 'dobles' });
  const ch = H.lista(s).length; if (ch) add({ id: 'choques', prio: 2, titulo: 'Cambiaste lo mismo en dos dispositivos', cuerpo: `${plural(ch, 'dato', 'datos')} por revisar.`, monto: ch, ir: 'choques' });
  const f = CI.fotos(s).filter(x => x.date <= asOf).at(-1); if (f && diffDays(f.date, asOf) >= 7) add({ id: 'cierre', prio: 1, titulo: 'Toca el cierre de la semana', cuerpo: `El último fue hace ${diffDays(f.date, asOf)} días.`, ir: 'cierre' });
  if (Cap.listaVieja(s)) add({ id: 'atajo', prio: 1, titulo: 'Tu atajo usa una lista vieja', cuerpo: 'Cambiaste categorías o cuentas: vuelve a copiarlas.', ir: 'atajo' });
  const k = faltaCalendario(s, asOf); if (k) add({ id: 'calendario', prio: 1, titulo: k === 'vence' ? 'Tus recordatorios se acaban' : 'Tus fechas de pago cambiaron', cuerpo: 'Vuelve a agregarlas a tu Calendario.', ir: 'calendario' });
  return l;
}
// Vuelve antes de tiempo si se hizo más importante o creció a más de una vez y media
const callado = (x, m, asOf) => !!m && m.hasta > asOf && x.prio <= m.prio && !(x.monto > 0 && m.monto > 0 && x.monto > m.monto * 1.5);
export function avisos(s, { asOf = todayStr(), paso = PS.paso(s, { asOf }) } = {}) {
  const nivel = learned(s, { asOf }).noticeRate?.value, min = nivel === 'minimo' ? 3 : nivel === 'menos' ? 2 : 1, orden = (a, b) => b.prio - a.prio || !!b.pago - !!a.pago; // dentro de cada importancia se respeta el orden de su origen
  const todos = fuentes(s, asOf, paso), marca = x => (x.luego && !x.ir.paso ? R.cfg(s, K(x.id)) : null), pend = [], despues = [];
  for (const x of todos) { const m = marca(x); if (callado(x, m, asOf)) despues.push({ ...x, hasta: m.hasta }); else if (x.prio >= min) pend.push(x); }
  for (const x of paso.fuera) if (x.luego) despues.push({ id: 'paso:' + x.id, prio: 2, titulo: x.title, cuerpo: '', hasta: x.luego, ir: { paso: x } });
  return { pendientes: pend.sort(orden), despues: despues.sort((a, b) => a.hasta.localeCompare(b.hasta)), ocultos: todos.filter(x => x.prio < min && !despues.some(d => d.id === x.id)).length, frecuencia: nivel || 'normal' };
}
// Los pagos y deudas caras no se pueden callar. Devuelve cómo deshacer
export function pospon(s, x, dias, asOf = todayStr()) {
  if (!x.luego || !LUEGO[dias]) return null; if (x.ir?.paso) return PS.pospon(s, x.ir.paso.id, { asOf, dias });
  const k = K(x.id), was = R.cfg(s, k), at = R.cfgDate(s, k); R.setCfg(s, k, { hasta: addDays(asOf, dias), prio: x.prio, monto: x.monto ?? null }, asOf); return () => R.setCfg(s, k, was, at || asOf);
}
export function recupera(s, x, asOf = todayStr()) { if (x.id.startsWith('paso:')) return PS.retoma(s, x.id.slice(5), asOf); R.setCfg(s, K(x.id), null, asOf); }

// ---------- Resumen ----------
export function resumen(s, { asOf = todayStr(), paso = PS.paso(s, { asOf }) } = {}) {
  const a = avisos(s, { asOf, paso }), prox = pagos(s, asOf), ayer = addDays(asOf, -1), g = C.liveTx(s).filter(t => t.kind === 'gasto' && t.date === ayer && C.blockOf(s, t.acc) !== 'negocio'), de = prox.filter(p => !p.enTarjeta), bal = C.balances(s, asOf);
  // Sin estas fechas no se puede avisar a tiempo: se dice, no se calla
  const incompletas = s.accounts.filter(c => c.type === 'credito' && !c.archived && bal[c.id] < -.01 && !(c.cutDay && c.payDay)).map(c => c.name);
  return { asOf, ...a, paso, incompletas, proximos: prox, total: r2(de.reduce((t, p) => t + (p.monto || 0), 0)), sinMonto: de.filter(p => p.monto == null).length, ayer: { n: new Set(g.map(t => t.grp || t.id)).size, total: r2(g.reduce((t, x) => t + x.amt, 0)) } };
}

// ---------- Calendario (opcional) ----------
// Un evento por día de pago. El iPhone avisa solo, con Norte cerrada. Nunca lleva montos; los nombres, solo si los pides: tu calendario puede sincronizarse con otros
export const MESES = 180;
const fechas = (s, asOf) => { const m = new Map(); for (const p of pagos(s, asOf, MESES)) if (!p.enTarjeta) m.set(p.fecha, [...(m.get(p.fecha) || []), p.nombre]); return m; };
const esc = t => String(t).replace(/\\/g, '\\\\').replace(/[\r\n\u0000-\u001f]+/g, ' ').replace(/([,;])/g, '\\$1');
const dobla = l => { const e = new TextEncoder(), out = []; let c = '', n = 0; for (const ch of l) { const k = e.encode(ch).length; if (n + k > (out.length ? 74 : 75)) { out.push(c); c = ''; n = 0; } c += ch; n += k; } out.push(c); return out.join('\r\n '); };
export function calendario(s, { asOf = todayStr(), nombres = false, hora = '09:00', sello = new Date() } = {}) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { ics: null, n: 0, error: 'Elige una hora.' };
  const m = fechas(s, asOf), S = sello.toISOString().replace(/[-:]|\.\d+/g, ''), l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Norte//ES', 'CALSCALE:GREGORIAN'];
  for (const [f, ns] of m) { const t = esc(nombres ? `Pagar: ${ns.join(', ')}` : 'Norte: revisa tus pagos'), d = f.replaceAll('-', ''), al = q => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t, 'TRIGGER:' + q, 'END:VALARM'];
    l.push('BEGIN:VEVENT', `UID:pago-${d}@norte`, 'DTSTAMP:' + S, `DTSTART:${d}T${hora.replace(':', '')}00`, 'DURATION:PT15M', 'SUMMARY:' + t, 'TRANSP:TRANSPARENT', ...al('-P1D'), ...al('PT0S'), 'END:VEVENT'); }
  l.push('END:VCALENDAR'); return { ics: m.size ? l.map(dobla).join('\r\n') + '\r\n' : null, n: m.size, fechas: [...m.keys()] };
}
export function guardaCalendario(s, c, asOf = todayStr()) { R.setCfg(s, 'calendario', { fechas: c.fechas, hasta: addDays(asOf, MESES) }, asOf); }
export const quitaCalendario = s => R.setCfg(s, 'calendario', null);
// Solo avisa por fechas que faltan en tu calendario. Que sobre una ya pagada es un recordatorio de más, no uno perdido
export function faltaCalendario(s, asOf = todayStr()) {
  const c = R.cfg(s, 'calendario'); if (!Array.isArray(c?.fechas)) return null; const hay = new Set(c.fechas); if ([...fechas(s, asOf).keys()].some(f => f <= c.hasta && !hay.has(f))) return 'cambio'; return diffDays(asOf, c.hasta) <= 14 ? 'vence' : null;
}
