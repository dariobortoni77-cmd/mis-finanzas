import { danado, crudo, aparta, saleDemo, aviso, html, pub, pon, pinta, ruta, sesion, campo, mal, borrador as M, V, cualModo, cambiaModo, al, $, S } from './nucleo.js';
import { inicio } from './inicio.js';
import { configurar } from './configurar.js';
import { actualizar } from './actualizar.js';
import { registrar, empieza } from './registrar.js';
import { historial, chat, ajustes } from './mas.js';
import { plan } from './plan.js';
const P = { inicio, configurar, actualizar, registrar, plan, historial, chat, ajustes }, MENU = [['inicio', 'Inicio'], ['registrar', 'Registrar'], ['actualizar', 'Actualizar'], ['plan', 'Plan'], ['historial', 'Historial', 1], ['chat', 'Preguntar', 1], ['configurar', 'Configurar', 1], ['ajustes', 'Más', 2], ['ajustes', 'Ajustes', 1]];
// Lo guardado existe pero no se entiende. Nada se escribe encima hasta que lo decidas
const roto = () => html`<h1>No se pudo leer lo guardado</h1><div class="t pide"><p>Parece dañado. No lo cambié ni lo borré, y no se guardará nada mientras siga así.</p><div class="bs"><button class="p" id="copia-rota" data-a="${al(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([crudo() || ''], { type: 'text/plain' })); a.download = 'norte-prueba-ilegible.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); })}">Descargar una copia</button><button id="aparta" data-a="${al(() => { aparta(); location.hash = 'ajustes/respaldo'; pinta(); aviso(pub('Lo dañado quedó apartado en este dispositivo.')); })}">Apartarlo y restaurar un respaldo</button></div><p class="nota">La copia puede tener tus datos sin cifrar.</p></div>`;
// Con contraseña, nada de lo tuyo está en la página hasta que la escribes
const candado = () => html`<h1>Norte</h1>${mal(M.get('candado'))}<form class="t" id="candado" data-f="${al(async f => { try { await sesion.desbloquea(f.clave); M.delete('candado'); } catch (e) { M.set('candado', [e.message]); } pinta(); })}">${campo('Contraseña', 'clave', '', html`type="password" autocomplete="current-password" required`)}<button class="p">Abrir</button></form>`;
pon(() => {
  const r = P[ruta()] ? ruta() : 'inicio', m = cualModo(); return {
    menu: sesion.cerrada() ? '' : html`${MENU.map(([k, t, x]) => html`<a href="#${pub(k)}" class="${pub(x === 1 ? 'ancho' : x === 2 ? 'corto' : '')}"${k === r || x === 2 && ['historial', 'chat', 'configurar'].includes(r) ? pub(' aria-current=page') : ''}>${pub(t)}</a>`)}`, cuerpo: sesion.cerrada() ? candado() : danado() ? roto() : P[r](),
    franja: html`${pub(m === 'demo' ? 'Demostración: datos inventados, aparte de los tuyos.' : m === 'oculto' ? 'Cantidades ocultas.' : 'Prueba provisional con datos ficticios.')} <button class="l" data-a="${al(() => m === 'demo' ? saleDemo() : cambiaModo(m === 'normal' ? 'oculto' : 'normal'))}">${pub(m === 'demo' ? 'Salir' : m === 'oculto' ? 'Mostrar' : 'Ocultar')}</button>`
  };
});
// En la computadora: N registra, O oculta
addEventListener('keydown', e => { if (sesion.cerrada() || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea')) return; if (e.key === 'n' && S().accounts.length) { e.preventDefault(); empieza({}); } else if (e.key === 'o' && cualModo() !== 'demo') { e.preventDefault(); cambiaModo(cualModo() === 'oculto' ? 'normal' : 'oculto'); } });
pinta();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(async r => { await navigator.serviceWorker.ready; const l = [location.href.split(/[#?]/)[0], ...performance.getEntriesByType('resource').map(x => x.name)].filter(u => u.startsWith(location.origin) && !/sw\.js$/.test(u)), c = new MessageChannel(); c.port1.onmessage = () => { document.documentElement.dataset.copia = 'si'; }; r.active.postMessage({ guarda: [...new Set(l)] }, [c.port2]); }).catch(() => {});
// Safari puede borrar lo guardado de un sitio que no usas. En la pantalla de inicio suele conceder que se conserve; si no, el respaldo sigue siendo la protección
if (sesion.protegido()) navigator.storage?.persist?.().catch(() => {});
