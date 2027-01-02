# Integración para iPhone (provisional, sin publicar)

Parte de lo verificado en `adf4aa9` y le une «Ocultar cantidades». Vive en `tests/pantallas/norte/`, con datos ficticios y su propio almacenamiento. No es la app publicada ni la toca.

## Qué se recorre
Configuración inicial, contraseña, gastos, ingresos, transferencias y pagos de tarjeta, conciliación y corrección, presupuestos, compromisos, negocio aparte, respaldo con vuelta atrás, dos dispositivos y uso sin internet.
Prueba: `node tests/norte-integracion-navegador.mjs`. Lleva los saldos a mano y los compara en cada paso.

## Piezas
- `js/norte/sesion.js`: abrir, cifrar, guardar, juntar pestañas, sincronizar y respaldar. Usa `vault.js`, `sync.js` y `panel/modo.js`. No calcula dinero.
- `js/norte/plan.js`: presupuestos, compromisos, tarjetas, apartado y negocio. Lee `core.js`, `insights.js`, `fijos.js` y `capas.js`.
- `tests/apoyo/nube-prueba.js`: una nube ficticia que responde como la API de GitHub. Nada sale a internet. El ciclo, el cifrado y la unión son los de siempre.

## Funciona y es preparatorio
Funciona: todo lo de arriba, en Chromium a tamaño iPhone.
Preparatorio: la nube es ficticia; la contraseña es opcional en esta prueba y **debe ser obligatoria** en la versión definitiva, porque sin ella lo guardado queda legible en el dispositivo.
Falta comprobar en un iPhone real: instalarla, abrirla sin internet, guardar y elegir archivos, el teclado numérico y cuánto conserva Safari los datos si no la abres en semanas.

## Reglas
- Una acción termina cuando lo guardado quedó guardado. Si falla, todo vuelve a lo anterior y se dice.
- Deshacer algo anterior a un saldo confirmado muestra la diferencia; no la esconde.
- Pagar un compromiso es registrar un movimiento por la puerta de siempre; solo se liga con su fecha.
