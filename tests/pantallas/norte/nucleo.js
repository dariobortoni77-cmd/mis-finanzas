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
let sesion, base, modo = demoCaja.lee('activo') ? 'demo' : local.lee('oculto') ? 'oculto' : 'normal';
export const S = () => sesion.estado, cualModo = () => modo, puede = q => sesion.permite(q), exige = q => sesion.exige(q);
export const dev = () => { if (sesion.demo) return 'demo'; let d = local.lee('dispositivo'); if (!d) local.pon('dispositivo', d = C.uid()); return d; };
export const pref = (k, v) => (v === undefined ? sesion.lee('pref-' + k) : sesion.pon('pref-' + k, v)), equipo = () => equipoDe(innerWidth, pref('equipo'));
export const V = vista(() => modo === 'oculto'), { html } = V;
function toma(demo) { sesion = demo ? abre.demo() : abre.normal(); base = structuredClone(sesion.estado); }
toma(modo === 'demo');
// Si otra pestaña guardó antes, se juntan los dos como entre dos dispositivos
export function guarda() {
  const s = S(); C.stampChanges(base, s); s.savedAt = C.now(); const otro = sesion.lee('estado'); if (otro && !!otro.demo === sesion.demo && otro.savedAt !== base.savedAt && (otro.savedAt || 0) > 0) { reemplaza(merge(structuredClone(s), otro)); alinea(S()); S().savedAt = C.now(); }
  try { sesion.guarda(); } catch (e) { aviso('No se pudo guardar. Revisa el espacio de este dispositivo.'); return false; } base = structuredClone(S()); return true;
}
export function reemplaza(n) { const s = S(); for (const k of Object.keys(s)) if (!(k in n)) delete s[k]; Object.assign(s, n); if (sesion.demo) s.demo = true; }
addEventListener('storage', e => { if (sesion.demo || e.key !== 'norte-prueba/estado') return; const n = local.lee('estado'); if (n && !n.demo && !same(n, S())) { toma(false); if (!document.activeElement?.closest('form')) pinta(); } });
// Cambiar de modo abre otra sesión; nada se copia entre ellas. Lo escrito a medias en pantalla se descarta
export function cambiaModo(m) { if (!M.MODOS[m]) return; if (sesion.demo && m !== 'demo') { sesion.termina(); } if (m === 'demo') demoCaja.pon('activo', true); else local.pon('oculto', m === 'oculto'); const era = sesion.demo; modo = m; if (era !== (m === 'demo')) toma(m === 'demo'); borrador.clear(); aviso(null); pinta(); }

// ---------- Dibujo ----------
// Los botones guardan un número, no identificadores: así la página no lleva el nombre de una inversión en sus atributos
let actos = [], dibuja = () => html``; export const al = f => pub(actos.push(f) - 1), borrador = new Map(), ruta = () => location.hash.slice(1).split('/')[0] || 'inicio', parte = () => location.hash.slice(1).split('/')[1] || null, ve = r => { if (location.hash.slice(1) === r) pinta(); else location.hash = r; };
export const pon = f => { dibuja = f; };
export function pinta() { const y = scrollY; actos = []; const { menu, cuerpo, franja } = dibuja(); $('#menu').innerHTML = menu; $('#vista').innerHTML = cuerpo; const f = $('#franja'); f.innerHTML = franja; f.className = modo; document.title = 'Norte · prueba'; scrollTo(0, y); }
export const mal = l => (l?.length ? html`<div class="error" role="alert">${V.mensaje([...new Set(l)].join(' '))}</div>` : ''), reserva = que => html`<div class="t"><h3>Oculto</h3><p class="nota">${pub(que)}</p><button class="p" data-a="${al(() => cambiaModo('normal'))}">Mostrar cantidades</button></div>`;
let reloj; export function aviso(t, des = null) { const a = $('#aviso'); clearTimeout(reloj); if (!t) { a.hidden = true; a.textContent = ''; return; } a.innerHTML = html`<span>${t instanceof Object ? t : V.mensaje(t, 'Listo.')}</span>${des ? html`<button data-d="1">Deshacer</button>` : ''}`; a.hidden = false; const b = $('[data-d]', a); if (b) b.onclick = () => { const e = des(); guarda(); pinta(); aviso(e?.length ? e.join(' ') : pub('Deshecho.')); }; reloj = setTimeout(() => aviso(null), 8000); }
// Ejecuta un cambio del motor: si tiene errores los devuelve y no guarda; si sale bien, guarda y ofrece deshacer
export function haz(r, texto = 'Guardado.') { if (r.errs?.length) return r.errs; guarda(); const id = r.id; aviso(pub(texto), r.deshacer ? () => { const e = typeof r.deshacer === 'function' ? r.deshacer() : []; return Array.isArray(e) ? e : e?.errs; } : id ? () => deshace(S(), dev(), id).errs : null); return []; }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); actos[+b.dataset.a]?.(b); } });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; actos[+f.dataset.f]?.(Object.fromEntries(new FormData(f)), f, e.submitter?.value); });
document.addEventListener('change', e => { const c = e.target.closest('[data-c]'); if (c) actos[+c.dataset.c]?.(c.type === 'checkbox' ? c.checked : c.value, c); });
addEventListener('hashchange', () => { pinta(); scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }); let ancho = equipo(); addEventListener('resize', () => { if (equipo() !== ancho) { ancho = equipo(); pinta(); } });
// Al salir, el sistema toma una foto de la pantalla para el cambio de apps: se tapa
const tapa = () => document.documentElement.classList.toggle('tapa', modo === 'oculto' && document.visibilityState === 'hidden'); document.addEventListener('visibilitychange', () => { tapa(); if (document.visibilityState === 'visible') pinta(); }); addEventListener('pagehide', tapa);
export const campo = (t, n, v = '', x = '') => html`<label>${pub(t)}<input name="${pub(n)}" value="${V.oculta() ? pub('') : v ?? ''}" ${x}></label>`, num = html`inputmode="decimal" autocomplete="off"`, tipo = { fecha: html`type="date"`, hora: html`type="time"`, req: html`required` };
export const opcion = (v, t, sel) => html`<option value="${v}"${sel ? html` selected` : ''}>${t}</option>`, escoge = (t, n, l, v) => html`<label>${pub(t)}<select name="${pub(n)}">${l.map(([k, x]) => opcion(pub(k), x, k === v))}</select></label>`;
// Cuentas en un menú. Con cantidades ocultas, sin nombre: y el valor es su lugar en la lista, no su identificador
export const cuentas = (f = () => true) => S().accounts.filter(a => !a.del && !a.archived && f(a)), menuCuentas = (t, n, v, f, vacio = 'Elige') => html`<label>${pub(t)}<select name="${pub(n)}">${opcion(pub(''), pub(vacio))}${cuentas(f).map((a, i) => opcion(pub(i), V.nombre(a.name, i), a.id === v))}</select></label>`, deMenu = (x, f) => (x === '' || x == null ? null : cuentas(f)[+x]?.id || null);
export { C, esc };
