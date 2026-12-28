// Decisiones sobre los gastos fijos vencidos. Se guardan por fecha en wealth.cfg: así dos dispositivos pueden
// resolver fechas distintas sin pisarse. El cálculo está en core.js (matchRecurring).
import * as C from './core.js';
import { cfg, setCfg } from './rendimientos.js';
const key = (id, x) => `fijo:${id}:${x}`;

// "Ya lo pagué o ya no aplica": esa fecha deja de descontarse. Devuelve cómo deshacerlo.
export function resuelve(s, p) {
  const k = key(p.r.id, p.date), was = cfg(s, k); setCfg(s, k, 'no');
  return z => setCfg(z, k, was);
}
// Editar un fijo no cambia lo que ya debías ni inventa vencidos: lo vencido conserva su fecha y su monto,
// y el día nuevo cuenta desde hoy.
export function cambia(s, id, x, today = C.todayStr()) {
  const r = s.recurring.find(y => y.id === id), when = x.freq !== r.freq || +x.day !== +r.day;
  if (r.kind === 'gasto' && x.kind === 'gasto' && (when || x.amt !== r.amt)) {
    for (const p of C.overdueRecurring(s, today)) if (p.r.id === id) setCfg(s, key(id, p.date), { debe: p.amt });
    if (when) setCfg(s, key(id, 'desde'), today);
  }
  Object.assign(r, x);
}
