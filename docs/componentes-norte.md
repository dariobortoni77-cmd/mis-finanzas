# Separación entre dibujo y finanzas (provisional, sin publicar)

Para poner el diseño definitivo de iPhone se cambian las pantallas, no los cálculos.

## Capas
1. **Motores** (`js/core.js`, `js/situacion/`, `js/panel/`…): cuentas, reglas y diario. Son los de siempre.
2. **Modelos** (`js/norte/`): entregan datos simples y acciones. Sin página, sin marcado y sin contabilidad propia.
3. **Pantallas** (hoy `tests/pantallas/norte/`): solo pintan y avisan qué se tocó.

| Modelo | Para |
|---|---|
| `sesion.js` | abrir, contraseña, guardar, sincronizar, respaldar, modos |
| `inicio.js` | prioridades del día y datos de cada tarjeta |
| `registrar.js`, `entradas.js` | formulario, frase, atajo, fotos, importación, revisar, confirmar, bandeja |
| `actualizar.js` | lo esperado, lo confirmado, diferencias, preguntas y ajustes |
| `plan.js` | presupuestos, compromisos, tarjetas, apartado, negocio |
| `configurar.js` | pasos, borrador, revisión y confirmación |
| `historial.js`, `ajustes.js` | movimientos, deshacer, situación, recordatorio, distribución |
| `formato.js`, `catalogo.js` | pesos, fechas, lo escrito; cuentas y categorías |

## Reglas para el diseño definitivo
- Una pantalla importa solo `js/norte/*` y `js/panel/vista.js`, que es lo que oculta cantidades. Insertar datos sin `vista.js` rompe la privacidad.
- Leer un modelo nunca cambia el estado. Devuelve datos simples, nunca HTML.
- Una acción que cambia dinero exige `{ confirmado: true }`, que solo debe salir de un toque de la persona. Devuelve `errs`; si está vacío, falta `sesion.guarda()`.
- Lo escrito se entrega tal cual: el modelo lo interpreta. Vacío significa «no lo dije», no cero.
- Si `compara` es `sin`, la cuenta no se ha comprobado: no se dibuja como correcta.
- Colores, tipografía, orden y navegación no están decididos aquí.

## Qué es funcional y qué es preparatorio
Funcional: las pantallas provisionales ya usan estos modelos; los recorridos de navegador son los mismos de antes.
Preparatorio: la versión definitiva todavía no existe. `ejemplo.js`, `nube.js` y `simula.js` son ficticios y no pasan a ella.
Cuatro módulos hablan con el navegador a propósito: portapapeles (`entradas.js`, `captura-entrega.js`), fotos (`comprobantes.js`) y red (`net.js`).

Prueba: `node tests/componentes.test.mjs`. Revisa los límites y recorre Norte entero sin pantalla, con saldos llevados a mano.
