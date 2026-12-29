// Pantallas de reparto, escenarios de emergencia y práctica de riesgo. Aquí no hay cálculos:
// se muestran los de reparto.js y tolerancia.js. Nada mueve dinero ni aprueba límites.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as G from './riesgo.js';
import * as P from './reparto.js';
import * as T from './tolerancia.js';
import { fmt } from './insights.js';

export function guideUI(ctx) {
  const { S, $, $$, esc, M, SM, num, openSheet, closeSheet, rerender, save, toast, goLimits } = ctx;
  const { r2, todayStr, monthOf } = C;
  const kv = (l, v, cls = '') => `<div class="kv ${cls}"><span>${l}</span>${v}</div>`, na = t => `<span class="mut">${esc(t)}</span>`;
  const more = (t, html, open = false) => `<details class="more"${open ? ' open' : ''}><summary>${t}</summary>${html}</details>`;
  const field = (l, id, v, x = '') => `<label class="field"><span>${l}</span><input id="${id}" value="${esc(v ?? '')}" inputmode="decimal" ${x}></label>`;
  const tx = x => esc(x).replace(/-?\$\d[\d,]*(\.\d+)?/g, m => `<span class="m">${m}</span>`);
  const on = (sh, id, f) => { const b = $(id, sh); if (b) b.onclick = f; }, chip = (k, v, t, sel) => `<button type="button" class="chip" data-${k}="${v}" aria-pressed="${!!sel}">${t}</button>`;
  const item = (id, t, sub) => `<button class="item wrap" data-gx="${id}"><span class="tx"><b>${t}</b><span>${sub}</span></span><span class="chev"></span></button>`;
  const p1 = n => `${Math.round(n * 10) / 10}`, lack = l => (l.length ? `<h3 class="h3">Qué información falta</h3>${l.map(x => `<p class="note">${tx(x)}</p>`).join('')}` : '');

  // ================= Entrada en Plan =================
  const section = () => {
    const s = S(), z = P.situation(s), t = T.results(s)[0];
    return `<div class="sec"><h2>Tu guía</h2><div class="list">
      ${item('reparto', 'Repartir mi dinero', z.state === 'sin_datos' ? 'Falta información para calcularlo' : z.state === 'provisional' ? 'Escenarios provisionales' : 'Cuánto ahorrar, invertir y disfrutar')}
      ${item('emergencia', 'Mi fondo de emergencia', z.em.target == null ? 'Elige un escenario con tus gastos' : z.em.ok ? (z.under ? 'Completo para lo que declaraste, pero gastas más' : 'Completo') : `Te faltan ${M(z.em.missing)}`)}
      ${item('practica', 'Descubrir mi tolerancia al riesgo', t ? `Última práctica: ${t.broke == null ? 'no vendiste' : `vendiste al perder ${M(t.broke)}`}` : 'Practica con caídas reales, sin dinero')}</div></div>`;
  };
  const bind = v => $$('[data-gx]', v).forEach(b => b.onclick = () => ({ reparto: () => planSheet(), emergencia: () => emergencySheet(), practica: toleranceSheet })[b.dataset.gx]());

  // ================= Reparto =================
  function planSheet(opt = null, view = 'low') {
    const s = S(), p = P.plan(s);
    if (p.state === 'sin_datos') return openSheet('Repartir mi dinero', `<p>Todavía no se puede calcular un reparto sin inventar cifras.</p>${lack(p.missing)}<div class="btns" style="margin-top:16px"><button class="btn" id="pf">Ordenar mis objetivos</button></div>`, sh => on(sh, '#pf', () => prefSheet()));
    const all = [...(p.mine ? [p.mine] : []), ...p.options], o = all.find(x => x.id === opt) || all[0], a = o[view], one = r2(p.income.low) === r2(p.income.mid), y = p.yields, get = k => a.by[k];
    const line = r => kv(`${esc(r.label)}<br><span class="small">${tx(r.rest ? 'Aquí llega lo que queda.' : r.why)}</span>`, r.need == null && !r.amt ? na('Sin definir') : M(r.amt));
    const did = a.rows.some(r => r.done > 0), due = k => (did ? a.todo[k] : get(k)), save2 = r2(due('emergencias') + due('metas')), aim = r2(o.low.by.emergencias + o.low.by.metas + o.low.by.crecimiento + o.low.by.oportunidades);
    openSheet('Repartir mi dinero', `<p class="lbl">${p.state === 'completo' ? `Con ${p.h.months} meses de historial y tus objetivos.` : `<b>Escenario provisional.</b> Falta información para confiar en estas cifras.`} Cada mes se vuelve a calcular.</p>
      <div class="chips" style="margin:14px 0">${all.map(x => chip('o', x.id, esc(x.name), x === o)).join('')}</div>
      <p class="note">Es un plan por mes: sirve para cada ingreso cuando ya llegó. Lo que puedes usar hoy está en Crecer mi patrimonio.</p>
      ${one ? `<p class="small">Ingreso de ${M(a.income)} al mes${p.income.from === 'fijos' ? ', según tus ingresos fijos' : ''}.</p>` : `<div class="seg"><button data-v="low" aria-pressed="${view === 'low'}">Tu peor mes · ${M(p.income.low)}</button><button data-v="mid" aria-pressed="${view === 'mid'}">${p.income.irregular ? 'Promedio' : 'Mes típico'} · ${M(p.income.mid)}</button></div>`}
      ${p.income.irregular ? `<p class="note">La mitad de tus meses o más no recibes ingresos, así que no hay un mes típico: se usa el promedio de ${M(p.income.avg)}. Cuando cobres, guarda lo de los meses sin ingreso.</p>` : one ? '' : '<p class="small">Mes típico: la mitad de tus meses fueron mejores y la mitad peores.</p>'}
      ${a.short > 0 ? `<p class="note warn">No alcanza: faltan ${M(a.short)} para lo indispensable${a.duties ? ' y tus pagos' : ''}. ${one || view === 'mid' ? 'Antes de invertir hay que resolver esto.' : 'En un mes así usarías tus ahorros.'}</p>` : ''}
      ${kv(`Gastos indispensables<br><span class="small">${p.needFrom === 'declarado' ? 'Lo que declaraste en tus límites' : p.needFrom === 'historial' ? 'Mes típico según tus registros' : 'Según tus gastos fijos'}</span>`, M(a.essential))}${p.duties.total ? kv(`Pagos comprometidos<br><span class="small">${esc(p.duties.list.map(d => d.name).join(' · '))}</span>`, M(a.duties)) : ''}
      ${a.rows.map(line).join('')}${a.rest > 0 ? kv('Sin destino: decídelo tú', M(a.rest)) : ''}${kv('Tu ingreso', M(a.income), 'total')}
      <h3 class="h3">${did ? 'Te falta este mes' : 'Con tu ingreso del mes'}</h3>${kv('Ahorrar', M(save2))}${kv('Invertir', M(due('crecimiento')))}${kv('Dejar listo para oportunidades', M(due('oportunidades')))}${kv('Disfrutar', M(get('disfrutar')))}
      <p class="small">${one ? '' : 'Compromete solo lo que alcanza en tu peor mes; lo demás, decídelo en los meses buenos. '}"Invertir" no significa arriesgar: cuánto puede ir a algo que sube y baja lo deciden tus límites.</p>
      ${p.done.savedAll > 0 || p.done.investedAll > 0 ? `<p class="small">Este mes ya pasaste ${M(Math.max(0, p.done.savedAll))} a ahorro y ${M(p.done.investedAll)} a inversión: ya está descontado.</p>` : ''}
      ${o.order.indexOf('crecimiento') < o.order.indexOf('emergencias') && p.em.missing > 0 ? '<p class="note warn">Pusiste crecer antes que tu fondo de emergencia. Mientras el fondo esté incompleto, tus límites no permitirán montos para inversiones de riesgo.</p>' : ''}
      <h3 class="h3">Con ganancias ya cobradas</h3><p class="small">Es otro dinero: lo que cubras con él ya no se pide a tu ingreso.</p>${y.available == null ? `<p class="note">${tx(y.why)}</p>` : `${kv('Disponibles sin tocar el dinero que proteges', M(y.available))}${y.keep > 0 ? kv('Reinvertir para no perder valor', M(y.keep)) : ''}${y.rows.map(r => kv({ emergencias: 'Pasar a tu fondo de emergencia', oportunidades: 'Dejar listo para oportunidades', crecimiento: 'Reinvertir para crecer', disfrutar: 'Disfrutar' }[r.key], M(r.amt))).join('')}${y.why ? `<p class="small">${tx(y.why)}</p>` : ''}${y.included ? '<p class="small">Lo necesario para conservar tu poder de compra ya está descontado.</p>' : ''}`}
      ${lack(p.missing)}
      ${more('De dónde salen estas cifras', `<p class="small">No se usan porcentajes. Primero va lo indispensable, luego lo que ya debes y después tus objetivos en orden. Cada uno recibe lo que le falta para cumplirse; lo que sobra pasa al siguiente.</p>${p.h.rows.length ? `<table class="t"><thead><tr><th>Mes</th><th>Ingreso</th><th>Indispensable</th><th>Lo demás</th></tr></thead><tbody>${p.h.rows.map(r => `<tr><td>${esc(r.ym)}</td><td>${M(r.income)}</td><td>${M(r.need)}</td><td>${M(r.fun)}</td></tr>`).join('')}</tbody></table>${p.h.extra ? `<p class="small">Aparte, ${M(p.h.extra)} de una sola vez: no se cuentan como ingreso de cada mes.</p>` : ''}` : ''}`)}
      <div class="btns" style="margin-top:16px"><button class="btn" id="pf">${p.prefs.order ? 'Cambiar mis objetivos' : 'Ordenar mis objetivos'}</button>${aim > 0 && s.settings.savingsTarget !== aim ? `<button class="btn sec2" id="st">Ahorrar ${M(aim)} cada mes</button>` : ''}</div>
      <p class="small" style="margin-top:10px">Nada se mueve solo. Fijar el ahorro mensual aplica a todos los meses y solo lo descuenta de tu disponible para gastar.</p>`, sh => {
      $$('[data-o]', sh).forEach(b => b.onclick = () => planSheet(b.dataset.o, view)); $$('[data-v]', sh).forEach(b => b.onclick = () => planSheet(o.id, b.dataset.v)); on(sh, '#pf', () => prefSheet());
      on(sh, '#st', () => { const old = s.settings.savingsTarget; S().settings.savingsTarget = aim; rerender(); planSheet(o.id, view); toast('Ahorro mensual actualizado', () => { S().settings.savingsTarget = old; rerender(); planSheet(o.id, view); }); });
    });
  }
  function prefSheet(order = null) {
    const s = S(), q = P.prefs(s), l = order || q.order || Object.keys(P.GOALS), chosen = !!(order || q.order);
    const read = sh => ({ pace: num($('#qp', sh).value), opp: num($('#go2', sh).value), years: num($('#gy', sh).value), target: num($('#gt', sh).value) });
    openSheet('Mis objetivos', `<p class="lbl" style="margin-bottom:10px">Puedes tener varios a la vez. El orden solo decide a cuál se le da dinero primero cuando no alcanza para todos. Lo indispensable y lo que debes siempre van antes.</p>
      <div class="list">${l.map((k, i) => `<div class="item wrap" style="cursor:default"><span class="tx"><b style="white-space:normal">${i + 1}. ${esc(P.GOALS[k])}</b></span>${i ? `<button type="button" class="btn sec2" data-up="${i}" aria-label="Subir ${esc(P.GOALS[k])}" style="width:auto;min-height:44px;padding:0 14px">Subir</button>` : ''}</div>`).join('')}</div>
      <h3 class="h3">Tus metas (opcionales)</h3>${field('¿En cuántos meses quieres completar tu fondo y tu efectivo para oportunidades?', 'qp', q.pace, 'placeholder="Vacío: lo antes posible"')}${field('Efectivo que quieres tener listo para oportunidades ($)', 'go2', q.opp)}
      <div class="row2">${field('Meta de patrimonio ($)', 'gt', R.cfg(s, 'target'))}${field('En cuántos años', 'gy', q.years)}</div>
      <div class="btns" style="margin-top:12px"><button class="btn" id="gs">Guardar</button></div>${chosen ? '' : '<p class="small" style="margin-top:8px">Este orden es solo un punto de partida: al guardar confirmas que es el tuyo.</p>'}`, sh => {
      const keep = l2 => { const v = read(sh); prefSheet(l2); const n = document; for (const [id, x] of [['qp', v.pace], ['go2', v.opp], ['gy', v.years], ['gt', v.target]]) { const e = n.getElementById(id); if (e) e.value = x ?? ''; } };
      $$('[data-up]', sh).forEach(b => b.onclick = () => { const i = +b.dataset.up, a = l.slice(); [a[i - 1], a[i]] = [a[i], a[i - 1]]; keep(a); });
      on(sh, '#gs', () => { const v = read(sh); P.setPrefs(S(), { order: l, pace: v.pace, opp: v.opp, years: v.years }); if ((R.cfg(S(), 'target') || null) !== (v.target || null)) R.setCfg(S(), 'target', v.target); rerender(); planSheet(); });
    });
  }

  // ================= Fondo de emergencia =================
  let eIn = {};
  function emergencySheet() {
    const s = S(), x = P.emergencyCases(s, eIn), z = x.z, big = z.h.biggest, w = eIn.pick, sel = w && x.cases.find(c => c.id === w[0] && !c.lack), amt = sel?.at.find(q => q.m === w[1])?.amt;
    const lasts = c => (!x.has && c.gap > 0 ? '' : c.lasts == null ? (c.gap > 0 ? '' : 'Tus ingresos alcanzarían, según lo que has registrado.') : `Con lo que tienes durarías ${c.lasts >= 60 ? 'más de 5 años' : `${p1(c.lasts)} meses`}.`);
    openSheet('Fondo de emergencia', `${kv('Hoy tienes asignado', M(x.has))}${z.em.target != null ? kv('Tu objetivo aprobado', M(z.em.target)) : ''}
      <h3 class="h3">Tu situación</h3>${field('Gastos indispensables al mes ($)', 'en', eIn.need ?? x.need)}${z.h.need != null ? `<p class="small" style="margin:-6px 0 12px">En tus registros, un mes típico es de ${M(z.h.need)} y el más alto de ${M(z.h.needHigh)}.</p>` : ''}${z.under ? `<p class="note warn">En tus límites declaraste ${M(z.under.declared)}. Con lo que de verdad gastas, tu fondo tendría que ser de ${M(z.under.target)}. Elige abajo un escenario para actualizarlo.</p>` : ''}${z.h.extra ? `<p class="small">Los ${M(z.h.extra)} que recibiste una sola vez no se cuentan como ingreso de cada mes.</p>` : ''}
      ${field('Un gasto imprevisto que podrías tener ($)', 'eu', eIn.unexpected)}${big ? `<p class="small" style="margin:-6px 0 12px">Como referencia, tu gasto más grande del último año fue de ${M(big.amt)}. Piensa en salud, el coche o la casa.</p>` : ''}
      ${more('¿Podrían cambiar tus circunstancias?', `<p class="small" style="margin-bottom:10px">Por ejemplo: mudarte, un hijo, mantener a alguien o cambiar de trabajo.</p>${field('Cuánto más gastarías al mes ($)', 'ex', eIn.extraCost)}${field('Cuánto recibirías al mes ($)', 'ei', eIn.incomeAfter)}`, eIn.extraCost > 0 || eIn.incomeAfter != null)}
      <button class="btn sec2" id="ec">Calcular</button>
      ${x.missing.length ? lack(x.missing) : `<h3 class="h3">Cuánto necesitarías</h3><p class="small">Toca un monto para ver qué significa. La duración la eliges tú: piensa cuánto tardarías en recuperar tus ingresos.</p>
      ${x.cases.map(c => `<div class="scn${c.lack ? ' off' : ''}"><b>${esc(c.name)}</b><p class="small">${tx(c.lack || c.why)}${c.lack ? '' : ` ${lasts(c)}`}</p>${c.lack ? '' : c.at.every(q => q.amt === c.at[0].amt) ? (c.gap > 0 || c.once ? kv('Necesitarías', M(c.at[0].amt)) : '') : `<div class="chips" style="margin-top:10px">${c.at.map(q => chip('c', `${c.id}|${q.m}`, `${q.m} meses · ${M(q.amt)}`, w && w[0] === c.id && w[1] === q.m)).join('')}</div>`}</div>`).join('')}`}
      ${sel ? `<div class="scn" id="ep"><b>${esc(sel.name)}, ${w[1]} meses</b>${kv('Necesitarías', M(amt))}${kv(x.has >= amt ? 'Ya lo tienes cubierto' : 'Te faltaría juntar', M(Math.abs(r2(Math.max(0, amt - x.has)))))}${kv('Equivale a', `<span>${P.asMonths(x.need, amt)} meses de gastos indispensables</span>`)}<div class="btns" style="margin-top:12px"><button class="btn" id="eg">Llevarlo a mis límites</button></div><p class="small" style="margin-top:8px">Queda como borrador. Tu objetivo no cambia hasta que lo apruebes, y bajar un objetivo aprobado tarda 7 días.</p></div>` : ''}
      <p class="edu">No incluye seguros ni indemnizaciones, porque la app no los conoce. Si los tienes, podrían reducir lo que necesitas.</p>`, sh => {
      const read = () => { eIn = { ...eIn, need: num($('#en', sh).value), unexpected: num($('#eu', sh).value), extraCost: num($('#ex', sh).value), incomeAfter: num($('#ei', sh).value) }; };
      const again = () => { const y = sh.scrollTop, st = $('#sheet')?.scrollTop; emergencySheet(); const b = $('#sheet'); if (b && st != null) b.scrollTop = st; return y; };
      on(sh, '#ec', () => { read(); eIn.pick = null; again(); }); $$('[data-c]', sh).forEach(b => b.onclick = () => { read(); const [id, m] = b.dataset.c.split('|'); eIn.pick = [id, +m]; again(); document.getElementById('ep')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
      on(sh, '#eg', () => { P.draftEmergency(S(), x.need, amt); save(); goLimits(); });
    });
  }

  // ================= Práctica de riesgo =================
  function toleranceSheet() {
    const s = S(), v = C.blockTotals(s).patrimonio, l = T.results(s), round = n => { const k = n >= 20000 ? 1000 : 500; return Math.max(k, Math.round(n / k) * k); };
    const opts = v > 0 ? [...new Set([round(v), round(v / 2)])] : [];
    openSheet('Mi tolerancia', `<p>Vas a vivir cinco caídas mes a mes, con un monto en pesos. En cada bajada decides qué harías.</p>
      <p class="note">Cuatro ocurrieron de verdad en la bolsa de Estados Unidos. La otra es una empresa ficticia que nunca se recupera. No te diré cuál es cuál hasta el final.</p>
      <p class="note">Es una práctica: no usa tu dinero ni registra nada en tus cuentas. Con dinero real suele doler más.</p>
      <div style="margin-top:16px">${field('¿Con cuánto quieres practicar? ($)', 'ta', '', 'placeholder="Un monto que te importe"')}</div>${opts.length ? `<div class="chips" style="margin:-4px 0 14px">${opts.map((n, i) => chip('n', n, `${i ? 'La mitad' : 'Tu patrimonio'} · ${M(n)}`)).join('')}</div>` : ''}
      <p class="err" id="te"></p><div class="btns"><button class="btn" id="tg">Empezar</button></div>
      ${l.length ? more(`Prácticas anteriores (${l.length})`, l.map(r => kv(`${esc(r.date)}<br><span class="small">Con ${M(r.amount)}</span>`, r.broke == null ? '<span>No vendiste</span>' : `<span>Vendiste al perder ${M(r.broke)}</span>`)).join('')) : ''}`, sh => {
      $$('[data-n]', sh).forEach(b => b.onclick = () => { $('#ta', sh).value = b.dataset.n; $$('[data-n]', sh).forEach(q => q.setAttribute('aria-pressed', q === b)); });
      on(sh, '#tg', () => { const amount = num($('#ta', sh).value); if (!(amount >= 1000)) return $('#te', sh).textContent = 'Escribe un monto de $1,000 o más.'; const g = { amount, games: T.shuffle(Date.now()).map(id => ({ id, acts: {} })), i: 0, k: 0 }; roundSheet(g); });
    });
  }
  const chart = (rows, n, still = null) => { const w = 320, h = 120, top = Math.max(...rows.flatMap(r => [r.value, r.put]), ...(still || []).map(r => r.value)) * 1.03, x = i => (i / Math.max(1, n)) * (w - 8) + 4, y = v => h - 6 - (v / top) * (h - 12), path = (k, l = rows) => l.map((r, i) => `${i ? 'L' : 'M'}${x(r.m).toFixed(1)} ${y(r[k]).toFixed(1)}`).join('');
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Valor de tu inversión mes a mes" style="width:100%;height:auto;margin:10px 0"><path d="${path('put')}" fill="none" stroke="#c7c7cc" stroke-width="1.5" stroke-dasharray="3 4"/>${still ? `<path d="${path('value', still)}" fill="none" stroke="#8e8e93" stroke-width="1.5"/>` : ''}<path d="${path('value')}" fill="none" stroke="#000" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(rows.at(-1).m)}" cy="${y(rows.at(-1).value)}" r="3.5" fill="#000"/></svg><p class="small">Línea continua: lo que vale. Punteada: lo que pusiste.${still ? ' Gris: si no hubieras hecho nada.' : ''}</p>`; };
  function roundSheet(g) {
    const q = g.games[g.i], e = T.byId(q.id), st = T.stops(e), i = st[g.k], p = T.play(e, g.amount, q.acts), rows = p.rows.slice(0, i + 1), now = rows.at(-1), prev = g.k ? p.rows[st[g.k - 1]] : null, held = now.before;
    openSheet(`Caída ${g.i + 1} de ${g.games.length}`, `<p class="lbl">Han pasado ${i} ${i === 1 ? 'mes' : 'meses'}</p><div class="mid">${M(held)}</div><p>${now.loss > 0 ? `Pierdes <b class="neg">${M(now.loss)}</b> de ${M(now.put)}.` : `Ganas ${M(-now.loss)}.`}${prev ? ` ${held < prev.value ? 'Siguió bajando' : 'No se ha recuperado'} desde tu última decisión, hace ${i - st[g.k - 1]} meses.` : ''}</p>
      ${chart(rows, e.path.length - 1 > 40 ? i + 6 : i + 4)}<p class="note">Nadie sabe qué sigue. Si esto fuera real, ¿qué harías hoy?</p>
      <div class="btns" style="margin-top:12px">${Object.entries(T.ACTIONS).map(([k, t]) => `<button class="btn sec2" data-a="${k}">${t}</button>`).join('')}</div>`, sh => $$('[data-a]', sh).forEach(b => b.onclick = () => {
      q.acts[i] = b.dataset.a; if (b.dataset.a === 'vendo' || g.k + 1 >= st.length) return endSheet(g); g.k++; roundSheet(g);
    }));
  }
  function endSheet(g) {
    const q = g.games[g.i], e = T.byId(q.id), p = T.play(e, g.amount, q.acts), last = g.i + 1 >= g.games.length;
    openSheet(`Así terminó la caída ${g.i + 1}`, `${chart(p.rows, p.months, T.play(e, g.amount).rows)}${kv('Terminaste con', M(p.end))}${kv('Resultado de tus decisiones', SM(p.result))}${kv('Si no hubieras hecho nada', SM(p.hold))}${kv('Duró', `<span>${p.months} meses</span>`)}
      <p class="note">${p.hold > 0 ? 'Esta vez se recuperó. No siempre pasa.' : 'Esta vez no se recuperó: esperar costó más.'}</p><div class="btns" style="margin-top:14px"><button class="btn" id="nx">${last ? 'Ver mi resultado' : 'Siguiente caída'}</button></div>`, sh => on(sh, '#nx', () => { if (last) return resultSheet(g); g.i++; g.k = 0; roundSheet(g); }));
  }
  function resultSheet(g) {
    const t = T.read(g.amount, g.games), s = S(), act = G.activeLimits(s), cp = act ? G.capacity(s, act.values) : null; T.saveResult(s, t); rerender();
    openSheet('Lo que descubriste', `${t.broke == null ? `<p>No vendiste en ninguna caída. Lo más que perdiste en algún momento fue ${M(t.held)}.</p><p class="note">Eso no significa que toleres cualquier pérdida: solo que esta práctica no encontró tu límite. Puedes repetirla con un monto mayor.</p>`
      : t.safe > 0 ? `<p>Vendiste por primera vez al perder ${M(t.broke)}. Hasta ${M(t.safe)} no vendiste ninguna vez.</p>${t.mixed ? `<p class="note">En otra caída aguantaste ${M(t.held)}. Tus respuestas varían, así que se toma la más prudente.</p>` : ''}`
      : `<p>Vendiste desde la primera bajada, al perder ${M(t.broke)}.</p><p class="note">Es información útil: quizá prefieras inversiones que no bajen, o practicar con un monto menor.</p>`}
      <h3 class="h3">Las cinco caídas</h3><table class="t c3"><thead><tr><th></th><th>Tú</th><th>Sin hacer nada</th></tr></thead><tbody>${t.rows.map(r => `<tr><td>${esc(r.name)}<br><span class="small">${r.real ? `Desde ${esc(T.byId(r.id).from.slice(0, 4))} · ` : ''}${r.months} meses · tocó ${M(-r.bottom)}</span></td><td>${SM(r.end)}</td><td>${SM(r.hold)}</td></tr>`).join('')}</tbody></table>
      ${cp?.amount != null ? `<h3 class="h3">Tolerar no es poder</h3>${kv('Pérdida que tu situación permite', M(cp.amount))}<p class="small">Siempre manda la menor de las dos.</p>` : ''}
      <p class="edu">Datos: S&amp;P 500, promedios mensuales en dólares, sin dividendos (serie de Robert Shiller). El promedio mensual suaviza las caídas: hubo días peores. Lo que pasó antes no asegura lo que sigue.</p>
      <div class="btns" style="margin-top:14px">${t.safe > 0 ? `<button class="btn" id="tl">Proponer ${M(t.safe)} en mis límites</button>` : ''}<button class="btn sec2" id="tr">Repetir la práctica</button></div>${t.safe > 0 ? '<p class="small" style="margin-top:8px">Queda como borrador de tu pérdida máxima total. Tú la revisas y la apruebas.</p>' : ''}`, sh => {
      on(sh, '#tl', () => { T.draftTolerance(S(), t); save(); goLimits(); }); on(sh, '#tr', toleranceSheet);
    });
  }
  return { section, bind, planSheet, emergencySheet, toleranceSheet };
}
