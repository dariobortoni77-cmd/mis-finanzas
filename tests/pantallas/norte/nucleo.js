// Sesión, guardado, modos y dibujo. Ninguna pantalla escribe en el almacenamiento: todo pasa por guarda().
import * as C from '../../../js/core.js';
import { merge, same } from '../../../js/sync.js';
import { alinea } from '../../../js/situacion/cortes.js';
import * as M from '../../../js/panel/modo.js';
import { equipoDe } from '../../../js/panel/tablero.js';
import { vista, pub, esc, GENERICO } from '../../../js/panel/vista.js';
import { deshace } from '../../../js/situacion/cambios.js';
import { ejemplo } from './ejemplo.js';
export const $ = (q, d = document) => d.querySelector(q), H = () => C.todayStr(), ahora = () => { const d = new Date(); return C.pad(d.getHours()) + ':' + C.pad(d.getMinutes()); };
export const pesos = n => (n == null ? '—' : (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })), fecha = d => (d ? C.parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: d.slice(0, 4) === H().slice(0, 4) ? undefined : 'numeric' }) : '—');
export { pub, GENERICO };
// Los motores escriben las fechas como 2027-01-31; aquí se leen como "31 ene"
export const claro = t => String(t ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, fecha);
// Lo de este aparato: vive en la caja de la prueba. Entrar a la demostración solo se anota en su propia caja
const local = M.caja('norte-prueba/', localStorage), demoCaja = M.caja(M.DEMO, sessionStorage), abre = M.sesiones({ real: local, demo: sessionStorage, ejemplo, nuevo: C.emptyState });
const guardado = () => (local.lee('oculto') || local.ilegible('oculto') ? 'oculto' : 'normal'); // ante la duda, oculto
let sesion, base, modo = demoCaja.lee('activo') ? 'demo' : guardado();
export const S = () => sesion.estado, cualModo = () => modo, puede = q => sesion.permite(q), exige = q => sesion.exige(q);
export const dev = () => { if (sesion.demo) return 'demo'; let d = local.lee('dispositivo'); if (!d) local.pon('dispositivo', d = C.uid()); return d; };
export const pref = (k, v) => (v === undefined ? sesion.lee('pref-' + k) : sesion.pon('pref-' + k, v)), equipo = () => equipoDe(innerWidth, pref('equipo'));
export const V = vista(() => modo === 'oculto'), { html } = V;
function toma(demo) { sesion = demo ? abre.demo() : abre.normal(); base = structuredClone(sesion.estado); }
toma(modo === 'demo');
// Si otra pestaña guardó antes, se juntan los dos como entre dos dispositivos
// Si no se puede guardar, lo de memoria vuelve a como estaba guardado y el error corta la acción: nadie llega a decir "Guardado"
export function guarda() {
  try {
    const s = S(); C.stampChanges(base, s); s.savedAt = C.now(); const otro = sesion.lee('estado'); if (otro && !sesion.danado() && !!otro.demo === sesion.demo && otro.savedAt !== base.savedAt && (otro.savedAt || 0) > 0) junta(otro);
    sesion.guarda(); base = structuredClone(s); return true;
  } catch (e) { reemplaza(structuredClone(base)); throw new Error(danado() ? 'No se guardó: lo que había en este dispositivo no se puede leer.' : 'No se pudo guardar y no cambió nada. Revisa el espacio de este dispositivo.'); }
}
const junta = otro => { reemplaza(merge(structuredClone(S()), otro)); alinea(S()); S().savedAt = C.now(); };
export const danado = () => sesion.danado(), crudo = () => local.crudo('estado'), aparta = () => { local.aparta('estado'); toma(false); borrador.clear(); };
// Siempre el mismo objeto: un formulario abierto sigue escribiendo en el estado vivo
export function reemplaza(n) { const s = S(); for (const k of Object.keys(s)) if (!(k in n)) delete s[k]; Object.assign(s, n); if (sesion.demo) s.demo = true; }
// Lo que guardó otra pestaña se junta con lo de esta. Si al llegar le faltaba algo de aquí (guardaron a la vez), se vuelve a guardar completo
addEventListener('storage', e => {
  if (e.key === 'norte-prueba/oculto' || e.key === null) { if (!sesion.demo) { const m = guardado(); if (m !== modo) { modo = m; if (m === 'oculto') aviso(null); pinta(); } } }
  if (sesion.demo || e.key !== 'norte-prueba/estado' || e.newValue == null) return; let n = null; try { n = JSON.parse(e.newValue); } catch (x) { /* ilegible: no se adopta */ } if (!n || !M.aceptaReal(n)) return pinta();
  const igual = (a, b) => same({ ...a, savedAt: 0 }, { ...b, savedAt: 0 }); if (!igual(n, S())) { junta(n); if (igual(n, S())) S().savedAt = n.savedAt; else try { sesion.guarda(); } catch (x) { aviso(pub('No se pudo guardar todo. Revisa el espacio de este dispositivo.')); } base = structuredClone(S()); refresca(); } else { S().savedAt = n.savedAt; base = structuredClone(S()); }
});
// Cambiar de modo abre otra sesión; nada se copia entre ellas. Lo escrito a medias en pantalla se descarta
export function cambiaModo(m) { if (!M.MODOS[m]) return; if (sesion.demo && m !== 'demo') { sesion.termina(); } let no = false; try { if (m === 'demo') demoCaja.pon('activo', true); else local.pon('oculto', m === 'oculto'); } catch (e) { no = true; } const era = sesion.demo; modo = m; if (era !== (m === 'demo')) toma(m === 'demo'); borrador.clear(); aviso(no ? pub('No se pudo recordar este cambio en el dispositivo.') : null); pinta(); }
export const saleDemo = () => cambiaModo(guardado()); // como estaba antes de entrar

// ---------- Dibujo ----------
// Los botones guardan un número, no identificadores: así la página no lleva el nombre de una inversión en sus atributos
let actos = [], lugares = [], dibuja = () => html``; export const al = f => pub(actos.push(f) - 1), borrador = new Map(), ruta = () => location.hash.slice(1).split('/')[0] || 'inicio', parte = () => location.hash.slice(1).split('/')[1] || null, ve = r => { if (location.hash.slice(1) === r) pinta(); else location.hash = r; };
// Redibujar sin que lo pidas (otra pestaña, volver de la app del banco) no borra lo que llevas escrito
let sucio = false; const refresca = () => { if (!sucio && !document.activeElement?.closest('form')) pinta(); }; document.addEventListener('input', e => { if (e.target.closest('form')) sucio = true; });
export const pon = f => { dibuja = f; };
export function pinta() { const y = scrollY; actos = []; lugares = []; sucio = false; const { menu, cuerpo, franja } = dibuja(); $('#menu').innerHTML = menu; $('#vista').innerHTML = cuerpo; const f = $('#franja'); f.innerHTML = franja; f.className = modo; document.title = 'Norte · prueba'; scrollTo(0, y); }
export const mal = l => (l?.length ? html`<div class="error" role="alert">${V.mensaje([...new Set(l)].join(' '))}</div>` : ''), reserva = que => html`<div class="t"><h3>Oculto</h3><p class="nota">${pub(que)}</p><button class="p" data-a="${al(() => cambiaModo('normal'))}">Mostrar cantidades</button></div>`;
let reloj; export function aviso(t, des = null) { const a = $('#aviso'); clearTimeout(reloj); if (!t) { a.hidden = true; a.textContent = ''; return; } a.innerHTML = html`<span>${t instanceof Object ? t : V.mensaje(t, 'Listo.')}</span>${des ? html`<button data-d="1">Deshacer</button>` : ''}`; a.hidden = false; const b = $('[data-d]', a); if (b) b.onclick = () => corre(() => { const e = des(); guarda(); pinta(); aviso(e?.length ? e.join(' ') : pub('Deshecho.')); }); reloj = setTimeout(() => aviso(null), 8000); }
// Ejecuta un cambio del motor: si tiene errores los devuelve y no guarda; si sale bien, guarda y ofrece deshacer
export function haz(r, texto = 'Guardado.') { if (r.errs?.length) return r.errs; guarda(); const id = r.id; aviso(pub(texto), r.deshacer ? () => { const e = typeof r.deshacer === 'function' ? r.deshacer() : []; return Array.isArray(e) ? e : e?.errs; } : id ? () => deshace(S(), dev(), id).errs : null); return []; }
// Lo que falle al guardar se dice, y lo escrito en pantalla se queda para intentarlo otra vez
async function corre(f) { try { await f?.(); } catch (e) { aviso(/guard/i.test(e.message) ? pub(e.message) : pub('No se pudo terminar. No se guardó nada nuevo.')); } }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); corre(() => actos[+b.dataset.a]?.(b)); } });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; corre(() => actos[+f.dataset.f]?.(Object.fromEntries(new FormData(f)), f, e.submitter?.value)); });
document.addEventListener('change', e => { const c = e.target.closest('[data-c]'); if (c) corre(() => actos[+c.dataset.c]?.(c.type === 'checkbox' ? c.checked : c.value, c)); });
addEventListener('hashchange', () => { pinta(); scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }); let ancho = equipo(); addEventListener('resize', () => { if (equipo() !== ancho) { ancho = equipo(); pinta(); } });
// Al salir, el sistema toma una foto de la pantalla para el cambio de apps: se tapa
const tapa = () => document.documentElement.classList.toggle('tapa', modo === 'oculto' && document.visibilityState === 'hidden'); document.addEventListener('visibilitychange', () => { tapa(); if (document.visibilityState === 'visible') refresca(); }); addEventListener('pagehide', tapa);
export const campo = (t, n, v = '', x = '') => html`<label>${pub(t)}<input name="${pub(n)}" value="${V.oculta() && !(v instanceof pub('').constructor) ? pub('') : v ?? ''}" ${x}></label>`, num = html`inputmode="decimal" autocomplete="off"`, tipo = { fecha: html`type="date"`, hora: html`type="time"`, req: html`required` };
export const opcion = (v, t, sel) => html`<option value="${v}"${sel ? html` selected` : ''}>${t}</option>`, escoge = (t, n, l, v) => html`<label>${pub(t)}<select name="${pub(n)}">${l.map(([k, x]) => opcion(pub(k), x, k === v))}</select></label>`;
// Cuentas en un menú. Con cantidades ocultas, sin nombre: y el valor es su lugar en la lista que se dibujó, aunque otra pestaña agregue cuentas mientras tanto
export const cuentas = (f = () => true) => S().accounts.filter(a => !a.del && !a.archived && f(a)), menuCuentas = (t, n, v, f, vacio = 'Elige') => html`<label>${pub(t)}<select name="${pub(n)}">${opcion(pub(''), pub(vacio))}${cuentas(f).map((a, i) => opcion(pub(lugares.push(a.id) - 1), V.nombre(a.name, i), a.id === v))}</select></label>`, deMenu = x => (x === '' || x == null ? null : lugares[+x] || null);
export { C, esc };
