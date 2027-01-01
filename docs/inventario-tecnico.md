# Inventario técnico de Norte

1 de enero de 2027. Hecho revisando el código y las ramas, no de memoria. Todo lo no publicado se probó solo con datos inventados.

## En resumen
- **Publicado y en uso:** la versión 2.5.
- **Programado y probado, pero la app todavía no lo usa:** los motores de precios, rendimiento, portafolio y Portafolio Norte.
- **Programado sin haber tocado un servicio real:** la base intercambiable, los conectores, el Radar y el servicio de avisos.
- **No existe todavía:** el almacén de precios con hora de llegada, el ajuste de títulos por divisiones en los motores nuevos y las pantallas de todo lo anterior.
- **El siguiente paso con más valor no necesita conexiones:** empezar a guardar los precios que ya escribes. Cada semana sin hacerlo es historial que no se recupera.

## Cómo leer los estados

| Estado | Significa |
|---|---|
| **En uso** | Código funcional, publicado, con pantalla |
| **Motor listo** | Código funcional: calcula y tiene pruebas. Falta que la app lo llame |
| **Probado en simulación** | Código funcional contra proveedores de mentira. Puede cambiar al ver una respuesta real |
| **Preparatorio** | Contrato, reglas o diseño. Por sí solo no da un resultado |
| **No existe** | No hay código |

## Dónde está cada cosa

| Rama | Commit | Contenido |
|---|---|---|
| `main` | `a44d16a` | Versión 2.5 publicada |
| `motores-norte` | `6a75bfb` | 2.5 + motores |
| `base-intercambiable` | `147ec13` | 2.5 + motores + base |
| `integracion-crecimiento` | `219842a` | Radar, laboratorio, conectores, avisos y automatización. **Le faltan 95 commits de la 2.5** |
| `fase3a1-cloudflare` | | Prueba N2. La lleva otra sesión; aquí no se tocó ni se revisó su avance |

## 1. Terminado y verificado

### En uso (2.5)
| Área | Qué hace |
|---|---|
| Registro | Movimientos, registro rápido, fijos, importación, lista "Por revisar" |
| Cuentas y tarjetas | Saldos, cortes, pagos, meses, optimizador de cuentas y tarjetas, personal y negocio aparte |
| Mi dinero | Dinero disponible, pagos por venir, capas de dinero, próximo paso |
| Inversiones | Posiciones, costo, ganancias, ventas que no cuadran. **Precios escritos a mano; se guarda solo el último** |
| Crecimiento | Metas, estrategia, simuladores, ingresos, límites de riesgo, diario de decisiones |
| Seguridad | Cifrado, sincronización dato por dato, respaldo, respaldo de fotos |
| Avisos | Al abrir la app, resumen mensual y calendario |

Comprobación al publicar: 73 archivos de pruebas, 17 de navegador y una revisión independiente. **Sin comprobar:** el tiempo real de registro (meta de menos de 5 segundos) y Safari de forma automática.

### Motor listo (sin publicar)
Son 1,019 líneas en `js/motores/`, auditadas por Infraestructura. Hoy pasan los 85 archivos de prueba y 240 historias mezcladas con cada versión: 2.3, 2.4 y 2.5. Infraestructura también revisó el último ajuste (`6a75bfb`), sin encontrar fallas.

| Motor | Qué responde |
|---|---|
| `precios.js` | Qué precio hubo, cuándo se supo, correcciones y saltos por aclarar |
| `revision.js` | Qué datos no cuadran y cuánto afectan |
| `resultado.js` | Cuánto ganaste y por qué: precio, dólar, dividendos, comisiones, impuestos |
| `portafolio.js` | Concentración, exposición dentro de ETFs, riesgo, liquidez, simular compra o caída |
| `norte.js`, `simulada.js` | Portafolio Norte: qué habría pasado siguiendo sus recomendaciones |
| `laboratorio.js` | Comparar estrategias sin ver el futuro. Vive en memoria: no se guarda |
| `consulta.js` | Una sola puerta para que la interfaz pregunte |

## 2. Parcialmente construido

| Función | Lo que funciona | Lo que falta |
|---|---|---|
| Divisiones de acciones | Detectarlas, dejarlas pendientes y confirmarlas con su fuente | Ajustar títulos en los motores. La rama `n3-inversiones` ya ajusta títulos, pero guarda la división de otra forma: **hay que dejar una sola** |
| Base intercambiable | Presupuesto, privacidad, comparación de fuentes, evidencia, hora de llegada | Un proveedor real, un almacén duradero y que las recomendaciones pasen por `sustenta` |
| Ficha de lectura con IA | Comprueba la cita y prefiere dudar | Un modelo real. Hoy cerca de dos de cada tres frases correctas quedan sin confirmar |
| Captura desde Apple Pay | Entrada por archivo o pegando, duplicados, confirmación | Prueba en un iPhone real |
| Conciliación con el banco | Está publicada como código, **sin pantalla** | Pantalla. Para leer PDF falta además una biblioteca que no se ha autorizado |
| Medición de uso | Código publicado, sin pantalla | Conectarla; sirve para medir los 5 segundos |
| Guardado compacto | Lee los formatos nuevos | Está apagado. Activarlo pide respaldo y que todos los dispositivos ya lo lean |
| Radar y laboratorio de oportunidades | Funciona en un mundo inventado | Datos reales y unos 36 meses de registro. No ha demostrado ganarle a un ETF amplio |
| Avisos y reportes con la app cerrada | Servicio completo en simulación; sus pruebas pasan hoy | Publicarlo, las claves y la prueba del iPhone |

De las pruebas de la app en esa rama, 48 de 50 pasan. Las otras dos dependen del día del mes y pasan con la fecha fijada.

## 3. Preparado para integrar en la interfaz

| Listo para llamarse | La interfaz debe | ¿Cambia cifras actuales? |
|---|---|---|
| `precios.anota` | Llamarlo al guardar un precio o el dólar | No. Permite cerrar meses que hoy quedan vacíos |
| `consulta.revision` | Mostrar la lista y el botón "son dos distintas" | Con cobros idénticos baja el dinero disponible, y lo explica |
| `consulta.rendimiento` y similares | Mostrar siempre `faltan` y `avisos` junto a la cifra | No |
| `consulta.posiciones`, `exposicion`, `riesgo`, `simula` | Igual | No |
| `norte.aclara` | Pantalla para responder "¿fue división o movimiento real?" | Solo en evaluaciones |
| `norte.recomienda`, `decide`, `actualiza` | Pantalla del Portafolio Norte | No. Escribe en el diario, no mueve saldos |

**No está listo para la interfaz:** la base intercambiable, los conectores, el Radar y la IA.

## 4. Dependencias pendientes

| Depende de | Qué bloquea |
|---|---|
| **Tu autorización** | Publicar, cambiar la interfaz, conectar proveedores, gastar |
| **Rediseño visual** | Las pantallas de los motores |
| **Resultado de N2** | El recolector diario, los avisos y los reportes |
| **Condiciones de cada proveedor** | Saber si permite guardar sus precios, por cuánto tiempo y dónde |
| **Claves** | Cualquier dato real. Nunca por el chat |
| **Unir `integracion-crecimiento` con la 2.5** | Conectores, Radar y avisos. Chocan 9 archivos, entre ellos `core.js`, `sync.js` y `vault.js` |
| **Un solo control de gasto** | La IA: `js/lab/ia.js` todavía tiene el suyo |

## 5. Qué falta para almacenar precios históricos

Son dos etapas distintas.

**Actualización:** en la rama `historial-precios` ya existen el registro permanente, el archivo del recolector y el contrato entre los dos. Ver `docs/historial-precios.md`. Faltan el enganche en `app.js` y el recolector real.

### Etapa A: los precios que tú escribes. No necesita proveedores
El código ya existe. Falta:
1. Publicar los cambios de sincronización que entienden estos registros, junto con `precios.js`.
2. Llamar `precios.anota` donde la app guarda un precio o el dólar: tres lugares en `app.js`, más la importación en `core.js`.
3. Probar en iPhone y Mac que se unen bien entre dispositivos.

Guarda el cierre de cada mes y los últimos 12 días con precio de cada inversión. El detalle diario completo solo se conserva para lo que Norte recomendó. En una simulación de un año, diez inversiones ocuparon 24 KB antes de cifrar.

**Decisión tuya:** si más adelante quieres el detalle diario de todo, ocupará más y conviene guardarlo aparte.

### Etapa B: precios automáticos
| Pieza | Estado |
|---|---|
| Rechazar precios dudosos, ajustados o contradictorios | Probado en simulación |
| Sellar la hora de llegada | Funciona en memoria; se pierde al cerrar |
| **Almacén duradero que conserve ese sello** | **No existe** |
| Respetar plazos y permisos de cada proveedor | Probado en simulación |
| Conector | Massive, Banxico y EODHD simulados |
| Recolector diario | Simulado; depende de N2 |

Si un recolector recibe el precio a tiempo y el iPhone lo lee días después, debe contar la hora del recolector. Si no, Portafolio Norte descartaría precios válidos por tardíos.

## 6. Qué podemos desarrollar sin conexiones externas

Por orden de valor:
1. **Guardar los precios que ya escribes** (etapa A).
2. **Una sola forma de registrar divisiones** y ajustar títulos sin cambiar el costo total.
3. **Almacén de precios con sello de llegada**, probado con datos inventados.
4. **Que toda recomendación pase por `sustenta`**, sin excepción.
5. **Unir con la 2.5** lo útil de `integracion-crecimiento`.
6. **Un solo control de gasto** para la IA.
7. **Comparar contra CETES, inflación e índice**, con cifras escritas a mano.
8. **Conectar la medición de uso** para comprobar los 5 segundos.

## 7. Orden recomendado de integración

| Paso | Qué entra | Por qué en ese lugar |
|---|---|---|
| 1 | Correcciones de contabilidad y `precios.anota` | Casi invisible, y el historial empieza a juntarse |
| 2 | `revision` | Antes de mostrar rendimientos hay que saber si los datos cuadran |
| 3 | `resultado` y `portafolio` | Solo leen. Empiezan con pocos meses y mejoran solos |
| 4 | Divisiones: `aclara` y ajuste de títulos | Necesario antes de evaluar recomendaciones |
| 5 | Portafolio Norte | Necesita precios guardados a tiempo; no se puede reconstruir hacia atrás |
| 6 | Base con un solo proveedor | Después de N2, sus condiciones y tu autorización. Empezar por Banxico: es fuente oficial y basta una consulta al día |
| 7 | Avisos y reportes con la app cerrada | Dependen del mismo servicio |
| 8 | Radar | Usa todo lo anterior. Sigue experimental |
| 9 | IA | Al final: lee y ordena argumentos; nunca calcula ni decide |

Cada paso se publica por separado, con respaldo y revisión de Infraestructura. Los pasos 1 a 5 no necesitan servicios externos.

## Límites que conviene recordar
- Por debajo de 1.2 veces, el precio no delata una división. Solo el aviso de la emisora la descubre.
- Una caída real de 26 % o más entre dos precios cercanos queda pendiente, con su monto a la vista, hasta que la confirmes.
- Si un proveedor entrega precios ajustados y no lo dice en ninguna parte, no se nota.
- El filtro de texto deja pasar formas raras de escribir cantidades. La protección principal es que las solicitudes solo llevan campos públicos permitidos.
- Nada de lo no publicado se ha probado con datos reales, en un iPhone ni en Safari.
