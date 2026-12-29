# Captura semiautomática de gastos

Consultado el 28 de diciembre de 2026. **[A]** página de Apple leída. **[T]** reportes de terceros, sin confirmar. **[P]** falta probarlo en un iPhone real.

## Recomendación
Atajos junta las capturas en un archivo del iPhone. Al abrir Norte tocas un botón y entran a "Por revisar". Sin servidor, sin llaves y sin costo. Los saldos solo cambian al confirmar.

## Qué permite Apple
| Pregunta | Respuesta |
|---|---|
| ¿Hay un activador para pagos? | Sí. Se dispara al acercar la tarjeta que elijas [A][1]. Terceros dicen que ahora se llama "Wallet" [T] |
| ¿Corre sin preguntar? | Sí: "Transaction", "Email" y "Message" están en la lista [A][2] |
| ¿Con el iPhone bloqueado? | Existe "Allow Running When Locked" [A][2]. Que guarde el archivo bloqueado: [P] |
| ¿Qué datos da? | Apple no los documenta. Usuarios reportan tarjeta, comercio, monto y nombre; sin moneda, fecha ni número de operación [T] |
| ¿Fallas conocidas? | Se dispara también con pagos rechazados, a veces tarda de más o llega sin monto [T][3] |
| ¿Compras en línea? | El activador habla de "acercar" la tarjeta [A][1]; terceros dicen que no las cubre [T] |
| ¿Apple Watch? | Apple no lo dice [P]. La automatización es de cada dispositivo y se sincroniza apagada [A][4] |
| ¿Sin internet? | Guardar es local. Si el iPhone recibe el monto sin señal: [P] |
| ¿Leer notificaciones de Nu? | iOS 27 agregó un activador al recibir una notificación [A][2]. Entregaría título y texto, y no funcionaría si la app está bloqueada con Face ID [T][P]. En iOS 26 o anterior: no |
| ¿Correos y SMS? | Correo filtra por remitente, asunto, cuenta y destinatario; Mensaje por remitente y texto [A][5]. Nu dice que sus avisos llegan por su app; sus páginas se contradicen sobre el correo |

**Límites de iOS:** los de la tabla, y que la app instalada no puede recibir datos compartidos (petición abierta en WebKit desde 2019) [T][6].
**Límites de Norte por ser web:** no corre cerrada, no lee archivos sola y guarda aparte de Safari [7]; un enlace del atajo abriría Safari, no Norte [T].
FinanceKit, la vía oficial de Apple, solo existe en Estados Unidos y Reino Unido y exige una app de la App Store [A][8].

## Cómo llega a Norte
| Camino | Costo | Llaves | Quién ve los datos | Con Norte cerrada | Decisión |
|---|---|---|---|---|---|
| **Archivo local y pegar** | 0 | No | Solo tu iPhone | Junta sola; entra con un toque | **Elegido** |
| Elegir el archivo | 0 | No | Solo tu iPhone | Igual, con más toques | Respaldo |
| Enlace con datos | 0 | No | Historial de Safari | Abre Safari, no Norte | Descartado |
| GitHub (el atajo que quedó apagado en la 1.7) | 0 | Sí, en el atajo | GitHub, sin cifrar | Sí | Descartado |
| Cloudflare | 0 en el plan gratuito | Sí, una que solo deposita | Cloudflare la ve un instante antes de cifrar | Sí | Solo si un toque estorba |

**Si algún día se usa Cloudflare:** serviría para que las capturas lleguen sin tocar nada. Recibiría monto, comercio, tarjeta y hora. Atajos no trae una acción para cifrar, así que se cifraría al llegar. Unas 10 compras al día son unas decenas de peticiones, muy por debajo de las 100,000 diarias gratuitas. No está hecho ni desplegado.

**Lo que no se pudo lograr:** el archivo de espera no lo cifra Norte; lo protege el bloqueo del iPhone. En iCloud Drive también pasa por iCloud. Dentro de Norte sí queda cifrado.

## Formato único
Del atajo, un renglón JSON por gasto: `v, id, origen, fecha, monto, comercio, tarjeta, cuenta, categoria, texto, lista`. Obligatorios: `origen`, `fecha` y uno entre `monto`, `comercio` o `texto`. Orígenes: `applepay, atajo, voz, aviso, correo, sms`.

`v` es la versión del formato (1). `categoria` es la clave, que no cambia al renombrar. `tarjeta` llega como texto libre; Norte recuerda a qué cuenta corresponde en `pago:<texto>` cuando confirmas.

**No llega o no es fiable desde Apple Pay:** número de operación, si el cargo es definitivo, la moneda y la fecha (la pone el atajo al correr). Monto y comercio pueden venir vacíos.

En Norte es un elemento de `s.review`, la lista "Por revisar" que ya existe: `{ id, date, at, text, why, src:'captura', cap, pre, upd, edit?, sonDos?, con?, del? }`. Se cifra, se sincroniza y la 2.2.1 lo muestra.

| Función (`js/captura.js`) | Para qué |
|---|---|
| `pendientes(s)` | Lista con `tx`, `falta`, `notas`, `estado`, `parecido`, `listo` |
| `confirma(s, id, cambios)` / `confirmaTodas(s, ids?)` | Registrar. La conjunta deja fuera lo que tenga dudas. Ambas traen `deshacer()` |
| `edita`, `descarta`, `esLaMisma(s, id, con)`, `sonDos(s, id, con)` | Resolver; las tres últimas devuelven cómo deshacer |
| `listas(s)` / `listaVieja(s)` | Categorías y cuentas para el atajo, y si ya cambiaron |
| `pega(s)`, `archivos(s, files)`, `copiaListas(s)` (`js/captura-entrega.js`) | Entrada y salida desde un toque. Guardar primero y después llamar a `limpia()` |

## Duplicados
Un solo criterio en `js/parecidos.js`. Señala y pregunta; nunca borra ni junta solo.
- Mismo origen y monto en menos de 90 segundos: puede ser repetida.
- Distinto origen, mismo monto, casi la misma hora o el mismo día: puede ser la misma.
- Ya registrada a mano (±1 día) o importada del banco (±3 días): se pregunta.
- Una compra dividida (`grp`) se compara por su total.
- Dos compras iguales a distinta hora entran limpias las dos.

El mismo `id` nunca entra dos veces, aunque entregues varias veces o confirmes en dos dispositivos sin internet.

## Qué se reutiliza
"Por revisar", el lector de frases, el aprendizaje de categorías, el lector de montos y la conciliación, que reconoce las compras confirmadas.

## Comprobado
`tests/captura.test.mjs` (21 grupos, con 3,600 compras inventadas) y `tests/captura-navegador.mjs` (Chromium). Cubren cortes, repeticiones, compras idénticas, devoluciones, cancelaciones, rechazos, moneda extranjera, reaperturas y dos dispositivos. **No prueban un iPhone, Apple Pay ni los textos reales de Nu.**

## Pendiente al integrar
- La pantalla es de Desarrollo. Hoy aparecen en "Por revisar" con el formulario de siempre; al confirmar ahí se crea un movimiento sin el `id` de la captura, así que la pantalla nueva debe usar `confirma`.
- Un pago de otra moneda pide los pesos: no se inventa el tipo de cambio. Si Apple no manda la moneda, un cobro de US$12 puede verse como $12.

[1]: https://support.apple.com/guide/shortcuts/apd65c67538a/ios
[2]: https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios
[3]: https://developer.apple.com/forums/thread/765516
[4]: https://support.apple.com/guide/shortcuts/intro-to-automation-shortcuts-apd690170742/ios
[5]: https://support.apple.com/en-sg/guide/shortcuts/apdd711f9dff/ios
[6]: https://bugs.webkit.org/show_bug.cgi?id=194593
[7]: https://webkit.org/tracking-prevention/
[8]: https://developer.apple.com/financekit/
