# Automatización futura

28 de diciembre de 2026. Rama `automatizacion-norte`, desde `n3-inversiones`. **Todo apagado: no hay tareas nuevas, proveedores conectados ni gasto.** Probado solo con proveedores simulados.

Completa lo que ya existía (`norte-infraestructura.md`, `norte-mejoras.md`, `ia-investigacion.md`). Los precios, reportes diarios, avisos y límites de consumo no se rehicieron.

## Piezas nuevas

| Archivo | Qué hace |
|---|---|
| `servicio/src/agenda.js` | Decide qué trabajo toca y por qué. No consulta ni envía |
| `servicio/src/documentos.js` | Detecta cambios en páginas oficiales y muestra antes y ahora |

## Ritmo propuesto (hora de Ciudad de México)

| Trabajo | Cuándo | ¿Usa Claude? |
|---|---|---|
| Vigilancia del mercado | Lunes a viernes, 18:00 | No |
| Reportes matutino y nocturno | Lunes a viernes, 7:00 y 20:30 | No |
| Documentos oficiales de bancos | Lunes, 10:00 | No |
| Revisión de oportunidades | Sábado, 8:00 | No |
| Reporte semanal | Sábado, 9:00, después de la revisión | No |
| Negocios e ingresos adicionales | Día 3 del mes | Sí |
| Reporte mensual | Día 5 del mes, 9:00 | No |
| Investigación profunda | Solo con un motivo concreto | Sí |

- Lo que usa Claude pide un permiso aparte: máximo una investigación al día y diez al mes. Si se interrumpe, cuenta como usada.
- El mismo documento no se investiga dos veces.
- Después de un apagón hace solo lo más reciente y cuenta lo que se saltó.
- Si el reloj regresa, no repite.
- Una falla espera 15 minutos, 1 hora y 4 horas. Tras cuatro intentos queda para el siguiente periodo y el reporte sale marcado como incompleto.

## Documentos oficiales

Un cambio se cree cuando se lee igual dos veces, con al menos 12 horas de diferencia. **Con una revisión semanal, eso toma dos semanas**; al conectarlo conviene repetir al día siguiente solo cuando hay un cambio por confirmar.

Nunca cambia una tasa: avisa y tú confirmas. Una página incompleta, rediseñada o caída conserva lo anterior. Solo lee texto y HTML; no lee PDF ni páginas que se arman con programas.

**Ninguna fuente se puede consultar todavía:** todas están marcadas "por revisar" hasta leer sus condiciones.

## Resultados medidos en simulación

| Prueba | Resultado |
|---|---|
| Un año | Cada trabajo una vez por periodo, 12 mensuales, ninguna investigación sin motivo |
| Apagón de 40 días y reloj que salta | Nada repetido |
| Fuente caída 60 días | 19 consultas, un aviso, se recupera sola |
| 90 días con muchos cambios a la vez | 70 avisos, máximo 3 en un día |
| 3,000 páginas dañadas al azar | Ningún cambio inventado |

70 avisos en 90 días es el tope con una carga exagerada. Con los límites actuales sigue siendo mucho; en uso normal habrá que medirlo.

## Condiciones de las fuentes

Leído en resultados de búsqueda. **Las páginas completas no se abrieron.**

| Fuente | Encontrado | Falta |
|---|---|---|
| [Banxico SIE](https://www.banxico.org.mx/SieAPIRest/service/v1/doc/consultaDatosSerieOp) | Token gratuito; 80 consultas por minuto y 40,000 al día. Norte usa 200 cada 5 minutos y 10,000 al día; conviene agregar el tope por minuto. No urge: hace una al día | Condiciones de uso |
| [Massive](https://massive.com/legal/market-data-terms-of-service) | Solo uso personal no profesional. Usarlo para un negocio no está permitido. Redistribuir pide otro plan | Límite gratuito vigente y si se pueden guardar los datos en un repositorio privado |
| [EODHD](https://eodhd.com/financial-apis/api-limits) | 20 consultas al día gratis | Guardar y redistribuir: [condiciones](https://eodhd.com/financial-apis/terms-conditions) |
| CNBV y CONDUSEF | Nada concluyente | Licencia de cada página |
| Bancos | Nada concluyente | Si permiten consulta automática |

Los datos de mercado no deben publicarse en el repositorio público.

## Costo

| | Al mes |
|---|---|
| Todo lo que no usa Claude | $0 estimado: Workers Free y fuentes gratuitas |
| Investigación con tareas de Claude | $0 adicional si tu plan las incluye; usa de tu límite |
| Investigación con API, 10 al mes | De 67 a 93 pesos estimados, con dólar a $18 (`ia-investigacion.md`) |

## Antes de conectarla

1. Resultado de N2 y de la prueba de avisos.
2. Leer las condiciones de cada fuente y marcarla como permitida.
3. Unir los reportes de `agenda.js` con `turnos.js`, que hoy ya programa el matutino, nocturno y semanal. **No deben correr los dos.**
4. Encender un trabajo a la vez, empezando por la vigilancia del mercado, sin avisos.

Prueba: `node servicio/pruebas/agenda.test.mjs`.
