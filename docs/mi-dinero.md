# Mi dinero (rama `mi-dinero`, sin publicar)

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

Pruebas: `tests/dinero.test.mjs`, 16, incluidas 150 situaciones al azar. Datos ficticios en `tests/apoyo/persona.mjs`.
