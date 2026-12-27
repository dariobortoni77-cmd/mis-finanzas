# Servicio de Norte

Solo datos públicos. **No está publicado.** Explicación y límites: `docs/norte-infraestructura.md`.

- `src/`: servicio. `dispositivo/`: piezas para la app. `pruebas/`: todo con datos ficticios.
- `npm ci`, y después `npm test`, `npm run motor` y `npm run navegador` (requiere Playwright).
- `SOLO="Muertes" SEMILLAS=1-13 node pruebas/servicio.test.mjs` corre una parte.
- No hay configuración de despliegue a propósito: crearla requiere autorización.
