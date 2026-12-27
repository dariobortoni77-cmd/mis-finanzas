// Datos inventados para las pruebas integradas: dos pagos fijos, un presupuesto y una inversión
import * as C from '../../js/core.js';
export function estado() {
  const s = C.emptyState(); s.setupDone = true; s.created = '2026-11-01'; s.savedAt = 1; s.accounts.push({ id: 'deb', name: 'Débito', type: 'debito', block: 'cotidiano', inst: '' }); C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'deb', amt: 90000, date: '2026-11-01' });
  for (const [id, name, day, amt] of [['ren', 'Renta de ejemplo', 2, 8137.45], ['luz', 'Luz de ejemplo', 10, 600]]) s.recurring.push({ id, name, kind: 'gasto', cat: 'Hogar', amt, acc: 'deb', freq: 'monthly', day, active: true, start: '2027-01-01' }); C.addTx(s, { kind: 'gasto', cat: 'Restaurantes', amt: 300, acc: 'deb', date: '2026-12-28', desc: 'x' }); s.budgets.Restaurantes = 1000; C.addTx(s, { kind: 'posicion', ticker: 'NVDA', qty: 2, amt: 2000, acc: 'deb', date: '2026-11-02' }); s.assets.NVDA = { cur: 'USD' }; s.prices.NVDA = { price: 100, cur: 'USD', date: '2026-12-01' }; return s;
}
