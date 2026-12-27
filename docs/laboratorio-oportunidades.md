# Laboratorio de oportunidades

Prototipo completo con datos ficticios, en la rama `laboratorio-oportunidades`. No está publicado, no se conecta a ningún proveedor, no guarda nada y no forma parte de la app.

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
| `dinero.js` | Radar de las finanzas propias; reutiliza los motores de cuentas, tarjetas y rendimientos |
| `registro.js` | Registro que solo crece, encadenado con huellas |
| `virtual.js` | Portafolio virtual; las posiciones las calcula N3 |
| `evaluacion.js` | Aciertos, errores, prueba del orden y observaciones |
| `mundo.js`, `persona.js`, `lectura.js` | Mercado, persona y lectura de informes ficticios |
| `pantalla.js` y `laboratorio.html` | Pantalla de prueba; no es el diseño definitivo |

## Cómo evita engañarse

- **Sin información futura.** Se alteraron todos los datos posteriores a cuatro fechas y el resultado no cambió en nada.
- **Entrada realista.** La compra virtual ocurre al cierre de la sesión siguiente, nunca al precio con el que se detectó.
- **Supervivencia.** Las empresas que quiebran o se venden siguen contando. Si no se sabe cuánto se recuperó, cuenta como pérdida total hasta confirmarlo.
- **Sin selección conveniente.** Se registran ideas, descartes y una muestra al azar que nadie elige. La suma de todas debe cuadrar.
- **Decisiones tardías.** Decidir después de 30 días no cuenta: ya se conocería el resultado.
- **Fechas fijas para concluir.** Entre una revisión y la siguiente el veredicto queda congelado.
- **Nada cambia solo.** Una regla nueva exige hipótesis escrita, 36 meses en paralelo, evidencia y autorización. El laboratorio no puede tocar los límites de riesgo.

## ¿El evaluador funciona?

Se crearon mundos donde se sabe de antemano si la calidad paga. Cada uno abarca cinco años con unas 90 empresas.

| Mundo | Dijo "aporta" | Dijo "resta" |
|---|---|---|
| Sin ventaja (200) | 5 | 1 |
| Ventaja chica (30): el mejor quinto rinde cerca de 4 puntos más al año | 8 | 0 |
| Ventaja media (30): cerca de 8 puntos más al año | 27 | 0 |
| Ventaja grande (30): cerca de 27 puntos más al año | 30 | 0 |

El error permitido era 5%; se obtuvo 3%. Se repite con `node tools/lab-orden.mjs`.

**Una ventaja realista, de 1 o 2 puntos al año, quizá no se distinga de la suerte ni en cinco años.** "No se sabe" será la respuesta más común, y es la correcta.

La prueba sobre las pocas ideas mostradas nunca detectó una ventaja en 40 mundos que sí la tenían (`node tools/lab-calibracion.mjs`). Se conserva solo como información.

### Defectos encontrados y corregidos

1. La primera prueba del orden comparaba lugares, no dinero, y premiaba a las acciones tranquilas. Daba 8% de falsas alarmas.
2. El veredicto se recalculaba a diario después de la primera revisión. Ahora se congela.
3. El escenario base heredaba el precio de hoy, así que "que baje el precio" nunca ayudaba.
4. Cifras imposibles producían resultados sin sentido. Ahora cuentan como dato faltante.
5. Una promoción por terminar salía dos veces, con los mismos pesos.

## Observaciones a la propuesta

| Idea | Problema | Alternativa usada |
|---|---|---|
| Buscar oportunidades a diario | Los reportes cambian cada tres meses; diario produce ruido y repeticiones | Revisión mensual para ideas nuevas; vencimientos propios al abrir |
| Comparar solo con S&P 500 y CETES | No separa habilidad de haber elegido un buen mercado | Se agrega una muestra al azar de las mismas fechas |
| Medir aciertos | Subir más que el índice una vez no prueba nada | Prueba del orden, con fechas fijas |
| Calcular ventajas competitivas | Los números solo dan indicios | Se exige una cita textual de un informe |
| IA integrada | Costo y riesgo de inventar | Paquete para copiar a tu asistente; las citas falsas se rechazan |
| Aprender de los resultados | Ajustar reglas con pocos casos las empeora | Solo observaciones; cambiar exige autorización |

**Lo más útil es el radar de tu dinero.** Sus resultados se pueden comprobar con un estado de cuenta y no dependen de predecir precios.

## Limitaciones

- Ningún adaptador se ha probado contra respuestas reales. El de reportes públicos (SEC) solo se probó con ejemplos hechos a mano.
- Bancos y aseguradoras se descartan: necesitan otras medidas. FIBRAS, ETF y empresas mexicanas tampoco se analizan.
- No hay datos de volumen; el tamaño de la empresa sustituye a la liquidez.
- Los impuestos y comisiones son estimaciones. Falta validarlos con un contador y confirmar la retención vigente.
- La historia gratuita de precios puede ser corta y puede omitir empresas que ya no cotizan. Sin ellas, cualquier prueba hacia atrás sale mejor de lo real.
- Las decisiones cambian qué ideas aparecen después, porque lo rechazado se calla. El orden no depende de eso.
- El registro ocupa unos 390 KB por año con 80 empresas. Con más, debe vivir aparte de los datos de la app.
- La lectura de informes es simulada: no se usó ninguna IA.

## Costos

$0. Con datos reales, los cálculos seguirían en el dispositivo y solo se pedirían reportes completos de las finalistas. Falta confirmar los límites gratuitos de cada proveedor antes de conectar.

## Orden recomendado

1. Llevar primero el **radar de tu dinero** a la app: no necesita proveedores.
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
