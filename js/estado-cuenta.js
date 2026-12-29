// Lectura de estados de cuenta en este dispositivo: CSV o texto, Excel (.xlsx) y renglones de PDF.
// No sabe de bancos: busca los encabezados, las fechas y los montos, y comprueba el resultado con los saldos del propio archivo.
// Nada sale del teléfono. Devuelve { rows: [{ date, desc, v, bal }], from, to, ini, fin, checks, warns }; v positivo = entra dinero (o baja una deuda).
const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(), r2 = n => Math.round(n * 100) / 100, pad = n => String(n).padStart(2, '0');
export const LIMITS = { bytes: 8e6, rows: 20000, unzip: 6e7, cols: 60 };
const MES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
const real = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += 2000; const x = new Date(Date.UTC(y, m - 1, d)); return y > 1999 && y < 2100 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };

// Montos: 1,234.56 · 1.234,56 · $ -1,234.56 · (1,234.56) · 1,234.56- · 500 CR. Devuelve null si no es un monto
export function money(t) {
  if (typeof t === 'number') return isFinite(t) ? r2(t) : null;
  let x = String(t ?? '').replace(/\u2212|\u2013/g, '-').replace(/\s|\$|mxn|mx|m\.n\.|usd/gi, ''); if (!x) return null;
  let sg = 1; if (/^\(.*\)$/.test(x)) { sg = -1; x = x.slice(1, -1); }
  if (/cr$/i.test(x)) x = x.slice(0, -2); else if (/(dr|db)$/i.test(x)) { sg = -1; x = x.slice(0, -2); }
  if (/^[+-]/.test(x)) { if (x[0] === '-') sg = -sg; x = x.slice(1); } else if (/[+-]$/.test(x)) { if (x.at(-1) === '-') sg = -sg; x = x.slice(0, -1); }
  if (!/^\d[\d.,']*$/.test(x)) return null; x = x.replace(/'/g, '');
  const c = x.lastIndexOf(','), p = x.lastIndexOf('.');
  if (c >= 0 && p >= 0) x = c > p ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
  else if (c >= 0) x = /^\d{1,3}(,\d{3})+$/.test(x) ? x.replace(/,/g, '') : /,\d{1,2}$/.test(x) && x.indexOf(',') === c ? x.replace(',', '.') : null;
  else if ((x.match(/\./g) || []).length > 1) x = /^\d{1,3}(\.\d{3})+$/.test(x) ? x.replace(/\./g, '') : null;
  return x == null || !isFinite(+x) ? null : r2(sg * +x);
}
// Fechas. dm: true día/mes, false mes/día. year: para "05 DIC", sin año. Devuelve { d, rest, amb }
export function dateAt(t, { dm = true, year = null } = {}) {
  const x = String(t ?? '').trim(); let m;
  const out = (d, n, amb = false) => (d ? { d, rest: x.slice(n).trim(), amb } : null);
  if ((m = x.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ]\d\d:\d\d(?::\d\d)?\S*)?(?=\s|$)/))) return out(real(m[1], m[2], m[3]), m[0].length);
  if ((m = x.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s\d\d:\d\d(?::\d\d)?)?(?=\s|$)/))) { const [a, b] = dm ? [m[1], m[2]] : [m[2], m[1]]; return out(real(m[3], b, a), m[0].length, +m[1] <= 12 && +m[2] <= 12 && m[1] !== m[2]); }
  if ((m = x.match(/^(\d{1,2})(?:\s+de)?[\s/-]+([a-zA-Z]{3})[a-zA-Z]*\.?(?:(?:\s+de|\s+del)?[\s/-]+(\d{4}|\d{2})(?![\d.,]))?(?=\s|$)/)) && MES[norm(m[2])]) { const y = m[3] || year; return y ? out(real(y, MES[norm(m[2])], m[1]), m[0].length) : { d: null, md: [MES[norm(m[2])], +m[1]], rest: x.slice(m[0].length).trim(), amb: false }; }
  if ((m = x.match(/^([a-zA-Z]{3})[a-zA-Z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?=\s|$)/)) && MES[norm(m[1])]) return out(real(m[3], MES[norm(m[1])], m[2]), m[0].length);
  return null;
}

// ---------- Archivos ----------
export function csv(text) {
  text = text.replace(/^\ufeff/, ''); const head = text.split(/\r?\n/).slice(0, 40), seps = [',', ';', '\t', '|'];
  // El separador que da más columnas de forma pareja
  const sep = seps.map(c => { const n = head.map(l => l.replace(/"[^"]*"/g, '').split(c).length - 1).filter(x => x > 0), by = {}; for (const x of n) by[x] = (by[x] || 0) + 1; const top = Object.entries(by).sort((a, b) => b[1] * b[0] - a[1] * a[0])[0]; return { c, v: top ? top[1] * +top[0] : 0 }; }).sort((a, b) => b.v - a.v)[0].c;
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"' && !cur.trim()) { q = true; cur = ''; } else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; if (rows.length > LIMITS.rows) break; } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const unxml = t => t.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, h) => String.fromCodePoint(+h)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
async function unzip(b, want) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), out = {}; let e = -1, tot = 0;
  for (let i = b.length - 22; i >= 0 && i > b.length - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('El archivo de Excel está dañado o incompleto.');
  for (let i = v.getUint32(e + 16, true), k = v.getUint16(e + 10, true); k > 0; k--) {
    if (v.getUint32(i, true) !== 0x02014b50) throw new Error('El archivo de Excel está dañado.');
    const nl = v.getUint16(i + 28, true), name = new TextDecoder().decode(b.subarray(i + 46, i + 46 + nl)), size = v.getUint32(i + 20, true), how = v.getUint16(i + 10, true), at = v.getUint32(i + 42, true);
    if (v.getUint16(i + 8, true) & 1) throw new Error('El archivo tiene contraseña. Ábrelo y guárdalo sin ella.');
    if (want(name)) {
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = b.subarray(from, from + size);
      if (how === 0) out[name] = new TextDecoder().decode(raw);
      else { // Se cuenta mientras se abre: un archivo pequeño puede inflarse a gigabytes
        const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; tot += value.length; if (tot > LIMITS.unzip) { rd.cancel().catch(() => {}); throw new Error('El archivo es demasiado grande.'); } parts.push(value); }
        out[name] = await new Blob(parts).text();
      }
    }
    i += 46 + nl + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
  }
  return out;
}
const colOf = r => { let n = 0; for (const c of r.replace(/\d/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
export async function xlsx(bytes) {
  const f = await unzip(bytes, n => /^xl\/(worksheets\/sheet\d+|sharedStrings|styles|workbook)\.xml$/.test(n)), sheets = Object.keys(f).filter(n => /sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
  if (!sheets.length) throw new Error('No encontré hojas en el archivo.');
  const str = [...(f['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => unxml((m[1] || '').replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
  const st = f['xl/styles.xml'] || '', own = Object.fromEntries([...st.matchAll(/<numFmt [^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"/g)].map(m => [m[1], unxml(m[2]).replace(/\[[^\]]*\]|"[^"]*"|\\./g, '')])), xf = [...(st.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] || '').matchAll(/<xf [^>]*?numFmtId="(\d+)"/g)].map(m => +m[1]);
  const isDate = i => { const n = xf[i]; return n != null && ((n >= 14 && n <= 17) || n === 22 || /[dy]/i.test(own[n] || '')); }, epoch = /date1904="(1|true)"/.test(f['xl/workbook.xml'] || '') ? 24107 : 25569;
  const read = xml => { const rows = []; for (const m of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) { const r = []; let k = -1; for (const c of m[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = c[1].match(/\br="([A-Z]+)\d+"/), ty = c[1].match(/\bt="(\w+)"/)?.[1], sty = +(c[1].match(/\bs="(\d+)"/)?.[1] ?? -1), body = c[2] || '', val = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1]; k = ref ? colOf(ref[1]) : k + 1; if (k >= LIMITS.cols) continue; r[k] = ty === 's' ? str[+val] ?? '' : ty === 'inlineStr' ? unxml(body) : val == null ? '' : ty === 'str' || ty === 'e' || ty === 'b' ? unxml(val) : isDate(sty) ? new Date((Math.floor(+val) - epoch) * 864e5).toISOString().slice(0, 10) : +val; } rows.push(Array.from(r, x => x ?? '')); if (rows.length > LIMITS.rows) break; } return rows.filter(r => r.some(x => String(x).trim())); };
  // La hoja que de verdad trae movimientos
  const all = sheets.map(n => read(f[n])); return all.find(r => header(r)) || all[0];
}
// HTML con extensión .xls: así exportan algunos portales
const htmlRows = t => [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(0, LIMITS.rows).map(m => [...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => unxml(c[1].replace(/&nbsp;/g, ' ')).trim())).filter(r => r.some(Boolean));

export async function readFile(bytes, opts = {}) {
  if (!bytes.length) throw new Error('El archivo está vacío.'); if (bytes.length > LIMITS.bytes) throw new Error('El archivo es demasiado grande.');
  const is = (...b) => b.every((x, i) => bytes[i] === x);
  if (is(0x50, 0x4b)) return fromTable(await xlsx(bytes), opts);
  if (is(0xd0, 0xcf, 0x11, 0xe0)) throw new Error('Es un Excel antiguo (.xls) o tiene contraseña. Ábrelo y guárdalo como .xlsx o CSV.');
  if (is(0x25, 0x50, 0x44, 0x46)) throw Object.assign(new Error('Es un PDF.'), { code: 'pdf' });
  let t; if (is(0xff, 0xfe)) t = new TextDecoder('utf-16le').decode(bytes); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { t = new TextDecoder('windows-1252').decode(bytes); }
  return fromTable(/<table/i.test(t.slice(0, 5000)) ? htmlRows(t) : csv(t), opts);
}

// ---------- Tabla → movimientos ----------
const HEAD = { date: /^(fecha|date|dia)\b/, desc: /descrip|concepto|detalle|^movimiento|transacci|comercio|^operacion/, amt: /^(monto|importe|amount|cantidad|valor)\b/, out: /cargo|retiro|debito|egreso|salida/, inn: /abono|deposito|credito|ingreso|entrada/, bal: /^saldo|balance/, ref: /referencia|folio|autoriza/ };
function header(rows) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const h = rows[i].map(norm), at = k => h.findIndex(x => x.length < 60 && HEAD[k].test(x)), c = { date: at('date'), amt: at('amt'), out: at('out'), inn: at('inn'), bal: at('bal'), ref: at('ref') };
    c.desc = h.findIndex((x, j) => HEAD.desc.test(x) && ![c.date, c.amt, c.out, c.inn, c.bal].includes(j)); if (c.desc < 0) c.desc = c.ref;
    if (c.out === c.inn && c.out >= 0) { if (c.amt < 0) c.amt = c.out; c.out = c.inn = -1; } // "Cargo/Abono" en una sola columna
    if (c.date >= 0 && (c.amt >= 0 || c.out >= 0 || c.inn >= 0)) return { i, c };
  }
  return null;
}
export function fromTable(rows, { card = false, positive = null, year = null } = {}) {
  const h = header(rows); if (!h) throw new Error('No encontré columnas de fecha y monto.');
  const { c, i } = h, warns = [], raw = rows.slice(i + 1), cell = (r, k) => (c[k] >= 0 ? r[c[k]] ?? '' : ''), ds = raw.map(r => String(cell(r, 'date'))).filter(Boolean);
  // ¿Día/mes o mes/día? Lo decide el archivo; si no se puede, se toma día/mes y se avisa
  const bad = dm => ds.filter(x => /^\d/.test(x) && !dateAt(x, { dm, year })).length, dm = bad(true) <= bad(false), amb = ds.length && bad(true) === bad(false) && ds.some(x => dateAt(x, { year })?.amb);
  if (amb) warns.push({ k: 'fechas', text: 'No es seguro si las fechas van día/mes o mes/día. Se tomó día/mes.' });
  const out = []; let lost = 0, info = {};
  for (const r of raw) {
    const d = dateAt(cell(r, 'date'), { dm, year }), a = money(cell(r, 'amt')), o = money(cell(r, 'out')), n = money(cell(r, 'inn')), bal = money(cell(r, 'bal')), desc = String(cell(r, 'desc')).replace(/\s+/g, ' ').trim(), txt = norm(r.join(' '));
    if (/saldo (inicial|anterior)/.test(txt) && !(a || o || n)) { info.ini = bal ?? r.map(money).filter(x => x != null).at(-1) ?? null; continue; }
    if (/saldo (final|al corte|actual)/.test(txt) && !(a || o || n)) { info.fin = bal ?? r.map(money).filter(x => x != null).at(-1) ?? null; continue; }
    const v = c.amt >= 0 ? a : o || n ? r2(Math.abs(n || 0) - Math.abs(o || 0)) : null;
    if (!d?.d) { if (v) { if (/^total/.test(txt) || !String(cell(r, 'date')).trim()) continue; lost++; } continue; }
    if (v == null) { if (String(cell(r, 'amt')).trim() || String(cell(r, 'out')).trim() || String(cell(r, 'inn')).trim()) lost++; continue; }
    if (v) out.push({ date: d.d, desc, v, bal });
  }
  if (lost) warns.push({ k: 'renglones', text: `${lost} ${lost === 1 ? 'renglón no se pudo leer' : 'renglones no se pudieron leer'}.`, n: lost });
  // Una sola columna de montos, todos positivos: no dice qué entra y qué sale
  const one = c.amt >= 0 && c.out < 0 && out.length > 0 && out.every(r => r.v > 0); let flip = positive === true;
  if (one && positive == null) { const f = byBalance(out, card); if (f) out.splice(0, out.length, ...f); else { flip = card; warns.push({ k: 'signos', text: card ? 'Todos los montos son positivos: se tomaron como cargos.' : 'Todos los montos son positivos: dime si son cargos o abonos.', need: !card }); } }
  if (flip) for (const r of out) r.v = -r.v;
  return finish(out, { ...info, card, warns });
}
// Con el saldo después de cada movimiento se sabe si entró o salió
function byBalance(l, card) {
  if (l.length < 2 || l.some(r => r.bal == null)) return null; const k = card ? -1 : 1, try1 = q => { const o = q.map(r => ({ ...r })); let ok = 0; for (let i = 1; i < o.length; i++) { const x = r2((o[i].bal - o[i - 1].bal) * k); if (Math.abs(Math.abs(x) - o[i].v) < 0.011) { o[i].v = x; ok++; } } return { o, ok }; };
  const a = try1(l), b = try1([...l].reverse()), w = a.ok >= b.ok ? a : b; if (w.ok < l.length - 1) return null;
  w.o[0].unsure = true; return w.o; // del primero no hay saldo previo: se queda como abono y se marca
}
// Orden, saldos y comprobación. La deuda de una tarjeta se guarda en negativo, como en Norte
function finish(l, { ini = null, fin = null, from = null, to = null, card = false, warns = [] }) {
  if (!l.length) throw new Error('No encontré movimientos en el archivo.');
  const k = card ? -1 : 1, asc = l[0].date <= l.at(-1).date ? l : [...l].reverse(), chain = q => { let n = 0; for (let i = 1; i < q.length; i++) if (q[i].bal != null && q[i - 1].bal != null && Math.abs(r2(q[i - 1].bal * k + q[i].v) - r2(q[i].bal * k)) > 0.011) n++; return n; };
  // Un mismo día puede venir del más nuevo al más viejo: se elige el orden en que cuadran los saldos
  let rows = asc; if (chain(asc) && l[0].date === l.at(-1).date && chain([...l].reverse()) < chain(asc)) rows = [...l].reverse();
  const withB = rows.filter(r => r.bal != null).length === rows.length, breaks = withB ? chain(rows) : null, sum = r2(rows.reduce((x, r) => x + r.v, 0));
  const i0 = ini != null ? r2(ini * k) : withB ? r2(rows[0].bal * k - rows[0].v) : null, f0 = fin != null ? r2(fin * k) : withB ? r2(rows.at(-1).bal * k) : null, dif = i0 != null && f0 != null ? r2(f0 - i0 - sum) : null;
  if (breaks) warns.push({ k: 'saltos', text: `Entre ${breaks} ${breaks === 1 ? 'par de renglones' : 'pares de renglones'} el saldo no cuadra: puede faltar un movimiento en el archivo.`, n: breaks });
  if (dif) warns.push({ k: 'suma', text: `Los movimientos del archivo no suman la diferencia entre su saldo inicial y final (${dif}).`, dif });
  { const n = rows.filter(r => r.unsure).length; if (n) warns.push({ k: 'primero', n, text: n === 1 ? (rows[0].unsure ? 'No se sabe si el primer movimiento entró o salió. Revísalo.' : 'No se sabe si un movimiento entró o salió. Te pregunto.') : `No se sabe si ${n} movimientos entraron o salieron. Te pregunto por cada uno.` }); }
  const ds = rows.map(r => r.date).sort();
  return { rows: rows.map(({ date, desc, v, bal, unsure, duda }) => ({ date, desc, v: r2(v), bal: bal == null ? null : r2(bal * k), ...(unsure ? { unsure } : {}), ...(duda ? { duda } : {}) })), from: from || ds[0], to: to || ds.at(-1), period: !!(from && to), ini: i0, fin: f0, card, checks: { balanced: dif == null ? null : dif === 0 && !breaks, breaks, dif }, warns };
}

// ---------- PDF: recibe los textos con su posición (los da el lector de PDF) ----------
// items: [{ page, x, y, w, text }], y crece hacia abajo. Un renglón son los textos a la misma altura.
// Regla: fecha y monto salen del renglón con fecha. Lo que no se pueda saber (a quién pertenece un texto, si entró o salió) se marca, no se adivina.
export function lines(items) {
  const out = []; for (const p of [...new Set(items.map(i => i.page))].sort((a, b) => a - b)) { const l = []; for (const t of items.filter(i => i.page === p && i.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) { const r = l.at(-1); if (r && Math.abs(r.y - t.y) <= 3) r.t.push(t); else l.push({ page: p, y: t.y, t: [t] }); } for (const r of l) { r.t.sort((a, b) => a.x - b.x); r.text = r.t.map(q => q.text.trim()).join(' ').replace(/\s+/g, ' '); out.push(r); } }
  return out;
}
const AMT = /^[-+(]?\s*\$?\s*[-+]?\s*\d{1,3}(,\d{3})*\.\d{2}\)?\s*[-+]?$|^[-+(]?\$?\d+\.\d{2}\)?[-+]?$/, esAmt = q => AMT.test(q.text.trim());
const PIE = /^(pagina|pag\.?|hoja)\s*\d+|^\d+\s*(de|\/)\s*\d+$/, CORTE = /saldo (inicial|anterior|final|al corte)|^(sub)?total/;
const SECCION = /^(detalle de )?(?:los )?(?:tus )?((?:retiros|cargos|compras|egresos|salidas)(?: (?:y|e) (?:retiros|cargos|compras|comisiones))*|(?:depositos|abonos|ingresos|entradas|pagos)(?: (?:y|e) (?:depositos|abonos|devoluciones|pagos))*)(?: del periodo)?$/;
const ABONA = /\bsu pago\b|pago recibido|pago gracias|gracias por|\babono\b|reembolso|devoluc|bonificac|cashback|reverso|cancelac/;
const cent = v => Math.round(v * 100);

export function fromPdf(items, { card = false } = {}) {
  let l = lines(items); const all = l.map(r => r.text).join('\n'), warns = []; if (!l.length) throw new Error('El PDF no tiene texto: parece una imagen escaneada.');
  // Periodo: "del 01/12/2026 al 31/12/2026", "1 dic 2026 - 31 dic 2026"
  const D = String.raw`(\d{4}-\d\d-\d\d|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}(?:\s+de)?[\s/-]+[A-Za-zé]{3,10}\.?(?:(?:\s+de|\s+del)?[\s/-]+\d{4})?)`, m = all.match(new RegExp(String.raw`(?:periodo|per[ií]odo|del)\s*:?\s*(?:del\s+)?${D}\s*(?:al|a|-|–|hasta)\s*(?:el\s+)?${D}`, 'i'));
  let to = m && dateAt(m[2])?.d, from = m && (dateAt(m[1])?.d || (to && dateAt(m[1], { year: +to.slice(0, 4) })?.d)); if (from && to && from > to) from = `${+from.slice(0, 4) - 1}${from.slice(4)}`; if (!from || !to) from = to = null;
  const y = to ? +to.slice(0, 4) : +(all.match(/\b(20[2-9]\d)\b/)?.[1] || 0) || null, find = re => { for (const r of l) if (re.test(norm(r.text))) { const a = r.t.map(q => (esAmt(q) ? money(q.text) : null)).filter(x => x != null); const b = a.length ? a : [...r.text.matchAll(/[-(]?\$?\s?[\d,]+\.\d{2}\)?-?/g)].map(q => money(q[0])).filter(x => x != null); if (b.length) return b.at(-1); } return null; };
  const ini = find(/saldo (inicial|anterior)|adeudo del periodo anterior/), fin = find(card ? /saldo deudor total|saldo (final|al corte|actual|total)/ : /saldo (final|al corte|actual)/);
  const tOut = find(/^total(es)?( de)?( los| tus)? (cargos|retiros|compras)/), tInn = find(/^total(es)?( de)?( los| tus)? (abonos|depositos|pagos)/);

  const kind = t => { const x = norm(t); return x.length > 40 ? null : /pago requerido|pago mensual|mensualidad/.test(x) ? 'req' : /monto original|importe original/.test(x) ? 'orig' : /saldo pendiente|por pagar/.test(x) ? 'pend' : /^num|no\. de pago|numero de pago|tasa/.test(x) ? 'otro' : HEAD.bal.test(x) ? 'bal' : HEAD.out.test(x) && HEAD.inn.test(x) ? 'amt' : HEAD.out.test(x) ? 'out' : HEAD.inn.test(x) ? 'inn' : HEAD.amt.test(x) ? 'amt' : null; };
  const fecha = r => { const first = r.text; let d = dateAt(first, { year: y }); if (d?.md) d = null; if (d?.d && to && d.d > to && !/^\S*\d{4}/.test(first)) { const b = `${+d.d.slice(0, 4) - 1}${d.d.slice(4)}`; if (b >= from) d.d = b; } return d?.d || null; }; // "28 dic" en un corte de enero

  // Encabezado, en uno o varios renglones ("Monto / original"; "Descripción" puede quedar a media altura)
  const suelto = q => /^(fecha( de)?( la)?( \w+)?|(descripcion|concepto|detalle)( del? (la )?(movimiento|operacion|transaccion|compra))?|movimientos?|comercio|operacion|monto( original)?|importe|saldo( pendiente)?|cargos?|abonos?|retiros?|depositos?|referencia)$/.test(norm(q.text));
  const cabeza = i => {
    const r = l[i]; if (!r || !r.t.some(q => HEAD.date.test(norm(q.text)) || kind(q.text) || suelto(q)) || r.t.some(esAmt) || fecha(r)) return null;
    let n = 1; while (n < 4) { const a = l[i + n - 1], z = l[i + n]; if (!z || z.page !== r.page || z.y - a.y > 14 || z.t.some(esAmt) || fecha(z) || !(z.t.length > 1 ? z.t.every(q => q.text.trim().length <= 24) : suelto(z.t[0]) || (n === 1 && r.t.length > 1 && z.t[0].text.trim().length <= 14 && r.t.some(h => !HEAD.desc.test(norm(h.text)) && h.x < z.t[0].x + z.t[0].w && z.t[0].x < h.x + h.w)))) break; n++; }
    const t = []; for (const z of l.slice(i, i + n)) for (const q of z.t) { const h = t.find(h => q.x < h.x + h.w + 1 && h.x < q.x + q.w + 1); if (h) { const x = Math.min(h.x, q.x); h.w = Math.max(h.x + h.w, q.x + q.w) - x; h.x = x; h.text += ' ' + q.text.trim(); } else t.push({ x: q.x, w: q.w, text: q.text.trim() }); }
    if (!t.some(q => HEAD.date.test(norm(q.text)))) return null; const cols = t.map(q => ({ k: kind(q.text), l: q.x, r: q.x + q.w, c: q.x + q.w / 2 })).filter(q => q.k);
    return cols.some(q => q.k !== 'otro') ? { cols, n, key: norm(t.sort((p, q) => p.x - q.x).map(q => q.text).join(' ')) } : null;
  }, cabs = new Map(); for (let i = 0; i < l.length; i++) { const h = cabeza(i); if (h) { cabs.set(l[i], h); i += h.n - 1; } }
  // Encabezados y pies de página que se repiten a la misma altura no son descripciones
  const rep = new Map(); for (const r of l) if (!r.t.some(esAmt)) { const k = `${Math.round(r.y / 4)}|${norm(r.text).replace(/\d+/g, '#')}`; (rep.get(k) || rep.set(k, new Set()).get(k)).add(r.page); }
  const pages = new Set(l.map(r => r.page)).size, borde = new Map(); l.forEach((r, i) => { const b = borde.get(r.page) || borde.set(r.page, {}).get(r.page); if (cabs.has(r)) b.a ??= r.y; if (fecha(r) && r.t.some(esAmt)) { b.a ??= r.y; b.z = r.y; } });
  // Solo fuera de la tabla: dentro, dos páginas pueden traer el mismo texto a la misma altura
  const lejos = (r, i, d) => { const o = l[i + d]; return !o || o.page !== r.page || Math.abs(o.y - r.y) > 16; }, fuera = (r, i) => { const b = borde.get(r.page); return b.a == null || r.y < b.a && (l.some(q => q.page === r.page && cabs.has(q)) || lejos(r, i, 1)) || r.y > b.z && (lejos(r, i, -1) || PIE.test(norm(l[i - 1].text))); };
  const repite = (r, i) => pages > 1 && fuera(r, i) && (rep.get(`${Math.round(r.y / 4)}|${norm(r.text).replace(/\d+/g, '#')}`)?.size || 0) >= Math.max(2, pages * .6);

  // 1) Qué es cada renglón: movimiento, texto suelto o corte
  let cols = null, sec = 0, tabla = 0, meses = 0; const otra = q => cols?.some(c => c.k === 'otro' && q.x < c.r + 2 && c.l < q.x + q.w + 2); const rows = [], seq = [], corte = () => { if (seq.length && seq.at(-1).k !== 'corte') seq.push({ k: 'corte' }); };
  for (let i = 0; i < l.length; i++) {
    const r = l[i], h = cabs.get(r); if (h) { cols = h.cols; if (seq.pag !== r.page && h.key === seq.cab) seq.push({ k: 'cab', page: r.page, y: r.y }); else { corte(); seq.push({ k: 'cab', page: r.page, y: r.y, nueva: true }); } seq.cab = h.key; seq.pag = r.page; i += h.n - 1; tabla++; continue; }
    const x = norm(r.text), am0 = r.t.filter(esAmt);
    if (PIE.test(x) || (!am0.length && !fecha(r) && repite(r, i))) { seq.push({ k: 'pie', page: r.page, y: r.y }); continue; }
    const s = !am0.length && x.match(SECCION); if (s) { sec = /^(retiros|cargos|compras|egresos|salidas)/.test(s[2]) ? -1 : 1; corte(); continue; }
    if (CORTE.test(x)) { corte(); if (/^total/.test(x)) sec = 0; continue; }
    // Un número con decimales dentro de la descripción no es un monto si hay otro en su columna
    const lim = cols ? Math.min(...cols.map(c => c.l)) - 5 : -1, enCol = am0.filter(q => q.x + q.w >= lim), am = enCol.length ? enCol : cols ? [] : am0, d = fecha(r);
    if (!d || !am.length) { const mio = r.t.filter(q => !otra(q)); if (!mio.length) continue; seq.push({ k: 'txt', tabla, page: r.page, y: r.y, x: mio[0].x, text: mio.map(q => q.text.trim()).join(' '), raro: d || am.length > 0, monto: !d && !!cols && enCol.length > 0 }); continue; }
    const row = { tabla, date: d, page: r.page, y: r.y, v: null, bal: null, desc: '' }; let raw = null, sure = false, orig = null, req = null;
    for (const q of am) {
      const v = money(q.text), dist = c => Math.min(Math.abs(c.r - q.x - q.w), Math.abs(c.c - q.x - q.w / 2)), near = cols && [...cols].sort((a, b) => dist(a) - dist(b))[0];
      const k = near?.k || (am.length > 1 && q === am.at(-1) ? 'bal' : 'amt');
      if (k === 'bal') row.bal = v; else if (k === 'orig') orig = v; else if (k === 'req') req = v; else if (k === 'pend' || k === 'otro') continue; else if (k === 'out') { row.v = -Math.abs(v); sure = true; } else if (k === 'inn') { row.v = Math.abs(v); sure = true; } else raw = { v, t: q.text.trim() };
    }
    if (req != null) { row.v = -Math.abs(req); sure = true; raw = null; } // tabla de compras a meses: cuenta lo que te cobran este mes, nunca el total
    else if (orig != null && row.v == null && !raw) { meses++; corte(); continue; }
    if (raw && row.v == null) { row.v = raw.v; if (/^[-+]|[-+]$|^\(/.test(raw.t.replace('$', '')) || raw.v < 0) { sure = true; if (card) row.v = -raw.v; } else if (sec) { sure = true; row.v = sec * Math.abs(raw.v); } } // en tarjetas + es cargo y − es abono
    if (!row.v) { corte(); continue; }
    const nx = l[i + 1], num = [r, ...(nx && nx.page === r.page && nx.y - r.y < 16 && !fecha(nx) ? [nx] : [])].flatMap(z => z.t.filter(otra)).map(q => q.text.trim()).filter(t => !/%/.test(t)).join(' ').match(/\b\d{1,2}\s*(?:de|\/)\s*\d{1,2}\b/)?.[0] || ''; // "5 de 12"
    const t0 = r.t.filter(q => !am.includes(q) && !otra(q)), pre = t0.map(q => q.text.trim()).join(' '); let rest = dateAt(pre, { year: y })?.rest ?? pre; const again = dateAt(rest, { year: y }); if (again?.d) rest = again.rest;
    row.desc = rest.replace(/\s+/g, ' ').trim(); row.sure = sure; row.num = num; const it = t0.find(q => row.desc && norm(q.text).startsWith(norm(row.desc).slice(0, 6))); row.dx = it ? it.x : null; rows.push(row); seq.push({ k: 'mov', page: r.page, y: r.y, row });
  }
  if (!rows.length) throw new Error('No encontré movimientos en el PDF. Quizá el formato no es compatible: prueba con CSV o Excel.');

  if (meses) warns.push({ k: 'meses', n: meses, text: `${meses} ${meses === 1 ? 'compra a meses no dice' : 'compras a meses no dicen'} cuánto te cobran este mes. No se agregaron.` });
  const sinFecha = seq.filter(e => e.k === 'txt' && e.monto).length; if (sinFecha) warns.push({ k: 'renglones', n: sinFecha, text: `${sinFecha} ${sinFecha === 1 ? 'renglón tiene monto y no pude leer su fecha' : 'renglones tienen monto y no pude leer su fecha'}. Revisa que no falte un movimiento.` });

  // 2) De quién es cada texto suelto
  reparte(seq, rows);
  const mezcla = rows.filter(r => r.duda).length; if (mezcla) warns.push({ k: 'descripciones', n: mezcla, text: `En ${mezcla} ${mezcla === 1 ? 'movimiento' : 'movimientos'} la descripción puede traer texto del de al lado. La fecha y el monto no cambian.` });

  // 3) ¿Entró o salió? El saldo lo dice; si no hay, los totales impresos, cuando solo hay una forma de que sumen
  const k = card ? -1 : 1, dudas = () => rows.filter(r => !r.sure);
  if (dudas().length) {
    const prueba = q => { let n = 0; q.forEach((r, i) => { if (r.sure) return; const p = i ? q[i - 1].bal : null, x = p != null && r.bal != null ? (r.bal - p) * k : null; if (x != null && cent(Math.abs(x)) === cent(Math.abs(r.v))) n++; }); return n; }, rev = [...rows].reverse(), q = prueba(rev) > prueba(rows) ? rev : rows;
    q.forEach((r, i) => { if (r.sure) return; const p = i ? q[i - 1].bal : ini, x = p != null && r.bal != null ? r2((r.bal - p) * k) : null; if (x != null && cent(Math.abs(x)) === cent(Math.abs(r.v))) { r.v = x; r.sure = true; } });
  }
  let u = dudas();
  if (u.length) {
    const meta = tOut != null ? -cent(Math.abs(tOut)) - rows.filter(r => r.sure && r.v < 0).reduce((a, r) => a + cent(r.v), 0) : null, neto = ini != null && fin != null ? cent((fin - ini) * k) - rows.filter(r => r.sure).reduce((a, r) => a + cent(r.v), 0) : null, tot = u.reduce((a, r) => a + cent(Math.abs(r.v)), 0), sale = meta != null ? -meta : neto != null ? (tot - neto) / 2 : tInn != null ? tot - (cent(Math.abs(tInn)) - rows.filter(r => r.sure && r.v > 0).reduce((a, r) => a + cent(r.v), 0)) : null;
    const f = sale != null && Number.isInteger(sale) && sale >= 0 && sale <= tot ? unica(u.map(r => cent(Math.abs(r.v))), sale) : null;
    if (f) u.forEach((r, i) => { r.v = (f[i] ? -1 : 1) * Math.abs(r.v); r.sure = true; });
    else for (const r of u) { r.v = card ? -Math.abs(r.v) : Math.abs(r.v); if (card && !ABONA.test(norm(r.desc))) r.sure = true; } // en una tarjeta, sin signo es compra, salvo que el texto suene a pago o devolución
    u = dudas(); for (const r of u) r.unsure = true;
  }
  const o = finish(rows, { ini, fin, from, to, card, warns }), S = r => Math.abs(r2(r));
  if (!u.length) for (const [t, s, n] of [[tOut, -1, 'cargos'], [tInn, 1, 'abonos']]) if (t != null) { const x = S(rows.filter(r => r.v * s > 0).reduce((a, r) => a + r.v, 0)); if (Math.abs(x - Math.abs(t)) > .011) o.warns.push({ k: 'totales', text: `El PDF dice que los ${n} suman ${Math.abs(t)} y leí ${x}.`, dif: r2(Math.abs(t) - x) }); }
  return o;
}
// ¿Qué montos suman esto? Solo contesta si hay una única combinación (los montos iguales son intercambiables: ahí no se sabe cuál es cuál)
function unica(a, meta) {
  if (a.length > 40) return null; const f = new Map([[0, [1, null]]]), pasos = [f];
  for (const v of a) { const p = pasos.at(-1), n = new Map(); for (const [s, c] of p) { n.set(s, (n.get(s) || 0) + (c[0] ?? c)); if (s + v <= meta) n.set(s + v, (n.get(s + v) || 0) + (c[0] ?? c)); } if (n.size > 60000) return null; pasos.push(new Map([...n].map(([s, c]) => [s, [Math.min(c, 2)]]))); }
  if (pasos.at(-1).get(meta)?.[0] !== 1) return null;
  const out = []; let s = meta; for (let i = a.length; i > 0; i--) { const con = pasos[i - 1].has(s - a[i - 1]); out[i - 1] = con; if (con) s -= a[i - 1]; } return out;
}
// Los textos de una descripción larga van arriba, abajo o a los dos lados de su fecha, según el diseño del banco.
// Se deduce de los casos claros del documento (más espacio entre movimientos que dentro de uno) y se aplica a los demás.
function reparte(seq, rows) {
  const col = new Map(), x0de = t => { if (!col.has(t)) { const r = rows.filter(r => r.tabla === t), dx = r.map(r => r.dx).filter(x => x != null).sort((a, b) => a - b); col.set(t, dx.length > r.length / 2 ? dx[dx.length >> 1] : null); } return col.get(t); };
  for (const e of seq) if (e.k === 'txt') { const x0 = x0de(e.tabla), en = x0 == null ? !e.raro : e.x >= x0 - 6 && e.x <= x0 + (e.raro ? 6 : 40); if (!en) e.k = 'nota'; } // no está en la columna de la descripción
  // Bloques de textos entre dos movimientos de la misma página, o partidos por el cambio de página
  const B = []; let up = null, L = [], roto = false; const cierra = dn => { if (L.length) B.push({ up, dn, l: L, roto }); L = []; roto = false; };
  for (const e of seq) { if (e.k === 'mov') { cierra(e); up = e; } else if (e.k === 'txt') L.push(e); else if (e.k === 'corte' || e.k === 'nota') { cierra(null); up = null; } else if (e.k === 'cab') { if (e.nueva) { cierra(null); up = null; } else roto = true; } }
  cierra(null);
  const gaps = b => { const g = [], p = [b.up, ...b.l, b.dn]; for (let i = 1; i < p.length; i++) g.push(p[i - 1] && p[i] && p[i - 1].page === p[i].page ? p[i].y - p[i - 1].y : null); return g; };
  // paso: distancia entre dos renglones de una misma descripción
  const G = B.flatMap(b => gaps(b).slice(1, -1)).filter(g => g != null), G2 = (G.length ? G : B.flatMap(gaps).filter(g => g != null)).sort((a, b) => a - b), paso = G2.length ? G2[Math.floor(G2.length * .1)] : 12, pega = g => g != null && g <= paso * 1.9 && g <= 30;
  // Corte claro: un espacio mayor que los demás
  const claro = g => { const h = g.map(x => x ?? -1), top = Math.max(...h), i = h.indexOf(top); return h.filter(x => x >= 0).length > 1 && top - Math.max(...h.filter((_, j) => j !== i)) > .7 ? i : null; };
  const junto = (b, fin) => { const g = gaps(b), n = b.l.length; let j = 0; if (fin) while (j < n && pega(g[j])) j++; else while (j < n && pega(g[n - j])) j++; return j; };
  let arriba = 0, abajo = 0; for (const b of B) { const g = gaps(b), c = b.up && b.dn && !g.includes(null) ? claro(g) : null; if (c != null) { abajo += c; arriba += b.l.length - c; } }
  // Sin espacios que lo digan, se descarta el diseño imposible: arriba no puede sobrar texto al final, abajo no puede sobrar al principio,
  // y centrado cada fecha lleva lo mismo a cada lado
  let modo = abajo && !arriba ? 'abajo' : arriba && !abajo ? 'arriba' : arriba && abajo ? 'centro' : null, seguro = !!modo;
  if (!modo && B.length) {
    const por = new Map(B.filter(b => b.dn).map(b => [b.dn, b])), tras = new Map(B.filter(b => b.up).map(b => [b.up, b])); let ini = 0, fin = 0, centro = true, a = 0, sabe = false;
    let ant = null; for (const e of seq) { if (e.k !== 'mov') { if (e.k === 'corte' || e.nueva) { ant = null; sabe = false; } continue; }
      const p = por.get(e), q = tras.get(e); if (!ant) { a = p && !p.up ? junto(p, false) : 0; ini += a; sabe = true; } else if (p?.roto || ant.page !== e.page) sabe = false; else if (sabe) { a = (p?.l.length || 0) - a; if (a < 0) centro = false; }
      if (q && !q.dn && !q.roto) { const j = junto(q, true); fin += j; if (sabe && j !== a) centro = false; } else if (sabe && !q && a > 0) centro = false; ant = e; }
    const ok = [!ini && 'abajo', !fin && 'arriba', centro && 'centro'].filter(Boolean); modo = ok[0] || null; seguro = ok.length === 1;
  }
  const antes = new Map(), despues = new Map(), pon = (m, e, l) => l.length && m.set(e.row, l.map(t => t.text)), duda = (...e) => e.forEach(x => { if (x) x.row.duda = true; });
  // Centrado: se sabe cuánto lleva arriba quien sigue a un encabezado o a otro movimiento sin textos en medio; de ahí en cadena
  const cierto = new Set(), conB = new Set(B.map(b => b.dn)); { let a = null; for (const e of seq) { if (e.k === 'mov') { if (!conB.has(e) && (!a || a.page === e.page)) cierto.add(e); a = e; } else if (e.k === 'corte' || e.nueva) a = null; else if (e.k === 'cab') a = { page: -1 }; } }
  for (const b of B) {
    const g = gaps(b), n = b.l.length; let c = null; // los primeros c son del movimiento anterior
    if (!b.up || !b.dn) { // junto a un corte: solo lo que está pegado
      if (b.up) { let j = 0; while (j < n && (g[j] == null || pega(g[j]))) j++; if (modo !== 'arriba' || !b.up.row.desc) pon(despues, b.up, b.l.slice(0, j)); }
      else if (b.dn) { let j = n; while (j > 0 && pega(g[j])) j--; if (modo !== 'abajo' || !b.dn.row.desc) pon(antes, b.dn, b.l.slice(j)); cierto.add(b.dn); }
      continue;
    }
    const salto = g.indexOf(null);
    if (salto < 0) {
      c = claro(g); if (c != null) cierto.add(b.dn);
      if (c == null) { const a = antes.get(b.up.row)?.length || 0; if (modo === 'abajo' || modo === 'arriba') { c = modo === 'abajo' ? n : 0; if (!seguro) duda(b.up, b.dn); } else if (modo === 'centro' && a <= n && Math.abs(Math.max(...g) - Math.min(...g)) <= .7) { c = a; if (cierto.has(b.up)) cierto.add(b.dn); else duda(b.up, b.dn); } else { c = n; duda(b.up, b.dn); } }
    } else { // cambio de página: lo de abajo es del anterior; lo de arriba de la página nueva puede ser su continuación
      const pos = b.l.slice(salto), h = g.slice(salto + 1); c = n; if (!seguro) duda(b.up, b.dn);
      if (pos.length) { const cj = h.findIndex(x => x > paso + 2.5); if (modo === 'arriba') { c = 0; duda(b.up, b.dn); } else if (modo === 'centro') { if (cj >= 0) c = salto + cj + 1; else { c = salto; if (!b.dn.row.desc || pos.length > 1) duda(b.up, b.dn); } } else if (modo == null) duda(b.up, b.dn); }
      else if (modo !== 'abajo') { if (modo === 'arriba') c = 0; duda(b.up, b.dn); }
    }
    pon(despues, b.up, b.l.slice(0, c)); pon(antes, b.dn, b.l.slice(c));
  }
  for (const r of rows) r.desc = [...(antes.get(r) || []), r.desc, ...(despues.get(r) || []), r.num].filter(Boolean).join(' ').slice(0, 160);
}
