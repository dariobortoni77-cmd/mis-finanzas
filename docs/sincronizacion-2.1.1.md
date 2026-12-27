# 2.1.1: corrección de sincronización

Basada solo en la 2.1 publicada. No agrega funciones. Todo se probó con datos inventados y un GitHub simulado.

## Causa raíz
`syncNow` tomaba una foto de los datos, esperaba a GitHub y al terminar **reemplazaba** el estado por esa foto ya unida. Lo registrado durante la espera no estaba en la foto y desaparecía, sin aviso. La regla nueva: el resultado de una sincronización nunca reemplaza al estado; siempre se une con el estado de ese momento.

## Fallas encontradas y corregidas
| Falla en la 2.1 | Corrección |
|---|---|
| Lo registrado durante una sincronización se perdía (movimientos, cuentas, metas, tarjetas, fijos) | Se une con `merge` al terminar |
| Si el cambio ocurría a media sincronización, no se subía hasta el siguiente cambio | Al terminar se hace otra |
| Dos pestañas en la misma computadora se pisaban | Antes de escribir se une con lo guardado por la otra |
| Una conexión colgada detenía la sincronización hasta reabrir | Límite de 45 s al leer y 3 min al subir y reintento cada 60 s |
| Con el reloj de otro dispositivo adelantado, una edición posterior se descartaba | La hora de cada cambio siempre supera a la anterior del mismo dato |
| Cambiar un presupuesto aquí y otro allá borraba uno. Igual con preferencias, precios y clasificación | Cada dato lleva su propia hora (`stamps['budgets/Comida']`) |
| Tras restaurar en un dispositivo, se perdían ediciones y cuentas nuevas hechas después en otro | Se conservan, y se avisa si algo anterior quedó fuera |
| Dos dispositivos que editan el mismo movimiento: una versión desaparecía | Gana la más reciente; la otra queda en el historial |
| Desde la segunda edición, el historial del movimiento perdía entradas | El historial solo crece |
| Con el almacenamiento lleno no se guardaba lo nuevo | Se quitan primero las copias automáticas más viejas |
| Dos dispositivos quietos subían datos sin fin | Mismo orden en ambos; sin cambios no se sube |
| Restaurar una copia automática dejaba esa copia ligada a tus datos y cambiaba con ellos | La copia queda intacta |
| Si la copia previa a una restauración no cabía, se restauraba igual | Sin copia guardada no se restaura |
| Bloquear a media sincronización dejaba lo pendiente sin subir hasta el siguiente cambio | Se sincroniza al abrir |
| Desconectar a media sincronización se revertía | Se respeta |
| Sin internet decía «Sincronizado» | Dice lo que pasó |

## Lo que se conserva igual
- Restaurar o borrar manda sobre todo lo anterior en los demás dispositivos. Antes se guarda una copia automática.
- Si dos dispositivos editan a la vez la misma cuenta, meta o tarjeta, gana completa la edición más reciente.
- Mientras un dispositivo siga en 2.1, ese dispositivo conserva las fallas de la 2.1.

## Pruebas
- `node tests/sincronizacion-azar.test.mjs [carpeta] [semillas] [operaciones] [semilla inicial]`: operaciones al azar en 2 o 3 dispositivos contra un registro aparte.
- `node tests/sincronizacion-casos.mjs [carpeta]`: un caso por falla.
- `node tests/sincronizacion-navegador.mjs [carpeta]`: la app real en Chromium (necesita Playwright).

`sincronizacion-navegador.mjs` es obligatoria antes de publicar: es la única que revisa la conexión entre la app y la sincronización.
Con otra carpeta se puede comparar contra una versión anterior.
No se probó en Safari, en un iPhone real ni contra GitHub real.

## Movimientos perdidos antes
La app no guarda rastro suficiente: lo perdido casi nunca llegó a GitHub ni a una copia automática. La forma útil es comparar con el banco, sin cambiar nada: Importar movimientos con el archivo del banco. La vista previa dice cuántos faltan; solo se guarda al tocar «Importar».
