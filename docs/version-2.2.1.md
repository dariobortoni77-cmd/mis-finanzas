# Versión 2.2.1: reporte antes de publicar

28 de diciembre de 2026. Rama `correccion-2.2.1`, código en `affa613`, sobre la 2.2. Datos inventados; Chromium, no Safari ni iPhone. **Sin publicar.**

## Qué corrige

1. Un gasto fijo vencido se descuenta del disponible hasta que se registre, se resuelva o se elimine el fijo, aunque pasen meses. Un pago parcial deja pendiente la diferencia.
2. La misma inversión, o dólares, en dos casas de bolsa: cada una por separado.
3. Inicio mantiene el aviso de una tarjeta vencida hasta que se cubra.
4. La sincronización no descarga de nuevo lo que no cambió y explica las pausas de GitHub. Sabe leer archivos comprimidos; no los escribe.

## Revisión independiente

Tres vueltas, por alguien que no escribió el código. Primera: 11 defectos, 2 graves. Segunda: 1 grave y varios menores. Tercera, sobre `150753b`: ninguno que impida publicar. Después solo se aplicaron sus dos sugerencias, M1 y M2, con todas las pruebas repetidas, sin otra vuelta del revisor. M2 se comprobó en el cálculo, no en pantalla.

## Pruebas sobre el código final

- Todas las de `tests/` y `tests/auditoria/`: sin fallas.
- Versiones 2.1, 2.2 y 2.2.1 sincronizando entre sí: 150 historias de vencidos y 24,000 operaciones por combinación, sin pérdidas ni duplicados.
- Sincronización al azar, 40 rondas; en navegador, 15 casos.
- Actualizar desde 2.1 y 2.2, abrir sin conexión y volver atrás: datos intactos.
- 600 estados al azar: las secciones cuadran. 3,000 no dependen del orden de los movimientos.
- Unas 4,500 ediciones seguidas de un fijo: ninguna cambia lo vencido.

## Lo que se notará

- La ganancia ya realizada puede cambiar si se tuvo la misma inversión en dos casas: ahora cada una usa su propio costo promedio. El valor total no cambia.
- Los fijos vencidos desde el 1 de diciembre de 2026 sin registrar aparecerán y bajarán el disponible. Nada anterior aparece.
- Inicio tarda algo más: 143 ms contra 100 ms con 10 años de datos (medido en `79818af`).

## Límites conocidos

- Cambiar el día de un fijo en un dispositivo que siga en la 2.2 puede mostrar un vencido falso en el actualizado. Se quita con un toque; se evita actualizando los dos.
- Cambiar varias veces en pocos días el día de un fijo semanal puede saltarse una semana.
- Un pago extra quincenal o semanal puede cubrir la fecha siguiente.
- La renta de noviembre pagada con más de 10 días de atraso, sin fecha, puede cubrir la de diciembre.
- La ganancia en dólares con ventas registradas en la casa equivocada no se comparó contra un cálculo aparte.
