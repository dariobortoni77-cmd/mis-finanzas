# Historial permanente de precios

Rama `historial-precios`, sin publicar. Solo datos ficticios. La app publicada no carga nada de esto.

## Qué funciona y qué solo está preparado

| Pieza | Estado |
|---|---|
| Registro permanente de los precios escritos a mano (`js/motores/registro.js`) | Funciona y se prueba. Falta engancharlo en `app.js` |
| Unión entre dispositivos y restauración (`js/campos.js`, `js/sync.js`) | Funciona |
| Contrato de los lotes del recolector (`js/base/lote.js`) | Funciona. Lo usan las dos partes |
| Archivo del recolector en el aparato (`js/base/archivo.js`, `js/precios-local.js`) | Funciona con lotes inventados. Nadie los descarga todavía |
| Entrega a los motores (`js/base/historiales.js`, `une` en `js/motores/precios.js`) | Funciona |
| Recolector real, depósito y proveedores | No existen aquí |
| Recomendaciones | No hay ninguna estrategia |

## Tres lugares que no se mezclan

| | Dónde vive | Viaja en la sincronización | Lo usa Portafolio Norte |
|---|---|---|---|
| Precios que escribes | `wealth.cfg`, claves `reg:CLAVE:AAAA-MM` | Sí, cifrado, y en el respaldo | Sí |
| Cierres del recolector (`diario`) | IndexedDB del aparato, cifrado | No: cada aparato lee las mismas cadenas | Sí |
| Series descargadas después (`historico`) | IndexedDB, bajo otro prefijo | No | Nunca. Solo el laboratorio |

El tipo de un lote se comprueba al importar, al restaurar y al leer. Lo que sale del archivo histórico lleva `simulacion: true`, y los motores de Norte lo rechazan. No hay ninguna función que pase un precio de un lado al otro.

Los precios del recolector no se copian al estado de la app. Así no crece la sincronización, se puede borrar un proveedor completo y se respetan sus condiciones. Lo que sí queda en el diario es el precio con el que se ejecutó o evaluó cada recomendación: si un proveedor exigiera borrar también eso, habría que decidirlo antes de contratarlo.

## Qué se guarda de cada precio

| Dato | Escrito a mano | Recolector |
|---|---|---|
| Fecha del precio | `d` | `d` |
| Publicación y disponibilidad | `pub`, `disp`, si se saben | `pub`, `disp` |
| Recepción real | `r`, milisegundos al guardar | `rec`, instante en que llegó la respuesta |
| Fuente | `q`, el dispositivo | `f` proveedor, `recolector` |
| Moneda | `c` | `c` |
| Clase | `cl`, si se sabe; la app no la pregunta | `cl`: cierre, ajustado, último |
| Correcciones | otra fila, con motivo `co` | otra fila en un lote posterior |
| Verificación | `h` huella, `x` motivo de duda | `huella` del lote; `est` se calcula al leer: oficial, confirmado o una fuente |

El día en que se supo (`k`) es el de la recepción en hora de México. En UTC, lo recibido después de las 18:00 caería en el día siguiente; `js/base/puente.js` tenía ese defecto y se corrigió.

## Por qué lo tardío no se vuelve conocido antes

- **Guardar.** La hora la pone el registro. No hay forma de pedir otra. Abrir la app no registra nada.
- **Solo ejecuta lo registrado.** Un precio que aparece en otra parte (precio actual, cierre semanal, resumen mensual, tus operaciones) se puede ver y usar para valuar, pero no ejecuta una recomendación. Cambiar a mano su fecha no sirve.
- **Reloj atrasado.** Si el aparato marca una hora anterior a algo ya guardado (con 10 minutos de margen), el precio queda como dudoso.
- **Sincronizar.** Las filas de los dos lados se juntan; ninguna reemplaza a otra.
- **Restaurar.** El registro no retrocede, igual que el diario. Un precio que solo venía en un respaldo de una versión anterior consta desde que se restaura. Un borrado total sí lo elimina.
- **Leer tarde al recolector.** Conserva la hora del recolector. Pero si aparece un lote que dice ser anterior a la última vez que se miró (más una hora), cuenta desde que llegó.
- **Cadena reescrita, recortada o dañada.** No se importa, o no se usa, y se dice cuál.
- **Primera versión.** Si un precio se corrigió, la orden se ejecuta con la primera versión conocida después de darla; para valuar se usa la última. Así da igual qué día se abra la app.
- **Cadena a medias.** Norte no ejecuta ni da por vencida una orden hasta haber leído al recolector más allá de ese día. Así dos aparatos llegan al mismo resultado.

## Enganche en la app (preparado, no aplicado)

Dos líneas en `app.js`. Cubren los cuatro lugares donde hoy se escribe un precio, porque todos pasan por `save`:

```js
import { alGuardar } from './motores/precios.js';
// en save(), antes de C.stampChanges:
if (!fromSync) { alGuardar(S, localStorage.getItem('mf-dev-v1')); try { C.stampChanges(…
```

`tests/historial-navegador.mjs` las pone al servir la app real y comprueba: escribir sin internet, cerrar, abrir, pasar por la versión publicada y volver. Al aplicarlas hay que agregar los módulos a `sw.js` y cambiar versión y `CACHE`.

Conviene aplicarlas pronto: lo que no se registra hoy no se puede reconstruir después.

## Archivo del recolector

```js
const a = abre(almacen(dek), { tipo: 'diario', permisos });   // archivo.js, precios-local.js
await a.importa(lotes);                                       // { nuevos, repetidos, tarde, rechazados, avisos }
const { h, conflictos } = await oficial(a, { claves, fuentes }); // historiales.js
N.actualiza(s, dev, { h: P.une(P.historial(s), h) });
```

`exporta`, `restaura` y `borra(proveedor)` completan el archivo. Cada inversión usa un solo proveedor; los demás contrastan, y si difieren más de 1 % ese día no se usa. Formato del lote: comentario de `js/base/lote.js` y ejemplos en `tests/apoyo/lotes-v1.json`.

## Portafolio Norte conserva todas las recomendaciones

Ya lo cumple el motor (`js/motores/norte.js`), y las pruebas lo fijan:

- La recomendación guarda lo que se sabía: precio visto, tesis, riesgos, condición, vigencia y reglas.
- Se ejecuta aunque la rechaces. Guarda precio, dólar, comisión y el día en que se conoció cada uno.
- Tu primera decisión es la que se evalúa. Las siguientes se agregan.
- Los resultados a 7, 30, 90 y 365 días se congelan. Una corrección agrega otro registro.
- El registro de precios nunca borra, así que lo rechazado se puede seguir midiendo.

Falta decidir, cuando haya estrategias: guardar también qué estrategia y qué versión de reglas la generó (el campo `reglas` existe) y los impuestos estimados, que hoy no se descuentan.

## Límites

- Las huellas detectan daños y cambios a mano. **No son una firma**: quien tenga tus datos abiertos y este código puede recalcularlas.
- Un aparato que lee una cadena por primera vez no tiene con qué compararla. Acepta lo que sea coherente.
- Si el reloj de un aparato se adelantó por error, los precios que escribas después quedan dudosos hasta que la hora real lo alcance, y Norte no ejecuta con ellos.
- En el archivo del recolector, ese mismo error deja lo nuevo como tardío y Norte espera. Se aclara solo cuando, en dos días distintos, se leen lotes recién cerrados; entonces recupera sus fechas. Si la app se abre muy poco y la hora real alcanza antes a la adelantada, esos lotes quedan tardíos.
- Mientras el reloj está adelantado, una orden sin recolector que la cubra puede quedar vencida.
- Si un proveedor corrige un precio y por eso contradice a otro, un aparato que abra después no ejecuta ese día y uno que abrió antes sí. Al sincronizar queda una sola ejecución: la primera guardada.
- Si un recolector deja de funcionar, las órdenes de sus inversiones esperan hasta que vuelva o se borre ese proveedor.
- El sistema operativo puede borrar IndexedDB. Se vuelve a leer del depósito; las correcciones y ejecuciones no dependen de él.
- Si corriges a mano un precio y eso crea un salto, la recomendación queda pendiente y sale del total, como cualquier salto sin confirmar. Norte dice que el precio lo corregiste tú, cuánto decía antes y cuál sería el resultado. La evaluación original no se borra, y deshacer la corrección la devuelve al total.
- El precio que escribes no dice si es cierre o último precio.
- No se probó en Safari ni en un iPhone real.

## Medidas (equipo de desarrollo)

- Diez inversiones escritas cada semana: 59 KB al año sin cifrar, además de los resúmenes que ya usaban los motores.
- Recolector, 200 inversiones durante un año: 7.2 MB; importar 2.1 s y leer 2.1 s en Chromium, medido antes de quitar una comprobación repetida. En un teléfono será más lento: antes de conectarlo a una pantalla conviene leer solo lo nuevo y guardar el resultado.

## Pruebas

`tests/lote.test.mjs`, `tests/registro.test.mjs`, `tests/archivo.test.mjs`, `tests/historial-navegador.mjs` y `tests/mezcla-motores.test.mjs [carpeta de otra versión]`.
