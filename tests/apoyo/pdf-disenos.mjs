// Mide la lectura de PDF con diseños inventados: los imprime Chromium y los lee pdf.js. Ningún banco real, ningún dato real.
// Uso: node tests/apoyo/pdf-disenos.mjs <ruta de pdf.mjs de pdfjs-dist> [carpeta de la app a medir] [semillas]
import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const pw = createRequire(import.meta.url)('playwright'), lib = await import(pathToFileURL(path.resolve(process.argv[2]))), raiz = path.resolve(process.argv[3] || new URL('../..', import.meta.url).pathname), E = await import(raiz + '/js/estado-cuenta.js'), P = await import(raiz + '/js/lector-pdf.js'), SEM = +process.argv[4] || 2;
const f = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), dd = d => String(d).padStart(2, '0'), N = x => x.toUpperCase().replace(/\s+/g, ' ').trim();
const BASE = ['TIENDA NORTE', 'CAFE 24 HORAS', 'SPEI ENVIADO REF 0012345', 'FARMACIA SUR SA DE CV', 'GAS 3000', 'MERCADO EL SOL'], MAS = ['COMPRA EN LINEA CON UNA DESCRIPCION MUY LARGA', 'SUCURSAL CENTRO AUTORIZACION 998877', 'CLAVE DE RASTREO ABC123DEF456GHI789', 'BENEFICIARIO PERSONA INVENTADA UNO', 'RFC XAXX010101000 CONCEPTO RENTA DEPTO'];
const sg = v => (v < 0 ? '-' : '+') + ' $' + f(Math.abs(v)), col = ['Fecha', 'Descripción', 'Retiros', 'Depósitos', 'Saldo'], fila = (x, d) => [d, x.t, x.v < 0 ? f(-x.v) : '', x.v > 0 ? f(x.v) : '', f(x.b)];
const css = (va, pad) => `td{vertical-align:${va};padding:${pad}px 2px;line-height:13px}`, pie = '<div style="font-size:8px;margin-left:30px">Banco Ficticio, S.A. Línea de atención 55 0000 0000 · Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>';
// saldo: false = sin columna de saldo. corta: las filas no se parten entre páginas
const SOLO=process.env.SOLO;const D = {
  'arriba, con espacio': { css: css('top', 5), h: col, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'arriba, sin espacio': { css: css('top', 0), h: col, r: x => fila(x, `${dd(x.d)} NOV`) },
  'centrado, con espacio': { css: css('middle', 5), h: col, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'centrado, sin espacio': { css: css('middle', 0), h: col, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'abajo, sin espacio': { css: css('bottom', 0), h: col, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'partido entre páginas, con pie': { css: css('top', 3) + 'tr{break-inside:auto}', pie, h: col, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'dos fechas': { css: css('top', 3), h: ['Fecha oper.', 'Fecha liq.', 'Concepto', 'Cargos', 'Abonos', 'Saldo'], r: x => { const a = fila(x, `${dd(x.d)}/NOV`); return [a[0], a[0], ...a.slice(1)]; } },
  'signo en el monto': { css: css('top', 4), h: ['Fecha', 'Movimiento', 'Monto'], sinSaldo: true, r: x => [`${x.d} nov 2026`, x.t, sg(x.v)] },
  'sin signo, con saldo': { css: css('top', 4), h: ['Fecha', 'Descripción', 'Importe', 'Saldo'], r: x => [`${dd(x.d)}-NOV-26`, x.t, f(Math.abs(x.v)), f(x.b)] },
  'sin signo ni saldo': { css: css('top', 4), h: ['Fecha', 'Descripción', 'Importe'], sinSaldo: true, r: x => [`${dd(x.d)}-NOV-26`, x.t, f(Math.abs(x.v))] },
  'secciones de retiros y depósitos': { css: css('top', 4), h: ['Fecha', 'Descripción', 'Importe'], sinSaldo: true, sec: true, r: x => [`${dd(x.d)}-NOV-26`, x.t, f(Math.abs(x.v))] },
  'número con decimales en la descripción': { css: css('top', 4), h: col, ext: true, r: x => fila(x, `${dd(x.d)}/11/2026`) },
  'tarjeta: meses y regulares': { css: css('top', 4), card: true, msi: true, h: ['Fecha de la operación', 'Fecha de cargo', 'Descripción del movimiento', 'Monto'], sinSaldo: true, r: x => [`${dd(x.d)}-nov-2026`, `${dd(x.d)}-nov-2026`, x.t, (x.v < 0 ? '+' : '-') + ' $' + f(Math.abs(x.v))] }
};
const b = await pw.chromium.launch(), pg = await b.newPage(); let T = { n: 0, dato: 0, desc: 0, mezcla: 0, callada: 0, signo: 0, pregunta: 0, sobra: 0 };
for (const [name, L] of Object.entries(D).filter(x=>!SOLO||x[0].startsWith(SOLO))) {
  const c = { n: 0, dato: 0, desc: 0, mezcla: 0, callada: 0, signo: 0, pregunta: 0, sobra: 0 };
  for (let sem = 1; sem <= SEM; sem++) for (const n of [9, 70]) {
    let z = sem * 7919 + n; for (let i = 0; i < 5; i++) z = (z * 48271) % 2147483647; const q = k => (z = (z * 48271) % 2147483647) % k; let bal = 500000;
    let r = Array.from({ length: n }, (_, i) => { const v = Math.round((q(5) ? -(1 + q(90000) / 100) : 100 + q(900000) / 100) * 100) / 100, m = [0, 0, 0, 1, 2, 3][q(6)]; return { d: 1 + Math.floor(i * 29 / n), t: [BASE[q(6)], ...Array.from({ length: m }, () => MAS[q(5)]), ...(L.ext && !q(3) ? ['USD 20.50 TC 18.2500'] : [])].join('<br>'), v }; });
    if (L.sec) r = [...r.filter(x => x.v < 0), ...r.filter(x => x.v > 0)]; for (const x of r) { bal = Math.round((bal + x.v) * 100) / 100; x.b = bal; }
    const tabla = (h, l) => `<table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead>${l.map(x => `<tr>${x.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`, k = L.h.findIndex(x => /desc|concep|movim/i.test(x)) + 1;
    const msi = L.msi ? [[`05-oct-2026`, 'MUEBLERIA INVENTADA', '$6,000.00', '$3,500.00', '$500.00', '5 de 12', '0%'], [`11-nov-2026`, 'ELECTRONICA FICTICIA', '$900.00', '$600.00', '$300.00', '1 de 3', '0%']] : null; if (msi) r = [{ d: 5, t: msi[0][1], v: -500, mes: '10' }, { d: 11, t: msi[1][1], v: -300 }, ...r];
    const cuerpo = L.sec ? `<h3>Retiros</h3>${tabla(L.h, r.filter(x => x.v < 0).map(L.r))}<h3>Depósitos</h3>${tabla(L.h, r.filter(x => x.v > 0).map(L.r))}` : (msi ? `<h3>Compras y cargos diferidos a meses sin intereses</h3><div class="m">${tabla(['Fecha de la operación', 'Descripción', 'Monto original', 'Saldo pendiente', 'Pago requerido', 'Núm. de pago', 'Tasa de interés'], msi)}</div><h3>Cargos, abonos y compras regulares</h3>` : '') + tabla(L.h, r.slice(msi ? 2 : 0).map(L.r));
    await pg.setContent(`<style>body{font:10px Arial}table{width:100%;border-collapse:collapse}th{text-align:left}td:nth-child(n+${k + 1}),th:nth-child(n+${k + 1}){text-align:right}.m td:nth-child(2){text-align:left}td:nth-child(${k}){width:260px}thead{display:table-header-group}td:first-child{white-space:nowrap}${L.css}</style><h2>Banco Ficticio</h2><p>Periodo del 01/11/2026 al 30/11/2026</p>${L.sinSaldo ? '' : `<p>Saldo inicial $500,000.00</p><p>Saldo final $${f(bal)}</p>`}<br>${cuerpo}<p style="margin-top:30px">Página informativa. Dudas al 55 0000 0000.</p>`);
    const pdf = new Uint8Array(await pg.pdf({ format: 'Letter', margin: { top: '40px', bottom: '40px', left: '30px', right: '30px' }, ...(L.pie ? { displayHeaderFooter: true, headerTemplate: '<div style="font-size:8px;margin-left:200px">Estado de cuenta de Persona Inventada</div>', footerTemplate: L.pie } : {}) })); let o; c.n += r.length; try { o = E.fromPdf(await P.textos(lib, pdf), { card: !!L.card }); } catch (e) { console.log(name, 'ERROR', e.message); continue; }
    const libre = [...o.rows], falta = []; c.sobra += Math.max(0, o.rows.length - r.length);
    for (const x of r) { const t = N(x.t.replace(/<br>/g, ' ')).slice(0, 160).trim(), j = libre.findIndex(y => +y.date.slice(8) === x.d && Math.abs(Math.abs(y.v) - Math.abs(x.v)) < .005); if (j < 0) { falta.push(x); continue; } const y = libre.splice(j, 1)[0]; c.dato++; const bien = N(y.desc).replace(/ \d+ DE \d+$/, '') === t; if (bien) c.desc++; else { c.mezcla++; if (!y.duda) { c.callada++; if (process.env.VER) console.log(name, n, '\n  era  ', t, '\n  leyó ', N(y.desc)); } } if (y.unsure || o.warns.some(w => w.need)) c.pregunta++; else if (Math.sign(y.v) !== Math.sign(x.v)) c.signo++; }
  }
  for (const k in c) T[k] += c[k]; console.log(`${name.padEnd(40)} movimientos ${c.dato}/${c.n}${c.sobra ? ` (sobran ${c.sobra})` : ''} · descripción exacta ${c.desc} · mal y sin avisar ${c.callada} · signo mal sin avisar ${c.signo} · pregunta signo ${c.pregunta}`);
}
console.log('TOTAL', JSON.stringify(T)); await b.close();
