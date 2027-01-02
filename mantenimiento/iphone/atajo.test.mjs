// BASE=<carpeta con js/> node --test atajo.test.mjs     Datos inventados.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { azar, iphone, iso } from './atajo.mjs';
const B = process.env.BASE; if (!B) throw Error('Falta BASE');
const C = await import(B + '/js/core.js'), K = await import(B + '/js/captura.js');
const T0 = Date.parse('2027-03-01T14:00:00Z'), DIA = 864e5;
const CUENTAS = [{ id: 'n', name: 'Nu Crédito', type: 'credito', block: 'cotidiano' }, { id: 'd', name: 'BBVA Débito', type: 'debito', block: 'cotidiano' }];
const nueva = created => { const s = C.emptyState(); s.setupDone = true; s.created = created; s.accounts = structuredClone(CUENTAS); return s; };

// Un mes de una persona inventada. Cada paso puede cortarse; a veces se restaura un respaldo de hace 10 días
function mes(k, modo, { corte = .12, restaura = .25, dias = 28 } = {}) {
  const r = azar(k); mock.timers.enable({ apis: ['Date'], now: T0 });
  try {
    const tel = iphone(r, modo, { corte }), real = new Map(); let s = nueva('2027-02-28'), copia = structuredClone(s);
    for (let d = 0; d < dias; d++) {
      const ultimo = d === dias - 1;
      for (let i = 0, n = 1 + Math.floor(r() * 5); i < n; i++) {
        const t = T0 + d * DIA + i * 72e5 + Math.floor(r() * 6e6), u = r(), monto = String(20 + Math.floor(r() * 300)); mock.timers.setTime(t);
        const ing = u > .93, x = ing ? { origen: 'atajo', texto: `ingreso ${monto} sueldo`, cuenta: 'd' }
          : u > .6 ? { origen: 'atajo', monto, categoria: 'Comida', cuenta: 'd' }
          : { origen: 'applepay', monto: `$${monto}.00`, comercio: 'Cafe Inventado', tarjeta: 'Nu Crédito', categoria: 'Comida' };
        const id = tel.anota(t, x, { doble: r() < .1 }); if (id) real.set('cap-' + id, { k: ing ? 'ingreso' : 'gasto', amt: +monto });
      }
      const fin = T0 + d * DIA + 15 * 36e5; mock.timers.setTime(fin); if (r() < .15 && !ultimo) continue; // un día sin entregar
      for (let q = 0; q < (ultimo ? 12 : 1); q++) { // el último día se insiste hasta que entra
        const c = q > 9 ? 0 : corte; if (!tel.entrega(fin) || !tel.d.portapapeles) continue;
        if (r() < c) continue; // copió pero no pegó
        const antes = structuredClone(s); K.recibe(s, tel.d.portapapeles);
        if (r() < c) { s = antes; continue; } // Norte se cerró antes de guardar
        if (r() < c) continue; // guardó, pero el aviso de recibido no llegó
        tel.d.portapapeles = 'norte-recibido';
      }
      for (const p of K.pendientes(s)) if (r() < .8 || ultimo) { const e = K.confirma(s, p.id, { cat: p.tx.cat || 'Comida' }); if (e.errs.length) throw Error(e.errs[0]); }
      if (d === 10) copia = structuredClone(s);
      if (d === 20 && r() < restaura) s = structuredClone(copia);
    }
    const vivos = C.liveTx(s).filter(t => t.src === 'captura'), ids = new Set(vivos.map(t => t.id));
    return { n: real.size, faltan: [...real.keys()].filter(id => !ids.has(id)).length, dobles: vivos.length - ids.size + vivos.filter(t => !real.has(t.id)).length,
      mal: vivos.filter(t => { const q = real.get(t.id); return q && (q.k !== t.kind || q.amt !== t.amt); }).length };
  } finally { mock.timers.reset(); }
}
function corre(modo, n = 300) {
  const z = { movimientos: 0, perdidos: 0, 'meses con pérdida': 0, dobles: 0, mal: 0 };
  for (let k = 1; k <= n; k++) { const m = mes(k, modo); z.movimientos += m.n; z.perdidos += m.faltan; z['meses con pérdida'] += m.faltan > 0; z.dobles += m.dobles; z.mal += m.mal; }
  return z;
}
const R = { vacia: corre('vacia'), recibo: corre('recibo'), conserva: corre('conserva') }; console.table(R);
test('ningún protocolo duplica ni cambia un monto o un tipo', () => { for (const m of Object.values(R)) assert.deepEqual([m.dobles, m.mal], [0, 0]); });
test('vaciar al copiar pierde movimientos; conservar 35 días no pierde ninguno', () => { assert.ok(R.vacia.perdidos > 0); assert.equal(R.conserva.perdidos, 0); });

// Lo que Norte NO distingue hoy: se describe lo observado en BASE, no lo deseable
const una = o => { const s = nueva(C.todayStr()); K.recibe(s, JSON.stringify({ v: 1, id: 'x', fecha: iso(Date.now()), ...o })); return K.pendientes(s)[0]; };
const frase = una({ origen: 'atajo', texto: 'ingreso 5000.50 sueldo', cuenta: 'd' }).tx;
console.log('Observado en BASE:', {
  'ingreso con monto y tipo entra como': una({ origen: 'atajo', monto: '5000', tipo: 'ingreso', cuenta: 'd' }).tx.kind,
  'ingreso como frase entra como': frase.kind,
  'Apple Pay $12 sin moneda se toma como': una({ origen: 'applepay', monto: '$12.00', comercio: 'Steam', tarjeta: 'Nu Crédito' }).cur,
  'Apple Pay rechazado, listo para confirmar todos': una({ origen: 'applepay', monto: '$85.00', texto: 'rechazada', comercio: 'Oxxo', tarjeta: 'Nu Crédito', categoria: 'Comida' }).listo,
});
test('el ingreso enviado como frase entra como ingreso, con centavos', () => { assert.equal(frase.kind, 'ingreso'); assert.equal(frase.amt, 5000.5); });
