# ¿Norte te sirve?

Plan > Crecer mi patrimonio > ¿Norte te sirve?

- **Impacto:** beneficio comprobado, costo y lo que queda. Lo estimado va aparte y no se suma. "De dónde sale" muestra cada decisión; una inversión que subió se ve, pero no cuenta como mérito.
- **Nueve medidas de 30 días:** tiempo de registro, cierre semanal, diferencias con el banco, duplicados y faltantes, recomendaciones útiles, ahorro conservado, beneficio, avisos repetidos e información vencida. Cada una dice si es medida, calculada o estimada, y si falta algo explica por qué.
- **Medición de tiempos y avisos:** apagada hasta encenderla. Se guarda solo en el dispositivo (`mf-uso-v1`), sin montos ni nombres, y se puede borrar.

Archivos: `js/uso-ui.js` (nuevo), `js/uso.js`, y ganchos `mide` en `app.js` (closeSheet, txSheet, visibilitychange, `UX`) y `crecimiento-ui.js` (inicio, detalle, cierre).

**Límites:** cada dispositivo mide lo suyo y no se juntan. Si sales del cierre a corregir algo, el tiempo empieza de nuevo. Un aviso resuelto por otro camino cuenta como no atendido.

Prueba: `node tests/utilidad-navegador.mjs` (Chromium; no es un iPhone real).
