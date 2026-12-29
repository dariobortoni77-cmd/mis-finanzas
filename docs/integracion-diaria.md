# Integración de prueba: la 2.3 con captura, bandeja, avisos y fechas de tarjeta

29 de diciembre de 2026. Rama `integracion-diaria`. **Sin publicar. No cambia la candidata 2.3.** Todo con datos inventados y en Chromium, no en un iPhone.

## Qué une
`candidata-2.3` (24756c2, sin modificarla) + registro rápido + `bandeja-pendientes` (06ca080) + captura automática + resumen al abrir, avisos y calendario + `fechas-tarjeta` (una sola lectura de cuánto y cuándo pagar).

## Un año con iPhone y Mac
`tests/un-ano.test.mjs`: una persona inventada, unas 660 compras. Un registro aparte sabe la verdad de cada una y al final se comparan. Incluye Apple Pay, avisos de Nu, registro a mano, efectivo, compras idénticas, importación mensual con y sin traslape, devoluciones, cancelaciones, rechazos, meses, dólares, cambio de fechas en las dos tarjetas, nueve días sin conexión, respuestas perdidas, una Mac en la 2.2.1 durante tres meses, restaurar un respaldo y una ausencia de siete semanas.

Comprueba cada mes: cada compra está una sola vez, los saldos cuadran, recibir capturas no mueve ningún saldo, los dos dispositivos quedan iguales y la lista de pagos, las recomendaciones, el próximo paso y los avisos dicen lo mismo de cada tarjeta.

## Qué encontró y se corrigió aquí
| Riesgo | Antes | Ahora |
|---|---|---|
| Importar en la Mac sin haber sincronizado | Gasto o **pago de tarjeta** dos veces, sin aviso | Sincroniza antes de importar; si no puede, después pregunta "¿Es el mismo?" |
| Varias compras iguales cercanas | Una quedaba sin pareja y entraba otra vez | Busca el mayor número de parejas y, entre ellas, las más cercanas |
| Archivos de dos meses sin traslape | Una captura ya emparejada tapaba una compra distinta: **se omitía** | Recuerda cada pareja |
| Mismo monto, otro comercio | Se ligaban | Primero el nombre; si es dudoso, pregunta |
| El banco tarda de 4 a 7 días | Entraba dos veces | Pregunta |
| La bandeja preguntaba por otro comercio del mismo monto | Podía terminar en duplicado | Pregunta por el que se llama igual |
| Más de 120 días sin abrir Norte | Las capturas de esos días se descartaban | Entran todas |

Norte nunca quita un movimiento por su cuenta: pregunta y se puede deshacer.

## Resultado
| | Años simulados | Omitidas por año | Repetidas por año | Con el comercio de otra, monto correcto |
|---|---|---|---|---|
| Importador de la candidata | 12 | 0 a 3 | 2 a 12 | 6 a 15 |
| **Con la corrección** | 36, diez de ellos con la Mac en la 2.2.1 | **0** | **0** | 1 en total |

Con el importador de la candidata, los saldos finales no cuadraban en ninguno de los 12. Con la corrección cuadran en los 36.

La simulación es más dura que la vida real: pocos comercios y montos que se repiten mucho. Sirve para comparar, no para decir cuántos errores tienes hoy.

**Una sola fuente por tarjeta.** Con Apple Pay y avisos de Nu a la vez, Norte preguntó "¿es la misma?" unas 200 veces en el año. Con una sola fuente deberían ser muchas menos (estimado).

También pasan los 57 archivos de pruebas unitarias y los 12 de pantalla sobre la unión, entre ellos la actualización desde la 2.2.1.

## Cómo se guarda
- La pareja entre un renglón del banco y tu gasto va aparte (`lig-…` en `review`), no dentro del gasto: así no pisa una corrección hecha en el otro dispositivo. La 2.2.1 la ignora y la conserva.
- Cada renglón importado anota qué parecidos conocía (`vio`). Solo se pregunta por los que no conocía.
- Suma unos 60 KB al año con 660 compras, antes de comprimir.

## Archivos para Desarrollo
Nuevo `js/dobles.js`; cambios en `importer.js`, `parecidos.js` (solo el desempate), `captura.js` (ausencias), `captura-entrega.js` (señal `norte-recibido`), `avisos.js`, `avisos-ui.js`, `app.js` (sincroniza antes de importar) y `sw.js`.

## Límites
- La persona inventada contesta bien las preguntas. Si alguien contesta mal, queda como contestó.
- Si importas mientras el otro dispositivo sigue en la 2.2.1, esa versión no pregunta; pregunta la nueva al sincronizar.
- Lo importado antes de esta versión no trae la marca: no se revisa hacia atrás.
- No prueba iPhone, Apple Pay ni textos reales de Nu.

## Pruebas
`node tests/un-ano.test.mjs [carpeta de la 2.2.1 | -] [semilla]`, `node tests/dobles.test.mjs`, `node tests/dobles-navegador.mjs`.
