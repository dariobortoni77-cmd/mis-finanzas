// Qué tan confiables son los registros de inversión. Junta en una sola lista lo que impide o limita un cálculo. Solo señala: nunca borra, corrige ni estima.
//   bloquea   sin esto hay cifras que no se pueden calcular
//   aparta    hay dinero que no se cuenta como ganancia hasta aclararlo
//   avisa     la cifra existe, pero conviene saberlo
import * as C from '../core.js';
import * as P from './precios.js';
const { r2, todayStr, addDays, diffDays, CASH_USD } = C, DE = ['compra', 'venta', 'posicion', 'dividendo', 'comision', 'cambio', 'rendimiento'];
export const NIVELES = ['bloquea', 'aparta', 'avisa'];
const nombre = { interes: 'interés', dividendo: 'dividendo', retiroUsd: 'retiro en dólares' };
export const CERCA = { dias: 3, monto: .02 }; // parecido técnico para preguntar, nunca para decidir

export function revisa(s, { asOf = todayStr(), h = P.historial(s) } = {}) {
  const out = [], cta = id => s.accounts.find(a => a.id === id), tx = C.liveTx(s), por = new Map(tx.map(t => [t.id, t])), invierte = t => DE.includes(t.kind) || (t.kind === 'transfer' && t.usd > 0);
  const di = (nivel, tipo, x, texto) => { const a = cta(x.acc); out.push({ nivel, tipo, id: x.id || null, con: x.con || [], ticker: x.ticker || null, acc: x.acc || null, inst: a ? a.inst || a.name : null, moneda: x.cur || null, date: x.date || null, monto: x.monto ?? null, texto }); };
  // Registros que no se pueden ordenar ni sumar
  for (const t of tx) if (invierte(t)) {
    const malo = ['amt', 'qty', 'usd', 'fee', 'feeUSD', 'fx', 'cost', 'costUSD', 'valIni', 'valIniUSD'].find(k => Math.abs(+t[k]) === Infinity || (+t[k] < 0)), d = t.date || '';
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || C.ymd(C.parseD(d)) !== d) di('bloquea', 'fecha', t, 'Tiene una fecha que no existe.'); else if (d > addDays(asOf, 366)) di('avisa', 'fechaLejana', t, `Tiene fecha del ${d}. Revisa el año.`);
    if (malo) di('bloquea', 'monto', t, 'Tiene una cantidad negativa o infinita.'); if (!cta(t.acc) || (t.to && !cta(t.to))) di('bloquea', 'cuenta', t, 'Su cuenta ya no existe.');
  }
  if (out.some(x => x.nivel === 'bloquea')) return ordena(out); // con eso lo demás no es confiable
  // Lo que core.js ya detecta
  for (const x of C.huecos(s, asOf)) { const g = C.porAclarar(s, x), de = x.ticker === CASH_USD ? 'dólares' : x.ticker, t = { ...x, cur: por.get(x.id)?.cur === 'USD' || !C.deTitulos(x) ? 'USD' : 'MXN', monto: g };
    di('aparta', x.tipo, t, x.tipo === 'titulos' ? `Se vendieron ${x.falta} títulos de ${de} que no estaban registrados.` : x.tipo === 'casa' ? `Se vendieron ${x.falta} títulos de ${de} que estaban en otra casa de bolsa.` : x.tipo === 'repetida' ? `Hay otra operación idéntica de ${de} ese día.` : `Salieron ${x.falta} dólares que todavía no habían entrado.`); }
  for (const x of C.repetidos(s, asOf)) di('aparta', x.tipo, { ...x, monto: x.dudoso }, `Hay otro ${nombre[x.tipo]} idéntico ese día. Pueden ser dos, o el mismo anotado dos veces.`);
  // Dos ventas, dividendos o compras casi iguales en días cercanos: otra fecha o unos pesos de diferencia
  const ya = new Set(out.flatMap(x => [x.id, ...x.con])), l = tx.filter(t => ['compra', 'venta', 'dividendo'].includes(t.kind) && t.ticker && t.date <= asOf).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts), m = t => (t.cur === 'USD' ? t.usd : t.amt);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && diffDays(l[i].date, l[j].date) <= CERCA.dias; j++) { const a = l[i], b = l[j]; if (b.otra || a.otra || ya.has(b.id) || a.kind !== b.kind || a.ticker !== b.ticker || a.acc !== b.acc || a.cur !== b.cur || (a.qty || 0) !== (b.qty || 0) || Math.abs(m(a) - m(b)) > CERCA.monto * m(a)) continue;
    di('avisa', 'parecida', { ...b, con: [a.id], monto: m(b) }, `Se parece mucho a otra ${a.kind === 'dividendo' ? 'entrada de dividendo' : a.kind} de ${b.ticker} del ${a.date}. Se cuenta completa; revisa que no sea la misma.`); ya.add(b.id); }
  // Costos, monedas y precios
  const H = Object.values(C.holdings(s, asOf)), monedas = {}; for (const t of tx) if (['compra', 'posicion'].includes(t.kind) && t.ticker && t.ticker !== CASH_USD) (monedas[t.ticker] ||= new Set()).add(t.cur === 'USD' ? 'USD' : 'MXN');
  for (const [tk, q] of Object.entries(monedas)) if (q.size > 1) di('bloquea', 'dosMonedas', { ticker: tk, acc: H.find(p => p.ticker === tk)?.acc }, `${tk} tiene registros en pesos y en dólares: su costo promedio no es confiable.`);
  for (const p of H) { if (!(p.qty > 1e-8)) continue; const x = { ticker: p.ticker, acc: p.acc, cur: p.usd.any ? 'USD' : 'MXN' }, efectivo = p.ticker === CASH_USD;
    if (p.costPending) di('avisa', p.usd.any && p.usd.costKnown ? 'costoEnPesos' : 'costo', x, p.usd.any && p.usd.costKnown ? `Se sabe cuántos dólares costó ${efectivo ? 'tu efectivo en dólares' : p.ticker}, pero no cuántos pesos.` : `No se sabe cuánto pagaste por ${p.ticker}: solo se conoce su cambio desde que la registraste.`);
    const c = efectivo ? P.dolar(h, asOf, 7) : P.precio(h, p.ticker, asOf, 7); if (!c) di('bloquea', efectivo ? 'dolar' : 'precio', x, efectivo ? 'Falta el tipo de cambio de estos días.' : `Falta un precio reciente de ${p.ticker}.`); else if (!efectivo && c.c === 'USD' && !P.dolar(h, asOf, 7)) di('bloquea', 'dolar', x, `Falta el tipo de cambio para pasar ${p.ticker} a pesos.`); }
  for (const [tk, q] of Object.entries(h.precios)) { if (!H.some(p => p.ticker === tk && p.qty > 1e-8)) continue; for (const x of P.saltos(q).filter(x => x.d <= asOf)) di('avisa', 'salto', { ticker: tk, date: x.d, acc: H.find(p => p.ticker === tk).acc }, `El ${x.d} el precio de ${tk} cambió como si hubiera una división de títulos (${x.razon}). Norte todavía no las registra.`); }
  for (const t of tx) if (t.kind === 'dividendo' && t.ticker && t.date <= asOf && !((C.heldAll(C.holdings(s, t.date), t.ticker)?.qty || 0) > 0) && !tx.some(x => x.kind === 'venta' && x.ticker === t.ticker && x.date <= t.date && diffDays(x.date, t.date) <= 60)) di('avisa', 'dividendoSinTitulos', { ...t, monto: m(t) }, `Hay un dividendo de ${t.ticker} de un día en que no la tenías registrada.`);
  return ordena(out);
}
const ordena = l => l.sort((a, b) => NIVELES.indexOf(a.nivel) - NIVELES.indexOf(b.nivel) || (b.monto || 0) - (a.monto || 0) || String(b.date || '').localeCompare(String(a.date || '')));
export const resumen = l => ({ bloquea: l.filter(x => x.nivel === 'bloquea').length, aparta: l.filter(x => x.nivel === 'aparta').length, avisa: l.filter(x => x.nivel === 'avisa').length, porAclarar: r2(l.filter(x => x.nivel === 'aparta').reduce((t, x) => t + (x.monto || 0), 0)) });

// Lo que tienes, separado por institución → cuenta → inversión y moneda. El efectivo es un renglón más. Suma exacto lo que dicen las cuentas
export function separado(s, { asOf = todayStr(), cuentas = null } = {}) {
  const b = C.balances(s, asOf), H = Object.values(C.holdings(s, asOf)), en = s.accounts.filter(a => (cuentas ? cuentas.includes(a.id) : a.block === 'patrimonio')), out = [];
  for (const a of en) { const base = { inst: a.inst || a.name, acc: a.id, cuenta: a.name }; if (b[a.id]) out.push({ ...base, ticker: null, moneda: 'MXN', qty: b[a.id], costo: b[a.id], valor: b[a.id], costoConocido: true });
    for (const p of H) if (p.acc === a.id && Math.abs(p.qty) > 1e-8) out.push({ ...base, ticker: p.ticker, moneda: p.usd.any ? 'USD' : 'MXN', qty: p.qty, costo: p.costPending ? null : p.cost, costoUsd: p.usd.any && p.usd.costKnown ? r2(p.usd.cost) : null, valor: p.value, costoConocido: !p.costPending }); }
  return out;
}
