// Revisa una copia de la base contra un cálculo aparte: no usa el código del servicio, solo la fórmula del mercado ficticio.
import { DatabaseSync } from 'node:sqlite'; import zlib from 'node:zlib'; import { dia, HIST } from '../src/mercado.js';
const cierres = {}; const mapa = d => cierres[d] ??= new Map(dia(d).results.map(r => [r.T, r]));
function esperado(hasta, W, N, min) {
  for (let d = 1; d <= hasta; d++) mapa(d); const f = Math.fround;
  let U = [...mapa(HIST).values()].filter(r => r.c >= min).sort((a, b) => b.c * b.v - a.c * a.v || (a.T < b.T ? -1 : 1)).slice(0, N).map(r => ({ T: r.T, alias: { [HIST]: r.T } }));
  if (hasta >= HIST + 2) U.push({ T: dia(HIST + 2).altas[0], alias: {} });
  const nombre = (u, d) => { let T = u.T; for (let x = HIST + 1; x <= d; x++) for (const c of renombres[x] ?? []) if (c.de === T) T = c.a; return T; };
  const renombres = {}; for (let d = HIST + 1; d <= hasta; d++) renombres[d] = dia(d).renombres;
  const serie = U.map(u => { const s = []; for (let d = 1; d <= hasta; d++) { const r = mapa(d).get(nombre(u, d)); let c = r ? f(r.c) : null; if (d > HIST && c && s[d - 2] && Math.abs(c / s[d - 2] - 1) > 0.6) c = null; s.push(c); } return s; });
  const media = a => a.reduce((x, y) => x + y, 0) / a.length, M = [];
  serie.forEach((s, i) => { const w = s.slice(-W), v = w.filter(x => x), ult = w[W - 1], c0 = w[0], c21 = w[W - 22]; if (!ult || !c0 || !c21) return;
    const r = v.slice(1).map((x, k) => x / v[k] - 1); if (r.length < W * 0.97 - 1) return; const m = media(r), vol = Math.sqrt(252 * (media(r.map(x => x * x)) - m * m));
    M.push({ i, T: nombre(U[i], hasta), c: ult, sma50: media(w.slice(-50).filter(x => x)), sma200: media(w.slice(-200).filter(x => x)), mom: c21 / c0 - 1, vol, max52: Math.max(...v) }); });
  const puesto = (x, k, sg) => M.filter(y => sg * (y[k] - x[k]) < 0 || y[k] === x[k] && y.i < x.i).length;
  const om = [...M].sort((a, b) => a.mom - b.mom), ov = [...M].sort((a, b) => b.vol - a.vol), pm = new Map(om.map((x, r) => [x.i, r])), pv = new Map(ov.map((x, r) => [x.i, r]));
  for (const x of M) x.pts = 50 * (pm.get(x.i) + pv.get(x.i)) / (M.length - 1);
  const cand = M.filter(x => x.pts >= 80 && x.c > x.sma200 && x.sma50 > x.sma200 && x.mom > 0.1 && x.vol < 0.35).sort((a, b) => b.pts - a.pts).slice(0, 20).map(x => x.T);
  return { M, cand, precios: U.map((u, i) => [nombre(u, hasta), serie[i][hasta - 1], serie[i][hasta - 2]]).filter(x => x[1]) };
}
export function verifica(archivo, base) {
  const db = new DatabaseSync(archivo), q = s => db.prepare(s).all(), R = { base, integridad: q('PRAGMA integrity_check')[0].integrity_check, noches: q('SELECT n, etapa, arranques, inicio, fin FROM noches'), uso: q('SELECT * FROM uso') };
  R.repetidos = q('SELECT count(*) - count(DISTINCT sesion) x FROM publicaciones')[0].x * (base === 'crecimiento' ? 0 : 1); R.dias = q('SELECT count(*) n, min(n) minimo FROM dias WHERE n > 0')[0];
  R.publicaciones = q('SELECT * FROM publicaciones').map(p => {
    const N = { 2: 3000, 3: 6000, 4: 11500 }[p.n], e = base === 'crecimiento' ? esperado(HIST, HIST, N, 0) : esperado(p.sesion, 252, 1500, 5), x = JSON.parse(zlib.gunzipSync(p.paquete)), m = q(`SELECT * FROM metricas WHERE k >= ${p.n * 1e5} AND k < ${(p.n + 1) * 1e5}`); let peor = 0;
    const E = new Map(e.M.map(y => [y.i, y])); for (const f of m) { const y = E.get(f.k % 1e5); if (!y) { peor = Infinity; break; } for (const c of ['c', 'sma50', 'sma200', 'mom', 'vol', 'max52', 'pts']) peor = Math.max(peor, Math.abs(f[c] - y[c]) / Math.max(1e-3, Math.abs(y[c]))); }
    const precios = x.precios.length === e.precios.length && x.precios.every((z, i) => z[0] === e.precios[i][0] && z[1] === +e.precios[i][1].toFixed(2));
    return { n: p.n, sesion: p.sesion, analizadas: m.length, peorDiferencia: peor, ok: m.length === e.M.length && peor < 1e-9 && precios && JSON.stringify(x.candidatas.map(c => c.s)) === JSON.stringify(e.cand) };
  });
  db.close(); return R;
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const r = verifica(process.argv[2], process.argv[3]); console.log(r.base, r.integridad, 'repetidos', r.repetidos, 'días', r.dias); console.table(r.publicaciones); }
