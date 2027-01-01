# Evaluación de IA (solo modelos simulados)

Prepara la primera prueba real sin hacerla. `evaluador.js` rechaza cualquier modelo que no sea simulado. **Los números de un modelo simulado no dicen nada de la precisión de uno real.**

- `lector.js`, `lexico.js`, `clasifica.js`: lectura independiente de una frase, sin IA.
- `divide.js`: divide una frase larga en partes literales y comprueba la división, la proponga quien la proponga. Si queda fuera una palabra o hay una condición, negación o salvedad sin entender, retiene toda la frase.
- `evaluador.js`: pide, guarda, retoma, se detiene por cuota o si piden tarjeta, y califica tres formas: modelo solo, modelo con código y código solo.
- `simulados.js`: modelos de mentira con fallas conocidas.
- `casos/largas-gastadas.txt`: 50 frases reservadas que ya se usaron una vez. Desde ahora son de desarrollo.

Las reservas nuevas no van en este repositorio, que es público: se sellan con su huella y se abren una vez por código congelado.

`node --test evaluacion-ia/evaluador.test.mjs`
