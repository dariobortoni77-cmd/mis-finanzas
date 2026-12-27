# Prueba de avisos en tu iPhone

**No está publicada.** Funciona en local; falta tu autorización para ponerla en línea.
**[M]** medido en local · **[L]** leído en documentación · **[E]** estimado · **[P]** por probar en el iPhone.

## Qué es

Una página temporal con su propio icono, «Prueba avisos», y un programa pequeño que envía avisos ficticios. Usa el mismo código de envío que usaría Norte.

## Por qué no puede afectar a Norte

- Tiene otra dirección. iOS separa los datos por dirección, así que no ve el almacenamiento de Norte ni su sincronización [L].
- Solo puede comunicarse con su propia dirección; el navegador bloquea cualquier otra [M].
- No tiene permisos de GitHub ni textos reales: no hay campos para escribir nada.
- Acepta como máximo 80 avisos y borra sus datos a los tres días, o antes si tocas «Borrar la prueba» [M].
- Quien no tenga el enlace completo recibe una página vacía [M]. **No compartas el enlace.**

## Lo que harás en tu iPhone

**Antes (2 minutos)**
1. Ajustes → General → Información: confirma iOS 16.4 o posterior. Anota la versión.
2. Apaga No molestar y cualquier modo de concentración.
3. Ten Wi-Fi o datos.

**Instalar (2 minutos)**
1. Abre en Safari el enlace que te daré.
2. Toca Compartir → «Agregar a inicio» → Agregar. Si aparece «Abrir como app web», déjalo encendido.
3. Cierra Safari y abre «Prueba avisos» desde la pantalla de inicio.
4. Toca «Activar avisos» → Permitir.

**Hacer las pruebas (unos 25 minutos [E])**

Hazlas en orden. En cada una, toca el botón, sigue los pasos, vuelve a abrir la app y marca lo que pasó.

| # | Prueba | Qué haces | Qué debe pasar |
|---|---|---|---|
| 1 | Primer aviso | Te quedas en la app 15 segundos | Llega |
| 2 | App cerrada | La sacas de la pantalla y esperas 1 minuto | Llega a tiempo |
| 3 | iPhone bloqueado | Cierras, bloqueas y esperas 1 minuto | Llega a tiempo |
| 4 | Sin conexión | Modo avión y Wi-Fi apagado 4 minutos; reconectas y esperas 2 | Anotas cuáles llegan: A, B o ambos |
| 5 | Aviso vencido | Lo mismo que en la 4 | **No llega nada** |
| 6 | Pago modificado y pago cancelado | Esperas a «Programado», cierras y esperas 2 minutos | Llega solo «fecha corregida» |
| 7 | Aviso repetido | Cierras, esperas 2 minutos y cuentas | Ves uno; si ves dos, también sirve saberlo |
| 8 | Mañana a las 9:00 | Lo programas, reinicias el iPhone y no abres la app | Llega a las 9:00 |
| 9 | Ocho semanas (**pendiente**, no aparece en la página) | No abres la app; llega un aviso por semana | Llegan los ocho |

En las pruebas 4 y 5, activa el modo avión justo después de tocar el botón: tienes menos de un minuto.

**Al terminar**
1. Toca «Copiar resultado» y pégalo en el chat. Solo contiene la versión de iOS y tus respuestas.
2. Toca «Borrar la prueba» dos veces.
3. Mantén presionado el icono → Eliminar app. Eso retira también el permiso de avisos.
4. Yo elimino el programa de Cloudflare y lo confirmo.

La prueba 9 (ocho semanas) queda pendiente. Se harán solo las pruebas 1 a 8.

## Qué decide cada resultado

| Si pasa esto | Haremos esto |
|---|---|
| 2 o 3 no llegan | No se conectan los avisos a Norte; el respaldo es el calendario |
| 4: llega solo uno | Los pagos se separan más de los reportes y se vuelven a enviar |
| 5: llega el vencido | Cada aviso mostrará su fecha en el texto |
| 6: llega uno con «ERROR» | Se detiene la integración hasta corregirlo |
| 7: ves dos | Norte nunca reenviará un aviso ya aceptado por Apple |
| 9: dejan de llegar | Sabremos cada cuánto hay que abrir Norte |

## Permisos mínimos y cómo retirarlos

**Para esta prueba**

| Permiso | Alcance | Cómo se retira |
|---|---|---|
| Cloudflare: editar programas (Workers Scripts, Edit) | Solo tu cuenta, sin dominios ni pagos, con fecha de vencimiento | Cloudflare → Mi perfil → Tokens de API → Eliminar |
| iPhone: notificaciones | Solo «Prueba avisos» | Eliminar el icono |
| GitHub | Ninguno | — |

El permiso de Cloudflare permite modificar cualquier programa de la cuenta, también los de N2: el programa de publicación solo tocará `norte-prueba-avisos`, y conviene hacerlo después de recoger N2.

**Para la versión definitiva, más adelante**

| Permiso | Alcance | Cómo se retira |
|---|---|---|
| GitHub, dos permisos: uno del servicio y otro de tus dispositivos | Solo el repositorio intermediario: leer y escribir contenido | GitHub → Settings → Developer settings → Fine-grained tokens → Delete |
| Secreto de autenticidad | Lo comparten el servicio y tu bóveda; nunca se guarda en GitHub | Crear otro en Norte y en el servicio |
| Cloudflare | Solo mientras se publica | Eliminarlo ese mismo día |

Ninguno da acceso al repositorio de tus finanzas.

## Lo comprobado y lo que falta

- **[M]** Las ocho pruebas y la larga con reloj acelerado; cortes de red; límites; borrado; y el recorrido completo de la página en un navegador contra el motor de Cloudflare en local.
- **[P]** Todo lo que depende de iOS y de Apple: por eso existe esta prueba. En el navegador se simuló la suscripción del iPhone.

Para repetir la comprobación: `node prueba-iphone/pruebas.mjs` (menos de un minuto).

## Publicación autorizada (condicional)

Herramienta: `prueba-iphone/publica.mjs` (`revisar`, `publicar`, `enlace`, `eliminar`). Solo toca `norte-prueba-avisos`. No publica si queda algo de N2, si el permiso vence en menos de 40 horas o si Cloudflare pide pago. Comprobada contra un Cloudflare inventado: `prueba-iphone/publica.pruebas.mjs`.

| Cuándo (Ciudad de México) | Qué |
|---|---|
| 5 de enero, 7:00 | Recogida de N2 (ya programada, sin cambios) |
| 5 de enero, 9:00 | Si N2 está completa y sus recursos eliminados, se publica y se entrega el enlace. Si no, no se publica |
| 8 de enero, 10:00 | Se elimina todo y se pide revocar el permiso |
| 8 de enero, 18:00 | Segundo intento, por si el primero falló |
| 8 de enero, 23:59 | Vence el permiso |
