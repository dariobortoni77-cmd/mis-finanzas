// Hoja para respaldar y recuperar las fotos de comprobantes. Nada se guarda ni se recupera sin que lo toques.
import * as R from './fotos-respaldo.js';
const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`, mb = b => (b / 1e6 < 1 ? 'menos de 1' : Math.round(b / 1e6)) + ' MB';
export function fotosUI(ctx) {
  const { $, $$, esc, openSheet, closeSheet, rerender, toast, comparte } = ctx, S = () => ctx.S(), cuantas = () => R.usadas(S()).size;
  const boton = () => (cuantas() ? '<button class="btn sec2" id="fotR">Fotos de comprobantes</button>' : ''), nota = () => (cuantas() ? `<p class="small">No incluye ${n(cuantas(), 'foto de comprobante. Tiene', 'fotos de comprobantes. Tienen')} su propio respaldo.</p>` : '');
  async function hoja() {
    let r; try { r = await R.resumen(S()); } catch (e) { return toast('No pude leer las fotos de este dispositivo.'); }
    const anios = Object.keys(r.anios).sort().reverse();
    openSheet('Fotos de comprobantes', `<div class="kv"><span>En este dispositivo</span><span>${r.aqui}</span></div><div class="kv"><span>Sin respaldo</span><span>${r.sin}</span></div>${r.fuera ? `<div class="kv"><span>No están aquí</span><span>${r.fuera}</span></div><p class="small">Se tomaron en otro dispositivo o se perdieron. Con un respaldo de fotos se recuperan.</p>` : ''}
      ${anios.length ? `<p class="lbl" style="margin-top:16px">Crear un archivo cifrado</p><label class="field"><span>Cuáles</span><select id="foA">${r.sin && r.sin < r.aqui ? `<option value="sin">Las que no tienen respaldo (${r.sin})</option>` : ''}${anios.map(a => `<option value="${a}">Todas las de ${a} (${r.anios[a].ids.length})</option>`).join('')}${anios.length > 1 ? `<option value="todas">Todas (${r.aqui})</option>` : ''}</select></label>
      <label class="field"><span>Contraseña (mínimo 10)</span><input id="foP" type="password" autocomplete="new-password"></label><label class="field"><span>Repítela</span><input id="foQ" type="password" autocomplete="new-password"></label><p class="small">Puede ser la misma de tu respaldo. Sin ella, las fotos no se pueden abrir.</p><p class="err" id="foE" role="status"></p><div class="btns"><button class="btn" id="foC">Crear archivo de fotos</button></div>` : ''}
      <div class="btns"><label class="btn sec2" style="display:grid;place-items:center">Recuperar fotos de un archivo<input type="file" id="foF" hidden></label></div>`, sh => {
      const c = $('#foC', sh); if (c) c.onclick = async () => {
        const a = $('#foP', sh).value, e = $('#foE', sh), q = $('#foA', sh).value; if (a.length < 10) return e.textContent = 'Usa al menos 10 caracteres.'; if (a !== $('#foQ', sh).value) return e.textContent = 'Las contraseñas no coinciden.';
        c.disabled = true; try {
          const nuevo = q === 'sin' ? await R.pendientes(S()) : q === 'todas' ? anios.flatMap(y => r.anios[y].ids) : r.anios[q].ids, x = await R.crea(S(), ctx.dek(), nuevo, a, { avance: (i, t) => { e.textContent = `Preparando ${i} de ${t}…`; } }); if (sh.isConnected && $('#foC', sh) === c) listo(x, q);
        } catch (z) { c.disabled = false; e.textContent = 'No se pudo crear el archivo. Libera espacio e intenta de nuevo.'; }
      };
      $('#foF', sh).onchange = z => { const f = z.target.files[0]; if (f) recupera(f); };
    });
  }
  // Cada archivo se guarda con su propio toque: el iPhone lo exige
  function listo({ archivos, danadas }, q) {
    const hecho = new Set(); openSheet('Archivos listos', `${archivos.map((a, i) => `<div class="btns"><button class="btn" data-fo="${i}">Guardar ${archivos.length > 1 ? `parte ${i + 1} de ${archivos.length}` : 'archivo'} · ${n(a.ids.length, 'foto', 'fotos')}, ${mb(a.blob.size)}</button></div>`).join('') || '<p class="note">No hay fotos que guardar.</p>'}${danadas.length ? `<p class="note warn">${n(danadas.length, 'foto no se pudo leer y no va', 'fotos no se pudieron leer y no van')} en el archivo.</p>` : ''}<p class="small">Guárdalo en Archivos o en tu Mac. Ya comprobé que abre con tu contraseña.</p>`, sh => {
      $$('[data-fo]', sh).forEach(b => b.onclick = async () => { const i = +b.dataset.fo, a = archivos[i]; if (!await comparte(`fotos-norte-${q === 'sin' ? 'nuevas' : q}-${ctx.hoy()}${archivos.length > 1 ? `-parte${i + 1}` : ''}.nortefotos`, 'application/octet-stream', a.blob)) return toast('No guardaste el archivo.'); R.anota(a.ids); hecho.add(i); b.textContent = 'Guardado'; b.disabled = true; if (hecho.size === archivos.length) toast('Fotos respaldadas'); });
    });
  }
  function recupera(f) {
    openSheet('Recuperar fotos', `<label class="field"><span>Contraseña del archivo</span><input id="foP" type="password" autocomplete="current-password"></label><p class="err" id="foE" role="status"></p><div class="btns"><button class="btn" id="foO">Abrir</button></div>`, sh => {
      $('#foO', sh).onclick = async () => {
        const b = $('#foO', sh), e = $('#foE', sh); b.disabled = true; try {
          const x = await R.abre(f, $('#foP', sh).value), c = await R.compara(S(), x); e.textContent = '';
          openSheet('Recuperar fotos', `<div class="kv"><span>Se recuperarán</span><span>${c.nuevas.length}</span></div><div class="kv"><span>Ya las tienes</span><span>${c.ya}</span></div>${c.sueltas ? `<div class="kv"><span>De movimientos que ya no existen</span><span>${c.sueltas}</span></div>` : ''}<p class="small">No cambia ningún movimiento ni reemplaza fotos.</p><p class="err" id="foE" role="status"></p><div class="btns"><button class="btn" id="foS" ${c.nuevas.length ? '' : 'disabled'}>Recuperar</button></div>`, s2 => {
            $('#foS', s2).onclick = async () => { const d = $('#foS', s2); d.disabled = true; try { const z = await R.recupera(ctx.dek(), x, c.nuevas, { avance: (i, t) => { $('#foE', s2) && ($('#foE', s2).textContent = `${i} de ${t}…`); } }); closeSheet(); rerender(); toast(z.danadas.length ? `${n(z.n, 'foto recuperada', 'fotos recuperadas')}. ${z.danadas.length} venían dañadas.` : n(z.n, 'foto recuperada', 'fotos recuperadas')); } catch (q) { d.disabled = false; $('#foE', s2).textContent = 'No hubo espacio para todas. Libera espacio y repite: las que ya entraron se conservan.'; } };
          });
        } catch (z) { b.disabled = false; e.textContent = z.code ? z.message : 'No pude leer el archivo.'; }
      };
    });
  }
  return { boton, nota, liga: v => { const b = $('#fotR', v); if (b) b.onclick = hoja; } };
}
