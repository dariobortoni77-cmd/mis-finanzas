// Proveedores inventados para desarrollar y probar. Sin red. Ningún precio, noticia ni empresa es real.
import { memoria } from './almacen.js';
const error = tipo => Object.assign(new Error('detalle interno clave=FICTICIA'), { tipo }), GRATIS = { consulta: 0, excedente: 'bloquea', revisada: '2027-01-01' }, base = (id, permisos = { guardar: true, sincronizar: true, enviarIA: true }) => ({ id, condiciones: 'leídas', permisos, limites: {}, tarifa: GRATIS, fuente: { clase: 'secundaria' }, falla: null, llamadas: 0 });
const pasa = a => { a.llamadas++; if (a.falla === 'nunca') return new Promise(() => {}); if (a.falla) throw error(a.falla); };
// tabla: { 'cierre|AAA': { unidad, filas: { 'AAAA-MM-DD': valor }, provisional: ['AAAA-MM-DD'] } }
export const datos = (id, tabla, x = {}) => ({ ...base(id), ...x, async trae({ que, id: k, dia }) { await pasa(this); const t = tabla[`${que}|${k}`]; return t ? Object.keys(t.filas).filter(d => d <= dia).sort().map(d => ({ id: k, fecha: d, valor: t.filas[d], unidad: t.unidad, recibido: d + 'T22:00:00.000Z', origen: id, ...(t.provisional?.includes(d) ? { provisional: true } : {}) })) : []; } });
export const noticias = (id, lista, x = {}) => ({ ...base(id), ...x, async trae({ id: k, desde }) { await pasa(this); return lista.filter(n => n.empresas.includes(k) && n.publicado.slice(0, 10) >= desde).map(n => ({ ...n, origen: id })); } });
// responde(pedido) => fichas. Imita a un modelo sin serlo
export const ia = (id, responde, x = {}) => ({ ...base(id), version: '1', tarifa: { ent: 0, sal: 0, excedente: 'bloquea', revisada: '2027-01-01' }, tope: p => ({ ent: p.documentos.reduce((t, d) => t + d.texto.length, 200), sal: 1000 }), consumo: { ent: 100, sal: 50 }, ...x, async lee(p) { await pasa(this); return { motor: id, version: this.version, consumo: this.consumo, fichas: responde(p) }; } });
export const almacen = (id = 'memoria') => ({ ...memoria(), id });
