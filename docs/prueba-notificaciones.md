# Prueba: avisos de Wallet y de Nu

Necesita **iOS 27**. No toca tus datos de Norte ni manda nada a internet. Unos 10 minutos y una compra normal con Apple Pay. Los nombres pueden variar un poco. Si tienes iOS 26 o anterior, usa la otra guía, `prueba-apple-pay.md`.

## 1. Atajo "Prueba Wallet"
1. En **Atajos**, crea uno nuevo. Toca **Editar > Automatización > Notificación** y elige la app **Wallet**.
2. Agrega la acción **Texto** con estos renglones. En cada [ ] toca **Entrada del atajo** y elige ese dato:
   - Título: [Título]
   - Subtítulo: [Subtítulo]
   - Mensaje: [Cuerpo o Mensaje]
   - Hora: [Fecha actual]
3. Agrega **Agregar a archivo de texto**: `prueba-wallet.txt`, con **Nueva línea**.
4. En **Privacidad**, activa **Permitir ejecución con el iPhone bloqueado**. Deja apagado **Preguntar antes de ejecutar** y revisa que la automatización esté encendida.

## 2. Atajo "Prueba Nu"
Duplica el anterior. Cambia la app a **Nu**, el archivo a `prueba-nu.txt` y agrega un filtro: el mensaje contiene **compra**. Así no guarda códigos ni transferencias.

## 3. Compra algo
Paga una vez con tu tarjeta Nu desde Apple Pay, con el iPhone bloqueado antes de acercarlo.

## 4. Dime esto, sin montos, comercios ni capturas de pantalla
1. Modelo de iPhone y versión de iOS.
2. ¿Se creó `prueba-wallet.txt`? ¿Qué trae cada renglón: tarjeta, comercio o monto?
3. ¿Se creó `prueba-nu.txt`? ¿Cómo está escrito el mensaje? Cámbiale los datos, por ejemplo: "Compra aprobada de $100 en TIENDA".
4. Mantén presionado el ícono de Nu: ¿dice **No requerir Face ID**? Si lo dice, iOS bloquea sus avisos y es normal que el archivo no exista. No lo quites: usaríamos Wallet.
5. En Atajos, busca la automatización **App > se abre**: ¿aparece Norte en la lista? ¿Y en la acción **Abrir app**? Solo mira, no guardes nada.

Cuando te toque, sin forzarlo: pagar con Apple Watch, en línea y con la tarjeta física. ¿Cuál de los dos archivos lo anotó?

Al terminar, borra los dos atajos y los dos archivos.
