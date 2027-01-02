// Confianza de datos: qué tan firme es cada dato que usa Norte, de dónde salió, cuándo se comprobó y qué le falta.
// Solo lee y clasifica. No calcula dinero ni recomienda: el motor pregunta con gate() antes de dar una cifra.
// Lo único que escribe es confirm() y skip(), cuando la persona lo pide.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as O from './optimizador.js';
import * as T from './tarjetas.js';
import { orden } from './situacion/cortes.js';
const { r2, todayStr, addDays, diffDays } = C, YMD = /^\d{4}-\d\d-\d\d$/;

export const STATES = { verificado: 'Verificado', calculado: 'Calculado', estimado: 'Estimado', pendiente: 'Pendiente de confirmar', desactualizado: 'Desactualizado', contradictorio: 'Contradictorio', desconocido: 'Desconocido' };
// Qué tan débil es cada estado. Una conclusión nunca es más firme que su peor dato
const WEAK = { verificado: 0, calculado: 1, estimado: 2, pendiente: 3, desactualizado: 3, desconocido: 4, contradictorio: 5 };
// Días que un dato se considera al día. Los de mercado son los mismos que usa el diagnóstico de Norte
export const LIFE = { saldo: 35, movs: 40, tasa: O.STALE_DAYS, precio: 5, dolar: 5, inflacion: 50, udi: 90 };
const TOO_OLD = 3; // pasadas tantas veces su vigencia, un dato crítico detiene la recomendación
export const AREAS = { fijos: 'Gastos fijos', saldo: 'Saldos', movs: 'Movimientos', tasa: 'Tasas', tarjeta: 'Tarjetas', costo: 'Costo de inversiones', precio: 'Precios', dividendos: 'Dividendos', inflacion: 'Inflación', dolar: 'Tipo de cambio', isr: 'Impuestos', udi: 'UDI' };
const pct = n => `${r2(n)}%`, ago = d => (d === 1 ? 'hace 1 día' : `hace ${d} días`);

// Un dato con fecha: futuro = contradictorio, viejo = desactualizado
function dated(date, life, asOf, ok = 'verificado') {
  if (!date) return { state: 'pendiente', why: 'No se sabe de qué fecha es.' };
  if (!YMD.test(date) || date > asOf) return { state: 'contradictorio', why: 'Su fecha está en el futuro o no es válida.' };
  const d = diffDays(date, asOf);
  return d > life ? { state: 'desactualizado', why: `Se comprobó ${ago(d)}.`, old: d > life * TOO_OLD } : { state: ok, why: '' };
}
const srcOf = x => (/^proveedor:/.test(x?.src || '') ? x.src.slice(10) : x?.src ? String(x.src) : 'Lo registraste tú');

// Estados de cuenta que ya conciliaste: cfg 'estado:<cuenta>:<fin>' = { from, to, ini, fin, n, dif }
export const statements = (s, acc) => Object.entries(s.wealth?.cfg || {}).filter(([k, x]) => k.startsWith(`estado:${acc}:`) && x?.v).map(([, x]) => ({ ...x.v, at: x.date })).sort((a, b) => a.to.localeCompare(b.to));

// Lo que Norte decía cuando comparaste con tu banco. Si cuadraba, lo que registraste después ese mismo día es nuevo y no cuenta.
// Algo que agregas después con una fecha anterior sí cuenta: cambia lo que ya habías confirmado
export function atCheck(s, acc, rep) {
  const v = C.balances(s, rep.date)[acc] || 0; if (!(rep.ok && rep.at)) return r2(v);
  return r2(v - C.liveTx(s).filter(t => t.date === rep.date && orden(t, acc, { fecha: rep.date, hora: rep.visto?.hora || null, at: rep.at }) !== 'antes' /* lo que no se puede saber queda por aclarar (cortes.js) */).reduce((x, t) => x + C.txEffects(t).filter(e => e[0] === acc).reduce((y, e) => y + e[1], 0), 0));
}

// Ajustes que se hicieron para que el saldo cuadrara
export const esAjuste = t => (t.kind === 'ajuste' && t.sub === 'conciliacion') || (t.kind !== 'ajuste' && /\(cuadre con saldo real\)/.test(t.desc || ''));
const effect = (t, acc) => { try { return r2(C.txEffects(t).filter(e => e[0] === acc).reduce((x, e) => x + e[1], 0)); } catch (e) { return 0; } };
// Ajustes recientes que siguen sin explicación: cuadraron la cifra, pero el movimiento perdido sigue perdido
export function ajustes(s, acc, { asOf = todayStr(), dias = 90 } = {}) { const ok = R.cfg(s, 'ajustesVistos') || {}; return C.liveTx(s).filter(t => esAjuste(t) && t.date > addDays(asOf, -dias) && t.date <= asOf && !ok[t.id] && effect(t, acc) && (t.acc === acc || t.kind !== 'transfer')).map(t => ({ tx: t.id, date: t.date, amt: effect(t, acc), rendimiento: t.kind === 'rendimiento', aclarado: t.kind === 'transfer' })).filter(x => !x.aclarado && !(x.rendimiento && creible(s, acc, x))); }
// "Rendimiento" para cuadrar es creíble si la tasa de la cuenta lo alcanza
function creible(s, acc, x) { const a = s.accounts.find(q => q.id === acc), rate = C.rateAt(a, x.date); if (!(rate > 0)) return false; const prev = C.liveTx(s).filter(t => t.kind === 'rendimiento' && t.acc === acc && t.date < x.date).map(t => t.date).sort().at(-1) || C.liveTx(s).filter(t => effect(t, acc)).map(t => t.date).sort()[0], base = Math.max(0, C.balances(s, prev)[acc] || 0, (C.balances(s, x.date)[acc] || 0) - x.amt); return x.amt <= base * rate / 100 * Math.max(1, diffDays(prev, x.date)) / 365 * 1.3 + 1; }

// ---------- Todos los datos ----------
export function facts(s, { asOf = todayStr() } = {}) {
  const out = [], bal = C.balances(s, asOf), live = C.liveTx(s).filter(t => t.date <= asOf), accs = s.accounts.filter(a => !a.archived && !C.delNegocio(a)) /* lo del negocio no decide sobre tu dinero */;
  const add = (id, what, value, x) => out.push({ id, area: id.split(':')[0], what, value, src: null, at: null, checked: null, until: null, why: '', fix: null, weight: 0, old: false, ...x });
  const review = (s.review || []).filter(r => !r.del);

  for (const a of accs) {
    const v = bal[a.id] || 0, mine = live.filter(t => t.acc === a.id || t.to === a.id), rep = a.type === 'inversion' ? null : a.reported, w = Math.abs(v), fix = { type: 'saldo', acc: a.id };
    // Saldo: se compara contra el que reportó el banco EN ESA FECHA, no contra el de hoy
    if (!mine.length) add(`saldo:${a.id}`, `Saldo de ${a.name}`, null, { state: 'desconocido', why: 'La cuenta no tiene saldo inicial ni movimientos.', fix });
    else if (rep && rep.amt != null) {
      const then = atCheck(s, a.id, rep), dif = r2(rep.amt - then), st = dated(rep.date, LIFE.saldo, asOf), x = { src: 'Tu banco', at: rep.date, checked: rep.date, until: addDays(rep.date, LIFE.saldo), weight: w, fix, ...st };
      if (st.state !== 'contradictorio' && Math.abs(dif) >= 0.01) Object.assign(x, { state: 'contradictorio', dif, why: `El ${rep.date} tu banco tenía ${T.pesos(rep.amt)} y Norte ${T.pesos(then)}: faltan ${T.pesos(Math.abs(dif))} por explicar.`, weight: Math.max(w, Math.abs(dif)) });
      else if (st.state === 'verificado' && mine.some(t => t.date > rep.date)) x.why = 'Cuadraba en esa fecha. Lo posterior son tus registros.';
      add(`saldo:${a.id}`, `Saldo de ${a.name}`, v, x);
    } else if (a.type !== 'credito' && v < -0.01) add(`saldo:${a.id}`, `Saldo de ${a.name}`, v, { state: 'contradictorio', src: 'Tus movimientos', at: asOf, why: 'Quedó en negativo: falta un ingreso o sobra un cargo.', weight: w, fix });
    else add(`saldo:${a.id}`, `Saldo de ${a.name}`, v, { state: 'calculado', src: 'Tus movimientos', at: asOf, why: 'Nunca se ha comparado con el saldo real.', weight: w, fix });

    // Un ajuste que cuadró la cifra sin decir qué faltaba: el saldo es el del banco, pero hay un movimiento perdido
    if (a.type !== 'inversion') { const l = ajustes(s, a.id, { asOf }), f = out.at(-1); if (l.length && WEAK[f.state] < 3) Object.assign(f, { state: 'pendiente', tapado: true, why: `${l.length === 1 ? 'Un ajuste' : `${l.length} ajustes`} por ${T.pesos(r2(l.reduce((x, q) => x + Math.abs(q.amt), 0)))} ${l.length === 1 ? 'cuadró' : 'cuadraron'} la cuenta sin explicar qué faltaba.`, fix: { type: 'ajuste', acc: a.id, tx: l.at(-1).tx } }); }

    // Movimientos: están completos solo hasta donde llegue un estado de cuenta conciliado
    const st = statements(s, a.id), last = st.at(-1), wait = review.filter(r => r.pre?.acc === a.id || r.pre?.to === a.id), fx = { type: 'conciliar', acc: a.id }, sum = r2(wait.reduce((x, r) => x + (r.pre?.amt || 0), 0));
    if (!['debito', 'credito', 'ahorro', 'inversion'].includes(a.type)) continue;
    if (wait.length) add(`movs:${a.id}`, `Movimientos de ${a.name}`, mine.length, { state: 'pendiente', src: 'Tu banco', at: last?.to || null, checked: last?.at || null, why: `${wait.length} por revisar, ${T.pesos(sum)} en total.`, weight: sum, fix: { type: 'revisar', acc: a.id } });
    else if (!last) add(`movs:${a.id}`, `Movimientos de ${a.name}`, mine.length, { state: 'pendiente', src: 'Lo que registraste', why: 'No se han comparado con un estado de cuenta: podría faltar alguno.', weight: w / 4, fix: fx });
    else if (Math.abs(last.dif || 0) >= 0.01) add(`movs:${a.id}`, `Movimientos de ${a.name}`, mine.length, { state: 'contradictorio', src: 'Tu banco', at: last.to, checked: last.at, why: `Quedaron ${T.pesos(Math.abs(last.dif))} sin explicar al ${last.to}.`, weight: Math.abs(last.dif), fix: fx });
    else { const gap = gaps(st); add(`movs:${a.id}`, `Movimientos de ${a.name}`, mine.length, { src: 'Tu banco', at: last.to, checked: last.at, until: addDays(last.to, LIFE.movs), weight: w / 4, fix: fx, ...dated(last.to, LIFE.movs, asOf), ...(gap.length ? { state: 'pendiente', why: `Falta el estado de cuenta del ${gap[0].from} al ${gap[0].to}.` } : {}) }); }
  }

  // Un fijo vencido sin registrar: o no lo has pagado, o falta en Norte. En los dos casos el saldo libre no es seguro
  const late = C.overdueRecurring ? C.overdueRecurring(s, asOf).filter(p => p.r.kind === 'gasto') : [], owed = r2(late.reduce((x, p) => x + p.amt, 0));
  if (late.length) add('fijos:vencidos', 'Gastos fijos sin registrar', late.length, { state: 'pendiente', src: 'Tus gastos fijos', at: late[0].date, why: `${late.length === 1 ? `${late[0].r.name} venció el ${late[0].date}` : `${late.length} vencieron`} y no se ${late.length === 1 ? 'ha' : 'han'} registrado: ${T.pesos(owed)}.`, weight: owed, fix: { type: 'fijos' } });

  // Tasas: de tus cuentas y de los productos que comparas
  const opts = O.options(s), live2 = opts.filter(o => !o.legacy);
  for (const o of live2) {
    const id = `tasa:${o.acc || o.id}`, x = { src: srcOf(o), at: o.verified || null, checked: o.verified || null, until: o.verified ? addDays(o.verified, LIFE.tasa) : null, weight: o.balance || 0, fix: { type: 'tasa', acc: o.acc || null, product: o.acc ? null : o.id } };
    if (o.rate == null) { add(id, `Tasa de ${o.name}`, null, { ...x, state: 'desconocido', why: 'No has registrado cuánto paga.' }); continue; }
    if (o.promoEnd && o.promoEnd < asOf && o.rateAfter == null) { add(id, `Tasa de ${o.name}`, null, { ...x, state: 'desconocido', why: `La promoción terminó el ${o.promoEnd} y no se sabe cuánto paga ahora.` }); continue; }
    const twin = live2.find(q => q !== o && C.normTxt(q.name).trim() === C.normTxt(o.name).trim() && (q.limit || null) === (o.limit || null) && (q.termDays || 0) === (o.termDays || 0) && q.rate != null && Math.abs(q.rate - o.rate) > 0.05 && !O.isStale(q, asOf) && !O.isStale(o, asOf));
    if (twin) { add(id, `Tasa de ${o.name}`, o.rate, { ...x, state: 'contradictorio', why: `Tienes dos tasas vigentes para lo mismo: ${pct(o.rate)} y ${pct(twin.rate)}.` }); continue; }
    const st = dated(o.verified, LIFE.tasa, asOf); if (!o.verified) st.why = 'No tiene fecha de comprobación.';
    if (st.state === 'verificado' && o.req && o.reqOk !== true) Object.assign(st, { state: 'pendiente', why: `Depende de que cumplas: ${o.req}.` });
    else if (st.state === 'verificado' && (o.variable || o.kind === 'fondo')) Object.assign(st, { state: 'estimado', why: 'Es un rendimiento variable: el pasado no asegura el siguiente.' });
    // Terminada la promoción, lo que cuenta es la tasa que quedó: preguntar por la anterior confirmaría algo falso
    const paso = o.promoEnd && o.promoEnd < asOf, ya = paso ? o.rateAfter : o.rate; if (paso && st.state === 'verificado' && o.verified <= o.promoEnd) Object.assign(st, { state: 'pendiente', why: `La promoción terminó el ${o.promoEnd}: confirma que ahora paga ${pct(ya)}.` });
    add(id, `Tasa de ${o.name}`, ya, { ...x, ...st });
  }

  // Tarjetas: fechas de pago (de la cuenta) y condiciones (del comparador)
  for (const a of accs.filter(a => a.type === 'credito' && !C.delNegocio(a))) {
    const ok = a.cutDay && a.payDay; add(`tarjeta:${a.id}`, `Fechas de ${a.name}`, ok ? `corte ${a.cutDay}, pago ${a.payDay}` : null, { state: ok ? 'verificado' : 'desconocido', src: 'Lo registraste tú', why: ok ? '' : 'Sin día de corte y de pago no se puede saber cuánto pagar ni cuándo.', weight: Math.abs(bal[a.id] || 0), fix: { type: 'tarjeta', acc: a.id } });
  }
  for (const c of T.cards(s)) {
    const l = T.staleParts(s, c, asOf), max = T.staleDays(s), d = c.verified; add(`tarjeta:${c.id}`, `Condiciones de ${c.name}`, null, { src: srcOf(c), at: d || null, checked: d || null, until: d ? addDays(d, max) : null, fix: { type: 'condiciones', card: c.id }, ...(d ? dated(d, max, asOf) : { state: 'pendiente', why: 'No tiene fecha de comprobación.' }), ...(d && l.length && d <= asOf ? { state: 'desactualizado', why: l.map(p => p.text).join(' ') } : {}) });
  }

  // Una venta sin su compra, o dólares que salieron antes de entrar: la ganancia no se puede saber
  for (const x of C.huecos(s, asOf)) add(`movs:inv:${x.id}`, `Operación de ${x.ticker === C.CASH_USD ? 'dólares' : x.ticker}`, null, { state: 'contradictorio', src: 'Lo que registraste', at: x.date, why: x.tipo === 'casa' ? `El ${x.date} vendiste ${x.falta} títulos que estaban registrados en otra casa de bolsa. La venta puede estar en la cuenta equivocada o repetida.` : x.tipo === 'usdCasa' ? `El ${x.date} usaste dólares que estaban registrados en otra casa de bolsa.` : x.tipo === 'repetida' ? `Hay dos operaciones idénticas el ${x.date}. Puede ser la misma registrada dos veces.` : x.tipo === 'titulos' ? `Vendiste ${x.falta} títulos más de los que había registrados el ${x.date}. Falta la compra o la venta está repetida.` : `El ${x.date} salieron más dólares de los que había registrados. Falta un depósito o tiene otra fecha.`, weight: Math.abs(r2(C.deTitulos(x) ? C.porAclarar(s, x) : x.falta * (s.fx?.USD?.rate || 0))), fix: { type: 'inversion', ticker: x.ticker } });

  // Inversiones: precio, costo y dividendos
  const h = Object.values(C.holdings(s, asOf)).filter(p => p.qty > 1e-8 && p.ticker !== C.CASH_USD), seen = new Set(); let usd = false;
  for (const p of h) {
    const pr = s.prices[p.ticker], w = r2(p.value ?? p.cost ?? 0), cost = p.costPending && !(p.usd.any && p.usd.costKnown); if (pr?.cur === 'USD' || p.usd.any) usd = true;
    add(`costo:${p.key}`, `Costo de ${p.ticker}`, cost ? null : p.cost, { state: cost ? 'desconocido' : 'calculado', src: 'Tus compras', at: p.history?.at?.(-1)?.date || null, why: cost ? 'No se sabe cuánto pagaste: la ganancia se cuenta desde que la registraste.' : '', weight: w / 4, fix: { type: 'inversion', ticker: p.ticker } });
    if (seen.has(p.ticker)) continue; seen.add(p.ticker);
    const f = { type: 'precio', ticker: p.ticker };
    if (!(pr?.price > 0)) add(`precio:${p.ticker}`, `Precio de ${p.ticker}`, null, { state: pr ? 'contradictorio' : 'desconocido', why: pr ? 'Un precio no puede ser cero ni negativo.' : 'No has registrado su precio: se usa lo que pagaste.', weight: w, fix: f });
    else {
      const x = { src: srcOf(pr), at: pr.date || null, checked: pr.date || null, until: pr.date ? addDays(pr.date, LIFE.precio) : null, weight: w, fix: f, ...dated(pr.date, LIFE.precio, asOf) };
      // Una operación tuya de esos mismos días a menos de la mitad o más del doble: división de títulos, otra moneda o un error de dedo
      const t = live.filter(t => ['compra', 'venta'].includes(t.kind) && t.ticker === p.ticker && t.qty > 0 && pr.date && Math.abs(diffDays(t.date, pr.date)) <= 10).at(-1), paid = t && (t.cur === 'USD' ? (pr.cur === 'USD' ? t.usd / t.qty : null) : pr.cur === 'USD' ? null : t.amt / t.qty);
      if (paid > 0 && (pr.price / paid > 2 || pr.price / paid < 0.5)) Object.assign(x, { state: 'contradictorio', why: `Registraste una operación a ${r2(paid)} y el precio dice ${r2(pr.price)}. ¿Hubo una división de títulos?` });
      else if (x.state === 'verificado' && /estimado|\+/.test(pr.src || '')) Object.assign(x, { state: 'estimado', why: 'Se estima con el precio de Estados Unidos y el dólar.' });
      add(`precio:${p.ticker}`, `Precio de ${p.ticker}`, pr.price, x);
    }
    const dv = live.filter(t => t.kind === 'dividendo' && t.ticker === p.ticker), lastD = dv.map(t => t.date).sort().at(-1);
    add(`dividendos:${p.ticker}`, `Dividendos de ${p.ticker}`, r2(dv.reduce((x, t) => x + (t.amt || 0), 0)), { state: lastD ? (diffDays(lastD, asOf) > 200 ? 'desactualizado' : 'calculado') : 'desconocido', src: lastD ? 'Lo que registraste' : null, at: lastD || null, why: lastD ? (diffDays(lastD, asOf) > 200 ? `El último es del ${lastD}: quizá falta alguno.` : '') : 'No hay ninguno registrado: puede que no pague o que falte.', fix: { type: 'dividendo', ticker: p.ticker } });
  }
  if (Object.values(C.holdings(s, asOf)).some(p => p.ticker === C.CASH_USD && Math.abs(p.qty) > 1e-8)) usd = true;
  const fx = s.fx?.USD; if (usd || fx) {
    const w = r2(h.filter(p => p.usd.any).reduce((x, p) => x + (p.value || 0), 0)), odd = fx && !(fx.rate >= 5 && fx.rate <= 60);
    add('dolar', 'Tipo de cambio', fx?.rate ?? null, { src: fx ? srcOf(fx) : null, at: fx?.date || null, checked: fx?.date || null, until: fx?.date ? addDays(fx.date, LIFE.dolar) : null, weight: w, fix: { type: 'dolar' }, ...(!fx?.rate ? { state: 'desconocido', why: 'No has registrado el tipo de cambio.' } : odd ? { state: 'contradictorio', why: `${fx.rate} pesos por dólar no parece correcto.` } : dated(fx.date, LIFE.dolar, asOf)) });
  }

  // Parámetros generales
  const inf = s.settings?.infl, year = asOf.slice(0, 4), wealthy = r2(accs.filter(a => ['patrimonio', 'ahorro'].includes(a.block)).reduce((x, a) => x + Math.max(0, bal[a.id] || 0), 0)) / 50;
  const par = (id, what, v, date, life, fix, late) => add(id, what, v, { src: v == null ? null : 'Lo registraste tú', at: date || null, checked: date || null, until: date ? (life ? addDays(date, life) : `${date.slice(0, 4)}-12-31`) : null, weight: wealthy, fix, ...(v == null ? { state: 'desconocido', why: 'No lo has registrado.' } : life ? dated(date, life, asOf) : !date ? { state: 'pendiente', why: 'No se sabe de qué año es.' } : date > asOf ? { state: 'contradictorio', why: 'Su fecha está en el futuro.' } : date.slice(0, 4) !== year ? { state: 'desactualizado', why: late, old: +year - +date.slice(0, 4) > 1 } : { state: 'verificado', why: '' }) });
  par('inflacion', 'Inflación anual', R.inflation(s), inf?.date, LIFE.inflacion, { type: 'inflacion' });
  par('isr', 'Retención de ISR', R.cfg(s, 'isr'), R.cfgDate(s, 'isr'), 0, { type: 'isr' }, 'Es de otro año y cambia cada enero.');
  par('udi', 'Valor de la UDI', R.cfg(s, 'udi'), R.cfgDate(s, 'udi'), LIFE.udi, { type: 'udi' });
  return out;
}
// Días sin estado de cuenta entre uno y el siguiente
// (si el saldo con que abre uno es con el que cerró el anterior, no faltó nada en medio)
export function gaps(st) { const g = []; for (let i = 1; i < st.length; i++) { if (st[i].ini != null && st[i].ini === st[i - 1].fin) continue; const a = addDays(st[i - 1].to, 1), b = addDays(st[i].from, -1); if (a <= b) g.push({ from: a, to: b }); } return g; }

// ---------- Puerta para las recomendaciones ----------
// needs: ['saldo:x', { id: 'tasa:y', critical: false }]. Sin decirlo, un dato es crítico.
//  firme: todo verificado o calculado · reserva: se puede mostrar, diciendo qué falta · bloqueada: no des una cifra
export function gate(s, needs = [], { asOf = todayStr(), list = null } = {}) {
  const by = new Map((list || facts(s, { asOf })).map(f => [f.id, f])), block = [], weak = [], used = [];
  for (const n of needs) {
    const id = typeof n === 'string' ? n : n.id, critical = typeof n === 'string' || n.critical !== false;
    const f = by.get(id) || { id, area: id.split(':')[0], what: AREAS[id.split(':')[0]] || id, value: null, state: 'desconocido', why: 'Norte no tiene este dato.', fix: null, weight: 0, src: null, at: null, checked: null, until: null, old: false };
    used.push(f); const w = WEAK[f.state];
    if (critical && (w >= 4 || f.old)) block.push(f); else if (w >= 2) weak.push(f);
  }
  const level = block.length ? 'bloqueada' : weak.length ? 'reserva' : 'firme', first = block[0] || weak[0];
  return { level, state: worst(used), block, weak, why: first ? `${first.what}: ${first.why || STATES[first.state].toLowerCase()}` : '', fix: first?.fix || null };
}
// Estado de algo calculado con varios datos: nunca mejor que el peor, y nunca "verificado" si hubo una operación de por medio
export const worst = list => list.reduce((a, f) => (WEAK[f.state] > WEAK[a] ? f.state : a), list.length ? 'verificado' : 'desconocido');
export const derived = list => (worst(list) === 'verificado' ? 'calculado' : worst(list));

// ---------- Diagnóstico y revisión semanal ----------
export function diagnosis(s, { asOf = todayStr(), list = facts(s, { asOf }) } = {}) {
  const rows = Object.entries(AREAS).map(([k, name]) => { const l = list.filter(f => f.area === k), bad = l.filter(f => WEAK[f.state] >= 3).sort((a, b) => b.weight - a.weight || WEAK[b.state] - WEAK[a.state]); return { area: k, name, n: l.length, bad: bad.length, state: l.length ? worst(l) : null, first: bad[0] || null }; }).filter(r => r.n);
  // Del dinero que tienes o debes, cuánto está confirmado por tu banco
  const sal = list.filter(f => f.area === 'saldo' && f.value != null), tot = sal.reduce((x, f) => x + Math.abs(f.value), 0), ok = sal.filter(f => f.state === 'verificado').reduce((x, f) => x + Math.abs(f.value), 0);
  const bad = list.filter(f => WEAK[f.state] >= 4), old = list.filter(f => WEAK[f.state] === 3);
  return { rows, counts: Object.fromEntries(Object.keys(STATES).map(k => [k, list.filter(f => f.state === k).length])), confirmed: tot > 0 ? Math.round(ok / tot * 100) : null, summary: bad.length ? `${bad.length} ${bad.length === 1 ? 'dato impide' : 'datos impiden'} dar una recomendación firme.` : old.length ? `${old.length} ${old.length === 1 ? 'dato conviene' : 'datos conviene'} confirmar.` : 'Tus datos están al día.' };
}
const SECS = { saldo: 25, movs: 90, tasa: 40, tarjeta: 30, costo: 60, precio: 20, dividendos: 45, inflacion: 30, dolar: 20, isr: 40, udi: 30 };
const ASK = { saldo: f => `¿Tu banco dice ${T.pesos(Math.abs(f.value || 0))} en ${f.what.replace('Saldo de ', '')}?`, tasa: f => (f.value == null ? `¿Cuánto paga ${f.what.replace('Tasa de ', '')}?` : `¿${f.what.replace('Tasa de ', '')} sigue pagando ${pct(f.value)}?`), precio: f => (f.value == null ? `¿A qué precio está ${f.id.slice(7)}?` : `¿${f.id.slice(7)} sigue cerca de ${f.value}?`), dolar: f => (f.value == null ? '¿A cuánto está el dólar?' : `¿El dólar sigue cerca de ${f.value}?`), inflacion: f => (f.value == null ? '¿Cuál es la inflación anual?' : `¿La inflación anual sigue en ${pct(f.value)}?`) };
// Pocas preguntas, primero las que mueven más dinero. Lo que dejas para después no vuelve en una semana
export function weekly(s, { asOf = todayStr(), max = 5, secs = 180, list = facts(s, { asOf }) } = {}) {
  const later = R.cfg(s, 'revisionLuego', {}) || {}, l = list.filter(f => WEAK[f.state] >= 3 || (f.area === 'saldo' && f.state === 'calculado' && f.weight > 0)).filter(f => !(later[f.id] > asOf) && f.area !== 'dividendos');
  l.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const items = []; let t = 0; for (const f of l) { const c = SECS[f.area] || 30; if (items.length >= max || (items.length && t + c > secs)) continue; t += c; items.push({ id: f.id, ask: f.tapado ? `¿Ya sabes qué faltaba en ${f.what.replace('Saldo de ', '')}?` : (ASK[f.area] || (x => x.what))(f), why: f.why, state: f.state, value: f.value, fix: f.fix, quick: canConfirm(f), secs: c }); }
  return { items, secs: t, left: l.length - items.length, done: !l.length };
}
const score = f => Math.sqrt(50 + (f.weight || 0)) * (1 + WEAK[f.state]);
const canConfirm = f => f.value != null && ['saldo', 'tasa', 'precio', 'dolar', 'inflacion', 'isr', 'udi'].includes(f.area) && f.state !== 'contradictorio' && !f.tapado;

// "Sí, sigue igual": pone la fecha de hoy en el dato original. No crea otra copia. Devuelve cómo deshacerlo, o null si no se puede
export function confirm(s, id, { asOf = todayStr(), value } = {}) {
  const f = facts(s, { asOf }).find(x => x.id === id); if (!f || !canConfirm(f) || (value !== undefined && value !== f.value)) return null;
  const [area, k] = [f.area, id.slice(f.area.length + 1)], a = s.accounts.find(x => x.id === k), put = (o, key, v) => { const was = o[key], had = key in o; o[key] = v; return () => { if (had) o[key] = was; else delete o[key]; }; };
  if (area === 'saldo') { const u = put(a, 'reported', { amt: r2(f.value), date: asOf, at: C.now(), ok: true }); a.upd = C.now(); return () => { u(); a.upd = C.now(); }; }
  if (area === 'tasa' && a) { const u = put(a, 'verified', asOf); a.upd = C.now(); return () => { u(); a.upd = C.now(); }; }
  if (area === 'tasa') { const l = R.wealth(s).products, p = l.find(x => x.id === k); if (!p) return null; const was = p.verified ?? null; p.verified = asOf; p.upd = C.now(); return () => { p.verified = was; p.upd = C.now(); }; }
  if (area === 'precio') return put(s.prices, k, { ...s.prices[k], date: asOf });
  if (area === 'dolar') return put(s.fx, 'USD', { ...s.fx.USD, date: asOf });
  if (area === 'inflacion') return put(s.settings, 'infl', { ...s.settings.infl, date: asOf });
  const was = R.cfgDate(s, area); R.setCfg(s, area, f.value, asOf); return () => R.setCfg(s, area, f.value, was);
}
export function skip(s, id, { asOf = todayStr(), days = 7 } = {}) { const l = R.cfg(s, 'revisionLuego', {}) || {}; R.setCfg(s, 'revisionLuego', Object.fromEntries([...Object.entries(l).filter(([, d]) => d > asOf), [id, addDays(asOf, days)]]), asOf); }
