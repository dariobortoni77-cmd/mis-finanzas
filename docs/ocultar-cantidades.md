# Ocultar cantidades

Con el modo encendido los montos **no están en la página**: ni borrosos, ni en etiquetas, ni en campos. Antes se difuminaban, y VoiceOver, copiar y buscar en la página los leían.

## Cómo funciona
- `js/ocultar.js` vigila cada cambio de la pantalla y lo tapa antes de que se dibuje. Una pantalla nueva nace protegida.
- Todo número se tapa, salvo fechas, horas y lo marcado con `data-pub` (el teclado al registrar, el buscador).
- `data-res` reserva bloques enteros: conclusiones y recomendaciones dicen cómo estás aunque no lleven números. Las hojas de análisis piden mostrar las cantidades para abrirse.
- Los campos se ven vacíos y conservan su valor. Guardar sin tocarlos no cambia nada; escribir encima sí. Mientras escribes, ves lo que escribes.
- La preferencia es de cada dispositivo (`mf-oculta`, en claro: solo dice si ocultas) y se escribe al instante. Si no se puede leer, se oculta.
- Si el filtro fallara, la pantalla se queda sin contenido en lugar de mostrar montos.

## Qué no cubre
- Nombres de cuentas, comercios, claves de inversiones y cuántos movimientos hay. Siguen visibles para poder usar la app.
- Los archivos que exportas tú (CSV, respaldo sin cifrar, diario).
- Lo que escribas en ese momento, y las fotos de comprobantes.

## Al cambiar de app
La pantalla queda en blanco con `blur` (solo en pantallas táctiles), `visibilitychange`, `pagehide` y `freeze`, con o sin el modo encendido.

## Por comprobar en un iPhone real
Chromium no demuestra nada de esto:
1. Abrir Norte desde la pantalla de inicio, deslizar al selector de apps: la miniatura debe verse en blanco. iOS decide cuándo toma esa foto.
2. Lo mismo con una llamada entrante, el centro de control y el botón de bloqueo.
3. Volver: la pantalla reaparece sin tener que tocarla, también después de elegir una foto o un archivo y de usar Face ID.
4. Con VoiceOver: los montos se leen como puntos o no se leen, y los campos dicen «Oculto».
5. Seleccionar, copiar y «Buscar en la página»: no aparece ningún monto.
6. Girar la pantalla y abrir el teclado con el modo encendido: sin destellos.

## Pruebas
`node --test tests/ocultar.test.mjs` y `node tests/ocultar-navegador.mjs` (tres personas con situaciones opuestas deben verse idénticas).
