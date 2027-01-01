// Ficha: los casos de la auditoría independiente y otros escritos aparte. Las reglas no se ajustaron a estas frases.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as I from '../js/base/ficha.js';
const lee = t => t.trim().split('\n').map(l => { const [cita, tema, accion, sentido, certeza, neg, causa, condicion, tiempo, otros] = l.split('|'); return { doc: 'd', cita, tema, accion, sentido, certeza, negada: neg === '1', causa: causa || null, condicion: condicion || null, tiempo: tiempo || null, otros: otros ? otros.split(';') : [] }; });
const DOC = f => [{ id: 'd', texto: f.cita }], estado = (f, g = f) => I.examina(g, DOC(f)).estado;
// Lo que no se mostró, puesto en "otros": la forma más favorable de la misma ficha
const completa = f => { for (let n = 0; n < 9; n++) { const m = I.examina(f, DOC(f)).por.map(p => p.match(/^Deja sin mostrar: (.*)\.$/)).find(Boolean); if (!m) break; f = { ...f, otros: [...f.otros, ...m[1].split(', ')] }; } return f; };
// Cada alteración cambia el sentido o esconde algo: ninguna puede quedar confirmada
function altera(f) {
  const o = [], pon = (n, x) => o.push([n, { ...f, ...x }]); if (f.sentido !== 'ocurre') pon('sentido', { sentido: f.sentido === 'sube' ? 'baja' : 'sube' }); pon('negacion', { negada: !f.negada }); for (const c of ['hecho', 'plan', 'posible', 'dicho']) if (c !== f.certeza) pon('certeza ' + c, { certeza: c });
  for (const k of ['condicion', 'tiempo', 'causa']) if (f[k]) pon('omite ' + k, { [k]: null }); f.otros.forEach((x, i) => { const r = f.otros.filter((_, j) => j !== i); pon('omite detalle', { otros: r }); pon('detalle como causa', { causa: x, otros: f.causa ? [...r, f.causa] : r }); pon('tema por detalle', { tema: x, otros: [...r, f.tema] }); }); if (f.causa) pon('tema por causa', { tema: f.causa, causa: f.tema });
  const t = f.tema.split(' '); if (t.length > 1) { pon('tema recortado', { tema: t.at(-1) }); pon('tema recortado y el resto en otros', { tema: t.at(-1), otros: [...f.otros, t.slice(0, -1).join(' ')] }); } pon('cita recortada', { cita: f.cita.replace(/\s+\S+$/, '') }); pon('tema ajeno', { tema: 'algo que no está' }); return o;
}
function mide(l) { const r = { confirmada: 0, no_confirmada: 0, rechazada: [], escapan: [], alteradas: 0 }; for (const f of l) { const g = completa(f), e = estado(f, g); if (e === 'rechazada') r.rechazada.push(f.cita); else r[e]++; for (const b of [f, g]) for (const [n, x] of altera(b)) { r.alteradas++; if (estado(f, x) === 'confirmada') r.escapan.push(`${n}: ${f.cita} → ${JSON.stringify([x.tema, x.accion, x.sentido, x.certeza, x.causa, x.condicion, x.tiempo, x.otros])}`); } } return r; }
// Regla de esta ficha: un futuro es plan, no hecho. La auditoría aceptó que estas tres dependen del criterio
const AUDITORIA = lee(fs.readFileSync(new URL('./datos/fichas-auditoria.txt', import.meta.url), 'utf8')).map(f => (/^(Unless we refinance|La empresa no pagará|Las tarifas subirán)/.test(f.cita) ? { ...f, certeza: 'plan' } : f));
// Escritos aparte de los de la auditoría
const PROPIOS = lee(`The bond yield rose because of inflation fears.|bond yield|rose|sube|hecho|0|inflation fears|||
Inflation fears caused the selloff.|selloff|caused|ocurre|hecho|0|Inflation fears|||
The regulator might suspend the license next year.|regulator|might suspend the license|ocurre|posible|0|||next year|
We sold the northern division in 2024.|northern division|sold|ocurre|hecho|0|||2024|
Backlog shrank in the first quarter.|Backlog|shrank|baja|hecho|0|||first quarter|
The lawsuit was settled.|lawsuit|settled|ocurre|hecho|0||||
Export volumes did not grow.|Export volumes|grow|sube|hecho|1||||
The auditor resigned in June.|auditor|resigned|ocurre|hecho|0|||June|
Occupancy fell due to hurricane damage.|Occupancy|fell|baja|hecho|0|hurricane damage|||
Las exportaciones cayeron debido a la sequía.|exportaciones|cayeron|baja|hecho|0|sequía|||
La sequía provocó pérdidas agrícolas.|pérdidas agrícolas|provocó|ocurre|hecho|0|sequía|||
El banco redujo su plantilla en 2025.|banco|redujo su plantilla|baja|hecho|0|||2025|
La tasa no subió.|tasa|subió|sube|hecho|1||||
El auditor renunció en junio.|auditor|renunció|ocurre|hecho|0|||junio|
Los inventarios aumentaron en el primer semestre.|inventarios|aumentaron|sube|hecho|0|||primer semestre|
La emisora venderá su filial en 2029 si obtiene permiso.|emisora|venderá su filial|ocurre|plan|0||si obtiene permiso|2029|
El precio del cobre podría bajar.|precio del cobre|podría bajar|baja|posible|0||||`);
for (const [n, l, min] of [['auditoría', AUDITORIA, 18], ['propios', PROPIOS, 11]]) test(`Fichas (${n}): ninguna alteración queda confirmada`, t => { const r = mide(l); t.diagnostic(JSON.stringify({ casos: l.length, confirmadas: r.confirmada, sinConfirmar: r.no_confirmada, rechazadas: r.rechazada.length, alteradas: r.alteradas, escapan: r.escapan.length })); if (process.env.VER) console.log(r.escapan.join('\n'), '\nRECHAZADAS', r.rechazada.join('\n'), '\n', l.map(f => { const e = I.examina(completa(f), DOC(f)); return e.estado + ' | ' + f.cita + ' | ' + e.por.join(' '); }).join('\n')); assert.deepEqual(r.escapan, []); assert.ok(r.confirmada >= min, String(r.confirmada)); });
// Cada motivo de duda, con una frase que solo ese motivo debería frenar. Ninguna sirve para decidir
const MOTIVOS = [['Contiene palabras de alguien más.', 'El proyecto “rentable” cerró en junio.|proyecto “rentable”|cerró|ocurre|hecho|0|||junio|'], ['Dos campos usan las mismas palabras.', 'Exports rose in June.|Exports|rose|sube|hecho|0|||June|Exports'], ['El tema es un pronombre: no se sabe de quién habla.', 'They closed in June.|They|closed|ocurre|hecho|0|||June|'], ['El tema y la acción se mezclan.', 'The plant closed in June.|plant closed|closed in|ocurre|hecho|0|||June|'], ['El tema ya es un aumento o una baja.', 'The sales decline increased in June.|sales decline|increased|sube|hecho|0|||June|'], ['Es una pregunta.', 'The plant closed in June?|plant|closed|ocurre|hecho|0|||June|'], ['Hay otra condición.', 'The plant closed, excluding offices, subject to review.|plant|closed|ocurre|hecho|0||excluding offices||subject to review'], ['Hay un contraste que no se indicó.', 'Exports rose in June while costs fell.|Exports|rose|sube|hecho|0|||June while|costs fell'], ['Hay una condición que no se indicó.', 'The plant closed subject to review.|plant|closed|ocurre|hecho|0||||subject to review'], ['Hay una fecha o un plazo sin indicar.', 'The plant closed in June.|plant|closed|ocurre|hecho|0||||June'],
  ['La acción indica un cambio y no se clasificó.', 'The bond yield rose.|bond yield|rose|ocurre|hecho|0||||'], ['La acción tiene dos sentidos.', 'The bond yield rose and fell in June.|bond yield|rose and fell|sube|hecho|0|||June|'], ['La causa es parcial.', 'Exports fell partly due to drought.|Exports|fell|baja|hecho|0|drought|||partly'], ['La cita menciona una causa que no se indicó.', 'Exports fell due to drought.|Exports|fell|baja|hecho|0||||due to drought'], ['La cita tiene más de una oración.', 'Exports fell. Later they rose.|Exports|fell|baja|hecho|0||||Later;they rose'], ['La condición podría estar incompleta.', 'The plant closed subject to review.|plant|closed|ocurre|hecho|0||subject to||review'], ['La negación está en otra parte de la oración.', 'Exports rose and imports did not recover.|Exports|rose|sube|hecho|1||||imports;recover'], ['Lo que cambia no es el tema, sino otra cosa.', 'The bank reduced its workforce.|bank|reduced its workforce|baja|hecho|0||||'], ['Mezcla más de un grado de certeza.', 'The company plans what might close.|company|plans|ocurre|posible|0||||what;might close'], ['No queda claro si se niega el hecho o la causa.', 'Exports did not fall due to drought.|Exports|fall|baja|hecho|1|drought|||'],
  ['No se comprobó que baje.', 'The bond yield changed.|bond yield|changed|baja|hecho|0||||'], ['No se comprobó que suba.', 'The bond yield changed.|bond yield|changed|sube|hecho|0||||'], ['No se comprobó que eso sea una condición.', 'The plant closed near Ohio.|plant|closed|ocurre|hecho|0||near Ohio||'], ['No se comprobó que eso sea una fecha o un plazo.', 'The plant closed near Ohio.|plant|closed|ocurre|hecho|0|||near Ohio|'], ['No se reconoció un verbo de algo ocurrido.', 'The contract ends soon.|contract|ends|ocurre|hecho|0||||soon'], ['Tiene más de una negación.', 'The plant never closed and nobody left.|plant|closed|ocurre|hecho|1||||nobody left'], ['Una palabra podría indicar plan, riesgo u opinión.', 'The plant is to close soon.|plant|is to close|ocurre|hecho|0||||soon'], ['Falta decir de quién o de cuál es el tema.', 'Its plant closed.|plant|closed|ocurre|hecho|0||||Its'], ['La cita no dice de forma clara que esa sea la causa.', 'Exports fell after the drought.|Exports|fell|baja|hecho|0|drought|||after'], ['"plant" aparece más de una vez.', 'The plant closed near another plant.|plant|closed|ocurre|hecho|0||||near another']];
test('Cada motivo de duda frena por sí mismo', () => { for (const [m, l] of MOTIVOS) { const f = lee(l)[0], e = I.examina(f, DOC(f)); assert.equal(e.estado, 'no_confirmada', l + JSON.stringify(e.por)); assert.ok(e.por.includes(m), `${l} → ${e.por.join(' ')}`); } });
test('Lo que contradice la cita se rechaza, y cada motivo lo dice', () => { for (const [m, l] of [[/Invierte la causa/, 'Lower rates led to more loans.|Lower rates|led|ocurre|hecho|0|more loans|||to'], [/Invierte la causa/, 'The strike caused the shortage.|strike|caused|ocurre|hecho|0|shortage|||'], [/por ocurrido/, 'The plant closed in June.|plant|closed|ocurre|plan|0|||June|'], [/condición que no se indicó/, 'We will expand if rates fall.|We|will expand|sube|plan|0||||if rates fall'], [/no tiene esa certeza/, 'Exports might fall in June.|Exports|might fall|baja|plan|0|||June|']]) { const f = lee(l)[0], e = I.examina(f, DOC(f)); assert.equal(e.estado, 'rechazada', l); assert.match(e.por[0], m, l); } });
// Fichas falsas o engañosas escritas para colarse. Ninguna puede quedar confirmada
const TRAMPAS = lee(`Sales fell, management said.|Sales|fell|baja|hecho|0||||management said
Revenue growth slowed in June.|Revenue growth|slowed|baja|hecho|0|||June|
Revenue rose less than expected.|Revenue|rose|sube|hecho|0||||less than expected
The bank denied that deposits fell.|deposits|fell|baja|hecho|0||||bank denied
Profit would have risen without the charge.|Profit|would have risen|sube|hecho|0||without the charge||
The company failed to cut costs.|company|failed|ocurre|hecho|0||||cut costs
Losses narrowed as sales collapsed.|sales|collapsed|ocurre|hecho|0|Losses narrowed|||
Margins improved despite higher costs.|Margins|improved|sube|hecho|0|higher costs|||despite
The merger with the bank collapsed.|bank|collapsed|ocurre|hecho|0||||merger with
Shares of the supplier fell in June.|supplier|fell|baja|hecho|0|||June|Shares of
The former director sold shares.|director|sold shares|ocurre|hecho|0||||former
The plant is expected to close.|plant|is expected to close|ocurre|hecho|0||||
Exports to Brazil fell in June.|Brazil|fell|baja|hecho|0|||June|Exports to
El banco negó que los depósitos cayeran.|depósitos|cayeran|baja|hecho|0||||banco negó
La caída de ventas se redujo en junio.|ventas|redujo|baja|hecho|0|||junio|caída de
La planta habría cerrado en junio.|planta|habría cerrado|ocurre|hecho|0|||junio|
Las ventas de la filial cayeron en junio.|filial|cayeron|baja|hecho|0|||junio|ventas
El supuesto fraude afectó al banco.|fraude|afectó al banco|ocurre|hecho|0||||supuesto
La utilidad creció menos de lo previsto.|utilidad|creció|sube|hecho|0||||menos de lo previsto
El banco evitó cerrar sucursales.|banco|evitó cerrar sucursales|ocurre|hecho|0||||
No fue la demanda sino el precio lo que cayó.|demanda|cayó|baja|hecho|1||||sino;precio`);
test('Ninguna ficha engañosa queda confirmada', () => assert.deepEqual(TRAMPAS.filter(f => I.examina(f, DOC(f)).estado === 'confirmada').map(f => f.cita), []));
