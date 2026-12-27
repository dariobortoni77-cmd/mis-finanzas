# Mis finanzas

App de finanzas personales e inversiones. Se instala en el iPhone desde Safari y funciona sin internet.

## Instalar en iPhone
1. Abre la página en **Safari**.
2. Toca **Compartir** → **Agregar a pantalla de inicio**.
3. Ábrela siempre desde el ícono: sus datos son distintos de los de Safari.

## Seguridad
- **Este repositorio solo contiene código.** No hay datos, nombres ni credenciales.
- **Cifrado en el dispositivo:** los datos, las copias automáticas y la configuración de sincronización se guardan cifrados con AES-256-GCM. La llave maestra es aleatoria y se protege con tu contraseña (PBKDF2-SHA256, 600,000 iteraciones). También se puede proteger con Face ID mediante una passkey con la extensión WebAuthn PRF, o con un PIN.
- **Bloqueo automático** configurable. La contraseña de recuperación siempre funciona.
- **Respaldos cifrados** con contraseña y verificación de integridad. Una restauración que falla nunca reemplaza tus datos.
- **Sincronización cifrada** en un repositorio **privado** aparte. GitHub solo ve texto cifrado.
- **Registro desde Atajos de iPhone:** desactivado por ahora. La sincronización solo usa el permiso Contents del repositorio privado.
- **Conexiones:** solo a `api.github.com` (política de seguridad en `index.html` y lista en `js/net.js`).
- No pide contraseñas bancarias ni se conecta a bancos.

## Funciones
- Tres bloques de dinero (cotidiano, ahorro personal y capital patrimonial) y negocio propio aparte, a costo.
- Disponible para gastar sin doble conteo de tarjetas, con corte, pago para no generar intereses y meses sin intereses.
- Registro en lenguaje natural, importación de estados de cuenta sin duplicados, gastos fijos, presupuestos y metas.
- Inversiones: posiciones iniciales sin descontar efectivo, costo pendiente, rendimientos realizados y no realizados.
- Motor de rendimientos: capital de referencia, dinero disponible para disfrutar, escenarios de reinversión, comparador de renta fija y simulador. Cálculo determinista; no mueve dinero ni descarga tasas.
- Cuentas y tarjetas: si conviene conservar, cambiar o combinar, con condiciones verificadas por fuente y fecha. Detalle en `docs/n1-cuentas-tarjetas.md`.
- Sincronización entre dispositivos y copias automáticas restaurables.

## Pruebas
```bash
for t in tests/*.mjs; do node "$t"; done
```
