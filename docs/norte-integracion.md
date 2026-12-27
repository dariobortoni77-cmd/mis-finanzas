# Integración de avisos, reportes, recordatorios y diagnóstico

Rama `norte-integracion`: Mi dinero, N3, Radar e infraestructura, unidas. Todo local y con datos inventados. No está publicada.
**[M]** medido, **[L]** leído, **[E]** estimado.

## Piezas

| Dónde | Qué hace |
|---|---|
| `js/norte/norte.js` | Coordina: conecta, renueva, programa recordatorios, trae datos, reintenta |
| `js/norte/estado.js` | Lo que viaja cifrado con tus datos: centro, preferencias, conexión y teléfonos. Unión sin importar el orden |
| `js/norte/prioridad.js` | Qué se muestra primero, qué se junta y cuándo proponer callar un tema |
| `js/norte/diagnostico.js` | Cuatro renglones: sincronización, fuentes, reportes y avisos |
| `js/norte/almacen.js` | Copia local de datos públicos y envíos pendientes. Sin finanzas |
| `js/norte/norte-ui.js` | Pantallas mínimas con los estilos actuales. Se reemplazan con el diseño definitivo |
| `servicio/` | Servicio y módulos del dispositivo. Se importan desde ahí; no hay copias |

En la app publicable cambian `js/app.js`, `js/sync.js` y `sw.js`, con líneas de enlace.

## Duplicidades evitadas

| Tema | Quién lo hace | Qué se hizo |
|---|---|---|
| Decisiones de dinero | Mi dinero (`myMoney`) | El centro usa su lista «hoy». Lo que está en vigilar o descartado no avisa |
| Datos de mercado | N3 (`consultas.js`) | Se usa su motor tal cual, leyendo del repositorio intermediario |
| Cambios fuera de lo normal | Radar (`vigilancia.js`) | Entra resumido en un renglón del centro y nunca notifica. Hoy no recibe datos: su mundo es simulado |
| Sincronización | `sync.js` | El diagnóstico lee su estado. No hay una segunda |
| «Qué hacer hoy» en Inicio | App actual (`recommendations`) | No se tocó. Desarrollo decide si lo cambia por Mi dinero |
| Escribir precios en tus inversiones | Desarrollo | No se hizo. Los precios de N3 solo se usan en el reporte y el diagnóstico |

## Prioridades

| Nivel | Ejemplo | Dónde aparece |
|---|---|---|
| Hoy | Un pago vence hoy | Notificación, Inicio y arriba en el centro |
| Esta semana | Una tasa termina en 5 días | Centro y contador. Notifica solo si lo elegiste |
| Para saber | Mejora posible, reporte listo, Radar | Centro, sin contador |

- Los pagos de un día llegan en un solo aviso, el día anterior y el mismo día.
- Dos alertas al día y seis por semana como máximo. Las condiciones personales comparten ese límite.
- Con tres avisos en el día, un reporte ya no notifica: queda en Norte.
- Se ven hasta tres asuntos; lo que vence hoy siempre se ve completo. El resto queda a un toque.
- Tres o más mejoras se juntan en un renglón.
- Si descartas tres avisos de un tema, Norte propone callarlo. Nunca lo hace solo ni con los pagos.
- **[M]** 90 días con ocho pagos al mes sin registrar: 50 avisos, máximo 2 en un día, 43 días sin ninguno.

## Recordatorios que ya no aplican

| Caso | Qué pasa |
|---|---|
| Pagado, modificado o cancelado | Se reemplaza lo programado al guardar |
| Pagado minutos antes | El servicio vuelve a leer lo programado justo antes de enviar |
| Aviso en reintento | Se revisa si sigue vigente; si no, se cancela |
| Pagado sin conexión | El iPhone lo anota y corrige el texto si el aviso viejo llega. Al volver la conexión se cancela |
| Pagado en la Mac | La Mac actualiza lo programado para el iPhone |
| iPhone sin sincronizar | No reemplaza lo programado, salvo que tú cambies algo ahí |
| Borrar todo | Se eliminan también. Sin conexión queda pendiente hasta lograrlo |
| Restaurar una copia | Se reprograma con los pagos de esa copia |

El servicio confirma en su índice, firmado, qué versión aceptó. El diagnóstico lo muestra.

Ventana que queda: si pagas sin conexión en la **Mac**, el iPhone no puede saberlo hasta que la Mac se conecte.

## Información atrasada

| Dato | Al día | Atrasado, se muestra con fecha | Ya no se usa como actual |
|---|---|---|---|
| Precios | Hasta 1 jornada | 2 a 5 jornadas | Más de 5 |
| Dólar | 5 días | 6 a 15 | Más de 15 |
| CETES | 14 días | 15 a 35 | Más de 35 |
| Inflación | 50 días | 51 a 80 | Más de 80 |
| Servicio | 26 horas | 26 a 48 horas | Más de 48 horas |

## Recuperación automática

- Reintentos con Norte abierto a 1, 5, 15 y 60 minutos, y de inmediato al volver la conexión. Cada parte falla por separado.
- Suscripción retirada por iOS: se renueva al abrir. Archivo dañado o alterado: se rechaza y se sigue con el último válido.
- Reporte que no llegó: se arma en el dispositivo con lo personal y sin mercado.
- Solo te pide actuar si venció un permiso, cambió una contraseña o apagaste las notificaciones en iOS.

## Error encontrado en la app actual

Un movimiento registrado **mientras la app sincroniza** se pierde. Está en `main` y en `mi-dinero` (`syncNow` en `js/app.js`). **[M]** Reproducido: 3 movimientos antes, 2 después. Corregido solo en esta rama y comprobado en navegador. Conviene publicarlo aparte.

## Pruebas

`sh servicio/pruebas/grupo.sh` corre las pruebas del servicio y de la integración (unos 75 s). Aparte: `anio.mjs`, `motor.mjs`, `navegador.mjs`, `centro-ui.mjs` y `tests/`. Lo nuevo:

- `integrado.test.mjs`: servicio, iPhone y Mac simulados. Incluye 40 días con GitHub, proveedores y Apple fallando a la vez, cortes de internet y el servicio interrumpido unas 180 veces. En los ocho casos ejecutados ningún pago pendiente quedó sin aviso y ninguno registrado avisó después de confirmarse.
- `app-completa.mjs`: la app real en Chromium, iPhone y Mac, de la conexión al borrado.

## Límites

- No probado: iPhone real, Safari, Cloudflare real con este servicio, proveedores reales.
- **[L]** Corregir el texto de un aviso viejo en el iPhone necesita iOS 18.4 o posterior. Antes de esa versión el aviso puede llegar con su texto original, que nunca incluye montos.
- La app cerrada no trabaja en segundo plano en iPhone. Los pagos quedan programados hasta 400 días; los cambios se envían al usar Norte.
- El permiso del repositorio intermediario viaja en tus datos cifrados. No se incluye en los respaldos: después de restaurar en un equipo nuevo hay que volver a conectar.
- Un aviso de «hoy» que ya está en la pantalla del iPhone no se retira al pagar.
