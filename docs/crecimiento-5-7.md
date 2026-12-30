# Estrategia, simuladores e ingresos (rama `crecimiento-5-7`)

Posterior a la 2.3 e independiente. No está en la candidata. Diseño provisional. Todas las pantallas están en Plan > Crecer mi patrimonio.

| Pantalla | Responde | Código |
|---|---|---|
| ¿Qué aceleraría más mi crecimiento? | Ganar más, ahorrar más, rendir más o pagar menos costos: cuánto suma cada una | `acelera.js` |
| Tus ingresos | De quién dependes, qué tan estables son, si crecen | `ingresos.js` |
| Estrategia de inversión | Qué mezcla quieres, cómo acercarte con dinero nuevo, cuándo revisar | `estrategia.js` |
| ¿Me lo puedo permitir? | Contado, meses, crédito, esperar o no comprar | `simuladores.js` |
| Evaluar un negocio | Escenarios contra dejar el dinero donde está | `simuladores.js` |
| Mi futuro y Prepararme para graduarme | Qué cambia cuando cambian tus ingresos y gastos | `simuladores.js` |

## ¿Qué aceleraría más mi crecimiento?
- Compara dinero al final de 1, 5, 10 o 20 años, con el mismo proyector de "Mi camino".
- **Impuestos:** si no escribes tu tasa sobre un ingreso nuevo, lo dice y no afirma que ganar más es mejor.
- **Tiempo:** el ingreso nuevo empieza cuando tú digas que lo lograrías.
- **Esfuerzo:** son las horas que tú escribes. Muestra pesos por hora; no inventa una calificación.
- **Riesgo:** rendir más usa primero lo que puedes comprobar (productos registrados). Más rendimiento que eso exige riesgo, y se dice.
- **Costos:** solo comisiones, anualidades e intereses que de verdad pagaste. No puede recortar más de lo que pagas.
- Con el mismo monto, ahorrar gana a ganar más, porque lo ahorrado no paga impuesto. Ganar más no tiene el tope de tus gastos.

## Reglas
- Los simuladores no guardan ni cambian saldos.
- "Puedes comprometer hoy" sale de `liquidez.js`: nunca incluye ingresos que no han llegado. Lo que dependa de ellos lleva la etiqueta "depende de ingresos que faltan".
- Sin porcentajes, tasas, sueldos ni fechas supuestos: los escribes tú o se dice que faltan.
- El simulador de negocios no lee ni cambia ningún negocio registrado.
- La caja de compra de Plan sigue como respuesta rápida; "Comparar formas de pago" abre "¿Me lo puedo permitir?" con el precio. Las dos parten de `insights.canIBuy`.

## Límites
- El rendimiento de hoy se aplica a todo el patrimonio junto.
- El ISR de bolsa y negocios depende de la tasa que escribas. No es asesoría fiscal.
- Probado en Chromium, no en un iPhone.
- Los ingresos y gastos futuros se dejan fijos en pesos; la app lo dice y enseña la cifra también en pesos de hoy.
- Las cifras a 10 y 20 años son cuentas con tus supuestos, no pronósticos.
- El impuesto anual sobre interés real no se calcula: se usa la retención.
- Dos empleadores registrados como "Sueldo" se ven como una sola fuente.

## Revisión independiente
Encontró 5 fallas graves y 9 medias en la primera versión. Cada una tiene su caso en `tests/revision-57.test.mjs`; todos fallan con el código anterior.

| Tema | Ahora |
|---|---|
| Déficit | Se compara lo que tendrías menos lo que faltaría |
| Graduación | Descuenta lo comprometido y lo que gastarás antes de graduarte |
| Datos que faltan o vencidos | Se dicen y el resultado no pasa de "estudiar" o "provisional" |
| Riesgo "Bajo" | Solo si todo tu dinero cabe en la opción garantizada y en su seguro |
| Ingresos irregulares y gastos anuales | Se usa el promedio |
| Fondo de emergencia, próximos pagos y deuda cara | Van antes que comprar, invertir a plazo o abrir un negocio |
| "Sí, pero ajustando" | Nunca con dinero que no ha llegado |
| Comisiones en "Todas a la vez" | Se cuentan una vez |
| Promociones | Cuentan solo mientras duran |
| Ventas dentro de la cuenta del negocio | No son tu ingreso |
| Pérdidas | "Mi futuro" incluye una baja severa; el negocio enseña su caso malo |

## Pruebas
`tests/revision-57.test.mjs`, `tests/acelera.test.mjs`, `tests/planes.test.mjs`, `tests/revision-crece.test.mjs` y `tests/crecimiento-navegador.mjs`.

## Segunda vuelta de la revisión

El revisor comprobó las correcciones y encontró 4 fallas nuevas y varios hallazgos a medias. Quedaron así, cada uno con su prueba en `tests/revision-57.test.mjs`:

- Graduación resta la tarjeta una sola vez, pide también lo que ya deberías para esa fecha y avisa si cuenta dinero de tus metas. Con ingresos irregulares usa el promedio.
- "Todas a la vez" suma las comisiones que cobra una cuenta, porque no están en tus gastos.
- "Mi camino" y "Mi futuro" parten del mismo ahorro: las ventas y gastos dentro del negocio no cuentan.
- Sin fondo de emergencia definido no hay "cómodamente" ni "prometedor".
- La comparación con dejar el dinero en la cuenta usa los días reales de la promoción y respeta el tope.
- El aviso sobre el pago del negocio explica cómo registrarlo sin cambiar los saldos.
- El negocio ya permite escribir cuánto capital recuperas al cerrar.

Límites: un saldo que nunca se comparó con el banco no genera aviso; no se probó en Safari ni en un iPhone.
