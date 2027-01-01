# Base intercambiable

Preparada con datos ficticios. No está conectada a la app, no usa red y no contiene claves ni direcciones de proveedores.

## Qué se puede cambiar
Cuatro puertos independientes, elegidos por configuración (`js/base/puertos.js`):

| Puerto | Función | Si falla |
| --- | --- | --- |
| `datos` | `trae({ que, id, dia })` | Usa el siguiente proveedor. Si solo hay datos viejos, los entrega marcados como viejos |
| `noticias` | `trae({ id, desde })` | Junta las que sí llegaron y dice que está incompleto |
| `ia` | `lee({ tarea, documentos })` | Prueba la siguiente. Si ninguna sirve, entrega los documentos sin interpretar |
| `almacen` | `pon`, `dame`, `lista`, `borraOrigen` | Es uno solo. `muda` copia a otro, comprueba y no borra el anterior |

Todo empieza apagado. Un adaptador que no declara `condiciones: 'leídas'` no entra. Agregar un proveedor es escribir su adaptador y nombrarlo en la configuración.

## Reglas comunes
- **Un proveedor por serie.** No se mezclan ni promedian precios de dos fuentes. `contrasta` dice si coinciden.
- **Renglón imposible:** se descarta la respuesta completa de ese proveedor.
- **Tres fallas seguidas:** descansa 15 minutos. Cupo agotado: hasta el día siguiente (UTC).
- **Mensajes del proveedor:** nunca se muestran ni guardan, porque podrían contener una clave.
- **Permisos** (`almacen.js`): cada proveedor declara si se puede guardar, sincronizar y por cuántos días. Lo calculado con varios sigue la regla más estricta. `paraCopiar` es lo único que debe entrar a la sincronización o a un respaldo.
- **Gasto** (`presupuesto.js`): tope 0 por omisión. Se aparta el máximo antes de enviar; una respuesta perdida cuenta como cobrada. Sin tarifa, o con una revisada hace más de 30 días, no se envía. Un tope mayor que cero exige un libro duradero. Para varios aparatos hay una versión SQL de una sola instrucción.
- **IA** (`ficha.js`): devuelve citas clasificadas, no texto propio. La frase la escribe el código. Solo recibe documentos marcados como públicos, y solo su clave y su texto.
- **Trazas** (`traza.js`): original → dato → cálculo → estimación. Una interpretación no puede entrar a un cálculo. Los cálculos se repiten para comprobarse.

## Uniones (`puente.js`)
- `aHistorial`: datos del puerto → historial para `js/motores/`. Los precios provisionales quedan fuera. No escribe en el estado de la app.
- `deProveedor`: envuelve un proveedor con el contrato de `js/mercado/proveedores.js`. Comprobado contra su simulador con `BASE_MERCADO=ruta/js/mercado node --test tests/base.test.mjs`.

## Límites conocidos
- La ficha detecta errores comprobables (recortes, negaciones, condiciones, certeza). No garantiza que una interpretación sea correcta; falta medirla con ejemplos ajenos a su diseño.
- Las listas de palabras cubren español e inglés comunes. Una palabra desconocida se rechaza por quedar sin mostrar, pero una ironía o una negación implícita pueden pasar.
- Las pausas y detenciones viven en memoria: se olvidan al reiniciar. Los cupos y el gasto dependen del libro que se use.
- No se ha probado ningún proveedor, modelo ni almacén real.
- `js/lab/ia.js` conserva su propio control de gasto. Antes de conectar una IA hay que dejar uno solo: este.
