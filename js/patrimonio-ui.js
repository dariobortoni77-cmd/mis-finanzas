// Pantallas del motor de rendimientos y del optimizador. Aquí no hay cálculos: solo se muestran
// los de rendimientos.js y optimizador.js. Nada se mueve sin que la persona lo confirme.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as G from './riesgo.js';
import { fmt } from './insights.js';

export function wealthUI(ctx) {
  const { S, $, $$, esc, M, SM, num, openSheet, closeSheet, rerender, save, toast, txSheet, accSheet, acc, mark } = ctx;
  const { r2, todayStr, addDays, monthStart, monthOf, parseD } = C;
  const dY = d => (d ? parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const kv = (l, v, cls = '') => `<div class="kv ${cls}"><span>${l}</span>${v}</div>`;
  const more = (t, html, open = false) => `<details class="more"${open ? ' open' : ''}><summary>${t}</summary>${html}</details>`;
  const notes = (a, title = 'Ten en cuenta') => (a.length ? `<div class="edu"><b>${title}</b>${a.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : '');
  const field = (l, id, v, x = '') => `<label class="field"><span>${l}</span><input id="${id}" value="${esc(v ?? '')}" ${x || 'inputmode="decimal"'}></label>`;
  const sel = (l, id, opts, v) => `<label class="field"><span>${l}</span><select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const p1 = n => (n == null || !isFinite(n) ? '—' : (Math.round(n * 100) / 100).toLocaleString('es-MX') + '%');
  const na = t => `<span class="mut">${esc(t)}</span>`;
  const on = (sh, id, f) => { const b = $(id, sh); if (b) b.onclick = f; };
  const go = f => () => { closeSheet(); f(); };
  const years = y => (y === 1 ? '1 año' : `${y} años`);

  const QUAL = { parcial: 'Parcial: falta información', estimado: 'Estimado' };
  // ================= Resumen en Inversiones =================
  function panel() {
    const s = S(), w = R.working(s), y = R.yields(s), d = R.distributable(s), o = O.opportunities(s), sm = O.oppSummary(o);
    const parked = r2(w.idle + w.unknown);
    const stat = (id, l, v, sub) => `<button data-w="${id}"><span class="lbl">${l}<span class="chev"></span></span><b>${v}</b><span class="small">${sub}</span></button>`;
    const why = { sin_margen: 'Sin margen sobre el dinero que proteges', no_realizado: 'Tu ganancia está en papel: aún no vendes', reservado: 'Ya está todo reservado', sin_efectivo: 'No hay efectivo disponible' };
    return `<div class="stats pick">
      ${stat('trabajo', 'Dinero trabajando', M(w.working), parked > 0 ? `${M(parked)} sin rendimiento conocido` : w.est ? `~${M(w.est.monthly)} al mes estimado` : 'Todo tu capital')}
      ${stat('generado', 'Dinero generado', SM(y.generated), y.estimated ? 'Parcial: falta un precio' : 'Desde que usas la app')}
      ${stat('disfrutar', 'Disponible para disfrutar', d.available == null ? '<span class="mut">Por definir</span>' : M(d.available), d.available == null ? (d.status === 'falta_dato' ? 'Falta el dato de una inversión' : d.missing[0]?.includes('inflación') ? 'Falta la inflación' : 'Elige un capital de referencia') : d.reserved.left ? `${M(d.reserved.left)} ya reservados` : why[d.status] || (d.quality === 'parcial' ? QUAL.parcial : `${QUAL[d.quality] ? 'Estimado, sin' : 'Sin'} tocar el dinero que proteges`))}
      ${stat('oport', 'Oportunidades de mejora', String(sm.count), sm.best ? `La mayor: hasta ~${M(sm.best.yearly)} al año` : sm.maybe ? 'Primero confirma tus tasas' : sm.count ? 'Datos y avisos por revisar' : 'Nada por ahora')}
    </div>`;
  }
  function bind(v) {
    const open = { trabajo: workSheet, generado: genSheet, disfrutar: enjoySheet, oport: oppSheet, ref: refSheet, distrib: distSheet, mover: moveSheet, comparar: compareSheet, param: paramSheet };
    $$('[data-w]', v).forEach(b => b.onclick = () => open[b.dataset.w]());
  }
  const planSection = () => {
    const s = S(), ref = R.activeRef(s);
    const it = (id, t, sub) => `<button class="item wrap" data-w="${id}"><span class="tx"><b>${t}</b><span>${sub}</span></span><span class="chev"></span></button>`;
    return `<div class="sec"><h2>Tus rendimientos</h2><div class="list">
      ${it('ref', 'Capital de referencia', ref ? `${M(ref.capital)} desde el ${esc(dY(ref.date))}` : 'Desde cuándo y cuánto quieres medir')}
      ${it('distrib', '¿Reinvertir o disfrutar?', 'Compara escenarios a 1, 5, 10 y 20 años')}
      ${it('mover', 'Simular un movimiento', 'Mira qué cambiaría antes de hacerlo en tu banco')}</div></div>`;
  };

  // ================= Dinero trabajando =================
  function workSheet() {
    const s = S(), w = R.working(s), T = todayStr();
    const per = [['Hoy', T], ['Últimos 7 días', addDays(T, -6)], ['Este mes', monthStart(monthOf(T))], ['Este año', T.slice(0, 4) + '-01-01'], ['Acumulado', '0000-01-01']].map(([l, f]) => [l, R.confirmedBetween(s, f, T)]);
    openSheet('Dinero trabajando', `
      <div class="mid">${M(w.working)}</div>
      ${kv('En ahorro con tasa registrada', M(w.earning))}${kv('En inversiones', M(w.invested))}
      ${w.idle ? kv('Sin rendir (tasa 0 o efectivo en casa de bolsa)', M(w.idle)) : ''}${w.unknown ? kv('Sin tasa conocida', M(w.unknown)) : ''}
      <h3 class="h3">Lo que se estima que genera</h3>
      ${w.est ? `${kv('Al día', M(w.est.daily))}${kv('A la semana', M(w.est.weekly))}${kv('Al mes', M(w.est.monthly))}${kv('Al año', M(w.est.yearly))}
      <p class="small">Estimado con las tasas que registraste (${p1(w.rate)} en promedio), antes de impuestos y suponiendo que no cambian. No incluye tus inversiones: su rendimiento futuro no se conoce.</p>` : '<p class="note">Registra la tasa de tus cuentas de ahorro para estimarlo.</p>'}
      <h3 class="h3">Lo que ya está confirmado</h3>
      <table class="t"><thead><tr><th>Periodo</th><th>Cobrado</th></tr></thead><tbody>${per.map(([l, x]) => `<tr><td>${l}</td><td>${SM(x.total)}</td></tr>`).join('')}</tbody></table>
      <p class="small">Intereses y dividendos que registraste, más ganancias o pérdidas de lo vendido, menos ISR y comisiones de la cuenta.</p>
      ${more('Por cuenta', w.rows.map(r => `<div class="kv"><span>${esc(r.acc.name)}<br><span class="small">${[r.earning ? `${esc(fmt(r.earning))} con tasa` : '', r.invested ? `${esc(fmt(r.invested))} invertidos` : '', r.idle ? `${esc(fmt(r.idle))} sin rendir` : '', r.unknown ? `${esc(fmt(r.unknown))} sin tasa conocida` : ''].filter(Boolean).map(x => `<span class="m">${x}</span>`).join(' · ')}</span></span>${M(r.value)}</div>`).join('') || '<p class="small">Sin cuentas patrimoniales.</p>')}`);
  }

  // ================= Dinero generado =================
  function genSheet() {
    const s = S(), y = R.yields(s), z = y.sinceRef, res = R.reserved(s), d = R.distributable(s), need = R.reinvestNeed(s);
    openSheet('Dinero generado', `
      <div class="mid">${SM(y.generated)}</div><p class="lbl">Desde que usas la app, incluido lo que ya retiraste</p>
      <div style="margin-top:12px">${kv('Intereses cobrados', SM(y.interest))}${kv('Dividendos cobrados', SM(y.dividends))}${kv('Cambio de valor de tus inversiones', SM(y.market))}
      ${y.adj ? kv('Ajustes sin clasificar', SM(y.adj)) : ''}${y.taxes ? kv('ISR retenido', M(-y.taxes)) : ''}${y.accFees ? kv('Comisiones de la cuenta', M(-y.accFees)) : ''}
      ${kv('Total generado', SM(y.generated), 'total')}</div>
      ${y.estimated ? '<p class="small">Parcial: falta el precio o el tipo de cambio de alguna inversión y se usó su costo.</p>' : ''}${!y.taxes && y.generated ? '<p class="small">Antes de impuestos: no has registrado ISR retenido.</p>' : ''}
      ${more('Ya cobrado y en papel', `
        ${kv('Ganancias ya cobradas (vendiste)', SM(y.realizedGain))}${kv('Pérdidas ya hechas (vendiste)', SM(y.realizedLoss))}
        ${kv('Ganancias en papel (aún no vendes)', SM(y.unrealizedGain))}${kv('Pérdidas en papel (aún no vendes)', SM(y.unrealizedLoss))}
        ${kv('De lo anterior, por tipo de cambio', y.fx == null ? na('Falta información') : SM(y.fx))}${kv('Comisiones pagadas', `<span>${M(y.fees)}${y.feesUSD ? ` <span class="m">+ US$${esc(y.feesUSD.toFixed(2))}</span>` : ''}</span>`)}
        <p class="small">Lo que está en papel sube y baja con el mercado: es patrimonio, no efectivo.${y.before ? ` Incluye lo que ya habían ganado antes de usar la app.` : ''}${y.unrealizedPending.length ? ` De ${esc(y.unrealizedPending.join(', '))} solo se sabe el cambio desde que las registraste.` : ''}${y.realizedPending ? ' Falta el costo original de algo que vendiste.' : ''}</p>`)}
      ${more('Aportado y retirado', `
        ${kv('Saldo al empezar a usar la app', M(y.start))}${kv('Capital histórico conocido', y.beforeUnknown.length ? `<span>${M(y.capKnown)} ${na('+ parte desconocida')}</span>` : M(y.capKnown))}
        ${kv('Rendimientos anteriores conocidos', SM(y.before))}${kv('Aportaciones posteriores', M(y.contributed))}${kv('Retiros de capital', M(-y.capitalOut))}
        ${kv('Rendimientos retirados', M(-y.withdrawn))}${y.spentDirect ? kv('Gastado directo desde tu patrimonio', M(-y.spentDirect)) : ''}
        ${kv('Siguen invertidos', SM(y.reinvested), 'total')}
        ${y.beforeUnknown.length ? `<p class="small">No se sabe cuánto aportaste originalmente en ${esc(y.beforeUnknown.join(', '))}.</p>` : ''}`)}
      ${more('Destino de tus rendimientos', `${kv('Disponibles para repartir', d.available == null ? na('Por definir') : M(d.available))}${kv('Reservados para disfrutar', M(res.left))}${kv('Conviene reinvertir como mínimo', need.need == null ? na('Falta un dato') : M(need.need))}<p class="small">${esc(need.why)} Son etiquetas sobre el mismo dinero: no se suman a tu patrimonio.</p>`)}
      ${z ? more(`Desde tu fecha de referencia (${esc(dY(z.date))})`, `${kv('Generado', z.generated == null ? na('No se puede saber') : SM(z.generated))}${kv('Ya cobrado', SM(z.cashed))}${z.cashedNew == null ? kv('De eso, nuevo desde la referencia', na('No se puede saber')) : z.prior ? kv(z.prior > 0 ? 'De eso, ya lo habías ganado antes' : 'De eso, pérdida que ya traías', SM(z.prior)) + kv('Nuevo desde la referencia', SM(z.cashedNew)) : ''}${z.recovered ? kv('Pérdidas anteriores recuperadas', M(z.recovered)) : ''}${kv('Aportaciones', M(z.contributed))}${kv('Retiros de capital', M(-z.capitalOut))}${z.surplusBefore ? kv(z.surplusBefore > 0 ? 'Ya excedía tu referencia ese día' : 'Ya faltaba para tu referencia ese día', SM(z.surplusBefore)) : ''}<p class="small">Cambiar la fecha no cambia el total generado de arriba.</p>`) : ''}
      <div class="btns" style="margin-top:12px"><button class="btn sec2" id="gcost">Registrar ISR retenido o comisión</button></div>`, sh => on(sh, '#gcost', go(costSheet)));
  }
  function costSheet() {
    const s = S(), l = s.accounts.filter(a => a.block === 'patrimonio' && ['ahorro', 'inversion'].includes(a.type) && !a.archived);
    openSheet('ISR o comisión', `<p class="lbl" style="margin-bottom:12px">Úsalo si tu saldo bajó por un cobro de la cuenta. Resta de tus rendimientos; no cuenta como gasto personal.</p>
      ${sel('Cuenta', 'xa', l.map(a => [a.id, a.name]))}${sel('Qué fue', 'xs', Object.entries(R.COST_SUBS))}<div class="row2">${field('Monto', 'xm')}${field('Fecha', 'xd', todayStr(), 'type="date"')}</div><p class="err" id="xe"></p><div class="btns"><button class="btn" id="xo">Guardar</button></div>`, sh => on(sh, '#xo', () => {
      const t = R.addCost(S(), { acc: $('#xa', sh).value, sub: $('#xs', sh).value, amt: num($('#xm', sh).value), date: $('#xd', sh).value || todayStr() });
      if (!t) return $('#xe', sh).textContent = 'Escribe un monto mayor a cero.';
      closeSheet(); rerender(); toast('Registrado', () => { C.deleteTx(S(), t.id); rerender(); });
    }));
  }

  // ================= Dinero para disfrutar =================
  function enjoySheet() {
    const s = S(), d = R.distributable(s), res = d.reserved;
    const say = {
      pendiente: d.missing[0], falta_dato: d.missing[0], disponible: `Puedes usarlo sin bajar del dinero que proteges.${QUAL[d.quality] ? ` ${QUAL[d.quality]}.` : ''}`,
      sin_margen: 'Hoy no hay margen: tu patrimonio no supera el capital que proteges. Retirar significaría reducirlo.',
      no_realizado: 'Tu patrimonio supera lo que proteges, pero esa ganancia está en papel: hasta que vendas no es efectivo.',
      reservado: 'Todo tu margen ya está reservado.', sin_efectivo: d.aside ? 'Hay rendimiento, pero el efectivo ya está apartado para otra cosa.' : 'Hay rendimiento, pero no en efectivo disponible.'
    }[d.status];
    // La otra forma de proteger, solo de consulta: no cambia lo que puedes reservar o retirar
    const other = d.mode === 'real' ? 'nominal' : 'real', q = R.distributable(s, todayStr(), other);
    const both = d.ref || d.available != null || q.available != null ? `<div style="margin-top:12px">${[[d.mode, d], [other, q]].sort((a, b) => (a[0] === 'real' ? -1 : 1)).map(([k, x]) => kv(`${k === 'real' ? 'Protegiendo tu poder de compra' : 'Protegiendo solo los pesos'}${k === d.mode ? ' <span class="small">(en uso)</span>' : ''}`, x.available == null ? na(k === 'real' && R.inflation(s) == null ? 'Falta la inflación' : 'Por definir') : M(x.available))).join('')}</div>` : '';
    openSheet('Disponible para disfrutar', `
      <div class="mid">${d.available == null ? na('Por definir') : M(d.available)}</div><p class="note" style="margin-top:6px">${esc(say)}</p>${G.fundNote(s) ? `<p class="note warn">${esc(G.fundNote(s)).replace(/\$[\d,.]*\d/, m => `<span class="m">${m}</span>`)}</p>` : ''}${both}
      ${d.reserveShort > 0 ? `<p class="note warn">Tu reserva ya no está cubierta por completo: faltan ${M(d.reserveShort)} por pérdidas o falta de efectivo posteriores.</p>` : ''}
      ${d.lines.length ? more('Cómo se calcula', `${d.lines.map(([l, v]) => kv(esc(l), M(v))).join('')}${kv('Rendimiento repartible', M(Math.max(0, r2(d.margin - res.left))), 'total')}${kv('Efectivo disponible en tu patrimonio', M(d.liquid))}${d.aside ? kv('Ya apartado para emergencias, compromisos u oportunidades', M(-d.aside)) : ''}<p class="small">Se toma el menor de los dos${res.left ? ', sin contar lo reservado' : ''}. Como parte de lo que vale hoy tu patrimonio, las pérdidas y lo que ya retiraste se descuentan solos.</p>`, true) : ''}
      ${notes(d.limits)}
      <div class="btns" style="margin-top:14px">
        ${d.available == null && d.status === 'pendiente' && !d.missing[0].includes('inflación') ? '<button class="btn" id="eref">Elegir capital de referencia</button>' : ''}
        ${d.available > 0 ? '<button class="btn" id="eres">Reservar una parte</button>' : ''}
        ${d.available > 0 || res.left > 0 ? '<button class="btn sec2" id="ewd">Pasar a mi dinero personal</button>' : ''}
        ${d.available > 0 ? '<button class="btn sec2" id="edis">Comparar: reinvertir o disfrutar</button>' : ''}
        ${res.left > 0 ? '<button class="btn sec2" id="erel">Liberar lo reservado</button>' : ''}
        <button class="btn sec2" id="epro">Qué quiero proteger</button></div>
      ${res.left || res.used ? `<p class="small" style="margin-top:12px">Reservado: ${M(res.left)} · ya usado de tus reservas: ${M(res.used)}. Reservar no mueve dinero ni es un ingreso.</p>` : ''}`, sh => {
      on(sh, '#eref', go(refSheet)); on(sh, '#eres', go(() => reserveSheet())); on(sh, '#ewd', go(withdrawSheet)); on(sh, '#edis', go(distSheet)); on(sh, '#epro', go(protectSheet));
      on(sh, '#erel', () => { const l = R.reserved(S()).left; const x = R.release(S(), l); closeSheet(); rerender(); if (x.reserve) toast('Lo reservado vuelve a contar como invertido'); });
    });
  }
  function reserveSheet(pre = '') {
    const d = R.distributable(S());
    openSheet('Reservar para disfrutar', `<p class="lbl" style="margin-bottom:12px">Hasta ${M(d.available || 0)}. El dinero sigue en tu patrimonio, solo queda apartado.</p>${field('Monto', 'ra', pre, 'class="amount-in" inputmode="decimal" placeholder="$0"')}${field('Para qué (opcional)', 'rn', '', 'placeholder="Ej. viaje"')}<p class="err" id="re"></p><div class="btns"><button class="btn" id="ro">Reservar</button></div>`, sh => on(sh, '#ro', () => {
      const x = R.reserve(S(), num($('#ra', sh).value), $('#rn', sh).value); if (x.err) return $('#re', sh).textContent = x.err;
      closeSheet(); rerender(); toast(`${fmt(x.reserve.amt)} reservados`);
    }));
  }
  function withdrawSheet() {
    const s = S(), d = R.distributable(s), res = d.reserved, b = C.balances(s);
    const from = s.accounts.filter(a => a.block === 'patrimonio' && ['ahorro', 'inversion'].includes(a.type) && !a.archived && a.liq !== 'congelada' && b[a.id] > 0).sort((x, y) => b[y.id] - b[x.id]), to = s.accounts.filter(a => a.block !== 'patrimonio' && ['debito', 'efectivo', 'ahorro'].includes(a.type) && !a.archived);
    openSheet('Pasar a mi dinero personal', `<p class="lbl" style="margin-bottom:12px">Primero haz la transferencia en tu banco; aquí solo se registra. No es un ingreso: cuando lo gastes, registra el gasto normal.</p>
      ${field('Monto', 'wa', res.left || '', 'class="amount-in" inputmode="decimal" placeholder="$0"')}${sel('Sale de', 'wf', from.map(a => [a.id, `${a.name} · ${fmt(b[a.id])}`]))}${sel('Llega a', 'wt', to.map(a => [a.id, a.name]))}${field('Fecha', 'wd', todayStr(), `type="date" max="${todayStr()}"`)}
      <p class="small" id="wi"></p><p class="err" id="we"></p><div class="btns"><button class="btn" id="wo">Registrar transferencia</button></div>`, sh => {
      const read = () => ({ acc: $('#wf', sh).value, to: $('#wt', sh).value, amt: num($('#wa', sh).value), date: $('#wd', sh).value || todayStr() });
      const info = () => { const c = R.checkWithdraw(S(), read()); $('#wi', sh).innerHTML = c.max == null ? '' : `Máximo sin tocar el dinero que proteges: ${M(c.max)}${c.fromReserve ? ` · ${M(c.fromReserve)} salen de tu reserva` : ''}`; };
      sh.oninput = () => { if ($('#wi', sh)) info(); }; info();
      on(sh, '#wo', () => { const x = R.withdraw(S(), read()); if (x.errs.length) return $('#we', sh).textContent = x.errs[0]; closeSheet(); rerender(); toast(`${fmt(x.saved.amt)} pasaron a tu dinero personal`, () => { C.deleteTx(S(), x.saved.id); rerender(); }); });
    });
  }
  function protectSheet() {
    const s = S();
    openSheet('Qué quiero proteger', `
      ${sel('Proteger', 'pm', [['real', 'Mi poder de compra'], ['nominal', 'Solo los pesos']], R.protectChoice(s))}
      <div class="row2">${field('Inflación anual (%)', 'pi', s.settings.infl?.pct)}${field('Impuestos que quiero apartar ($)', 'pt', R.cfg(s, 'taxReserve') ?? '')}</div>
      <p class="small">La inflación la publica el INEGI. Cada aportación se ajusta desde su propia fecha, y una cifra nueva cuenta desde hoy: no borra lo que ya creció. Pasar a "solo los pesos" tarda 7 días. Los impuestos solo se descuentan si escribes un monto; pon 0 si no aplica.</p>
      ${G.waiting(s).filter(w => ['infl', 'protect'].includes(w.key)).map(w => `<p class="note">${w.key === 'infl' ? `La inflación bajó de ${esc(w.from)}% a ${esc(w.to)}%. ${w.mark ? 'Tu corrección aplica a los 7 días de registrarla.' : `<button class="link" data-mk="${esc(w.id)}">Fue un error de captura</button>`}` : `Hasta el ${esc(dY(C.ymd(new Date(w.until))))} se sigue protegiendo tu poder de compra.`}</p>`).join('')}
      <div class="btns" style="margin-top:12px"><button class="btn" id="po">Guardar</button><button class="btn sec2" id="pr">Capital de referencia</button></div>`, sh => {
      on(sh, '#po', () => { const z = S(); R.setCfg(z, 'protectMode', $('#pm', sh).value); R.setCfg(z, 'taxReserve', num($('#pt', sh).value)); setInfl(num($('#pi', sh).value)); closeSheet(); rerender(); });
      on(sh, '#pr', go(refSheet)); $$('[data-mk]', sh).forEach(b => b.onclick = () => mark(b.dataset.mk, protectSheet));
    });
  }
  const setInfl = n => { const e = R.setInflation(S(), n); if (e) toast(e); };

  // ================= Capital de referencia =================
  function refSheet() {
    const s = S(), ref = R.activeRef(s), h = R.refHistory(s), pt = C.patrimony(s), v = pt.value;
    openSheet('Capital de referencia', `
      <p class="lbl">Una marca opcional para medir tu crecimiento desde una fecha${pt.histUnknown ? ', útil porque no se sabe cuánto aportaste originalmente' : ''}. No cambia tus saldos ni tu historial.</p>
      ${ref ? `<div style="margin-top:12px">${kv('Actual', `<span>${M(ref.capital)} · ${esc(dY(ref.date))}</span>`)}${ref.protect ? kv('Capital que proteges', M(ref.protect)) : ''}${kv('Con aportaciones y retiros de capital', M(R.protectedBase(s, ref).nominal))}</div>` : ''}
      <h3 class="h3">${ref ? 'Elegir otra' : 'Elegir'}</h3>
      <div class="row2">${field('Capital de referencia', 'fc', '')}${field('Medir desde', 'fd', todayStr(), 'type="date"')}</div>
      <button class="link" id="fuse" style="margin:-4px 0 12px">Usar mi patrimonio de hoy: ${esc(fmt(v))}</button>
      ${field('Capital mínimo que quiero proteger (opcional)', 'fp', '', 'inputmode="decimal" placeholder="Si lo dejas vacío: tu referencia"')}
      <div id="fw"></div><p class="err" id="fe"></p>
      <div class="btns"><button class="btn" id="fo">Guardar referencia</button>${ref ? '<button class="btn danger" id="fx">Dejar de usar referencia</button>' : ''}</div>
      ${h.length ? more(`Historial (${h.length})`, h.slice().reverse().map(r => kv(r.off ? `Se quitó la referencia<br><span class="small">${esc(dY(r.date))}</span>` : `Desde el ${esc(dY(r.date))}<br><span class="small">Guardada el ${esc(new Date(r.at).toLocaleDateString('es-MX'))}${r.snap.value != null ? ` · valía ${esc(fmt(r.snap.value))}` : ''}</span>`, r.off ? '' : `<span>${M(r.capital)}<br><span class="small">hoy ${SM(r2(v - R.protectedBase(s, r).nominal))}</span></span>`)).join('') + '<p class="small">Las referencias anteriores no se borran: así puedes ver cómo vas contra cada una.</p>') : ''}`, sh => {
      const read = () => ({ capital: num($('#fc', sh).value), date: $('#fd', sh).value, protect: num($('#fp', sh).value) });
      const pv = () => { const x = read(); if (!(x.capital > 0)) return $('#fw', sh).innerHTML = ''; const q = R.previewReference(S(), x); $('#fw', sh).innerHTML = q.warns.map(w => `<p class="note warn">${esc(w)}</p>`).join(''); $('#fe', sh).textContent = q.errs[0] || ''; };
      let ok = false;
      sh.oninput = () => { if ($('#fw', sh)) { ok = false; $('#fo', sh).textContent = 'Guardar referencia'; pv(); } };
      on(sh, '#fuse', () => { $('#fc', sh).value = v; $('#fd', sh).value = todayStr(); sh.oninput(); });
      on(sh, '#fo', () => {
        const q = R.previewReference(S(), read()); if (q.errs.length) return $('#fe', sh).textContent = q.errs[0];
        if ((q.lowers > 0 || q.below > 0) && !ok) { ok = true; $('#fo', sh).textContent = 'Entiendo, guardar'; return; }
        R.setReference(S(), read()); closeSheet(); rerender(); toast('Referencia guardada');
      });
      on(sh, '#fx', () => { R.clearReference(S()); closeSheet(); rerender(); toast('Ya no se usa una referencia'); });
    });
  }

  // ================= Reinvertir o disfrutar =================
  function distSheet() {
    const s = S(), d = R.distributable(s), w = R.working(s), pr = s.settings.proj, infl = R.inflation(s);
    const rate0 = R.cfg(s, 'simRate') ?? (w.rate != null ? r2(w.rate) : pr?.ret ?? '');
    const start = r2(d.value - d.reserved.left);
    const goals = s.goals.filter(g => !g.del && (g.saved || 0) < g.cost);
    openSheet('¿Reinvertir o disfrutar?', `
      <p class="lbl">${d.available == null ? 'Aún no se puede saber cuánto es repartible hoy; los escenarios solo muestran los rendimientos futuros.' : d.available > 0 ? `Hoy puedes repartir ${M(d.available)}.` : 'Hoy no hay nada que repartir; los escenarios muestran los rendimientos futuros.'} Son comparaciones, no recomendaciones.</p>
      <div class="row2" style="margin-top:12px">${field('Rendimiento anual supuesto (%)', 'dr', rate0)}${field('Inflación (%)', 'di', infl ?? '')}</div>
      <div class="row2">${field('Aportación mensual', 'dm', pr?.monthly ?? 0)}${field('Tu propia mezcla: % a reinvertir', 'dc', '', 'inputmode="decimal" placeholder="Ej. 85"')}</div>
      ${field('Meta de patrimonio (opcional)', 'dt', R.cfg(s, 'target') || '')}
      <div class="seg" id="dy">${R.HORIZONS.map(y => `<button data-y="${y}" aria-pressed="${y === 10}">${years(y)}</button>`).join('')}</div><div id="do"></div>`, sh => {
      let Y = 10, last = null;
      const draw = () => {
        const rate = num($('#dr', sh).value), inf = num($('#di', sh).value), c = num($('#dc', sh).value), out = $('#do', sh);
        if (rate == null || rate <= -100 || rate > 100) { out.innerHTML = '<p class="note">Escribe el rendimiento que quieres suponer. La app no lo inventa.</p>'; return; }
        const custom = c != null && c >= 0 && c <= 100 ? c : null;
        const x = R.scenarios({ start, available: d.available || 0, annualPct: rate, inflPct: inf, monthly: num($('#dm', sh).value) || 0, years: 20, target: num($('#dt', sh).value) || 0, protectedCap: d.protected, protectMode: d.mode }, custom); last = x;
        out.innerHTML = `${x.map(q => { const a = q.at.find(z => z.y === Y), g = goals.map(z => [z, r2(z.cost - (z.saved || 0))]).sort((m, n) => m[1] - n[1])[0]; return `<div class="scn"><b>${q.reinvest === 100 ? 'Reinvertir todo' : `Reinvertir ${q.reinvest}% · disfrutar ${r2(100 - q.reinvest)}%`}</b>
          ${d.available > 0 ? kv('Hoy: disfrutar / sigue invertido', `<span>${M(q.now)} / ${M(q.stays)}</span>`) : ''}
          ${kv(`Patrimonio en ${years(Y)}`, M(a.v))}${a.real != null ? kv('En pesos de hoy', M(a.real)) : ''}
          ${q.reinvest < 100 ? kv('Disfrutado en total', M(a.enjoyed)) + kv('Patrimonio que dejas de tener', M(-a.cost)) : ''}
          ${more('Más detalle', `${kv('Ganado por rendimientos reinvertidos', M(a.compound))}${q.reinvest < 100 ? kv('Costo de no reinvertir, aparte de lo disfrutado', M(a.costNet)) : ''}
            ${d.protected != null ? kv(d.mode === 'real' ? 'Conserva tu poder de compra' : 'Conserva el dinero que proteges', a.keeps ? '<span class="pos">Sí</span>' : '<span class="neg">No</span>') : ''}
            ${q.target !== undefined && num($('#dt', sh).value) > 0 ? kv('Llegas a tu meta en', q.target == null ? na('Más de 60 años') : `<span>${q.target === 0 ? 'Ya la alcanzaste' : years(q.target)}</span>`) : ''}
            ${g && q.now > 0 ? kv(`Hoy cubriría de tu meta "${esc(g[0].name)}"`, `<span>${Math.min(100, Math.round(q.now / g[1] * 100))}% de lo que falta</span>`) : ''}`)}</div>`; }).join('')}
          ${rate != null && inf != null && d.mode === 'nominal' && rate <= inf ? '<p class="note warn">Con estos supuestos tu dinero crece igual o menos que la inflación: aun reinvirtiendo todo, no gana poder de compra.</p>' : ''}
          <p class="edu">Supone el mismo rendimiento todos los años, antes de impuestos. No es una garantía: puede ser menor o negativo. El porcentaje a disfrutar se aplica a lo disponible hoy y a cada rendimiento futuro${d.mode === 'real' ? ' por encima de la inflación' : ''}; en meses con pérdida no se reparte nada.</p>
          ${d.available > 0 ? '<div class="btns" style="margin-top:12px"><button class="btn sec2" id="dres">Reservar para disfrutar</button></div>' : ''}`;
        on(out, '#dres', () => { closeSheet(); reserveSheet(); });
      };
      sh.oninput = () => { if ($('#do', sh)) draw(); }; draw();
      $$('[data-y]', sh).forEach(b => b.onclick = () => { Y = +b.dataset.y; $$('[data-y]', sh).forEach(z => z.setAttribute('aria-pressed', z === b)); draw(); });
      // Los supuestos se guardan al cambiarlos (solo configuración)
      $$('#dr,#dt', sh).forEach(i => i.onchange = () => { R.setCfg(S(), i.id === 'dr' ? 'simRate' : 'target', num(i.value)); save(); });
    });
  }

  // ================= Oportunidades =================
  function oppSheet() {
    const s = S(), l = O.opportunities(s), main = l.filter(x => !x.trivial), rest = l.filter(x => x.trivial);
    const row = x => `<div class="scn"><b>${esc(x.title)}</b><p>${esc(x.why)}</p>
      ${x.yearly != null ? `<p class="act">${x.risk ? 'Podrías dejar de ganar' : x.stale ? 'Posible beneficio, con tasas por confirmar' : 'Beneficio estimado'}: ${M(x.daily)} al día · ${M(x.monthly)} al mes · ${M(x.yearly)} al año</p>` : ''}
      ${x.conds.length ? `<p class="small">Condiciones: ${esc(x.conds.join(' · '))}.</p>` : ''}${x.limits.length ? `<p class="small">Falta o considera: ${esc(x.limits.join(' · '))}.</p>` : ''}</div>`;
    openSheet('Oportunidades de mejora', `
      ${main.length ? main.map(row).join('') : '<div class="ok"><b>Nada por ahora</b>Con los datos registrados no se detecta una mejora.</div>'}
      ${rest.length ? more(`Diferencias pequeñas (${rest.length})`, rest.map(row).join('')) : ''}
      <p class="edu">Varias pueden hablar del mismo dinero: no se suman. Una tasa mayor no hace mejor a una opción; revisa plazo, protección y requisitos. Las estimaciones suponen que las tasas no cambian.</p>
      <div class="btns" style="margin-top:12px"><button class="btn" id="oc">Comparar instrumentos</button><button class="btn sec2" id="om">Simular un movimiento</button><button class="btn sec2" id="op">Parámetros</button></div>`, sh => { on(sh, '#oc', go(compareSheet)); on(sh, '#om', go(moveSheet)); on(sh, '#op', go(paramSheet)); });
  }

  // ================= Comparador =================
  const HZ = [[28, '28 días'], [91, '3 meses'], [182, '6 meses'], [365, '1 año']];
  function compareSheet(keep = {}) {
    const s = S(), own = O.options(s).filter(o => o.own), cur0 = keep.cur || own.slice().sort((a, b) => b.balance - a.balance)[0]?.id;
    openSheet('Comparar instrumentos', `
      <div class="row2">${field('Monto', 'ca', keep.amt ?? (r2(own.find(o => o.id === cur0)?.balance || 0) || 10000))}${sel('Durante', 'ch', HZ, keep.days || 365)}</div>
      ${own.length ? sel('Contra tu cuenta', 'cc', own.map(o => [o.id, o.name]), cur0) : ''}
      <div id="co"></div>
      <div class="btns" style="margin-top:12px"><button class="btn" id="cn">Agregar instrumento</button><button class="btn sec2" id="cp">Parámetros (ISR, UDI, inflación)</button></div>`, sh => {
      const st = () => ({ amt: num($('#ca', sh).value) || 0, days: +$('#ch', sh).value, cur: $('#cc', sh)?.value });
      const draw = () => {
        const q = st(), z = O.compare(S(), { amount: q.amt, days: q.days, currentId: q.cur }), sp = O.split(S(), { amount: q.amt, days: q.days, list: z.list });
        $('#co', sh).innerHTML = `${z.rows.map(r => `<div class="scn${r.usable ? '' : ' off'}"><button class="lnk" data-e="${esc(r.o.id)}"><b>${esc(r.o.name)}${r === z.cur ? ' <span class="pill">Hoy</span>' : ''}</b><span>${r.gain == null ? '—' : M(r.gain)}</span></button>
          <p class="small">${esc(O.KINDS[r.o.kind])} · tasa ${p1(r.o.rate)}${r.afterTax ? ' · después de ISR' : ' · antes de impuestos'}</p>
          ${r.vs ? `<p class="act">${esc(O.VERDICTS[r.vs.verdict])}${r.vs.diff > 0 && r.usable ? `: <span class="m">+${esc(fmt(r.vs.diff))}</span> ${esc(r.vs.basis)}` : ''}${r.vs.worse.length ? `. A cambio: ${esc(r.vs.worse.join(', '))}` : ''}${r.vs.unknown.length && r.vs.verdict === 'falta_informacion' ? `. Falta saber ${esc(r.vs.unknown.join(', '))}` : ''}.</p>` : ''}
          ${more('Detalle', `${kv('Tasa efectiva anual', `<span>${p1(r.eff)}</span>`)}${kv('Ganancia antes de impuestos', r.gross == null ? '—' : M(r.gross))}${kv('ISR retenido estimado', r.tax == null ? na('No se sabe') : M(-r.tax))}${kv('Ganancia sobre la inflación', r.real == null ? na('Falta un dato') : SM(r.real))}
            ${kv('Disponibilidad', `<span>${r.o.termDays ? r.o.termDays + ' días a plazo' : 'Inmediata'}</span>`)}${kv('Protección', r.o.guarantee ? `<span>${esc(O.GUARANTEES[r.o.guarantee].label)}</span>` : na('Sin indicar'))}${r.uncovered ? kv('Fuera del monto protegido', M(r.uncovered)) : ''}
            ${kv('Última verificación', `<span>${esc(dY(r.o.verified))}</span>`)}${notes([...new Set([...r.conds, ...r.limits, ...r.notes])])}${r.o.url ? `<p class="small"><a href="${esc(r.o.url)}" target="_blank" rel="noopener noreferrer">Fuente de la tasa</a></p>` : ''}`)}</div>`).join('') || '<p class="note">Agrega un instrumento para comparar.</p>'}
          ${sp.rows.length > 1 ? more('Reparto con mayor rendimiento estimado', `${sp.rows.map(r => kv(esc(r.o.name), M(r.amount))).join('')}${kv('Generaría en ese plazo', M(sp.gain), 'total')}${sp.unallocated > 0 ? kv('Sin colocar', M(sp.unallocated)) : ''}<p class="small">${sp.rows.some(r => O.isStale(r.o)) ? 'Incluye tasas por confirmar: no lo tomes como definitivo. ' : ''}Cuenta lo que ya tienes en cada lugar. Solo mira el rendimiento, respetando topes y requisitos confirmados. No considera la protección ni si necesitas el dinero antes.</p>`) : ''}`;
        $$('[data-e]', sh).forEach(b => b.onclick = () => { const o = O.options(S()).find(x => x.id === b.dataset.e), k = st(); closeSheet(); o.own ? ownSheet(acc(o.acc), k) : productSheet(o, k); });
      };
      sh.oninput = () => { if ($('#co', sh)) draw(); }; draw();
      on(sh, '#cn', () => { const k = st(); closeSheet(); productSheet(null, k); }); on(sh, '#cp', go(paramSheet));
    });
  }
  const gOpts = [['', 'No lo sé'], ...Object.entries(O.GUARANTEES).map(([k, g]) => [k, g.label])], tOpts = [['', 'No lo sé'], ...Object.entries(O.TAXES)];
  function productSheet(o, back = {}) {
    const isNew = !o; o = o || { kind: 'ahorro', freq: 'diaria', verified: todayStr() };
    openSheet(isNew ? 'Nuevo instrumento' : o.name, `
      ${sel('Tipo', 'kk', Object.entries(O.KINDS), o.kind)}${field('Nombre', 'kn', o.name, 'placeholder="Ej. CETES 28 días"')}
      <div class="row2">${field('Tasa anual (%)', 'kr', o.rate)}${field('Verificada el', 'kv', o.name ? o.verified || '' : todayStr(), `type="date" max="${todayStr()}"`)}</div>
      <div class="row2">${field('Días a plazo (0 = disponible)', 'kd', o.termDays || 0)}${sel('Pago', 'kf', Object.entries(O.FREQS), o.freq)}</div>
      <div class="row2">${sel('Protección', 'kg', gOpts, o.guarantee)}${sel('Impuestos', 'kt', tOpts, o.tax)}</div>
      ${more('Topes, promoción y requisitos', `${field('Institución', 'ki', o.inst, 'placeholder="Banco o financiera"')}
        <div class="row2">${field('La tasa aplica hasta', 'kl', o.limit)}${field('Tasa del excedente (%)', 'ko', o.rateOver)}</div>
        <div class="row2">${field('Promoción vigente hasta', 'kp', o.promoEnd, 'type="date"')}${field('Tasa después (%)', 'ka', o.rateAfter)}</div>
        ${field('Requisito', 'kq', o.req, 'placeholder="Ej. una compra al mes"')}<div class="row2">${sel('¿Lo cumples?', 'kc', [['', 'No sé'], ['1', 'Sí'], ['0', 'No']], o.reqOk == null ? '' : o.reqOk ? '1' : '0')}${field('Tasa sin cumplirlo (%)', 'kz', o.rateNoReq)}</div>
        <div class="row2">${field('Monto mínimo', 'km', o.min)}${field('Costo por salir antes', 'ky', o.penalty, 'placeholder="Ej. pierdes intereses"')}</div>${field('Enlace a la fuente', 'ku', o.url, 'placeholder="https://" inputmode="url"')}`, !isNew && !!(o.limit || o.promoEnd || o.req))}
      ${o.hist?.length ? more('Tasas anteriores', o.hist.slice().reverse().map(h => kv(`Hasta el ${esc(dY(h.until))}`, `<span>${p1(h.rate)}</span>`)).join('')) : ''}
      <p class="err" id="ke"></p><div class="btns"><button class="btn" id="kx">Guardar</button>${isNew ? '' : '<button class="btn danger" id="kq2">Eliminar</button>'}</div>`, sh => {
      const val = id => $(id, sh).value.trim();
      $('#kk', sh).onchange = () => { const k = val('#kk'); if (k === 'gobierno') { $('#kg', sh).value = 'gobierno'; $('#kt', sh).value = 'retencion'; $('#kf', sh).value = 'vencimiento'; if (!num(val('#kd'))) $('#kd', sh).value = 28; } if (k === 'pagare') { $('#kf', sh).value = 'vencimiento'; $('#kg', sh).value = 'ipab'; } };
      const dropLegacy = () => { if (o.legacy) S().settings.cajaSims = (S().settings.cajaSims || []).filter(c => c.name !== o.name); };
      on(sh, '#kx', () => {
        const x = { ...o, kind: val('#kk'), name: val('#kn'), inst: val('#ki') || null, rate: num(val('#kr')), verified: val('#kv'), termDays: num(val('#kd')) || 0, freq: val('#kf'), guarantee: val('#kg') || null, tax: val('#kt') || null, limit: num(val('#kl')), rateOver: num(val('#ko')), promoEnd: val('#kp') || null, rateAfter: num(val('#ka')), req: val('#kq') || null, reqOk: val('#kc') === '' ? null : val('#kc') === '1', rateNoReq: num(val('#kz')), min: num(val('#km')), penalty: val('#ky') || null, url: val('#ku') || null, base: null, src: 'manual' };
        const r = O.saveProduct(S(), x, o.legacy ? null : o.id); if (r.errs.length) return $('#ke', sh).textContent = r.errs[0];
        dropLegacy(); closeSheet(); rerender(); compareSheet(back);
      });
      on(sh, '#kq2', () => { if (o.legacy) dropLegacy(); else O.removeProduct(S(), o.id); closeSheet(); rerender(); compareSheet(back); });
    });
  }
  // Datos extra de una cuenta propia para poder compararla (la tasa y el tope se editan en la cuenta)
  function ownSheet(a, back = {}) {
    openSheet(a.name, `<p class="lbl" style="margin-bottom:12px">Tasa ${p1(C.rateAt(a, todayStr()))}${a.limit ? ` hasta ${M(a.limit)}` : ''}. Estos datos permiten compararla con justicia.</p>
      <div class="row2">${sel('Protección', 'qg', gOpts, a.guarantee)}${sel('Impuestos', 'qt', tOpts, a.tax)}</div>
      <div class="row2">${field('Promoción vigente hasta', 'qp', a.promoEnd, 'type="date"')}${field('Tasa después (%)', 'qa', a.rateAfter)}</div>
      ${field('Tasa verificada el', 'qv', a.verified || a.rateDate || '', `type="date" max="${todayStr()}"`)}
      ${a.req ? `<label class="toggle"><span>Este mes ya cumplí: ${esc(a.req)}</span><input type="checkbox" class="sw" id="qr" ${a.reqMonth === monthOf(todayStr()) ? 'checked' : ''}></label>${field('Tasa sin cumplirlo (%)', 'qz', a.rateNoReq)}` : ''}
      <div class="btns" style="margin-top:12px"><button class="btn" id="qo">Guardar</button><button class="btn sec2" id="qe">Editar tasa, tope y requisito</button></div>`, sh => {
      on(sh, '#qo', () => {
        const t = acc(a.id), g = id => $(id, sh)?.value || null;
        Object.assign(t, { guarantee: g('#qg'), tax: g('#qt'), promoEnd: g('#qp'), rateAfter: num(g('#qa')), verified: g('#qv') });
        if (a.req) { O.setReqMet(t, $('#qr', sh).checked); t.rateNoReq = num(g('#qz')); }
        closeSheet(); rerender(); compareSheet(back);
      });
      on(sh, '#qe', go(() => accSheet(acc(a.id))));
    });
  }
  function paramSheet() {
    const s = S(), f = (k, l, ph = '') => { const d = R.cfgDate(s, k); return field(`${l}${d ? ` · ${esc(dY(d))}` : ''}`, 'z_' + k, R.cfg(s, k) ?? '', `inputmode="decimal" placeholder="${ph}"`); };
    openSheet('Parámetros', `<p class="lbl" style="margin-bottom:12px">Datos públicos que cambian con el tiempo. La app no los descarga todavía: escríbelos y se guarda la fecha.</p>
      <div class="row2">${field('Inflación anual (%) · INEGI', 'zi', s.settings.infl?.pct)}${f('udi', 'Valor de la UDI · Banxico')}</div>
      ${f('isr', 'Retención anual de ISR sobre el capital (%)')}
      <p class="small">Es un pago provisional que hace la institución. El impuesto final depende de tu declaración.</p>
      <div class="row2">${f('ipabUdis', 'Tope IPAB (UDIS)', O.GUARANTEES.ipab.udis.toLocaleString('es-MX'))}${f('sofipoUdis', 'Tope SOFIPO (UDIS)', O.GUARANTEES.prosofipo.udis.toLocaleString('es-MX'))}</div>
      <h3 class="h3">Avisos</h3><div class="row2">${f('minGain', 'Ignorar mejoras menores a ($ al mes)', '0')}${f('maxConc', 'Avisar si un lugar concentra más de (%)', '50')}</div>
      <p class="err" id="ze"></p><div class="btns"><button class="btn" id="zo">Guardar</button></div>`, sh => on(sh, '#zo', () => {
      const v = Object.fromEntries(['udi', 'isr', 'ipabUdis', 'sofipoUdis', 'minGain', 'maxConc'].map(k => [k, num($('#z_' + k, sh).value)]));
      if (Object.values(v).some(x => x != null && x < 0) || v.isr > 10) return $('#ze', sh).textContent = 'Revisa los valores: hay uno fuera de rango.';
      for (const k in v) if (v[k] !== R.cfg(S(), k)) R.setCfg(S(), k, v[k]);
      setInfl(num($('#zi', sh).value)); closeSheet(); rerender(); toast('Parámetros guardados');
    }));
  }

  // ================= Simulador de movimientos =================
  function moveSheet() {
    const s = S(), p = O.position(s), src = p.items.filter(i => i.amt > 0), d = R.distributable(s), maxOut = d.available == null ? null : r2(d.available + Math.max(0, d.reserved.left - (d.reserveShort || 0)));
    if (!src.length) return openSheet('Simular un movimiento', '<p class="note">Aún no tienes capital patrimonial registrado.</p>');
    const byAmt = src.slice().sort((a, b) => b.amt - a.amt), liq = byAmt.filter(i => i.liquid)[0] || byAmt[0];
    const find = f => p.items.filter(i => i.opt && i.id !== liq.id && f(i.opt)).sort((a, b) => (b.opt.rate || 0) - (a.opt.rate || 0))[0];
    const promo = find(o => o.kind === 'promo' || o.promoEnd || o.limit), cete = find(o => o.kind === 'gobierno');
    const room = i => (i.opt.limit ? Math.max(0, i.opt.limit - i.amt) : liq.amt);
    const presets = [['Dejar todo igual', null],
      ...(promo && room(promo) > 0 ? [[`Llenar ${promo.name}`, { from: liq.id, to: promo.id, amt: Math.min(liq.amt, room(promo)) }]] : []),
      ...(cete ? [[`Mitad a ${cete.name}`, { from: liq.id, to: cete.id, amt: r2(liq.amt / 2) }]] : []),
      ...(maxOut > 0 ? [['Retirar rendimientos para una experiencia', { from: liq.id, to: 'uso', amt: Math.min(maxOut, liq.amt) }], ['Reinvertir todas las ganancias', { reinvest: true }]] : []),
      ['Invertir una parte en algo nuevo', { from: liq.id, to: 'nueva', amt: r2(liq.amt * 0.1) }]];
    openSheet('Simular un movimiento', `
      <p class="lbl">Nada se mueve ni se registra: es solo una simulación.</p>
      <div class="chips" style="margin:12px 0">${presets.map(([l], i) => `<button class="chip" data-pz="${i}">${esc(l)}</button>`).join('')}</div>
      ${sel('Sale de', 'mf', src.map(i => [i.id, `${i.name} · ${fmt(i.amt)}`]), liq.id)}${sel('Va a', 'mt', [['', 'Se queda igual'], ['uso', 'Mi dinero personal (experiencias)'], ...p.items.filter(i => i.opt || i.id.startsWith('cash:')).map(i => [i.id, i.name]), ['nueva', 'Una inversión nueva (variable)']])}
      <div class="row2">${field('Monto', 'ma')}${field('Rendimiento supuesto de inversiones variables (%)', 'mv', '', 'inputmode="decimal" placeholder="Sin suponer"')}</div>
      <p class="err" id="me"></p><div id="mo"></div>`, sh => {
      let re = false;
      const draw = () => {
        const to = $('#mt', sh).value, amt = num($('#ma', sh).value), ops = re ? [{ reinvest: true }] : to && amt > 0 ? [{ from: $('#mf', sh).value, to, amt }] : [];
        const x = O.simulateMoves(S(), ops, { varPct: num($('#mv', sh).value) }), a = x.before, b = x.after;
        $('#me', sh).textContent = x.errs[0] || '';
        const row = (l, f) => `<tr><td>${l}</td><td>${f(a)}</td><td>${f(b)}</td></tr>`;
        const R3 = [['protegido', 'Con protección conocida'], ['sin_proteccion', 'Sin protección'], ['variable', 'Puede bajar de valor'], ['sin_dato', 'Protección sin indicar']];
        $('#mo', sh).innerHTML = x.errs.length ? '' : `<table class="t c3"><thead><tr><th></th><th>Hoy</th><th>Después</th></tr></thead><tbody>
          ${row('Rendimiento estimado al año', q => M(q.yearly))}${row('Disponible de inmediato', q => M(q.liquid))}${row('Para experiencias', q => (q.enjoy == null ? '—' : M(q.enjoy)))}
          ${row('Mayor concentración', q => (q.top ? `${Math.round(q.top.pct)}%<br><span class="small">${esc(q.top.name)}</span>` : '—'))}
          ${R3.filter(([k]) => a.risk[k] || b.risk[k]).map(([k, l]) => row(l, q => M(q.risk[k]))).join('')}
          ${a.future.map((_, i) => row(`Patrimonio en ${years(a.future[i].y)}`, q => M(q.future[i].v))).join('')}</tbody></table>
          ${b.breaks > 0 ? `<p class="note warn">Reduciría el dinero que proteges en ${M(b.breaks)}.</p>` : b.protected != null ? `<p class="note">El dinero que proteges (${M(b.protected)}) se conserva.</p>` : '<p class="note">Sin capital de referencia no se puede saber si toca tu capital.</p>'}
          ${b.out ? `<p class="small">${M(b.out)} saldrían a tu dinero personal.</p>` : ''}
          <p class="small">Rendimiento ${a.afterTax && b.afterTax ? 'después de ISR retenido' : 'antes de impuestos: falta el dato fiscal de alguna cuenta'}. ${b.noRate ? `${M(b.noRate)} no tienen tasa registrada y cuentan como 0.` : ''}</p>${more('Supuestos', notes(['Las tasas se mantienen; una promoción solo cuenta mientras está vigente.', ...b.notes], ''))}`;
      };
      const set = o => { re = !!o?.reinvest; $('#mt', sh).value = o?.to || ''; if (o?.to) { $('#mf', sh).value = o.from; $('#ma', sh).value = r2(o.amt); } else $('#ma', sh).value = ''; draw(); };
      $$('[data-pz]', sh).forEach(b => b.onclick = () => { $$('[data-pz]', sh).forEach(z => z.setAttribute('aria-pressed', z === b)); set(presets[+b.dataset.pz][1]); });
      sh.oninput = () => { if ($('#mo', sh)) { re = false; draw(); } }; draw();
    });
  }

  return { panel, planSection, bind, compareSheet, paramSheet, withdrawInfo: amtTx => R.checkWithdraw(S(), amtTx), distributable: () => R.distributable(S()) };
}
