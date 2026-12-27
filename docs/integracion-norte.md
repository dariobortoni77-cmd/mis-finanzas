# Cómo se juntan Mi dinero, el radar, los avisos y los reportes

Comprobado contra `norte-infraestructura-2` en su versión `05fdffd`, la más reciente al 27 de diciembre de 2026. La mezcla se hizo en una copia temporal, con datos ficticios. No se publicó ni se subió.

> **Actualización.** La rama `norte-integracion` ya construyó el centro, los reportes, los recordatorios y el diagnóstico (`js/norte/`). Para esas piezas manda su documento, `docs/norte-integracion.md`. No hay que volver a hacer aquí la tabla "Cambios mínimos al conectar". Sigue pendiente de este lado: escribir precios de N3 en la app, decidir si Inicio muestra Mi dinero y dar al radar datos reales.

## Resultado

- Las tres ramas se juntan **sin conflictos**.
- Pasan las 26 pruebas de la app y del radar, y todas las del servicio.
- Los avisos de Mi dinero entran al centro existente sin cambiarlo. Tras cinco días seguidos no se repitió ninguno, y al corregirse uno se resolvió solo.
- Nada de esto está conectado todavía: ese puente es una prueba, no parte de la app.

## Quién hace qué

Una sola pieza es dueña de cada tarea. Las demás la usan; no la repiten.

| Tarea | Dueño | Los demás |
|---|---|---|
| Qué hacer con tu efectivo, cuentas, comisiones y tarjetas | **Mi dinero** (`myMoney`) | El centro y los reportes muestran su lista tal cual |
| Pagos por vencer | Infraestructura (`personal.js`, con los cálculos de la app) | Mi dinero no avisa pagos |
| Gastos y presupuesto | `insights.js` | Mi dinero no los toca |
| Empresas, posturas y lista de espera | **Radar** | Solo sus avisos con motivo llegan al centro |
| Límites de riesgo | `riesgo.js` | Mi dinero y radar los leen; nadie los cambia |
| Precios y posiciones | N3 | El radar deja de usar los suyos al conectarse |
| Leído, pospuesto, descartado, historial | **Centro** (`centro.js`) | Mi dinero y radar no guardan otro historial de avisos |
| Reporte matutino, nocturno y semanal | **Informe** (`informe.js`) | El radar no crea otro reporte; aporta una sección al semanal |
| Avisos con la app cerrada | Sobres cifrados | Solo pagos y fechas; nunca montos ni empresas |
| Investigación con IA | Diseño de `ia-investigacion.md` | Entrega la ficha por el mismo buzón |

## Duplicados que hay que evitar

1. **Dos listas de "por atender".** Hoy el reporte usa `recommendations()` y la app mostrará Mi dinero. No se pisan: una habla de gastos y pagos, la otra de rendimientos. Se suman; no se sustituye una por otra.
2. **Concentración en bolsa.** La mencionan `recommendations()`, `riesgo.js` y el radar. Debe avisar solo `riesgo.js`, que usa tus límites. El radar la muestra en la ficha, sin aviso.
3. **Descartar en dos lugares.** Mi dinero tiene "No mostrar por ahora" y el centro tiene "Descartar". Al integrar, descartar en el centro debe usar el de Mi dinero.
4. **Promociones por terminar.** Es un aviso de Mi dinero. Su fecha puede ir además en un sobre cifrado, con texto genérico.

## Reglas para los avisos

- Mi dinero: van al centro los de "hoy" y las promociones. Ninguno interrumpe con una notificación, porque una mejora de rendimiento no es urgente.
- "Vigilar", "falta información" y descartadas **no avisan**.
- Radar: avisa solo si se rompe una razón que confirmaste, se rebasa un límite tuyo o hay un acontecimiento grave. Lo demás va al reporte semanal. Mientras no esté validado, solo dentro del laboratorio.
- "Nada por hacer" es un resultado válido y no genera aviso.

## Cambios mínimos al conectar

| Archivo | Cambio |
|---|---|
| `servicio/dispositivo/personal.js` | Sumar los avisos de Mi dinero a `atender`, con identificador `md:` |
| `servicio/src/preferencias.js` | Agregar los temas `dinero` y `radar`, en modo "solo centro" |
| `servicio/dispositivo/informe.js` | Una sección del radar en el semanal, sin empresas en el texto del aviso |
| `js/app.js` | Un solo contador, el del centro |
| `sw.js` | Incluir archivos nuevos y subir la versión |

`preferencias.js` lo usan también los servicios ya instalados: servicio y app deben actualizarse juntos, o el servicio rechazará los temas nuevos.

## Orden

1. Publicar **Mi dinero 2.2**. No depende de nada más.
2. Usarla unas semanas.
3. Centro de avisos y reportes dentro de la app, sin servicio.
4. Con el resultado de N2: servicio, buzón y precios reales.
5. Radar con datos reales, en silencio.
6. Investigación con IA, si la autorizas.

El rediseño puede entrar en cualquier punto después del 1: estas piezas entregan datos y no dependen de la pantalla.

## Pendiente

- N2 sigue siendo de la otra sesión; aquí no se tocó.
- Falta decidir si los avisos del radar llegan al centro antes de estar validado. Se propone que no.
