// Pantalla mínima del resumen y los avisos. Aquí no hay cálculos: todo viene de avisos.js. El diseño definitivo es de Desarrollo.
import * as A from './avisos.js';
import { todayStr } from './core.js';
import * as DO from './dobles.js';
export function avisosUI(ctx) {
  const { S, $, $$, esc, M, openSheet, closeSheet, rerender, save, toast, fecha, abre, comparte } = ctx;
  const tx = x => esc(x).replace(/-?\$\d[\d,]*(\.\d+)?/g, m => `<span class="m">${m}</span>`), punto = x => `<i class="dot ${x.prio === 3 ? 'alerta' : x.prio === 2 ? 'aviso' : ''}" role="img" aria-label="${A.PRIO[x.prio]}"></i>`, h3 = t => `<h3 class="h3">${t}</h3>`;
  let hoy = null;
  const fila = (x, q, i) => `<button class="rec" data-${q}="${i}"><b>${punto(x)}<span>${tx(x.titulo)}</span></b>${x.cuerpo ? `<p>${tx(x.cuerpo)}</p>` : ''}</button>`;
  // En Inicio: hasta tres, sin repetir lo que ya se ve en "Tu próximo mejor paso" ni la línea de movimientos por confirmar
  function inicio(paso) {
    try { hoy = A.avisos(S(), paso ? { paso } : {}); } catch (e) { return ''; } const ya = new Set([paso?.principal, ...(paso?.secundarias || [])].filter(Boolean).map(x => 'paso:' + x.id)); hoy.en = hoy.pendientes.filter(x => !ya.has(x.id) && x.id !== 'bandeja').slice(0, 3); const n = hoy.pendientes.length;
    return `<div class="sec"><h2>Avisos <button id="avVer">Resumen de hoy${n ? ` · ${n}` : ''}<span class="chev"></span></button></h2>${hoy.en.length ? `<div>${hoy.en.map((x, i) => fila(x, 'av', i)).join('')}</div>` : '<p class="note">Nada más por ahora.</p>'}</div>`;
  }
  const bind = v => { const b = $('#avVer', v); if (b) b.onclick = resumen; $$('[data-av]', v).forEach(b => b.onclick = () => abre(hoy.en[+b.dataset.av].ir)); };
  function resumen() {
    const p0 = ctx.paso?.(), r = A.resumen(S(), p0?.asOf === todayStr() ? { paso: p0 } : {}), l = r.pendientes, corto = l.slice(0, 5), item = (x, i) => `<div>${fila(x, 'ab', i)}${x.luego ? `<div class="lnks"><button class="link" data-lu="${i}" aria-label="Dejar para después: ${esc(x.titulo)}">Después</button></div>` : ''}</div>`;
    openSheet('Resumen de hoy', `${r.ayer.n ? `<p class="note" style="margin-top:0">Ayer: ${M(r.ayer.total)} en ${r.ayer.n} gasto${r.ayer.n > 1 ? 's' : ''}.</p>` : ''}
      ${h3('Por atender')}${l.length ? corto.map(item).join('') + (l.length > 5 ? `<details class="more"><summary>Ver ${l.length - 5} más</summary>${l.slice(5).map((x, i) => item(x, i + 5)).join('')}</details>` : '') : `<p class="note">${r.paso.info.ok ? 'Nada pendiente.' : 'No veo nada pendiente, pero me faltan datos para asegurarlo.'}</p>`}
      ${r.ocultos ? `<p class="small">Elegiste ver menos avisos: ${r.ocultos} sin mostrar.</p>` : ''}
      ${h3('Próximos siete días')}${r.proximos.length ? r.proximos.map(p => `<div class="kv"><span>${esc(p.nombre)}<br><span class="small">${esc(fecha(p.fecha))}${p.enTarjeta ? ' · se carga a tu tarjeta' : ''}</span></span>${p.monto == null ? '<span class="mut">Aún no cierra</span>' : M(p.monto)}</div>`).join('') + (r.total ? `<div class="kv total"><span>Por pagar${r.sinMonto ? ', sin contar lo que aún no cierra' : ''}</span>${M(r.total)}</div>` : '') : '<p class="note">Sin pagos con fecha.</p>'}
      ${r.incompletas.length ? `<p class="note warn">Falta la fecha de corte o de pago de ${r.incompletas.map(esc).join(', ')}: sin ella no puedo avisarte de todos sus pagos.</p>` : ''}
      ${r.despues.length ? `<details class="more"><summary>Para después · ${r.despues.length}</summary>${r.despues.map((x, i) => `<div class="kv"><span>${tx(x.titulo)}<br><span class="small">Vuelve el ${esc(fecha(x.hasta))}</span></span><button class="link" data-re="${i}">Ver ya</button></div>`).join('')}</details>` : ''}
      <button class="btn sec2" id="avCal" style="margin-top:16px">Recordatorios en mi Calendario</button>`, sh => {
      $$('[data-ab]', sh).forEach(b => b.onclick = () => { closeSheet(); abre(l[+b.dataset.ab].ir); }); $$('[data-lu]', sh).forEach(b => b.onclick = () => despues(l[+b.dataset.lu])); $('#avCal', sh).onclick = calendario;
      $$('[data-re]', sh).forEach(b => b.onclick = () => { A.recupera(S(), r.despues[+b.dataset.re]); rerender(); resumen(); });
    });
  }
  function despues(x) {
    openSheet('¿Cuándo te lo recuerdo?', `<p>${tx(x.titulo)}</p>${x.ir.paso ? '' : '<p class="small">Si empeora, aparece antes.</p>'}<div class="btns">${Object.entries(A.LUEGO).map(([d, n]) => `<button class="btn sec2" data-d="${d}">${n}</button>`).join('')}</div>`, sh => $$('[data-d]', sh).forEach(b => b.onclick = () => { A.pospon(S(), x, +b.dataset.d); closeSheet(); rerender(); toast('Te lo recuerdo después', () => { A.recupera(S(), x); rerender(); }); }));
  }
  function calendario() {
    const t = todayStr(), ya = !!S().wealth?.cfg?.calendario?.v;
    openSheet('Recordatorios', `<p class="note" style="margin-top:0">Tu iPhone te avisa un día antes y el mismo día, aunque Norte esté cerrada. Cubre seis meses y nunca incluye montos.</p>
      <label class="field"><span>Hora</span><input type="time" id="ch" value="09:00"></label><label class="toggle"><span>Mostrar a quién pago</span><input type="checkbox" class="sw" id="cn"></label><p class="small">Apagado, el evento solo dice "Norte: revisa tus pagos". Si tu calendario usa iCloud o Google, ellos reciben el texto y las fechas.</p>
      ${ya ? '<p class="note">Antes de agregar las nuevas, borra en Calendario el calendario donde guardaste las anteriores: así no se repiten.</p>' : '<p class="note">Guárdalas en un calendario aparte llamado "Norte". Para cambiarlas o quitarlas, basta con borrarlo.</p>'}<p class="err" id="ce"></p>
      <div class="btns"><button class="btn" id="cg">Crear recordatorios</button>${ya ? '<button class="btn sec2" id="cq">Ya no los uso</button>' : ''}</div>`, sh => {
      $('#cg', sh).onclick = async () => { const c = A.calendario(S(), { asOf: t, hora: $('#ch', sh).value, nombres: $('#cn', sh).checked }); if (!c.ics) return $('#ce', sh).textContent = c.error || 'No hay pagos con fecha en los próximos seis meses.'; if (!await comparte('norte-pagos.ics', 'text/calendar', c.ics)) return; A.guardaCalendario(S(), c, t); save(); closeSheet(); rerender(); toast(`${c.n} fecha${c.n > 1 ? 's' : ''} para tu Calendario`); };
      const q = $('#cq', sh); if (q) q.onclick = () => { A.quitaCalendario(S()); save(); closeSheet(); rerender(); toast('Listo. Borra también el calendario "Norte".'); };
    });
  }
  // Una pregunta a la vez. Nada se quita sin que lo confirmes, y se puede deshacer
  function dobles() {
    const l = DO.dobles(S()), p = l[0]; if (!p) { closeSheet(); return; } const cuenta = S().accounts.find(a => a.id === p.acc)?.name || '';
    openSheet(p.pago ? '¿Es el mismo pago?' : '¿Es el mismo gasto?', `<p class="note" style="margin-top:0">${M(p.amt)} en ${esc(cuenta)}${l.length > 1 ? ` · quedan ${l.length}` : ''}</p><div class="kv"><span>${p.archivos ? 'De un archivo' : 'Lo registraste tú'}</span><span>${esc(p.tuyo.desc || 'Sin descripción')}<br><span class="small">${esc(fecha(p.tuyo.date))}</span></span></div><div class="kv"><span>${p.archivos ? 'De otro archivo' : 'Llegó del banco'}</span><span>${esc(p.banco.desc || 'Sin descripción')}<br><span class="small">${esc(fecha(p.banco.date))}</span></span></div><div class="btns"><button class="btn" id="dbM">Es el mismo</button><button class="btn sec2" id="dbD">Son dos distintos</button></div><p class="small">${p.archivos ? 'Importaste el mismo periodo en dos dispositivos. Si es el mismo, dejo uno.' : 'Si es el mismo, conservo el tuyo con sus detalles.'}</p>`, sh => {
      const fin = (f, m) => { const deshaz = f(S(), p); if (!deshaz) return dobles(); save(); rerender(); toast(m, () => { deshaz(); save(); rerender(); }); dobles(); };
      $('#dbM', sh).onclick = () => fin(DO.esElMismo, 'Quedó uno solo'); $('#dbD', sh).onclick = () => fin(DO.sonDos, 'Se quedan los dos');
    });
  }
  return { inicio, bind, resumen, calendario, dobles };
}
