import { danado, crudo, aparta, saleDemo, aviso, html, pub, pon, pinta, ruta, V, cualModo, cambiaModo, al, $, S } from './nucleo.js';
import { inicio } from './inicio.js';
import { configurar } from './configurar.js';
import { actualizar } from './actualizar.js';
import { registrar, empieza } from './registrar.js';
import { historial, chat, ajustes } from './mas.js';
const P = { inicio, configurar, actualizar, registrar, historial, chat, ajustes }, MENU = [['inicio', 'Inicio'], ['registrar', 'Registrar'], ['actualizar', 'Actualizar'], ['historial', 'Historial', 1], ['chat', 'Preguntar', 1], ['configurar', 'Configurar', 1], ['ajustes', 'Más', 2], ['ajustes', 'Ajustes', 1]];
// Lo guardado existe pero no se entiende. Nada se escribe encima hasta que lo decidas
const roto = () => html`<h1>No se pudo leer lo guardado</h1><div class="t pide"><p>Parece dañado. No lo cambié ni lo borré, y no se guardará nada mientras siga así.</p><div class="bs"><button class="p" id="copia-rota" data-a="${al(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([crudo() || ''], { type: 'text/plain' })); a.download = 'norte-prueba-ilegible.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); })}">Descargar una copia</button><button id="aparta" data-a="${al(() => { aparta(); location.hash = 'ajustes/respaldo'; pinta(); aviso(pub('Lo dañado quedó apartado en este dispositivo.')); })}">Apartarlo y restaurar un respaldo</button></div><p class="nota">La copia puede tener tus datos sin cifrar.</p></div>`;
pon(() => {
  const r = P[ruta()] ? ruta() : 'inicio', m = cualModo(); return {
    menu: html`${MENU.map(([k, t, x]) => html`<a href="#${pub(k)}" class="${pub(x === 1 ? 'ancho' : x === 2 ? 'corto' : '')}"${k === r || x === 2 && ['historial', 'chat', 'configurar'].includes(r) ? pub(' aria-current=page') : ''}>${pub(t)}</a>`)}`, cuerpo: danado() ? roto() : P[r](),
    franja: html`${pub(m === 'demo' ? 'Demostración: datos inventados, aparte de los tuyos.' : m === 'oculto' ? 'Cantidades ocultas.' : 'Prueba provisional con datos ficticios.')} <button class="l" data-a="${al(() => m === 'demo' ? saleDemo() : cambiaModo(m === 'normal' ? 'oculto' : 'normal'))}">${pub(m === 'demo' ? 'Salir' : m === 'oculto' ? 'Mostrar' : 'Ocultar')}</button>`
  };
});
// En la computadora: N registra, O oculta
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea')) return; if (e.key === 'n' && S().accounts.length) { e.preventDefault(); empieza({}); } else if (e.key === 'o' && cualModo() !== 'demo') { e.preventDefault(); cambiaModo(cualModo() === 'oculto' ? 'normal' : 'oculto'); } });
pinta();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(async r => { await navigator.serviceWorker.ready; const l = [location.href.split(/[#?]/)[0], ...performance.getEntriesByType('resource').map(x => x.name)].filter(u => u.startsWith(location.origin) && !/sw\.js$/.test(u)), c = new MessageChannel(); c.port1.onmessage = () => { document.documentElement.dataset.copia = 'si'; }; r.active.postMessage({ guarda: [...new Set(l)] }, [c.port2]); }).catch(() => {});
