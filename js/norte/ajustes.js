// Ajustes, sin dibujo: qué tarjetas ves en cada equipo, tu situación y el recordatorio.
import { pad } from '../core.js';
import * as T from '../panel/tablero.js';
import * as PF from '../panel/perfil.js';
import { toca, enZona, preferencia, prefiere } from '../situacion/recordatorio.js';
import { MODOS as M } from '../panel/modo.js';
import { numero, hoy } from './formato.js';
export const MODOS = M, EQUIPOS = T.EQUIPOS, equipoDe = T.equipoDe;
// ---------- Tarjetas de Inicio ----------
export const tarjetas = (s, equipo) => { const l = T.panel(s, equipo), v = l.filter(x => x.visible); return l.map(x => ({ id: x.id, nombre: x.nombre, visible: x.visible, tam: x.tam, primera: x === v[0], ultima: x === v.at(-1), tamanos: T.TARJETAS[x.id].t.map(t => ({ id: t, nombre: T.TAMANOS[t] })) })); };
export const muestra = (s, equipo, id, si) => T.muestra(s, equipo, id, si), mueve = (s, equipo, id, pasos) => T.mueve(s, equipo, id, pasos), tamano = (s, equipo, id, t) => T.tamano(s, equipo, id, t), restaura = (s, equipo) => T.restaura(s, equipo);
// ---------- Tu situación ----------
const CAMPOS = ['etapa', 'ingreso', 'vivienda', 'dependientes', 'horizonte'];
export const situacion = s => { const v = PF.vigente(s), h = hoy(); return { campos: CAMPOS.map(id => ({ id, nombre: PF.CAMPOS[id].nombre, valor: v[id] ?? null, opciones: PF.CAMPOS[id].op ? Object.entries(PF.CAMPOS[id].op).map(([k, nombre]) => ({ id: k, nombre })) : null })), revisa: PF.pendientes(s).map(x => ({ que: x.que, texto: x.texto, porque: x.porque })), cambios: PF.cambiosDe(s).map(x => ({ id: x.id, porque: x.porque, desde: x.desde, programado: x.desde > h })) }; };
// Lo vacío es «sin decir», no cero
export function cambiaSituacion(s, dev, f, o) { const r = PF.cambia(s, dev, { desde: f.desde, cambios: { etapa: f.etapa || null, ingreso: f.ingreso || null, vivienda: f.vivienda || null, dependientes: numero(f.dependientes), horizonte: numero(f.horizonte) }, motivo: f.motivo }, o); return { ...r, texto: f.desde > hoy() ? 'Programado. Todavía no cuenta.' : 'Guardado.' }; }
export const situacionRevisada = (s, dev, que, o) => PF.revisado(s, dev, que, o);
// ---------- Recordatorio ----------
export function recordatorio(s, avisado = null) { const r = toca(s, { avisado }), z = r.siguiente ? enZona(r.siguiente) : null, q = preferencia(s); return { activo: q.activo, dias: q.dias, cada: q.cada, hora: `${pad(q.hora)}:00`, siguiente: z && { dia: z.dia, hora: z.hora } }; }
export const guardaRecordatorio = (s, dev, { activo, dias, cada, hora }, o) => prefiere(s, dev, { activo, dias: String(dias).split(/[\s,y]+/).filter(Boolean).map(Number), cada: cada === '' ? 0 : +cada, hora: +String(hora).split(':')[0] }, o);
