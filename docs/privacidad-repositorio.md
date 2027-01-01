# Privacidad del repositorio público

Revisión del 28 de diciembre de 2026. **No se cambió el historial, ningún archivo existente ni la configuración de GitHub.**

## Lo que se revisó

Todas las ramas y los mensajes de los commits con patrones; los archivos actuales, además, con una prueba automática.

| Tema | Resultado |
|---|---|
| Llaves, tarjetas, CLABE | Ninguna encontrada |
| Saldos o movimientos | Los que hay están en pruebas. Se escribieron como ejemplos; solo quien usa la app puede confirmar que ninguno es real |
| Correo personal | Está como autor del primer commit. Lo contienen todas las ramas y cualquiera puede leerlo |
| Nombre de un negocio | En `tests/ledger.test.mjs`, `tests/fase1.test.mjs`, la lista de palabras prohibidas de `tests/seguridad.test.mjs` y dos mensajes de commit |
| Otros rastros | Esa misma lista menciona instituciones, un apodo de cuenta y un apoyo familiar. El nombre de usuario de GitHub también identifica |

Riesgo: bajo para el dinero, medio para la privacidad. Une una persona, un correo, un negocio y las instituciones que usa. Sirve para mensajes de engaño dirigidos.

## Opciones

| | Qué resuelve | Qué no | Riesgo |
|---|---|---|---|
| A. Ocultar el correo en GitHub y bloquear envíos que lo muestren | Commits futuros | Lo ya publicado | Ninguno |
| B. Cambiar los nombres en las pruebas por ficticios | Archivos actuales y búsquedas | El historial | Bajo |
| C. Repositorio público nuevo solo con la versión publicada, y volver privado el actual | Casi todo | Copias que alguien ya haya hecho | Medio: en el plan gratuito de GitHub, Pages pide repositorio público, y cambia la dirección salvo que se reutilice el nombre |
| D. Reescribir el historial | El correo en las ramas | Copias y versiones guardadas por GitHub; hay que pedir a soporte que las borre | Alto: rompe las copias de respaldo y las ramas abiertas |

**Recomendación:** A y B ahora. C cuando no haya ramas abiertas. D no se recomienda.

Cambiar la dirección de la app importa: los datos locales, la contraseña guardada y el permiso de avisos pertenecen a la dirección. Antes de C hace falta un respaldo y probar la recuperación.

## Lo nuevo

- Siete módulos sin ninguna forma de conectarse. Un recorrido completo con las conexiones bloqueadas no hizo ningún intento.
- La vigilancia de documentos usa una lista general. No recibe qué cuentas existen.
- `tests/privacidad.test.mjs` revisa todos los archivos y falla si aparece un correo, tarjeta, CLABE o llave.
- La prueba anterior de palabras solo revisa `js/`, no las subcarpetas, `servicio/`, `docs/` ni las pruebas.
