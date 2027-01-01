# Resumen, avisos y recordatorios

Rama `avisos-al-abrir`, desde `registro-rapido`. **Sin publicar.** No usa servidor ni claves y no toca saldos.

## Qué hay
| Pieza | Dónde | Reutiliza |
|---|---|---|
| Avisos en Inicio (hasta 3) y **Resumen de hoy** | `avisos.js`, `avisos-ui.js` | `paso.js`, `recommendations()`, la bandeja, choques de sincronización y cierre de la semana |
| Próximos siete días | `pagos()` | `pagosPorVenir()` de `distribucion.js` |
| Dejar para después | `pospon()` | Lo del paso usa `paso.pospon`; lo demás, `aviso:<id>` en la configuración |
| Menos avisos | `avisos()` | La preferencia "Frecuencia de avisos" que ya existía |
| Calendario | `calendario()` | `pagos()` a 180 días |
| Traer gastos con un toque | `registro-ui.js` (`directo`) | `captura-entrega.js` |

No hay motor nuevo: `avisos.js` junta, quita repetidos y recuerda lo pospuesto. `recommendations()` ahora trae `id` y acepta un máximo.

## Reglas
- Lo que dice "Tu próximo mejor paso" no se repite como otro aviso.
- Pagos y deudas caras no se pueden posponer. Lo demás vuelve en su fecha. Presupuestos y avisos del mes vuelven antes si empeoran más de 1.5 veces; lo de "Tu próximo mejor paso" respeta la fecha.
- Mejoras y datos menores no entran: ya tienen su pantalla.
- Con "Solo lo importante", se dice cuántos no se muestran.
- Un aviso desaparece solo cuando se resuelve su causa.

- Una tarjeta sin fecha de corte solo muestra su siguiente pago, y el resumen lo dice.

## Calendario (opcional)
Un evento por día de pago, con aviso un día antes y el mismo día. Nunca lleva montos; los nombres, solo si se piden. Los eventos no se actualizan solos: por eso van en un calendario aparte, y Norte avisa si aparece una fecha nueva o faltan 14 días para que se acaben. Una fecha ya pagada queda como recordatorio de más.

**Falta probar en un iPhone** que el archivo se abra desde la app instalada y deje elegir el calendario.

## Avisos con Norte cerrada
Solo los da el Calendario, o un atajo a una hora fija que muestre "Abre Norte". Una app web no puede programar avisos por sí misma; hacerlo desde un servidor espera a N2.

## Pruebas
`tests/avisos.test.mjs` (16 grupos, uno con 150 situaciones al azar) y `tests/avisos-navegador.mjs` (Chromium).
