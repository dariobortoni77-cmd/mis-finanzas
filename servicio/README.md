# Servicio de Norte

**No está publicado.** Explicación y límites: `docs/norte-mejoras.md`.

- `src/`: servicio. `dispositivo/`: piezas para la app. `pruebas/`: todo con datos ficticios.
- `npm ci`, y después `npm test`, `npm run consumo`, `npm run alarmas` y `npm run navegador` (requiere Playwright).
- `node pruebas/anio.mjs` simula un año. `SOLO=3,4 node pruebas/revision.test.mjs` corre una parte.
- `../prueba-iphone/`: prueba temporal de avisos, separada de Norte. Procedimiento: `docs/norte-prueba-iphone.md`.
- `BUZON` es el secreto que comparten el servicio y la bóveda: sin él no se acepta ningún archivo del depósito.
- No hay configuración de despliegue a propósito: crearla requiere autorización.
