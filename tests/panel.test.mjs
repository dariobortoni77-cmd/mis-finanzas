// Tarjetas de Inicio, prioridades, cambios de situación, ocultar cantidades y demostración aislada. Datos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as T from '../js/panel/tablero.js';
import * as PF from '../js/panel/perfil.js';
import * as PR from '../js/panel/prioridades.js';
import * as M from '../js/panel/modo.js';
import { vista, pub, tapa, OCULTO } from '../js/panel/vista.js';
import * as I from '../js/situacion/inicio.js';
import * as Q from '../js/situacion/conciliar.js';
import * as Cap from '../js/captura.js';
import { deshace } from '../js/situacion/cambios.js';
import { Dispositivo, sincroniza, cp } from './apoyo/dispositivos.mjs';
const H = C.todayStr(), d = n => C.addDays(H, -n), si = { confirmado: true }, ok = r => { assert.deepEqual(r.errs, []); return r; }, ids = (s, e) => T.visibles(s, e).map(x => x.id), U = I.idCuenta({ clave: 'uno' });
const con = () => { const s = C.emptyState(); ok(I.aplica(s, 'A', { cuentas: [{ clave: 'uno', nombre: 'Banco Uno', tipo: 'banco', saldo: 1000, fecha: d(3), hora: '10:00' }], recurrentes: [{ clave: 'r', nombre: 'Renta', tipo: 'gasto', monto: 300, cuenta: 'uno', dia: 5 }] }, si)); return s; };

test('Cada equipo tiene su distribución: orden, tamaño, visibilidad, deshacer y restaurar', () => {
  const s = C.emptyState(), pc = cp(T.panel(s, 'computadora')); ok(T.mueve(s, 'telefono', 'pagos', -1)); assert.deepEqual(ids(s, 'telefono').slice(0, 2), ['pagos', 'disponible']); ok(T.muestra(s, 'telefono', 'mes', false)); ok(T.muestra(s, 'telefono', 'metas', true)); const r = ok(T.tamano(s, 'telefono', 'disponible', 'grande')); assert.equal(T.panel(s, 'telefono').find(x => x.id === 'disponible').tam, 'grande'); r.deshacer(); assert.equal(T.panel(s, 'telefono').find(x => x.id === 'disponible').tam, 'mediana'); assert.deepEqual(T.panel(s, 'computadora'), pc); assert.ok(T.tamano(s, 'telefono', 'cuentas', 'chica').errs.length); assert.ok(T.mueve(s, 'telefono', 'pagos', -1).errs.length); assert.ok(T.muestra(s, 'telefono', 'x', true).errs.length); ok(T.lugar(s, 'telefono', 'cuentas', 0)); assert.equal(ids(s, 'telefono')[0], 'cuentas');
  T.restaura(s, 'telefono'); assert.deepEqual(ids(s, 'telefono'), T.INICIAL.telefono.map(x => x[0])); assert.equal(T.equipoDe(390), 'telefono'); assert.equal(T.equipoDe(1440), 'computadora'); assert.equal(T.equipoDe(1440, 'telefono'), 'telefono'); assert.throws(() => T.panel(s, 'reloj'));
});
test('Una distribución vieja, dañada o de otra versión no rompe Inicio', () => { const s = C.emptyState(); s.wealth.cfg['panel:telefono'] = { v: { l: [{ id: 'ya-no', v: 1 }, null, { id: 'metas', t: 'enorme', v: 1 }, { id: 'metas', v: 1 }, { id: 'constructor', v: 1 }] }, upd: 1 }; assert.deepEqual(ids(s, 'telefono'), ['metas']); const p = T.panel(s, 'telefono'); assert.equal(p.length, Object.keys(T.TARJETAS).length); assert.ok(p.filter(x => x.nueva).every(x => !x.visible)); assert.ok(p.every(x => T.TARJETAS[x.id].t.includes(x.tam))); });
test('Cambiar el teléfono en un equipo y la computadora en otro conserva los dos', () => { const A = new Dispositivo('A', con()), D = new Dispositivo('B', A.s); T.muestra(A.s, 'telefono', 'metas', true); T.muestra(D.s, 'computadora', 'cuentas', false); sincroniza(A, D); assert.ok(ids(D.s, 'telefono').includes('metas')); assert.ok(!ids(A.s, 'computadora').includes('cuentas')); });

test('Tu situación cambia desde una fecha: el pasado no se reescribe y lo futuro espera', () => {
  const s = con(), nums = () => cp([C.balances(s, H), s.recurring, s.goals, s.wealth.limits, s.tx]), n = nums(); ok(PF.cambia(s, 'A', { desde: d(400), cambios: { etapa: 'estudio', ingreso: 'apoyo', dependientes: 0 } }, si)); assert.deepEqual(PF.pendientes(s), [], 'contarla por primera vez no pide revisar nada'); const r = ok(PF.cambia(s, 'A', { desde: d(10), cambios: { etapa: 'empleo', ingreso: 'fijo', dependientes: 0 }, motivo: 'Empecé a trabajar' }, si)); assert.deepEqual(r.revisar, ['fijos', 'fondo', 'limites']); assert.equal(PF.vigente(s, d(100)).etapa, 'estudio'); assert.equal(PF.vigente(s).etapa, 'empleo'); assert.equal(PF.vigente(s, d(500)).etapa, undefined); assert.deepEqual(nums(), n, 'no toca límites, pagos ni saldos');
  ok(PF.cambia(s, 'A', { desde: C.addDays(H, 30), cambios: { vivienda: 'renta' } }, si)); assert.equal(PF.vigente(s).vivienda, undefined); assert.equal(PF.porVenir(s).length, 1); const q = PF.pendientes(s).map(x => x.que); assert.ok(q.includes('limites') && q.includes('fondo')); ok(PF.revisado(s, 'A', 'limites', si)); assert.ok(!PF.pendientes(s).some(x => x.que === 'limites')); ok(deshace(s, 'A', r.id)); assert.equal(PF.vigente(s).etapa, 'estudio');
  for (const c of [{ etapa: 'x' }, { dependientes: 1.5 }, { prioridades: ['crecer', 'crecer'] }, { raro: 1 }, {}, { etapa: 'toString' }]) assert.ok(PF.cambia(s, 'A', { cambios: c }, si).errs.length); assert.ok(PF.cambia(s, 'A', { desde: '2026-02-30', cambios: { etapa: 'empleo' } }, si).errs.length);
});
test('Dos equipos cambian cosas distintas de tu situación: quedan las dos', () => { const A = new Dispositivo('A', con()), D = new Dispositivo('B', A.s); ok(PF.cambia(A.s, 'A', { cambios: { etapa: 'empleo' } }, si)); ok(PF.cambia(D.s, 'B', { cambios: { vivienda: 'renta' } }, si)); sincroniza(A, D); assert.deepEqual(PF.vigente(A.s), { etapa: 'empleo', vivienda: 'renta' }); });

test('Prioridades: cambian solas, no tocan tus tarjetas y el teléfono ve menos', () => {
  const v = C.emptyState(); assert.equal(PR.prioridades(v).lista[0].id, 'empezar'); const s = con(), p = cp(T.panel(s, 'telefono')); ok(Q.registra(s, 'A', { acc: U, saldo: 900 }, si)); Cap.recibe(s, JSON.stringify({ v: 1, id: 'z', origen: 'atajo', fecha: `${d(1)}T10:00:00-06:00`, monto: '50', comercio: 'Café Inventado' })); C.addTx(s, { kind: 'gasto', cat: 'Otros gastos', amt: 5, acc: U, date: H }); const r = PR.prioridades(s, { equipo: 'computadora' }); assert.ok(r.todas.some(x => x.id === 'diferencias')); assert.ok(r.todas.some(x => x.id === 'pendientes')); assert.ok(r.todas.every((x, i, l) => !i || l[i - 1].prio >= x.prio)); assert.ok(PR.prioridades(s).lista.length <= 3); assert.deepEqual(T.panel(s, 'telefono'), p); assert.equal(new Set(r.todas.map(x => x.id)).size, r.todas.length);
});

test('Ocultar: todo dato insertado se oculta aunque se olvide marcarlo; lo público se marca', () => {
  let o = false; const { html, tono, grafica, mensaje, orden, cuantos, nombre } = vista(() => o), pinta = () => String(html`<p title="${'Saldo $1,234'}" class="${tono('sube')}">${'Banco Uno'} ${1234.5} ${pub('Inicio')} ${[1, 2].map(x => html`<i>${x}</i>`)} ${grafica(() => html`<svg><path d="${'M0 9'}"/></svg>`)} ${mensaje('Faltan $99')} ${cuantos(7)} ${nombre('Casa Norte', 0)}</p>`); assert.match(pinta(), /1234\.5/); o = true; const t = pinta(); for (const x of ['1234', '1,234', 'Banco', 'M0 9', '99', 'sube', '>1<', '7', 'Casa Norte']) assert.ok(!t.includes(x), x); assert.ok(t.includes('Inicio') && t.includes(OCULTO)); assert.deepEqual(orden([{ n: 'b', v: 9 }, { n: 'a', v: 1 }], (x, y) => y.v - x.v, x => x.n).map(x => x.n), ['a', 'b']);
  assert.ok(String(vista(() => undefined).html`${5}`).includes(OCULTO), 'si no se sabe, se oculta'); o = false; assert.ok(!String(html`${'<img src=x onerror=1>'}`).includes('<img')); assert.ok(!String(html`${pub('"><b>')}`).includes('<b>'));
  for (const x of ['Gastaste $1,234.50 en total', 'Subió 12.5%', '-US$40', '3 títulos', '€9', '2 mil pesos']) assert.ok(!/\d/.test(tapa(x)), x);
});

test('La demostración no lee ni escribe lo real, y nada marcado como demostración entra a tus datos', () => {
  const real = M.memoria(), demo = M.memoria(); real.setItem('mf-vault-data', 'SECRETO'); real.setItem('norte-prueba/estado', JSON.stringify(con())); const foto = () => JSON.stringify([...Array(real.length)].map((_, i) => [real.key(i), real.getItem(real.key(i))])), antes = foto(), z = M.sesiones({ real: M.caja('norte-prueba/', real), demo, ejemplo: con, nuevo: C.emptyState }), D = z.demo();
  C.addTx(D.estado, { kind: 'gasto', cat: 'Otros gastos', amt: 1, acc: U, date: H }); D.guarda(); D.pon('modo', 1); assert.equal(foto(), antes); assert.ok([...Array(demo.length)].every((_, i) => demo.key(i).startsWith(M.DEMO))); assert.equal(z.demo().estado.tx.length, D.estado.tx.length, 'sigue al recargar');
  for (const p of ['sincronizar', 'respaldar', 'restaurar', 'importar', 'conectar', 'otra']) { assert.equal(D.permite(p), false); assert.throws(() => D.exige(p)); } const N = z.normal(); assert.equal(N.permite('respaldar'), true); assert.throws(() => N.exige('otra')); assert.throws(() => N.guarda(D.estado)); assert.throws(() => D.guarda(N.estado)); assert.equal(M.aceptaReal(D.estado), false); assert.equal(M.aceptaReal(N.estado), true); assert.throws(() => D.pon('../x', 1)); assert.throws(() => D.pon('estado', {}));
  real.setItem('norte-prueba/estado', JSON.stringify(D.estado)); assert.equal(z.normal().estado.accounts.length, 0, 'un estado de demostración en el lugar equivocado no se abre'); D.termina(); assert.equal(demo.length, 0); assert.throws(() => M.sesiones({ real: M.caja(M.DEMO, real), ejemplo: con, nuevo: C.emptyState }));
});
test('Lo guardado que no se puede leer no se pisa: se aparta completo y entonces se empieza', async () => {
  const { caja, memoria, sesiones } = await import('../js/panel/modo.js'), { emptyState } = await import('../js/core.js');
  for (const malo of ['{"tx":[', '{"tx":5}']) {
    const d = memoria(), real = caja('norte-prueba/', d), ab = sesiones({ real, ejemplo: emptyState, nuevo: emptyState }); assert.equal(ab.normal().danado(), false); d.setItem('norte-prueba/estado', malo);
    const s = ab.normal(); assert.equal(s.danado(), true); assert.throws(() => s.guarda(), /no se escribe encima/); assert.equal(d.getItem('norte-prueba/estado'), malo); assert.equal(ab.demo().danado(), false);
    const n = real.aparta('estado'); assert.equal(d.getItem('norte-prueba/' + n), malo); assert.equal(ab.normal().danado(), false); assert.ok(ab.normal().guarda());
  }
});
