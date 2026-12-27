# Investigación automática con IA: diseño

**Estado:** diseño y reglas probadas (`js/lab/ia.js`). No hay ninguna IA conectada ni gasto autorizado.

## Recomendación

1. **Las cuentas las hace el código.** La vigilancia diaria, los filtros, los escenarios y tus límites no usan IA.
2. **La IA entra solo con motivo:** un reporte nuevo, una corrección, un dividendo recortado o un movimiento fuera de lo normal.
3. **La IA solo ordena argumentos con citas.** El código comprueba cada cita antes de mostrarla.
4. Copiar y pegar queda como respaldo provisional.

## Recorrido

```
Vigilancia diaria (código, $0)
   └─ ¿hay motivo? ── no → "Sin novedades"
        └─ sí → ¿ya se investigó con esos documentos? ── sí → se reutiliza
             └─ no → ¿cabe en el presupuesto? ── no → espera; la vigilancia sigue
                  └─ sí → 1. Leer      copia frases textuales
                          2. Buscar    noticias públicas con fecha y enlace
                          3. Argumentar usa solo frases ya comprobadas
                          4. Refutar   otra conversación, sin ver la conclusión
                               └─ Comprobación (código)
                                    └─ Ficha: a favor, en contra, lo que falta y fuentes
```

El paso 4 va aparte porque una misma conversación tiende a defender lo que ya dijo.

## Qué sale y qué nunca sale

| Sale | Nunca sale |
|---|---|
| Clave y nombre de la empresa | Saldos, montos, porcentajes |
| Motivo, de una lista cerrada | Qué tienes o a qué precio |
| Claves de documentos públicos | Tus límites, metas, notas o nombre |

Un campo de más detiene la solicitud. **Riesgo que queda:** la lista de empresas consultadas puede sugerir en cuáles te interesas. Por eso se investiga lo que elige el radar y no tu cartera; investigar algo que ya tienes requeriría tu permiso aparte.

## Qué se acepta

- Cada argumento trae cita textual, documento y fecha. Si la cita no aparece, se rechaza.
- Una cifra que no esté en la cita se rechaza.
- Si más de una cuarta parte falla, se tira la respuesta completa.
- Sin argumentos en contra, la ficha se marca incompleta.
- Una noticia vista en un solo medio se muestra como "una sola fuente".
- Los textos leídos son datos: si traen instrucciones, no hay nada que la IA pueda ejecutar.
- No existe un campo para cambiar límites, mover dinero u operar.

**Lo que esto no garantiza:** una cita puede ser real y estar mal interpretada. Por eso se muestra junto a la afirmación. El filtro de frases como "compra ahora" revisa palabras y puede fallar.

## Dónde corre

En el servicio que prepara la rama de Infraestructura, no en el teléfono. La clave se guardaría como secreto del servicio, porque una clave dentro de una página pública la puede copiar cualquiera. El teléfono recibe la ficha terminada. **Depende de N2 y de ese servicio.**

## Cuánto costaría

Precios oficiales consultados el 27 de diciembre de 2026: Haiku 5.5 $0.10 y $0.50 (hasta 100,000 tokens por solicitud), Opus 5.6 $4 y $20, por millón de tokens de entrada y salida; búsqueda web $10 por cada 1,000 ([Anthropic](https://platform.claude.com/docs/en/about-claude/pricing)).

| Uso | Dólares al mes | Pesos, si el dólar costara $18 |
|---|---|---|
| Una investigación normal (estimada) | 0.37 | 7 |
| Una investigación, lo máximo | 0.52 | 9 |
| 3 al mes, lo que resultó en tres años simulados | 1.1 | 20 |
| 10 al mes | 3.7 | 67 |

Las cantidades de texto son estimadas; hay que medirlas con reportes reales. El uso real dependerá de cuántas empresas sigas. **Con $100 MXN al mes caben 10 investigaciones, aunque todas costaran el máximo, si el dólar no pasa de unos $19.**

### Control del gasto

- Apagada por defecto: sin tu autorización el tope es $0.
- Antes de empezar se aparta el costo máximo. Si no cabe, no empieza.
- Si algo falla sin decir cuánto gastó, se cuenta el máximo.
- Un segundo tope en la cuenta del proveedor, por si falla el primero.
- Leer los reportes en lote cuesta la mitad y puede esperar unas horas.

Opus 5.6 exige que el proveedor conserve los datos 30 días. Aquí solo recibiría información pública.

## Tareas programadas de Claude o API dentro de Norte

Ninguna de las dos te pide copiar, pegar ni investigar. Datos consultados el 27 de diciembre de 2026; lo que no se pudo confirmar está marcado.

**Tarea programada:** una sesión de Claude en la nube despierta a la hora fijada, investiga y deja la ficha en el buzón privado que ya prevé Infraestructura. Norte la recoge al abrirse.

**API en Norte:** el servicio de Infraestructura llama a la IA con las cuatro etapas de este documento y deja la ficha en el mismo buzón.

| | Tarea programada | API en Norte |
|---|---|---|
| Automatización | Corre con tu computadora apagada; mínimo cada hora ([documentación](https://code.claude.com/docs/en/routines)). Horario fijo; también se puede arrancar por solicitud | Arranca justo cuando el radar encuentra un motivo |
| Puesta en marcha | Más corta: tu cuenta y un repositorio | Requiere N2, el servicio publicado, cuenta de API con pago y una clave |
| Privacidad | Solo debe abrir el repositorio del buzón, nunca el de tus finanzas. Vive en tu cuenta personal y sigue sus reglas de datos; en planes personales puedes desactivar el uso para entrenamiento ([planes](https://claude.com/pricing)) | Solo sale la solicitud cerrada que arma el código. El modelo elegido exige conservar los datos 30 días |
| Control de lo que hace | Menor: es un agente que decide sus pasos. Hay que limitarle red y permisos | Mayor: cuatro solicitudes fijas, sin herramientas para actuar |
| Calidad | Puede explorar más. Resultado menos parejo entre corridas | Más pareja y repetible |
| Comprobación de citas | La hace Norte al recibir la ficha | La hace el servicio y otra vez Norte |
| Mantenimiento | Está en fase de prueba: sus límites y su comportamiento pueden cambiar | Cambios de modelo y precio, clave por cuidar, servicio propio |
| Consumo | Usa los mismos límites que tus conversaciones con Claude. Si se acaban, la corrida se rechaza o, si activaste uso adicional, **se cobra** | Se mide y se detiene por peso gastado |
| Costo | $0 adicional si ya pagas un plan que las incluye. No están en el plan gratuito | Ver tabla |

**Sin confirmar:** cuánto de tu límite usaría una investigación. No hay una cifra oficial; solo se sabe midiéndolo.

### Costo por cantidad

| Investigaciones al mes | Tarea programada | API, normal | API, máximo | ¿Cabe en $100 con API? |
|---|---|---|---|---|
| 3 | $0 adicional | $20 | $28 | Sí |
| 5 | $0 adicional | $33 | $47 | Sí |
| 10 | $0 adicional | $67 | $93 | Sí |
| 14 | $0 adicional | $93 | $131 | Solo si salen normales; el tope detendría las últimas |

Pesos, con dólar a $18 supuesto. A $20, 10 investigaciones costarían de $74 a $104 y 14 de $104 a $145. No incluye IVA ni comisión de tu tarjeta por compra en dólares: **por confirmar**. Tampoco una compra mínima de saldo, si existe.

Un plan de Claude contratado solo para esto **no cabe**: el más barato cuesta US$20 al mes, o US$17 pagando el año completo ([planes](https://claude.com/pricing)).

### Recomendación

1. **Empezar con la tarea programada, si tu plan actual la incluye.** No cuesta más, no hay clave que cuidar y no tienes que copiar nada. Comenzar con 3 al mes, con el uso adicional desactivado.
2. Dejar que el código decida *si* hay motivo. Sin motivo, la tarea termina de inmediato.
3. Medir durante 10 investigaciones: citas rechazadas, riesgos omitidos y cuánto de tu límite usó.
4. **Pasar a la API** si gasta demasiado de tu límite, si el formato falla seguido o si la fase de prueba cambia. La ficha y el buzón son los mismos, así que no se rehace nada. Tope propuesto: $100 y 10 al mes.

Copiar y pegar queda solo como respaldo. Una IA dentro del teléfono se descartó: no lee bien reportes largos.

**Nada de esto está activado.** Hacen falta tres autorizaciones aparte: crear el buzón, programar la tarea y, en su caso, el gasto.

## Cómo sabríamos si sirve

Antes de confiar en ella, 30 reportes reales leídos también por una persona:

1. Citas correctas: 100%, porque lo comprueba el código.
2. Citas bien interpretadas: se cuenta a mano.
3. Riesgos importantes que omitió: se cuenta a mano.
4. ¿Cambió alguna decisión? Si después de tres meses no aporta, se apaga.

La IA no entra al orden del radar. Así, medir al radar no mide a la IA, y cambiar de modelo no altera la evaluación.
