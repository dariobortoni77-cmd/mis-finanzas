// Herramientas de prueba: base SQLite local, reloj virtual y proveedores simulados de N3 vistos como si fueran internet
import { DatabaseSync } from 'node:sqlite'; import { Servicio } from '../src/servicio.js'; import { simulator } from '../../js/mercado/simulado.js'; import { instrument } from '../../js/mercado/instrumentos.js'; import { MACRO } from '../../js/mercado/proveedores.js'; import { llavesNuevas, b64u } from '../src/push.js'; import { createHash } from 'node:crypto'; import { gunzipSync } from 'node:zlib'; import { Deposito } from '../dispositivo/deposito.js';
export let total = 0; export const prueba = async (n, f) => { try { await f(); total++; console.log('✓', n); } catch (e) { console.error('✗', n, '\n ', e.stack); process.exitCode = 1; } };
export class Muerte extends Error { muerte = true; }
export function base(db = new DatabaseSync(':memory:'), azar = null) {
  const real = { l: 0, e: 0 }; let en = 0;
  return { raw: db, real, exec(s, ...b) { if (azar?.()) throw new Muerte('muerte'); const p = db.prepare(s); let filas = [], e = 0; if (/^\s*SELECT/i.test(s)) filas = p.all(...num(s, b)); else e = Number(p.run(...num(s, b)).changes); const l = Math.max(filas.length, 1); real.l += l; real.e += e; return { filas, l, e }; }, tx(f) { if (en) return f(); en = 1; db.exec('BEGIN'); try { const r = f(); db.exec('COMMIT'); return r; } catch (x) { db.exec('ROLLBACK'); throw x; } finally { en = 0; } }, bytes: () => 1e6 };
}
const num = (s, b) => (/\?1/.test(s) ? [Object.fromEntries(b.map((x, i) => ['?' + (i + 1), x]))] : b);
export const MX = [['VOO', 'SIC', 'etf'], ['NVDA', 'SIC'], ['FUNOX', 'BMV', 'fibra']].map(([symbol, market, kind]) => instrument({ symbol, market, kind }).ins);
export const vapid = await llavesNuevas();
export async function telefono(n = 'a') { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); return { sus: { endpoint: `https://web.push.apple.com/${n}`, keys: { p256dh: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } }, llave: k.privateKey }; }
// mundo: empresas inventadas y fallas programables. pedidos guarda cada salida a "internet".
export function mundo({ n = 300, desde = '2026-08-01', hasta = '2027-04-30', ...x } = {}) {
  const b = { VOO: 500, NVDA: 1000, FUNOX: 25, SPY: 600 }; for (let i = 0; i < n; i++) b['X' + i.toString(36).toUpperCase().padStart(3, '0')] = 5 + (i * 37) % 400;
  const sim = simulator({ from: desde, to: hasta, base: b, closed: { US: ['2026-12-25', '2027-01-01', '2027-01-18'], MX: ['2026-12-25', '2027-01-01'] }, splits: { NVDA: [{ date: '2026-11-16', from: 1, to: 10 }] }, divs: { VOO: [{ ex: '2026-12-21', pay: '2026-12-24', amount: 1.7 }] }, ...x }), pedidos = [], w = { sim, pedidos, falla: () => null, avisos: [], push: () => 201, publica: () => true, gh: github(() => w.reloj?.() ?? 0) };
  w.fetch = async (url, o = {}) => {
    const u = new URL(url); if (u.hostname === 'api.github.com') return w.gh.fetch(url, o); if (/push\.apple\.com$/.test(u.hostname)) { const s = w.push(u); w.avisos.push({ url, s, t: w.reloj?.(), h: o.headers, body: o.body }); if (s === 'corte') throw new Error('red'); return new Response(null, { status: s, headers: s === 429 ? { 'Retry-After': '120' } : {} }); }
    const prov = { 'api.massive.com': 'massive', 'eodhd.com': 'eodhd', 'www.banxico.org.mx': 'banxico' }[u.hostname]; pedidos.push({ prov, url, t: w.reloj?.() }); const f = w.falla(prov, u, w.reloj?.()); if (f === 'red') throw new Error('sin red clave=SECRETO'); if (typeof f === 'number') return new Response('SECRETO', { status: f, headers: f === 429 ? { 'Retry-After': '600' } : {} }); if (f === 'basura') return new Response('<html>'); if (f instanceof Object) return Response.json(f);
    let c, m; if ((m = u.pathname.match(/grouped.*\/(\d{4}-\d\d-\d\d)$/))) { c = { prov, op: 'day', date: m[1] }; if (w.reloj && w.reloj() < Date.parse(m[1] + 'T05:00:00Z') + 864e5) return new Response('{"status":"NOT_AUTHORIZED"}', { status: 403 }); if (!w.publica(m[1], w.reloj?.())) return Response.json({ status: 'OK', resultsCount: 0 }); }
    else if (prov === 'massive') { const que = u.pathname.split('/').pop(), k = que === 'splits' ? 'execution_date' : 'ex_dividend_date'; c = { prov, op: 'events', what: que, symbol: null, from: u.searchParams.get(k + '.gte'), to: u.searchParams.get(k + '.lte') }; }
    else if (prov === 'eodhd') { const [symbol] = u.pathname.split('/').pop().split('.'); c = { prov, op: 'series', symbol, market: 'SIC', from: u.searchParams.get('from'), to: u.searchParams.get('to') }; }
    else { const [ids, , a, z] = u.pathname.split('/series/')[1].split('/'); c = { prov, op: 'macro', ids: ids.split(',').map(s => Object.keys(MACRO).find(k => MACRO[k].sie === s)), from: a, to: z }; }
    let j = await sim.transport(c, ''); if (prov === 'eodhd' && w.publicaMX) j = j.filter(x => w.publicaMX(x.date, w.reloj())); return Response.json(j);
  }; return w;
}
// GitHub simulado: versiones, 304, conflictos y conteo de solicitudes y bytes
export function github(reloj = () => 0) {
  const g = { f: new Map(), log: [], falla: () => null, historia: 0, sha: b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'), pon(r, x) { const b = Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)); g.f.set(r, { b, sha: g.sha(b) }); }, json: r => { const x = g.f.get(r); return x && JSON.parse(r.endsWith('.gz') ? gunzipSync(x.b) : x.b); } };
  g.fetch = async (url, o = {}) => {
    const r = decodeURIComponent(new URL(url).pathname.split('/contents/')[1]), m = o.method || 'GET', h = o.headers || {}, x = g.f.get(r), anota = (s, n = 0) => g.log.push({ m, r, s, n, t: reloj(), quien: h.Authorization }), f = g.falla(m, r, reloj()); if (f === 'red') { anota(0); throw new Error('red'); } if (typeof f === 'number') { anota(f); return new Response('SECRETO', { status: f, headers: f === 403 ? { 'x-ratelimit-remaining': '0' } : {} }); }
    if (m === 'PUT') { const j = JSON.parse(o.body); if (x ? j.sha !== x.sha : j.sha) { anota(409); return new Response('{}', { status: x && !j.sha ? 422 : 409 }); } const b = Buffer.from(j.content, 'base64'); g.f.set(r, { b, sha: g.sha(b) }); g.historia += b.length; anota(200, 0); g.log.at(-1).sube = b.length; if (f === 'corte') throw new Error('red'); return Response.json({}, { status: x ? 200 : 201 }); }
    const dir = [...g.f.keys()].filter(k => k.startsWith(r + '/')); if (!x && !dir.length) { anota(404); return new Response('{}', { status: 404 }); } const cuerpo = x ? (/object/.test(h.Accept) ? Buffer.from(JSON.stringify({ sha: x.sha })) : x.b) : Buffer.from(JSON.stringify(dir.map(k => ({ name: k.slice(r.length + 1), sha: g.f.get(k).sha, size: g.f.get(k).b.length })))), etag = `"${g.sha(cuerpo)}"`;
    if (h['If-None-Match'] === etag) { anota(304); return new Response(null, { status: 304 }); } anota(200, cuerpo.length); return new Response(cuerpo, { headers: { etag } });
  }; return g;
}
export const memoriaCache = () => { const m = new Map(); return { m, lee: async k => m.get(k), pon: async (k, b) => { m.set(k, b); }, borra: async (p, salvo) => { for (const k of m.keys()) if (k.startsWith(p) && k !== salvo) m.delete(k); } }; };
export function monta(w, t0, { db, azar, hist = 60, cfg, claves } = {}) {
  const R = { t: t0 }, D = db || base(undefined, azar); w.reloj = () => R.t; const crea = () => new Servicio({ db: D, reloj: () => R.t, fetch: w.fetch, claves: { massive: 'K1SECRETA', banxico: 'K2SECRETA', eodhd: 'K3SECRETA', deposito: 'K4SECRETA', vapid, ...claves }, cfg: { hist, mx: MX, refs: ['SPY'], minimo: 100, ruta: 'https://norte.example/app/#inicio', deposito: 'yo/norte-buzon', ...cfg } });
  const S = { R, db: D, sv: crea(), vueltas: 0, muertes: 0, renace: () => { S.sv = crea(); } }; // el objeto se reconstruye tras cada muerte, como en la nube
  S.hasta = async fin => { while (R.t < fin) { S.vueltas++; let n; const rescate = R.t + 3 * 6e4; try { n = await S.sv.tarea(); } catch (e) { if (!e.muerte) throw e; S.muertes++; for (;;) try { S.renace(); break; } catch (x) { if (!x.muerte) throw x; } n = rescate; } if (!(n > R.t)) throw new Error('la siguiente vuelta no avanza'); R.t = n; } R.t = Math.max(R.t, fin); };
  S.disp = (o = {}) => new Deposito({ fetch: w.gh.fetch, repo: 'yo/norte-buzon', token: 'DISP', guarda: memoriaCache(), reloj: () => R.t, ...o }); return S;
}
