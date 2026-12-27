// Persona ficticia para mostrar el radar de dinero. Nombres, montos y tasas inventados.
import * as C from '../../js/core.js';
import * as R from '../../js/rendimientos.js';
import * as O from '../../js/optimizador.js';
import * as T from '../../js/tarjetas.js';
import * as A from '../../js/cuentas.js';
export function persona() {
  const t = C.todayStr(), ago = n => C.addDays(t, -n), s = C.emptyState(); s.setupDone = true; s.created = ago(400); R.setInflation(s, 4); R.setCfg(s, 'isr', .68); R.setCfg(s, 'udi', 8.6); R.setCfg(s, 'minGain', 40); R.setCfg(s, 'payFull', true);
  const seg = { tax: 'retencion', capKnown: true, verified: ago(5), rateDate: ago(300) };
  s.accounts.push({ id: 'd', name: 'Débito Uno', inst: 'Banco Uno', type: 'debito', block: 'cotidiano', guarantee: 'ipab' }, { id: 'a', name: 'Ahorro Uno', inst: 'Banco Uno', type: 'ahorro', block: 'ahorro', rate: 6.8, guarantee: 'ipab', ...seg }, { id: 'p', name: 'Cuenta Promo', inst: 'Banco Dos', type: 'ahorro', block: 'patrimonio', rate: 9, limit: 60000, rateOver: 3, promoEnd: C.addDays(t, 18), rateAfter: 3, guarantee: 'ipab', ...seg }, { id: 'z', name: 'Pagaré Tres', inst: 'Banco Tres', type: 'ahorro', block: 'patrimonio', rate: 7.5, liq: 'congelada', maturity: C.addDays(t, 75), guarantee: 'ipab', ...seg }, { id: 'k', name: 'Tarjeta Uno', type: 'credito', block: 'cotidiano', cutDay: 5, payDay: 25 });
  const ini = (acc, amt) => C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: ago(395) }); ini('d', 48000); ini('a', 45000); ini('p', 85000); ini('z', 40000);
  for (let i = 1; i <= 6; i++) { const m = [...Array(i)].reduce(x => C.prevMonth(x), C.monthOf(t)); C.addTx(s, { kind: 'ingreso', cat: 'Sueldo', acc: 'd', amt: 18000, date: m + '-01' }); C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'k', amt: 6000, date: m + '-10' }); C.addTx(s, { kind: 'gasto', cat: 'Vivienda', acc: 'd', amt: 12000, date: m + '-03' }); C.addTx(s, { kind: 'transfer', sub: 'pago_tarjeta', acc: 'd', to: 'k', amt: 6000, date: m + '-20' }); }
  C.addTx(s, { kind: 'ajuste', sub: 'comision_cta', acc: 'p', amt: -696, date: ago(60) });
  O.saveProduct(s, { name: 'Cuenta Cuatro', inst: 'Banco Cuatro', kind: 'ahorro', rate: 7, tax: 'retencion', guarantee: 'ipab', verified: ago(3) }); O.saveProduct(s, { name: 'CETES 28 días', inst: 'Gobierno', kind: 'cetes', rate: 7.2, termDays: 28, tax: 'retencion', guarantee: 'gobierno', base: 360, verified: ago(3) });
  T.saveCard(s, { name: 'Tarjeta Uno', acc: 'k', kind: 'credito', reward: 'ninguna', fee: 900, feePer: 'anual', feeIva: true, verified: ago(10), feeAt: ago(10) }); T.saveCard(s, { name: 'Tarjeta Sin Anualidad', kind: 'credito', reward: 'cashback', base: 1, fee: 0, feePer: 'anual', reqOk: true, verified: ago(10), feeAt: ago(10) });
  A.saveInst(s, { name: 'Banco Cuatro', type: 'banco', category: 1, asOf: ago(30) });
  return s;
}
