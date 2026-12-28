// Registro del Radar en disco: un paquete por mes, sin repetir lo repetido, comprimido y cifrado. No borra ni resume nada.
// No guarda las huellas ni los identificadores: se recalculan al abrir y la última debe coincidir. Si algo cambió, se nota.
import { canon, hashOf, sha256 } from '../diario.js';
import { abreBytes, sellaBytes } from '../vault.js';
const J = JSON.stringify, enc = new TextEncoder(), dec = new TextDecoder(), MIN = 24, obj = x => x !== null && typeof x === 'object';
const pasa = async (b, f) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(f)).arrayBuffer());
const DERIVADOS = ['seq', 'prev', 'date', 'rec', 'id', 'hash'], idDe = (n, d, x) => sha256(`${n}|${d}|${canon(x.type === 'idea' ? { ...x, date: d } : x)}`).slice(0, 16); // se guarda solo si no se puede recalcular
// Cada pieza repetida (fuentes, frases, escenarios) se escribe una vez y las demás la señalan con {$: número}
function encoge(l) {
  const n = new Map(), mira = x => { if (!obj(x)) return; const k = J(x); if (k.length >= MIN) { const v = (n.get(k) || 0) + 1; n.set(k, v); if (v > 1) return; } for (const v of Object.values(x)) mira(v); }; l.forEach(mira);
  const T = [], I = new Map(), hijos = x => (Array.isArray(x) ? x.map(pon) : Object.fromEntries(Object.entries(x).map(([k, v]) => { if (k === '$') throw new Error('Clave reservada'); return [k, pon(v)]; })));
  function pon(x) { if (!obj(x)) return x; const k = J(x); if (n.get(k) > 1) { if (!I.has(k)) { const v = hijos(x); I.set(k, T.push(v) - 1); } return { $: I.get(k) }; } return hijos(x); }
  return { l: l.map(hijos), T };
}
// Las piezas iguales quedan compartidas en memoria, por eso también ocupa menos al abrirlo
function crece({ l, T }) { const V = [], q = x => { if (!obj(x)) return x; if (Array.isArray(x)) return x.map(q); if ('$' in x) return V[x.$]; const o = {}; for (const k in x) o[k] = q(x[k]); return o; }; for (const t of T) V.push(q(t)); return l.map(q); }

export async function empaca(l) {
  const p = l[0], u = l.at(-1), cab = { v: 1, de: p.seq, n: l.length, prev: p.prev, fin: u.hash }, cuerpo = encoge(l.map(e => { const x = {}; for (const k in e) if (!DERIVADOS.includes(k)) x[k] = e[k]; const o = { d: e.date, r: e.rec, x }; if (idDe(e.seq, e.date, x) !== e.id) o.i = e.id; return o; }));
  const b = await pasa(enc.encode(J({ ...cab, ...cuerpo })), new CompressionStream('gzip')); if (J(await desempaca(b)) !== J(l)) throw new Error('El paquete no reproduce el registro'); return b;
}
export async function desempaca(b) {
  const t = JSON.parse(dec.decode(await pasa(b, new DecompressionStream('gzip')))); let prev = t.prev; const out = crece(t).map(({ d, r, x, i: id }, i) => { const e = { seq: t.de + i, prev, date: d, rec: r, ...x }; e.id = id || idDe(e.seq, d, x); e.hash = prev = hashOf(e); return e; });
  if (out.length !== t.n || prev !== t.fin) throw new Error('El registro del Radar está dañado o fue modificado'); return out;
}
// caja: { lee(k), pon(k, v), borra(prefijo, salvo) } como js/norte/almacen.js en modo estricto. Solo se reescribe el mes que cambió.
export function archivo(caja, dek) {
  const K = 'radar/', AAD = k => 'radar:' + k, lee = async k => { const s = await caja.lee(K + k); return s && abreBytes(dek, s, AAD(k)); }, pon = async (k, b) => caja.pon(K + k, await sellaBytes(dek, b, AAD(k)));
  const indice = async () => { const b = await lee('indice'); return b ? JSON.parse(dec.decode(b)) : { meses: {}, extra: null }; };
  return {
    // extra: lo demás del laboratorio (estado de la vigilancia), que es pequeño
    async guarda(lab, extra = null) {
      const ix = await indice(), por = new Map(); let m = ''; for (const e of lab.log) { const x = e.date.slice(0, 7); if (x > m) m = x; /* si el reloj regresa, sigue en el mismo paquete: el orden es el del registro, no el de las fechas */ por.has(m) ? por.get(m).push(e) : por.set(m, [e]); }
      const falta = Object.entries(ix.meses).find(([m, x]) => { const l = por.get(m); return !l || l.length < x.n || l[x.n - 1].hash !== x.fin; }); if (falta) return { ok: false, err: 'Lo guardado tiene anotaciones que esta copia no tiene. No se cambió nada.' };
      let escritos = 0, bytes = 0; for (const [m, l] of por) if (ix.meses[m]?.n !== l.length) { const b = await empaca(l); await pon(m + '/' + l.length, b); ix.meses[m] = { n: l.length, fin: l.at(-1).hash }; escritos++; bytes += b.length; }
      // Primero el paquete, luego el índice que lo señala: si la app se cierra en medio, el índice anterior sigue siendo válido
      await pon('indice', enc.encode(J({ meses: ix.meses, extra }))); for (const m of por.keys()) await caja.borra(K + m + '/', K + m + '/' + ix.meses[m].n);
      return { ok: true, escritos, bytes };
    },
    async abre({ desde = null } = {}) { const ix = await indice(), log = []; for (const m of Object.keys(ix.meses).sort()) { if (desde && m < desde) continue; const b = await lee(m + '/' + ix.meses[m].n); if (!b) throw new Error('Falta el registro de ' + m); const l = await desempaca(b); if (l.length !== ix.meses[m].n || l.at(-1).hash !== ix.meses[m].fin || log.length && l[0].prev !== log.at(-1).hash) throw new Error('El registro de ' + m + ' no coincide'); log.push(...l); } return { lab: { log }, extra: ix.extra }; }
  };
}
