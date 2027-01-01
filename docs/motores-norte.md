# Motores de Norte

Rama `motores-norte`, sobre la versión 2.5 (`a44d16a`). **No está publicada ni integrada en `main`.** La interfaz publicada no carga ninguno de estos archivos. Todos los ejemplos y pruebas usan datos inventados.

## Qué había, qué se amplió y qué es nuevo

| Tema | Ya existía y se reutiliza | Se amplió | Nuevo |
|---|---|---|---|
| Contabilidad | `core.js`: saldos, posiciones, costo promedio, ventas que no cuadran | Cobros idénticos, fechas imposibles, montos infinitos, una inversión en dos monedas | |
| Dinero disponible | `rendimientos.js` | Resta cobros idénticos sin aclarar | |
| Precios | Solo el último precio y cierres semanales | La fusión entre dispositivos conoce los precios guardados | `motores/precios.js` |
| Revisión | Avisos sueltos | | `motores/revision.js` |
| Rendimientos | Total acumulado y puente semanal | | `motores/resultado.js` |
| Portafolio | Exposición y límites (`riesgo.js`), simulador (`decisiones.js`) | | `motores/portafolio.js` |
| Portafolio Norte | Diario con huellas (`diario.js`) | | `motores/simulada.js`, `motores/norte.js` |
| Laboratorio | El de Radar, en otra rama: mide ideas, no estrategias | | `motores/laboratorio.js` |
| Interfaz futura | | | `motores/consulta.js` |

Dependencias, de abajo hacia arriba: `core` → `precios` → `resultado` → `portafolio` → `simulada` → `norte` y `laboratorio` → `consulta`. Sin bibliotecas externas, sin red, sin almacenamiento propio.

## Cómo usarlo

```js
import { abre, PERIODOS, REPARTOS } from './motores/consulta.js';
const q = abre(s);            // s: el estado de la app. Se abre otra vez si cambia un movimiento o un precio
q.rendimiento('mes');         // { ok, datos, faltan: [texto], avisos: [texto] }
```

`ok: false` significa que falta algo; `faltan` lo dice en palabras. Las cifras que no se pueden calcular son `null`, **nunca cero**. Consultar no modifica nada.

| Pregunta | Función | Entrada | Salida principal |
|---|---|---|---|
| ¿Confío en las cifras? | `revision()` | | `resumen`, `lista` con nivel `bloquea`, `aparta` o `avisa` |
| ¿Dónde está cada cosa? | `separado()` | | institución, cuenta, inversión y moneda |
| ¿Qué meses tienen precio? | `cobertura()` | | `hay`, `faltan` por inversión |
| ¿Cuánto gané? | `rendimiento(p, cuentas)`, `periodos()` | clave de `PERIODOS` o `{ desde, hasta }` | `resultado`, `partes`, `flujos`, `realizada`, `noRealizada`, `pct` |
| ¿Por qué? | `contribucion(p)`, `porInversion(p)`, `porMoneda(p)` | | resultado y puntos por inversión |
| ¿Dónde? | `porCuenta(p)`, `porInstitucion(p)` | | lo mismo por grupo, con sus propios flujos |
| ¿Subió el instrumento? | `apreciacion(ticker, p)` | | en su moneda, por el dólar y en pesos |
| ¿Impuestos? | `impuestos(p, { ganancia, dividendos })` | tus tasas | registrados y estimados, separados |
| ¿Creció mi patrimonio? | `patrimonio(p)` | | `cambio` y `explica` |
| ¿Qué tengo? | `posiciones()`, `reparto(campo)` | un valor de `REPARTOS` | valor, costo, promedio, pesos |
| ¿Cuánto de cada empresa? | `exposicion()`, `diversificacion()` | | directo, indirecto, máximo posible |
| ¿Cuánto ha caído? | `riesgo(p)` | | volatilidad, caída máxima, recuperación |
| ¿Cuánto puedo usar? | `liquidez()` | | hoy, dólares, por vender, a plazo |
| ¿Y si compro, vendo o conservo? | `simula({ tipo, ticker, monto o qty, cuenta, comisionPct, tasa })` | | antes y después |
| ¿Y si cae? | `sacude({ mercado, dolar, porTicker, porTipo, porEmpresa })` | por cientos tuyos | pérdida y lo necesario para recuperarse |
| ¿Y si hubiera seguido a Norte? | `norte()` | | tres carteras, comparación, balance, integridad |

Las que escriben se llaman aparte y a propósito: `precios.anota`, `precios.observa`, `precios.corrige`, `norte.inicia`, `norte.recomienda`, `norte.decide`, `norte.procesa`, `norte.congela` y `norte.actualiza`, que junta anotar, ejecutar y evaluar.

`abre(s, { asOf })` responde como si fuera ese día: movimientos y precios de entonces, también en `separado`, `liquidez` y `simula`.

## Reglas de cálculo

- **Siempre se cumple:** cambio = resultado + flujos. `residuo` lo comprueba.
- **Resultado** = precio + dólar + intereses + dividendos − retenciones − comisiones − impuestos registrados. Los aportes, ingresos, gastos y altas son flujos, no rendimiento.
- **Precio y dólar:** cada tramo entre operaciones se separa así: cantidad × precio anterior × cambio del dólar, y cantidad × cambio del precio × dólar nuevo.
- **Cantidades dudosas** (cobros idénticos, ventas sin compra): no se borran ni se cuentan como ganancia; van a `porAclarar`. Si eran dos operaciones reales, se confirma con `otra: true` y cuentan.
- **Porcentajes:** `simple` es una aproximación con el capital promedio. `tiempo` mide la inversión y necesita precios en cada fecha con aportes. Lo que entra un día trabaja desde ese día y lo que sale, hasta ese día (también en `dinero`, la TIR: frente al commit `2cc87c9`, que contaba el aporte desde el final del día, puede cambiar algunas décimas de punto); un día con aporte se parte en dos, al precio en que se compró. Si eso cambió el resultado, `exacto` es `false` y `mismoDia` es `true`. `dinero` mide tu experiencia; si hay más de una tasa posible, da `null`. Solo se anualiza con un año o más.
- **Empresas dentro de ETFs:** el dinero del ETF se reparte, no se suma otra vez. Lo desconocido aparece en `sinDetalle` y en el máximo posible.
- **Volatilidad:** con precios de lunes a viernes se anualiza con 252 días; si también los hay en fin de semana, con 365. Perderlo todo es una caída de −100 %, no un dato faltante.
- **Dividendo por título:** se reparte entre los títulos con que empezó ese día. Lo comprado o vendido ese mismo día no cambia cuánto pagó cada uno.
- **Caídas simuladas:** son supuestos de quien pregunta, no pronósticos.

## Precios: cuándo fue y cuándo se supo

Cada precio lleva hasta cuatro fechas, y ninguna se deduce de otra:

| Campo | Qué es |
|---|---|
| `d` | el día al que corresponde el precio |
| `pub` | el día en que la fuente lo publicó, si lo dice |
| `disp` | el día en que se pudo obtener, si se sabe |
| `k` | el día en que Norte lo conoció. `observa` no lo recibe: siempre es hoy |

Siempre `d ≤ pub ≤ disp ≤ k`. Si no consta cuándo se conoció, queda marcado `dudoso`.

**Oficial y simulado van aparte.** Norte solo ejecuta con precios cuyo conocimiento consta, ya conocidos ese día y con sus fechas en orden (`P.oficial`). Un historial con `simulacion: true` supone que cada precio se supo a tiempo: es el de `tabla` y el de las series descargadas después. Todas las funciones de Norte lo rechazan y no escriben nada. Para eso está el laboratorio, con registro propio; su corrida dice `conocimiento: 'supuesto'`. La ejecución congela `fecha`, `publicado`, `disponible`, `conocido` y `fxConocido`, e `integridad` denuncia si alguno no cuadra.

- `corrige` cambia un solo día y guarda aparte lo que decía antes. No toca el cierre del mes ni los demás días, ni impide que entren cierres posteriores.
- `historial(s, { conocido })` devuelve lo que se sabía en una fecha. `v` trae todas las versiones de un día.
- Un precio escrito antes de su propia fecha no es evidencia.
- Lo que Norte recomendó conserva **todos sus días**, lo tengas o no, hasta 380 días después de que venza la recomendación. Lo que vendiste sigue guardando sus cierres de mes.
- `norte.precisa(s)` dice de qué falta un precio reciente, aunque nunca lo hayas comprado. `observa` guarda uno sin tocar los de la app.

## Saltos de precio: ¿caída o división?

Un cambio de 100 a 50 puede ser una pérdida o una división 2 a 1. De 100 a 52 también: la misma división con 4 % de subida. El precio solo no lo dice y Norte no adivina. `P.casos` compara cada precio con el siguiente y clasifica:

| Estado | Cuándo | Qué pasa |
|---|---|---|
| `porConfirmar` | cambió 1.35 veces o más (100 a 74, o al revés) con hasta 35 días entre los dos precios; o tiene forma casi exacta (±2 %) de 4 a 3 o 5 a 4, o su inversa, en hasta 7 días; o se confirmó una división que no cuadra con los precios | no se suma ni se congela; queda a la vista, contado, con `siReal`: cuánto sería si fue real |
| `mercado` | lo confirmaste, o no tiene esa forma | cuenta completo, gane o pierda. Si cambió 1.2 veces o más (100 a 83, o a 120) y nadie lo confirmó, lleva `revisar` y aparece en `porRevisar` |
| `division` | la confirmaste y cuadra con los precios | no es ganancia ni pérdida. `movimiento` dice cuánto cambió de verdad el precio, sin la división. Norte aún no ajusta títulos, así que ese tramo no se suma |

- `aclara(s, dev, { ticker, fecha, tipo, razon, fuente, motivo })` registra la confirmación en el diario. Exige la fuente. Solo vale para ese salto, y cambiar de opinión agrega otro registro. Ningún proveedor lo llama.
- `balance(s).fuera` dice cuántas operaciones no entraron, cuáles, por qué (`saltoPorConfirmar`, `division`, `sinPrecio`) y cuánto suman las pendientes si fueron reales. Cada grupo y cada plazo lleva también `excluidas`.
- `carteras`: con un salto pendiente la comparación es `provisional`; con una división confirmada no es comparable. Ninguna de las dos se congela.
- Si se confirma una división después de congelar, `plazos` y `cortes` dejan de usar esa evaluación y muestran la original.
- Subidas y caídas se tratan igual: dejar pendientes solo las caídas haría ver mejor a Norte.
- Quedan pendientes 3 a 2 con hasta 10 % de movimiento propio en contra de la división, y 2 a 1, 5 a 2, inversas (1 a 10) y mayores con hasta 30 %. Si el movimiento propio fue mayor, cuenta y se señala. Una confirmación acepta «3 a 2» o «3:2». Con dos divisiones entre los mismos precios se multiplican. Si el precio casi no cambió pese a una división grande confirmada, la serie ya venía ajustada y se mide normal.
- **Límites.** Por debajo de 1.2 veces el precio no da pista (6 a 5 o menor, o 5 a 4 compensada por el mercado): solo se sabe si se registra el aviso de la emisora. Un 4 a 3 o 5 a 4 con más de 2 % de movimiento o más de 7 días entre precios cuenta y se señala en `porRevisar`; también un cambio fuerte con más de 35 días. En una división confirmada muy pequeña no se distingue si la serie ya venía ajustada: se deja fuera.
- El costo: una caída real de 26 % o más entre dos precios queda pendiente hasta confirmarla. Se ve, con su monto, pero no suma.
- 1.35 y 1.2 veces, 35 y 7 días y ±2 % son criterios técnicos para preguntar, no reglas de inversión.

## Portafolio Norte

1. `inicia` congela posiciones, precios y efectivo. Las tres carteras parten de ahí. Empezar otra exige un motivo; la anterior se conserva, sus órdenes se siguen resolviendo y `historia` las muestra todas.
2. `recomienda` registra con la fecha de hoy, el precio visto, la razón y la vigencia. No acepta otra fecha.
3. `procesa` usa el primer precio **posterior** al día de la recomendación, en la moneda de la orden, **conocido después de ella y a más tardar 7 días después de su fecha**. Lo congela junto con el día en que se supo. Si no hay dinero, títulos o precio, lo registra como imposible o vencida, con el motivo.
4. `decide` guarda si se aceptó o se rechazó. Cuenta la **primera** decisión. Cambiar de opinión agrega otro registro y se avisa. Decidir más de 3 días después de la ejecución va a un grupo aparte, `tardias`: ya se veía el resultado.
5. Los aportes y retiros reales entran igual en las tres. Por omisión el aporte se queda en efectivo; si se reparte en proporción, usa el precio de ese día o el siguiente, nunca uno anterior. Un retiro usa pesos, luego dólares y al final vende parejo.

### ¿Norte lo hizo mejor o peor que tú?

`congela` guarda en el diario una evaluación a los **7, 30, 90 y 365 días** de cada recomendación ejecutable y de las tres carteras. El precio de ese día puede tener hasta 4, 5, 7 y 7 días de antigüedad; si no lo hay, no se evalúa. Se congela cuando ese día ya terminó.

| Campo | Qué dice |
|---|---|
| `resultado` | pesos frente a no hacer nada, ya con comisión de entrada |
| `tuyo` | lo que ganaste o perdiste con tus propias operaciones en esa inversión, desde esa recomendación hasta la siguiente de la misma. Ninguna operación cuenta en dos recomendaciones |
| `contraTi` | `resultado − tuyo`. Negativo: te fue mejor a ti |
| `hizo` | `nada`, `loMismo`, `loContrario` o `entróYSalió` |
| `faltanDividendos` | hubo un tramo en que no la tenías y no se sabe si pagó |

- `balance(s).plazos` lo resume por plazo y por decisión: todas, aceptadas, rechazadas, tardías y sin decidir.
- `cortes(s)` compara las tres carteras completas a los mismos plazos.
- **Nada cambia en silencio.** Consultar no altera una evaluación. Si después se corrige un precio, un dividendo o un movimiento, `congela` agrega otro registro con el resultado nuevo, el anterior y qué cambió. `plazos` muestra los dos.
- `comparacion.sesgos` lista lo que impide una comparación pareja: dividendos desconocidos, impuestos que solo pagó la cartera real, operaciones por aclarar, costos, intereses o un punto de partida que cambió. Con alguno, una diferencia pequeña no demuestra nada.
- `tuyo` compara una sola inversión; no dice qué hiciste con el resto del dinero. Para eso están las tres carteras.

Si los flujos no coinciden, la comparación se declara no comparable. Las huellas detectan cambios y borrados, y un sello por dispositivo detecta si falta su último registro. Seguir escribiendo no lo borra: el sello recuerda lo perdido hasta que otro dispositivo lo devuelva. No son una firma: quien controle todo el archivo y el reloj podría rehacerlo.

## Laboratorio

Registro propio (`nuevo()`), separado de los datos y de Norte. Cada experimento fija capital, regla con versión y huella, costos, instrumentos, aportes y una hipótesis antes de correr. La regla solo ve precios hasta ese día, y de cada uno la versión que ya se conocía. Lo fallido, lo descartado y cada repetición se conservan y se cuentan al comparar. Cada corrida se calcula dos veces y se repite la anterior: si con los mismos datos sale otra cosa, la regla depende de algo externo y queda como fallida. Al comparar se usa la corrida más larga, se avisa si hubo varias fechas finales y se aparta a quien no cubrió sus retiros. Las tres reglas incluidas son ejemplos para probar el motor, no estrategias.

## Datos nuevos

Todo se agrega; nada existente cambia de forma. Las versiones 2.3, 2.4 y 2.5 conservan estos datos sin entenderlos.

- `wealth.cfg['px:CLAVE:AAAA-MM']`: cierre del mes. `px:$:AAAA-MM`: el del dólar.
- `wealth.cfg['pxr:CLAVE']`: los últimos 12 días con precio.
- `wealth.cfg['pxd:CLAVE:AAAA-MM']`: todos los días de lo que Norte recomendó.
- `wealth.cfg['pxc:CLAVE:AAAA-MM-DD']`: la corrección de un día, con lo que decía antes.
- `wealth.cfg['pxf:CLAVE']`: el último precio que llegó con fecha futura, para no darlo por bueno después.
- `wealth.cfg['sello:DISPOSITIVO']`: último registro de Norte de ese dispositivo.
- `wealth.journal`: tipos `norte_inicio`, `norte_recomendacion`, `norte_decision`, `norte_ejecucion`, `norte_evaluacion`, `norte_evento`.
- Las filas de `pxr` y `pxd` pueden llevar al final publicación y disponibilidad.
- `assets[CLAVE].pais`: opcional. Hoy nadie lo escribe, así que el reparto por país dice "Sin dato".

## Limitaciones

- **El historial de precios ya tiene dónde guardarse, pero la app publicada todavía no lo llama** (`docs/historial-precios.md`). Hasta entonces hay pocos cierres y muchos periodos darán `null`.
- Portafolio Norte solo ejecuta con precios que están en el registro permanente o en el archivo del recolector. Los demás se ven y sirven para valuar.
- `norte.actualiza` debe llamarse al guardar precios. Un precio que se escribe más de 7 días después se conserva, pero ya no ejecuta órdenes.
- La app publicada solo pide precios de lo que tienes. Para evaluar lo que nunca compraste, la interfaz debe pedir también lo de `precisa`; sin esos precios la evaluación de ese plazo no existirá.
- Con 2 años de precios diarios, 10 inversiones y 100 recomendaciones, `actualiza` tarda unos 0.2 s y `norte()` unos 0.5 s en este equipo. En el iPhone falta medirlo.
- No se ajustan títulos por divisiones, ni hay fusiones ni préstamos. `apreciacion`, la evaluación de recomendaciones y el laboratorio no calculan con un salto sin aclarar; `rendimiento` y las tres carteras de Norte **sí calculan**, así que el aviso de `revision` debe mostrarse junto a esas cifras.
- Los dividendos de las simuladas salen de los que registraste. De lo que no tienes, faltan y se avisa.
- Las simuladas no pagan impuestos (se avisa), no ganan intereses por su efectivo y se ejecutan al precio guardado, sin efecto sobre el mercado.
- La composición de los ETFs se captura a mano y se usa la última registrada: no hay historial de composiciones.
- "Parecida" (misma cantidad, montos cercanos, hasta 3 días) solo avisa. No cambia cifras.
- El simulador de compra sobre una posición en dólares usa su valor en pesos.
- El laboratorio vive en memoria: falta decidir dónde guardarlo.
- Volatilidad: mínimo 20 cambios de precio en 60 días. Es un mínimo técnico, no una regla de inversión.

## Para conectarlo a la interfaz

1. Agregar los archivos de `js/motores/` a la lista de `sw.js` y cambiar `CACHE`.
2. Llamar `norte.actualiza` al abrir la app y al guardar un precio o el dólar, y pedir también los precios de `norte.precisa`.
3. Mostrar `revision()` y un botón para confirmar que dos operaciones iguales son distintas.
4. Mostrar siempre `faltan` y `avisos` junto a la cifra.

Único cambio visible si se publicara así: con cobros idénticos sin aclarar, el dinero disponible baja y lo explica; y se rechazan las entradas imposibles de la primera tabla.

## Auditoría independiente del commit `2cc87c9`

Los 20 hallazgos eran reales. Cada uno tiene su prueba en `tests/motores-auditoria.test.mjs`; todas fallan con el código anterior.

| Causa común | Hallazgos | Qué cambió |
|---|---|---|
| No se distinguía el día del precio del día en que se supo | A1, M4, B3, B4 | Fecha de conocimiento en cada precio; correcciones aparte; ejecución solo con precios a tiempo |
| Se contaba con las cantidades del final del día | A2, M2 | Dividendos según los títulos del inicio del día; el día de un aporte se parte en dos |
| Solo se guardaban precios de lo que tienes | A3 | Detalle diario de lo recomendado y cierres de lo vendido |
| Mandaba el último registro y no la historia | M3, B2, B7, B9 | Primera decisión, evaluaciones congeladas, todas las ediciones, corrida más larga y sello |
| La fecha de consulta no llegaba a todos lados | M5 | La app como estaba ese día |
| Una moneda tapaba a la otra | M1 | Precio buscado en la moneda de la orden |
| No se validaban las entradas | M7 | Comisiones, tasas y montos imposibles se rechazan |
| Diferencias entre carteras sin decirlo | M6, B1, B6 | Avisos y `sesgos` |
| Convenciones de cálculo | B5, B10 | Días hábiles; pérdida total |
| La huella no cubre variables externas | B8 | Cada corrida se repite y se compara |

El ataque al azar encontró uno más: un precio con fecha adelantada se daba por bueno al llegar ese día. También está corregido.

## Para el siguiente bloque

No se hizo porque excede estas correcciones:

- Ajustar títulos y costos cuando una división está confirmada; fusiones y cambios de clave.
- Una pantalla para aclarar saltos pendientes (`aclara`).
- Comparadores adicionales: índice, CETES, inflación.
- Dividendos de inversiones que no tienes, desde una fuente con fecha. El motor ya los acepta en `extra`.
- Impuestos en las carteras simuladas, con tus tasas.
- Pantallas para pedir precios de lo recomendado y para mostrar evaluación original y corregida.
- Historial de composiciones de ETFs.
- Dónde guardar el laboratorio.

## Pruebas

```bash
node --test tests/motores-*.test.mjs
```

```bash
node tests/mezcla-motores.test.mjs CARPETA_DE_UNA_VERSION_ANTERIOR
```

- Ejemplos de control: +450 / +400 / aporte de 2000; 11120; +1000 / −500.
- 1,500 historias al azar contra una contabilidad independiente, 300 de ellas dañadas a propósito.
- 120 años de Portafolio Norte contra otra cuenta; resolver día por día o al final da lo mismo.
- 240 historias entre dispositivos por cada versión: 2.3, 2.4, 2.5 y esta, ahora con correcciones, cambios de decisión y evaluaciones.
- `motores-saltos`: 27 pruebas de caídas, divisiones y fechas de conocimiento.
- 50 historias al azar que intentan colar precios viejos, tardíos o con fecha futura. Otra semilla: `SEMILLA=7`.
