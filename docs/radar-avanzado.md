# Radar avanzado (rama `radar-avanzado`)

Sin publicar y en modo experimental. Une `n3-inversiones` con `crecimiento-norte`. Todo se probó con un mundo inventado; no hay proveedores conectados, tareas programadas ni IA encendida.

| Ritmo | Módulo | Resultado |
|---|---|---|
| Diario | `vigilancia.js` (ya existía) | Avisa solo de lo fuera de lo normal |
| Por acontecimiento | `vigilancia.js` (ya existía) | Hasta tres investigaciones al día; el resto espera en cola, primero lo importante |
| Semanal | `critica.js` y `cartera.js` | Argumentos a favor y en contra, alternativas y revisión de lo que tienes |
| Mensual | `negocios.js` | Hasta tres ideas nuevas de ingreso; ninguna trae una ganancia estimada |

- `seguimiento.js`: mantener, aumentar, reducir o vender con el simulador de la app. La tesis original no se reescribe.
- `impacto.js`: convierte un hecho con fuente y fecha en pesos sobre lo que tienes. Lo que no te afecta solo se cuenta.
- `ritmos.dia(ix, lab, estado, fecha, opciones)` ejecuta un día: llama a `runDay` y le suma la crítica, tu cartera y las ideas del mes. Decide qué revisar; cuándo corre y sus topes son del servicio (`servicio/src/agenda.js`).
- Se prueba en `laboratorio.html`, pestaña Avanzado.

## Lo que no afirma
- Las tasas de falsas alarmas de las simulaciones miden el método en mundos inventados. No son la probabilidad de acertar una inversión y no aparecen en ninguna conclusión.
- El Radar no ha demostrado rendir más que un ETF amplio. Solo alimenta el portafolio virtual.

## Falta para usarlo de verdad
Datos reales autorizados, noticias con fuente y licencia, lectura con IA autorizada y al menos 36 meses de registro según el protocolo existente.
