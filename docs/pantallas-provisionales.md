# Pantallas provisionales de Norte

`tests/pantallas/norte/` recorre de principio a fin los motores nuevos. No es parte de la app publicada, no la modifica y no es el diseño definitivo.

## Qué es funcional
- **Configurar**: siete pasos (`js/situacion/borrador.js` guarda cada renglón al instante; `inicio.js` aplica). Nada cuenta como saldo hasta confirmar. Lo que falta se completa después sin mover el punto de partida.
- **Actualizar**: `js/situacion/centro.js`. Confirmar nunca corrige: una diferencia queda pendiente, se explica o lleva un ajuste provisional que luego se sustituye.
- **Registrar**: todo pasa por `entrada.js` y `bandeja.js`, sea formulario, frase, captura o archivo.
- **Inicio**: `js/panel/tablero.js` (tarjetas por equipo) y `prioridades.js` (zona aparte; no altera tus tarjetas).
- **Situación**: `js/panel/perfil.js`. Cada cambio vale desde una fecha; solo señala qué revisar.
- **Ocultar y demostración**: `js/panel/vista.js` y `modo.js`.

## Qué es preparatorio
- Apple Pay, atajo, widget, avisos del banco y comprobantes se **simulan** con botones: no hay nada conectado ni se leen imágenes.
- Dictado: se usa el del teclado. No hay micrófono propio.
- El recordatorio de las 18:00 solo se ve al abrir. No hay notificaciones del teléfono.
- No hay sincronización en estas pantallas: la unión de dos dispositivos se prueba con el motor de `sync.js`.

## Modos y almacenamiento
| Modo | Cómo se activa | Dónde guarda |
| --- | --- | --- |
| Normal | Ajustes | `norte-prueba/` en localStorage |
| Ocultar | Ajustes, botón de arriba o tecla O | lo mismo; `norte-prueba/oculto` |
| Demostración | Ajustes | `norte-demo/` en sessionStorage; se borra al salir |

Ninguno lee ni escribe `mf-*`, IndexedDB ni la red. La demostración no permite respaldar, restaurar, sincronizar ni importar.

**Ocultar** falla hacia lo seguro: todo valor que pasa por `html` se tapa salvo que el código lo declare público con `pub()`. Una pantalla nueva que olvide hacerlo muestra puntos, no cifras. Para editar saldos hay que mostrarlos. Límite: no protege de alguien con acceso a las herramientas del navegador o al dispositivo desbloqueado.

## Pruebas
`node tests/norte-navegador.mjs [carpeta]` corre 16 recorridos en tamaño teléfono y computadora. Usa Chromium; falta probarlo en un iPhone real.
