// BASE=<carpeta con js/> node conjunto.mjs [cuantas]     ¿Varias compras aceptadas pueden pasar juntas un límite sin aviso? Datos inventados.
// Cuenta aparte: peso = (lo que había + lo aceptado) / patrimonio. Comprar no cambia el patrimonio.
import { azar } from '../iphone/atajo.mjs';
const B = process.env.BASE, im = f => import(B + '/js/' + f);
const C = await im('core.js'), G = await im('riesgo.js'), P = await im('capas.js'), I = await im('situacion/inicio.js'), F = await im('decision/ficha.js');
const H = C.todayStr(), en = n => C.addDays(H, n), si = { confirmado: true }, id = k => I.idCuenta({ clave: k }), ok = r => { if (r.errs?.length) throw Error(r.errs.join(' / ')); return r; };
const EMP = { UNO: 'Energía', DOS: 'Energía', TRES: 'Salud', CUATRO: 'Salud', AAA: 'Consumo' };
const nueva = lim => { const s = C.emptyState(); ok(I.aplica(s, 'A', { tipoCambio: 18, cuentas: [{ clave: 'ban', nombre: 'Banco Uno', tipo: 'banco', saldo: 90000 }, { clave: 'apa', nombre: 'Apartado', tipo: 'apartado', saldo: 30000 }, { clave: 'cas', nombre: 'Casa Norte', tipo: 'casa', saldo: 50000, posiciones: [{ ticker: 'AAA', titulos: 10, promedio: 100, precio: 120 }] }] }, si)); ok(P.savePlan(s, { kind: 'emergencia', amt: 30000, acc: id('apa') })); G.setMeta(s, 'AAA', { kind: 'accion', sector: 'Consumo', usd: false }); const g = G.approve(s, lim, { ack: true }); if (!g.saved) throw Error(JSON.stringify(g)); return s; };
const ficha = (t, m) => ({ accion: 'compra', instrumento: { ticker: t, nombre: t, cur: 'MXN', kind: 'accion', usd: false, sector: EMP[t] }, cuenta: id('cas'), evidencia: [{ de: 'Informe', dato: 'x', fecha: H }], motivos: ['m'], seNota: { dato: 'd', para: en(200) }, estrategia: 'e', supuestos: ['s'], riesgos: ['r'], contra: ['c'], horizonte: en(1800), entrada: ['p'], salida: ['q'], rango: { min: 0, max: m }, cantidad: { monto: m }, escenarios: [{ nombre: 'Mal', r: -.4 }, { nombre: 'Bien', r: .15 }], costos: { comision: 0, impuestos: '10 %' }, alternativas: ['CETES'], noHacerNada: 'n', vigencia: en(10) });
const N = +(process.argv[2] || 400); let aceptadas = 0, frenadas = 0, deMas = 0; const mal = [];
for (let k = 1; k <= N; k++) {
  const r = azar(k), maxCompany = 8 + Math.floor(r() * 20), maxSector = maxCompany + Math.floor(r() * 15), s = nueva({ lossIdea: 60000, lossTotal: 90000, riskCapital: 150000, essential: 8000, emergencyMonths: 3, liquidMin: 0, neededSoon: 0, horizon: 8, maxCompany, maxSector });
  const T = F.conjunto(s).antes.patrimonio, emp = { AAA: 1200 }, sec = { Consumo: 1200 }; let junto = 0; const efe = C.balances(s, H)[id('cas')];
  for (let i = 0; i < 6; i++) { const t = Object.keys(EMP)[Math.floor(r() * 5)], m = 1000 + Math.floor(r() * 24) * 1000, f = ok(F.crea(s, 'A', ficha(t, m))).id, l = F.lee(s, f), pe = ((emp[t] || 0) + m) / T * 100, ps = ((sec[EMP[t]] || 0) + m) / T * 100, cabe = pe <= maxCompany + .01 && ps <= maxSector + .01 && junto + m <= efe + .005;
    if (l.bloqueos.length) { frenadas++; if (cabe) deMas++; if (r() < .5) { const z = F.responde(s, 'A', f, 'aceptada', 'x'); if (!(z.avisos || []).length && !z.errs?.length) mal.push(`${k}: aceptar algo bloqueado no avisa`); F.retira(s, 'A', f, 'no'); } continue; }
    if (!cabe) mal.push(`${k}: ${t} ${m} pasó sin aviso · empresa ${pe.toFixed(1)}/${maxCompany} sector ${ps.toFixed(1)}/${maxSector} efectivo ${junto + m}/${efe}`);
    ok(F.responde(s, 'A', f, 'aceptada', 'x')); aceptadas++; emp[t] = (emp[t] || 0) + m; sec[EMP[t]] = (sec[EMP[t]] || 0) + m; junto += m; }
}
console.log({ combinaciones: N, aceptadas, frenadas, 'frenadas aunque empresa, sector y efectivo cabían': deMas, 'pasaron sin aviso': mal.length }); mal.slice(0, 8).forEach(x => console.log(' -', x));
