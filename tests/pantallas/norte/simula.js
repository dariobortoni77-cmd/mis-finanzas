// Solo para la prueba: entrega exactamente lo que entregaría cada medio. No hay nada conectado
import * as N from '../../../js/situacion/entrada.js';
import * as B from '../../../js/situacion/bandeja.js';
import { ayer, nuevoId } from '../../../js/norte/formato.js';
import { cuentas } from '../../../js/norte/catalogo.js';
const renglon = x => JSON.stringify({ v: 1, id: nuevoId(), fecha: `${ayer()}T13:20:00-06:00`, ...x }), tarjeta = s => cuentas(s, 'credito')[0]?.nombre || cuentas(s, 'normal')[0]?.nombre || '';
export const SIM = { 'Apple Pay': s => B.recibe(s, renglon({ origen: 'applepay', monto: '$148.00', comercio: 'Café Brújula', tarjeta: tarjeta(s) })), 'Atajo o widget': s => B.recibe(s, renglon({ origen: 'atajo', monto: '62', comercio: 'Tienda Nube' })), 'Aviso del banco': s => B.recibe(s, renglon({ origen: 'aviso', tarjeta: tarjeta(s), texto: `Compra aprobada por $148.00 en CAFE BRUJULA con tu ${tarjeta(s)}` })), 'Compra rechazada': s => B.recibe(s, renglon({ origen: 'aviso', texto: 'Tu compra por $990.00 en TIENDA NUBE fue rechazada' })), Comprobante: (s, dev) => N.guarda(s, dev, { origen: 'comprobante', ref: nuevoId(), campos: { tipo: 'gasto', monto: 275.5, fecha: ayer(), comercio: 'Ferretería Luz', desc: 'Ferretería Luz' }, dudosos: ['monto'], texto: 'Ticket de ejemplo' }) };
