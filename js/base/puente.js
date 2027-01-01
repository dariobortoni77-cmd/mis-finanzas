// Une la base con lo que ya existe, sin que ninguno conozca al otro.
import { tabla } from '../motores/precios.js';
// Filas del puerto de datos → historial para los motores. Vive en memoria: NO se escribe en el estado de la app, que se sincroniza y se respalda.
// Con dos proveedores para lo mismo se usa el primero y se dice: mezclar series puede crear saltos que no existieron.
export function aHistorial(filas, { dolar = 'USDMXN' } = {}) {
  const px = {}, f = {}, de = new Map(), mezclas = new Set(), fuera = []; for (const x of filas) { const o = de.get(x.id); if (o && o !== x.origen) { mezclas.add(x.id); continue; } de.set(x.id, x.origen); if (x.provisional) { fuera.push({ id: x.id, fecha: x.fecha, por: 'provisional' }); continue; } if (x.id === dolar) { if (x.unidad === 'MXN') f[x.fecha] = x.valor; else fuera.push({ id: x.id, fecha: x.fecha, por: 'unidad' }); continue; } if (!['MXN', 'USD'].includes(x.unidad)) { fuera.push({ id: x.id, fecha: x.fecha, por: 'unidad' }); continue; } (px[x.id] ||= { cur: x.unidad, px: {} }).px[x.fecha] = x.valor; }
  return { h: tabla(px, f, 'cierre'), origenes: Object.fromEntries(de), mezclas: [...mezclas], fuera };
}
// Proveedor con el contrato de js/mercado/proveedores.js (path y parse) → adaptador del puerto de datos.
// envia(ruta, pedido): quien llama decide cómo, y ahí vive la clave, nunca aquí. instrumentos: { id: { symbol, market, key } }. unidades: { id: 'USD' }
export function deProveedor(p, { envia, instrumentos = {}, macro = {}, unidades = {}, condiciones, permisos = {}, limites = {}, ventana = 10, reloj = Date.now }) {
  const atras = (d, n) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);
  return { id: p.id, condiciones, permisos, limites: { ...(p.perDay != null ? { porDia: p.perDay } : {}), ...limites }, async trae({ que, id, dia }) {
    const i = instrumentos[id], m = macro[id], u = unidades[id]; if (!u || (!i && !m)) return []; const ped = i ? { prov: p.id, op: 'series', ...i, from: atras(dia, ventana), to: dia } : { prov: p.id, op: 'macro', ids: [m], from: atras(dia, ventana), to: dia }; if (!p.ops.includes(ped.op) || (que === 'cierre') !== !!i) return [];
    const r = p.parse(ped, await envia(p.path(ped), ped)), recibido = new Date(reloj()).toISOString(); if (r.next) throw Object.assign(new Error('incompleto'), { tipo: 'formato' }); return i ? (r.px || []).filter(x => x.key === i.key && x.date <= dia).map(x => ({ id, fecha: x.date, valor: x.close, unidad: u, recibido, origen: p.id })) : (r.macro || []).filter(x => x.id === m && x.date <= dia).map(x => ({ id, fecha: x.date, valor: x.value, unidad: u, recibido, origen: p.id }));
  } };
}
