// Miles de operaciones al azar en 2 o 3 dispositivos, con relojes desfasados, cortes, cierres, respuestas perdidas y restauraciones.
// Compara contra un registro aparte de lo que se hizo. Uso: node tests/sincronizacion-azar.test.mjs [carpeta] [semillas] [operaciones] [semilla inicial]
import assert from 'node:assert/strict';
import path from 'node:path';
const base = path.resolve(process.argv[2] || new URL('..', import.meta.url).pathname), SEEDS = +process.argv[3] || 24, OPS = +process.argv[4] || 250, FROM = +process.argv[5] || 1;
const C = await import(base + '/js/core.js'), Y = await import(base + '/js/sync.js'), R = await import(base + '/js/rendimientos.js');
const CD = await Promise.all([0, 1, 2].map(i => import(base + '/js/core.js?reloj=' + i))); // cada dispositivo con su propio reloj
const cp = x => JSON.parse(JSON.stringify(x)), real = Date.now, KEY = 'A'.repeat(43) + '=', SALT = 'c2Fs', viejo = !Y.same; // 2.1: reemplaza el estado
const rng = n => () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let INICIO = Date.parse('2026-12-01T12:00:00Z'); const RASTRO = !!process.env.RASTRO, rastro = { perdidos: 0, enGitHub: 0, enRegistro: 0 }; const total = { ops: 0, sync: 0, durante: 0, cierres: 0, cortes: 0, restaura: 0, choques: 0 };
async function corre(seed, conRestaurar) {
  const r = rng(seed * 7919), pick = l => l[Math.floor(r() * l.length)]; let reloj = (INICIO += 9e8), skew = 0;
  Math.random = rng(seed * 104729);
  const con = (d, f) => { skew = d.skew; Date.now = () => reloj + skew; try { return f(); } finally { Date.now = real; } };
  const nube = { t: null, n: 0, vistos: new Set() }, uno = C.emptyState(); uno.setupDone = true; uno.created = '2026-12-01'; uno.accounts = ['a', 'b', 'c'].map(id => ({ id, name: id, type: 'debito', block: 'cotidiano', upd: 1 })); uno.savedAt = 1;
  // Los relojes se desfasan solo cuando no hay restauraciones: ahí la hora decide qué es anterior y qué posterior
  const D = Array.from({ length: seed % 3 ? 2 : 3 }, (_, i) => ({ i, S: cp(uno), disco: null, skew: conRestaurar || seed % 2 ? 0 : [0, 240000, -180000][i], red: true, curso: null })); for (const d of D) { d.disco = cp(d.S); d.prev = cp(d.S); }
  const libro = new Map(), secc = new Map(), wealth = new Map(), cuentas = new Map(); let R0 = 0;
  const guarda = d => con(d, () => { const C = CD[d.i]; C.stampChanges(d.prev, d.S); d.S.savedAt = Date.now(); d.prev = cp(d.S); d.disco = cp(d.S); });
  const adopta = (d, next) => { d.S = next; d.prev = cp(next); d.disco = cp(next); };
  const op = d => { const C = CD[d.i];
    total.ops++; reloj += 1000 + Math.floor(r() * 60000); if (d.curso) total.durante++; const s = d.S, vivos = s.tx.filter(t => !t.del), q = r();
    con(d, () => {
      if (q < 0.45 || !s.tx.length) { const t = C.addTx(s, { kind: 'gasto', cat: 'X', amt: 1 + Math.floor(r() * 1e6) / 100, acc: pick(s.accounts).id, date: '2026-12-02', desc: 'd' + total.ops }); libro.set(t.id, { v: [], alta: reloj }); libro.get(t.id).v.push([reloj, d.i, t.amt, false]); }
      else if (q < 0.62 && vivos.length) { const t = pick(vivos), amt = 1 + Math.floor(r() * 1e6) / 100; C.updateTx(s, t.id, { ...cp(t), amt }); libro.get(t.id).v.push([reloj, d.i, C.r2 ? C.r2(amt) : amt, false]); }
      else if (q < 0.70 && vivos.length) { const t = pick(vivos); C.deleteTx(s, t.id); libro.get(t.id).v.push([reloj, d.i, t.amt, true]); }
      else if (q < 0.73) { const t = pick(s.tx); if (t.del) { C.restoreTx(s, t.id); libro.get(t.id).v.push([reloj, d.i, t.amt, false]); } }
      else if (q < 0.80) { const k = pick(['Comida', 'Ropa', 'Casa', 'Gas']), v = r() < 0.2 ? undefined : total.ops; if (v !== undefined || k in s.budgets) secc.set('budgets/' + k, v); if (v === undefined) delete s.budgets[k]; else s.budgets[k] = v; }
      else if (q < 0.86) { const k = pick(['age', 'smallTicket', 'savingsTarget', 'privacy']); s.settings[k] = total.ops; secc.set('settings/' + k, total.ops); }
      else if (q < 0.90) { const k = pick(['VOO', 'QQQ', 'X']); s.prices[k] = { price: total.ops, cur: 'MXN', date: '2026-12-02' }; secc.set('prices/' + k, s.prices[k].price); }
      else if (q < 0.94) { const id = 'n' + total.ops; if (r() < 0.5) s.accounts.push({ id, name: id, type: 'debito', block: 'cotidiano' }); else s.goals.push({ id, name: id, target: 5 }); cuentas.set(id, reloj); }
      else if (q < 0.97) { const k = pick(['uno', 'dos']); R.setCfg(s, k, total.ops); wealth.set(k, total.ops); }
      else { const x = { id: 'w' + total.ops, at: C.now(), amt: 1 }; x.upd = x.at; s.wealth.reserves = [...s.wealth.reserves, x]; wealth.set(x.id, 1); }
    }); guarda(d);
  };
  // Una sincronización por pasos, con lo que pase en medio. fin: cierre, corte o respuesta perdida
  const store = d => { let paso = 0; const corta = () => { if (d.muere === paso++) throw Object.assign(new Error('corte'), { corte: true }); }; return { get: async () => { await espera(d); corta(); return nube.t && { sha: nube.n, text: nube.t }; }, put: async (t, sha) => { await espera(d); corta(); if ((sha || 0) !== nube.n) { total.choques++; return { conflict: true }; } nube.t = t; nube.n++; if (RASTRO) for (const x of (await Y.open(t, KEY)).tx) nube.vistos.add(x.id); await espera(d); corta(); return { sha: nube.n }; } }; };
  let sueltos = []; const espera = () => new Promise(k => sueltos.push(k));
  const inicia = d => { if (d.curso || !d.red) return; total.sync++; d.muere = r() < 0.2 ? Math.floor(r() * 3) : -1; if (d.muere >= 0) total.cortes++; const vida = d.vida = {}; d.curso = Y.syncOnce(store(d), d.S, KEY, SALT).then(x => { if (d.vida === vida) adopta(d, viejo ? cp(x.state) : cp(Y.merge(d.S, x.state))); }).catch(e => { if (!e.corte && !/al mismo tiempo/.test(e.message)) throw e; }).finally(() => { if (d.vida === vida) d.curso = null; }); d.curso.catch(e => { d.error = e; }); };
  const avanza = async () => { const l = sueltos; sueltos = []; for (const k of l) { if (r() < 0.6) k(); else sueltos.push(k); } for (let i = 0; i < 4; i++) await new Promise(k => setImmediate(k)); };
  let resp = null;
  for (let i = 0; i < OPS; i++) {
    const d = pick(D), q = r();
    if (q < 0.62) op(d); else if (q < 0.80) inicia(d); else if (q < 0.93) await avanza();
    else if (q < 0.95) { total.cierres++; d.vida = null; d.curso = null; d.S = cp(d.disco); d.prev = cp(d.S); } // cierre: solo queda lo guardado
    else if (q < 0.985) d.red = !d.red;
    else if (conRestaurar && !resp) resp = { s: cp(d.S), t: reloj };
    else if (conRestaurar && R0 === 0 && resp) { total.restaura++; reloj += 1000; con(d, () => { const C = CD[d.i], was = d.S.resetAt; d.S = Y.keepHistory(cp(resp.s), d.S); d.S.resetAt = Math.max(C.now(), (was || 0) + 1); }); R0 = reloj; guarda(d); }
  }
  for (const d of D) d.red = true;
  for (let v = 0; v < 4; v++) for (const d of D) { for (const lim = real() + 2e4; d.curso && real() < lim;) { sueltos.splice(0).forEach(k => k()); await new Promise(k => setImmediate(k)); } inicia(d); d.muere = -1; for (const lim = real() + 2e4; d.curso && real() < lim;) { sueltos.splice(0).forEach(k => k()); await new Promise(k => setImmediate(k)); } if (d.error) throw d.error; }
  const F = [], A = D[0].S, m = new Map(A.tx.map(t => [t.id, t])), falla = x => F.push(`semilla ${seed}: ${x}`);
  if (new Set(A.tx.map(t => t.id)).size !== A.tx.length) falla('movimiento duplicado');
  for (const d of D.slice(1)) if (JSON.stringify(d.S.tx) !== JSON.stringify(A.tx) || (Y.same && !Y.same(d.S, A))) falla('los dispositivos terminan distintos');
  for (const [id, l] of libro) {
    const t = m.get(id); if (!t) { if (!conRestaurar || l.alta > R0) { falla('movimiento perdido ' + id); rastro.perdidos++; if (nube.vistos.has(id)) rastro.enGitHub++; if (D.some(d => d.S.log.some(l => l.id === id))) rastro.enRegistro++; } continue; }
    // Lo final tiene que ser algo que alguien hizo de verdad, y toda edición debe estar vigente o en el historial
    // Borrado en uno y corregido en el otro: queda borrado, con la corrección guardada por si lo recuperas
    if (!l.v.some(x => x[2] === t.amt && x[3] === !!t.del) && !(t.del && l.v.some(x => x[2] === t.amt) && l.v.some(x => x[3]))) falla('movimiento alterado ' + id);
    if (!conRestaurar) for (const x of l.v) if (x[2] !== t.amt && !(t.hist || []).some(h => h.before.amt === x[2])) falla('edición perdida sin rastro ' + id);
  }
  for (const id of m.keys()) if (!libro.has(id)) falla('movimiento inventado ' + id);
  if (!conRestaurar) { for (const id of cuentas.keys()) if (![...A.accounts, ...A.goals].some(a => a.id === id)) falla('cuenta o meta perdida ' + id); for (const id of wealth.keys()) if (id[0] === 'w' && !A.wealth.reserves.some(x => x.id === id)) falla('reserva perdida ' + id); }
  // Con relojes iguales, manda siempre lo último que se escribió en cada presupuesto, preferencia, precio y ajuste
  if (!conRestaurar && seed % 2) { for (const [k, v] of secc) { const [a, b] = k.split('/'), x = a === 'prices' ? A.prices[b]?.price : A[a][b]; if (x !== v) falla('preferencia alterada ' + k); } for (const [k, v] of wealth) if (k[0] !== 'w' && R.cfg(A, k) !== v) falla('parámetro alterado ' + k); }
  return F;
}
const F = []; let limpias = 0;
for (let i = FROM; i < FROM + SEEDS; i++) { const f = [...await corre(i, false), ...await corre(i + 100000, true)]; if (!f.length) limpias++; F.push(...f); }
const tipos = {}; for (const f of F) { const k = f.replace(/semilla \d+: /, '').replace(/ \w+$/, m => (/\d/.test(m) ? '' : m)); tipos[k] = (tipos[k] || 0) + 1; }
console.log(JSON.stringify(total)); if (RASTRO) console.log('rastro de lo perdido', JSON.stringify(rastro)); console.log(`${limpias} de ${SEEDS} semillas sin ninguna falla`, tipos); if (F.length) { console.log(F.slice(0, 6).join('\n')); process.exitCode = 1; }
