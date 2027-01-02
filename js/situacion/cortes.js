// Cortes: "este día, a esta hora, esta cuenta tenía esto". Cada cuenta tiene el suyo y no tienen que coincidir.
//
// El problema que resuelve: si confirmas tu saldo el día 10 y después registras algo del día 5, ese movimiento YA estaba dentro del saldo.
// Sumarlo otra vez descuadra la cuenta. Aquí el saldo inicial se ajusta para que en el corte siga habiendo exactamente lo que confirmaste.
// Lo mismo con un ajuste provisional: su monto siempre es "lo que faltaba" menos lo que ya se explicó.
//
// Todo se recalcula a partir de los movimientos (alinea), así que da igual el orden, el dispositivo o si borras algo con la app de siempre.
// Datos que usa: cuenta.corte = { fecha, hora, base, cap, fuente, at }; en un movimiento: enCorte { cuenta: sí/no }, prov (lo que faltaba), sust:<cuenta> (qué ajuste de esa cuenta explica; una transferencia puede explicar uno en cada lado), corr:<mov> (lo que una corrección ya explicó), auto (lo último que puso Norte).
import * as C from '../core.js';
const { r2 } = C, sum = (l, f) => r2(l.reduce((a, x) => a + f(x), 0));
export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const efecto = (t, acc) => r2(C.txEffects(t).filter(e => e[0] === acc).reduce((a, e) => a + e[1], 0));
export const cuenta = (s, id) => s.accounts.find(a => a.id === id) || null;
export const idInicial = acc => 'ini-' + acc, idRend = acc => 'inr-' + acc;
const propio = t => t.kind === 'ajuste' && ['inicial', 'inicial_rend'].includes(t.sub);

// ¿Ese movimiento ya estaba dentro de lo que confirmaste? true | false | null = mismo día y no se sabe la hora
export function dentro(t, acc, c) {
  if (!c) return false; if (t.enCorte?.[acc] != null) return !!t.enCorte[acc];
  if (t.date !== c.fecha) return t.date < c.fecha;
  return HORA.test(t.hora || '') && HORA.test(c.hora || '') && t.hora !== c.hora ? t.hora < c.hora : null;
}
// Lo que Norte espera en una cuenta a cierta hora. "dudas": movimientos de ese día sin hora, que se cuentan pero podrían ser posteriores
export function saldoAl(s, acc, fecha, hora = null) {
  const hoy = C.liveTx(s).filter(t => t.date === fecha && !propio(t)).map(t => ({ t, v: efecto(t, acc) })).filter(x => x.v), h = HORA.test(hora || '');
  const luego = h ? hoy.filter(x => HORA.test(x.t.hora || '') && x.t.hora > hora) : [], dudas = h ? hoy.filter(x => !HORA.test(x.t.hora || '') || x.t.hora === hora) : hoy;
  return { saldo: r2((C.balances(s, fecha)[acc] || 0) - sum(luego, x => x.v)), despues: sum(luego, x => x.v), luego: luego.map(x => x.t.id), dudas: dudas.map(x => ({ tx: x.t.id, v: x.v })) };
}

// Deja un movimiento propio de Norte en el monto que le toca. Si tú lo cambiaste o lo borraste a mano, se respeta y se avisa
function pon(s, id, nuevo, amt, out, porque) {
  const t = s.tx.find(x => x.id === id); amt = r2(amt);
  if (!t) { if (amt) { C.addTx(s, { ...nuevo, id, amt, auto: amt }); out.cambios.push({ tx: id, de: 0, a: amt, porque }); } return; }
  const de = t.del ? 0 : t.amt; if (t.del ? t.auto !== 0 : t.amt !== t.auto) { if (r2(de - amt)) out.respetados.push({ tx: id, acc: t.acc, tiene: de, tocaria: amt }); return; }
  if (r2(de - amt) === 0 && (t.del || t.date === nuevo.date)) return;
  if (!amt) { C.updateTx(s, id, { auto: 0 }); C.deleteTx(s, id); } else { C.updateTx(s, id, { amt, auto: amt, date: nuevo.date }); if (t.del) C.restoreTx(s, id); }
  out.cambios.push({ tx: id, de, a: amt, porque });
}
export const claveSust = acc => 'sust:' + acc;
export const corregido = p => sum(Object.entries(p).filter(([k]) => k.startsWith('corr:')), ([, v]) => v || 0);
const antes = (a, b) => (a.date + 'T' + (a.hora || '') + a.id < b.date + 'T' + (b.hora || '') + b.id);
// Dos dispositivos ajustaron la misma cuenta sin verse: el posterior ya incluía lo que tapa el anterior. Solo le toca lo que el otro no tapó,
// y así la cuenta queda en lo último que confirmaste. Si el ajuste ya conocía parte de lo que explica al otro, esa parte no se descuenta
export const faltaba = (s, p) => (!p.conoce ? p.prov : r2(p.prov - sum(s.tx.filter(x => x.prov != null && x.id !== p.id && x.acc === p.acc && (x.del ? x.auto === 0 : x.amt === x.auto) && !p.conoce.includes(x.id) && antes(x, p)), x => x.prov - sum(partes(s, x).filter(y => p.conoce.includes(y.t.id)), y => y.v))));
// Recalcula saldos iniciales y ajustes provisionales. Llamarlo dos veces no cambia nada más. Hay que llamarlo después de sincronizar, restaurar o importar
export function alinea(s) {
  const out = { cambios: [], respetados: [] }, manda = new Map(s.tx.filter(t => t.prov != null && (t.del ? t.auto === 0 : t.amt === t.auto)).map(t => [t.id, t])); // los que tú no cambiaste ni borraste a mano
  for (const a of s.accounts) {
    const c = a.corte; if (!c || !isFinite(c.base)) continue;
    // Un ajuste provisional y los movimientos que lo explican suman siempre lo que faltaba: cuentan una vez, con la fecha del ajuste
    const ya = a.del ? [] : [...C.liveTx(s).filter(t => !propio(t) && !manda.has(t.id) && !manda.has(t[claveSust(a.id)])).map(t => ({ t, v: efecto(t, a.id) })), ...[...manda.values()].filter(p => p.acc === a.id).map(p => ({ t: p, v: r2(faltaba(s, p) - corregido(p)) }))].filter(x => x.v && dentro(x.t, a.id, c) === true);
    const gana = x => x.t.kind === 'rendimiento' || x.t.kind === 'ajuste' && ['isr', 'comision_cta'].includes(x.t.sub), sabe = c.cap != null, porque = ya.length ? `Ya incluía ${ya.length} ${ya.length === 1 ? 'movimiento anterior' : 'movimientos anteriores'} al corte` : 'Saldo que confirmaste';
    pon(s, idInicial(a.id), { kind: 'ajuste', sub: 'inicial', acc: a.id, date: c.fecha, desc: sabe ? 'Saldo inicial (capital)' : 'Saldo inicial' }, a.del ? 0 : (sabe ? c.cap : c.base) - sum(ya.filter(x => !sabe || !gana(x)), x => x.v), out, porque);
    pon(s, idRend(a.id), { kind: 'ajuste', sub: 'inicial_rend', acc: a.id, date: c.fecha, desc: 'Rendimientos acumulados antes de usar la app' }, a.del || !sabe ? 0 : c.base - c.cap - sum(ya.filter(gana), x => x.v), out, porque);
  }
  for (const p of s.tx.filter(t => t.prov != null)) { const l = partes(s, p), k = Object.keys(p).filter(k => k.startsWith('corr:') && p[k]); pon(s, p.id, p, faltaba(s, p) - sum(l, x => x.v) - corregido(p), out, l.length + k.length ? `Ya se explicaron ${l.length + k.length}` : 'Falta por explicar'); }
  return out;
}
// Los movimientos reales que ya explican un ajuste provisional
export const partes = (s, p) => C.liveTx(s).filter(t => t[claveSust(p.acc)] === p.id).map(t => ({ t, v: efecto(t, p.acc) }));
// ¿Ese movimiento puede explicar ese ajuste? Devuelve por qué no, o null
export function sirveDe(s, p, t) {
  const v = efecto(t, p.acc), c = cuenta(s, p.acc)?.corte; if (!v) return 'Ese movimiento no mueve esta cuenta.'; if (t.date > p.date || t.date === p.date && HORA.test(t.hora || '') && HORA.test(p.hora || '') && t.hora > p.hora) return `Es posterior al ${p.date}: no puede explicar lo que ya faltaba ese día.`;
  if (c && dentro(t, p.acc, c) === true) return `Es anterior a tu saldo inicial del ${c.fecha}: ya estaba contado.`; return null;
}
// Operaciones que la app de siempre dejó registrar dentro de un corte y que Norte no puede compensar solo: títulos y dólares
export function dobles(s) {
  const out = []; for (const a of s.accounts) if (a.corte && !a.del) for (const t of C.liveTx(s)) {
    const d = C.usdDelta(t), toca = (d?.acc === a.id) || (['compra', 'venta'].includes(t.kind) && t.acc === a.id); if (toca && t.kind !== 'posicion' && dentro(t, a.id, a.corte) === true && !t.enCorte) out.push({ tx: t.id, acc: a.id, porque: `Es del ${t.date} y tu corte de ${a.name} es del ${a.corte.fecha}: esos títulos o dólares ya estaban contados.` });
  }
  return out;
}
