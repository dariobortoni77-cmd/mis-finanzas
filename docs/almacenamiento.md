# Reducir el crecimiento de GitHub y del Radar

28 de diciembre de 2026. Rama `almacenamiento-norte`, actualizada con `n3-inversiones` y la 2.2.1. **Todo está apagado.** Datos inventados; medido en simulación, no en GitHub real ni en iPhone.

## GitHub

El problema no es el tamaño de tus datos, sino que cada subida deja otra copia completa en el historial del repositorio.

| Datos | Hoy, por año | Solo comprimir | Guardado compacto |
|---|---|---|---|
| 1 año | 1,016 MB | unos 170 MB (estimado) | 9 MB |
| 3 años | 2,587 MB | unos 550 MB (estimado) | unos 12 MB (estimado) |

Medido con 8 cambios al día durante 15 días y proyectado a un año, con movimientos inventados sencillos. En uso real será mayor, por precios, notas y renovaciones del archivo base.

Cómo funciona (`js/compacto.js`): un archivo base completo, comprimido y cifrado, y otro pequeño con lo que cambió desde entonces, también cifrado. Cuando los cambios acumulados pesan 1.5 veces la base, se renueva la base.
- Antes de subir solo los cambios, comprueba que base más cambios da exactamente tus datos. Si no, sube todo.
- El historial de movimientos queda completo. Restaurar o borrar todo renueva la base.
- Privacidad: mismo cifrado y misma contraseña. GitHub ve dos tamaños en vez de uno, así que puede distinguir una subida pequeña de una completa. No ve nombres, montos ni categorías.
- Los respaldos no cambian de formato.

### Compatibilidad y activación

Las versiones 2.1, 2.2 y 2.2.1 no pueden leer este formato. Se comprobó que se detienen sin escribir encima, pero dicen que la contraseña no coincide. Orden propuesto, cada paso con autorización:
1. Publicar una versión que lo sepa leer, apagado.
2. Confirmar que el iPhone y la Mac tienen esa versión, y crear un respaldo.
3. Activarlo en un dispositivo. El otro lo sigue solo.
La función `activa` no continúa si falta un respaldo de los últimos 7 días o si algún dispositivo no ha confirmado que lee el formato. Después de activar vuelve a descargar todo y lo compara; si algo no cuadra, regresa sola. `vuelve` deja otra vez un solo archivo que leen la 2.1, 2.2 y 2.2.1. Los botones ya existen en Plan → Sincronización, con doble confirmación. Están apagados con `CONTROLES = false` en `js/compacto.js`: no se ven y ningún dispositivo se anuncia. Si otro dispositivo ya lo activó, el botón de regresar aparece aunque estén apagados.

Probado: 120 rondas al azar con tres dispositivos, 224 activaciones, 255 regresos y cortes a la mitad. Ningún movimiento perdido. También respaldos viejos restaurados con el formato nuevo y al revés.
Límite: `vuelve` no impide que otro dispositivo registre después. Si ese dispositivo tiene Norte abierto, su siguiente sincronización sigue el formato que encuentre.

El historial ya acumulado no se reduce con esto. La opción segura es conectar un repositorio privado nuevo y conservar el anterior como archivo. Reescribir el historial no se recomienda: es irreversible.

## Cuánto aguanta con los años

GitHub, medido durante 15 días simulados y proyectado:

| Datos | Archivo hoy | Por año hoy | Archivo compacto | Por año compacto |
|---|---|---|---|---|
| 1 año | 353 KB | 1,016 MB | 64 KB | 9 MB |
| 5 años | 1,429 KB | 4,158 MB | 314 KB | 15 MB |
| 10 años | 2,774 KB | 8,085 MB | 626 KB | 20 MB |
| 20 años | 5,464 KB | 15,938 MB | 1,250 KB | unos 30 MB (estimado) |

### Por qué las proyecciones no coincidían

1. **"1,016", "2,587" y "4,158 MB" son la misma cuenta** con 1, 3 y 5 años de datos: tamaño del archivo por 8 subidas al día. No es un acumulado: es lo que crecería en un año con un archivo de ese tamaño.
2. **Los "7 MB al año" eran bajos.** Se midieron 15 días y el archivo base se renueva cada 6 a 30 días, según su tamaño: con mucho historial la renovación quedaba fuera. La tabla usa ya un ciclo completo, de renovación a renovación, con 1, 5 y 10 años. Con 20 años la medición no alcanzó a terminar el ciclo.
3. **Depende de cuántas veces se sube.** Varios registros en menos de 2.5 segundos salen en una subida. Con 3 subidas al día en vez de 8, todo se divide entre 2.7.
4. **Es una simulación** con movimientos cortos. Notas, precios y estados de cuenta pesan más. El tamaño real solo se conoce mirando tu repositorio, y no se ha hecho.

En el dispositivo, medido en Chromium con el procesador cuatro veces más lento, 1,500 movimientos por año. **No es un iPhone real**, y el límite de Safari puede ser distinto:

| Datos | Ocupa hoy | Comprimido | Copias automáticas que caben hoy (máximo probado: 3) | Guardar | Abrir | Unir |
|---|---|---|---|---|---|---|
| 1 año | 0.4 MB | 0.06 MB | 3 | 35 ms | 61 ms | 31 ms |
| 5 años | 2.0 MB | 0.29 MB | 1 | 190 ms | 305 ms | 153 ms |
| 10 años | 3.9 MB | 0.57 MB | 0 | 381 ms | 636 ms | 320 ms |
| 20 años | 7.8 MB | 1.15 MB | no cabe ni el principal | 733 ms | 1,279 ms | 687 ms |

**El espacio del teléfono se acaba antes que GitHub.** La app ya quita copias viejas para hacer lugar, así que no se pierde el archivo principal, pero sí la protección de esas copias. Solución preparada y apagada: `opciones.comprime` en `js/vault.js`. Con 20 años suma unos 0.4 s a cada guardado en esta medición. Una versión anterior no abre lo comprimido en ese mismo dispositivo, así que primero hay que publicar la lectura y activarla en una versión posterior.

## Radar

| Empresas | Antes, por año | Ahora, por año |
|---|---|---|
| 48 | 0.4 MB | 0.07 MB |
| 200 | 1.9 MB | 0.29 MB |
| 500 | 5.0 MB | 0.68 MB |

Con 48 empresas son 280 ruedas medidas; con 200 y 500, 60 ruedas proyectadas.

Cómo funciona (`js/lab/archivo.js`): un paquete por mes en la base local del navegador, no en el almacenamiento pequeño de la app. Lo repetido se escribe una vez; se comprime y se cifra. **No borra ni resume nada.**
- Al abrir recalcula las huellas: cualquier cambio, mes faltante o llave distinta se detecta.
- Solo reescribe el mes que cambió. Si falta espacio o la app se cierra a la mitad, lo anterior sigue completo.
- Una copia con menos anotaciones no puede reemplazar a la completa.
- En Chromium: guardar 46 ms como máximo y abrir 110 ms, con 162 anotaciones.

- Si el reloj regresa, salta o cambia de zona, no se repite ninguna revisión. Antes, un reloj atrasado repetía la revisión semanal y luego impedía guardar el registro; ya está corregido.

Pendiente de Desarrollo al conectarlo: usar `almacen('radar', indexedDB, true)`, incluirlo en los respaldos y decidir si se sincroniza. iOS puede borrar datos locales de una app que no se usa; sin respaldo, el registro del Radar se perdería.

## Pruebas

- `node tests/compacto.test.mjs ../version-anterior`: 200 rondas, 12,000 operaciones con tres dispositivos a la vez, cortes y restauraciones. Nada perdido ni repetido.
- `node tests/radar-archivo.test.mjs`
- Las pruebas encontraron dos errores propios ya corregidos: tras renovar la base se volvía a subir todo completo, y faltaba el módulo en la lista para abrir sin conexión.
- `node tests/compacto-activar.test.mjs ../version-anterior ...`
- `node tests/compacto-navegador.mjs`: los botones en la app real, con dos dispositivos y un corte a la mitad.
- `node tests/respaldos-navegador.mjs ../v1.5 ../v1.6 ...`: respaldos de la 1.5 a la 2.2 restaurados desde la pantalla, activados y regresados. Encontró un error ya corregido: si el registro de cambios venía en otro orden, la comprobación lo tomaba como algo faltante y no dejaba activar. Nunca perdió datos.
- `node tests/local-comprimido.test.mjs ../version-anterior ...`
