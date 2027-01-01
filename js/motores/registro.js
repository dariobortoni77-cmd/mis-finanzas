// Registro permanente de precios recibidos. Una fila por cada precio que Norte conoció, con la hora en que lo guardó. Solo crece: corregir agrega otra fila y la anterior queda.
//
// Vive en wealth.cfg, así que viaja en la sincronización cifrada y en los respaldos, y una versión anterior lo conserva sin tocarlo.
//   reg:CLAVE:AAAA-MM:DISPOSITIVO   { l: [fila] }, por el mes del día del precio. Cada dispositivo escribe solo en su clave: una versión anterior, que ante dos copias distintas se queda con una, nunca tiene que escoger entre filas de dos dispositivos
//   fila  { d día, p precio, c moneda, r recepción (milisegundos), h huella,
//           k? día en que se supo, si no es el de r en México   q? dispositivo   cl? clase de precio, si se sabe   pub? disp? días que dijo la fuente
//           co? por qué se corrigió   m? 1 si la corregiste tú   x? por qué no prueba que se conoció entonces: reloj (atrasado) o igual (el mismo número que ya estaba; nadie confirmó que siguiera vigente) }
// La hora la pone este módulo; no se puede pedir otra. Si el reloj va atrás de algo que ya estaba guardado, la fila queda marcada y Portafolio Norte no la usa: con el reloj atrasado, un precio viejo parecería recién publicado.
// Al unir dos copias se juntan las filas. La huella detecta una fila dañada o cambiada a mano. No es una firma: quien tenga tus datos abiertos y este código puede calcularla otra vez.
// Lo que llega del recolector NO entra aquí: vive en su propio archivo (base/archivo.js).
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import { sha256, canon } from '../diario.js';
import { ordenRegistro as orden } from '../campos.js';
export const MARGEN = 6e5; // 10 minutos: lo que pueden diferir los relojes de dos dispositivos
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });
// El día en México de un instante. En UTC, lo recibido después de las 18:00 caería en el día siguiente
export const diaMx = t => fmt.format(new Date(t));
const claveDe = (k, d, q) => `reg:${k}:${d.slice(0, 7)}${q ? ':' + q : ''}`, DE = /^reg:(.+?):\d{4}-\d\d(?::[^:]+)?$/, firma = (k, { h, ...r }) => sha256(canon([k, r])).slice(0, 16), sano = (k, r) => !!r && typeof r === 'object' && r.h === firma(k, r);
// Por inversión, con las filas de todos los dispositivos juntas y en orden
const todas = s => { const m = new Map(); for (const [i, x] of Object.entries(s.wealth?.cfg || {})) { const k = DE.exec(i)?.[1]; if (k && Array.isArray(x?.v?.l)) m.set(k, [...(m.get(k) || []), ...x.v.l]); } return [...m].map(([k, l]) => [k, [...new Map(l.map(r => [canon(r), r])).values()].sort(orden)]); };
// La hora más reciente que consta en lo guardado. Un reloj sano nunca va antes que ella
export function ultimaHora(s) { let m = Math.max(s.savedAt || 0, s.resetAt || 0); for (const e of s.wealth?.journal || []) m = Math.max(m, e.at || 0); for (const [, l] of todas(s)) for (const r of l) m = Math.max(m, r?.r || 0); return m; }
export const relojAtrasado = s => Date.now() < ultimaHora(s) - MARGEN;
// Agrega una fila. null: es lo último que ya se había dicho de ese día. Volver a un precio anterior (113, 114, 113) sí es otra fila: si no, el registro terminaría diciendo 114. Con co es una corrección
export function agrega(s, k, { d, p, c, pub, disp, cl, q, co, m, duda = null }) {
  const key = claveDe(k, d, q), l = (R.cfg(s, key)?.l || []), dia = (todas(s).find(([i]) => i === k)?.[1] || []).filter(r => sano(k, r) && r.d === d).sort(orden), x = relojAtrasado(s) ? 'reloj' : duda, igual = r => r.p === p && r.c === c && (!r.x || !!x), ult = (co ? dia : dia.filter(r => !r.co)).at(-1); // lo que se anota solo nunca contesta a una corrección
 
  if (ult && igual(ult) && !(co && m)) return null; const t = Date.now(), hoy = C.todayStr(), r = { d, p, c, r: t };
  for (const [i, v] of Object.entries({ k: hoy === diaMx(t) ? null : hoy, pub, disp, cl, q, co, m, x })) if (v != null) r[i] = v; r.h = firma(k, r); R.setCfg(s, key, { l: [...l, r].sort(orden) }, d); return r;
}
// Todas las filas: [{ clave, ...fila, k, duda }]. duda: por qué no consta cuándo llegó
export function filas(s, ahora = Date.now()) {
  return todas(s).flatMap(([clave, l]) => l.map(r => { if (!sano(clave, r)) return { clave, ...r, duda: 'alterada' }; const k = r.k || diaMx(r.r); return { clave, ...r, k, duda: r.x || (r.r > ahora + MARGEN ? 'futuro' : k < r.d ? 'adelantada' : null) }; }));
}
// Estado del registro, para poder explicarlo
export function revisa(s) { const l = filas(s), de = q => l.filter(r => r.duda === q).length; return { total: l.length, ok: !l.some(r => r.duda === 'alterada'), alteradas: de('alterada'), sinHora: de('reloj') + de('futuro'), relojAtrasado: relojAtrasado(s) }; }
