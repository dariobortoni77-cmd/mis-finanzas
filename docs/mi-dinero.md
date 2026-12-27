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
| Datos confirmados | Tasas vigentes, impuestos y costo conocidos, y marcaste que puedes abrirla. La tasa futura nunca es segura |
| Estimación | Se puede calcular, pero algo se supone o falta confirmar. Una cuenta o tarjeta nueva siempre pide confirmar que puedes abrirla |
| Falta información | Una tasa vencida o un dato ausente podría cambiar la conclusión. No entra al total |
| Aviso | Fecha o riesgo, sin beneficio calculado |

El total dice "podrías ganar" mientras quede algo por confirmar.

## Lo que respeta
- Fondo de emergencia, compromisos, metas y lo reservado: nunca a plazo ni en algo variable.
- Fondo de oportunidades: el efectivo apartado en la casa de bolsa no se mueve.
- Capital protegido: solo propone lugares con seguro de depósito, dentro de su tope, o con respaldo del gobierno.
- Límites aprobados: los usa y avisa si rebasaste uno. No los cambia.
- No mueve dinero. "No mostrar por ahora" solo guarda que viste el aviso; vuelve si cambia o a los 90 días.

## Límites
- Usa las tasas que registras. No descarga nada.
- El ISR es la retención estimada, no tu declaración anual.
- No sabe si tu casa de bolsa ya paga algo por el efectivo: lo advierte.

Pruebas: `tests/dinero.test.mjs`, 22, incluidas 150 situaciones al azar. Datos ficticios en `tests/apoyo/persona.mjs`.
