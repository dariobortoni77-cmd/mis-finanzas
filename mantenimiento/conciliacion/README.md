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

## Segunda entrega (`ficha-decision` 603d648)

`situacion-2.mjs` contesta también las preguntas de `repetidos()` y recuerda qué estaba anotado al hacer cada ajuste. `casos-dos-equipos.mjs` se selló leyendo solo la documentación; el simulador se corrigió después de ver los primeros resultados: no recordaba lo ya anotado y perdía la confirmación cuando el saldo cuadraba.

`node corre-dos-equipos.mjs situacion-2.mjs 1500 1` · 31 casos y montos repetidos a propósito. Un movimiento del mismo día en que se confirmó el saldo es ambiguo: sin hora no se sabe si el movimiento fue antes o después de confirmar.

`node ajustes.mjs` · ajustes de dos equipos, gasto repetido y ajuste que llega a cero. `dos-equipos.mjs` y `minimos.mjs` ya usan `situacion-2.mjs`; no sirven con entregas anteriores a 603d648.
