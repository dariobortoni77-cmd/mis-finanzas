# Prueba con una compra real

## Dónde vamos (30 de diciembre de 2026)
| Comprobado en tu iPhone 17 con iOS 27.2.1 | Falta comprobar |
|---|---|
| Wallet deja elegir **Amount**, **Merchant** y **Card or Pass** | Que corra sola al pagar |
| El atajo de prueba añade los tres a `norte-prueba.txt` | Qué trae cada dato y en qué formato |
| Existe el activador **Notification** | Qué texto entrega el aviso de Nu |

**Sigue:** haz una compra normal con Apple Pay y abre `norte-prueba.txt`. Contesta esto; no hace falta que mandes el monto ni el comercio reales:
1. ¿Se creó un renglón? ¿Tardó segundos o minutos? ¿Pidió permiso o tuviste que tocar algo?
2. **Amount:** ¿cómo se ve? Cambia los números por otros, pero deja los signos: `$123.45`, `MX$123.45`, `123.45 MXN`…
3. **Merchant:** ¿es el nombre de la tienda, uno raro del banco, o viene vacío?
4. **Card or Pass:** ¿dice el nombre de tu tarjeta?
5. En una automatización nueva, elige **App > Is Opened**: ¿aparece Norte en la lista? Es la respuesta que más cambia el diseño.

Norte ya entiende esos formatos, también con espacios, con coma decimal y en negativo. Lo probé con textos inventados, no con los de tu iPhone.

**Al terminar borra `norte-prueba.txt`:** es texto sin cifrar. En iOS 27 el diseño definitivo usa el almacenamiento de Atajos.

Lo que sigue es la guía original, por si quieres rehacer la prueba.

Sirve para ver qué datos entrega Apple Pay en tu iPhone. No toca Norte ni manda nada a internet. Toma unos 10 minutos y una compra normal. Los nombres de los botones pueden variar un poco según tu versión.

## 1. Arma el atajo
1. Abre **Atajos**, toca **+** y nómbralo **Prueba Norte**.
2. Agrega la acción **Texto**. Escribe esto y, donde dice [ ], toca la variable **Entrada del atajo** y elige ese dato:
   - Monto: [Monto]
   - Comercio: [Comercio]
   - Tarjeta: [Tarjeta]
   - Nombre: [Nombre]
   - Hora: [Fecha actual]
   - Todo: [Entrada del atajo, sin elegir dato]
3. Agrega la acción **Agregar a archivo de texto**. Nombre: `prueba-norte.txt`. Activa **Nueva línea**.
4. Agrega **Mostrar notificación** con el texto "Prueba guardada".

Si la variable no te deja elegir Monto o Comercio, haz primero el paso 2 y vuelve a este.

## 2. Actívalo con Apple Pay
- **iOS 27:** en el atajo toca **Editar > Automatización** y elige **Transacción** (puede llamarse **Wallet**). Marca tu tarjeta Nu. En **Privacidad** activa **Permitir ejecución con el iPhone bloqueado**.
- **iOS 26 o anterior:** pestaña **Automatización > +**, elige **Transacción** o **Wallet**, marca tu tarjeta, elige **Ejecutar inmediatamente** y como acción **Ejecutar atajo > Prueba Norte**.

## 3. Compra algo
Paga como siempre. Si sale un permiso, elige **Permitir siempre**. Ese primer pago puede fallar por el permiso; el segundo es el que cuenta.

## 4. Dime qué pasó
Abre **Archivos** y busca `prueba-norte.txt` en la carpeta de Atajos. **No me mandes montos ni comercios.** Solo contesta:
1. ¿Qué versión de iOS y qué modelo de iPhone tienes?
2. ¿Se creó el archivo?
3. ¿Cuáles vienen llenos: Monto, Comercio, Tarjeta, Nombre?
4. ¿El monto trae "$", "MXN" o solo el número?
5. ¿Tardó segundos o minutos?

## 5. Cuando te toque, sin forzarlo
| Situación | Qué mirar |
|---|---|
| Pagar con el iPhone bloqueado | ¿Se guardó? |
| Pagar con Apple Watch | ¿Se guardó? |
| Modo avión después de pagar | ¿Se guardó, y con monto? |
| Compra en línea con Apple Pay | ¿Se guardó? |
| Pago rechazado o devolución | ¿Se guardó algo? |
| Pago en otra moneda | ¿Dice qué moneda? |

Para quitarlo, borra el atajo y el archivo.
