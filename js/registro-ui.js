// Pantallas del registro: tres pasos (monto, categoría, con qué pagaste), detalles opcionales, categorías y movimientos por confirmar.
import * as C from './core.js';
import * as K from './categorias.js';
import * as G from './registro.js';
import * as P from './pendientes.js';
import * as F from './comprobantes.js';
import * as Cap from './captura.js';
import * as Ent from './captura-entrega.js';
const TIEMPOS = 'mf-reg-ms', FREQ = { monthly: 'Cada mes', biweekly: 'Cada quincena', weekly: 'Cada semana' };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, ICONO_CTA = { credito: 'tarjeta', debito: 'banco', efectivo: 'billete' };
export function registroUI(ctx) {
  const { $, $$, esc, M, num, openSheet, closeSheet, rerender, toast, fecha, sub } = ctx, S = () => ctx.S(), hoy = () => C.todayStr(), cta = id => S().accounts.find(a => a.id === id)?.name || 'Cuenta eliminada';
  const plata = (n, cur = 'MXN') => (cur === 'MXN' ? '' : cur + ' ') + '$' + Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
  const mide = ms => { try { const l = JSON.parse(localStorage.getItem(TIEMPOS) || '[]'); l.push(Math.round(ms)); localStorage.setItem(TIEMPOS, JSON.stringify(l.slice(-20))); } catch (e) { /* sin espacio */ } };
  const mitad = () => { try { const l = JSON.parse(localStorage.getItem(TIEMPOS) || '[]').sort((a, b) => a - b); return l.length >= 5 ? { s: l[l.length >> 1] / 1000, n: l.length } : null; } catch (e) { return null; } };

  // ---------- Registro en tres pasos ----------
  // o: { pre, titulo, paso, guarda, directo }. guarda: cómo se registra si viene de un pendiente; directo: si ya se sabe la cuenta, basta la categoría. El tiempo solo se mide en un registro normal, de principio a fin
  function rapido(o = {}) {
    const p = o.pre || {}, b = o.b || { kind: p.kind || 'gasto', v: p.orig ? String(p.orig.amt) : p.amt > 0 ? String(p.amt) : '', cur: p.orig?.cur || 'MXN', rate: null, cat: p.cat, acc: p.acc, to: p.to, date: p.date || hoy(), hora: p.date && p.date !== hoy() ? p.hora || null : p.hora || G.horaDe(), via: p.via, desc: p.desc || '', extra: p.extra || {} };
    let paso = o.paso || (p.amt > 0 ? (p.cat && !p.acc ? 3 : 2) : 1), dup = false; const t0 = performance.now(), medir = !o.pre && !o.b; $('#toast').hidden = true; // el aviso anterior no debe tapar el teclado
    openSheet(o.titulo || 'Registrar', '<div id="rg" tabindex="-1"></div>', sh => {
      const rg = $('#rg', sh), monto = () => plata(num(b.v) || 0, b.cur), ir = n => { paso = n; dup = false; pinta(); };
      const cab = (t, atras) => `<button class="rg-cab" data-ir="${paso - 1}"><b>‹ ${esc(monto())}</b>${atras ? `<span>${esc(atras)}</span>` : ''}</button><h3 class="rg-t">${t}</h3>`;
      const guarda = () => {
        const { tx, errs } = G.arma(S(), { ...b, amt: num(b.v), sub: b.kind === 'transfer' ? sub(b.acc, b.to) : null }), e = $('#rge', rg); if (errs.length) { e.textContent = errs[0]; e.scrollIntoView?.({ block: 'nearest' }); return; }
        if (!dup && !o.guarda && C.isDuplicate(S(), tx)) { dup = true; e.textContent = 'Ya hay un movimiento igual ese día. Toca otra vez la cuenta si no es repetido.'; e.scrollIntoView?.({ block: 'nearest' }); return; }
        const r = o.guarda?.(tx); if (r?.errs?.length) { e.textContent = r.errs[0]; return; } const t = r ? r.tx : C.addTx(S(), tx);
        if (medir) mide(performance.now() - t0); closeSheet(); rerender(); confirma(t, r?.deshacer);
      };
      const pinta = () => {
        const g = b.kind, tr = g === 'transfer'; b.cur ||= 'MXN';
        if (paso === 1) {
          const cur = b.cur !== 'MXN', tc = cur && b.rate == null ? G.cambio(S(), b.cur) : null; if (tc) { b.rate = tc.rate; b.de = tc.date; }
          rg.innerHTML = `<div class="seg">${[['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['transfer', 'Entre mis cuentas']].map(([k, l]) => `<button data-k="${k}" aria-pressed="${g === k}">${l}</button>`).join('')}</div>
            <div class="rg-monto${b.v ? '' : ' vacio'}" id="rgm" role="status" aria-label="Monto">${esc(b.v ? plataViva(b) : plata(0, b.cur))}</div>
            <div class="rg-ops"><select id="rgc" aria-label="Moneda">${Object.entries(G.MONEDAS).map(([k, l]) => `<option value="${k}" ${b.cur === k ? 'selected' : ''}>${k === b.cur ? k : `${k} · ${l}`}</option>`).join('')}</select><label class="rg-fecha"><span id="rgfl">${b.date === hoy() ? `Hoy${b.hora ? ', ' + b.hora : ''}` : esc(fecha(b.date))}</span><input id="rgf" type="date" value="${esc(b.date)}" max="${C.addDays(hoy(), 366)}" aria-label="Fecha"></label></div>
            ${cur ? `<label class="field rg-tc"><span>Pesos por cada ${esc(b.cur)}${b.de && b.rate ? ` (el que usaste el ${esc(fecha(b.de))})` : ''}</span><input id="rgr" inputmode="decimal" value="${b.rate ?? ''}" placeholder="El que te cobró tu banco"></label><p class="small" id="rgp"></p>` : ''}
            <p class="err" id="rge"></p>
            <div class="rg-pad" data-pub>${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'borra'].map(k => `<button data-n="${k}" aria-label="${k === 'borra' ? 'Borrar' : k === '.' ? 'Punto decimal' : k}">${k === 'borra' ? '⌫' : k}</button>`).join('')}</div>
            <button class="btn" id="rgs">Siguiente</button><button class="link rg-mas" id="rgo">Escribirlo con una frase, u otro tipo de movimiento</button>`;
          $$('[data-k]', rg).forEach(x => x.onclick = () => { b.kind = x.dataset.k; b.cat = b.acc = b.to = b.via = undefined; pinta(); });
          const pesos = () => { const e = $('#rgp', rg); if (e) e.textContent = b.rate > 0 && num(b.v) > 0 ? `Se registrarán ${plata(C.r2(num(b.v) * b.rate))} pesos. Si tu banco cobra otra cantidad, corrígela después.` : 'No supongo el tipo de cambio: escríbelo.'; };
          $$('[data-n]', rg).forEach(x => x.onclick = () => escribe(x.dataset.n)); $('#rgs', rg).onclick = sigue; pesos();
          $('#rgc', rg).onchange = e => { b.cur = e.target.value; b.rate = null; b.de = null; pinta(); }; const r = $('#rgr', rg); if (r) r.oninput = () => { b.rate = num(r.value); b.de = null; $('#rge', rg).textContent = ''; pesos(); };
          $('#rgf', rg).onchange = e => { b.date = e.target.value || hoy(); b.hora = b.date === hoy() ? G.horaDe() : null; $('#rgfl', rg).textContent = b.date === hoy() ? `Hoy, ${b.hora}` : fecha(b.date); };
          $('#rgo', rg).onclick = () => ctx.completo({ kind: b.kind, date: b.date, ...(num(b.v) > 0 && b.cur === 'MXN' ? { amt: num(b.v) } : {}) }, o.guarda ? { guarda: o.guarda } : {}); b.pesos = pesos;
        } else if (paso === 2 && !tr) {
          const l = g === 'ingreso' ? C.INCOME_CATS.map(k => ({ key: k, label: k, icon: K.icono(S(), k) })) : K.visibles(S());
          rg.innerHTML = cab(g === 'ingreso' ? '¿De dónde viene?' : '¿En qué?') + `<div class="rg-cats">${l.map(c => `<button data-c="${esc(c.key)}"${b.cat === c.key ? ' aria-pressed="true"' : ''}>${svg(c.icon)}<span>${esc(c.label)}</span></button>`).join('')}</div><p class="err" id="rge"></p>${g === 'gasto' ? '<button class="link rg-mas" id="rgz">Organizar categorías</button>' : ''}`;
          $$('[data-c]', rg).forEach(x => x.onclick = () => { b.cat = x.dataset.c; if (o.directo && b.acc) return guarda(); ir(3); }); const z = $('#rgz', rg); if (z) z.onclick = () => organiza(() => rapido({ ...o, b, paso: 2 }));
        } else {
          const uso = tr ? (paso === 2 ? 'desde' : 'hacia') : g === 'ingreso' ? 'ingreso' : b.via ? 'transferencia' : 'gasto', l = G.metodos(S(), uso, { menos: uso === 'hacia' ? b.acc : null }), u = tr ? null : p.acc ? { acc: p.acc, txt: 'Como llegó' } : (x => x && { ...x, txt: `Lo usual en ${K.nombre(S(), b.cat)}` })(G.usual(S(), b.cat, hoy(), g)), esp = g === 'gasto' ? K.especificas(S(), b.cat) : [], madre = esp.length ? K.todas(S()).find(c => c.key === b.cat)?.madre || b.cat : null;
          rg.innerHTML = cab(tr ? (paso === 2 ? '¿De cuál cuenta sale?' : '¿A cuál cuenta tuya llega?') : g === 'ingreso' ? '¿A dónde llegó?' : b.via ? '¿Desde cuál cuenta transferiste?' : '¿Con qué pagaste?', tr ? (paso === 3 ? cta(b.acc) : '') : K.nombre(S(), b.cat))
            + (esp.length ? `<div class="chips rg-esp" role="group" aria-label="Más específico, opcional">${esp.map(c => `<button class="chip" data-e="${esc(c.key)}" aria-pressed="${b.cat === c.key}">${esc(c.label)}</button>`).join('')}</div>` : '')
            + (l.length ? l.map(x => `<h4 class="h4">${x.grupo}</h4><div class="rg-ctas">${x.l.map(a => `<button data-a="${esc(a.id)}">${svg(K.ICONOS[ICONO_CTA[a.type] || 'banco'])}<span><b>${esc(a.name)}</b><small>${esc(a.sub)}${u?.acc === a.id ? ` · <i>${esc(u.txt)}</i>` : ''}</small></span></button>`).join('')}</div>`).join('') : '<p class="note">No tienes una cuenta registrada para esto. Agrégala en Movimientos → Cuentas.</p>')
            + '<p class="err" id="rge"></p>' + (g === 'gasto' ? `<button class="link rg-mas" id="rgv">${b.via ? 'Pagué con tarjeta o efectivo' : 'Le transferí a otra persona o negocio'}</button>` : tr ? '<button class="link rg-mas" id="rgx">Es un pago a otra persona: registrarlo como gasto</button>' : '');
          $$('[data-e]', rg).forEach(x => x.onclick = () => { b.cat = b.cat === x.dataset.e ? madre : x.dataset.e; pinta(); });
          $$('[data-a]', rg).forEach(x => x.onclick = () => { if (tr && paso === 2) { b.acc = x.dataset.a; return ir(3); } const k = tr ? 'to' : 'acc'; if (b[k] !== x.dataset.a) dup = false; b[k] = x.dataset.a; guarda(); });
          const v = $('#rgv', rg); if (v) v.onclick = () => { b.via = b.via ? undefined : 'transferencia'; pinta(); }; const gx = $('#rgx', rg); if (gx) gx.onclick = () => { b.kind = 'gasto'; b.via = 'transferencia'; b.acc = b.to = undefined; ir(2); };
        }
        $$('[data-ir]', rg).forEach(x => x.onclick = () => ir(+x.dataset.ir)); sh.scrollTop = 0;
      };
      const plataViva = q => { const [e, d] = q.v.split('.'); return plata(+e || 0, q.cur) + (d != null ? '.' + d : ''); };
      const escribe = k => { b.v = G.tecla(b.v, k); const m = $('#rgm', rg); m.dataset.pub = ''; m.textContent = b.v ? plataViva(b) : plata(0, b.cur); m.classList.toggle('vacio', !b.v); $('#rge', rg).textContent = ''; b.pesos?.(); };
      const sigue = () => { const e = $('#rge', rg); if (!(num(b.v) > 0)) return e.textContent = 'Escribe el monto.'; if (b.cur !== 'MXN' && !(b.rate > 0)) return e.textContent = 'Escribe a cuántos pesos te cobraron cada unidad.'; ir(2); };
      const teclado = e => { if (!rg.isConnected) return removeEventListener('keydown', teclado); if (paso !== 1 || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; const k = e.key === 'Backspace' ? 'borra' : e.key === ',' ? '.' : e.key; if (/^(\d|\.|borra)$/.test(k)) { e.preventDefault(); escribe(k); } else if (e.key === 'Enter' && !document.activeElement?.matches('#sheet button:not([data-n])')) { e.preventDefault(); sigue(); } };
      addEventListener('keydown', teclado); pinta(); rg.focus({ preventScroll: true });
    }, { left: 'Cancelar' });
  }
  const que = t => (t.kind === 'transfer' ? `${plata(t.amt)} · ${cta(t.acc)} → ${cta(t.to)}` : `${plata(t.amt)} · ${K.nombre(S(), t.cat)} · ${cta(t.acc)}`);
  function confirma(t, deshacer) { toast(que(t), () => { deshacer ? deshacer() : C.deleteTx(S(), t.id); rerender(); }, () => ctx.edita(t.id)); }

  // ---------- Detalles opcionales, dentro del formulario de edición ----------
  // f(): borrador; lee(): pasa los campos a la copia; id: solo si ya está guardado
  function detalles(el, { f, lee, dibuja, id }) {
    let abierto = false; const toma = () => { const m = $('#dm', el); if (m) { f().merch = m.value.trim() || undefined; f().tags = [...new Set($('#dtg', el).value.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 12); if (!f().tags.length) delete f().tags; const h = $('#dh', el); if (h) f().hora = h.value || undefined; } };
    const pinta = () => {
      const x = f(); if (!['gasto', 'ingreso'].includes(x.kind)) { el.innerHTML = ''; return; } const g = x.kind === 'gasto', t = id && S().tx.find(y => y.id === id), partes = t ? G.grupo(S(), t) : [], seg = (k, ops) => `<div class="seg" data-g="${k}">${ops.map(([v, l]) => `<button data-v="${v}" aria-pressed="${x[k] === v}">${l}</button>`).join('')}</div>`;
      const dice = q => q.campo === 'cat' ? K.nombre(S(), q.v) : q.campo === 'tipo' ? G.TIPOS[q.v] : q.campo === 'ess' ? (q.v === 'n' ? 'Indispensable' : 'Opcional') : q.v.join(', ');
      el.innerHTML = `<details class="more" ${abierto ? 'open' : ''}><summary>Más detalles</summary>
        <div class="row2"><label class="field"><span>${g ? 'Comercio' : 'Quién te pagó'}</span><input id="dm" list="dml" value="${esc(x.merch || '')}" placeholder="Opcional" autocomplete="off"></label><label class="field"><span>Hora</span><input id="dh" type="time" value="${esc(x.hora || '')}"></label></div><datalist id="dml">${G.comercios(S()).slice(0, 60).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <div id="dsg"></div>
        ${g ? `<p class="lbl">Tipo de gasto</p>${seg('tipo', Object.entries(G.TIPOS))}<p class="lbl">¿Era necesario?</p>${seg('ess', [['n', 'Indispensable'], ['d', 'Opcional']])}<p class="small" style="margin-top:-10px">${x.ess ? 'Marcado solo para este gasto.' : `Sin marcar, cuenta como ${S().catClass[x.cat] === 'n' ? 'indispensable' : 'opcional'}, igual que su categoría.`} El tipo solo describe el gasto; no cambia tus cálculos.</p>` : ''}
        <label class="field"><span>Etiquetas, separadas por comas</span><input id="dtg" value="${esc((x.tags || []).join(', '))}" placeholder="Opcional" autocomplete="off"></label>${G.etiquetas(S()).length ? `<div class="chips rg-esp">${G.etiquetas(S()).slice(0, 8).map(k => `<button class="chip" data-t="${esc(k)}" aria-pressed="${(x.tags || []).includes(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
        ${t ? `<p class="lbl">Comprobantes</p><div class="rg-fotos">${(t.fotos || []).map(k => `<button data-f="${esc(k)}" aria-label="Ver comprobante">…</button>`).join('')}<label class="rg-foto">+<input type="file" id="df" accept="image/*" hidden aria-label="Agregar foto"></label></div><p class="small">Las fotos quedan cifradas solo en este dispositivo. No se sincronizan. Se respaldan aparte, en Plan.</p>
          ${partes.length > 1 ? `<p class="lbl">Parte de una compra de ${plata(partes.reduce((a, y) => C.r2(a + y.amt), 0))}</p>${partes.map(y => `<div class="kv"><span>${esc(K.nombre(S(), y.cat))}</span>${M(y.amt)}</div>`).join('')}<button class="btn sec2" id="dj">Volver a juntarla</button>` : g && !t.recur ? '<button class="btn sec2" id="dd">Dividir entre categorías</button>' : ''}
          ${!t.recur && !t.grp && !(t.msi > 1) ? `<div class="row2" style="margin-top:14px"><label class="field"><span>Se repite</span><select id="dr"><option value="">No</option>${Object.entries(FREQ).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div>` : t.recur ? '<p class="small">Está ligado a un fijo de tu presupuesto.</p>' : ''}<p class="err" id="de"></p>` : '<p class="small">Fotos, dividir y repetir: al guardar, toca Editar.</p>'}</details>`;
      $('details', el).ontoggle = e => { abierto = e.target.open; }; // Solo cambian las sugerencias: volver a dibujar todo aquí se comería el toque que sacó el cursor del campo
      const sugiere = () => { const z = $('#dsg', el), sug = G.sugiere(S(), { ...f(), id }); if (!z) return; z.innerHTML = sug.length ? `<p class="lbl">Según lo que ya registraste</p><div class="chips rg-esp">${sug.map((q, i) => `<button class="chip" data-s="${i}">${esc(dice(q))} · ${q.n} de ${q.de}</button>`).join('')}</div>` : ''; $$('[data-s]', z).forEach(q => q.onclick = () => { lee(); toma(); const y = sug[+q.dataset.s]; f()[y.campo] = y.v; dibuja(); }); }; sugiere();
      $$('[data-g] button', el).forEach(q => q.onclick = () => { lee(); toma(); const k = q.parentNode.dataset.g; f()[k] = f()[k] === q.dataset.v ? undefined : q.dataset.v; pinta(); });
      $$('[data-t]', el).forEach(q => q.onclick = () => { toma(); const l = f().tags || [], k = q.dataset.t; f().tags = l.includes(k) ? l.filter(z => z !== k) : [...l, k]; if (!f().tags.length) f().tags = undefined; pinta(); });
      $('#dm', el).onchange = () => { if (!$('#dm', el)) return; toma(); sugiere(); };
      $$('[data-f]', el).forEach(async q => { const b = await F.lee(ctx.dek(), q.dataset.f).catch(() => null); if (!q.isConnected) return; if (b) { const u = URL.createObjectURL(b), im = new Image(); im.onload = () => URL.revokeObjectURL(u); im.src = u; im.alt = ''; q.replaceChildren(im); } else q.textContent = 'En otro dispositivo'; q.onclick = () => foto(id, q.dataset.f, b); });
      const df = $('#df', el); if (df) df.onchange = async () => { const a = df.files[0]; if (!a) return; const k = 'f' + C.uid(); try { await F.guarda(ctx.dek(), a, k); C.updateTx(S(), id, { fotos: [...(S().tx.find(y => y.id === id).fotos || []), k] }); lee(); toma(); f().fotos = S().tx.find(y => y.id === id).fotos; ctx.save(); pinta(); } catch (e) { $('#de', el).textContent = 'No pude guardar esa imagen. Prueba con una foto o una captura de pantalla.'; } };
      const dd = $('#dd', el); if (dd) dd.onclick = () => divide(id); const dj = $('#dj', el); if (dj) dj.onclick = () => { const q = G.une(S(), id); closeSheet(); rerender(); if (q) toast('Compra junta otra vez'); };
      const dr = $('#dr', el); if (dr) dr.onchange = () => { if (!dr.value) return; const r = G.repite(S(), id, dr.value); if (r.err) { $('#de', el).textContent = r.err; dr.value = ''; return; } closeSheet(); rerender(); toast(`Se repetirá: ${FREQ[S().recurring.find(y => y.id === r.id).freq].toLowerCase()}`, () => { r.deshace(); rerender(); }); };
    };
    return { pinta, toma, abre: () => { abierto = true; } };
  }
  function foto(id, k, b) { openSheet('Comprobante', `${b ? '<div id="fv"></div>' : '<p class="note">Esta foto no está en este dispositivo. Puedes traerla con un respaldo de fotos, en Plan.</p>'}<div class="btns"><button class="btn danger" id="fx">Quitar del movimiento</button></div>`, sh => {
    if (b) { const u = URL.createObjectURL(b), im = new Image(); im.onload = () => URL.revokeObjectURL(u); im.src = u; im.alt = 'Comprobante'; im.className = 'rg-grande'; $('#fv', sh).append(im); }
    $('#fx', sh).onclick = () => { const t = S().tx.find(y => y.id === id), l = t.fotos || []; C.updateTx(S(), id, { fotos: l.filter(x => x !== k) }); closeSheet(); rerender(); let vuelve = false; toast('Foto quitada', () => { vuelve = true; C.updateTx(S(), id, { fotos: l }); rerender(); }); setTimeout(() => { if (!vuelve) F.borra(k).catch(() => {}); }, 8000); };
  }, { left: 'Volver', onClose: () => {} }); }
  const divide = id => { const t = S().tx.find(y => y.id === id); partir(t.amt, t.cat, l => { const r = G.divide(S(), id, l); return { ...r, deshacer: r.deshace }; }); };
  function partir(total, cat, guarda) {
    const t = { amt: total, cat }, l = K.todas(S()), filas = [{ cat: t.cat || '', amt: '' }, { cat: '', amt: '' }];
    openSheet('Dividir', `<p class="lbl">Total: ${M(t.amt)}</p><div id="dv"></div><p class="small" id="dq"></p><p class="err" id="dx"></p><button class="btn sec2" id="dn">Agregar parte</button><div class="btns"><button class="btn" id="dg">Guardar división</button></div>`, sh => {
      const lee = () => $$('.dvf', sh).forEach((r, i) => { filas[i] = { cat: $('select', r).value, amt: $('input', r).value }; }), falta = () => { const q = C.r2(t.amt - filas.reduce((a, x) => a + (num(x.amt) || 0), 0)); $('#dq', sh).textContent = q === 0 ? 'Cuadra con el total.' : q > 0 ? `Faltan ${plata(q)}.` : `Te pasaste ${plata(-q)}.`; };
      const pinta = () => { $('#dv', sh).innerHTML = filas.map((x, i) => `<div class="row2 dvf"><label class="field"><span>Categoría</span><select><option value="">Elige</option>${l.map(c => `<option value="${esc(c.key)}" ${c.key === x.cat ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label><label class="field"><span>Monto</span><input inputmode="decimal" value="${esc(x.amt)}"></label></div>`).join(''); $$('.dvf input,.dvf select', sh).forEach(q => q.oninput = () => { lee(); falta(); }); falta(); };
      pinta(); $('#dn', sh).onclick = () => { lee(); filas.push({ cat: '', amt: '' }); pinta(); };
      $('#dg', sh).onclick = () => { lee(); const r = guarda(filas.map(x => ({ cat: x.cat, amt: num(x.amt) || 0 }))); if (r.errs?.length) return $('#dx', sh).textContent = r.errs[0]; closeSheet(); rerender(); toast(`Dividido en ${r.ids.length} categorías`, () => { r.deshacer(); rerender(); }); };
    });
  }

  // ---------- Categorías ----------
  function organiza(vuelve) {
    openSheet('Categorías', '<div id="oz"></div>', sh => { const oz = $('#oz', sh), pinta = () => {
      const l = K.todas(S()), v = l.filter(c => !c.off), h = l.filter(c => c.off), m = mitad(), fila = (c, i, n) => `<div class="item rg-fila"><span class="ic">${svg(c.icon)}</span><button class="tx" data-ed="${esc(c.key)}"><b>${esc(c.label)}</b>${c.madre ? `<span>Más específica que ${esc(K.nombre(S(), c.madre))}</span>` : ''}</button>${c.off ? `<button class="link" data-si="${esc(c.key)}">Mostrar</button>` : `<button class="icon-btn" data-fj="${esc(c.key)}" aria-pressed="${!!c.fav}" aria-label="${c.fav ? 'Quitar de' : 'Fijar en'} favoritas: ${esc(c.label)}">${c.fav ? '★' : '☆'}</button><button class="icon-btn" data-up="${esc(c.key)}" aria-label="Subir ${esc(c.label)}" ${i ? '' : 'disabled'}>↑</button><button class="icon-btn" data-dn="${esc(c.key)}" aria-label="Bajar ${esc(c.label)}" ${i < n - 1 ? '' : 'disabled'}>↓</button>`}</div>`;
      oz.innerHTML = `<p class="small">Primero tus favoritas. ${K.automatico(S()) ? 'Las demás van de la más usada a la menos usada en los últimos tres meses completos: su lugar cambia, como mucho, una vez al mes.' : 'Las demás siguen el orden que tú elegiste.'}</p>${K.automatico(S()) ? '' : '<button class="link" id="oa">Volver al orden por uso</button>'}
        <div class="list">${v.map((c, i) => fila(c, i, v.length)).join('')}</div><div class="row2" style="margin-top:14px"><input id="on" placeholder="Nueva categoría" maxlength="30" aria-label="Nueva categoría"><button class="btn sec2" id="oc">Agregar</button></div><p class="err" id="oe"></p>
        ${h.length ? `<details class="more"><summary>Ocultas (${h.length})</summary><div class="list">${h.map(c => fila(c)).join('')}</div></details>` : ''}${m ? `<p class="small">Tus últimos ${m.n} registros: ${m.s.toFixed(1)} segundos en el caso típico. Se mide solo en este dispositivo.</p>` : ''}`;
      const hace = (q, f) => $$(`[data-${q}]`, oz).forEach(b => b.onclick = () => { f(b.dataset[q]); ctx.save(); pinta(); }); hace('fj', k => K.fija(S(), k, !l.find(c => c.key === k).fav)); hace('up', k => K.mueve(S(), k, -1)); hace('dn', k => K.mueve(S(), k, 1)); hace('si', k => K.oculta(S(), k, false));
      $$('[data-ed]', oz).forEach(b => b.onclick = () => editaCat(b.dataset.ed, () => organiza(vuelve))); const oa = $('#oa', oz); if (oa) oa.onclick = () => { K.ordenAutomatico(S()); ctx.save(); pinta(); };
      $('#oc', oz).onclick = () => { const r = K.agrega(S(), $('#on', oz).value); if (r.err) return $('#oe', oz).textContent = r.err; ctx.save(); pinta(); $('#oe', oz).textContent = r.ya ? `Ya tenías "${K.nombre(S(), r.key)}": quedó visible.` : ''; if (!r.ya) editaCat(r.key, () => organiza(vuelve)); };
    }; pinta(); }, { left: 'Listo', onClose: () => { ctx.save(); vuelve ? vuelve() : ctx.render(); } });
  }
  function editaCat(k, vuelve) {
    let ic = null; openSheet('Editar categoría', `<label class="field"><span>Nombre</span><input id="cn" maxlength="30" value="${esc(K.nombre(S(), k))}"></label><p class="small">Tus movimientos anteriores la conservan; solo cambia el nombre que ves.</p><p class="lbl">Icono</p><div class="rg-iconos">${Object.entries(K.ICONOS).map(([n, d]) => `<button data-i="${n}" aria-label="${n}" aria-pressed="${d === K.icono(S(), k)}">${svg(d)}</button>`).join('')}</div>
      <label class="field" style="margin-top:14px"><span>Normalmente es</span><select id="cc"><option value="n" ${S().catClass[k] === 'n' ? 'selected' : ''}>Indispensable</option><option value="d" ${S().catClass[k] !== 'n' ? 'selected' : ''}>Opcional</option></select></label><p class="err" id="ce"></p><div class="btns"><button class="btn" id="cg">Guardar</button><button class="btn sec2" id="ch">Ocultar</button></div>`, sh => {
      $$('[data-i]', sh).forEach(b => b.onclick = () => { ic = b.dataset.i; $$('[data-i]', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); });
      $('#cg', sh).onclick = () => { const r = K.edita(S(), k, { label: $('#cn', sh).value, icon: ic }); if (r.err) return $('#ce', sh).textContent = r.err; S().catClass[k] = $('#cc', sh).value; ctx.save(); closeSheet(); }; $('#ch', sh).onclick = () => { K.oculta(S(), k, true); ctx.save(); closeSheet(); };
    }, { left: 'Volver', onClose: vuelve });
  }

  // ---------- Por confirmar ----------
  const linea = () => { const l = P.pendientes(S()); const usa = S().review.some(r => r.cap) ? '<button class="rg-pend" id="rgTrae"><span>Traer gastos de mi atajo</span></button>' : ''; if (!l.length) return usa; const r = P.resumen(l); return `<button class="rg-pend" id="rgPend"><span>${r.n} movimiento${r.n > 1 ? 's' : ''} por confirmar${r.total ? ` · ${M(r.total)}` : ''}</span><span class="chev"></span></button>${usa}`; };
  function completa(p) {
    const guarda = tx => P.confirma(S(), p, tx), x = p.tx || {};
    if (p.pre || (p.tx && p.kind !== 'gasto')) { let r = null; return ctx.completo({ ...x, date: x.date || p.date }, { guarda: tx => (r = guarda(tx)), onUndo: () => r?.deshacer() }); }
    const { kind, amt, cat, acc, date, desc, hora, orig, ...extra } = x; for (const k of ['id', 'rev', 'src']) delete extra[k];
    rapido({ titulo: p.title.slice(0, 28), directo: !p.listo, guarda, pre: { kind: 'gasto', amt, cat, acc, date: date || p.date, hora, desc: desc || p.title, orig: p.orig, extra } });
  }
  const SUG = q => (!q ? '' : q.por === 'costumbre' ? ` (sugerida: así la registraste ${q.n} de ${q.de} ${q.de === 1 ? 'vez' : 'veces'})` : q.por === 'nombre' ? ' (sugerida por el nombre)' : q.por === 'elegida' ? ' (la elegiste en tu atajo)' : ' (sugerida por lo que dijiste)');
  function bandeja() {
    const l = P.pendientes(S()); if (!l.length) return closeSheet(); const bien = l.filter(P.claro), resto = l.filter(p => !P.claro(p)), e = P.efecto(S(), l), kv = (a, b) => `<div class="kv"><span class="small">${a}</span><span>${b}</span></div>`;
    const fila = p => { const i = l.indexOf(p), x = p.tx || {}, m = G.metodos(S()).flatMap(g => g.l).find(a => a.id === x.acc); return `<div class="rg-p"><div class="kv"><span><b>${esc(p.title)}</b><br><span class="small">${esc(fecha(p.date))}${x.hora ? `, ${esc(x.hora)}` : ''} · ${x.acc ? `${esc(cta(x.acc))}${m ? ` (${esc(m.sub)})` : ''}` : p.tarjeta ? `llegó como "${esc(p.tarjeta)}"` : 'sin cuenta'}</span></span>${p.amt ? M(p.amt) : `<span class="small">${p.orig ? esc(plata(p.orig.amt, p.orig.cur)) : 'Falta el monto'}</span>`}</div>
      <p class="small">${x.cat ? `${esc(K.nombre(S(), x.cat))}${SUG(p.sug)} · ` : ''}${esc(p.origen)}</p>${p.why ? `<p class="small"><b>${esc(p.why)}</b></p>` : ''}<div class="lnks">${p.parecido ? `<button class="link" data-mi="${i}">Es la misma</button><button class="link" data-ds="${i}">Son dos compras</button>` : `${p.listo ? `<button class="link" data-ok="${i}">Confirmar</button>` : ''}<button class="link" data-co="${i}">${p.listo ? 'Editar' : 'Completar'}</button>${p.kind === 'gasto' && p.amt && x.acc ? `<button class="link" data-dv="${i}">Dividir</button>` : ''}`}<button class="link" data-no="${i}">Descartar</button></div></div>`; };
    const parte = (t, q) => (q.length ? `<h4 class="h4">${t} (${q.length})</h4><div class="list">${q.map(fila).join('')}</div>` : '');
    openSheet('Por confirmar', `<p class="small">Nada de esto cambia tus saldos hasta que lo confirmes.</p>
      <div class="list">${kv('Tu disponible hoy, sin contarlos', M(e.antes))}${bien.length ? kv(`Si confirmas ${bien.length === 1 ? 'el claro' : `los ${bien.length} claros`}`, M(e.claros)) : ''}${e.cambioResto ? kv(e.cambioResto < 0 ? 'Los que faltan revisar podrían restar hasta' : 'Los que faltan revisar podrían sumar hasta', M(Math.abs(e.cambioResto))) : ''}</div>${e.duplicados || e.sinCalcular ? `<p class="small">${[e.duplicados ? `${e.duplicados} posible${e.duplicados > 1 ? 's' : ''} duplicado${e.duplicados > 1 ? 's' : ''} no se cuenta${e.duplicados > 1 ? 'n' : ''}.` : '', e.sinCalcular ? `${e.sinCalcular} sin monto o sin datos suficientes: su efecto no se conoce.` : ''].filter(Boolean).join(' ')}</p>` : ''}
      ${bien.length > 1 ? `<button class="btn sec2" id="pt">Confirmar los ${bien.length} claros</button>` : ''}${parte('Claros', bien)}${parte('Necesitan tu revisión', resto)}`, sh => {
      const hace = (q, f) => $$(`[data-${q}]`, sh).forEach(b => b.onclick = () => f(l[+b.dataset[q]])), listo = (msg, deshacer) => { closeSheet(); rerender(); if (P.pendientes(S()).length) bandeja(); toast(msg, deshacer && (() => { deshacer(); closeSheet(); rerender(); })); };
      hace('ok', p => { const r = P.confirma(S(), p); if (r.errs.length) return completa(p); listo(que(r.tx), r.deshacer); }); hace('co', completa); hace('no', p => listo('Descartado', P.descarta(S(), p))); hace('dv', p => partir(p.amt, p.tx.cat, q => P.divide(S(), p, q)));
      hace('mi', p => listo('Quedó una sola', Cap.esLaMisma(S(), p.id, p.parecido.con))); hace('ds', p => listo('Quedan como dos compras', Cap.sonDos(S(), p.id, p.parecido.con)));
      const pt = $('#pt', sh); if (pt) pt.onclick = () => { const r = Cap.confirmaTodas(S(), bien.map(p => p.id)); listo(`${r.ids.length} confirmados`, r.deshacer); };
    });
  }
  // Lo que juntó el atajo entra con un toque; nada viaja por internet
  const llego = r => { const n = r.nuevas.length; ctx.save(); r.limpia?.(); closeSheet(); rerender(); const x = [r.repetidas ? `${r.repetidas} ya estaban` : '', r.viejas ? `${r.viejas} muy antiguos` : '', r.ajenas ? `${r.ajenas} ${r.ajenas === 1 ? 'aviso no parecía compra' : 'avisos no parecían compras'}` : '', r.malas.length ? `${r.malas.length} no se pudieron leer` : ''].filter(Boolean).join(', '); if (n) bandeja(); toast(`${n ? `${n} por confirmar` : 'Nada nuevo'}${x ? `. ${x}` : ''}`); };
  // Desde Inicio, sin pasar por otra pantalla. Si no hay nada copiado, se abren las demás opciones con el motivo
  let pegando = false; const directo = async () => { if (pegando) return; pegando = true; try { const r = await Ent.pega(S); if (r.error) return trae(r.error); llego(r); } finally { setTimeout(() => { pegando = false; }, 600); } };
  function trae(motivo) {
    openSheet('Gastos de mi atajo', `<p class="note" style="margin-top:0">En prueba. Tu atajo junta los gastos en tu iPhone y aquí entran como pendientes: no cambian tus saldos hasta que los confirmes.</p><p class="err" id="ge2"></p><div class="btns"><button class="btn" id="gp1">Pegar lo que copió mi atajo</button><label class="btn sec2" style="display:grid;place-items:center">Elegir el archivo<input type="file" id="gf1" accept=".txt,.json,text/plain,application/json" multiple hidden></label><button class="btn sec2" id="gl1">Copiar mis categorías y cuentas para el atajo</button></div>${Cap.listaVieja(S()) ? '<p class="small">Cambiaste categorías o cuentas: vuelve a copiarlas en tu atajo.</p>' : ''}`, sh => {
      const fin = r => { if (r.error) return $('#ge2', sh).textContent = r.error; llego(r); }; if (typeof motivo === 'string') $('#ge2', sh).textContent = motivo;
      $('#gp1', sh).onclick = async () => fin(await Ent.pega(S)); $('#gf1', sh).onchange = async e => { if (e.target.files.length) fin(await Ent.archivos(S, e.target.files)); }; $('#gl1', sh).onclick = () => Ent.copiaListas(S()).then(() => toast('Copiado'), () => { $('#ge2', sh).textContent = 'No se pudo copiar.'; });
    });
  }
  return { rapido, detalles, organiza, bandeja, trae, directo, linea, borraFotos: () => F.borraTodo().catch(() => {}) };
}
