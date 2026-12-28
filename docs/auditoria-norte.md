# Auditoría de la integración de Norte

28 de diciembre de 2026. Rama `auditoria-norte`, desde `norte-integracion`. Datos inventados, sin red ni claves. Nada publicado.
La parte de avisos y servicio la revisó un auditor aparte, que no la escribió. Sus propuestas se revisaron: dos se rehicieron porque creaban otra falla.
**Medido** = simulación local. No se probó en iPhone, Safari, Apple, Cloudflare ni GitHub reales.

## Corregido en esta rama

| Gravedad | Qué pasaba | Ahora | Dónde |
|---|---|---|---|
| Alta | «Vence en 3 días» y «en 2 días» se corregían sin parar: 24 solicitudes en 2 minutos sin tocar la app | 0 | `centro.js` |
| Alta | Guardar preferencias antes de conectar el servicio las reenviaba sin fin y agotaba el límite de 150 por hora. Un pago ya hecho siguió avisando | 0 reenvíos | `estado.js` |
| Alta | Un fijo sin registrar pasaba a «resuelto» al día siguiente | «Venció hace N días», 6 días (3 si es semanal) | `personal.js` |
| Alta | Recordatorios perdidos con el servicio caído, sin decirlo | El diagnóstico lo dice durante 3 días | `servicio.js` |
| Alta | «Todo bien» mientras no se podían actualizar los recordatorios | Dice que un pago nuevo aún no tiene aviso | `diagnostico.js` |
| Media | La sincronización bajaba el archivo completo cada vez que se abría o cerraba la app | Solo si cambió. Al abrir desde cero sí lo baja una vez | `sync.js` |
| Media | Una fuente caída 60 días dejaba 41 avisos | 1 | `servicio.js` |
| Media | Lo descartado en un dispositivo volvía desde el otro | Sigue descartado; si vuelve a ocurrir, sí regresa | `centro.js` |
| Media | Tras cuatro reinstalaciones el teléfono ya no recibía nada | El teléfono dado de baja cede su lugar | `servicio.js` |
| Media | Un reloj adelantado congelaba las preferencias, y al corregirlo se reenviaban 49 KB cada minuto | Gana lo último que elegiste; 0 reenvíos | `estado.js`, `norte.js` |
| Media | Un nombre muy largo con emojis dejaba sin aviso a todos los pagos | Se recorta | `sobres.js` |
| Media | Se saltaba un mes de una tarjeta (corte 15, pago 5) | Incluido | `personal.js` |
| Baja | Una pausa de GitHub se mostraba como llave sin permiso | Se explica y se reintenta | `sync.js` |

## Para Desarrollo

Reproducción: `node tests/auditoria/pendientes.mjs`. Los tres primeros ya estaban en la 2.1 y siguen en la 2.2.
1. Alta. Un fijo sin pagar deja de restarse al día siguiente: «disponible» sube de 42,000 a 50,000.
2. Alta. Dos casas de bolsa con la misma inversión o con dólares se mezclan en la primera. El total es correcto; el saldo por cuenta y por bloque, no.
3. Media. Inicio calla una tarjeta vencida.
4. Media, antes de conectar el Radar. Su registro crece unos 0.6 MB al año con 48 empresas, 2 MB con 200 y 7.8 MB con 500 (proyectado de 45 a 60 ruedas). No cabe en el almacenamiento de la app. `tests/auditoria/radar-registro.mjs`
5. Baja. Con un reloj atrasado y luego corregido, el Radar guarda dos veces la revisión de la semana.

## Lo que resistió

- Cálculos entre secciones: 250 estados al azar y 29,669 movimientos sin diferencias. `cuadre.mjs`
- N3 contra un libro aparte: 4,000 historias con splits, dólar, ventas y dividendos, sin diferencias. `n3-libro.mjs`
- Sincronización al azar, 60 rondas con cortes, cierres y restauraciones: nada perdido ni duplicado.
- 13 meses sin abrir: 122 vencimientos, todos con aviso, 0 repetidos, máximo 2 al día y sin ráfaga al volver.
- Radar con ausencias de hasta 250 ruedas: 0 avisos repetidos. `radar-ausencias.mjs`
- Repositorio regresado a una versión vieja, vaciado o limitado 5 días: se recupera y no revive avisos.
- Unir el centro de avisos en distinto orden: 2 diferencias visibles en 6,000 casos al azar con prioridades aleatorias.

## Consumo

| Recurso | Resultado | Límite |
|---|---|---|
| Cloudflare, lecturas al día | 16,593 con 110 empresas (72,447 con 11,500, medición anterior) | 5,000,000 |
| Cloudflare, escrituras al día | 307 con 110 empresas | 100,000 |
| Solicitudes del dispositivo al intermediario | 9 al día en uso normal, máximo 55 por hora | 150 por hora, propio |
| Un ciclo con la app abierta (cada minuto) | 7 ms; 22 ms con 2,000 movimientos; 70 ms con 8,000 | |
| Archivo de finanzas en GitHub, 8 cambios al día | 0.8 GB el primer año, 1.9 GB al año después de tres (estimado) | GitHub recomienda menos de 1 GB |
| Lo mismo, comprimido antes de cifrar | 0.12 y 0.29 GB al año (estimado) | |
| Recordatorios en el intermediario | unos 69 MB al año por teléfono | |

La compresión ya se puede leer, pero no se escribe: una versión anterior diría que la contraseña no coincide. Primero deben tener esta versión todos los dispositivos.

## Privacidad

No se encontraron nombres, montos ni emisoras fuera de los dispositivos. Dos límites que faltaba escribir:
- Quien tenga acceso al repositorio intermediario puede deducir, por la hora de los cambios, **cuándo registraste** cada pago, además de las fechas. En 120 días simulados coincidieron 69 de 69.
- El nombre interno de cada sobre distingue pago, repaso o condición.
Mitigarlo cuesta: envíos de relleno o retrasar las cancelaciones, que haría llegar avisos de pagos ya hechos. No se cambió.

## Límites conocidos

- Si Apple no recibe avisos a la hora de los dos recordatorios de un pago, no hay forma de entregarlos. Al abrir Norte el pago sí aparece.
- Los horarios son siempre de Ciudad de México, también de viaje.
- Una caída fuerte del mercado al día siguiente de otra solo notifica si es 1.5 veces mayor.
- Teléfonos reinstalados siguen en la lista hasta que los quites.
