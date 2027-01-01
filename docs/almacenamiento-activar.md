# Almacenamiento: qué está listo y cómo se activa

30 de diciembre de 2026. Todo está **apagado**. El porqué y las medidas están en `estrategia-almacenamiento.md` (rama `almacenamiento-norte`).

| Qué crece | Solución | Efecto medido | Estado |
|---|---|---|---|
| GitHub: cada cambio sube todo el archivo | Archivo base y otro pequeño con lo nuevo (`js/compacto.js`) | 1,016 → 9 MB al año | Lee y escribe; apagado |
| Espacio del teléfono | Comprimir antes de cifrar (`opciones.comprime` en `js/vault.js`) | Casi siete veces menos | Lee las dos formas; apagado |
| Fotos en el teléfono | Guardarlas en binario (`opciones.binario` en `js/comprobantes.js`) | 44% menos | Lee las dos formas; apagado |
| Fotos sin copia | Respaldo aparte, cifrado y opcional | No aplica | Listo en `infra-2.5` |

## Por qué en dos versiones
Una versión anterior no puede leer los formatos nuevos. Si se activan de golpe, un dispositivo atrasado se queda sin sincronizar y no se puede volver a la versión anterior.

1. **Primera versión:** aprende a leer. No escribe nada distinto. Se puede volver atrás sin hacer nada.
2. **Al menos dos semanas después**, con el iPhone y la Mac actualizados y un respaldo reciente: se activa el teléfono (comprimir, fotos en binario) y después GitHub.
3. **Regresar:** se apaga y se guarda una vez en el formato de siempre. En GitHub, `vuelve()` lo hace y comprueba que no falte nada.

Un dispositivo viejo que encuentre el formato nuevo se detiene sin escribir encima.

## Comprobado sobre la 2.5 experimental
Con las reglas nuevas para unir movimientos: 60 historias al azar con tres dispositivos y cortes de conexión, y 120 rondas de activar y regresar. Nada se perdió. La 2.1.1, la 2.2.1 y la 2.3 no escribieron encima. No está probado en Safari ni en un iPhone.
