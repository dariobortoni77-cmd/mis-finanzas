// ¿Norte te sirve? Medición privada de 30 días.
// Los tiempos y avisos se guardan SOLO en este dispositivo: números y fechas, sin montos, nombres ni descripciones. No hay ninguna conexión.
// Lo demás (diferencias, recomendaciones, beneficio) se calcula al momento con tus propios datos y no se guarda.
// Apagada hasta que la enciendas. Este archivo nunca manda nada: no importa net.js ni sync.js.
import * as C from './core.js';
import * as R from './rendimientos.js';
import * as K from './confianza.js';
import * as I from './impacto.js';
import * as X from './cierre-datos.js';
import { findings } from './detector.js';
const { r2, todayStr, addDays, diffDays } = C, KEY = 'mf-uso-v1', DAYS = 30, KEEP = 120, MAX = { registro: 600, cierre: 1800 }, sum = (l, f = x => x) => r2(l.reduce((a, x) => a + f(x), 0)), median = l => { if (!l.length) return null; const q = [...l].sort((a, b) => a - b), k = q.length >> 1; return q.length % 2 ? q[k] : r2((q[k - 1] + q[k]) / 2); };
export const CLAVES = ['registro', 'cierre'];
// El aviso se guarda como huella: su nombre podría traer el de un comercio o una cuenta
const huella = str => { let h = 5381; for (const c of String(str)) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };

// box: donde se guarda (localStorage). clock: milisegundos que solo avanzan
export function medidor({ box = globalThis.localStorage, clock = () => performance.now(), hoy = todayStr } = {}) {
  const read = () => { try { const x = JSON.parse(box.getItem(KEY) || 'null'); return x && x.v === 1 && Array.isArray(x.t) && x.a && typeof x.a === 'object' ? x : null; } catch (e) { return null; } };
  // Medir nunca debe estorbar: si no hay espacio, se deja de medir y ya
  const write = x => { const min = addDays(hoy(), -KEEP); x.t = x.t.filter(q => q.d > min).slice(-1500); for (const k in x.a) if (x.a[k].u <= min) delete x.a[k]; try { box.setItem(KEY, JSON.stringify(x)); return true; } catch (e) { return false; } };
  const on = new Map(); let hidden = null;
  return {
    activa: () => !!read()?.on, desde: () => read()?.from || null,
    enciende() { const x = read() || { v: 1, from: hoy(), t: [], a: {} }; x.on = true; return write(x); },
    apaga() { on.clear(); const x = read(); if (x) { x.on = false; write(x); } },
    borra() { on.clear(); try { box.removeItem(KEY); } catch (e) { /* nada que borrar */ } },
    inicio(k) { if (CLAVES.includes(k) && read()?.on) on.set(k, { at: clock(), off: 0 }); },
    // n: cuántos movimientos quedaron. Devuelve los segundos, o null si no se midió
    fin(k, { n = 1 } = {}) { const o = on.get(k); on.delete(k); const x = o && read(); if (!x?.on) return null; const sec = r2((clock() - o.at - o.off - (hidden == null ? 0 : clock() - Math.max(hidden, o.at))) / 1000); if (!(sec >= 0) || sec > MAX[k]) return null; x.t.push({ k, d: hoy(), s: Math.round(sec * 10) / 10, n: Math.max(1, Math.round(n) || 1) }); return write(x) ? sec : null; },
    deja(k) { on.delete(k); }, corre: k => on.has(k),
    // La app se ocultó o volvió: ese rato no cuenta
    oculta(si) { if (si) hidden ??= clock(); else if (hidden != null) { for (const o of on.values()) o.off += clock() - Math.max(hidden, o.at); hidden = null; } },
    // Avisos: se cuenta una vez por día. hecho = lo atendiste; cerrado = lo quitaste sin atender
    aviso(id, que = 'visto') { const x = read(); if (!x?.on) return; const k = huella(id), d = hoy(), a = x.a[k] ||= { n: 0, u: '' }; if (que === 'visto') { if (a.u === d && a.n) return; a.n++; } else if (que === 'hecho') { a.h = d; } else if (que === 'cerrado') { a.c = (a.c || 0) + 1; } a.u = d; write(x); },
    lee: () => { const x = read(); return x ? JSON.parse(JSON.stringify(x)) : null; }
  };
}

// ---------- Resumen de 30 días ----------
// how: medido (con reloj o contando tus registros) · calculado · estimado. v null = todavía no se sabe, y falta dice por qué.
// conservado: lo que devuelve conservado(s). Aquí no se vuelve a calcular el ahorro
export function resumen(s, uso = null, { asOf = todayStr(), dias = DAYS, conservado = null } = {}) {
  const from = addDays(asOf, -dias), T = k => (uso?.t || []).filter(x => x.k === k && x.d > from && x.d <= asOf), dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${C.pad(d.getMonth() + 1)}-${C.pad(d.getDate())}`; }, inWin = d => d > from && d <= asOf, out = {}, put = (k, name, v, how, x = {}) => { out[k] = { name, v, how, n: null, unidad: '', falta: v == null ? 'Todavía no hay datos.' : null, ...x }; };
  const reg = T('registro'), cie = T('cierre'), apagado = uso?.on ? null : 'La medición está apagada en este dispositivo.';
  put('registro', 'Registrar un movimiento', median(reg.map(x => x.s / x.n)), 'medido', { n: sum(reg, x => x.n), unidad: 's', ...(reg.length ? {} : { falta: apagado || 'Aún no registras nada con la medición encendida.' }) });
  put('cierre', 'Cierre semanal', cie.length ? r2(median(cie.map(x => x.s)) / 60) : null, 'medido', { n: cie.length, unidad: 'min', meta: 5, ...(cie.length ? {} : { falta: apagado || 'Aún no haces un cierre.' }) });

  // Diferencias que encontraste al comparar con tu banco
  const accs = s.accounts.filter(a => !a.archived && a.type !== 'inversion'), ch = accs.flatMap(a => (R.cfg(s, 'saldos:' + a.id) || []).filter(x => inWin(x.date)).map(x => ({ ...x, acc: a.id }))), bad = ch.filter(x => x.v0), open = accs.map(a => X.confirmadas(s, a.id, asOf).at(-1)).filter(x => x && x.dif);
  put('diferencias', 'Diferencias con tu banco', ch.length ? bad.length : null, 'medido', { n: ch.length, unidad: 'veces', monto: sum(bad, x => Math.abs(x.v0)), abiertas: open.length, abierto: sum(open, x => Math.abs(x.dif)), ...(ch.length ? {} : { falta: 'No has comparado ningún saldo.' }) });

  // Duplicados que borraste, y movimientos que entraron tarde
  const live = C.liveTx(s), eq = (a, b) => a.id !== b.id && a.acc === b.acc && a.kind === b.kind && C.r2(a.amt) === C.r2(b.amt) && Math.abs(diffDays(a.date, b.date)) <= 1, del = s.tx.filter(t => t.del && inWin(dayOf(t.del)) && live.some(x => eq(x, t))), dup = findings(s, { asOf }).filter(f => f.type === 'doble');
  put('duplicados', 'Movimientos duplicados', del.length + dup.length, 'calculado', { corregidos: del.length, posibles: dup.length, unidad: 'movimientos' });
  const late = live.filter(t => t.sub !== 'inicial' && t.kind !== 'ajuste' && inWin(dayOf(t.ts || 0)) && diffDays(t.date, dayOf(t.ts || 0)) > 3 && t.date >= (s.created || '')), miss = accs.reduce((x, a) => x + X.faltantes(s, a.id, { asOf }).length, 0) + C.overdueRecurring(s, asOf).length;
  put('faltantes', 'Movimientos que faltaban', late.length + miss, 'calculado', { tarde: late.length, posibles: miss, unidad: 'movimientos' });

  // Recomendaciones: útil = aceptada y además aplicada
  const ps = I.proposals(s).filter(p => inWin(p.date)), is = k => ps.filter(p => p.status === k).length;
  put('recomendaciones', 'Recomendaciones útiles', ps.length ? ps.filter(p => p.applied).length : null, 'medido', { n: ps.length, aceptadas: is('aceptada'), rechazadas: is('rechazada'), aplazadas: is('aplazada'), sinRespuesta: is('pendiente'), unidad: 'recomendaciones', ...(ps.length ? {} : { falta: 'Norte no te ha propuesto nada en este periodo.' }) });

  const q = conservado?.rows?.length ? conservado.total.queda : null, c = q ? q.min : null; put('conservado', 'Ahorro que sigue guardado', c, 'calculado', { unidad: '$', hasta: q && !q.firme ? q.max : null, aprobado: conservado?.total?.aprobado ?? null, // la lectura prudente; hasta = la amplia
    ...(c == null ? { falta: (conservado ? 'Todavía no apruebas ningún reparto.' : 'Falta calcularlo con tus ahorros aprobados.') } : {}) });
  // Solo resultados que empezaron en el periodo. Lo comprobado y lo estimado nunca se suman
  const v = I.value(s, { asOf, from: addDays(from, 1) }), hay = v.lines.length > 0;
  put('comprobado', 'Beneficio comprobado', hay ? v.proven : null, 'medido', { unidad: '$', costo: v.cost.known ? v.cost.money : null, perdidas: v.losses.length, falta: hay ? null : v.unmeasured ? 'Aplicaste algo, pero aún no se mide.' : 'Todavía no hay resultados.' });
  put('estimado', 'Beneficio estimado', hay ? v.estimated : null, 'estimado', { unidad: '$', falta: hay ? null : 'Todavía no hay resultados.' });

  const al = Object.values(uso?.a || {}).filter(a => inWin(a.u)), rep = al.filter(a => a.n >= 3), ign = rep.filter(a => !(a.h > from));
  put('avisos', 'Avisos repetidos sin atender', al.length ? ign.length : null, 'medido', { n: al.length, repetidos: rep.length, cerrados: sum(al, a => a.c || 0), unidad: 'avisos', ...(al.length ? {} : { falta: apagado || 'No ha salido ningún aviso.' }) });
  const crit = K.facts(s, { asOf }).filter(f => ['saldo', 'tasa', 'precio', 'dolar', 'tarjeta', 'isr'].includes(f.area) && f.checked), old = crit.filter(f => f.state === 'desactualizado');
  put('viejos', 'Información crítica desactualizada', crit.length ? old.length : null, 'calculado', { n: crit.length, cuales: old.slice(0, 5).map(f => f.what), unidad: 'datos', ...(crit.length ? {} : { falta: 'Ningún dato tiene fecha de comprobación.' }) });

  const ini = uso?.from || null, van = ini ? Math.min(dias, diffDays(ini, asOf) + 1) : 0;
  return { desde: addDays(from, 1), hasta: asOf, dias, van, completo: van >= dias, metricas: out, nota: van < dias ? `Van ${van} de ${dias} días: todavía no saques conclusiones.` : 'Es un solo mes: sirve para mejorar Norte, no para asegurar un beneficio anual.' };
}
