# Situación inicial, conciliación, estado de los datos y registro unificado

Rama `situacion-inicial`, sobre `mercado-norte` 588a17e. Solo datos ficticios. **Nada de esto está conectado a las pantallas**: son motores probados, listos para integrarse cuando se autorice.

## Qué hay

| Archivo | Qué hace |
|---|---|
| `js/situacion/cortes.js` | Cada cuenta tiene su propio corte (fecha, hora, saldo). Recalcula el saldo inicial y los ajustes provisionales (`alinea`) |
| `js/situacion/cambios.js` | Cada cambio es todo o nada, queda explicado en el diario y se puede deshacer |
| `js/situacion/inicio.js` | Configuración inicial, para quien empieza y para quien ya usa la app. Fotografía inicial |
| `js/situacion/conciliar.js` | Compara lo esperado con lo que confirmas; posibles causas; ajustes provisionales; correcciones |
| `js/situacion/estado.js` | Estado de cada cuenta, inversión y fuente; si alcanza para concluir; cinco cifras de dinero |
| `js/situacion/entrada.js` | Una sola puerta para registrar: formulario, frase, captura, comprobante y estado de cuenta |

Se apoya en lo que ya existía: `core.js` (movimientos y saldos), `diario.js`, `cierre-datos.js` (explicaciones de una diferencia), `conciliacion.js` (estados de cuenta), `confianza.js`, `capas.js`, `liquidez.js`, `parser.js`, `registro.js` y `parecidos.js`. No hay otra contabilidad.

Cambios fuera de `js/situacion/`, compatibles con los datos actuales: un pago fijo puede tener fecha de fin (`core.js`), `parser.js` exporta `findAccount` y `confianza.js` no toma como nuevo el movimiento que explica un ajuste.

## Funciones públicas

Las que escriben reciben `(s, dev, …)`, piden `{ confirmado: true }` y devuelven `{ errs, id, … }`. Si `errs` trae algo, no cambió nada.

```
inicio.js     prepara(s, plan)  aplica(s, dev, plan, { confirmado, respuestas })  revisa(s)
              corrigeCorte(s, dev, cuenta, { fecha, hora, base, cap, fuente }, motivo)
              fotografia(s)  congela(s, dev)  inicial(s)
conciliar.js  compara(s, { acc, saldo, fecha, hora, dolares, titulos, completo, fuente })
              registra(s, dev, x, { confirmado })            provisional(s, dev, x, { confirmado, nota })
              sustituye(s, dev, ajuste, movimientos, { confirmado, otro, deMas })
              vincula(s, dev, ajuste, movimiento, { confirmado, deMas })
              corrige(s, dev, movimiento, cambio, { confirmado, motivo, ajuste })
              quita(s, dev, movimiento, { confirmado, motivo, ajuste })
              ajustes(s)  abiertas(s)  sugiere(s)  deCuenta(s, cuenta)
              porAclarar(s)  aclara(s, dev, { acc, tx }, 'incluido' | 'despues' | { hora }, { confirmado })
              noEra(s, dev, ajuste, movimiento, { confirmado })   «es aparte»: no se vuelve a preguntar
repetidos.js  repetidos(s)  esElMismo(s, dev, pregunta, { confirmado })  sonDos(s, dev, pregunta, { confirmado })
estado.js     estados(s)  puede(s, 'gastar' | 'invertir' | 'patrimonio' | 'rendimiento')  dinero(s)  ponerseAlDia(s)
entrada.js    normaliza(s, e, respuestas)  confirma(s, dev, e, { confirmado, respuestas })
              guarda(s, dev, e)  enEspera(s)  deTexto(s, frase, { ref, base })
cambios.js    historial(s)  explica(s, id)  deshace(s, dev, id)
```

En una tarjeta, `saldo` es lo que debes hoy, en positivo y sin las mensualidades que todavía no se facturan.

## La propuesta que acepta el registro unificado

```
{ origen: 'formulario' | 'texto' | 'captura' | 'comprobante' | 'estado_cuenta',
  ref:      texto que identifica ESTA entrada; la misma ref nunca se registra dos veces,
  campos:   { tipo, monto, moneda, tc, fecha, hora, cuenta, destino, categoria, desc, comercio, msi,
              ticker, titulos, precio, comision, dolares, direccion,
              pago: 'saldo' | 'pesos' | 'cuenta', desde, enviado, llegaron, fechaPago },
  dudosos:  campos que no se leyeron con claridad: se preguntan antes de usarse,
  supuestos: frases que se muestran antes de confirmar,
  texto:    lo que se leyó; se guarda sin números de tarjeta, CLABE ni correos }
```

`tipo`: gasto, ingreso, reembolso, rendimiento, transferencia, compra, venta, dividendo, cambio, comision. `cuenta`, `destino` y `desde` son identificadores de cuenta, no nombres. `monto` de una compra o venta va **sin** comisión. Un campo desconocido se rechaza.

`normaliza` responde `estado`: `listo`, `faltan`, `preguntas`, `ya` (registrada), `quitada` (la borraste: no revive sola) o `error`; y `efecto`, cómo cambiaría cada cuenta.

### Compras sin descontar dos veces

- **Con dólares que ya están en la casa de bolsa:** un solo movimiento, la compra. Bajan esos dólares; el banco no se toca.
- **Pagada desde otra cuenta:** una transferencia y una compra ligadas. Si la transferencia ya está registrada, se pregunta y se usa esa. Si estaba como gasto, se pregunta y se convierte.
- Si no alcanza y no se dijo de dónde salió, se pregunta. Los pesos enviados no se calculan solos: se piden, o se da el tipo de cambio.
- Lo anterior al corte de la casa de bolsa se rechaza: ya estaba contado.

## Ajuste provisional

Es un movimiento `ajuste` / `conciliacion` con `prov` (lo que faltaba). No es ingreso ni gasto, y la cuenta queda como pendiente. Su monto siempre es lo que faltaba menos lo ya explicado. Cuando llega el movimiento real (con `sust:<cuenta>` = id del ajuste; una transferencia puede explicar uno en cada lado), el ajuste baja en lo mismo y el saldo no se mueve. Si borras ese movimiento, el ajuste regresa. Si se explicó de más, por ejemplo desde dos dispositivos, se marca `excedido` en vez de esconderse. Solo existe para pesos: una diferencia de títulos o dólares queda visible hasta registrar la operación.

Al registrar algo de antes de un ajuste, se pregunta si era parte de él, aunque sea mayor o de signo contrario: un ajuste de +300 puede esconder un ingreso de 700 y un gasto de 400. El ajuste recuerda qué movimientos conocía (`conoce`), así que también pregunta por lo que estaba en otro dispositivo.

Si dos dispositivos ajustan la misma cuenta sin verse, el ajuste posterior solo conserva lo que el anterior no tapó: la cuenta queda en el último saldo que confirmaste. Un ajuste que llegó a cero sigue preguntando por lo que aparezca de antes.

Norte nunca elige una causa: cuando varias explican lo mismo, las muestra todas.

## Mismo día que una confirmación y sin hora

Si confirmaste un saldo y un movimiento es de ese mismo día, hacen falta las dos horas para saber cuál fue primero. Cuándo lo registraste no lo dice. Sin esas horas:

- Al registrarlo se pregunta si el saldo ya lo incluía. Sin respuesta no se registra; puede quedar por revisar, sin tocar el saldo.
- Si entró por otro camino (otro dispositivo, una importación, la app de siempre), `porAclarar` lo enumera, la cuenta queda **pendiente** y su monto se descuenta de lo que puedes usar con seguridad. El saldo no se corrige solo.
- «Ya estaba incluido» deja ver la diferencia que haya; «pasó después» la resuelve. Las dos respuestas se pueden deshacer. Una confirmación más nueva que cuadre también lo resuelve.

Un movimiento que ya conocías al confirmar (registrado antes) sigue contando como incluido, igual que en la versión publicada.

## Lo mismo registrado en dos dispositivos

Cada movimiento anota qué parecidos ya conocía al registrarse (`sab`). Si al sincronizar aparece otro que no conocía, `repetidos` lo pregunta una vez y el estado de la cuenta queda pendiente. Cubre gastos, ingresos, transferencias (también su otro lado, visto como ingreso o gasto) y compras; una compra financiada es una sola pregunta. `dobles.js` sigue a cargo de gastos y pagos de tarjeta importados. Nada se quita solo, y todo se puede deshacer.

## Para integrarlo

1. Llamar `alinea(s)` después de sincronizar, restaurar o importar, y después de borrar o editar con las pantallas actuales. Repetirlo no cambia nada.
2. Crear la `ref` de un formulario al abrirlo, no al guardar.
3. Los formularios y Por revisar deben registrar por `entrada.js`: lo que se guarda con `addTx` no lleva `sab`, así que entre dos de esos solo se reconocen las transferencias importadas de sus dos bancos.
4. Mostrar las preguntas de `repetidos` junto a las de `dobles`.
5. Las pantallas actuales de Ajustes y de Por revisar siguen funcionando igual.
6. Añadir los archivos nuevos a la lista sin conexión de `sw.js`.

## Preparatorio y límites

- **Funcional y probado:** todo lo de la tabla, como motor.
- **Solo preparado:** capturas y comprobantes tienen formato y validación, pero no hay OCR ni IA. Alguien tiene que entregar los campos.
- Las frases se leen con reglas; entienden las formas comunes, no cualquier redacción.
- La fecha de un corte con títulos no se puede mover sin corregir antes esas posiciones.
- Los márgenes para sugerir (3 días, 15 % en tipo de cambio o dividendos) solo sirven para preguntar; nunca deciden.
- La capacidad de inversión es una cuenta de liquidez, no una recomendación.
- No se midió el tiempo de registro: depende de pantallas que todavía no existen.

## Pruebas

`tests/situacion-*.test.mjs`. Incluyen una semana y un mes sin registrar, dos dispositivos sin conexión, restauraciones, importaciones repetidas y cientos de operaciones al azar contra una contabilidad aparte.

## Registro rápido: un contrato para todo lo que entra

```
bandeja.js       recibe(s, texto)  pendientes(s)  corrige(s, dev, id, campos)
                 confirma(s, dev, id, { confirmado, respuestas })  cancela(s, dev, id)  deCaptura(s, renglón)
recordatorio.js  toca(s, { ahora, avisado, pref })  sinMovimientos(s, dev, { desde, hasta }, { confirmado })
```

Apple Pay, el atajo (también como widget), el dictado, los avisos del banco, una captura de pantalla, un comprobante, una frase y el formulario preparan la misma entrada y pasan por `entrada.js`: mismas preguntas, mismos duplicados, mismo deshacer. `captura.js` sigue siendo el transporte y conserva su formato; su `confirma` propio queda para la app publicada. Al integrar, la bandeja debe confirmar con `bandeja.confirma`.

- `ref` es el id de la captura: entregarla dos veces o confirmarla en dos equipos deja un movimiento.
- `estadoPago` (opcional): `autorizada`, `rechazada`, `cancelada`, `devuelta`, `desconocido`. Con Apple Pay siempre es `desconocido`: confirmas tú que se cobró. Una rechazada pregunta antes de descartarse.
- `horaDe` (opcional): `compra` o `registro`. La hora en que anotaste algo no sirve para decidir si un saldo del mismo día ya lo incluía.
- Si el monto no trae moneda, se dice que se tomó como pesos. En otra moneda se pide el tipo de cambio o los pesos cobrados.

El recordatorio es solo la regla: 2, 4 y 7 días completos sin registrar, confirmar ni decir «no hubo movimientos», y después cada 7, a las 18:00 de Monterrey (ver `registro-cotidiano.md`). «No hubo movimientos» no confirma saldos. **No hay nada activado:** ni atajos, ni Apple Pay, ni avisos del teléfono. Una página instalada en iPhone no puede avisar por sí sola estando cerrada.
