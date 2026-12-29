# Lector de PDF: descripciones y movimientos ambiguos

Rama `importacion-pdf`, desde la candidata 2.3. **No está conectado a la app** ni incluye pdf.js. Cambia `js/estado-cuenta.js` y `js/conciliacion.js`. Todos los PDF son inventados: **no se ha probado con uno real** de Nu, Banorte o GBM.

## Medido
3,093 movimientos en 78 PDF hechos con Chromium y leídos con pdf.js, con 13 diseños: fecha arriba, al centro o abajo; con y sin espacio; descripciones partidas entre páginas; dos fechas; con signo, sin signo, por secciones; tarjeta con compras a meses.

| | Antes | Ahora |
|---|---|---|
| Descripción exacta | 2,664 | 2,919 |
| Descripción mal **sin avisar** | 417 | **0** |
| Descripción dudosa, marcada | 0 | 174 |
| Fecha y monto correctos | 3,081 | 3,093 |
| Entrada o salida equivocada sin avisar | 0 | 0 |
| Hay que preguntar si entró o salió | 474 | 237 |

Las 174 marcadas están en dos diseños sin ningún espacio entre movimientos. La fecha y el monto no cambian.

## Qué cambió
- **Descripciones:** se deduce del propio documento si el texto va arriba, abajo o a los lados de la fecha. Si no se puede saber, el movimiento queda con `duda` y se avisa.
- **Compras a meses (falla importante):** el lector anterior podía tomar el total de la compra como cargo del mes. Ahora usa "Pago requerido". Si el PDF no lo dice, no la agrega y avisa.
- **Entró o salió:** se decide, en orden, por signo, columna, sección, saldo y totales impresos (solo si hay una única forma de que sumen). Lo que quede se pregunta uno por uno, sin bloquear lo demás. En una tarjeta, un "su pago" sin signo se pregunta.
- **Avisos nuevos:** renglones con monto y sin fecha legible, y totales del PDF que no coinciden con lo leído.
- **Dos compras iguales y ambiguas** conservan identificadores distintos. Antes podían compartirlo y una se perdía al sincronizar.

## Para conectarlo falta
1. Decidir si se agrega pdf.js (1.7 MB; se cargaría solo al abrir un PDF).
2. Pantalla: mostrar `duda` y las opciones `entro`, `salio`, `omitir` de los que son `signo` (`pista` sugiere una, no la elige).
3. Probar con tus PDF en tu teléfono, sin enviarlos: basta decir si los conteos y totales coinciden.

Pruebas: `node tests/conciliacion.test.mjs` (21) y `node tests/apoyo/pdf-disenos.mjs <pdf.mjs> [carpeta] [semillas]`, que necesita pdfjs-dist.
