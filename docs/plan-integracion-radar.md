# Plan para integrar la rama antigua (Radar, conectores y avisos)

Rama `integracion-crecimiento`, commit `219842a`. Sale de la 2.2.1: no tiene 95 commits de la base publicada y agrega 57 propios (36 sin contar uniones). Este documento es un plan; no se integró nada.

## Conclusión

No unir la rama. Traer carpetas completas, en bloques pequeños, sobre la base actual. Casi todo lo valioso vive en carpetas nuevas (`js/mercado`, `js/lab`, `js/norte`, `servicio`) que no chocan con nada. Los choques están en los archivos viejos, y ahí la versión actual es la buena.

## Evidencia

Unirla produce conflictos en `app.js`, `compacto.js`, `core.js`, `crecimiento-ui.js`, `sync.js`, `vault.js`, `sw.js` y dos pruebas.

Se copiaron solo las carpetas nuevas sobre la base actual, en una copia temporal, y se corrieron sus pruebas:

| Pruebas | Resultado | Motivo |
|---|---|---|
| `mercado`, `mercado-fallas` | Pasan | |
| `lab`, `lab-avanzado`, `lab-cartera`, `lab-clases`, `lab-ia`, `lab-vigilancia` | Pasan | |
| Servicio: `servicio`, `agenda`, `dispositivo`, `push`, `integridad`, `revision` | Pasan | |
| `lab-evaluacion` | Falla una | Busca `laboratorio.html`, que no se copió |
| `radar-archivo` | No carga | Usa `sellaBytes` de `vault.js`; hoy existe `cifraBytes` |
| `inversiones-mercado` | Fallan dos | Divisiones de títulos: necesita el cambio de `core.js` |
| Servicio: `integrado` | Fallan varias | `sync.js` actual no une los avisos (`fundeNorte`) |

## Qué hacer con cada parte

### Reutilizar casi igual

| Parte | Para qué |
|---|---|
| `js/mercado/instrumentos.js`, `proveedores.js`, `simulado.js` | Emisora, mercado y moneda; lectura de cada proveedor. Ya se conecta con `deProveedor` |
| `js/mercado/rendimiento.js` | Rendimientos por instrumento, CETES, inflación |
| `js/lab/` ficha, clases, exposición, reglas, crítica, cartera, negocios, seguimiento, impacto | Cálculo puro sobre datos ya publicados |
| `js/lab/mundo.js`, `ejemplos.js`, `evaluacion.js` | Simulaciones y control contra el azar |
| `servicio/src/` salud, turnos, consumo, preferencias, alertas, informes, push, sello, repo, buzón | Límites, horarios, avisos cifrados y depósito |
| `servicio/dispositivo/` | Centro de avisos, recordatorios y sobres |

### Adaptar

| Parte | Cambio |
|---|---|
| `servicio/src/servicio.js` | Ya no recolecta: la tabla `dias` no guarda cuándo llegó cada precio, una corrección del proveedor nunca entra y se borra lo viejo. Queda solo para avisos y reportes, leyendo los lotes del recolector nuevo. Sus defensas suponen todo el mercado (mínimo de 8,000 emisoras, más de 50 coincidencias, amplitud de mercado): hay que rehacerlas para un catálogo de 50 a 500 |
| `js/diario.js` | La rama solo exporta `append`; la base ya lo tiene |
| `js/mercado/consultas.js` | Su almacén reemplaza precios y no guarda la recepción. Queda para decidir qué pedir; lo recibido va al archivo |
| `js/lab/datos.js` (la vista a una fecha) | Leer de `laboratorio()` en `historiales.js`, nunca del archivo oficial |
| `js/lab/registro.js` | Su fecha de registro la pone un reloj que se puede cambiar. Para ideas reales, usar el diario y `motores/norte.js` |
| `js/lab/virtual.js` | Queda como simulador. El resultado oficial es el de `motores/norte.js` |
| `js/lab/ia.js` | Su presupuesto y sus reglas de privacidad se sustituyen por los de `js/base` |
| `js/lab/archivo.js` | Usar `cifraBytes` |
| `js/norte/inversiones.js` | Escribe el precio del proveedor en `S.prices`. El registro lo tomaría como escrito por ti. Los precios automáticos deben leerse del archivo, sin pasar por `S.prices` |
| Divisiones de títulos | La rama ajusta títulos en `assets[].splits`; los motores usan `norte_evento` en el diario. Debe quedar una sola: el diario confirma y `core.js` ajusta a partir de él |
| `js/norte/estado.js` en `sync.js` | Agregar la unión de avisos a la versión actual, a mano |
| `js/norte/almacen.js` | Precios a `precios-local.js`; conservar solo lo de avisos |

### Descartar

| Parte | Motivo |
|---|---|
| Sus versiones de `app.js`, `core.js`, `sync.js`, `vault.js`, `compacto.js`, `crecimiento-ui.js`, `sw.js` | Anteriores a las correcciones de 2.3, 2.4 y 2.5. Traerlas devolvería fallas ya resueltas |
| `conciliacion`, `confianza`, `detector`, `estado-cuenta`, `impacto`, `lector-pdf`, `preferencias` de `js/` | Ya están en la base, iguales o más nuevos |
| `inversiones-ui.js`, `norte-ui.js`, `centro-ui.js`, `lab/pantalla.js`, `avanzado-ui.js`, `laboratorio.html` | La interfaz se está rediseñando aparte. Sirven como referencia de contenido |
| `css/lab.css` | Estilos de las pantallas que se descartan |
| `tools/lab-calibracion.mjs`, `lab-orden.mjs` | Herramientas de calibración. Traerlas con el paso 5 solo si se vuelve a calibrar |
| `prueba-iphone/` | Herramienta temporal. Solo si se retoma la prueba de avisos |

## Orden

Cada paso es una rama corta, con sus pruebas, y se puede detener sin dejar nada a medias. Del 1 al 6 todo sigue apagado y con datos ficticios.

1. **Registro de precios en la app.** Aplicar el enganche de `docs/historial-precios.md`. No depende de la rama y es lo único urgente: cada semana sin registro es historia que no vuelve.
2. **Mercado.** Traer `js/mercado` y sus pruebas. Adaptar `consultas.js`.
3. **Recolector.** El nuevo de Infraestructura (`recolector/`, hoy simulado), que ya produce lotes con `js/base/lote.js`. No se adapta el servicio antiguo: habría dos recolectores.
4. **Divisiones de títulos.** Una sola fuente, el diario. Toca saldos de títulos: necesita su propia revisión y comparación contra la 2.5.
5. **Laboratorio y Radar.** Traer `js/lab` sin pantallas, leyendo del archivo histórico. Sigue experimental.
6. **Avisos.** Servicio antiguo sin recolección, estado, unión en `sync.js`, centro y servicio de avisos.
7. **Pantallas.** Cuando termine el rediseño.
8. **Proveedores reales.** Con autorización aparte, condiciones leídas y costo comprobado.

Estado en la rama `mercado-norte`: 1 hecho en la candidata 2.6; 2 hecho; 4 hecho como cálculo de los motores, sin tocar `core.js` ni las pantallas (ver `mercado-norte.md`). Lo demás no ha empezado aquí.

Los pasos 2 y 4 no dependen entre sí. El 5 necesita el 2. El 6 necesita el 3.

## Riesgos

- **Dos verdades.** Hay dos portafolios simulados, dos registros, dos presupuestos de IA y dos formas de anotar divisiones. Cada paso debe retirar la que sobra, no dejar ambas.
- **Divisiones.** Es el único cambio que altera cantidades. No mezclarlo con otro paso.
- **Tamaño.** El servicio antiguo guarda todo el mercado. El contrato nuevo usa un catálogo público fijo de 50 a 500 instrumentos; no se deduce de lo que tienes.
- **Condiciones de proveedores.** Las que documenta la rama son de diciembre de 2026 y hay que volver a leerlas.

Cuando los pasos 2 a 6 estén hechos, la rama antigua queda solo como archivo. No se borra.
