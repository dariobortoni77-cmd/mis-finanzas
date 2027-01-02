// Contabilidad independiente, en centavos enteros. No importa nada de Norte.
// Evento: { id, f, t, m, c, a?, tk?, q?, fee?, usd?, feeU?, desc }. Cada evento reparte cantidades entre cuentas; gasto e ingreso son las únicas que cambian el patrimonio sin ser mercado.
export const efecto = e => ({ gasto: [[e.c, -e.m]], ingreso: [[e.c, e.m]], rend: [[e.c, e.m]], reembolso: [[e.c, e.m]], transfer: [[e.c, -e.m], [e.a, e.m]], compra: e.usd ? [[e.c + ':USD', -e.usd - (e.feeU || 0)]] : [[e.c, -e.m - (e.fee || 0)]], venta: e.usd ? [[e.c + ':USD', e.usd - (e.feeU || 0)]] : [[e.c, e.m - (e.fee || 0)]], cambio: [[e.c, -e.m], [e.c + ':USD', e.usd]], dividendo: [[e.c + ':USD', e.usd]] })[e.t];
const en = (e, c) => efecto(e).filter(x => x[0] === c).reduce((a, x) => a + x[1], 0);
// pasos: lo que hizo la persona. verdad: Map id → evento. Devuelve lo que una contabilidad correcta mostraría con SOLO lo que la persona entregó
export function espera(mundo, pasos) {
  const sabe = new Map(), ini = {}, ajustes = [], reporta = {}; let foto = null;
  const saldo = (c, hasta = '9999') => (ini[c]?.m || 0) + [...sabe.values()].filter(e => e.f <= hasta && !(ini[c] && e.f < ini[c].f)).reduce((a, e) => a + en(e, c), 0);
  const vigentes = (c, hasta = '9999') => { let s = 0; for (const a of ajustes.filter(a => a.c === c).sort((x, y) => x.f.localeCompare(y.f))) { a.v = a.real - saldo(c, a.f) - s; if (a.f <= hasta) s += a.v; } return s; };
  const da = id => { const e = mundo.get(id); if (!e) throw Error('sin evento ' + id); sabe.set(id, e); };
  for (const p of pasos) {
    if (p.hace === 'inicial') ini[p.c] = { m: p.m, f: p.f };
    if (['registra', 'captura'].includes(p.hace)) da(p.ref); if (p.hace === 'importa') p.filas.forEach(x => da(x.ref));
    if (p.hace === 'corrige') da(p.ref); if (p.hace === 'borra') sabe.delete(p.ref);
    if (p.hace === 'reporta') reporta[p.c] = { real: p.real, f: p.f };
    if (p.hace === 'ajusta') { ajustes.push({ c: p.c, f: p.f, real: p.real }); delete reporta[p.c]; }
    if (p.hace === 'respalda') foto = structuredClone({ sabe: [...sabe], ajustes, reporta }); if (p.hace === 'restaura') { sabe.clear(); for (const [k, v] of foto.sabe) sabe.set(k, v); ajustes.length = 0; ajustes.push(...foto.ajustes); }
  }
  const cs = new Set([...Object.keys(ini), ...[...sabe.values()].flatMap(e => efecto(e).map(x => x[0]))]), out = { saldo: {}, provisional: {}, pendiente: {}, gasto: {}, ingreso: {}, titulos: {} };
  for (const c of cs) { const v = vigentes(c); out.saldo[c] = saldo(c) + v; if (ajustes.some(a => a.c === c)) out.provisional[c] = v; if (reporta[c]) out.pendiente[c] = reporta[c].real - saldo(c, reporta[c].f) - vigentes(c, reporta[c].f); }
  for (const e of sabe.values()) { const k = e.f.slice(0, 7); if (e.t === 'gasto' || e.t === 'reembolso') out.gasto[k] = (out.gasto[k] || 0) + (e.t === 'gasto' ? e.m : -e.m); if (e.t === 'ingreso' || e.t === 'rend') out.ingreso[k] = (out.ingreso[k] || 0) + e.m; if (e.tk) out.titulos[e.tk] = +(((out.titulos[e.tk] || 0) + (e.t === 'compra' ? e.q : e.t === 'venta' ? -e.q : 0)).toFixed(8)); }
  return out;
}
export const real = (mundo, ini, c, f) => ini + [...mundo.values()].filter(e => e.f <= f).reduce((a, e) => a + en(e, c), 0);
// Renglones que mandaría el banco de la cuenta c entre dos fechas. desfase: días que tarda en aparecer
export const estado = (mundo, c, de, a, { desfase = {}, sin = [] } = {}) => [...mundo.values()].filter(e => en(e, c) && !sin.includes(e.id)).map(e => ({ ref: e.id, f: dia(e.f, desfase[e.id] || 0), desc: e.banco?.[c] || e.desc, v: en(e, c) })).filter(r => r.f >= de && r.f <= a).sort((x, y) => x.f.localeCompare(y.f));
export const dia = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
