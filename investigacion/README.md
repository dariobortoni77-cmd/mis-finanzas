# Investigación financiera: piezas locales

Diseño y evaluación. Sin modelos, sin red, sin proveedores y sin datos reales. La app no carga nada de esta carpeta.

| Archivo | Qué hace |
|---|---|
| `preguntas.js` | Reglas que mandan una pregunta a tus datos, a un dato público, a leer documentos o a ninguna parte |
| `guia.js` | Si las reglas no bastan, ofrece hasta tres opciones. Nunca elige IA sola |
| `contexto.js` | Recuerda la cifra que tocaste y arma, con una lista cerrada, lo único que podría salir |
| `evidencia.js` | Formato común para estados financieros, noticias, eventos, precios y redes. Señala lo viejo, contradictorio o incompleto |
| `utilidad.js` | Mide si una investigación dice algo que los cálculos no decían |
| `mide.mjs` | Mide las preguntas contra un archivo de casos |
| `casos/preguntas-gastadas.txt` | Casos de desarrollo. Los reservados se guardan fuera del repositorio |

Pruebas: `node --test investigacion/investigacion.test.mjs`
