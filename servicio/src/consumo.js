// Presupuesto propio, muy por debajo del gratuito. Al acercarse, se suspende primero lo aplazable.
export const GRATIS = { l: 5e6, e: 1e5, sol: 1e5, gbs: 13000, bytes: 5e9 };        // por día y para toda la cuenta; bytes es el total guardado
export const TOPE = { l: 1e6, e: 2e4, sol: 1e4, gbs: 1500, bytes: 5e8 };            // lo máximo que este servicio se permite
const PARTE = { 1: 1, 2: 0.85, 3: 0.6 };                                            // 1 esencial · 2 reportes · 3 historia
export const cero = () => ({ l: 0, e: 0, sol: 0, gbs: 0 });
export function permite(uso, costo, prioridad, tope = TOPE) { for (const k of Object.keys(tope)) if ((uso[k] || 0) + (costo[k] || 0) > tope[k] * PARTE[prioridad]) return k; return null; }
export const NOMBRES = { l: 'lecturas', e: 'escrituras', sol: 'solicitudes', gbs: 'tiempo activo', bytes: 'almacenamiento' };
export function resumen(uso, tope = TOPE) { const f = Object.keys(tope).map(k => ({ que: NOMBRES[k], usado: uso[k] || 0, tope: tope[k], gratis: GRATIS[k], parte: (uso[k] || 0) / tope[k] })).sort((a, b) => b.parte - a.parte); return { filas: f, peor: f[0], estado: f[0].parte >= 1 ? 'detenido' : f[0].parte >= 0.6 ? 'ahorro' : 'normal' }; }
