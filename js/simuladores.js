// Simuladores personales: ¿me lo puedo permitir?, ¿conviene este negocio? y mi futuro. Todo es imaginario: nada se guarda ni cambia un saldo.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as D from './decisiones.js';
import * as X from './camino.js';
import { canIBuy } from './insights.js';
import { proyecta, mensual, enTexto } from './tiempo.js';
import { duties } from './reparto.js';
import { conDestino } from './distribucion.js';
const { r2, todayStr, monthOf } = C, pos = n => Math.max(0, n), sum = (l, f = x => x) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), $ = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// ---------- A. ¿Me lo puedo permitir? ----------
// Mensualidad fija de un crédito. tasa: % anual que TÚ escribes, ya con IVA si aplica
export const mensualidad = (amt, tasa, n) => { const i = tasa / 1200; return i > 0 ? amt * i / (1 - Math.pow(1 + i, -n)) : amt / n; };
const metaDe = (s, z) => { const l = X.metas(s, z).filter(m => !m.why && !m.falta); return l.find(m => !m.hito) || l[0] || null; };
// x: { name, amt, aparte (gastos extra del viaje o evento), msi: meses, credito: { tasa, meses, comision }, fecha, regresa (lo que recuperas) }
export function permitir(s, x, { asOf = todayStr() } = {}) {
  const amt = r2((x.amt || 0) + (x.aparte || 0) - (x.regresa || 0)); if (!(x.amt > 0) || !(amt > 0)) return { errs: ['Escribe cuánto cuesta.'] };
  const z = X.supuestos(s, { asOf }), b = canIBuy(s, amt, asOf), meta = metaDe(s, z), mes = z.esc.base.monthly, av = b.av, ops = [], h = [12, 60, 120], sin = proyecta({ ...X.entrada(z), months: 120 });
  const op = (id, name, flujo, o = {}) => { const costo = r2(o.costo || 0), con = proyecta({ ...X.entrada(z, 'base', flujo), months: 120 }), e = meta ? X.efecto(z, flujo, meta) : null; ops.push({ id, name, costo, total: r2(amt + costo), futuro: h.map(m => ({ m, menos: r2(sin[m].v - con[m].v) })), retraso: e, ok: true, why: [], ...o }); return ops.at(-1); };
  const hoy = { once: [{ m: 0, amt: -amt }] }, prov = (id, max, name) => { const o = op(id, name, hoy, { max }); if (amt > max) { o.ok = false; o.why.push(`Ahí hay ${$(max)} sin otro destino: faltan ${$(amt - max)}.`); } return o; };
  const plan = conDestino(s, asOf), yaDado = sum(Object.entries(plan).filter(([id]) => C.blockOf(s, id) === 'cotidiano'), e => e[1]), msiMes = duties(s, asOf).next, msiYa = msiMes[0] || 0, mesLibre = r2(mes - msiYa), junta = () => { let t = 0; for (let n = 1; n <= 720; n++) { t += pos(mes - (msiMes[n - 1] || 0)); if (t >= amt - .005) return n; } return 0; };
  const d = prov('diario', pos(r2(Math.min(av.now, av.projected) - yaDado)), 'Con tu dinero de gastos'); if (d.ok && b.state === 'ajustar') d.why.push(b.lines[0]); const a = prov('ahorro', b.ahorro, 'Con tu ahorro sin destino');
  // Tu capital patrimonial nunca se ofrece como si nada: pasa por tus límites y se dice qué rompe
  const src = s.accounts.filter(q => q.block === 'patrimonio' && q.type !== 'inversion' && !q.archived && q.liq !== 'congelada').map(q => ({ q, v: C.balances(s, asOf)[q.id] || 0 })).sort((p, q) => q.v - p.v)[0];
  if (src?.v >= amt) { const r = D.simulate(s, { type: 'gasto', from: src.q.id, amt, name: x.name }), o = op('capital', 'Con tu capital', hoy, { max: r.max?.amount ?? null }); o.ok = !r.errs.length && !r.broken.length && (r.max?.amount == null || r.max.amount >= amt); o.why.push(...r.errs, ...(r.broken || []).map(c => `Rompería tu límite: ${c.label}.`), ...(r.max?.amount != null && r.max.amount < amt ? [`Según tus límites caben ${$(r.max.amount)}.`] : []), 'Es dinero que hoy trabaja para ti.'); }
  if (mes > 0 && junta()) { const n = junta(); op('juntar', `Juntarlo en ${n} ${n === 1 ? 'mes' : 'meses'}`, { once: [{ m: n, amt: -amt }] }, { meses: n }).why.push(`Usa todo lo que te queda cada mes${msiYa ? `, ya sin ${$(msiYa)} de otras mensualidades` : ''}: ${$(pos(mesLibre))} al mes por ahora. Mientras tanto no avanzas en lo demás.`); }
  const paga = (id, name, n, cuota, costo, extra = {}) => { const o = op(id, name, { monthlyFn: m => (m <= n ? -cuota : 0), ...extra }, { costo, meses: n, cuota: r2(cuota) }); const ya = msiYa > 0 ? ` (ya descontados ${$(msiYa)} de otras mensualidades)` : ''; if (cuota > pos(mesLibre)) { o.ok = false; o.why.push(`Pagarías ${$(cuota)} al mes y te quedan ${$(mesLibre)}${ya}: tendrías que recortar ${$(cuota - pos(mesLibre))}.`); } else o.why.push(`Te compromete ${$(cuota)} al mes: ${Math.round(cuota / mesLibre * 100)}% de lo que te queda${ya}.`); return o; };
  // Los gastos aparte (comida, transporte) casi nunca entran a meses: se pagan de contado
  const contado = r2((x.aparte || 0) - (x.regresa || 0)), tengo = r2(Math.max(d.max, a.max)); if (x.msi > 1) { const o = paga('msi', `${x.msi} meses sin intereses`, x.msi, x.amt / x.msi, 0, contado ? { once: [{ m: 0, amt: -contado }] } : {}); if (contado > 0) { o.why.push(`Aparte necesitas ${$(contado)} de contado.`); if (contado > tengo) { o.ok = false; o.why.push(`Ahora tienes ${$(tengo)} sin otro destino.`); } } o.why.push('Sin costo solo si pagas completo cada mes. Pregunta si hay descuento de contado.'); }
  if (x.credito?.meses > 0 && x.credito.tasa != null) { const n = x.credito.meses, k = mensualidad(amt, x.credito.tasa, n), com = x.credito.comision || 0; paga('credito', `Crédito a ${n} meses`, n, k, r2(k * n - amt + com), com ? { once: [{ m: 0, amt: -com }] } : {}).why.push(`Pagarías ${$(k * n - amt + com)} de más.`); }
  const vale = ops.filter(o => o.ok).sort((p, q) => p.costo - q.costo || (p.futuro[1].menos - q.futuro[1].menos) || p.id.localeCompare(q.id)), nada = { name: 'No comprarlo', text: `Ese dinero valdría ${$(sin[60].v - proyecta({ ...X.entrada(z, 'base', hoy), months: 60 })[60].v)} en 5 años con tu rendimiento de hoy.` };
  const falta = z.nivel !== 'completo' ? z.falta : [], estado = b.state === 'comodo' ? 'si' : vale.some(o => ['diario', 'ahorro', 'msi'].includes(o.id)) ? 'ajustando' : vale.length ? 'esperando' : 'no';
  return { errs: [], amt, estado, titulo: { si: 'Sí, cómodamente', ajustando: 'Sí, pero ajustando algo', esperando: 'Hoy no conviene; con un plan sí', no: 'Hoy no' }[estado], ops, opciones: vale, meta, nada, hoy: b, nivel: z.nivel, falta, aviso: X.AVISO };
}

// ---------- B. ¿Conviene este negocio? ----------
// Solo evalúa una idea con los números que escribes. No lee ni toca ningún negocio que ya tengas.
// x: { name, inversion, capital (de trabajo), precio, variable (costo por venta), fijos (al mes), unidades: { cons, base, fav } al mes, crecer: meses para llegar a esas ventas,
//      meses: horizonte, horas (al mes), horaValor, impuestoPct (sobre utilidad), recupera (% del capital de trabajo al cerrar), residual }
export function negocio(x, { tasaAlterna = 0, neta = true, libre = null } = {}) {
  const errs = [], N = x.meses || 24, margen = r2((x.precio || 0) - (x.variable || 0)); for (const [k, n] of [['precio', 'el precio de venta'], ['unidades', 'cuántas ventas esperas']]) if (k === 'unidades' ? !(x.unidades?.base >= 0) : !(x[k] > 0)) errs.push(`Falta ${n}.`); if (!(x.inversion >= 0)) errs.push('Falta la inversión inicial.'); for (const k of ['variable', 'fijos', 'capital', 'horas']) if (x[k] < 0) errs.push('No puede haber montos negativos.'); if (errs.length) return { errs };
  const T = r2((x.inversion || 0) + (x.capital || 0)), falta = [], tx = (x.impuestoPct || 0) / 100, i = mensual(tasaAlterna), alterna = r2(T * Math.pow(1 + i, N));
  if (x.impuestoPct == null) falta.push('Los impuestos: el resultado va antes de pagarlos.'); if (x.horas == null) falta.push('Cuántas horas al mes te pediría.'); if (x.unidades.cons == null) falta.push('Un escenario conservador de ventas.'); if (x.capital == null) falta.push('El capital de trabajo: inventario y efectivo para operar.'); if (x.capital > 0 && x.recupera == null) falta.push('Cuánto del capital de trabajo recuperarías al cerrar: se cuenta como perdido.');
  // El impuesto se cobra sobre la utilidad acumulada, cuando ya recuperaste lo gastado
  const corre = (u, tarde = 0) => { let caja = -T, min = caja, acum = -(x.inversion || 0), rec = null, fin = 0, neto = 0; const ut = []; for (let m = 1; m <= N; m++) { const k = m <= tarde ? 0 : x.crecer > 1 ? Math.min(1, (m - tarde) / x.crecer) : 1, op = margen * u * k - (x.fijos || 0), a0 = pos(acum); acum += op; const imp = (pos(acum) - a0) * tx, f = op - imp; caja += f; neto += f; min = Math.min(min, caja); fin = fin * (1 + i) + f; ut.push(r2(f)); if (rec == null && caja >= -.005) rec = m; } // Vender lo que quede también es utilidad y paga impuesto. El capital de trabajo perdido no se resta del impuesto: es lo prudente
    const cierre = (x.capital || 0) * (x.recupera ?? 0) / 100 + (x.residual || 0) - (pos(acum + (x.residual || 0)) - pos(acum)) * tx; return { mensual: r2(margen * u - (x.fijos || 0)), ganancia: r2(caja + cierre), final: r2(fin + cierre), vsAlterna: r2(fin + cierre - alterna), recupera: rec, necesita: r2(-min), roi: T > 0 ? (caja + cierre) / T * 100 : null, ut }; };
  const esc = {}; for (const [k, n] of [['cons', 'Conservador'], ['base', 'Base'], ['fav', 'Favorable']]) if (x.unidades[k] != null) esc[k] = { name: n, u: x.unidades[k], ...corre(x.unidades[k]) };
  const B = esc.base, h = x.horas > 0 ? r2(x.horas * N) : null, eq = margen > 0 ? (x.fijos || 0) / margen : null, sirve = u => corre(u).vsAlterna >= 0; let umbral = null; if (margen > 0) { let lo = 0, hi = Math.max(1, x.unidades.base, x.unidades.fav || 0) * 64; if (sirve(hi)) { for (let j = 0; j < 60; j++) { const c = (lo + hi) / 2; if (sirve(c)) hi = c; else lo = c; } umbral = hi; } }
  // Casos adversos: son pruebas, no pronósticos
  const adversos = [{ name: 'No vendes nada', ...corre(0) }, { name: 'Las ventas llegan 3 meses tarde', ...corre(x.unidades.base, 3) }, { name: 'Vendes la mitad de lo esperado', ...corre(x.unidades.base / 2) }];
  const tiempo = h && x.horaValor > 0 ? r2(h * x.horaValor) : null, why = [], peor = esc.cons || adversos[2];
  if (margen <= 0) why.push('Cada venta pierde dinero o no deja nada: vender más no lo arregla.'); if (libre != null && B.necesita > libre) why.push(`Necesitarías ${$(B.necesita)} y tienes ${$(libre)} sin otro destino.`); if (B.vsAlterna <= 0) why.push(`Con tu caso base terminarías con ${$(-B.vsAlterna)} menos que dejando el dinero donde está.`); else if (tiempo && B.vsAlterna <= tiempo) why.push(`Deja ${$(B.vsAlterna)} más, pero tu tiempo vale ${$(tiempo)}.`);
  const verdict = why.length ? 'no' : peor.vsAlterna < 0 || falta.length ? 'estudiar' : 'prometedor'; if (verdict === 'estudiar' && peor.vsAlterna < 0) why.push(`En el caso malo pierdes frente a no hacer nada: ${$(-peor.vsAlterna)}.`); if (verdict === 'prometedor') why.push('Aguanta tu caso conservador. Depende por completo de que tus ventas sean realistas: pruébalas en pequeño primero.');
  return { errs: [], total: T, meses: N, margen, margenPct: r2(margen / x.precio * 100), equilibrio: eq == null ? null : Math.ceil(eq - 1e-9), umbral: umbral == null ? null : Math.ceil(umbral - 1e-6), aguanta: umbral != null && x.unidades.base > 0 ? r2((1 - umbral / x.unidades.base) * 100) : null, esc, adversos, alterna: { final: alterna, gana: r2(alterna - T), tasa: tasaAlterna, neta }, horas: h, porHora: h ? r2(B.vsAlterna / h) : null, tiempo, verdict, why, falta, maxPerdida: r2(Math.max(B.necesita, adversos[0].necesita)) };
}
// Compara la idea con dejar el dinero donde está
export function negocioContra(s, x, from) { const a = s.accounts.find(q => q.id === from), T = (x.inversion || 0) + (x.capital || 0), o = a?.type === 'ahorro' && T > 0 ? O.fromAccount(s, a) : null, e = o ? O.earn({ ...o, held: pos(r2(o.balance - T)) }, T, 365, O.marketOf(s), todayStr()) : null; // lo que de verdad dejarías de ganar al sacar ESE dinero, con su tope
  const lay = X.supuestos(s).lay, libre = a ? sum(lay.rows.filter(r => r.acc === from && r.liquid && ['cotidiano', 'libre', 'oportunidad'].includes(r.purpose)), r => r.amt) : null; return negocio(x, { tasaAlterna: e ? (e.net ?? e.gross ?? 0) / T * 100 : 0, neta: e?.net != null, libre }); }

// ---------- C. Mi futuro ----------
// Cambios que TÚ imaginas, con la fecha que tú pongas. Sin fecha no se calcula y no se supone ninguna
// ev: [{ id, name, tipo, desde: 'AAAA-MM', meses, mensual (+ entra, − sale), unico }]
export const EVENTOS = { graduacion: 'Me gradúo', sueldo: 'Nuevo sueldo', apoyo: 'Cambia el apoyo familiar', negocio: 'Ingreso de un negocio', gasto: 'Nuevo gasto', otro: 'Otro cambio' };
export function futuro(s, ev, { asOf = todayStr(), meses = 120 } = {}) {
  const z = X.supuestos(s, { asOf }), n = d => +d.slice(0, 4) * 12 + +d.slice(5, 7), hoy = n(monthOf(asOf)), sinFecha = ev.filter(e => !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.desde || '')), avisos = [], l = ev.filter(e => !sinFecha.includes(e)).flatMap(e => { const m = n(e.desde) - hoy, quien = e.name || EVENTOS[e.tipo]; if (m >= 0) return [{ ...e, m: Math.max(1, m) }];
    // Ya empezó: lo de una sola vez y los meses que pasaron ya están en tus saldos
    const quedan = e.meses > 0 ? e.meses + m : null; if (!e.mensual || quedan != null && quedan <= 0) { avisos.push(`"${quien}" ya pasó: está en tus saldos y no se cuenta otra vez.`); return []; } avisos.push(`"${quien}" ya empezó: si ya aparece en tus meses registrados, se estaría contando dos veces.`); return [{ ...e, unico: 0, m: 1, ...(quedan ? { meses: quedan } : {}) }]; });
  const cambio = { monthlyFn: m => sum(l.filter(e => e.mensual && m >= e.m && (!(e.meses > 0) || m < e.m + e.meses)), e => e.mensual), once: l.filter(e => e.unico).map(e => ({ m: e.m, amt: e.unico })) }, esc = {}, meta = metaDe(s, z);
  for (const k of Object.keys(X.ESCENARIOS)) { const a = proyecta({ ...X.entrada(z, k), months: meses }), b = proyecta({ ...X.entrada(z, k, cambio), months: meses }); esc[k] = { name: X.ESCENARIOS[k], sin: a.at(-1), con: b.at(-1), dif: r2(b.at(-1).v - a.at(-1).v), falta: b.at(-1).falta, seAcaba: b.find(p => p.falta > 0)?.m ?? null, linea: b }; }
  const ritmo = [...new Set([1, ...l.map(e => e.m), ...l.filter(e => e.meses > 0).map(e => e.m + e.meses)])].filter(m => m <= meses).sort((a, b) => a - b).map(m => ({ m, fecha: X.fechaEn(asOf, m), alMes: r2(z.esc.base.monthly + cambio.monthlyFn(m)) }));
  for (const r of ritmo) if (r.alMes < 0) avisos.push(`Desde ${r.fecha} gastarías ${$(-r.alMes)} más de lo que entra cada mes.`); if (esc.base.seAcaba) avisos.push(`Tu dinero se acabaría en ${enTexto(esc.base.seAcaba)}. Lo que falte después sería deuda.`);
  return { meses, esc, ritmo, avisos, sinFecha: sinFecha.map(e => e.name || EVENTOS[e.tipo]), efecto: meta ? { meta, ...X.efecto(z, cambio, meta) } : null, nivel: z.nivel, falta: z.falta, aviso: X.AVISO };
}
