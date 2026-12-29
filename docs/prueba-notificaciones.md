# Prueba de 5 minutos: avisos de Nu y abrir Norte

Necesita iOS 27 para la parte 1. No toca tus datos de Norte ni manda nada a internet. Los nombres pueden variar un poco.

## 1. ¿Atajos puede leer los avisos de Nu?
1. En **Atajos** crea uno nuevo llamado **Prueba Nu**.
2. **Editar > Automatización > Notificación**. Elige la app **Nu** y agrega un filtro: el mensaje contiene **compra**.
3. Agrega **Texto** con dos renglones: `Título:` y la variable del título; `Mensaje:` y la variable del texto.
4. Agrega **Agregar a archivo de texto**, nombre `prueba-nu.txt`.
5. En **Privacidad**, activa **Permitir ejecución con el iPhone bloqueado**.
6. Haz una compra normal con tu tarjeta Nu.

**Dime, sin montos, comercios ni capturas de pantalla:**
- ¿Se creó el archivo? ¿También con el iPhone bloqueado?
- ¿Cómo está escrito el mensaje? Cámbiale los datos, por ejemplo: "Compra aprobada de $100 en TIENDA".
- ¿Tu app de Nu pide Face ID al abrirla?

Si no se creó, no quites Face ID de Nu: usamos Apple Pay y listo.

## 2. ¿Se puede ahorrar un toque?
1. Crea un atajo **Prueba abrir** y busca la automatización **App > se abre**. ¿Aparece Norte en la lista de apps?
2. Agrega la acción **Abrir app**. ¿Aparece Norte?

Solo mira la lista; no hace falta guardar nada.

Al terminar, borra los dos atajos y el archivo `prueba-nu.txt`.
