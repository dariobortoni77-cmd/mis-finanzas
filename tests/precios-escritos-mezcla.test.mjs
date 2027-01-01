// Dos o tres dispositivos escriben precios, se sincronizan, restauran y cambian de versión. Uso: node tests/precios-escritos-mezcla.test.mjs [carpeta de la versión anterior]. Datos inventados
// n: esta versión · o: la anterior · v: va y viene entre las dos · R: además restaura respaldos estando en la anterior, que no conoce el registro: ahí sí se pueden perder filas que no se habían sincronizado
// Comprueba: terminan iguales, nadie sube sin fin, ninguna fila se pierde ni se adelanta, el precio final es el mismo que sin registro y la versión anterior no anota choques por el registro
import path from 'node:path'; import assert from 'node:assert/strict'; import { pathToFileURL } from 'node:url';
const yo = new URL('..', import.meta.url).pathname, de = b => Promise.all(['core', 'sync'].map(f => import(pathToFileURL(path.join(b, `js/${f}.js`)).href))).then(([C, Y]) => ({ C, Y })), N = await de(yo), O = process.argv[2] ? await de(path.resolve(process.argv[2])) : N, E = await import('../js/precios-escritos.js'), G = await import('../js/motores/registro.js');
const cp = x => JSON.parse(JSON.stringify(x)), DIA = 864e5, Real = Date; let h0 = 0; const T = { historias: 0, filas: 0, restauradas: 0, vueltas: 0, sinSincronizar: 0, vigentes: 0, choques: 0 };
const sin = s => { const x = cp(s); for (const k of Object.keys(x.wealth.cfg)) if (k.startsWith('reg:')) delete x.wealth.cfg[k]; return x; };
for (const plan of ['nn', 'no', 'nno', 'noo', 'nv', 'nvR']) for (let sd = 0; sd < 60; sd++) {
  let n = sd * 7919 + 1, t = Real.UTC(2030 + h0++, 1, 1, 18); const az = m => (n = n * 48271 % 2147483647) % m; globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } };
  const hoy0 = N.C.todayStr(), s = N.C.emptyState(); s.setupDone = true; s.created = hoy0; s.accounts.push({ id: 'b', name: 'B', type: 'inversion', block: 'patrimonio', upd: 1 }); N.C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 1000, date: hoy0 }); s.prices.AAA = { price: 20, cur: 'MXN', date: hoy0 }; s.savedAt = t; N.C.stampChanges(cp(s), s);
  const ini = cp(s), D = [...plan.replace('R', '')].map((c, i) => ({ nueva: c !== 'o', cambia: c === 'v', dev: 'd' + i, S: cp(s) })), cod = d => (d.nueva ? N : O); let nube = cp(s), subidas = 0; const puestas = new Map();
  const sy = d => { const Y = cod(d).Y, m = Y.merge(cp(d.S), cp(nube)); if (!Y.same(m, nube)) { subidas++; nube = cp(m); } d.S = cp(m); }, save = (d, f) => { const a = JSON.stringify(d.S); f(d.S); cod(d).C.stampChanges(JSON.parse(a), d.S); if (d.nueva) for (const k of E.anotaEscritos(a, d.S, d.dev)) { const r = G.filas(d.S).filter(x => x.clave === k && x.q === d.dev).sort((x, y) => y.r - x.r)[0]; puestas.set(r.h, r); } d.S.savedAt = t; };
  for (let i = 0; i < 30; i++) {
    t += 1000 + az(3 * DIA); const d = D[az(D.length)], q = az(10); if (q < 3) { sy(d); continue; } if (d.cambia && q === 3) { d.nueva = !d.nueva; T.vueltas++; }
    if (q === 4 && sd % 4 === 0 && plan !== 'nv') { const base = cp(ini); save(d, S => { const x = cod(d).Y.keepHistory({ ...base, resetAt: t, resetFin: undefined }, cp(S)); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, cp(x)); }); T.restauradas++; continue; }
    if (q === 5) { save(d, S => cod(d).C.addTx(S, { kind: 'ajuste', sub: 'inicial', acc: 'b', amt: 1, date: cod(d).C.todayStr() })); continue; }
    save(d, S => { S.prices.AAA = { price: 10 + az(30), cur: 'MXN', date: N.C.todayStr() }; if (q === 9) S.fx.USD = { rate: 17 + az(40) / 10, date: N.C.todayStr() }; });
  }
  for (const d of D) d.nueva ||= d.cambia; for (let v = 0; v < 4; v++) for (const d of D) { t += 1000; sy(d); } const antes = subidas; for (let v = 0; v < 2; v++) for (const d of D) { t += 1000; sy(d); } assert.equal(subidas, antes, 'sube sin parar');
  const w = D.find(d => d.nueva).S; for (const d of D) assert.ok(N.Y.same(sin(d.S), sin(w)), 'quedaron distintos'); const l = new Map(G.filas(w).map(r => [r.h, r])); assert.ok(G.revisa(w).ok);
  for (const [h, r] of puestas) { const x = l.get(h); if (!x && plan === 'nvR') { T.sinSincronizar++; continue; } assert.ok(x, `se perdió ${r.p} del ${r.d} (${plan} ${sd})`); assert.equal(x.r, r.r); } assert.ok(plan === 'nvR' ? l.size <= puestas.size : l.size === puestas.size, 'apareció una fila que nadie escribió'); for (const r of l.values()) assert.ok(r.k >= r.d);
  if (!/[ov]/.test(plan) && sd % 4) { const u = [...l.values()].filter(r => r.clave === 'AAA').sort((a, b) => a.r - b.r).at(-1); if (u) { assert.equal(u.p, w.prices.AAA.price, 'el registro no termina en el precio vigente'); T.vigentes++; } }
  T.choques += Object.keys(w.wealth.cfg).filter(k => k.startsWith('choque:') && k.includes('reg:')).length; T.filas += l.size; T.historias++;
}
globalThis.Date = Real; assert.equal(T.choques, 0); assert.ok(T.filas > 2000 && T.restauradas > 20); console.log('ok', JSON.stringify(T), process.argv[2] || '(misma versión)');
