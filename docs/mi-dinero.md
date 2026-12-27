# Mi dinero (candidata 2.2, sin publicar)

Una sola lista con qué hacer hoy, qué vigilar y qué dejar igual. Sustituye a "Oportunidades de mejora", que repetía parte de lo mismo. Se abre desde Inversiones y desde Plan.

| Detecta | De dónde sale |
|---|---|
| Dinero sin rendir, mejores lugares, exceso sobre el seguro | `cuentas.js` |
| Efectivo sin rendir en la casa de bolsa | `dinero.js`, con los cálculos de `optimizador.js` |
| Tasas, requisitos y plazos por vencer | `optimizador.js` y las fechas de tus cuentas |
| Anualidades, intereses y comisiones | `tarjetas.js` y movimientos registrados |
| Concentración y límites rebasados | `optimizador.js` y `riesgo.js` |

## Beneficio
`rendimiento adicional − ISR adicional − costo de mover = neto del primer año`. El mensual es una doceava parte.

- Si falta un dato de impuestos, dice "antes de impuestos" y no pasa a la lista de hoy.
- El costo de mover lo escribes tú; mientras no exista aparece "No indicado".
- El total solo suma mejoras de hoy sobre dinero distinto y con datos vigentes. Comisiones, intereses y lo que empieza después van aparte.

## Qué muestra cada oportunidad
Beneficio mensual y anual, qué hacer, qué falta confirmar, qué pasa si no cambias nada, requisitos, riesgos y costos, qué perderías, lo que se supone, y origen y vigencia de cada dato.

| Etiqueta | Cuándo |
|---|---|
| Datos confirmados | Tasas y UDI vigentes, impuestos y costo conocidos, institución con categoría registrada, y marcaste que puedes abrirla. La tasa futura nunca es segura |
| Estimación | Se puede calcular, pero algo se supone o falta confirmar. Una cuenta o tarjeta nueva siempre pide confirmar que puedes abrirla |
| Falta información | Una tasa vencida o un dato ausente podría cambiar la conclusión. No entra al total |
| Aviso | Fecha o riesgo, sin beneficio calculado |

El total dice "podrías ganar" mientras quede algo por confirmar.

## Promociones que terminan
Solo espera el dinero que hoy gana la tasa promocional. Lo que está arriba de su tope y lo de otras cuentas se propone hoy, con un plan que se calcula aparte y no cuenta con ese dinero. El beneficio de esperar es el del año que empieza al día siguiente, y va fuera del total. Hoy tiene prioridad en cada lugar: si el destino ya se ocupó, pide un mínimo que no alcanzas o casi no deja nada, solo se avisa la fecha.

## Datos por confirmar
Si la mejor opción tiene un dato vencido y hay otra buena y vigente, propone la vigente y dice cuánto más dejaría confirmar la primera. Las que no considera por un requisito sin confirmar se nombran.

## Lo que respeta
- Fondo de emergencia, compromisos, metas y lo reservado: nunca a plazo ni en algo variable.
- Fondo de oportunidades: el efectivo apartado en la casa de bolsa no se mueve.
- Capital protegido: solo propone lugares con seguro de depósito, dentro de su tope, o con respaldo del gobierno.
- Límites aprobados: el máximo por institución y el efectivo mínimo valen para tus cuentas y para la casa de bolsa. Avisa si rebasaste uno. No los cambia.
- Cada consejo se sostiene solo: el espacio que liberaría otro cambio no se cuenta, porque quizá no lo hagas. Por eso el beneficio puede quedarse corto; aparece completo cuando registras el movimiento. El mínimo de un lugar tampoco se cumple con dinero que aún no llega.
- No mueve dinero. "No mostrar por ahora" solo guarda que viste el aviso; vuelve si cambia o a los 90 días.

## Límites
- Usa las tasas que registras. No descarga nada.
- El ISR es la retención estimada, no tu declaración anual.
- No sabe si tu casa de bolsa ya paga algo por el efectivo: lo advierte.
- No elige siempre el camino con menos transferencias: puede sugerir sacar dinero de una cuenta y meter otro ahí.
- Si registras una cuenta cuyo excedente gana más que la tasa principal (muy raro), el total puede variar un poco.

- El reparto no cuenta los CETES para tu máximo por institución, pero el panel de riesgo sí suma los que ya tienes registrados en una cuenta. Puede salir un aviso de más; nunca uno de menos.
- Si el dinero de hoy llena el lugar al que iría una promoción que termina, el aviso solo da la fecha.
- Con promociones de más de 100 días puede no sugerir aún el destino.
- Con varias cuentas y límites aprobados propone una buena opción, no siempre la mejor posible: no prueba todas las combinaciones. Lo que muestra sí es correcto.

## Pruebas
`tests/dinero.test.mjs`: 41, incluidas 150 situaciones al azar y los casos de la revisión independiente. Datos ficticios en `tests/apoyo/persona.mjs`.

## Revisión independiente
Otra sesión recalculó todo sin usar el código de la app. La primera versión no pasó: podía contar con espacio que no se había liberado, ignoraba dos límites en la casa de bolsa, una promoción detenía dinero de otras cuentas y ocultaba un segundo aviso de seguro. Se corrigió. En la segunda vuelta encontró que un mínimo podía cumplirse con dinero que aún no llegaba, que una opción vigente mala escondía una buena por confirmar, y que una transferencia se cobraba dos veces. En la tercera, que la corrección detenía dinero de más y que dos avisos juntos podían mandar el fondo de emergencia a plazo. En la cuarta, que los CETES contaban para tu máximo por institución y eso podía ocultar una mejora. Todo se corrigió y cada caso quedó como prueba.
