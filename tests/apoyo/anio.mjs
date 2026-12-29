// Un año de una persona INVENTADA: ingreso semanal y mensual, tarjeta, tasa promocional, inversión en dólares, gastos inesperados, meses sin ingreso y cambio de metas.
// "banco" lleva sus propias cuentas, sin usar core.js: así se puede comparar lo que dice la app con una suma hecha aparte.
import * as C from '../../js/core.js'; import * as R from '../../js/rendimientos.js'; import * as B from '../../js/reparto.js'; import * as G from '../../js/riesgo.js'; import * as T from '../../js/tarjetas.js'; import * as O from '../../js/optimizador.js'; import * as D from '../../js/distribucion.js'; import * as CI from '../../js/cierre.js'; import * as CA from '../../js/camino.js'; import * as K from '../../js/capas.js'; import { pospon } from '../../js/paso.js';
const Real = globalThis.Date; let hoy = null;
export const reloj = d => { hoy = d; const base = d && Real.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), 18); let n = 0; globalThis.Date = d ? class extends Real { constructor(...a) { a.length ? super(...a) : super(base + n++); } static now() { return base + n++; } } : Real; };
export const INI = '2025-01-01', FIN = '2026-02-28', r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
// obediente: sigue los planes y mueve lo aprobado. No mueve si no alcanza
export function corre({ cadaSemana = () => {}, alRepartir = () => {}, sigue = true, hasta = FIN } = {}) {
  reloj(INI); const s = C.emptyState(), banco = { d: 14000, a: 9000, p: 30000, b: 22000, k: 0 }, usd = { q: 0 }, L = { ingresos: 0, gastos: 0, sem: { i: 0, g: 0 }, mes: {} }, hechos = []; let azar = 11; const rnd = n => (azar = azar * 16807 % 2147483647) % n;
  s.setupDone = true; s.created = INI; s.catClass.Comida = 'n'; s.catClass.Transporte = 'n'; s.catClass.Vivienda = 'n';
  s.accounts.push({ id: 'd', name: 'Débito Uno', inst: 'Banco Uno', type: 'debito', block: 'cotidiano', guarantee: 'ipab' }, { id: 'a', name: 'Ahorro Uno', inst: 'Banco Uno', type: 'ahorro', block: 'ahorro', rate: 6, rateDate: INI, verified: INI, tax: 'retencion', guarantee: 'ipab', capKnown: true }, { id: 'p', name: 'Cuenta Promo', inst: 'Banco Dos', type: 'ahorro', block: 'patrimonio', rate: 11, rateDate: INI, verified: INI, promoEnd: '2025-06-30', rateAfter: 5, tax: 'retencion', guarantee: 'ipab', capKnown: true }, { id: 'b', name: 'Bolsa Uno', inst: 'Casa Uno', type: 'inversion', block: 'patrimonio', capKnown: true }, { id: 'k', name: 'Tarjeta Uno', inst: 'Banco Uno', type: 'credito', block: 'cotidiano', cutDay: 12, payDay: 2 });
  for (const [k, v] of Object.entries(banco)) if (v) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: k, amt: v, date: INI });
  R.setInflation(s, 4); s.settings.infl.date = INI; R.setCfg(s, 'isr', .5, INI); R.setCfg(s, 'udi', 8.4, INI); R.setCfg(s, 'payFull', true, INI); R.setCfg(s, 'minGain', 100, INI);
  T.saveCard(s, { name: 'Tarjeta Uno', acc: 'k', kind: 'credito', reward: 'ninguna', fee: 0, feePer: 'anual', rate: 55, verified: INI, feeAt: INI }); O.saveProduct(s, { name: 'CETES 28 días', inst: 'Gobierno', kind: 'cetes', rate: 8, termDays: 28, tax: 'retencion', guarantee: 'gobierno', base: 360, verified: INI });
  B.setPrefs(s, { order: ['emergencias', 'metas', 'crecimiento', 'oportunidades', 'disfrutar'], pace: 12 }); G.approve(s, { lossIdea: 1500, lossTotal: 3000, riskCapital: 8000, essential: 7000, emergencyMonths: 3, liquidMin: 0, neededSoon: 0, horizon: 8 }, { ack: true });
  s.goals.push({ id: 'g1', name: 'Viaje', cost: 9000, saved: 0, date: '2025-11-30', upd: 1 }); s.assets.VVV = { ticker: 'VVV', name: 'Fondo inventado', cur: 'USD', cls: 'etf' }; s.fx.USD = { rate: 18, date: INI };
  const fijo = (id, name, kind, amt, freq, day, cat, acc = 'd') => s.recurring.push({ id, name, kind, amt, cat, acc, active: true, freq, day, start: INI, created: INI, upd: 1 });
  fijo('sem', 'Trabajo de medio tiempo', 'ingreso', 2200, 'weekly', 5, 'Sueldo'); fijo('men', 'Apoyo mensual', 'ingreso', 6500, 'monthly', 1, 'Otros ingresos'); fijo('ren', 'Renta', 'gasto', 4500, 'monthly', 3, 'Vivienda'); fijo('tel', 'Celular', 'gasto', 350, 'monthly', 20, 'Suscripciones', 'k');
  const tx = o => { const e = C.validateTx?.(s, { date: hoy, ...o }) || []; if (e.length) throw new Error(hoy + ' ' + JSON.stringify(o) + e.join()); return C.addTx(s, { date: hoy, ...o }); };
  const entra = (amt, cat, recur) => { banco.d = r2(banco.d + amt); L.ingresos = r2(L.ingresos + amt); L.sem.i = r2(L.sem.i + amt); return tx({ kind: 'ingreso', cat, acc: 'd', amt, desc: recur ? s.recurring.find(r => r.id === recur).name : cat, ...(recur ? { recur } : {}) }); };
  const gasta = (amt, cat, acc, x = {}) => { banco[acc] = r2(banco[acc] - amt); L.gastos = r2(L.gastos + amt); L.sem.g = r2(L.sem.g + amt); return tx({ kind: 'gasto', cat, acc, amt, desc: cat, ...x }); }, mueve = (de, a, amt, sub = 'general') => { amt = r2(amt); if (!(amt > 0)) return; banco[de] = r2(banco[de] - amt); banco[a] = r2(banco[a] + amt); return tx({ kind: 'transfer', sub, acc: de, to: a, amt }); };
  // Estado de cuenta llevado aparte: lo cargado hasta el corte menos lo abonado
  const est = { debe: 0, alCorte: 0, abonado: 0 }, carga = (amt, cat, x) => { est.debe = r2(est.debe + amt); return gasta(amt, cat, 'k', x); };
  const pagos = [], min = { d: Infinity, dia: null }, planes = [], rojos = []; let interesPrevio = 0;
  for (let d = INI, i = 0; d <= hasta; d = C.addDays(d, 1), i++) {
    reloj(d); const dia = +d.slice(8), mes = d.slice(0, 7), dow = C.parseD(d).getDay(), sinTrabajo = ['2025-07', '2025-08'].includes(mes); let ing = null;
    // Cambios de condiciones y de metas
    if (d === '2025-04-15') C.setRate(s.accounts[1], 4.5, d); if (d === '2025-07-01') banco.tasaP = 5; if (d === '2025-05-10') { s.goals[0].cost = 14000; s.goals[0].upd = C.now(); } if (d === '2025-09-05') { s.goals.push({ id: 'g2', name: 'Equipo', cost: 12000, saved: 0, date: '2026-06-30', upd: C.now() }); CA.guardaMeta(s, { name: 'Mi meta', amt: 300000, fecha: '2035-12' }); }
    if (d === '2025-07-01') for (const r of s.recurring) if (r.id === 'sem') { r.active = false; r.upd = C.now(); } if (d === '2025-09-01') for (const r of s.recurring) if (r.id === 'sem') { r.active = true; r.start = d; r.upd = C.now(); }
    // Ingresos: en julio y agosto no hay trabajo; en agosto tampoco llega el apoyo
    if (dow === 5 && !sinTrabajo) ing = entra(2200, 'Sueldo', 'sem'); if (dia === 1 && mes !== '2025-08') { const x = entra(6500, 'Otros ingresos', 'men'); ing = x; } if (d === '2025-12-19') ing = entra(5000, 'Otros ingresos');
    if (dia === 3) gasta(4500, 'Vivienda', 'd', { recur: 'ren', desc: 'Renta' }); if (dia === 20) carga(350, 'Suscripciones', { recur: 'tel', desc: 'Celular' });
    if (i % 2 === 0) { const x = 90 + rnd(90); i % 4 ? carga(x, 'Comida') : gasta(x, 'Comida', 'd'); } if (dow === 1) gasta(120, 'Transporte', 'd'); if (dow === 6) carga(150 + rnd(200), 'Restaurantes');
    if (d === '2025-03-18') gasta(3800, 'Salud', 'd', { desc: 'Dentista inesperado' }); if (d === '2025-10-09') carga(4200, 'Otros gastos', { desc: 'Reparación inesperada' });
    // Retiros: para cubrir los meses flojos y uno por gusto
    if (banco.d < 1500) { hechos.push([d, banco.d]); const x = Math.min(banco.a, 3000); if (x > 0) mueve('a', 'd', x); else mueve('p', 'd', Math.min(banco.p, 3000)); } if (d === '2025-05-20') mueve('p', 'd', 2500);
    // Inversión en dólares: aporta, compra, cobra dividendo, vende parte
    if (d === '2025-02-10') { tx({ kind: 'compra', acc: 'b', ticker: 'VVV', qty: 10, price: 1836, amt: 18360, cur: 'MXN' }); banco.b = r2(banco.b - 18360); usd.q = 10; s.prices.VVV = { price: 102, cur: 'USD', date: d }; } if (['2025-06-16', '2025-12-15'].includes(d)) { tx({ kind: 'dividendo', acc: 'b', ticker: 'VVV', amt: 140, cur: 'MXN' }); banco.b = r2(banco.b + 140); }
    if (d === '2025-10-20') { tx({ kind: 'venta', acc: 'b', ticker: 'VVV', qty: 4, price: 2050, amt: 8200, cur: 'MXN' }); banco.b = r2(banco.b + 8200); usd.q = 6; }
    if (dow === 0 && usd.q) { const p = 102 + i / 20 - (i > 200 ? 9 : 0), t = 18 + ((i % 90) - 45) / 60; s.prices.VVV = { price: r2(p), cur: 'USD', date: d }; s.fx.USD = { rate: r2(t), date: d }; }
    // Intereses de las cuentas el último día del mes, con su ISR
    if (C.addDays(d, 1).slice(8) === '01') for (const [k, t] of [['a', d >= '2025-04-15' ? 4.5 : 6], ['p', d > '2025-06-30' ? 5 : 11]]) { const y = r2(banco[k] * t / 1200), z = r2(banco[k] * .5 / 1200); if (y > 0) { tx({ kind: 'rendimiento', acc: k, amt: y }); banco[k] = r2(banco[k] + y); L.rend = r2((L.rend || 0) + y); } if (z > 0) { tx({ kind: 'ajuste', sub: 'isr', acc: k, amt: -z }); banco[k] = r2(banco[k] - z); } }
    // Tarjeta: el día 12 corta y el día 2 se paga. En junio solo se abona la mitad y llegan intereses
    if (dia === 2) { const app = C.cardStatus(s, 'k', d).toPay; pagos.push({ d, app, banco: r2(est.alCorte - est.abonado) }); const x = Math.min(r2(est.alCorte - est.abonado), d === '2025-06-02' ? r2(est.alCorte / 2) : Infinity); if (x > 0) { mueve('d', 'k', x, 'pago_tarjeta'); est.debe = r2(est.debe - x); est.abonado = r2(est.abonado + x); if (d === '2025-06-02') interesPrevio = r2((est.alCorte - x) * .55 / 12 * 1.16); } }
    if (dia === 12) { if (interesPrevio) { carga(interesPrevio, 'Comisiones', { desc: 'Intereses de la tarjeta' }); interesPrevio = 0; } est.alCorte = est.debe; est.abonado = 0; }
    if (d === '2025-03-30') pospon(s, 'dinero:limite:lossIdea', { asOf: d, dias: 150 });
    // Marca para qué es lo ahorrado: primero el fondo de emergencia, luego la meta más próxima
    if (dia === 28 && mes >= '2025-03') { const w = K.plans(s, 'emergencia')[0], f = r2(Math.min(21000, banco.a)); if (f > 0) { const e = K.savePlan(s, { kind: 'emergencia', acc: 'a', amt: f }, w?.id); if (e.errs.length) throw new Error(e.errs.join()); } let q = Math.max(0, r2(banco.a - f)); for (const g of s.goals) { g.saved = Math.min(g.cost, q); q = r2(q - g.saved); g.upd = C.now(); } }
    if (d === '2025-12-01') { mueve('a', 'd', Math.min(banco.a, 14000)); s.goals[0].del = C.now(); s.goals[0].upd = C.now(); gasta(13500, 'Viajes', 'd', { desc: 'Viaje' }); }
    // Cada ingreso se reparte; si sigue el plan, mueve lo aprobado
    if (ing) { const q = D.propone(s, ing, { asOf: d }); alRepartir({ s, d, ing, q, banco }); if (!q.errs.length) { D.aprueba(s, q); planes.push({ d, amt: ing.amt, rows: q.rows }); if (sigue) for (const [k, a] of [['emergencias', 'a'], ['metas', 'a'], ['oportunidades', 'a'], ['crecimiento', 'p']]) { const x = q.rows.find(r => r.key === k)?.amt || 0; if (x > 0 && banco.d >= x) mueve('d', a, x); } } }
    if (banco.d < min.d) Object.assign(min, { d: banco.d, dia: d }); if (banco.d < 0) rojos.push(d);
    if (dow === 0) { const c = CI.cierre(s, { asOf: d }); cadaSemana({ s, d, i, banco, usd, L, c }); CI.guarda(s, d); L.sem = { i: 0, g: 0 }; }
  }
  return { s, banco, usd, L, pagos, min, planes, hechos, rojos };
}
