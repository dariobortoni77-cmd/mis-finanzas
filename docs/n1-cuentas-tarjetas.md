# N1 · Cuentas y tarjetas

Rama `n1-cuentas-tarjetas`. Sin publicar. Todo se probó con datos ficticios.

## Qué responde
- **¿Me conviene mi tarjeta?** Conservar, usar mejor las que hay, dejar una, agregar, cambiar o combinar. También "No cambies nada".
- **¿Mi dinero está en el mejor lugar?** Por bloque (patrimonio, ahorro y dinero diario que no se usa): conservar, mover, combinar o bajar un riesgo.
- **¿Con cuál pago?** Solo para una compra que ya se iba a hacer.
- **Catálogo y fuentes.** Qué falta verificar, enlaces oficiales y carga de condiciones desde un texto.

## Qué se reutilizó de la 2.0
`optimizador.js` sigue siendo el único que calcula rendimiento, ISR, seguro de depósito y reparto entre cuentas; `cuentas.js` lo llama con dos límites opcionales nuevos (tope por instrumento y liquidez). Se comparten el mínimo para cambiar (`minGain`), el límite por institución aprobado, el fondo de emergencia, ISR, UDI e inflación. Lo nuevo es `tarjetas.js`, `cuentas.js`, `catalogo.js` y `productos-ui.js`.

## Cálculo de tarjetas
`neto anual = recompensas usadas + beneficios que sí se usan − anualidad con IVA − otras comisiones − intereses con IVA`

- Usa los meses reales registrados (no promedios): un tope mensual se aplica en cada mes.
- Los puntos valen lo que la persona indique. Sin ese dato, la tarjeta no se compara.
- Beneficios: solo cuentan los marcados como usados, con el valor que la persona pagaría.
- Bono de bienvenida y primer año gratis se muestran aparte y nunca deciden.
- Un dato que falta se pide; no se supone cero.
- Si hay saldo financiado, primero se señala la deuda: ninguna recompensa lo compensa.
- Compara una, dos y tres tarjetas, y también todas las propias con una o dos nuevas.
- Gana la opción más sencilla que supere el mínimo elegido y quede a menos de ese mínimo de la mejor posible. En casos muy parejos puede elegir una tarjeta nueva aunque otra opción sin contratar quede a una diferencia pequeña; la tabla de alternativas muestra ambas.
- Escenarios: anualidad cobrada, sin categorías bonificadas, puntos a la mitad, el mes de menor gasto todo el año, valor mínimo del punto y saldo que anula la ventaja.

## Cálculo de cuentas
- Solo se propone lo que esté dentro del seguro (IPAB o fondo de SOFIPOs), del límite por institución y de la liquidez necesaria.
- Lo que no tiene seguro, o no lo indica, no se propone; si ya hay dinero ahí, puede quedarse. Los depósitos sin protección indicada cuentan contra el tope de esa institución.
- Sin fondo de emergencia definido, no se propone nada a plazo ni que pueda bajar, salvo que la persona indique cuánto quiere mantener disponible.
- La categoría de capitalización de la CNBV (1 a 4) la captura la persona; la app no la calcula. Una categoría distinta de 1 es alerta; un dato de más de 120 días se marca viejo.

## Fuentes y vigencia
| Dato | Origen | Aviso |
|---|---|---|
| Anualidad y CAT: 142 registros, 95 tarjetas distintas | Banco de México, datos al 30 de junio de 2026 (`data/`) | 90 días |
| Recompensas, topes, requisitos | Folleto o contrato, capturado con enlace y fecha | 90 días |
| Tasas de cuentas | Página oficial, capturada con enlace y fecha | 30 días |
| Categoría de capitalización | CNBV, capturada | 120 días |

Banxico tiene una API con costos y puntos de tarjetas, que se pide por solicitud firmada; la app no la usa. Mientras tanto, las recompensas y tasas de ahorro se pueden capturar una vez, o se puede copiar la plantilla, llenarla con el folleto y pegarla; la app exige enlace y fecha, rechaza cualquier dato con formato distinto (por ejemplo "1,500"), muestra antes → después y no toca lo personal. El comparativo de Banxico se renueva cada seis meses con `tools/banxico.py`.

Desde el entorno de desarrollo no se pudieron abrir las páginas de CNBV, IPAB y CONDUSEF; sus enlaces salieron de búsquedas y conviene abrirlos una vez a mano.

## Límites conocidos
- Cada categoría se asigna a una sola tarjeta. Repartir una categoría entre dos para exprimir topes no se propone.
- El banco puede medir topes por fecha de corte y redondear puntos; aquí se usa el mes calendario y no se redondea.
- La compra mínima y el gasto para evitar la anualidad cuentan todas las compras; algunos bancos excluyen meses sin intereses o ciertos giros.
- Con más de tres tarjetas en uso no se prueban todas las combinaciones posibles.
- El gasto de tarjetas archivadas no se toma en cuenta.
- Los beneficios repetidos se reconocen por su nombre: si dos tarjetas llaman distinto al mismo beneficio, se cuentan los dos.
- La aprobación, la línea de crédito y la tasa asignada las decide el banco.
- Cancelar y contratar puede afectar el historial crediticio; no se cuantifica.
- Un dispositivo que siga en la 2.0 abre los datos sin problema, pero no muestra esta sección. Conviene actualizar los dos.

## Corrección de la ganancia combinada
**Qué fallaba.** Al llenar una misma cuenta con dinero de dos bloques, la ganancia sumada salía hasta 4% alta. Era en rendimientos de cuentas, no en recompensas de tarjetas.

**Causa raíz.** Cada parte del dinero se calculaba como si la cuenta estuviera vacía. El tope se recortaba, pero los intereses que lo rebasan no: cada parte capitalizaba por separado dentro de su propio espacio.

**Solución.** `earn` recibe lo que ya hay en ese lugar (`held`) y devuelve lo que gana todo junto menos lo que ya ganaba sin ese monto. La suma de las partes siempre da el total real. Ejemplo ficticio: $110,000 + $110,000 al 10% con tope de $220,000 dan $22,000; antes decía $22,567.

**El mismo origen en otros cálculos**
| Dónde | Efecto | Estado |
|---|---|---|
| Comparador de instrumentos y su reparto | Ofrecía la tasa completa de una cuenta tuya que ya estaba llena. También está en la 2.0 publicada | Corregido |
| Cuenta de débito con tope | Ignoraba el resto del saldo, que también ocupa el tope | Corregido |
| Saldo mínimo de un instrumento | No contaba lo que ya tienes ahí | Corregido |
| Lista "Ahorro con rendimiento" | Mostraba intereses sobre todo el saldo aunque hubiera tope. También está en la 2.0 publicada | Corregido |
| Combinación de tarjetas | Un beneficio repetido en dos tarjetas se sumaba dos veces | Corregido |
| Recompensas, topes por categoría y anualidades | Cada tarjeta se calcula con todo su gasto junto | Sin error |
| Simulador de movimientos, decisiones, capital de referencia | Ya usaban el saldo completo | Sin error |

## Vigencia por dato
- La anualidad y las recompensas tienen **cada una su fecha**. Cargar solo una no vuelve reciente a la otra.
- El comparativo de Banxico se puede consultar siempre, con su fecha y la leyenda "Consulta histórica" cuando pasa de 90 días. El límite no se amplió.
- Con datos vencidos, propios o de las alternativas, la app no concluye. Dice "Podría convenirte, pero primero confirma los datos" o "Con lo registrado no conviene cambiar, pero hay datos por confirmar", y enlista cuáles.
- La cifra de oportunidades de la pantalla principal solo usa tasas vigentes.
- Al renovar una tarjeta se guardan sus condiciones anteriores para consulta. No entran a ningún cálculo.

## Revisión independiente
Otro agente recalculó todo sin usar estas pruebas: 20,000 tarjetas y casi 2,000 comparaciones al azar contra su propia implementación. La aritmética coincidió; encontró 16 defectos de criterio, captura y presentación, tres graves. Todos están corregidos, con regresiones en `tests/revision-n1.test.mjs`. Una segunda ronda confirmó los arreglos, cubrió límite por institución, alertas, saldo mínimo de 90 días y restauración, y señaló siete detalles menores: seis corregidos y uno documentado en los límites.

### Revisión final de los cálculos corregidos
Otro agente escribió su propio cálculo día por día y lo comparó con la app: 2,100 situaciones al azar en cuentas (diferencia máxima, 2.5 centavos), 7,039 comparaciones y 1,961 repartos. Sin violaciones de seguro, topes ni conservación del dinero. Encontró fallas en lo que rodea al cálculo, ya corregidas:
- Un texto viejo podía sobrescribir datos nuevos del otro grupo, y uno incompleto volvía reciente lo que no mencionaba. Ahora solo renueva la fecha si trae todas las condiciones que ya tenías; la vista previa dice cuáles faltan.
- Un beneficio repetido en dos tarjetas que no usas podía dar un falso "No cambies nada".
- Una tarjeta útil solo por sus beneficios no se proponía.
- Sin el dato de ISR, o con una fecha futura, se concluía de más.
- El comparador medía tu mínimo mensual contra la ganancia de todo el año.
- "Rendimiento real" de la lista de ahorro ignoraba el tope.

Tras corregir, 1,800 situaciones de tarjetas y 800 de cuentas volvieron a pasar sin ningún plan sobrestimado ni subestimado.

**Límites que quedan**
- Al terminar una promoción, no se sabe si el tope sigue para la tasa normal. Antes de que termine se supone que sí; ya terminada, que no. Falta capturarlo del folleto.
- El aviso de proteger dinero sin seguro se mantiene firme aunque la categoría de la CNBV sea antigua: es el lado prudente. Los datos por confirmar aparecen debajo.

## Pruebas
`tests/tarjetas.test.mjs`, `tests/cuentas.test.mjs`, `tests/catalogo.test.mjs` y `tests/cierre-n1.test.mjs`, además de las suites anteriores.
