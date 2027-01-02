// Sesión, guardado, modos y dibujo. Ninguna pantalla escribe en el almacenamiento: todo pasa por guarda().
import * as C from '../../../js/core.js';
import { crea } from '../../../js/norte/sesion.js';
import { redPrueba } from './nube.js';
import { equipoDe } from '../../../js/panel/tablero.js';
import { vista, pub, esc, GENERICO } from '../../../js/panel/vista.js';
import { deshace } from '../../../js/situacion/cambios.js';
import { ejemplo } from './ejemplo.js';
export const $ = (q, d = document) => d.querySelector(q), H = () => C.todayStr(), ahora = () => { const d = new Date(); return C.pad(d.getHours()) + ':' + C.pad(d.getMinutes()); };
export const pesos = n => (n == null ? '—' : (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })), fecha = d => (d ? C.parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: d.slice(0, 4) === H().slice(0, 4) ? undefined : 'numeric' }) : '—');
export { pub, GENERICO };
// Los motores escriben las fechas como 2027-01-31; aquí se leen como "31 ene"
export const claro = t => String(t ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, fecha);
// La sesión vive en js/norte/sesion.js. La nube es ficticia: responde en este navegador y nunca sale a internet
const ses = crea({ donde: localStorage, demo: sessionStorage, ejemplo, red: redPrueba(), avisa: (q, x) => { if (x) aviso(pub(x)); if (q === 'cerrada') { borrador.clear(); aviso(null); pinta(); } else if (q === 'modo') { if (ses.modo === 'oculto') aviso(null); pinta(); } else refresca(); } });
export const sesion = ses, S = ses.S, cualModo = () => ses.modo, puede = ses.permite, exige = ses.exige, dev = ses.dev, pref = ses.pref, equipo = () => equipoDe(innerWidth, pref('equipo')), guarda = ses.guarda, reemplaza = ses.reemplaza, danado = ses.danado, crudo = ses.crudo, aparta = () => { ses.aparta(); borrador.clear(); };
export const V = vista(() => ses.modo === 'oculto'), { html } = V;
addEventListener('storage', e => { ses.llega(e.key, e.newValue); });
addEventListener('online', () => { ses.sincroniza(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ses.sincroniza(); });
export function cambiaModo(m) { const bien = ses.cambiaModo(m); borrador.clear(); aviso(bien ? null : pub('No se pudo recordar este cambio en el dispositivo.')); pinta(); }
export const saleDemo = () => cambiaModo(ses.recordado()); // como estaba antes de entrar

// ---------- Dibujo ----------
// Los botones guardan un número, no identificadores: así la página no lleva el nombre de una inversión en sus atributos
let actos = [], lugares = [], dibuja = () => html``; export const al = f => pub(actos.push(f) - 1), borrador = new Map(), ruta = () => location.hash.slice(1).split('/')[0] || 'inicio', parte = () => location.hash.slice(1).split('/')[1] || null, ve = r => { if (location.hash.slice(1) === r) pinta(); else location.hash = r; };
// Redibujar sin que lo pidas (otra pestaña, volver de la app del banco) no borra lo que llevas escrito
let sucio = false; const refresca = () => { if (!sucio && !document.activeElement?.closest('form')) pinta(); }; document.addEventListener('input', e => { if (e.target.closest('form')) sucio = true; });
export const pon = f => { dibuja = f; };
export function pinta() { const y = scrollY; actos = []; lugares = []; sucio = false; const { menu, cuerpo, franja } = C.enUnDibujo(S(), dibuja); $('#menu').innerHTML = menu; $('#vista').innerHTML = cuerpo; const f = $('#franja'); f.innerHTML = franja; f.className = ses.modo; document.title = 'Norte · prueba'; scrollTo(0, y); }
export const mal = l => (l?.length ? html`<div class="error" role="alert">${V.mensaje([...new Set(l)].join(' '))}</div>` : ''), reserva = que => html`<div class="t"><h3>Oculto</h3><p class="nota">${pub(que)}</p><button class="p" data-a="${al(() => cambiaModo('normal'))}">Mostrar cantidades</button></div>`;
let reloj; export function aviso(t, des = null) { const a = $('#aviso'); clearTimeout(reloj); if (!t) { a.hidden = true; a.textContent = ''; return; } a.innerHTML = html`<span>${t instanceof Object ? t : V.mensaje(t, 'Listo.')}</span>${des ? html`<button data-d="1">Deshacer</button>` : ''}`; a.hidden = false; const b = $('[data-d]', a); if (b) b.onclick = () => corre(async () => { const e = des(); await guarda(); pinta(); aviso(e?.length ? e.join(' ') : pub('Deshecho.')); }); reloj = setTimeout(() => aviso(null), 8000); }
// Ejecuta un cambio del motor: si tiene errores los devuelve y no guarda; si sale bien, guarda y ofrece deshacer
export async function haz(r, texto = 'Guardado.') { if (r.errs?.length) return r.errs; await guarda(); const id = r.id; aviso(pub(texto), r.deshacer ? () => { const e = typeof r.deshacer === 'function' ? r.deshacer() : []; return Array.isArray(e) ? e : e?.errs; } : id ? () => deshace(S(), dev(), id).errs : null); return []; }
// Lo que falle al guardar se dice, y lo escrito en pantalla se queda para intentarlo otra vez
// Una acción a la vez: un segundo toque mientras se guarda no registra dos veces. La acción se elige al tocar, no después de redibujar
// El portapapeles solo se puede leer en el instante del toque: f.ya se llama ahí mismo, sin esperar turno
export const alToque = (ya, f) => Object.assign((b, x) => f(x), { ya: () => { try { const p = Promise.resolve(ya()); p.catch(() => {}); return p; } catch (e) { const p = Promise.reject(e); p.catch(() => {}); return p; } } });
let ocupado = false;
async function corre(f) { if (!f || ocupado) return; ocupado = true; try { await ses.turno(f); } catch (e) { aviso(/guard|bloquead/i.test(e.message) ? pub(e.message) : pub('No se pudo terminar. No se guardó nada nuevo.')); } finally { ocupado = false; } }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); const f = actos[+b.dataset.a], ya = f?.ya?.(); corre(f && (() => f(b, ya))); } });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, h = actos[+f.dataset.f], d = Object.fromEntries(new FormData(f)), q = e.submitter?.value; corre(h && (() => h(d, f, q))); });
document.addEventListener('change', e => { const c = e.target.closest('[data-c]'); if (c) { const f = actos[+c.dataset.c]; corre(f && (() => f(c.type === 'checkbox' ? c.checked : c.value, c))); } });
addEventListener('hashchange', () => { pinta(); scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }); let ancho = equipo(); addEventListener('resize', () => { if (equipo() !== ancho) { ancho = equipo(); pinta(); } });
// Al salir, el sistema toma una foto de la pantalla para el cambio de apps: se tapa
const tapa = () => document.documentElement.classList.toggle('tapa', document.visibilityState === 'hidden'); document.addEventListener('visibilitychange', () => { tapa(); if (document.visibilityState === 'visible') refresca(); }); addEventListener('pagehide', tapa);
export const campo = (t, n, v = '', x = '') => html`<label>${pub(t)}<input name="${pub(n)}" value="${V.oculta() && !(v instanceof pub('').constructor) ? pub('') : v ?? ''}" ${x}></label>`, num = html`inputmode="decimal" autocomplete="off"`, tipo = { fecha: html`type="date"`, hora: html`type="time"`, req: html`required` };
export const opcion = (v, t, sel) => html`<option value="${v}"${sel ? html` selected` : ''}>${t}</option>`, escoge = (t, n, l, v) => html`<label>${pub(t)}<select name="${pub(n)}">${l.map(([k, x]) => opcion(pub(k), x, k === v))}</select></label>`;
// Cuentas en un menú. Con cantidades ocultas, sin nombre: y el valor es su lugar en la lista que se dibujó, aunque otra pestaña agregue cuentas mientras tanto
export const cuentas = (f = () => true) => S().accounts.filter(a => !a.del && !a.archived && f(a)), menuCuentas = (t, n, v, f, vacio = 'Elige') => html`<label>${pub(t)}<select name="${pub(n)}">${opcion(pub(''), pub(vacio))}${cuentas(f).map((a, i) => opcion(pub(lugares.push(a.id) - 1), V.nombre(a.name, i), a.id === v))}</select></label>`, deMenu = x => (x === '' || x == null ? null : lugares[+x] || null);
export { C, esc };
