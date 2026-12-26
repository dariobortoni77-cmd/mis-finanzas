# Resumen para compartir · Fase 3 (investigación, 26-dic-2026)

> Actualizado por la validación de la fase 3A: ver `docs/fase3a-validacion.md`.

**Contexto.** App web personal de finanzas (PWA en iPhone y Mac, JavaScript sin framework). Datos cifrados en el dispositivo, Face ID, copia cifrada en un repositorio privado de GitHub. Un solo usuario en México, inversión de mediano y largo plazo. Meta: $0 al mes y que funcione con la computadora apagada. Aún no se programa nada.

**Conclusiones**
1. Es viable por $0 con precios de cierre diario, no en tiempo real.
2. No instalar TradingAgents, OpenBB, ai-hedge-fund, Qlib, LEAN, etc. No encajan o dependen de datos de pago. Se toman ideas.
3. La app cifrada se conserva. Se agrega un servicio en Cloudflare (Worker + base D1) que solo ve datos públicos. El cruce con la cartera ocurre en el dispositivo.
4. El código filtra y calcula; la IA solo resume documentos y objeta. Costo de IA: $0 a ~13 MXN al mes.
5. No hay evidencia sólida de que agentes de IA superen al mercado. El objetivo es disciplina, riesgo y mejor uso del efectivo.

**Fuentes elegidas**
- Precios: Massive (antes Polygon), una llamada diaria para todo EE. UU. Respaldo: Finnhub.
- Fundamentales: SEC EDGAR.
- Tipo de cambio, CETES y UDIS: Banxico.
- Cripto: CoinGecko. Oro y plata: gold-api.com.
- FIBRAs y BMV: sin fuente gratuita confirmada; captura manual.
- Descartadas: Yahoo/yfinance (términos), FRED (prohíbe guardar datos y uso para IA), FMP, Alpha Vantage.

**Costos mensuales**

| Escenario | USD | MXN |
|---|---|---|
| Gratis (gpt-oss en Workers AI) | 0 | 0 |
| Económico (Claude Haiku + Sonnet por lotes) | 0.66 | ~13 |
| Referencia de calidad | 18.72 | ~374 |

La suscripción de Claude no paga la API.

**Ideas originales cuestionadas**
- Trading de corto plazo: excluido por evidencia en contra.
- RSI y MACD: solo contexto, sin peso.
- Muchos agentes: una lectura y una crítica bastan.
- Simulaciones históricas con IA: inválidas, porque el modelo ya conoce el pasado.
- Portafolio virtual: necesario, pero harían falta unos 16 años para probar una ventaja buena.

**Reglas que no se negocian**
- El servidor nunca recibe saldos, cantidades ni la lista de activos del usuario.
- No publicar cotizaciones en repositorios públicos (licencias).
- Los precios automáticos no crean movimientos.
- Toda cifra lleva fuente y fecha; si falta un dato, no hay calificación.
- El sistema puede concluir que no hay oportunidades.

**Etapas:** 3A cotizaciones y dominio propio → 3B radar matemático, riesgo y portafolio virtual → 3C IA y avisos → 3D México y efectivo (puede adelantarse) → 3E evaluación a 12 meses.

**Mayor incertidumbre técnica:** Cloudflare gratis da 10 ms de CPU por ejecución. Medí que el cálculo no cabe directo y propongo hacerlo con SQL dentro de D1; falta probarlo en Cloudflare real.

**Preguntas útiles para una segunda opinión**
1. ¿Es sólida la separación entre servidor público y cruce local?
2. ¿Hay una fuente gratuita y legal para FIBRAs y BMV?
3. ¿Aplica el 10% de ISR a acciones compradas directamente en EE. UU. por un residente en México?
4. ¿Conviene adelantar la optimización de efectivo en México al análisis con IA?

Límite: muchos términos y precios oficiales se leyeron en extractos del buscador y deben reconfirmarse antes de programar. El documento completo, con enlaces, es `docs/fase3-investigacion.md`.
