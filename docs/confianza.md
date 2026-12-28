# Confianza, conciliación, impacto, hallazgos y preferencias

28 de diciembre de 2026. Rama `confianza-norte`, desde la 2.2.1. **Nada está conectado a la app ni publicado.** Todo se probó con datos inventados.

Los siete módulos corren en el dispositivo y no pueden conectarse a internet (`tests/privacidad.test.mjs`). Lo que guardan va en el mismo archivo cifrado y se une entre dispositivos.

## Qué hace cada pieza

| Archivo | Responde | Función principal |
|---|---|---|
| `js/confianza.js` | ¿Puedo confiar en este dato? | `facts`, `gate`, `diagnosis`, `weekly`, `confirm` |
| `js/estado-cuenta.js`, `js/lector-pdf.js` | ¿Qué dice este archivo del banco? | `readFile`, `fromPdf` |
| `js/conciliacion.js` | ¿Qué le falta o le sobra a Norte frente al banco? | `plan`, `apply` |
| `js/impacto.js` | ¿Norte me ha dejado algo? | `propose`, `answer`, `applied`, `result`, `value` |
| `js/detector.js` | ¿Qué se está escapando? | `findings`, `dismiss` |
| `js/preferencias.js` | ¿Qué prefiero y por qué lo cree Norte? | `learned`, `set`, `forget`, `tune` |

## Confianza

Cada dato guarda origen, fecha, última comprobación, vencimiento y motivo de duda.

| Estado | Significa |
|---|---|
| Verificado | Coincide con el banco o lo confirmaste hace poco |
| Calculado | Sale de tus registros |
| Estimado | Usa un supuesto |
| Pendiente de confirmar | Falta que digas algo |
| Desactualizado | Ya venció |
| Contradictorio | Dos fuentes no coinciden |
| Desconocido | No está registrado |

`gate(s, ['saldo:a', 'tasa:a'])` devuelve `firme`, `reserva` o `bloqueada`. Con un dato crítico desconocido, contradictorio o muy viejo, el motor no da una cifra. El resultado calculado con varios datos nunca es mejor que el peor de ellos.

La revisión semanal hace como máximo cinco preguntas y 180 segundos **estimados**. Ordena por el dinero en juego. No se ha medido con una persona.

## Conciliación

1. Leer el archivo. 2. Vista previa: ya registrados, faltantes, sobrantes y dudosos. 3. Tú respondes. 4. Confirmar. 5. Se puede deshacer.

- La suma de las explicaciones da exactamente la diferencia con el banco.
- Lo que no respondes va a "Por revisar". **Nunca crea un ajuste para cuadrar.**
- Reconoce duplicados, transferencias propias, pagos de tarjeta, comisiones, intereses, ISR, reembolsos parciales, montos distintos y meses incompletos.

| Formato | Estado |
|---|---|
| CSV y texto | Lee separadores, fechas, montos y encabezados variados |
| Excel `.xlsx` | Lee sin programas adicionales |
| Excel antiguo `.xls` | No lo lee; dice cómo convertirlo |
| PDF | 408 de 408 fechas y montos correctos en 8 PDF inventados con 4 diseños; 4 descripciones mezcladas en saltos de página. Requiere agregar pdf.js (1.7 MB, licencia Apache 2.0) |
| PDF escaneado | No |

### Instituciones

Leído en resultados de búsqueda. **Las páginas oficiales no se pudieron abrir desde aquí y ningún archivo real se probó.**

| Institución | Lo que se encontró | Falta confirmar |
|---|---|---|
| Nu | Estado de cuenta en la app, hasta 48 h después del corte. Pide NIP. Sin evidencia de CSV | Diseño real del PDF y si pide contraseña |
| Banorte | Movimientos en texto y Excel que se descarga como CSV; mes actual y dos anteriores | Que siga vigente y sus columnas |
| GBM | Estado mensual en PDF, después de los primeros cinco días hábiles. Sin evidencia de Excel | Diseño real |

Fuentes: [Banorte](https://www.banorte.com/dam/jcr:6ec65099-6bf8-418c-80e0-64a2b9dc0eb6/Consulta_de_movimientos.pdf), [Nu](https://blog.nu.com.mx/consultar-tu-estado-de-cuenta-en-la-app-nu/), [GBM](https://gbm.com/faqs/donde-puedo-consultar-mis-rendimientos-perdidas-y-ganancias), [formato oficial de tarjetas, DOF](https://sidof.segob.gob.mx/notas/docFuente/5676037).

## Impacto

- Suma solo beneficios que terminan en dinero: gasto evitado y rendimiento adicional. Lo demás se muestra aparte.
- Distingue comprobado, estimado y no realizado. Una propuesta rechazada **nunca suma**.
- Al aplicar dices si lo habrías hecho igual: cuenta todo, la mitad o nada. "La mitad" es una convención, no una medición.
- El mismo ahorro o el mismo dinero en dos propuestas cuenta una vez; queda el beneficio menor.
- Se mide un año como máximo. Los resultados negativos restan. Se descuenta el costo de mantener Norte.

**Límite:** que algo pasara después de una propuesta no prueba que fue por ella. Por eso pregunta.

## Hallazgos

Entrega hechos con los movimientos que los sostienen; el motor calcula y ordena. Cobros sin registrar, suscripciones por confirmar, aumentos, cobros dobles, comisiones, intereses de tarjeta, efectivo parado en casa de bolsa, recompensas y cambios de hábito.

No repite lo de Mi dinero: dinero sin rendir, topes, promociones y comisiones de ahorro. No sabe si usas una suscripción: pregunta. Tampoco conoce saldos de puntos.

## Preferencias

Aprende con cinco respuestas o más y solo por la razón que diste: "deja muy poco" enseña el beneficio mínimo, no el riesgo. Si te contradices, no concluye. Lo que tú dices manda, y se puede borrar.

Solo ordena u oculta, y dice por qué. Nunca oculta una protección. No puede cambiar límites, estrategia ni reglas. El beneficio mínimo es el mismo dato que ya usa Mi dinero, por mes.

## Para conectarlo

Con `crecimiento-norte` se une sin conflictos y `tests/union-motor.test.mjs` pasa con las dos ramas juntas.

1. `recomienda(s, { gate: (n, o) => K.gate(s, n, o), prefs: P.learned(s), extra })`.
2. El motor debe llenar `needs` con identificadores de confianza y `hecho: { from, to, amt }`. Sin `needs` la puerta no protege; sin `hecho` no se puede medir. **Hoy las propuestas de Mi dinero no los traen.**
3. Sustituir la importación actual por `conciliacion.js`: la actual pierde el segundo de dos cargos idénticos del mismo día que estén por revisar.
4. Agregar los módulos a `sw.js`.
5. Reusar en el inicio la primera pregunta de `weekly`; no agregar otra lista de avisos.

Pantalla de prueba: `tests/pantallas/confianza.html`.
