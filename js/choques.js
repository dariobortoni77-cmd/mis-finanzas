// Cambios cruzados: dos dispositivos cambiaron el MISMO dato sin haberse sincronizado. Manda el más reciente y aquí queda el otro,
// para que puedas verlo y, si quieres, usarlo. Los crea merge (sync.js) y viajan cifrados con lo demás.
import * as C from './core.js';
import * as R from './rendimientos.js';
const pesos = n => '$' + Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
const TIPO = { accounts: 'Cuenta', recurring: 'Fijo', goals: 'Meta', products: 'Opción de inversión', plans: 'Dinero apartado', cards: 'Condiciones de tarjeta', insts: 'Institución', tx: 'Movimiento', cfg: 'Ajuste', seccion: 'Ajuste' };
const CAMPO = { name: 'nombre', fechas: 'corte y día de pago', tasa: 'tasa', limite: 'tope', cobro: 'monto y fecha', clase: 'tipo', cost: 'costo', date: 'fecha', saved: 'apartado', amt: 'monto', monto: 'monto', acc: 'cuenta', origen: 'monto y cuenta', destino: 'para qué y fecha', requisito: 'requisito', recompensa: 'recompensas', reported: 'saldo confirmado', confirmed: 'saldo confirmado', del: 'eliminado', active: 'activo', archived: 'archivada', hidden: 'oculta', cat: 'categoría', desc: 'descripción', merch: 'comercio', to: 'cuenta destino', msi: 'meses sin intereses', capital: 'capital', plazo: 'disponibilidad', budgets: 'límite de gasto', anualidad: 'anualidad' };
const CFG = { target: 'Rendimiento objetivo', liquidKeep: 'Efectivo que conservas', minGain: 'Beneficio mínimo', moveCost: 'Costo de mover dinero', estrategia: 'Estrategia de inversión', reparto: 'Orden de tus objetivos', camino: 'Tu camino', ideas: 'Ideas', infl: 'Inflación', isr: 'Impuestos', 'cats:orden': 'Orden de tus categorías' };
const lista0 = s => Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith('choque:') && x?.v && !x.v.visto).map(([k, x]) => ({ k, ...x.v }));
const donde = (s, c) => (c.tipo === 'tx' ? s.tx : c.tipo === 'cfg' || c.tipo === 'seccion' ? null : ['accounts', 'recurring', 'goals'].includes(c.tipo) ? s[c.tipo] : s.wealth?.[c.tipo]);
const texto = v => (v == null || v === false ? 'nada' : v === true ? 'sí' : typeof v === 'number' ? v.toLocaleString('es-MX') : typeof v === 'string' ? v : Array.isArray(v) ? (v.filter(x => x != null && typeof x !== 'object').map(texto).join(' · ') || 'otra versión') : v.title || v.text || v.name || v.label ? String(v.title || v.text || v.name || v.label) : v.pct != null ? `${v.pct}%` : v.amt != null ? `${pesos(v.amt)}${v.date ? ` el ${v.date}` : ''}` : 'otra versión');
export const lista = s => lista0(s).sort((a, b) => b.at - a.at).map(c => {
  const x = donde(s, c)?.find(q => q.id === c.id), sec = c.tipo === 'cfg' || c.tipo === 'seccion', saldo = c.tipo === 'cfg' && c.id.startsWith('saldos:') && s.accounts.find(a => a.id === c.id.slice(7));
  const borra = c.tipo === 'tx' && c.campo === 'del', vivo = z => (z ? 'eliminado' : 'sigue registrado');
  return { k: c.k, at: c.at, titulo: saldo ? saldo.name : sec ? (c.tipo === 'seccion' ? (c.id === 'budgets' ? c.campo : 'Preferencia') : CFG[c.id] || (c.id.startsWith('cat:') ? `Categoría ${c.id.slice(4)}` : 'Preferencia')) : x?.name || (c.tipo === 'tx' && x ? `${x.desc || x.cat || TIPO.tx} · ${pesos(x.amt)} · ${x.date}` : c.nombre) || TIPO[c.tipo], que: borra ? 'si se elimina' : saldo ? 'saldo confirmado' : c.tipo === 'seccion' ? CAMPO[c.id] || 'valor' : sec ? 'valor' : CAMPO[c.campo] || 'un dato', quedo: borra ? vivo(c.gano) : texto(c.gano), otro: borra ? vivo(c.perdio) : texto(c.perdio), puede: c.tipo !== 'cfg' && c.tipo !== 'seccion' ? !!x : c.tipo === 'seccion' || c.campo === '=' || c.campo[0] === '_' };
});
export const visto = (s, k) => { const x = s.wealth.cfg[k]; if (x) { const { tipo, id, campo, at } = x.v; R.setCfg(s, k, { tipo, id, campo, at, visto: C.todayStr() }); } };
// Usar el otro valor es una edición normal, hecha hoy: se sincroniza y se puede volver a cambiar
export function usaOtro(s, k) {
  const c = s.wealth?.cfg?.[k]?.v; if (!c) return false; const l = donde(s, c);
  // Con la fecha que tenía: no por elegirlo hoy está vigente
  if (c.tipo === 'cfg') { const v = c.campo === '=' ? c.perdio : C.conRenglon(c.id, R.cfg(s, c.id), c.campo, c.perdio); if (v === undefined) return false; R.setCfg(s, c.id, v, c.fecha || undefined); }
  else if (c.tipo === 'seccion') { s[c.id] = { ...s[c.id] }; if (c.perdio == null) delete s[c.id][c.campo]; else s[c.id][c.campo] = c.perdio; }
  else if (c.tipo === 'tx') { const x = l.find(q => q.id === c.id); if (!x) return false; if (c.campo === 'del') { if (c.perdio && !x.del) C.deleteTx(s, x.id); else if (!c.perdio && x.del) C.restoreTx(s, x.id); } else C.updateTx(s, x.id, { [c.campo]: c.perdio ?? undefined }); }
  else { const x = l?.find(q => q.id === c.id); if (!x) return false; const f = C.camposDe(c.tipo, c.campo); f.forEach((n, i) => { const v = f.length === 1 ? c.perdio : c.perdio?.[i]; if (v == null) delete x[n]; else x[n] = v; }); if (C.necesitaVerificar(c.tipo, c.campo) && x.verified) x.verified = null; } // la fecha era del otro valor
  visto(s, k); return true;
}
