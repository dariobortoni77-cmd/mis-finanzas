# Rendimiento con 1, 3 y 5 años de uso

Historial inventado: unos 3.5 movimientos diarios, con su diario de cambios. Chromium con el procesador frenado 4 veces. **No es un iPhone**: sirve para comparar, no como promesa.

| Medida | 1 año | 3 años | 5 años |
|---|---|---|---|
| Movimientos | 1,315 | 3,877 | 6,512 |
| Abrir | 1.7 s | 2.3 s | 3.4 s |
| Desbloquear y ver Inicio | 0.3 s | 0.3 s | 0.6 s |
| Dibujar Inicio | 0.6 s | 0.8 s | 1.3 s |
| Las demás pantallas | hasta 0.2 s | hasta 0.25 s | hasta 0.3 s |
| Guardar un movimiento | 0.2 s | 0.6 s | 0.8 s |
| Espacio en el teléfono, cifrado | 0.2 MB | 0.6 MB | 0.9 MB |
| Memoria | 7 MB | 10 MB | 14 MB |

Repetir: `node tests/rendimiento-navegador.mjs 1,3,5`. Varía entre corridas, sobre todo si se ejecutan varias a la vez.

## Problemas reales encontrados
1. **Inicio dejaba de responder.** El recordatorio revisaba todo el diario una vez por cada registro: 0.25 s con un mes, 2.4 s con tres y 10 s con seis, sin frenar el procesador. Con un año y el procesador frenado no abría en 60 s. Ahora tarda 1 ms. Venía de las pantallas provisionales; la 2.5 y la candidata 2.6 no lo tienen.
2. **El espacio no alcanzaba.** Sin comprimir, cinco años cifrados pasan de 5 MB, y Safari da cerca de eso. Norte de prueba ahora comprime antes de cifrar. La app publicada no cambia.
3. **Guardar copiaba todo el diario dos veces.** Ahora se comparte, porque sus registros nunca se modifican.
4. **Historial comprobaba miles de registros para mostrar 60.** Ahora solo los que muestra.
5. **Los mismos saldos se sumaban cientos de veces por dibujo.** Se suman una vez, con el mismo orden y redondeo.

`tests/rendimiento.test.mjs` compara cada optimización contra el cálculo directo: los resultados son idénticos.

## Pendiente de tu decisión: la sincronización
Hoy cada cambio sube el archivo completo:

| | 1 año | 3 años | 5 años |
|---|---|---|---|
| Como hoy | 1.3 MB | 3.8 MB | 6.4 MB |
| Comprimido | 0.2 MB | 0.6 MB | 0.9 MB |
| Solo lo nuevo (`compacto.js`) | unos KB | unos KB | unos KB |

Los dos modos ya existen y siguen apagados. Recomiendo activar «solo lo nuevo» cuando Norte se publique.

## Límites
- Sin medir en un iPhone: falta tiempo real, memoria y cuánto espacio da Safari.
- Abrir incluye cargar los archivos sueltos de la app. Juntarlos lo aceleraría, pero pide un paso de construcción que hoy no existe.
- Las fotos se guardan aparte y no están en la tabla.
