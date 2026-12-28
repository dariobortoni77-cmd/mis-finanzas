# Reducir el crecimiento de GitHub y del Radar

28 de diciembre de 2026. Rama `almacenamiento-norte`, desde `auditoria-norte`. **Todo está apagado.** Datos inventados; medido en simulación, no en GitHub real ni en iPhone.

## GitHub

El problema no es el tamaño de tus datos, sino que cada subida deja otra copia completa en el historial del repositorio.

| Datos | Hoy, por año | Solo comprimir | Guardado compacto |
|---|---|---|---|
| 1 año | 1,016 MB | unos 170 MB (estimado) | 7 MB |
| 3 años | 2,587 MB | unos 550 MB (estimado) | 7 MB |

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
Todavía no hay botón para activarlo ni para volver al formato anterior. Ambos deben existir y probarse antes del paso 1.

El historial ya acumulado no se reduce con esto. La opción segura es conectar un repositorio privado nuevo y conservar el anterior como archivo. Reescribir el historial no se recomienda: es irreversible.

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

Pendiente de Desarrollo al conectarlo: usar `almacen('radar', indexedDB, true)`, incluirlo en los respaldos y decidir si se sincroniza. iOS puede borrar datos locales de una app que no se usa; sin respaldo, el registro del Radar se perdería.

## Pruebas

- `node tests/compacto.test.mjs ../version-anterior`: 200 rondas, 12,000 operaciones con tres dispositivos a la vez, cortes y restauraciones. Nada perdido ni repetido.
- `node tests/radar-archivo.test.mjs`
- Las pruebas encontraron dos errores propios ya corregidos: tras renovar la base se volvía a subir todo completo, y faltaba el módulo en la lista para abrir sin conexión.
