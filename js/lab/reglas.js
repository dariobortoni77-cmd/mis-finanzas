// Todas las reglas del radar, juntas y con su motivo. Son una PROPUESTA sin validar: nadie ha demostrado que estos cortes ganen dinero.
// Cada idea guarda la huella de las reglas con las que nació; cambiar un número crea otra versión, no corrige la anterior.
import { sha256, canon } from '../diario.js';
export const REGLAS = {
  minCap: { v: 2e9, u: 'US$', label: 'Tamaño mínimo de la empresa', why: 'En empresas chicas es más caro entrar y salir, y hay más errores en los datos.' },
  minDays: { v: 252, u: 'sesiones', label: 'Historia mínima de precios', why: 'Con menos de un año no se puede medir su tendencia ni su variación.' },
  maxAge: { v: 200, u: 'días', label: 'Antigüedad máxima del último reporte', why: 'Las empresas reportan cada tres meses; más de seis meses es un reporte faltante.' },
  maxDebt: { v: 4, u: 'veces', label: 'Deuda neta entre utilidad de operación antes de depreciación', why: 'Arriba de esto, una mala racha puede obligar a vender activos o emitir acciones.' },
  minCover: { v: 3, u: 'veces', label: 'Utilidad de operación entre intereses', why: 'Mide si el negocio paga sus intereses con holgura.' },
  maxDilution: { v: 5, u: '% al año', label: 'Aumento de acciones en circulación', why: 'Si emiten muchas acciones, tu parte de la empresa se encoge.' },
  minScore: { v: 70, u: 'de 100', label: 'Lugar mínimo contra su sector', why: 'Solo se mira a fondo lo que destaca en varias cosas a la vez.' },
  watchScore: { v: 60, u: 'de 100', label: 'Lugar mínimo para vigilar', why: 'Casi destaca: vale la pena saber qué le falta.' },
  worstLoss: { v: 50, u: '%', label: 'Pérdida máxima en el escenario adverso', why: 'Si el escenario malo borra más de la mitad, el precio no deja margen de error.' },
  maxIdeas: { v: 3, u: 'por revisión', label: 'Ideas nuevas por revisión', why: 'Más ideas no son mejores ideas: también cuestan tiempo y comisiones.' },
  quiet: { v: 180, u: 'días', label: 'Silencio después de rechazar o ignorar una idea', why: 'Evita insistir. Solo regresa antes si cambia algo importante.' },
  move: { v: 20, u: '%', label: 'Baja del precio que cuenta como cambio importante', why: 'Un movimiento menor es variación normal.' },
};
export const valuesOf = (over = {}) => ({ ...Object.fromEntries(Object.entries(REGLAS).map(([k, r]) => [k, r.v])), ...over });
// Estrategias: la principal se muestra; las retadoras corren calladas con las mismas fechas para poder compararlas
export const FAMILIES = { valor: 'Precio razonable', calidad: 'Calidad del negocio', tendencia: 'Tendencia del precio', estable: 'Poca variación' };
export const STRATEGIES = {
  compuesta: { label: 'Cuatro criterios', w: { valor: 1, calidad: 1, tendencia: 1, estable: 1 }, shown: true },
  calidad_precio: { label: 'Calidad a buen precio', w: { valor: 1, calidad: 1 }, shown: false },
  tendencia: { label: 'Tendencia', w: { tendencia: 1, estable: 1 }, shown: false },
};
export const versionOf = (v, strategies = STRATEGIES) => sha256(canon({ v, w: Object.fromEntries(Object.entries(strategies).map(([k, x]) => [k, x.w])) })).slice(0, 12);
// Costos e impuestos estimados del portafolio virtual. Falta validarlos con un contador y con tu casa de bolsa.
export const COSTOS = { fee: .0025, iva: .16, spread: .001, gain: .10, div: .20, isr: .0068, etfFee: 0 };
export const COSTOS_WHY = { fee: 'Comisión de compra y de venta', iva: 'IVA sobre la comisión', spread: 'Diferencia entre precio de compra y de venta', gain: 'Impuesto sobre la ganancia al vender', div: 'Retención e impuesto sobre dividendos de EE. UU.', isr: 'Retención anual sobre el capital en CETES y cuentas' };
