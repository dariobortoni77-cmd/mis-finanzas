# Cierre semanal: confianza y medición

## `js/cierre-datos.js`
- `datos(s, { asOf, desde })`: cuentas, preguntas, segundos, qué tanto está confirmado e impacto. Solo lee.
- `confirmaSaldo(s, acc, amt, { asOf })`: guarda lo que dice tu banco. **Nunca crea un ajuste.** Devuelve la diferencia, pistas y cómo deshacerlo. En tarjetas se escribe lo que debes, sin mensualidades futuras.
- `explica(s, acc, dif)`: pistas. `exacto` quiere decir que el monto coincide, no que sea la causa.
- `ajustes(s, acc)` y `ajusteVisto(s, tx)`: ajustes que cuadraron la cifra sin explicar qué faltaba.
- `impacto(s)`: qué contestar, qué aplicaste, qué vuelve y qué ya se puede medir. El valor sale de `impacto.js`; las inversiones del diario no se suman.

Una cuenta pide revisión solo si: hay diferencia, quedó en negativo, un ajuste tapa algo, hay algo por revisar, falta un cobro de cada mes, lleva un silencio raro, nunca se comparó (desde $200) o se comparó hace más de 35 días y la usaste.

Al confirmar se guarda la hora. Lo que registras después ese mismo día no crea una diferencia falsa; algo atrasado sí se nota.

## `js/uso.js`
Medición de 30 días, apagada hasta encenderla. Tiempos y avisos quedan **solo en el dispositivo**, sin montos ni nombres. No sale nada a internet ni se sincroniza.
- `const u = medidor()`; `u.enciende()`, `u.inicio('registro')`, `u.fin('registro', { n })`, `u.oculta(document.hidden)`, `u.aviso(id, 'visto' | 'hecho' | 'cerrado')`, `u.borra()`.
- `resumen(s, u.lee(), { conservado: conservado(s) })`: las nueve medidas. Sin datos dice por qué, no cero.
- "Borrar todo" de la app debe llamar también a `u.borra()`.

## Límites
- Sin estado de cuenta, dos errores que se cancelan entre sí no se ven.
- Las pistas buscan una sola causa. Dos movimientos perdidos muestran la diferencia, pero no cuáles son.
- Un cobro mensual necesita tres meses de historia para echarse de menos.
- Si dos dispositivos confirman la misma cuenta sin conexión, queda la confirmación más reciente.
- Cada dispositivo mide sus propios tiempos: el resumen del iPhone no incluye los de la Mac.
- Un mes no alcanza para afirmar un beneficio anual.

## Coherencia con la candidata
`tests/coherencia.test.mjs` compara saldos, conciliación, confianza, recomendaciones, impacto, cierre y medición con dos dispositivos. Un ajuste que tapa algo ahora también baja la confianza del saldo: las recomendaciones que dependen de él salen con reserva.

Pruebas: `cierre-datos` (17), `uso` (8), `coherencia` (6) y `importacion` (14).
