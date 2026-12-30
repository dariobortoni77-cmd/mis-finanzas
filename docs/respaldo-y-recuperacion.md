# Respaldo y recuperación

Para antes, durante y después de publicar la versión 2.0. Nada de esto pide contraseñas bancarias.

## Las cuatro copias que existen

| Copia | Dónde vive | Sirve si | Límite |
|---|---|---|---|
| Archivo de respaldo | Donde lo guardes (por ejemplo, iCloud Drive) | Pierdes el teléfono, la sincronización o ambos | Solo tiene lo registrado hasta ese día |
| Sincronización | Tu repositorio privado de datos, cifrada | Cambias de equipo | Refleja también los errores que sincronices |
| Versiones anteriores del repositorio privado | Historial de ese repositorio, cifradas | Necesitas regresar a un día anterior | Requiere apoyo para extraer el archivo |
| Copias automáticas | Dentro de la app, en ese teléfono | Te equivocaste hoy o esta semana | Hasta 10; se pierden al borrar los datos de Safari o la app |

El archivo incluye movimientos, cuentas, metas, límites, diario y ajustes. **No incluye** la llave de GitHub ni Face ID: en un teléfono nuevo se vuelven a configurar.

**Las fotos de comprobantes van aparte** (desde la 2.4): Plan → **Fotos de comprobantes** → **Crear archivo de fotos**. Queda cifrado con la contraseña que elijas y se guarda donde tú quieras; no se sube a ningún lado. En un teléfono nuevo: primero restaura tus datos y después, en esa misma hoja, **Recuperar fotos de un archivo**. Las que ya tengas no se tocan y, si una viene dañada, las demás sí entran. Las quitadas de un movimiento no se recuperan.

Sin la contraseña no hay forma de abrir el archivo. Guárdala en Contraseñas de iPhone, no junto al archivo.

## Antes de publicar

1. En el iPhone: Plan → **Crear respaldo**. Usa una contraseña de 10 caracteres o más y guárdala en Contraseñas.
2. Guarda el archivo en iCloud Drive.
3. Comprueba en Archivos que está ahí y que pesa más de 0 KB. Es importante: la 1.9 anota "Último respaldo" aunque canceles al guardar (la 2.0 ya no).
4. Anota tres cifras: disponible para gastar, capital patrimonial y patrimonio neto.
5. En cada equipo que uses, abre la app y espera a que termine de sincronizar.

En el repositorio, quien publique crea antes la rama `respaldo-v1.9` desde la versión publicada. No se reescribe el historial.

## Al actualizar

1. Abre la app con internet; si aún dice 1.9, ciérrala por completo y vuelve a abrirla. La versión se ve al final de Plan.
2. Antes de usar la 2.0, la app guarda sola una copia: "Antes de usar la versión…".
3. Compara las tres cifras. Capital y patrimonio neto deben ser iguales. **Disponible para gastar** solo cambia si tienes ahorro mensual definido y este mes depositaste un ingreso directo a tu patrimonio o sacaste capital: ahora esos movimientos se cuentan bien.
4. Actualiza todos tus equipos el mismo día. Mientras alguno siga en 1.9, no restaures respaldos ni borres datos desde él: la 1.9 no conoce las asignaciones nuevas y podrían perderse.

## Si algo sale mal

| Qué pasó | Qué hacer |
|---|---|
| Me equivoqué hoy | Plan → Más opciones → Copias automáticas → elige una |
| Las cifras no cuadran tras actualizar | No registres nada más. Restaura "Antes de usar la versión…" o avisa para regresar a la 1.9 |
| Perdí o cambié el teléfono | Abre la app en el nuevo, crea una contraseña, toca **Abrir un respaldo** y elige el archivo. O usa "Ya uso la app en otro dispositivo" con una llave de GitHub nueva |
| Perdí el teléfono con la llave de GitHub | Revoca esa llave en GitHub y crea otra |
| El archivo está dañado o la contraseña no es correcta | La app lo dice y no cambia nada. Prueba con otro archivo |
| Olvidé la contraseña de la app | Bórrala del equipo y recupera con el archivo o con la sincronización |
| Olvidé la contraseña del respaldo | Ese archivo no se puede abrir. Haz otro desde un equipo que aún abra |

Restaurar reemplaza los datos en todos los equipos sincronizados. Antes de hacerlo, la app guarda otra copia de lo que tenías. Los límites y el diario se conservan.

## Regresar a la 1.9

1. Se publica de nuevo el contenido de `respaldo-v1.9` como un cambio nuevo, sin borrar historial.
2. Abre la app con internet: vuelve a la 1.9 con la misma contraseña y los mismos saldos.
3. Límites, diario y asignaciones quedan guardados aunque la 1.9 no los muestre, y reaparecen al volver a la 2.0. Mientras tanto, no restaures ni borres.

## Qué se comprobó con datos ficticios

- Actualizar de 1.9 a 2.0, regresar y volver: mismos saldos y misma contraseña.
- La 1.9 abre respaldos de la 2.0 y al revés.
- Contraseña incorrecta, archivo dañado o cortado: no cambia nada.
- Teléfono nuevo: recupera todo solo con el archivo.
- Fusión de copias entre un equipo en 1.9 y otro en 2.0.

Sin comprobar: un iPhone físico, Face ID real y GitHub real. Por eso el archivo de respaldo es obligatorio antes de actualizar.

## Rutina sugerida

Un archivo nuevo al mes y antes de cada cambio de versión. Conserva los tres últimos.
