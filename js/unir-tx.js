// El mismo movimiento corregido en dos dispositivos sin haberse sincronizado (la categoría en uno, el monto en el otro): quedan las dos correcciones.
// No necesita un formato nuevo: el historial que ya lleva cada movimiento dice qué versión conocían los dos y qué cambió cada uno desde ahí.
// Los borrados no se deciden aquí: si alguno está borrado, o no se encuentra una versión en común, devuelve null y manda la regla de siempre.
const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(i => [i, v[i]])) : v));
const hora = t => Math.max(t.upd || 0, t.ts || 0, t.del || 0), sola = ({ hist, horas, rec, ...t }) => t, igual = (a, b) => canon(a ?? null) === canon(b ?? null);
// Lo que cambia el movimiento completo: mezclarlo con otra corrección podría dar algo que nadie registró
const ENTERO = ['kind', 'sub', 'to', 'grp', 'de', 'ticker', 'qty', 'price', 'priceUSD', 'fx', 'usd', 'usdAt', 'fxBuy'], LISTA = ['fotos', 'vio', 'lote'], JUNTOS = { amt: 'monto', orig: 'monto', acc: 'pago', msi: 'pago' }, DE = { monto: ['amt', 'orig'], pago: ['acc', 'msi'] }, FUERA = new Set(['id', 'ts', 'upd', 'del', 'hist', 'horas', 'rec']);
const NOTA = new Set(['amt', 'monto', 'cat', 'pago', 'date', 'desc', 'merch']);
const suelta = ({ ts, upd, vio, lote, ...t }) => t, versiones = (t, f = v => v) => new Map([...(t.hist || []).map(h => sola(h.before || {})), sola(t)].map(v => [canon(f(v)), v]));
const valor = (t, g) => (DE[g] ? Object.fromEntries(DE[g].map(k => [k, t[k] ?? null])) : t[g]);
const lista = (b = [], x = [], y = []) => [...new Set([...b, ...x, ...y])].filter(i => !b?.includes(i) || (x?.includes(i) && y?.includes(i)));
export function uneTx(x, y, anota = null) {
  if (x.del || y.del) return null;
  let vx = versiones(x), vy = versiones(y), comun = null; if (vy.has(canon(sola(x))) || vx.has(canon(sola(y)))) return null; // uno ya contiene al otro
  // La hora de una versión en común es la primera en que la tuvo cada quien: así no importa qué dispositivo une
  const busca = () => { comun = [...vx].filter(([k]) => vy.has(k)).map(([k, v]) => [Math.min(hora(v), hora(vy.get(k))), k, v]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).at(-1)?.[2]; }; busca();
  // El mismo archivo importado en los dos, o la misma captura confirmada en los dos: es el mismo movimiento, creado a distinta hora
  if (!comun) { vx = versiones(x, suelta); vy = versiones(y, suelta); busca(); if (comun) comun = suelta(comun); else if (!(x.imp || x.src === 'captura')) return null; }
  const win = hora(y) > hora(x) || (hora(y) === hora(x) && canon(y) > canon(x)) ? y : x, lose = win === x ? y : x;
  const campos = [...new Set([comun || {}, x, y].flatMap(Object.keys))].filter(k => !FUERA.has(k)), grupos = [...new Set(campos.map(k => JUNTOS[k] || k))].sort();
  // También cuenta lo que se cambió y luego se regresó a como estaba: fue una decisión
  const cambio = (t, v, otro) => { const l = [sola(t), ...[...v].filter(([k]) => !otro.has(k)).map(e => e[1])]; return new Set(grupos.filter(g => comun ? l.some(q => !igual(valor(q, g), valor(comun, g))) : !igual(valor(x, g), valor(y, g)) || LISTA.includes(g))); }, vw = win === x ? vx : vy, vl = win === x ? vy : vx, cw = cambio(win, vw, vl), cl = cambio(lose, vl, vw), avisa = (g, a, b) => anota?.('tx', x.id, g, a, b, hora(win), hora(lose).toString(36), { name: win.desc || win.merch || win.cat || null, fecha: win.date });
  const out = sola(win), entero = [...cw, ...cl].some(g => ENTERO.includes(g)) && [...cl].some(g => !cw.has(g) || !igual(valor(win, g), valor(lose, g)));
  if (entero && [...cw].some(g => !LISTA.includes(g))) { avisa('=', sola(win), sola(lose)); }
  else for (const g of cl) {
    if (LISTA.includes(g)) { const l = lista(comun?.[g], win[g], lose[g]); if (l.length) out[g] = l.sort(); else delete out[g]; continue; }
    if (!cw.has(g)) { for (const k of DE[g] || [g]) if (lose[k] === undefined) delete out[k]; else out[k] = lose[k]; continue; }
    if (!igual(valor(win, g), valor(lose, g)) && NOTA.has(g)) avisa(g, valor(win, g), valor(lose, g));
  }
  const dato = t => canon(suelta(sola(t))), nuevo = dato(out) !== dato(win); if (!nuevo && LISTA.every(g => igual([...(out[g] || [])].sort(), [...(win[g] || [])].sort()))) return null; // la más reciente ya lo tiene todo
  const hist = new Map(); for (const h of [...(x.hist || []), ...(y.hist || []), ...(dato(x) === dato(y) ? [] : [{ at: hora(x), before: sola(x) }, { at: hora(y), before: sola(y) }])]) hist.set(canon(h), h);
  const at = hora(win) + 1, horas = x.horas || y.horas ? { horas: [...new Set([at, ...(win.horas || [hora(win)]), ...(lose.horas || [hora(lose)])])].sort((a, b) => b - a).slice(0, 20) } : {}, rec = Math.max(x.rec || 0, y.rec || 0);
  // Un milisegundo después de las dos: así también la conserva un dispositivo con una versión anterior, y todos llegan a lo mismo
  const l = [...hist].sort(([i, p], [j, q]) => (p.at || 0) - (q.at || 0) || (i < j ? -1 : 1)).map(e => e[1]);
  return { ...out, ...horas, ...(rec ? { rec } : {}), upd: at, ...(l.length ? { hist: l } : {}) };
}
