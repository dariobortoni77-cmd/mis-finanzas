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
| `BASE=… node iphone/flujos.mjs` | Lo que dejaría cada flujo del iPhone (Apple Pay, widget, dictado, foto) por la entrada real de Norte, y el recordatorio 2, 4, 7 y cada 7 hora por hora |
| `BASE=… node iphone/tres-iguales.mjs` | Una compra avisada dos veces y otra idéntica una hora después: deben quedar dos |
| `BASE=… node vida/vida.mjs 12 1 normal v` | Vida de una persona inventada, 1 a 12 meses, contra un libro aparte. Perfiles: cuidadosa, normal, distraida. `minSemana` es tiempo **supuesto**; los `ms` son **medidos** en la máquina que lo corre |
| `BASE=… node vida/mide.mjs 100,300,600` | Cuánto tarda lo cotidiano según crece el historial |
| `BASE=… node privacidad/guardar-oculto.mjs nada\|monto\|texto` | Guardar cada formulario con cantidades ocultas debe dejar lo mismo que a la vista |
| `BASE=… node privacidad/sesion-azar.mjs 1 60 [restaura]` | Dos dispositivos con dos pestañas cifradas y nube ficticia, golpes al azar. No es del todo repetible: depende de tiempos |
| `BASE=… node privacidad/sesion-fijas.mjs` | Casos fijos de la sesión. En e5c8637 fallan 4 comprobaciones: reaparece lo rechazado (2), restaurar sin aviso en el otro teléfono y guardar mientras se desbloquea |
| `BASE=… node privacidad/plan-ataques.mjs` | Compromisos pagados dos veces, en dos teléfonos y por Apple Pay; negocio aparte |
| `ANTES=… BASE=… node vida/motores.mjs 3 5 normal` | Los mismos datos por dos versiones del motor: saldos, tarjetas, fijos, rangos e historial deben coincidir |
| `ATACA=1 BASE=… node vida/vida.mjs 2 3 normal v` | Congela el diario compartido y compara lo recordado con un cálculo nuevo |
| `ESTADO=… ANTES=… BASE=… node privacidad/pantallas-iguales.mjs normal` (u `oculto`) | Mismo guion en dos versiones de las pantallas. El estado sale de `vida/guarda-estado.mjs` |
| `BASE=… node privacidad/ids-y-confirmar.mjs` | Identificadores repetidos y acciones que mueven dinero sin confirmar. Desde bbeb144 |
| `BASE=… node privacidad/importa-grande.mjs 1500` | Importación grande en dos dispositivos. Desde bbeb144 |

En 5f2460a, `sesion-fijas.mjs` falla solo en tres casos de la copia previa a una restauración (6, 7 y 8). En abea470 esos tres pasan; fallan solo el 12 y el 13: una corrección o una cuenta sin subir en otro teléfono se pierden sin copia ni aviso. En 44c5ec6 pasan todos salvo uno leve del 14: un gasto borrado sin subir reaparece tras restaurar en otro teléfono, sin aviso.

Hasta 593c59d el recordatorio revisa el historial completo por cada renglón; un año simulado avisando a diario no termina en diez minutos. Usa `AVISO_CADA=90` o una versión corregida.

## Límites

- Chromium no es Safari ni iOS. El atajo es un modelo: las reglas vienen de la documentación de Apple o son supuestos.
- Las probabilidades de corte (12 %) son exageradas a propósito. Los porcentajes de pérdida no predicen lo que pasará en un teléfono.
- `ocultar.mjs` marca como fuga cualquier cosa que cambie con el monto: también porcentajes y barras. Decidir si una proporción puede verse es del usuario.
- No mide la miniatura que iOS guarda al cambiar de app, ni capturas de pantalla.
- Los segundos de `recorridos.mjs` son supuestos; nadie los cronometró.
