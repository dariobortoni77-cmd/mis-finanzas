// Lo mismo registrado en dos dispositivos que no se habían sincronizado. dobles.js ya cubre gastos y pagos de tarjeta importados; esto, lo demás:
// formulario contra formulario, ingresos, transferencias (también el otro lado, visto como ingreso o gasto) y compras de inversiones.
// Al registrar, cada movimiento anota qué parecidos ya conocía (sab). Si después aparece uno que no conocía, se pregunta una vez.
// Dos compras iguales hechas a propósito en el mismo dispositivo se conocen entre sí: no se pregunta. Nunca quita nada por su cuenta.
import * as C from '../core.js';
import * as DO from '../dobles.js';
import { opera } from './cambios.js';
import { efecto, sirveDe } from './cortes.js';
const DIAS = 3, cents = v => Math.round((v || 0) * 100), BOLSA = ['compra', 'venta', 'dividendo', 'cambio', 'comision'], SUELTOS = ['gasto', 'ingreso', 'rendimiento', 'reembolso'], sirve = t => t.kind === 'transfer' || BOLSA.includes(t.kind) || SUELTOS.includes(t.kind), lugar = t => t.merch || t.desc || '';
const entra = t => ['ingreso', 'rendimiento'].includes(t.kind);
export function semejantes(t, x) {
  if (t.id === x.id || !sirve(t) || !sirve(x) || Math.abs(C.diffDays(t.date, x.date)) > DIAS) return false;
  if (BOLSA.includes(t.kind) || BOLSA.includes(x.kind)) return t.kind === x.kind && t.acc === x.acc && (t.ticker || '') === (x.ticker || '') && (['compra', 'venta'].includes(t.kind) ? Math.abs(t.qty - x.qty) < 1e-6 : (t.dir || '') === (x.dir || '') && cents(t.usd || t.amt) === cents(x.usd || x.amt));
  const tr = [t, x].filter(y => y.kind === 'transfer').length; if (!tr && t.kind !== x.kind && !(entra(t) && entra(x))) return false; if (cents(t.amt) !== cents(x.amt)) return false;
  return [...new Set([t.acc, t.to])].some(a => { const v = a && efecto(t, a); return v && v === efecto(x, a); });
}
export const conoce = (s, t) => (sirve(t) ? C.liveTx(s).filter(x => semejantes(t, x)).map(x => x.id) : []);
const cuentaDe = t => String(t.imp || '').split('|')[0];
// Uno contra uno, lo más parecido primero
export function repetidos(s) {
  const l = C.liveTx(s), vistos = new Set(DO.dobles(s).flatMap(p => [p.id, p.con])), ligas = new Map(), pares = []; for (const r of DO.ligas(s)) ligas.set(r.tx, [...(ligas.get(r.tx) || []), r.acc]);
  const por = new Map(); for (const t of l) if (sirve(t)) { const k = t.kind === 'compra' || t.kind === 'venta' ? t.ticker + t.qty : cents(BOLSA.includes(t.kind) ? t.usd || t.amt : t.amt); por.has(k) ? por.get(k).push(t) : por.set(k, [t]); }
  for (const g of por.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const a = g[i], b = g[j]; const bancos = a.src === 'import' && b.src === 'import' && a.kind === 'transfer' && b.kind === 'transfer' && a.acc === b.acc && a.to === b.to && cuentaDe(a) !== cuentaDe(b); // la misma vista por sus dos bancos: no hace falta la marca
    if (!a.sab && !b.sab && !bancos || a.sab?.includes(b.id) || b.sab?.includes(a.id) || !semejantes(a, b)) continue; // sin "sab" en ninguno, los dos son de una versión anterior
    if (a.src === 'import' && b.src === 'import' && cuentaDe(a) === cuentaDe(b) && (!a.lote || !b.lote || a.lote.some(q => b.lote.includes(q)))) continue; // dos renglones del mismo archivo
    if ([[a, b], [b, a]].some(([p, q]) => p.src === 'import' && ligas.get(q.id)?.includes(cuentaDe(p)))) continue; // ya es de otro renglón del banco
    const d = Math.abs(C.diffDays(a.date, b.date)), suelto = SUELTOS.includes(a.kind) && SUELTOS.includes(b.kind), igual = DO.parecido(lugar(a), lugar(b)); if (suelto && a.kind !== 'ingreso' && d && lugar(a) && lugar(b) && !igual) continue; // otro día y otro lugar
    pares.push({ a, b, d, igual });
  }
  const ya = new Set(vistos), out = []; for (const { a, b } of pares.sort((x, y) => !!y.a.paga - !!x.a.paga || y.igual - x.igual || x.d - y.d || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1))) {
    if (ya.has(a.id) || ya.has(b.id)) continue; const [queda, sobra] = [a, b].sort(mejor), con = [], t = s.tx.find(x => x.id === sobra.paga && !x.del); ya.add(a.id); ya.add(b.id);
    // Una compra financiada es una sola pregunta: su transferencia se va con ella
    if (t && sobra.paga !== queda.paga && !l.some(x => x.paga === t.id && x.id !== sobra.id)) { const o = l.find(x => x.id === queda.paga); if (o && semejantes(t, o)) { con.push([t.id, o.id]); ya.add(t.id); ya.add(o.id); } }
    out.push({ id: sobra.id, con: queda.id, junto: con, acc: sobra.acc, to: sobra.to || null, amt: sobra.amt, texto: `${nombre(sobra)} del ${sobra.date} y ${nombre(queda)} del ${queda.date} se registraron en dispositivos distintos. ¿Son el mismo?`, mxn: Object.fromEntries([...new Set([sobra.acc, sobra.to].filter(Boolean))].map(a => [a, efecto(sobra, a)])) });
  } return out;
}
const nombre = t => t.desc || t.cat || t.ticker || C.KIND_LABEL[t.kind];
// Se conserva lo que más explica: una transferencia antes que su otro lado, lo tuyo antes que lo importado, lo primero que registraste
const mejor = (a, b) => (b.kind === 'transfer') - (a.kind === 'transfer') || (a.src === 'import') - (b.src === 'import') || !!b.paga - !!a.paga || (a.ts || 0) - (b.ts || 0) || (a.id < b.id ? -1 : 1);
const busca = (s, p) => repetidos(s).find(x => x.id === p.id && x.con === p.con);
export function esElMismo(s, dev, p, { confirmado = false } = {}) {
  if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const x = busca(s, p); if (!x) return { errs: ['Esa pregunta ya no aplica.'] };
  return opera(s, dev, { accion: 'repetido', porque: 'Estaba registrado en dos dispositivos: queda uno', datos: { quita: x.id, queda: x.con, acc: x.acc } }, q => {
    for (const [id, con] of [[x.id, x.con], ...x.junto]) {
      const t = q.tx.find(y => y.id === id), c = q.tx.find(y => y.id === con), cambio = {}; DO.hereda(q, id, con); if (t.noSust) cambio.noSust = [...new Set([...(c.noSust || []), ...t.noSust])];
      // Si el que se va explicaba un ajuste, ahora lo explica el que se queda
      for (const k of Object.keys(t)) if (k.startsWith('sust:') && t[k] && !c[k]) { const a = q.tx.find(y => y.id === t[k]); if (a && !sirveDe(q, a, c)) cambio[k] = t[k]; } if (Object.keys(cambio).length) C.updateTx(q, con, cambio);
      for (const y of C.liveTx(q)) if (y.paga === id) C.updateTx(q, y.id, { paga: con });
      for (const r of DO.ligas(q)) if (r.tx === id) { r.tx = con; r.upd = C.now(); } C.deleteTx(q, id); if (t.src === 'import' && t.imp) DO.liga(q, t.imp, con, t.date); // el renglón del banco no vuelve a importarse
    } return {};
  });
}
export function sonDos(s, dev, p, { confirmado = false } = {}) { if (!confirmado) return { errs: ['Falta tu confirmación.'] }; const x = busca(s, p); if (!x) return { errs: ['Esa pregunta ya no aplica.'] }; return opera(s, dev, { accion: 'son_dos', porque: 'Son dos movimientos distintos', datos: { uno: x.id, otro: x.con, acc: x.acc } }, q => { for (const [a, b] of [[x.id, x.con], ...x.junto]) { const t = q.tx.find(y => y.id === a); C.updateTx(q, a, { sab: [...(t.sab || []), b] }); } return {}; }); }
