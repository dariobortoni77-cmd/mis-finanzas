# Conciliación: contabilidad independiente y casos

`referencia.mjs` no usa código de Norte. `casos.mjs` se selló antes de ver `js/situacion/`; ya se usó en el examen de `situacion-inicial` ec0d648 y queda como regresión. Lo demás se escribió después de leer ese código: no es un examen a ciegas.

`BASE=<carpeta con js/>` y luego:

- `node corre.mjs situacion.mjs 300` · casos sellados y 300 al azar. Con `LIGA=1` la persona liga a mano lo que Norte no preguntó
- `node dos-equipos.mjs 1 401` · las mismas historias repartidas entre dos equipos sin conexión
- `node minimos.mjs` · la reproducción más corta de cada falla
- `node compras.mjs 1 601` · compras financiadas con cortes por hora y dos equipos. «Rechazo raro» solo indica que no alcanzaban los dólares; lo que importa es `bien`
- `node corre.mjs norte-26.mjs 300` · la 2.6 como punto de partida

Corrección: la primera medición de la 2.6 (23 de 35) no activaba la sincronización en el adaptador. Son 21 de 35.

Debilidad conocida: el caso sellado «dos dispositivos registran lo mismo sin conexión» separa los equipos demasiado tarde. Por eso pasa aunque la falla existe; `minimos.mjs` la muestra.
