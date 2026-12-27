# N3 · Datos de mercado (base, sin conectar)

Rama `n3-proveedores-datos`, creada desde la versión 2.0. **No está conectada a la app ni a internet:** no hay pantallas nuevas, claves ni cuentas. Los proveedores están simulados con la forma de respuesta que documentan y precios inventados.

## Piezas
| Archivo | Qué hace |
|---|---|
| `js/mercado/instrumentos.js` | Define qué se tiene: emisora + mercado + moneda |
| `js/mercado/proveedores.js` | Un adaptador por proveedor y la tabla de preferencias |
| `js/mercado/consultas.js` | Decide qué pedir, agrupa, respeta límites y guarda |
| `js/mercado/rendimiento.js` | Mide y separa resultados. Corre en el dispositivo |
| `js/mercado/simulado.js` | Proveedores de mentira para las pruebas |

**Sustituir un proveedor:** se escribe su adaptador (qué cubre, cómo se pide, cómo se lee, sus límites) y se cambia una línea de `ROUTES`. Los cálculos no se tocan. Hay una prueba que lo hace.

## Proveedores
| Proveedor | Para qué | Límite que respeta | Calidad con la que se muestra |
|---|---|---|---|
| Massive | Precios, splits y dividendos de EE. UU. | 5 por minuto | Cierre |
| Banxico | CETES, inflación, UDI y dólar FIX | 20 series por consulta, 200 consultas en 5 minutos y 10,000 al día | Oficial |
| EODHD | SIC y bolsa mexicana, **experimental** | 20 al día | "Aproximado", siempre con aviso |

Si Massive falla se usa EODHD para EE. UU., con su nombre a la vista. Las series de dos proveedores nunca se mezclan.

## Consumo
| Situación | Consultas al día |
|---|---|
| Cualquier número de emisoras de EE. UU. | 1 para precios, 2 para splits y dividendos |
| Todas las series de Banxico | 1 |
| Cada emisora mexicana o del SIC | 1 |
| Volver a abrir la app el mismo día | 0 |

- La primera vez, cada emisora de EE. UU. pide además su historia (1) y sus eventos (2). Con el límite de 5 por minuto, se reparte en varios minutos.
- Con más de 20 emisoras mexicanas, las más atrasadas van primero al día siguiente.
- Los feriados se descubren al consultar, por separado en cada país.

## VOO y NVIDIA en los dos mercados
Son **cuatro instrumentos**: `VOO:US:USD`, `VOO:SIC:MXN`, `NVDA:US:USD` y `NVDA:SIC:MXN`. Los del SIC guardan a qué valor de EE. UU. corresponden.

Ejemplo ficticio: 10 títulos de VOO comprados a 500 USD con el dólar a $17; hoy valen 550 USD y el dólar está a $18.70.

| | Trading USA | SIC |
|---|---|---|
| Rendimiento del activo | $8,500 | $8,500 |
| Efecto del dólar | $9,350 | $9,350 |
| Diferencia del precio local | – | $0 |
| Dividendos (17 USD) | $306 | sin dividendo en el ejemplo |
| Impuesto retenido | −$30.60 | – |
| Comisión de compra | −$212.50 | – |
| **Neto** | **$17,912.90** | **$17,850** |

- En el SIC el precio está en pesos, pero el dólar va escondido adentro. Se separa con el precio de EE. UU. y el FIX de cada fecha. Lo que no explican esos dos aparece como **diferencia local**.
- Si falta alguna fecha, la app dice que el efecto del dólar va dentro del resultado. No lo inventa.
- **Convención:** el activo se mide con el dólar de la compra y el dólar se mide sobre el valor actual. La ganancia conjunta de ambos queda en el efecto del dólar.
- **Split de NVIDIA 10 a 1:** 5 títulos pasan a 50, el valor no cambia y el costo se reparte. Un salto con forma de split sin registro detiene el cálculo.
- Si el SIC no tiene precio, se estima con EE. UU. × FIX y se etiqueta "Estimado". Si el precio local difiere más de 3% del estimado, avisa. Ese 3% es una tolerancia técnica por afinar en la prueba real, no una regla de inversión.

## Historial disponible
- Se pide un período y se mide lo que haya: "Pediste 365 días y solo hay 110".
- Menos de un año no se anualiza.
- La variación típica exige más de 60 precios y ningún hueco mayor a 7 días.
- El rendimiento anual considera las fechas en que entró y salió el dinero.
- También calcula rendimiento real con INPC y qué habrían dado los CETES renovándolos en el mismo período.

## Privacidad
- Cantidades, costos, fechas de compra y saldos **no son parámetros** del módulo que consulta: solo recibe emisoras y fechas. Hay una prueba que intenta colarlos.
- En EE. UU. se pide el mercado completo, así que el precio diario no revela qué tienes. La primera carga de historia y eventos sí nombra la emisora.
- **EODHD sí ve las claves mexicanas y del SIC**, y con ellas podría inferir qué sigues. Nunca cuánto.
- Los errores del proveedor se guardan sin su mensaje, porque podría traer la clave.
- Los precios descargados tampoco pueden ir al repositorio público, por licencia.

## Pruebas
`tests/mercado.test.mjs`, 22 pruebas. Incluye 400 historias al azar de compras, ventas, dividendos y splits: las partes siempre suman el neto, comparado con un cálculo aparte de dinero que entra y sale.

## Límites
- **Nada se ha probado con respuestas reales.** Los adaptadores siguen la documentación; al conectar puede haber ajustes.
- La clave del INPC (SP1) falta confirmarla en el catálogo de Banxico.
- Si un proveedor devuelve los eventos en varias páginas, se marca incompleto, pero todavía no pide la segunda.
- Las distribuciones de FIBRAs no se toman de EODHD, porque no cuadran. Se capturan del estado de cuenta.
- No calcula tu declaración de impuestos: registra lo retenido según tu estado de cuenta.
- Las ventas usan costo promedio, igual que el resto de la app.
- Faltan fondos de inversión mexicanos: no hay fuente gratuita y permitida.

## Para conectarlo
1. Terminar N2 y aprobar el servidor propio.
2. Crear tú las cuentas gratuitas y guardar las claves solo en los secretos de ese servidor.
3. Prueba de 10 días de mercado del plan (VOO, NVDA, FUNO11 y una acción local contra tu casa de bolsa).
4. Unir con N1 y agregar pantallas.
