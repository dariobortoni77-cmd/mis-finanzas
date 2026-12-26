# Fase 3 · Investigación: inteligencia financiera e inversiones

Fecha de consulta: 26 de diciembre de 2026. Solo investigación: no se modificó la aplicación. Este documento no contiene datos personales ni financieros del usuario.

> **Actualización:** varias conclusiones se corrigieron tras leer los términos completos y hacer pruebas (horario de Massive, Tiingo, orden de la migración, referencias propias). Prevalece [fase3a-validacion.md](fase3a-validacion.md).

**Cómo leer las etiquetas**

- **[P]** Probado o leído directamente en esta investigación (código, licencias, lecturas de API, mediciones).
- **[O]** Página o documento oficial. Muchos se leyeron en el extracto del buscador, no completos, porque la red de la sesión bloqueaba esos sitios. Hay que abrirlos antes de programar contra ellos.
- **[S]** Fuente de terceros. **[NV]** No verificado. **[C]** Criterio o cálculo propio.

Tipo de cambio usado: 19.96 MXN/USD (FIX del 22-dic-2026) [O].

---

## 1. Resumen ejecutivo

1. **Es viable por $0 al mes**, funcionando con la Mac apagada, con una condición: precios de cierre diario, no en tiempo real. Para inversión de mediano y largo plazo es suficiente.
2. **No conviene instalar ninguna de las plataformas famosas.** Son programas de escritorio o servidores en Python, .NET o terminal, y varias dependen de datos de pago. Conviene un motor propio pequeño que tome sus mejores ideas.
3. **Conservar la app y complementarla.** La app cifrada sigue igual. Se agrega un "investigador" en Cloudflare que solo conoce información pública. El cruce con la cartera se hace dentro del dispositivo.
4. **Las matemáticas filtran y la IA solo lee y cuestiona.** La IA no calcula, no puntúa y no decide compras. Costo estimado: de $0 a unos 13 MXN al mes.
5. **La evidencia no respalda que un sistema de IA le gane al mercado.** Los resultados históricos de los agentes se desinflan al probarlos con fechas posteriores a su entrenamiento. El valor realista es disciplina, control de riesgo, menos errores y mejor uso del efectivo.
6. **El portafolio virtual es obligatorio, pero no probará habilidad en uno o dos años.** Servirá para detectar errores, costos y exceso de riesgo.
7. **El trading de corto plazo no debe ser función del sistema.** Es la idea del plan con peor evidencia a favor.
8. **Para la fase 3A:** precios de cierre con Massive, tipo de cambio FIX con Banxico, un Worker y una base D1 en Cloudflare, con acceso privado.

---

## 2. Ideas del plan que cuestiono

| Idea original | Problema | Alternativa |
|---|---|---|
| Equipo de agentes que investiga a diario | Más agentes multiplican costo y texto, no acierto. En pruebas en vivo la mayoría no supera comprar y mantener ([StockBench](https://arxiv.org/html/2510.02209v1), [AI-Trader](https://arxiv.org/abs/2512.10971v1)) | Reglas en código + **una** lectura con IA + **una** crítica independiente |
| Investigación profunda diaria | Los fundamentales cambian cada trimestre | Radar diario matemático; investigación profunda semanal o ante un evento (reporte, 8-K, caída fuerte) |
| Oportunidades de trading de corto plazo | 97% de quienes persistieron más de 300 días en day trading en Brasil perdió ([Chague et al.](https://www.scribd.com/document/428540384/SSRN-id3423101)). Además, los datos gratuitos llegan al día siguiente | Excluirlo. Si después se quiere explorar, solo en el portafolio virtual |
| RSI, MACD, soportes y resistencias como señales | Tras costos el desempeño desaparece y no se podía saber de antemano qué regla elegir ([Bajgrowicz y Scaillet](https://archive-ouverte.unige.ch/unige:79889)) | Mostrarlos como contexto, con peso cero en la calificación |
| Comprar tras resultados extraordinarios | La deriva posterior a resultados no existe en acciones grandes desde 2006 ([Martineau](https://nowpublishers.com/article/Details/CFR-0122)) | Usar los resultados para **revisar tesis**, no como señal de compra |
| PEG y sorpresa contra consenso | Requieren estimaciones de analistas. No hallé fuente gratuita que permita usarlas así | Crecimiento realizado (EDGAR) y valuación contra su propia historia |
| Validar con simulaciones históricas de IA | El modelo ya "recuerda" lo que pasó, y pedirle que lo ignore no lo evita ([Lopez-Lira et al.](https://arxiv.org/abs/2504.14765v2)) | Simular solo reglas matemáticas; evaluar la IA únicamente hacia adelante |
| Cubrir todos los mercados | FIBRAs, BMV y SIC: no hallé fuente gratuita, legal y comprobada. Internacionales: muy limitadas gratis | Orden: EE. UU. y ETFs → CETES y ahorro → cripto y metales → FIBRAs |

**Donde probablemente hay más valor seguro [C]:** asignar bien el efectivo entre CETES, cuentas y límites promocionales, evitar concentración oculta en ETFs, y no pagar impuestos o comisiones evitables. Son mejoras calculables y no dependen de adivinar el mercado.

---

## 3. Herramientas

Datos de GitHub del 26-dic-2026 [P]. Las estrellas se muestran solo como referencia: no miden calidad.

### 3.1 Ranking de utilidad para este proyecto

| # | Herramienta | Qué aporta | Decisión |
|---|---|---|---|
| 1 | [xang1234/stock-screener](https://github.com/xang1234/stock-screener) · Apache-2.0 · 463★ · activo | **El hallazgo más útil.** Radar diario de 12 mercados con GitHub Actions y Pages, más un marcador público de lo que pasó después de cada señal | **Adaptar conceptos**: su [diseño del marcador](https://github.com/xang1234/stock-screener/blob/main/docs/STATIC_SITE.md) es el mejor que encontré. No copiar su fuente de datos (yfinance y Finviz) |
| 2 | [SEC EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) + [edgartools](https://github.com/dgunning/edgartools) · MIT · 3,050★ · activo | Fundamentales oficiales gratis. edgartools ya resuelve la normalización contable | **Integrar** EDGAR. Usar edgartools como referencia y para verificar nuestros cálculos |
| 3 | [anthropics/financial-services](https://github.com/anthropics/financial-services) · Apache-2.0 · 42,281★ | Habilidades para Claude Code: seguimiento de tesis, DCF, comparables, revisión de resultados | **Incorporar** algunas a Claude Code (sección 11) |
| 4 | [tradermonty/claude-trading-skills](https://github.com/tradermonty/claude-trading-skills) · MIT · 11,293★ · activo | Unas 80 habilidades. Destacan `backtest-expert` y `trading-strategy-auditor` | **Selectivo**: solo las de validación. Muchas mencionan una clave de FMP y son de corto plazo |
| 5 | [trading-signals](https://github.com/bennycode/trading-signals) · MIT en npm · sin dependencias · activo | Más de 120 indicadores en JavaScript/TypeScript | **Reserva**: los pocos indicadores que necesitamos se escriben en SQL o JS. Sirve para comprobarlos |
| 6 | [FinRobot](https://github.com/AI4Finance-Foundation/FinRobot) · Apache-2.0 · 8,648★ · activo | Principio correcto: "los modelos razonan, el software calcula, los agentes orquestan y los sistemas verifican" | **Adaptar el principio**, no instalar |
| 7 | [TradingAgents](https://github.com/TauricResearch/TradingAgents) · Apache-2.0 · 127,461★ · activo | Citas numeradas para cada cifra, separación entre cálculo y texto, revisión de tesis | **Adaptar conceptos** |
| 8 | [ai-hedge-fund](https://github.com/virattt/ai-hedge-fund) · MIT · 65,289★ · activo | Portafolio simulado con libro de días reales, costos y límites de riesgo | **Adaptar** la separación entre señal, riesgo, costos y ejecución simulada |
| 9 | [FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) · MIT · 5,687★ · activo | Fórmulas financieras transparentes | **Referencia** para comprobar ratios |
| 10 | [skfolio](https://github.com/skfolio/skfolio) · BSD-3 · 2,823★ · activo | Riesgo y validación con purga temporal | **Referencia** para laboratorio, no para la app |

### 3.2 Descartadas como dependencia, y por qué

| Herramienta | Estado [P] | Motivo |
|---|---|---|
| **TradingAgents** (instalar) | v1.0.4, reescrito en TypeScript | Es una app de terminal. Para estados financieros, noticias y reportes pide una clave de su propio servicio (Tauric). Su artículo probó **un trimestre** y publicó 3 acciones ([paper](https://arxiv.org/pdf/2412.20138)) |
| **ai-hedge-fund** (instalar) | Python | Exige Financial Datasets, **sin plan gratis**: $20 USD por 1,000 solicitudes [O](https://www.financialdatasets.ai/pricing). Su README dice que es educativo y no para inversión real |
| **OpenBB** | v5, activo; ahora Apache-2.0 | Buen integrador, pero es una capa de Python con 36 dependencias declaradas. No regala datos: cada fuente conserva su clave y límites |
| **Microsoft Qlib / RD-Agent** | Activos, MIT | Para equipos con modelos propios, mucho historial y cómputo. Desproporcionado y propenso a sobreajuste aquí |
| **FinGPT** | Último modelo anunciado en su README: nov-2023 | Ajustes sobre modelos viejos; los actuales baratos hacen lo mismo sin alojarlos |
| **TA-Lib** | Activo, BSD | Librería en C: no corre en nuestro entorno sin trabajo extra, para unas pocas fórmulas simples |
| **Backtrader** | Último cambio: ago-2024; GPL-3.0 | Sin mantenimiento reciente |
| **VectorBT** | Activo; Apache + **Commons Clause** | No es de código abierto pleno. Facilita probar miles de variantes, justo lo que produce sobreajuste |
| **QuantConnect LEAN** | Activo, Apache-2.0, C# | Excelente motor, pero pensado para operar algoritmos. Infraestructura excesiva |
| **Servidor MCP de Financial Datasets** | Sin cambios desde jun-2025 | Abandonado y con datos de pago |
| **Dexter** | 28,119★, sin archivo de licencia detectado | Depende de datos de pago y licencia poco clara para reutilizar |
| **day-trader-skill** | 13,455★ con 1 solo autor; publicado en oct-2026 | Bien escrito y honesto en sus advertencias, pero es day trading |
| **TradingAgents-CN** | 33,455★ | Licencia mixta: partes propietarias |
| **maybe** / **sure** / **ghostfolio** / **open-net-worth** | maybe está archivado; los demás activos, AGPL-3.0 | Son aplicaciones completas con servidor propio. Migrar implicaría perder nuestro modelo cifrado. AGPL obliga a abrir derivados |
| **technicalindicators** (npm) | Última versión: 2020 | Sin mantenimiento |

No examiné a fondo: `daily_stock_analysis`, `QuantDinger`, `ValueCell`, `LangAlpha`, `nautilus_trader`. Son populares, pero son plataformas completas con el mismo problema de encaje.

**Riesgo de seguridad común:** una habilidad o MCP de terceros es código e instrucciones que Claude obedece. Reglas: leerla completa, fijar la versión, no darle credenciales y nunca abrirla junto a datos personales.

---

## 4. APIs financieras

### 4.1 Precios de acciones y ETFs

| Fuente | Gratis | Frescura | Restricción clave | Papel |
|---|---|---|---|---|
| **[Massive](https://massive.com/stocks)** (antes Polygon) | 5/min, 2 años [O] | Cierre; disponible desde las 8:15 PM de NY [O](https://massive.com/knowledge-base/article/on-the-free-basic-plan-when-can-i-pull-the-previous-trading-days-data) | Permite guardar para uso personal; prohíbe publicar y entrenar IA [O](https://massive.com/legal/market-data-terms-of-service) | **Primaria.** [Una llamada](https://massive.com/docs/rest/stocks/aggregates/daily-market-summary) trae todo el mercado de EE. UU. |
| **[Finnhub](https://finnhub.io/pricing)** | 60/min [O] | Cotización; históricos son de pago | Uso personal; cláusulas de almacenamiento e IA [NV] | **Respaldo**, calendario y noticias |
| **[Alpaca](https://docs.alpaca.markets/us/docs/about-market-data-api)** | 200/min [O] | Consolidado con más de 15 min de retraso; tiempo real solo de IEX (~2-3% del volumen) | Prohíbe redistribuir y poner los datos a disposición de IA que pueda retenerlos o entrenarse [O](https://files.alpaca.markets/disclosures/library/Alpaca+-+Market+Data+-+Master+Services+Agreement.pdf) | Opcional, si se quiere precio del día. Abrir cuenta de práctica solo pide correo; falta confirmar qué datos incluye |
| [Twelve Data](https://twelvedata.com/docs/advanced) | 8/min, 800/día [O] | Varía | Redistribuir exige licencia; México desde plan Pro | Segundo respaldo |
| [Tiingo](https://www.tiingo.com/about/pricing) | 500 símbolos/mes, 1,000/día [O] | Cierre, 30+ años | El plan gratuito prohíbe guardar datos | Descartada |
| [EODHD](https://eodhd.com/pricing) | 20/día [O] | Cierre | Uso privado | Candidata de pago para México |
| [Alpha Vantage](https://www.alphavantage.co/premium/) | 25/día [O] | Cierre | Personal | Demasiado limitada |
| [FMP](https://site.financialmodelingprep.com/developer/docs/pricing) | 250/día [O] | Cierre | [Prohíbe](https://site.financialmodelingprep.com/terms-of-service) formar una base propia | Descartada |
| [Marketstack](https://marketstack.com/pricing) | 100/mes [O] | Cierre | No comercial | Descartada |
| Yahoo / [yfinance](https://github.com/ranaroussi/yfinance) | Sin cuota oficial | Amplia | Yahoo [prohíbe](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) la recolección automatizada sin permiso [O]; bloqueos [recurrentes](https://github.com/ranaroussi/yfinance/issues/2518) | No depender de ella |
| Stooq | Ahora pide clave con captcha [S](https://github.com/pydata/pandas-datareader/issues/1012) | Cierre | [NV] | Descartada |
| Financial Datasets | Sin plan gratis [O] | — | — | Descartada |

Tarjeta bancaria: solo confirmé que no se exige en Marketstack y Marketaux. En las demás hay que verlo al registrarse. Si alguna pide tarjeta, se usa la siguiente.

### 4.2 Fundamentales, eventos y otros activos

| Dato | Fuente | Estado |
|---|---|---|
| Estados financieros, balances, flujo | **SEC EDGAR**, sin clave, 10 solicitudes/s | [P] Leído: una empresa completa (512 conceptos desde 2006) y un concepto para **6,094 empresas en una llamada** |
| Resultados y hechos relevantes | EDGAR: 8-K, 10-Q, 10-K; [RSS](https://www.sec.gov/about/rss-feeds) | [P] listado de reportes; RSS [O] |
| Dividendos y splits | Massive, 2 años | [O] |
| Calendario de resultados | Finnhub, 1 mes | [O] confirmar con clave |
| Noticias | Finnhub; [GDELT](https://gdeltproject.org/about.html), libre con cita | [O] |
| Composición de ETFs | Archivo del emisor ([iShares](https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf) publica CSV); respaldo SEC N-PORT con ~60 días de retraso | [O]; permiso de descarga automática [NV] |
| Tipo de cambio | **Banxico FIX** (oficial); [Frankfurter](https://api.frankfurter.dev) de respaldo | Frankfurter [P]: 19.9364 del 24-dic |
| CETES, tasa objetivo, UDIS | **[Banxico SIE](https://www.banxico.org.mx/SieAPIRest/service/v1)**, token gratuito, 40,000 consultas/día | [O] Series: FIX SF43718, tasa SF61745, CETES 28 SF43936, UDIS SP68257 |
| Inflación | [INEGI](https://www.inegi.org.mx/servicios/api_indicadores.html), token gratuito | [O]; identificador del INPC [NV] |
| Bitcoin y Ethereum | [CoinGecko Demo](https://www.coingecko.com/en/api/pricing), 10,000/mes, con atribución | [P] responde en USD y MXN |
| Oro y plata | [gold-api.com](https://gold-api.com/faqs), sin clave | [P] responde; proveedor pequeño: validar contra un ETF de oro |
| BMV, FIBRAs | [DataBursatil](https://www.databursatil.com/docs.html) se anuncia gratuita | [NV] retraso, licencia y FIBRAs. BMV [prohíbe](https://bmv.com.mx/es/Grupo_BMV/Aviso_legal) reproducir su contenido: **no extraer de su página** |
| Rendimientos de bancos y SOFIPOs | No hallé una API oficial | Captura manual con fecha, límite, plazo y enlace |

**FRED queda fuera del sistema automático.** Sus [términos](https://fred.stlouisfed.org/docs/api/terms_of_use.html) prohíben guardar o almacenar en caché el contenido y usarlo para desarrollar o entrenar IA [O]. Usar fuentes originales.

### 4.3 Lecciones de las pruebas de lectura [P]

- **Un mismo dato contable cambia de nombre.** Apple reportó ingresos con tres etiquetas: `SalesRevenueNet` (hasta 2017), `Revenues` (2018) y `RevenueFromContractWithCustomer…` (hasta 2026). Sin normalizar, el "crecimiento" saldría mal sin avisar.
- **EDGAR incluye la fecha de presentación (`filed`)** por empresa, lo que permite saber qué se conocía en cada momento. La consulta masiva (`frames`) **no la trae**: sirve para el radar de hoy, no para simular el pasado.
- `companyfacts` no admite consultas desde el navegador. Se necesita un servidor.
- CoinGecko, gold-api y Frankfurter sí responden con permiso para navegador.
- No se probaron APIs que exigen clave.

### 4.4 Regla de licencias

**No guardar cotizaciones en un repositorio público ni en GitHub Pages.** Massive, Alpaca y Twelve Data lo prohíben o exigen licencia, aunque el archivo sea para una sola persona. Los datos viven en una base privada y se sirven solo con autenticación. Tampoco enviar series crudas de precios a la IA: mandarle indicadores calculados y texto de EDGAR.

---

## 5. Motor de análisis

Capacidades, no agentes. "Código" significa cálculo reproducible.

| Capacidad | Código | IA | Gratis hoy |
|---|---|---|---|
| **Fundamental** | Crecimiento, márgenes, deuda, flujo libre, ROE, ROIC | Leer secciones del 10-K y resumir ventajas y riesgos con cita | Sí, tras normalizar EDGAR |
| **Valuación** | P/E, P/S, EV/EBITDA, rendimiento del flujo libre, historia propia, comparables, DCF **inverso** | Cuestionar supuestos | Sí; historial de precios de 2 años limita la valuación histórica |
| **Técnico** | Medias 50/200, distancia a máximos, momentum, volatilidad, volumen relativo | No | Sí, como contexto |
| **Macro** | Tasas, inflación, FIX, CETES | Resumen semanal | Sí |
| **Noticias** | Detectar 8-K, 10-Q y eventos | Clasificar: ¿cambia la tesis? | Sí |
| **Riesgo** | Concentración, exposición por ETF, moneda, correlación, caída, escenarios | No | Sí, **en el dispositivo** |
| **Contrario** | Lista fija de objeciones y datos faltantes | Una segunda llamada, sin ver la conclusión, que argumenta en contra | Sí |

Notas de método [C]:

- **DCF inverso en vez de DCF.** No decir "vale X", sino "este precio supone crecer Y% durante 10 años". Expone el supuesto en lugar de esconderlo.
- **ROIC, EV/EBITDA y márgenes no aplican a bancos, aseguradoras ni REITs.** Los REITs se miden con FFO. El motor debe decir "no aplica".
- **Dato faltante no es cero.** Sin datos suficientes no hay calificación.
- Cada cifra lleva fuente y fecha. Si la IA cita un número que no está en los datos entregados, el reporte se rechaza de forma automática.

---

## 6. Radar de oportunidades

```
~11,000 símbolos
  → universo elegible (~1,500): precio y liquidez mínimos, no SPAC, datos completos
  → calificación 0-100: valor 25 · calidad 25 · momentum 25 · baja volatilidad 25
  → banderas de exclusión: deuda alta, flujo negativo, dilución, reporte atrasado
  → ~20 candidatas que se muestran
  → 0 a 3 por semana pasan a investigación con IA
  → objeción independiente
  → "Vale la pena estudiarla" | "Vigilar" | "Nada suficientemente atractivo"
```

- Los pesos iguales son deliberados: optimizarlos con historia corta produce sobreajuste.
- **"Nada atractivo" es un resultado normal.** Se obtiene con umbrales absolutos, no con un "top 10" obligatorio. El reporte mostrará cuántas semanas terminaron así.
- Etiquetas separadas: caída fuerte con negocio rentable, mejora de márgenes, aceleración de ingresos, volumen inusual.
- **Complemento de cartera:** el servidor manda el listado completo y el dispositivo decide qué diversifica, porque solo él conoce la cartera.
- Los factores tienen evidencia debatida: [Hou, Xue y Zhang](https://www.nber.org/papers/w23394) no logran replicar 64% de las anomalías; [Jensen, Kelly y Pedersen](https://nber.org/system/files/working_papers/w28432/w28432.pdf) sostienen que la mayoría sí. Es un filtro para estudiar, no una señal de compra.

**Viabilidad medida [P], datos sintéticos, en la máquina de pruebas:**

| Trabajo | Resultado |
|---|---|
| Indicadores de 1,500 acciones × 500 días en JavaScript | ~39 ms de CPU |
| Interpretar el archivo diario del mercado (1.1 MB) | 5 a 11 ms |
| Lo mismo dentro de SQLite (motor de D1): cargar el día | 32 ms |
| Radar completo en SQL: 1,500 × 252 días | 0.55 s |

Cloudflare gratis permite **10 ms de CPU por ejecución**, así que el cálculo no cabe directamente en el Worker. La salida propuesta es **entregar el archivo a D1 y calcular con SQL**: la espera por la base no debería contar como CPU del Worker. Leería ~378,000 filas por corrida, frente a 5 millones diarias gratis. **Falta comprobarlo en Cloudflare real**; es la primera prueba de la fase 3A.

---

## 7. Inteligencia artificial

Supuesto: 100,000 tokens de entrada y 10,000 de salida al día (3 M + 0.3 M al mes), sin búsqueda web. El consumo real puede ser mayor por el razonamiento interno; la columna ×3 lo contempla.

| Modelo | USD por 1 M entrada / salida | Mes | Privacidad |
|---|---|---|---|
| **Workers AI gpt-oss-120b** | dentro de 10,000 neuronas/día (usaría ~3,900) | **$0** | [No entrena](https://developers.cloudflare.com/workers-ai/platform/data-usage/) [O] |
| **Claude Haiku 5.5, por lotes** | 0.05 / 0.25 | **$0.23** | API de pago |
| OpenAI gpt-6-luna | 0.10 / 0.50 | $0.45 | No entrena por defecto [O] |
| DeepSeek Flash | 0.15–0.30 / 0.60–1.20 | $0.63–1.26 | Servidores en China [S] |
| Gemini 3.5 Flash-Lite | 0.30 / 2.50 | $1.65, o gratis con límites | **Gratis: usan los datos, con posible revisión humana** [O](https://ai.google.dev/gemini-api/terms) |
| Claude Sonnet 5.6 | 2 / 10 | $9; lotes $4.50 | API de pago |
| Claude Opus 5.6 | 4 / 20 | $18; lotes $9 | API de pago |

Fuentes: [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI](https://developers.openai.com/api/docs/pricing), [Gemini](https://ai.google.dev/gemini-api/docs/pricing), [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/), [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).

- **Groq:** ~8,000 tokens por minuto gratis [S]; corto para documentos largos.
- **OpenRouter gratis:** 50 solicitudes/día [O](https://openrouter.ai/docs/faq); algunos proveedores registran lo enviado.
- **GitHub Models:** [retirado](https://docs.github.com/en/github-models) en julio de 2026 [O].
- **Modelos locales:** en la Mac funcionan, pero incumplen "Mac apagada".

### Suscripción de Claude: es otra cosa

- La suscripción **no paga** la API. La API no tiene nivel gratuito y su compra mínima es de $5 USD [O].
- Las [tareas programadas en la nube](https://code.claude.com/docs/en/routines) de Claude Code sí usan la suscripción y corren con la laptop cerrada [O]. Están en vista previa y consumen el límite del plan.
- Podrían hacer la **investigación semanal profunda sin costo adicional**, solo con datos públicos. No conviene como pieza central: es una vista previa y comparte cupo con el resto del uso. No se debe extraer ese acceso para llamar a la API desde otro servicio ([términos](https://code.claude.com/docs/en/legal-and-compliance)).

---

## 8. Costos mensuales

| Concepto | 1. Gratis | 2. Hasta $100 MXN | 3. Referencia de calidad |
|---|---|---|---|
| App (Cloudflare Pages) | $0 | $0 | $0 |
| Worker, D1, notificaciones | $0 | $0 | $5.00 (Workers de pago) |
| Datos de mercado | $0 | $0 | $0 |
| IA diaria | $0 (gpt-oss) | $0.23 (Haiku, lotes) | $9.00 (Sonnet) |
| Crítica semanal profunda | $0 (gpt-oss) | $0.43 (Sonnet, lotes) | $1.72 (Opus) |
| Búsqueda web, 10/día | No | No | $3.00 |
| **Total USD** | **$0** | **$0.66** | **$18.72** |
| **Total MXN** | **$0** | **≈ $13** | **≈ $374** |
| Si la IA consume el triple | $0* | ≈ $40 | ≈ $802 |

\* Si excede el cupo gratuito, el análisis de ese día falla; no cobra. La crítica semanal supone 60,000 tokens de entrada y 8,000 de salida.

- El escenario 2 requiere una compra inicial de $5 USD (~100 MXN) que alcanzaría varios meses, si los créditos no vencen antes.
- **Si los 10 ms no alcanzan**, Workers de pago cuesta $5 USD: ~100 MXN por sí solo, y con IA rebasaría ligeramente el presupuesto. Antes de eso se intentaría dividir el trabajo o calcular el radar en el dispositivo, donde toma milisegundos.
- **Recomendación:** empezar en el escenario 1 y pasar al 2 solo si una comparación a ciegas de unos 20 reportes muestra que Haiku es claramente mejor.

---

## 9. Arquitectura recomendada

**Conservar la app, complementarla con un investigador público y mudarla a su propio dominio.**

```mermaid
flowchart LR
  subgraph PUB["Fuentes públicas"]
    A[Massive: cierres]
    B[SEC EDGAR]
    C[Banxico]
    D[CoinGecko / oro]
  end
  subgraph CF["Cloudflare · solo datos públicos"]
    W[Worker programado]
    DB[(D1: precios, fundamentales,<br/>señales, portafolio virtual)]
    IA[IA: resume y objeta]
    API[API privada con llave]
    P[Aviso push genérico]
  end
  subgraph DEV["iPhone y Mac · cifrado"]
    APP[Mis finanzas]
    V[(Bóveda: saldos,<br/>posiciones, movimientos)]
    X[Cruce local: valor, riesgo,<br/>concentración, sugerencias]
  end
  GH[(GitHub privado:<br/>copia cifrada)]
  A & B & C & D --> W --> DB
  DB --> IA --> DB
  DB --> API --> APP
  W --> P --> APP
  APP --> X
  V --> X
  V <--> GH
```

### Ciclo diario (hora de Ciudad de México)

| Hora | Acción |
|---|---|
| ~00:30 | Cierre del mercado completo → D1. Reintentos escalonados |
| ~01:30 | Radar en SQL, señales y portafolio virtual |
| ~02:00 | Nuevos reportes en EDGAR; IA solo si hay candidatas |
| ~06:30 | Aviso: "Tu reporte está listo" |
| ~12:30 | FIX de Banxico |

Cloudflare gratis permite 5 tareas programadas por cuenta: alcanza justo.

### Comparación de infraestructura

| Opción | Veredicto |
|---|---|
| **[Cloudflare](https://developers.cloudflare.com/workers/platform/limits/)** Workers + D1 + Pages | **Elegida.** Tareas programadas, base, secretos, IA y alojamiento en un lugar. Límite: 10 ms de CPU |
| **GitHub Actions** | Para pruebas y publicación. Como motor diario es zona gris: sus [términos](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features) prohíben uso ajeno al desarrollo del software o como parte de una aplicación sin servidor. También puede [retrasar u omitir](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) ejecuciones |
| **Supabase** | Pausa tras 1 semana inactiva. Reserva |
| **Firebase** | Las funciones exigen el plan de pago por uso, con tarjeta |
| **Vercel** | Posible, sin ventaja |
| **Netlify** | Pausa proyectos al agotar créditos. Descartada |
| **Deno Deploy** | Plan B si los 10 ms estorban [S] |

### Por qué cambiar de dominio

Todos los proyectos en `usuario.github.io` comparten origen: el código de otro proyecto publicado ahí podría leer el almacenamiento de la app. El cifrado ayuda, pero no del todo si la app está desbloqueada. Un proyecto `algo.pages.dev` tiene [origen propio](https://publicsuffix.org/list/public_suffix_list.dat) y es gratis.

Costo de mudarse: reinstalar la app, volver a configurar Face ID y sincronizar. **Conviene hacerlo antes de activar notificaciones**, porque la suscripción push también se pierde al mudarse. Los datos se conservan mediante la copia cifrada de GitHub y un respaldo en archivo.

### Privacidad y seguridad

| Regla | Detalle |
|---|---|
| El servidor nunca recibe saldos, cantidades ni movimientos | No existe un endpoint que los acepte |
| La lista de activos también es sensible | La app descarga el **paquete completo** (~1,500), nunca pregunta por una acción concreta. Un activo fuera del universo exige elegir: precio manual o agregarlo, sabiendo que se revela |
| Avisos genéricos | Sin tickers ni montos. Consecuencia: **no habrá avisos push sobre tu cartera**; se muestran al abrir la app |
| Claves de proveedores | Solo como secretos del Worker, nunca en la app ni en el repositorio |
| Acceso a la API | Llave aleatoria guardada en la bóveda cifrada; revocable |
| Conexiones permitidas | Se agrega **un** dominio propio a la lista actual |
| Datos de fuera = no confiables | Validar rangos y tipos; mostrar siempre como texto; la IA sin herramientas ni acceso a la app |
| Falla segura | Si algo falla, la app usa el último dato y muestra su fecha |

### Recuperación

Copia semanal de D1; reintentos sin duplicar; alerta si falta un día hábil; rechazo de saltos sospechosos (más de 40% sin split) hasta confirmar con otra fuente; la app funciona igual sin el investigador.

### Notificaciones en iPhone

[Funcionan](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) para apps web instaladas en la pantalla de inicio, tras tocar un botón de activación [O]. No requieren cuenta de desarrollador de Apple.

---

## 10. Portafolio virtual y evaluación

Cada recomendación se guarda **antes** de conocer el resultado y no se edita; las correcciones son registros nuevos.

**Se registra:** fecha y hora · precio observado · precio de entrada simulado (apertura de la sesión siguiente) · tesis en una frase · horizonte · riesgo · condiciones de entrada y salida · qué la invalidaría · objeción del analista contrario · versión de reglas, modelo e instrucciones · fuentes.

**Se mide:** rendimiento con dividendos, caída máxima, volatilidad, Sharpe, exceso contra referencia, costos, rotación, porcentaje de aciertos y calibración ("de las que dije 70%, ¿cuántas se cumplieron?").

| Referencia | Uso |
|---|---|
| S&P 500 con dividendos, en USD y MXN | Prueba principal |
| Universo elegible con pesos iguales | ¿El filtro aporta algo? |
| Selección aleatoria con las mismas reglas | ¿Es suerte? |
| CETES 28 con reinversión | Alternativa sin riesgo en pesos |

**Reglas contra el autoengaño**

- La IA solo se evalúa **hacia adelante**. Las ventajas de estos agentes caen fuerte tras su fecha de entrenamiento: el Sharpe baja 51-62% en [Profit Mirage](https://arxiv.org/html/2510.07920v1); [FINSABER](https://arxiv.org/html/2505.07078v5) halla que se deterioran al ampliar periodo y símbolos.
- Fundamentales con fecha de presentación, no de cierre.
- Guardar las empresas que dejan de cotizar. Con datos gratuitos la historia previa **sí** tendrá sesgo de supervivencia, y hay que decirlo.
- Contar **todas** las variantes probadas y ajustar por ello ([Deflated Sharpe Ratio](https://papers.ssrn.com/abstract=2460551)).
- Contar también lo que se rechazó y las semanas sin oportunidades.

**¿Cuánto tarda en distinguirse habilidad de suerte?** t ≈ razón de información × √años [C]

| Ventaja real | Años para t = 2 |
|---|---|
| Buena (0.5) | 16 |
| Excepcional (1.0) | 4 |

Como referencia, 89% de los fondos profesionales de acciones grandes de EE. UU. quedó por debajo del S&P 500 a 5 años ([SPIVA](https://www.spglobal.com/spdji/en/research-insights/spiva/)) [O].

**Criterio de confianza propuesto:** 12 meses de registro para decidir si es **útil y no dañino**, sin afirmar que "gana". Mientras tanto, sus ideas son material de estudio. Sugerencia a decidir por el usuario: un tope pequeño y fijo para ideas del radar, con el núcleo en fondos indexados.

---

## 11. Habilidades para Claude Code

Sirven para trabajar **en Claude Code**; no se instalan en la app.

| Incorporar | Para qué | Cuándo |
|---|---|---|
| `thesis-tracker`, `earnings-analysis`, `dcf-model`, `comps-analysis` de [anthropics/financial-services](https://github.com/anthropics/financial-services) | Plantillas de investigación. Parte de su valor asume datos de proveedores de pago | 3C |
| `backtest-expert`, `trading-strategy-auditor` de [claude-trading-skills](https://github.com/tradermonty/claude-trading-skills) | Auditar el motor contra sobreajuste | 3B y 3D |
| **Habilidad propia: `auditor-financiero`** | Nuestras reglas: no duplicar patrimonio, no inventar datos, fuentes, licencias, privacidad | 3A |
| **Habilidad propia: `investigacion-semanal`** | Reporte con formato fijo y sección contraria | 3C |

No incorporar por ahora: servidores MCP financieros. Los de Banxico que hallé tienen 5 y 17 estrellas; llamar la API oficial es más simple y seguro.

---

## 12. Desarrollar o reutilizar

| Desarrollar directamente | Reutilizar |
|---|---|
| Conector de precios con respaldo y validación | APIs de Massive, Banxico y EDGAR |
| Radar en SQL | Diseño del marcador de `stock-screener` |
| Normalización de EDGAR para ~12 conceptos | Mapeos de `edgartools` (MIT) como referencia |
| Cruce de cartera, riesgo y exposición, en el dispositivo | Motor contable actual de la app |
| Portafolio virtual | Estructura señal → riesgo → costos → ejecución de `ai-hedge-fund` (MIT) |
| Comparador fiscal y de efectivo en México | Motor de ahorro actual |
| Verificador de cifras de la IA | Principio de citas de TradingAgents |
| Envío de avisos | Librería de Web Push compatible con Workers, tras revisarla |

---

## 13. Limitaciones reales

1. Precio del cierre anterior, no del momento. No coincidirá al centavo con la casa de bolsa.
2. El FIX no es el tipo de cambio que cobra la casa de bolsa.
3. Dos años de historia de precios gratis: poco para valuación histórica y para simular crisis.
4. Sin estimaciones de analistas ni consenso.
5. FIBRAs, BMV y SIC con captura manual hasta confirmar una fuente.
6. Composición de ETFs con retraso y sujeta a permisos.
7. Tasas de bancos y SOFIPOs capturadas a mano.
8. Avisos genéricos, por privacidad.
9. Los planes gratuitos pueden cambiar o desaparecer.

---

## 14. Riesgos

| Riesgo | Tipo | Mitigación |
|---|---|---|
| Creer que una calificación alta es garantía | Financiero | Lenguaje de "estudiar", objeción visible, marcador público interno |
| Concentración: un ETF del S&P 500 ya contiene a las grandes tecnológicas | Financiero | Exposición total por empresa en el dispositivo |
| Operar de más | Financiero | Sin avisos intradía; mostrar costo e impuesto antes de cada idea |
| Impuestos: SIC contra compra directa en EE. UU. | Fiscal | Ver abajo |
| Error contable en fundamentales | Técnico | Comparar 20 empresas a mano antes de usar; "sin dato" en vez de cero |
| Proveedor caído o que cambia términos | Técnico | Interfaz única con respaldo; el dato lleva fuente y fecha |
| 10 ms de CPU | Técnico | Prueba temprana; plan B definido |
| Instrucciones maliciosas en una noticia | Seguridad | IA sin herramientas; validación de salida |
| Violación de licencia | Legal | Base privada; sin series crudas a la IA |

### Impuestos (validar con un contador)

- Acciones extranjeras listadas en el SIC: 10% sobre la ganancia ([SAT](https://wwwmat.sat.gob.mx/articulo/50782/criterio-46/isr/n)) [O].
- **Compra directa en EE. UU.: ambiguo.** No hallé fuente autorizada que confirme el 10%; podría aplicar tarifa progresiva de hasta 35%. Mostrar ambos escenarios.
- Dividendos de EE. UU.: 10% con formulario W-8BEN, 30% sin él ([GBM](https://gbm.com/faqs/como-funcionan-los-impuestos-por-dividendos-en-trading-usa)) [S].
- Intereses: retención anual sobre el capital de 0.90% en 2026 [O](https://gaceta.diputados.gob.mx/PDF/66/2025/oct/DOF07NOV2025-LeyIngresos2026.pdf) y 0.68% reportada para 2027 [S](https://www.elcontribuyente.mx/2026/10/ley-de-ingresos-2027-asi-quedan-recargos-retenciones-y-estimulos/).
- Activos en EE. UU. por más de $60,000 USD: posible obligación sucesoria allá ([IRS](https://www.irs.gov/individuals/international-taxpayers/some-nonresidents-with-us-assets-must-file-estate-tax-returns)) [O].

### Protección del ahorro

- Banco: 400,000 UDIS por persona y banco ([IPAB](https://www.gob.mx/ipab/acciones-y-programas/preguntas-frecuentes-ahorradores)) [O].
- SOFIPO: 25,000 UDIS ([CONDUSEF](https://www.condusef.gob.mx/index.php/index?p=esquema-sofipo)) [O], 16 veces menos. El comparador debe mostrar cobertura, no solo tasa.
- CETES del 10-dic-2026: 6.20% a 28 días y 6.88% a 364 [S](https://www.rankia.mx/noticias/cetes/7585921-aguinaldo-2026-si-metes-10-000-cetes-28-dias-ganas-48-ano-cerca-696).

### Regulación

La asesoría de inversiones habitual y profesional a terceros exige registro ([CNBV](https://cnbv.gob.mx/SECTORES-SUPERVISADOS/ASESORES_EN_INVERSIONES/Paginas/PreguntasFrecuentes.aspx)) [O]. Interpretación propia: el uso personal no encuadra; ofrecerla a otros, aunque sea gratis, requiere revisión legal.

---

## 15. Plan por etapas

| Etapa | Entrega | Condición para avanzar |
|---|---|---|
| **3A** Cotizaciones | Precios de cierre y FIX automáticos, dominio propio | 10 días hábiles sin huecos ni diferencias sin explicar |
| **3B** Radar y riesgo | Fundamentales, radar matemático, exposición por ETF, **portafolio virtual desde el primer día** | 20 empresas verificadas a mano; el radar puede devolver cero |
| **3C** IA y avisos | Resumen, objeción, verificador de cifras, push | Cero cifras sin fuente en 20 reportes; comparación gpt-oss contra Haiku |
| **3D** México y efectivo | CETES, UDIS, comparador después de impuestos y con cobertura; cripto y metales | Cálculos comprobados contra casos reales |
| **3E** Evaluación | Informe a los 12 meses: útil, neutral o dañino | Decidir si continúa, cambia o se apaga |

El portafolio virtual va en 3B, no al final: cada mes sin registro es evidencia perdida. **3D puede adelantarse a 3C**: su beneficio es más seguro.

---

## 16. Recomendación específica para la fase 3A

**Alcance:** actualizar solos los precios de acciones y ETFs de EE. UU. y el tipo de cambio. Nada más.

**Diseño**

1. Worker nocturno → una llamada a Massive → D1 guarda ~1,500 símbolos → API privada entrega un paquete compacto.
2. Worker de mediodía → FIX de Banxico (respaldo: Frankfurter).
3. La app descarga el paquete completo al abrir y actualiza precios **localmente**.
4. Los precios automáticos **solo cambian la valuación**. No crean movimientos, no tocan costos y no registran dividendos. Un dividendo o split detectado se muestra como sugerencia por confirmar.
5. Cada precio muestra fuente y fecha. Un precio manual más reciente gana.
6. Se guarda un cierre diario del portafolio **dentro de la bóveda cifrada** para la gráfica histórica.

**Primero, dos pruebas que pueden cambiar el diseño**

- ¿El proceso cabe en los 10 ms gratuitos usando D1?
- ¿Massive gratis incluye todos los ETFs necesarios y sus cifras coinciden con el cierre oficial?

**Orden:** dominio nuevo con respaldo verificado → pruebas → Worker → integración en la app → observación de 10 días hábiles.

**Pruebas obligatorias:** proveedor caído, respuesta incompleta, precio absurdo, split, día festivo, sin internet, llave revocada, ningún movimiento creado, y verificación de que ninguna solicitud contiene datos de cartera.

**Fuera de 3A:** IA, radar, notificaciones, precio intradía, México.

**Requiere del usuario:** decidir la mudanza de dominio, y crear cuentas gratuitas en Cloudflare y Massive, más el token de Banxico. Las claves se capturan directamente en Cloudflare, nunca en un chat. Si alguna cuenta exige tarjeta, se detiene y se evalúa la alternativa.

---

## 17. Pendiente de verificar

1. CPU real de Workers con D1.
2. Términos completos de Massive y Finnhub; si piden tarjeta.
3. Cobertura de ETFs en el resumen diario de Massive.
4. Licencia, retraso y FIBRAs de DataBursatil.
5. Tratamiento fiscal de la compra directa en EE. UU.
6. Tasa de retención 2027 en el texto final de la ley.
7. Permiso de los emisores para descargar automáticamente la composición de sus ETFs.
8. Identificadores del INPC y de CETES 91, 182 y 364.
