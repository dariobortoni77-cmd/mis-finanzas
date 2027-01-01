# Menos pasos para entregar compras

Consultado el 29 de diciembre de 2026. **[A]** página de Apple leída. **[D]** prueba o guía de terceros, leída, sin confirmar por Apple. **[P]** falta probarlo en tu iPhone.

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
| ¿Qué entrega? | App, título, subtítulo y texto [D][2]. Otra guía agrega la fecha [D][6] |
| ¿Se puede filtrar? | Por app, y por palabras en título, subtítulo o texto [D][5] |
| ¿Corre sin preguntar y bloqueado? | Dos personas lo lograron [D][2][5]. La guía de Apple [A][3] no incluye "Notification" en su lista de automatizaciones sin confirmación |
| ¿Es puntual? | Casi siempre inmediato; un caso tardó 3 minutos [D][2] |
| ¿Y si la app pide Face ID? | Si el candado lo pone iOS (mantener presionado el ícono > Requerir Face ID), sus avisos no llegan a Atajos. Si lo pone la propia app, sí [D][6] |
| ¿Vista previa oculta? | Con "Nunca", el texto puede llegar vacío; "Si está desbloqueado" debería bastar y no enseña nada en la pantalla bloqueada [D][6][P] |

## Tres fuentes posibles
| Fuente | Ventaja | Duda |
|---|---|---|
| Activador de pagos | Lo ofrece Apple para esto | Reportes de fallas y montos vacíos |
| **Aviso de Apple Wallet** | Tarjeta, comercio y monto llegan separados: título, subtítulo y texto [D][7]. No hay frases que interpretar ni códigos | [P] que llegue a tiempo y con Apple Watch |
| Aviso de Nu | Podría cubrir compras en línea y con plástico | [P] el texto exacto |

Para Wallet: `origen` = `applepay`, `tarjeta` = título, `comercio` = subtítulo, `monto` = texto. Norte ya lo entiende.

## Nu
Nu dice que cada movimiento de sus tarjetas genera un aviso inmediato en el celular [4]. Si el texto trae monto y comercio, **sería la fuente más completa**: cubriría también compras en línea, con plástico y con Apple Watch. No conozco el texto exacto; la prueba lo dirá.

**Una sola fuente por tarjeta.** Con dos activas, cada compra llegaría dos veces y Norte tendría que preguntarte. Nu para tus tarjetas Nu; Wallet para las demás.

### Cómo no exponer información
1. El activador se limita a Nu y a textos con la palabra "compra". Los códigos y transferencias no deberían activarlo.
2. El atajo guarda solo la parte que coincide con la compra, no la notificación.
3. **Norte vuelve a limpiar** (hecho): conserva monto, comercio, tarjeta y si pasó o no. Rechaza códigos, anuncios, abonos y transferencias. Si hay un monto y no queda claro qué fue, lo deja por revisar. Nunca guarda el texto. Probado con frases inventadas, no con las reales de tu banco.
4. Al copiar, en Atajos se usa **Solo local** y una caducidad corta, para que no pase a otros dispositivos [P]. Norte vacía el portapapeles al terminar.
5. No uses la acción "Usar modelo": puede enviar el texto fuera del iPhone.
6. iOS 27 sincroniza las automatizaciones entre dispositivos [A][1]: déjala activa solo en el iPhone.

El archivo de espera no va cifrado por Norte; lo protege el bloqueo del iPhone. iOS 27 agregó un almacén propio de Atajos [A][1] que podría sustituirlo; no se sabe si pasa por iCloud, así que primero va el archivo local.

[1]: https://support.apple.com/en-ae/149045
[2]: https://github.com/notifdex/notifdex/issues/96
[3]: https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios
[5]: https://www.derekseaman.com/2026/08/ios-27-flips-the-script-home-assistant-can-now-control-your-apple-devices.html
[6]: https://notikeep.app/en/ios-27-notification-automation-not-working/
[7]: https://walletpalapp.github.io/apple-shortcuts-notification-trigger.html
[4]: https://blog.nu.com.mx/seguridad-en-linea/pagos-y-compras-seguras-nu/notificaciones-seguridad-nu/
