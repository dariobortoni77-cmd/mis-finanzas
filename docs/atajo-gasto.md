# Los atajos de Norte

Diseño listo, **sin probar en un iPhone**. No los armes todavía: primero va [la prueba](prueba-apple-pay.md). Son cinco y ninguno lleva claves.

## 1. Gasto (tres pasos)
1. **Obtener archivo** `norte-listas.json` y **Obtener diccionario de la entrada**.
2. **Solicitar entrada**, tipo **Número**: "¿Cuánto?"
3. Valor `categorias` del diccionario y **Seleccionar de la lista**: muestra tus nombres y entrega la clave.
4. Valor `cuentas` y **Seleccionar de la lista**: muestra los nombres y entrega el identificador.
5. **Diccionario** con los datos de abajo, **Obtener texto de la entrada** y **Agregar a archivo de texto** `norte-gastos.txt`, con **Nueva línea**.
6. **Mostrar notificación**: "Guardado. Entra a Norte cuando quieras".

| Dato | Valor |
|---|---|
| `id` | Fecha actual `yyyyMMddHHmmssSSS`, un guion y un número al azar de 6 cifras |
| `v` | `1` |
| `origen` | `atajo` |
| `fecha` | Fecha actual en ISO 8601, con hora |
| `monto`, `categoria`, `cuenta` | Lo elegido |
| `lista` | Valor `version` del archivo de listas |

**Dónde ponerlo:** Siri ("Oye Siri, Gasto"), centro de control, pantalla de inicio, doble toque atrás, o el botón de acción en iPhone 15 Pro o posterior.

## 2. Gasto hablado (opcional)
**Dictar texto**, y el mismo diccionario con `origen` = `voz` y `texto` = lo dictado. "350 de comida con Nu" lo entiende Norte con el lector que ya usa. Si no dices la cuenta, la pregunta.

## 3. Apple Pay (automático)
El de la prueba, con `origen` = `applepay`, `monto`, `comercio` y `tarjeta`. No pregunta nada: la categoría la sugiere Norte por el comercio y aprende al confirmar. Para tarjetas Nu, los avisos de iOS 27 podrían sustituirlo (`origen` = `aviso`): ver [menos pasos](menos-pasos-apple-pay.md). No actives los dos para la misma tarjeta.

## 4. Entregar a Norte
**Obtener archivo** `norte-gastos.txt` y **Copiar al portapapeles**, con **Solo local** y caducidad de 10 minutos. Abres Norte y tocas **Traer gastos de mi atajo** en Inicio (la primera vez, en Movimientos). Entregar varias veces no duplica. Puedes borrar el archivo cada par de meses.

## Categorías y cuentas sin configurarlas dos veces
En Norte tocas **Copiar listas para mi atajo** y corres el quinto atajo, **Actualizar listas**: toma el portapapeles y lo guarda como `norte-listas.json`, reemplazando el anterior. Lleva nombres e identificadores; ni saldos ni montos.

Al agregar, renombrar o archivar una cuenta, Norte nota que el atajo usa una lista vieja y te pide repetirlo. Mientras tanto nada se pierde: si la cuenta ya no existe, la captura entra y te la pregunta.
