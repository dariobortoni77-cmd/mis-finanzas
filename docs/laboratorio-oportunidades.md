# Laboratorio de oportunidades

Prototipo completo con datos ficticios, en la rama `radar-vigilancia`, que continúa a `laboratorio-oportunidades`. No está publicado, no se conecta a ningún proveedor, no guarda nada y no forma parte de la app.

## Resultado en corto

- El circuito completo funciona: detectar, explicar, decidir, medir y evaluar, con $0 mensuales.
- **Las reglas del radar son una propuesta sin validar.** Todo lo medido aquí viene de empresas inventadas: dice si las cuentas están bien, no si el radar gana dinero.
- Con tres ideas por revisión, los resultados del portafolio casi no dicen nada. En una prueba, cambiar solo las decisiones simuladas movió la ganancia de +21.6% a −0.5% en el mismo mercado.
- Por eso la prueba principal es si el radar **ordena bien a todas las empresas que revisa**, no si sus pocas ideas subieron.

## Qué hace cada pieza (`js/lab/`)

| Archivo | Función |
|---|---|
| `datos.js` | Vista de una fecha: solo deja ver lo que ya estaba publicado ese día |
| `reglas.js` | Todas las reglas, con su motivo y una huella por versión |
| `ficha.js` | Investigación: a favor, en contra, escenarios, fuentes, faltantes e incertidumbre |
| `radar.js` | Descarta, ordena y separa en hoy, vigilar y descartada |
| `vigilancia.js` | Vigilancia diaria, investigación con motivo, revisión semanal y evaluación trimestral |
| `clases.js`, `exposicion.js` | Criterios por tipo y exposición indirecta. Ver `cobertura-instrumentos.md` |
| `ia.js` | Privacidad, consumo y comprobación de una futura IA. Ver `ia-investigacion.md` |
| `cartera.js` | Seguimiento de inversiones que ya se tienen: razones, causas de movimientos, deterioro, concentración y postura |
| `cambios.js` | Probar y adoptar reglas; activar el radar |
| `registro.js` | Registro que solo crece, encadenado con huellas |
| `virtual.js` | Portafolio virtual; las posiciones las calcula N3 |
| `evaluacion.js` | Aciertos, errores, prueba del orden y observaciones |
| `mundo.js`, `ejemplos.js`, `lectura.js` | Mercado, instrumentos y lectura de informes ficticios |
| `pantalla.js` y `laboratorio.html` | Pantalla de prueba; no es el diseño definitivo |

## Descubrir y vigilar

| Capacidad | Qué hace | Lo que no hace |
|---|---|---|
| Empresas fuera de tu cartera | Marca cuáles no tienes ni traen tus ETFs, sin cambiar el orden del radar | No las sube de lugar por ser nuevas |
| Inversiones actuales | Las sigue a diario aunque el radar no las elegiría | No genera avisos sin motivo |
| Razones originales | Propone razones medibles al comprar; tú las confirmas. Un reporte malo pone la razón en duda; dos seguidos la rompen | No juzga razones que no confirmaste |
| Por qué se movió el precio | Separa lo **comprobado** (dividendos, splits), lo **estimado** (el mercado), lo **posible** (un reporte o noticia de esos días) y lo **sin explicar** | Nunca llama causa a una coincidencia de fechas |
| Deterioro del negocio | Exige tres reportes seguidos a peor | No usa el precio como señal de deterioro |
| Concentración y riesgos emergentes | Cuenta lo que hay dentro de los ETFs; nota caídas juntas de un sector | Sin límite aprobado por ti, no juzga |
| Postura simulada | Mantener, aumentar, reducir o reconsiderar, con motivos a favor y en contra | Nunca es una orden. Una caída sola no basta para reducir |
| Espera de un mejor precio | Guarda buenas empresas caras con el precio que las haría entrar, recalculado con cada reporte | No promete que llegue a ese precio |

**Las posturas tampoco están validadas.** Se registran con fecha para poder medirlas después.

## Cómo evita engañarse

- **Sin información futura.** Se alteraron todos los datos posteriores a cuatro fechas y el resultado no cambió en nada.
- **Entrada realista.** La compra virtual ocurre al cierre de la sesión siguiente, nunca al precio con el que se detectó.
- **Supervivencia.** Las empresas que quiebran o se venden siguen contando. Si no se sabe cuánto se recuperó, cuenta como pérdida total hasta confirmarlo.
- **Sin selección conveniente.** Se registran ideas, descartes y una muestra al azar que nadie elige. La suma de todas debe cuadrar.
- **Decisiones tardías.** Decidir después de 30 días no cuenta: ya se conocería el resultado.
- **Fechas fijas para concluir.** Entre una revisión y la siguiente el veredicto queda congelado.
- **Nada cambia solo.** Una regla nueva exige hipótesis escrita, su propia prueba de 36 meses desde hoy, ser mejor que la actual en las mismas fechas y autorización. El veredicto lo calcula el código. Cada propuesta extra hace más exigente la prueba.
- **La historia reconstruida no cuenta.** Cada anotación guarda el día real en que se escribió. Un laboratorio abierto con fecha pasada sirve para practicar, nunca para activar el radar.

## Ritmos

| Qué | Cuándo | Qué produce |
|---|---|---|
| Precios y acontecimientos de lo que se sigue | Cada día | Avisos, o "Sin novedades" |
| Investigación a fondo | Solo con motivo, máximo 3 al día | Qué cambió, a favor, en contra y qué falta |
| Oportunidades de todo el mercado | Cada semana | Empresas para el portafolio virtual, o ninguna |
| Desempeño del radar | Cada tres meses | Solo concluye en las fechas acordadas |

En dos mundos de tres años, 96% de los días terminó sin avisos y hubo unas 3 investigaciones al mes. La vigilancia no conoce el desempeño: con o sin evaluaciones da lo mismo.

**Modo experimental.** El radar no pide acciones ni muestra precios de compra. Se activa solo con datos reales, historia registrada el mismo día, prueba superada y autorización. Si deja de demostrarlo, vuelve a experimental.

## ¿El evaluador funciona?

Mundos inventados donde se sabe de antemano si el radar tiene mérito. Cada uno abarca cinco años y medio. Semillas nuevas, no usadas para ajustar nada, y reglas congeladas antes de medir.

**Sin ventaja: cuántas veces dijo por error que aporta.** Generador del revisor. Lo permitido por diseño es 1.25%.

| Mercado | Antes de corregir | Después |
|---|---|---|
| A la baja, sin quiebras | 18 de 300 (6%) | 3 de 200 (1.5%) |
| Al alza, sin quiebras | 1 de 300 | 2 de 200 (1%) |
| Mixto, sin quiebras | Sin medir | 1 de 100 (1%) |
| A la baja, con quiebras | 16 de 200 (8%) | 7 de 300 (2.3%) |
| Al alza, con quiebras | 1 de 200 | 8 de 300 (2.7%) |
| Mixto, con quiebras | 5 de 200 | 4 de 300 (1.3%) |

"Resta" por error bajó de 14 de 300 a 1 de 200 en el mercado al alza sin quiebras.

### Por qué sale más de lo permitido con quiebras

El 2.1% (19 de 900) estaba arriba del 1.25%. Se repitieron los mismos mundos cambiando una sola cosa: si el precio cae poco a poco antes de quebrar, o si la quiebra llega de golpe. Se compararon tres órdenes: el del radar, uno barajado cada vez y uno al azar que nunca cambia. 900 mundos por renglón; entre corchetes, el intervalo de 95%.

| Orden | Quiebra gradual | Quiebra repentina |
|---|---|---|
| Radar | 19 (2.1%) [1.3 a 3.3] | 7 (0.8%) [0.3 a 1.6] |
| Barajado cada vez | 7 (0.8%) [0.3 a 1.6] | 6 (0.7%) [0.2 a 1.4] |
| Al azar, pero fijo | 18 (2.0%) [1.2 a 3.1] | 11 (1.2%) [0.6 a 2.2] |

Hay dos causas, y no se pueden separar del todo:

1. **Parte no es falsa alarma.** Con quiebra gradual, el radar separa a las empresas en 0.45 puntos por trimestre (error 0.05): esquiva a las que ya vienen cayendo. Con quiebra repentina la diferencia es cero. En esos mundos sí tenía un mérito pequeño.
2. **Parte sí es un defecto.** Un orden al azar que no cambia no tiene mérito y aun así falla 2.0% de las veces. Una quiebra lenta afecta varios trimestres seguidos, y la prueba los cuenta como si fueran más independientes de lo que son.

**No se cambió ninguna regla.** Ajustar la prueba hasta que diera 1.25% la volvería buena solo para estos mundos inventados.

**Consecuencias:**
- Si algún día dice "aporta", el riesgo de que sea error debe leerse como cerca de 2 en 100, no 1.25. En el peor mercado medido, el intervalo llega a 5.6.
- Un "aporta" puede significar solo que evita empresas en caída, no que elige bien. Por eso debe leerse junto con las empresas que quebraron en el periodo.
- "Aporta" nunca activa nada solo: requiere tu autorización.
- Con datos reales no se sabe cuál de los dos tipos de quiebra domina.

**Con ventaja: cuántas veces la detectó.** Generador original, 40 mundos por renglón, con quiebras.

| Cuánto más rinde el mejor quinto que el promedio | La detectó |
|---|---|
| Sin ventaja puesta | 1 de 40 |
| Cerca de 5 puntos al año | 14 de 40 |
| Cerca de 10 puntos al año | 32 de 40 |
| Cerca de 26 puntos al año | 40 de 40 |

**El límite importante:** cuántos años harían falta para detectar una ventaja 8 de cada 10 veces, estimados por el revisor antes de las correcciones.

| Ventaja al año | Con 80 empresas | Con 500 empresas |
|---|---|---|
| 1 punto | 660 a 800 | 105 a 110 |
| 2 puntos | 165 a 200 | 27 a 28 |
| 4 puntos | 42 a 51 | 7 a 8 |

Una ventaja realista casi seguro **nunca** se podrá confirmar. "No se sabe" será la respuesta normal. Por eso el radar sirve para investigar y vigilar, no para prometer que le ganará al mercado.

La detección se repite con `node tools/lab-orden.mjs 40 0.1 810070 1`. Todo depende de cómo se inventaron los mercados: prueba que las cuentas son correctas, no que el radar gane dinero.

### Defectos encontrados y corregidos

1. La primera prueba del orden comparaba lugares, no dinero, y premiaba a las acciones tranquilas. Daba 8% de falsas alarmas.
2. El veredicto se recalculaba a diario después de la primera revisión. Ahora se congela.
3. El escenario base heredaba el precio de hoy, así que "que baje el precio" nunca ayudaba.
4. Cifras imposibles producían resultados sin sentido. Ahora cuentan como dato faltante.
5. Una promoción por terminar salía dos veces, con los mismos pesos.

### Revisión independiente

Otro agente, con su propio generador de mercados, encontró 13 puntos. Las reglas se congelaron (commit `e776bd8`) antes de medir de nuevo.

| Hallazgo | Estado |
|---|---|
| **Crítico:** el radar prefiere acciones tranquilas; un mercado a la baja lo hacía parecer hábil | Corregido: se descuenta el movimiento del mercado |
| **Crítico:** se podía abrir un laboratorio con fecha pasada, elegir la mejor o escribir el veredicto a mano | Corregido |
| El impuesto favorecía a las tranquilas | Corregido: el orden se mide antes del impuesto a la ganancia |
| "Al azar en las mismas fechas" no era cierto | Corregido: se compara el mismo día |
| Un proveedor atrasado contaba como quiebra | Corregido; si un caso sin precio final decide el veredicto, no hay veredicto |
| Comparaba dólares contra CETES y omitía el efectivo generado | Corregido; falta la tasa en dólares del proveedor |
| Se perdían períodos por contar 91 días | Corregido: 89 |
| Casi no puede detectar ventajas realistas | **Es un límite, no un error.** Ver la tabla |
| Quiebras graduales pueden subir la falsa alarma de un orden fijo a 5% | Medido: 2.0%. Queda como límite conocido; ver arriba |
| El S&P 500 virtual no paga el impuesto final; dos cálculos de CETES difieren un poco | Pendiente: afecta la gráfica, no el veredicto |
| Dos reglas casi nunca se usaron en los mundos inventados | Pendiente |

## Observaciones a la propuesta

| Idea | Problema | Alternativa usada |
|---|---|---|
| Buscar oportunidades a diario | Los reportes cambian cada tres meses; diario produce ruido y repeticiones | Vigilancia diaria sin recomendaciones; ideas nuevas una vez por semana |
| Comparar solo con S&P 500 y CETES | No separa habilidad de haber elegido un buen mercado | Se compara contra empresas al azar del mismo día |
| Medir aciertos | Subir más que el índice una vez no prueba nada | Prueba del orden, con fechas fijas |
| Calcular ventajas competitivas | Los números solo dan indicios | Se exige una cita textual de un informe |
| IA integrada | Costo y riesgo de inventar | Diseño integrado en `ia-investigacion.md`; copiar y pegar, solo provisional |
| Aprender de los resultados | Ajustar reglas con pocos casos las empeora | Solo observaciones; cambiar exige autorización |

**Lo más útil es Mi dinero, en la rama `mi-dinero`.** Sus resultados se pueden comprobar con un estado de cuenta y no dependen de predecir precios.

## Limitaciones

- Ningún adaptador se ha probado contra respuestas reales. El de reportes públicos (SEC) solo se probó con ejemplos hechos a mano.
- Bancos y aseguradoras se descartan: necesitan otras medidas. FIBRAs, ETFs y empresas mexicanas ya tienen criterios, pero sin datos reales.
- No hay datos de volumen; el tamaño de la empresa sustituye a la liquidez.
- Los impuestos y comisiones son estimaciones. Falta validarlos con un contador y confirmar la retención vigente.
- La historia gratuita de precios puede ser corta y puede omitir empresas que ya no cotizan. Sin ellas, cualquier prueba hacia atrás sale mejor de lo real.
- Las decisiones cambian qué ideas aparecen después, porque lo rechazado se calla. El orden no depende de eso.
- El registro ocupa unos 460 KB por año con 80 empresas. Con más, debe vivir aparte de los datos de la app.
- La lectura de informes es simulada: no se usó ninguna IA.

## Costos

$0. Con datos reales, los cálculos seguirían en el dispositivo y solo se pedirían reportes completos de las finalistas. Falta confirmar los límites gratuitos de cada proveedor antes de conectar.

## Orden recomendado

1. Llevar primero **Mi dinero** a la app: no necesita proveedores.
2. Cuando termine N2, probar los adaptadores con pocas empresas reales y comparar contra los reportes originales.
3. Empezar a registrar el radar de mercado en silencio, sin mostrar ideas, para que corra el tiempo de la prueba.
4. Mostrar ideas de mercado solo después, siempre como material de investigación.

## Pruebas

```bash
node tests/lab.test.mjs
```

```bash
node tests/lab-evaluacion.test.mjs
```

```bash
node tests/lab-vigilancia.test.mjs
```

```bash
node tests/lab-clases.test.mjs
```

```bash
node tests/lab-ia.test.mjs
```
