# Norte N2 · Prueba de estabilidad de siete noches: propuesta

27 de diciembre de 2026. **Estado: ensayo local autorizado y terminado; despliegue por autorizar. No se ha creado ningún recurso.** Los topes y cambios vigentes están en `norte-n2-ensayo-local.md`.

**Marcas:** [M] medido en Cloudflare · [L] leído en documentación oficial · [E] estimado.

## 1. Qué debe demostrar

Que el servicio elegido en la fase 3A.1 (un Durable Object, programa de Cloudflare con base propia) trabaja solo durante una semana, gratis, con 1,500 empresas ficticias distintas.

| Criterio | Aprueba si | Origen |
|---|---|---|
| Noches publicadas | 7 seguidas | Plan maestro |
| Fallas no provocadas | Como máximo 1, recuperada sin ayuda | Plan maestro |
| CPU de una noche | Menos de 5 s | Plan maestro |
| Restauración de la base | Probada | Plan maestro |
| Resultados correctos | 7 de 7 iguales a un cálculo independiente | Añadido |
| Duplicados | 0 | Añadido |
| Cuotas gratuitas | Todas por debajo de 50% al día | Añadido, según el umbral de pago del plan |

## 2. Piezas

Dos Workers con prefijo `prueba-n2-`, sin dirección pública ni rutas:

1. **`prueba-n2-fuente`**: proveedor simulado. Fabrica un archivo por día de mercado con 11,500 símbolos y el formato de Massive. No consulta internet.
2. **`prueba-n2-servicio`**: el sistema. Una tarea programada lo despierta y él encadena sus pasos con alarmas propias. Tiene tres bases separadas:

| Base | Para qué | Hora UTC | Ciudad de México |
|---|---|---|---|
| **Principal** | Siete noches normales, sin fallas provocadas. Aquí se decide si aprueba | 01:30 | 7:30 PM |
| **Fallas** | El mismo programa con una falla distinta cada noche | 02:30 | 8:30 PM |
| **Crecimiento** | Más empresas, hasta encontrar el límite | 03:30 | 9:30 PM |

Separarlas evita que una falla provocada ensucie el conteo de las reales.

### Las 1,500 empresas

- Cada una tiene su propio precio inicial, tendencia, volatilidad, sector y secuencia diaria. Comparten un factor de mercado, como en la realidad.
- Al cargar se comprueba que existan **1,500 historias diferentes**. Si dos coinciden, la prueba no empieza.
- Hay empresas que entran, salen, cambian de clave o no operan un día, además de un salto de precio imposible que debe apartarse.
- Los datos se generan con una fórmula fija. Así puedo rehacer los cálculos por separado al final y comparar.

### Formato de la base

Se usa el formato compacto pendiente en el plan maestro: un renglón por día de mercado, no uno por empresa y día. Los resultados sí se guardan en 1,500 renglones, uno por empresa.

Comprobación de tamaño en este equipo, no en Cloudflare: 1,500 empresas ocupan 18 KB por día y 9 MB en 504 días. Las 1,500 historias salieron distintas.

## 3. Procedimiento

**Antes de la nube.** Programo todo y lo ensayo en el simulador local: siete noches aceleradas y cada falla. Solo si pasa, pido la clave.

**Día 0**
1. Confirmo que la cuenta esté vacía o anoto lo que tenga, y que siga en plan gratuito.
2. Publico los dos Workers.
3. Compruebo que puedo descargar una copia de la base. **Si no puedo, borro todo y aviso; la semana no empieza.**
4. El sistema carga solo 504 días de historia, a 5 archivos por minuto como permitiría Massive: cerca de 1 h 40 min.

**Noches 1 a 7, sin intervención:** descargar → validar → guardar → analizar → generar resultados → comprobar → publicar.
- El análisis calcula medias, momentum, volatilidad, máximo anual, clasificación y candidatas.
- El resultado es el paquete que leería la app y un reporte breve, que puede decir "nada que hacer".
- Solo se publica si todo pasó. Si no, sigue visible el paquete anterior.

**Fallas provocadas, en su base aparte**

| Noche | Falla | Debe ocurrir |
|---|---|---|
| 1 | El proveedor responde error dos veces | Reintenta y termina |
| 2 | Archivo cortado y luego archivo dañado | No guarda nada; reintenta |
| 3 | El programa se reinicia a mitad del trabajo | Retoma sin repetir ni perder |
| 4 | Dos arranques casi simultáneos y un archivo ya procesado | Una sola publicación |
| 5 | Proveedor caído 45 minutos | Espera cada vez más y se recupera |
| 6 | Base dañada a propósito | Regresa al punto anterior y verifica que quedó idéntica |
| 7 | Cuota casi agotada (simulada con un tope bajo) y día sin mercado | Se detiene antes del tope y conserva el paquete anterior |

**Crecimiento:** 3,000, 6,000 y 11,500 empresas con 504 días, una medida por noche desde la noche 2. Si una falla, no intenta la siguiente.

**Una vez publicados los programas, termina mi participación.** Todo corre en Cloudflare. Claude no consulta, no vigila y no consume durante la semana.

## 4. Cómo se detiene sola

1. **Fechas fijas:** las tareas programadas solo existen para esas siete noches y se escriben con día y mes.
2. **Fecha de cierre dentro del programa:** al llegar, no agenda más alarmas y rechaza cualquier trabajo.
3. **Freno por consumo:** ver la sección 5.
4. **Freno por fallas:** tres noches principales fallidas detienen todo. Cada noche admite 8 reintentos como máximo.
5. **Freno manual:** puedes borrar los dos Workers en el panel de Cloudflare, o pedírmelo.

Al terminar quedan guardados los programas y los datos, sin ejecutar nada. **No se borran solos:** para eso habría que dejar una clave dentro del programa, y no conviene.

## 5. Límites

| Recurso | Uso esperado por día [E] | Freno propio | Cuota gratuita [L] |
|---|---|---|---|
| Renglones escritos | menos de 20,000 | 70,000 (20,000 + 20,000 + 30,000) | 100,000 |
| Renglones leídos | menos de 600,000 | 3.5 millones (1 + 1 + 1.5) | 5 millones |
| Solicitudes a Durable Objects | menos de 3,000 | 18,000 | 100,000 |
| Tiempo activo | menos de 200 GB-s | 1,800 GB-s, calculado por el programa | 13,000 GB-s |
| Almacenamiento total | cerca de 150 MB | 420 MB | 5 GB |
| Tareas programadas | 3 o 4 | 4 | 5 |

- Costo: $0. Si algo pide tarjeta o cambio de plan, me detengo.
- Los frenos están por debajo de 70% de cada cuota, como pide el plan maestro. Agotar los renglones impediría arrancar a todos los Durable Objects hasta las 00:00 UTC [L].

## 6. Cómo recuperamos los resultados

- Cada paso deja registro en la base: hora, intento, resultado, renglones, tamaño y huella del paquete.
- **Copia de la base:** Cloudflare permite descargarla con su API sin despertar al programa ni abrir una dirección pública [L]. No la hemos probado; por eso es la puerta de entrada del día 0.
- **CPU:** se toma de la analítica de Cloudflare. La documentación indica al menos 31 días para los conjuntos de tipo adaptativo [L]. Conviene recoger todo en los tres días siguientes al final.
- Tú escribes "recoge los resultados de N2". Descargo, comparo contra el cálculo independiente, escribo el reporte, borro los recursos y vuelvo a listar para demostrarlo.
- Si no regresas pronto, nada sigue corriendo ni genera cobros en el plan gratuito.

## 7. Permisos mínimos

| Permiso | Para qué |
|---|---|
| Account · Workers Scripts · Edit | Publicar, programar, copiar la base y borrar |
| Account · Account Analytics · Read | Leer CPU y consumo |

- Son **dos**, uno menos que antes: ya no se usa D1.
- Alcance: solo tu cuenta. Sin zonas, dominios, facturación, miembros ni ajustes de cuenta.
- Vigencia: 12 días, para cubrir el arranque, las siete noches y la recogida.
- La clave se guarda con el formulario seguro, nunca en el chat, el repositorio ni el programa.
- La documentación pide acceso de edición al Worker para copiar la base [L]. Que este permiso baste se confirma el día 0. Si no basta, no pediré más sin explicarlo.

## 8. Lo que esta prueba no demostrará

- La descarga desde Massive ni la calidad de datos reales.
- La entrega del paquete a la app o un aviso al iPhone: no habrá dirección pública.
- Que el radar sirva para invertir: los precios son inventados.
- Estabilidad de meses. Siete noches detectan problemas frecuentes, no los raros.

## 9. Reglas

Sin cambios en la aplicación ni en `main`; sin `mis-finanzas-datos`; sin datos personales, proveedores externos ni servicios contratados. Cualquier prueba fuera de este documento requiere autorización nueva.
