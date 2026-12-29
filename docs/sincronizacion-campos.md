# Sincronización dato por dato

**El problema (2.2.1 y 2.3):** cada cuenta, tarjeta, meta, fijo o inversión se unía completa. Confirmar un saldo en un dispositivo podía borrar el nombre, la tasa o las fechas cambiadas en otro.

**Ahora** cada dato lleva su hora y los valores que se conocían al escribirlo (`fu`, ver `js/campos.js`).

| Situación | Resultado |
|---|---|
| Datos distintos del mismo elemento | Quedan los dos |
| El mismo dato, sin haberse visto | Gana el más reciente. El otro se guarda en `wealth.cfg['choque:…']` y se ve en Sincronización > Cambios cruzados, con "Usar el otro" |
| El mismo dato, después de sincronizar | Gana el último, sin aviso |
| Reloj adelantado | Solo decide si los dos cambiaron el mismo dato, y queda anotado |
| Llega un cambio con un formulario abierto | Lo que no tocaste no se regresa |
| Con un formulario abierto llega otro valor de lo mismo que cambiaste | Queda el tuyo y el otro se anota |
| Restauración | Manda la copia; de lo demás solo entra lo cambiado después, y si los dos cambiaron lo mismo se anota |

## Qué cubre
| Tema | Antes | Ahora |
|---|---|---|
| Cuentas, tarjetas, metas, fijos | Se perdía | Dato por dato |
| Productos y tasas, condiciones de tarjeta, instituciones, dinero apartado | Se perdía | Dato por dato |
| Prioridades, "Mi camino", ideas, avisos pospuestos, historial de saldos | Se perdía | Renglón por renglón |
| Presupuestos y preferencias | Ya iban por dato, pero el que perdía no se sabía | Se anota |
| Límites aprobados y diario | Solo crecen | Igual |
| Estrategia, reparto de un ingreso, efectivo que conservas | Gana el más reciente, sin aviso | Gana el más reciente completo, porque mezclarlos daría un plan que nadie aprobó. El otro se anota |
| Movimientos | Gana el más reciente y el otro queda en su historial | Igual |
| Precios y tipo de cambio | Gana la fecha del precio | Igual |

Viajan juntos: corte, día de pago y lo que debías con esas fechas; tasa y promoción; monto, frecuencia y día de un fijo; requisito, si lo cumples y qué paga sin él; las recompensas de una tarjeta; monto, cuenta y meta de un apartado. La fecha de verificación acompaña a lo que se verificó; si se mezclan datos de los dos lados, queda la más antigua.

## Con la 2.2.1
Los datos nuevos se conservan y se puede volver. Mientras un dispositivo siga en la 2.2.1, ese dispositivo todavía une elementos completos: en 300 historias al azar, 549 pérdidas calladas con uno en 2.2.1, 1,243 con todos en 2.2.1 y ninguna con todos al día.

## Límites
- Un cambio hecho en la 2.2.1 puede anotarse como cruzado sin serlo, o perder ante otro.
- Se recuerdan 12 valores anteriores por dato. Un dispositivo que vuelve después de más cambios que esos no genera aviso.
- Borrar en uno y editar en el otro: gana lo último y se anota.
- Regresar un dato a su valor anterior en un formulario abierto justo cuando llegó otro valor se toma como "no lo tocaste" (si la hoja ya había guardado, no).
- En casos raros de borrar y editar entre tres dispositivos se hace una subida de más. Terminan iguales.
- Probado en Chromium, no en un iPhone real.

## Revisión independiente
Encontró doce grupos de fallas en la primera versión; cuatro eran peores que la 2.2.1 (una respuesta "No" se borraba, subidas sin fin, un apartado sin monto, datos borrados que volvían tras 180 días). Cada una quedó con su prueba. Los cambios posteriores a esa revisión no tuvieron una segunda revisión independiente.

## Pruebas
`campos.test.mjs [historias] [carpeta 2.2.1]`, `sincronizacion-azar.test.mjs` y `sincronizacion-navegador.mjs` (17 casos).
