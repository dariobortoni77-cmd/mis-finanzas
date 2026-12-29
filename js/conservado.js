// Ahorro realmente conservado: de cada reparto que aprobaste, cuánto propuso Norte, cuánto aprobaste, cuánto moviste de verdad, cuánto regresó y cuánto
// seguía ahí a los 7, 30 y 90 días. Solo lee movimientos registrados; no cambia planes, límites ni saldos.
//
// El dinero no tiene nombre: si sacas $500 de una cuenta con ahorro viejo y nuevo, nadie sabe cuál salió. Por eso cada cifra tiene dos lecturas:
//   min (prudente): lo que sale es lo último que entró; volver a meter lo que sacaste es reponer, no ahorrar; lo que no se sabe a dónde fue, cuenta como salida.
//   max (amplia): lo que sale es primero el ahorro que ya tenías; cada depósito que coincide con tu plan cuenta; lo que no se sabe no se supone gastado.
// Si las dos coinciden, es un dato. Si no, se muestra el rango. Mover entre cuentas del mismo tipo, o de ahorro a inversión, nunca es ahorro nuevo.
import * as C from './core.js';
import * as K from './capas.js';
const { r2, todayStr, addDays, diffDays, monthOf } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), min = Math.min;
export const AHORRAR = ['emergencias', 'metas', 'oportunidades', 'crecimiento'];
export const PLAZOS = [7, 30, 90];
const REPONER = 30;  // días en que volver a meter lo que sacaste se considera reponer
const VIGENTE = 92;  // días en que un depósito todavía puede ser el de ese plan, igual que en el reparto
const GUARDA = b => b === 'ahorro' || b === 'patrimonio';
const HACIA = { ahorro: ['emergencias', 'metas', 'oportunidades'], patrimonio: ['crecimiento', 'oportunidades', 'emergencias'] };

// ---------- Planes aprobados ----------
export function planes(s, asOf = todayStr()) {
  const vivos = new Map(C.liveTx(s).map(t => [t.id, t]));
  return Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('dist:') && x?.v).map(([k, x]) => ({ id: k.slice(5), ...x.v, tx: vivos.get(k.slice(5)) })).filter(p => p.tx && r2(p.tx.amt) === p.amt && p.tx.date <= asOf)
    .map(p => ({ id: p.id, date: p.tx.date, acc: p.tx.acc, ts: p.tx.ts || 0, amt: p.amt, prop: p.prop || null, rows: p.rows, propuesto: p.prop ? sum(AHORRAR, k => p.prop[k]) : null, aprobado: sum(AHORRAR, k => p.rows[k]) })).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts || a.id.localeCompare(b.id));
}
// Lo que entra y sale de tus cuentas de ahorro e inversión, sin contar lo que ganan ni lo que cobran por tenerlas
function flujos(s, asOf) {
  const out = []; for (const t of C.liveTx(s)) {
    if (t.date > asOf) continue; const a = C.blockOf(s, t.acc), b = t.to ? C.blockOf(s, t.to) : null, base = { id: t.id, date: t.date, ts: t.ts || 0, acc: t.acc, to: t.to };
    if (t.kind === 'transfer') { if (GUARDA(b) && !GUARDA(a)) out.push({ ...base, x: t.amt, a: b, dudoso: a !== 'cotidiano' }); else if (GUARDA(a) && !GUARDA(b)) out.push(t.sub === 'retiro_rend' ? { ...base, x: 0, rend: t.amt, de: a } : { ...base, x: -t.amt, de: a, incierto: b !== 'cotidiano' }); } // sacar lo ganado no baja tu ahorro, pero regresarlo tampoco es ahorro nuevo
    else if (!GUARDA(a) || t.cur === 'USD') continue;
    else if (t.kind === 'gasto') out.push({ ...base, x: -t.amt, de: a }); else if (t.kind === 'reembolso') out.push({ ...base, x: t.amt, a, repone: true });
    else if (t.kind === 'ingreso') out.push({ ...base, x: t.amt, a, directo: true });
    else if (t.kind === 'ajuste' && !t.sub && t.amt < 0) out.push({ ...base, x: t.amt, de: a, incierto: true }); // el saldo bajó y nadie sabe por qué
  }
  return out.sort((p, q) => p.date.localeCompare(q.date) || p.ts - q.ts || p.id.localeCompare(q.id));
}

// ---------- Una lectura ----------
// lote: { plan, date, amt, hist: [[fecha, queda]] }. Los movimientos se siguen en orden y cada peso vive en un solo lote
function lee(s, ps, fl, amplia) {
  const lotes = [], sacado = [], pend = ps.map(p => ({ p, falta: Object.fromEntries(AHORRAR.map(k => [k, p.rows[k] || 0])) }));
  let viejo = 0; const inicio = ps[0]?.date; const antes = inicio ? C.accountValues(s, addDays(inicio, -1)) : {}; if (inicio) viejo = pos(s.accounts.reduce((t, a) => t + (GUARDA(a.block) ? pos(antes[a.id]?.value || 0) : 0), 0));
  const pon = (plan, date, amt) => { if (amt > 0) lotes.push({ plan, date, amt: r2(amt), queda: r2(amt), hist: [[date, r2(amt)]] }); }, marca = (l, d) => { l.queda = r2(l.queda); l.hist.push([d, l.queda]); };
  for (const f of fl) {
    if (!inicio || f.date < inicio) continue;
    if (f.rend) { if (!amplia) sacado.push({ l: null, v: f.rend, date: f.date }); continue; }
    if (f.x < 0) {
      if (amplia && f.incierto) continue; let x = -f.x; if (amplia) { const v = min(viejo, x); viejo = r2(viejo - v); x = r2(x - v); }
      const orden = amplia ? [...lotes.filter(l => !l.plan), ...lotes.filter(l => l.plan)] : lotes.slice().reverse(); // amplia: primero lo que no es de ningún plan
      for (const l of orden) { if (x <= 0) break; const v = min(l.queda, x); if (!(v > 0)) continue; l.queda -= v; x = r2(x - v); marca(l, f.date); sacado.push({ l, v, date: f.date }); } if (!amplia && x > 0) sacado.push({ l: null, v: x, date: f.date }); continue; }
    let x = f.x;
    // Volver a meter lo que sacaste hace poco solo repone: los pesos regresan al lote del que salieron
    if (f.repone || !amplia && !f.directo) for (let i = sacado.length - 1; i >= 0 && x > 0; i--) { const q = sacado[i]; if (!(q.v > 0) || diffDays(q.date, f.date) > REPONER) continue; const v = min(q.v, x); q.v = r2(q.v - v); x = r2(x - v); if (q.l) { q.l.queda += v; marca(q.l, f.date); } else viejo = r2(viejo + v); }
    if (f.repone) { if (x > 0) pon(null, f.date, x); continue; }
    const da = (e, ks) => { for (const k of ks) { const v = min(x, e.falta[k] || 0); if (v > 0) { e.falta[k] = r2(e.falta[k] - v); x = r2(x - v); pon(e.p, f.date, v); } } };
    if (f.directo) { const e = pend.find(e => e.p.id === f.id); if (e) da(e, AHORRAR); } // llegó directo a tu ahorro: ya está ahí
    else if (amplia || !f.dudoso) for (const e of pend.slice().reverse()) { /* primero el plan más reciente */ if (x <= 0) break; if (e.p.date > f.date || e.p.date === f.date && e.p.ts > f.ts || diffDays(e.p.date, f.date) > VIGENTE || !amplia && e.p.acc !== f.acc) continue; da(e, HACIA[f.a]); }
    if (x > 0) pon(null, f.date, x);
  }
  return lotes;
}
const enFecha = (l, d) => { let v = 0; for (const [f, q] of l.hist) if (f <= d) v = q; return v; };

// ---------- Resumen ----------
// Cada cifra es { min, max }; firme cuando coinciden
const par = (a, b) => ({ min: r2(min(a, b)), max: r2(Math.max(a, b)), firme: Math.abs(a - b) < .01 });
export function conservado(s, { asOf = todayStr() } = {}) {
  const ps = planes(s, asOf), fl = flujos(s, asOf), L = [lee(s, ps, fl, false), lee(s, ps, fl, true)], fondos = { emergencias: 'emergencia', oportunidades: 'oportunidad' };
  const rows = ps.map(p => {
    const [m, x] = L.map(l => l.filter(q => q.plan?.id === p.id)), notas = [];
    // Apartarlo dentro de tu cuenta de gastos es una etiqueta: no se puede ver si se quedó ahí
    const marcado = C.blockOf(s, p.acc) === 'cotidiano' ? sum(Object.keys(fondos).filter(k => p.rows[k] > 0 && K.plans(s).some(q => q.kind === fondos[k] && q.acc === p.acc)), k => p.rows[k]) : 0, realizado = par(sum(m, l => l.amt), min(p.aprobado, r2(sum(x, l => l.amt) + marcado)));
    const queda = par(sum(m, l => l.queda), min(p.aprobado, r2(sum(x, l => l.queda) + marcado))), retirado = par(r2(sum(m, l => l.amt) - sum(m, l => l.queda)), r2(sum(x, l => l.amt) - sum(x, l => l.queda)));
    const plazos = PLAZOS.map(d => { const [a, b] = [m, x].map(l => l.filter(q => addDays(q.date, d) <= asOf)); const base = par(sum(a, l => l.amt), sum(b, l => l.amt)); return { d, base, queda: a.length || b.length ? par(sum(a, l => enFecha(l, addDays(l.date, d))), sum(b, l => enFecha(l, addDays(l.date, d)))) : null }; });
    if (marcado) notas.push('Una parte está apartada dentro de tu cuenta de gastos: no se puede ver si sigue completa.'); if (!realizado.firme && !marcado) notas.push('Hubo retiros cercanos o salió de otra cuenta: no se puede asegurar que todo sea ahorro nuevo.'); if (!queda.firme && realizado.firme) notas.push('No se sabe si lo que sacaste era de este plan o de lo que ya tenías.');
    const dias = diffDays(p.date, asOf); return { ...p, realizado, queda, retirado, plazos, porMover: pos(r2(p.aprobado - realizado.max)), dias, notas, estado: !(p.aprobado > 0) ? 'sin_ahorro' : realizado.max <= 0 ? (dias > 30 ? 'no_se_movio' : 'pendiente') : queda.max < realizado.max - .01 ? 'regreso_parte' : realizado.max < p.aprobado - .01 ? 'parcial' : 'cumplido' };
  });
  const t = f => par(sum(rows, r => f(r).min), sum(rows, r => f(r).max)), con = rows.filter(r => r.propuesto != null);
  return { asOf, rows, total: { propuesto: con.length === rows.length ? sum(rows, r => r.propuesto) : null, aprobado: sum(rows, r => r.aprobado), realizado: t(r => r.realizado), retirado: t(r => r.retirado), queda: t(r => r.queda), plazos: PLAZOS.map((d, i) => { const l = rows.filter(r => r.plazos[i].queda); return { d, n: l.length, base: par(sum(l, r => r.plazos[i].base.min), sum(l, r => r.plazos[i].base.max)), queda: l.length ? par(sum(l, r => r.plazos[i].queda.min), sum(l, r => r.plazos[i].queda.max)) : null }; }) }, exigencia: exigencia(rows) };
}
// Ahorro nuevo de un periodo: lo que entró a ahorro e inversión menos lo que salió. Lo que repone un retiro anterior solo cuenta en la lectura amplia
export function nuevo(s, desde, hasta) {
  const l = flujos(s, hasta), dentro = l.filter(f => f.date >= desde), entra = sum(dentro.filter(f => f.x > 0 && !f.repone), f => f.x), sale = -sum(dentro.filter(f => f.x < 0), f => f.x), dudosa = -sum(dentro.filter(f => f.x < 0 && f.incierto), f => f.x), reembolso = sum(dentro.filter(f => f.repone), f => f.x), ajeno = sum(dentro.filter(f => f.dudoso), f => f.x);
  const antes = r2(pos(-sum(l.filter(f => f.date < desde && f.date >= addDays(desde, -REPONER)), f => f.x)) + sum(l.filter(f => f.rend && f.date >= addDays(desde, -REPONER)), f => f.rend)), neto = r2(entra + reembolso - sale), p = par(neto > 0 ? pos(r2(neto - antes - ajeno)) : neto, r2(neto + dudosa));
  return { ...p, entra: r2(entra + reembolso), sale, repone: neto > 0 ? min(antes, neto) : 0, nota: p.firme ? null : [antes > 0 && neto > 0 ? 'Una parte puede ser dinero que habías sacado en los 30 días anteriores.' : '', dudosa ? 'Salió dinero sin destino conocido.' : '', ajeno ? 'Una parte vino de una cuenta que no es de tus gastos.' : ''].filter(Boolean).join(' ') || null };
}

// ---------- ¿Te estoy pidiendo demasiado? ----------
// Compara lo aprobado con lo que seguía ahí a los 30 días, en la lectura que más te favorece. Solo avisa: tus límites y tus metas no cambian
export const MINIMOS = 4; // con menos planes de más de un mes no se saca una conclusión
const medio = l => { const a = l.slice().sort((x, y) => x - y), n = a.length; return n ? (n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; };
export function exigencia(rows) {
  const l = rows.filter(r => r.dias >= 37 && r.aprobado > 0 && r.plazos[1].base.max >= r.realizado.max - .01).slice(-12).map(r => ({ r, pide: r.aprobado / r.amt, dejo: r.plazos[1].queda ? r.plazos[1].queda.max / r.amt : 0 })), n = l.length; if (n < MINIMOS) return { nivel: 'sin_evidencia', n, text: `Faltan ${MINIMOS - n} ${MINIMOS - n === 1 ? 'plan' : 'planes'} de más de un mes para saber si te pido demasiado.` };
  const corto = l.filter(x => x.dejo < x.pide - .005), pide = medio(l.map(x => x.pide)), dejo = medio(l.map(x => x.dejo)), nunca = corto.filter(x => !(x.r.realizado.max > 0)).length, volvio = corto.filter(x => x.r.retirado.max > 0).length, mil = v => '$' + Math.round(v * 1000).toLocaleString('es-MX');
  const recorta = rows.filter(r => r.propuesto > 0 && r.aprobado < r.propuesto - .01).length, conProp = rows.filter(r => r.propuesto > 0).length, recortas = conProp >= MINIMOS && recorta > conProp / 2 ? `En ${recorta} de ${conProp} planes aprobaste menos ahorro del que propuse.` : null;
  if (corto.length > n / 2) return { nivel: 'exigente', n, corto: corto.length, pide, dejo, recortas, text: `En ${corto.length} de tus últimos ${n} planes no se conservó todo lo aprobado. De cada $1,000 apruebas ahorrar ${mil(pide)} y al mes quedan unos ${mil(dejo)}.`, causa: volvio >= nunca && volvio ? 'Casi siempre lo moviste y después lo sacaste: quizá el plan deja muy poco para tus gastos.' : nunca ? 'Casi siempre no llegaste a moverlo: quizá conviene hacerlo el mismo día o aprobar menos.' : 'Moviste menos de lo aprobado.', opciones: ['Aprobar un monto más cercano a lo que sí conservas.', 'Revisar qué gastos lo regresan, si prefieres mantener la meta.', 'No cambiar nada: tus límites y metas siguen igual hasta que tú los edites.'] };
  return { nivel: 'adecuado', n, corto: corto.length, pide, dejo, recortas, text: `En ${n - corto.length} de tus últimos ${n} planes conservaste lo aprobado al menos un mes.` };
}
