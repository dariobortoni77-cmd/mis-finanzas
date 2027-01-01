# Laboratorio

Métodos y pruebas con **datos inventados**. La app no carga nada de aquí. Ningún resultado dice algo del mercado real ni es una recomendación.

| Archivo | Qué hace | Usa de Norte |
|---|---|---|
| `valoracion.js` | Diez métodos de valoración. Cada resultado guarda sus datos, supuestos y huella para repetirlo | – |
| `estadistica.js` | Sharpe con su error, ajuste por haber probado muchas, sobreajuste, prueba conjunta, periodos necesarios | – |
| `mercado.js` | Mercado inventado: quiebras, compras, divisiones, atrasos, correcciones. `vista()` impide pedir el futuro | – |
| `evaluador.js` | Simula con costos y liquidez; protocolo escrito antes, intentos contados y reserva de un solo uso | `js/diario.js` |
| `descubre.js` | Qué investigar cada semana entre miles de empresas, y por qué. Sin calificación ni precio objetivo | `js/diario.js` |
| `portafolio.js` | Espejos en VOO y CETES, Sharpe y Sortino, expectativa, descartadas y calidad de la decisión | `js/motores/*` |
| `reglas-prueba.js` | Reglas de juguete para probar el laboratorio. No son estrategias propuestas | – |
| `medidas/` | Scripts de medición | – |

Pruebas: `node --test laboratorio/*.test.mjs`

Mediciones: `node laboratorio/medidas/trampas.mjs 0 todas` · `calibra.mjs 0 1 200` · `descubre.mjs 5000 40 1`

Una cartera sola con contabilidad completa se prueba con `js/motores/laboratorio.js`; este laboratorio se ocupa de universos grandes y de comparar muchas estrategias.
