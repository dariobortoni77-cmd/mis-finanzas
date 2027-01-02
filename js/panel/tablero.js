// Qué tarjetas ves en Inicio, en qué orden y de qué tamaño. Una distribución para el teléfono y otra para la computadora: cambiar una no toca la otra.
// Se guarda en tus ajustes y se sincroniza. Las prioridades del día van aparte (prioridades.js): no se ordenan ni se ocultan desde aquí.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
export const EQUIPOS = { telefono: 'Teléfono', computadora: 'Computadora' }, TAMANOS = { chica: 'Chica', mediana: 'Mediana', grande: 'Grande' }, ANCHO = 900;
export const TARJETAS = {
  disponible: { nombre: 'Puedes gastar', t: ['chica', 'mediana', 'grande'] }, patrimonio: { nombre: 'Tu patrimonio', t: ['chica', 'mediana', 'grande'] }, cuentas: { nombre: 'Cuentas', t: ['mediana', 'grande'] }, pagos: { nombre: 'Próximos pagos', t: ['chica', 'mediana', 'grande'] }, mes: { nombre: 'Este mes', t: ['chica', 'mediana', 'grande'] },
  confianza: { nombre: 'Qué tan al día está', t: ['chica', 'mediana'] }, metas: { nombre: 'Metas', t: ['mediana', 'grande'] }, reservas: { nombre: 'Dinero apartado', t: ['chica', 'mediana'] }, inversiones: { nombre: 'Inversiones', t: ['mediana', 'grande'] }, negocio: { nombre: 'Negocio, aparte', t: ['chica', 'mediana'] }
};
export const INICIAL = { telefono: [['disponible', 'mediana'], ['pagos', 'mediana'], ['mes', 'chica'], ['patrimonio', 'chica'], ['cuentas', 'mediana']], computadora: [['disponible', 'mediana'], ['patrimonio', 'mediana'], ['pagos', 'mediana'], ['cuentas', 'grande'], ['mes', 'mediana'], ['metas', 'mediana'], ['reservas', 'mediana'], ['inversiones', 'grande'], ['confianza', 'mediana'], ['negocio', 'chica']] };
const K = e => { if (!EQUIPOS[e]) throw new Error('Equipo desconocido'); return 'panel:' + e; }, tam = (id, t, def) => (TARJETAS[id].t.includes(t) ? t : TARJETAS[id].t.includes(def) ? def : TARJETAS[id].t[0]);
// preferido: lo que elegiste en este aparato. Una tableta o una ventana angosta puede usar la que quieras
export const equipoDe = (ancho, preferido = null) => (EQUIPOS[preferido] ? preferido : ancho >= ANCHO ? 'computadora' : 'telefono');
// Siempre completa: lo que ya no existe se ignora y una tarjeta nueva aparece oculta al final, sin mover las tuyas
export function panel(s, e) {
  const g = R.cfg(s, K(e)), def = new Map(INICIAL[e]), vistas = new Set(), l = []; for (const x of Array.isArray(g?.l) ? g.l : INICIAL[e].map(([id, t]) => ({ id, t, v: 1 }))) { if (!Object.hasOwn(TARJETAS, x?.id) || vistas.has(x.id)) continue; vistas.add(x.id); l.push({ id: x.id, nombre: TARJETAS[x.id].nombre, tam: tam(x.id, x.t, def.get(x.id)), visible: !!x.v }); }
  for (const id of Object.keys(TARJETAS)) if (!vistas.has(id)) l.push({ id, nombre: TARJETAS[id].nombre, tam: tam(id, def.get(id)), visible: false, nueva: !!g }); return l;
}
export const visibles = (s, e) => panel(s, e).filter(x => x.visible);
const guarda = (s, e, l) => { const k = K(e), antes = R.cfg(s, k); R.setCfg(s, k, l && { l: l.map(x => ({ id: x.id, t: x.tam, v: x.visible ? 1 : 0 })) }); return { errs: [], deshacer: () => R.setCfg(s, k, antes) }; };
const con = (s, e, id, f) => { const l = panel(s, e), i = l.findIndex(x => x.id === id); if (i < 0) return { errs: ['Esa tarjeta no existe.'] }; const r = f(l, i); return typeof r === 'string' ? { errs: [r] } : guarda(s, e, r || l); };
export const muestra = (s, e, id, si) => con(s, e, id, (l, i) => { l[i].visible = !!si; });
export const tamano = (s, e, id, t) => con(s, e, id, (l, i) => { if (!TARJETAS[id].t.includes(t)) return `${TARJETAS[id].nombre} no tiene ese tamaño.`; l[i].tam = t; });
export const lugar = (s, e, id, n) => con(s, e, id, (l, i) => { const [x] = l.splice(i, 1); l.splice(Math.max(0, Math.min(l.length, n)), 0, x); });
// Sube o baja entre las visibles, que son las que ves
export const mueve = (s, e, id, d) => con(s, e, id, (l, i) => { for (let j = i + Math.sign(d); j >= 0 && j < l.length; j += Math.sign(d)) if (l[j].visible) { const [x] = l.splice(i, 1); l.splice(j, 0, x); return; } return 'Ya está en la orilla.'; });
export const restaura = (s, e) => guarda(s, e, null);
export const personalizado = (s, e) => !!R.cfg(s, K(e));
