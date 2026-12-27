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

Las cantidades de texto son estimadas; hay que medirlas con reportes reales. El uso real dependerá de cuántas empresas sigas. **Con $100 MXN al mes caben al menos 10 investigaciones, aunque todas costaran el máximo.**

### Control del gasto

- Apagada por defecto: sin tu autorización el tope es $0.
- Antes de empezar se aparta el costo máximo. Si no cabe, no empieza.
- Si algo falla sin decir cuánto gastó, se cuenta el máximo.
- Un segundo tope en la cuenta del proveedor, por si falla el primero.
- Leer los reportes en lote cuesta la mitad y puede esperar unas horas.

Opus 5.6 exige que el proveedor conserve los datos 30 días. Aquí solo recibiría información pública.

## Alternativas

| Opción | Costo | A favor | En contra |
|---|---|---|---|
| **A. Tarea programada en tu cuenta de Claude** | Sin cargo aparte; usa los límites de tu plan | Automática, sin clave ni servicio nuevo | Menos control de formato y consumo; hay que resolver cómo llega la ficha a la app |
| **B. Servicio propio con API** | $20 a $100 MXN al mes | La más controlada y verificable | Requiere cuenta de pago, clave y el servicio de N2 |
| C. IA dentro del teléfono | $0 | Nada sale | No lee bien reportes largos; en iPhone, poco fiable |
| D. Copiar y pegar | $0 | Ya funciona | Depende de ti |

**Propuesta:** probar A con empresas públicas elegidas por el radar, medir calidad y consumo, y pasar a B solo si demuestra ser útil.

## Cómo sabríamos si sirve

Antes de confiar en ella, 30 reportes reales leídos también por una persona:

1. Citas correctas: 100%, porque lo comprueba el código.
2. Citas bien interpretadas: se cuenta a mano.
3. Riesgos importantes que omitió: se cuenta a mano.
4. ¿Cambió alguna decisión? Si después de tres meses no aporta, se apaga.

La IA no entra al orden del radar. Así, medir al radar no mide a la IA, y cambiar de modelo no altera la evaluación.
