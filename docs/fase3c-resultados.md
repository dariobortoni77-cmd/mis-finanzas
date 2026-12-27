# Fase 3C · Resultados de la primera versión de prueba

Rama `fase3c-motor`. Versión `2.0-pruebas`. **Sin publicar.** Solo datos ficticios.

## Qué hace

| Parte | Archivo | Qué resuelve |
|---|---|---|
| Capas | `js/capas.js` | Para qué es, dónde está y de dónde salió cada peso |
| Límites | `js/riesgo.js` | Preguntas guiadas, contradicciones, disposición contra capacidad |
| Simulador | `js/decisiones.js` | Ocho decisiones sobre una copia, antes y después, contra no hacer nada |
| Diario | `js/diario.js` | Registro que no se edita, con huella y seguimiento a ocho plazos |
| Pantallas | `js/decisiones-ui.js` | Sección "Decisiones" en Plan y acceso desde Inversiones |

## Reglas

- Cada peso tiene un solo propósito. El capital protegido es un piso de valor: no se suma.
- Sin límites aprobados o con datos faltantes no hay monto.
- Bajar el riesgo aplica hoy; subirlo tarda 7 días. Suspender, restaurar un respaldo o adelantar el reloj de otro dispositivo no acorta la espera.
- "Cuánto cabe" y "cuánto tendría sentido" son cálculos separados. El segundo exige tesis, condición de salida y escenarios propios. Si pierdes más de lo que ganarías, no da monto.
- Vender nunca se bloquea: solo se avisa si alguna proporción queda fuera de un límite.
- Límites y diario sobreviven a restaurar un respaldo. Solo "borrar todo" los elimina.

## Revisión independiente

Encontró 17 defectos: 6 de gravedad alta, 7 media y 4 baja. Todos corregidos y con prueba propia en `tests/decisiones.test.mjs`. Uno estaba en el motor de la 1.9: comprar en pesos títulos de una posición en dólares sin costo conocido aparecía como ganancia.

## Limitaciones

- Las caídas son supuestos fijos, no pronósticos.
- Precios, sector, tipo, comisión e impuesto se capturan a mano.
- Los ETF sin desglose no cuentan en el límite por empresa; se avisa.
- Una cuenta sin seguro registrado no se cuenta como pérdida; se avisa.
- Lo ya invertido en negocios solo lo limita el tope de negocios.
- Bajar la inflación registrada o cambiar el tipo de una inversión modifica los límites al instante.
- Borrar el último registro del diario directamente del archivo no se detecta.
- El seguimiento se captura a mano hasta que haya precios automáticos.
- La comparación usa años completos.
- No se probó en un iPhone físico, solo en un navegador que lo simula.
