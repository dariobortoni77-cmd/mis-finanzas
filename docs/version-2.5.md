# Versión 2.5 (publicada el 30 de diciembre de 2026)

- Commit publicado en `main`: `a44d16a5e699160a41bb8678fd424317f78fa74d`. Los 210 archivos en línea se compararon con ese commit y son idénticos.
- Copia recuperable de la versión anterior: rama `respaldo-v2.4`, commit `c4e75a519d84d0c9e538a976ec58f753b2a4025e`.
- Este documento se completó después de publicar, en la rama `documentacion-2.5`. No forma parte de lo publicado.
- Pruebas sobre ese commit: 73 archivos de pruebas unitarias, 17 de navegador, 1,200 historias mezcladas con la 2.3 y la 2.4, y una revisión independiente sin fallas en lo revisado.

Parte de la 2.4 publicada. El diseño no cambia.

## Personal y negocio
- Una tarjeta del negocio dice quién la paga: tú o solo el negocio. Si no eliges, es tuya, como en la 2.4. El cambio también se nota en los meses anteriores, y la app lo advierte.
- "Quién paga qué" (Movimientos, Presupuesto) separa los próximos 30 días y muestra lo que pasó entre tú y el negocio en el año.
- Un fijo es del negocio cuando su cuenta es del negocio. Si lo pagas tú, liga el pago al fijo: deja de aparecer vencido y cuenta como gasto tuyo.
- Agregar un negocio no cambia ninguna cifra personal: `tests/negocio-aparte.test.mjs` lo comprueba en 23 cálculos y pantallas.

## Crecimiento, simuladores e ingresos
Una revisión independiente encontró 17 en dos vueltas e Infraestructura otras 4 en la candidata; cada una tiene prueba en `tests/revision-25.test.mjs`. Las principales: no decir "Sí" si después no alcanza para un pago conocido, restar completo un compromiso que no cabe en su cuenta, y no quitar las mensualidades de una tarjeta archivada.

## Avisos, reportes y recordatorios
Avisos al abrir, posponer, resumen mensual y calendario. Los avisos con la app cerrada necesitan un servicio publicado: no están incluidos.

## Almacenamiento y eficiencia
- Respaldo de fotos aparte, cifrado y opcional.
- Al abrir se hace una sola consulta para saber si hay versión nueva. `CACHE` en `sw.js` tiene que cambiar en cada publicación.
- Con un dispositivo atrasado ya no se sube sin fin.
- Los formatos comprimidos se leen, pero están apagados. Ver `almacenamiento-activar.md`.

## Inversiones: datos que no cuadran
Tres fallas que también están en la 2.4. Pruebas en `tests/inversiones-25.test.mjs` y `tests/inversiones-25-navegador.mjs`.
- **Ventas sin su compra.** Los títulos vendidos que no estaban registrados a esa fecha ya no cuentan como ganancia. El dinero sigue en tu saldo, pero no aparece como disponible para disfrutar hasta aclararlo. Cubre compras borradas, movidas o reducidas y la misma venta registrada en dos dispositivos, también con la inversión en dos casas de bolsa.
- **Otra casa o venta idéntica.** Si una venta toma títulos de otra casa, o es igual a otra del mismo día, los saldos no cambian pero la ganancia espera. Aplica igual al convertir dólares a pesos. Mientras algo no cuadre, no se dice cuánto puedes disfrutar. Si son dos operaciones de verdad, se confirma con un toque. No se detecta una operación repetida con distinta fecha, monto o cantidad, ni un dividendo o interés repetido.
- **Dólares que salen antes de entrar.** El costo en pesos de esa compra queda como desconocido, no en cero, y el depósito posterior no deja un costo suelto en el efectivo.
- **Prevención.** Al guardar, mover o borrar se revisa cada fecha. Si algo posterior se quedaría sin respaldo, se explica cuál y no se guarda. Lo que ya estaba mal no impide corregir lo demás.
- **Registros anteriores.** Se señalan en Inversiones y en los datos por revisar. La app no los cambia sola.

## Historial de patrimonio
La app guarda un solo precio por inversión, el más reciente. De antes solo hay los precios que anota cada cierre semanal. Un fin de mes usa el último precio anotado ese mes, de 31 días o menos; si falta, el mes queda vacío y se dice qué precio falta. "Este mes" tampoco calcula el cambio de valor sin el precio del cierre anterior.

**Para la siguiente versión:** guardar un precio de fin de mes por inversión, con fecha y origen, más el tipo de cambio. Requiere decidir cuántos meses conservar, cómo unirlos entre dispositivos y si se permite escribir precios antiguos a mano. No se reconstruye el pasado con precios supuestos.

## Pendientes conocidos
Sin comprobar:
- Safari y un iPhone real.
- Un dividendo en dólares con fecha anterior al depósito.

Límites que ya estaban en la 2.4:
- Un dividendo, un interés o un retiro en dólares idéntico, registrado en dos dispositivos, puede contarse dos veces sin aviso.
- Una venta o conversión repetida con otra fecha, monto o cantidad no se detecta si quedan títulos o dólares suficientes.
- No hay registro de divisiones de títulos ni de préstamos.
- Se aceptan fechas muy lejanas, montos infinitos y una posición inicial en pesos sobre otra en dólares.
- El valor de una inversión en Cuentas incluye movimientos con fecha futura; el de Inicio no.
- La última mensualidad de una compra a meses anterior a la app puede quedar corta si no se incluyó en el saldo inicial.

Efecto del nuevo historial:
- Un mes sin precio guardado queda vacío. Un mes con valor también puede vaciarse al actualizar el precio si ese mes no hubo cierre semanal. La solución de fondo es la descrita en "Para la siguiente versión".

Apagado a propósito: formatos comprimidos, avisos con la app cerrada, proveedores de precios y cualquier servicio externo.
