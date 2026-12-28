// Persona base de la revisión independiente: ingreso 10,000 al mes, comida indispensable 4,000 y gusto 1,000. Inventada.
import * as C from '../../js/core.js'; import * as B from '../../js/reparto.js'; import * as G from '../../js/riesgo.js';
export const HOY = C.todayStr(), ago = n => C.addDays(HOY, -n), mes = i => [...Array(i)].reduce(x => C.prevMonth(x), C.monthOf(HOY));
export function base({ caja = 0, limites = true } = {}) {
  const s = C.emptyState(); s.setupDone = true; s.created = ago(400); s.catClass.Comida = 'n';
  s.accounts.push({ id: 'd', name: 'Diario', type: 'debito', block: 'cotidiano' }, { id: 'a', name: 'Ahorro', type: 'ahorro', block: 'ahorro', rate: 5 }, { id: 'p', name: 'Capital', type: 'ahorro', block: 'patrimonio', rate: 9, capKnown: true }, { id: 'k', name: 'Tarjeta', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 }, { id: 'b', name: 'Bolsa', type: 'inversion', block: 'patrimonio', capKnown: true });
  for (let i = 1; i <= 6; i++) { const m = mes(i); C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt: 10000, date: m + '-01' }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt: 4000, date: m + '-12' }); C.addTx(s, { kind: 'gasto', cat: 'Restaurantes', acc: 'd', amt: 1000, date: m + '-20' }); }
  B.setPrefs(s, { order: ['emergencias', 'metas', 'crecimiento', 'oportunidades', 'disfrutar'], pace: 12 }); if (limites) G.approve(s, { lossIdea: 1000, lossTotal: 1000, riskCapital: 1000, essential: 4000, emergencyMonths: 6, liquidMin: 0, neededSoon: 0, horizon: 5 }, { ack: true });
  C.addTx(s, { kind: 'ajuste', acc: 'd', amt: C.r2(caja - C.balances(s).d), date: ago(1) }); return s;
}
export const entra = (s, amt, o = {}) => C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt, date: HOY, ...o });
