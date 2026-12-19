# Mis finanzas

App personal de finanzas e inversiones. Se instala en el iPhone desde Safari y funciona sin internet.

**Abrir:** https://dariobortoni77-cmd.github.io/mis-finanzas/

## Instalar en iPhone
1. Abre el link en **Safari**.
2. Toca **Compartir** → **Agregar a pantalla de inicio**.
3. Ábrela siempre desde el ícono: sus datos son distintos de los de Safari.

## Privacidad
- Este repositorio contiene únicamente el código; tus datos nunca se guardan aquí.
- **Sin sincronización**, tus datos viven solo en tu dispositivo.
- **Con sincronización** (Plan → Tus datos), se guardan **cifrados** (AES-256, con una llave que sale de tu contraseña) en un repositorio **privado** aparte, `mis-finanzas-datos`. GitHub solo ve texto cifrado.
- **Atajo de iPhone:** las frases que dictas esperan **sin cifrar** en la carpeta `bandeja/` del repositorio privado hasta que abres la app; ahí se registran y se borran (el historial de git las conserva).
- No pide contraseñas bancarias ni se conecta a bancos.
- Haz respaldos en **Plan → Tus datos → Crear respaldo** y guárdalos en iCloud Drive.

## Etapa 1 (lista)
- Configuración inicial: cuentas, saldos, ingresos con fechas reales, posiciones de GBM y gastos fijos.
- Tres bloques de dinero: cotidiano, ahorro personal y capital patrimonial.
- Disponible para gastar (hoy, esta semana y resto del mes), con explicación del cálculo.
- Registro rápido en lenguaje natural ("gasté 350 en comida con Nu"), que aprende de tus correcciones.
- Movimientos: buscar, filtrar, editar con historial, borrar y deshacer, importar CSV sin duplicados y exportar.
- Análisis de gastos: gastos hormiga, aumentos por categoría, fin de semana, comercios y retiros del ahorro.
- Presupuestos por categoría con ritmo de gasto, ahorro mensual y gastos/ingresos fijos.
- Inversiones: capital original, aportaciones, rendimientos realizados y no realizados, lo que puedes retirar, Cajitas (rendimiento diario y real), portafolio, exposición real vía ETFs y FuelNow.
- Plan: "¿Me lo puedo comprar?", metas, patrimonio neto y proyección a los 25, 30, 35 y 40 años.
- Asistente sin IA: responde con tus números y registra movimientos.
- Modo privacidad, respaldo y restauración.
- Sincronización cifrada entre iPhone y computadora: junta los cambios de ambos sin perder movimientos.
- Registro rápido desde Atajos (widget, Siri o botón de acción) sin abrir la app. Lo que no se entiende con seguridad queda en Inicio → Por revisar. Instrucciones en Plan → Tus datos.

## Siguientes etapas
- **Etapa 2:** ahorro sugerido según tus hábitos, cierre mensual y resumen semanal guardados, simulador de decisiones, calendario a 90 días, salud financiera, alertas configurables y reportes en PDF.
- **Etapa 3:** IA (asistente, análisis de empresas, noticias), precios automáticos y comparador de tarjetas.

### Costos de la etapa 3 (nada se activa sin tu autorización)
| Servicio | Para qué | Costo |
|---|---|---|
| Precios de acciones (p. ej. Finnhub, Alpha Vantage) | Precios automáticos | Plan gratuito con límites; requiere una clave gratuita |
| Banxico SIE | Tipo de cambio y tasas oficiales | Gratis, requiere token |
| API de Claude | Asistente con IA y análisis | Pago por uso, sin suscripción. Se puede fijar un tope mensual |
| Conexión bancaria (agregadores) | Movimientos automáticos | De pago y con riesgos de privacidad; no se recomienda por ahora |

## Pruebas
```bash
node tests/ledger.test.mjs
node tests/sync.test.mjs
node tests/inbox.test.mjs
```
Cubren los escenarios contables del documento: tarjeta sin doble conteo, meses con 5 depósitos, Cajita, rendimientos, compra y venta de acciones, FuelNow, duplicados, deshacer y respaldo.
