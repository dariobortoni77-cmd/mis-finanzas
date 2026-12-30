// Guardado compacto en GitHub: un archivo base completo y otro pequeño con lo que cambió desde entonces. APAGADO: nada lo activa todavía.
// Cada subida deja una copia en el historial del repositorio, así que subir solo lo nuevo evita que crezca.
// Es seguro porque unir es repetible: aplicar dos veces los cambios, o sobre una base más nueva, da lo mismo. Si no da exacto, se sube completo.
import { merge, open, seal, same, nadaQueSubir } from './sync.js';
// Interruptor de los controles. false: no se ofrece ni se anuncia nada. Si otro dispositivo ya lo activó, regresar siempre se puede
export const CONTROLES = false;
export const MARCA = 'dos', CAMBIOS = 'finanzas.cambios.json';
const LISTAS = ['tx', 'accounts', 'recurring', 'goals', 'review'], PLATA = ['refs', 'reserves', 'products', 'plans', 'limits', 'cards', 'insts', 'journal'];
const J = JSON.stringify, nuevos = (a, b, k = x => x.id) => { const m = new Map((b || []).map(x => [k(x), J(x)])); return (a || []).filter(x => m.get(k(x)) !== J(x)); }, llave = l => l.at + '|' + l.op + '|' + l.id;
export const junta = (base, c) => (c ? merge(c, base) : base);
// Solo lo distinto a la base; null si unirlo no reproduce el estado exacto (borrado total, restauración o cualquier caso no previsto)
export function diferencia(base, s) {
  if ((s.resetAt || 0) !== (base.resetAt || 0) || !s.setupDone || !base.setupDone) return null;
  const d = { ...s, log: nuevos(s.log, base.log, llave) }; for (const k of LISTAS) if (s[k]) d[k] = nuevos(s[k], base[k]);
  if (s.wealth) { d.wealth = { ...s.wealth, cfg: Object.fromEntries(Object.entries(s.wealth.cfg || {}).filter(([k, v]) => J(base.wealth?.cfg?.[k]) !== J(v))) }; for (const k of PLATA) if (s.wealth[k]) d.wealth[k] = nuevos(s.wealth[k], base.wealth?.[k]); }
  return same(junta(base, JSON.parse(J(d))), s) ? d : null;
}
export const esCompacto = text => { try { return JSON.parse(text).z === MARCA; } catch { return false; } };
// Sube lo necesario. store: archivo base; aparte: archivo de cambios.
export async function sincroniza(store, local, key, salt) {
  local = JSON.parse(J(local)); const aparte = store.hermano(CAMBIOS);
  for (let i = 0; i < 4; i++) {
    const [b, c] = await store.getDos(aparte); let base = null, remoto = null, suma = 0, m = local;
    if (b) { base = await open(b.text, key); remoto = base; if (c && esCompacto(b.text)) { const x = await open(c.text, key); suma = x.de === b.sha ? x.suma || 0 : 0; /* con base nueva la cuenta empieza de cero */ remoto = junta(base, x.s); } m = merge(local, remoto); }
    if (b && esCompacto(b.text) && nadaQueSubir(m, remoto)) return { state: m, pushed: false, compacto: true };
    let r = null, d = b && esCompacto(b.text) ? diferencia(base, m) : null;
    if (d) { let t = await seal({ suma: 0, de: b.sha, s: d }, key, salt, true); suma += t.length; if (suma <= b.text.length * 1.5) { t = await seal({ suma, de: b.sha, s: d }, key, salt, true); r = await aparte.put(t, c?.sha); } }
    // Al juntar todo en la base no se borra el archivo de cambios: otro dispositivo pudo escribir ahí en este momento
    if (!r) r = await store.put(await seal(m, key, salt, MARCA), b?.sha);
    if (!r.conflict) return { state: m, pushed: true, compacto: true }; local = m;
  }
  throw new Error('Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.');
}

// ---------- Activar y regresar ----------
// Cada dispositivo con una versión que sabe leerlo lo anota al sincronizar. Los que tienen una versión vieja no aparecen.
const DIA = 864e5, LEE = 'lee:';
export function anuncia(s, dev, nombre, ahora = Date.now()) { const c = (s.wealth ||= { cfg: {} }).cfg ||= {}, k = LEE + dev, x = c[k]; if (x && Math.abs(ahora - x.v.at) < 14 * DIA) return false; s.wealth.cfg = { ...c, [k]: { v: { nombre, at: ahora }, date: new Date(ahora).toISOString().slice(0, 10), upd: ahora } }; return true; }
export const lectores = (s, ahora = Date.now()) => Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith(LEE) && x.v && ahora - x.v.at < 30 * DIA).map(([k, x]) => ({ dev: k.slice(LEE.length), nombre: x.v.nombre }));
// dispositivos: cuántos usas, dicho por ti. respaldo: hora del último respaldo. Devuelve qué falta, o nada si se puede
export function falta(s, { dispositivos, respaldo, ahora = Date.now() }) {
  const n = lectores(s, ahora).length, l = []; if (!(dispositivos >= 1)) l.push('Dime en cuántos dispositivos usas Norte.'); else if (n < dispositivos) l.push(`Solo ${n} de ${dispositivos} ${dispositivos === 1 ? 'dispositivo tiene' : 'dispositivos tienen'} una versión que puede leerlo. Actualiza y sincroniza los demás.`);
  if (!(respaldo > 0) || ahora - respaldo > 7 * DIA || respaldo > ahora) l.push('Crea primero un respaldo reciente.'); return l;
}
const lee = async (store, key) => { const b = await store.read(store.path); if (!b) return null; const s = await open(b.text, key); if (!esCompacto(b.text)) return { b, s }; const c = await store.read(CAMBIOS); return { b, s: c ? junta(s, (await open(c.text, key)).s) : s }; };
// Unir ordena el registro de cambios: se compara ya ordenado, para no confundir otro orden con algo que falta
const incluye = (todo, parte) => same(merge(parte, todo), merge(todo, JSON.parse(J(todo))));
// Activa, vuelve a descargar todo sin copia en memoria y comprueba que está completo. Si no, regresa al formato anterior
export async function activa(store, local, key, salt, o) {
  const f = falta(local, o); if (f.length) return { errs: f }; const r = await sincroniza(store, local, key, salt), x = await lee(store, key).catch(e => { if (/conexión|GitHub/.test(e.message)) throw e; return null; });
  if (!x || !esCompacto(x.b.text) || !incluye(x.s, r.state)) { const v = await vuelve(store, r.state, key, salt); return { errs: ['No se pudo comprobar. Todo quedó en el formato de siempre.'], state: v.state }; } return { errs: [], state: merge(r.state, x.s) };
}
// Regresa a un solo archivo que cualquier versión lee. Si otro dispositivo escribe en ese momento, lo suyo también entra
export async function vuelve(store, local, key, salt) {
  local = JSON.parse(J(local)); const aparte = store.hermano(CAMBIOS);
  for (let i = 0; i < 6; i++) {
    const b = await store.read(store.path), c = await aparte.read(CAMBIOS); let m = local; if (b) { let s = await open(b.text, key); if (c && esCompacto(b.text)) s = junta(s, (await open(c.text, key)).s); m = merge(local, s); if (!esCompacto(b.text) && nadaQueSubir(m, s)) return { state: m, pushed: false }; }
    const r = await store.put(await seal(m, key, salt), b?.sha); local = m; if (r.conflict) continue;
    // Alguien pudo guardar cambios entre que se leyeron y se escribió la base: se revisa otra vez antes de terminar
    const d = await aparte.read(CAMBIOS); if ((d?.sha || null) === (c?.sha || null)) return { state: m, pushed: true }; local = merge(m, junta(m, (await open(d.text, key)).s));
  }
  throw new Error('Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.');
}
