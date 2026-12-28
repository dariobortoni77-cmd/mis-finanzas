// Pantallas mínimas de precios automáticos, splits, dividendos y datos atrasados. Diseño provisional: usa los estilos y hojas que ya existen.
import * as I from './inversiones.js';
export function inversionesUI({ S, st, hoy, ahora = Date.now, C, save, rerender, $, $$, esc, M, SM, fmt, dShort, openSheet, closeSheet, toast, manual, form }) {
  const datos = () => { const k = st(); return k && (Object.values(k.px).some(o => Object.keys(o).length) || Object.keys(k.macro.fix || {}).length) ? k : null; };
  const n = x => (x >= 1000 ? x.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(+x.toFixed(4))), pre = p => `<span class="m">${esc(n(p.price))} ${esc(p.cur)}</span>`, us = x => `<span class="m">US$${Math.abs(x).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>`, tit = q => `${+q.toFixed(8)} título${q === 1 ? '' : 's'}`, pc = x => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`, kv = (a, b, c = '') => `<div class="kv ${c}"><span>${a}</span><span>${b}</span></div>`;
  const auto = () => !!S().settings.autoPrices, razon = q => (q === 'estimado' ? 'estimado' : q === 'aproximado' ? 'aproximado' : 'cierre');
  const pendientes = () => { const k = datos(); if (!k) return { filas: [], divs: [] }; return { filas: I.revisa(S(), k, ahora(), hoy()).filas.filter(f => ['split', 'confirmar', 'duda', 'salto'].includes(f.estado)), divs: I.dividendos(S(), k, hoy()) }; };
  const dueno = f => (f.estado === 'split' ? `Split ${f.split.to} a ${f.split.from}: confirma tus títulos` : f.por);

  // Al llegar datos. Solo si tú lo activaste, y nunca con una hoja abierta
  function llega() { const k = datos(); if (!k || !S()?.setupDone || !auto() || !$('#sheetWrap').hidden) return false; const l = I.aplica(S(), k, ahora(), hoy()); if (l.length) save(); return l.length > 0; }

  function nota() {
    const s = S(), v = I.vigencia(s, ahora(), hoy()); if (!v.precios.length && !v.dolar) return ''; const con = v.precios.filter(p => p.date), viejos = v.precios.filter(p => p.nivel === 'viejo' || p.nivel === 'vencido'), d = v.dolar, dv = d && (d.nivel === 'viejo' || d.nivel === 'vencido');
    const f = con.map(p => p.date).sort(), au = con.filter(p => p.auto).length, l = [];
    if (con.length) l.push(`Precios ${au === con.length ? 'de mercado' : au ? 'de mercado y escritos a mano' : 'escritos a mano'}, ${f[0] === f.at(-1) ? `del ${dShort(f[0])}` : `del ${dShort(f[0])} al ${dShort(f.at(-1))}`}.`); else if (v.precios.length) l.push('Agrega precios para ver ganancias y pérdidas.');
    if (d?.rate) l.push(`Dólar ${n(d.rate)}${d.auto ? ' FIX' : ''} del ${dShort(d.date)}.`);
    const w = [...viejos.map(p => `${p.ticker} (${p.jornadas > 98 ? 'más de 98' : p.jornadas} jornadas)`), ...(dv ? [`dólar (${d.dias} días)`] : [])];
    return `<p class="small" style="margin-top:8px">${esc(l.join(' '))}</p>${w.length ? `<p class="note warn" role="status" style="margin-top:8px">${[...viejos, ...(dv ? [d] : [])].some(x => x.nivel === 'vencido') ? 'Datos vencidos' : 'Datos atrasados'}: ${esc(w.join(', '))}. Tu patrimonio usa el último valor conocido.</p>` : ''}`;
  }
  function seccion() {
    const p = pendientes(), por = p.divs.filter(d => d.estado === 'por confirmar'), otros = p.divs.filter(d => d.estado !== 'por confirmar'); if (!p.filas.length && !p.divs.length) return '';
    const it = (a, t, x) => `<button class="item wrap" ${a}><span class="tx"><b>${esc(t)}</b><span>${x}</span></span><span class="chev"></span></button>`;
    return `<div class="sec"><h2>Por confirmar</h2><div class="list">${p.filas.map(f => it(`data-ix="${esc(f.ticker)}"`, f.ticker, esc(dueno(f)))).join('')}${por.map(d => it(`data-dv="${esc(d.ticker)}" data-id="${esc(d.id)}"`, `Dividendo de ${d.ticker}`, `Cerca de ${us(d.bruto)} antes de impuestos · ${esc(dShort(d.pay || d.ex))}`)).join('')}${otros.map(d => it(`data-dv="${esc(d.ticker)}" data-id="${esc(d.id)}"`, `Próximo dividendo de ${d.ticker}`, `${us(d.porTitulo)} por título · se paga ${d.pay ? 'el ' + esc(dShort(d.pay)) : 'en fecha por anunciar'}`)).join('')}</div></div>`;
  }
  function bind(v) { $$('[data-ix]', v).forEach(b => { b.onclick = () => confirma(b.dataset.ix); }); $$('[data-dv]', v).forEach(b => { b.onclick = () => dividendo(b.dataset.dv, b.dataset.id); }); }

  // ---------- Actualizar precios ----------
  function precios() {
    const k = datos(); if (!k) return manual(); const r = I.revisa(S(), k, ahora(), hoy()), e = I.efecto(S(), k, ahora(), hoy()), hay = e.cambia.length > 0;
    const T = { igual: 'Al día', manual: 'Se conserva el tuyo', sin: 'Sin datos' };
    openSheet('Actualizar precios', `
      ${hay ? `<div class="mid">${M(e.despues)}</div><p class="lbl">Tu patrimonio con estos precios. Hoy se ve en ${M(e.antes)}.</p><div style="margin-top:10px">${kv('Por cambio de precio', SM(e.precio))}${e.dolar ? kv('Por el dólar', SM(e.dolar)) : ''}</div>` : '<div class="ok"><b>No hay precios nuevos.</b></div>'}
      <div class="sec"><h2>Detalle</h2><div class="list">${r.filas.map(f => `<div class="item" style="cursor:default"><span class="tx"><b>${esc(f.ticker)}</b><span>${f.estado === 'nuevo' ? `${esc(razon(f.nuevo.q))} del ${esc(dShort(f.nuevo.date))} · ${esc(I.FUENTE[f.nuevo.src] || f.nuevo.src)}` : esc(T[f.estado] || dueno(f))}${f.estado === 'sin' && f.por ? `. ${esc(f.por)}` : ''}</span></span><span class="amt">${f.estado === 'nuevo' ? `${pre(f.nuevo)}${f.actual ? `<small>antes ${esc(n(f.actual.price))}</small>` : ''}` : f.actual ? pre(f.actual) : '—'}</span></div>`).join('')}
      ${r.fx.estado !== 'no' ? `<div class="item" style="cursor:default"><span class="tx"><b>Dólar</b><span>${r.fx.estado === 'nuevo' ? `FIX del ${esc(dShort(r.fx.nuevo.date))} · Banco de México` : r.fx.estado === 'sin' ? 'Sin datos' : T[r.fx.estado]}</span></span><span class="amt">${esc(n((r.fx.estado === 'nuevo' ? r.fx.nuevo : r.fx.actual)?.rate || 0))}${r.fx.estado === 'nuevo' && r.fx.actual ? `<small>antes ${esc(n(r.fx.actual.rate))}</small>` : ''}</span></div>` : ''}</div></div>
      <label class="check" style="margin-top:16px;display:flex;gap:10px;align-items:flex-start"><input type="checkbox" id="ixa" ${auto() ? 'checked' : ''} style="width:22px;height:22px;flex:none"><span>Actualizarlos solos al abrir la app<br><span class="small">Cambia el valor de tus inversiones. Nunca cambia tus títulos ni tu efectivo.</span></span></label>
      <div class="btns" style="margin-top:16px">${hay ? '<button class="btn" id="ixo">Usar estos precios</button>' : ''}<button class="btn sec2" id="ixm">Escribir a mano</button></div>`, sh => {
      $('#ixa', sh).onchange = x => { S().settings.autoPrices = x.target.checked; save(); };
      $('#ixm', sh).onclick = () => { closeSheet(); manual(); }; const o = $('#ixo', sh); if (o) o.onclick = () => { const a = { p: S().prices, f: S().fx }; const p0 = structuredClone(a), l = I.aplica(S(), datos(), ahora(), hoy()); closeSheet(); rerender(); toast('Precios actualizados', () => { for (const t of l) if (t === 'USD') { if (p0.f.USD) S().fx.USD = p0.f.USD; else delete S().fx.USD; } else if (p0.p[t]) S().prices[t] = p0.p[t]; else delete S().prices[t]; rerender(); }); };
    });
  }
  // ---------- Confirmaciones ----------
  function confirma(tk) {
    const f = pendientes().filas.find(x => x.ticker === tk); if (!f) return rerender();
    if (f.estado === 'split') {
      const x = f.split, h = I.posiciones(S()).find(y => y.ticker === tk), q = C.holdings({ ...S(), assets: { ...S().assets, [tk]: { ...S().assets[tk], splits: [...(S().assets[tk]?.splits || []), x] } } })[tk].qty;
      return openSheet(`Split de ${tk}`, `<p>El ${esc(dShort(x.date))}, cada ${x.from === 1 ? 'título se convirtió' : `${x.from} títulos se convirtieron`} en ${x.to}. No ganas ni pierdes: cambian los títulos y el precio.</p>
        <div style="margin-top:12px">${kv('Títulos registrados', tit(h.qty))}${kv('Quedarían', tit(q))}${kv('Costo total', 'No cambia')}</div><p class="small">Compáralo con tu casa de bolsa. Mientras no respondas se conserva el último precio.</p>
        <div class="btns"><button class="btn" id="xs">Ahora tengo ${esc(tit(q))}</button><button class="btn sec2" id="xy">Mis ${esc(tit(h.qty))} ya lo incluyen</button></div>`, sh => {
        const va = ya => { const a = structuredClone(S().assets[tk]?.splits || null), p = S().prices[tk] && { ...S().prices[tk] }; I.resuelveSplit(S(), x, ya); closeSheet(); rerender(); llega() && rerender(); toast('Listo', () => { if (a) S().assets[tk].splits = a; else delete S().assets[tk].splits; if (p) S().prices[tk] = p; rerender(); }); }; $('#xs', sh).onclick = () => va(false); $('#xy', sh).onclick = () => va(true);
      });
    }
    openSheet(`Precio de ${tk}`, `<p>${esc(f.por)}</p><div style="margin-top:12px">${f.actual ? kv(`${f.actual.src ? 'Último usado' : 'El que escribiste'}, ${esc(dShort(f.actual.date))}`, pre(f.actual)) : ''}${kv(`${f.ins.market === 'US' ? 'Estados Unidos' : f.ins.market === 'SIC' ? 'SIC' : 'Bolsa mexicana'}, ${esc(dShort(f.nuevo.date))}`, pre(f.nuevo))}</div><p class="small">${esc([I.FUENTE[f.nuevo.src] + '.', ...(f.limites || [])].join(' '))}</p>
      <div class="btns"><button class="btn" id="xo">Es correcto, usarlo</button><button class="btn sec2" id="xm">Escribir mi precio</button></div>`, sh => { $('#xo', sh).onclick = () => { I.aplica(S(), datos(), ahora(), hoy(), [tk]); closeSheet(); rerender(); toast('Precio actualizado'); }; $('#xm', sh).onclick = () => { closeSheet(); manual(); }; });
  }
  function dividendo(tk, id) {
    const d = pendientes().divs.find(x => x.ticker === tk && x.id === id); if (!d) return rerender(); const listo = d.estado === 'por confirmar';
    openSheet(`Dividendo de ${tk}`, `<div>${kv('Por título', us(d.porTitulo))}${kv(d.estado === 'proximo' ? 'Tus títulos hoy' : 'Tus títulos en la fecha de corte', tit(d.qty))}${kv('Estimado antes de impuestos', us(d.bruto), 'total')}${d.mxn ? kv(`En pesos, dólar del ${esc(dShort(d.fix.date))}`, M(d.mxn)) : ''}${kv('Fecha de corte', esc(dShort(d.ex)))}${kv('Pago', d.pay ? esc(dShort(d.pay)) : 'Por anunciar')}</div>
      <p class="small">${listo ? 'No está registrado. Tu casa de bolsa retiene impuestos: usa las cantidades de tu estado de cuenta.' : d.estado === 'proximo' ? 'Lo recibes si conservas tus títulos hasta antes de la fecha de corte.' : 'Aún no se paga.'}</p>
      ${listo ? '<div class="btns"><button class="btn" id="vo">Registrar</button><button class="btn sec2" id="vn">No lo recibí</button></div>' : ''}`, sh => { if (!listo) return;
      $('#vo', sh).onclick = () => { closeSheet(); const b = { kind: 'dividendo', ticker: tk, acc: d.acc, date: d.pay || d.ex, desc: `Dividendo ${tk}` }; form(d.enPesos ? b : { ...b, cur: 'USD', usd: d.bruto, ...(d.fix ? { fx: d.fix.value } : {}) }); };
      $('#vn', sh).onclick = () => { I.descartaDividendo(S(), tk, id); closeSheet(); rerender(); toast('No se volverá a proponer', () => { S().assets[tk].divNo = S().assets[tk].divNo.filter(x => x !== id); rerender(); }); }; });
  }
  // Dentro de la ficha de una inversión
  function ficha(tk) {
    const s = S(), p = s.prices[tk], r = I.rendimiento(s, datos(), tk, hoy()), v = I.vigencia(s, ahora(), hoy()).precios.find(x => x.ticker === tk); if (!v) return ''; const m = x => (r.cur === 'USD' ? `${x < 0 ? '−' : '+'}${us(x)}` : SM(x));
    return `${p ? kv('Fecha del precio', `${esc(dShort(p.date))} · ${p.src ? esc(I.FUENTE[p.src] || p.src) : 'escrito a mano'}${v.nivel === 'bien' ? '' : ` · <span class="neg">${v.nivel === 'viejo' ? 'atrasado' : 'vencido'}</span>`}`) : ''}
      ${r.ok ? `<h3 style="margin:14px 0 6px">Rendimiento con dividendos y comisiones${r.cur === 'USD' ? ', en dólares' : ''}</h3>${kv('Total', `${m(r.neto)} ${r.pct == null ? '' : pc(r.pct)}`)}${kv('Anual, según tus fechas', r.anual == null ? '<span class="mut">menos de un año</span>' : pc(r.anual))}${r.mes ? kv('Precio, últimos 30 días', pc(r.mes.cambio)) : ''}${r.partes ? `${kv('· Por la inversión', SM(r.partes.activo))}${kv('· Por el dólar', SM(r.partes.dolar))}${kv('· Diferencia con el precio de EE. UU.', SM(r.partes.local))}` : ''}` : `<p class="small">Rendimiento anual: ${esc(r.why[0].toLowerCase() + r.why.slice(1))}</p>`}`;
  }
  return { llega, nota, seccion, bind, precios, ficha, pendientes, datos };
}
