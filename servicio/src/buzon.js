// Lo único que un dispositivo entrega: su suscripción a avisos y sobres cerrados. Un sobre es un aviso ya cifrado para ese iPhone;
// el servicio lo entrega en su momento y no puede abrirlo. Solo ve cuándo entregarlo. Todos miden lo mismo para no dar pistas.
import { de64u, revisaSuscripcion, CLARO } from './push.js';
export { CLARO }; export const TAM = 86 + CLARO + 1 + 16, MAX_SOBRES = 250, HORIZONTE = 420 * 864e5, MAX_BYTES = 45e4;
export const UMBRALES = { mercado: [1, 2, 3, 5, 7, 10], dolar: [1, 2, 3, 5, 7, 10], tasas: [0.25, 0.5, 1] }; // valores redondos: no permiten deducir la cartera
export const ID_DISP = /^[a-z0-9]{3,12}$/; const ID = /^[a-z0-9-]{3,40}$/, solo = (x, ks) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every(k => ks.includes(k));
export function revisaBuzon(x, ahora) { // → error o null. Cualquier campo de más se rechaza: así un descuido no sube datos personales
  if (!solo(x, ['v', 'sus', 'sobres']) || x.v !== 1 || !Array.isArray(x.sobres)) return 'Formato no reconocido'; const e = revisaSuscripcion(x.sus); if (e) return e; if (x.sobres.length > MAX_SOBRES) return 'Demasiados sobres';
  const vistos = new Set(); for (const s of x.sobres) {
    if (!solo(s, ['id', 'cuando', 'si', 'vence', 'cuerpo']) || !ID.test(s.id) || vistos.has(s.id)) return 'Sobre no válido'; vistos.add(s.id); if (!!s.cuando === !!s.si) return 'Sobre sin fecha ni condición';
    if (!Number.isInteger(s.vence) || s.vence > ahora + HORIZONTE || (s.cuando && (!Number.isInteger(s.cuando) || s.vence <= s.cuando))) return 'Fecha no válida'; if (s.si && (!solo(s.si, ['serie', 'umbral', 'desde']) || !UMBRALES[s.si.serie]?.includes(s.si.umbral) || !/^\d{4}-\d\d-\d\d$/.test(s.si.desde))) return 'Condición no válida';
    try { if (de64u(s.cuerpo).length !== TAM) return 'Tamaño no válido'; } catch { return 'Contenido no válido'; }
  } return null;
}
// medidas: { mercado: { x, fecha }, … } calculadas con datos públicos
export function toca(s, ahora, medidas) { if (s.vence <= ahora) return false; if (s.cuando) return s.cuando <= ahora; const m = medidas[s.si.serie]; return !!m && m.fecha >= s.si.desde && (s.si.serie === 'mercado' ? -m.x * 100 : s.si.serie === 'dolar' ? Math.abs(m.x) * 100 : Math.abs(m.x)) >= s.si.umbral; }
