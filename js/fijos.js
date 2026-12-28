// Decisiones sobre los gastos fijos. Se guardan en wealth.cfg, una clave por fecha: así dos dispositivos pueden
// resolver fechas distintas sin pisarse. El cálculo está en core.js (matchRecurring).
import * as C from './core.js';
import { cfg, setCfg } from './rendimientos.js';
const key = (id, x) => `fijo:${id}:${x}`;

// "Ya lo pagué o ya no aplica": esa fecha deja de descontarse. Con pagado, solo mientras los pagos registrados sumen
// ese total: si los borras, la deuda regresa. Devuelve cómo deshacerlo.
export function resuelve(s, p, pagado = 0) {
  const k = key(p.r.id, p.date), was = cfg(s, k); setCfg(s, k, pagado > 0 ? { pagado } : 'no');
  return z => setCfg(z, k, was);
}
// Editar un fijo no cambia lo que ya debías ni inventa vencidos: hasta cierta fecha sigue contando como era antes.
// Esa fecha evita cobrar dos veces el mismo periodo, por ejemplo si ya pagaste enero y cambias el día.
export function cambia(s, id, x, today = C.todayStr()) {
  const r = s.recurring.find(y => y.id === id), k = key(id, 'antes');
  if (r.kind === 'gasto' && x.kind === 'gasto') {
    const was = cfg(s, k) || [], differ = y => y.freq !== r.freq || (y.freq !== 'biweekly' && +y.day !== +r.day), l = was.filter(y => y.hasta > C.FIJOS_DESDE), prev = l.at(-1);
    if (!differ(x) && x.amt === r.amt) return void Object.assign(r, x);
    // La edición anterior todavía no cubría ninguna fecha pasada: se parte de como era antes de ella, como si no hubiera existido
    if (prev && prev.hasta >= today) { l.pop(); Object.assign(r, { freq: prev.freq, day: prev.day, amt: prev.amt }); setCfg(s, k, l.length ? l : null); }
    const when = differ(x);
    if (when || x.amt !== r.amt) {
      const occ = C.matchRecurring(s, today, C.addDays(today, 62)).plan.get(id) || [], paid = o => o.done || o.left < o.amt;
      const last = occ.filter(o => o.date > today && paid(o)).at(-1)?.date, past = occ.filter(o => o.date <= today).at(-1)?.date, max = (...l) => l.filter(Boolean).sort().at(-1);
      let hasta = max(today, last && C.addDays(last, 1), past === today && C.addDays(today, 1));
      if (when && x.freq === r.freq && r.freq === 'monthly') {
        // Un cobro por mes: si el de este mes ya venció o ya se pagó, o el día nuevo ya pasó, el cambio empieza el mes siguiente
        const m = C.monthOf(today), gone = x.day < +today.slice(8), base = max(last, past && C.monthOf(past) === m && past, gone && occ.find(o => C.monthOf(o.date) === m)?.date);
        if (base) hasta = C.monthStart(C.nextMonth(C.monthOf(base)));
      } else if (when && x.freq === r.freq && r.freq === 'weekly') hasta = max(hasta, max(last, past) && C.addDays(max(last, past), 4));
      setCfg(s, k, [...l, { hasta, freq: r.freq, day: r.day, amt: r.amt }]);
    }
  }
  Object.assign(r, x);
}
