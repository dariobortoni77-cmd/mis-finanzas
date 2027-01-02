# iPhone, recordatorios, privacidad y recorridos

Solo datos inventados. Nada de esto programa avisos, usa red ni toca un teléfono. `BASE` es una carpeta con la versión de Norte que se quiere examinar (con `js/`, y con `index.html` y `tests/` para las de pantalla).

| Comando | Qué mide |
|---|---|
| `BASE=… node --test iphone/atajo.test.mjs` | Atajo simulado con cortes en cada paso, entregas repetidas y respaldos viejos, contra el `captura.js` real |
| `node --test iphone/recuerda.test.mjs` | Regla de referencia de los recordatorios con reloj simulado |
| `BASE=… node --test iphone/entrada-norte.test.mjs` | `bandeja.js` y `recordatorio.js`. En a083b36 fallaban 4; en b4c2305 pasan todas |
| `BASE=… node conciliacion/mismo-dia.mjs` | Movimiento sin hora el día de una confirmación, 7 tipos, 3 vías |
| `BASE=… node conciliacion/conjunto.mjs 400` | Compras aceptadas que juntas pasarían un límite |
| `BASE=… node privacidad/ocultar.mjs 60` | Fugas con «ocultar cantidades» encendido. Controles: `CONTROL=sin` y `CONTROL=perfecto` |
| `BASE=… MODO=./x.mjs node privacidad/demo.mjs` | Separación del modo demostración. Controles: `control-demo-bien.mjs` (aprueba) y `control-demo-mal.mjs` (reprueba) |
| `BASE=… node privacidad/norte-ataques.mjs` | Pantallas provisionales: guardar en dos pestañas, sin espacio, datos dañados, ocultar y demostración. En b4c2305 había 9 fallas; en adf4aa9 pasan todas |
| `BASE=… node recorridos/recorridos.mjs` | Once situaciones completas: resultado, datos, decisiones y tiempo **supuesto** |

`conciliacion/corre-dos-equipos.mjs` acepta `DESDE=` para repartir las historias al azar. El adaptador `situacion-2.mjs` ya contesta la pregunta `saldo:`; sin eso el caso 1177 salía callado por culpa del adaptador.

## Límites

- Chromium no es Safari ni iOS. El atajo es un modelo: las reglas vienen de la documentación de Apple o son supuestos.
- Las probabilidades de corte (12 %) son exageradas a propósito. Los porcentajes de pérdida no predicen lo que pasará en un teléfono.
- `ocultar.mjs` marca como fuga cualquier cosa que cambie con el monto: también porcentajes y barras. Decidir si una proporción puede verse es del usuario.
- No mide la miniatura que iOS guarda al cambiar de app, ni capturas de pantalla.
- Los segundos de `recorridos.mjs` son supuestos; nadie los cronometró.
