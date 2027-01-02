// Inicio, sin dibujo: qué pide atención hoy y los datos de cada tarjeta que elegiste para este equipo.
import * as C from '../core.js';
import * as K from '../capas.js';
import * as A from '../avisos.js';
import { dinero, estados } from '../situacion/estado.js';
import { prioridades } from '../panel/prioridades.js';
import { visibles } from '../panel/tablero.js';
import { sinMovimientos } from '../situacion/recordatorio.js';
import { filas } from '../situacion/centro.js';
import { hayCuentas } from './catalogo.js';
const IR = { configurar: 'configurar', actualizar: 'actualizar', registrar: 'registrar', perfil: 'ajustes', pagos: 'historial', avisos: 'actualizar' }, H = () => C.todayStr();
// o.oculto: lo que no se va a mostrar ni siquiera se calcula
const DATOS = {
  disponible: (s, c) => { const d = c.d.disponible; return { valor: d.valor, falta: d.valor == null && d.faltan[0] ? { nombre: d.faltan[0].nombre, porque: d.faltan[0].porque } : null, dudas: d.dudas.length, margen: d.margen || 0, partes: d.partes.map(([nombre, monto]) => ({ nombre, monto })) }; },
  patrimonio: (s, c, tam, o) => { const p = c.d.patrimonio; return { valor: p.calculado, aproximado: p.valor == null, meses: tam !== 'grande' || o.oculto ? [] : C.patrimonySeries(s, 6).map(q => q.value ?? q.neto ?? q.v ?? 0) }; },
  cuentas: (s, c) => { const f = new Map(filas(s).map(x => [x.acc, x])); return { lista: c.e.filter(q => q.tipo === 'cuenta' && !q.negocio).map(q => ({ acc: q.acc, nombre: q.nombre, valor: q.valor, dolares: f.get(q.acc)?.posiciones.find(p => p.ticker === C.CASH_USD)?.titulos || 0 })) }; },
  pagos: (s, c, tam, o) => ({ lista: o.oculto ? [] : A.pagos(s, H(), 30).map(p => ({ nombre: p.nombre, fecha: p.fecha, monto: p.monto })) }),
  mes: s => { const m = C.monthStats(s, C.monthOf(H())); return { entro: m.income, gastaste: m.expense }; },
  confianza: (s, c) => { const q = c.e.filter(x => x.tipo === 'cuenta'); return { total: q.length, alDia: q.filter(x => ['confirmado', 'calculado'].includes(x.estado)).length }; },
  metas: s => ({ lista: s.goals.filter(g => !g.del).map(g => ({ nombre: g.name, llevas: g.saved || 0, costo: g.cost, parte: g.cost > 0 ? Math.min(1, (g.saved || 0) / g.cost) : 0 })) }),
  reservas: s => { const l = K.layers(s).by; return { emergencia: l.emergencia, metas: l.metas, oportunidad: l.oportunidad }; },
  inversiones: (s, c) => ({ lista: c.e.filter(q => q.tipo === 'inversion').map(q => ({ nombre: q.nombre, titulos: q.titulos, valor: q.valor })) }),
  negocio: (s, c) => ({ valor: c.d.patrimonio.negocioAparte })
};
export function inicio(s, { equipo = 'telefono', avisado = null, oculto = false } = {}) {
  const p = prioridades(s, { equipo, avisado }), vacio = !hayCuentas(s), c = vacio ? null : { d: dinero(s), e: estados(s) };
  return { vacio, mas: p.mas, hoy: p.lista.filter(x => x.id !== 'silencio' || x.toca).map(x => ({ id: x.id, prio: x.prio, titulo: x.titulo, cuerpo: x.cuerpo, monto: x.monto ?? null, fecha: x.fecha || null, que: x.ir, ir: IR[x.ir] || 'inicio', ...(x.ir === 'silencio' ? { desde: x.desde, hasta: x.hasta } : {}) })), tarjetas: vacio ? [] : visibles(s, equipo).map(x => ({ id: x.id, tam: x.tam, datos: DATOS[x.id](s, c, x.tam, { oculto }) })) };
}
// Decir «no hubo movimientos» cuenta como actividad, pero nunca como un registro
export const nadaQueRegistrar = (s, dev, { desde, hasta }, o) => sinMovimientos(s, dev, { desde, hasta }, o);
