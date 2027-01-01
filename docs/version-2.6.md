# Versión 2.6 (candidata, sin publicar)

Parte de la 2.5 publicada. Agrega una sola cosa: guarda cada precio y cada tipo de cambio que escribes, con la hora en que quedó guardado. La interfaz y los cálculos no cambian, y ninguna pantalla muestra todavía este registro.

## Qué se guarda
Por cada precio: su fecha, el precio, la moneda, el instante en que se guardó, un nombre al azar del dispositivo y una huella para detectar daños. Nada se reemplaza: cambiar un precio agrega otra fila. Va en `wealth.cfg`, con la clave `reg:INVERSION:AAAA-MM:DISPOSITIVO`, dentro de la misma bóveda, sincronización y respaldo cifrados.

## Qué no se guarda, y por qué
- **Los precios que ya estaban.** No consta cuándo los recibiste. Siguen en su lugar, sin registro.
- **Los que llegan de otro dispositivo o vuelven con un respaldo.** El primero ya trae su propia fila.
- **Como conocidos, los que no cambiaste.** La hoja de precios pone la fecha de hoy a todos al guardar. Los que tienen el mismo número quedan marcados `igual`: se conservan, pero no prueban que los conocieras ese día. Límite: si escribes el mismo número a propósito, también queda así.
- Con el reloj atrasado respecto de lo ya guardado, la fila queda marcada `reloj`.

## Archivos
`js/precios-escritos.js` (nuevo), `js/motores/registro.js` (del historial verificado en 547aa1f, con dos cambios: una clave por dispositivo y la marca `igual`), `js/campos.js` y `js/sync.js` (unir filas y conservarlas al restaurar), `js/app.js` (una llamada al guardar y la versión) y `sw.js`. No incluye el archivo de precios automáticos, los motores ni Portafolio Norte.

## Actualizar y regresar
- Instalarla no cambia ni un dato: el estado completo queda idéntico.
- Se puede regresar a la 2.5. Conserva el registro sin usarlo, y al volver a la 2.6 continúa. Lo que escribas en la 2.5 no queda registrado.
- **Límite:** si con la 2.5 restauras un respaldo o recibes una restauración, se pierden las filas que ese dispositivo no había sincronizado. Los precios y movimientos no dependen de ellas.
- Borrar todos los datos también borra el registro.

## Tamaño
Unas 120 letras por precio. Diez inversiones escritas cada semana suman menos de 100 KB al año antes de cifrar.

## Pruebas
`tests/precios-escritos.test.mjs`, `tests/precios-escritos-mezcla.test.mjs [versión anterior]` y `tests/precios-escritos-navegador.mjs <versión anterior>`. No se probó en Safari ni en un iPhone real.

Al cambiar de año fallaron `revision` y `planes`, también en la 2.5: las pruebas tenían un fijo sin fecha de inicio o contaban un mes incompleto. Los cálculos de la app estaban bien; se corrigieron las pruebas.
