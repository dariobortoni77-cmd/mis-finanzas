# Versión 2.5 (candidata, sin publicar)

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

## Pendiente
Probar en Safari y en un iPhone.
