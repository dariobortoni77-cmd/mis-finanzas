// Fase 3C · Comprobación de las cifras del diseño. TODO es ficticio.
// No forma parte de la aplicación: solo lee el motor 3B para demostrar que el diseño encaja con él.
// Ejecutar desde la raíz: node docs/fase3c/ejemplos.mjs
import assert from 'node:assert/strict';
import * as C from '../../js/core.js';
import * as R from '../../js/rendimientos.js';
const { r2 } = C, T = C.todayStr(), ago = n => C.addDays(T, -n), out = {};
const show = (k, v) => { out[k] = v; console.log(`\n## ${k}`); console.log(JSON.stringify(v, null, 1)); };

// ---------- Persona ficticia ----------
const s = C.emptyState(); s.setupDone = true; s.created = ago(365);
s.settings.infl = { pct: 4.68, date: T };
s.accounts.push(
  { id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano' },
  { id: 'aho', name: 'Ahorro', type: 'ahorro', block: 'ahorro' },
  { id: 'c1', name: 'Cuenta con rendimiento', inst: 'Banco Uno', type: 'ahorro', block: 'patrimonio', rate: 7, rateDate: T, capKnown: true },
  { id: 'bro', name: 'Casa de bolsa', type: 'inversion', block: 'patrimonio' },
  { id: 'neg', name: 'Negocio', type: 'efectivo', block: 'negocio' });
const ini = (acc, amt) => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: ago(365) });
ini('deb', 20000); ini('aho', 60000); ini('c1', 180000); ini('neg', 40000);
C.addTx(s, { kind: 'transfer', sub: 'general', acc: 'c1', to: 'bro', amt: 60000, date: ago(300) });
C.addTx(s, { kind: 'compra', acc: 'bro', ticker: 'ETFA', qty: 100, amt: 60000, fee: 0, date: ago(300) });
C.addTx(s, { kind: 'rendimiento', acc: 'c1', amt: 14600, date: ago(5) });
s.prices.ETFA = { price: 660, cur: 'MXN', date: T };

// ---------- 1. Capas: cada peso tiene UN propósito ----------
const b = C.blockTotals(s), pt = C.patrimonyBreakdown(s), d = R.distributable(s);
const money = r2(b.cotidiano + b.ahorro + b.patrimonio);
const purpose = { comprometido: 8000, emergencia: 45000, metas: 15000, disfrutar: 0, invertido: 66000 };
purpose.cotidiano = r2(b.cotidiano - purpose.comprometido);
purpose.capacidad = r2(b.patrimonio - purpose.invertido - purpose.disfrutar); // efectivo patrimonial sin asignar
assert.equal(r2(Object.values(purpose).reduce((x, y) => x + y, 0)), money, 'las capas suman exactamente el dinero');
show('capas', { money, negocio_aparte: b.negocio, purpose });
show('origen_patrimonio', { valor: pt.value, protegido: d.protected, base: d.base, inflacion: d.index, noRealizado: d.unrealized, disponible: d.available, lineas: d.lines, calidad: d.quality });

// ---------- 2. "¿Puedo pagar una inscripción de $14,000 con mis rendimientos?" ----------
const cost = 14000; show('inscripcion', { cost, disponible: d.available, falta: r2(Math.max(0, cost - d.available)) });
const w = R.checkWithdraw(s, { acc: 'c1', to: 'deb', amt: cost }); show('retiro_14000', { maximo: w.max, tocaCapital: w.touches });

// ---------- 3. Cuánto cabe: el menor de los límites aprobados ----------
const P = b.patrimonio;
const lim = { perdidaPorIdea: 9000, perdidaTotal: 50000, empresaPct: 5, ideasPct: 15, usdPct: 45 }; // ilustrativos
const etf = 66000, inEtf = r2(etf * 0.03), stressEtf = 0.5;  // el ETF ya contiene 3% de la empresa
export function size({ ask, stress = 1, dataOk = true, limits = lim }) {
  if (!limits) return { amount: null, why: 'Faltan límites aprobados' };
  if (!dataOk) return { amount: null, why: 'Datos incompletos o viejos' };
  const caps = {
    'Efectivo sin otro propósito': purpose.capacidad,
    'Pérdida máxima por idea': limits.perdidaPorIdea / stress,
    'Pérdida máxima de todo el portafolio': (limits.perdidaTotal - etf * stressEtf) / stress,
    'Máximo en una empresa, contando ETFs': P * limits.empresaPct / 100 - inEtf,
    'Máximo en ideas individuales': P * limits.ideasPct / 100,
    'Máximo en dólares': P * limits.usdPct / 100 - etf
  };
  const [limit, v] = Object.entries(caps).sort((a, b) => a[1] - b[1])[0];
  const amount = Math.max(0, Math.floor(v / 100) * 100);
  return { ask, amount, limit, caps: Object.fromEntries(Object.entries(caps).map(([k, x]) => [k, r2(x)])) };
}
const z = size({ ask: 30000 }); show('invertir_30000', { P, inEtf, ...z, empresaPct_si30000: r2((30000 + inEtf) / P * 100), usdPct_si30000: r2((etf + 30000) / P * 100), perdidaTotal_si30000: etf * stressEtf + 30000 });
assert.ok(Object.values(z.caps).every(c => z.amount <= c + 0.01));
assert.equal(size({ ask: 1, limits: null }).amount, null); assert.equal(size({ ask: 1, dataOk: false }).amount, null);

// ---------- 4. Escenarios de la idea, netos ----------
const fee = 0.0029, tax = 0.10, keep = 7, isr = 0.68; // comisión 0.25% + IVA, ISR 10% (SIC), cuenta al 7% con retención 2027
const A = z.amount, yrs = 3, alt = A * Math.pow(1 + (keep - isr) / 100, yrs);
const sc = (name, px, fx) => { const gross = A * (1 - fee) * (1 + px) * (1 + fx), sale = gross * (1 - fee), gain = sale - A, net = sale - Math.max(0, gain) * tax; return { name, precio: px, dolar: fx, recibes: r2(net), resultado: r2(net - A), pct: r2((net / A - 1) * 100), contraCuenta: r2(net - alt) }; };
show('escenarios_3_anios', { A, alternativa: r2(alt), gananciaAlternativa: r2(alt - A), filas: [sc('Pesimista', -0.5, -0.1), sc('Base', 0.25, 0), sc('Optimista', 0.7, 0.05)] });
// Lo que el precio necesita subir para empatar con la cuenta, con dólar estable
const need = (alt - A * tax) / (1 - tax) / (A * (1 - fee) * (1 - fee)) - 1; show('empate', { precioDebeSubirPct: r2(need * 100) });

// ---------- 5. ¿Cuenta o CETES? ----------
const infl = 4.68, real = n => r2(((1 + n / 100) / (1 + infl / 100) - 1) * 100);
show('cetes_28', [['2026', 0.90], ['2027', 0.68]].map(([y, r]) => ({ y, bruto: 6.35, neto: r2(6.35 - r), real: real(6.35 - r) })));
show('cambiar_cuenta', { monto: 50000, de: 6.32, a: 7.32, extraAnual: 500 });

// ---------- 6. Suerte contra habilidad ----------
const phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), q = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - q : q; };
const a = 0.03, te = 0.30; // una idea con ventaja REAL de 3% anual y 30% de desviación contra la referencia
show('una_idea_supera_referencia', Object.fromEntries([['1 semana', 1 / 52], ['1 mes', 1 / 12], ['3 meses', .25], ['6 meses', .5], ['1 año', 1], ['5 años', 5]].map(([k, t]) => [k, r2(phi(a * Math.sqrt(t) / te) * 100)])));
show('reglas_probadas_por_azar', Object.fromEntries([1, 5, 20].map(n => [n, r2((1 - 0.95 ** n) * 100)])));

// ---------- 7. Qué mueve más el patrimonio ----------
show('palancas', { ventaja2pct_en_ideas15pct: r2(P * .15 * .02), ventaja2pct_todo: r2(P * .02), ahorrar1000_mas_al_mes: 12000 });

// ---------- 8. Costo de IA (USD por millón: entrada / salida; tarifas al 10-dic-2026) ----------
const M = { haiku: [0.10, 0.50], sonnet: [2, 10], opus: [4, 20] }, fx = 19.96;
const usd = (m, i, o, k = 1) => (M[m][0] * i + M[m][1] * o) * k;
const chat = [60 * 5 * 8000 / 1e6, 60 * 5 * 700 * 3 / 1e6], fichas = [8 * 60000 / 1e6, 8 * 8000 * 3 / 1e6]; // salida ×3 por razonamiento
const mix = (r, c, h) => usd(r, ...fichas, .5) + usd(c, ...fichas, .5) + usd(h, ...chat);
show('ia_mxn_mes', { basico: r2(mix('haiku', 'haiku', 'haiku') * fx), equilibrado: r2(mix('haiku', 'sonnet', 'haiku') * fx), amplio: r2(mix('sonnet', 'opus', 'sonnet') * fx), chatHaiku: r2(usd('haiku', ...chat) * fx), chatSonnet: r2(usd('sonnet', ...chat) * fx), fichasHaiku: r2(usd('haiku', ...fichas, .5) * fx), fichasSonnet: r2(usd('sonnet', ...fichas, .5) * fx) });
show('datos_mxn_mes', { eodhd: r2(19.99 * fx), workers: r2(5 * fx) });
console.log('\nTodas las comprobaciones pasaron.');
