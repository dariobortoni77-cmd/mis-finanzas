# Precios de mercado en tus inversiones

Rama `n3-inversiones`, sobre `norte-integracion` y la 2.2 publicada. **Sin publicar.** Proveedores simulados y precios inventados: ninguna consulta real.

## Piezas
| Archivo | Qué hace |
|---|---|
| `js/norte/inversiones.js` | Decide qué precio aplicar, detecta splits y dividendos, mide atraso y rendimiento. Sin pantallas ni red |
| `js/norte/inversiones-ui.js` | Pantallas mínimas con los estilos actuales |
| `js/norte/norte.js` | Además de precios, pide splits y dividendos. Van en una consulta aparte: si fallan, no detienen los precios |
| `js/core.js` | `holdings` aplica los splits que confirmaste |

Se reutiliza: consultas, cotización y fórmulas de N3; límites de atraso de `diagnostico.js`; valor, patrimonio y ganancias de `core.js` y `rendimientos.js`; formularios actuales.

## Reglas
| Caso | Qué pasa |
|---|---|
| Precio nuevo | Se aplica si tocas «Usar estos precios» o si activaste la actualización automática. Viene apagada |
| Escribiste un precio ese día o después | Se conserva el tuyo hasta que haya un cierre posterior |
| Primer precio de una emisora | Se compara con el tuyo. Si difiere más de 15%, o no había, pregunta. El 15% es una tolerancia técnica para detectar otra emisora, no una regla de inversión |
| Mismo valor en EE. UU. y SIC | Cada uno usa su mercado y su moneda |
| Sin precio del SIC | Se estima con EE. UU. y el FIX, marcado como estimado. En la BMV nunca: la misma clave puede ser otra empresa |
| Split | El precio espera a que confirmes tus títulos. El costo total no cambia |
| Salto con forma de split, sin registro | El precio espera a que lo confirmes |
| Dividendo | Se propone el bruto con los títulos que tenías en la fecha de corte. No se registra solo ni se inventa la retención |
| Dólar | FIX de Banxico con su fecha. Tu casa de bolsa puede usar otro |
| Dato corregido por el proveedor | Se aplica una vez. Dos dispositivos no se corrigen entre sí sin fin |

Lo único que se escribe sin preguntar, si activas la opción, es precio y tipo de cambio. Títulos, efectivo y costo no cambian.

## Atraso
| | Al día | Atrasado | Vencido |
|---|---|---|---|
| Precio | Hasta 1 jornada | 2 a 5 | Más de 5 |
| Dólar | 5 días | 6 a 15 | Más de 15 |

Aplica también a precios escritos a mano. El patrimonio conserva el último valor conocido y lo dice. El bloqueo de decisiones con precios de más de 5 días (`STALE_PRICE`) sigue igual.

## Rendimiento por inversión
- Total con dividendos y comisiones, y anual según las fechas en que entró tu dinero. Con menos de un año no se anualiza.
- En dólares se mide en dólares; el efecto cambiario ya lo separaba la app.
- En el SIC se separa inversión, dólar y diferencia local, si hay datos de la fecha de compra.
- Si falta costo o fecha de compra, dice qué falta.

## Límites
- Nada probado con respuestas reales, iPhone real ni Safari.
- Se piden unos 40 días de historia: en compras más antiguas del SIC no se separa el dólar.
- Los splits poco comunes (3 a 2) que el proveedor no registre no se detectan.
- Solo se proponen dividendos de los últimos 120 días y de EE. UU. o SIC. Los de la BMV y FIBRAs se capturan a mano.
- Si en dos dispositivos sin conexión respondes cosas distintas sobre la misma emisora, queda la más reciente.
- Un dispositivo con la versión 2.2 no conoce los splits confirmados: mostraría mal esa posición hasta actualizarse. Hay que actualizar ambos el mismo día.
- Con la misma inversión en dos casas de bolsa, el valor total es correcto, pero la app la asigna completa a una (defecto anterior de `holdings`, pendiente).
- La emisora mexicana debe estar en la lista del servicio para tener precio.

## Pruebas
`tests/inversiones-mercado.test.mjs` (20) y `servicio/pruebas/inversiones.mjs` (app real en Chromium, iPhone y Mac simulados, 10 pasos).
