// Pantallas de capas, límites, simulador y diario. Aquí no hay cálculos: solo se muestran los de
// capas.js, riesgo.js, decisiones.js y diario.js. Nada opera ni mueve dinero.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as K from './capas.js';
import * as G from './riesgo.js';
import * as D from './decisiones.js';
import * as J from './diario.js';
import { fmt } from './insights.js';

export function decisionsUI(ctx) {
  const { S, $, $$, esc, M, SM, num, openSheet, closeSheet, rerender, save, toast } = ctx;
  const { r2, todayStr, addDays, parseD } = C;
  const dY = d => (d ? parseD(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const kv = (l, v, cls = '') => `<div class="kv ${cls}"><span>${l}</span>${v}</div>`;
  const more = (t, html, open = false) => `<details class="more"${open ? ' open' : ''}><summary>${t}</summary>${html}</details>`;
  const field = (l, id, v, x = '') => `<label class="field"><span>${l}</span><input id="${id}" value="${esc(v ?? '')}" ${x || 'inputmode="decimal"'}></label>`;
  const area = (l, id, v, ph = '') => `<label class="field"><span>${l}</span><textarea id="${id}" rows="2" placeholder="${esc(ph)}">${esc(v ?? '')}</textarea></label>`;
  const sel = (l, id, opts, v) => `<label class="field"><span>${l}</span><select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const na = t => `<span class="mut">${esc(t)}</span>`, p0 = n => (n == null || !isFinite(n) ? '—' : `${Math.round(n * 10) / 10}%`);
  const on = (sh, id, f) => { const b = $(id, sh); if (b) b.onclick = f; }, go = f => () => { closeSheet(); f(); };
  const item = (id, t, sub) => `<button class="item wrap" data-dx="${id}"><span class="tx"><b>${t}</b><span>${sub}</span></span><span class="chev"></span></button>`;
  // Texto con montos: también se ocultan con el modo privado
  const tx = x => esc(x).replace(/-?\$\d[\d,]*(\.\d+)?/g, m => `<span class="m">${m}</span>`);
  const warn = l => l.map(x => `<p class="note warn">${tx(x)}</p>`).join('');
  // Identificador al azar de este dispositivo: solo ordena su cadena del diario, no dice nada de ti
  const dev = () => { let d = localStorage.getItem('mf-dev-v1'); if (!d) { d = C.uid(); localStorage.setItem('mf-dev-v1', d); } return d; };
  const cashAccs = s => { const b = C.balances(s); return s.accounts.filter(a => ['debito', 'efectivo', 'ahorro', 'inversion'].includes(a.type) && a.block !== 'negocio' && !a.archived && a.liq !== 'congelada').map(a => [a.id, `${a.name} · ${fmt(b[a.id] || 0)}`]); };
  const years = y => (y === 1 ? '1 año' : `${y} años`);

  // ================= Entrada en Plan =================
  const section = () => {
    const s = S(), l = K.layers(s), a = G.activeLimits(s), j = J.summary(s);
    return `<div class="sec"><h2>Decisiones</h2><div class="list">
      ${item('capas', 'Tu dinero por propósito', l.by.libre > 0 ? `${M(l.by.libre)} sin propósito asignado` : 'Para qué es, dónde está y de dónde salió')}
      ${item('riesgo', 'Tus límites de riesgo', !a ? 'Sin definir: se arman con preguntas sencillas' : a.off ? 'Suspendidos' : a.expired ? 'Vencidos: confírmalos otra vez' : `Aprobados · vigentes hasta el ${esc(dY(a.until))}`)}
      ${item('simular', 'Simular una decisión', 'Antes y después, sin mover dinero')}
      ${item('diario', 'Diario de decisiones', j.due ? `${j.due} ${j.due === 1 ? 'seguimiento pendiente' : 'seguimientos pendientes'}` : j.total ? `${j.total} ${j.total === 1 ? 'registro' : 'registros'}` : 'Lo que aceptas, rechazas o dejas pasar')}</div></div>`;
  };
  const bind = v => $$('[data-dx]', v).forEach(b => b.onclick = () => ({ capas: () => layersSheet(), riesgo: riskSheet, simular: () => simSheet(), diario: journalSheet })[b.dataset.dx]());

  // ================= Capas =================
  function layersSheet(view = 'para') {
    const s = S(), l = K.layers(s), o = K.origin(s), pct = v => (l.money > 0 ? Math.max(0, v / l.money * 100) : 0);
    const bar = (name, v, sub = '') => `<div class="bar"><div class="t"><span>${name}</span><span>${M(v)}</span></div><div class="tr"><div class="f" style="width:${pct(v).toFixed(1)}%"></div></div>${sub ? `<div class="small">${sub}</div>` : ''}</div>`;
    const where = k => { const m = {}; for (const r of l.rows) if (r.purpose === k) { const n = r.ticker ? `${r.ticker} en ${r.name}` : r.name; m[n] = r2((m[n] || 0) + r.amt); } return Object.entries(m).map(([n, v]) => `${esc(n)} ${M(v)}`).join(' · '); };
    const act = G.activeLimits(s), em = G.emergency(s, act?.values, l);
    const views = {
      para: () => `<p class="lbl" style="margin-bottom:14px">Cada peso tiene un solo propósito. La suma es exactamente tu dinero.</p>
        <div class="bars">${Object.entries(K.PURPOSES).filter(([k]) => l.by[k] || k === 'emergencia').map(([k, n]) => bar(n, l.by[k], where(k) + (k === 'emergencia' ? (em.target != null ? `${l.by[k] ? ' · ' : ''}${em.ok ? 'completo' : `faltan ${M(em.missing)}`}` : l.by[k] ? '' : 'Sin asignar') : ''))).join('')}</div>
        ${kv('Tu dinero', M(l.money), 'total')}${l.short.length ? warn(l.short.map(x => `A "${x.name}" le faltan ${fmt(x.missing)}: ese dinero ya tiene otro destino o no está en esa cuenta.`)) : ''}
        <div class="btns" style="margin-top:14px"><button class="btn" id="pe">Asignar fondo de emergencia</button><button class="btn sec2" id="pc">Agregar un compromiso</button><button class="btn sec2" id="po">Apartar para oportunidades</button></div>
        ${plansList(s)}`,
      donde: () => `<p class="lbl" style="margin-bottom:14px">El mismo dinero, visto por lugar.</p><div class="bars">${l.places.filter(p => p.amt).sort((a, b) => b.amt - a.amt).map(p => bar(esc(p.name), p.amt, l.rows.filter(r => r.acc === p.id).map(r => `${esc(K.PURPOSES[r.purpose])}${r.ticker ? ` (${esc(r.ticker)})` : ''} ${M(r.amt)}`).join(' · '))).join('')}</div>${kv('Tu dinero', M(l.money), 'total')}
        ${l.debt ? kv('Deuda de tarjetas', M(-l.debt)) + kv('Patrimonio neto', M(l.neto)) : ''}${l.negocio ? kv('Negocio, aparte (lo que pusiste)', M(l.negocio)) : ''}${l.msiLater ? kv('Mensualidades posteriores', M(l.msiLater)) : ''}`,
      origen: () => `<p class="lbl">De dónde salió tu capital patrimonial. Son etiquetas del mismo dinero: no se suman a lo demás.</p>
        ${kv(o.known ? 'Capital que pusiste' : 'Capital y rendimientos anteriores (no se pueden separar)', M(o.capital))}${kv('Ganancias ya cobradas que siguen aquí', SM(o.inside))}${kv('Ganancias en papel (aún no vendes)', SM(o.unrealized))}${o.adj ? kv('Ajustes sin clasificar', SM(o.adj)) : ''}${o.other ? kv('Comisiones y tipo de cambio en dólares', SM(o.other)) : ''}${kv('Tu patrimonio', M(o.value), 'total')}
        <h3 class="h3">Qué pasó con lo ya cobrado</h3>${kv('Cobrado en total', SM(o.realized))}${kv('· Ya lo retiraste o gastaste', M(o.used))}${kv('· Reservado para disfrutar', M(o.reserved))}${kv('· Disponible para disfrutar', o.enjoy == null ? na('Por definir') : M(o.enjoy))}${kv('· Reinvertido', o.reinvested == null ? na('Por definir') : M(o.reinvested))}${o.overused > 0 ? kv('· Cubierto con tu capital', M(-o.overused)) : ''}
        <h3 class="h3">Dinero que proteges</h3>${o.floor == null ? `<p class="note">${esc(o.missing[0] || 'Falta un dato.')}</p>` : `${kv('Lo mínimo que quieres conservar', M(o.floor))}${kv(o.margin >= 0 ? 'Estás por encima de ese mínimo' : 'Estás por debajo de ese mínimo', SM(o.margin))}`}
        <p class="edu">Es un mínimo de valor, no un montón aparte: una parte puede estar invertida y seguir protegida. Por eso no se suma.</p>`
    };
    openSheet('Tu dinero', `<div class="mid">${M(l.money)}</div><p class="lbl" style="margin-bottom:12px">Lo que tienes en cuentas e inversiones, sin contar el negocio${l.debt ? ` ni restar ${M(l.debt)} de tarjetas` : ''}</p>
      <div class="seg">${[['para', 'Para qué es'], ['donde', 'Dónde está'], ['origen', 'De dónde salió']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${k === view}">${t}</button>`).join('')}</div>${views[view]()}${l.notes.length ? `<div class="edu">${l.notes.map(x => `<p>${tx(x)}</p>`).join('')}</div>` : ''}`, sh => {
      $$('[data-v]', sh).forEach(b => b.onclick = () => layersSheet(b.dataset.v));
      on(sh, '#pe', () => planSheet('emergencia')); on(sh, '#pc', () => planSheet('compromiso')); on(sh, '#po', () => planSheet('oportunidad'));
      $$('[data-pl]', sh).forEach(b => b.onclick = () => { const p = K.plans(S()).find(x => x.id === b.dataset.pl); planSheet(p.kind, p); });
    });
  }
  const plansList = s => { const l = K.plans(s); return l.length ? more(`Lo que has asignado (${l.length})`, `<div class="list">${l.map(p => { const g = p.goal && s.goals.find(q => q.id === p.goal); return `<button class="item" data-pl="${esc(p.id)}"><span class="tx"><b>${esc(p.name || (g ? g.name : K.PURPOSES[p.kind]))}</b><span>${esc(p.kind === 'compromiso' ? `Compromiso · ${dY(p.date)}` : K.PURPOSES[p.kind])} · ${esc(g ? 'desde tu meta' : ctx.acc(p.acc)?.name || 'Cuenta eliminada')}</span></span><span class="amt">${M(g ? g.saved || 0 : p.amt || 0)}</span></button>`; }).join('')}</div>`) : ''; };
  function planSheet(kind, p = null) {
    const s = S(), T = { emergencia: ['Fondo de emergencia', 'Dinero solo para imprevistos. No se mueve de cuenta: solo deja de contar como disponible.'], compromiso: ['Compromiso', 'Un pago que ya sabes que harás: colegiatura, impuestos, seguro. Tus tarjetas y gastos fijos del mes ya se cuentan solos.'], oportunidad: ['Efectivo listo para invertir', 'Efectivo que quieres tener listo para invertir. Es un máximo que eliges tú, no una meta por gastar.'] }[kind];
    const goals = kind === 'emergencia' ? s.goals.filter(g => !g.del && g.saved > 0) : [], accs = cashAccs(s).map(([id, n]) => [id, n]);
    openSheet(T[0], `<p class="lbl" style="margin-bottom:14px">${T[1]}</p>${kind === 'compromiso' ? field('Qué vas a pagar', 'pn', p?.name, 'placeholder="Ej. colegiatura"') : ''}
      ${sel('Dónde está ese dinero', 'pa', [...accs, ...goals.map(g => ['goal:' + g.id, `Usar mi meta "${g.name}" · ${fmt(g.saved)}`])], p?.goal ? 'goal:' + p.goal : p?.acc)}<div id="pamt">${field('Monto', 'pm', p?.amt)}</div>${kind === 'compromiso' ? field('Fecha', 'pd', p?.date || addDays(todayStr(), 30), 'type="date"') : ''}
      <p class="err" id="px"></p><div class="btns"><button class="btn" id="pok">Guardar</button>${p ? `${kind === 'compromiso' ? '<button class="btn sec2" id="pdone">Ya lo pagué</button>' : ''}<button class="btn danger" id="pdel">Quitar</button>` : ''}</div>
      ${kind === 'compromiso' && p ? '<p class="small" style="margin-top:10px">"Ya lo pagué" solo quita el apartado. Registra también el gasto para que tu saldo cuadre.</p>' : ''}`, sh => {
      const tg = () => { $('#pamt', sh).hidden = $('#pa', sh).value.startsWith('goal:'); }; $('#pa', sh).onchange = tg; tg();
      on(sh, '#pok', () => { const a = $('#pa', sh).value, goal = a.startsWith('goal:') ? a.slice(5) : null, x = K.savePlan(S(), { kind, name: $('#pn', sh)?.value, acc: goal ? null : a, goal, amt: num($('#pm', sh).value), date: $('#pd', sh)?.value }, p?.id); if (x.errs.length) return $('#px', sh).textContent = x.errs[0]; rerender(); layersSheet(); });
      on(sh, '#pdone', () => { K.donePlan(S(), p.id); rerender(); layersSheet(); }); on(sh, '#pdel', () => { K.removePlan(S(), p.id); rerender(); layersSheet(); });
    });
  }

  // ================= Límites =================
  const lim = (f, v, P) => { const d = G.FIELDS[f]; return v == null ? na('Sin límite') : d.u === '$' ? M(v) : d.u === '%' ? `<span>${v}% ${P > 0 ? `<span class="small">${M(r2(P * v / 100))}</span>` : ''}</span>` : `<span>${v} ${d.u}</span>`; };
  function riskSheet() {
    const s = S(), a = G.activeLimits(s), P = C.blockTotals(s).patrimonio;
    if (!a) return openSheet('Tus límites', `<p>Son las reglas que tú decides antes de ver una oportunidad, para no decidir con la emoción del momento.</p>
      <p class="note">Te haré preguntas sencillas con ejemplos en pesos. Al final verás si algo se contradice. Nada queda activo hasta que lo apruebes.</p>
      <p class="note">Hay dos cosas distintas: lo que <b>toleras</b> sin perder la calma y lo que <b>puedes</b> perder sin tocar lo que necesitas. Siempre manda la menor.</p>
      <div class="btns" style="margin-top:16px"><button class="btn" id="go">${R.cfg(s, 'riskDraft') ? 'Continuar' : 'Empezar'}</button></div>`, sh => on(sh, '#go', () => wizard(0)));
    const ch = G.check(s, a), cp = G.capacity(s, a.values), st = G.stress(s), mid = G.stress(s, 'fuerte');
    const dot = c => (c.ok === true ? '<span class="pos">Dentro</span>' : c.ok === false ? '<span class="neg">Fuera</span>' : na(c.partial ? 'Sin comprobar' : 'Falta un dato')), val = c => (c.value == null ? '—' : c.u === '%' ? p0(c.value) : esc(fmt(c.value)));
    openSheet('Tus límites', `${a.off ? warn(['Los suspendiste: no se calcula ningún monto para invertir.']) : a.expired ? warn(['Cumplieron un año. Confírmalos para volver a calcular montos.']) : `<p class="lbl">Aprobados el ${esc(dY(a.date))} · vigentes hasta el ${esc(dY(a.until))}</p>`}
      ${a.pending.length ? `<p class="note">En espera: ${a.pending.map(p => `${esc(p.label.toLowerCase())} cambia el ${esc(dY(p.from))}`).join('; ')}. Aceptar más riesgo tarda 7 días; bajarlo es inmediato.</p>` : ''}
      ${waitList(s)}
      <h3 class="h3">Cómo vas hoy</h3>${ch.map(c => `<div class="kv"><span>${esc(c.label)}<br><span class="small m">${val(c)}${c.partial ? ' o más' : ''} de ${c.limit == null ? '—' : c.u === '%' ? c.limit + '%' : esc(fmt(c.limit))}</span>${c.partial ? `<br><span class="small">${c.most == null ? 'No sabemos cuánto tienes de cada empresa: falta saber qué hay dentro de tus ETFs' : `Podría llegar a ${p0(c.most)} por lo que hay dentro de tus ETFs`}</span>` : ''}</span>${dot(c)}</div>`).join('')}
      <p class="small">Estar fuera de un límite no significa que debas vender: significa que no habrá montos nuevos que lo empeoren.</p>
      <h3 class="h3">Lo que toleras y lo que puedes</h3>${kv('Pérdida que toleras', M(a.values.lossTotal))}${kv('Pérdida que tu situación permite', cp.amount == null ? na('Falta un dato') : M(cp.amount))}${kv('El límite que aplica', cp.amount == null ? '—' : M(Math.min(cp.amount, a.values.lossTotal)), 'total')}
      ${more('Cómo se calcula lo que puedes perder', cp.lines.map(([t, v]) => kv(esc(t), M(v))).join('') + (cp.why ? `<p class="small">${esc(cp.why)}</p>` : ''))}
      ${more('Si todo cae a la vez', stressTable([mid, st]))}
      ${more('Todos tus límites', Object.keys(G.FIELDS).map(f => kv(esc(G.FIELDS[f].label), lim(f, a.values[f], P))).join(''))}
      ${more(`Historial (${G.history(s).length})`, G.history(s).slice().reverse().map(h => kv(esc(new Date(h.at).toLocaleDateString('es-MX')), `<span>${h.off ? 'Suspendidos' : 'Aprobados'}</span>`)).join(''))}
      <div class="btns" style="margin-top:16px"><button class="btn" id="re">${a.usable ? 'Revisar o cambiar' : 'Volver a confirmar'}</button><button class="btn sec2" id="cl">Clasificar mis inversiones</button>${a.off ? '' : '<button class="btn danger" id="sus">Suspender mis límites</button>'}</div>`, sh => {
      on(sh, '#re', () => { if (!R.cfg(S(), 'riskDraft')) R.setCfg(S(), 'riskDraft', { v: { ...a.values }, a: { ...a.answers } }); wizard(0); }); on(sh, '#cl', () => classSheet(riskSheet)); $$('[data-mk]', sh).forEach(b => b.onclick = () => markSheet(b.dataset.mk)); on(sh, '#sus', () => { G.suspend(S()); rerender(); riskSheet(); });
    });
  }
  // Datos que cambiaron y permitirían más riesgo: cuenta también lo anterior hasta que pasen 7 días
  const waitList = s => { const l = G.waiting(s); return l.length ? `<h3 class="h3">Cambios en espera</h3>${l.map(w => `<p class="note">${esc(w.label)}${w.key === 'infl' ? `: bajó de ${esc(w.from)}% a ${esc(w.to)}%. ${w.mark ? `Corrección registrada: se recalcula el ${esc(dY(C.ymd(new Date(w.until))))}.` : 'La cifra nueva cuenta desde ese día; lo que tu mínimo ya había crecido se conserva.'}` : w.key === 'protect' ? `: elegiste proteger solo los pesos. Aplica el ${esc(dY(C.ymd(new Date(w.until))))}.` : `: permite más riesgo que antes, así que hasta el ${esc(dY(C.ymd(new Date(w.until))))} cuenta lo más estricto.`} ${w.mark ? `<span class="small">Motivo: ${esc(w.mark.text)}</span>` : `<button class="link" data-mk="${esc(w.id)}">Fue un error de captura</button>`}</p>`).join('')}` : ''; };
  const markSheet = (id, back = riskSheet) => openSheet('Corregir un dato', `<p class="lbl" style="margin-bottom:12px">El dato anterior queda en tu historial. La espera de 7 días se mantiene, porque la app no puede distinguir una corrección de un cambio de opinión.</p>${area('¿Qué estaba mal?', 'mt', '')}<p class="err" id="me"></p><div class="btns"><button class="btn" id="mo">Guardar</button></div>`, sh => on(sh, '#mo', () => { const x = G.markCorrection(S(), id, $('#mt', sh).value); if (x.err) return $('#me', sh).textContent = x.err; rerender(); back(); }));
  const stressTable = l => `<table class="t c3"><thead><tr><th></th>${l.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${l.at(-1).rows.map((r, i) => `<tr><td>${esc(r.name)}</td>${l.map(x => { const q = x.rows.find(z => z.name === r.name); return `<td>${q ? M(-q.loss) : '—'}</td>`; }).join('')}</tr>`).join('')}<tr><td><b>Pérdida total</b></td>${l.map(x => `<td><b>${M(-x.lost)}</b></td>`).join('')}</tr><tr><td>Te quedaría</td>${l.map(x => `<td>${M(x.left)}</td>`).join('')}</tr><tr><td>Para recuperarte tendría que subir</td>${l.map(x => `<td>${x.recover == null ? '—' : p0(x.recover * 100)}</td>`).join('')}</tr></tbody></table><p class="small">Supuestos: ${l.map(x => esc(`${x.name}: ${x.why}`)).join('. ')}. No son pronósticos.</p>${l.at(-1).missing.length ? `<p class="small">De ${esc(l.at(-1).missing.join(', '))} falta información: se supone que se pierde todo.</p>` : ''}${l.at(-1).notes.map(n => `<p class="small">${esc(n.msg)}</p>`).join('')}`;

  function wizard(step) {
    const s = S(), dr = R.cfg(s, 'riskDraft') || { v: {}, a: {} }, v = { ...dr.v }, a = { ...dr.a }, P = C.blockTotals(s).patrimonio, h = G.essentialsHint(s), lay = K.layers(s), ex = G.exposures(s);
    const store = () => { R.setCfg(S(), 'riskDraft', { v, a }); save(); };
    // Ejemplos en pesos: ninguno viene elegido
    const round = n => { const k = n >= 20000 ? 1000 : n >= 2000 ? 500 : 100; return Math.max(k, Math.round(n / k) * k); };
    const eg = (id, l) => `<div class="chips" style="margin:-4px 0 14px">${l.map(([t, n]) => `<button type="button" class="chip" data-eg="${id}" data-n="${n}">${t}</button>`).join('')}</div>`;
    const pesos = (id, ps) => (P > 0 ? eg(id, ps.map(p => [`<span class="m">${esc(fmt(round(P * p / 100)))}</span>`, round(P * p / 100)])) : '');
    const test = P > 0 ? round(P * 0.2) : 10000;
    const steps = [
      { t: 'Lo indispensable', html: () => `<p class="lbl" style="margin-bottom:14px">Si mañana dejaras de recibir ingresos, ¿qué tendrías que seguir pagando? Comida, renta, transporte, salud, escuela.</p>${field('Gastos indispensables al mes', 'essential', v.essential)}
          ${h ? `<p class="small" style="margin:-6px 0 12px">Según tus registros, lo necesario fue en promedio ${M(h.essential)} al mes (${h.months} ${h.months === 1 ? 'mes' : 'meses'}). Es una referencia: escribe el tuyo.</p>` : ''}
          ${field('¿Cuántos meses quieres poder vivir sin ingresos?', 'emergencyMonths', v.emergencyMonths)}${eg('emergencyMonths', [['3 meses', 3], ['6 meses', 6], ['9 meses', 9], ['12 meses', 12]])}<div id="calc"></div>
          ${sel('¿Qué tan estables son tus ingresos?', 'income', [['', 'Elige'], ['fijo', 'Fijos: cada quincena llega lo mismo'], ['variable', 'Variables: cambian mes a mes'], ['ninguno', 'No tengo ingresos propios todavía']], a.income)}${sel('¿Alguien depende de tu dinero?', 'depend', [['', 'Elige'], ['no', 'No'], ['si', 'Sí']], a.depend)}`,
        live: sh => { const e = num($('#essential', sh).value), m = num($('#emergencyMonths', sh).value); return `${e > 0 && m > 0 ? `<p class="note">Tu fondo sería de ${M(e * m)}. Hoy tienes ${M(lay.by.emergencia)} asignados.</p>` : ''}`; } },
      { t: 'Cuándo lo necesitas', html: () => `<p class="lbl" style="margin-bottom:14px">El dinero que usarás pronto no debería depender de cómo esté la bolsa ese día.</p>${field('De tu patrimonio, ¿cuánto usarás en los próximos 3 años?', 'neededSoon', v.neededSoon)}${eg('neededSoon', [['Nada', 0]])}
          ${field('El resto, ¿cuántos años puedes dejarlo sin tocar?', 'horizon', v.horizon)}${eg('horizon', [['Menos de 1', 0.5], ['3 años', 3], ['5 años', 5], ['10 años', 10]])}${field('Aparte del fondo de emergencia, ¿cuánto quieres tener siempre a la mano?', 'liquidMin', v.liquidMin)}${eg('liquidMin', [['Nada extra', 0], ['<span class="m">$5,000</span>', 5000], ['<span class="m">$20,000</span>', 20000]])}` },
      { t: 'Tu calma', html: () => `<p class="lbl" style="margin-bottom:14px">Aquí no hay respuestas correctas. Piensa en cómo reaccionarías de verdad, no en cómo te gustaría.</p>${ctx.goPractice ? '<p class="small" style="margin:-6px 0 14px">¿No lo sabes todavía? <button type="button" class="link" id="prac">Practica primero, sin dinero</button></p>' : ''}
          ${sel(`Tus inversiones bajan ${fmt(test)} en un mes. ¿Qué haces?`, 'reaction', [['', 'Elige'], ['vendo', 'Vendo todo para no perder más'], ['parte', 'Vendo una parte'], ['espero', 'Espero, aunque me incomode'], ['compro', 'Compro más si mis razones siguen en pie']], a.reaction)}
          ${field('¿Cuánto podrías perder en UNA sola inversión y seguir durmiendo tranquilo?', 'lossIdea', v.lossIdea)}${pesos('lossIdea', [1, 2, 5, 10])}<p class="small" style="margin:-6px 0 14px">Imagina que esa empresa quiebra y ese dinero no regresa.</p>
          ${field('¿Y cuánto en TODO tu portafolio, sumando todo lo que baje a la vez?', 'lossTotal', v.lossTotal)}${pesos('lossTotal', [5, 10, 20, 30])}<div id="calc"></div>`,
        live: sh => { const x = num($('#lossTotal', sh).value); return x > 0 && P > 0 ? (x < P ? `<p class="note">Verías tu patrimonio pasar de ${M(P)} a ${M(P - x)}. Para volver, tendría que subir ${p0(x / (P - x) * 100)}, no ${p0(x / P * 100)}.</p>` : `<p class="note warn">Es todo tu patrimonio o más.</p>`) : ''; } },
      { t: 'Qué quieres conservar', html: () => `<p class="lbl" style="margin-bottom:14px">No aparta dinero: es un mínimo que quieres conservar. Ese dinero puede estar invertido, pero ninguna decisión debería poder llevarte debajo.</p>
          ${field('¿Cuánto quieres poder ver siempre en tu cuenta, en pesos? (opcional)', 'preserveNominal', v.preserveNominal)}<p class="small" style="margin:-6px 0 14px">Ejemplo: con ${M(100000)} siempre tendrías al menos ${M(100000)}, aunque compren menos con los años.</p>
          ${field('¿Cuánto quieres que siga comprando lo mismo que hoy? (opcional)', 'preserveReal', v.preserveReal)}<p class="small" style="margin:-6px 0 14px">${R.inflation(s) != null ? `Con ${R.inflation(s)}% de inflación, conservar lo que hoy compran ${M(100000)} exige tener ${M(100000 * (1 + R.inflation(s) / 100))} en un año.` : 'Este mínimo crece con la inflación. Falta registrarla en Parámetros.'}</p>
          ${field('¿Cuánto puede estar en inversiones que suben y bajan?', 'riskCapital', v.riskCapital)}${pesos('riskCapital', [10, 25, 50, 75])}<p class="small" style="margin:-6px 0 0">Hoy tienes ${M(ex.risky)}. No es lo que perderías, sino lo que estaría en movimiento.</p>` },
      { t: 'Diversificar', html: () => `<p class="lbl" style="margin-bottom:14px">Porcentajes de tu patrimonio (${M(P)}). Si dejas uno vacío, no se revisa.</p>${[['maxCompany', 'Una sola empresa, contando lo que hay dentro de tus ETFs', [5, 10, 20]], ['maxSector', 'Un sector, como tecnología o bancos', [15, 25, 40]], ['maxInstrument', 'Un solo instrumento, incluido un ETF', [25, 50, 75]], ['maxInst', 'Un solo banco o casa de bolsa', [40, 60, 80]], ['maxFx', 'Inversiones que dependen del dólar', [25, 50, 75]]].map(([f, t, l]) => `${field(t + ' (%)', f, v[f])}${eg(f, l.map(n => [`${n}% · <span class="m">${esc(fmt(P * n / 100))}</span>`, n]))}`).join('')}${field('Total que pondrías en negocios ($)', 'maxBusiness', v.maxBusiness)}<p class="small" style="margin:-6px 0 0">Hoy: ${M(lay.negocio)}. Un negocio no se vende en un día y puedes perderlo completo.</p>` },
      { t: 'Revisa y aprueba', review: true }
    ], q = steps[step], last = step === steps.length - 1;
    if (last) return review(v, a, store);
    openSheet(q.t, `<div class="setup" style="padding-top:0"><div class="stepn">Paso ${step + 1} de ${steps.length}</div></div>${q.html()}<div class="btns" style="margin-top:14px"><button class="btn" id="nx">Continuar</button>${step ? '<button class="btn sec2" id="bk0">Atrás</button>' : ''}</div><p class="small" style="margin-top:10px">Se guarda como borrador: todavía no aplica.</p>`, sh => {
      const read = () => { $$('input', sh).forEach(i => { if (i.id in G.FIELDS) v[i.id] = num(i.value); }); $$('select', sh).forEach(i => { a[i.id] = i.value; }); if ($('#reaction', sh)) a.testLoss = test; };
      const live = () => { const c = $('#calc', sh); if (c && q.live) c.innerHTML = q.live(sh); };
      sh.oninput = () => { if ($('#nx', sh)) live(); }; live();
      $$('[data-eg]', sh).forEach(b => b.onclick = () => { $('#' + b.dataset.eg, sh).value = b.dataset.n; $$(`[data-eg="${b.dataset.eg}"]`, sh).forEach(z => z.setAttribute('aria-pressed', z === b)); live(); });
      on(sh, '#nx', () => { read(); store(); wizard(step + 1); }); on(sh, '#bk0', () => { read(); store(); wizard(step - 1); }); on(sh, '#prac', () => { read(); store(); ctx.goPractice(); });
    });
  }
  function review(v, a) {
    const s = S(), c = G.conflicts(s, v, a), P = C.blockTotals(s).patrimonio, act = G.activeLimits(s);
    const un = G.exposures(s).missing.filter(m => ['tipo', 'moneda'].includes(m.k)); if (un.length) c.warns.push('Hay inversiones sin clasificar: por ahora se supone que se pierden completas. Podrás clasificarlas después de aprobar.');
    if (c.capacity && a.income === 'ninguno') c.warns.push('Sin ingresos propios, una pérdida se repone muy despacio.');
    openSheet('Revisa y aprueba', `<div class="setup" style="padding-top:0"><div class="stepn">Paso 6 de 6</div></div>
      ${Object.keys(G.FIELDS).map(f => kv(esc(G.FIELDS[f].label), lim(f, v[f], P))).join('')}
      ${c.capacity?.amount != null ? `<h3 class="h3">Lo que toleras y lo que puedes</h3>${kv('Pérdida que toleras', M(v.lossTotal))}${kv('Pérdida que tu situación permite', M(c.capacity.amount))}${kv('El límite que aplicará', M(Math.min(v.lossTotal, c.capacity.amount)), 'total')}` : ''}
      ${c.errs.length ? `<h3 class="h3">Por corregir</h3>${warn(c.errs)}` : ''}${c.warns.length ? `<h3 class="h3">Toma en cuenta</h3>${warn(c.warns)}` : ''}
      ${!c.errs.length && c.warns.length ? '<label class="toggle"><span>Leí los avisos y quiero aprobarlos así</span><input type="checkbox" class="sw" id="ack"></label>' : ''}
      ${act ? '<p class="small" style="margin-top:12px">Lo que baje tu riesgo aplica hoy. Lo que lo suba aplica en 7 días.</p>' : ''}<p class="err" id="re2"></p>
      <div class="btns" style="margin-top:14px">${c.errs.length ? '' : '<button class="btn" id="ap">Aprobar mis límites</button>'}<button class="btn sec2" id="bk0">Atrás</button><button class="btn danger" id="dd">Descartar borrador</button></div>`, sh => {
      on(sh, '#ap', () => { const x = G.approve(S(), v, { answers: a, ack: !c.warns.length || $('#ack', sh)?.checked }); if (!x.saved) return $('#re2', sh).textContent = x.needAck ? 'Marca que leíste los avisos.' : x.errs[0]; R.setCfg(S(), 'riskDraft', null); rerender(); toast('Límites aprobados'); riskSheet(); });
      on(sh, '#bk0', () => wizard(4)); on(sh, '#dd', () => { R.setCfg(S(), 'riskDraft', null); rerender(); riskSheet(); });
    });
  }
  function classSheet(back) {
    const s = S(), l = G.exposures(s).list.filter(p => !p.cash);
    openSheet('Tus inversiones', l.length ? `<p class="lbl" style="margin-bottom:14px">Con esto se sabe cuánto podrían caer y de qué dependen.</p>${l.map((p, i) => `<div class="acc-set"><div class="hd"><b>${esc(p.name)}</b>${M(p.value)}</div>${sel('Qué es', 'k' + i, [['', 'Elige'], ...Object.entries(G.KINDS)], p.kind)}<div class="row2">${field('Sector', 's' + i, p.sector, 'placeholder="Ej. tecnología"')}${sel('¿Depende del dólar?', 'u' + i, [['', 'Elige'], ['1', 'Sí'], ['0', 'No']], p.usd == null ? '' : p.usd ? '1' : '0')}</div>${G.isFund(p.kind) || s.assets[p.ticker]?.cls === 'etf' ? field('Si es ETF: ¿cuánto pesa su empresa más grande? (%)', 't' + i, p.top, 'inputmode="decimal" placeholder="Está en la ficha del ETF"') : ''}</div>`).join('')}
      <p class="small">Una empresa de Estados Unidos depende del dólar aunque la compres en pesos. En un ETF amplio el sector puede quedar vacío.</p>${G.activeLimits(s) ? '<p class="small">Completar un dato que falta aplica hoy. Cambiar uno que ya estaba, si permite más riesgo, tarda 7 días.</p>' : ''}<div class="btns" style="margin-top:12px"><button class="btn" id="ck">Guardar</button></div>` : '<p class="note">Aún no tienes inversiones registradas.</p>', sh => on(sh, '#ck', () => { l.forEach((p, i) => { const u = $('#u' + i, sh).value; G.setMeta(S(), p.ticker, { kind: $('#k' + i, sh).value, sector: $('#s' + i, sh).value, usd: u === '' ? null : u === '1', top: num($('#t' + i, sh)?.value ?? '') }); }); rerender(); back ? back() : closeSheet(); }));
  }

  // ================= Simulador =================
  function simSheet(d = { type: 'comprar' }) {
    const s = S(), accs = cashAccs(s), hold = G.exposures(s).list.filter(p => !p.cash), big = s.accounts.filter(a => a.block === 'patrimonio' && a.type === 'ahorro').sort((x, y) => (C.balances(s)[y.id] || 0) - (C.balances(s)[x.id] || 0))[0]?.id;
    const buy = d.type === 'comprar', inc = d.type === 'incrementar', sell = d.type === 'vender', biz = d.type === 'negocio', risk = D.isRisk(d), from = d.from || (d.type === 'gasto' ? s.settings.defaultAcc : big);
    const f = [], personal = s.accounts.filter(a => a.block !== 'patrimonio' && ['debito', 'efectivo', 'ahorro'].includes(a.type) && !a.archived).map(a => [a.id, a.name]);
    if (buy) f.push(`<div class="row2">${field('Clave', 'ticker', d.ticker, 'placeholder="Ej. ABC" autocapitalize="characters"')}${field('Nombre', 'name', d.name, 'placeholder="Opcional"')}</div>${sel('Qué es', 'kind', [['', 'Elige'], ...Object.entries(G.KINDS)], d.kind)}<div class="row2">${field('Sector', 'sector', d.sector, 'placeholder="Ej. salud"')}${sel('¿Depende del dólar?', 'usd', [['', 'Elige'], ['1', 'Sí'], ['0', 'No']], d.usd == null ? '' : d.usd ? '1' : '0')}</div>`);
    if (inc || sell) f.push(sel('Cuál', 'ticker', hold.map(p => [p.ticker, `${p.name} · ${fmt(p.value)}`]), d.ticker));
    if (biz || d.type === 'gasto') f.push(field(biz ? 'Negocio' : 'Qué quieres comprar', 'name', d.name, 'placeholder="Opcional"'));
    if (d.type !== 'mantener') f.push(field('Monto en pesos', 'amt', d.amt, 'class="amount-in" inputmode="decimal" placeholder="$0"'));
    if (!sell && d.type !== 'mantener') f.push(sel('Sale de', 'from', d.type === 'retirar' ? accs.filter(([id]) => ctx.acc(id).block === 'patrimonio') : accs, from));
    if (d.type === 'cambiar') f.push(sel('Va a', 'to', [...accs.map(([id]) => [id, ctx.acc(id).name]), ...O.options(s).filter(o => !o.own).map(o => [o.id, `${o.name} (instrumento guardado)`])], d.to)); if (d.type === 'retirar') f.push(sel('Llega a', 'to', personal, d.to));
    if (sell) f.push(sel('El efectivo se queda en', 'to', [['', 'La casa de bolsa'], ...accs.filter(([id]) => ctx.acc(id).block === 'patrimonio' && ctx.acc(id).type === 'ahorro').map(([id]) => [id, ctx.acc(id).name])], d.to));
    if (risk || sell) f.push(more('Tus supuestos y tu razón', `<p class="small" style="margin-bottom:12px">La app no inventa rendimientos. Escribe cuánto crees que cambiaría en total, no por año.</p><div class="row2">${field('A cuántos años', 'years', d.years ?? 3)}${field('Si sale mal (%)', 'pes', d.pes, 'inputmode="text" placeholder="Ej. -50"')}</div><div class="row2">${field('Lo más razonable (%)', 'base', d.base, 'inputmode="text" placeholder="Ej. 25"')}${field('Si sale muy bien (%)', 'opt', d.opt, 'inputmode="text" placeholder="Ej. 70"')}</div>
      <div class="row2">${biz ? '' : field('Comisión por operación (%)', 'feePct', d.feePct, 'inputmode="decimal" placeholder="Con IVA"')}${field('Impuesto sobre la ganancia (%)', 'taxPct', d.taxPct, 'inputmode="decimal" placeholder="Consúltalo"')}</div>${sell ? '' : `${area('Tu razón: ¿por qué ganaría más que dejarlo donde está?', 'thesis', d.thesis)}${area('¿Qué te haría aceptar que te equivocaste?', 'exitIf', d.exitIf)}`}`, risk || d.base != null));
    openSheet('Simulador', `<p class="lbl">Nada se mueve ni se registra.</p>${sel('Qué quieres simular', 'type', Object.entries(D.TYPES), d.type)}${f.join('')}
      <p class="err" id="se"></p><div class="btns"><button class="btn" id="sgo">Ver qué cambiaría</button></div><div id="so"></div>`, sh => {
      const read = () => { const o = { type: $('#type', sh).value }; for (const k of ['ticker', 'name', 'kind', 'sector', 'from', 'to', 'thesis', 'exitIf']) { const e = $('#' + k, sh); if (e) o[k] = e.value; } for (const k of ['amt', 'years', 'pes', 'base', 'opt', 'feePct', 'taxPct']) { const e = $('#' + k, sh); if (e) o[k] = num(e.value.replace('−', '-')); } const u = $('#usd', sh); if (u) o.usd = u.value === '' ? null : u.value === '1'; return o; };
      $('#type', sh).onchange = () => { const o = read(); simSheet({ type: o.type, amt: o.amt }); };
      // Los resultados anteriores no deben quedar junto a datos distintos
      sh.oninput = () => { const o = $('#so', sh); if (o) o.innerHTML = ''; };
      on(sh, '#sgo', () => { const q = read(), x = D.simulate(S(), q); $('#se', sh).textContent = x.errs[0] || ''; $('#so', sh).innerHTML = x.errs.length ? '' : simResult(q, x); if (!x.errs.length) { $('#so', sh).scrollIntoView({ block: 'start', behavior: 'smooth' }); on(sh, '#sj', () => recordSheet(q, x)); on(sh, '#slim', riskSheet); on(sh, '#scl', () => classSheet(() => simSheet(q))); } });
      if (d.type === 'mantener') $('#sgo', sh).click();
    });
  }
  const SENSE = { mantener: 'Es tu punto de comparación', tu_decision: 'Es tu decisión', rebasa: 'Rebasa tu máximo', sin_datos: 'No se puede saber', no_cabe: 'Hoy tus límites no lo permiten', falta_tesis: 'Falta tu razonamiento', sin_comprobar: 'No se puede comprobar', sin_ventaja: 'No mejora a no hacer nada', desproporcion: 'Arriesgas más de lo que ganarías', estudiar: 'Pasa tus propias reglas' };
  function simResult(d, x) {
    const a = x.before, b = x.after, m = x.max, v = x.versus, z = x.sense, L = x.act?.values, keep = d.type === 'mantener', row = (l, f) => `<tr><td>${l}</td><td>${f(a)}</td>${keep ? '' : `<td>${f(b)}</td>`}</tr>`, pt = (o, n) => (o ? `${p0(o.pct)}<br><span class="small">${esc(o.name)}</span>` : '—');
    const risk = D.isRisk(d);
    return `<h3 class="h3">${keep ? 'Hoy' : 'Antes y después'}</h3><table class="t c3"><thead><tr><th></th><th>Hoy</th>${keep ? '' : '<th>Después</th>'}</tr></thead><tbody>
      ${row('Patrimonio neto', q => M(q.neto))}${row('Capital patrimonial', q => M(q.patrimonio))}${a.negocio || b.negocio ? row('Negocio, aparte', q => M(q.negocio)) : ''}${row('Efectivo inmediato', q => M(q.liquid))}${row('· sin otro destino', q => M(q.spare))}
      ${row('Fondo de emergencia', q => (q.emergency.target == null ? M(q.emergency.has) : `${M(q.emergency.has)}<br><span class="small">${q.emergency.ok ? 'completo' : `faltan ${M(q.emergency.missing)}`}</span>`))}${row('En inversiones que suben y bajan', q => M(q.risky))}
      ${row('Mayor empresa', q => (q.companyPartial ? `${q.company ? `${p0(q.company.pct)} o más<br><span class="small">${esc(q.company.name)}</span>` : na('Sin comprobar')}` : `${pt(q.company)}${q.companyMost > (q.company?.pct || 0) + 0.05 ? `<br><span class="small">hasta ${p0(q.companyMost)} con tus ETFs</span>` : ''}`))}${row('Mayor sector', q => pt(q.sector))}${row('Depende del dólar', q => (q.usdUnknown ? `${p0(q.usdPct)} o más` : p0(q.usdPct)))}${row('Banco con más dinero tuyo', q => pt(q.inst))}</tbody></table>
      <h3 class="h3">Si todo sale mal a la vez</h3><table class="t c3"><thead><tr><th></th><th>Hoy</th>${keep ? '' : '<th>Después</th>'}</tr></thead><tbody>${row('Baja fuerte', q => M(-q.mid.lost))}${row('Muy mal a la vez', q => M(-q.severe.lost))}${row('Capital que quedaría', q => M(q.severe.left))}
      ${x.crisis.before ? `<tr><td>Y además 6 meses sin ingresos</td><td>${cr(x.crisis.before)}</td>${keep ? '' : `<td>${cr(x.crisis.after)}</td>`}</tr>` : ''}</tbody></table><p class="small">${esc(G.STRESS.fuerte.why)}. ${esc(G.STRESS.severa.why)}. Son supuestos, no pronósticos.${risk && d.type === 'negocio' ? ' El dinero del negocio podría perderse aparte.' : ''}</p>
      <h3 class="h3">Tus objetivos</h3>${b.floor == null ? kv('Dinero que proteges', na('Falta tu referencia')) : kv('Dinero que proteges', b.margin >= 0 ? '<span class="pos">Se conserva</span>' : `<span class="neg">Quedas ${M(-b.margin)} abajo</span>`)}${kv('Disponible para disfrutar', b.enjoy == null ? na('Por definir') : keep ? M(b.enjoy) : `<span>${M(a.enjoy ?? 0)} → ${M(b.enjoy)}</span>`)}
      ${b.goals.map((g, i) => kv(`Meta: ${esc(g.name)}`, g.covered < g.saved ? `<span class="neg">Le faltarían ${M(r2(g.saved - g.covered))}</span>` : '<span>Igual</span>')).join('')}${b.target ? kv('Avance a tu meta de patrimonio', `<span>${p0(a.target.pct)}${keep ? '' : ` → ${p0(b.target.pct)}`}</span>`) : ''}
      ${x.broken.length ? `<h3 class="h3">Límites que romperías o empeorarías</h3>${x.broken.map(c => `<p class="note warn">${esc(c.label)}: <span class="m">${c.u === '%' ? p0(c.value) : esc(fmt(c.value))}</span>, tu límite es <span class="m">${c.u === '%' ? c.limit + '%' : esc(fmt(c.limit))}</span>.</p>`).join('')}` : !keep && x.act ? `<p class="note">${b.checks.some(c => c.ok == null) ? `No rompe los límites que se pueden comprobar. Falta información para: ${esc(b.checks.filter(c => c.ok == null).map(c => c.label.toLowerCase()).join('; '))}.` : 'No rompe ninguno de tus límites.'}</p>` : ''}${x.fixed.length ? `<p class="note">Volverías a estar dentro de: ${esc(x.fixed.map(c => c.label.toLowerCase()).join(', '))}.</p>` : ''}
      ${keep ? '' : `<h3 class="h3">Contra no hacer nada, en ${years(v.years)}</h3>${v.rows.length ? `<table class="t c3"><thead><tr><th></th><th>Tendrías</th><th>Contra no hacer nada</th></tr></thead><tbody>${v.rows.map(r => `<tr><td>${esc(r.name)}${r.px != null ? ` <span class="small">${r.px > 0 ? '+' : ''}${r.px}%</span>` : ''}</td><td>${M(r.get)}</td><td>${SM(r.vsNothing)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Escribe tus supuestos para compararlo.</p>'}
      ${v.alt != null && d.type !== 'vender' ? kv('Sin hacer nada tendrías', M(v.alt)) : ''}${v.be != null ? kv('Tendría que subir, solo para empatar', `<span>${p0(v.be)}</span>`) : ''}${v.recover ? kv('Para recuperar lo que pagaste tendría que subir', `<span>${p0(v.recover)}</span>`) : ''}${x.gain != null ? kv(x.gain >= 0 ? 'Ganancia que realizarías' : 'Pérdida que volverías definitiva', SM(x.gain)) : ''}${x.fee ? kv('Comisión', M(-x.fee)) : ''}${x.tax ? kv('Impuesto estimado', M(-x.tax)) : ''}`}
      ${keep ? '' : `<h3 class="h3">Dos preguntas distintas</h3><div class="scn"><b>Máximo según tus límites</b><div class="mid" style="font-size:26px">${m.amount == null ? na('Sin monto') : m.unsure?.length && m.amount > 0 ? na('Sin comprobar') : M(m.amount)}</div>${m.unsure?.length && m.amount > 0 ? `<p class="small">Los demás límites permitirían ${M(m.amount)}, pero falta comprobar uno: ${esc(m.unsure[0].label.toLowerCase())}. ${esc(m.unsure[0].why)} No lo tomes como un monto seguro.</p>` : ''}<p class="small">${m.amount == null ? tx(m.why) : `El límite que aplica: ${esc(m.limit.toLowerCase())}.`} ${risk ? 'Es un tope, no una meta.' : ''}</p>${m.caps.length > 1 ? more('Todos los topes', m.caps.map(c => kv(esc(c.label), M(c.v))).join('')) : ''}</div>
      <div class="scn"><b>¿Cuánto tendría sentido?</b><div class="mid" style="font-size:26px">${z.amount == null ? na(SENSE[z.verdict]) : M(z.amount)}</div>${z.amount != null ? `<p class="act">${esc(SENSE[z.verdict])}</p>` : ''}${z.why.map(w => `<p class="small">${tx(w)}</p>`).join('')}</div>
      ${['limites'].includes(m.code) ? '<button class="btn sec2" id="slim">Ir a mis límites</button>' : ''}${(m.code === 'dato' || m.unsure?.length) && risk ? '<button class="btn sec2" id="scl">Clasificar mis inversiones</button>' : ''}`}
      ${[...new Set([...x.notes, ...v.notes])].length ? `<div class="edu"><b>Ten en cuenta</b>${[...new Set([...x.notes, ...v.notes])].map(n => `<p>${tx(n)}</p>`).join('')}</div>` : ''}
      <div class="btns" style="margin-top:14px"><button class="btn" id="sj">Guardar en mi diario</button></div><p class="small" style="margin-top:8px">Guardar no invierte: la operación la haces tú en tu banco o casa de bolsa.</p>`;
  }
  const cr = c => (c.gap > 0 ? `<span class="neg">Faltarían ${M(c.gap)}</span>` : `<span class="pos">Alcanza</span>`);

  // ================= Diario =================
  function journalSheet() {
    const s = S(), l = J.entries(s), q = J.summary(s), ok = J.verify(s), due = J.dueNow(s);
    openSheet('Diario de decisiones', `<p class="lbl">Guarda lo que pensabas ese día, para aprender después sin engañarte. No se puede editar ni borrar; las correcciones se agregan.</p>
      ${due.length ? `<h3 class="h3">Por revisar</h3><div class="list">${due.map(({ e, f }) => `<button class="item" data-fo="${esc(e.id)}|${f.k}"><span class="tx"><b>${esc(e.title)}</b><span>Ya pasó ${esc(f.label)}</span></span><span class="chev"></span></button>`).join('')}</div>` : ''}
      ${l.length ? `<h3 class="h3">Registros</h3><div class="list">${l.map(e => `<button class="item wrap" data-je="${esc(e.id)}"><span class="tx"><b>${esc(e.title)}</b><span>${esc(J.STATUS[e.status])} · ${esc(dY(e.date))}</span></span><span class="amt">${e.amt ? M(e.amt) : ''}</span></button>`).join('')}</div>
        <p class="small" style="margin-top:12px">${q.enough ? '' : `Con ${q.mature} ${q.mature === 1 ? 'decisión' : 'decisiones'} de más de un año todavía no se distingue la suerte de la habilidad.`}</p>` : '<div class="empty"><b>Aún no hay registros</b>También sirve anotar lo que decides no hacer.</div>'}
      ${ok.ok ? (l.length ? '<p class="small">Registros íntegros: ninguno cambió desde que se guardó.</p>' : '') : warn([`${ok.bad.length + ok.gaps.length} ${ok.bad.length + ok.gaps.length === 1 ? 'registro no coincide' : 'registros no coinciden'} con su huella original o falta uno anterior. Compáralo con un respaldo.`])}
      <div class="btns" style="margin-top:14px"><button class="btn" id="jn">Anotar una oportunidad</button><button class="btn sec2" id="js">Simular una decisión</button></div>`, sh => {
      on(sh, '#jn', () => recordSheet()); on(sh, '#js', () => simSheet()); $$('[data-je]', sh).forEach(b => b.onclick = () => entrySheet(b.dataset.je)); $$('[data-fo]', sh).forEach(b => b.onclick = () => followSheet(...b.dataset.fo.split('|')));
    });
  }
  // Fotografía de lo que se sabía: se guarda cifrada con el resto de tus datos
  const snap = (d, x) => ({ sim: d, max: x.max.amount, limit: x.max.limit || x.max.why, caps: x.max.caps, sense: x.sense.amount, verdict: x.sense.verdict, limitsId: x.act?.id || null, limits: x.act?.values || null, before: brief(x.before), after: brief(x.after), versus: { years: x.versus.years, alt: x.versus.alt, be: x.versus.be, rows: x.versus.rows }, prices: Object.fromEntries(Object.entries(S().prices).map(([k, p]) => [k, { ...p }])), fx: S().fx.USD || null, infl: S().settings.infl || null });
  const brief = m => ({ patrimonio: m.patrimonio, neto: m.neto, liquid: m.liquid, spare: m.spare, risky: m.risky, severe: m.severe.lost, enjoy: m.enjoy, usdPct: r2(m.usdPct) });
  function recordSheet(d = null, x = null) {
    const s = S(), tk = (d?.ticker || '').toUpperCase(), pr = s.prices[tk], src = d?.from && ctx.acc(d.from), rate = src ? C.rateAt(src, todayStr()) : null;
    openSheet('Guardar en mi diario', `${sel('¿Qué decidiste?', 'jst', [['', 'Elige'], ...Object.entries(J.STATUS)], '')}
      ${field('Oportunidad', 'jt', d ? [D.TYPES[d.type], d.name || tk].filter(Boolean).join(': ') : '', 'placeholder="Ej. comprar Empresa Ficticia"')}<div class="row2">${field('Clave (opcional)', 'jk', tk, 'autocapitalize="characters"')}${field('Monto', 'ja', d?.amt)}</div>
      ${area('¿Por qué lo decidiste?', 'jr', '')}${area('Tu razón: ¿por qué funcionaría?', 'jth', d?.thesis)}${area('¿Qué te haría aceptar que te equivocaste?', 'jx', d?.exitIf)}${area('Riesgos', 'jri', '')}${area('Alternativas que comparaste', 'jal', '', 'Ej. ETF amplio, CETES, no hacer nada')}${area('Información que tenías', 'ji', '', 'Datos, fechas y enlaces')}
      ${more('Precios de hoy, para comparar después', `<div class="row2">${field('Precio por título', 'jp', pr?.price)}${sel('Moneda', 'jc', [['MXN', 'Pesos'], ['USD', 'Dólares']], pr?.cur || 'MXN')}</div><div class="row2">${field('Dólar', 'jf', s.fx.USD?.rate)}${field('CETES hoy (%)', 'jbc', '')}</div><div class="row2">${field('ETF del S&amp;P 500, en pesos', 'jbs', '')}${field('Tasa si no haces nada (%)', 'jbn', rate)}</div><div class="row2">${field('Otra referencia (precio)', 'jbx', '')}${field('Cuál', 'jbt', '', 'placeholder="Ej. ETF de FIBRAs"')}</div><p class="small">Lo que dejes vacío no se podrá comparar después: la app no lo inventa.</p>`, true)}
      <p class="err" id="je"></p><div class="btns"><button class="btn" id="jo">Guardar</button></div><p class="small" style="margin-top:8px">Después no se podrá cambiar; solo agregar correcciones.</p>`, sh => on(sh, '#jo', () => {
      const g = id => $(id, sh).value, r = J.record(S(), dev(), { status: g('#jst'), kind: d?.type, title: g('#jt'), ticker: g('#jk'), amt: num(g('#ja')), reason: g('#jr'), thesis: g('#jth'), exitIf: g('#jx'), risks: g('#jri'), alternatives: g('#jal'), info: g('#ji'), price: num(g('#jp')), cur: g('#jc'), fx: num(g('#jf')), years: d?.years, pes: d?.pes, base: d?.base, opt: d?.opt, bench: { sp: num(g('#jbs')), cetes: num(g('#jbc')), nada: num(g('#jbn')), cat: num(g('#jbx')), catName: g('#jbt') }, ctx: x ? snap(d, x) : null });
      if (r.errs.length) return $('#je', sh).textContent = r.errs[0]; rerender(); toast('Guardado en tu diario'); journalSheet();
    }));
  }
  const BN = { sp: 'ETF del S&P 500', cetes: 'CETES', nada: 'No hacer nada' };
  function entrySheet(id) {
    const s = S(), e = J.entries(s).find(q => q.id === id), rel = J.related(s, id, 'correccion'), f = J.followups(s, e), c = e.ctx, t = (l, x) => (x ? `<h3 class="h3">${l}</h3><p style="white-space:pre-wrap">${esc(x)}</p>` : '');
    openSheet('Decisión', `<h3 class="h3" style="margin-top:0">${esc(e.title)}</h3><p class="lbl">${esc(J.STATUS[e.status])} · ${esc(dY(e.date))}${J.intact(e) ? '' : ' · <span class="neg">Cambió después de guardarse</span>'}</p>${e.amt ? kv('Monto', M(e.amt)) : ''}${e.price != null ? kv('Precio ese día', `<span>${esc(e.price)} ${esc(e.cur)}</span>`) : ''}
      ${t('Por qué lo decidiste', e.reason)}${t('Tu razón original', e.thesis)}${t('Qué te haría cambiar de opinión', e.exitIf)}${t('Riesgos', e.risks)}${t('Alternativas', e.alternatives)}${t('Información que tenías', e.info)}
      ${c ? more('Lo que mostraba la app ese día', `${kv('Cabía', c.max == null ? na(c.limit) : M(c.max))}${kv('Tenía sentido', c.sense == null ? na(SENSE[c.verdict]) : M(c.sense))}${kv('Capital patrimonial', M(c.before.patrimonio))}${kv('Pérdida si todo caía', `<span>${M(-c.before.severe)} → ${M(-c.after.severe)}</span>`)}${(c.versus.rows || []).map(r => kv(`${esc(r.name)}, contra no hacer nada`, SM(r.vsNothing))).join('')}`) : ''}
      ${rel.length ? `<h3 class="h3">Correcciones</h3>${rel.map(r => `<p class="note">${esc(dY(r.date))}: ${esc(r.text)}</p>`).join('')}` : ''}
      <h3 class="h3">Seguimiento</h3>${f.map(q => { const v = q.done && J.evaluate(e, q.done); return `<div class="kv"><span>${esc(q.label)}<br><span class="small">${v ? `A los ${q.done.days} días · ${v.noise ? 'Plazo corto: dice poco' : 'Plazo útil'}${v.gainMxn != null ? ` · <span class="m">${esc(fmt(v.gainMxn))}</span>` : ''}` : esc(dY(q.due))}</span>${v ? `<br><span class="small">${Object.entries(v.vs).filter(([, n]) => n != null).map(([k, n]) => `${esc(k === 'cat' ? e.bench.catName || 'Otra' : BN[k])}: ${n > 0 ? '+' : ''}${n} puntos`).join(' · ')}</span>` : ''}</span>${v ? `<span class="${v.pct > 0 ? 'pos' : v.pct < 0 ? 'neg' : ''}">${v.pct == null ? 'Falta un dato' : `${v.pct > 0 ? '+' : ''}${v.pct}%`}</span>` : q.status === 'pendiente' ? `<button class="link" data-f="${q.k}">Registrar</button>` : na(q.status === 'perdido' ? 'No se registró' : 'Aún no')}</div>`; }).join('')}
      <p class="small">Un buen resultado no prueba una buena decisión, ni uno malo una mala. Lo útil es ver si tu razón se cumplió.</p>
      <div class="btns" style="margin-top:14px"><button class="btn sec2" id="jcor">Agregar una corrección</button><button class="btn sec2" id="jbk">Volver al diario</button></div>`, sh => {
      $$('[data-f]', sh).forEach(b => b.onclick = () => followSheet(id, b.dataset.f)); on(sh, '#jbk', journalSheet);
      on(sh, '#jcor', () => openSheet('Agregar una corrección', `<p class="lbl" style="margin-bottom:12px">El registro original se conserva.</p>${area('Qué hay que corregir', 'ct', '')}<p class="err" id="ce"></p><div class="btns"><button class="btn" id="co">Agregar</button></div>`, s2 => on(s2, '#co', () => { const r = J.correct(S(), dev(), id, $('#ct', s2).value); if (r.errs.length) return $('#ce', s2).textContent = r.errs[0]; rerender(); entrySheet(id); })));
    });
  }
  function followSheet(id, h) {
    const s = S(), e = J.entries(s).find(q => q.id === id), pr = s.prices[e.ticker], fresh = pr && C.diffDays(pr.date, todayStr()) <= G.STALE_PRICE && pr.cur === e.cur;
    openSheet(`Seguimiento: ${J.HORIZONS.find(q => q[0] === h)[1]}`, `<p class="lbl" style="margin-bottom:12px">${esc(e.title)}. Se compara con los precios que guardaste el ${esc(dY(e.date))}.</p>${e.thesis ? `<p class="edu" style="margin-bottom:14px">Tu razón: ${esc(e.thesis)}</p>` : ''}
      ${e.price != null ? `<div class="row2">${field(`Precio hoy (${esc(e.cur)})`, 'fp', fresh ? pr.price : '')}${field('Dividendos por título desde entonces', 'fd', '')}</div>` : ''}${e.cur === 'USD' ? field('Dólar hoy', 'fx', s.fx.USD?.rate) : ''}<div class="row2">${e.bench.sp != null ? field('ETF del S&amp;P 500 hoy, en pesos', 'fs', '') : ''}${field('CETES promedio del periodo (%)', 'fc', e.bench.cetes)}</div>${e.bench.cat != null ? field(`${esc(e.bench.catName || 'Otra referencia')} hoy`, 'fk', '') : ''}
      ${sel('¿Tu razón sigue en pie?', 'ft', [['nose', 'No lo sé todavía'], ['sigue', 'Sí, se está cumpliendo'], ['cambio', 'No, algo cambió']], 'nose')}${area('Nota', 'fn', '')}<p class="err" id="fe"></p><div class="btns"><button class="btn" id="fo">Guardar</button></div>`, sh => on(sh, '#fo', () => {
      const g = i => num($(i, sh)?.value ?? ''), r = J.follow(S(), dev(), id, h, { price: g('#fp'), div: g('#fd'), fx: g('#fx'), sp: g('#fs'), cetes: g('#fc'), cat: g('#fk'), thesis: $('#ft', sh).value, note: $('#fn', sh).value });
      if (r.errs.length) return $('#fe', sh).textContent = r.errs[0]; rerender(); entrySheet(id);
    }));
  }
  return { section, bind, simSheet, layersSheet, riskSheet, wizard, markSheet };
}
