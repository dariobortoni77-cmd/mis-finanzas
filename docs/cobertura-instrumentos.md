# Cobertura: un análisis para cada tipo

**Estado:** módulos probados con datos inventados (`js/lab/clases.js`, `js/lab/exposicion.js`). Falta conectar fuentes reales.

Ninguno da una calificación ni dice si comprar. Cada respuesta es un dato: a favor, en contra, neutral o falta. Entre tipos distintos no hay orden, porque responden preguntas distintas.

| Tipo | Qué importa | Qué NO se usa |
|---|---|---|
| **ETF amplio** (como VOO) | Costo en pesos, si copia a su índice, costo de entrar, impuestos sobre dividendos, qué tan repartido está | Utilidades, "buen momento" |
| **ETF de sector** | Lo mismo, y que son pocas empresas parecidas | Tratarlo como si fuera amplio |
| **Acción de EE. UU.** (como NVIDIA) | Cuánto tendría que crecer para superar a CETES, ganancia sobre lo invertido, efectivo, deuda, clientes y cuánto ya tienes por ETFs | Solo "es buena empresa" |
| **Acción mexicana** | Crecimiento sin inflación, ganancia contra CETES, deuda en dólares contra ventas en dólares, facilidad para vender, quién controla | El sector de EE. UU. como referencia |
| **FIBRA** | Si reparte lo que gana, qué parte es devolución de tu dinero, flujo contra CETES, deuda y vencimientos, ocupación, flujo por certificado | Utilidad neta: incluye avalúos |
| Banco, ETF apalancado, otro | No se evalúan todavía, y se dice | Los criterios de otro tipo |

NVIDIA comprada en el SIC sigue siendo una acción de EE. UU.

## Exposición indirecta

VOO tenía cerca de 7.6% en NVIDIA al 31 de octubre de 2026 ([ETFCentral](https://www.etfcentral.com/fund/VOO)). Quien tiene ambos, tiene más NVIDIA de la que ve.

- Suma lo directo y lo que hay dentro de cada ETF, y une la misma empresa en EE. UU., en el SIC y en sus distintas series.
- Si solo se publican las posiciones mayores, muestra un mínimo y un máximo. No supone cero.
- Muestra cuánto cambiaría al agregar dinero.
- Solo compara contra un límite que tú hayas aprobado. Se conecta con el motor de riesgo que ya tiene la app.

Se probó con 400 carteras al azar: la cantidad real siempre quedó dentro del rango.

## De dónde saldrían los datos

| Dato | Fuente | Qué falta |
|---|---|---|
| Composición de ETFs de EE. UU. | Página de cada fondo, que debe publicarla a diario ([SEC](https://sec.gov/files/rules/final/2024/ic-35308.pdf)); archivos trimestrales [N-PORT](https://www.sec.gov/data-research/sec-markets-data/form-n-port-data-sets) | Permiso de uso automático de cada página |
| Costo de VOO: 0.03% | [Vanguard](https://workplace.vanguard.com/assets/corp/fund_communications/pdf_publish/us-products/fact-sheet/F0968.pdf) | Rendimiento contra su índice, año por año |
| Reportes mexicanos y de FIBRAs | [BMV, XBRL](https://www.bmv.com.mx/es/empresas-listadas/informacion-financiera-xbrl) | Probar formato y condiciones de uso |
| Flujo, ocupación y vencimientos de FIBRAs | Reporte trimestral de cada una | No hay formato único: requiere lectura con cita |

## Por confirmar

- **Flujo de una FIBRA (FFO y AFFO):** no hay una definición estricta ([El Financiero](https://www.elfinanciero.com.mx/monterrey/fondos-de-operaciones-indicadores-clave-para-un-analisis-mas-preciso-de-real-estate/)). Comparar dos FIBRAs exige revisar cómo lo calcula cada una.
- **Impuestos de FIBRAs:** reparten al menos 95% de su resultado fiscal, con retención de 30%, y el reembolso de capital va aparte ([art. 187](https://sdv.com.mx/compendio/ley-isr/articulo-187/), [art. 188](https://sdv.com.mx/compendio/ley-isr/articulo-188/)). Las fuentes se contradicen sobre si es pago definitivo: **consúltalo con un contador.**
- **Retención sobre dividendos de ETFs:** el ejemplo usa 10% como dato inventado.
- **Umbrales:** se compara con algo natural cuando existe (CETES, inflación, un año antes). Otros son propuestas: deuda mayor a 3 años de utilidad, clientes que pesan más de la mitad, operar más de 10% del volumen diario.
