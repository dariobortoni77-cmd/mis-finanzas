# Registro rápido

Ramas `registro-rapido` y `bandeja-pendientes`, desde `candidata-2.3` y unidas al trabajo de captura de Infraestructura. No es parte de la 2.3. El diseño es provisional.

## Los tres pasos
1. **Monto.** Teclado propio, visible desde que se abre. Gasto, pesos, fecha y hora de hoy ya puestos.
2. **Categoría.** Tocarla avanza.
3. **Con qué pagaste.** Tocarlo guarda. Sale un aviso con Editar y Deshacer.

Un gasto de tres cifras son **7 toques**, contando el botón de agregar. En Chromium la app y la prueba suman menos de un segundo. **La meta de cinco segundos no está comprobada:** falta medirla con una persona en un iPhone. Norte guarda en el dispositivo cuánto tardan tus últimos 20 registros y lo muestra en Categorías a partir del quinto.

## Decisiones
| Tema | Qué hace | Por qué |
|---|---|---|
| Teclado | Propio, no el del iPhone | iOS no siempre abre el suyo solo |
| Orden de categorías | Favoritas y después las más usadas en los tres meses completos anteriores | Los botones se mueven, como mucho, una vez al mes |
| Categorías que ya existían | "Compras" es Compras personales, "Otros" es Otros gastos y "Salidas y entretenimiento" es Entretenimiento | No crear duplicados |
| Nuevas | Deporte y Hogar | No había equivalente. Gimnasio, Suplementos y similares quedan dentro de Deporte y aparecen solas si las usas |
| Renombrar | Solo cambia la etiqueta | Tus movimientos anteriores no se tocan |
| Quitar | Se ocultan, no se borran | Conservar el historial |
| Tarjetas iguales | Se distinguen por banco, tipo y día de corte | Dos con el mismo nombre no deben confundirse |
| Dinero a plazo | No se ofrece para pagar hasta que vence | Hoy no se puede gastar |
| Pago por transferencia a otra persona | Es un gasto desde la cuenta que elijas | "Entre mis cuentas" nunca cuenta como gasto |
| Otra moneda | Pide el tipo de cambio; ofrece el último que usaste, con su fecha | No se inventa. La cuenta se mueve en pesos |
| Repetido | Avisa y pide otro toque | Dos compras iguales son posibles |

## Detalles opcionales
Comercio, nota, hora, fecha, etiquetas, tipo, indispensable u opcional, fotos, dividir y repetir. Están en Editar.

- **Dividir:** cada parte es un gasto normal con el mismo `grp`. El estado de cuenta la compara completa.
- **Indispensable u opcional:** cambia solo ese gasto, en todos los cálculos.
- **Fijo, variable o extraordinario:** describe el gasto; no cambia los cálculos.
- **Sugerencias:** solo con dos casos o más y mayoría. Muestran cuántos ("3 de 4") y nunca se aplican solas.
- **Fotos:** se reducen y se cifran con la llave de la bóveda, solo en este dispositivo. **No se sincronizan ni van en el respaldo.** Solo imágenes; no PDF.

## Movimientos por confirmar
Inicio muestra una línea discreta: "3 movimientos por confirmar". Al abrirla hay dos grupos:

- **Claros:** tienen comercio, monto, cuenta y categoría, y no se parecen a otro. Se confirman juntos o uno por uno.
- **Necesitan tu revisión:** falta un dato, la categoría es dudosa, está en otra moneda o se parece a uno que ya existe.

Cada uno muestra comercio, monto, fecha, hora, tarjeta, origen, categoría sugerida con su razón ("así lo elegiste 3 de 4 veces") y lo que falta. Se puede confirmar, editar, dividir, descartar y deshacer.

| Regla | Cómo se cumple |
|---|---|
| No cambia saldos | Nada entra a tus cuentas hasta que confirmas |
| Efecto por separado | "Tu disponible hoy, sin contarlos" y "Si confirmaras todos". Se calcula en una copia |
| Sin descontar dos veces | Los posibles duplicados no se suman al efecto, y la pantalla lo dice |
| Dividir | Las partes deben sumar el total; si una falla, no se guarda ninguna |
| Aprender | Solo la categoría de ese comercio exacto, y solo cuando tú la eliges. Con historial contradictorio, pregunta. Nunca toca tus límites |

**Falla encontrada y corregida:** si dividías un gasto en un dispositivo y lo editabas entero en otro, al sincronizar quedaban el total y las partes. Ahora queda una sola versión.

El formato, los parecidos y la entrega son de Infraestructura (`captura.js`, `parecidos.js`, `captura-entrega.js`). Esta rama parte de su versión `710e863` y modifica `captura.js`, `sync.js`, `registro.js`, `pendientes.js` y `registro-ui.js`.

## Falta
- Safari, iPhone real, Apple Pay y el atajo real.
- Unir con la rama de crecimiento. La sincronización de la 2.3 ya está incluida.

## Pruebas
`tests/bandeja.test.mjs`, `tests/registro.test.mjs`, `tests/registro-navegador.mjs`, `tests/captura.test.mjs`, `tests/captura-navegador.mjs`.
