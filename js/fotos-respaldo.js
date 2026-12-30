// Respaldo de las fotos de comprobantes: un archivo aparte, cifrado con la contraseña que elijas. Opcional; nada se manda por internet.
// Va foto por foto: si una parte del archivo se daña, las demás se recuperan. Al recuperar nunca se reemplaza una foto que ya tengas.
// Forma: NORTE-FOTOS-1 | largo | encabezado (sal, comprobación) | lista cifrada | fotos cifradas, una tras otra.
import * as V from './vault.js';
import * as F from './comprobantes.js';
import { liveTx } from './core.js';
const MARCA = 'NORTE-FOTOS-1\n', enc = new TextEncoder(), dec = new TextDecoder(), COPIA = 'mf-fotos-copia', PRUEBA = 'norte-fotos:ok';
export const MAX = 60e6; // por archivo, para que el teléfono no se quede sin memoria
const mal = (code, m) => Object.assign(new Error(m), { code });
const copiadas = () => { try { return new Set(JSON.parse(localStorage.getItem(COPIA) || '[]')); } catch (e) { return new Set(); } };
export const anota = l => { try { localStorage.setItem(COPIA, JSON.stringify([...new Set([...copiadas(), ...l])])); } catch (e) { /* sin espacio: solo se vuelve a ofrecer */ } };
export const usadas = s => { const m = new Map(); for (const t of liveTx(s)) for (const id of t.fotos || []) if (!m.has(id)) m.set(id, t.date); return m; };
// Cuántas hay aquí, cuántas están solo en otro dispositivo y cuántas de las de aquí no tienen respaldo. Por año del movimiento
export async function resumen(s) {
  const u = usadas(s), aqui = new Set(await F.ids()), ya = copiadas(), anios = {}; let fuera = 0, sin = 0;
  for (const [id, date] of u) { if (!aqui.has(id)) { fuera++; continue; } const a = anios[date.slice(0, 4)] ||= { ids: [], sin: 0 }; a.ids.push(id); if (!ya.has(id)) { a.sin++; sin++; } }
  return { total: u.size, aqui: u.size - fuera, fuera, sin, anios };
}
export const pendientes = async s => { const ya = copiadas(), r = await resumen(s); return Object.keys(r.anios).sort().flatMap(a => r.anios[a].ids).filter(id => !ya.has(id)); };
const u32 = n => new Uint8Array(new Uint32Array([n]).buffer), n32 = b => new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true);
// Devuelve uno o varios archivos ya comprobados: [{ blob, ids }]. Una foto que ya no se puede leer se dice y no detiene a las demás
export async function crea(s, dek, lista, clave, { max = MAX, avance = () => {} } = {}) {
  const u = usadas(s), out = [], danadas = []; let parte = null, hechas = 0; const salt = V.rand(16), k = await V.llaveDe(clave, salt), chk = V.b64(await V.cifraBytes(k, enc.encode(PRUEBA), 'fotos:prueba'));
  const cierra = async () => {
    if (!parte?.l.length) return; const l = await V.cifraBytes(k, enc.encode(JSON.stringify(parte.l)), 'fotos:lista'), h = enc.encode(JSON.stringify({ v: 1, creado: new Date().toISOString(), kdf: { iter: V.VUELTAS, salt: V.b64(salt) }, chk, lista: l.length }));
    const blob = new Blob([MARCA, u32(h.length), h, l, ...parte.p], { type: 'application/octet-stream' }), x = await abre(blob, null, k); for (const f of x.lista) await x.foto(f); // se comprueba antes de entregarlo
    out.push({ blob, ids: parte.l.map(f => f.id) }); parte = null;
  };
  for (const id of lista) {
    let b = null; try { b = await F.bytes(dek, id); } catch (e) { /* dañada */ } if (!b) { danadas.push(id); avance(++hechas, lista.length); continue; }
    const c = await V.cifraBytes(k, b, 'fotos:' + id); if (parte && parte.n + c.length > max) await cierra(); parte ||= { l: [], p: [], n: 0 };
    parte.l.push({ id, date: u.get(id) || null, de: parte.n, n: c.length }); parte.n += c.length; parte.p.push(new Blob([c])); avance(++hechas, lista.length);
  }
  await cierra(); return { archivos: out, danadas };
}
const lee = async (blob, a, n) => new Uint8Array(await blob.slice(a, a + n).arrayBuffer());
export async function abre(blob, clave, llave = null) {
  const M = MARCA.length, ini = await lee(blob, 0, M + 4); if (ini.length < M + 4 || dec.decode(ini.subarray(0, M)) !== MARCA) throw mal('ajeno', 'Ese archivo no es un respaldo de fotos de Norte.');
  let h; const largo = n32(ini.subarray(M)); try { if (largo > 5000) throw 0; h = JSON.parse(dec.decode(await lee(blob, M + 4, largo))); if (!(h.lista > 0) || !h.kdf?.salt || !(h.kdf.iter >= 1e5 && h.kdf.iter <= 5e6)) throw 0; } catch (e) { throw mal('corrupt', 'El respaldo de fotos está dañado.'); }
  if (h.v > 1) throw mal('nuevo', 'Este respaldo se hizo con una versión más nueva de Norte. Actualízala.');
  const k = llave || await V.llaveDe(clave, V.unb64(h.kdf.salt), h.kdf.iter); try { await V.abreBytes(k, V.unb64(h.chk), 'fotos:prueba'); } catch (e) { throw mal('pass', 'Contraseña incorrecta.'); }
  const base = M + 4 + largo + h.lista; let lista; try { lista = JSON.parse(dec.decode(await V.abreBytes(k, await lee(blob, M + 4 + largo, h.lista), 'fotos:lista'))); } catch (e) { throw mal('corrupt', 'La contraseña es correcta, pero la lista de fotos está dañada.'); }
  return { creado: h.creado, lista, foto: async f => V.abreBytes(k, await lee(blob, base + f.de, f.n), 'fotos:' + f.id) };
}
// Qué pasaría, sin cambiar nada
export async function compara(s, x) { const aqui = new Set(await F.ids()), u = usadas(s); const nuevas = x.lista.filter(f => !aqui.has(f.id) && u.has(f.id)); return { nuevas, ya: x.lista.filter(f => aqui.has(f.id)).length, sueltas: x.lista.filter(f => !aqui.has(f.id) && !u.has(f.id)).length }; }
export async function recupera(dek, x, nuevas, { avance = () => {} } = {}) {
  let n = 0; const danadas = []; for (const f of nuevas) { let b = null; try { b = await x.foto(f); } catch (e) { danadas.push(f); } if (b) { if ((await F.ids()).includes(f.id)) continue; await F.pon(dek, f.id, b); anota([f.id]); n++; } avance(n + danadas.length, nuevas.length); } return { n, danadas };
}
