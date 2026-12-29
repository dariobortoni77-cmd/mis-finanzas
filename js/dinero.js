// Mi dinero: una sola lista de qué mejorar hoy, qué vigilar y qué conviene dejar igual.
// No repite cálculos: junta lo que ya encuentran cuentas.js, tarjetas.js, optimizador.js y riesgo.js, quita lo repetido y pone
// el beneficio en pesos después de impuestos y costos. Solo lee: no mueve saldos ni cambia límites.
import { liquidez, amarra } from './liquidez.js';
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as A from './cuentas.js';
import * as T from './tarjetas.js';
import * as G from './riesgo.js';
import { layers, spare } from './capas.js';
import { facts, gate } from './confianza.js';
const { r2, todayStr, diffDays, addDays } = C, pesos = T.pesos, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0));
const norm = t => C.normTxt(t || '').trim(), insured = o => ['ipab', 'prosofipo'].includes(o.guarantee);
export const SOON = 30, QUIET = 90; // días para "próximo a vencer" y para callar lo que elegiste no ver
export const AREAS = { ocioso: 'Dinero improductivo', vence: 'Por vencer', comision: 'Comisiones y costos', mejora: 'Mejor rendimiento', riesgo: 'Riesgo', dato: 'Falta un dato' };
// Qué tan firme es cada caso. Ningún rendimiento futuro es seguro: "confirmada" solo dice que no queda nada tuyo por confirmar
export const GRADES = { confirmada: 'Datos confirmados', estimada: 'Estimación', falta: 'Falta información', aviso: 'Aviso', igual: 'Mejor déjalo igual' };
const BLOCK = { ahorro: 'Tu ahorro', patrimonio: 'Tu capital', cotidiano: 'Lo que no usas de tu dinero diario' };
export const moveCost = s => pos(R.cfg(s, 'moveCost', 0) || 0);
export const minYear = s => r2((R.cfg(s, 'minGain', 0) || 0) * 12);

// Beneficio de un año: lo que ganarías de más, menos el ISR adicional, menos lo que cuesta moverlo una vez.
// tax null = no se sabe el impuesto: la cifra va antes de ISR y así se muestra.
function benefit(gross, net, cost) { const known = net != null, base = known ? net : gross, y = r2(base - cost); return { gross: r2(gross), tax: known ? r2(gross - net) : null, cost: r2(cost), yearly: y, monthly: r2(y / 12), afterTax: known }; }
const safety = (rows, m) => { const g = [...new Set(rows.map(r => r.o.guarantee))]; return g.includes(undefined) || g.includes(null) ? 'Una parte sigue donde no has indicado la protección.' : g.includes('ninguna') ? 'Una parte sigue sin seguro de depósito, como hoy.' : m.udi > 0 || !g.some(k => k !== 'gobierno') ? 'Lo que se mueve queda dentro del monto protegido.' : 'Falta el valor de la UDI para confirmar el monto protegido.'; };
const uniq = l => [...new Set(l.filter(Boolean))], pct = n => `${r2(n)}%`;
// De dónde sale cada dato y hasta cuándo se considera vigente
const srcOf = o => (/^proveedor:/.test(o.src || '') ? 'Fuente automática' : o.src === 'archivo' ? 'Archivo que importaste' : 'Lo registraste tú');
const dataOf = (o, asOf) => (o.assumed ? { what: o.name, value: 'sin tasa registrada', at: null, until: null, src: 'Se cuenta 0%', url: null, old: false } : { what: `Tasa de ${o.name}`, value: o.rate == null ? 'sin dato' : pct(o.rate), at: o.verified, until: o.verified ? addDays(o.verified, O.STALE_DAYS) : null, src: srcOf(o), url: o.url || null, old: O.isStale(o, asOf) });
function params(s, list, asOf) {
  const l = [], isr = R.cfg(s, 'isr'), udi = R.cfg(s, 'udi'), di = R.cfgDate(s, 'isr'), du = R.cfgDate(s, 'udi');
  if (list.some(o => o.tax === 'retencion')) l.push({ what: 'Retención de ISR', value: isr == null ? 'sin dato' : pct(isr), at: di, until: di ? di.slice(0, 4) + '-12-31' : null, src: 'Lo registraste tú', url: null, old: isr == null || !di || di.slice(0, 4) !== asOf.slice(0, 4) });
  if (list.some(insured)) l.push({ what: 'Valor de la UDI', value: udi == null ? 'sin dato' : '$' + udi, at: du, until: du ? addDays(du, 90) : null, src: 'Lo registraste tú', url: null, old: udi == null || !du || diffDays(du, asOf) > 90 });
  return l;
}
// Lo que hay que saber antes de mover dinero de `from` a `to`. Nada de lo que falta se da por hecho: se dice
function moving2(s, { from, to, asOf, costSet, fee, moves, cond = [] }) {
  const data = [...uniq([...from, ...to]).map(o => dataOf(o, asOf)), ...params(s, [...from, ...to], asOf)], isr = data.find(d => d.what === 'Retención de ISR'), needs = [], guess = [], risks = [], lose = [], reqs = [];
  for (const o of to) {
    if (!o.own) (o.reqOk === true ? reqs : needs).push(o.reqOk === true ? `Confirmaste que puedes abrir ${o.name} y que cumples sus condiciones.` : `Confirma con la institución que puedes abrir ${o.name} y qué te piden.`);
    if (o.req) reqs.push(`${o.name}: ${o.req}.`); if (o.own && o.req) guess.push(`Supone que cada mes cumples lo que pide ${o.name}.`);
    if (o.min) reqs.push(`${o.name}: monto mínimo ${pesos(o.min)}.`); if (o.limit) reqs.push(`${o.name}: su tasa aplica hasta ${pesos(o.limit)}.`);
    if (o.termDays > 0) lose.push(`Disponibilidad: lo que pongas en ${o.name} queda ${o.termDays} días a plazo.${o.penalty ? ` Por salir antes: ${o.penalty}.` : ' No has registrado qué cobran por salir antes.'}`);
    if (o.promoEnd) risks.push(`La tasa de ${o.name} termina el ${o.promoEnd}${o.rateAfter == null ? ' y no se sabe cuánto pagará después: desde ese día se cuenta 0%' : `; después paga ${pct(o.rateAfter)}`}.`);
    if (o.variable) { risks.push(`El rendimiento de ${o.name} varía y puede bajar.`); guess.push(`La tasa de ${o.name} es una referencia, no una promesa.`); }
    if (o.guarantee === 'prosofipo') risks.push(`${o.name} no es un banco: su seguro cubre menos.`);
    if (o.promoEnd && o.rateAfter == null) guess.push(`No se sabe cuánto pagará ${o.name} después del ${o.promoEnd}.`);
    if (insured(o) && A.assess(s, o.inst || o.name, asOf).level !== 'ok') guess.push(`${A.assess(s, o.inst || o.name, asOf).why} Puedes consultarla en la CNBV.`);
  }
  if (to.some(o => !o.promoEnd)) risks.push('La tasa puede cambiar en cualquier momento: el cálculo supone que se mantiene un año.');
  for (const f of from) { if (!f.assumed && f.rate > 0) lose.push(`Lo que hoy te paga ${f.name} por lo que muevas. Ya está descontado.`); if (f.req && f.reqOk !== true) guess.push(`No has confirmado si cumples lo que pide ${f.name} (${f.req}): de eso depende cuánto te paga hoy.`); if (f.req) lose.push(`Al bajar el saldo de ${f.name} podrías dejar de cumplir: ${f.req}.`); if (f.assumed) guess.push(`${f.name} se cuenta sin rendimiento porque no tiene tasa registrada.`); }
  risks.push(`Revisa si ${uniq(from.map(f => f.name)).join(' o ')} cobra comisión por bajar el saldo: la app no lo sabe.`);
  if (!costSet) guess.push('No has indicado cuánto te cobran por transferir: se cuenta $0.'); else if (fee > 0) lose.push(`${pesos(r2(fee * moves))} por moverlo, una sola vez. Ya está descontado.`);
  for (const d of data) if (d.what === 'Valor de la UDI' && d.old && d.value !== 'sin dato') guess.push('El valor de la UDI que registraste ya no está vigente: el monto protegido puede ser otro.');
  if (isr?.old && isr.value !== 'sin dato') guess.push('La retención de ISR que registraste es de otro año y cambia cada enero.');
  return { data, needs, guess, risks, lose, reqs };
}
const access = rows => { const t = rows.filter(r => r.o.termDays > 0); return t.length ? `${t.map(r => `${pesos(r.amount)} quedarían a ${r.o.termDays} días`).join(' y ')}. Lo demás sigue disponible.` : 'Todo sigue disponible cuando lo necesites.'; };

// Datos de los que depende mover dinero: cuánto hay ahí, cuánto te paga hoy y cuánto te pagaría. Lo usa también el motor.
// La tasa del origen solo se pide si es una cuenta que rinde: el efectivo de una casa de bolsa o de gastos ya se cuenta en 0% y se dice.
export const datosDe = (s, moves) => uniq((moves || []).flatMap(v => [`saldo:${v.from}`, s.accounts.find(a => a.id === v.from)?.type === 'ahorro' && `tasa:${v.from}`, `tasa:${v.to}`]));

export function myMoney(s, { asOf = todayStr(), seen = R.cfg(s, 'moneySeen', []) || [], quiet = QUIET } = {}) {
  const out = [], min = minYear(s), fee = moveCost(s), m = O.marketOf(s), lay = layers(s, asOf), bal = C.balances(s, asOf), rv0 = A.review(s, { asOf });
  const costSet = R.cfg(s, 'moveCost') != null, infl = O.marketOf(s).infl, add = x => out.push({ benefit: null, loses: false, steps: [], conds: [], change: null, due: null, why: '', adds: false, to: null, todo: [], needs: [], guess: [], risks: [], lose: [], reqs: [], data: [], keepIt: '', ...x });
  // Qué pasa si todo sigue igual, con el mismo año y la misma base de impuestos que el beneficio
  const same = (amt, y, net) => `${pesos(amt)} ${y > 0 ? `seguirían ganando unos ${pesos(y)} al año${net ? ' después de ISR' : ' antes de impuestos'}` : 'seguirían sin ganar nada'}.${infl > 0 && y < amt * infl / 100 ? ` Con ${pct(infl)} de inflación, en un año comprarían unos ${pesos(amt - (amt + y) / (1 + infl / 100))} menos que hoy.` : ''}`;
  const merged = new Set(), moving = new Set(), usedOpt = {}, usedIns = {}, usedAt = {}, place = o => norm(o.inst || o.name), insKey = o => place(o) + '|' + o.guarantee;
  // Lo que un consejo pondría en un lugar ocupa espacio para los demás. Lo que liberaría NO se cuenta: quizá no hagas ese cambio
  const reserve = (o, v) => { usedOpt[o.id] = r2((usedOpt[o.id] || 0) + v); usedIns[insKey(o)] = r2((usedIns[insKey(o)] || 0) + v); usedAt[place(o)] = r2((usedAt[place(o)] || 0) + v); };
  // Depósitos que cuentan contra un mismo seguro: también las cuentas sin institución escrita y las que no dicen su protección
  const depAt = o => sum(s.accounts.filter(a => !a.archived && ['ahorro', 'debito'].includes(a.type) && place(a) === place(o) && (!a.guarantee || a.guarantee === o.guarantee)), a => pos(bal[a.id] || 0));
  const act = G.activeLimits(s), L = act?.usable ? act.values : null, x0 = L ? G.exposures(s, asOf) : null, instNow = o => (x0 ? sum(Object.entries(x0.inst).filter(([n]) => norm(n) === place(o)), e => e[1]) : 0); const traba = amarra(liquidez(s, { asOf })); let lock = L || traba > 0 ? pos(r2(spare(lay) - Math.max(L?.liquidMin || 0, traba))) : Infinity; // ni tu mínimo ni lo que hoy falta para tus pagos se amarra
  // Cuánto cambia un año (o los días que se pidan) si se hacen esos movimientos, contando desde una fecha
  const worth = (rows, moves, net, from = asOf, days = 365) => {
    const at = new Map(rows.map(r => [r.o.id, { o: r.o, v: r.amount }])), total = () => { let g = 0, n = 0; for (const q of at.values()) if (q.v > 0) { const e = O.earn(q.o, q.v, days, m, from); g += e.gross || 0; n = n == null || e.net == null ? null : n + e.net; } return { g, n }; }, a = total();
    for (const v of moves) { at.get(v.from.id).v = r2(at.get(v.from.id).v - v.amount); const d = at.get(v.to.id) || at.set(v.to.id, { o: v.to, v: 0 }).get(v.to.id); d.v = r2(d.v + v.amount); }
    const b = total(); return { gross: r2(b.g - a.g), net: net && a.n != null && b.n != null ? r2(b.n - a.n) : null, rows: [...at.values()].filter(q => q.v > 0).map(q => ({ o: q.o, amount: q.v })) };
  }, best2 = w => w.net ?? w.gross;
  const ending = o => o.promoEnd && o.promoEnd >= asOf;

  // 1. Dónde está tu dinero. La revisión de cuentas manda: ya respeta topes, seguros, liquidez, fondos y tus límites
  const from0 = addDays(asOf, -1), hold = {}, waits = [];
  // Una promoción que hoy paga más se aprovecha hasta su último día. Solo espera ESE dinero: lo que está arriba de su tope se mueve hoy
  const waitsOf = list => list.flatMap(p => {
    if (!p.change || p.change === 'proteger') return []; const mine = {}, over = {};
    for (const v of p.moves) {
      if (!ending(v.from)) continue; const f = v.from, has = sum(p.current.filter(c => c.o.id === f.id), c => c.amount); over[f.id] ??= f.limit ? pos(r2(Math.min(has, (f.held || 0) + has - f.limit))) : 0;
      const a = r2(Math.min(v.amount, over[f.id])), n = diffDays(asOf, f.promoEnd) + 1, cut = a >= 1 && v.amount - a >= 1 ? [{ ...v, amount: a }, { ...v, amount: r2(v.amount - a) }] : [v]; if (a >= 1) over[f.id] = r2(over[f.id] - a);
      for (const q of cut) { const x = (mine[f.id] ||= { p, f, gone: [], mv: [] }), w = z => best2(worth(p.now.rows, z, p.afterTax, from0, n)); if (w([...x.gone, q]) <= w(x.gone) + .001) x.mv.push(q); else x.gone.push(q); }
    }
    return Object.values(mine).filter(x => x.mv.length);
  });
  // Lo de hoy se calcula completo y aparte, sin contar con ese dinero: así se sostiene solo. Se repite porque, al faltar ese dinero, el resto puede cambiar de lugar
  let rv = rv0;
  for (let k = 0; k < 6; k++) {
    const late = waitsOf(rv.pools); if (!late.length) break;
    for (const { p, f, mv } of late) {
      const p0 = rv0.pools.find(q => q.block === p.block), c = p0.current.find(q => q.o.id === f.id); let w = waits.find(q => q.f.id === f.id); if (!w) waits.push(w = { p: p0, f: c.o, amount: c.amount, mv: [] });
      hold[f.acc] = k === 5 ? c.amount : Math.min(c.amount, r2((hold[f.acc] || 0) + sum(mv, q => q.amount)));
      for (const q of mv) { const z = w.mv.find(y => y.to.id === q.to.id); z ? z.amount = r2(z.amount + q.amount) : w.mv.push({ ...q, from: c.o }); }
    }
    rv = A.review(s, { asOf, hold });
  }
  const known = p => p.afterTax, flex = v => v.to.termDays > 0 || v.to.variable, atTerm = {};
  // Lo que se dice de un grupo de movimientos: solo lo que toca a esos lugares
  const about = (p, moves, rows, w, date) => { const from = uniq(moves.map(v => v.from)), dest = uniq(moves.map(v => v.to)), mine = [...from, ...dest].map(o => o.name), others = uniq(p.moves.flatMap(v => [v.from.name, v.to.name])).filter(n => !mine.includes(n)), ours = l => l.filter(q => !others.some(n => q.includes(n)) || mine.some(n => q.includes(n))), info = moving2(s, { from, to: dest, asOf, costSet, fee, moves: moves.length }), amt = sum(moves, v => v.amount), stayY = sum(rows, r => { const e = O.earn(r.o, r.amount, 365, m, date); return (w.net != null ? e.net : e.gross) || 0; });
    return { ...info, confirm: ours(p.confirm), needs: uniq([...ours(p.confirm), ...info.needs]), risks: uniq([...info.risks, ...(p.unseen || []), ...p.reasons.filter(q => q.startsWith('Aun así'))]), moves: moves.map(v => ({ from: v.from.acc || v.from.id, to: v.to.acc || v.to.id, amt: v.amount })), todo: moves.map(v => `Pasa ${pesos(v.amount)} de ${v.from.name} a ${v.to.name}.`), steps: moves.map(v => `${pesos(v.amount)} de ${v.from.name} a ${v.to.name}`), conds: ours(p.conds), benefit: benefit(w.gross, w.net, fee * moves.length), amt, names: dest.map(o => o.name).join(' y '), keepIt: `Tus ${same(sum(rows, r => r.amount), stayY, w.net != null)}`, keep: access(w.rows), safe: safety(w.rows, m), to: 'cuentas' }; };
  // Lo que cabe en un lugar contando lo que ya hay y lo que otros consejos pondrían; para el mínimo solo vale lo que ya hay
  const broken = (list, patr, free = false) => list.some(v => {
    const at = f => sum(list.filter(z => place(f(z)) === place(v.to)), z => z.amount), more = at(z => z.to) - at(z => z.from), cov = insured(v.to) ? O.coverage(v.to.guarantee, m) : null, res = (u, k) => (free ? u[k] || 0 : 0);
    const inn = sum(list.filter(z => z.to.id === v.to.id), z => z.amount), safeMore = sum(list.filter(z => insKey(z.to) === insKey(v.to)), z => z.amount) - sum(list.filter(z => place(z.from) === place(v.to) && (!z.from.guarantee || z.from.guarantee === v.to.guarantee)), z => z.amount);
    return v.to.min && (v.to.balance || 0) + inn < v.to.min || free && v.to.limit && !(v.to.rateOver > 0) && (v.to.balance || 0) + res(usedOpt, v.to.id) + inn > v.to.limit + .01 || cov != null && safeMore > 0 && depAt(v.to) + res(usedIns, insKey(v.to)) + safeMore > cov + .01 || L?.maxInst != null && patr && v.to.guarantee !== 'gobierno' && more > 0 && instNow(v.to) + res(usedAt, place(v.to)) + more > L.maxInst / 100 * x0.P + .01;
  });
  // Un movimiento que cuesta más de lo que deja no se propone
  const trim = (list, val, ok) => { for (let again = fee > 0 && list.length > 1; again;) { again = false; const all = val(list) - fee * list.length; for (const v of list) { const rest = list.filter(z => z !== v); if (ok(rest) && val(rest) - fee * rest.length > all) { list = rest; again = list.length > 1; break; } } } return list; };
  for (const p of rv.pools) {
    const name = BLOCK[p.block], id = 'cuentas:' + p.block, later0 = waits.some(w => w.p.block === p.block);
    if (p.change) {
      const protect = p.change === 'proteger', net = known(p), patr = p.block === 'patrimonio', rows = p.now.rows.map(r => ({ o: r.o, amount: r.amount }));
      const go = protect ? p.moves : trim(p.moves, z => best2(worth(rows, z, net)), z => !broken(z, patr)), w = worth(rows, go, net), a = about(p, go, rows, w, asOf), idle = go.every(v => !(v.from.rate > 0)), old = a.confirm.length > 0, top = sum(uniq(go.map(v => v.from)).filter(f => ending(f) && f.limit), f => Math.min(pos((f.balance || 0) - f.limit), sum(go.filter(v => v.from === f), v => v.amount))), extra = p.reasons.find(q => q.startsWith('Si confirmas'));
      for (const v of go) moving.add(v.from.name);
      if (!protect && a.benefit.yearly < Math.max(min, .01)) add({ ...a, id, area: 'mejora', status: 'descartada', title: `${name}: mejor no lo muevas`, why: `Moverlo costaría ${pesos(a.benefit.cost)} y dejaría ${pesos(a.benefit.yearly)} al año.`, change: 'Que cueste menos moverlo o que la diferencia de tasas crezca.', benefit: null, todo: [], steps: [], needs: [] });
      else {
        for (const v of go) { reserve(v.to, v.amount); if (flex(v)) { lock = pos(r2(lock - v.amount)); atTerm[p.block] = r2((atTerm[p.block] || 0) + v.amount); } }
        add({ ...a, id, adds: !protect, area: protect ? 'riesgo' : idle ? 'ocioso' : 'mejora', status: old && !protect ? 'vigilar' : 'hoy', title: protect ? `${name}: hay un riesgo que puedes bajar` : idle ? `${pesos(a.amt)} no están rindiendo` : `${name} podría rendir más`, why: (protect ? p.reasons[0] : `Moviendo ${pesos(a.amt)} a ${a.names}.${top > 0 && !idle ? ` ${pesos(top)} están arriba del tope de su tasa.` : ''}`) + (extra ? ` ${extra}` : ''), change: old ? a.confirm.join(' ') : null });
      }
    } else if (p.verdict === 'falta_informacion') add({ id, needs: p.missing.map(q => `Registra ${q}.`), data: p.current.map(c => dataOf(c.o, asOf)), keepIt: 'No se puede comparar todavía: con lo que se sabe, no hay motivo para moverlo.', area: 'dato', status: 'vigilar', title: `${name}: falta información`, why: p.reasons[0], change: 'Registrar ese dato para poder comparar.', to: 'cuentas' });
    else if (p.verdict === 'por_confirmar') add({ id, needs: p.confirm, data: p.current.map(c => dataOf(c.o, asOf)), keepIt: `Tus ${same(p.amount, sum(p.now.rows, r => (p.afterTax ? r.e.net : r.e.gross)), p.afterTax)}`, area: 'dato', status: 'vigilar', title: `${name}: confirma las tasas`, why: 'Con lo registrado no conviene moverlo, pero hay datos viejos.', change: p.confirm.join(' '), to: 'cuentas' });
    else if (p.verdict === 'conservar' && p.amount && !later0) add({ id, data: p.current.map(c => dataOf(c.o, asOf)), keepIt: `Tus ${same(p.amount, sum(p.now.rows, r => (p.afterTax ? r.e.net : r.e.gross)), p.afterTax)}`, area: 'mejora', status: 'descartada', title: `${name}: mejor no lo muevas`, why: p.reasons.join(' '), change: 'Que aparezca un lugar igual de seguro con mejor tasa, o que cambie la que tienes.', to: 'cuentas' });
  }

  // 2. Efectivo dentro de la casa de bolsa. Lo apartado para oportunidades se queda ahí, y lo que tiene destino no se va a plazo
  for (const { acc } of R.working(s, asOf).rows) {
    if (acc.type !== 'inversion') continue; const rows = lay.rows.filter(r => r.acc === acc.id && r.liquid && !r.ticker && r.amt > 0), free = sum(rows.filter(r => r.purpose === 'libre'), r => r.amt), all1 = sum(rows, r => r.amt), firm = sum(rows.filter(r => !['libre', 'cotidiano'].includes(r.purpose)), r => r.amt), keep = R.cfg(s, 'liquidKeep'), opp = sum(rows.filter(r => r.purpose === 'oportunidad'), r => r.amt), id = 'efectivo:' + acc.id; if (free < 1) continue;
    const fits = O.options(s).filter(o => o.rate > 0 && !o.legacy && (insured(o) || o.guarantee === 'gobierno') && !o.variable && (!o.own || o.block === 'patrimonio') && !(o.own && o.termDays) && !(o.promoEnd && o.promoEnd < asOf) && !(o.req && o.reqOk !== true) && !(o.termDays > 365) && (o.guarantee === 'gobierno' || A.assess(s, o.inst || o.name, asOf).level !== 'alerta')).map(o => {
      const has = r2((o.balance || 0) + (usedOpt[o.id] || 0)), cov = O.coverage(o.guarantee, m);
      // Tu máximo por institución y tu efectivo mínimo mandan también aquí, igual que en tus cuentas
      const capRoom = L?.maxInst != null && o.guarantee !== 'gobierno' && place(o) !== place(acc) ? L.maxInst / 100 * x0.P - instNow(o) - (usedAt[place(o)] || 0) : Infinity, termRoom = o.termDays > 0 ? Math.min(lock, pos(r2(all1 - Math.max(firm, keep ?? 0)))) : Infinity;
      const room = Math.min(o.limit ? o.limit - has : Infinity, cov == null || cov === Infinity ? Infinity : cov - depAt(o) - (usedIns[insKey(o)] || 0), capRoom, termRoom), v = r2(Math.min(free, room));
      if (v < 1 || o.min && (o.balance || 0) + v < o.min) return null; const e = O.earn(has > 0 ? { ...o, held: has } : o, v, 365, m, asOf); return { o, v, e, b: benefit(e.gross, e.net, fee) };
    }).filter(Boolean), net = fits.every(f => f.b.afterTax), val = f => (net ? f.b.yearly : f.e.gross - fee);
    // Sin fondo de emergencia definido no se propone plazo, igual que en tus cuentas
    const fund = lay.rows.some(r => r.purpose === 'emergencia') || keep != null, rank1 = fits.filter(f => fund || !f.o.termDays).sort((a, c) => val(c) - val(a)), left = opp > 0 ? ` Los ${pesos(opp)} de tu fondo de oportunidades se quedan ahí.` : '';
    const src = { name: acc.name, assumed: true }, stay = `Tus ${same(free, 0, true)}`;
    const doubt = b => [...(O.isStale(b.o, asOf) ? [`Confirma que la tasa de ${b.o.name} siga vigente.`] : []), ...(b.b.afterTax ? [] : ['Falta un dato de impuestos.']), ...(insured(b.o) && O.coverage(b.o.guarantee, m) == null ? ['Agrega el valor de la UDI para saber cuánto queda protegido.'] : []), ...(b.o.guarantee === 'prosofipo' && A.assess(s, b.o.inst || b.o.name, asOf).level !== 'ok' ? [A.assess(s, b.o.inst || b.o.name, asOf).why] : [])];
    // Si la mejor depende de confirmar algo y otra ya está completa, se propone la completa y se dice cuánto más dejaría confirmar
    const sure = rank1.find(b => !doubt(b).length && b.b.yearly >= Math.max(min, .01)), best = rank1[0] && doubt(rank1[0]).length && sure || rank1[0], extra1 = best && best !== rank1[0] && val(rank1[0]) - val(best) > .01 ? `Si confirmas ${rank1[0].o.name}, podrías ganar unos ${pesos(r2(val(rank1[0]) - val(best)))} más al año.` : '';
    if (!best) { add({ id, needs: ['Registra un lugar con seguro de depósito o respaldo del gobierno, y su tasa.'], data: [dataOf(src, asOf)], keepIt: stay, area: 'ocioso', status: 'vigilar', title: `${pesos(free)} sin rendir en ${acc.name}`, why: `Es efectivo sin rendimiento registrado.${left}`, change: 'Registrar un lugar con seguro o respaldo del gobierno, y su tasa, para calcular el beneficio.', to: 'comparar' }); continue; }
    const small = best.b.yearly < Math.max(min, .01), conf = doubt(best);
    if (!small) { reserve(best.o, best.v); if (best.o.termDays > 0) lock = pos(r2(lock - best.v)); }
    const info = moving2(s, { from: [src], to: [best.o], asOf, costSet, fee, moves: 1 });
    add({ ...info, moves: small ? [] : [{ from: acc.id, to: best.o.acc || best.o.id, amt: best.v }], todo: small ? [] : [`Pasa ${pesos(best.v)} de ${acc.name} a ${best.o.name}.`], needs: small ? [] : uniq([...conf, ...info.needs]), keepIt: stay, id, area: 'ocioso', adds: true, status: small ? 'descartada' : conf.length ? 'vigilar' : 'hoy', title: `${pesos(free)} sin rendir en ${acc.name}`, why: small ? `Moverlo dejaría ${pesos(best.b.yearly)} al año.` : `Es efectivo sin rendimiento registrado.${left}${extra1 ? ` ${extra1}` : ''}`, benefit: small ? null : best.b, amt: best.v, steps: small ? [] : [`${pesos(best.v)} de ${acc.name} a ${best.o.name}`], conds: ['Si tu casa de bolsa ya paga algo por ese efectivo, el beneficio es menor.', ...(best.o.promoEnd ? [`${best.o.name}: la tasa termina el ${best.o.promoEnd}.`] : [])], keep: access([{ o: best.o, amount: best.v }]), safe: safety([{ o: best.o }], m), change: small ? 'Que junte más efectivo o suba la tasa.' : conf.join(' ') || null });
  }

  // Una promoción por terminar: un aviso por cuenta, con lo que ganarías en el año que empieza al día siguiente. Va al final: hoy tiene prioridad en cada lugar
  for (const { p, f, mv: mv0, amount } of waits.sort((a, c) => a.f.promoEnd.localeCompare(c.f.promoEnd))) {
    const id = 'cuentas:' + p.block, net = known(p), patr = p.block === 'patrimonio', end = f.promoEnd, n = diffDays(asOf, end), next = addDays(end, 1), base0 = [{ o: f, amount }], occupied = z => ({ ...z, to: usedOpt[z.to.id] || z.to.balance ? { ...z.to, held: r2((z.to.balance || 0) + (usedOpt[z.to.id] || 0)) } : z.to });
    // A plazo solo cabe lo que no hace falta tener a la mano, contando lo que hoy ya se propone a plazo
    let room = Math.min(lock, pos(r2(p.amount - p.liquid - (atTerm[p.block] || 0)))); const fit = mv0.map(v => { if (!flex(v)) return v; const a = r2(Math.min(v.amount, room)); room = r2(room - a); return { ...v, amount: a }; }).filter(v => v.amount >= 1);
    if (!fit.length) continue;
    const mv = trim(fit.map(occupied), z => best2(worth(base0, z, net, end)), z => !broken(z, patr, true)), w = worth(base0, mv, net, end), a = about(p, mv, base0, w, end), old = a.confirm.length > 0, term = sum(mv.filter(flex), v => v.amount);
    // Si ese lugar ya se ocupó, no lo acepta o casi no deja nada, solo se avisa la fecha
    if (a.benefit.yearly < Math.max(min, .01) || broken(mv, patr, true)) continue;
    for (const v of mv) { moving.add(v.from.name); reserve(v.to, v.amount); } lock = pos(r2(lock - term)); atTerm[p.block] = r2((atTerm[p.block] || 0) + term); merged.add(f.name);
    add({ ...a, id: `${id}:promo:${f.id}`, area: 'vence', status: old || n > SOON ? 'vigilar' : 'hoy', title: `La tasa de ${f.name} termina ${n ? `en ${n} ${n === 1 ? 'día' : 'días'}` : 'hoy'}`, why: `Paga ${pct(f.rate)}${f.rateAfter == null ? '' : ` y ${f.rateAfter < f.rate ? 'bajará' : 'cambiará'} a ${pct(f.rateAfter)}`}. Hasta el ${end} te conviene dejarlo; después, ${a.names}.`, due: end, todo: [`Espera al ${end}: hasta ese día te conviene la tasa actual.`, ...a.todo.map(q => `Después: ${q[0].toLowerCase()}${q.slice(1)}`)], keepIt: f.rateAfter == null ? `Desde el ${next} no se sabe cuánto te pagarían.` : `Desde el ${next}, ${f.name} pagaría ${pct(f.rateAfter)}. ${a.keepIt}`, change: old ? a.confirm.join(' ') : n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null });
  }

  // 3. Lo que la revisión no ve: requisitos, promociones, seguro, concentración. Las que mueven dinero ya salieron arriba
  const AREA = { promo_vence: 'vence', requisito: 'vence', proteccion: 'riesgo', concentracion: 'riesgo', dato_viejo: 'dato', real_negativo: 'riesgo' }, broke = act?.usable ? G.check(s, act).filter(k => k.ok === false) : [];
  const all0 = O.options(s).filter(o => o.own); for (const x of O.opportunities(s, asOf)) {
    if (!AREA[x.type] || x.type === 'promo_vence' && [...merged].some(n => x.title.includes(n))) continue;
    if (x.type === 'real_negativo' && [...moving].some(n => x.title.startsWith(n + ' crece'))) continue; // ya se propone moverlo
    if (x.type === 'proteccion' && x.risk && rv.pools.some(p => p.change === 'proteger' && p.risks.some(k => k.type === 'proteccion' && p.current.some(c => place(c.o) === norm(x.inst) && k.text.includes(c.o.inst || c.o.name))))) continue; // ya se propone cómo bajarlo
    if (x.type === 'dato_viejo' && out.some(o => o.needs.some(q => q.includes(x.title.replace('Confirma la tasa de ', ''))) || o.change && o.change.includes(x.title.replace('Confirma la tasa de ', '')))) continue;
    if (x.type === 'concentracion' && broke.some(k => k.key === 'maxInst')) continue;
    if (x.type === 'promo_vence' && x.yearly === 0) continue; // no baja: no hay nada que decidir
    const info = x.type === 'concentracion' || x.type === 'real_negativo', wait = info || x.type === 'dato_viejo', b = x.yearly == null ? null : { gross: x.yearly, tax: null, cost: 0, yearly: x.yearly, monthly: r2(x.yearly / 12), afterTax: false };
    const own = all0.filter(o => x.title.includes(o.name)), DO = { promo_vence: /ya terminó/.test(x.title) ? 'Revisa en la app de tu banco qué tasa te pagan hoy y actualízala aquí.' : 'Decide antes de esa fecha dónde dejar el dinero.', requisito: 'Cumple el requisito este mes y márcalo en la cuenta.', proteccion: x.risk ? 'Pregunta a la institución qué productos cubre el seguro y decide si repartes el excedente.' : 'Registra el valor de la UDI en Parámetros.', dato_viejo: 'Revisa la tasa en la app de tu banco y actualízala aquí.' }, STAY = { promo_vence: x.why, requisito: b ? `Dejarías de ganar hasta ${pesos(b.yearly)} al año, antes de impuestos.` : 'No se sabe cuánto te pagarían sin cumplirlo.', proteccion: x.risk ? `Si la institución fallara, ${pesos(x.amount)} quedarían fuera del seguro.` : 'No se puede saber si todo tu dinero ahí está protegido.', concentracion: 'Tu dinero sigue igual de concentrado. No cambia lo que ganas.', real_negativo: x.why, dato_viejo: 'Las comparaciones siguen con una tasa que puede ya no ser cierta.' };
    add({ todo: wait && x.type !== 'dato_viejo' ? [] : [DO[x.type]], needs: ['dato_viejo', 'requisito'].includes(x.type) || x.type === 'proteccion' && !x.risk || x.type === 'promo_vence' && !b ? x.limits : [], guess: b ? ['Es antes de impuestos y supone que la tasa no cambia en un año.'] : [], keepIt: STAY[x.type], data: x.type === 'proteccion' ? params(s, [{ guarantee: 'ipab' }], asOf) : x.type === 'concentracion' ? [{ what: 'Tus saldos', value: '', at: asOf, until: null, src: 'Tus movimientos', url: null, old: false }] : own.map(o => dataOf(o, asOf)), id: `${x.type}:${x.title.replace(/[\d$,%.]+/g, '#')}`, area: AREA[x.type], status: x.trivial ? 'descartada' : wait ? 'vigilar' : 'hoy', title: x.title, why: x.why, benefit: b, loses: !!b, conds: x.type === 'promo_vence' || x.type === 'requisito' ? x.conds : [], change: x.trivial ? `Que sean más de ${pesos(min / 12)} al mes, el mínimo que elegiste.` : x.type === 'concentracion' ? 'Es información, no una instrucción de mover dinero.' : x.type === 'real_negativo' ? 'Que suba la tasa o baje la inflación.' : x.limits[0] || null });
  }

  // 4. Fechas: plazos que se liberan y promociones que terminan más adelante
  for (const a of s.accounts) {
    if (a.archived || !(bal[a.id] >= 1)) continue; const d = a.maturity || null, n = d ? diffDays(asOf, d) : null;
    const mine = all0.filter(o => o.acc === a.id).map(o => dataOf(o, asOf)); if (d && n < 0) add({ todo: ['Revisa si se renovó, con qué tasa y hasta cuándo, y actualiza la cuenta.'], needs: ['La nueva fecha y la nueva tasa.'], keepIt: 'No se sabe si tu dinero sigue ganando: pudo renovarse solo o quedarse sin rendir.', data: mine, id: 'plazo:' + a.id + d, area: 'vence', status: 'hoy', title: `${a.name} venció hace ${-n} ${n === -1 ? 'día' : 'días'}`, why: `Son ${pesos(bal[a.id])} y no has registrado qué pasó después.`, due: d, to: 'comparar' });
    else if (d && n >= 0) add({ todo: ['Pregunta qué tasa te darían al renovar y compárala antes de esa fecha.'], keepIt: 'Puede renovarse solo con la tasa del día o quedarse sin rendir. Depende de tu contrato.', data: mine, id: 'plazo:' + a.id + d, area: 'vence', status: n <= SOON ? 'hoy' : 'vigilar', title: n ? `${a.name} vence en ${n} ${n === 1 ? 'día' : 'días'}` : `${a.name} vence hoy`, why: `Son ${pesos(bal[a.id])}. Decide antes si lo renuevas: algunas instituciones lo hacen solas con la tasa del día.`, due: d, change: n > SOON ? `Pasará a la lista de hoy cuando falten ${SOON} días.` : null, to: 'comparar' });
    else if (a.promoEnd && !merged.has(a.name) && a.promoEnd > addDays(asOf, SOON) && diffDays(asOf, a.promoEnd) <= 120) add({ todo: ['Decide antes de esa fecha dónde dejar el dinero.'], needs: a.rateAfter == null ? [`Registra qué tasa pagará ${a.name} después.`] : [], keepIt: a.rateAfter == null ? 'No se sabe cuánto ganaría después de esa fecha.' : `Desde el ${addDays(a.promoEnd, 1)} ganaría ${pct(a.rateAfter)}.`, data: mine, id: 'promo:' + a.id + a.promoEnd, area: 'vence', status: 'vigilar', title: `La tasa de ${a.name} termina en ${diffDays(asOf, a.promoEnd)} días`, why: a.rateAfter == null ? 'No se sabe cuánto pagará después.' : `${a.rateAfter < a.rate ? 'Bajará' : 'Cambiará'} a ${pct(a.rateAfter)}.`, due: a.promoEnd, change: `Pasará a la lista de hoy cuando falten ${SOON} días.` });
  }

  // 5. Tarjetas y comisiones
  const c = T.compareCards(s, { asOf }), cv = c.verdict, year = y => ({ gross: y, tax: 0, cost: 0, yearly: r2(y), monthly: r2(y / 12), afterTax: true });
  const cardData = l => uniq(l).flatMap(k => [{ what: `Condiciones de ${k.name}`, value: '', at: k.verified, until: k.verified ? addDays(k.verified, T.staleDays(s)) : null, src: srcOf(k), url: k.url || null, old: !k.verified || diffDays(k.verified, asOf) > T.staleDays(s) }, ...(k.feeAt ? [{ what: `Anualidad de ${k.name}`, value: '', at: k.feeAt, until: addDays(k.feeAt, T.staleDays(s)), src: srcOf(k), url: k.feeUrl || null, old: diffDays(k.feeAt, asOf) > T.staleDays(s) }] : [])]);
  const spent = c.habits?.manual ? 'Supone el gasto mensual que escribiste.' : `Supone que seguirás gastando como en ${c.habits?.n === 1 ? 'el último mes' : `los últimos ${c.habits?.n} meses`}.`, base = c.current && { data: cardData(c.current.rows.map(r => r.card)), keepIt: `Tus tarjetas te ${c.current.net >= 0 ? 'dejarían' : 'costarían'} unos ${pesos(Math.abs(c.current.net))} al año: recompensas y beneficios menos lo que cuestan.` };
  const cardInfo = c.change ? (() => { const p = c.pick, how = p.used.map(r => { const l = Object.keys(p.map || {}).filter(k => p.map[k] === r.card.id); return p.used.length > 1 && l.length ? `Paga con ${r.card.name}: ${l.join(', ')}.` : p.used.length === 1 && r.rewards > 0 ? `Paga con ${r.card.name}.` : `${r.isNew ? 'Usa' : 'Conserva'} ${r.card.name} por sus beneficios.`; }), gone = p.drops, perks = gone.flatMap(r => r.card.benefits.filter(b => b.used === true && !p.rows.some(q => q.role !== 'dejar' && q.card.benefits.some(z => z.used === true && norm(z.name) === norm(b.name)))).map(b => `${b.name} de ${r.card.name}${b.value ? `: ${pesos(b.value)} al año, ya descontados` : ', que no tiene valor en pesos registrado'}.`));
    return { ...base, data: cardData([...c.current.rows, ...p.rows].map(r => r.card)), todo: [...p.news.map(r => `Solicita ${r.card.name}.`), ...how, ...gone.map(r => `Deja de usar ${r.card.name}. Antes de cancelarla: usa tus recompensas, cambia tus cargos automáticos y pide comprobante.`)], needs: c.confirm, guess: uniq([spent, c.payFull == null ? 'Supone que pagas el total cada mes. Si no, los intereses cambian todo.' : '', ...p.used.flatMap(r => r.notes.map(n => `${r.card.name}: ${n}`))]),
      reqs: p.news.flatMap(r => [r.card.reqs ? `${r.card.name}: ${r.card.reqs}.` : '', r.card.waive?.text ? `${r.card.name}, para no pagar anualidad: ${r.card.waive.text}.` : '']).filter(Boolean), risks: [...(p.news.length ? ['El banco decide si te aprueba y con qué línea de crédito.', 'Pedir una tarjeta deja una consulta en tu historial de crédito.'] : []), ...(gone.length ? ['Cancelar una tarjeta antigua puede afectar tu historial de crédito.'] : [])], lose: [...perks, ...gone.filter(r => r.card.reward && r.card.reward !== 'ninguna').map(r => `Las recompensas de ${r.card.name}. Ya están descontadas.`)] }; })() : null;
  if (cv === 'primero_deuda') add({ ...base, todo: ['Paga el saldo que genera intereses antes de buscar rendimiento o recompensas.'], guess: ['Supone que el saldo y la tasa siguen iguales un año.'], keepIt: c.current?.interest ? `Pagarías unos ${pesos(c.current.interest)} de intereses al año, con IVA.` : 'Tus compras nuevas también generarían intereses.', id: 'tarjetas', area: 'comision', status: 'hoy', title: 'Paga primero tu saldo con intereses', why: c.reasons[0], benefit: c.current?.interest ? year(c.current.interest) : null, loses: true, first: true, to: 'tarjetas' });
  else if (c.change) add({ ...cardInfo, id: 'tarjetas', area: 'comision', adds: true, status: cv === 'confirmar' ? 'vigilar' : 'hoy', title: T.VERDICTS[c.change], why: `Considera recompensas, anualidad con IVA y beneficios que sí usas.${c.locked.length ? ` ${c.reasons.find(x => /no se puede dejar/.test(x)) || ''}` : ''}`, benefit: year(c.pick.diff), change: cv === 'confirmar' ? c.confirm.join(' ') : null, to: 'tarjetas' });
  else if (cv === 'conservar') add({ ...base, id: 'tarjetas', area: 'comision', status: 'descartada', title: 'Tus tarjetas: no cambies nada', why: c.reasons[0], change: 'Que cambie tu gasto, una anualidad o aparezca una mejor.', to: 'tarjetas' });
  else if (['falta_informacion', 'por_confirmar'].includes(cv)) add({ ...(base || {}), needs: c.confirm.length ? c.confirm : c.reasons.filter(q => /falta/i.test(q)), id: 'tarjetas', area: 'dato', status: 'vigilar', title: 'Tarjetas: faltan datos', why: c.reasons[0], change: c.confirm.join(' ') || 'Completar sus condiciones.', to: 'tarjetas' });
  const paid = R.costs(s, asOf, addDays(asOf, -365)).comision_cta; if (paid > 0) add({ todo: ['Pregunta si hay una versión sin comisión o cómo evitarla.'], needs: [], guess: ['Supone que te las seguirían cobrando igual y que todas se pueden evitar.'], keepIt: `Pagarías otros ${pesos(paid)} al año si nada cambia.`, risks: ['Una versión sin comisión puede pedir saldo mínimo o quitarte servicios.'], data: [{ what: 'Comisiones cobradas', value: pesos(paid), at: asOf, until: null, src: `Tus movimientos desde el ${addDays(asOf, -365)}`, url: null, old: false }], id: 'comisiones', area: 'comision', status: paid < min ? 'descartada' : 'hoy', title: `Pagaste ${pesos(paid)} en comisiones de cuentas`, why: 'En los últimos 12 meses. Pregunta si hay una versión sin comisión o cómo evitarla.', benefit: year(paid), loses: true, change: paid < min ? `Que pasen de ${pesos(min)} al año.` : null });

  // 6. Tus límites aprobados
  for (const k of broke) add({ todo: [['emergencia', 'liquidMin'].includes(k.key) ? `Junta ${pesos(k.limit - k.value)} antes de invertir más.` : 'Evita agregar dinero ahí o decide si lo repartes.'], keepIt: ['emergencia', 'liquidMin'].includes(k.key) ? 'Un imprevisto podría obligarte a vender o a endeudarte.' : 'Seguirías fuera del límite que tú aprobaste.', data: [{ what: 'Tu límite aprobado', value: k.u === '%' ? pct(k.limit) : pesos(k.limit), at: null, until: null, src: 'Lo aprobaste tú', url: null, old: false }], id: 'limite:' + k.key, area: 'riesgo', status: 'hoy', title: k.key === 'emergencia' ? 'Tu fondo de emergencia está incompleto' : k.key === 'liquidMin' ? 'Tienes menos efectivo del que quieres a la mano' : `Rebasaste un límite: ${k.label}`, why: ['emergencia', 'liquidMin'].includes(k.key) ? `Tienes ${pesos(k.value)} de ${pesos(k.limit)}. Va antes que buscar más rendimiento.` : k.u === '%' ? `Estás en ${r2(k.value)}% y tu límite es ${k.limit}%. Tus límites no se cambian solos.` : 'Tus límites no se cambian solos.' });

  // Confianza: con un saldo que no cuadra o una tasa desconocida no hay cifra que dar. Se dice qué confirmar y no se suma.
  // Un riesgo se sigue mostrando: ocultarlo por falta de datos sería peor
  const list0 = out.some(x => x.moves?.length && x.status !== 'descartada') ? facts(s, { asOf }) : [];
  for (const x of out) {
    if (!x.moves?.length || x.status === 'descartada') continue; const g = gate(s, datosDe(s, x.moves), { asOf, list: list0 }); x.trust = { level: g.level, state: g.state, why: g.why, fix: g.fix };
    if (g.level === 'reserva') x.guess = uniq([...x.guess, ...g.weak.map(f => `${f.what}: ${f.why}`)]);
    if (g.level !== 'bloqueada') continue; const ask = g.block.map(f => `Confirma primero. ${f.what}: ${f.why}`); x.needs = uniq([...ask, ...x.needs]);
    if (x.area !== 'riesgo') Object.assign(x, { status: 'vigilar', benefit: null, adds: false, todo: [], steps: [], change: ask.join(' ') });
  }

  // Grado: lo que falta manda; después, cualquier supuesto lo vuelve estimación
  const SAID = /esa parte puede moverse|queda \d+ días a plazo|la tasa termina el|pide mínimo|seguir cumpliendo/;
  for (const x of out) { x.risks = uniq([x.safe, ...x.conds.filter(k => !SAID.test(k)), ...x.risks]); if (x.keep && !/^Todo sigue/.test(x.keep)) x.lose = uniq([...x.lose, `Liquidez: ${x.keep}`]); if (x.first && !x.benefit) x.needs = uniq([...x.needs, 'Escribe el saldo que financias y su tasa para calcular cuánto te cuesta.']); const hold = x.status === 'vigilar' && (x.benefit || x.area === 'dato' || x.area === 'ocioso') && !(x.due && !x.needs.length); x.grade = x.status === 'descartada' ? 'igual' : !x.benefit ? (x.needs.length || x.area === 'dato' ? 'falta' : 'aviso') : hold || !x.benefit.afterTax && !x.loses ? 'falta' : x.needs.length || x.guess.length || x.loses ? 'estimada' : 'confirmada'; }
  // Lo que elegiste no ver se queda callado, salvo que cambie, urja o sea una deuda con intereses
  const mute = new Map(seen.map(x => [x.id, x])), list = out.map(x => { const p = mute.get(x.id), y = x.benefit?.yearly ?? null; return { ...x, quiet: !!p && diffDays(p.date, asOf) < quiet && !x.first && x.status === p.status && !(x.due && diffDays(asOf, x.due) <= 7) && !(y != null && Math.abs(y - (p.y ?? 0)) > Math.max(min, Math.abs(p.y ?? 0) * .25)) }; });
  const rank = x => (x.first ? 1e12 : 0) + (x.id === 'limite:emergencia' ? 1e11 : 0) + (x.due && diffDays(asOf, x.due) <= SOON ? 1e9 : 0) + (x.area === 'riesgo' ? 1e8 : 0) + (x.benefit?.yearly || 0); list.sort((a, b) => rank(b) - rank(a) || a.title.localeCompare(b.title));
  const pick = k => list.filter(x => x.status === k && !x.quiet), hoy = pick('hoy');
  // Solo se suman mejoras sobre pesos distintos y con datos vigentes. Comisiones, intereses y fechas futuras se ven aparte
  const later = hoy.filter(x => x.due && !x.loses && x.benefit).map(x => ({ grade: x.grade, from: addDays(x.due, 1), yearly: x.benefit.yearly, monthly: x.benefit.monthly }));
  const adds = hoy.filter(x => x.adds), all = adds.every(x => x.benefit.afterTax), d = lay.dist;
  // Cuándo se puede decir "déjalo como está": solo si no hay nada pendiente, oculto ni sin registrar
  const calm = hoy.length ? null : list.some(x => x.quiet && x.status === 'hoy') ? 'oculto' : !(sum(s.accounts.filter(a => !a.archived && a.type !== 'credito'), a => pos(bal[a.id] || 0)) > 0) ? 'vacio' : list.some(x => x.status === 'vigilar' && (x.benefit || x.grade === 'falta')) ? 'pendiente' : 'igual';
  return { asOf, calm, hoy, vigilar: pick('vigilar'), descartada: pick('descartada'), quiet: list.filter(x => x.quiet), nothing: !hoy.length,
    total: { yearly: sum(adds, x => x.benefit.yearly), monthly: r2(sum(adds, x => x.benefit.yearly) / 12), n: adds.length, sure: sum(adds.filter(x => x.grade === 'confirmada'), x => x.benefit.yearly), afterTax: all, cost: sum(adds, x => x.benefit.cost) },
    later, avoid: sum(hoy.filter(x => x.loses && x.area === 'comision'), x => x.benefit?.yearly), costSet,
    guard: { emergencia: lay.by.emergencia, oportunidad: lay.by.oportunidad, compromiso: lay.by.compromiso, metas: lay.by.metas, disfrutar: lay.by.disfrutar, protegido: d.protected ?? null, limits: !!act?.usable, short: lay.short } };
}
// "No mostrar por ahora": solo guarda qué aviso viste. Vuelve si cambia o a los 90 días
export function snooze(s, x, asOf = todayStr()) { const l = (R.cfg(s, 'moneySeen', []) || []).filter(q => q.id !== x.id && diffDays(q.date, asOf) < QUIET); R.setCfg(s, 'moneySeen', [...l, { id: x.id, date: asOf, status: x.status, y: x.benefit?.yearly ?? null }].slice(-40)); }
export const wake = (s, id = null) => R.setCfg(s, 'moneySeen', id ? (R.cfg(s, 'moneySeen', []) || []).filter(q => q.id !== id) : []);
