// Página de la prueba. Solo habla con su propia dirección. Los avisos se cifran aquí, igual que en Norte.
import { PRUEBAS as TODAS, prepara, hora } from './casos.js'; import { activa, puedeAvisar } from '../../servicio/dispositivo/avisos.js';
const $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const api = async (que, x) => { const r = await fetch('api/' + que, x ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) } : { cache: 'no-store' }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'No se pudo conectar.'), { s: r.status }); return j; };
const PRUEBAS = TODAS.filter(p => p.n < 9); // la de ocho semanas quedó pendiente por decisión de la persona usuaria
let E = null, err = '', ocupado = false; const ruta = location.origin + location.pathname, ios = (navigator.userAgent.match(/Version\/([\d.]+)/) || [])[1] || '';
const inst = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const ESTADO = { pendiente: 'Programado', enviando: 'Enviando', enviado: 'Entregado a Apple', cancelado: 'Cancelado', vencido: 'Vencido', rechazado: 'Rechazado' };
function tarjeta(p) {
  const l = E.envios.filter(e => e.prueba === String(p.n)), r = E.respuestas[p.n]?.r, espera = l.some(e => e.estado === 'pendiente'), hechos = l.some(e => ['enviado', 'rechazado'].includes(e.estado));
  return `<section data-p="${p.n}"><h2>${p.n}. ${esc(p.t)}</h2><ol>${p.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol><button class="b" data-envia="${p.n}" ${ocupado ? 'disabled' : ''}>${esc(l.length ? 'Repetir' : p.b)}</button>${espera ? `<button class="t" data-cancela="${p.n}">Cancelar</button>` : ''}
    ${l.length ? `<p class="n">${l.slice(-4).map(e => `${hora(e.hecho || e.cuando)} · ${ESTADO[e.estado] || e.estado}${e.res && e.res !== 'ok' ? ' (' + esc(e.res) + ')' : ''}`).join('<br>')}</p>` : ''}${hechos ? `<div class="r" role="group" aria-label="Resultado">${Object.entries(p.r).map(([k, v]) => `<button data-res="${p.n}:${k}" aria-pressed="${r === k}">${esc(v)}</button>`).join('')}</div>` : ''}</section>`;
}
function pinta() {
  const v = $('main'), e = err ? `<p class="e" role="alert">${esc(err)}</p>` : ''; if (!inst()) { v.innerHTML = '<h1>Prueba de avisos</h1><p>Es independiente de Norte. No usa tus datos.</p><ol><li>Toca Compartir.</li><li>Elige «Agregar a inicio».</li><li>Abre «Prueba avisos» desde tu pantalla de inicio.</li></ol>'; return; }
  if (!E) { v.innerHTML = `<h1>Prueba de avisos</h1>${e || '<p>Cargando…</p>'}`; return; } if (E.acabada) { v.innerHTML = '<h1>Prueba terminada</h1><p>Los datos de la prueba se borraron.</p><p>Último paso: mantén presionado el icono «Prueba avisos» y elige «Eliminar app».</p>'; return; }
  const p = puedeAvisar(); if (!E.alta || Notification.permission !== 'granted') { v.innerHTML = `<h1>Prueba de avisos</h1><p>Textos ficticios. Se borra sola en tres días.</p>${e}<button class="b" data-activa ${ocupado ? 'disabled' : ''}>Activar avisos</button>${p.ok ? '' : `<p class="n">${esc(p.why)}</p>`}`; return; }
  const hechas = PRUEBAS.filter(x => E.respuestas[x.n]).length; v.innerHTML = `<h1>Prueba de avisos</h1><p>${hechas} de 8 respondidas.${E.baja ? ' iOS retiró el permiso: vuelve a activar los avisos.' : ''}</p>${e}${E.baja ? '<button class="b" data-activa>Activar avisos</button>' : ''}${PRUEBAS.map(tarjeta).join('')}<section><h2>Al terminar</h2><button class="b" data-copia>Copiar resultado</button><button class="t" data-fin>Borrar la prueba</button></section>`;
}
const resumen = () => [`Prueba de avisos · iOS ${ios || 'sin dato'}`, ...PRUEBAS.filter(p => E.respuestas[p.n]).map(p => `${p.n}. ${p.t}: ${p.r[E.respuestas[p.n].r]}`)].join('\n');
async function haz(f) { if (ocupado) return; ocupado = true; err = ''; pinta(); try { await f(); E = E?.acabada ? E : await api('estado'); } catch (e) { if (e.s === 410) E = { acabada: true }; else err = e.message || 'No se pudo completar.'; } ocupado = false; pinta(); }
async function suscripcion() { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (!s) throw new Error('iOS retiró el permiso. Vuelve a activar los avisos.'); return s.toJSON(); }
async function programa(p) { const t = Date.now(), s = await suscripcion(), m = async l => api('programa', { prueba: String(p.n), envios: await prepara(s, p.n, l, ruta, t) }); await m(p.envios(t)); if (p.luego) { await new Promise(r => setTimeout(r, 1500)); await m(p.luego(t)); } }
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.activa !== undefined) haz(async () => { const k = E.llave, r = await activa({ llave: k, manda: sus => api('alta', { sus }) }); if (!r.ok) throw new Error(r.why.replace('Norte', 'la prueba')); });
  else if (d.envia) haz(() => programa(PRUEBAS.find(p => p.n === +d.envia))); else if (d.cancela) haz(() => api('programa', { prueba: d.cancela, envios: [] })); else if (d.res) haz(() => { const [prueba, r] = d.res.split(':'); return api('respuesta', { prueba, r, ios: ios.slice(0, 8) }); });
  else if (d.copia !== undefined) navigator.clipboard.writeText(resumen()).then(() => { b.textContent = 'Copiado'; }, () => { err = 'No se pudo copiar.'; pinta(); });
  else if (d.fin !== undefined) { if (b.dataset.seguro) haz(async () => { await api('fin', {}); const reg = await navigator.serviceWorker.ready; await (await reg.pushManager.getSubscription())?.unsubscribe(); await reg.unregister(); E = { acabada: true }; }); else { b.dataset.seguro = 1; b.textContent = '¿Ya copiaste el resultado? Toca otra vez para borrar'; } }
});
addEventListener('visibilitychange', () => { if (!document.hidden && inst() && !E?.acabada) haz(async () => {}); });
pinta(); if (inst()) { navigator.serviceWorker?.register('sw.js'); haz(async () => {}); }
