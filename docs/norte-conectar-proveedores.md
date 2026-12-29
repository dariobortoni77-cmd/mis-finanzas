# Conectar los proveedores reales

**Lee primero `guia-proveedores.md`**: reúne y actualiza este documento.

Procedimiento para después. Hoy no hay nada conectado. Ninguna clave se escribe en el chat ni en el repositorio.

## Qué se necesita

| Servicio | Para qué | Costo | Permiso mínimo |
|---|---|---|---|
| Repositorio intermediario, privado y nuevo | Mover datos entre el servicio y tus dispositivos | Gratis | Dos permisos de GitHub, **solo** a ese repositorio, Contents: lectura y escritura |
| Massive | Cierres de Estados Unidos | Plan gratuito | Una clave de lectura |
| Banxico | Dólar, CETES, inflación | Gratis | Un token de lectura |
| EODHD | Bolsa mexicana | Gratuito muy limitado; **confirmar cobertura antes** | Una clave de lectura |
| Cloudflare | Ejecutar el servicio | Workers Free | Un permiso temporal, solo para publicar |

Nunca: tarjeta, dominio, clave general de GitHub ni acceso a `mis-finanzas-datos`.

## Orden

Cada paso se detiene si el anterior no quedó comprobado.

1. **Antes.** N2 aprobada, prueba del iPhone aprobada y esta rama revisada.
2. **Una respuesta real por proveedor.** Una sola consulta con cada clave para confirmar formato, horario y cobertura. Si no coincide con lo simulado, se corrige antes de seguir.
3. **Repositorio y dos permisos.** Uno para el servicio y otro para tus dispositivos. Así se puede cancelar uno sin afectar al otro.
4. **Publicar el servicio sin dirección pública**, con un permiso temporal de Cloudflare. Las claves se cargan como secretos de Cloudflare: después no se pueden leer.
5. **Tres días solo con Banxico y Estados Unidos**, sin avisos. Se comparan los cierres con una fuente independiente.
6. **Conectar Norte** en Plan → Avisos y reportes → Servicio de datos. Los demás equipos lo reciben al sincronizar.
7. **Activar avisos** en el iPhone. Una semana de prueba.
8. **México al final**, solo si la cobertura gratuita alcanza.
9. **Revocar el permiso de Cloudflare** ese mismo día.

## Qué harías tú

| Paso | Tiempo **[E]** |
|---|---|
| Crear el repositorio y dos permisos | 10 min |
| Registrarte en Massive y Banxico | 10 min |
| Crear el permiso temporal de Cloudflare y revocarlo | 5 min |
| Conectar Norte y activar avisos | 5 min |

Trabajo recurrente: renovar los dos permisos de GitHub cuando venzan. El diagnóstico avisa cuando dejan de funcionar.

## Costos

- El servicio se pausa antes de llegar al límite gratuito y guarda lo pendiente. No existe cobro automático en Workers Free.
- Si un proveedor empieza a pedir pago, el servicio deja de consultarlo, usa lo guardado con su fecha y lo dice en Estado.

## Privacidad

- El servicio pide el mercado completo de Estados Unidos y una lista general de México. No sabe qué tienes.
- Los avisos personales salen cifrados de tu dispositivo. Ni Cloudflare, ni GitHub, ni Apple leen su texto.
- GitHub y Cloudflare sí pueden ver cuántos avisos hay programados y para qué hora.

## Si algo sale mal

| Situación | Qué hacer |
|---|---|
| Permiso filtrado | Revocarlo en GitHub, crear otro y cambiarlo en Servicio de datos |
| Secreto filtrado | Generar otro en Cloudflare y reconectar. Lo programado con el anterior deja de aceptarse |
| Quiero apagarlo | Desconectar en Norte, eliminar el programa de Cloudflare y los permisos. Tus finanzas no cambian |
