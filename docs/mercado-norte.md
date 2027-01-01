# Mercado, divisiones y dividendos

Rama `mercado-norte`, separada de la candidata 2.6. Sin publicar, con proveedores simulados y datos ficticios. Ninguna pantalla carga estos módulos.

## Qué funciona y qué solo está preparado

| Pieza | Estado |
|---|---|
| Instrumentos, lectura de proveedores, simulador y rendimiento (`js/mercado/`) | Funcionan con respuestas simuladas. Ningún proveedor real conectado |
| Paso de lo descargado a lotes (`js/mercado/aLotes.js`) | Funciona con el simulador |
| Divisiones en los motores (`js/motores/divisiones.js`) | Funciona |
| Contrato de avisos (`js/base/eventos.js`) y propuestas (`js/motores/sucesos.js`) | Funciona aquí. El recolector todavía no produce estos avisos |
| Orígenes y permisos (`js/motores/origenes.js`) | `ejecutar` se aplica en el código, en `probado` de `precios.js`. Los demás usos los cuidan otras barreras; la tabla los describe y las pruebas la fijan |
| Pantallas para confirmar o registrar | No existen |

## Camino de un dato

- **Cierre diario:** recolector → `norte-precios` → archivo `diario` → `oficial()` → Norte.
- **Serie descargada después:** proveedor → `aLotes.historico` → archivo `historico` → `laboratorio()`. Norte la rechaza.
- **División o dividendo:** recolector o `aLotes.avisos` → `norte-eventos` → archivo `eventos` → propuesta → tú confirmas o registras.

`js/mercado/consultas.js` conserva su memoria de trabajo solo para no repetir consultas. No es historial.

## Divisiones

Lo guardado no cambia: ni operaciones, ni precios, ni ejecuciones. Al calcular se arma una vista ajustada en memoria. Cada división necesita que la confirmes con su fuente y digas cómo están tus títulos:

- `ajustar`: tus movimientos están en títulos viejos. Se ajustan títulos, costo por título y precios; el costo total no cambia.
- `ya`: ya los escribiste en títulos nuevos. Solo se ajustan los precios.

Si el cambio del precio no cuadra con la razón, queda pendiente y se dice por qué. Una caída fuerte nunca se toma por división.

## Dividendos

Se espera: títulos al cerrar el día anterior a la fecha ex × monto por título. Se compara con lo que registraste y el resultado es `registrado`, `neto`, `falta`, `pendiente`, `noCuadra`, `sinDato` o `revisar`. Nunca crea un movimiento.

- En dólares se compara en dólares. Si te pagaron en pesos, con el dólar de esos días, con 4 % de margen.
- `neto` dice cuánto faltó respecto al bruto. No afirma que haya sido impuesto.
- Dos fuentes que se contradicen, un salto sin aclarar o una división sin confirmar dan `sinDato`. También una división el mismo día que la fecha ex: no consta en qué títulos viene el monto.
- Si una fuente cambia la clase o mueve la fecha sin retirar el aviso anterior, no se suman: se juntan si son claramente el mismo y, si no, dan `sinDato`. El recolector debe anular la fila anterior en el mismo lote.

## Mercados y monedas

El mismo título en dos mercados son dos instrumentos: `VOO` en dólares y `VOO.SIC` en pesos. Si se intenta unirlos en una inversión, se rechaza. Si tu `VOO` es `VOO.SIC`, los precios y avisos del `VOO` de Estados Unidos no se usan (`dueno` en `origenes.js`).

## Orígenes y permisos

| Origen | Ver y valuar | Ejecutar en Norte | Laboratorio | Sincronizar y respaldar |
|---|---|---|---|---|
| Lo escribiste o corregiste tú | sí | sí | sí | sí |
| Escrito, sin constancia de cuándo | sí | no | sí | sí |
| Operación tuya o cierre guardado | sí | no | sí | sí |
| Recolector | sí | sí | sí | solo si el proveedor lo permite |
| Congelado al ejecutar una orden | sí | no | no | sí |
| Histórico o simulado | no | no | sí | no |
| Desconocido | no | no | no | no |

Ninguno puede salir a un servicio externo.

## Límites

- La app publicada calcula posiciones con `core.js`, que no usa la vista de divisiones. Hasta que se integre, las pantallas no las ajustan.
- Divisiones pequeñas (5 a 4 o menos) no se pueden comprobar con el precio.
- En una división inversa pueden sobrar fracciones. Se avisa; la venta de esa fracción la registras tú.
- Lo ejecutado entre la división y su confirmación se marca como no comparable, y al redondear títulos pueden quedar fracciones.
- Las devoluciones de capital, las escisiones y los dividendos en acciones no se calculan.
- Los márgenes (1.5 %, 4 % con tipo de cambio, 35 % de retención máxima, 20 y 45 días de espera) son criterios de comparación, no reglas fiscales. Conviene revisarlos con estados de cuenta.

## Pruebas

`tests/sucesos.test.mjs`, `divisiones.test.mjs`, `archivo-indice.test.mjs`, `mercado.test.mjs`, `mercado-fallas.test.mjs`.
