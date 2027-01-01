// Archivo permanente de lo que llega del recolector. Vive en cada aparato, fuera del estado de la app: no se sincroniza ni va en el respaldo normal, porque cada aparato lee las mismas cadenas y son datos públicos.
// Un archivo es de UN tipo: 'diario' (sirve a Portafolio Norte) o 'historico' (solo al laboratorio). Cada uno rechaza los lotes del otro al entrar, al restaurar y otra vez al leer. No hay función que pase algo de uno al otro.
//
// La hora en que se supo un precio es rec, la del recolector, aunque este aparato lo lea diez días después. Con una excepción: si aparece un lote que dice ser anterior a la última vez que se miró y entonces no estaba, cuenta desde que llegó aquí.
// El aparato recuerda la cabeza de cada cadena: si alguien la reescribe o la recorta, no se importa y se dice.
// Límite: un aparato que mira por primera vez no tiene con qué comparar y acepta la cadena si es coherente.
//
// crudo: un almacén con pon, dame, lista y borra (almacen.js). permisos(proveedor) => { guardar, dias }: sin permiso escrito no se guarda.
import * as L from './lote.js';
import { conReglas } from './almacen.js';
import { sha256, canon } from '../diario.js';
export const HOLGURA = 36e5; // una hora: lo que puede tardar un lote ya cerrado en poder leerse
// Visitas de cada cadena: l, cuándo se miró; p, días que prueban que una visita adelantada era falsa.
// Si el reloj marca antes que una visita, no se sabe cuál de los dos está mal. Mientras tanto lo nuevo cuenta como tardío y Norte espera. Se aclara cuando, en dos días distintos, entran lotes recién cerrados según ese mismo reloj:
// el recolector lleva su propia hora, así que la visita adelantada era la falsa. Entonces se descarta y esos lotes recuperan su día
const DIA = 864e5, CUANTAS = 400, max = l => Math.max(0, ...l), suma = (l, t) => { const o = [...new Set([...l, t])].sort((a, b) => a - b), i = o.indexOf(t); if (i > 1 && t - o[i - 2] < DIA) o.splice(i - 1, 1); return o.slice(-CUANTAS); };
const cp = x => JSON.parse(JSON.stringify(x)), RES = () => ({ nuevos: 0, repetidos: 0, tarde: 0, rechazados: [], avisos: [] });
export function abre(crudo, { tipo = 'diario', permisos, reloj = Date.now }) {
  if (!L.TIPOS.includes(tipo)) throw new Error('Ese tipo de archivo no existe.');
  const al = conReglas(crudo, { permisos: o => (o === 'norte' ? { guardar: true } : permisos(o)), reloj }), pre = `precios/${tipo}/`, kLote = (c, n) => `${pre}${c}/lote/${String(n).padStart(7, '0')}`, kCab = c => `${pre}${c}/cabeza`, kVis = c => `${pre}${c}/visto`, deCad = c => c.split('/')[2];
  const cabeza = async c => { const x = await al.dame(kCab(c)); return x && Number.isSafeInteger(x.n) ? x : null; }, visitas = async c => (await al.dame(kVis(c))) || { l: [], p: [] }, guarda = async (k, v, o, at) => { const r = await al.pon(k, v, o, { at }); if (!r.ok) throw Object.assign(new Error(r.por), { por: r.por }); };
  const cadenas = async () => (await crudo.lista(pre)).filter(k => k.endsWith('/cabeza')).map(k => k.slice(pre.length, -7));
  // Un solo trabajo a la vez: dos importaciones juntas no se pisan
  let cola = Promise.resolve(); const enFila = f => { const r = cola.then(f); cola = r.catch(() => {}); return r; };

  // sobres: [{ lote, lleg?, tarde? }]. Cada lote entra completo o no entra: la cabeza avanza después de guardarlo. Si se corta, al volver a importar sigue donde iba
  async function mete(sobres, { visita, vistos = {} }) {
    const out = RES(), g = new Map(), ahora = reloj(), no = (c, n, por) => out.rechazados.push({ cadena: c, n: n ?? null, por: [].concat(por) });
    for (const s of sobres) { const x = s?.lote; if (!x || typeof x !== 'object' || typeof x.recolector !== 'string' || typeof x.f !== 'string' || /\//.test(x.recolector + x.f)) { no(null, null, 'campos'); continue; } if (x.tipo !== tipo) { no(null, x.n, 'tipo'); continue; } const c = `${x.recolector}/${tipo}/${x.f}`; if (!g.has(c)) g.set(c, []); g.get(c).push(s); }
    for (const [c, l] of g) try {
      if (permisos(deCad(c))?.guardar !== true) { no(c, null, 'noPermitido'); continue; }
      let cab = await cabeza(c), fin = cab?.n || 0, mal = false; const V = await visitas(c), v0 = max(V.l), choca = v0 > ahora + L.MARGEN; let reciente = false; l.sort((a, b) => a.lote.n - b.lote.n); if (choca) out.avisos.push({ cadena: c, por: 'relojAtrasado' });
      // Primero lo ya conocido: si algo no es lo mismo que se vio, la cadena entera queda fuera
      for (const { lote: x } of l) if (cab && x.n <= cab.n) { const h = x.n === cab.n ? cab.huella : (await al.dame(kLote(c, x.n + 1)))?.lote?.previo || (await al.dame(kLote(c, x.n)))?.lote?.huella; if (h && h !== x.huella) { mal = true; break; } }
      if (mal) { no(c, null, 'reescrita'); continue; }
      let alcanza = false; for (const s of l) {
        const x = s.lote; if (cab && x.n <= cab.n) { out.repetidos++; if (x.n === cab.n) alcanza = true; const ya = await al.dame(kLote(c, x.n)); if ((!ya || L.huellaDe(ya.lote) !== ya.lote.huella) && L.huellaDe(x) === x.huella) { await guarda(kLote(c, x.n), { lote: cp(x), lleg: ahora, tarde: true }, x.f, ahora); out.avisos.push({ cadena: c, n: x.n, por: 'reparado' }); } continue; }
        const e = L.revisa(x, { cabeza: cab, ahora }); if (e.length) { no(c, x.n, e); mal = true; break; } // lo que sigue depende de este
        const tarde = s.tarde === true || (v0 > 0 && Date.parse(x.cerrado) < v0 - HOLGURA), lleg = Math.max(ahora, v0, Date.parse(x.cerrado));
        await guarda(kLote(c, x.n), { lote: cp(x), lleg: s.lleg > 0 && s.lleg <= ahora && !v0 ? s.lleg : lleg, ...(tarde ? { tarde } : {}), ...(choca && visita && tarde ? { reloj: ahora } : {}) }, x.f, Date.parse(x.cerrado)); if (ahora - Date.parse(x.cerrado) < 2 * DIA) reciente = true; cab = L.cabezaDe(x); await guarda(kCab(c), cab, x.f, Date.parse(x.cerrado)); fin = x.n; alcanza = true; out.nuevos++; if (tarde) out.tarde++;
      }
      if (cab && !alcanza && !mal) out.avisos.push({ cadena: c, por: 'recortada' }); // no llega hasta lo último que ya se había visto
      let { l: w, p } = V; if (!choca) p = []; if (!visita) w = (Array.isArray(vistos[c]) ? vistos[c] : []).filter(t => t > 0).map(t => Math.min(t, ahora)).reduce(suma, w);
      else if (alcanza && !mal) {
        if (choca && reciente && !p.some(t => Math.abs(ahora - t) < DIA * .8)) p = [...p, ahora];
        if (choca && p.length > 1) { w = w.filter(t => t <= ahora + L.MARGEN); p = []; for (let n = 1; n <= cab.n; n++) { const s = await al.dame(kLote(c, n)); if (!s?.reloj) continue; const { reloj: r, tarde: _, ...q } = s, z = Date.parse(s.lote.cerrado) < max(w.filter(t => t < r)) - HOLGURA; await guarda(kLote(c, n), { ...q, lleg: Math.max(r, Date.parse(s.lote.cerrado)), ...(z ? { tarde: true } : {}) }, s.lote.f, Date.parse(s.lote.cerrado)); } out.avisos.push({ cadena: c, por: 'relojAclarado' }); }
        w = suma(w, ahora);
      }
      if (w.length && canon({ l: w, p }) !== canon(V)) await guarda(kVis(c), { l: w, p }, 'norte', reloj());
    } catch (e) { no(c, null, e.por || 'almacen'); } return out;
  }
  // Todos los lotes guardados, comprobados otra vez. Uno que falta o está dañado no se usa y se avisa; los demás siguen
  async function lee() {
    const out = [], avisos = []; for (const c of await cadenas()) { const cab = await cabeza(c); if (!cab) continue; let falta = 0; for (let n = 1; n <= cab.n; n++) { const s = await al.dame(kLote(c, n)); if (!s?.lote || s.lote.tipo !== tipo || s.lote.n !== n || L.cadena(s.lote) !== c || L.huellaDe(s.lote) !== s.lote.huella) { falta++; continue; } out.push(s); } if (falta) avisos.push({ cadena: c, por: 'danado', lotes: falta }); if (max((await visitas(c)).l) > reloj() + L.MARGEN) avisos.push({ cadena: c, por: 'relojAtrasado' }); } return { sobres: out, avisos };
  }
  return {
    tipo,
    // lotes: los de una o varias cadenas, en cualquier orden. Importar dos veces lo mismo no cambia nada
    importa: lotes => enFila(() => mete((Array.isArray(lotes) ? lotes : []).map(lote => ({ lote })), { visita: true })),
    lee: () => enFila(lee), estado: () => enFila(async () => Promise.all((await cadenas()).map(async c => ({ cadena: c, f: deCad(c), cabeza: await cabeza(c), visto: max((await visitas(c)).l) })))),
    exporta: () => enFila(async () => { const { sobres } = await lee(), vistos = {}; for (const c of await cadenas()) vistos[c] = (await visitas(c)).l; const x = { formato: 'norte-archivo', version: 1, tipo, vistos, sobres }; return { ...x, huella: sha256(canon(x)) }; }),
    // Restaurar no es mirar el depósito: no mueve la última visita, y lo que ya estaba aquí manda sobre la copia
    restaura: x => enFila(async () => { if (x?.formato !== 'norte-archivo' || x.version !== 1 || !Array.isArray(x.sobres)) return { ...RES(), rechazados: [{ cadena: null, n: null, por: ['formato'] }] }; const { huella, ...r } = x; if (x.tipo !== tipo || huella !== sha256(canon(r))) return { ...RES(), rechazados: [{ cadena: null, n: null, por: [x.tipo !== tipo ? 'tipo' : 'huella'] }] }; return mete(x.sobres, { visita: false, vistos: x.vistos || {} }); }),
    // Borra lo de un proveedor sin tocar lo demás. Queda solo cuándo se miró: si vuelve, lo viejo no pasa por recién sabido
    borra: f => enFila(async () => { let n = 0; for (const k of await crudo.lista(pre)) if (k.slice(pre.length).split('/')[2] === f && !k.endsWith('/visto')) { await crudo.borra(k); n++; } return n; })
  };
}
