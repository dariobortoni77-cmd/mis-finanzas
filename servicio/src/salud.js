// Única puerta de salida hacia los proveedores. Cumple el contrato `transport(call, path)` de N3 y agrega:
// caché, petición única, límites reales, descanso tras fallas y claves que nunca llegan a la bitácora.
import { PROVIDERS, ROUTES } from '../../js/mercado/proveedores.js';
// Solo planes gratuitos. Un proveedor de pago exigiría cambiar esta lista, con revisión.
export const SITIOS = {
  massive: { base: 'https://api.massive.com', firma: k => ({ Authorization: 'Bearer ' + k }) },
  banxico: { base: 'https://www.banxico.org.mx', firma: k => ({ 'Bmx-Token': k }) },
  eodhd: { base: 'https://eodhd.com', enUrl: 'api_token' },
};
const DESCANSO = [1, 5, 15, 60, 240]; // minutos
export class Falla extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } }
export const saludNueva = () => ({ prov: {}, uso: {} });

export function puerta({ salud, reloj, fetch, claves, cache = null, limites = PROVIDERS, alGastar = () => {}, maxBytes = 8e6 }) {
  const enCurso = new Map(), P = id => (salud.prov[id] ||= { fallas: 0, hasta: 0 });
  const falla = (id, tipo, espera = 0) => { const p = P(id); p.fallas++; p.tipo = tipo; p.desde ||= reloj(); p.hasta = reloj() + Math.max(espera, tipo === 'clave' ? 24 * 36e5 : DESCANSO[Math.min(p.fallas, DESCANSO.length) - 1] * 6e4); throw new Falla(tipo); };
  function sitio(id) { // cuántas peticiones caben ahora según los límites del proveedor
    const t = reloj(), dia = new Date(t).toISOString().slice(0, 10), u = (salud.uso[id] ||= { dia, n: 0, sellos: [] }), L = limites[id]; if (u.dia !== dia) { u.dia = dia; u.n = 0; } u.sellos = u.sellos.filter(x => t - x < 6e4);
    return Math.min(L.perDay == null ? Infinity : L.perDay - u.n, L.perMinute == null ? Infinity : L.perMinute - u.sellos.length);
  }
  async function pide(c, path) {
    const id = c.prov, S = SITIOS[id], t = reloj(); if (!S || !claves[id]) throw new Falla('sin configurar');
    if (P(id).hasta > t) throw new Falla('en descanso'); if (sitio(id) < 1) throw new Falla('límite propio');
    salud.uso[id].n++; salud.uso[id].sellos.push(t); await alGastar(id); // se cuenta antes de salir: si algo se interrumpe, queda contado
    let r; try { r = await fetch(S.base + path + (S.enUrl ? `${path.includes('?') ? '&' : '?'}${S.enUrl}=${encodeURIComponent(claves[id])}` : ''), { headers: { Accept: 'application/json', ...(S.firma?.(claves[id]) || {}) }, redirect: 'manual', signal: AbortSignal.timeout(25000) }); } catch { return falla(id, 'sin respuesta'); }
    if (!r.ok) { await r.body?.cancel(); if (r.status === 404 && id === 'eodhd') return []; if (r.status === 403 && id === 'massive' && c.op === 'day') throw new Falla('sin acceso'); /* día aún no liberado o fuera del plan: no es una falla ni una clave mala */ if (r.status === 401 || r.status === 403) return falla(id, 'clave'); if (r.status === 402) return falla(id, 'pide pago', 24 * 36e5); return falla(id, r.status === 429 ? 'límite del proveedor' : 'error del proveedor', Math.min(864e5, (+r.headers.get('retry-after') || 0) * 1000)); }
    let j; try { const s = await r.text(); if (s.length > maxBytes) throw 0; j = JSON.parse(s); } catch { return falla(id, 'respuesta dañada'); }
    salud.prov[id] = { fallas: 0, hasta: 0, bien: reloj(), previas: P(id).fallas }; return j; // si luego el contenido resulta malo, `marca` retoma la cuenta
  }
  const transporte = async (c, path) => {
    const k = c.prov + path, g = await cache?.lee(k); if (g !== undefined && g !== null) return g;
    if (enCurso.has(k)) return enCurso.get(k); // dos necesidades iguales al mismo tiempo: una sola petición
    const p = pide(c, path).then(async j => { await cache?.guarda(k, j, c); return j; }).finally(() => enCurso.delete(k)); enCurso.set(k, p); return p;
  };
  return { transporte, sitio, marca: (id, tipo) => { P(id).fallas ||= P(id).previas || 0; try { falla(id, tipo); } catch { /* anotada */ } }, sano: id => !!claves[id] && !!SITIOS[id] && P(id).hasta <= reloj(),
    // N3 elige proveedor según estas rutas: quitar al que descansa evita gastar su cuota en intentos inútiles
    rutas: (r = ROUTES) => Object.fromEntries(Object.entries(r).map(([k, l]) => [k, l.filter(id => claves[id] && P(id).hasta <= reloj())])),
    despierta: () => Math.min(Infinity, ...Object.values(salud.prov).map(p => p.hasta).filter(h => h > reloj())) };
}
