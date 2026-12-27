# Norte: servicio, reportes y avisos

Propuesta de integración. Todo corre en local con datos ficticios. Nada está publicado y no se usó ninguna clave real.
El código está en `servicio/`; parte de `n3-proveedores-datos` sin modificar ningún archivo existente.

> **Reemplazado en parte por `norte-mejoras.md`.** Ya no hay dirección pública ni reporte nocturno por defecto; los límites de avisos, los recordatorios y las cifras de consumo de abajo son de la primera versión.

## Cómo funciona

1. Un servicio propio (Cloudflare Workers Free) descarga una vez al día datos **públicos**: todos los cierres de Estados Unidos, splits y dividendos, series de Banxico y una lista fija de emisoras mexicanas.
2. El dispositivo descarga esos datos por fecha o por grupo de unas 180 emisoras, los guarda y hace los cálculos con N3. Al servicio no llegan emisoras, cantidades, saldos ni fechas de pago.
3. El servicio prepara la mitad pública de cada reporte. El dispositivo agrega la mitad personal al abrir Norte.
4. Si hay algo importante, el servicio envía un aviso genérico. El iPhone lo muestra con la app cerrada.

| Pedido | Solución | Código |
|---|---|---|
| Avisos con la app cerrada | Notificaciones web cifradas, sin intermediario de pago | `src/push.js`, `dispositivo/avisos*.js` |
| Reportes | Matutino 7:00 y nocturno 20:30, lunes a viernes; semanal, sábado 9:00 | `src/turnos.js`, `src/informes.js`, `dispositivo/informe.js` |
| Alertas sin repetición | Máximo una al día y cuatro por semana; de 7:30 a 21:30; repite solo si empeora | `src/alertas.js` |
| Consulta diaria eficiente | Un día completo del mercado por petición, en un solo renglón | `src/servicio.js` |
| Actualización incremental y caché | Pide solo lo que falta; guarda respuestas y une peticiones iguales | `src/servicio.js`, `src/salud.js` |
| Fallas de proveedores | Descansos de 1, 5, 15, 60 y 240 minutos; 24 h si rechaza la clave o pide pago | `src/salud.js` |
| Consumo y gasto | Tope propio de 10 a 20 % del gratuito en operaciones; suspende primero la historia | `src/consumo.js` |
| Fechas personales | Archivo de calendario creado en el dispositivo; avisa el iPhone, no el servicio | `dispositivo/calendario.js` |

Una excepción grave puede superar el límite semanal, nunca el diario ni el horario de descanso.
Solo el semanal avisa por defecto. Los otros dos esperan dentro de la app y su aviso es opcional.

## Resultados medidos (en local)

- Un mes simulado: 54 reportes, ninguno duplicado; 4 avisos.
- Tras la carga inicial, unas 7 peticiones diarias a proveedores; máximo 13.
- 25 recorridos con 709 interrupciones al azar: mismos datos finales y ningún aviso repetido.
- Fallas probadas: sin red, 429, 500, 401, 402, respuesta dañada, archivo incompleto, archivo repetido y cierre publicado tarde. En todas se recuperó sin guardar datos incorrectos.
- Proveedor caído 48 h: 13 intentos.
- N3 da los mismos precios, eventos y dólar consultando directo que a través del servicio.
- Tamaño completo en el motor local de Cloudflare, 11,500 empresas y 510 días: 49.1 MB.
- Consumo a ese tamaño, sin contar las descargas del dispositivo:

| | Día de carga | Día normal | Gratis por día |
|---|---|---|---|
| Lecturas | 148,126 | unas 27,000 | 5,000,000 |
| Escrituras | 1,625 | 102 a 169 | 100,000 |

- El contador propio nunca quedó por debajo del consumo real medido en esa corrida.
- Descarga de un día completo: 64 KB comprimidos. Historia de un grupo: 219 KB.
- El programa continuó solo después de cerrar el proceso a la mitad.
- Cifrado idéntico al ejemplo oficial del RFC 8291. Chromium mostró el aviso, y uno genérico ante mensajes dañados o vacíos.

## Lo que no está probado

- **Entrega en un iPhone real.** Requiere publicar y permiso del usuario.
- **Respuestas reales** de Massive, EODHD y Banxico. Se usó el simulador de N3. La hora real de publicación también falta.
- **Consumo de procesador en Cloudflare.** Lo local no lo mide como la nube.
- **Calendario en iPhone.** El archivo es válido, pero volver a importar puede duplicar eventos. Por eso exporta solo lo nuevo e indica qué borrar.

## Límites conocidos (leídos, no medidos)

- iPhone: iOS 16.4 o posterior, Norte agregada a la pantalla de inicio y permiso dado con un toque.
- Quitar el icono borra la suscripción y los datos locales. Si se rechaza el permiso, se cambia en Ajustes.
- El permiso pertenece a la dirección web: cambiar de dominio obliga a volver a darlo.
- El iPhone puede retrasar o descartar avisos. No sirven como único recordatorio de un pago.
- Con la bóveda cerrada nadie puede leer datos personales. Un aviso sobre una situación personal nueva solo puede venir del calendario o aparecer al abrir la app.
- El servicio de notificaciones de Apple y Cloudflare ven que existe un aviso y la dirección del dispositivo; el texto va cifrado para Apple.
- El servicio necesita una dirección pública. Sin la llave no responde datos, pero peticiones ajenas pueden gastar la cuota diaria de la cuenta. En el plan gratuito el resultado es una pausa, no un cobro.
- La lista fija de México sí es visible en el servicio. Debe ser una lista general de emisoras, no la cartera.
- Un aviso interrumpido justo al enviarse no se repite, salvo que sea grave. El dato sigue en el reporte.
- Los umbrales (mercado −3 %, dólar ±3 %, CETES ±0.25 puntos) son propuestas de seguimiento, no reglas de inversión.

## Integración con la app

No se hizo ningún cambio de estos. Los haría el chat principal:

1. **N3:** pasar `remoto({ base, llave, fetch }).transport` y `REMOTOS` a `run`. N3 no cambia.
2. **`js/net.js` y política de seguridad de `index.html`:** permitir únicamente la dirección del servicio.
3. **`sw.js`:** agregar `dispositivo/avisos-sw.js` y subir la versión de caché.
4. **Bóveda:** guardar la llave del servicio, el último reporte visto y las fechas ya exportadas.
5. **Pantallas:** reporte, botón "Activar avisos", temas y botón "Exportar fechas".
6. **Datos personales del reporte:** usar `core.pendingRecurring`, `core.cardStatus`, `insights.recommendations`, `riesgo.check` y N3. `informe.js` no calcula finanzas; solo ordena y omite lo repetido.

### Hallazgos en N3, comprobados

- Si el proveedor responde vacío porque aún no publica, N3 marca el día como feriado y no lo vuelve a pedir. En la prueba también marcó como cerrados días anteriores. El servicio lo evita: responde "aún no" y N3 reintenta. Quien use N3 directo contra el proveedor sí tiene el problema.
- Con EODHD, un cierre publicado tarde deja un hueco. El servicio pide 10 días en la misma petición y lo rellena.
- N3 no sigue las páginas adicionales de splits y dividendos. El servicio sí.

## Orden recomendado

1. Esperar el resultado de N2 el 5 de enero. Hoy ocupa 4 de las 5 tareas programadas gratuitas.
2. Elegir la dirección definitiva antes de pedir permiso de avisos.
3. Probar una respuesta real de cada proveedor y confirmar que sus condiciones gratuitas permiten este uso.
4. Publicar el servicio con autorización expresa, sin avisos. Observar una semana.
5. Conectar N3 y los reportes.
6. Activar avisos en un solo iPhone. Criterio: recibirlos con la app cerrada, máximo uno al día.

## Decisiones pendientes

- Dirección definitiva de Norte.
- Autorizar una dirección pública protegida para el servicio.
- Horarios, y si matutino y nocturno también avisan.
- Lista general de emisoras mexicanas, máximo 20 por el límite de EODHD; conviene quedarse en 15.
