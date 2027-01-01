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

Las que escriben se llaman aparte y a propósito: `precios.anota`, `precios.corrige`, `norte.inicia`, `norte.recomienda`, `norte.decide`, `norte.procesa`.

## Reglas de cálculo

- **Siempre se cumple:** cambio = resultado + flujos. `residuo` lo comprueba.
- **Resultado** = precio + dólar + intereses + dividendos − retenciones − comisiones − impuestos registrados. Los aportes, ingresos, gastos y altas son flujos, no rendimiento.
- **Precio y dólar:** cada tramo entre operaciones se separa así: cantidad × precio anterior × cambio del dólar, y cantidad × cambio del precio × dólar nuevo.
- **Cantidades dudosas** (cobros idénticos, ventas sin compra): no se borran ni se cuentan como ganancia; van a `porAclarar`. Si eran dos operaciones reales, se confirma con `otra: true` y cuentan.
- **Porcentajes:** `simple` es una aproximación con el capital promedio. `tiempo` mide la inversión y necesita precios en cada fecha con aportes. `dinero` mide tu experiencia; si hay más de una tasa posible, da `null`. Solo se anualiza con un año o más.
- **Empresas dentro de ETFs:** el dinero del ETF se reparte, no se suma otra vez. Lo desconocido aparece en `sinDetalle` y en el máximo posible.
- **Caídas simuladas:** son supuestos de quien pregunta, no pronósticos.

## Portafolio Norte

1. `inicia` congela posiciones, precios y efectivo. Las tres carteras parten de ahí.
2. `recomienda` registra con la fecha de hoy, el precio visto, la razón y la vigencia. No acepta otra fecha.
3. `procesa` usa el primer precio **posterior** al día de la recomendación y lo congela. Si no hay dinero, títulos o precio, lo registra como imposible o vencida, con lo que faltó.
4. `decide` guarda si se aceptó o se rechazó. Norte sigue todas las ejecutables; la decisión solo sirve para evaluar después.
5. Los aportes y retiros reales entran igual en las tres. Por omisión el aporte se queda en efectivo; también puede repartirse en proporción. Un retiro usa pesos, luego dólares y al final vende parejo.

Si cambia el punto de partida o los flujos no coinciden, la comparación se declara no comparable. Las huellas detectan cambios y borrados; no son una firma: quien controle todo el archivo y el reloj podría rehacer la cadena.

## Laboratorio

Registro propio (`nuevo()`), separado de los datos y de Norte. Cada experimento fija capital, regla con versión y huella, costos, instrumentos, aportes y una hipótesis antes de correr. La regla solo ve precios hasta ese día. Lo fallido, lo descartado y cada repetición se conservan y se cuentan al comparar. Las tres reglas incluidas son ejemplos para probar el motor, no estrategias.

## Datos nuevos

Todo se agrega; nada existente cambia de forma. Las versiones 2.3, 2.4 y 2.5 conservan estos datos sin entenderlos.

- `wealth.cfg['px:CLAVE:AAAA-MM']`: cierre del mes. `px:$:AAAA-MM`: el del dólar.
- `wealth.cfg['pxr:CLAVE']`: los últimos 12 días con precio.
- `wealth.journal`: tipos `norte_inicio`, `norte_recomendacion`, `norte_decision`, `norte_ejecucion`.
- `assets[CLAVE].pais`: opcional. Hoy nadie lo escribe, así que el reparto por país dice "Sin dato".

## Limitaciones

- **Todavía no se guarda historial de precios.** La interfaz debe llamar `anota` cada vez que se guarda un precio. Hasta entonces hay pocos cierres y muchos periodos darán `null`.
- `norte.procesa` debe llamarse al guardar precios. Solo se conservan 12 días recientes; si se llama mucho después, usaría un cierre de mes posterior en lugar del primer precio disponible.
- No hay divisiones de títulos, fusiones ni préstamos. Un salto con forma de división se avisa. `apreciacion`, la evaluación de recomendaciones y el laboratorio no calculan con él; `rendimiento` y las tres carteras de Norte **sí calculan**, así que el aviso de `revision` debe mostrarse junto a esas cifras.
- Los dividendos de las simuladas salen de los que registraste. De lo que no tienes, faltan y se avisa.
- Las simuladas no ganan intereses por su efectivo y se ejecutan al precio guardado, sin efecto sobre el mercado.
- La composición de los ETFs se captura a mano y se usa la última registrada: no hay historial de composiciones.
- "Parecida" (misma cantidad, montos cercanos, hasta 3 días) solo avisa. No cambia cifras.
- El simulador de compra sobre una posición en dólares usa su valor en pesos.
- El laboratorio vive en memoria: falta decidir dónde guardarlo.
- Volatilidad: mínimo 20 cambios de precio en 60 días. Es un mínimo técnico, no una regla de inversión.

## Para conectarlo a la interfaz

1. Agregar los archivos de `js/motores/` a la lista de `sw.js` y cambiar `CACHE`.
2. Llamar `anota` y después `procesa` al guardar un precio o el dólar.
3. Mostrar `revision()` y un botón para confirmar que dos operaciones iguales son distintas.
4. Mostrar siempre `faltan` y `avisos` junto a la cifra.

Único cambio visible si se publicara así: con cobros idénticos sin aclarar, el dinero disponible baja y lo explica; y se rechazan las entradas imposibles de la primera tabla.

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
- 240 historias entre dispositivos por cada versión: 2.3, 2.4, 2.5 y esta.
