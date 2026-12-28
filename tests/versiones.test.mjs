// Dispositivos con versiones distintas sincronizando entre sí. Uso: node tests/versiones.test.mjs [carpeta de otra versión ...]
// Sin argumentos usa solo esta versión. Datos inventados. Comprueba movimientos, fijos y resoluciones de fechas vencidas.
// Muestra también dónde puede guardarse un dato nuevo sin que una versión anterior lo borre: solo en wealth.cfg, una clave por dato.
import path from 'node:path';
const aqui = new URL('..', import.meta.url).pathname, dirs = [aqui, ...process.argv.slice(2).filter(x => !/^\d+$/.test(x)).map(x => path.resolve(x))], SEEDS = +process.argv.slice(2).find(x => /^\d+$/.test(x)) || 150;
const V = await Promise.all(dirs.map(async d => ({ d, C: await import(d + '/js/core.js'), Y: await import(d + '/js/sync.js'), R: await import(d + '/js/rendimientos.js') }))), cp = x => JSON.parse(JSON.stringify(x)), real = Date.now;
const rng = n => () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const LUGARES = { 'S.x[id]': [(s, k, v) => { (s.zz ||= {})[k] = v; }, (s, k) => s.zz?.[k]], 'fijo.x[id]': [(s, k, v, t) => { const r = s.recurring[0]; (r.zz ||= {})[k] = v; r.upd = t; }, (s, k) => s.recurring[0].zz?.[k]], 'wealth.lista': [(s, k, v, t) => { s.wealth.zz = [...(s.wealth.zz || []).filter(x => x.id !== k), { id: k, v, upd: t }]; }, (s, k) => s.wealth.zz?.find(x => x.id === k)?.v], 'wealth.cfg[clave]': [(s, k, v, t, R) => R.setCfg(s, 'zz:' + k, v), (s, k, R) => R.cfg(s, 'zz:' + k)] };
const mal = {}, falla = (k, x) => { (mal[k] ||= []).push(x); }; let ops = 0, syncs = 0;
for (let seed = 1; seed <= SEEDS; seed++) for (const lugar of Object.keys(LUGARES)) {
  const r = rng(seed * 7919), [pon, lee] = LUGARES[lugar]; let t = Date.parse('2026-12-01T12:00:00Z'); Date.now = () => t;
  const s0 = V[0].C.emptyState(); s0.setupDone = true; s0.created = '2026-11-01'; s0.accounts = [{ id: 'a', name: 'a', type: 'debito', block: 'cotidiano', upd: 1 }]; s0.recurring = [{ id: 'r', name: 'Renta', kind: 'gasto', cat: 'Hogar', amt: 10, acc: 'a', freq: 'monthly', day: 5, active: true, start: '2026-11-01', upd: 1 }];
  const D = [0, 1, 2].map(i => ({ v: V[i % V.length], s: cp(s0) })); let nube = null; const libro = new Map(), marcas = new Map();
  const guarda = (d, f) => { const antes = cp(d.s); f(d.s); d.v.C.stampChanges?.(antes, d.s); d.s.savedAt = t; };
  const sinc = d => { syncs++; const m = d.v.Y.merge(cp(d.s), nube && cp(nube)); d.s = cp(m); nube = cp(m); };
  for (let i = 0; i < 40; i++) { t += 6e4 * (1 + Math.floor(r() * 90)); const d = D[Math.floor(r() * 3)], q = r(); ops++;
    if (q < .35) guarda(d, s => { const x = d.v.C.addTx(s, { kind: 'gasto', cat: 'X', amt: 1 + i, acc: 'a', date: '2026-12-01', desc: '' + i }); libro.set(x.id, { amt: 1 + i, del: false }); });
    else if (q < .42 && d.s.tx.length) guarda(d, s => { const x = s.tx[Math.floor(r() * s.tx.length)]; d.v.C.deleteTx(s, x.id); libro.set(x.id, { amt: x.amt, del: true }); });
    else if (q < .6 && d.v === V[0]) { const k = 'f' + Math.floor(r() * 4); guarda(d, s => pon(s, k, i, t, d.v.R)); marcas.set(k, i); }
    else if (q < .68) guarda(d, s => { s.recurring[0].amt = 10 + i; s.recurring[0].upd = t; }); else sinc(d); }
  for (let k = 0; k < 3; k++) for (const d of D) { t += 1000; sinc(d); }
  for (const d of D) { if (JSON.stringify(d.s.tx.map(x => x.id).sort()) !== JSON.stringify([...libro.keys()].sort())) falla('movimientos perdidos o de más', seed); for (const x of d.s.tx) if (libro.get(x.id)?.amt !== x.amt) falla('movimiento alterado', seed); }
  for (const [k, v] of marcas) if (lee(D[0].s, k, D[0].v.R) !== v) falla('dato nuevo perdido en ' + lugar, seed);
}
Date.now = real; console.log(dirs.map(d => path.basename(path.resolve(d))).join(' + ') + ':', ops, 'operaciones,', syncs, 'sincronizaciones'); for (const k of Object.keys(LUGARES)) console.log('  ' + ((mal['dato nuevo perdido en ' + k] || []).length ? 'NO SIRVE ' : 'conserva '), k, (mal['dato nuevo perdido en ' + k] || []).length);
const serio = Object.keys(mal).filter(k => !k.startsWith('dato nuevo')); console.log(serio.length ? 'FALLA ' + serio.map(k => k + ' ' + mal[k].length) : 'BIEN: ningún movimiento perdido, repetido ni alterado'); process.exitCode = serio.length ? 1 : 0;
