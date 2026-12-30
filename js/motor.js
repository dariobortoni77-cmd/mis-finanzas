// Motor de crecimiento: junta todas las oportunidades, comprueba que no usen el mismo dinero dos veces y propone UNA, hasta dos alternativas y no hacer nada.
// No calcula tasas ni límites: los toma de dinero.js, decisiones.js, riesgo.js, capas.js y reparto.js. Solo lee; nunca mueve dinero.
//
// Cómo decide, sin calificaciones inventadas:
//   1. Lo que protege va primero y no compite en pesos: pagos vencidos, deuda con intereses, fondo de emergencia, límites rotos.
//   2. Una oportunidad solo entra si cabe en dinero libre, respeta tus límites y sus datos permiten concluir.
//   3. Entre las que caben elige el conjunto con mayor beneficio neto SEGURO DE CONTAR (ya pagado o estimado con tasas), sin repetir pesos.
//   4. Lo incierto (invertir, un negocio) nunca gana por su mejor caso: se muestra aparte, con lo que puedes perder.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
import * as B from './reparto.js';
import * as D from './decisiones.js';
import * as M from './dinero.js';
import * as X from './camino.js';
import { conDestino } from './distribucion.js';
import { liquidez, amarra, DIAS } from './liquidez.js';
import * as CO from './confianza.js';
import { learned } from './preferencias.js';
const { r2, todayStr, addDays, monthOf } = C, pos = n => Math.max(0, n), sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), uniq = l => [...new Set(l.filter(Boolean))];
const $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

export const NATURALEZA = { gasto_evitado: 'Gasto que evitas', rendimiento_extra: 'Rendimiento adicional', ahorro_extra: 'Ahorro adicional', ingreso_extra: 'Ingreso adicional', ganancia_incierta: 'Ganancia incierta', proteccion: 'Protección' };
export const CERTEZA = { hecho: 'Dato confirmado', estimado: 'Estimado con tus datos', incierto: 'Incierto: puede salir mal' };
const RANGO = { hecho: 0, estimado: 1, incierto: 2 };
export const saldo = id => 'saldo:' + id, flujo = ym => 'flujo:' + ym;
// Forma común. benefit.net: pesos de un año contra no hacer nada; null = no se sabe (nunca cero).
// uses: dinero que compromete. days: cuánto queda atado. group: solo una opción por grupo. effort en horas; null = no se sabe
export function oportunidad(x) {
  const errs = []; if (!x.id || !x.title) errs.push('Falta nombre.'); if (!NATURALEZA[x.nature]) errs.push('Falta decir qué tipo de beneficio es.'); const uses = (x.uses || []).filter(u => u.amt > 0).map(u => ({ pool: u.pool, amt: r2(u.amt) })), b = x.benefit || {}, certainty = CERTEZA[b.certainty] ? b.certainty : 'incierto';
  if (x.nature === 'ganancia_incierta' && certainty !== 'incierto') errs.push('Una ganancia incierta no puede presentarse como segura.'); if (uses.some(u => !/^(saldo:.+|flujo:\d{4}-\d\d)$/.test(u.pool || ''))) errs.push('No se sabe de dónde sale el dinero.');
  return { kind: 'otra', days: 0, group: null, needs: [], conds: [], alternatives: [], source: 'tuya', ...x, uses, capital: sum(uses, u => u.amt), now: x.now || { text: 'Todo sigue igual.' }, benefit: { gross: b.gross ?? null, tax: b.tax ?? null, cost: b.cost ?? 0, net: b.net ?? null, certainty, once: !!b.once }, risk: { loss: x.risk?.loss ?? null, why: x.risk?.why || null }, effort: { once: x.effort?.once ?? null, monthly: x.effort?.monthly ?? null }, errs };
}

// ---------- Panorama: con qué cuentas de verdad ----------
export function panorama(s, asOf = todayStr()) {
  const lay = K.layers(s, asOf), z = B.situation(s, asOf), av = C.available(s, asOf), m = D.measure(s), ah = X.ahorroMensual(s, 'neto', asOf, z.h), q = X.rendimientoHoy(s, 'neto', X.conf(s).varPct, asOf, lay), infl = R.inflation(s), l = [], add = (id, area, name, v, how, falta = null) => l.push({ id, area, name, v: falta ? null : v, how, falta });
  add('ingreso', 'ingresos', 'Ingreso típico al mes', z.income?.mid, z.income?.from === 'fijos' ? 'Tus ingresos fijos dados de alta.' : 'Mediana de tus meses completos, sin lo que llegó una sola vez.', z.income ? null : 'Registra tus ingresos.');
  add('ingresoBajo', 'ingresos', 'Tu mes más flojo', z.income?.low, 'El menor de esos meses.', z.income ? null : 'Registra tus ingresos.'); add('extra', 'ingresos', 'Ingresos de una sola vez', z.h.extra, 'Total de los meses revisados. No se cuenta con que se repitan.');
  add('gasto', 'gastos', 'Gasto típico al mes', z.h.months ? r2((z.h.need || 0) + (z.h.fun || 0)) : null, 'Indispensable más lo demás, en un mes típico.', z.h.months ? null : 'Falta un mes completo.'); add('indispensable', 'gastos', 'Indispensable al mes', z.need, 'Lo mayor entre lo que declaraste y lo que gastas.', z.need == null ? 'Faltan tus gastos indispensables.' : null);
  add('deberes', 'obligaciones', 'Mensualidades y pagos del mes', z.duties.total, 'Mensualidades sin intereses y compromisos sin cubrir.'); add('deuda', 'obligaciones', 'Deuda de tarjetas', lay.debt, 'Todo lo que debes hoy.'); add('pendiente', 'obligaciones', 'Fijos por pagar', av.pendExp, 'Lo que falta del mes y lo vencido.');
  add('capacidad', 'ahorro', 'Capacidad de ahorro al mes', ah.base, 'Mediana de ingresos que se repiten menos gastos.', ah.n ? null : ah.why); add('capacidadBaja', 'ahorro', 'En tus meses flojos', ah.cons, 'Promedio de tu mitad de meses más baja.', ah.n ? null : ah.why);
  add('neto', 'patrimonio', 'Patrimonio neto', lay.neto, 'Todo lo tuyo menos tus deudas.'); add('capital', 'patrimonio', 'Capital patrimonial', lay.patrimonio, 'Ahorro e inversiones para crecer.'); add('rinde', 'patrimonio', 'Rendimiento de hoy al año', q.y1, `Todo tu dinero junto, incluido lo que no gana nada${q.neto ? ', después de ISR' : ', antes de ISR'}.`); add('real', 'patrimonio', 'Lo que se come la inflación al año', infl == null ? null : r2(q.total * infl / 100), 'Tu dinero por la inflación registrada.', infl == null ? 'Falta la inflación.' : null);
  add('protegido', 'proteccion', 'Capital protegido', m.floor, 'El piso que elegiste conservar.', m.floor == null ? lay.dist.missing[0] || 'Falta tu capital de referencia.' : null); add('liquido', 'proteccion', 'Efectivo que puedes usar hoy', m.liquid, 'Sin contar plazos ni inversiones.'); add('libre', 'proteccion', 'Efectivo sin destino', m.spare, 'Lo que no es de tu fondo, metas ni pagos.'); add('fondo', 'proteccion', 'Le falta a tu fondo de emergencia', z.em.missing, 'Contra la meta que aprobaste.', z.em.target == null ? 'Aún no eliges tu fondo.' : null);
  return { asOf, rows: l, by: Object.fromEntries(l.map(x => [x.id, x.v])), falta: uniq([...z.missing, ...q.falta]), estado: z.state, z, lay, medida: m };
}

// ---------- Cuánto dinero hay de verdad en cada lugar ----------
// Efectivo sin otro destino por cuenta; en el flujo del mes, lo que queda de tus ingresos después de vivir y pagar. Nunca se suman entre sí
export function fuentes(s, p = panorama(s)) {
  // De tu cuenta de gastos, solo lo que puedes comprometer hoy sin contar ingresos que faltan. Lo aprobado para crecer sí puede ir a una opción que lo haga crecer
  const f = {}, plan = conDestino(s, p.asOf, ['crecimiento']), liq = liquidez(s, { asOf: p.asOf, z: p.z }); let hoy = r2(liq.hoy + (liq.falta > 0 ? 0 : liq.crecer));
  for (const a of s.accounts) { let v = K.freeIn(p.lay, a.id, a.block === 'cotidiano' ? ['cotidiano'] : K.FREE) - (plan[a.id] || 0); if (a.block === 'cotidiano') { v = Math.min(v, hoy); hoy = r2(hoy - pos(v)); } if (v > 0) f[saldo(a.id)] = r2(v); }
  // De lo que ahorras al mes ya están comprometidas tus mensualidades. Del mes en curso solo cuenta lo que falta por llegar: lo recibido ya está en tus saldos
  const mes = pos(r2((p.by.capacidad ?? 0) - p.z.duties.monthly)), ym = monthOf(p.asOf), once = C.extraIncome(s, p.asOf), llego = sum(C.liveTx(s).filter(t => t.kind === 'ingreso' && C.esMio(s, t) && monthOf(t.date) === ym && t.date <= p.asOf && !once.has(t.id)), t => t.amt), esteMes = Math.min(mes, pos(r2((p.z.income?.mid || 0) - llego)));
  return { de: k => (k.startsWith('flujo:') ? (k.slice(6) > ym ? mes : k.slice(6) === ym ? esteMes : 0) : f[k] || 0), saldos: f, mes, esteMes, liq, movible: pos(r2(K.spare(p.lay) - amarra(liq))) };
}

// ---------- De dónde salen ----------
const NAT = { ocioso: 'rendimiento_extra', mejora: 'rendimiento_extra', vence: 'rendimiento_extra', comision: 'gasto_evitado', riesgo: 'proteccion', dato: 'proteccion' };
export function deMiDinero(s, asOf = todayStr(), r = M.myMoney(s, { asOf })) {
  const toOp = (x, listo) => { const prot = x.area === 'riesgo' || x.first && !x.benefit, b = x.benefit, dias = Math.max(0, ...(x.moves || []).map(v => s.accounts.find(a => a.id === v.to)?.termDays || (s.wealth?.products || []).find(q => q.id === v.to)?.termDays || 0));
    return oportunidad({ id: 'dinero:' + x.id, ref: x.id, source: 'Mi dinero', title: x.title, kind: x.area, nature: prot ? 'proteccion' : NAT[x.area] || 'rendimiento_extra', days: dias, uses: (x.moves || []).map(v => ({ pool: saldo(v.from), amt: v.amt })), now: { text: x.keepIt || 'Todo sigue igual.' }, benefit: { gross: b?.gross ?? null, tax: b?.tax ?? null, cost: b?.cost ?? 0, net: b ? b.yearly : null, certainty: x.grade === 'confirmada' ? 'hecho' : 'estimado' }, risk: { loss: null, why: x.risks?.[0] || null }, needs: M.datosDe(s, x.moves), hecho: x.moves?.length === 1 ? { from: x.moves[0].from, to: x.moves[0].to, amt: x.moves[0].amt } : null, pendiente: x.needs || [], conds: [...(x.guess || []), ...(x.risks || [])], todo: x.todo || [], due: x.due, lista: listo, soloDato: x.area === 'dato' || !b && !prot && x.trust?.level !== 'bloqueada', urgente: !!x.first || x.id === 'limite:emergencia', antesIsr: !!b && !b.afterTax, desde: x.due && x.moves?.length ? addDays(x.due, 1) : null }); };
  return [...r.hoy.map(x => toOp(x, true)), ...r.vigilar.map(x => toOp(x, false))];
}
// Pagar lo que vence y juntar tu fondo no "ganan" pesos: evitan un problema. Van antes que cualquier rendimiento
export function primero(s, p, asOf = todayStr()) {
  const l = [], add = x => l.push(oportunidad({ nature: 'proteccion', source: 'Protección', urgente: true, lista: true, ...x })), tarde = C.overdueRecurring(s, asOf);
  if (tarde.length) add({ id: 'vencidos', title: `Tienes ${$(sum(tarde, x => x.amt))} en pagos vencidos`, why: tarde.slice(0, 3).map(x => `${x.r.name} (${x.date})`).join(', '), todo: ['Págalos o márcalos como resueltos antes de mover dinero a otra cosa.'], kind: 'pago' });
  for (const a of s.accounts) if (a.type === 'credito' && !C.delNegocio(a) && !a.archived) { const o = C.cardOverdue(s, a.id, asOf); if (o) add({ id: 'tarjeta:' + a.id, title: `${a.name}: ${$(o.amt)} vencidos desde el ${o.since}`, why: 'Una tarjeta vencida cobra intereses y moratorios; casi ninguna inversión paga más que eso.', todo: ['Paga lo vencido primero.'], kind: 'pago' }); }
  for (const x of p.lay.short) if (x.purpose === 'compromiso') add({ id: 'compromiso:' + x.name, title: `Faltan ${$(x.missing)} para ${x.name}`, why: 'Ya lo comprometiste.', todo: ['Cúbrelo con tus próximos ingresos o cambia de cuenta el dinero.'], kind: 'pago' });
  if (p.z.em.missing > 0) add({ id: 'fondo', title: `A tu fondo de emergencia le faltan ${$(p.z.em.missing)}`, why: `Tienes ${$(p.z.em.has)} de ${$(p.z.em.target)}. Mientras tanto no se proponen inversiones con riesgo.`, todo: ['Destínale parte de cada ingreso.'], kind: 'fondo' });
  return l;
}
// Una decisión con riesgo pasa por el simulador de siempre: él dice cuánto cabe y si tiene sentido
export function deDecision(s, d, extra = {}) {
  const r = D.simulate(s, d), b = r.versus?.rows?.find(x => x.name === 'Base'), p = r.versus?.rows?.find(x => x.name === 'Pesimista'), años = r.versus?.years || 1, tope = r.max?.amount, v = r.sense?.verdict;
  return oportunidad({ source: 'Tu idea', kind: d.type, nature: 'ganancia_incierta', title: D.TYPES[d.type], days: Math.round((d.years || 1) * 365), ...extra, id: extra.id || 'idea:' + (d.id || d.ticker || d.type), uses: [{ pool: saldo(d.from), amt: d.amt }], now: { text: `Dejarlo donde está: ${$(r.versus?.alt ?? d.amt)} en ${años} ${años === 1 ? 'año' : 'años'}.` }, benefit: { net: b ? r2(b.vsNothing / años) : null, cost: r.fee || 0, tax: r.tax || null, certainty: 'incierto' }, risk: { loss: p ? pos(-p.gain) : r2(d.amt), why: p ? 'Tu escenario pesimista.' : 'Sin escenario pesimista se cuenta todo el monto.' }, decision: d, veredicto: v, why: r.sense?.why?.join(' ') || r.errs.join(' '), cabe: tope ?? null, limite: r.max?.limit || r.max?.why || null, rompe: (r.broken || []).map(c => c.label), bloqueo: r.errs.length ? r.errs : tope == null ? [r.max?.why] : d.amt > tope ? [`Caben ${$(tope)}: ${r.max.limit.toLowerCase()}.`] : r.broken?.length ? [`Rompería: ${r.broken.map(c => c.label).join(', ')}.`] : [] });
}

// ---------- ¿Qué se puede hacer a la vez? ----------
export function choques(a, b, f) {
  if (a.group && a.group === b.group) return { tipo: 'excluye', why: 'Son dos versiones de lo mismo: solo puedes hacer una.' };
  for (const u of a.uses) { const w = b.uses.find(x => x.pool === u.pool); if (w && r2(u.amt + w.amt) > f.de(u.pool) + .01) return { tipo: 'mismo_dinero', pool: u.pool, why: `Las dos usan los mismos ${$(Math.min(u.amt, w.amt))}: no alcanza para ambas.` }; }
  return null;
}
const gana = o => pos(o.benefit.net ?? 0);
// Mejor conjunto compatible: prueba todas las combinaciones de las 16 mejores (poda por cota). Las que no usan dinero ni chocan entran siempre
export const TOPE = 16;
export function combina(l, f, fijas = []) {
  const ord = l.slice().sort((a, b) => gana(b) - gana(a) || a.id.localeCompare(b.id)), sobra = ord.slice(TOPE), c = ord.slice(0, TOPE), resto = []; for (let i = c.length - 1, t = 0; i >= 0; i--) resto[i] = t += gana(c[i]);
  let mejor = { v: -1, k: 0, set: [] }; const uso = {}, grupos = new Set(); const mete = (o, q) => o.uses.forEach(u => { uso[u.pool] = r2((uso[u.pool] || 0) + q * u.amt); }), cabe = o => !(o.group && grupos.has(o.group)) && Object.entries(o.uses.reduce((m, u) => ({ ...m, [u.pool]: (m[u.pool] || 0) + u.amt }), {})).every(([p, a]) => (uso[p] || 0) + a <= f.de(p) + .01);
  for (const o of fijas) { mete(o, 1); if (o.group) grupos.add(o.group); }
  const cap = set => sum(set, o => o.capital), ve = (i, v, set) => { if (v > mejor.v + .005 || Math.abs(v - mejor.v) <= .005 && (cap(set) < cap(mejor.set) - .005 || Math.abs(cap(set) - cap(mejor.set)) <= .005 && set.length < mejor.set.length)) mejor = { v, set: set.slice() }; if (i >= c.length || v + resto[i] < mejor.v - .005) return;
    const o = c[i]; if (cabe(o)) { mete(o, 1); const g = o.group && !grupos.has(o.group); if (g) grupos.add(o.group); set.push(o); ve(i + 1, v + gana(o), set); set.pop(); if (g) grupos.delete(o.group); mete(o, -1); } ve(i + 1, v, set); };
  ve(0, 0, []); return { set: mejor.set, valor: r2(mejor.v), sobra };
}

// ---------- Recomendación ----------
// extra: oportunidades de otros módulos con la misma forma. gate(needs) → { level, block, weak } dice si los datos alcanzan; prefs solo esconde lo que deja poco.
// Sin decirlos se usan confianza.js y preferencias.js: así ninguna pantalla puede olvidarse de preguntar. null los apaga (pruebas).
export function recomienda(s, { asOf = todayStr(), extra = [], ideas = R.cfg(s, 'ideas') || [], gate, prefs } = {}) {
  if (gate === undefined) { const list = CO.facts(s, { asOf }); gate = (n, o) => CO.gate(s, n, { ...o, list }); } if (prefs === undefined) prefs = learned(s, { asOf });
  const p = panorama(s, asOf), f = fuentes(s, p), min = Math.max(M.minYear(s), prefs?.minBenefit?.value ? prefs.minBenefit.value * 12 : 0), hora = R.cfg(s, 'horaValor') || null, fuera = [], di = (o, motivo, why) => fuera.push({ ...o, motivo, why2: why });
  const proteger = primero(s, p, asOf), todas = [...deMiDinero(s, asOf), ...ideas.filter(i => !i.del && i.d).map(i => deDecision(s, { ...i.d, id: i.id }, { id: 'idea:' + i.id, title: i.name || D.TYPES[i.d.type] })), ...extra.map(oportunidad)], vistos = new Set(proteger.map(o => o.id)), listas = [], inciertas = [];
  for (const o of todas) {
    if (vistos.has(o.id)) { di(o, 'repetida', 'Ya estaba en la lista.'); continue; } vistos.add(o.id);
    if (o.errs.length) { di(o, 'incompleta', o.errs.join(' ')); continue; }
    if (o.nature === 'proteccion') { if (o.ref === 'limite:emergencia' && proteger.some(x => x.id === 'fondo')) continue; if (o.lista) proteger.push(o); else di(o, 'vigilar', 'Solo hay que tenerlo presente.'); continue; }
    if (o.soloDato) { di(o, 'dato', o.pendiente?.[0] || 'Falta un dato.'); continue; }
    if (gate && o.needs.length) { const g = gate(o.needs, { asOf }); o.datos = g; if (g.level === 'bloqueada') { di(o, 'datos', g.why || 'Falta un dato importante.'); continue; } if (g.level === 'reserva' && o.benefit.certainty === 'hecho') o.benefit.certainty = 'estimado'; }
    // Sin saber el impuesto la cifra es bruta: compararla con otra neta sería suponer que no pagas nada
    if (o.antesIsr && o.uses.length) { di(o, 'confirmar', 'Falta saber cuánto ISR te retendrían: sin eso, la ganancia parecería mayor de lo que es.'); continue; }
    if (o.benefit.net == null) { di(o, 'sin_beneficio', o.why || 'No se puede calcular cuánto dejaría.'); continue; }
    if (o.lista === false) { di(o, 'confirmar', o.pendiente?.[0] || 'Falta confirmar algo.'); continue; }
    if (o.bloqueo?.length) { di(o, 'no_cabe', o.bloqueo.filter(Boolean).join(' ')); continue; }
    if (o.desde && o.desde > asOf) { di(o, 'despues', `Conviene a partir del ${o.desde}.`); continue; }
    const mal = o.uses.find(u => sum(o.uses.filter(w => w.pool === u.pool), w => w.amt) > f.de(u.pool) + .01); if (mal) { di(o, 'dinero', `Pide ${$(mal.amt)} y ahí hay ${$(f.de(mal.pool))} sin otro destino.`); continue; }
    // Con dinero que todavía no llega no se recomienda nada hoy: queda como capacidad futura
    if (o.uses.some(u => u.pool.startsWith('flujo:'))) { di(o, 'condicionado', 'Depende de dinero que todavía no recibes.'); continue; }
    const fijo = o.days > 0 || o.benefit.certainty === 'incierto', deAhorro = sum(o.uses.filter(u => s.accounts.find(a => saldo(a.id) === u.pool)?.block !== 'cotidiano'), u => u.amt); if (fijo && amarra(f.liq) > 0 && deAhorro > f.movible + .01) { di(o, 'liquidez', `Hoy te faltan ${$(f.liq.falta)} para cubrir ${DIAS} días con dinero que ya existe: ese ahorro no conviene amarrarlo ni arriesgarlo.`); continue; }
    // El tiempo solo se cobra si dijiste cuánto vale tu hora; si no, se muestra
    const h = (o.effort.once || 0) + (o.effort.monthly || 0) * 12; o.horas = o.effort.once == null && o.effort.monthly == null ? null : h; if (hora && h) { o.tiempo = r2(h * hora); o.benefit = { ...o.benefit, antesDeTiempo: o.benefit.net, net: r2(o.benefit.net - o.tiempo) }; }
    if (o.benefit.certainty === 'incierto') { inciertas.push(o); continue; }
    if (o.benefit.net < Math.max(min, .01)) { di(o, 'poco', o.benefit.net <= 0 ? 'Cuesta más de lo que deja.' : `Deja ${$(o.benefit.net)} al año, menos que tu mínimo de ${$(min)}.`); continue; }
    listas.push(o);
  }
  const { set, valor, sobra } = combina(listas, f), dentro = new Set(set.map(o => o.id)); for (const o of sobra) if (!dentro.has(o.id)) di(o, 'tope', 'Hay otras con más beneficio.');
  // Costo de oportunidad: lo mejor que habrías podido hacer con ese mismo dinero si no eliges esta
  for (const o of listas) { const sin = combina(listas.filter(x => x !== o), f), con = combina(listas.filter(x => x !== o && !choques(o, x, f)), f, [o]); o.renuncia = pos(r2(sin.valor - con.valor)); o.ventaja = r2(gana(o) + con.valor - sin.valor); o.choca = listas.filter(x => x !== o).map(x => ({ id: x.id, title: x.title, ...choques(o, x, f) })).filter(x => x.tipo); }
  const orden = (a, b) => b.ventaja - a.ventaja || RANGO[a.benefit.certainty] - RANGO[b.benefit.certainty] || (a.horas ?? 1e9) - (b.horas ?? 1e9) || a.days - b.days || gana(b) - gana(a) || a.id.localeCompare(b.id);
  const plan = set.slice().sort(orden), otras = listas.filter(o => !dentro.has(o.id)).sort((a, b) => gana(b) - gana(a) || orden(a, b));
  // Con algo urgente, eso es lo principal: un rendimiento no compensa una deuda vencida
  const urge = proteger.filter(o => o.urgente), pago = urge.find(o => o.kind === 'pago') || urge.find(o => o.kind !== 'fondo'), principal = pago || plan[0] || urge[0] || null, compite = principal && principal.uses.length ? otras.filter(o => choques(principal, o, f)) : [];
  // Lo incierto solo puede ser alternativa si ya pasó tus límites, tiene tesis y no pone en riesgo más de lo que espera ganar
  const estudiar = inciertas.map(o => ({ ...o, apta: !urge.length && o.benefit.net > 0 && (o.veredicto == null ? o.risk.loss != null && o.risk.loss <= pos(o.benefit.net) * Math.max(1, o.days / 365) : o.veredicto === 'estudiar') })).sort((a, b) => b.apta - a.apta || (a.risk.loss ?? 1e15) - (b.risk.loss ?? 1e15) || a.id.localeCompare(b.id));
  const alt = [...compite, ...plan.filter(o => o !== principal), ...estudiar.filter(o => o.apta), ...otras].filter((o, i, l) => o !== principal && l.indexOf(o) === i).slice(0, 2);
  const totales = {}; for (const o of set) for (const c of [o.nature]) totales[c] = r2((totales[c] || 0) + o.benefit.net);
  const usado = {}; for (const o of set) for (const u of o.uses) usado[u.pool] = r2((usado[u.pool] || 0) + u.amt);
  const nada = quedarse(p), que = principal ? (principal.nature === 'proteccion' ? 'proteger' : 'actuar') : estudiar.some(o => o.apta) ? 'estudiar' : fuera.some(o => ['confirmar', 'datos', 'dato', 'sin_beneficio'].includes(o.motivo)) ? 'confirmar' : p.estado === 'sin_datos' ? 'sin_datos' : 'nada';
  return { asOf, que, frase: FRASE[que], principal, alternativas: alt, nada, plan, totales, valor, usado, libre: f, estudiar, proteger, fuera, panorama: p, minimo: min, sinMinimo: !(min > 0), antesIsr: set.some(o => o.antesIsr) };
}
export const FRASE = { proteger: 'Primero protege lo que ya tienes.', actuar: 'Hay algo que vale la pena.', estudiar: 'Nada seguro que mejorar. Hay una idea para estudiar con calma.', confirmar: 'Todavía no puedo recomendarte nada: falta confirmar datos.', sin_datos: 'Falta información para recomendarte algo.', nada: 'Ninguna opción es suficientemente buena. Lo mejor hoy es no cambiar nada.' };
// La situación actual también es una opción, con sus números
export function quedarse(p) { const y = p.by.rinde, i = p.by.real; return { title: 'Mantener todo como está', text: `En un año tu dinero generaría unos ${$(y || 0)}${i == null ? '' : ` y la inflación le quitaría unos ${$(i)}: ${y >= i ? 'conservarías su valor' : `perderías unos ${$(r2(i - y))} de poder de compra`}`}.`, yearly: y, real: i == null ? null : r2(y - i) }; }
// Ideas tuyas guardadas para compararlas con lo demás. No son inversiones ni movimientos
export function guardaIdea(s, x, id = null) { const l = R.cfg(s, 'ideas') || [], q = { id: id || C.uid(), name: (x.name || '').trim() || 'Idea', d: x.d, at: todayStr() }; if (!D.TYPES[x.d?.type] || !(x.d.amt > 0)) return { errs: ['Falta el tipo o el monto.'] }; R.setCfg(s, 'ideas', l.some(i => i.id === id) ? l.map(i => (i.id === id ? q : i)) : [...l, q]); return { errs: [], idea: q }; }
export const quitaIdea = (s, id) => R.setCfg(s, 'ideas', (R.cfg(s, 'ideas') || []).filter(i => i.id !== id));

// ---------- ¿Se cumplió? ----------
// Beneficio realizado de una propuesta, solo con lo registrado. Comprobado: intereses cobrados en la cuenta destino o comisiones que dejaste de pagar.
// Lo que no se puede separar del resto de la cuenta devuelve null: no se adivina
export function medir(s, prop, desde, hasta = todayStr()) {
  const no = why => ({ net: null, cost: null, tax: null, how: 'estimado', why }), dias = C.diffDays(desde, hasta); if (!(dias > 0)) return no('Todavía no pasa tiempo suficiente.');
  if (prop.nature === 'rendimiento_extra' && prop.hecho?.to && prop.hecho.amt > 0) {
    const { to, from, amt } = prop.hecho, tx = C.liveTx(s).filter(t => t.date > desde && t.date <= hasta), int = sum(tx.filter(t => t.kind === 'rendimiento' && t.acc === to), t => t.amt), isr = -sum(tx.filter(t => t.kind === 'ajuste' && t.sub === 'isr' && t.acc === to), t => t.amt); if (!(int > 0)) return no('No has registrado intereses en esa cuenta.');
    let saldoDia = 0, n = 0; for (let d = desde; d < hasta; d = addDays(d, 7)) { saldoDia += pos((C.balances(s, d)[to] || 0) - sum(tx.filter(t => t.acc === to && t.date <= d && (t.kind === 'rendimiento' || (t.kind === 'ajuste' && t.sub === 'isr'))), t => t.amt)); n++; } const medio = saldoDia / n, parte = medio > 0 ? Math.min(1, amt / medio) : 0, a = s.accounts.find(x => x.id === from); if (from && (!a || a.type === 'ahorro' && C.rateAt(a, desde) == null)) return no('No se sabe cuánto ganaba ese dinero donde estaba.'); const tasa = a ? C.rateAt(a, desde) || 0 : 0, antes = r2(amt * tasa / 100 * dias / 365);
    return { net: r2((int - isr) * parte - antes), gross: r2(int * parte), tax: r2(isr * parte), cost: 0, how: parte > .999 && !tasa ? 'comprobado' : 'estimado', why: parte < .999 ? `Tu movimiento es ${Math.round(parte * 100)}% del saldo de esa cuenta: se le asigna esa parte de los intereses.` : 'Intereses registrados menos lo que ganaba donde estaba.' };
  }
  if (prop.nature === 'gasto_evitado' && prop.hecho?.acc) { const paga = (a, b) => -sum(C.liveTx(s).filter(t => t.kind === 'ajuste' && t.sub === 'comision_cta' && t.acc === prop.hecho.acc && t.date > a && t.date <= b), t => t.amt), antes = paga(addDays(desde, -dias), desde), ya = paga(desde, hasta); return antes > 0 ? { net: r2(antes - ya), cost: 0, tax: 0, how: 'comprobado', why: `Pagaste ${$(antes)} en el periodo anterior y ${$(ya)} en este.` } : no('No hay comisiones registradas antes para comparar.'); }
  return no('Este beneficio no se puede separar con lo que está registrado.');
}
