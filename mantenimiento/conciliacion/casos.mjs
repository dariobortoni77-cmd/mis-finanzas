import { estado, real, dia } from './referencia.mjs';
const M = l => new Map(l.map(e => [e.id, e])), I = (c, m, f = '2026-02-01') => ({ hace: 'inicial', c, m, f }), R = (...x) => x.map(ref => ({ hace: 'registra', ref })), imp = (c, filas, d = 0) => ({ hace: 'importa', c, filas, d });
const g = (id, f, m, c, desc, x = {}) => ({ id, f, t: 'gasto', m, c, desc, ...x }), tr = (id, f, m, c, a, desc, x = {}) => ({ id, f, t: 'transfer', m, c, a, desc, ...x });
export const CASOS = [];
const caso = (n, mundo, pasos, x = {}) => CASOS.push({ n, mundo, pasos, ...x });
{ const w = M([g('a', '2026-02-03', 12000, 'nu', 'TACOS LA LUPITA'), g('b', '2026-02-05', 45000, 'nu', 'GASOLINERA SUR'), g('c', '2026-02-07', 8950, 'nu', 'FARMACIA DEL PARQUE'), g('d', '2026-02-09', 30000, 'nu', 'SUPER ALAMEDA')]), r = real(w, 1000000, 'nu', '2026-02-10');
  caso('olvida dos gastos y reporta su saldo: la diferencia queda pendiente y sin clasificar', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'reporta', c: 'nu', f: '2026-02-10', real: r }]);
  caso('ajuste provisional y después llegan los dos gastos reales: el ajuste desaparece', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, ...R('b', 'c')]);
  caso('ajuste provisional y después llega solo uno: el ajuste se reduce exactamente en ese monto', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, ...R('c')]);
  caso('ajuste provisional y después el estado de cuenta completo', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-10'))]);
  caso('el mismo estado de cuenta dos veces', w, [I('nu', 1000000), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28')), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28'))]);
  caso('dos archivos que se traslapan', w, [I('nu', 1000000), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-07')), imp('nu', estado(w, 'nu', '2026-02-04', '2026-02-28'))]);
  caso('captura repetida y luego el banco', w, [I('nu', 1000000), { hace: 'captura', ref: 'b', k: 1 }, { hace: 'captura', ref: 'b', k: 1 }, { hace: 'captura', ref: 'b', k: 2 }, imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-06', { desfase: { b: 1 }, sin: ['a'] }))]);
  caso('dos dispositivos registran lo mismo sin conexión', w, [I('nu', 1000000), ...R('a'), { hace: 'registra', ref: 'b', d: 0 }, { hace: 'registra', ref: 'b', d: 1 }, { hace: 'registra', ref: 'c', d: 1 }, { hace: 'une' }]);
  caso('dos dispositivos importan el mismo archivo', w, [I('nu', 1000000), { hace: 'separa' }, imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28')), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28'), 1), { hace: 'une' }]);
  caso('dos dispositivos hacen el mismo ajuste sin conexión: cuenta una vez', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'separa' }, { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r, d: 1 }, { hace: 'une' }]);
  caso('un dispositivo ajusta y el otro registra el gasto real: no se cuenta doble', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'separa' }, { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, { hace: 'registra', ref: 'b', d: 1 }, { hace: 'registra', ref: 'c', d: 1 }, { hace: 'une' }]);
  caso('respaldo, más movimientos, restaurar y volver a importar', w, [I('nu', 1000000), ...R('a'), { hace: 'respalda' }, ...R('b', 'c'), { hace: 'restaura' }, imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28'))]);
  caso('restaurar un respaldo tomado antes del ajuste', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'respalda' }, { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, { hace: 'restaura' }, ...R('b')]);
  caso('borrar un gasto real que ya había reducido el ajuste: el ajuste regresa', w, [I('nu', 1000000), ...R('a', 'd'), { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: r }, ...R('b'), { hace: 'borra', ref: 'b' }]); }
{ const w = M([g('a', '2026-02-04', 5500, 'nu', 'CAFE ROJO'), g('b', '2026-02-04', 5500, 'nu', 'CAFE ROJO')]);
  caso('dos compras iguales el mismo día, las dos reales', w, [I('nu', 50000), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28'))]);
  caso('dos compras iguales, una ya registrada a mano', w, [I('nu', 50000), ...R('a'), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28'))]); }
{ const w = M([tr('t', '2026-02-12', 300000, 'banorte', 'nu', 'SPEI ENVIADO CUENTA PROPIA', { banco: { nu: 'SPEI RECIBIDO BANORTE' } }), { id: 's', f: '2026-02-11', t: 'ingreso', m: 950000, c: 'banorte', desc: 'PAGO DE NOMINA' }]), L = [imp('banorte', estado(w, 'banorte', '2026-02-01', '2026-02-28')), imp('nu', estado(w, 'nu', '2026-02-01', '2026-02-28', { desfase: { t: 1 } }))];
  caso('transferencia propia vista por los dos bancos', w, [I('banorte', 100000), I('nu', 0), ...L]); caso('igual, primero el banco que recibe', w, [I('banorte', 100000), I('nu', 0), ...[...L].reverse()]); caso('transferencia ya registrada y luego los dos estados', w, [I('banorte', 100000), I('nu', 0), ...R('t'), ...L]); }
{ const w = M([g('x', '2026-02-02', 120000, 'bbva', 'TIENDA DEPORTES'), tr('p', '2026-02-20', 120000, 'banorte', 'bbva', 'PAGO TARJETA DE CREDITO', { banco: { bbva: 'SU PAGO GRACIAS' } })]), b = imp('bbva', estado(w, 'bbva', '2026-02-01', '2026-02-28')), d = imp('banorte', estado(w, 'banorte', '2026-02-01', '2026-02-28', { desfase: { p: 1 } }));
  caso('pago de tarjeta visto por los dos bancos: una transferencia y cero gasto extra', w, [I('banorte', 500000), I('bbva', 0), b, d]); caso('igual, primero el débito', w, [I('banorte', 500000), I('bbva', 0), d, b]); }
{ const w = M([g('viejo', '2026-01-25', 70000, 'nu', 'RENTA DE EQUIPO'), g('n', '2026-02-06', 25000, 'nu', 'PAPELERIA LUZ')]);
  caso('movimiento anterior al saldo inicial: no cambia el saldo de hoy', w, [I('nu', 400000), imp('nu', estado(w, 'nu', '2026-01-20', '2026-02-28'))]); }
{ const w = M([tr('t', '2026-02-02', 1000000, 'banorte', 'gbm', 'SPEI ENVIADO GBM'), { id: 'c', f: '2026-02-03', t: 'compra', m: 600000, fee: 1740, c: 'gbm', tk: 'VOO', q: 0.5, desc: 'Compra' }, { id: 'v', f: '2026-02-17', t: 'venta', m: 260000, fee: 754, c: 'gbm', tk: 'VOO', q: 0.2, desc: 'Venta' }]);
  caso('compra y venta parcial con comisión: ni gasto ni ingreso', w, [I('banorte', 1500000), I('gbm', 0), ...R('t', 'c', 'v')]); }
{ const w = M([{ id: 'k1', f: '2026-02-03', t: 'cambio', m: 900000, usd: 50000, c: 'gbm', desc: 'Conversión' }, { id: 'k2', f: '2026-02-10', t: 'cambio', m: 364000, usd: 20000, c: 'gbm', desc: 'Conversión' }, { id: 'c', f: '2026-02-11', t: 'compra', usd: 45000, feeU: 113, m: 0, c: 'gbm', tk: 'NVDA', q: 2.5, desc: 'Compra' }, { id: 'd', f: '2026-02-20', t: 'dividendo', usd: 87, m: 0, c: 'gbm', tk: 'NVDA', desc: 'Dividendo' }]);
  caso('dos tipos de cambio distintos y compra en dólares', w, [I('gbm', 1300000), ...R('k1', 'k2', 'c', 'd')]); }
{ const w = M([g('u', '2026-02-08', 81230, 'bbva', 'SOFTWARE WORLD')]);
  caso('compra en dólares anotada con un cambio estimado; el banco cobra otro', w, [I('bbva', 0), { hace: 'registra', ref: 'u', m: 80000 }, imp('bbva', estado(w, 'bbva', '2026-02-01', '2026-02-28', { desfase: { u: 1 } }))], { dudaOk: true });
  const p = M([g('r', '2026-02-08', 49500, 'bbva', 'RESTAURANTE EL PATIO')]); caso('propina: se capturó 450 y el banco cobra 495', p, [I('bbva', 0), { hace: 'registra', ref: 'r', m: 45000 }, imp('bbva', estado(p, 'bbva', '2026-02-01', '2026-02-28', { desfase: { r: 1 } }))], { dudaOk: true }); }
{ const w = M([g('a', '2026-02-04', 10000, 'efe', 'Mercado'), g('b', '2026-02-09', 22000, 'efe', 'Taxi'), g('c', '2026-02-16', 15000, 'efe', 'Comida'), g('z', '2026-02-20', 9000, 'efe', 'Cine')]), A = f => ({ hace: 'ajusta', c: 'efe', f, real: real(w, 200000, 'efe', f) });
  caso('dos ajustes seguidos y aparece un gasto anterior al primero: solo cambia el primero', w, [I('efe', 200000), A('2026-02-10'), ...R('z'), A('2026-02-18'), ...R('a')]);
  caso('aparece un gasto de entre los dos ajustes', w, [I('efe', 200000), A('2026-02-10'), A('2026-02-18'), ...R('c')]);
  caso('un gasto posterior al ajuste no lo toca', w, [I('efe', 200000), A('2026-02-10'), ...R('c')]); }
{ const w = M([{ id: 'i', f: '2026-02-06', t: 'ingreso', m: 150000, c: 'efe', desc: 'Venta de bici' }, g('a', '2026-02-07', 40000, 'efe', 'Mandado')]);
  caso('ajuste hacia arriba que esconde un ingreso y un gasto: al llegar los dos queda en cero', w, [I('efe', 20000), { hace: 'ajusta', c: 'efe', f: '2026-02-08', real: 130000 }, ...R('i', 'a')]);
  caso('igual, pero primero llega el gasto: el ajuste crece, no cambia de signo sin razón', w, [I('efe', 20000), { hace: 'ajusta', c: 'efe', f: '2026-02-08', real: 130000 }, ...R('a')]); }
{ const w = M([{ id: 'r', f: '2026-02-28', t: 'rend', m: 3180, c: 'nu', desc: 'RENDIMIENTOS' }, g('a', '2026-02-27', 5000, 'nu', 'PAN')]);
  caso('rendimientos sin registrar: pendiente, no ingreso inventado', w, [I('nu', 600000), ...R('a'), { hace: 'reporta', c: 'nu', f: '2026-02-28', real: 598180 }]);
  caso('cierre de febrero y en marzo llega un gasto de febrero', w, [I('nu', 600000), ...R('r'), { hace: 'cierra', mes: '2026-02' }, ...R('a')], { avisoCierre: '2026-02' }); }
{ const w = M([g('a', '2026-02-10', 99900, 'bbva', 'AEROLINEA'), { id: 'd', f: '2026-02-15', t: 'reembolso', m: 99900, c: 'bbva', desc: 'DEVOLUCION AEROLINEA' }]);
  caso('cargo y su devolución completa', w, [I('bbva', 0), imp('bbva', estado(w, 'bbva', '2026-02-01', '2026-02-28'))]); }
{ const w = M([tr('t', '2026-02-08', 200000, 'nu', 'efe', 'RETIRO CAJERO'), g('a', '2026-02-09', 60000, 'efe', 'Comida')]);
  caso('ajustes en las dos cuentas de una transferencia olvidada: al registrarla se quitan los dos', w, [I('nu', 900000), I('efe', 10000), { hace: 'ajusta', c: 'nu', f: '2026-02-10', real: 700000 }, { hace: 'ajusta', c: 'efe', f: '2026-02-10', real: 150000 }, ...R('t', 'a')]); }
// Historias al azar: montos únicos, para que cada renglón tenga una sola pareja posible
export function azar(semilla) {
  let x = semilla * 7919 + 17; const q = n => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor(x / 2147483648 * n); }, w = new Map(), F = n => dia('2026-02-01', n), visto = new Set(), m = () => { let v; do v = 1000 + q(200000); while (visto.has(v)); visto.add(v); return v; }, lug = ['CAFE', 'SUPER', 'GASOLINERA', 'FARMACIA', 'LIBRERIA', 'CINE', 'TAQUERIA'];
  const n = 12 + q(25); for (let i = 0; i < n; i++) { const f = F(1 + q(56)), k = q(10), id = 'e' + i; w.set(id, k < 7 ? g(id, f, m(), ['nu', 'banorte', 'bbva', 'efe'][q(4)], lug[q(7)] + ' ' + String.fromCharCode(65 + i % 26) + i) : k < 8 ? { id, f, t: 'ingreso', m: m(), c: 'banorte', desc: 'PAGO DE NOMINA ' + i } : tr(id, f, m(), 'banorte', 'nu', 'SPEI ENVIADO CUENTA PROPIA', { banco: { nu: 'SPEI RECIBIDO BANORTE' } })); }
  const ini = { nu: 2000000, banorte: 5000000, bbva: 0, efe: 800000 }, pasos = Object.entries(ini).map(([c, v]) => I(c, v, '2026-02-01')), dados = new Set(); let u = 0;
  for (let corte = 7; corte <= 63; corte += 7) { const hoy = F(corte); for (const e of w.values()) if (e.f > F(corte - 7) && e.f <= hoy && q(10) < 6) { pasos.push({ hace: 'registra', ref: e.id }); dados.add(e.id); }
    if (q(3) === 0) { const c = ['nu', 'banorte', 'bbva'][q(3)], l = estado(w, c, F(u), hoy); if (l.length) { pasos.push(imp(c, l)); if (q(3) === 0) pasos.push(imp(c, l)); l.forEach(r => dados.add(r.ref)); } u = Math.max(0, corte - 14); }
    if (q(4) === 0) { const c = Object.keys(ini)[q(4)]; pasos.push({ hace: 'ajusta', c, f: hoy, real: real(w, ini[c], c, hoy) }); }
    const falta = [...w.values()].filter(e => e.f <= hoy && !dados.has(e.id)); if (falta.length && q(2)) { const e = falta[q(falta.length)]; pasos.push({ hace: 'registra', ref: e.id }); dados.add(e.id); } }
  return { n: 'azar ' + semilla, mundo: w, pasos, azar: true };
}
