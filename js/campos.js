// Une dos versiones de una misma cosa DATO POR DATO: confirmar un saldo en el iPhone no borra el nombre que cambiaste en la Mac.
// Lo usan stampChanges (core.js) al guardar y merge (sync.js) al sincronizar. No importa nada de la app.
//
// Cada elemento editado lleva `fu`: { grupo: [hora, huella, ...anteriores] }
//   huella     del valor. Si no coincide con el valor actual, lo cambió una versión que no conoce fu (2.2.1): vale la hora del elemento.
//   anteriores los valores que se conocían al escribirlo ("huella@hora"). Si el valor del otro lado está ahí, solo es viejo.
//              Si no está, los dos cambiaron lo mismo sin saberlo: es un choque. Manda el más reciente y el otro queda anotado.
// Los datos que solo tienen sentido juntos forman un grupo y viajan juntos (corte, día de pago y lo que debías con esas fechas).
const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(i => [i, v[i]])) : v));
const vacio = v => v == null || v === false || v === '' || (Array.isArray(v) && !v.length);
// "No", "nada escrito" y "no se sabe" son respuestas distintas: solo null y undefined valen igual
export function huella(v) { // cyrb53, recortada a 8 letras
  if (v == null) return '0'; const s = canon(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).slice(-8);
}
export const MAX = 12; // valores anteriores que se recuerdan por dato

// ---------- Qué viaja junto ----------
const JUNTOS = {
  accounts: { fechas: ['cutDay', 'payDay', 'ciclos'], tasa: ['rate', 'rateDate', 'rateHist', 'rateAfter', 'promo', 'promoEnd'], limite: ['limit', 'rateOver'], clase: ['type', 'block'], capital: ['capKnown', 'capUnknown'], requisito: ['req', 'reqMonth', 'rateNoReq'], plazo: ['liq', 'maturity'] },
  recurring: { cobro: ['amt', 'freq', 'day'], clase: ['kind', 'cat'] },
  goals: {},
  products: { tasa: ['rate', 'rateAfter', 'promo', 'promoEnd'], limite: ['limit', 'rateOver'], requisito: ['req', 'reqOk', 'rateNoReq'] },
  plans: { origen: ['acc', 'goal', 'amt', 'was'], destino: ['kind', 'date'] }, // con meta no lleva monto; con cuenta, sí
  cards: { anualidad: ['fee', 'feePer', 'feeIva', 'feeAt', 'waive', 'feeUndated', 'feeUrl'], recompensa: ['reward', 'base', 'pointValue', 'rules', 'exclude', 'capMonth', 'capYear', 'minRedeem'], requisito: ['reqs', 'reqOk'] },
  insts: {}
};
export const TIPOS = Object.keys(JUNTOS);
// Un dato "verificado" vale para la versión que se verificó: si ganó la tasa del otro lado, gana también su fecha de verificación
const VERIFICA = { accounts: g => g === 'tasa', products: g => g === 'tasa' || g === 'limite', cards: g => !['hist', 'verified', 'name', 'note', 'acc', 'carry', 'useShare', 'del'].includes(g) };
export const necesitaVerificar = (tipo, g) => !!VERIFICA[tipo]?.(g);
const HIST = { products: 24, cards: 12 }; // historiales: se juntan los renglones de los dos lados
const META = new Set(['id', 'upd', 'fu']);
const INV = Object.fromEntries(TIPOS.map(k => [k, Object.fromEntries(Object.entries(JUNTOS[k]).flatMap(([g, l]) => l.map(f => [f, g])))]));
export const datosDe = (tipo, g) => JUNTOS[tipo]?.[g] || [g];
const grupoDe = (tipo, f) => INV[tipo]?.[f] || f;
const crudo = (x, tipo, g) => { const l = datosDe(tipo, g); return l.length === 1 ? x?.[l[0]] : l.every(f => x?.[f] == null) ? null : l.map(f => x?.[f] ?? null); };
const valor = (x, tipo, g) => (g === 'del' ? (x?.del ? true : null) : crudo(x, tipo, g)); // borrarlo a distinta hora es lo mismo
const grupos = (tipo, ...xs) => [...new Set(xs.flatMap(x => (x ? [...Object.keys(x).filter(f => !META.has(f)).map(f => grupoDe(tipo, f)), ...Object.keys(x.fu || {})] : [])))];

// ---------- Una entrada por dato ----------
const id = e => `${e.h}@${e.t.toString(36)}`, horaDe = s => parseInt(s.slice(s.indexOf('@') + 1), 36) || 0, huellaDe = s => s.slice(0, s.indexOf('@'));
const orden = l => [...new Set(l)].sort((a, b) => horaDe(a) - horaDe(b) || (a < b ? -1 : 1)).slice(-MAX);
// fu y el valor real → { t, h, anc }. Sin fu, todo tiene la hora del elemento y no se sabe qué había antes (base)
function entrada(fu, g, v, upd) {
  const h = huella(v); if (!fu) return { t: upd, h, anc: [], base: true };
  const e = fu[g]; if (!e) return h === '0' ? { t: 0, h, anc: [] } : { t: upd, h, anc: ['0@0'] };
  const anc = e.slice(2); return e[1] === h ? { t: e[0], h, anc } : { t: Math.max(upd, e[0] + 1), h, anc: orden([...anc, `${e[1]}@${e[0].toString(36)}`]) };
}
const saca = e => [e.t, e.h, ...e.anc];
// ¿Quien escribió a ya conocía b?
const sabe = (a, b) => {
  if (!b.t && b.h === '0') return true; if (!a.anc.length) return false; if (a.anc.includes(id(b))) return true;
  if (!b.anc.length && (b.t <= horaDe(a.anc[0]) || a.anc.some(x => huellaDe(x) === b.h))) return true; // b nunca se editó: es de donde partió a
  return a.anc.length >= MAX && b.t < horaDe(a.anc[0]);
};
// Devuelve { lado: 0 | 1, e, choque }
function elige(a, b, va, vb) { // va, vb: el valor tal cual, para desempatar igual en los dos dispositivos
  const anc = orden([...a.anc, ...b.anc]), mayor = canon(vb ?? null) > canon(va ?? null) ? 1 : 0;
  if (a.h === b.h) { const l = b.t > a.t ? 1 : a.t > b.t ? 0 : mayor, w = l ? b : a; return { lado: l, e: { t: w.t, h: w.h, anc: orden([...anc, ...(a.t !== b.t ? [id(l ? a : b)] : [])]) } }; }
  const ab = sabe(a, b), ba = sabe(b, a), l = ab !== ba ? (ab ? 0 : 1) : b.t > a.t ? 1 : a.t > b.t ? 0 : mayor, w = l ? b : a, p = l ? a : b;
  return { lado: l, e: { t: Math.max(w.t, p.anc.length || ab === ba ? p.t : 0), h: w.h, anc: orden([...anc, id(p), ...(w.t < p.t ? [id(w)] : [])]) }, choque: !ab && !ba };
}

// Confirmar el mismo día con cifras distintas sí es un choque; en otro día o con la misma cifra, solo manda la más reciente
const CONFIRMA = (g, a, b) => g === 'confirmed' || g === 'verified' || (g === 'reported' && !!a && !!b && (a.date !== b.date || a.amt === b.amt));

// Una restauración se guarda un instante después de su hora: eso no es una edición. Lo exacto viene en resetFin; una versión anterior no lo anota y se suponen 5 s
export const finDe = s => (s?.resetFin?.r && s.resetFin.r === s.resetAt ? s.resetFin.t : (s?.resetAt || 0) + 5000);
const nada = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const juntaHist = (a, b, max) => [...new Map([...(a || []), ...(b || [])].map(h => [canon(h), h])).entries()].sort((p, q) => String(p[1].until || '').localeCompare(String(q[1].until || '')) || (p[0] < q[0] ? -1 : 1)).map(p => p[1]).slice(-max);

// ---------- Unir un elemento ----------
const limpio = x => { const { upd, ...r } = x; return canon(r); };
// Hora del resultado: si no es idéntico a quien tenía la más alta, sube uno. Así una versión anterior también lo acepta y no se quedan
// subiendo cada quien el suyo
const horaFinal = (x, y, out) => { const m = Math.max(x.upd || 0, y.upd || 0), c = limpio(out); return [x, y].every(z => (z.upd || 0) < m || limpio(z) === c) ? m : m + 1; };
// piso: lo que y cambió hasta esa hora no cuenta (ya mandó una restauración). anota(grupo, gana, pierde, hora, clave)
export function une(tipo, x, y, { antes, piso = 0, fin = piso + 5000, anota = null }) {
  if (x === y || canon(x) === canon(y)) return x; if (!x.fu && !y.fu) return antes(x, y);
  if (piso && !y.fu) return antes(x, y);
  const out = { id: x.id }, fu = {}, lados = {}, dif = [], choques = [], vals = {};
  for (const g of grupos(tipo, x, y)) {
    const va = valor(x, tipo, g), vb = valor(y, tipo, g), a = entrada(x.fu, g, va, x.upd || 0), b = entrada(y.fu, g, vb, y.upd || 0);
    if (g === 'hist' && HIST[tipo] && [va, vb].every(v => v == null || Array.isArray(v)) && !(piso && b.t <= piso) && a.h !== b.h) { const v = juntaHist(va, vb, HIST[tipo]), h = huella(v), w = h === a.h ? a : h === b.h ? b : { t: Math.max(a.t, b.t) }; vals.hist = v; lados.hist = 0; fu.hist = { t: w.t, h, anc: orden([...a.anc, ...b.anc, ...[a, b].filter(e => e !== w).map(id)]) }; continue; }
    const r = piso && b.t <= piso ? { lado: 0, e: a } : elige(a, b, crudo(x, tipo, g), crudo(y, tipo, g)); lados[g] = r.lado; fu[g] = r.e; if (a.h !== b.h) dif.push([g, r.e.t]);
    const trae = piso && r.lado && datosDe(tipo, g).filter(f => huella(x[f]) !== huella(y[f])).length > 1; // el grupo editado después trae datos de antes de la copia
    if (((r.choque && (!piso || a.t > fin)) || trae) && !CONFIRMA(g, va, vb) && !(nada(va) && nada(vb))) choques.push([g, r.lado ? vb : va, r.lado ? va : vb, Math.max(a.t, b.t), id(r.lado ? a : b)]);
  }
  // Si ganaron datos de los dos lados, nadie verificó la mezcla: queda la fecha más antigua (o ninguna)
  const dep = VERIFICA[tipo], de = new Set(dep ? dif.filter(([g]) => dep(g)).map(([g]) => lados[g]) : []);
  if (de.size && 'verified' in lados) { const l = de.size === 1 ? [...de][0] : String(x.verified || '') === String(y.verified || '') ? lados.verified : String(x.verified || '') < String(y.verified || '') ? 0 : 1, z = l ? y : x; lados.verified = l; fu.verified = entrada(z.fu, 'verified', z.verified, z.upd || 0); }
  // Borrado en un lado y editado después en el otro: se queda, como siempre; si la edición fue antes, queda borrado. En los dos casos se anota
  if (vacio(x.del) !== vacio(y.del) && fu.del) {
    const l = vacio(x.del) ? 1 : 0, borra = l ? y : x, sigue = l ? x : y, eb = entrada(borra.fu, 'del', borra.del, borra.upd || 0), es = entrada(sigue.fu, 'del', sigue.del, sigue.upd || 0);
    if (!sabe(es, eb)) {
      const nuevos = grupos(tipo, sigue).filter(g => g !== 'del').map(g => [entrada(sigue.fu, g, valor(sigue, tipo, g), sigue.upd || 0), entrada(borra.fu, g, valor(borra, tipo, g), borra.upd || 0)]).filter(([s, b]) => s.h !== b.h && s.anc.length && !sabe(b, s)).map(([s]) => s.t), t = Math.max(0, ...nuevos);
      if (t && !piso) { const vive = t > eb.t; if (vive) { lados.del = 1 - l; fu.del = { t, h: '0', anc: orden([...es.anc, ...eb.anc, id(eb), id(es)]) }; } choques.push(['del', vive ? null : true, vive ? true : null, Math.max(t, eb.t), id(vive ? eb : { t, h: '0' })]); }
    }
  }
  for (const g of Object.keys(lados)) for (const f of datosDe(tipo, g)) { const v = (lados[g] ? y : x)[f]; if (v != null) out[f] = v; else if (x[f] === null || y[f] === null) out[f] = null; }
  Object.assign(out, vals); out.fu = Object.fromEntries(Object.keys(fu).sort().map(g => [g, saca(fu[g])])); out.upd = horaFinal(x, y, out);
  if (anota) for (const c of choques) anota(...c, out);
  return out;
}

// ---------- Marcar lo que cambió al guardar ----------
export function marca(tipo, antes, x, t) {
  const p = antes.fu ? antes : null, fu = {}, upd = antes.upd || 0; let max = Math.max(t, x.upd || 0);
  const l = grupos(tipo, antes, { ...x, fu: null }).map(g => [g, entrada(p?.fu, g, valor(antes, tipo, g), upd), valor(x, tipo, g)]);
  for (const [, e] of l) max = Math.max(max, e.t + 1);
  let cambio = false;
  for (const [g, e, v] of l) { const h = huella(v); if (h === e.h) { if (e.t || e.h !== '0') fu[g] = e; } else { cambio = true; fu[g] = { t: max, h, anc: orden([...e.anc, id(e)]) }; } }
  // Lo que se quitó también se recuerda, sin caducar: si no, un dispositivo que vuelve meses después lo reviviría
  if (!cambio && !antes.fu) { delete x.fu; return; }
  x.fu = Object.fromEntries(Object.keys(fu).sort().map(g => [g, saca(fu[g])])); if (cambio) x.upd = max;
}
// Con una hoja abierta llegaron cambios de otro dispositivo y al guardar el formulario se reescribe todo.
// Lo que quedó igual que al abrir la hoja no lo cambiaste tú: se respeta lo que llegó. Si cambiaste justo eso, manda lo tuyo y lo que llegó se anota.
export function respeta(tipo, abierto, llego, x, anota = null) {
  for (const g of grupos(tipo, llego, { ...x, fu: null })) { const v = valor(x, tipo, g), l = valor(llego, tipo, g), a = huella(valor(abierto, tipo, g)), h = huella(v); if (h === huella(l)) continue; if (h !== a) { if (anota && huella(l) !== a && !['hist', 'verified'].includes(g) && !CONFIRMA(g, v, l)) { const e = entrada(llego.fu, g, l, llego.upd || 0); anota(g, v, l, e.t, id(e), x); } continue; } for (const f of datosDe(tipo, g)) { if (llego[f] === undefined) delete x[f]; else x[f] = llego[f]; } }
}

const solo = z => (z && typeof z === 'object' && 'v' in z ? z.v : z);
export function respetaMapa(abierto, llego, x, anota = null) { for (const k in llego) { const h = huella(solo(x[k])), l = huella(solo(llego[k])), a = huella(solo(abierto[k])); if (h === l) continue; if (h === a) x[k] = llego[k]; else if (anota && l !== a) anota(k, solo(x[k]) ?? null, solo(llego[k]) ?? null, llego[k]?.date || null, l); } }
export const avisaCfg = k => !CALLA.test(k) && !forma(k);

// ---------- Configuración (wealth.cfg) ----------
// Mapas y listas donde cada renglón es independiente. Lo demás se une completo, y si los dos lo cambiaron, se anota
const MAPAS = { ajustesVistos: 1, hallazgos: 1, revisionLuego: 1, pasoLuego: 1, camino: 1, reparto: 1 }, LISTAS = { ideas: 'id', moneySeen: 'id' };
const RITMO = { paceFrom: 'pace', yearsFrom: 'years' };
const esObj = v => v && typeof v === 'object' && !Array.isArray(v);
const forma = k => (MAPAS[k] ? 'mapa' : LISTAS[k] || (k.startsWith('saldos:') ? 'date' : null));
const abreCfg = (k, x) => {
  const f = forma(k), v = x?.v, base = { id: k, upd: x?.upd || 0, ...(x?.fu ? { fu: x.fu } : {}) };
  if (f === 'mapa' && (v == null || esObj(v))) { const o = {}; for (const i in v || {}) if (k !== 'reparto' || !RITMO[i]) o['_' + i] = k === 'reparto' && ['pace', 'years'].includes(i) ? (v[i] == null || v[i] === '' ? null : [v[i], v[i + 'From'] ?? null]) : v[i]; return { ...base, ...o }; }
  if (f && f !== 'mapa' && (v == null || Array.isArray(v)) && !(v || []).some(z => !z || z[f] == null)) return { ...base, ...Object.fromEntries((v || []).map(z => ['_' + z[f], z])) };
  return { ...base, '=': v ?? null };
};
const cierraCfg = (k, o) => {
  if ('=' in o) return o['=']; const f = forma(k), l = Object.entries(o).filter(([i, v]) => i[0] === '_' && !(v == null)).map(([i, v]) => [i.slice(1), v]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (f === 'mapa') return l.length ? Object.fromEntries(k === 'reparto' ? l.flatMap(([i, v]) => (Array.isArray(v) && ['pace', 'years'].includes(i) ? [[i, v[0]], [i + 'From', v[1]]] : [[i, v]])) : l) : null;
  return l.length ? l.map(([, v]) => v).sort((a, b) => String(a.date || a.at || '').localeCompare(String(b.date || b.at || '')) || (canon(a) < canon(b) ? -1 : 1)) : null;
};
// Ruido: fotos, borradores y registros internos. Se unen igual que siempre, sin anotar choques
const CALLA = /^(choque:|px:|px[rcdf]:|reg:|sello:|campos$|cierre:|fijo:|riskDraft$|simRate$|refsBefore$|wiped$|moneySeen$|hallazgos$|revisionLuego$|pasoLuego$|ajustesVistos$|saldos:|estado:|meta:|aviso:|calendario$)/;
export const CON_HORA = k => !/^(choque:|px:|px[rcdf]:|reg:|sello:|campos$|cierre:|refsBefore$|wiped$)/.test(k);
// Precios guardados (motores/precios.js). No gana lo último que se escribió, sino el cierre más cercano a fin de mes; los recientes se juntan por día.
// Si queda un valor distinto al del más nuevo, sube la hora: así una versión anterior lo acepta y no se lo regresan sin fin
export const RECIENTES = 12;
function unePrecio(k, x, y) {
  const mayor = (a, b) => (canon(a) > canon(b) ? a : b), a = x.v, b = y.v, nuevo = (x.upd || 0) === (y.upd || 0) ? mayor(x, y) : (x.upd || 0) > (y.upd || 0) ? x : y; if (!a || !b) return a ? x : b ? y : nuevo; let v;
  // El mismo precio conocido en dos días distintos: vale el primero en que se supo
  const antes = (p, q) => (p.k && q.k && p.k > q.k ? q : p);
  if (/^px[rd]:/.test(k)) { const m = new Map(); for (const [o, l] of [[x, a.l], [y, b.l]]) for (const r of l || []) { const q = m.get(r[0]); m.set(r[0], !q ? { o, r } : q.r[1] === r[1] && q.r[2] === r[2] ? (q.r[4] && r[4] && q.r[4] !== r[4] ? (q.r[4] < r[4] ? q : { o, r }) : canon(q.r) === canon(r) ? q : { o: q.o, r: mayor(q.r, r) }) : (q.o.upd || 0) === (o.upd || 0) ? { o, r: mayor(q.r, r) } : (q.o.upd || 0) > (o.upd || 0) ? q : { o, r }); } v = { l: [...m.values()].map(q => q.r).sort((p, q) => (p[0] < q[0] ? -1 : 1)).slice(k.startsWith('pxr:') ? -RECIENTES : 0) }; }
  else { const c = k.startsWith('pxc:'), ma = a.m || 0, mb = b.m || 0, na = a.s === 'manual', g = c && na !== (b.s === 'manual') ? (na ? a : b) : ma !== mb ? (ma > mb ? a : b) : a.d !== b.d ? (a.d > b.d ? a : b) : a.p === b.p && a.c === b.c ? antes(nuevo.v, nuevo.v === a ? b : a) : nuevo.v, otro = c && !(a.p === b.p && a.c === b.c) ? [g === a ? b : a].map(({ p, c, d, s, k }) => ({ p, c, d, s, k })) : [], w = [...new Map([...(a.was || []), ...(b.was || []), ...otro].map(r => [canon(r), r])).values()].sort((p, q) => (canon(p) < canon(q) ? -1 : 1)); v = { ...g, ...(w.length ? { was: w } : {}) }; }
  const upd = Math.max(x.upd || 0, y.upd || 0), igual = canon(v) === canon(nuevo.v); return { ...nuevo, v, upd: igual ? upd : upd + 1 };
}
// Registro permanente (motores/registro.js): se juntan todas las filas de los dos lados, también después de restaurar. Una fila nunca reemplaza a otra, así que nadie puede adelantar cuándo se supo algo al unir
export const ordenRegistro = (a, b) => ((a?.d || '') !== (b?.d || '') ? ((a?.d || '') < (b?.d || '') ? -1 : 1) : (a?.r || 0) - (b?.r || 0) || (canon(a) < canon(b) ? -1 : canon(a) > canon(b) ? 1 : 0));
function uneRegistro(x, y) {
  const l = z => (Array.isArray(z.v?.l) ? z.v.l : []), nuevo = (x.upd || 0) === (y.upd || 0) ? (canon(x) > canon(y) ? x : y) : (x.upd || 0) > (y.upd || 0) ? x : y, v = { l: [...new Map([...l(x), ...l(y)].map(r => [canon(r), r])).values()].sort(ordenRegistro) }, upd = Math.max(x.upd || 0, y.upd || 0);
  return { ...nuevo, v, upd: canon(v) === canon(nuevo.v) ? upd : upd + 1 };
}
export function uneCfg(k, x, y, { antes, piso = 0, fin = piso + 5000, anota = null }) {
  if (canon(x) === canon(y)) return x; if (k.startsWith('reg:')) return uneRegistro(x, y); if (/^px[rcd]?:/.test(k) && !piso) return unePrecio(k, x, y); if (!CON_HORA(k) || (!x.fu && !y.fu) || (piso && !y.fu)) return antes(x, y);
  const a = abreCfg(k, x), b = abreCfg(k, y); if (('=' in a) !== ('=' in b)) return antes(x, y);
  const u = une('cfg', a, b, { antes: (p, q) => (antes(x, y) === x ? p : q), piso, fin, anota: !anota || CALLA.test(k) || (k === 'infl' && x.v?.pct === y.v?.pct) ? null : (g, gana, pierde, at, clave) => anota(g, gana, pierde, at, clave, { fecha: g === '=' ? (canon(pierde ?? null) === canon(x.v ?? null) ? x : y).date || null : null }) }), m = antes(x, y);
  const date = [x, y].filter(z => (z.date || '') > '').map(z => z.date).sort(), igual = canon(x.v ?? null) === canon(y.v ?? null);
  const out = { v: cierraCfg(k, u), date: igual ? date.at(-1) ?? null : '=' in u ? (canon(u['=']) === canon(x.v ?? null) ? x : y).date ?? null : date.at(-1) ?? null, upd: 0, fu: u.fu };
  if (out.v == null && Array.isArray(m.v)) out.v = []; else if (out.v == null && esObj(m.v)) out.v = {};
  out.upd = horaFinal(x, y, out); return out;
}
// Pone un solo renglón de un mapa o lista (para recuperar el otro valor de un cambio cruzado)
export const conRenglon = (k, v, campo, valor) => { const o = abreCfg(k, { v }); if ('=' in o || campo[0] !== '_') return undefined; delete o.id; delete o.upd; if (valor == null) delete o[campo]; else o[campo] = valor; return cierraCfg(k, o) ?? (Array.isArray(v) ? [] : {}); };
export function marcaCfg(k, antes, x, t) {
  if (!CON_HORA(k)) return; if (!antes) { if (CALLA.test(k) || x.fu) return; antes = { v: null, upd: 0 }; } const a = abreCfg(k, antes), b = abreCfg(k, x), mezcla = ('=' in a) !== ('=' in b); if (mezcla) { delete x.fu; return; }
  marca('cfg', a, b, t); if (b.fu) x.fu = b.fu; else delete x.fu; x.upd = Math.max(x.upd || 0, b.upd || 0);
}

// ---------- Secciones con hora por dato (settings, budgets…) ----------
// El valor lo eligen las marcas de siempre (stamps). Aquí solo se sabe si los dos lo cambiaron a la vez
export const SECCIONES = ['settings', 'budgets', 'catClass', 'assets', 'etfWeights'];
const SIN_AVISO = /^settings\/(privacy|lastBackup)$/;
// Viven en wealth.cfg.campos: ahí una versión anterior los conserva sin tocarlos
export function marcaSeccion(campos, n, antes, v, t) { const p = campos[n], e = entrada(p ? { x: p } : null, 'x', antes, 0); if (huella(v) === e.h) return; campos[n] = [Math.max(t, e.t + 1), huella(v), ...orden([...e.anc, id(e)])]; }
export function uneSecciones(x, y, out, anota) {
  const A = x.wealth?.cfg?.campos, B = y.wealth?.cfg?.campos; if (!A && !B) return null; const ca = A?.v || {}, cb = B?.v || {}, o = {};
  for (const n of [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort()) {
    const i = n.indexOf('/'), k = n.slice(0, i), c = n.slice(i + 1), va = x[k]?.[c], vb = y[k]?.[c], vo = out[k]?.[c];
    const E = (z, cz, v) => { const t = (z.stamps || {})[n] || 0; return cz[n] ? entrada({ x: cz[n] }, 'x', v, t) : { t, h: huella(v), anc: [] }; }, a = E(x, ca, va), b = E(y, cb, vb), h = huella(vo);
    const w = a.h !== h ? b : b.h !== h ? a : b.t > a.t ? b : a, p = w === a ? b : a; o[n] = [w.t, w.h, ...orden([...a.anc, ...b.anc, ...(p.t !== w.t || p.h !== w.h ? [id(p)] : [])])];
    if (anota && a.h !== b.h && !sabe(a, b) && !sabe(b, a) && !SIN_AVISO.test(n) && !(n === 'settings/infl' && va?.pct === vb?.pct)) anota(k, c, vo, w === a ? vb : va, Math.max(a.t, b.t), id(p));
  }
  const z = { v: o, date: null }; z.upd = horaFinal(A || {}, B || {}, z); return z;
}
