# Ficha de decisión

Rama `ficha-decision`, sobre `situacion-inicial` ec0d648. `js/decision/ficha.js`. Solo datos ficticios; no está conectada a las pantallas.

Guarda, **antes** de decidir, qué se sabía, por qué, qué podría salir mal y cuánto cabe en tu situación. No compra, no vende, no cambia saldos ni límites y no contiene estrategias.

```
crea(s, dev, ficha)                         cambia(s, dev, id, campos, motivo)
responde(s, dev, id, 'aceptada' | 'rechazada' | 'pospuesta', razon)
retira(s, dev, id, motivo)                  liga(s, dev, id, operacionQueYaRegistraste)
lee(s, id)  fichas(s)  versiones(s, id)     revisa(s, id)     paraPortafolio(s, id)
```

Campos: `accion` (compra, venta, mantener, nada), `instrumento`, `cuenta`, `evidencia` [{ de, dato, fecha, enlace }], `motivos`, `seNota` { dato, para }, `estrategia`, `supuestos`, `riesgos`, `contra`, `horizonte`, `entrada`, `salida`, `rango` { min, max } en pesos, `cantidad` ({ monto } o { titulos, precio, tc }), `escenarios` [{ nombre, r, p }], `metodo`, `costos` { comision, impuestos }, `alternativas`, `noHacerNada`, `vigencia`.

## Reglas

- La original no se reescribe. Cada cambio guarda antes, después, fecha y motivo, con la cadena de huellas del diario.
- La fecha en que se conoció un dato la pone Norte; la que declara la fuente se guarda aparte.
- Si falta algo (argumento en contra, costos, impuestos, qué pasa si no haces nada…), se guarda como `sin_conclusion` y no propone cantidad.
- Tampoco hay propuesta si no se sabe cuánto puedes invertir, si no cabe en tu dinero disponible o si pasa tus límites aprobados. El tope lo calcula `decisiones.js`, como siempre.
- No se aceptan probabilidades sin decir el método. Norte no comprueba que el método sea bueno.
- Aceptar una ficha incompleta es posible: la decisión es tuya. Queda escrito lo que faltaba. Una vencida hay que revisarla antes.
- Si dos dispositivos la cambian a la vez se conservan los dos cambios y se pide revisarla.

## Separada del Portafolio Norte simulado

Usan registros distintos y ninguno escribe en el otro. `paraPortafolio` devuelve solo acción, inversión, vigencia, razón, riesgos y salida: sin cantidades, cuenta, situación ni respuesta. No lo registra. Los textos libres pasan tal como se escribieron, así que no conviene poner en ellos montos personales.

## Límites

Comprueba que la ficha esté completa y sea coherente, no que la idea sea buena. Evaluar después el resultado contra la ficha no está hecho en la app; el laboratorio de Infraestructura tiene una referencia.

## Varias fichas a la vez

Las compras aceptadas y vigentes que todavía no has hecho cuentan como dinero destinado (`comprometido`). Una ficha nueva, o `revisa` sobre las anteriores, avisa si juntas pasan de lo que puedes invertir, y de tu límite cuando son de la misma inversión. Al ligar la operación real, ese dinero deja de estar comprometido. Con las ventas pasa lo mismo: dos ventas aceptadas no pueden sumar más títulos de los que tienes. 

`conjunto(s, { menos, mas })` hace en una copia todas las compras aceptadas a la vez y compara antes y después: efectivo por cuenta, peso por empresa, sector e instrumento, dólares, dinero en riesgo y pérdida en una caída severa. Cada ficha se revisa también contra ese conjunto (`topeConjunto`): dos compras que solas caben pueden pasar juntas tu límite de sector. Los límites son los que apruebes; aquí no se define ninguno, y sin límites se muestran las cifras sin juzgarlas. Las ventas aceptadas no se usan para hacer lugar a una compra: todavía no ocurren.
