# Menos pasos para entregar compras

Consultado el 29 de diciembre de 2026. **[A]** página de Apple leída. **[D]** prueba publicada por un desarrollador, leída. **[T]** resumen de buscador, sin abrir la página. **[P]** falta probarlo en tu iPhone.

## Toques por entrega (no por compra)
| Forma | Pasos | Estado |
|---|---|---|
| Diseño anterior | Atajo, abrir Norte, Traer, Pegar, permiso de pegar, confirmar: 6 | Reemplazado |
| **Ahora** | Atajo, abrir Norte, **Traer gastos**, permiso, confirmar: 5 | Hecho en Norte |
| Automatización al abrir Norte | Abrir Norte, Traer gastos, permiso, confirmar: 4 | [P] depende de que Atajos muestre Norte en su lista de apps |
| Servidor propio | Abrir y confirmar: 2 | Descartado: requiere llave y que un tercero vea la compra |

El permiso de pegar es de iOS y no se puede quitar. Confirmar es decisión tuya: así ningún saldo cambia solo.

**Descartado:** enlace con los datos (quedan en el historial y abren Safari, no Norte); GitHub desde el atajo (llave dentro del atajo); "Compartir con Norte" (iOS no lo permite a apps web).

## Notificaciones en iOS 27
| Pregunta | Respuesta |
|---|---|
| ¿Existe el activador? | Sí: "When I receive a notification from…" [A][1] |
| ¿Qué entrega? | App, título, subtítulo y texto [D][2]. Sin fecha: la pone el atajo |
| ¿Se puede filtrar? | Por app, y por palabras en título, subtítulo o texto [T] |
| ¿Corre sin preguntar y bloqueado? | Un desarrollador lo logró con iOS 27.2 [D][2]. La guía de Apple [A][3] no incluye "Notification" en su lista de automatizaciones sin confirmación |
| ¿Es puntual? | Casi siempre inmediato; un caso tardó 3 minutos [D][2] |
| ¿Y si la app pide Face ID? | Reportan que sus avisos ya no llegan a Atajos [T][P] |
| ¿Vista previa oculta o avisos resumidos? | Nadie lo documenta bien [P] |

## Nu
Nu dice que avisa las compras de la tarjeta física y la virtual en tiempo real [T][4]. Si el texto trae monto y comercio, **sería mejor fuente que Apple Pay**: cubriría también compras en línea, con plástico y con Apple Watch. No conozco el texto exacto; la prueba lo dirá.

**Una sola fuente por tarjeta.** Con Apple Pay y Nu activos a la vez, cada compra llegaría dos veces y Norte tendría que preguntarte. Nu para tus tarjetas Nu; Apple Pay para las demás.

### Cómo no exponer información
1. El activador se limita a Nu y a textos con la palabra "compra". Los códigos y transferencias no deberían activarlo.
2. El atajo guarda solo la parte que coincide con la compra, no la notificación.
3. **Norte vuelve a limpiar** (hecho): conserva monto, comercio y si pasó o no. Rechaza códigos, préstamos, promociones, abonos y transferencias. Nunca guarda el texto.
4. Al copiar, en Atajos se usa **Solo local** y una caducidad corta, para que no pase a otros dispositivos [P]. Norte vacía el portapapeles al terminar.
5. No uses la acción "Usar modelo": puede enviar el texto fuera del iPhone.
6. iOS 27 sincroniza las automatizaciones entre dispositivos [A][1]: déjala activa solo en el iPhone.

El archivo de espera no va cifrado por Norte; lo protege el bloqueo del iPhone. iOS 27 agregó un almacén propio de Atajos [A][1] que podría sustituirlo; no se sabe si pasa por iCloud, así que primero va el archivo local.

[1]: https://support.apple.com/en-ae/149045
[2]: https://github.com/notifdex/notifdex/issues/96
[3]: https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios
[4]: https://blog.nu.com.mx/seguridad-en-linea/pagos-y-compras-seguras-nu/notificaciones-seguridad-nu/
