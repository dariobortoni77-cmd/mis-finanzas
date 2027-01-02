import { guardedFetch } from './net.js';
import { intact } from './diario.js';
import { STAMP_KEYED, keyFloor } from './core.js';
import { MARCA, esCompacto, sincroniza } from './compacto.js';
import { uneTx } from './unir-tx.js';
import { TIPOS, SECCIONES, une, uneCfg, uneSecciones, finDe } from './campos.js';
// Sincronización cifrada entre dispositivos usando un repositorio PRIVADO de GitHub.
// Los datos se cifran en el dispositivo (AES-GCM 256, llave derivada de tu
// contraseña con PBKDF2) antes de salir. GitHub solo guarda texto cifrado.

const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = globalThis.crypto.subtle;

export function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));

export async function deriveKey(pass, saltB64) {
  const base = await subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: 250000 }, base, 256);
  return b64(new Uint8Array(bits)); // llave en base64 para guardarla en el dispositivo
}
const aes = keyB64 => subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['encrypt', 'decrypt']);
export const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));

// z: comprimir antes de cifrar ocupa unas 8 veces menos en GitHub y en datos móviles. Una versión que no sepa leerlo diría que la
// contraseña no coincide, así que por ahora solo se LEE. Se activa cuando todos los dispositivos tengan una versión que lo lea.
export async function seal(state, keyB64, salt, z = false) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); let pt = enc.encode(JSON.stringify(state));
  if (z) pt = new Uint8Array(await new Response(new Blob([pt]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await aes(keyB64), pt));
  return JSON.stringify({ app: 'mis-finanzas', v: 1, ...(z ? { z: z === true ? 'gzip' : z } : {}), salt, iv: b64(iv), ct: b64(ct) });
}
export async function open(text, keyB64) {
  const f = JSON.parse(text);
  if (f.app !== 'mis-finanzas') throw new Error('formato');
  try {
    let pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await aes(keyB64), unb64(f.ct));
    if (f.z === 'gzip' || f.z === MARCA) pt = await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return JSON.parse(dec.decode(pt));
  } catch (e) { const err = new Error('contraseña'); err.code = 'pass'; throw err; }
}
export const saltOf = text => JSON.parse(text).salt;

// ---------- Fusión de dos copias ----------
// Movimientos: se unen por id y gana la versión modificada más recientemente
// (alta, edición, baja y restauración marcan la hora). Así no se pierde nada
// registrado en otro dispositivo. Lo demás se toma de la copia guardada más reciente.
const stamp = t => Math.max(t.upd || 0, t.ts || 0, t.del || 0);
// Comparación que no depende del orden de los campos
const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(i => [i, v[i]])) : v));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || canon(a) === canon(b);
// ¿Hay algo que subir? Si lo único distinto es qué versiones conocía cada quien (horas), espera al siguiente cambio real:
// una versión anterior escoge una de las dos copias y, con tres dispositivos, devolvérsela cada vez se subiría sin fin
const sinHoras = s => ({ ...s, tx: (s.tx || []).map(({ horas, ...t }) => t) });
export const nadaQueSubir = (a, b) => same(a, b) || (a.tx?.length === b.tx?.length && canon(sinHoras(a)) === canon(sinHoras(b)));
const top = (x, y) => (canon(y) > canon(x) ? y : x); // empate exacto: los dos dispositivos eligen lo mismo
// Movimiento editado en dos dispositivos a la vez: gana el más reciente y la otra versión queda en su historial
const face = t => { const { hist, upd, del, vio, lote, horas, rec, ...x } = t; return canon(x); };
// Uno lo borró y el otro lo conserva. horas (core.js) dice qué versiones conocía cada quien; si falta o es de otra edición, la hizo una versión anterior y manda el más reciente, como siempre.
// Si nadie se había enterado del otro, se avisa. Y si uno acababa de recuperarlo, se queda: borrar algo que no sabías recuperado no puede quitarlo de los dos en silencio.
const claro = t => t.horas?.[0] === stamp(t), sumaHoras = (yo, ...l) => [yo, ...[...new Set(l.flatMap(t => [stamp(t), ...(claro(t) ? t.horas : [])]))].filter(n => n > 0 && n !== yo).sort((a, b) => b - a)].slice(0, 20);
function borrado(x, y, anota, fin) {
  const d = x.del ? x : y, v = d === x ? y : x, D = stamp(d), V = stamp(v), gana = D > V || (D === V && top(x, y) === d) ? d : v;
  const nuevo = v.rec > fin && !d.horas?.includes(v.rec) && !(d.horas?.length >= 20 && v.rec < d.horas.at(-1)); // lo recuperaron y quien borró no lo sabía
  if (!claro(d) || (gana === v && !claro(v)) || (d.horas.includes(V) && !nuevo) || (claro(v) && v.horas.includes(D)) || V <= fin || D <= fin) return gana;
  const vive = gana === v || nuevo, hora = Math.max(D, V), out = vive ? { ...v, upd: gana === v ? V : hora + 1 } : (v.hist || []).some(h => face(h.before || {}) === face(d)) ? { ...v, del: d.del, upd: hora + 1 } : { ...d }; // si lo recuperas, vuelve con lo que corrigió el otro
  if (!vive) delete out.rec; out.horas = sumaHoras(stamp(out), d, v); if (anota) anota('tx', x.id, 'del', vive ? null : true, vive ? true : null, hora, `${Math.min(D, V)}-${hora}`, { name: v.desc || v.cat || null, fecha: v.date });
  return out;
}
function pickTx(x, y, anota = null, fin = 0) {
  if (x === y || JSON.stringify(x) === JSON.stringify(y)) return x;
  if (!x.del !== !y.del) return historia(historia(borrado(x, y, anota, fin), x.del ? x : y), x.del ? y : x);
  const win = stamp(y) > stamp(x) ? y : stamp(x) > stamp(y) ? x : top(x, y), lose = win === x ? y : x;
  // Si el más reciente ya conocía al otro, no hay nada que mezclar
  return (!(claro(win) && win.horas.includes(stamp(lose))) && uneTx(x, y, anota)) || historia(win, lose);
}
// Lo que perdió queda en el historial del que ganó, y el que ganó ya conoce lo que conocía el otro
function historia(win, lose) {
  // Que se recuperó no se olvida al ganar otra edición. Va con hora nueva: con la misma, una versión anterior lo quitaría y se subiría sin fin
  if (!win.del && !lose.del && (lose.rec || 0) > (win.rec || 0)) { const upd = Math.max(stamp(win), stamp(lose)) + 1; win = { ...win, rec: lose.rec, upd, horas: sumaHoras(upd, win, lose) }; }
  if (claro(win)) { const horas = sumaHoras(stamp(win), win, lose); if (canon(horas) !== canon(win.horas)) win = { ...win, horas }; }
  if (!win.hist && !lose.hist && face(win) === face(lose)) return win;
  const m = new Map(); for (const h of [...(win.hist || []), ...(lose.hist || [])]) m.set(canon(h), h);
  if (face(lose) !== face(win) && ![...m.values()].some(h => face(h.before || {}) === face(lose))) { const { hist, horas, rec, ...before } = lose, h = { at: stamp(lose), before }; m.set(canon(h), h); }
  const hist = [...m.entries()].sort(([i, p], [j, q]) => (p.at || 0) - (q.at || 0) || (i < j ? -1 : 1)).map(e => e[1]);
  return hist.length && canon(hist) !== canon(win.hist || []) ? { ...win, hist } : win;
}
// Une una sección dato por dato. Si ninguno lleva hora propia (versiones anteriores), manda la sección más reciente
function joinKeys(k, a = {}, b = {}, sa, sb, win) {
  const out = {}, fa = k === 'prices' ? 0 : keyFloor(sa, k), fb = k === 'prices' ? 0 : keyFloor(sb, k);
  for (const i of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const n = k + '/' + i, x = a?.[i], y = b?.[i], p = Math.max(sa[n] || 0, fa), q = Math.max(sb[n] || 0, fb);
    let v = p > q ? x : q > p ? y : win === a ? x : y;
    if (k === 'prices') v = !x ? y : !y ? x : (y.date || '') > (x.date || '') ? y : (x.date || '') > (y.date || '') ? x : p === q ? top(x, y) : v; // primero la fecha del precio
    if (v !== undefined) out[i] = v;
  }
  return out;
}
const joinStamps = (a = {}, b = {}) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = Math.max(a[k] || 0, b[k] || 0) || undefined; return o; };
function unionBy(a = [], b = [], pick) {
  const m = new Map(a.map(x => [x.id, x]));
  for (const x of b) m.set(x.id, m.has(x.id) ? pick(m.get(x.id), x) : x);
  return [...m.values()];
}
// Versión que manda tras un borrado o restauración: se conserva completa y solo se le
// agregan los movimientos que el otro dispositivo creó DESPUÉS de ese borrado/restauración
// (si sus cuentas existen), para no perder nada registrado en el inter.
// Límites y diario son historial: restaurar un respaldo no los borra ni acorta la espera de 7 días.
// Solo un borrado total (marca 'wiped') elimina lo anterior.
// Si la app se configuró de nuevo (aun desde una versión anterior, que no deja la marca), lo de antes de ese día tampoco vuelve.
const born = s => { const t = Date.parse((s.created || '') + 'T00:00:00'); return t > 0 ? t - 864e5 : 0; };
// Cambios cruzados: el valor que no quedó se guarda en la configuración, donde viaja cifrado y una versión anterior lo conserva
export const claveChoque = (tipo, id, campo, clave) => `choque:${tipo}:${id}:${campo}:${clave}`;
export const choque = (tipo, id, campo, gano, perdio, at, x = null) => ({ v: { tipo, id, campo, nombre: x?.name || null, gano: gano ?? null, perdio: perdio ?? null, at, ...(x?.fecha ? { fecha: x.fecha } : {}) }, date: null, upd: at });
const apunta = () => { const l = {}; return { anota: (tipo, id, campo, gano, perdio, at, clave, x = null) => { l[claveChoque(tipo, id, campo, clave)] = choque(tipo, id, campo, gano, perdio, at, x); }, pon: s => { const k = Object.keys(l).filter(k => !s.wealth?.cfg?.[k]).sort(); return k.length ? { ...s, wealth: { ...s.wealth, cfg: { ...s.wealth?.cfg, ...Object.fromEntries(k.map(i => [i, l[i]])) } } } : s; } }; };
const desdeCuando = win => (win.setupDone ? Math.max(win.wealth?.cfg?.wiped?.v || 0, born(win)) : win.resetAt || 0);
// El registro de precios recibidos tampoco retrocede al restaurar un respaldo
const registros = (win, w) => { const W = desdeCuando(win), o = {}; for (const [k, x] of Object.entries(w?.cfg || {})) if (k.startsWith('reg:') && Array.isArray(x?.v?.l)) { const l = x.v.l.filter(r => (r?.r || 0) > W); if (l.length) o[k] = l.length === x.v.l.length ? x : { ...x, v: { l } }; } return o; };
const history = (win, w) => { const W = desdeCuando(win), keep = l => (l || []).filter(x => (x.at || 0) > W); return { limits: keep(w?.limits), journal: keep(w?.journal) }; };
// Las referencias que contaban antes de restaurar (la vigente y las que seguían en espera) cuentan 7 días más:
// un respaldo tampoco libera dinero de golpe
const refsBefore = (next, prev) => {
  const t = Date.now(), by = l => (l || []).slice().sort((a, b) => a.at - b.at), now = by(next.wealth?.refs).at(-1)?.id, l = by(prev.wealth.refs);
  const out = (prev.wealth.cfg?.refsBefore?.v || []).concat(l.map((r, i) => ({ at: l[i + 1]?.at ?? t, ref: r }))).filter(x => !x.ref.off && x.ref.id !== now && x.at + 7 * 864e5 > t);
  return out.length ? { refsBefore: { v: out, date: null, upd: t } } : {};
};
export const keepHistory = (next, prev) => (prev?.wealth && next.setupDone ? { ...next, wealth: mergeWealth(next.wealth, { refs: [], reserves: [], products: [], cfg: { ...registros(next, prev.wealth), ...refsBefore(next, prev) }, ...history(next, prev.wealth) }) } : next);
function adopt(win, lose) {
  const R = win.resetAt || 0, fin = finDe(win), { anota, pon } = apunta();
  const ids = new Set((win.tx || []).map(t => t.id));
  const accs = new Set((win.accounts || []).map(a => a.id));
  // Tras una restauración también cuenta lo que el otro dispositivo cambió después: cuentas nuevas, ediciones, metas y preferencias
  const fix = win.setupDone && (win.wealth?.cfg?.wiped?.v || 0) < R, more2 = {};
  if (fix) {
    for (const k of ['accounts', 'recurring', 'goals', 'review']) { const l = (lose[k] || []).filter(x => (x.upd || 0) > R); if (l.length) more2[k] = unionBy(win[k], l, porDato(k, byUpd(top), R, anota, fin)); }
    // Un movimiento posterior a la restauración trae consigo su cuenta, aunque la copia restaurada no la tuviera
    const need = new Set((lose.tx || []).filter(t => (t.ts || 0) > R && !ids.has(t.id)).flatMap(t => [t.acc, t.to])), got = more2.accounts || win.accounts || [], miss = (lose.accounts || []).filter(a => need.has(a.id) && !got.some(b => b.id === a.id));
    if (miss.length) more2.accounts = [...got, ...miss];
    for (const a of more2.accounts || []) accs.add(a.id);
    const ls = lose.stamps || {}, ws = win.stamps || {}, late = Object.fromEntries(Object.entries(ls).filter(([n, t]) => n.includes('/') && !n.endsWith('/*') && t > R && t > (ws[n] || 0)));
    // Los dos lo cambiaron después de restaurar
    for (const k of SECCIONES) for (const [n, t] of Object.entries(ls)) if (n.startsWith(k + '/') && !n.endsWith('/*') && t > R && (ws[n] || 0) > fin && t !== ws[n]) { const i = n.slice(k.length + 1), a = win[k]?.[i], b = lose[k]?.[i]; if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) { const g = t > ws[n]; anota('seccion', k, i, g ? b : a, g ? a : b, Math.max(t, ws[n]), `r@${Math.min(t, ws[n]).toString(36)}`); } }
    for (const k of STAMP_KEYED) if (Object.keys(late).some(n => n.startsWith(k + '/'))) {
      const o = { ...win[k] }; for (const n of Object.keys(late)) if (n.startsWith(k + '/')) { const i = n.slice(k.length + 1); if (lose[k]?.[i] === undefined) delete o[i]; else o[i] = lose[k][i]; }
      more2[k] = o; more2.stamps = joinStamps(ws, late);
    }
    const edited = new Map((lose.tx || []).filter(t => ids.has(t.id) && stamp(t) > R).map(t => [t.id, t]));
    if (edited.size) more2.tx = win.tx.map(t => (edited.has(t.id) ? pickTx(t, edited.get(t.id), anota, fin) : t));
  }
  const extra = (lose.tx || []).filter(t => (t.ts || 0) > R && !ids.has(t.id) && accs.has(t.acc) && (!t.to || accs.has(t.to)));
  const w = lose.wealth, late = w && {
    refs: (w.refs || []).filter(x => (x.at || 0) > R), reserves: (w.reserves || []).filter(x => (x.at || 0) > R), products: (w.products || []).filter(x => (x.upd || 0) > R),
    cfg: { ...Object.fromEntries(Object.entries(w.cfg || {}).filter(([k, x]) => k !== 'campos' && !k.startsWith('reg:') && (x?.upd || 0) > R)), ...registros(win, w) },
    ...Object.fromEntries(['plans', 'cards', 'insts'].map(k => [k, (w[k] || []).filter(x => (x.upd || 0) > R)])), ...history(win, w)
  };
  const more = late && (late.refs.length || late.reserves.length || late.products.length || late.plans.length || late.cards.length || late.insts.length || late.limits.length || late.journal.length || Object.keys(late.cfg).length);
  if (!extra.length && !more && !Object.keys(more2).length) return win;
  const out = { ...win, ...more2, ...(extra.length ? { tx: [...(more2.tx || win.tx), ...extra] } : {}), ...(more ? { wealth: mergeWealth(win.wealth, late, R, anota, fin) } : {}) };
  // La historia de lo que entró (límites, preferencias) viene con ello
  const cl = lose.wealth?.cfg?.campos, v = more2.stamps && cl ? Object.fromEntries(Object.entries(cl.v || {}).filter(([n]) => more2.stamps[n] !== (win.stamps || {})[n])) : {};
  if (Object.keys(v).length) { const campos = uneSecciones(win, { ...lose, wealth: { ...lose.wealth, cfg: { ...lose.wealth.cfg, campos: { ...cl, v } } } }, out); if (campos) out.wealth = { ...out.wealth, cfg: { ...out.wealth?.cfg, campos } }; }
  return pon(out);
}
// Elementos con hora por dato (campos.js). Sin ella, el elemento completo más reciente, como siempre
const porDato = (k, antes, piso = 0, anota = null, fin = undefined) => (TIPOS.includes(k) ? (x, y) => une(k, x, y, { antes, piso, fin, anota: anota && ((...c) => anota(k, x.id, ...c)) }) : antes);
const byUpd = fallbackNewer => (x, y) => { const a = x.upd || 0, b = y.upd || 0; return b > a ? y : a > b ? x : fallbackNewer(x, y); };
// Motor de rendimientos: se une por elemento. Las referencias y reservas nunca se pierden aunque
// un dispositivo con una versión anterior haya elegido la copia completa del otro lado.
const byAt = (x, y) => (x.at || 0) - (y.at || 0) || String(x.id).localeCompare(String(y.id));
// piso: hora de una restauración; de b solo cuenta lo que cambió después
export function mergeWealth(a, b, piso = 0, anota = null, fin = undefined) {
  if (!a || !b) return a || b || { refs: [], reserves: [], products: [], cfg: {} };
  const pick = byUpd((x, y) => (JSON.stringify(y) > JSON.stringify(x) ? y : x));
  const out = { ...a, ...b };
  for (const k of ['refs', 'reserves', 'products']) out[k] = unionBy(a[k], b[k], porDato(k, pick, piso, anota, fin)).sort((x, y) => (x.at || 0) - (y.at || 0) || String(x.id).localeCompare(String(y.id)));
  for (const k of ['plans', 'limits', 'cards', 'insts']) if (a[k] || b[k]) out[k] = unionBy(a[k], b[k], porDato(k, pick, piso, anota, fin)).sort(byAt);
  // Diario: solo crece. Si dos copias del mismo registro difieren, manda la que conserva su huella original
  if (a.journal || b.journal) out.journal = unionBy(a.journal, b.journal, (x, y) => { if (JSON.stringify(x) === JSON.stringify(y)) return x; const p = intact(x), q = intact(y); return p === q ? pick(x, y) : p ? x : y; }).sort(byAt);
  // Parámetros: cada uno lleva su propia hora
  const ca = a.cfg || {}, cb = b.cfg || {}, cfg = {};
  for (const k of [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort()) {
    const x = ca[k], y = cb[k];
    cfg[k] = !x ? y : !y ? x : uneCfg(k, x, y, { antes: pick, piso, fin, anota: anota && ((...c) => anota('cfg', k, ...c)) });
  }
  out.cfg = cfg;
  return out;
}
// Si divides una compra aquí y la cambias completa en el otro dispositivo, queda la versión más reciente: sus partes sueltas no se suman encima
function sinSueltas(tx) {
  // Un reembolso también lleva de, pero no es una parte de la compra: dividirla después no lo borra
  if (!tx.some(t => t.de && !t.del)) return tx; const m = new Map(tx.map(t => [t.id, t]));
  return tx.map(t => { const p = t.de && t.kind !== 'reembolso' && !t.del && m.get(t.de); if (!p || p.grp === t.grp) return t; const at = Math.max(t.upd || 0, p.upd || 0) + 1; return { ...t, del: at, upd: at }; });
}
export function merge(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  // Un borrado o restauración explícito gana sobre todo lo anterior
  const lr = local.resetAt || 0, rr = remote.resetAt || 0;
  if (lr > rr) return adopt(local, remote);
  if (rr > lr) return adopt(remote, local);
  if (!local.setupDone) return remote;
  if (!remote.setupDone) return local;
  const lt = local.savedAt || 0, rt = remote.savedAt || 0, newer = rt > lt ? remote : lt > rt ? local : top(local, remote);
  const older = newer === remote ? local : remote;
  const out = { ...older, ...newer };
  const { anota, pon } = apunta();
  // Se respeta el orden de lo ya subido: si cada dispositivo pusiera primero lo suyo, nunca dejarían de subir
  const preferNewer = (x, y) => (newer === remote ? x : y);
  // Cuentas, fijos, metas y pendientes: gana la edición más reciente de CADA elemento
  // y, si los dos lados la editaron, dato por dato. Lo que ambos cambiaron distinto queda anotado en wealth.cfg['choque:…']
  out.tx = sinSueltas(unionBy(remote.tx, local.tx, (x, y) => pickTx(x, y, anota)));
  for (const k of ['accounts', 'recurring', 'goals', 'review']) out[k] = unionBy(remote[k], local[k], porDato(k, byUpd(preferNewer), 0, anota));
  // Secciones de configuración: gana la que se modificó más recientemente
  const ls = local.stamps || {}, rs = remote.stamps || {};
  out.stamps = joinStamps(ls, rs);
  for (const k of STAMP_KEYED) { const f = Math.max(keyFloor(ls, k), keyFloor(rs, k)); if (f) out.stamps[k + '/*'] = f; }
  for (const k of STAMP_KEYED) {
    const a = ls[k] || 0, b = rs[k] || 0, pick = b > a ? remote : a > b ? local : newer;
    if (local[k] || remote[k]) out[k] = joinKeys(k, local[k], remote[k], ls, rs, pick[k] ? pick[k] : local[k] || remote[k]);
  }
  out.customCats = [...new Set([...(remote.customCats || []), ...(local.customCats || [])])];
  out.learn = { ...(older.learn || {}), ...(newer.learn || {}) };
  const seen = new Set();
  out.log = [...(local.log || []), ...(remote.log || [])].filter(l => { const k = l.at + l.op + l.id; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)) || String(a.op).localeCompare(String(b.op))).slice(-1000);
  const campos = uneSecciones(local, remote, out, (k, c, ...z) => anota('seccion', k, c, ...z));
  out.wealth = mergeWealth(local.wealth, remote.wealth, 0, anota); if (campos) out.wealth = { ...out.wealth, cfg: { ...out.wealth.cfg, campos } };
  out.created = [local.created, remote.created].filter(Boolean).sort()[0];
  out.savedAt = Math.max(local.savedAt || 0, remote.savedAt || 0);
  return pon(out);
}

// Firma estable para saber si algo cambió
export const sig = s => JSON.stringify([s.tx.length, s.tx.reduce((x, t) => x + stamp(t), 0), s.savedAt || 0, s.resetAt || 0]);

// ---------- GitHub ----------
// Último archivo visto en esta sesión, tal cual está en GitHub (cifrado). Si su huella no cambió, no se vuelve a descargar.
const VISTO = new Map();
const WAIT = 45000, WAIT_PUT = 180000; // subir puede tardar más con señal débil
export class GitHubStore {
  constructor({ owner, repo, token, path = 'finanzas.cifrado.json' }, fetchFn = guardedFetch) {
    const clean = v => String(v || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
    Object.assign(this, { owner: clean(owner), repo: clean(repo).split('/').pop(), token: String(token || '').replace(/[\s\u200B-\u200D\uFEFF"'`]/g, ''), path, f: fetchFn });
  }
  url(p) { return `https://api.github.com/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}${p ? '/' + p : ''}`; }
  async req(p, opts = {}) {
    // Una conexión colgada no debe dejar la sincronización detenida para siempre
    const stop = new AbortController(); setTimeout(() => stop.abort(), opts.method ? WAIT_PUT : WAIT).unref?.();
    const red = () => { throw Object.assign(new Error('Sin conexión con GitHub.'), { code: 'red' }); };
    const r = await this.f(this.url(p), { cache: 'no-store', signal: stop.signal, ...opts, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${this.token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) } }).catch(red);
    if (r.status === 401) throw Object.assign(new Error('GitHub no reconoce tu llave. Puede que se haya copiado incompleta: genera una nueva y cópiala completa.'), { code: 'auth' });
    if (r.status === 429 || (r.status === 403 && (r.headers?.get?.('x-ratelimit-remaining') === '0' || r.headers?.get?.('retry-after') || /rate limit|abuse/i.test((await r.json().catch(() => null))?.message || '')))) throw new Error('GitHub pidió una pausa por muchas solicitudes. Se reintenta solo.');
    if (r.status === 403) throw Object.assign(new Error('Tu llave no tiene permiso de escritura en el repositorio.'), { code: 'auth' });
    return r;
  }
  async check() {
    const r = await this.req('');
    if (r.status === 404) throw Object.assign(new Error(`No encontré ${this.owner}/${this.repo}. Revisa que el usuario y el repositorio estén bien escritos y que, al crear la llave, hayas elegido ese repositorio.`), { code: 'repo' });
    const j = await r.json();
    if (!j.private) throw Object.assign(new Error('El repositorio debe ser privado.'), { code: 'public' });
    return j;
  }
  id() { return [this.owner, this.repo, this.path].join('/').toLowerCase(); }
  async get() {
    const v = VISTO.get(this.id());
    if (v) { const l = await this.list(this.path.split('/').slice(0, -1).join('/')).catch(e => { if (e.code) throw e; return []; }); if (l.find(f => f.path === this.path)?.sha === v.sha) return { ...v }; }
    const x = await this.read(this.path); if (x) VISTO.set(this.id(), { ...x }); else VISTO.delete(this.id());
    return x;
  }
  hermano(path) { return new GitHubStore({ owner: this.owner, repo: this.repo, token: this.token, path }, this.f); }
  // El archivo base y el de cambios con una sola consulta; descarga solo los que cambiaron
  async getDos(otro) {
    const l = await this.list(this.path.split('/').slice(0, -1).join('/')).catch(e => { if (e.code) throw e; return null; }), uno = async s => {
      const v = VISTO.get(s.id()), h = l?.find(f => f.path === s.path)?.sha; if (v && h === v.sha) return { ...v };
      const x = await s.read(s.path); if (x) VISTO.set(s.id(), { ...x }); else VISTO.delete(s.id()); return x; };
    return [await uno(this), await uno(otro)];
  }
  async read(path) {
    const r = await this.req('contents/' + path);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const j = await r.json();
    let content = j.content;
    if (j.encoding !== 'base64' || !content) {
      const b = await this.req('git/blobs/' + j.sha);
      content = (await b.json()).content;
    }
    return { sha: j.sha, text: dec.decode(unb64(content)) };
  }
  // Archivos de una carpeta ([] si no existe)
  async list(dir) {
    const r = await this.req('contents/' + dir);
    if (r.status === 404) return [];
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const j = await r.json();
    return Array.isArray(j) ? j.filter(f => f.type === 'file').map(f => ({ name: f.name, path: f.path, sha: f.sha })) : [];
  }
  async remove(path, sha) {
    const r = await this.req('contents/' + path, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Procesar bandeja', sha }) });
    return r.ok || r.status === 404;
  }
  // ---- Bandeja segura del atajo: comentarios de un issue del repositorio privado ----
  // Los comentarios se borran al procesarlos (a diferencia de los archivos, no quedan en el historial de git).
  async createInbox() {
    const r = await this.req('issues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Bandeja', body: 'Registros temporales del atajo. La app los procesa y los borra.' }) });
    if (!r.ok) throw Object.assign(new Error(r.status === 410 ? 'Activa "Issues" en la configuración del repositorio privado.' : 'GitHub respondió ' + r.status), { code: 'issues' });
    return (await r.json()).number;
  }
  async inboxComments(issue) {
    const r = await this.req(`issues/${+issue}/comments?per_page=50`);
    if (r.status === 404 || r.status === 410) return [];
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    return (await r.json()).map(c => ({ id: c.id, text: String(c.body || ''), at: Date.parse(c.created_at) || Date.now() }));
  }
  async deleteComment(id) {
    const r = await this.req(`issues/comments/${+id}`, { method: 'DELETE' });
    return r.ok || r.status === 404;
  }
  async put(text, sha) {
    const r = await this.req('contents/' + this.path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Actualizar datos cifrados', content: b64(enc.encode(text)), ...(sha ? { sha } : {}) }) });
    if (r.status === 409 || r.status === 422) { VISTO.delete(this.id()); return { conflict: true }; }
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const nuevo = (await r.json()).content.sha; VISTO.set(this.id(), { sha: nuevo, text }); return { sha: nuevo };
  }
}

// Ciclo completo: bajar, fusionar, subir. Reintenta si otro dispositivo subió en medio.
// Trabaja sobre una copia fija: lo que registres mientras tanto NO está en el resultado. Quien llama debe
// unirlo con merge(estado de ese momento, resultado), nunca reemplazar el estado.
// compacto: sube solo lo que cambió. Apagado mientras algún dispositivo tenga una versión que no lo lea; si otro ya lo activó, este lo sigue.
export async function syncOnce(store, local, keyB64, salt, { compacto = false } = {}) {
  if (compacto) return sincroniza(store, local, keyB64, salt);
  local = JSON.parse(JSON.stringify(local));
  for (let i = 0; i < 3; i++) {
    const remote = await store.get(); if (remote && esCompacto(remote.text)) return sincroniza(store, local, keyB64, salt);
    let merged = local, remoteState = null;
    if (remote) { remoteState = await open(remote.text, keyB64); merged = merge(local, remoteState); }
    if (remote && nadaQueSubir(merged, remoteState)) return { state: merged, pushed: false };
    const res = await store.put(await seal(merged, keyB64, salt), remote?.sha);
    if (!res.conflict) return { state: merged, pushed: true };
    local = merged;
  }
  throw new Error('Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.');
}
