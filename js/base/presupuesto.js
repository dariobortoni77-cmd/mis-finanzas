// Cuánto se puede gastar y cuántas veces se puede preguntar. El tope es cero hasta que tú digas otra cosa.
// Antes de enviar se aparta el máximo posible; al terminar se cobra lo real. Si la respuesta se pierde, cuenta como cobrada completa.
// Un "libro" solo necesita dos operaciones indivisibles: aparta(fila, tope) y usa(clave, limite). En un servidor con varios aparatos, cada una va en UNA sola instrucción SQL (ver SQL).
export const TARIFA_DIAS = 30;
const E = 1e-9, mesDe = ms => new Date(ms).toISOString().slice(0, 7), diaDe = ms => new Date(ms).toISOString().slice(0, 10);
// Registro en memoria. estado: un objeto que se puede guardar y volver a cargar
export function libro(estado = { filas: [], usos: {} }) {
  const debe = f => (f.real == null ? f.max : f.real);
  return { estado, suma: mes => estado.filas.filter(f => f.mes === mes).reduce((t, f) => t + debe(f), 0),
    async aparta(f, tope) { if (estado.filas.some(x => x.id === f.id) || this.suma(f.mes) + f.max > tope + E) return false; estado.filas.push({ ...f, real: null }); return true; },
    async cierra(id, real) { const f = estado.filas.find(x => x.id === id); if (!f || f.real != null) return false; f.real = real; return true; },
    async usa(k, limite) { const n = estado.usos[k] || 0; if (n >= limite) return false; estado.usos[k] = n + 1; return true; } };
}
// Las mismas reglas para una base SQL. tests/base.test.mjs las comprueba con SQLite
export const SQL = {
  tablas: 'CREATE TABLE IF NOT EXISTS gasto (id TEXT PRIMARY KEY, mes TEXT NOT NULL, max REAL NOT NULL, real REAL); CREATE TABLE IF NOT EXISTS uso (k TEXT PRIMARY KEY, n INTEGER NOT NULL)',
  aparta: 'INSERT INTO gasto (id, mes, max) SELECT ?1, ?2, ?3 WHERE (SELECT COALESCE(SUM(COALESCE(real, max)), 0) FROM gasto WHERE mes = ?2) + ?3 <= ?4 + 1e-9 ON CONFLICT (id) DO NOTHING',
  cierra: 'UPDATE gasto SET real = ?2 WHERE id = ?1 AND real IS NULL',
  usa: 'INSERT INTO uso (k, n) SELECT ?1, 1 WHERE ?2 > 0 ON CONFLICT (k) DO UPDATE SET n = n + 1 WHERE n < ?2'
};
// corre(sql, parametros) => cuántos renglones cambió
export const libroSql = corre => ({ aparta: async (f, tope) => (await corre(SQL.aparta, [f.id, f.mes, f.max, tope])) === 1, cierra: async (id, real) => (await corre(SQL.cierra, [id, real])) === 1, usa: async (k, limite) => (await corre(SQL.usa, [k, limite])) === 1 });

// Tarifa: lo que cuesta cada petición, en dólares. Vale para datos, noticias, IA y almacenes externos.
//   consulta: por petición · ent y sal: por millón de unidades · revisada: 'AAAA-MM-DD'
//   excedente: 'bloquea' si al acabarse lo gratuito el proveedor deja de responder; 'cobra' si empieza a cobrar. Precio cero sin 'bloquea' no es gratis: podría facturarse.
// Una tarifa con algo que no se entiende es un costo desconocido, y lo desconocido no se envía.
const CAMPOS = ['consulta', 'ent', 'sal', 'revisada', 'excedente'], valido = n => typeof n === 'number' && Number.isFinite(n) && n >= 0, entero = n => Number.isInteger(n) && n >= 0;
export const costo = (t, u) => ((u.ent || 0) * (t.ent || 0) + (u.sal || 0) * (t.sal || 0)) / 1e6 + (u.consultas || 0) * (t.consulta || 0);
const porUso = t => t.ent != null || t.sal != null;
export const tarifaValida = t => !!t && typeof t === 'object' && Object.keys(t).every(k => CAMPOS.includes(k)) && (t.consulta != null || porUso(t)) && (t.consulta == null || valido(t.consulta)) && (!porUso(t) || (valido(t.ent) && valido(t.sal))) && (t.excedente == null || ['bloquea', 'cobra'].includes(t.excedente));
export const limitesValidos = l => l == null || (typeof l === 'object' && Object.keys(l).every(k => ['porDia', 'porMes'].includes(k) && (l[k] === undefined || entero(l[k]))));
export function control({ libro: L, tope = 0, reloj = Date.now }) {
  const lim = valido(tope) ? tope : 0; let n = 0;
  return { tope: lim,
    // Cupo del proveedor: se cuenta al enviar, aunque después falle. Un límite mal escrito no abre la puerta
    async cupo(a) { if (!limitesValidos(a.limites)) return false; const t = reloj(), l = a.limites || {}; for (const [k, v] of [[`${a.id}|d|${diaDe(t)}`, l.porDia], [`${a.id}|m|${mesDe(t)}`, l.porMes]]) if (v != null && !(await L.usa(k, v))) return false; return true; },
    // maximo: { consultas, ent, sal }, lo más que podría usar esta petición
    // piso: lo menos que puede gastar. Un máximo menor no es un máximo
    async aparta(a, maximo, piso = { ent: 1, sal: 1 }) {
      const t = reloj(), f = a.tarifa, edad = f?.revisada ? (Date.parse(diaDe(t)) - Date.parse(f.revisada)) / 864e5 : NaN; if (!tarifaValida(f) || !(edad >= 0)) return { ok: false, por: 'sinTarifa' }; if (edad > TARIFA_DIAS) return { ok: false, por: 'tarifaVieja' }; const paga = f.consulta > 0 || f.ent > 0 || f.sal > 0; if (paga && lim === 0) return { ok: false, por: 'tope' }; // con tope cero, nada que tenga precio: no importa qué máximo diga
      const u = { consultas: 1, ...maximo }; if (!maximo || !entero(u.consultas) || u.consultas < 1 || (porUso(f) && !(valido(u.ent) && valido(u.sal)))) return { ok: false, por: 'sinMaximo' }; if ((f.ent > 0 && !(u.ent >= Math.max(1, piso.ent))) || (f.sal > 0 && !(u.sal >= Math.max(1, piso.sal)))) return { ok: false, por: 'sinMaximo' };
      const max = costo(f, u); if (!valido(max)) return { ok: false, por: 'sinMaximo' }; if (max === 0 && f.excedente !== 'bloquea') return { ok: false, por: 'facturable' };
      const id = `${a.id}-${t}-${++n}-${Math.random().toString(36).slice(2, 8)}`; return (await L.aparta({ id, mes: mesDe(t), max }, lim)) ? { ok: true, id, max, tarifa: { ...f }, consultas: u.consultas } : { ok: false, por: 'tope' };
    },
    // consumo: lo que el proveedor dice que usó. minimo: lo menos creíble. Ausente, imposible o menor que lo creíble: se cobra todo lo apartado. Las consultas siempre se cobran completas.
    async cierra(r, consumo, minimo = { ent: 0, sal: 0 }) { const n = consumo && valido(consumo.ent ?? 0) && valido(consumo.sal ?? 0), dice = n ? costo(r.tarifa, { ent: consumo.ent, sal: consumo.sal, consultas: r.consultas }) : r.max, creible = !porUso(r.tarifa) || (n && consumo.ent >= minimo.ent && consumo.sal >= minimo.sal), real = creible ? dice : Math.max(dice, r.max); await L.cierra(r.id, real); return { real, excedido: real > r.max + E }; },
    async suelta(r) { await L.cierra(r.id, 0); } // solo si no se llegó a enviar
  };
}
