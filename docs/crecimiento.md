# Motor de crecimiento (rama `crecimiento-norte`)

Sin publicar. Parte de la 2.2.1. Todos los ejemplos y pruebas usan datos inventados.

| Bloque | Módulo | Qué hace |
|---|---|---|
| 1 | `js/motor.js` | Reúne oportunidades, descarta las que no caben y elige la mejor combinación sin usar un peso dos veces |
| 2 | `js/pasivos.js` | Separa cobrado, en papel, reinvertido, real y disponible; metas de ingreso mensual |
| 3 | `js/camino.js` | Proyecciones, metas, tres escenarios y qué adelanta o atrasa |
| 4 | `js/distribucion.js` | Propuesta para cada ingreso real |
| 5 | `js/estrategia.js` | Mezcla deseada, aportaciones para equilibrar sin vender, condiciones de revisión |
| 6 | `js/simuladores.js` | ¿Me lo puedo permitir?, negocio y mi futuro |
| 7 | `js/ingresos.js` | Estabilidad, dependencia, crecimiento y comparación de palancas |
| — | `js/tiempo.js` | Único proyector mes por mes; lo usan 2, 3, 6 y 7 |
| — | `js/crecimiento-ui.js` | Pantallas mínimas en Plan; sin cálculos |

Reutilizan `capas`, `dinero`, `reparto`, `decisiones`, `riesgo`, `rendimientos`, `optimizador` y `core`. "Mi camino" sustituye en esta rama a la vieja "Proyección de tu capital", que partía de 3,000 / 8% / 4% inventados.

## Reglas
- Todo es determinista y sin IA. Ninguna función de cálculo modifica el estado (se comprueba comparando el estado completo antes y después).
- Un beneficio desconocido es `null`, nunca cero. Lo que falta se dice y limita la conclusión.
- La app no propone porcentajes, tasas ni límites: los tomas de tus datos o los escribes.

## Cómo decide el motor
1. Protección primero (pagos vencidos, compromisos sin cubrir, fondo de emergencia, límites rotos). No compite en pesos.
2. Descarta lo que no cabe en dinero libre, rompe un límite, tiene datos bloqueados o deja menos que tu mínimo.
3. Entre lo demás busca la combinación con más beneficio neto. Es exacta hasta 16 oportunidades; el resto queda anotado como fuera.
4. Lo incierto se muestra aparte. Nunca se suma con lo seguro ni puede ser lo principal.
5. Si nada vale la pena, lo dice.

`renuncia` es lo mejor que habrías hecho con ese dinero; `ventaja`, lo que esa opción suma al mejor plan sin ella.

## Cómo reparte un ingreso
Mira los pagos y gastos indispensables de los próximos 35 días y los ingresos que llegan antes de cada fecha. Aparta la fracción más exigente: si haces lo mismo con los siguientes ingresos, ninguna fecha se queda corta. Lo que sobra va a tus objetivos en tu orden, según los pagos que quedan en el mes. Aprobar guarda `dist:<id>` en la configuración; no crea movimientos.

## Interfaces para otras ramas
- Oportunidad: `{ id, title, nature, uses: [{ pool: 'saldo:<cuenta>' | 'flujo:AAAA-MM', amt }], days, benefit: { gross, tax, cost, net, certainty }, needs, risk, effort, group }`.
- `recomienda(s, { extra, gate, prefs })`: `gate(needs, { asOf }) → { level: 'firme' | 'reserva' | 'bloqueada', why }`.
- `medir(s, propuesta, desde, hasta) → { net, cost, tax, how, why }`.
- `myMoney()` ahora también devuelve `moves: [{ from, to, amt }]`.
- Claves de configuración: `camino`, `pasivos`, `estrategia`, `ideas`, `horaValor`, `distImp`, `dist:<id>`.

## Límites conocidos
- El rendimiento de hoy se aplica a todo el patrimonio junto. Si cambia la mezcla, cambia el resultado.
- Los escenarios conservador y favorable salen de tus meses flojos y fuertes, no de probabilidades.
- El ISR sobre ganancias de bolsa y negocios solo se descuenta si escribes tu tasa.
- El motor no conoce promociones ni productos que no estén registrados.
- Probado en Chromium; falta Safari en iPhone.

## Revisión independiente
Otro agente repitió los cálculos con su propia implementación y encontró 11 errores comprobados, 3 decisiones discutibles y 6 fallas menores. Quedaron corregidos, con pruebas en `tests/revision-crece.test.mjs`, salvo el punto siguiente.

- **Decisión que se conserva:** si pagas tus gastos indispensables con tarjeta, el reparto aparta a la vez la deuda de hoy y lo que gastarás hasta tu siguiente ingreso. Es prudente, pero puede avisar que "faltaría" dinero aunque una parte se pague hasta el siguiente corte.
- **Dinero con destino:** `distribucion.enPie()` es la única fuente de lo aprobado y todavía sin mover. La usan el reparto, el motor y "¿Me lo puedo permitir?". Los planes vencen a los tres meses, lo de disfrutar a los 31 días y los impuestos solo al registrar su pago en una categoría que diga "impuesto", "SAT" o "ISR".
- **Deudas en la proyección:** se pagan con lo que entra después, sin intereses, porque la app no conoce esa tasa.
- **Aportar según tu estrategia:** sin saber qué instrumento comprarás se supone que podría valer cero. Por eso el monto puede ser menor que el del simulador para un ETF amplio.
