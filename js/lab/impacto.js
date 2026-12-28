// Noticias por lo que te cambian a TI, en pesos. Lo que no te toca no se muestra. Solo entran hechos con fuente y fecha.
// Cuenta el efecto directo sobre lo que tienes hoy; no predice qué hará el mercado después.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import * as G from '../riesgo.js';
import { layers } from '../capas.js';
import { minYear } from '../dinero.js';
const { r2 } = C, sum = (l, f) => r2(l.reduce((t, x) => t + (f(x) || 0), 0)), $ = n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 0 }), nt = C.normTxt;
// hecho: { id, tipo, fuente, fecha, t, ... }
//   tasa: { puntos, cuentas? }  dolar: { de, a }  inflacion: { de, a }  empresa: { ticker, pct }  sector: { sector, pct }  comision: { inst, amt }  regla: { inst?, t }
export const TIPOS = ['tasa', 'dolar', 'inflacion', 'empresa', 'sector', 'comision', 'regla'];
export function impacto(s, h, asOf = C.todayStr()) {
  if (!TIPOS.includes(h.tipo)) return { ok: false, why: 'No es un tipo de hecho conocido.' }; if (!h.fuente || !/^\d{4}-\d\d-\d\d$/.test(h.fecha || '')) return { ok: false, why: 'Sin fuente o fecha no se toma en cuenta.' }; if (h.fecha > asOf) return { ok: false, why: 'Tiene una fecha futura.' };
  const x = G.exposures(s, asOf), lay = layers(s, asOf), v = C.balances(s, asOf), base = { ok: true, id: h.id, t: h.t || '', fuente: h.fuente, fecha: h.fecha, tipo: h.tipo, cuando: 'hoy', certeza: 'estimado', falta: [] }, res = (amt, sobre, why, o = {}) => ({ ...base, amt: r2(amt) || 0, sobre: r2(sobre), why, ...o });
  if (h.tipo === 'tasa') { if (!Number.isFinite(h.puntos)) return { ok: false, why: 'Falta cuánto cambió la tasa.' }; const l = s.accounts.filter(a => a.type === 'ahorro' && a.liq !== 'congelada' && !a.archived && ['ahorro', 'patrimonio'].includes(a.block) && a.rate > 0 && (!h.cuentas || h.cuentas.includes(a.id))), b = sum(l, a => Math.max(0, v[a.id] || 0)); return res(b * h.puntos / 100, b, `Si tus cuentas cambiaran lo mismo, serían ${$(b * h.puntos / 100)} al año. Cada banco decide si la mueve y cuándo.`, { cuando: 'al año', certeza: 'posible' }); }
  if (h.tipo === 'dolar') { if (!(h.de > 0 && h.a > 0)) return { ok: false, why: 'Falta el tipo de cambio.' }; return res(x.usd * (h.a / h.de - 1), x.usd, 'Lo que tienes ligado al dólar vale distinto en pesos. No es una ganancia ni una pérdida realizada.', { falta: x.usdUnknown > 0 ? [`No se sabe si ${$(x.usdUnknown)} dependen del dólar.`] : [] }); }
  if (h.tipo === 'inflacion') { if (!Number.isFinite(h.de) || !Number.isFinite(h.a)) return { ok: false, why: 'Falta la inflación anterior y la nueva.' }; const b = lay.neto > 0 ? lay.neto : 0; return res(-b * (h.a - h.de) / 100, b, 'Poder de compra que pierde o conserva tu dinero en un año.', { cuando: 'al año' }); }
  if (h.tipo === 'empresa') { if (!Number.isFinite(h.pct)) return { ok: false, why: 'Falta cuánto se movió.' }; const b = x.company[h.ticker] || 0, max = G.mostIn(x, h.ticker), dir = x.instrument[h.ticker] || 0; return res(b * h.pct / 100, b, dir ? (b > dir ? 'Cuenta lo que tienes directo y dentro de tus ETFs.' : 'Lo que tienes directo.') : 'La tienes solo dentro de tus ETFs.', { falta: max == null ? ['No se conoce lo que hay dentro de alguno de tus ETFs.'] : max > b + 1 ? [`Podrías tener hasta ${$(max)}, contando lo que no se conoce de tus ETFs.`] : [] }); }
  if (h.tipo === 'sector') { if (!Number.isFinite(h.pct)) return { ok: false, why: 'Falta cuánto se movió.' }; const b = G.at(x.sector, h.sector); return res(b * h.pct / 100, b, 'Lo que tienes en ese sector, sin contar ETFs amplios.', { falta: x.secUnknown > 0 ? [`Hay ${$(x.secUnknown)} sin sector.`] : [] }); }
  const l = s.accounts.filter(a => !a.archived && h.inst && nt(a.inst || a.name) === nt(h.inst)); if (h.tipo === 'comision') { if (!(h.amt >= 0)) return { ok: false, why: 'Falta el monto de la comisión.' }; return res(l.length ? -h.amt : 0, sum(l, a => Math.max(0, v[a.id] || 0)), l.length ? 'Tienes cuenta ahí.' : 'No tienes cuenta ahí.', { cuando: 'al año' }); }
  return { ...base, amt: null, sobre: sum(l, a => Math.max(0, v[a.id] || 0)), why: h.inst ? (l.length ? 'Afecta a una institución donde tienes dinero.' : 'No tienes nada ahí.') : 'No se puede calcular en pesos.' };
}
// Ordena por pesos. Lo que no llega a tu mínimo queda en "sin efecto", contado pero sin mostrar
export function relevantes(s, hechos, { asOf = C.todayStr(), max = 3 } = {}) {
  const min = Math.max(1, minYear(s)), vistos = new Set(), si = [], no = [], mal = [];
  for (const h of hechos) { const k = h.id || `${h.tipo}|${h.fecha}|${h.t}`; if (vistos.has(k)) continue; vistos.add(k); const r = { ...impacto(s, h, asOf), id: k }; if (!r.ok) mal.push({ ...h, why: r.why }); else if (r.amt == null ? r.sobre > 0 : Math.abs(r.amt) >= min) si.push(r); else no.push(r); }
  si.sort((a, b) => Math.abs(b.amt ?? 0) - Math.abs(a.amt ?? 0) || (a.fecha < b.fecha ? 1 : -1) || (a.id < b.id ? -1 : 1)); return { mostrar: si.slice(0, max), mas: Math.max(0, si.length - max), sinEfecto: no.length, rechazadas: mal, nada: !si.length };
}
