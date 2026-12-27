# Prueba en Cloudflare real · Fase 3A.1

Mide la CPU por ejecución contra el límite gratuito de 10 ms. Solo datos inventados; los Workers no tienen dirección pública.

- `npm install` y `node herramientas/local.mjs`: ensayo en el simulador, sin cuenta.
- `node herramientas/nube.mjs listar | crear | ronda 1 | ronda 2 | ronda 3 | ronda 4 | frio MIN | medir | escala | parar | limpiar`: prueba real. Necesita `CLOUDFLARE_API_TOKEN` y, detrás de un proxy, `NODE_USE_ENV_PROXY=1`.

`limpiar` borra solo los Workers `prueba-3a-*` de la lista y las dos bases creadas por la prueba.

Resultados por ejecución en `resultados.csv`; el análisis está en `docs/fase3a1-cloudflare.md`.
