# Mantener Norte al día con poco esfuerzo: prototipos

Sin red, sin IA, sin dependencias y con datos inventados. La app no carga nada de esta carpeta y ninguna función guarda movimientos.

| Archivo | Qué hace |
|---|---|
| `registra.js` | `propone(frase, { cuentas, hoy })` → borradores, preguntas y «Entendí: …». `responde(propuesta, texto, …)` contesta, corrige, borra o confirma |
| `comprobante.js` | `leeComprobante(texto, …)`: texto que ya sacó el iPhone o la Mac → borrador, con clave para reconocer repetidos |
| `rutina.mjs` | Tiempo y olvidos según la rutina. Los supuestos están en `SUP` |
| `mide-frases.mjs`, `azar-frases.mjs`, `mide-comprobantes.mjs` | Mediciones |
| `frases.txt`, `frases-gastadas.txt` | Casos de desarrollo y exámenes ya usados. `~` marca los que solo deben preguntar |

Regla: lo que falta se pregunta. Solo se suponen la fecha de hoy y la única casa de bolsa, y salen en `supuse`. Una palabra desconocida cerca de un monto, fecha o cuenta también se pregunta.

Los casos de conciliación son reservados y no están aquí hasta después del examen. Huellas SHA-256:
`casos.mjs` 94708991691303f894f9834c8ef66f3060f5bb9dcf834559b5cc1952cef20982 · `referencia.mjs` 553c96c79ec6b043c297172667fbbbbcc7c57b9d9fec0f6dbfcca8bd529f8bf3

Pruebas: `node --test mantenimiento/*.test.mjs`
