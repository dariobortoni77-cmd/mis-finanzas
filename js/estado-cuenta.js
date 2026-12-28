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
  if (rows.some(r => r.unsure)) warns.push({ k: 'primero', text: 'No se sabe si el primer movimiento entró o salió. Revísalo.' });
  const ds = rows.map(r => r.date).sort();
  return { rows: rows.map(({ date, desc, v, bal, unsure }) => ({ date, desc, v: r2(v), bal: bal == null ? null : r2(bal * k), ...(unsure ? { unsure } : {}) })), from: from || ds[0], to: to || ds.at(-1), period: !!(from && to), ini: i0, fin: f0, card, checks: { balanced: dif == null ? null : dif === 0 && !breaks, breaks, dif }, warns };
}

// ---------- PDF: recibe los textos con su posición (los da el lector de PDF) ----------
// items: [{ page, x, y, w, text }], y crece hacia abajo. Un renglón son los textos a la misma altura
export function lines(items) {
  const out = []; for (const p of [...new Set(items.map(i => i.page))].sort((a, b) => a - b)) { const l = []; for (const t of items.filter(i => i.page === p && i.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) { const r = l.at(-1); if (r && Math.abs(r.y - t.y) <= 3) r.t.push(t); else l.push({ page: p, y: t.y, t: [t] }); } for (const r of l) { r.t.sort((a, b) => a.x - b.x); r.text = r.t.map(q => q.text.trim()).join(' ').replace(/\s+/g, ' '); out.push(r); } }
  return out;
}
const AMT = /^[-+(]?\s*\$?\s*[-+]?\d{1,3}(,\d{3})*\.\d{2}\)?\s*[-+]?$|^[-+(]?\$?\d+\.\d{2}\)?[-+]?$/;
export function fromPdf(items, { card = false } = {}) {
  const l = lines(items), all = l.map(r => r.text).join('\n'), warns = []; if (!l.length) throw new Error('El PDF no tiene texto: parece una imagen escaneada.');
  // Periodo: "del 01/12/2026 al 31/12/2026", "1 dic 2026 - 31 dic 2026"
  const D = String.raw`(\d{4}-\d\d-\d\d|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}(?:\s+de)?[\s/-]+[A-Za-zé]{3,10}\.?(?:(?:\s+de|\s+del)?[\s/-]+\d{4})?)`, m = all.match(new RegExp(String.raw`(?:periodo|per[ií]odo|del)\s*:?\s*(?:del\s+)?${D}\s*(?:al|a|-|–|hasta)\s*(?:el\s+)?${D}`, 'i'));
  let to = m && dateAt(m[2])?.d, from = m && (dateAt(m[1])?.d || (to && dateAt(m[1], { year: +to.slice(0, 4) })?.d)); if (from && to && from > to) from = `${+from.slice(0, 4) - 1}${from.slice(4)}`; if (!from || !to) from = to = null;
  const y = to ? +to.slice(0, 4) : +(all.match(/\b(20[2-9]\d)\b/)?.[1] || 0) || null, find = re => { for (const r of l) if (re.test(norm(r.text))) { const a = r.t.map(q => (AMT.test(q.text.trim()) ? money(q.text) : null)).filter(x => x != null); const b = a.length ? a : [...r.text.matchAll(/[-(]?\$?\s?[\d,]+\.\d{2}\)?-?/g)].map(q => money(q[0])).filter(x => x != null); if (b.length) return b.at(-1); } return null; };
  const ini = find(/saldo (inicial|anterior)|adeudo del periodo anterior/), fin = find(card ? /saldo deudor total|saldo (final|al corte|actual|total)/ : /saldo (final|al corte|actual)/);
  // Columnas: posición de los encabezados de montos. Se renuevan en cada página
  let cols = null, loose = []; const rows = [];
  // Los renglones sueltos entre dos movimientos se reparten donde hay más espacio en blanco; si es parejo, son del anterior
  const flush = (next, y0) => {
    const last = rows.at(-1), pg = loose[0]?.page, up = last?.page === pg ? last : null, dn = next?.page === pg ? next : null, ys = [up ? up.y : -1e9, ...loose.map(r => r.y), dn ? y0 : 1e9], gap = ys.slice(1).map((y, i) => y - ys[i]); let k = gap.length - 1; const top = Math.max(...gap); if (loose.length && top - Math.min(...gap) > .7) k = gap.indexOf(top);
    if (!up) { k = 0; for (let i = gap.length - 1; i > 0; i--) if (gap[i] > 16) { k = i; break; } }
    const put = (row, l, pre) => { const t = l.map(r => r.text).join(' '); if (t) row.desc = (pre ? `${t} ${row.desc}` : `${row.desc} ${t}`).trim().slice(0, 160); };
    if (up) { const l = []; for (let i = 0; i < k && gap[i] <= 16; i++) l.push(loose[i]); put(up, l, false); } if (dn && (up ? gap.at(-1) <= 16 : true)) put(dn, loose.slice(k), true); loose = [];
  };
  const kind = t => { const x = norm(t); return x.length > 30 ? null : HEAD.bal.test(x) ? 'bal' : HEAD.out.test(x) && HEAD.inn.test(x) ? 'amt' : HEAD.out.test(x) ? 'out' : HEAD.inn.test(x) ? 'inn' : HEAD.amt.test(x) ? 'amt' : null; };
  for (const r of l) {
    const hs = r.t.map(q => ({ k: kind(q.text), r: q.x + q.w, c: q.x + q.w / 2 })).filter(q => q.k);
    if (hs.length && r.t.some(q => HEAD.date.test(norm(q.text))) && !r.t.some(q => AMT.test(q.text.trim()))) { flush(null); cols = hs; continue; }
    if (/saldo (inicial|anterior|final|al corte)|^total/.test(norm(r.text))) { flush(null); continue; }
    const first = r.t.map(q => q.text.trim()).join(' '); let d = dateAt(first, { year: y });
    if (d?.md) d = null; if (d?.d && to && d.d > to && !/^\S*\d{4}/.test(first)) { const b = `${+d.d.slice(0, 4) - 1}${d.d.slice(4)}`; if (b >= from) d.d = b; } // "28 dic" en un corte de enero
    const am = r.t.filter(q => AMT.test(q.text.trim()));
    if (!d?.d) { if (!am.length && r.text.length < 90) loose.push(r); else flush(null); continue; } // sin fecha: parte de una descripción larga
    if (!am.length) continue;
    const row = { date: d.d, page: r.page, y: r.y, v: null, bal: null, desc: '' }; let raw = null, sure = false;
    for (const q of am) {
      const v = money(q.text), near = cols && [...cols].sort((a, b) => Math.min(Math.abs(a.r - q.x - q.w), Math.abs(a.c - q.x - q.w / 2)) - Math.min(Math.abs(b.r - q.x - q.w), Math.abs(b.c - q.x - q.w / 2)))[0];
      const k = near?.k || (am.length > 1 && q === am.at(-1) ? 'bal' : 'amt');
      if (k === 'bal') row.bal = v; else if (k === 'out') { row.v = -Math.abs(v); sure = true; } else if (k === 'inn') { row.v = Math.abs(v); sure = true; } else raw = { v, t: q.text.trim() };
    }
    if (raw && row.v == null) { row.v = raw.v; if (/^[-+]|[-+]$|^\(/.test(raw.t.replace('$', '')) || raw.v < 0) { sure = true; if (card) row.v = -raw.v; } } // en tarjetas + es cargo y − es abono
    row.sure = sure; const pre = r.t.map(q => q.text.trim()).filter(x => !AMT.test(x)).join(' '); let rest = dateAt(pre, { year: y })?.rest ?? pre; const again = dateAt(rest, { year: y }); if (again?.d) rest = again.rest; row.desc = rest.replace(/\s+/g, ' ').trim().slice(0, 160); flush(row, r.y);
    if (row.v) rows.push(row);
  }
  flush(null);
  if (!rows.length) throw new Error('No encontré movimientos en el PDF. Quizá el formato no es compatible: prueba con CSV o Excel.');
  if (rows.some(r => !r.sure)) { // sin signo ni columna: lo dice el saldo; si no hay saldo, en tarjeta es cargo y en débito hay que preguntar
    const k = card ? -1 : 1; let ok = true; for (let i = 0; i < rows.length; i++) { const p = i ? rows[i - 1].bal : ini, q = rows[i]; if (q.sure) continue; const x = p != null && q.bal != null ? r2((q.bal - p) * k) : null; if (x != null && Math.abs(Math.abs(x) - Math.abs(q.v)) < 0.011) q.v = x; else if (card) q.v = -Math.abs(q.v); else ok = false; }
    if (!ok) warns.push({ k: 'signos', text: 'El PDF no dice qué entra y qué sale en algunos renglones.', need: true });
  }
  return finish(rows, { ini, fin, from, to, card, warns });
}
