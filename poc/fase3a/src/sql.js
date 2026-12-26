// CROSS JOIN fija el orden: símbolo primero, luego su fila por clave. Sin eso SQLite puede recorrer toda la tabla.
// Todo el cálculo pesado vive en SQL: el Worker solo mueve texto sin interpretarlo.

export const UNIVERSO = `INSERT OR IGNORE INTO simbolos (s)
  SELECT r.value ->> 'T' FROM json_each(?1, '$.results') r
  WHERE r.value ->> 'c' >= 5 AND r.value ->> 'c' * (r.value ->> 'v') >= 1e6
  ORDER BY r.value ->> 'c' * (r.value ->> 'v') DESC LIMIT ?2`;

// k = número consecutivo de sesión. Con él, "hace 126 sesiones" es una resta y no hace falta ordenar.
// r = rendimiento contra la sesión anterior; se calcula una sola vez, al guardar.
// INSERT OR REPLACE hace que repetir una corrida no duplique.
export const CARGA = `INSERT OR REPLACE INTO cierres (id, k, o, c, v, r)
  SELECT s.id, ?2, r.value ->> 'o', r.value ->> 'c', r.value ->> 'v', r.value ->> 'c' / a.c - 1
  FROM json_each(?1, '$.results') r JOIN simbolos s ON s.s = r.value ->> 'T'
  LEFT JOIN cierres a ON a.id = s.id AND a.k = ?2 - 1
  WHERE r.value ->> 'c' > 0 AND r.value ->> 'o' > 0`;

// Saltos mayores a 40%: se apartan para confirmar, no se usan.
export const SALTOS = `INSERT OR REPLACE INTO sospechosos (id, k, c, r)
  SELECT s.id, h.k, h.c, h.r FROM simbolos s CROSS JOIN cierres h ON h.id = s.id AND h.k = ?1 WHERE h.r > 0.4 OR h.r < -0.4`;
export const APARTA = `DELETE FROM cierres WHERE id IN (SELECT id FROM sospechosos WHERE k = ?1) AND k = ?1`;

export const METRICAS = `INSERT OR REPLACE INTO metricas
  WITH m AS (
    SELECT s.id, max(CASE WHEN h.k = ?1 THEN c END) c,
      avg(CASE WHEN h.k > ?1 - 50 THEN c END) sma50, avg(CASE WHEN h.k > ?1 - 200 THEN c END) sma200,
      max(CASE WHEN h.k = ?1 THEN c END) / max(CASE WHEN h.k = ?1 - 126 THEN c END) - 1 r6m,
      max(CASE WHEN h.k = ?1 - 21 THEN c END) / max(CASE WHEN h.k = ?1 - 251 THEN c END) - 1 mom,
      sqrt(252 * (avg(r * r) - avg(r) * avg(r))) vol, max(c) max52,
      max(CASE WHEN h.k = ?1 THEN v END) / avg(CASE WHEN h.k BETWEEN ?1 - 20 AND ?1 - 1 THEN v END) vrel, count(*) dias
    FROM simbolos s CROSS JOIN cierres h ON h.id = s.id AND h.k > ?1 - 252 AND h.k <= ?1 GROUP BY s.id)
  SELECT id, ?1, c, sma50, sma200, r6m, mom, vol, max52, vrel,
    50 * percent_rank() OVER (ORDER BY mom) + 50 * percent_rank() OVER (ORDER BY vol DESC)
  FROM m WHERE dias >= 245 AND c IS NOT NULL AND mom IS NOT NULL AND vol > 0`;

// Umbrales absolutos: si nadie los cumple, el resultado correcto es cero candidatas.
export const SENALES = `INSERT OR IGNORE INTO senales (k, id, regla, pts, c)
  SELECT k, id, 'tendencia-v1', pts, c FROM metricas
  WHERE k = ?1 AND pts >= 80 AND c > sma200 AND sma50 > sma200 AND mom > 0.10 AND vol < 0.35
  ORDER BY pts DESC LIMIT 20`;

export const PAQUETE = `SELECT json_group_array(json_array(s.s, c.c)) j
  FROM simbolos s CROSS JOIN cierres c ON c.id = s.id AND c.k = ?1`;

export const HECHOS = `INSERT OR REPLACE INTO fundamentales (cik, k, fin, valor)
  SELECT r.value ->> 'cik', ?2, r.value ->> 'end', r.value ->> 'val' FROM json_each(?1, '$.data') r`;
