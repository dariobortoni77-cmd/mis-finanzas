# Rama `integracion-crecimiento`
Une `radar-avanzado` (que ya trae `crecimiento-norte` y `n3-inversiones`), `confianza-norte`, `almacenamiento-norte` y `automatizacion-norte`. Sirve para comprobar que todo funciona junto; no está lista para publicarse.

- `js/crecimiento-ui.js` conecta el motor con `confianza.gate()` y `preferencias.learned()`: una propuesta con datos vencidos o faltantes no se recomienda.
- `sw.js` lleva los archivos de todas las ramas.
- Pruebas propias: `tests/union-crece.test.mjs` y `tests/union-motor.test.mjs`.
- Todo se probó con datos inventados. Falta Safari en iPhone y Mac.
