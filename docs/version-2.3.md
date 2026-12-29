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
- El reparto da por hecho que tus ingresos fijos llegan. Si uno falta, la cuenta de gastos puede quedar corta: el plan lo dice.
- Un plan aprobado y movido no marca solo tu fondo de emergencia; hay que decir qué cuenta lo guarda.
- Probado en Chromium con medidas de iPhone y Mac. Falta Safari en un iPhone real.

## Pruebas
`tests/{paso,conservado,cierre,limitaciones,anio}.test.mjs` y `tests/crecimiento-navegador.mjs`. `anio` simula 14 meses y compara cada semana contra un "banco" con sus propias sumas.
