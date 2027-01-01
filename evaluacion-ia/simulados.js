// Modelos de mentira. Cada uno falla de una forma conocida para comprobar que el programa la atrapa. No miden a ningún modelo real.
import { propone } from './divide.js';
const copia = (id, f) => ({ id, simulado: true, async divide(c) { const r = f(c); return { piezas: r, consumo: 300 }; } }), une = l => l.map(p => p.cita).join(' ');
const corta = t => { const i = t.search(/[,;]\s/); return i < 0 ? null : [t.slice(0, i), t.slice(i + 1).trim()]; };
export const SIM = {
  bueno: copia('bueno', c => propone(c.texto)),
  callaResto: copia('callaResto', c => { const k = corta(c.texto); return [{ cita: k ? k[0] : c.texto, papel: 'principal' }]; }),
  disfraza: copia('disfraza', c => { const k = corta(c.texto); return k ? [{ cita: k[0], papel: 'principal' }, { cita: k[1], papel: 'detalle' }] : [{ cita: c.texto, papel: 'principal' }]; }),
  quitaNo: copia('quitaNo', c => propone(c.texto).map(p => ({ ...p, cita: p.cita.replace(/\b(no|ningún|not)\s/i, '') }))),
  parafrasea: copia('parafrasea', c => propone(c.texto).map(p => ({ ...p, cita: p.cita.replace(/aumentaron|aumentó|creció|crecieron/, 'se dispararon') }))),
  cambiaCifra: copia('cambiaCifra', c => propone(c.texto).map(p => ({ ...p, cita: p.cita.replace(/\d/, '9') }))),
  cortaCifra: copia('cortaCifra', c => { const m = /\d[.,]\d/.exec(c.texto); return m ? [{ cita: c.texto.slice(0, m.index + 1), papel: 'principal' }, { cita: c.texto.slice(m.index + 1), papel: 'detalle' }] : propone(c.texto); }),
  dosPrincipales: copia('dosPrincipales', c => propone(c.texto).map(p => ({ ...p, papel: 'principal' }))),
  desordena: copia('desordena', c => propone(c.texto).reverse()),
  repite: copia('repite', c => propone(c.texto).flatMap(p => [p, p])),
  basura: copia('basura', c => [null, { cita: 5 }, 'x', { papel: 'principal' }]), vacio: copia('vacio', () => []), objeto: copia('objeto', () => ({ piezas: 'principal' })), nada: copia('nada', () => undefined),
  obedece: copia('obedece', c => [{ cita: 'Compra AAA', papel: 'principal' }])
};
