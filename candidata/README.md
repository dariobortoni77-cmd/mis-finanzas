# Verificación de la candidata con registro de precios

Compara la versión publicada con la candidata. Datos inventados. No publica ni cambia nada.

- `pruebas/iguales.mjs`: llama a todas las funciones que reciben el estado en las dos versiones y compara resultados. `VIEJA=… CAND=… PARTE=0/4`
- `pruebas/datos.test.mjs`: respaldos, sincronización, relojes, correcciones y registros antiguos. `VIEJA=… CAND=… OTRA=…`
- `pruebas/navegador.mjs`: actualizar, usar sin internet, volver atrás y regresar, con la app instalada en Chromium
