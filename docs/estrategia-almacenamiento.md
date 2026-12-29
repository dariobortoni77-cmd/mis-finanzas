# Almacenamiento de Norte para los próximos años

29 de diciembre de 2026. **Todo está apagado y sin publicar.** Las cifras de movimientos, GitHub y Radar vienen de [almacenamiento.md](almacenamiento.md). **[M]** medido en Chromium con datos inventados, no en un iPhone. **[E]** estimado.

## Dónde vive cada cosa
| Qué | Dónde | ¿Otros dispositivos? | ¿En el respaldo? | Si pierdes el iPhone |
|---|---|---|---|---|
| Movimientos, cuentas, metas | Dispositivo y GitHub, cifrado | Sí | Sí | Se recupera |
| **Fotos de comprobantes** | **Solo el dispositivo donde la tomaste** | No | **No** | **Se pierden** |
| **Registro del Radar** | Base local (aún sin conectar) | No | **No** | **Se perdería** |
| Precios de mercado | Se vuelven a bajar | No hace falta | No, a propósito | Se bajan otra vez |

## Riesgos, en orden
1. **Las fotos no tienen copia.** Si importa por garantía, factura o aclaración, hoy conviene guardarla también en Fotos o Archivos.
2. **El espacio pequeño del teléfono.** Con 5 años cabe una copia automática en vez de tres; con 10, ninguna; con 20 no cabe el archivo principal **[M]**. Es lo primero que hay que resolver.
3. **iOS puede borrar datos locales** si falta espacio. Borra lo de un sitio completo, no solo una parte ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)). Norte ya pide conservarlos; el sistema decide.
4. **GitHub crece 1,016 MB al año** con un año de datos y ocho cambios al día **[M]**. Con el formato compacto, 9 MB.

## Fotos
| | Por foto [M] | 100 al año | 500 al año |
|---|---|---|---|
| Original de la cámara | 1.6 a 4.4 MB | 160 a 440 MB | 0.8 a 2.2 GB |
| Como se guarda hoy | 0.29 a 0.38 MB | 29 a 38 MB | 140 a 190 MB |
| **Guardada en binario** | 0.16 a 0.22 MB | 16 a 22 MB | 80 a 108 MB |

Medido con dos comprobantes inventados, uno con mucho grano. Lo guardado hoy pesa 1.8 veces la foto porque se convierte dos veces a texto. Guardarla en binario ahorra 44% sin perder calidad. Bajar más la resolución ahorra 9 a 18% y puede volver ilegible un ticket: no conviene.

**Propuesta: un respaldo de fotos aparte.**
- No van en la sincronización: GitHub conserva todo lo que se sube, incluso lo borrado, y 500 fotos al año pesarían más que todos tus movimientos.
- Un botón **Respaldar fotos** crea un archivo cifrado con tu contraseña, por año. Lo guardas donde tú quieras.
- Cada archivo lleva una lista con la huella de cada foto. Al restaurar se comprueba una por una; las dañadas se dicen, las demás se recuperan, y ninguna existente se reemplaza.
- El respaldo normal diría cuántas fotos no incluye, para que nadie crea que sí van.
- Las fotos de otro dispositivo se pasan con ese mismo archivo.
- Borrar un movimiento no borra su foto de inmediato: 30 días, para poder deshacer.

## Radar
De 0.07 MB al año con 48 empresas a 0.68 MB con 500 **[M]**: cabe en el respaldo normal. Al conectarlo:
1. Incluirlo en el respaldo, como paquetes mensuales que ya vienen cifrados y comprobados.
2. No sincronizarlo al principio: un solo dispositivo lo lleva.
3. Los precios de Massive no entran en ningún respaldo: hay que poder borrarlos en 30 días.
4. Restaurar uno viejo no reemplaza al más completo. Esa regla ya existe.

## Copias de seguridad
| Copia | Protege de | No protege de |
|---|---|---|
| Automática en el dispositivo | Error tuyo o de Norte | Perder el teléfono |
| GitHub, cifrada | Perder el teléfono | Olvidar la contraseña |
| Archivo que guardas tú, cada mes | Perder la cuenta de GitHub | Olvidar la contraseña |

**La contraseña es el punto único de falla:** sin ella no hay forma de recuperar nada. Guárdala en Contraseñas de Apple o en papel, en un lugar seguro.

Una vez al año, abrir un respaldo en otro navegador y comprobar que los saldos coinciden. Un respaldo sin probar no cuenta.

## Orden de activación
Cada paso necesita tu autorización y un respaldo del día.

| Cuándo | Qué | Por qué en ese orden |
|---|---|---|
| 1. Después de la 2.3 | Versión que **sabe leer** lo comprimido y lo compacto, apagado | Una versión anterior no lo abriría |
| 2. Con iPhone y Mac al día | Comprimir en el dispositivo | De 0.4 a 0.06 MB por año: resuelve el riesgo 2 |
| 3. Dos semanas después | Formato compacto en GitHub | Resuelve el riesgo 4 |
| 4. Versión siguiente | Fotos en binario y su respaldo | Resuelve el riesgo 1 |
| 5. Al conectar el Radar | Radar dentro del respaldo | No antes: aún no guarda nada |

El historial que ya acumuló GitHub no se reduce con esto. No es urgente y reescribirlo sería irreversible; la opción segura es estrenar un repositorio privado y conservar el actual como archivo.

## Señales para actuar antes
- Menos de tres copias automáticas en el dispositivo.
- Repositorio de datos de más de 1 GB.
- Más de 200 fotos sin respaldar.

Norte podría decirlo en Ajustes con una línea. No hace falta un servicio nuevo ni pagar nada.
