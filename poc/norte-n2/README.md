# Norte N2 · prueba de estabilidad de siete noches

Solo datos inventados. Diseño en `docs/norte-n2-propuesta.md`; ensayo local en `docs/norte-n2-ensayo-local.md`.

- `npm ci`
- `node herramientas/local.mjs`: 60 días con reloj virtual, las tres bases.
- `node herramientas/duras.mjs 40`: muertes al azar, tareas perdidas y proveedor muerto (después de `local.mjs`).
- `node herramientas/alarmas.mjs principal 3` o `fallas 24`: reloj y alarmas reales con el programa que se publicaría.
- `node herramientas/ensayo-nube.mjs`: publicar, recoger y limpiar contra una imitación local de la API (después de `local.mjs`).
- `node herramientas/nube.mjs revisar | publicar BASE FECHA [puerta] | parar | recoger | limpiar`: Cloudflare real. Requiere autorización y una clave en el entorno.

`src/ensayo.js` solo se usa en local: cambia el reloj, provoca muertes e imita la restauración, que el simulador no tiene.
