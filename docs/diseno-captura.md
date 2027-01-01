# Diseño definitivo: pagar, abrir Norte y confirmar

29 de diciembre de 2026. Nada instalado ni publicado. **[A]** página de Apple leída. **[M]** medido aquí con datos inventados. **[P]** falta probarlo en tu iPhone. Las fuentes de avisos y Wallet están en [menos pasos](menos-pasos-apple-pay.md).

## Cómo quedaría
1. Pagas con Apple Pay. No haces nada más.
2. Abres Norte con Face ID, como siempre.
3. Tocas **Traer gastos** y luego **Pegar**, el permiso del iPhone.
4. Revisas la lista y tocas **Confirmar todas**. Lo dudoso espera tu respuesta.

**Tres toques después de abrir, sin importar cuántas compras sean.** Hoy son cinco pasos, porque además hay que correr un atajo. Depende de dos cosas **[P]**: que la automatización funcione con tus pagos y que Atajos deje elegir Norte en "se abre una app".

### ¿Por qué no solo abrir y confirmar?
| Alternativa | Por qué no |
|---|---|
| Que Norte lea sola lo copiado | El iPhone pide permiso cada vez que una web lee algo copiado por otra app |
| Enlace con los datos | El gasto queda en el historial y se abre Safari, no Norte |
| Mandarlo por internet a tu repositorio | La llave tendría que vivir dentro del atajo |
| Servidor propio | Igual: llave en el atajo y un tercero vería la compra |
| App nativa | Sí quitaría el permiso de pegar. Requiere cuenta de desarrollador de paga y rehacer y mantener otra app. No la recomiendo ahora |

## Dónde espera cada gasto: Almacenamiento de Atajos (iOS 27)
| Pregunta | Respuesta |
|---|---|
| ¿Qué es? | Valores que un atajo conserva entre ejecuciones; acciones para guardar, leer, borrar y agregar a una lista [A][1][2] |
| ¿Se puede ver y borrar? | Sí, en el editor del atajo [A][1] |
| ¿Está cifrado? | Apple dice que los atajos se guardan cifrados en el dispositivo [A][3]. Supongo que incluye este almacenamiento; no lo dice expresamente |
| ¿Sale del iPhone? | Se sincroniza entre tus dispositivos [A][1]. En iCloud, Atajos va cifrado, pero Apple conserva las llaves, salvo con **Protección avanzada de datos** [A][4] |
| Contra el archivo de hoy | Mejor: no queda un texto visible en Archivos |

**Recomendación:** usarlo, y activar Protección avanzada de datos si quieres que ni Apple pueda leerlo. Atajos no ofrece cifrar por su cuenta. Si no quieres que pase por iCloud, se apaga la sincronización de Atajos o se sigue con el archivo local.

Solo guarda monto, comercio, nombre de la tarjeta, fecha y un identificador. Nunca saldos, claves ni el texto completo de un aviso. Face ID no cambia.

## Cuándo se vacía
Tres formas, con 2,000 historias y unos 289,000 pagos: a veces abres Norte y no pegas **[M]**.

| Forma | Gastos perdidos |
|---|---|
| Vaciar al copiar | 39.4% |
| Vaciar después de dos entregas | 15.6% |
| **Vaciar cuando Norte dice "recibido"** | **0** |

Se usa la tercera. Los datos solo permanecen hasta que Norte los recibe. Si la señal falla, la lista no se borra: Norte ignora lo repetido.

### Las tres automatizaciones
1. **Al pagar** (Wallet o Nu, una sola fuente por tarjeta): agregar el gasto a la lista `nuevos`.
2. **Al abrir Norte:** pasar `nuevos` a `entregados` y copiar `entregados`, con **Solo local** y caducidad de 10 minutos.
3. **Al cerrar Norte:** si lo copiado dice exactamente `norte-recibido`, vaciar `entregados`. Norte ya deja esa palabra, sin datos, después de guardar.

Lo que pagues con Norte abierta queda en `nuevos` y no se borra. Déjalas activas solo en el iPhone.

## Si algo no funciona en tu iPhone
| Falla | Plan |
|---|---|
| Norte no aparece en "se abre una app" | Un ícono "Entregar a Norte" en la pantalla de inicio: un toque más |
| Atajos pide permiso para leer lo copiado al cerrar | Quitar la tercera y vaciar la lista a mano cada mes |
| No llega el pago | El estado de cuenta lo trae; Norte empareja y no lo repite |
| Pasas meses sin abrir Norte | Todo espera. Antes, lo de más de 120 días se descartaba; corregido |

## Qué falta que me digas
Las respuestas de `prueba-apple-pay.md` y `prueba-notificaciones.md`, sobre todo si Norte aparece en la lista de apps. No armes esto antes: el orden depende de esa respuesta.

[1]: https://developer.apple.com/videos/play/wwdc2026/310/
[2]: https://support.apple.com/en-ae/149045
[3]: https://support.apple.com/guide/security/secure-features-in-the-shortcuts-app-secec043bdae/web
[4]: https://support.apple.com/en-us/102651
