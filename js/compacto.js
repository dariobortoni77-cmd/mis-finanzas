// Guardado compacto en GitHub: un archivo base completo y otro pequeño con lo que cambió desde entonces. APAGADO: nada lo activa todavía.
// Cada subida deja una copia en el historial del repositorio, así que subir solo lo nuevo evita que crezca.
// Es seguro porque unir es repetible: aplicar dos veces los cambios, o sobre una base más nueva, da lo mismo. Si no da exacto, se sube completo.
import { merge, open, seal, same } from './sync.js';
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
    if (b && esCompacto(b.text) && same(m, remoto)) return { state: m, pushed: false };
    let r = null, d = b && esCompacto(b.text) ? diferencia(base, m) : null;
    if (d) { let t = await seal({ suma: 0, de: b.sha, s: d }, key, salt, true); suma += t.length; if (suma <= b.text.length * 1.5) { t = await seal({ suma, de: b.sha, s: d }, key, salt, true); r = await aparte.put(t, c?.sha); } }
    // Al juntar todo en la base no se borra el archivo de cambios: otro dispositivo pudo escribir ahí en este momento
    if (!r) r = await store.put(await seal(m, key, salt, MARCA), b?.sha);
    if (!r.conflict) return { state: m, pushed: true }; local = m;
  }
  throw new Error('Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.');
}
