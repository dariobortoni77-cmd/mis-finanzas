// Pantallas de tarjetas, cuentas y catálogo. Aquí no hay cálculos: se muestran los de tarjetas.js y cuentas.js.
// Nada se contrata, cancela ni mueve: son comparaciones y tú decides.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as T from './tarjetas.js';
import * as A from './cuentas.js';
import * as K from './catalogo.js';
import * as D from './dinero.js';

export function productsUI(ctx) {
  const { S, $, $$, esc, M, SM, num, openSheet, closeSheet, rerender, save, toast, acc, accSheet, compareSheet, ratesSheet, cats } = ctx;
  const { r2, todayStr, parseD } = C;
  const dY = d => (d ? parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const tx = x => esc(x).replace(/\b\d{4}-\d\d-\d\d\b/g, d => dY(d)).replace(/[−-]?\$\d[\d,]*(\.\d+)?/g, m => `<span class="m">${m}</span>`); // los montos también se ocultan en modo privado
  const kv = (l, v, cls = '') => `<div class="kv ${cls}"><span>${l}</span>${v}</div>`;
  const more = (t, html, open = false) => `<details class="more"${open ? ' open' : ''}><summary>${t}</summary>${html}</details>`;
  const field = (l, id, v, x = '') => `<label class="field"><span>${l}</span><input id="${id}" value="${esc(v ?? '')}" ${x || 'inputmode="decimal"'}></label>`;
  const sel = (l, id, opts, v) => `<label class="field"><span>${l}</span><select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const on = (sh, id, f) => { const b = $(id, sh); if (b) b.onclick = f; };
  const go = f => () => { closeSheet(); f(); };
  const p2 = n => (n == null ? '—' : (Math.round(n * 100) / 100).toLocaleString('es-MX') + '%');
  const list = l => l.map(x => `<p class="small">${tx(x)}</p>`).join('');
  const link = (u, t) => (u && /^https:\/\//i.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));
  const tri = (l, id, v, y = 'Sí', n = 'No') => sel(l, id, [['', 'No sé'], ['1', y], ['0', n]], v == null ? '' : v ? '1' : '0');
  const get3 = v => (v === '' ? null : v === '1');

  // ================= Sección en Plan =================
  function section() {
    const s = S(), n = T.cards(s).length, pend = K.pending(s).length;
    const it = (id, t, sub) => `<button class="item wrap" data-px="${id}"><span class="tx"><b>${t}</b><span>${sub}</span></span><span class="chev"></span></button>`;
    return `<div class="sec"><h2>Mi dinero</h2><div class="list">
      ${it('dinero', 'Qué puedo mejorar', 'Dinero sin rendir, tasas por vencer, comisiones y riesgos')}
      ${it('tarjetas', '¿Me conviene mi tarjeta?', n ? `${n === 1 ? '1 registrada' : n + ' registradas'} · conservar, cambiar o combinar` : 'Compara lo que te dejan contra lo que te cuestan')}
      ${it('pagar', '¿Con cuál pago?', 'La tarjeta que más te deja en una compra que ya ibas a hacer')}
      ${it('catalogo', 'Catálogo y fuentes', pend ? `${pend === 1 ? '1 dato por verificar' : pend + ' datos por verificar'}` : 'De dónde sale cada dato')}</div></div>`;
  }
  const bind = v => { const f = { dinero: mineSheet, tarjetas: cardsSheet, cuentas: moneySheet, pagar: paySheet, catalogo: sourcesSheet }; $$('[data-px]', v).forEach(b => b.onclick = () => f[b.dataset.px]()); };

  // ================= Mi dinero =================
  const CALM = { igual: ['Hoy no necesitas hacer nada', 'Con lo que tienes registrado, dejarlo como está es la mejor decisión.'], pendiente: ['Nada para hoy, pero falta información', 'Podría haber una mejora. Revisa abajo qué falta confirmar.'], oculto: ['Nada más para hoy', 'Tienes avisos que elegiste no ver. Están al final.'], vacio: ['Aún no hay nada que comparar', 'Registra tus cuentas y sus tasas para empezar.'] };
  function mineSheet() {
    const s = S(), r = D.myMoney(s), g = r.guard, open = { cuentas: moneySheet, tarjetas: cardsSheet, comparar: compareSheet }, items = [...r.hoy, ...r.vigilar, ...r.descartada, ...r.quiet];
    const money = x => { const b = x.benefit; if (!b) return ''; if (x.loses) return `<p class="act">${x.id === 'comisiones' ? 'Podrías evitar hasta' : x.first ? 'Te cuesta' : 'Podrías dejar de ganar'} ${M(b.monthly)} al mes · ${M(b.yearly)} al año</p>`;
      return `<p class="act">${b.yearly >= 0 ? `${{ confirmada: 'Ganarías', estimada: 'Podrías ganar' }[x.grade] || 'Quizá ganarías'} ${M(b.monthly)} más al mes · ${M(b.yearly)} al año${b.afterTax ? '' : ', antes de impuestos'}` : `Ganarías ${M(-b.monthly)} menos al mes, a cambio de menos riesgo`}</p>`; };
    const calc = x => { const b = x.benefit; if (!b || x.loses || x.id === 'tarjetas') return ''; return `<h4 class="h4">Cómo se calcula</h4>${kv('Rendimiento adicional en un año', SM(b.gross))}${kv('ISR estimado', b.tax == null ? '<span class="mut">Falta el dato</span>' : `<span>${SM(-b.tax)}</span>`)}${kv('Costo de moverlo, una vez', r.costSet ? M(-b.cost) : '<span class="mut">No indicado</span>')}${kv(b.afterTax ? 'Neto el primer año' : 'Antes de impuestos', SM(b.yearly), 'total')}<p class="small">El mensual es el promedio de ese primer año.</p>`; };
    const part = (h, l) => (l.length ? `<h4 class="h4">${h}</h4><ul class="pts">${l.map(q => `<li>${tx(q)}</li>`).join('')}</ul>` : '');
    const when = d => (d.old ? '<b>Dato vencido o sin fecha.</b> ' : '') + (d.at ? `Del ${esc(dY(d.at))}${d.until ? `; vigente hasta el ${esc(dY(d.until))}` : ''}. ` : '');
    const srcs = x => (x.data.length ? `<h4 class="h4">Origen y vigencia</h4>${x.data.map(d => `<p class="small"><b>${tx(d.what)}${d.value ? `: ${tx(d.value)}` : ''}.</b> ${when(d)}${d.url ? link(d.url, 'Ver fuente') : tx(d.src)}.</p>`).join('')}` : '');
    const row = x => { const i = items.indexOf(x), act = !x.loses && x.benefit && x.status !== 'descartada', full = `${calc(x)}${part('Requisitos', x.reqs)}${part('Riesgos, protección y costos', x.risks)}${x.lose.length ? part('Qué perderías', x.lose) : act ? part('Qué perderías', ['Nada que tengas registrado.']) : ''}${part('Lo que se supone', x.guess)}${srcs(x)}`;
      const note = x.change && !x.needs.length && (x.status === 'descartada' ? `<p class="small"><b>Qué lo cambiaría:</b> ${tx(x.change)}</p>` : `<p class="small">${tx(x.change)}</p>`) || '';
      return `<div class="scn"><p class="small">${esc(D.AREAS[x.area])} · <span class="grd ${x.grade}">${D.GRADES[x.grade]}</span></p><b>${tx(x.title)}</b><p>${tx(x.why)}</p>${money(x)}${part('Qué hacer', x.todo)}${part('Falta confirmar', x.needs)}${x.keepIt ? `<h4 class="h4">Si no cambias nada</h4><p class="small">${tx(x.keepIt)}</p>` : ''}${note}${full ? more('Riesgos, costos y origen de los datos', full) : ''}
        ${x.to || x.status !== 'descartada' && !x.first ? `<div class="lnks">${x.to ? `<button class="link" data-go="${x.to}">Ver el detalle</button>` : ''}${x.quiet ? `<button class="link" data-wake="${i}">Volver a mostrar</button>` : x.status !== 'descartada' && !x.first ? `<button class="link" data-hush="${i}">No mostrar por ahora</button>` : ''}</div>` : ''}</div>`; };
    const keep = [['Fondo de emergencia', g.emergencia], ['Para oportunidades', g.oportunidad], ['Compromisos', g.compromiso], ['Metas', g.metas], ['Reservado para disfrutar', g.disfrutar]].filter(q => q[1] > 0);
    openSheet('Mi dinero', `${r.total.n ? `<p class="lbl">Si haces lo de hoy, ${r.total.sure >= r.total.yearly - .01 ? 'ganarías' : 'podrías ganar'}</p><div class="mid">${SM(r.total.monthly)} al mes</div><p class="lbl">${SM(r.total.yearly)} al año, ${r.total.afterTax ? 'después de ISR estimado' : 'antes de impuestos: falta un dato'}${r.total.cost ? ' y del costo de moverlo' : ''}</p>${r.total.sure >= r.total.yearly - .01 ? '' : `<p class="small">${r.total.sure > 0 ? `${SM(r.total.sure)} al año tienen datos confirmados. Lo demás es` : 'Es'} una estimación: revisa qué falta confirmar en cada punto.</p>`}${r.later.map(q => `<p class="small">Aparte, ${q.grade === 'confirmada' ? '' : 'quizá '}${SM(q.monthly)} al mes a partir del ${esc(dY(q.from))}.</p>`).join('')}` : `<div class="ok"><b>${CALM[r.calm]?.[0] || 'Revisa estos puntos'}</b>${CALM[r.calm]?.[1] || 'Ninguno te haría ganar más, pero te conviene atenderlos.'}</div>`}
      ${r.hoy.length ? `<h3 class="h3">Para hoy</h3>${r.hoy.map(row).join('')}` : ''}
      ${r.vigilar.length ? `<h3 class="h3">Para vigilar</h3>${r.vigilar.map(row).join('')}` : ''}
      ${r.descartada.length ? more(`Mejor déjalo igual (${r.descartada.length})`, r.descartada.map(row).join('')) : ''}${r.quiet.length ? more(`Ocultos por ti (${r.quiet.length})`, r.quiet.map(row).join('')) : ''}
      <h3 class="h3">Lo que se respetó</h3>${keep.map(q => kv(q[0], M(q[1]))).join('')}${g.protegido != null ? kv('Capital protegido', M(g.protegido)) : ''}${kv('Límites de riesgo', `<span>${g.limits ? 'Aprobados' : 'Sin definir'}</span>`)}
      <p class="small">${g.emergencia > 0 ? 'Tu fondo y tus compromisos no se proponen a plazo ni en algo que pueda bajar.' : R.cfg(s, 'liquidKeep') === 0 ? 'Elegiste que no necesitas dejar una parte disponible.' : R.cfg(s, 'liquidKeep') != null ? `Elegiste mantener ${M(R.cfg(s, 'liquidKeep'))} disponibles: eso no se propone a plazo.` : 'No has definido tu fondo de emergencia: por eso no se propone nada a plazo.'} Solo se sugieren lugares con seguro de depósito o respaldo del gobierno.</p>
      <div class="btns" style="margin-top:14px"><button class="btn sec2" id="dc">Cuentas y dónde está mi dinero</button><button class="btn sec2" id="dp">Comparar instrumentos</button><button class="btn sec2" id="da">Costo de mover y mínimo</button></div>
      <p class="edu">Solo se suman mejoras sobre dinero distinto y con datos vigentes. Son estimaciones con las tasas que registraste, si no cambian. La app no mueve dinero.</p>`, sh => {
      on(sh, '#dc', go(moneySheet)); on(sh, '#dp', go(compareSheet)); on(sh, '#da', go(costSheet)); $$('[data-go]', sh).forEach(b => b.onclick = go(open[b.dataset.go]));
      $$('[data-hush]', sh).forEach(b => b.onclick = () => { const x = items[+b.dataset.hush]; D.snooze(S(), x); closeSheet(); rerender(); mineSheet(); toast('Oculto. Vuelve si cambia o en 90 días', () => { D.wake(S(), x.id); closeSheet(); rerender(); mineSheet(); }); });
      $$('[data-wake]', sh).forEach(b => b.onclick = () => { D.wake(S(), items[+b.dataset.wake].id); closeSheet(); rerender(); mineSheet(); });
    });
  }
  function costSheet() {
    const s = S();
    openSheet('Costo de mover y mínimo', `${field('Lo que te cuesta cada transferencia ($)', 'dm', R.cfg(s, 'moveCost'), 'inputmode="decimal" placeholder="0 si no te cobran"')}${field('Solo cambiaría por más de ($ al mes)', 'dg', R.cfg(s, 'minGain'), 'inputmode="decimal" placeholder="Sin mínimo"')}<p class="small">El mínimo también lo usan tus cuentas y tarjetas.</p><p class="err" id="de"></p><div class="btns" style="margin-top:12px"><button class="btn" id="dx">Guardar</button></div>`, sh => on(sh, '#dx', () => {
      const a = num($('#dm', sh).value), b = num($('#dg', sh).value); if (a < 0 || b < 0) return $('#de', sh).textContent = 'No puede ser negativo.'; R.setCfg(S(), 'moveCost', a); R.setCfg(S(), 'minGain', b); closeSheet(); rerender(); mineSheet();
    }));
  }

  // ================= Tarjetas: veredicto =================
  const PLAN = { hoy: 'Como las usas hoy', varias: 'Varias', mejor_uso: 'Las tuyas, mejor usadas', una: 'Una sola', dos: 'Dos', tres: 'Tres' };
  const planName = p => (p.id === 'hoy' || p.id === 'mejor_uso' ? PLAN[p.id] : p.used.map(r => r.card.name).join(' + '));
  function cardsSheet() {
    const s = S(), r = T.compareCards(s), all = T.cards(s), h = r.habits, pick = r.pick;
    const cardRow = q => `<div class="scn"><b>${esc(q.card.name)}${q.isNew ? ' <span class="pill">Nueva</span>' : ''}</b>
      ${q.role === 'dejar' ? `<p class="act">Dejarla ahorra ${M(q.saves)} al año</p>` : `
      <p class="act">${q.missing.length ? `Falta ${esc(q.missing.join(' y '))}` : `Te deja ${SM(q.net)} al año · ${SM(q.monthly)} al mes`}</p>
      ${q.role === 'usar' ? '' : `<p class="small">${q.role === 'pendiente' ? 'Se queda: aún tiene saldo o meses por pagar.' : 'Puedes guardarla sin usarla: no te cuesta.'}</p>`}
      ${q.missing.length ? '' : more('De dónde sale', `${kv(`Recompensas sobre ${tx(T.pesos(q.spend))} de gasto al año`, M(q.rewards))}${q.benefits ? kv('Beneficios que sí usas', M(q.benefits)) : ''}${q.feeFull ? kv(q.waived ? 'Anualidad: no te la cobran' : 'Anualidad con IVA', M(-q.fee)) : ''}${q.other ? kv('Otras comisiones', M(-q.other)) : ''}${q.interest ? kv('Intereses con IVA', M(-q.interest)) : ''}${kv('Neto al año', SM(q.net), 'total')}
        ${q.isNew && q.card.firstFree && q.fee ? kv('El primer año, sin anualidad', SM(r2(q.net + q.fee))) : ''}${q.isNew && q.card.welcome ? `<p class="small">Bono de bienvenida de ${M(q.card.welcome)}${q.card.welcomeReq ? `: ${esc(q.card.welcomeReq)}` : ''}. No se suma: es una sola vez.</p>` : ''}${list(q.notes)}`)}`}</div>`;
    const head = `<div class="mid" style="font-size:24px">${esc(T.VERDICTS[r.verdict])}</div>${r.verdict === 'confirmar' ? `<p class="lbl">${esc(T.VERDICTS[r.change])}.</p>` : ''}`;
    let body = '';
    if (r.current) {
      const best = pick !== r.current && !['falta_informacion', 'primero_deuda'].includes(r.verdict);
      const map = best ? Object.entries(pick.map).reduce((m, [c, id]) => { (m[id] ||= []).push(c); return m; }, {}) : {};
      const st = r.incomplete || r.verdict === 'falta_informacion' ? null : T.stress(r, best ? pick : r.current);
      body = `<div style="margin-top:12px">${kv('Hoy te dejan', r.incomplete ? '<span class="warn">Falta información</span>' : `<span>${SM(r.current.net)} al año</span>`)}${best ? `${kv('Con el cambio', `<span>${SM(pick.net)} al año</span>`)}${kv('Diferencia', `<span>${SM(pick.diffMonthly)} al mes · ${SM(pick.diff)} al año</span>`, 'total')}` : ''}</div>
        ${r.confirm.length && best ? `<div class="note warn"><b>Antes de decidir</b>${list(r.confirm)}</div>` : ''}${r.confirm.length && !best ? more(`Datos por confirmar (${r.confirm.length})`, list(r.confirm), r.verdict === 'por_confirmar') : ''}
        ${r.reasons.length ? `<div class="edu">${r.reasons.map(x => `<p>${tx(x)}</p>`).join('')}</div>` : ''}
        ${best ? `${pick.used.length > 1 ? `<h3 class="h3">Con cuál pagar</h3>${pick.used.map(u => kv(esc(u.card.name), `<span>${esc((map[u.card.id] || []).join(', ') || '—')}</span>`)).join('')}` : ''}<h3 class="h3">Lo recomendado</h3>${pick.rows.map(cardRow).join('')}` : `<h3 class="h3">Tus tarjetas hoy</h3>${r.current.rows.map(cardRow).join('') || '<p class="note">Aún no registras las condiciones de tus tarjetas.</p>'}`}
        ${st && (st.rows.length || st.limits.length) ? `<h3 class="h3">Cuándo dejaría de convenir</h3>${st.rows.map(q => kv(tx(q.label), `<span class="${q.ok ? '' : 'neg'}">${q.ok ? `${best ? 'Aún ganas' : 'Aún te dejan'} ${M(q.diff)}` : q.diff < 0 ? `${best ? 'Pierdes' : 'Te cuestan'} ${M(-q.diff)}` : 'Ya no ganas nada'}</span>`)).join('')}
          ${st.limits.map(l => `<p class="small">${l.id === 'punto' ? `Si el valor del punto baja ${p2(l.pct)}, ${best ? 'la ventaja desaparece' : 'dejan de compensar'}: ${l.cards.map(c => `${esc(c.name)} de <span class="m">$${c.now}</span> a <span class="m">$${c.value}</span>`).join(', ')}.` : `Con ${M(l.balance)} financiados todo el año en ${esc(l.name)}, los intereses se comen ${best ? 'toda la ventaja' : 'lo que te dejan'}.`}</p>`).join('')}` : ''}
        ${r.incomplete ? '' : more('Todas las alternativas', `<table class="t c3"><thead><tr><th>Opción</th><th>Al año</th><th>Contra hoy</th></tr></thead><tbody>${r.plans.slice().sort((a, b) => b.net - a.net).map(p => `<tr><td>${esc(planName(p))}</td><td>${SM(p.net)}</td><td>${p === r.current ? '—' : SM(p.diff)}</td></tr>`).join('')}</tbody></table><p class="small">Incluye anualidades de las que conservas. Entre dos opciones parecidas se prefiere la más sencilla.</p>`)}`;
    } else body = `<div class="edu">${r.reasons.map(x => `<p>${tx(x)}</p>`).join('')}</div>`;
    openSheet('Tus tarjetas', `${head}${body}
      ${r.skipped.length ? more(`No se consideraron (${r.skipped.length})`, r.skipped.map(q => kv(esc(q.card.name), `<span class="small">${tx(q.why)}</span>`)).join('')) : ''}
      <h3 class="h3">Registradas</h3><div class="list">
        ${r.unknown.map(u => `<button class="item wrap" data-u="${esc(u.id)}"><span class="tx"><b>${esc(u.name)}</b><span class="warn">Faltan sus condiciones</span></span><span class="chev"></span></button>`).join('')}
        ${all.map(c => { const m = T.evalCard(c, [{}]).missing; return `<button class="item wrap" data-c="${esc(c.id)}"><span class="tx"><b>${esc(c.name)}${c.acc ? ' <span class="pill">Tuya</span>' : ''}</b><span>${m.length ? `<span class="warn">Falta ${esc(m.join(' y '))}</span>` : T.isStale(s, c) ? '<span class="warn">Verifica que siga vigente</span>' : `Verificada el ${esc(dY(c.verified))}`}</span></span><span class="chev"></span></button>`; }).join('')}
      </div>${all.length || r.unknown.length ? '' : '<p class="note">Empieza por las que ya tienes y agrega una que te interese.</p>'}
      <div class="btns" style="margin-top:14px"><button class="btn" id="cn">Agregar tarjeta</button>${all.length ? '<button class="btn sec2" id="cb">¿Desde qué gasto conviene?</button>' : ''}<button class="btn sec2" id="ch">Tus gastos y supuestos</button></div>
      <p class="edu">${h.n ? (h.manual ? 'Calculado con el gasto que escribiste.' : `Calculado con ${h.n === 1 ? 'tu último mes completo' : `tus últimos ${h.n} meses completos`}: ${tx(T.pesos(h.monthly))} al mes.`) : ''} Las recompensas solo valen si ya ibas a gastar ese dinero y pagas el total cada mes.</p>`, sh => {
      $$('[data-c]', sh).forEach(b => b.onclick = go(() => cardSheet(T.cards(S()).find(c => c.id === b.dataset.c))));
      $$('[data-u]', sh).forEach(b => b.onclick = go(() => { const a = acc(b.dataset.u); cardSheet({ acc: a.id, name: a.name, inst: a.inst }); }));
      on(sh, '#cn', go(() => cardSheet({}))); on(sh, '#ch', go(habitSheet)); on(sh, '#cb', go(() => evenSheet()));
    });
  }

  // ================= Condiciones de una tarjeta =================
  function cardSheet(c0, back = cardsSheet) {
    const s = S(), isNew = !c0.id; let d = { ...T.normalizeCard(c0), id: c0.id };
    if (isNew && !c0.verified) d.verified = todayStr();
    let fee0 = d.fee; // si cambias estos datos a mano, dejan de ser los de la fuente anterior
    const draw = () => {
      const pts = d.reward === 'puntos', unit = pts ? 'puntos por cada $100' : '% de la compra', cu = pts ? 'puntos' : '$', mine = s.accounts.filter(a => ['credito', 'debito'].includes(a.type) && !a.archived && (a.id === d.acc || !T.cards(s).some(c => c.acc === a.id)));
      const chip = (g, c, k) => `<button type="button" class="chip" data-${g}="${esc(c)}"${k != null ? ` data-k="${k}"` : ''} aria-pressed="${g === 'x' ? d.exclude.includes(c) : d.rules[k].cats.includes(c)}">${esc(c)}</button>`;
      openSheet(isNew ? 'Nueva tarjeta' : d.name, `
        ${isNew && !d.acc ? `<label class="field"><span>Buscar en el comparativo oficial de Banxico (opcional)</span><input id="bq" placeholder="Nombre de la tarjeta" autocomplete="off"></label><div id="bo"></div>` : ''}
        ${field('Nombre', 'cn', d.name, 'placeholder="Como aparece en su folleto"')}
        <div class="row2">${field('Institución', 'ci', d.inst, 'placeholder="Banco"')}${sel('Tipo', 'ck', Object.entries(T.KINDS), d.kind)}</div>
        ${sel('¿Ya la tienes?', 'ca', [['', 'No, solo la estoy evaluando'], ...mine.map(a => [a.id, `Sí: ${a.name}`])], d.acc)}
        <h3 class="h3">Recompensas</h3>
        ${sel('Qué da', 'cr', [['', 'No lo sé'], ...Object.entries(T.REWARDS)], d.reward)}
        ${d.reward && d.reward !== 'ninguna' ? `<div class="row2">${field(`Normal (${unit})`, 'cb', d.base)}${pts ? field('Un punto vale ($)', 'cv', d.pointValue, 'inputmode="decimal" placeholder="Ej. 0.10"') : field('Cuánto usas de verdad (%)', 'cs', d.useShare, 'inputmode="decimal" placeholder="100"')}</div>
        ${pts ? `${field('Cuántos puntos usas de verdad (%)', 'cs', d.useShare, 'inputmode="decimal" placeholder="100"')}<p class="small">Para saber cuánto vale: divide el precio en pesos de algo que sí canjearías entre los puntos que pide.</p>` : ''}
        ${d.rules.map((r, k) => `<div class="scn"><b>Categoría bonificada</b><div class="row2" style="margin-top:8px">${field(`Recompensa total (${unit})`, `r${k}r`, r.rate)}${field('Vigente hasta', `r${k}u`, r.until, 'type="date"')}</div>
          <div class="chips" style="margin-bottom:12px">${cats().map(c => chip('r', c, k)).join('')}</div>
          <div class="row2">${field(`Tope de recompensa al mes (${cu})`, `r${k}c`, r.capUnits, 'inputmode="decimal" placeholder="Sin tope"')}${field('Tope de gasto al mes ($)', `r${k}s`, r.capSpend, 'inputmode="decimal" placeholder="Sin tope"')}</div>
          ${sel('Arriba del tope', `r${k}o`, [['', 'No lo sé'], ...Object.entries(T.OVERS)], r.over)}<button type="button" class="link" data-rx="${k}">Quitar</button></div>`).join('')}
        <button type="button" class="link" id="cra">Agregar categoría bonificada</button>
        ${more('Topes, exclusiones y vencimiento', `<div class="row2">${field(`Tope total al mes (${cu})`, 'cm', d.capMonth, 'inputmode="decimal" placeholder="Sin tope"')}${field(`Tope total al año (${cu})`, 'cy', d.capYear, 'inputmode="decimal" placeholder="Sin tope"')}</div>
          <div class="row2">${field('Compra mínima al mes para ganar ($)', 'cmm', d.minMonth)}${tri('¿Da recompensas a meses?', 'cmsi', d.msiEarn)}</div>
          <div class="row2">${field(`Mínimo para canjear (${cu})`, 'cmr', d.minRedeem)}${field('Vencen en (meses)', 'cex', d.expiry, 'inputmode="numeric" placeholder="No vencen"')}</div>
          <p class="lbl" style="margin-bottom:8px">No dan recompensa:</p><div class="chips">${cats().map(c => chip('x', c)).join('')}</div>`, !!(d.capMonth || d.capYear || d.minMonth || d.minRedeem || d.expiry || d.exclude.length))}` : ''}
        <h3 class="h3">Lo que cuesta</h3>
        <div class="row2">${field('Anualidad o comisión ($, 0 si no cobra)', 'cf', d.fee)}${sel('Se cobra', 'cfp', [['anual', 'Cada año'], ['mensual', 'Cada mes']], d.feePer)}</div>
        ${tri('¿Ese monto ya incluye IVA?', 'cfi', d.feeIva, 'Sí, ya lo incluye', 'No, es más IVA')}
        ${sel('¿Se puede evitar?', 'cw', [['', 'No o no lo sé'], ['gasto', 'Sí, llegando a cierto gasto'], ['requisito', 'Sí, cumpliendo otra condición']], d.waive?.type)}
        ${d.waive?.type === 'gasto' ? field(`Gasto necesario ${d.feePer === 'mensual' ? 'al mes' : 'al año'} ($)`, 'cwa', d.waive.amt) : d.waive?.type === 'requisito' ? `${field('Condición', 'cwt', d.waive.text, 'placeholder="Ej. recibir tu nómina ahí"')}${tri('¿La cumples?', 'cwo', d.waive.ok)}` : ''}
        ${more('Intereses y otras comisiones', `<div class="row2">${field('Tasa de interés anual (%)', 'crt', d.rate)}${field('CAT (%)', 'cct', d.cat)}</div>${field('Otras comisiones que sí pagas al año ($)', 'cof', d.otherFees)}${d.acc && d.kind === 'credito' ? field('Saldo que financias normalmente ($, 0 si pagas el total)', 'cca', d.carry) : ''}<p class="small">Si pagas el total cada mes, la tasa y el CAT casi no te afectan.</p>`, !!(d.rate || d.carry))}
        ${more(`Beneficios (${d.benefits.length})`, `<p class="small">Pon lo que hoy sí pagarías por tenerlos, no su precio de lista. Solo cuentan los que marques como usados.</p>${d.benefits.map((b, k) => `<div class="scn"><div class="row2">${field('Beneficio', `b${k}n`, b.name, 'type="text"')}${field('Valor al año ($)', `b${k}v`, b.value)}</div>${tri('¿Lo usas o usarías?', `b${k}u`, b.used)}<button type="button" class="link" data-bx="${k}">Quitar</button></div>`).join('')}<button type="button" class="link" id="cba">Agregar beneficio</button>`, d.benefits.length > 0)}
        ${more('Requisitos, vigencia y promociones de entrada', `${field('Requisitos', 'crq', d.reqs, 'placeholder="Ej. ingreso mínimo, historial"')}${d.acc ? '' : tri('¿Los cumples?', 'cro', d.reqOk)}${field('Condiciones vigentes hasta', 'cun', d.until, 'type="date"')}
          ${d.acc ? '' : `<label class="toggle"><span>Primer año sin anualidad</span><input type="checkbox" class="sw" id="cff" ${d.firstFree ? 'checked' : ''}></label><div class="row2" style="margin-top:12px">${field('Bono de bienvenida ($)', 'cwl', d.welcome)}${field('Qué piden para el bono', 'cwr', d.welcomeReq, 'type="text"')}</div>`}`, !!(d.reqs || d.until))}
        <h3 class="h3">Fuente</h3>
        <div class="row2">${field('Enlace oficial', 'cu', d.url, 'placeholder="https://" inputmode="url"')}${field(d.feeAt ? 'Recompensas verificadas el' : 'Verificada el', 'cvd', d.verified, `type="date" max="${todayStr()}"`)}</div>
        ${d.feeAt || d.feeUndated ? `<p class="small">Anualidad y costos: ${d.feeAt ? `datos al ${esc(dY(d.feeAt))}${d.feeUrl ? ` · ${link(d.feeUrl, 'fuente')}` : ''}` : 'sin fecha de verificación'}.${d.feeAt && T.staleParts(s, d).some(p => p.at === d.feeAt) ? ' Son históricos: sirven de referencia, no para decidir.' : ''}</p><label class="toggle"><span>Ya confirmé la anualidad con el banco</span><input type="checkbox" class="sw" id="cfn"></label>` : ''}
        ${d.note ? `<p class="small">${esc(d.note)}</p>` : ''}${c0.hist?.length ? more(`Condiciones anteriores (${c0.hist.length})`, c0.hist.slice().reverse().map(h => `<p class="small"><b>Hasta el ${esc(dY(h.until))}</b></p>${Object.entries(h.was).map(([k, v]) => kv(esc(K.LABELS[k] || k), `<span class="small">${tx(K.show(k, v))}</span>`)).join('')}`).join('') + '<p class="small">Solo para consultar: no se usan en ningún cálculo.</p>') : ''}
        <p class="err" id="ce"></p><div class="btns"><button class="btn" id="cx">Guardar</button>${isNew ? '' : '<button class="btn danger" id="cdel">Eliminar condiciones</button>'}</div>`, mount);
    };
    const read = sh => {
      const v = (id, f = x => x) => { const e = $('#' + id, sh); return e ? f(e.value.trim()) : undefined; }, t = id => v(id, x => x || null), n = id => v(id, num), b = id => v(id, get3);
      const set = (k, x) => { if (x !== undefined) d[k] = x; };
      set('name', t('cn')); set('inst', t('ci')); set('kind', t('ck')); set('acc', t('ca')); set('reward', t('cr')); set('base', n('cb')); set('pointValue', n('cv')); set('useShare', n('cs'));
      set('capMonth', n('cm')); set('capYear', n('cy')); set('minMonth', n('cmm')); set('msiEarn', b('cmsi')); set('minRedeem', n('cmr')); set('expiry', n('cex'));
      set('fee', n('cf')); set('feePer', t('cfp')); set('feeIva', b('cfi')); set('rate', n('crt')); set('cat', n('cct')); set('otherFees', n('cof')); set('carry', n('cca')); set('reqs', t('crq')); set('reqOk', b('cro')); set('until', t('cun')); set('welcome', n('cwl')); set('welcomeReq', t('cwr')); set('url', t('cu')); set('verified', t('cvd'));
      if ((d.feeAt || d.feeUndated) && (d.fee !== fee0 || $('#cfn', sh)?.checked)) { d.feeAt = d.verified === todayStr() ? null : todayStr(); d.feeUrl = null; d.feeUndated = false; }
      const ff = $('#cff', sh); if (ff) d.firstFree = ff.checked;
      const w = t('cw'); d.waive = w ? { type: w, amt: n('cwa') ?? (d.waive?.type === w ? d.waive.amt : null), text: t('cwt') ?? (d.waive?.type === w ? d.waive.text : null), ok: $('#cwo', sh) ? b('cwo') : d.waive?.type === w ? d.waive.ok : null } : null;
      d.rules.forEach((r, k) => { if ($(`#r${k}r`, sh)) Object.assign(r, { rate: n(`r${k}r`), until: t(`r${k}u`), capUnits: n(`r${k}c`), capSpend: n(`r${k}s`), over: t(`r${k}o`) }); });
      d.benefits.forEach((x, k) => { if ($(`#b${k}n`, sh)) Object.assign(x, { name: v(`b${k}n`), value: n(`b${k}v`), used: b(`b${k}u`) }); });
    };
    const again = sh => { const box = $('#sheet'), y = box.scrollTop, open = $$('details', sh).map(x => x.open); read(sh); draw(); $$('details', box).forEach((x, i) => { if (open[i]) x.open = true; }); box.scrollTop = y; };
    const mount = sh => {
      for (const id of ['#cr', '#cw', '#cfp', '#ca']) $(id, sh).onchange = () => again(sh);
      $$('[data-r]', sh).forEach(b => b.onclick = () => { const r = d.rules[+b.dataset.k], c = b.dataset.r, i = r.cats.indexOf(c); i < 0 ? r.cats.push(c) : r.cats.splice(i, 1); b.setAttribute('aria-pressed', i < 0); });
      $$('[data-x].chip', sh).forEach(b => b.onclick = () => { const c = b.dataset.x, i = d.exclude.indexOf(c); i < 0 ? d.exclude.push(c) : d.exclude.splice(i, 1); b.setAttribute('aria-pressed', i < 0); });
      $$('[data-rx]', sh).forEach(b => b.onclick = () => { read(sh); d.rules.splice(+b.dataset.rx, 1); draw(); }); $$('[data-bx]', sh).forEach(b => b.onclick = () => { read(sh); d.benefits.splice(+b.dataset.bx, 1); draw(); });
      on(sh, '#cra', () => { d.rules.push({ cats: [], rate: null, capUnits: null, capSpend: null, over: null, until: null }); again(sh); });
      on(sh, '#cba', () => { read(sh); d.benefits.push({ name: '', value: null, used: null }); const y = $('#sheet').scrollTop; draw(); $('#sheet').scrollTop = y; });
      const q = $('#bq', sh);
      if (q) q.oninput = async () => {
        const o = $('#bo', sh);
        try {
          const cat = await K.banxico(), l = K.search(cat, q.value);
          o.innerHTML = q.value.trim().length < 2 ? '' : l.length ? `<div class="list" style="margin-bottom:14px">${l.map((c, i) => `<button type="button" class="item wrap" data-b="${i}"><span class="tx"><b>${esc(c.name)}</b><span>${esc(c.segment)} · anualidad $${esc(c.fee.toLocaleString('es-MX'))} · CAT ${esc(c.cat)}%</span></span></button>`).join('')}</div>` : '<p class="small" style="margin-bottom:12px">No está en el comparativo. Captura los datos de su folleto.</p>';
          $$('[data-b]', o).forEach(b => b.onclick = () => { read(sh); d = { ...d, ...K.fromBanxico(l[+b.dataset.b], cat) }; fee0 = d.fee; draw(); });
        } catch (e) { o.innerHTML = '<p class="small" style="margin-bottom:12px">No se pudo abrir el comparativo. Puedes capturar los datos a mano.</p>'; }
      };
      on(sh, '#cx', () => { read(sh); const r = T.saveCard(S(), d, d.id); if (r.errs.length) return $('#ce', sh).textContent = r.errs[0]; closeSheet(); rerender(); back(); toast('Tarjeta guardada'); });
      on(sh, '#cdel', () => { const id = d.id, old = (S().wealth.cards || []).find(c => c.id === id); T.removeCard(S(), id); closeSheet(); rerender(); toast('Condiciones eliminadas', () => { S().wealth.cards = S().wealth.cards.map(c => (c.id === id ? { ...old, upd: Date.now() + 1 } : c)); rerender(); }); });
    };
    draw();
  }

  // ================= Desde qué gasto conviene =================
  function evenSheet(a0, b0) {
    const s = S(), l = T.cards(s).filter(c => !T.evalCard(c, [{}]).missing.length), h = T.habits(s);
    if (!l.length || !h.n) return openSheet('Punto de equilibrio', '<p class="note">Se necesita al menos una tarjeta con sus datos completos y un mes de gastos.</p>');
    const own = l.find(c => c.acc), a = l.find(c => c.id === a0) || l.find(c => !c.acc) || l[0], b = b0 === undefined ? (own && own.id !== a.id ? own.id : '') : b0;
    openSheet('Punto de equilibrio', `${sel('Esta tarjeta', 'ea', l.map(c => [c.id, c.name]), a.id)}${sel('Contra', 'eb', [['', 'No usar ninguna'], ...l.map(c => [c.id, c.name])], b)}<div id="eo"></div>
      <p class="edu">Supone tu misma mezcla de categorías y que todo se paga con esa tarjeta. No es una meta de gasto: gastar más para ganar recompensas te deja con menos dinero.</p>`, sh => {
      const show = () => {
        const x = l.find(c => c.id === $('#ea', sh).value), y = l.find(c => c.id === $('#eb', sh).value) || null, r = T.breakEven(x, y, h.months.map(m => m.all), { iva: T.ivaOf(s) }), n = y ? y.name : 'no usar ninguna';
        $('#eo', sh).innerHTML = x === y ? '<p class="note">Elige dos distintas.</p>' : `${kv('Tu gasto al año', M(r.yearly))}${kv('Con ese gasto', `<span>${r.now > 0 ? `Ganas ${M(r.now)}` : r.now < 0 ? `Pierdes ${M(-r.now)}` : 'Da igual'}</span>`, 'total')}
          ${r.cross.map(c => `<p class="note">${c.dir === 'gana' ? 'Empieza a convenir' : 'Deja de convenir'} desde ${M(c.spend)} al año (${M(r2(c.spend / 12))} al mes).</p>`).join('') || `<p class="note">${r.now > 0 ? `Conviene más que ${esc(n)} con cualquier gasto.` : r.now < 0 ? `No conviene más que ${esc(n)} ni con 20 veces tu gasto.` : 'Son equivalentes.'}</p>`}`;
      };
      $('#ea', sh).onchange = $('#eb', sh).onchange = show; show();
    });
  }

  // ================= Tus gastos y supuestos =================
  function habitSheet() {
    const s = S(), man = R.cfg(s, 'cardHabits'), base = R.cfg(s, 'cardBase', 'tarjeta'), h = T.habits(s), auto = T.habits(s, { manual: null });
    openSheet('Tus gastos y supuestos', `
      ${sel('Qué gasto comparar', 'hb', [['tarjeta', 'Solo lo que ya pago con tarjeta'], ['todo', 'También lo que pago con débito y efectivo'], ['mano', 'Lo escribo yo']], man ? 'mano' : base)}
      <div id="ho"></div>
      ${sel('¿Pagas el total de tus tarjetas cada mes?', 'hp', [['', 'Sin responder'], ['1', 'Sí, siempre'], ['0', 'No siempre']], R.cfg(s, 'payFull') == null ? '' : R.cfg(s, 'payFull') ? '1' : '0')}
      ${field('Solo cambiaría por más de ($ al mes)', 'hm', R.cfg(s, 'minGain'), 'inputmode="decimal" placeholder="Sin mínimo"')}<p class="small">Este mínimo también lo usan tus cuentas y oportunidades.</p>
      <div class="row2" style="margin-top:12px">${field('IVA (%)', 'hi', R.cfg(s, 'iva'), `inputmode="decimal" placeholder="${T.IVA}"`)}${field('Pedir verificar cada (días)', 'hs', R.cfg(s, 'cardStale'), `inputmode="numeric" placeholder="${T.STALE_CARD}"`)}</div>
      <p class="err" id="he"></p><div class="btns"><button class="btn" id="hx">Guardar</button></div>`, sh => {
      let skip = (R.cfg(s, 'cardSkip', []) || []).slice();
      const show = () => {
        const k = $('#hb', sh).value, x = k === 'mano' ? null : T.habits(s, { base: k, skip: [], manual: null });
        $('#ho', sh).innerHTML = k === 'mano' ? `<p class="lbl" style="margin-bottom:10px">Cuánto gastas al mes con tarjeta en cada categoría:</p>${cats().map((c, i) => field(esc(c), 'hc' + i, man?.[c] ?? (auto.cats.find(q => q.cat === c)?.monthly || '')))
          .reduce((a, f, i) => a + (i % 2 ? f + '</div>' : '<div class="row2">' + f), '') + (cats().length % 2 ? '<span></span></div>' : '')}`
          : x.n ? `<p class="lbl">${x.n === 1 ? 'Último mes completo' : `Promedio de ${x.n} meses completos`}: ${M(x.monthly)} al mes</p>${x.cats.slice(0, 8).map(c => kv(esc(c.cat), M(c.monthly))).join('')}${x.msi ? `<p class="small">Incluye ${M(x.msi)} al mes en compras a meses.</p>` : ''}
            ${k === 'todo' ? `<p class="lbl" style="margin:12px 0 8px">No los pagaría con tarjeta (no aceptan o cobran más):</p><div class="chips" style="margin-bottom:14px">${x.cats.map(c => `<button type="button" class="chip" data-s="${esc(c.cat)}" aria-pressed="${skip.includes(c.cat)}">${esc(c.cat)}</button>`).join('')}</div>` : '<div style="height:14px"></div>'}` : '<p class="note" style="margin-bottom:14px">Aún no hay un mes completo de gastos aquí. Puedes escribirlos.</p>';
        $$('[data-s]', sh).forEach(b => b.onclick = () => { const c = b.dataset.s, i = skip.indexOf(c); i < 0 ? skip.push(c) : skip.splice(i, 1); b.setAttribute('aria-pressed', i < 0); });
      };
      $('#hb', sh).onchange = show; show();
      on(sh, '#hx', () => {
        const k = $('#hb', sh).value, v = id => num($(id, sh).value), m = v('#hm'), i = v('#hi'), d = v('#hs');
        if (m < 0 || i < 0 || i > 100 || (d != null && d < 1)) return $('#he', sh).textContent = 'Revisa los valores: hay uno fuera de rango.';
        const put = (key, x) => { if (JSON.stringify(R.cfg(S(), key)) !== JSON.stringify(x)) R.setCfg(S(), key, x); };
        if (k === 'mano') { const o = Object.fromEntries(cats().map((c, j) => [c, num($('#hc' + j, sh).value)]).filter(([, x]) => x > 0)); if (!Object.keys(o).length) return $('#he', sh).textContent = 'Escribe cuánto gastas en al menos una categoría.'; put('cardHabits', o); }
        else { put('cardHabits', null); put('cardBase', k); put('cardSkip', skip); }
        const p = $('#hp', sh).value; put('payFull', get3(p)); put('minGain', m); put('iva', i); put('cardStale', d);
        closeSheet(); rerender(); cardsSheet();
      });
    });
  }

  // ================= ¿Con cuál pago? =================
  function paySheet() {
    const own = T.cards(S()).filter(c => c.acc);
    if (!own.length) return openSheet('¿Con cuál pago?', '<p class="note">Registra las condiciones de tus tarjetas para comparar.</p><div class="btns" style="margin-top:12px"><button class="btn" id="pn">Ver mis tarjetas</button></div>', sh => on(sh, '#pn', go(cardsSheet)));
    openSheet('¿Con cuál pago?', `<div class="row2">${sel('Categoría', 'pc', cats().map(c => [c, c]))}${field('Monto', 'pa', 1000)}</div><label class="toggle"><span>A meses sin intereses</span><input type="checkbox" class="sw" id="pm"></label><div id="po"></div>
      <p class="edu">Solo para algo que ya ibas a comprar. Cuenta lo que ya registraste este mes en cada tope; el banco puede medirlo por fecha de corte.</p>`, sh => {
      const show = () => {
        const amt = num($('#pa', sh).value); if (!(amt > 0)) return $('#po', sh).innerHTML = '<p class="note">Escribe el monto.</p>';
        const l = T.bestFor(S(), { cat: $('#pc', sh).value, amt, msi: $('#pm', sh).checked });
        $('#po', sh).innerHTML = l.map((r, i) => `<div class="scn${r.avoid ? ' off' : ''}"><div class="lnk"><b>${esc(r.card.name)}${i === 0 && !r.avoid && r.value > 0 && !(l[1]?.value === r.value) ? ` <span class="pill">${l.some(q => q.stale || (q.value == null && !q.avoid)) ? 'Quizá la que más da' : 'La que más da'}</span>` : ''}</b><span>${r.value == null ? '—' : M(r.value)}</span></div>
          <p class="small">${r.value == null ? 'Faltan datos de sus recompensas.' : `${p2(r.value / amt * 100)} de regreso`}${r.payBy ? ` · la pagas hasta el ${esc(dY(r.payBy))}` : ''}</p>${list(r.notes)}</div>`).join('');
      };
      sh.oninput = () => { if ($('#po', sh)) show(); }; show();
    });
  }

  // ================= Cuentas y ahorro =================
  function moneySheet() {
    const s = S(), r = A.review(s), last = x => (x.termDays ? `${x.termDays} días a plazo` : 'disponible');
    const pool = p => {
      const best = p.pick && p.pick !== p.now;
      return `<h3 class="h3">${esc(A.POOLS[p.block])}</h3>${p.amount ? `<p class="lbl">${M(p.amount)}</p>` : ''}<div class="scn"><b>${esc(A.VERDICTS[p.verdict])}</b>${p.verdict === 'confirmar' ? `<p class="small">${esc(A.VERDICTS[p.change])}.</p>` : ''}
        ${best ? `<p class="act">${p.pick.yearly >= 0 ? `Dejaría ${M(p.pick.monthly)} más al mes · ${M(p.pick.yearly)} al año` : `Dejaría ${M(-p.pick.monthly)} menos al mes, a cambio de menos riesgo`}</p>` : ''}${p.reasons.map(x => `<p>${tx(x)}</p>`).join('')}
        ${best ? p.moves.map(m => kv(`${esc(m.from.name)} → ${esc(m.to.name)}`, M(m.amount))).join('') : ''}
        ${best && p.conds.length ? `<div class="edu"><b>A cambio y condiciones</b>${p.conds.map(x => `<p>${tx(x)}</p>`).join('')}</div>` : ''}${p.confirm?.length ? `<div class="note warn"><b>${best ? 'Antes de decidir' : 'Para poder concluir'}</b>${list(p.confirm)}</div>` : ''}
        ${p.plans && p.verdict !== 'falta_informacion' ? more('Comparación', `<table class="t c3"><thead><tr><th>Opción</th><th>Al año</th><th>Contra hoy</th></tr></thead><tbody>${p.plans.filter((q, i, l) => i === 0 || q.rows.length > 1 || q.id === 'una').map(q => `<tr><td>${q.id === 'hoy' ? 'Como está hoy' : q.rows.map(x => esc(x.o.name)).join(' + ')}</td><td>${M(r2(q.gain * 365 / r.days))}</td><td>${q === p.now ? '—' : SM(q.yearly)}</td></tr>`).join('')}</tbody></table><p class="small">${p.afterTax ? 'Después de ISR retenido' : 'Antes de impuestos'}. Lo que debe seguir disponible: ${M(p.liquid)}.</p>`) : ''}
        ${best ? more('Cómo quedaría', p.pick.rows.map(x => kv(`${esc(x.o.name)}<br><span class="small">${p2(x.o.limit && x.o.held >= x.o.limit - 1 ? x.o.rateOver : x.o.rate)} · ${last(x.o)}${x.o.guarantee ? ' · ' + esc(O.GUARANTEES[x.o.guarantee].label) : ''}</span>`, M(x.amount))).join('')) : ''}
        ${p.locked.length ? `<p class="small">A plazo, no se mueve: ${p.locked.map(x => `${esc(x.o.name)} (${M(x.amount)})`).join(', ')}.</p>` : ''}
        ${p.skipped?.length ? more(`No se consideraron (${p.skipped.length})`, p.skipped.map(x => `<p class="small"><b>${esc(x.o.name)}:</b> ${tx(x.why)}</p>`).join('')) : ''}${list(p.notes)}</div>`;
    };
    openSheet('Tus cuentas', `${r.pools.map(pool).join('') || '<p class="note">Registra el saldo de tus cuentas de ahorro para revisarlas.</p>'}
      ${r.unprotected.length ? `<div class="note warn"><b>Falta su protección</b>${r.unprotected.map(u => `<p class="small">${esc(u.name)} (${M(u.amount)})</p>`).join('')}<p class="small">Sin ese dato no se sabe cuánto está asegurado, y no se propone poner más ahí.</p></div>` : ''}
      ${r.places.length ? `<h3 class="h3">Dónde está tu dinero</h3>${r.places.map(x => kv(`${esc(x.name)}<br><span class="small ${x.risk.level === 'alerta' ? 'neg' : ''}">${x.risk.level === 'ok' ? 'Capitalización: categoría 1' : x.risk.level === 'alerta' ? esc(x.risk.why) : x.risk.level === 'viejo' ? 'Capitalización: dato viejo' : 'Capitalización: sin dato'}</span>`, `<span>${M(x.amount)} · ${Math.round(x.pct)}%</span>`)).join('')}${r.cap != null ? `<p class="small">Tu límite aprobado por institución es ${r.cap}% de tu patrimonio.</p>` : ''}` : ''}
      <div class="btns" style="margin-top:14px"><button class="btn" id="mc">Comparar o agregar instrumentos</button><button class="btn sec2" id="mi">Riesgo por institución</button><button class="btn sec2" id="mg">Protección de mis cuentas</button><button class="btn sec2" id="mk">Dinero que necesito disponible</button><button class="btn sec2" id="mp">ISR, UDI e inflación</button></div>
      <p class="edu">Es una estimación con las tasas que registraste, si no cambian. La app no mueve dinero: tú decides y lo haces en tu banco.</p>`, sh => {
      on(sh, '#mc', go(compareSheet)); on(sh, '#mi', go(instsSheet)); on(sh, '#mp', go(ratesSheet)); on(sh, '#mk', go(keepSheet)); on(sh, '#mg', go(protectSheet));
    });
  }
  function protectSheet() {
    const l = S().accounts.filter(a => !a.archived && ['debito', 'ahorro'].includes(a.type));
    openSheet('Protección', `<p class="lbl" style="margin-bottom:12px">Viene en la carátula de tu contrato. En un banco suele ser el IPAB; en una SOFIPO, su fondo de protección.</p>${l.map((u, i) => sel(u.name, 'g' + i, [['', 'No la sé'], ...Object.entries(O.GUARANTEES).map(([k, g]) => [k, g.label])], u.guarantee)).join('')}<div class="btns"><button class="btn" id="gx">Guardar</button></div>`, sh => on(sh, '#gx', () => {
      l.forEach((u, i) => { const v = $('#g' + i, sh).value || null; if (v !== (u.guarantee || null)) acc(u.id).guarantee = v; }); closeSheet(); rerender(); moneySheet();
    }));
  }
  function keepSheet() {
    const s = S();
    openSheet('Dinero disponible', `<p class="lbl" style="margin-bottom:12px">De lo que revises, ¿cuánto debe poder salir en cualquier momento? No se propondrá a plazo ni en algo que pueda bajar. Tu fondo de emergencia, metas y compromisos ya se respetan siempre.</p>${field('Mantener disponible ($ por bloque)', 'kk', R.cfg(s, 'liquidKeep'), 'inputmode="decimal" placeholder="Vacío: todo, si no tienes fondo de emergencia"')}<p class="err" id="ke"></p><div class="btns"><button class="btn" id="kx">Guardar</button></div>`, sh => on(sh, '#kx', () => {
      const v = num($('#kk', sh).value); if (v < 0) return $('#ke', sh).textContent = 'No puede ser negativo.'; R.setCfg(S(), 'liquidKeep', v); closeSheet(); rerender(); moneySheet();
    }));
  }
  function instsSheet() {
    const s = S(), l = A.institutions(s), names = [...new Set([...s.accounts.filter(a => !a.archived && a.type !== 'efectivo' && a.type !== 'negocio').map(a => a.inst), ...O.options(s).map(o => o.inst)].filter(Boolean))].filter(n => !A.findInst(s, n)).filter((n, i, q) => q.findIndex(z => C.normTxt(z) === C.normTxt(n)) === i);
    const row = (id, n, sub, k) => `<button class="item wrap" data-${k}="${esc(id)}"><span class="tx"><b>${esc(n)}</b><span>${sub}</span></span><span class="chev"></span></button>`;
    openSheet('Riesgo por institución', `<p class="lbl" style="margin-bottom:12px">La CNBV publica la categoría de capitalización de bancos y SOFIPOs, de 1 (la mejor) a 4. No hay una descarga automática: cópiala cada trimestre.</p>
      <div class="list">${l.map(i => { const a = A.assess(s, i.name); return row(i.id, i.name, `<span class="${a.level === 'alerta' ? 'neg' : a.level === 'ok' ? '' : 'warn'}">${esc(a.why)}</span>`, 'i'); }).join('')}${names.map(n => row(n, n, '<span class="warn">Sin dato</span>', 'n')).join('')}</div>
      <p class="small" style="margin-top:12px">${K.SOURCES.filter(x => /CNBV|IPAB|Buró/.test(x.name)).map(x => link(x.url, x.name)).join(' · ')}</p>
      <div class="btns" style="margin-top:12px"><button class="btn sec2" id="ia">Agregar otra</button></div>
      <p class="edu">Una categoría 1 no garantiza nada: solo dice que hoy cumple con el capital que le piden. El seguro de depósito es lo que te protege, hasta su tope.</p>`, sh => {
      $$('[data-i]', sh).forEach(b => b.onclick = go(() => instSheet(l.find(i => i.id === b.dataset.i)))); $$('[data-n]', sh).forEach(b => b.onclick = go(() => instSheet({ name: b.dataset.n }))); on(sh, '#ia', go(() => instSheet({})));
    });
  }
  function instSheet(i) {
    openSheet(i.id ? i.name : 'Institución', `<div class="row2">${field('Nombre', 'in', i.name, 'type="text"')}${sel('Tipo', 'it', Object.entries(A.INST_TYPES), i.type || 'banco')}</div>
      ${sel('Categoría de capitalización (CNBV)', 'ic', [['', 'No la sé'], ['1', '1 · Cumple'], ['2', '2 · Medidas correctivas'], ['3', '3 · Medidas correctivas'], ['4', '4 · La más grave']], i.category)}
      <div class="row2">${field('ICAP o NICAP (%)', 'ip', i.capital)}${field('Morosidad (%)', 'io', i.overdue)}</div>
      <div class="row2">${field('Dato al', 'id', i.asOf, `type="date" max="${todayStr()}"`)}${field('Enlace oficial', 'iu', i.url, 'placeholder="https://" inputmode="url"')}</div>
      <p class="small">El índice y la morosidad son para tu referencia: la app solo usa la categoría.</p>
      <p class="err" id="ie"></p><div class="btns"><button class="btn" id="ix">Guardar</button>${i.id ? '<button class="btn danger" id="iz">Eliminar</button>' : ''}</div>`, sh => {
      const v = id => $(id, sh).value.trim();
      on(sh, '#ix', () => { const r = A.saveInst(S(), { name: v('#in'), type: v('#it'), category: v('#ic'), capital: num(v('#ip')), overdue: num(v('#io')), asOf: v('#id'), url: v('#iu') }, i.id); if (r.errs.length) return $('#ie', sh).textContent = r.errs[0]; closeSheet(); rerender(); instsSheet(); });
      on(sh, '#iz', () => { A.removeInst(S(), i.id); closeSheet(); rerender(); instsSheet(); });
    });
  }

  // ================= Catálogo y fuentes =================
  const WHAT = { tarjeta: 'Tarjeta', cuenta: 'Tu cuenta', instrumento: 'Instrumento', institucion: 'Institución' };
  function sourcesSheet() {
    const s = S(), l = K.pending(s);
    openSheet('Catálogo y fuentes', `<h3 class="h3" style="margin-top:0">Por verificar</h3>
      ${l.length ? `<div class="list">${l.map((x, i) => `<button class="item wrap" data-v="${i}"><span class="tx"><b>${esc(x.name)}</b><span>${WHAT[x.kind]} · ${x.age == null ? 'sin fecha de verificación' : `hace ${x.age} días`}</span></span><span class="chev"></span></button>`).join('')}</div>` : '<div class="ok"><b>Todo al día</b>No hay datos vencidos.</div>'}
      <h3 class="h3">Fuentes oficiales</h3>${K.SOURCES.map(x => `<div class="scn"><b>${link(x.url, x.name)}</b><p class="small">${esc(x.what)}</p></div>`).join('')}
      <h3 class="h3">Cargar condiciones de un texto</h3><p class="small">Para no teclear: copia la plantilla, llénala con lo que diga el folleto oficial y pégala aquí. Antes de guardar verás qué cambia. No pongas saldos ni contraseñas.</p>
      <label class="field" style="margin-top:10px"><span>Texto del catálogo</span><textarea id="kt" rows="4" spellcheck="false"></textarea></label><p class="err" id="kr"></p>
      <div class="btns"><button class="btn" id="kc">Revisar texto</button><button class="btn sec2" id="kp">Copiar plantilla</button></div>
      <h3 class="h3">Consultar el comparativo de Banxico</h3><div id="ka"></div><label class="field"><span>Nombre de la tarjeta</span><input id="kq" autocomplete="off"></label><div id="ko"></div>
      <p class="edu">La app no descarga tasas ni recompensas. Lo único incluido es la anualidad y el CAT que publica Banxico cada seis meses.</p>`, sh => {
      K.banxico().then(cat => {
        const g = K.age(cat, s); $('#ka', sh).innerHTML = `<p class="small" style="margin-bottom:10px">Datos al ${esc(dY(g.date))}, de hace ${g.days} días.${g.historic ? ' <span class="warn">Consulta histórica:</span> no bastan para recomendar hasta que los confirmes.' : ''}</p>`;
        $('#kq', sh).oninput = e => { const l = K.search(cat, e.target.value); $('#ko', sh).innerHTML = l.map(c => kv(`${esc(c.name)}<br><span class="small">${esc(c.segment)}</span>`, `<span>$${esc(c.fee.toLocaleString('es-MX'))} · CAT ${esc(c.cat)}%</span>`)).join('') || (e.target.value.trim() ? '<p class="small">No está en el comparativo.</p>' : ''); };
      }).catch(() => { const o = $('#ka', sh); if (o) o.innerHTML = '<p class="small">No se pudo abrir el comparativo.</p>'; });
      $$('[data-v]', sh).forEach(b => b.onclick = go(() => { const x = l[+b.dataset.v]; x.kind === 'tarjeta' ? cardSheet(T.cards(S()).find(c => c.id === x.id), sourcesSheet) : x.kind === 'cuenta' ? accSheet(acc(x.id)) : x.kind === 'institucion' ? instSheet(A.institutions(S()).find(i => i.id === x.id)) : compareSheet(); }));
      on(sh, '#kp', async () => { try { await navigator.clipboard.writeText(K.TEMPLATE); toast('Plantilla copiada'); } catch (e) { $('#kt', sh).value = K.TEMPLATE; } });
      on(sh, '#kc', () => { const r = K.readCatalog(S(), $('#kt', sh).value, cats()); if (r.err) return $('#kr', sh).textContent = r.err; closeSheet(); previewSheet(r); });
    });
  }
  function previewSheet(r) {
    openSheet('Revisar catálogo', `${r.ok.map(x => kv(`${esc(x.name)}<br><span class="small">${x.kind === 'tarjeta' ? 'Tarjeta' : 'Instrumento'} · verificada el ${esc(dY(x.date))} · ${link(x.src, 'fuente')}${x.only ? `<br>${esc(x.only)}` : ''}</span>`, `<span>${x.action}</span>`) + x.changes.map(q => `<p class="small">${tx(q)}</p>`).join('')).join('') || '<p class="note">No hay nada que se pueda guardar.</p>'}
      ${r.bad.length ? `<h3 class="h3">Se rechazan</h3>${r.bad.map(x => kv(esc(x.name), `<span class="small">${esc(x.why)}</span>`)).join('')}` : ''}
      ${r.ok.length ? `<p class="small" style="margin-top:12px">No cambia tus saldos, ni qué beneficios usas ni qué requisitos cumples.</p><div class="btns" style="margin-top:12px"><button class="btn" id="kg">Guardar ${r.ok.length}</button></div>` : ''}`, sh => on(sh, '#kg', () => {
      const q = K.applyCatalog(S(), r); closeSheet(); rerender(); toast(`${q.n} guardadas`, () => { K.undoCatalog(S(), q.before); rerender(); });
    }));
  }
  return { section, bind, mineSheet, cardsSheet, moneySheet, paySheet };
}
