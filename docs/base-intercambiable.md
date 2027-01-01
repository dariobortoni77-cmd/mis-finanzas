# Base intercambiable

Preparada con datos ficticios, en la rama `base-intercambiable`, que incluye los motores corregidos de `motores-norte`. No está conectada a la app, no usa red y no contiene claves ni direcciones de proveedores.

## Qué se puede cambiar
Cuatro puertos independientes, elegidos por configuración (`js/base/puertos.js`):

| Puerto | Función | Si falla |
| --- | --- | --- |
| `datos` | `trae({ que, id, dia, desde })`, `contrasta` | Usa el siguiente proveedor. Si solo hay datos viejos, los entrega marcados |
| `noticias` | `trae({ id, desde })` | Junta las que sí llegaron y dice que está incompleto |
| `ia` | `lee({ tarea, documentos })`, `revisaEnvio` | Prueba la siguiente. Si ninguna sirve, entrega los documentos sin interpretar |
| `almacen` | `pon`, `dame`, `lista`, `borraOrigen` | Es uno solo. Si falla, no se pierde una respuesta ya pagada |

Todo empieza apagado. Agregar un proveedor es escribir su adaptador y nombrarlo en la configuración. Una configuración, un límite, un permiso o una tarifa que no se entiende **cierra**: no arranca o no llama.

## Gasto (`presupuesto.js`)
Hay **una sola salida** hacia cualquier proveedor, sea del puerto que sea, incluido un almacén externo: salud → gasto apartado → cupo → envío → cobro → lectura.

- Cada adaptador declara `tarifa: { consulta, ent, sal, excedente, revisada }`. Sin tarifa, con un cargo que no se reconoce o revisada hace más de 30 días, no se llama.
- **Precio cero no basta.** Solo pasa con `excedente: 'bloquea'`: al acabarse lo gratuito, el proveedor deja de responder en lugar de cobrar.
- Con tope 0, nada que tenga precio sale, diga lo que diga su máximo. Con tope mayor, un máximo de cero o menor que lo posible (una unidad por cada 20 letras) cuenta como desconocido.
- Tope 0 por omisión. Se aparta el máximo antes de enviar; una respuesta perdida o con un consumo increíble se cobra completa. Si no se puede anotar el gasto, no se envía.
- Un tope mayor que cero exige un libro duradero. Para varios aparatos hay una versión SQL de una sola instrucción.

La tarifa la declara quien leyó las condiciones del proveedor. El código no puede comprobar que sea cierta: el tope real también debe fijarse en la cuenta del proveedor.

## Privacidad (`privacidad.js`)
- **Cada solicitud se construye campo por campo en `solicitud()`**, con la lista cerrada `CAMPOS`: `datos` lleva `que, id, dia, desde`; `noticias`, `id, desde`; `ia`, `tarea` y `documentos` con `id` y `texto`. Un campo de más detiene todo antes de llamar. Saldos, movimientos, notas, cantidades y motivos no tienen dónde viajar: la comparación con lo tuyo se hace en el aparato.
- Un documento viaja numerado (`d1`, `d2`); su nombre en el aparato no sale.
- Un identificador se acepta si tiene forma de clave de mercado, es un ISIN con verificador correcto o una serie del banco central. No sale si contiene una cifra tuya ni si falta en `catalogo()`, cuando se da esa lista.
- Un documento solo llega a una IA si está marcado como público, si su proveedor tiene el permiso `enviarIA` y si no contiene correos, teléfonos, cuentas, tarjetas, RFC o CURP, frases como "mi saldo", ni lo que entregue `privado()`. **Sin `privado()` no se envía nada.** `deEstado(s)` saca de la app los nombres, las notas, las razones del diario y las cifras.
- Las cifras se reconocen exactas, redondeadas o recortadas: `48,213.6`, `48.2 mil`, `48.2k`, `48 mil 213`, `1.25 millones`, "cuarenta y ocho mil doscientos trece", "forty-eight thousand", dictadas dígito por dígito, con los dígitos separados o con caracteres invisibles (`cantidades.js`, español e inglés). Bastan cuatro cifras significativas; con tres, solo si es dinero, está abreviada o en letras, y es de mil o más. De una nota larga bastan cinco palabras seguidas.
- ISIN y LEI (con verificador correcto), CIK y folios de la SEC no se toman por cuenta ni teléfono. Un número suelto de diez dígitos sí. Si uno público coincide con un dato tuyo, se detiene igual.
- Lo bloqueado solo pasa con una autorización para **ese contenido exacto, ese proveedor y hasta una fecha**: `autorizaciones: [{ proveedor, huella, hasta }]`. `ia.revisaEnvio` da la huella y el motivo, sin repetir el dato.
- Lo que calcula Norte no se guarda en un almacén externo.

La revisión de texto es una segunda barrera y no reconoce todo: un nombre de una sola palabra, una paráfrasis, una cifra con una o dos cifras claras ("casi 50 mil"), otro idioma o una cuenta que hay que sumar pasan. Al revés, una cifra pública que coincida con una tuya redondeada se bloquea, y un número público de diez dígitos se toma por teléfono y se bloquea. Preguntar por una clave de mercado revela que te interesa. Pedir solo lo que tienes ya dice qué tienes, y un `desde` igual a tu fecha de compra también: conviene pedir una lista amplia con fechas parejas.

**Límites del filtro de texto, medidos en la auditoría.** De 80 formas raras de escribir una cantidad, 21 pasan: faltas de ortografía ("dosientos"), jerga ("48.2 lucas"), fracciones ("1 1/4 millones"), notación científica ("4.82e4") y algunas formas en inglés ("a hundred and…"). Con 300 cifras privadas y documentos de 60 cifras, detiene 41 % de los documentos públicos por coincidencia. No se persiguen más expresiones: la protección principal es que una solicitud no tiene campo donde poner algo tuyo, y que a una IA solo llegan documentos marcados como públicos.

## Fuentes y contradicciones
- `fuente.clase`: `oficial`, `secundaria` o `no_verificada`, que es lo que vale si no se dice nada. Oficial exige autoridad y una lista de qué: un banco central lo es de su tipo de cambio, no del precio de una acción.
- `datos.trae` pregunta a **todos** los encendidos y compara todos los días en común, no solo el último. Si difieren más de 1 %, el estado es `en_conflicto`: entrega las discrepancias, ninguna fila y una huella. Los motores dan `null`, no una cifra.
- El conflicto se resuelve a mano con `resoluciones: [{ huella, origen, motivo }]`. Si cambia cualquier valor en disputa, se vuelve a preguntar. Ni siquiera la fuente oficial gana sola.
- Estados: `vigente`, `incompleto` (faltan días hábiles), `provisional`, `viejo`, `en_conflicto`, `sin_datos`. Un proveedor completo gana a uno incompleto y un dato definitivo a uno provisional.

Comparar gasta una consulta por proveedor. Con una sola fuente se avisa que nadie más lo confirma.

## Trazas (`traza.js`)
Original → dato → cálculo → estimación. Se pasa a `monta` con `traza` y cada dato queda unido a su original.

- Un dato se **compara con su original** al registrarlo: cifra, unidad, fecha, entidad y periodo, todos del mismo renglón. Si contradice, no entra. Lo que no se pudo comparar queda en `sin` y se hereda.
- **No se le cree al adaptador.** Entrega `{ filas, crudo }` y `ubica(crudo)` busca por su cuenta el renglón con esa fecha y un campo que se llame como un precio. Si dice otra cifra, moneda o inversión, se rechaza todo. Si no se encuentra, o no hay `crudo`, queda sin confirmar. Si la fuente usa otro nombre, se declara en `simbolos`.
- **Precios contradictorios.** Si el original da dos cifras para la misma entidad, día, moneda y clase, no se escoge: la fila no se entrega, queda en `ambiguas` con todos los valores, entra a la traza como discrepancia y el resto de esa serie queda `incompleto`, sin confirmar. Si no queda nada, el estado es `en_conflicto`. Registrar a mano un dato de un original así tampoco lo confirma.
- **Clases de precio.** `claseDeCampo` separa cierre, ajustado, último, genérico y otros (apertura, máximo, mínimo, promedio, cierre anterior), por el nombre del campo, de lo que lo contiene o de un renglón que dice qué es. El adaptador declara `precio: 'cierre'` o `'ajustado'`. Si entrega otra clase se rechaza; si no la declara o el original no la dice, queda con reserva. Dos clases no se comparan entre sí ni se mezclan en un cálculo.
- **Avisos de ajuste.** Se buscan en toda la respuesta: `adjusted: 1`, `{ meta: { adjusted: true }, rows }`, `adjustment: 'splits'`, `unadjusted: false` o una nota. Cada aviso vale para los renglones del objeto más cercano que los tenga, y el de otra empresa no cuenta. Si dice ajustado, un `close` se trata como ajustado. También dentro de una lista de notas y en `splits_applied` o `corporate_actions_applied`; `splits_included` no aclara y deja duda. Un nombre que no hable de ajustes ni de estos eventos no se reconoce. Si se contradice o no se entiende, el dato queda sin clase y sin confirmar, y no entra al historial oficial.
- Un dato viejo, incompleto, provisional o que solo dice una fuente lleva esa reserva en la traza. Una fuente oficial se basta sola, pero solo en lo suyo.
- Una cifra leída de un texto nunca queda confirmada sola, aunque la cita exista.
- No se acepta nada publicado ni recibido después del corte, ni recibido antes de publicarse.
- Al abrir una traza guardada se repiten cálculos y huellas. Si falta un original, no se abre. Sin los contenidos se abre y `sinContenido` dice qué no se pudo comparar.
- **`sustenta(ids)` es la puerta de toda decisión.** Con una sola evidencia sin confirmar, en conflicto o de fuente no verificada, responde que no. **Una interpretación nunca basta, ni confirmada**: va en `lecturas` para que la revise una persona.

## Ficha de interpretación (`ficha.js`)
La IA señala una cita y la clasifica; no redacta ni da cifras. El criterio es positivo: **lo que no se puede comprobar no se confirma**.

| Estado | Significado |
| --- | --- |
| `rechazada` | Contradice la cita o trae texto que no está en ella |
| `no_confirmada` | Es literal, pero algo no se pudo comprobar. Se lee con aviso y no sirve para decidir |
| `confirmada` | Cada campo tiene su prueba en la oración |

- **`otros` impide confirmar.** Ahí cabe quién lo afirma, que sea falso o que sea un supuesto, y la ficha no dice cuál.
- **Causa:** exige un conector explícito, del lado correcto y pegado a ella. "Por", "tras" o "reflecting" solos no bastan.
- **Hecho o proyección:** un futuro es plan, no hecho. Un hecho necesita un verbo reconocido de algo ocurrido, sin nada antes que lo cambie ("casi cayó") y sin depender de un "si".
- **Condición y tiempo:** con su marca y completos. **Importancia relativa:** las palabras de grado se muestran en `matices`.
- **Tema:** completo y junto a la acción. Si otro sujeto hizo la acción, queda sin confirmar.

Medición con las alteraciones de cada frase:

| Conjunto | Correctas confirmadas | Sin confirmar | Rechazadas | Alteradas que se confirman |
| --- | --- | --- | --- | --- |
| Auditoría (60) | 21 | 38 | 1 | 0 de 1,239 |
| Propias (17) | 14 | 3 | 0 | 0 de 280 |
| Engañosas (21) | — | — | — | 0 |

La rechazada es "We expect capital expenditures to increase": la acción no está seguida en la cita. Estas cifras no miden frases nuevas; eso lo hace la auditoría con un conjunto que no se ha visto.

## Uniones (`puente.js`)
- `aHistorial`: respuestas del puerto → historial para `js/motores/`. Cada precio lleva su día (`d`), publicación (`pub`), disponibilidad (`disp`), el día en que de verdad llegó (`k`), su origen, estado, clase de fuente y evidencia. Las cuatro fechas deben ir en orden o la respuesta se rechaza. Solo entran cierres declarados como tales; lo demás queda en `fuera` con su motivo. `eventos` pasa lo que confirmaste sobre saltos de precio. No escribe en la app.
- **Cuándo llegó lo anota la puerta con su propio reloj** (`recibo.js`), en precios y noticias. Lo que mande el conector en `recibido` no se usa. La constancia no está en la fila: una copiada, cambiada o escrita a mano entra como `dudoso` y Portafolio Norte no ejecuta con ella. Vive en memoria: un precio guardado y vuelto a leer hoy entra como `dudoso`.
- **Para el almacén futuro:** si un recolector propio recibe el precio y el teléfono lo lee días después, debe contar la hora del recolector. El sello lo pone la base donde se llama al proveedor; el almacén tendrá que guardarlo junto al dato y devolverlo comprobado. Nada de esto está construido.
- Una serie descargada hoy **se supo hoy**: Norte no puede ejecutar hacia atrás con ella. `historico: true` la marca como `simulacion`, solo para el laboratorio; todas las funciones del Portafolio Norte la rechazan.
- `deProveedor`: envuelve un proveedor con el contrato de `js/mercado/proveedores.js`. Entrega la respuesta original para que el puerto busque ahí cada dato.

## Pruebas
```bash
node --test tests/base.test.mjs tests/base-limites.test.mjs tests/base-auditoria.test.mjs tests/ficha.test.mjs
```

`tests/base-auditoria.test.mjs` tiene una prueba por hallazgo (X1–X3, Y1–Y8, Z1–Z5 y, de la segunda verificación, P1–P5). `tests/datos/fichas-auditoria.txt` conserva los 60 casos de la auditoría. `tests/base-limites.test.mjs` cubre cantidades, identificadores públicos, solicitudes, precios contradictorios, clases de precio, avisos de ajuste, hora de llegada y fechas.

## Límites conocidos
- Confirmada quiere decir que la cita lo dice, no que sea verdad. Una ironía, o un párrafo anterior que cambie el sentido, no se detecta.
- La ficha cubre español e inglés y prefiere dudar: cerca de 2 de cada 3 correctas de la auditoría quedan sin confirmar.
- Las noticias sueltas no se registran en la traza; los documentos que lee la IA sí, si traen fecha y cuándo se recibieron.
- `ubica` entiende renglones con fecha y precio. Una respuesta por columnas (`{ t: [], c: [] }`), fechas mes/día/año o una hora que cae en días distintos según la zona quedan sin confirmar. Un nombre de campo que no conoce no se usa. La clase de precio la declara quien leyó las condiciones: si el original no dice en ninguna parte que está ajustado, no se nota.
- Las pausas y detenciones viven en memoria. Los cupos y el gasto dependen del libro.
- Ningún proveedor, modelo ni almacén real se ha probado.
- Ninguna pantalla ni recomendación llama todavía a `sustenta`. Al conectar la base, toda recomendación debe pasar por ahí.
- `js/lab/ia.js` conserva su propio control de gasto. Antes de conectar una IA hay que dejar uno solo: este.
