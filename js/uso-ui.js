// ¿Norte te sirve? Impacto económico y nueve medidas de 30 días. Aquí no hay cálculos: se muestran los de impacto.js y uso.js.
// La medición de tiempos y avisos está apagada hasta que la enciendas, y se queda en este dispositivo.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as I from './impacto.js';
import * as U from './uso.js';
import * as CV from './conservado.js';

export function usoUI(ctx) {
  const { S, $, $$, esc, M, SM, num, openSheet, closeSheet, rerender, toast, fecha, mide } = ctx;
  const kv = (l, v, sub = '', cls = '') => `<div class="kv ${cls}"><span>${esc(l)}${sub ? `<br><span class="small">${sub}</span>` : ''}</span>${v}</div>`, nota = t => (t ? `<p class="note">${esc(t)}</p>` : ''), h3 = t => `<h3 class="h3">${t}</h3>`, na = t => `<span class="mut">${esc(t)}</span>`, tx = x => esc(x).replace(/-?\$\d[\d,]*(\.\d+)?/g, m => `<span class="m">${m}</span>`), more = (t, h) => (h ? `<details class="more"><summary>${t}</summary>${h}</details>` : '');
  const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`, HOW = { medido: 'Medido', calculado: 'Calculado con tus registros', estimado: 'Estimado' };
  const section = () => `<div class="list"><button class="item wrap" data-uso="ver"><span class="tx"><b>¿Norte te sirve?</b><span>Lo que te ha dejado y cómo lo usas</span></span><span class="chev"></span></button></div>`;
  const bind = v => $$('[data-uso]', v).forEach(b => b.onclick = ver);

  // Una fila por medida: el dato, de dónde sale y, si falta, por qué
  function filas(m) {
    const f = (x, v, sub = '') => kv(x.name, x.v == null ? na('Aún no se sabe') : v, [x.v == null ? esc(x.falta) : sub, x.v == null ? '' : HOW[x.how]].filter(Boolean).join('. ')), n = v => `<span>${v}</span>`, q = m.recomendaciones;
    const falt = { ...m.faltantes, name: 'Duplicados y movimientos que faltaban', v: m.duplicados.v + m.faltantes.v }, ben = { ...m.comprobado, name: 'Beneficio de Norte' };
    return [
      f(m.registro, n(`${m.registro.v} s`), `Lo normal en ${pl(m.registro.n, 'registro', 'registros')}`),
      f(m.cierre, n(`${m.cierre.v} min`), `${pl(m.cierre.n, 'cierre', 'cierres')}. La meta es ${m.cierre.meta} minutos`),
      f(m.diferencias, n(`${m.diferencias.v} de ${m.diferencias.n}`), m.diferencias.abiertas ? `Falta explicar ${M(m.diferencias.abierto)}` : 'Ninguna sigue abierta'),
      f(falt, n(falt.v), `Duplicados: ${m.duplicados.corregidos} borrados y ${m.duplicados.posibles} posibles. Faltantes: ${m.faltantes.tarde} registrados tarde y ${m.faltantes.posibles} posibles`),
      f(q, n(`${q.v} de ${q.n}`), `Útil es la que aceptaste y aplicaste. Aceptadas ${q.aceptadas}, rechazadas ${q.rechazadas}, para después ${q.aplazadas}, sin respuesta ${q.sinRespuesta}`),
      f(m.conservado, m.conservado.hasta != null ? `<span>${M(m.conservado.v)} a ${M(m.conservado.hasta)}</span>` : M(m.conservado.v), m.conservado.aprobado != null ? `Aprobaste ${M(m.conservado.aprobado)}. Cuenta todos tus planes, no solo este mes` : ''),
      f(ben, SM(ben.v), `Comprobado. Aparte, ${M(m.estimado.v ?? 0)} estimado que no se suma`),
      f(m.avisos, n(`${m.avisos.v} de ${m.avisos.n}`), 'Salieron tres días o más y no los atendiste desde el aviso'),
      f(m.viejos, n(`${m.viejos.v} de ${m.viejos.n}`), m.viejos.cuales?.length ? esc(m.viejos.cuales.join(', ')) : 'Todo está al día')
    ].join('');
  }
  function ver() {
    const s = S(), on = mide.activa(), v = I.value(s), r = U.resumen(s, mide.lee(), { conservado: CV.conservado(s) }), hay = v.lines.length > 0;
    openSheet('¿Norte te sirve?', `<p><b>${tx(v.verdict)}</b></p>
      ${kv('Beneficio comprobado', hay ? SM(v.proven) : na('Aún no hay'))}${kv('Lo que te cuesta', v.cost.known ? M(v.cost.money) : na('No lo has anotado'), v.cost.known && v.cost.hours ? `Y ${v.cost.hours} horas de tu tiempo` : '')}${hay && v.cost.known ? kv('Te ha dejado', SM(v.net), '', 'total') : ''}${hay && v.estimated ? kv('Beneficio estimado', M(v.estimated), 'No se suma a lo comprobado') : ''}
      ${v.unmeasured ? nota(`${pl(v.unmeasured, 'decisión aplicada todavía no se mide', 'decisiones aplicadas todavía no se miden')}.`) : ''}
      ${more('De dónde sale', v.lines.map(l => kv(l.p.title, SM(l.counted), `${esc(fecha(l.from))} al ${esc(fecha(l.to))}. ${l.r.how === 'comprobado' ? 'Comprobado' : 'Estimado'}. ${esc(I.CREDIT[l.credit]?.[0] || '')}${I.COUNTS.includes(l.p.benefit.nature) ? '' : `. ${esc(I.NATURES[l.p.benefit.nature])}: se muestra, no se suma`}`)).join(''))}
      ${more('Lo que no se contó', v.excluded.map(l => kv(l.p.title, SM(l.r.net), esc(l.why))).join(''))}
      <button class="link" id="uc">${v.cost.known ? 'Cambiar lo que te cuesta' : 'Anotar lo que te cuesta'}</button>
      ${h3('Tus últimos 30 días')}${on ? nota(r.nota) : ''}${filas(r.metricas)}
      ${h3('Medir tiempos y avisos')}<p class="note">${on ? 'Encendido. ' : 'Apagado. '}Guarda cuánto tardas y qué avisos se repiten. Solo en este dispositivo, sin montos ni nombres, y nunca se envía.</p>
      <div class="btns"><button class="btn sec2" id="uo">${on ? 'Dejar de medir' : 'Empezar a medir'}</button>${mide.lee() ? '<button class="btn sec2" id="ub">Borrar lo medido</button>' : ''}</div>
      <p class="edu">Un beneficio es comprobado cuando se ve en tus propios movimientos. Una inversión que subió no se cuenta como mérito de Norte.</p>`, sh => {
      $('#uc', sh).onclick = costo;
      $('#uo', sh).onclick = () => { if (on) mide.apaga(); else if (!mide.enciende()) return toast('No hay espacio en este dispositivo'); ver(); };
      const b = $('#ub', sh); if (b) b.onclick = () => { if (b.dataset.si) { mide.borra(); ver(); return toast('Borrado'); } b.dataset.si = 1; b.textContent = 'Toca otra vez para borrar'; };
    });
  }
  // Cambiar el costo no reescribe el pasado: el anterior termina ayer y el nuevo empieza hoy
  function costo() {
    const s = S(), l = R.cfg(s, 'costoNorte') || [], hoy = C.todayStr(), a = l.find(c => c.name === 'Norte' && !c.to);
    openSheet('Lo que te cuesta Norte', `<label class="field"><span>Dinero al mes</span><input id="cm" inputmode="decimal" value="${esc(a?.monthly ?? '')}" placeholder="0 si no pagas nada"></label><label class="field"><span>Minutos al mes que le dedicas</span><input id="ct" inputmode="decimal" value="${esc(a?.minutes ?? '')}" placeholder="Opcional"></label>${a ? '' : `<label class="field"><span>Desde cuándo</span><input id="cd" type="date" value="${esc(s.created || hoy)}" max="${hoy}"></label>`}<p class="err" id="ce"></p><div class="btns"><button class="btn" id="cg">Guardar</button></div>`, sh => {
      $('#cg', sh).onclick = () => {
        const t = $('#cm', sh).value.trim(), z = $('#ct', sh).value.trim(), m = num(t), k = z ? num(z) : 0; if (!t || !(m >= 0) || !(k >= 0)) return $('#ce', sh).textContent = 'Escribe un monto. Puede ser cero.';
        const from = a ? (a.from >= hoy ? a.from : hoy) : $('#cd', sh).value, otros = l.filter(c => c !== a), viejo = a && a.from < hoy ? [{ ...a, to: C.addDays(hoy, -1) }] : [], e = I.setCosts(s, [...otros, ...viejo, { name: 'Norte', monthly: m, minutes: k, from }]);
        if (e) return $('#ce', sh).textContent = e; rerender(); toast('Guardado'); ver();
      };
    });
  }
  return { section, bind, ver };
}
