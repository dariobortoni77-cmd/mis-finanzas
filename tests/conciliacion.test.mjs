// Lectura de estados de cuenta y conciliación. Todos los bancos, comercios y montos son inventados.
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as C from '../js/core.js'; import * as R from '../js/rendimientos.js'; import * as E from '../js/estado-cuenta.js'; import * as Q from '../js/conciliacion.js'; import * as K from '../js/confianza.js'; import { merge } from '../js/sync.js';
let n = 0; const t = async (name, f) => { await f(); n++; console.log('✓', name); }, enc = x => new TextEncoder().encode(x);
const base = () => { const s = C.emptyState(); s.setupDone = true; s.accounts = [{ id: 'd', name: 'Débito Uno', type: 'debito', block: 'cotidiano' }, { id: 'a', name: 'Ahorro Dos', type: 'ahorro', block: 'patrimonio' }, { id: 'c', name: 'Tarjeta Tres', type: 'credito', block: 'cotidiano', cutDay: 28, payDay: 17 }]; for (const [acc, amt] of [['d', 10000], ['a', 50000]]) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc, amt, date: '2026-10-31' }); return s; };
const g = (s, date, amt, desc, x = {}) => C.addTx(s, { kind: 'gasto', cat: 'Comida', acc: 'd', amt, date, desc, ...x });
const st = (rows, x = {}) => { const o = E.fromTable([['Fecha', 'Concepto', 'Monto'], ...rows.map(r => [r[0], r[1], r[2]])], x); if (x.ini != null) { const v = o.rows.reduce((a, r) => a + r.v, 0); o.ini = x.ini; o.fin = C.r2(x.ini + v); } Object.assign(o, x.from ? { from: x.from, to: x.to } : {}); return o; };
const NOV = { from: '2026-11-01', to: '2026-11-30' }, by = (p, k) => p.ask.filter(a => a.type === k);
// Un .xlsx mínimo
const zip = files => { const parts = [], dir = []; let at = 0; for (const [name, txt] of Object.entries(files)) { const nm = enc(name), raw = enc(txt), d = deflateRawSync(raw), h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(8, 8, true); h.setUint32(18, d.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, nm.length, true); const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(10, 8, true); c.setUint32(20, d.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true); parts.push(new Uint8Array(h.buffer), nm, d); dir.push(new Uint8Array(c.buffer), nm); at += 30 + nm.length + d.length; } const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(10, Object.keys(files).length, true); e.setUint32(16, at, true); return new Uint8Array(Buffer.concat([...parts, ...dir, new Uint8Array(e.buffer)])); };

await t('CSV: encabezado con renglones antes, separadores, acentos y saldos', async () => {
  const a = await E.readFile(enc('\ufeffBanco Ficticio;;;;\nCuenta;0000;;;\nFecha;Descripción;Cargo;Abono;Saldo\n03/11/2026;"Café; centro";85,50;;9.914,50\n15/11/2026;Nómina;;12.000,00;21.914,50\n;Total;85,50;12.000,00;\n'));
  assert.deepEqual(a.rows.map(r => [r.date, r.desc, r.v]), [['2026-11-03', 'Café; centro', -85.5], ['2026-11-15', 'Nómina', 12000]]); assert.equal(a.ini, 10000); assert.equal(a.fin, 21914.5); assert.equal(a.checks.balanced, true);
  const b = await E.readFile(new Uint8Array(Buffer.from('Fecha,Descripción,Importe\n13/11/2026,Niño,-10.00\n', 'latin1'))); assert.equal(b.rows[0].desc, 'Niño');
  const c = await E.readFile(enc('Fecha\tConcepto\tRetiros\tDepósitos\tSaldo\n2026-11-02\tA\t10.00\t\t90.00\n2026-11-03\tB\t\t5.00\t95.00\n')); assert.deepEqual(c.rows.map(r => r.v), [-10, 5]);
});
await t('CSV: del más nuevo al más viejo, mes/día, signos deducidos del saldo y movimiento faltante', async () => {
  const a = await E.readFile(enc('Fecha,Concepto,Monto,Saldo\n11/20/2026,C,300,1200\n11/15/2026,B,500,900\n11/02/2026,A,100,1400\n')); assert.deepEqual(a.rows.map(r => [r.date, r.v]), [['2026-11-02', 100], ['2026-11-15', -500], ['2026-11-20', 300]]); assert.ok(a.warns.some(w => w.k === 'primero'));
  const b = await E.readFile(enc('Fecha,Concepto,Cargo,Abono,Saldo\n13/11/2026,A,100,,900\n14/11/2026,C,50,,650\n')); assert.ok(b.warns.some(w => w.k === 'saltos')); assert.equal(b.checks.balanced, false);
  const c = await E.readFile(enc('Fecha,Concepto,Monto\n05/11/2026,A,100\n06/11/2026,B,50\n')); assert.ok(c.warns.some(w => w.k === 'fechas') && c.warns.some(w => w.need)); assert.ok(Q.plan(base(), 'd', c).errs.length);
  const d = await E.readFile(enc('Fecha,Concepto,Monto\n25/11/2026,A,100\nmañana,B,50\n'), { positive: true }); assert.equal(d.rows[0].v, -100); assert.ok(d.warns.some(w => w.k === 'renglones'));
});
await t('Excel: textos compartidos, fechas y números; HTML con nombre de Excel', async () => {
  const x = zip({ 'xl/workbook.xml': '<workbook/>', 'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>', 'xl/sharedStrings.xml': '<sst><si><t>Fecha</t></si><si><t>Descripción</t></si><si><t>Importe</t></si><si><r><t>Café </t></r><r><t>&amp; pan</t></r></si></sst>', 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Aviso</t></is></c></row></sheetData></worksheet>', 'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="D3" t="s"><v>2</v></c></row><row r="4"><c r="A4" s="1"><v>46329</v></c><c r="B4" t="s"><v>3</v></c><c r="D4"><v>-85.5</v></c></row></sheetData></worksheet>' });
  const a = await E.readFile(x); assert.deepEqual(a.rows, [{ date: '2026-11-03', desc: 'Café & pan', v: -85.5, bal: null }]);
  const h = await E.readFile(enc('<html><table><tr><th>Fecha</th><th>Concepto</th><th>Cargo</th><th>Abono</th></tr><tr><td>15/11/2026</td><td>A&nbsp;B</td><td>$1,200.00</td><td></td></tr></table>')); assert.equal(h.rows[0].v, -1200);
});
await t('archivos dañados, vacíos, enormes, con contraseña o de otro tipo: error claro', async () => {
  for (const b of [new Uint8Array(0), enc('hola'), enc('a,b\n1,2\n'), new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]), new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]), enc('Fecha,Concepto,Monto\n'), new Uint8Array(E.LIMITS.bytes + 1), zip({ 'xl/worksheets/sheet1.xml': 'x'.repeat(7e7) })]) await assert.rejects(E.readFile(b), e => e.message.length > 10 && !/undefined|null/.test(e.message));
  await assert.rejects(E.readFile(enc('%PDF-1.4')), e => e.code === 'pdf');
});
const pdf = (rows, xs) => rows.flatMap((r, i) => r.map((text, j) => (text ? { page: 1 + Math.floor(i / 30), x: xs[j] - (j > 1 ? text.length * 5 : 0), y: 40 + (i % 30) * 14, w: text.length * 5, text } : null)).filter(Boolean));
await t('PDF: columnas por posición, descripción en dos renglones, cambio de año', () => {
  const a = E.fromPdf(pdf([['Banco Ficticio'], ['Periodo del 05/12/2026 al 04/01/2027'], ['Saldo inicial', '', '', '', '1,000.00'], ['Fecha', 'Concepto', 'Retiros', 'Depósitos', 'Saldo'], ['28 DIC', 'TIENDA UNO', '200.00', '', '800.00'], ['', 'SUCURSAL CENTRO'], ['02 ENE', 'DEPOSITO', '', '500.00', '1,300.00'], ['Saldo final', '', '', '', '1,300.00']], [20, 80, 320, 420, 520]));
  assert.deepEqual(a.rows.map(r => [r.date, r.desc, r.v]), [['2026-12-28', 'TIENDA UNO SUCURSAL CENTRO', -200], ['2027-01-02', 'DEPOSITO', 500]]); assert.equal(a.from, '2026-12-05'); assert.equal(a.checks.balanced, true); assert.ok(a.period);
  const c = E.fromPdf(pdf([['Periodo: 29-oct-2026 al 28-nov-2026'], ['Fecha de la operación', 'Descripción', 'Monto'], ['03-nov-2026', 'TIENDA DOS', '+ $300.00'], ['10-nov-2026', 'PAGO RECIBIDO', '- $1,000.00']], [20, 120, 520]), { card: true }); assert.deepEqual(c.rows.map(r => r.v), [-300, 1000]);
  assert.throws(() => E.fromPdf([]), /escaneada/);
});

// Una tabla con descripciones de varios renglones. va: dónde queda la fecha (0 arriba, .5 centro, 1 abajo); esp: espacio entre movimientos
const tabla = (movs, { va = 0, esp = 6, cab = ['Fecha', 'Concepto', 'Retiros', 'Depósitos', 'Saldo'], xs = [20, 80, 320, 420, 520], alto = 600, page = 1, y = 60, pie = null } = {}) => {
  const out = [], put = (text, x, y, der) => text && out.push({ page, x: der ? x - text.length * 5 : x, y, w: text.length * 5, text }), head = () => { cab.forEach((h, j) => put(h, xs[j], y, j > 1)); y += 20; }; head();
  for (const [fecha, desc, ...m] of movs) { const d = [].concat(desc), y0 = y + (d.length - 1) * 12 * va, l = []; if (y + d.length * 12 > alto) { if (pie) put(pie, 20, alto + 40); page++; y = 60; if (pie) put('Estado de cuenta inventado', 200, 20); head(); } const b = y + (d.length - 1) * 12 * va; put(fecha, xs[0], b); m.forEach((v, j) => put(v, xs[j + 2], b, true)); d.forEach((t, i) => put(t, xs[1], y + i * 12)); y += d.length * 12 + esp; }
  if (pie) put(pie, 20, alto + 40); return out;
}, dos = n => n.toLocaleString('en-US', { minimumFractionDigits: 2 }), PER = { page: 1, x: 20, y: 20, w: 200, text: 'Periodo del 01/11/2026 al 30/11/2026' };
await t('PDF: descripciones de 1 a 4 renglones, arriba, al centro o abajo, con pie de página: cada texto con su movimiento', () => {
  let z = 5; const q = k => (z = (z * 48271) % 2147483647) % k; for (const va of [0, .5, 1]) for (const esp of [0, 6]) for (let g = 0; g < 12; g++) { let bal = 9e5; const M = Array.from({ length: 60 }, (_, i) => { const v = (1 + q(9e5)) / 100; bal = C.r2(bal - v); return [`${C.pad(1 + Math.floor(i / 2.1))}/11/2026`, Array.from({ length: 1 + q(4) }, (_, j) => `TEXTO ${i} PARTE ${j}`), dos(v), '', dos(bal)]; }), o = E.fromPdf([PER, ...tabla(M, { va, esp, pie: 'Banco Ficticio, atención a clientes' })]); assert.equal(o.rows.length, 60); o.rows.forEach((r, i) => { assert.equal(r.v, -E.money(M[i][2])); const bien = r.desc === M[i][1].join(' '); assert.ok(bien || r.duda, `${va} ${esp}: ${r.desc}`); if (esp) assert.ok(bien, `${va}: ${r.desc}`); }); assert.equal(o.warns.some(w => w.k === 'descripciones'), o.rows.some(r => r.duda)); }
});
await t('PDF de tarjeta: a meses cuenta lo que te cobran este mes, no el total; un pago sin signo se pregunta', () => {
  const cab = ['Fecha', 'Descripción', 'Monto original', 'Saldo pendiente', 'Pago requerido', 'Núm. de pago'], xs = [20, 80, 300, 390, 480, 560];
  const a = E.fromPdf([PER, ...tabla([['05/10/2026', 'MUEBLES', '$6,000.00', '$3,500.00', '$500.00', '5 de 12']], { cab, xs })], { card: true }); assert.deepEqual(a.rows.map(r => [r.v, r.desc]), [[-500, 'MUEBLES 5 de 12']]);
  const b = E.fromPdf([PER, ...tabla([['05/10/2026', 'MUEBLES', '$6,000.00', '$3,500.00'], ], { cab: cab.slice(0, 4), xs }), ...tabla([['06/11/2026', 'CAFE', '50.00'], ['07/11/2026', 'SU PAGO GRACIAS', '900.00']], { cab: ['Fecha', 'Descripción', 'Importe'], xs, y: 200 })], { card: true }); assert.deepEqual(b.rows.map(r => [r.v, !!r.unsure]), [[-50, false], [-900, true]]); assert.ok(b.warns.some(w => w.k === 'meses'));
});
await t('PDF sin signos: lo dicen las secciones o los totales si hay una sola forma; si no, se pregunta uno por uno', () => {
  const T = (y, text, v) => ({ page: 1, x: 20, y, w: 100, text }), cab = ['Fecha', 'Concepto', 'Importe'], M = [['03/11/2026', 'UNO', '100.00'], ['04/11/2026', 'DOS', '250.00'], ['05/11/2026', 'TRES', '75.50']];
  const tot = (a, b) => [T(300, 'Total de cargos'), { page: 1, x: 300, y: 300, w: 40, text: a }, T(320, 'Total de abonos'), { page: 1, x: 300, y: 320, w: 40, text: b }];
  assert.deepEqual(E.fromPdf([PER, ...tabla(M, { cab }), ...tot('175.50', '250.00')]).rows.map(r => r.v), [-100, 250, -75.5]);
  const w = E.fromPdf([PER, ...tabla([['03/11/2026', 'UNO', '100.00'], ['04/11/2026', 'DOS', '100.00']], { cab }), ...tot('100.00', '100.00')]); assert.equal(w.rows.filter(r => r.unsure).length, 2); // no se sabe cuál es cuál
  assert.ok(E.fromPdf([PER, ...tabla([['03/11/2026', 'UNO', '100.00', '']]), ...tot('150.00', '0.00')]).warns.some(x => x.k === 'totales'));
  const sec = E.fromPdf([PER, T(40, 'Retiros'), ...tabla(M.slice(0, 2), { cab }), T(160, 'Depósitos'), ...tabla(M.slice(2), { cab, y: 180 })]); assert.deepEqual(sec.rows.map(r => r.v), [-100, -250, 75.5]);
  const s = base(); g(s, '2026-11-04', 250, 'Dos'); const o = E.fromPdf([PER, ...tabla([...M, ['06/11/2026', 'CUATRO', '100.00'], ['03/11/2026', 'UNO', '100.00']], { cab })]), p = Q.plan(s, 'd', o); assert.equal(p.errs.length, 0); assert.equal(p.same.length, 1); assert.equal(by(p, 'signo').length, 4); assert.equal(p.balance.left ?? 0, 0);
  const ch = Object.fromEntries(by(p, 'signo').map(a => [a.id, a.row.desc === 'TRES' ? 'entro' : 'salio'])), r = Q.apply(s, p, { confirmed: true, choices: ch }); assert.equal(C.balances(s).d + s.review.reduce((a, x) => a + (x.pre.kind === 'ingreso' ? 1 : -1) * x.pre.amt, 0), 10000 - 250 - 300 + 75.5); assert.equal(r.ids.length + r.review, 4); assert.equal(new Set(s.tx.map(t => t.id)).size, s.tx.length);
  const o2 = E.fromPdf([PER, ...tabla([...M, ['06/11/2026', 'CUATRO', '100.00'], ['03/11/2026', 'UNO', '100.00']], { cab })]), p2 = Q.plan(s, 'd', o2); assert.equal(p2.add.length, 0); assert.ok(by(p2, 'signo').length <= s.review.length); r.undo(); assert.equal(C.balances(s).d, 9750);
  const p3 = Q.plan(s, 'd', o2); Q.apply(s, p3, { confirmed: true }); assert.equal(C.balances(s).d, 9750); assert.equal(s.review.filter(r => !r.del).length, 4); // sin contestar no se registra ni se pierde
});
await t('dos iguales sin sentido claro: contestadas o por revisar, siguen siendo dos con identificador propio', () => {
  for (const desc of ['CAFE', 'SPEI ENVIADO']) for (const c of ['salio', 'entro', null]) { const s = base(), o = E.fromPdf([PER, ...tabla([['03/11/2026', desc, '100.00'], ['03/11/2026', desc, '100.00']], { cab: ['Fecha', 'Concepto', 'Importe'] })]), p = Q.plan(s, 'd', o); Q.apply(s, p, { confirmed: true, choices: c ? { p0: c, p1: c } : {} }); const ids = [...s.tx.map(t => t.id), ...s.review.map(r => r.pre.id).filter(Boolean)]; assert.equal(new Set(ids).size, ids.length, `${desc} ${c}`); assert.equal(s.tx.length + s.review.length, 4); const m = merge(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(s))); assert.equal(m.tx.length + m.review.length, 4); }
});
await t('faltantes, ya registrados, monto distinto y fechas corridas', () => {
  const s = base(); g(s, '2026-11-03', 85.5, 'Café'); g(s, '2026-11-10', 540, 'Cena Farolito'); g(s, '2026-11-15', 300, 'Gasolina');
  const p = Q.plan(s, 'd', st([['04/11/2026', 'CAFE CENTRO', -85.5], ['10/11/2026', 'EL FAROLITO', -600], ['20/11/2026', 'GASOLINERA', -300], ['22/11/2026', 'SUPER NUEVO', -450]], { ...NOV, ini: 10000 }));
  assert.equal(p.same.length, 1); assert.equal(by(p, 'monto').length, 1); assert.equal(by(p, 'posible').length, 1); assert.equal(p.add.length, 1); assert.equal(p.balance.left, 0);
  const z = JSON.stringify(s); assert.ok(Q.apply(s, p, {}).errs.length); assert.equal(JSON.stringify(s), z); // sin confirmar no toca nada
  const r = Q.apply(s, p, { confirmed: true, choices: { p1: 'corregir', p2: 'mismo' } }); assert.equal(r.dif, 0); assert.equal(K.facts(s, { asOf: '2026-12-02' }).find(f => f.id === 'saldo:d').state, 'verificado'); assert.equal(K.facts(s, { asOf: '2026-12-02' }).find(f => f.id === 'movs:d').state, 'verificado');
  r.undo(); assert.equal(C.balances(s).d, 10000 - 85.5 - 540 - 300); assert.equal(s.accounts[0].reported, undefined); assert.equal(K.statements(s, 'd').length, 0);
});
await t('duplicados tuyos, ajustes que sobran y los que van en camino: se proponen, no se borran solos', () => {
  const s = base(); g(s, '2026-11-05', 200, 'Cine'); const d = g(s, '2026-11-05', 200, 'Cine'); g(s, '2026-11-29', 90, 'Pan'); C.addTx(s, { kind: 'ajuste', sub: 'conciliacion', acc: 'd', amt: -50, date: '2026-11-20' }); g(s, '2026-11-12', 77, 'Otro');
  const p = Q.plan(s, 'd', st([['05/11/2026', 'CINE', -200], ['25/11/2026', 'PAPELERIA', -50]], { ...NOV, ini: 10000 })), ty = Object.fromEntries(p.extra.map(x => [x.type, x])); assert.deepEqual(Object.keys(ty).sort(), ['ajuste', 'duplicado', 'en_camino', 'sin_banco']); assert.equal(p.balance.left, 0);
  // el ajuste de −50 no se toma como si fuera la compra de 50 que faltaba
  const r = Q.apply(s, p, { confirmed: true, choices: { [ty.duplicado.id]: 'borrar', [ty.ajuste.id]: 'borrar' } }); assert.equal(r.dif, 167); r.undo(); assert.equal(C.liveTx(s).length, 7);
});
await t('dos compras iguales el mismo día son dos; importar de nuevo no agrega nada', () => {
  const s = base(), f = st([['05/11/2026', 'CAFE', -50], ['05/11/2026', 'CAFE', -50], ['06/11/2026', 'SPEI ENVIADO', -700], ['06/11/2026', 'SPEI ENVIADO', -700]], { ...NOV, ini: 10000 }), p = Q.plan(s, 'd', f); assert.equal(p.add.length, 2); assert.equal(p.ask.length, 2);
  const r = Q.apply(s, p, { confirmed: true }); assert.equal(s.review.length, 2); assert.equal(new Set(s.review.map(r => r.id)).size, 2); assert.equal(r.dif, -1400);
  const q = Q.plan(s, 'd', f); assert.equal(q.add.length + q.ask.length + q.extra.length, 0); assert.equal(q.balance.left, 0);
});
await t('transferencia propia: el otro lado registrado como ingreso se une y no cuenta doble', () => {
  const s = base(); C.addTx(s, { kind: 'ingreso', cat: 'Otros ingresos', acc: 'a', amt: 3000, date: '2026-11-08', desc: 'Depósito' }); const inc = () => C.monthStats(s, '2026-11');
  const p = Q.plan(s, 'd', st([['07/11/2026', 'SPEI ENVIADO', -3000]], { ...NOV, ini: 10000 })); assert.equal(by(p, 'transferencia').length, 1); const tot = () => C.balances(s).d + C.balances(s).a; assert.equal(tot(), 63000);
  const r = Q.apply(s, p, { confirmed: true, choices: { p0: 'transferencia' } }); assert.equal(tot(), 60000); assert.equal(inc().income, 0); assert.equal(inc().expense, 0); r.undo(); assert.equal(tot(), 63000);
});
await t('pago de tarjeta: no es gasto, aunque lo importes desde las dos cuentas', () => {
  const s = base(); g(s, '2026-11-02', 2000, 'Llantas', { acc: 'c' }); const e0 = C.monthStats(s, '2026-11').expense;
  Q.apply(s, Q.plan(s, 'd', st([['15/11/2026', 'PAGO TARJETA DE CREDITO', -2000]], { ...NOV, ini: 10000 })), { confirmed: true });
  const p = Q.plan(s, 'c', st([['02/11/2026', 'LLANTAS', -2000], ['16/11/2026', 'PAGO RECIBIDO GRACIAS', 2000]], { ...NOV, card: true, ini: 0 }), { payFrom: 'd' }); assert.equal(p.same.length, 2); assert.equal(p.add.length + p.ask.length, 0); assert.equal(C.balances(s).c, 0); assert.equal(C.monthStats(s, '2026-11').expense, e0); assert.equal(p.balance.dif, 0);
});
await t('comisiones, IVA, intereses e ISR: cada uno en su lugar', () => {
  const s = base(), p = Q.plan(s, 'a', st([['30/11/2026', 'RENDIMIENTO PAGADO', 400], ['30/11/2026', 'ISR RETENIDO', -40], ['30/11/2026', 'COMISION POR MANEJO DE CUENTA', -10]], { ...NOV, ini: 50000 })), k = Object.fromEntries(p.add.map(a => [a.tx.sub || a.tx.kind, a.tx.amt])); assert.deepEqual(k, { rendimiento: 400, isr: -40, comision_cta: -10 });
  Q.apply(s, p, { confirmed: true }); assert.equal(C.balances(s).a, 50350); assert.equal(C.monthStats(s, '2026-11').expense, 0); assert.equal(R.costs(s).total, 50);
  const q = Q.plan(s, 'c', st([['20/11/2026', 'INTERESES DEL PERIODO', -120], ['20/11/2026', 'IVA DE INTERESES', -19.2], ['21/11/2026', 'ANUALIDAD', -900]], { ...NOV, card: true, ini: 0 })); assert.deepEqual(q.add.map(a => a.tx.tag).sort(), ['comision', 'comision', 'interes']);
});
await t('devoluciones: parcial, repetida sin pasar del total y sin compra conocida', () => {
  const s = base(), b = g(s, '2026-11-02', 1000, 'Zapatería Norteña', { cat: 'Ropa' }), p = Q.plan(s, 'd', st([['02/11/2026', 'ZAPATERIA NORTENA', -1000], ['10/11/2026', 'DEVOLUCION ZAPATERIA', 300], ['12/11/2026', 'DEVOLUCION ZAPATERIA', 600], ['14/11/2026', 'DEVOLUCION ZAPATERIA', 300], ['15/11/2026', 'REEMBOLSO XYZ', 45]], { ...NOV, ini: 10000 }));
  assert.deepEqual(p.add.map(a => [a.tx.kind, a.tx.amt, a.tx.cat, a.tx.de]), [['reembolso', 300, 'Ropa', b.id], ['reembolso', 600, 'Ropa', b.id]]); assert.equal(by(p, 'devolucion').length, 2); Q.apply(s, p, { confirmed: true }); assert.equal(C.monthStats(s, '2026-11').byCat.Ropa, 100);
});
await t('compras a meses: la mensualidad no se cuenta otra vez', () => {
  const s = base(); g(s, '2026-10-20', 12000, 'Bici', { acc: 'c', msi: 12 }); const d = C.balances(s).c, p = Q.plan(s, 'c', st([['20/11/2026', 'BICI 02 DE 12 MSI', -1000], ['21/11/2026', 'SILLON 01 DE 06', -500]], { ...NOV, card: true, ini: 1000 })); assert.equal(p.same.length, 1); assert.equal(by(p, 'meses').length, 1); assert.equal(p.balance.left, 0); Q.apply(s, p, { confirmed: true, choices: { p1: 'omitir' } }); assert.equal(C.balances(s).c, d);
});
await t('meses incompletos y estados de cuenta seguidos', () => {
  const s = base(); Q.apply(s, Q.plan(s, 'd', st([['05/11/2026', 'A', -10]], { from: '2026-11-01', to: '2026-11-15', ini: 10000 })), { confirmed: true }); assert.deepEqual(Q.coverage(s, 'd', '2026-10-01', '2026-11-30').map(m => m.state), ['falta', 'parcial']);
  Q.apply(s, Q.plan(s, 'd', st([['20/11/2026', 'B', -10]], { from: '2026-11-20', to: '2026-11-30', ini: 9990 })), { confirmed: true }); assert.equal(Q.coverage(s, 'd', '2026-11-01', '2026-11-30')[0].state, 'completo'); // abre con el mismo saldo con que cerró
});
await t('vista previa vieja, respuesta inválida y cuenta equivocada no se aplican', () => {
  const s = base(), f = st([['05/11/2026', 'A', -10]], { ...NOV, ini: 10000 }), p = Q.plan(s, 'd', f); g(s, '2026-11-01', 5, 'x'); assert.ok(Q.apply(s, p, { confirmed: true }).errs.length); assert.ok(Q.plan(s, 'c', f).errs.length); assert.ok(Q.plan(s, 'zz', f).errs.length);
});
await t('al azar: la diferencia siempre se explica completa, al corregir cuadra, repetir no agrega y deshacer regresa', () => {
  let z = 11; const q = k => (z = (z * 48271) % 2147483647) % k, W = ['Cafe', 'Super', 'Gasolina', 'Farmacia', 'Cine', 'Libreria']; let asked = 0;
  for (let i = 0; i < 500; i++) {
    const s = base(), real = []; for (let k = 0; k < 3 + q(25); k++) real.push(['2026-11-' + C.pad(1 + q(30)), W[q(6)], -(10 + q(40) * 5 + (q(3) ? 0 : .37))]); real.sort((a, b) => a[0].localeCompare(b[0]));
    for (const r of real) { const e = q(10); if (e < 2) continue; const d = e === 3 ? C.addDays(r[0], q(3) - 1) : r[0], amt = e === 4 ? -r[2] + 5 : -r[2]; g(s, d, amt, r[1]); if (e === 5) g(s, d, amt, r[1]); } if (!q(4)) g(s, '2026-10-30', 33, 'viejo');
    const f = st(real.map(r => [r[0], r[1].toUpperCase(), r[2]]), { ...NOV, ini: 10000 }), p = Q.plan(s, 'd', f), b0 = JSON.stringify(C.balances(s)); assert.equal(p.balance.left, 0, `sin explicar en ${i}`); assert.equal(p.same.length + p.add.length + p.ask.length, real.length);
    const ch = {}; for (const a of p.ask) { asked++; ch[a.id] = a.type === 'monto' ? 'corregir' : a.type === 'posible' ? 'mismo' : 'otro'; } for (const x of p.extra) ch[x.id] = 'borrar';
    const r = Q.apply(s, p, { confirmed: true, choices: ch }); assert.deepEqual(r.errs, []); const old = C.liveTx(s).some(t => t.desc === 'viejo'), out = C.liveTx(s).filter(t => t.acc === 'd' && t.date > '2026-11-30').reduce((a, t) => a + t.amt, 0); // solo queda lo anterior y lo que corriste de mes
    assert.equal(r.dif, C.r2((old ? 33 : 0) - out), `no cuadra ${i}`);
    const p2 = Q.plan(s, 'd', f); assert.equal(p2.add.length + p2.ask.length, 0, `repite ${i}`); r.undo(); assert.equal(JSON.stringify(C.balances(s)), b0);
  } assert.ok(asked > 50);
});
await t('dos dispositivos concilian el mismo archivo: al unirse no se duplica lo dudoso', () => { const a = base(), f = st([['06/11/2026', 'SPEI ENVIADO', -700]], { ...NOV, ini: 10000 }), b = JSON.parse(JSON.stringify(a)); Q.apply(a, Q.plan(a, 'd', f), { confirmed: true }); Q.apply(b, Q.plan(b, 'd', f), { confirmed: true }); const m = merge(a, b); assert.equal(m.review.length, 1); assert.equal(K.statements(m, 'd').length, 1); });
console.log(`\n${n} pruebas de conciliación pasaron`);
