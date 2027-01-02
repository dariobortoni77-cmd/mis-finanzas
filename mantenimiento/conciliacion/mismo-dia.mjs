// BASE=<carpeta con js/> node mismo-dia.mjs     Movimiento sin hora el mismo día en que se confirmó un saldo. Datos inventados.
// Esperado, sin código de Norte: saldo = base + efecto. Diferencia abierta = confirmado - base - (efecto si el saldo ya lo incluía).
const B = process.env.BASE, im = f => import(B + '/js/' + f);
const C = await im('core.js'), I = await im('situacion/inicio.js'), Q = await im('situacion/conciliar.js'), N = await im('situacion/entrada.js'), E = await im('situacion/estado.js'), X = await im('situacion/cambios.js'), { merge } = await im('sync.js'), { alinea } = await im('situacion/cortes.js');
const H = C.todayStr(), d = n => C.addDays(H, -n), si = { confirmado: true }, cp = x => JSON.parse(JSON.stringify(x)), ok = r => { if (r.errs?.length) throw Error(r.errs.join(' / ')); return r; };
const id = k => I.idCuenta({ clave: k }), ban = id('ban'), otra = id('otra'), tar = id('tar'); let serie = 0;
const nueva = () => { const s = C.emptyState(); ok(I.aplica(s, 'A', { tipoCambio: 18, fecha: d(20), cuentas: [{ clave: 'ban', nombre: 'Banco Uno', tipo: 'banco', saldo: 10000 }, { clave: 'otra', nombre: 'Banco Dos', tipo: 'banco', saldo: 4000 }, { clave: 'tar', nombre: 'Tarjeta Roja', tipo: 'tarjeta', saldo: 1000, diaCorte: 10, diaPago: 28 }] }, si)); return s; };
// acc: cuenta confirmada; ef: efecto en lo que TIENES (una deuda mayor es negativa)
const MOV = {
  gasto: { acc: ban, ef: -300, c: { tipo: 'gasto', monto: 300, cuenta: ban, categoria: 'Comida' }, tx: { kind: 'gasto', amt: 300, acc: ban, cat: 'Comida' } },
  ingreso: { acc: ban, ef: 5000, c: { tipo: 'ingreso', monto: 5000, cuenta: ban, categoria: 'Sueldo' }, tx: { kind: 'ingreso', amt: 5000, acc: ban, cat: 'Sueldo' } },
  reembolso: { acc: ban, ef: 120, c: { tipo: 'reembolso', monto: 120, cuenta: ban, categoria: 'Comida' }, tx: { kind: 'reembolso', amt: 120, acc: ban, cat: 'Comida' } },
  'transferencia que sale': { acc: ban, ef: -700, c: { tipo: 'transferencia', monto: 700, cuenta: ban, destino: otra }, tx: { kind: 'transfer', amt: 700, acc: ban, to: otra, sub: 'general' } },
  'transferencia que llega': { acc: otra, ef: 700, c: { tipo: 'transferencia', monto: 700, cuenta: ban, destino: otra }, tx: { kind: 'transfer', amt: 700, acc: ban, to: otra, sub: 'general' } },
  'gasto con tarjeta': { acc: tar, ef: -250, c: { tipo: 'gasto', monto: 250, cuenta: tar, categoria: 'Comida' }, tx: { kind: 'gasto', amt: 250, acc: tar, cat: 'Comida' } },
  'pago de tarjeta': { acc: tar, ef: 400, c: { tipo: 'transferencia', monto: 400, cuenta: ban, destino: tar }, tx: { kind: 'transfer', amt: 400, acc: ban, to: tar, sub: 'pago_tarjeta' } },
};
const BASE0 = { [ban]: 10000, [otra]: 4000, [tar]: -1000 }, pon = (acc, v) => (acc === tar ? -v : v);
const bal = (s, a) => C.r2(C.balances(s, H)[a]), dif = (s, a) => C.r2(Q.abiertas(s).filter(x => x.acc === a && x.que === 'efectivo').reduce((t, x) => t + x.dif, 0)), dudas = (s, a) => Q.porAclarar(s).filter(x => x.acc === a).length, estado = (s, a) => E.estados(s).find(x => x.id === 'cuenta:' + a)?.estado;
let bien = 0; const mal = [], mira = (n, c, q = '') => { if (c) bien++; else mal.push(`${n} ${q}`); };
const confirmaSaldo = (s, m, visto, x = {}) => ok(Q.registra(s, 'A', { acc: m.acc, saldo: pon(m.acc, visto), fecha: d(1), ...x }, si));
for (const [n, m] of Object.entries(MOV)) for (const incluido of [true, false]) for (const hora of [undefined, '13:00']) {
  const b = BASE0[m.acc], visto = b + (incluido ? m.ef : 0), nom = `${n} · ${incluido ? 'ya incluido' : 'después'} · saldo ${hora || 'sin hora'}`;
  // 1) Por la puerta única: debe preguntar y no registrar sin respuesta
  { const s = nueva(); confirmaSaldo(s, m, visto, hora ? { hora } : {}); const e = { origen: 'formulario', ref: 'r' + ++serie, campos: { ...m.c, fecha: d(1) } }, antes = JSON.stringify(s.tx), k = `saldo:${m.acc}`, p = N.normaliza(s, e);
    mira(nom + ' · pregunta', p.estado === 'preguntas' && p.preguntas.some(q => q.id === k), JSON.stringify([p.estado, p.errs, p.preguntas.map(q => q.id)])); const sin = N.confirma(s, 'A', e, si); mira(nom + ' · sin respuesta no registra', sin.errs.length && JSON.stringify(s.tx) === antes);
    const r = { [k]: incluido ? 'si' : 'no' }, otras = p.preguntas.filter(q => q.id !== k); for (const q of otras) r[q.id] = 'no'; const z = N.confirma(s, 'A', e, { ...si, respuestas: r });
    mira(nom + ' · saldo', !z.errs.length && bal(s, m.acc) === b + m.ef, JSON.stringify([z.errs, bal(s, m.acc), b + m.ef])); mira(nom + ' · sin diferencia', dif(s, m.acc) === 0 && dudas(s, m.acc) === 0, JSON.stringify([dif(s, m.acc), dudas(s, m.acc)])); }
  // 2) Por otra vía (la app de siempre en otro equipo, y se sincroniza): no se calla; al aclarar queda bien y se puede deshacer
  for (const via of ['otro equipo', 'importado']) { const a = nueva(), o = cp(a); confirmaSaldo(a, m, visto, hora ? { hora } : {}); C.addTx(o, { ...m.tx, date: d(1), ...(via === 'importado' ? { src: 'import' } : {}) }); const s = merge(cp(a), cp(o)); alinea(s); const t = s.tx.at(-1), v = nom + ' · ' + via;
    const x = Q.porAclarar(s).find(x => x.acc === m.acc); mira(v + ' · lo señala', !!x && estado(s, m.acc) === 'pendiente', JSON.stringify([!!x, estado(s, m.acc), dif(s, m.acc)])); if (!x) continue; const foto = JSON.stringify([bal(s, m.acc), dif(s, m.acc), dudas(s, m.acc)]);
    const z = Q.aclara(s, 'A', { acc: x.acc, tx: x.tx }, incluido ? 'incluido' : 'despues', si); alinea(s); mira(v + ' · aclarado', !z.errs.length && bal(s, m.acc) === b + m.ef && dif(s, m.acc) === 0 && !dudas(s, m.acc), JSON.stringify([z.errs, bal(s, m.acc), dif(s, m.acc), dudas(s, m.acc)]));
    const u = cp(s); X.deshace(u, 'A', z.id); alinea(u); mira(v + ' · deshacer', JSON.stringify([bal(u, m.acc), dif(u, m.acc), dudas(u, m.acc)]) === foto, JSON.stringify([bal(u, m.acc), dif(u, m.acc), dudas(u, m.acc), foto]));
    // La respuesta equivocada debe dejar la diferencia a la vista, nunca cuadrar en silencio
    const w = merge(cp(a), cp(o)); alinea(w); Q.aclara(w, 'A', { acc: x.acc, tx: x.tx }, incluido ? 'despues' : 'incluido', si); alinea(w); mira(v + ' · respuesta equivocada se nota', Math.abs(dif(w, m.acc)) === Math.abs(m.ef), JSON.stringify([dif(w, m.acc), m.ef]));
    // Dos equipos contestan distinto sin verse: no puede quedar callado si la respuesta que gana es la equivocada
    const p = merge(cp(a), cp(o)); alinea(p); const A = cp(p), D = cp(p); Q.aclara(A, 'A', { acc: x.acc, tx: x.tx }, incluido ? 'incluido' : 'despues', si); C.stampChanges?.(p, A); Q.aclara(D, 'B', { acc: x.acc, tx: x.tx }, incluido ? 'despues' : 'incluido', si); C.stampChanges?.(p, D); const M1 = merge(cp(A), cp(D)), M2 = merge(cp(D), cp(A)); [M1, M2].forEach(alinea); mira(v + ' · respuestas opuestas', dif(M1, m.acc) === dif(M2, m.acc) && bal(M1, m.acc) === bal(M2, m.acc), JSON.stringify([dif(M1, m.acc), dif(M2, m.acc)]));
    // Una confirmación de hoy que cuadra deja todo resuelto
    const h = merge(cp(a), cp(o)); alinea(h); ok(Q.registra(h, 'A', { acc: m.acc, saldo: pon(m.acc, b + m.ef), fecha: H, hora: '00:01' }, si)); mira(v + ' · confirmación nueva', dudas(h, m.acc) === 0 && dif(h, m.acc) === 0, JSON.stringify([dudas(h, m.acc), dif(h, m.acc)])); }
  // 3) Con las dos horas no debe preguntar
  if (hora) { const s = nueva(); confirmaSaldo(s, m, visto, { hora }); const p = N.normaliza(s, { origen: 'formulario', ref: 'r' + ++serie, campos: { ...m.c, fecha: d(1), hora: incluido ? '09:00' : '19:00' } }); mira(nom + ' · con horas no pregunta', !p.preguntas.some(q => q.id === `saldo:${m.acc}`), JSON.stringify(p.preguntas.map(q => q.id))); }
}
console.log('bien', bien, 'mal', mal.length); mal.slice(0, +(process.argv[2] || 25)).forEach(x => console.log(' -', x));
