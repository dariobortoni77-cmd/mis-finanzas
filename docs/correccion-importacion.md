# Corrección de importaciones

Rama `correccion-importacion`, desde la 2.2.1. Sin publicar. Cambia `js/importer.js` y la pantalla de importar en `js/app.js`; no necesita el importador nuevo. Quien publique sube la versión y la caché.

| Falla en la versión publicada, reproducida | Ahora |
|---|---|
| De dos cargos idénticos por revisar, el segundo se perdía sin avisar | Salen los dos |
| Un segundo pago parcial igual a la tarjeta, hasta 3 días después, se omitía | Se registra |
| El mismo archivo importado en dos dispositivos sin conexión quedaba doble | Queda una vez |
| Deshacer y volver a importar perdía lo que estaba por revisar | Vuelve a salir |
| Un cargo pendiente que cambia de fecha al confirmarse se registraba otra vez | Pregunta, si el anterior ya no viene en el archivo |

Lo que se parece a algo registrado sin ser idéntico (mismo monto, hasta 3 días) sigue omitiéndose, pero ahora se enseña con qué se emparejó y puedes decir que es otro.

## Lo ya perdido
Al importar otra vez el mismo archivo, los cargos que se perdieron aparecen por revisar. **Si ya los capturaste a mano, se emparejan** hasta con 3 días de diferencia. Después de publicar conviene reimportar los archivos anteriores.

## Límites
- Dos renglones idénticos dentro de un archivo se tratan como dos movimientos reales. Si el banco repitió el renglón por error, hay que descartar uno.
- Un pendiente que se confirma en un archivo que ya no cubre su fecha, o con otro monto (propina, gasolina), no se reconoce y entra como nuevo.
- Si deshaces en un dispositivo, también se quita en el otro.
- Mientras un dispositivo siga en 2.2.1, importar en los dos puede duplicar lo que se registra directo.

Pruebas: `node tests/importacion.test.mjs` (14, con 1,500 historias al azar) y `node tests/importacion-navegador.mjs` (la app real).
