# Fase 3A.1 · Prueba en Cloudflare real

26 y 27 de diciembre de 2026, de 23:48 a 03:26 UTC. Plan gratuito, solo datos ficticios.

**Etiquetas:** **[Medido]** en Cloudflare real · **[Leído]** en su documentación oficial · **[Estimado]** cálculo a partir de mediciones · **[No medido]**.

## 1. Veredicto: viable gratis, con cambios

- **El diseño original no cabe.** La corrida nocturna usa 28 ms de CPU típicos y hasta 54 ms; el límite gratuito es de 10 ms [Medido, Leído].
- **Recomendado: hacer el trabajo pesado en un Durable Object**, un programa de Cloudflare con su propia base, incluido en el plan gratuito. La tarea programada solo lo despierta y usó 4.3 ms como máximo. El radar con 1,500 empresas usó de 298 a 341 ms; el límite publicado ahí es de 30 segundos [Medido, Leído].
- **Plan B: leer el archivo en partes y guardar en D1.** Funcionó 53 de 53 veces, pero 5 pasaron de 10 ms (máximo 13.7). Queda justo.
- **No hace falta el plan de pago** con lo medido hasta hoy.

## 2. Qué se probó

- 13 Workers y 2 bases D1 con prefijo `prueba-3a-`, sin dirección pública ni rutas. Todo se ejecutó con tareas programadas reales.
- Un proveedor simulado entregó un archivo con el formato de Massive: 11,500 símbolos, 1.30 MB (380 KB comprimido). Otro de 1.87 MB midió el crecimiento.
- La CPU es la que reporta la analítica de Cloudflare para cada ejecución, no un cronómetro propio. Cada corrida dejó además una fila en una bitácora, y su costo está incluido en las cifras.
- **Muestra:** 677 ejecuciones programadas: 661 terminaron y 16 fueron cortadas, todas en la prueba que gasta CPU a propósito.
- **Plan gratuito confirmado:** Cloudflare rechazó una sexta tarea programada y también subir el límite de CPU, citando el plan gratuito.

## 3. CPU por ejecución, en milisegundos [Medido]

| Trabajo | n | P50 | P90 | P99 | Máx. | Más de 10 ms |
|---|---|---|---|---|---|---|
| Control: casi nada, más la bitácora | 70 | 1.8 | 3.4 | 3.8 | 3.8 | 0 |
| Recibir y preparar archivo de 1.3 MB | 35 | 13.2 | 18.6 | 23.3 | 23.3 | 32 |
| Recibir y preparar archivo de 1.9 MB | 35 | 17.6 | 27.2 | 33.9 | 33.9 | 35 |
| Descargar un archivo real externo de 1.4 MB | 68 | 9.0 | 11.4 | 17.4 | 17.4 | 20 |
| Interpretar el archivo en el Worker | 68 | 13.6 | 18.4 | 22.1 | 22.1 | 66 |
| Carga en D1, 1.3 MB | 24 | 24.0 | 33.6 | 43.0 | 43.0 | 24 |
| Carga en D1, 1.9 MB | 11 | 35.5 | 39.8 | 41.0 | 41.0 | 11 |
| **Diseño original: carga, radar y aviso** | 35 | **28.0** | 44.0 | 54.1 | **54.1** | **35** |
| Lectura en 2 partes, sin guardar | 35 | 6.5 | 10.2 | 11.6 | 11.6 | 5 |
| Lectura en 4 partes, sin guardar | 34 | 4.5 | 5.6 | 10.2 | 10.2 | 1 |
| **Plan B: 4 partes en D1 y cierre** | 53 | **6.0** | 9.8 | 13.7 | **13.7** | **5** |
| Paquete del iPhone, llave y cifrado del aviso | 67 | 3.4 | 5.8 | 10.0 | 10.0 | 1 |
| **Tarea que despierta al Durable Object** | 25 | **1.9** | 3.4 | 4.3 | **4.3** | **0** |

Con menos de 100 corridas por fila, el P99 equivale casi siempre al máximo. "Interpretar" tuvo 77 ejecuciones; Cloudflare reportó algunas agrupadas y quedan 68 datos de CPU.

**Dentro del Durable Object:**

| Trabajo | n | CPU | Resultado |
|---|---|---|---|
| Noche completa, 50 empresas y 252 sesiones | 26 | P50 43 ms, máx. 126 | 26 correctas |
| Radar, 1,500 empresas y 252 sesiones | 3 | 298, 328 y 341 ms | 3 correctas |
| Noche con gasto extra a propósito | 9 | 1.2 a 1.6 s en las 7 correctas | 7 correctas, 2 fallas |

El radar de 1,500 empresas repitió 30 veces las 50 reales solo para leer 770,994 filas; no guardó los resultados.

**Arranque en frío:** cuesta algo más. En el plan B, P50 de 7.5 ms en frío y 5.3 en caliente. Una tarea diaria casi siempre arrancará en frío, así que esa es la cifra que importa.

**Corrección a la fase 3A:** estimé de 4 a 6 ms para recibir y entregar el archivo. En Cloudflare real son 13 ms, y 24 con la carga en D1.

## 4. ¿Cloudflare aplica el límite?

Sí, pero no de inmediato [Medido]. Una tarea que gastaba de más a propósito cada minuto:

- pasó 16 veces seguidas, con ejecuciones de hasta 402 ms;
- recibió el primer corte a los 16 minutos (`exceededResources`);
- terminó con 16 cortes en 70 ejecuciones: 11 a unos 50 ms y 5 entre 356 y 1,773 ms;
- entre cortes, otras de más de 1 segundo todavía pasaron.

Esto coincide con la documentación: hay tolerancia si el exceso es poco frecuente y corte si es constante [Leído]. El diseño original no fue cortado en 35 corridas. Es posible que funcione una vez al día, **pero dependería de una tolerancia sin garantía**. Una ejecución cortada tampoco alcanza a registrar su propio error.

## 5. Confiabilidad [Medido]

| Comprobación | Resultado |
|---|---|
| Archivo dañado, incompleto o proveedor caído | 15 de 15: error registrado y nada guardado |
| Día sin mercado | 5 de 5: no es error y no guarda sesión |
| Repetir la misma sesión | Sin duplicados en las dos bases |
| Plan B | 10 noches completas, cada una con 11,500 registros y 1,500 empresas |
| Tareas perdidas o repetidas | Ninguna; las 16 cortadas sí arrancaron |
| Puntualidad | P50 0.6 s de retraso, P99 1.3 s, máximo 1.3 s |

- Una tarea nueva o modificada tarda de 6 a 9 minutos en empezar.
- **Dos fallas del Durable Object, ambas "Network connection lost" y con gasto extra.** La primera coincidió con una actualización que yo publiqué en ese momento. La segunda usó 23 segundos de CPU en un trabajo que normalmente toma 1.3; **no encontré la causa**. Por eso el diseño debe reintentar.

## 6. Cuotas gratuitas

| Recurso | Uso diario esperado, 1,500 empresas | Límite diario | Uso |
|---|---|---|---|
| Filas leídas | ~415,000 [Medido en simulador, fase 3A] | 5 millones | 8% |
| Filas escritas | ~3,030 [Medido en simulador, fase 3A] | 100,000 | 3% |
| Ejecuciones de Workers | menos de 100 [Estimado] | 100,000 | menos de 1% |
| Tiempo activo del Durable Object | menos de 1 GB-s [Estimado] | 13,000 GB-s | menos de 1% |
| Almacenamiento, 2 años | ~40 MB [Medido en simulador, fase 3A] | 5 GB en total | menos de 1% |
| Tareas programadas | 1 a 3 | 5 por cuenta | cabe |

La cuota del Durable Object se cuenta por separado de la de D1 y con los mismos límites de filas [Leído].

La carga inicial de dos años, unas 756,000 filas, sigue necesitando 8 días o más repartida.

**Consumo de la prueba en D1:** 506,913 leídas y 32,735 escritas el día 26; 4,452,868 y 33,193 el día 27. No se rebasó ninguna cuota. No hubo cobros ni se pidió tarjeta.

## 7. Lo que no se pudo medir

- La descarga desde Massive; el archivo externo de comparación vino de otro sitio.
- La entrega de un aviso a un iPhone real. El aviso se cifró y firmó, pero nunca se envió.
- El cálculo en el iPhone. Queda como reserva.
- El Durable Object **guardando** 1,500 empresas con dos años de historia: excede la cuota diaria de escritura.
- El comportamiento con una corrida diaria durante semanas.
- Si la tolerancia de Cloudflare cambiará.

La documentación da 30 segundos de CPU a los Durable Objects sin separar plan gratuito y de pago. En esta cuenta gratuita sí terminaron trabajos de más de 1 segundo.

## 8. Recomendaciones para la siguiente fase

1. **Pasar carga, historia y radar a un Durable Object con SQLite.** Las consultas de la fase 3A funcionaron ahí sin reescribirlas.
2. **Dejar la tarea programada solo para despertarlo.** No debe tocar el archivo.
3. **Dividir la noche en pasos que se puedan repetir** y reintentar en los minutos siguientes, como hizo el plan B. Guardar cada paso completo o nada.
4. **Detectar la ausencia de resultado.** La app debe mostrar la fecha del último cierre y avisar si está atrasado, porque una corrida cortada no deja registro.
5. **No interpretar el archivo dentro del Worker** ni confiar en la tolerancia sobre 10 ms.
6. **Medir al empezar** una semana de corridas diarias, primero con datos ficticios. Si una noche normal pasa de 5 segundos de CPU o falla más de una vez, revisar antes de seguir.
7. **Si el Durable Object no convence, usar el plan B con más de 4 partes.** Partes más pequeñas deberían bajar la CPU [Estimado].

## 9. Limpieza verificada

Antes de empezar, la cuenta estaba vacía. Al terminar se borraron los 13 Workers, las 2 bases y el Durable Object. Dos listados posteriores, el último a las 03:30 UTC del 27 de diciembre, devolvieron cero Workers, bases, objetos y tareas programadas.

No se modificó la aplicación ni la rama `main`, y no se usó el repositorio de datos.

## 10. Reproducir

El código está en `poc/fase3a1/`, con instrucciones en su README. Las mediciones por ejecución están en `poc/fase3a1/resultados.csv`.
