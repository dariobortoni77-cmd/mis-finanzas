# Registro cotidiano (sin publicar y sin nada activado)

## Cómo entra algo a Norte
| Medio | Cómo llega | Estado |
|---|---|---|
| Apple Pay, widget o aviso del banco | Tu atajo lo junta en el iPhone; en Norte tocas **Pegar** o eliges el archivo | Norte lo recibe. El atajo **no está activado** ni probado en un iPhone real |
| Frase o dictado | Lo escribes o dictas | Funciona |
| Archivo del banco | CSV, Excel o texto | Funciona |
| Foto de un recibo o captura | La eliges; se guarda cifrada en ese dispositivo | Funciona. Norte **no lee** la imagen: tú escribes el monto |

Todo espera en «Por revisar» y no cambia ningún saldo hasta que lo confirmas. Confirmar se deshace completo.

## Reglas
- Apple Pay no informa si el banco cobró, y una captura de pantalla tampoco lo prueba: entran como «No se sabe si se cobró».
- Una compra que el banco rechazó se dice en la lista y se descarta sin registrar.
- Duplicados: la misma entrega no entra dos veces; dos registros parecidos se preguntan. La misma foto se reconoce por su contenido.
- Moneda: si no venía, se dice que se tomó como pesos; si es dudosa, se pregunta; en otra moneda pide el tipo de cambio.
- El portapapeles se vacía solo después de guardar, y nunca si lo copiado no era para Norte.

## Recordatorio
Días 2, 4 y 7 sin actividad y después cada 7, a las 18:00 de Monterrey. Se cambia o se apaga en Ajustes y se sincroniza.
- Aparece uno solo aunque hayan pasado varias fechas.
- Cuenta como actividad: registrar, confirmar un saldo o decir «no hubo movimientos». Esto último se guarda como tu palabra, no como un registro, y el siguiente recordatorio lo dice así.
- No cuenta: que llegue una captura, cambiar presupuestos o ajustes.
- **Solo se ve al abrir Norte.** Un aviso con la app cerrada necesita un servicio que lo envíe, que no está autorizado. Alternativa sin servicio ni costo: una alarma o automatización tuya en el iPhone que abra Norte.

## Código
`js/situacion/recordatorio.js`, `js/norte/entradas.js`, `js/situacion/bandeja.js` y `js/situacion/entrada.js`. Pruebas: `recordatorio.test`, `entradas.test` y `registro-cotidiano-navegador`.

## Límites
Las fotos no se sincronizan. Descartar un pendiente conserva su foto, para poder deshacer: ocupa espacio hasta que se limpie. En un iPhone real falta probar el permiso de pegar y la cámara.
