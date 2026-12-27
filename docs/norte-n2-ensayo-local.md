# Norte N2 · Ensayo local

27 de diciembre de 2026. **No se creó nada en Cloudflare ni se usó ninguna clave.** Datos inventados. Código en `poc/norte-n2/`.

Todo lo de este documento se midió en el simulador oficial (workerd), que no aplica límites ni reporta la CPU de Cloudflare.

## 1. Resultado

| Ensayo | Resultado |
|---|---|
| Siete noches, base principal | 7 de 7 publicadas |
| Base de fallas | 6 publicadas y 1 día sin mercado; los 14 sucesos provocados se resolvieron |
| Crecimiento | 3,000, 6,000 y 11,500 empresas completas |
| Cálculo independiente, escrito aparte | 16 de 16 publicaciones correctas |
| 40 recorridos con muertes al azar | 39 completos; 1 agotó los reintentos una noche y se recuperó a la siguiente |
| 6 recorridos con muertes extremas | Se detuvieron sin publicar nada incorrecto |
| Duplicados | 0 |
| Actividad después de la fecha de cierre | 0 alarmas en 60 días simulados |

En las pruebas duras hubo unas 1,780 interrupciones provocadas, en cualquier instrucción de la base.

### Defectos encontrados y corregidos

1. **El contador de consumo se quedaba corto**, sobre todo en lecturas y antes de una restauración. Ahora se compara con un medidor externo y siempre cuenta igual o de más.
2. **Una empresa que cambió de clave perdía un día antiguo** si ese día se dañaba y se volvía a descargar.
3. **Los empates de la clasificación dependían del redondeo.** Ahora son exactos.
4. **La recogida se detenía si se cortaba la conexión.** Ahora reintenta.

## 2. Tus siete verificaciones

### 2.1 Cómo caben 504 días en la cuota

Con un renglón por empresa y día serían unas 756,000 escrituras: más de 7 días usando toda la cuota. Se guarda **un renglón por día de mercado**, con los precios de las 1,500 empresas juntos (18 KB). El límite por renglón es de 8 MB.

| Carga inicial | Escrituras | Parte de la cuota diaria |
|---|---|---|
| 504 días | 504 | |
| Reserva de consumo, bitácora, alarmas y avance | ~4,560 | |
| **Total medido** | **5,064** | **5%** |

Tarda 1 h 41 min, a 5 archivos por minuto.

### 2.2 Límites conjuntos

La cuota es de toda la cuenta. Cada base tiene un tope fijo y **los tres sumados no pasan de 70%**, así que el límite se cumple aunque las tres fallen a la vez.

| Al día | Principal | Fallas | Crecimiento | Suma | Cuota |
|---|---|---|---|---|---|
| Escrituras, tope | 20,000 | 20,000 | 30,000 | **70,000** | 100,000 |
| Lecturas, tope | 1 millón | 1 millón | 1.5 millones | **3.5 millones** | 5 millones |
| Escrituras, máximo medido | 5,064 | 5,064 | 16,575 | | |
| Lecturas, máximo medido | 266,000 | 266,000 | 300,000 | | |

Una noche normal de la principal escribe unos 1,535 renglones.

- **Carga inicial:** usa el mismo contador y el mismo tope.
- **Índices:** cada uno añadiría una escritura por renglón [medido]. El diseño no usa ninguno.
- **Reintentos:** antes de cada paso se aparta el peor caso y se guarda. Si el programa muere, ese consumo queda contado.
- **Restauraciones:** al volver atrás, la base olvidaría lo gastado. Un testigo aparte lo conserva y se lo devuelve.
- **Al llegar al tope:** se detiene, espera a las 00:05 UTC y continúa. Se probó.
- **Lo que queda fuera del contador:** cuánto registra Cloudflare por una restauración o una copia no está medido. Se comprobará en la verificación previa. El 30% libre es el margen.

### 2.3 Parada automática

Tres barreras independientes:

1. Las tareas llevan día y mes. En la principal no vuelven a dispararse hasta dentro de un año. En las otras dos hay fechas sobrantes en otro mes, y el programa las rechaza.
2. El programa no agenda alarmas después del cierre y rechaza cualquier paso. El cierre es a las 12:00 UTC del día posterior a la séptima noche.
3. Tres noches fallidas detienen esa base.

En 60 días simulados hubo 12 despertares sobrantes en cada base secundaria. Solo el primero anotó el cierre; ninguno trabajó.

**Límite honesto:** los programas y datos quedan guardados, sin ejecutar nada, hasta borrarlos con una clave.

### 2.4 Recuperar los resultados antes de empezar

- **Comprobado localmente:** descarga del archivo, revisión de integridad, copia incompleta, servidor ocupado y comparación con el cálculo independiente. Se usó una imitación de la API de Cloudflare hecha según su documentación.
- **Pendiente en Cloudflare:** la descarga verdadera, la restauración de la base (el simulador no la tiene; se imitó) y la lectura de CPU.

Por eso propongo una **verificación previa** de unas 2 horas con un programa temporal llamado `prueba-n2-puerta`, que recorre seis noches seguidas con sus fallas. La semana **no empieza** si falla cualquiera de estos puntos:

1. Descargar la copia completa y que coincida con el cálculo independiente.
2. Restaurar la base dañada y que quede idéntica.
3. Leer la CPU, y que una noche use menos de 5 segundos.
4. Que el consumo reportado por Cloudflare no supere al del contador.
5. Borrar el programa temporal y comprobar que no queda nada.

### 2.5 Si la clave vence antes de recoger

- La prueba no usa la clave: sigue, termina y se detiene igual.
- Los datos permanecen en Cloudflare. Se crea otra clave con los mismos dos permisos y se recoge.
- La recogida no depende de esta conversación ni de archivos locales: localiza todo por el prefijo. Se probó sin ningún dato previo.
- Con una clave vencida, avisa y no borra nada. Tampoco borra si falta la copia de alguna base.
- **Lo único con plazo es la CPU:** al menos 31 días en los conjuntos adaptativos, según la documentación.

### 2.6 Aislamiento de las fallas

- Tres programas separados, cada uno con su base, su proveedor simulado y sus tareas. No se llaman entre sí.
- El archivo de la principal no contiene código de fallas; se revisó el programa compilado.
- **Lo que sí comparten es la cuota de la cuenta.** Por eso los topes son fijos y suman 70%.
- También comparten la plataforma: una caída general de Cloudflare afectaría a las tres, y eso es parte de lo que se mide.

### 2.7 Interrupciones sin duplicados

- El siguiente paso se deduce de lo que ya está guardado, no de la memoria. Repetirlo da lo mismo.
- Cada día entra completo o no entra. La noche es la clave de su publicación: no puede haber dos.
- Antes de trabajar se programa un rescate a 3 minutos. Las tareas programadas dan tres oportunidades por noche.
- Con alarmas reales, se mató el proceso completo a mitad de la carga: se reanudó solo a los 3 minutos, desde el día pendiente.
- Si se pierde una noche entera, la siguiente recupera los días faltantes.

## 3. Ensayo con reloj real

Mismos programas que se publicarían, sin reloj simulado. Solo se aceleraron el ritmo de descarga y las fechas.

| Base | Qué pasó |
|---|---|
| Principal | Proceso terminado a los 157 días y vuelto a abrir. Completó la carga y las siete noches en 43 segundos |
| Fallas, noche 1 | Dos errores del proveedor: recuperada en 3 minutos |
| Fallas, noche 2 | Tres archivos malos: recuperada en 8 minutos |
| Fallas, noche 3 | Tres muertes reales del programa: recuperada en 6 minutos |
| Fallas, noche 4 | Arranques dobles, archivo repetido y días dañados: 5 segundos |
| Fallas, noche 5 | El cierre llegó con el proveedor caído y trabajo pendiente: se detuvo. En los 15 segundos observados después solo anotó el cierre |

Las noches 6 y 7 de fallas no alcanzaron a correr con reloj real; sí con reloj virtual.

## 4. Cambios respecto a la propuesta

- Crecimiento sube a 30,000 escrituras diarias y las otras dos quedan en 20,000. La suma es 70,000.
- Almacenamiento esperado: unos 150 MB, no 100. Tope conjunto: 420 MB.
- Se añade la verificación previa en Cloudflare.
- Un día antiguo dañado se repara descargándolo otra vez, sin restaurar toda la base.

## 5. Lo que el ensayo no demuestra

La CPU y las cuotas reales, la restauración verdadera, la copia verdadera y siete días de calendario. El simulador tampoco reproduce fallas propias de Cloudflare.
