// Guarda en el registro permanente (motores/registro.js) cada precio y cada tipo de cambio que escribes, con la hora en que se guardó.
// Solo agrega filas reg:CLAVE:AAAA-MM:DISPOSITIVO. No cambia precios, saldos, movimientos ni configuración, y ningún cálculo de la app las lee todavía.
//
// Cuenta como escrito lo que cambió desde el guardado anterior y lleva la fecha de hoy. Lo que ya estaba antes de esta versión no se registra: no consta cuándo lo recibiste, y ponerle la hora de hoy sería inventarla.
// Si el número es el mismo que ya estaba y solo cambió la fecha, queda marcado como igual: la hoja de precios pone la fecha de hoy a todos al guardar, también a los que no tocaste. Se conserva, pero no prueba que ese día lo conocieras.
// Tampoco lo que vuelve con un respaldo de otro día ni lo que llega de otro dispositivo: ese trae su propia fila.
import * as G from './motores/registro.js';
import { todayStr } from './core.js';
export const DOLAR = '$';
const vigentes = s => [...Object.entries(s?.prices || {}).map(([k, x]) => [k, x && { p: x.price, c: x.cur || 'USD', d: x.date }]), [DOLAR, s?.fx?.USD && { p: s.fx.USD.rate, c: 'MXN', d: s.fx.USD.date }]];
// antes: el estado del guardado anterior, en texto. Se llama al guardar, después de decidir qué cambiaste tú. Una falla aquí nunca impide guardar
export function anotaEscritos(antes, s, dev = null) {
  const out = []; try {
    if (!antes) return out; const ya = new Map(vigentes(JSON.parse(antes))), hoy = todayStr();
    for (const [k, x] of vigentes(s)) { const a = ya.get(k); if (!x || k === 'USD' || x.d !== hoy || !(x.p > 0) || !Number.isFinite(x.p) || (a && a.p === x.p && a.c === x.c && a.d === x.d)) continue; if (G.agrega(s, k, { ...x, q: dev, ...(a && a.p === x.p && a.c === x.c ? { duda: 'igual' } : {}) })) out.push(k); }
  } catch (e) { /* el precio se guarda igual */ } return out;
}
