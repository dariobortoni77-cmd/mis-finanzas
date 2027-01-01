# Versión candidata 2.3

Rama `candidata-2.3`, desde la 2.2.1 publicada. **Sin publicar.** Todos los ejemplos y pruebas usan datos inventados.

## Qué incluye
| Función | Módulo |
|---|---|
| Opciones para tu dinero (motor de crecimiento) | `motor.js` |
| Ingresos pasivos | `pasivos.js` |
| Mi camino y proyecciones | `camino.js`, `tiempo.js` |
| Repartir un ingreso | `distribucion.js` |
| Confianza de datos, también en Mi dinero | `confianza.js`, `dinero.js` (`datosDe`) |
| Tu próximo mejor paso | `paso.js` |
| Ahorro que sí conservaste | `conservado.js` |
| Cierre de la semana | `cierre.js`, `cierre-datos.js` |
| Importar sin perder cargos idénticos | `importer.js` |

Sin conectar a la app: radar, proveedores, compresión, servicios externos, lectura de estados de cuenta (`conciliacion.js`, `estado-cuenta.js`, `lector-pdf.js`), `estrategia.js`, `simuladores.js`, `ingresos.js` y `uso.js`.

## Tu próximo mejor paso
Orden fijo: pago vencido, pago que vence en 7 días, deuda con intereses, riesgo o límite roto, dato que contradice tus cuentas, mejora con datos completos, repartir un ingreso, fondo de emergencia, cobro por aclarar, dato por confirmar. Dentro de cada escalón: más dinero neto al año, menos horas, menos tiempo atado.

- Una acción principal y hasta dos más.
- "Todo está en orden" exige saldos, movimientos recientes, ingresos, gastos indispensables y fondo definidos. Si falta algo, dice qué.
- Lo rechazado no vuelve en 90 días. Riesgos y datos se pueden posponer un mes, pero mientras tanto no se dice que todo está en orden. Pagos y deudas caras no se posponen.

## Ahorro que sí conservaste
El dinero no tiene nombre: si sacas de una cuenta con ahorro viejo y nuevo, no se sabe cuál salió. Por eso cada cifra tiene una lectura prudente y una amplia. Si coinciden es un dato; si no, se muestra el rango.

- Mover entre cuentas de ahorro o de ahorro a inversión no es ahorro nuevo.
- Volver a meter lo que sacaste en los 30 días anteriores es reponer (lectura prudente).
- "¿Te pido demasiado?" necesita cuatro planes de más de un mes. Nunca cambia límites.
- Los planes aprobados antes de esta versión no guardaban lo propuesto.

## Cierre de la semana
Empieza donde terminó el anterior. Al terminar guarda una foto de totales (`cierre:<fecha>` en la configuración) porque la app conserva solo el último precio de cada inversión. El cambio del patrimonio se explica renglón por renglón y suma exacto; lo registrado después con fecha vieja sale aparte.

- El primer cierre no puede comparar valores.
- Lo que se registra con precio en pesos lleva el efecto del dólar dentro del precio.

## Limitaciones financieras resueltas
- Deudas con intereses en la proyección cuando la tarjeta tiene saldo y tasa registrados. Sin tasa, se avisa.
- Sin ISR registrado no hay ingreso sostenible ni recomendación firme de mover dinero.
- Lo indispensable pagado con tarjeta ya no se aparta dos veces. Solo si pagas el total, la tarjeta tiene fechas y hay otro ingreso por llegar; si no, se reserva todo.
- Promoción vencida: se usa la tasa que quedó y se pide confirmarla. Sin tasa conocida cuenta 0% y se avisa.
- Ganancias por vender o en papel se muestran fuera del ingreso pasivo.
- Una distribución alta con pérdida de precio se señala como pérdida total.

## Límites conocidos
- Apartar 35 días protege poco más de un pago mensual atrasado: con retrasos de 15 días o más hay que usar el fondo o el ahorro. La app lo dice antes.
- Un plan aprobado y movido no marca solo tu fondo de emergencia; hay que decir qué cuenta lo guarda.
- Dos dispositivos pueden cambiar datos distintos de lo mismo sin pisarse (detalle en `docs/sincronizacion-campos.md`). Si los dos cambian el mismo dato, queda el más reciente y el otro se conserva para elegirlo. **Protege del todo cuando los dos dispositivos tengan esta versión**: actualiza el iPhone y la Mac el mismo día.
- Probado en Chromium con medidas de iPhone y Mac. Falta Safari en un iPhone real.

## Pruebas
`tests/{paso,conservado,cierre,limitaciones,anio}.test.mjs` y `tests/crecimiento-navegador.mjs`. `anio` simula 14 meses y compara cada semana contra un "banco" con sus propias sumas.

## Revisión independiente
Otro agente intentó demostrar que las recomendaciones se equivocan. Encontró 12 fallas reproducibles; todas quedaron corregidas y tienen su caso en `tests/revision-23.test.mjs`.

| Falla | Ahora |
|---|---|
| Una deuda cara sin compras recientes no aparecía y se proponía invertir | Va primero |
| Un ingreso recibido en ahorro y pasado a gastos contaba dos veces | Cuenta una |
| Lo cargado a tarjeta no se apartaba si se pagaba después de 35 días | Se mira hasta esa fecha de pago |
| Un compromiso lejano se ignoraba al repartir | Se aparta su parte y se nombra |
| Se ofrecía mover el dinero de la renta del día 1 | No se ofrece |
| El reparto invertía teniendo deuda vencida o con intereses | La deuda va antes que los objetivos |
| Archivar una tarjeta o cambiar sus fechas borraba el pago | El cobro conserva su monto y su fecha |
| Ocultar un riesgo daba "todo en orden" | Queda como pospuesto |
| Lo pendiente por revisar no impedía "todo en orden" | Lo impide |
| El cierre mostraba pagos con fecha falsa y ahorro ya hecho como pendiente | Usa la fecha real |
| Regresar un rendimiento contaba como ahorro nuevo; vender una inversión "borraba" ahorro | Se muestra un rango |
| Un ingreso con impuestos por aclarar daba un plan definitivo | Es provisional |

Archivar una tarjeta con deuda ya no se permite.

## Reparto responsable

`js/liquidez.js` separa cuatro cifras que nunca se suman:

| Cifra | Qué es |
|---|---|
| Existe | Saldo de las cuentas de gastos |
| Previsto | Ingresos fijos de los próximos 35 días. Los atrasados no cuentan |
| Hoy | Lo que existe, menos deuda, pagos, compromisos e indispensables de 35 días, con cero ingresos nuevos |
| Condicionado | Lo que cada ingreso previsto abriría si llega |

- El reparto, el motor, Mi dinero, las decisiones con riesgo y el próximo paso usan solo "Hoy".
- Una opción que se paga con ingresos futuros queda fuera como `condicionado`.
- Si faltan pagos por cubrir, el ahorro que haría falta (después del fondo) no se propone a plazo ni a riesgo.
- "Esta semana" nunca pasa de lo que ya hay.
- `pruebas()` calcula, día por día, retrasos de 7, 15, 30 y 60 días, la pérdida de cada fuente y un gasto inesperado: cuánto falta, desde cuándo, por qué y con qué se cubre.

`tests/liquidez.test.mjs` compara con sumas hechas aparte y sigue los planes 100 días en 96 casos inventados: ningún plan deja menos de 35 días cubiertos, y cuando la cuenta de gastos se vacía es porque no había dinero ni sin ahorrar, o lo ahorrado alcanza para cubrirlo.

## Última revisión independiente
Revisó el reparto responsable, la sincronización y su unión. Encontró 2 fallas graves, 6 medias y 5 menores. Las graves, las medias y tres menores quedaron corregidas, con su caso en `tests/revision-final-23.test.mjs` y en los casos 17 y 18 de `tests/sincronizacion-navegador.mjs`.

| Falla | Ahora |
|---|---|
| El dinero congelado a plazo contaba como disponible (también en la 2.2.1) | No cuenta. "Disponible" puede bajar si tienes una cuenta diaria a plazo |
| Un plan aprobado con la hoja abierta se perdía si llegaba una sincronización | Se guarda. Si tus datos cambiaron el plan, te lo muestra otra vez |
| Lo aprobado para un fondo que vive en la cuenta de gastos volvía a ofrecerse | Sigue apartado |
| A 95 días faltaban mensualidades sin intereses | Cuentan todas |
| Los ingresos de tu negocio o de otra cuenta pagaban tus gastos | Los del negocio no cuentan; los de otra cuenta tuya son respaldo desde que llegan |
| Un rendimiento se iba a disfrutar con pagos sin cubrir | Primero los pagos, y lo dice |
| Un gasto podía usar la renta del mes siguiente | Se aparta lo que vence antes de tu próximo ingreso |
| Editar la nota de un movimiento regresaba el monto cambiado en el otro dispositivo (también en la 2.2.1) | Lo que no tocaste se respeta |
| El ahorro que hace falta para pagos cabía en una inversión con riesgo | No cabe |
| No se avisaba el déficit si el ingreso cubría un compromiso | Se avisa |
| "Vendimos" se leía como gasto | Es una venta |

## Segunda y tercera vuelta de la revisión
El mismo revisor comprobó que cada caso falla con el código anterior y pasa con el nuevo, y volvió a buscar fallas. Todo quedó corregido, con su caso en `tests/revision-final-23b.test.mjs`, `tests/fechas-tarjeta.test.mjs` y los casos 19 y 20 de `tests/sincronizacion-navegador.mjs`.

| Falla | Desde | Ahora |
|---|---|---|
| Comprar a meses después del corte escondía lo que ya debías de ese corte: ni aviso ni vencido | 2.2.1 | Se sigue pidiendo completo y en su fecha |
| Al cambiar las fechas de una tarjeta, un pago abierto cambiaba de día, se callaba o aparecía como vencido sin serlo | 2.2.1 | Lo que ya cortó conserva su fecha; todas las pantallas leen `pagoTarjeta` |
| Con compras a meses, ese cambio desaparecía una mensualidad y subía "Disponible" | 2.2.1 | No desaparece ninguna |
| "No, de contado" no quitaba los meses | 2.2.1 | Los quita |
| Editar la nota de una operación en dólares o una posición regresaba lo que cambió el otro dispositivo | 2.2.1 | Lo que no tocaste se respeta |
| Lo aprobado para tu fondo se ofrecía otra vez, o pagar directo desde inversión no usaba lo apartado | 2.3 | Se cuenta una vez |
| Con meses irregulares o un gasto anual, "Mi camino" proyectaba el mes típico | 2.3 | Usa el promedio y lo dice |
| "Mi camino" no avisaba de inflación, precios o saldos vencidos | 2.3 | El resultado es provisional |

**Cambiar las fechas de una tarjeta.** La app pregunta si tu banco las cambió o si las habías escrito mal. Corregir cambia solo las fechas de hoy; los cambios anteriores del banco se quedan. Si vuelves a las fechas de antes, el último cambio se borra. El primer corte con fechas nuevas es el siguiente al día en que lo registras: confírmalo con tu estado de cuenta. Los cambios hechos con versiones anteriores no tienen historia.

**Sin corregir, a propósito:**
- Editar menos de cinco segundos después de restaurar, si el otro dispositivo tocó el mismo dato: queda el más reciente y no se avisa. Puede ser el monto de un fijo o un presupuesto, no un saldo ni un movimiento.
- Los dos borran el mismo movimiento y uno lo recupera: si el otro lo borró después, desaparece en los dos y el saldo cambia sin aviso. Se recupera de la copia automática o registrándolo otra vez. Los dos dispositivos siempre terminan iguales.
- Si te reembolsan completa una compra a meses, sus mensualidades futuras se siguen restando de la deuda y "Disponible" sale más alto (igual que en la 2.2.1). Mientras se corrige, cambia esa compra a "No, de contado".
- Dos dispositivos que importan el mismo estado de cuenta sin sincronizar antes pueden duplicar movimientos. Sincroniza antes de importar.
- Un plan ajustado a mano se recalcula si llega un cambio antes de aprobarlo. Lo avisa.
- Un plazo ya vencido no cuenta como disponible hasta que edites la cuenta.
- Las ventas registradas dentro de la cuenta de tu negocio cuentan como ingreso (igual que en la 2.2.1). Registra solo lo que te paga.

El revisor comprobó también estas correcciones y no encontró fallas nuevas.
