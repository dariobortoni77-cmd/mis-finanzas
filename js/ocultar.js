// Ocultar cantidades, de verdad: con el modo encendido los montos no están en la página, ni borrosos.
// Un solo lugar: cada cambio de la pantalla (vistas, hojas, avisos, respuestas) se tapa antes de dibujarse, así que una pantalla nueva nace protegida.
// Regla: todo número se tapa salvo fechas, horas y lo marcado con data-pub. data-res reserva un bloque entero (conclusiones que dicen cómo estás aunque no lleven números).
// Los campos conservan su valor para guardar; en pantalla se ven vacíos hasta que escribes. Archivos que exportas tú no se tapan.
export const TAPADO = '••••', RESERVADO = 'Oculto';
const MES = '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)(?![a-záéíóúñ])\\.?';
const FECHA = `\\d{4}-\\d\\d(?:-\\d\\d)?(?![\\d.,-])|(?:0?[1-9]|[12]\\d|3[01]) (?:de )?${MES}(?:,? (?:de(?:l)? )?20\\d\\d(?![\\d.,]*\\d))?|${MES} (?:de(?:l)? )?20\\d\\d(?![\\d.,]*\\d)|(?:[01]?\\d|2[0-3]):[0-5]\\d(?!\\d)|(?:0?[1-9]|[12]\\d|3[01])/(?:0?[1-9]|1[0-2])/(?:20)?\\d\\d(?![\\d/.,]*\\d)`;
const CANT = '(?:[−+-]\\s?)?(?:(?:US|MX)?\\$\\s?)?\\d(?:[\\d.,]*\\d)?(?:\\s?%)?';
const TODO = new RegExp(`(${FECHA})|(${CANT})`, 'gi'), PLAZO = /^\d{1,2}$/;
// Sin "mirar hacia atrás" en la expresión: un Safari antiguo no la entiende y se rompería todo el archivo
export function tapa(t, { plazos = false } = {}) {
  const s = String(t ?? ''); if (!/\d/.test(s)) return s;
  return s.replace(TODO, (todo, fecha, n, i) => {
    const antes = s.slice(0, i), pega = /[\d$%][.,−+-]?\s?$/.test(antes) && !/\s\s$/.test(antes) && /[\d$%][.,−+-]?$/.test(antes) || /\$\s$/.test(antes) || /(^|\s)[−+-]\s?$/.test(antes);
    if (fecha && !pega) return todo; if (plazos && n && PLAZO.test(n) && /^\s(?:años?|meses|mes|días?|semanas?|minutos?|horas?)(?![a-záéíóúñ])/i.test(s.slice(i + todo.length))) return todo;
    return TAPADO;
  }).replace(/(?:••••[.,/:-]?)+••••/g, TAPADO);
}

const ETIQ = ['aria-label', 'aria-valuetext', 'aria-valuenow', 'aria-description', 'title', 'alt', 'placeholder'], FIJO = new Set(['date', 'time', 'month', 'password', 'checkbox', 'radio', 'file', 'button', 'submit', 'color', 'hidden']);
const CAMPO = 'input,textarea';
export function ocultador(doc, { activo }) {
  const W = doc.defaultView, propio = new WeakSet(), nativo = e => Object.getOwnPropertyDescriptor((e.tagName === 'TEXTAREA' ? W.HTMLTextAreaElement : W.HTMLInputElement).prototype, 'value');
  const libre = e => !!e?.closest?.('[data-pub]');
  // El valor guardado sigue ahí para quien lo lee desde el código; lo que se ve, se copia o lee VoiceOver queda vacío
  function campo(e) {
    if (propio.has(e) || FIJO.has(e.type) || libre(e)) return; propio.add(e);
    const n = nativo(e), num = /^(decimal|numeric)$/.test(e.inputMode) || /^(number|range)$/.test(e.type); let v = n.get.call(e), mio = false; // mio: lo que se ve lo escribiste tú, ahora
    const pinta = () => { const tapar = num || /\d/.test(v); n.set.call(e, tapar ? '' : v); if (!tapar) return; e.removeAttribute('value'); if (e.tagName === 'TEXTAREA' && e.textContent) e.textContent = ''; if (!e.readOnly) e.placeholder = 'Oculto. Escribe para cambiarlo'; };
    Object.defineProperty(e, 'value', { configurable: true, enumerable: true, get: () => (mio ? n.get.call(e) : v), set: x => { const s = x == null ? '' : String(x); if (mio && s && n.get.call(e)) return n.set.call(e, s); mio = false; v = s; pinta(); } });
    e.addEventListener('input', () => { mio = true; }, true); if (num || /\d/.test(v)) pinta();
  }
  function elemento(e) {
    if (libre(e)) return;
    for (const a of ETIQ) { const v = e.getAttribute(a); if (v && /\d/.test(v)) { const t = a === 'aria-valuenow' ? null : tapa(v); t == null ? e.removeAttribute(a) : t !== v && e.setAttribute(a, t); } }
    const k = e.getAttribute('class'); if (k) { const l = k.split(/\s+/).filter(x => x && !/^(pos|neg|over)$/.test(x)).join(' '); if (l !== k) e.setAttribute('class', l); } // ni el color ni un espacio suelto dicen si vas bien o mal
    const st = e.getAttribute('style'); if (st && /(?:^|;)\s*(?:width|left)\s*:\s*[\d.]+%/.test(st) && !/width:100%/.test(st)) { e.setAttribute('style', st.replace(/(^|;)(\s*)(width|left)\s*:\s*[\d.]+%/g, '$1$2$3:100%')); e.classList.add('tapada'); }
    if (e.matches(CAMPO)) campo(e);
    if (e.tagName === 'OPTION' && !e.hasAttribute('value')) e.setAttribute('value', e.textContent);
  }
  function rama(raiz) {
    if (raiz.nodeType === 3) return texto(raiz); if (raiz.nodeType !== 1) return;
    const res = raiz.closest('[data-res]'); if (res) return reserva(res); raiz.querySelectorAll('[data-res]').forEach(reserva);
    for (const g of [...(raiz.matches('svg') ? [raiz] : []), ...raiz.querySelectorAll('svg')]) if (g.getAttribute('viewBox') !== '0 0 24 24') { const d = doc.createElement('div'); d.className = 'nota-oculta'; d.textContent = 'Gráfica oculta'; g.replaceWith(d); }
    if (!raiz.isConnected) return; elemento(raiz); raiz.querySelectorAll('*').forEach(elemento);
    const w = doc.createTreeWalker(raiz, 4); while (w.nextNode()) texto(w.currentNode);
  }
  function reserva(e) { if (!e.textContent.trim()) return; const t = e.dataset.res || RESERVADO; if (e.textContent !== t || e.childElementCount) e.textContent = t; }
  function texto(n) {
    const p = n.parentElement; if (!p || !/\d/.test(n.data) || libre(p)) return; const r = p.closest('[data-res]'); if (r) return reserva(r);
    const b = p.closest('button,option'), t = tapa(n.data, { plazos: !!b && !b.childElementCount }); if (t !== n.data) n.data = t;
  }
  const todo = () => { if (activo()) seguro(() => rama(doc.body)); };
  // Ante un fallo inesperado, mejor nada en pantalla que un monto a la vista
  function seguro(f) { try { f(); } catch (e) { for (const q of ['#view', '#sheet', '#toastMsg']) { const x = doc.querySelector(q); if (x) x.textContent = 'No se pudo ocultar esta pantalla, así que no se muestra.'; } } finally { ob.takeRecords(); } }
  const ob = new W.MutationObserver(l => { if (!activo()) return; seguro(() => { for (const m of l) { if (!m.target.isConnected) continue; if (m.type === 'childList') m.addedNodes.forEach(x => x.isConnected && rama(x)); else if (m.type === 'characterData') texto(m.target); else elemento(m.target); } }); });
  ob.observe(doc.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: [...ETIQ, 'style', 'class', 'value'] });
  return { todo };
}

// La preferencia es de este dispositivo: se escribe al instante y en claro (solo dice si ocultas), para que valga aunque la app se cierre antes de cifrar.
const LLAVE = 'mf-oculta';
export const preferencia = (caja, respaldo = () => false) => ({ lee: () => { const v = (() => { try { return caja.getItem(LLAVE); } catch (e) { return '1'; } })(); return v == null ? !!respaldo() : v !== '0'; }, pon: v => { try { caja.setItem(LLAVE, v ? '1' : '0'); return true; } catch (e) { return false; } }, llave: LLAVE });

// Al cambiar de app el sistema toma una foto de la pantalla para el selector: se tapa en cuanto la app pierde el frente.
export function escudo(doc, { tactil }) {
  const W = doc.defaultView, pon = () => doc.body.classList.add('shield'), quita = () => doc.body.classList.remove('shield');
  W.addEventListener('pagehide', pon); W.addEventListener('blur', () => { if (tactil() && doc.activeElement?.tagName !== 'SELECT') pon(); });
  doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? pon() : quita())); doc.addEventListener('freeze', pon);
  W.addEventListener('focus', quita); W.addEventListener('pageshow', quita); W.addEventListener('pointerdown', quita, true);
}
