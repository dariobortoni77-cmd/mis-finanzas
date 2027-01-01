# Recolector de cierres (simulado)

Recoge cada día los cierres de un catálogo público fijo y los guarda como lotes «norte-precios» v1. **Hoy solo funciona con proveedores inventados: no hay ninguna conexión, clave ni tarea programada.**

- `recolector.js`: qué días pide, cómo reintenta, cuándo se detiene y qué escribe. Las reglas del lote no se repiten aquí: usa `js/base/lote.js` de la base.
- `calendario.js`: días hábiles de Nueva York y del FIX. Son expectativas; manda lo que llega.
- `almacen.js`: memoria y archivos. Solo escribe si nadie más escribió antes.
- `simulado.js`: mercado y proveedor inventados.
- `pruebas/`: necesitan una copia de la base. `BASE=<carpeta> node --test recolector/pruebas/*.test.mjs`. `integracion.test.mjs` usa además `MERCADO=<js/mercado recuperado>`. `escala.mjs` y `escala-lectura.mjs <instrumentos> <años>` miden tamaño y tiempo.

## Reglas
1. La hora de llegada la anota la puerta de datos al recibir. Nadie la cambia después.
2. Un cierre idéntico no se repite. Uno distinto es una versión nueva; la anterior queda.
3. Lo ajustado, provisional, repetido con otro valor o ilegible no se guarda como precio: queda como «dudoso» y se vuelve a pedir.
4. Un hueco se insiste 7 días y un día sin respuesta, 30. Un día en que nadie trajo nada se da por cerrado solo cuando un día posterior sí llegó.
5. Se detiene si su reloj no cuadra, si la tarifa no está revisada, si otra corrida escribió o si un archivo está dañado.

6. Si el proveedor reescribe días ya guardados con forma de división (2 a 1, 3 a 2…) y lo guardado sigue al día previo, no es una corrección: se conserva lo recibido y se avisa.

## Límites
- Un error del proveedor se queda hasta la revisión semanal (14 días hacia atrás).
- La huella detecta cambios sobre lo ya visto; no prueba que el recolector dijera la verdad.
- Faltan por ver con un proveedor real: su formato, sus horarios y sus límites.
