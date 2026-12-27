# Norte · Plan maestro

Fecha: 27 de diciembre de 2026. Punto de partida: versión 2.0 publicada y comprobada.
Este documento es investigación y planeación. No se programó, publicó ni contrató nada, y no se consultó ningún dato financiero real. Todos los ejemplos son ficticios.

**Cómo leer las afirmaciones**

| Marca | Significado |
|---|---|
| [M] | Medido en nuestras pruebas |
| [L] | Leído en la fuente oficial en esta revisión o en la fase 3 |
| [B] | Visto en resultados de búsqueda o prensa, sin abrir la fuente original |
| [E] | Estimación o cálculo mío |
| [NV] | No verificado; hay que comprobarlo antes de depender de ello |

Conversión usada: 19.96 pesos por dólar, la misma del documento anterior. Hay que recalcular con el tipo de cambio del día en que se decida un gasto.

## 1. Resumen

1. **Se puede construir gratis** casi todo lo que pides para Estados Unidos, CETES y divisas. Lo caro y difícil es México: acciones, FIBRAs y tasas de cuentas no tienen una fuente gratuita y completa con permiso claro.
2. **Lo primero debería ser lo último de tu lista:** cuentas y tarjetas (componente 12). Es el único con beneficio calculable de antemano, no necesita servidor y cuesta $0.
3. **El servidor queda decidido:** un Durable Object de Cloudflare en plan gratuito, que solo conoce datos públicos. Tu dinero nunca sale de tus dispositivos.
4. **El radar se construye como experimento medido, no como promesa.** La evidencia no permite asegurar que supere a un fondo indexado. El portafolio virtual existe para averiguarlo sin arriesgar dinero.
5. **"Aprender de resultados" no puede significar que el sistema cambie sus reglas solo.** Con pocas decisiones al año, eso sería aprender del azar. Aprenderá de errores de proceso, y cada cambio de regla llevará tu autorización.
6. **La IA entra al final y con un papel limitado:** leer documentos y buscar objeciones. Los números los calcula el código.
7. **Costo recomendado: $0 al mes** hasta tener radar y portafolio virtual funcionando. Después, IA opcional por unos $50 a $100 al mes [E].

## 2. Lo que cuestiono de la propuesta

| Propuesta | Problema | Lo que propongo |
|---|---|---|
| Un sistema que detecte oportunidades | Ningún método ni IA ha demostrado ganarle al mercado de forma confiable. Distinguir habilidad de suerte toma de 4 a 16 años (cálculo de la fase 3) | Radar que filtra y explica, siempre comparado contra "comprar el índice", CETES y no hacer nada |
| Aprendizaje basado en resultados | Con 20 reglas probadas hay 64% de probabilidad de que alguna parezca buena por azar | Reglas congeladas por versión; se evalúa el proceso, no se ajusta al último resultado |
| Actualización automática de todo | No hay API oficial para tasas de bancos y SOFIPOs, y las bolsas mexicanas restringen el uso de sus datos | Automático donde hay permiso; en el resto, captura guiada con fecha, enlace y aviso de vencimiento |
| Reportes diarios | Un informe diario invita a operar de más, y operar más reduce el rendimiento (Barber y Odean) | La investigación corre a diario, pero solo avisa si ocurrió algo que cambia una decisión. El reporte de fondo es semanal |
| Noticias relevantes para mi patrimonio | Un servidor que filtre "tus" noticias tendría que saber qué tienes | El servidor baja noticias de todo el universo; tu iPhone elige las tuyas |
| Asistente de IA que conozca mi situación | Una prueba de más de 10,000 respuestas encontró 57% incorrectas o incompletas [B]. Además implica enviar datos fuera | Las cuentas las hace el código; la IA explica. Empieza sin enviar nada |
| Doce componentes | Es mucho para mantener una sola persona | Fases con criterio de salida, y cada una útil aunque el proyecto se detenga ahí |

**Dónde está el valor económico.** Ejemplo ficticio con $100,000 sin rendimiento: en CETES a 28 días al 6.35% [L, subasta del 24 de diciembre] darían $6,350 al año, menos $680 de retención en 2027. Quedan **$5,670**, unos $1,790 por encima de una inflación de 3.88% (noviembre, [L]). Para obtener lo mismo de la *ventaja* de un radar sobre $100,000, tendría que ganarle al índice por 5.7 puntos al año, una ventaja muy difícil de sostener.

## 3. Mapa completo de funcionalidades

Estados: ✅ existe · 🟡 parcial o manual · ⬜ falta · ⛔ no recomendado

| Área | Funcionalidad | Hoy | Fase |
|---|---|---|---|
| Base | Cuentas, tarjetas, MSI, metas, gastos fijos, importar estados de cuenta | ✅ | — |
| Base | Sincronización cifrada, respaldo, recuperación | ✅ | — |
| Base | Asistente de preguntas por código ("¿puedo gastar…?") | ✅ | N8 lo amplía |
| Dinero | Capital protegido, disponible y distribuible; reparto de ingresos | ✅ | — |
| Dinero | Límites de riesgo aprobados por ti, capacidad y tolerancia | ✅ | — |
| Dinero | Comparador de renta fija con impuestos, topes y garantías | ✅ con captura manual | N1, N3 |
| Tarjetas | Fechas, pagos y MSI | ✅ | — |
| Tarjetas | Valor neto por tarjeta: anualidad, recompensas, costo real | ⬜ | N1 |
| Tarjetas | Qué tarjeta usar en cada compra | ⬜ | N1 |
| Cuentas | Dinero ocioso, topes vencidos, riesgo de institución | 🟡 | N1 |
| Portafolio | Posiciones, costo promedio, dividendos, ganancia cobrada | ✅ | — |
| Portafolio | Concentración por emisora, sector, moneda | ✅ con datos manuales | N3 |
| Portafolio | Rendimiento propio contra una referencia equivalente | 🟡 | N1, N3 |
| Portafolio | Impuesto estimado antes de vender; exposición dentro de ETF | 🟡 | N1, N5 |
| Datos | CETES, UDIS, inflación, dólar | ⬜ automático | N3 |
| Datos | Cierres de acciones y ETF de Estados Unidos | ⬜ | N3 |
| Datos | FIBRAs, acciones mexicanas y títulos del SIC | ⬜ | N3 (prueba) |
| Investigación | Estados financieros, métricas y ficha por empresa | ⬜ | N5 |
| Investigación | Ficha propia para FIBRAs y para ETF | ⬜ | N5 |
| Oportunidades | Simulador de decisión y opción "no hacer nada" | ✅ | — |
| Oportunidades | Radar diario con descartes explicados | ⬜ | N6 |
| Evaluación | Diario de decisiones inalterable, 8 plazos de revisión | ✅ | — |
| Evaluación | Portafolio virtual e historial de recomendaciones | ⬜ | N6 |
| Noticias | Documentos oficiales, calendario económico, prensa | ⬜ | N4, N7 |
| Avisos | Reporte semanal y mensual en la app | ⬜ | N4 |
| Avisos | Notificaciones en iPhone y aviso diario por excepción | ⬜ | N7 |
| IA | Lector y crítico de documentos públicos | ⬜ | N8 |
| IA | Conversación con resumen aprobado por ti | ⬜ | N8 |
| — | Operar en bolsa automáticamente | ⛔ | Nunca |
| — | Pedir contraseñas bancarias o leer tus cuentas con ellas | ⛔ | Nunca |
| — | Señales dentro del día | ⛔ por ahora | Experimento aparte |

## 4. Los doce componentes

### 4.1 Infraestructura

**Qué existe.** La app funciona sola en GitHub Pages. La prueba real en Cloudflare terminó y sus recursos se reportaron borrados.

**Qué falta.** El servicio definitivo, su clave de acceso, el respaldo y semanas de operación continua.

**Lo que decidió la prueba [M]**

| Diseño | CPU típica | CPU máxima | Veredicto |
|---|---|---|---|
| Worker con base D1 | 28 ms | 54.1 ms | Rechazado: rebasa los 10 ms permitidos |
| Durable Object, proceso nocturno completo | 43 ms | 126 ms | **Elegido**: su límite es 30 segundos |
| Durable Object, radar de 1,500 empresas | 298 a 341 ms | — | Cabe con holgura (solo 3 mediciones) |
| D1 en cuatro partes | 6 ms | 13.7 ms | Plan de respaldo |

**Cómo funcionaría**

```
Fuentes públicas ──> Durable Object (Cloudflare) ──> paquete diario completo ──> tu iPhone / Mac
 precios, tasas,      descarga, valida, calcula,      igual sin importar          aquí se cruza con
 reportes, noticias   guarda; no sabe quién eres      qué inversiones tengas      tu dinero
```

1. Un cron solo despierta al objeto. El objeto encadena sus pasos con alarmas propias, que se reintentan hasta 6 veces [L].
2. Cada paso es repetible: si corre dos veces, el resultado es el mismo. La documentación garantiza "al menos una vez", no "exactamente una" [L].
3. Los datos nuevos se publican solo si pasan validación completa; si no, sigue visible el paquete anterior.
4. La app muestra siempre la fecha del último cierre y avisa si está atrasado.
5. Solo tus dispositivos pueden leer el paquete, mediante una clave propia guardada cifrada en la app. Es necesario: los términos del proveedor prohíben compartir sus datos.

**Mejora de diseño por comprobar [E].** Cloudflare cobra y limita por *renglones*. Guardar un renglón por empresa y día exige unos 756,000 y más de 8 días de carga. Guardar **un renglón compacto por día de mercado** lo baja a unos 504. El límite por renglón es de 8 MB [L] y cada día ocuparía decenas de KB. La descarga seguiría tardando unas 1 h 40 min, por el límite de 5 consultas por minuto. Habría que volver a medir, porque la prueba usó el otro formato.

**Límites del plan gratuito que mandan en el diseño [L]:** 100,000 renglones escritos y 5 millones leídos al día, 5 GB, 50 consultas externas por ejecución y 5 crons por cuenta. **Si se agota la cuota diaria de renglones, los objetos no arrancan hasta las 00:00 UTC** (6 PM en Ciudad de México). Por eso el servicio llevará un contador propio y se detendrá antes del 70%.

**Respaldo.** Lo que no se puede volver a descargar es el historial de recomendaciones. Se copiaría a tu respaldo cifrado desde la app. Cloudflare ofrece además volver a cualquier punto de los últimos 30 días [L].

- **Costo:** $0. El plan de pago cuesta $5 USD (unos $100). Solo se justifica si pasa del 50% de alguna cuota durante una semana.
- **Limitaciones:** el plan gratuito puede cambiar. No se han probado la descarga real, el aviso real al iPhone ni semanas seguidas.
- **Riesgos:** hubo 2 cortes de conexión bajo sobrecarga intencional, uno sin causa conocida. Se cubren con reintentos.
- **Dependencias:** una clave nueva de Cloudflare con permisos mínimos y tu autorización.

### 4.2 Proveedores para México y Estados Unidos

**Qué existe.** Ninguno conectado. Hay términos leídos y proveedores descartados.

| Dato | Fuente recomendada | Costo | Estado |
|---|---|---|---|
| Cierres de EE. UU. | Massive, plan básico: 5 consultas/min, 2 años | $0 | Aprobado [L]; conviene confirmación escrita |
| Estados financieros de EE. UU. | SEC EDGAR: gratis, 10 consultas/s, reproducción permitida | $0 | Aprobado [L]; exige identificar al cliente |
| CETES, bonos, UDIBONOS, UDIS, inflación, dólar FIX | Banxico SIE | $0 con token | Aprobado [L]: autoriza reproducir y usar citando la fuente |
| Divisas de respaldo | Frankfurter | $0 | Aprobado como segunda opción |
| FIBRAs y acciones de México | EODHD gratuito: 20 consultas/día, 1 año | $0 | **Por probar** [NV] |
| Lo mismo, completo | EODHD de pago: más de 30 años | $19.99 USD (~$399) | Uso personal permitido, incluido guardar [L] |
| Comparativo de tarjetas | Banxico: PDF por nivel y límite de crédito | $0 | Utilizable [L] |
| Tasas de bancos y SOFIPOs | Página de cada institución, captura manual | $0 | No hay API oficial encontrada |
| Criptomonedas | CoinGecko | $0 | Pendiente: sus términos no se pudieron leer |
| Calendario de resultados | Finnhub, solo de apoyo | $0 | Obliga a borrar datos al terminar la suscripción [L] |

**Series de Banxico identificadas en su cuadro de subastas y de inflación [L]**

| Dato | Serie | Último valor |
|---|---|---|
| CETES 28 / 91 / 182 / 364 días | SF43936 / SF43939 / SF43942 / SF43945 | 6.35 / 6.50 / 6.70 / 7.03% (24 dic) |
| CETES 728 días | SF349785 | 7.78% (17 dic) |
| UDIBONOS 3 / 10 / 20 años, tasa real | SF61592 / SF43924 / SF46958 | 3.66 / 4.52 / 4.90% |
| Inflación mensual / anual | SP30577 / SP30578 | 0.78 / 3.88% (noviembre) |
| UDIS · dólar FIX · tasa objetivo | SP68257 · SF43718 · SF61745 | tasa objetivo 6.25% (17 dic) [B] |

Esto resuelve los identificadores que estaban pendientes.

**Hallazgo de costos.** El plan de fundamentales de EODHD ($59.99 USD) **no incluye precios de cierre** [L]. Tener ambos para México costaría $99.99 USD (~$1,996 al mes). Para cerca de 15 FIBRAs que reportan cuatro veces al año, no lo vale: conviene capturar sus reportes trimestrales.

**Descartados:** DataBursatil (sus propios términos dicen que sus datos no son para tomar decisiones de inversión [L]), Yahoo y herramientas que lo raspan, FRED (prohíbe guardar datos y usarlos con IA), FMP, Twelve Data, Alpha Vantage y Tiingo gratuito. BMV prohíbe extraer datos de su sitio.

- **Limitaciones:** dos años de precios no alcanzan para probar estrategias.
- **Riesgos:** un proveedor puede cambiar términos o cerrar. Cada fuente tendrá un adaptador reemplazable y una forma manual.
- **Dependencias:** cuentas gratuitas creadas por ti. Las claves se guardan en Cloudflare, nunca en el chat ni en la app.

### 4.3 Actualización automática

**Qué existe.** Precios manuales, tipo de cambio manual y comparador preparado para recibir tasas.
**Qué falta.** La conexión y la validación de datos.

| Instrumento | Frecuencia | Método |
|---|---|---|
| Acciones y ETF de EE. UU. | Cada cierre | Una consulta trae todo el mercado, unos 11,500 símbolos |
| Títulos del SIC | Cada cierre | Precio de EE. UU. × FIX, marcado como **aproximación** |
| FIBRAs y acciones mexicanas | Cada cierre si la prueba funciona | EODHD gratuito alcanza para 20 emisoras; si no, manual |
| CETES, bonos, UDIBONOS | Semanal | Banxico, resultado de subasta |
| UDIS y FIX / inflación | Diaria / al publicarse | Banxico |
| Fondos de inversión | Mensual | Manual desde el estado de cuenta |
| Cuentas y SOFIPOs | Al vencer la revisión | Manual con enlace y fecha |

**Validaciones:** saltos imposibles, divisiones de acciones, mercado cerrado, dato repetido, moneda equivocada y segunda fuente cuando exista. Ante la duda se conserva el dato anterior con aviso.

**Regla de saldos:** un precio nuevo cambia la *valuación*, nunca tus saldos, movimientos ni costo. Tu precio manual se conserva y puedes volver a él.

**Advertencia concreta.** El código de la página principal de cetesdirecto conserva, oculta a la vista, una lista vieja con CETES a un mes en 7.02%, cuando la subasta reciente fue de 6.35% [L]. Un programa que copiara la página la tomaría por vigente. Por eso las tasas saldrán de Banxico y no de leer páginas web.

- **Costo:** $0; hasta ~$399 al mes si México requiere el plan de pago.
- **Limitaciones:** solo cierres, no tiempo real, que además no aporta a decisiones de meses o años.
- **Riesgos:** un error silencioso contamina todo lo demás. Es el motivo de las validaciones.
- **Dependencias:** 4.1, 4.2 y permitir a la app conectarse a una sola dirección nueva.

### 4.4 Investigación y análisis fundamental

**Qué existe.** Reglas por tipo de instrumento definidas en documento y simulador de decisiones. No hay lectura de estados financieros.

**Cómo funcionaría.** Una ficha por empresa, con cada número ligado a su documento y fecha:

1. **Negocio y calidad:** ventas, márgenes, retorno sobre capital, flujo de efectivo y conversión de utilidad en efectivo.
2. **Solidez:** deuda, cobertura de intereses, vencimientos y dilución.
3. **Valuación:** múltiplos contra su historia y su sector, y un rango de escenarios. Nunca un "precio objetivo" único.
4. **Banderas:** cambios de auditor, correcciones contables, ingresos extraordinarios.
5. **El caso en contra:** qué tendría que pasar para perder dinero.
6. **Tu encaje:** duplicidad con tus ETF, concentración, moneda, impuestos y plazo. Se calcula en tu dispositivo.

| Instrumento | Lo que importa |
|---|---|
| Bancos y aseguradoras | Capital y morosidad; los múltiplos comunes engañan |
| FIBRAs | Flujo operativo ajustado, ocupación, deuda sobre activos, plazo de rentas, origen de la distribución |
| ETF | Comisión, réplica, liquidez, domicilio, impuestos y traslape |
| CETES y UDIBONOS | Tasa neta real, plazo y pérdida si vendes antes |

- **Fuentes:** SEC para Estados Unidos; reportes trimestrales públicos de cada emisora para México. Las bolsas los publican, incluso en formato XBRL en algunos casos [B], pero no hay permiso claro para extraerlos en masa.
- **Costo:** $0 en Estados Unidos. México, tiempo de captura: unas 15 FIBRAs cada trimestre.
- **Limitaciones:** las etiquetas contables cambian entre empresas; una parte quedará como "no comparable". Las posiciones de los ETF llegan con unos 60 días de atraso.
- **Riesgos:** la SEC propuso en mayo de 2026 permitir reportes semestrales en lugar de trimestrales [B]; no encontré regla final. El sistema debe tolerar ambos.
- **Dependencias:** 4.1 a 4.3.

### 4.5 Radar de oportunidades

**Qué existe.** El método diseñado: universo de unas 1,500 empresas, cuatro familias con peso igual (valor, calidad, tendencia y baja volatilidad) y exclusiones. Se probó el costo de cálculo, no su utilidad.

**Cómo funcionaría**

1. **Excluir:** poca liquidez, datos incompletos, deuda peligrosa, historia insuficiente.
2. **Ordenar** por las cuatro familias, dentro de cada sector.
3. **Investigar a fondo** solo los primeros lugares.
4. **Contrastar** con tus límites, en tu dispositivo.
5. **Concluir:** investigar más, vigilar, descartar o **nada que hacer**. Este último será el resultado más común.

Además revisará oportunidades sin bolsa, que suelen ser más seguras: tasa mejor para el mismo plazo, promoción por vencer, aportación pendiente o comisión evitable.

- **Fuentes:** Massive y SEC. No incluirá México hasta tener fundamentales confiables.
- **Costo:** $0.
- **Limitaciones:** el orden **no es una probabilidad de ganar** y se mostrará así. Con dos años de precios no se puede validar históricamente.
- **Riesgos:** convertir una lista en impulso de compra. Se conserva la espera de 7 días que ya tiene la app.
- **Dependencias:** 4.4 y 4.8, que deben arrancar el mismo día para no elegir después qué recordar.

### 4.6 Noticias relevantes

**Qué existe.** Nada.

| Nivel | Fuente | Uso |
|---|---|---|
| 1. Hechos oficiales | SEC (avisos de eventos relevantes), Banxico, INEGI, Reserva Federal | Pueden generar aviso |
| 2. Empresa | Comunicados de relación con inversionistas | Contexto, enlace y fecha |
| 3. Prensa | GDELT u otro agregador | Solo títulos y enlaces; nunca dispara una decisión |

**Cómo funcionaría.** El servidor clasifica por tipo de evento con reglas. Tu dispositivo cruza con tus posiciones. Solo se destaca lo que toca una tesis registrada, un límite, un vencimiento o un riesgo legal. Cada noticia responde: *¿cambia algo de lo que creíamos?* Si no, queda archivada.

- **Costo:** $0. Benzinga vía Massive cuesta $99 USD al mes: no se justifica.
- **Limitaciones:** GDELT aplica alrededor de una consulta cada 5 segundos [B] y sus términos vigentes están por revisar [NV]. La cobertura de FIBRAs será limitada y en parte manual.
- **Riesgos:** noticias falsas y textos que intenten manipular a la IA. Todo contenido externo se trata como dato, nunca como instrucción.
- **Dependencias:** 4.1; la IA de 4.10 es opcional.

### 4.7 Tus inversiones actuales y sus alternativas

**Qué existe.** Posiciones, costo promedio, dividendos, exposición por emisora, sector y moneda, límites, y ocho tipos de decisión simulables. Los datos de mercado son manuales.

**Qué falta.** Rendimiento ajustado por tus aportaciones, comparación contra una referencia equivalente, impuesto estimado antes de vender y exposición real dentro de los ETF.

**Cómo funcionaría.** Para cada posición, una revisión con cuatro salidas: mantener, vigilar, reducir o reemplazar. La alternativa se compara **después** de impuestos, comisiones y tipo de cambio.

> Ejemplo ficticio: vendes un ETF con $10,000 de ganancia para pasar a otro con comisión 0.30 puntos menor. Si el impuesto fuera de 10%, pagas $1,000 hoy. Sobre $50,000 ahorras $150 al año: casi 7 años para recuperarlo, sin contar el rendimiento del dinero pagado en impuestos. **Conclusión: dirigir las aportaciones nuevas al ETF barato, sin vender.**

- **Fuentes:** las tuyas, en tu dispositivo, más 4.3.
- **Costo:** $0.
- **Limitaciones:** sin historial completo de aportaciones, el rendimiento quedará "pendiente de determinar", como ya hace la app.
- **Riesgos:** los impuestos dependen de tu caso. Comprar extranjeras por SIC o directamente en Estados Unidos puede tributar distinto (sección 8).
- **Dependencias:** una parte puede hacerse ya (N1); el resto espera a 4.3.

### 4.8 Simulación, portafolio virtual y evaluación

**Qué existe.** Simulador de escenarios, diario encadenado que revela alteraciones y revisiones a ocho plazos.
**Qué falta.** El portafolio virtual y el registro automático de cada recomendación.

**Reglas para que no se engañe solo**

- Cada idea se congela al publicarse: fecha, versión de reglas, tesis y condición que la invalidaría.
- Entra al precio de **apertura del día siguiente**, con comisión, diferencial, impuestos estimados y tipo de cambio.
- Se guardan también las ideas **descartadas** y las empresas que desaparecen de la bolsa.
- Compite contra un ETF del S&P 500, CETES y "dejar todo como está", con el mismo dinero y las mismas fechas.
- Nada se borra. Las correcciones se agregan.

**Tres cosas que no hay que mezclar:** *prueba histórica* (débil con dos años), *portafolio virtual* (evidencia honesta, pero lenta) y *tus decisiones reales* (incluye tu comportamiento).

- **Fuentes:** precios de 4.3 y las propias recomendaciones.
- **Costo:** $0. Un mes de EODHD (~$399) permitiría una prueba histórica larga si algún día conviene.
- **Limitaciones:** incluso con una ventaja real de 3% al año, las ideas superan a la referencia solo 50.6% de las semanas. Un año **no** demuestra habilidad.
- **Riesgos:** reiniciar el portafolio cuando va mal. No habrá botón de reinicio, solo una versión nueva junto a la anterior.
- **Dependencias:** 4.3 y 4.5.

### 4.9 Aprendizaje sin sobreajuste

**Qué existe.** El diario separa calidad de decisión y resultado.

**Qué sí puede aprender**

| Pregunta | Muestra necesaria | Acción |
|---|---|---|
| ¿Los datos fueron correctos y a tiempo? | Días | Corregir la fuente |
| ¿Se respetó el proceso? | Pocas decisiones | Mostrarte el patrón |
| ¿Los riesgos avisados ocurrieron? | Decenas | Mejorar la lista de riesgos |
| ¿Las comisiones y precios supuestos eran reales? | Decenas | Ajustar supuestos |
| ¿Una regla aporta rendimiento? | Años | Solo proponer, nunca aplicar |

**Cómo se cambiaría una regla:** hipótesis escrita antes de mirar resultados → prueba en datos no usados → versión nueva en paralelo con la actual → conteo de cuántas variantes se intentaron → **tu autorización**. Como máximo una revisión al año, salvo error comprobado.

- **Costo:** $0. **Fuentes:** diario y portafolio virtual.
- **Limitaciones:** con tan pocos datos, "no se sabe" será una respuesta frecuente.
- **Riesgos:** sobreajuste, recordar solo aciertos y confundir un mercado al alza con habilidad.
- **Dependencias:** 4.8 funcionando al menos 12 meses para cualquier conclusión sobre rendimiento.

### 4.10 Asistente financiero con IA

**Qué existe.** Un asistente por código, privado, gratuito y sin conexión, para preguntas definidas.

| Nivel | Qué sale de tu dispositivo | Costo | Opinión |
|---|---|---|---|
| A. Código | Nada | $0 | Ampliarlo primero |
| A+. Resumen copiable | Lo que revises y pegues tú en el asistente que ya uses | $0 | **Primer paso recomendado con IA** |
| B. IA integrada | Un resumen en rangos y porcentajes, con vista previa y permiso cada vez | ~$3 a $66/mes [E] | Después, si A+ se queda corto |
| C. Acceso a todo | Movimientos y saldos | Similar | No recomendado |

**Dos IA separadas.** La *investigadora* trabaja en el servidor con documentos públicos y no sabe que existes. La *conversacional* recibe solo el resumen que apruebes. Nunca comparten información.

**Investigadora:** un modelo lee y cita; otro distinto intenta refutar sin conocer la conclusión; un verificador sin IA comprueba que cada cifra y cita exista en el documento. Si no pasa, no se muestra.

**Costo de la investigadora [E]**, con 43 fichas al mes, 30,000 fragmentos de texto (*tokens*) leídos y 3,000 escritos por modelo, noticias diarias y reporte semanal: unos $2.40 USD, o **$48 al mes**. Usa Haiku 5.5 como lector y Sonnet 5.6 como crítico, por lotes con 50% de descuento [L]. Con margen doble por razonamiento y reintentos: **~$96**.

- **Alternativa gratuita:** Workers AI incluye 10,000 unidades de cómputo al día y dice no usar tu contenido para entrenar [L]. Alcanza para clasificar noticias, no para todo el análisis.
- **Suscripción personal de IA:** no la usaría como motor de la app. Las reglas dirigen a quien desarrolla productos a una clave de API y no aclaran el caso estrictamente personal [L].
- **Limitaciones:** la IA se equivoca con el mismo tono seguro con que acierta. En preguntas complejas de impuestos la precisión reportada cayó a 12% [B].
- **Riesgos:** retención de datos del proveedor (por confirmar con cada uno antes del nivel B), manipulación por textos externos y exceso de confianza.
- **Dependencias:** 4.4 para la investigadora; tope de gasto prepagado, sin recarga automática.

### 4.11 Notificaciones y reportes

**Qué existe.** Avisos dentro de la app. No hay notificaciones en el iPhone.

| Reporte | Contenido | Cuándo |
|---|---|---|
| Diario | **Solo si hay algo:** pago, vencimiento, límite rebasado, evento grave o dato atrasado | Máximo uno al día |
| Semanal | Cambios, próximos eventos, revisión del radar, una pregunta por decidir o "nada que hacer" | Fin de semana, dentro de la app |
| Mensual | Patrimonio, rendimiento contra referencias, comisiones, inflación, disciplina, costo del sistema | Primeros días del mes |

**Dos caminos para avisar.** El iPhone solo recibe avisos web desde un servidor. Por eso los de *mercado* salen del servidor con texto genérico ("Hay una actualización en Norte"), sin montos ni nombres. Los *personales*, como fechas de pago, no pueden enviarse así sin que el servidor los conozca. Para esos conviene **exportar un calendario** que el iPhone avise por sí mismo.

- **Requisitos:** iOS 16.4 o posterior, app en pantalla de inicio y permiso dado al tocar un botón [L]. Si borras el icono, se pierde el permiso y también los datos locales [B]; el respaldo es indispensable.
- **Costo:** $0.
- **Limitaciones:** la entrega no está garantizada por la plataforma.
- **Riesgos:** exceso de avisos. Cada tipo se podrá apagar.
- **Dependencias:** 4.1. El permiso queda ligado a la dirección web: decidir el dominio **antes** de activarlas.

### 4.12 Cuentas, tarjetas y productos mexicanos

**Qué existe.** Comparador de ahorro y renta fija con topes, impuestos, plazo y garantía; control completo de fechas y MSI de tarjetas.

**Qué falta.** El valor de cada tarjeta, la recomendación por compra y el riesgo de institución.

**Tarjetas: cómo funcionaría**

`Valor anual = recompensas que de verdad usas − anualidad − intereses − comisiones`

- **Si pagas el total cada mes,** el CAT casi no importa; importan anualidad y recompensas.
- **Si dejas saldo,** ninguna recompensa compensa. En el comparativo de Banxico para límites de más de $15,000, el CAT va de 28.7% a 217.1% [L]. La recomendación será pagar antes que invertir.
- **MSI:** solo si la compra ya estaba planeada y el precio de contado es el mismo.
- **En cada compra:** la mejor tarjeta según categoría, tope mensual, fecha de corte y tu presupuesto. Nunca sugiere gastar para ganar puntos.

> Ejemplo ficticio: una tarjeta devuelve 1.5% con anualidad de $1,200; otra, 1% sin anualidad. La primera conviene solo si gastas más de **$240,000 al año** ($20,000 al mes) en ella.

**Cuentas: cómo funcionaría.** Repartir por capas: gasto del mes, emergencia, metas y excedente. Para cada opción se muestra tasa neta, tope, condición, fecha de fin, garantía y esfuerzo. Si cambiarse da menos de lo que consideres que vale la molestia, la respuesta será quedarse.

**Riesgo de SOFIPOs.** El seguro cubre 25,000 UDIS, contra 400,000 del IPAB en bancos. La morosidad del crédito al consumo de las SOFIPOs llegó a 10.63% en marzo de 2026 [B]. Se vigilará nivel de capital y morosidad, con captura trimestral desde la CNBV. No confirmé frecuencia ni formato de descarga [NV].

**Conexión directa con bancos.** No la recomiendo: las reglas mexicanas para compartir datos de transacciones seguían pendientes en las fuentes de 2026 [B], y las alternativas suelen requerir tus credenciales. Los estados de cuenta importados siguen siendo la vía segura.

- **Fuentes:** Banxico (tarjetas, datos a junio de 2026), CONDUSEF, contratos y páginas oficiales.
- **Costo:** $0.
- **Limitaciones:** las recompensas cambian y no tienen fuente estructurada. El comparativo no incluye tarjetas con 0.1% o menos de su segmento [L].
- **Riesgos:** solicitar varias tarjetas afecta tu historial. La app no recomendará contratar sin mostrar ese costo.
- **Dependencias:** ninguna. **Se puede empezar ya.**

## 5. Costos

| Escenario | Incluye | Al mes |
|---|---|---|
| **Base (recomendado)** | Cloudflare, Massive, SEC, Banxico, México manual o EODHD gratuito | **$0** |
| Con investigadora IA | Base + lector y crítico | $48 a $96 |
| Con IA y conversación | Anterior + nivel B, 60 conversaciones | $51 a $162 |
| Con México automático | Base + EODHD | ~$399 |
| Amplio | IA, conversación, EODHD, Cloudflare de pago | ~$550 a $660 |

Los costos de IA son cálculos míos a partir de precios oficiales; se medirán con uso real antes de fijar nada. Un dominio propio, si lo quieres, se paga por año y es aparte.

**¿Cuándo vale la pena pagar?** Propuse antes un límite de 0.25% anual de lo invertido. Es una referencia para decidir, no una regla impuesta:

| Gasto mensual | Inversión mínima para que sea 0.25% al año |
|---|---|
| $48 | $230,000 |
| $100 | $480,000 |
| $399 | $1.9 millones |
| $1,996 | $9.6 millones |

**Controles:** servicios sin tarjeta bancaria registrada mientras sea posible, saldo prepagado para IA, corte automático al llegar al tope y costo visible en el reporte mensual.

## 6. Fases

Los números de versión son tentativos. Cada fase termina con pruebas, revisión, tu comprobación y tu autorización para la siguiente.

| Fase | Resultado para ti | Componentes | Servidor | Costo |
|---|---|---|---|---|
| **N0** Decisiones | Plan aprobado, cuentas gratuitas, preguntas al contador | — | No | $0 |
| **N1** Dinero que ya tienes (2.1) | Valor de cada tarjeta, dinero ocioso, impuesto antes de vender | 12, parte de 7 | No | $0 |
| **N2** Cimientos | Servicio probado una semana con datos ficticios | 1 | Sí | $0 |
| **N3** Datos (2.2) | Precios, tasas y dólar actualizados solos | 2, 3, 7 | Sí | $0 |
| **N4** Reportes (2.3) | Reporte semanal y mensual, calendario | 11 | Sí | $0 |
| **N5** Investigación (2.4) | Fichas de empresas, ETF y FIBRAs | 4 | Sí | $0 |
| **N6** Radar y portafolio virtual (3.0) | Ideas registradas y medidas desde el primer día | 5, 8, 9 | Sí | $0 |
| **N7** Noticias y avisos (3.1) | Eventos oficiales y notificaciones | 6, 11 | Sí | $0 |
| **N8** IA (3.2) | Resumen copiable, investigadora, conversación | 10 | Sí | $0 a $162 |
| **N9** Juicio a 12 meses | Continuar, simplificar o apagar el radar | 9 | Sí | $0 |

N1 y N2 pueden avanzar en paralelo porque no se tocan.

**Criterios para pasar de fase**

| Fase | Sale solo si… |
|---|---|
| N1 | Los cálculos coinciden con casos hechos a mano y ningún saldo cambia sin tu permiso |
| N2 | 7 noches seguidas; como máximo un fallo, recuperado solo; menos de 5 s de CPU; restauración probada |
| N3 | 10 días de mercado sin errores contra una segunda fuente; funciona sin internet con el último dato |
| N4 | Cuatro reportes semanales que te hayan sido útiles; si no, se cambian |
| N5 | 20 empresas revisadas a mano contra sus documentos, sin cifras equivocadas |
| N6 | 8 semanas de observación **sin usarlo para invertir**; cada idea se puede reconstruir |
| N7 | Aviso real recibido en tu iPhone; máximo uno al día |
| N8 | Ninguna cifra sin respaldo en 30 fichas; gasto medido dentro del tope |
| N9 | Se evalúan proceso, errores, costo y utilidad. **Ganarle al índice en un año no será prueba suficiente** |

**Si hay que recortar:** N1, N2, N3 y N4 dan la mayor parte del beneficio práctico. N5 a N8 son mejoras.

El rediseño visual y el cambio de nombre a Norte quedan fuera. Conviene hacerlos juntos, después de N4 y antes de activar notificaciones, por el tema del dominio.

## 7. Privacidad y seguridad

1. El servidor no acepta datos personales: no existirá ninguna ruta que los reciba.
2. Tu dispositivo descarga **todo** el paquete, así que nadie deduce qué inversiones tienes.
3. Lo inevitable: Cloudflare ve tu dirección IP y la hora de conexión, y al activar avisos guarda un identificador de tu dispositivo.
4. Claves de proveedores solo en Cloudflare, con permisos mínimos y renovación.
5. El repositorio de datos sigue privado y separado; el servidor no tendrá acceso.
6. Ninguna función moverá dinero ni ejecutará compras.
7. Norte es para tu uso. Ofrecer recomendaciones a otras personas podría requerir registro como asesor ante la CNBV, y los términos de los datos prohíben compartirlos.

## 8. Impuestos por validar con un contador

- Retención sobre intereses: 0.90% del capital en 2026 y **0.68% en 2027**, publicada en noviembre de 2026 [B]. Es pago provisional, no necesariamente el impuesto final.
- Ganancias en BMV, BIVA y SIC: 10%. Compra directa con un intermediario de Estados Unidos: probablemente tarifa progresiva de hasta 35% [B], sin confirmación oficial encontrada.
- Dividendos de Estados Unidos, distribuciones de FIBRAs, criptomonedas y posible impuesto sucesorio estadounidense por encima de 60,000 USD.

Hasta confirmarlo, la app mostrará rangos y no un impuesto exacto.

## 9. Riesgos principales

| Riesgo | Señal de alerta | Respuesta |
|---|---|---|
| Confiar demasiado en el radar | Compras sin tesis o sin esperar | Espera de 7 días y uso en observación |
| Dato equivocado | Salto o diferencia entre fuentes | Se bloquea y se conserva el anterior |
| Un proveedor cambia o cobra | Error o nuevos términos | Adaptador reemplazable y modo manual |
| El proyecto exige demasiado mantenimiento | Más de una falla al mes que requiera intervención | Detener la siguiente fase y simplificar |
| Costo de IA fuera de control | 70% del tope | Corte automático |
| Pérdida del historial virtual | Copia con más de una semana | Copia cifrada en tu respaldo |

## 10. Decisiones que necesito de ti

**Antes de empezar**

| # | Decisión | Mi recomendación |
|---|---|---|
| 1 | ¿Aceptas empezar por cuentas y tarjetas (N1)? | Sí: beneficio más seguro y sin servicio externo |
| 2 | ¿Autorizas N2 en Cloudflare, gratis y una semana con datos ficticios? | Sí, en paralelo y con una clave nueva |
| 3 | ¿Qué debe lograr el radar? | Ayudarte a investigar mejor y a evitar errores; superar al índice sería un extra por demostrar |
| 4 | ¿Cuál es tu tope mensual de gasto? | $0 hasta N6; después decides con costos medidos |
| 5 | ¿Tus inversiones están en México, SIC o directamente en Estados Unidos? Basta el tipo, sin nombres ni montos | Lo necesito para impuestos y precios |

**Más adelante, cuando llegue la fase**

| # | Decisión | Fase | Mi recomendación |
|---|---|---|---|
| 6 | Crear tú las cuentas gratuitas de Banxico, Massive y EODHD | N3 | Sí, con un correo alterno |
| 7 | México: manual, EODHD gratuito o de pago | N3 | Probar el gratuito y luego decidir |
| 8 | Correo de contacto que la SEC pide declarar | N5 | Un alias exclusivo, nunca tu correo principal |
| 9 | Dirección web definitiva y nombre Norte | Antes de N7 | Decidir antes de las notificaciones |
| 10 | Qué temas merecen notificación | N7 | Solo vencimientos, límites y eventos graves |
| 11 | Usar IA para documentos públicos | N8 | Sí, con saldo prepagado |
| 12 | Nivel de privacidad del asistente | N8 | Empezar con A+; nunca C |
| 13 | Consultar a un contador los puntos de la sección 8 | Durante N1 | Sí, antes de mostrar impuestos como definitivos |
| 14 | Qué harías si a los 12 meses el radar no aporta | N6, por escrito | Conservar datos y reportes, y apagar el radar |

## 11. Pendiente de verificar

- Cobertura y calidad real de EODHD gratuito para FIBRAs, incluidas distribuciones.
- Confirmación escrita de Massive sobre el uso personal con copia en Cloudflare.
- Términos de CoinGecko, INEGI y GDELT; no se pudieron leer desde este entorno.
- Frecuencia y formato de los datos de capital y morosidad de SOFIPOs.
- Retención de datos de cada proveedor de IA.
- Formato compacto en el Durable Object, descarga real y aviso real al iPhone.
- Estado final de las propuestas de la SEC sobre reportes semestrales y publicación de posiciones de fondos.

## 12. Fuentes

**Leídas en esta revisión:** [límites](https://developers.cloudflare.com/durable-objects/platform/limits/), [precios](https://developers.cloudflare.com/durable-objects/platform/pricing/) y [alarmas](https://developers.cloudflare.com/durable-objects/api/alarms/) de Durable Objects · [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Massive](https://massive.com/pricing) · [EODHD, precios](https://eodhd.com/pricing) y [términos](https://eodhd.com/financial-apis/terms-conditions) · [Banxico, límites de la API](https://www.banxico.org.mx/SieAPIRest/service/v1/doc/limiteConsultas), [condiciones de uso](https://www.banxico.org.mx/footer-es/salvedad-politicas-uso-banco-.html), [subastas](https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?sector=22&accion=consultarCuadro&idCuadro=CF107&locale=es) y [tarjetas](https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp) · [SEC, acceso](https://www.sec.gov/os/accessing-edgar-data) · [Finnhub](https://finnhub.io/terms-of-service) · [DataBursatil](https://www.databursatil.com/terminos.html) · [precios de IA](https://platform.claude.com/docs/en/about-claude/pricing) · [reglas de uso de la suscripción](https://code.claude.com/docs/en/legal-and-compliance)

**Vistas en búsqueda, por confirmar en el original:** [Ley de Ingresos 2027](https://www.diputados.gob.mx/LeyesBiblio/pdf/LIF_2027.pdf) · [decisión de Banxico](https://www.cronica.com.mx/nacional/2026/12/17/banxico-mantiene-la-tasa-de-interes-en-625-en-su-ultima-decision-del-ano/) · [morosidad de SOFIPOs](https://www.banxico.org.mx/TablasWeb/reporte-estabilidad-financiera/5-REF-2026-1S-RSF/435CF920-7535-48D2-88F3-1FDE2D335B92.html) · [reportes semestrales, SEC](https://corpgov.law.harvard.edu/2026/05/18/sec-proposes-semiannual-reporting-framework/) · [errores de asistentes de IA](https://www.investmentnews.com/fintech/ai-chatbots-give-wrong-financial-answers-most-of-the-time-study-finds/268267) · [finanzas abiertas en México](https://www.fiskil.com/es/open-finance-tracker/mexico) · [avisos web en iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [artículo 129 de la LISR](https://wwwmat.sat.gob.mx/articulo/59621/articulo-129)

**Del proyecto:** `docs/fase3c-motor-decisiones.md` y `docs/fase3c-resultados.md` en esta rama. La investigación de la fase 3 y el informe de Cloudflare están en la rama `fase3a1-cloudflare`; ahí están los enlaces a los estudios académicos citados.
