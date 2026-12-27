# Fase 3C · Resultados de la primera versión de prueba

Versión `2.0`, publicada el 27 de diciembre de 2026 con autorización. La 1.9 se conserva en la rama `respaldo-v1.9`. Pruebas solo con datos ficticios.

## Qué hace

| Parte | Archivo | Qué resuelve |
|---|---|---|
| Capas | `js/capas.js` | Para qué es, dónde está y de dónde salió cada peso |
| Límites | `js/riesgo.js` | Preguntas guiadas, contradicciones, disposición contra capacidad |
| Simulador | `js/decisiones.js` | Ocho decisiones sobre una copia, antes y después, contra no hacer nada |
| Diario | `js/diario.js` | Registro que no se edita, con huella y seguimiento a ocho plazos |
| Reparto y emergencias | `js/reparto.js` | Cuánto ahorrar, invertir, disfrutar, reinvertir y apartar; fondo de emergencia por escenarios |
| Práctica de riesgo | `js/tolerancia.js` | Cinco caídas en pesos para descubrir la tolerancia, sin dinero real |
| Pantallas | `js/decisiones-ui.js`, `js/guia-ui.js` | Secciones "Tu guía" y "Decisiones" en Plan |

## Reglas

- Cada peso tiene un solo propósito. El capital protegido es un piso de valor: no se suma.
- Sin límites aprobados o con datos faltantes no hay monto.
- Bajar el riesgo aplica hoy; subirlo tarda 7 días. Suspender, restaurar un respaldo o adelantar el reloj de otro dispositivo no acorta la espera.
- "Cuánto cabe" y "cuánto tendría sentido" son cálculos separados. El segundo exige tesis, condición de salida y escenarios propios. Si pierdes más de lo que ganarías, no da monto.
- Vender nunca se bloquea: solo se avisa si alguna proporción queda fuera de un límite.
- Límites y diario sobreviven a restaurar un respaldo. Solo "borrar todo" los elimina.

## Revisión independiente

Encontró 17 defectos: 6 de gravedad alta, 7 media y 4 baja. Todos corregidos y con prueba propia en `tests/decisiones.test.mjs`. Uno estaba en el motor de la 1.9: comprar en pesos títulos de una posición en dólares sin costo conocido aparecía como ganancia.

## Espera de 7 días sobre los datos

Antes, bajar la inflación o reclasificar una inversión cambiaba los límites al instante. Ahora esos datos quedan en el mismo historial que solo crece: inflación, tipo, sector, dependencia del dólar, contenido de ETF, seguro e institución de una cuenta y valor de la UDI.

| Caso | Cuándo aplica |
|---|---|
| Completar un dato que faltaba | Hoy |
| Un cambio más estricto | Hoy |
| Arreglar un dato recién capturado, o deshacer un cambio, en menos de 24 horas | Hoy |
| Cualquier otro cambio que permita más riesgo | En 7 días; mientras tanto cuenta también el dato anterior |
| Nueva cifra de inflación | Desde hoy hacia adelante; lo que el piso ya creció no se borra |
| Inflación mal capturada, marcada como corrección con su motivo | Recalcula hacia atrás a los 7 días |
| Cambiar un límite | Es cambio de política: se aprueba en el asistente; 7 días si acepta más riesgo |

Marcar "corrección" no acorta la espera: la app no puede distinguirla de un cambio de opinión.

## ETF incompletos

Se puede capturar el peso de la empresa más grande del ETF (viene en su ficha). Con ese dato se calcula lo máximo que podría haber de cualquier empresa. Sin él, el límite por empresa aparece "Sin comprobar", el simulador no da un monto como seguro y "¿cuánto tendría sentido?" queda vacío.

## Reparto

Sin porcentajes. Orden: lo indispensable, lo que ya se debe y después los objetivos en el orden elegido. Cada uno recibe lo que le falta para cumplirse. Se calcula para el mes más bajo registrado y para un mes típico (mediana). Con menos de 3 meses completos, sin fondo de emergencia aprobado o sin orden elegido, es provisional y dice qué falta. Los 3 y 6 meses mínimos son criterio de esta app. Si el fondo de emergencia no está definido, lo que sobra se dirige ahí. Nada cambia saldos; "Ahorrar $X cada mes" solo cambia, al tocarlo, el ahorro mensual que ya existía.

## Práctica de riesgo

Episodios del S&P 500 desde agosto de 2000, octubre de 2007, enero de 2020 y diciembre de 2021, hasta recuperar su nivel. Fuente: serie mensual de Robert Shiller publicada en github.com/datasets/s-and-p-500. El quinto caso es ficticio y no se recupera. El resultado propone la mayor pérdida aguantada por debajo de la primera venta; queda como borrador.

## Segunda revisión independiente (antes de publicar)

Otro agente revisó la rama completa. Cada defecto corregido tiene su prueba en `tests/revision.test.mjs`.

| Defecto | Regla nueva |
|---|---|
| El fondo guardado en el patrimonio se ofrecía para disfrutar | Lo apartado para emergencias, compromisos u oportunidades se descuenta en todas las secciones |
| Lo apartado en débito seguía "disponible para gastar" | Se resta en una línea propia |
| Una venta o herencia contaba como sueldo | Cada ingreso dice si se repite. Sin marca: sueldo y apoyos sí; los demás según qué tan seguido llegan |
| Bajar la inflación liberaba dinero | Cada cifra cuenta desde el día en que se registra; dejar de proteger el poder de compra o cambiar la referencia espera 7 días |
| Ingreso y rendimientos llenaban la misma necesidad | Primero los rendimientos; el ingreso pide solo el resto |
| El plazo en meses nunca terminaba | Corre desde el día en que se eligió |
| Lo ya ahorrado este mes se volvía a pedir | Se descuenta: "Te falta este mes" |
| Renta y compras a meses contaban dos veces | La renta va en lo indispensable; las compras a meses, por mensualidad y solo mientras duren |
| Con ingresos muy espaciados el mes normal era $0 | Se usa el promedio y se explica |
| El mismo ahorro cubría fondo y meta | Solo cubre uno |
| Se proponía poner el fondo a plazo | Solo lugares sin plazo |
| Secciones con mensajes distintos | Un solo aviso del fondo incompleto y un solo cálculo para disfrutar |

Después intentó romper las correcciones y encontró siete casos más, también corregidos y con prueba:

| Caso | Regla |
|---|---|
| Marcar "fue un error" y volver a la cifra anterior liberaba dinero | Si vuelves a una cifra mayor, la marca no cambia el pasado |
| Un equipo atrasado con otra inflación reescribía el pasado al sincronizar | Entre cifras iniciales distintas se usa la mayor |
| Restaurar un respaldo evitaba la espera de la referencia | Las referencias anteriores cuentan 7 días más |
| Ingresos variables daban un mes de $0 | Si no hay otra fuente, cuentan desde 2 meses. Con uno solo se pide confirmarlo |
| Un depósito enorme pasaba por ingreso habitual | Más de 3 veces lo usual de su categoría se toma como de una sola vez |
| El ahorro sin destino se pedía otra vez sin explicar | Se avisa cuánto hay para que lo asignes |
| Lo reservado para disfrutar chocaba con oportunidades | Lo reservado va primero. Registrar un retiro de dinero apartado pide confirmar |

La verificación final encontró cuatro más, uno de ellos creado por esas correcciones: un sueldo que creció con los años podía dejar de contarse. Ahora sueldo, apoyos e ingresos fijos nunca se descartan por tamaño, solo se compara con el último año, y si un ingreso se tomó como habitual por ser el único, la app lo dice. Volver a la inflación anterior anula una corrección marcada en el último año.

Respaldo y regreso a la versión anterior: `docs/respaldo-y-recuperacion.md`.

## Lo que ya existía y se reutilizó

Disponible para gastar, estadísticas por mes, clasificación de gastos, metas, ingresos fijos, ahorro mensual, meta de patrimonio, rendimientos disponibles, necesidad de reinversión y avisos de oportunidades locales.

## Lo que merece una fase propia: investigar inversiones

Los avisos actuales solo usan datos capturados en la app. Investigar el mercado cada día exige:

1. Un servicio que consulte fuentes mientras la app está cerrada: depende del resultado de la prueba de Cloudflare.
2. Fuentes con permiso de uso para precios, reportes y tasas, idealmente gratuitas.
3. Un filtro y un crítico que descarten datos viejos o contradictorios, y que puedan concluir "hoy no hay nada".
4. Que el servicio nunca reciba saldos, límites ni nombres: solo una lista pública de claves. El cruce con los límites ocurre en el dispositivo.
5. Un periodo de prueba en el diario, sin dinero, antes de confiar en sus conclusiones.

Primera entrega sugerida: tasas oficiales y precios de cierre, con una explicación de tres líneas (qué es, qué puede salir mal, por qué hoy). Lo intradía sigue pospuesto.

## Limitaciones

- Las caídas son supuestos fijos, no pronósticos.
- Precios, sector, tipo, comisión e impuesto se capturan a mano.
- Una cuenta sin seguro registrado no se cuenta como pérdida; se avisa.
- Lo ya invertido en negocios solo lo limita el tope de negocios.
- La app no puede saber si un dato capturado es cierto. La espera impide cambiarlo por impulso, no mentir desde el principio.
- La app no puede saber si la inflación que escribes es la oficial. Si desde el principio capturas una cifra baja, protegerá de menos.
- Un ingreso sin marca se clasifica por su categoría y su frecuencia; puede equivocarse. Por ejemplo, un bono registrado como "Sueldo" cuenta como sueldo. Se corrige al editarlo.
- Borrar todos los datos también borra la espera de 7 días.
- El reparto depende de que los gastos estén bien clasificados como indispensables o no.
- La práctica usa promedios mensuales de un solo mercado, en dólares y sin dividendos.
- Borrar el último registro del diario directamente del archivo no se detecta.
- El seguimiento se captura a mano hasta que haya precios automáticos.
- La comparación usa años completos.
- No se probó en un iPhone físico, solo en un navegador que lo simula.
