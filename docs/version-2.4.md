# Versión 2.4 (candidata, sin publicar)

Sale de la 2.3 publicada (`24756c2`), con el registro rápido, la bandeja y las correcciones de importación. El diseño sigue siendo el provisional. Crecimiento, simuladores y análisis de ingresos **no** están aquí: van a la 2.5.

## Cifras corregidas

| Antes | Ahora |
|---|---|
| Devolver completa una compra a meses inflaba el disponible: el reembolso se tomaba como pago y las mensualidades seguían | Cancela las mensualidades que faltan, de la última a la primera. Solo lo que ya te habían cobrado baja otra deuda |
| Un reembolso no decía de qué compra era | Se elige la compra. Si no la eliges, solo se liga cuando hay una única compra de ese monto en esa tarjeta |
| Las ventas y gastos de una cuenta de negocio contaban como ingresos y gastos tuyos | No cuentan. El saldo del negocio no cambia. Lo que te pagas cuenta cuando lo registras como ingreso en tu cuenta personal |
| Una compra a meses con fecha futura ya aparecía en las mensualidades próximas | Aparece desde su fecha |

**Ojo:** si registras lo que te pagas solo como transferencia desde el negocio, no aparece como ingreso. Las transferencias propias nunca lo son. Registra un ingreso en tu cuenta personal y un gasto igual en la del negocio.

Tus cifras mensuales pueden cambiar al actualizar si tienes cuentas de negocio o reembolsos de compras a meses. Los movimientos no se tocan; cambia cómo se cuentan.

Una tarjeta marcada como del negocio sí cuenta: su deuda baja tu disponible, así que sus compras también son gasto tuyo.

## Sincronización

Cada movimiento lleva las horas de las versiones que ya conocía (`horas`) y cuándo se recuperó (`rec`). Una versión anterior conserva esos datos y no los usa.

| Caso | Antes | Ahora |
|---|---|---|
| Recuperas un movimiento y el otro dispositivo lo borra sin saberlo | Desaparecía sin aviso | Se queda y se avisa |
| Uno lo borra y el otro lo corrige | Ganaba el último, sin aviso | Gana el último y se avisa. Si lo recuperas, trae la corrección |
| Los dos corrigen datos distintos del mismo movimiento | Quedaba uno | Quedan los dos |
| Los dos corrigen el mismo dato | Ganaba el último, sin aviso | Gana el último y se avisa |
| Editas en los cinco segundos siguientes a restaurar una copia | Podía perderse sin aviso | Se avisa |
| Divides una compra que ya tenía un reembolso | Se borraba el reembolso | Se conserva |
| Los dos importan el mismo mes desde archivos distintos | Cargos dobles | Pregunta |

Cuando el otro dispositivo sigue en una versión anterior, los borrados y las correcciones cruzadas se deciden como antes: por hora y sin aviso. Conviene actualizar los dos el mismo día.

## Registro de movimientos
Tres pasos, bandeja por confirmar, sugerencias con su razón, confirmar uno o todos, editar, descartar, deshacer y posibles repetidos que se preguntan y nunca se borran solos. Detalle en `registro-rapido.md`, `integracion-diaria.md` y `menos-pasos-apple-pay.md`.

**Sin comprobar:** los cinco segundos con una persona en un iPhone, Safari, y el atajo de Apple Pay al pagar de verdad. Usa una sola fuente por tarjeta (Apple Pay o el aviso del banco): con dos, la app pregunta mucho más.

## Pruebas nuevas
`tests/correcciones-24.test.mjs`, `tests/correcciones-24-navegador.mjs`, `tests/unir-tx.test.mjs`.

## Volver atrás
La 2.3 abre los datos de la 2.4 y los conserva. Mientras la uses, vuelven sus cifras anteriores.
