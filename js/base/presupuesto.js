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

// Tarifa: { ent, sal } en dólares por millón de unidades y revisada: 'AAAA-MM-DD'
export const costo = (t, u) => (u.ent * t.ent + u.sal * t.sal) / 1e6;
const valido = n => Number.isFinite(n) && n >= 0;
export function control({ libro: L, tope = 0, reloj = Date.now }) {
  const lim = valido(tope) ? tope : 0; let n = 0;
  return { tope: lim,
    // Cupo del proveedor: se cuenta al enviar, aunque después falle
    async cupo(a) { const t = reloj(), l = a.limites || {}; for (const [k, v] of [[`${a.id}|d|${diaDe(t)}`, l.porDia], [`${a.id}|m|${mesDe(t)}`, l.porMes]]) if (v != null && !(await L.usa(k, v))) return false; return true; },
    async aparta(a, maximo) { const t = reloj(), f = a.tarifa, edad = f?.revisada ? (Date.parse(diaDe(t)) - Date.parse(f.revisada)) / 864e5 : NaN; if (!f || !valido(f.ent) || !valido(f.sal) || !(edad >= 0)) return { ok: false, por: 'sinTarifa' }; if (edad > TARIFA_DIAS) return { ok: false, por: 'tarifaVieja' }; if (!maximo || !valido(maximo.ent) || !valido(maximo.sal)) return { ok: false, por: 'sinMaximo' };
      const max = costo(f, maximo), id = `${a.id}-${t}-${++n}-${Math.random().toString(36).slice(2, 8)}`; return (await L.aparta({ id, mes: mesDe(t), max }, lim)) ? { ok: true, id, max, tarifa: { ...f } } : { ok: false, por: 'tope' }; },
    // consumo ausente o imposible: se cobra todo lo apartado
    async cierra(r, consumo) { const ok = consumo && valido(consumo.ent) && valido(consumo.sal), real = ok ? costo(r.tarifa, consumo) : r.max; await L.cierra(r.id, real); return { real, excedido: real > r.max + E }; } };
}
