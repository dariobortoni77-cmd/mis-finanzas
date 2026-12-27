# Norte N2 · Verificación previa y semana

Datos inventados, plan gratuito. Todo lo de la sección 1 se midió en Cloudflare real el 27 de diciembre de 2026.

## 1. Verificación previa: aprobada

Programa temporal `prueba-n2-puerta`, ya borrado. Seis noches seguidas con fallas provocadas.

| Comprobación | Resultado |
|---|---|
| Descarga | Copia de 14.5 MB en 3 segundos, íntegra |
| Exactitud | 6 de 6 publicaciones iguales al cálculo independiente; 0 repetidas |
| Restauración | Base dañada a propósito y restaurada: huella idéntica (`bd066f79c610ea05`) |
| Interrupciones | 3 muertes provocadas, cada una recuperada a los 3 minutos |
| Proveedor caído 45 min | Recuperado en 68 minutos |
| Escrituras | Contador propio 18,061; Cloudflare 15,869 |
| Lecturas | Contador propio 421,183; Cloudflare 350,073 |
| CPU de la base | 7.5 segundos en total; máximo 0.69 s en un paso; 0 cortes por CPU o memoria |
| Pausa por cuota | Se detuvo dos veces al llegar a un tope bajado a propósito |
| Parada automática | Cerró con trabajo pendiente. En el disparo siguiente: 0 alarmas y 0 escrituras |
| Paro manual y borrado | Tareas en cero; después, ningún recurso |

La carga de 504 días se hizo a ritmo acelerado (166 segundos). En la semana tarda 1 h 41 min.

### Observaciones

- Una tarea nueva tardó 15 minutos en activarse.
- La copia puede llegar con 1 o 2 minutos de retraso. Antes de que la base exista, responde error 500.
- Cloudflare anotó 9 "errores internos" en el proveedor simulado. Sus 525 solicitudes terminaron bien. **Causa sin confirmar**; se vigilará.
- El contador propio incluye reservas, por eso marca de más.
- No se probó en Cloudflare: la base de crecimiento, ni el reinicio después de medianoche tras una pausa. Se verán durante la semana.

## 2. Calendario (hora de Ciudad de México)

| Momento | Fecha |
|---|---|
| Carga inicial | 27 de diciembre, 19:30 |
| Noches 1 a 7 | 28 de diciembre a 3 de enero, desde las 19:30 |
| Última tarea pendiente (fallas, tras la pausa por cuota) | 4 de enero, después de las 18:05 |
| Cierre automático | 5 de enero, 06:00 |
| Recogida | desde el 5 de enero, 06:00; antes de que venza la clave, el 8 de enero, 23:59 |

Cada noche: principal 19:30, fallas 20:30, crecimiento 21:30. Hay dos repeticiones de respaldo, una por hora.

En UTC: carga el 28 de diciembre a las 01:30, noches del 29 de diciembre al 4 de enero y cierre el 5 de enero a las 12:00.

## 3. Detener a mano

- **Conservando los datos:** `node herramientas/nube.mjs parar`. Quita las tareas y adelanta el cierre.
- **Desde el panel de Cloudflare, sin clave:** Workers & Pages → cada programa `prueba-n2-…` → Settings → Trigger Events → borrar las tareas. Conserva los datos; si había trabajo en curso, termina esa noche.
- **Inmediato y definitivo:** en el mismo lugar, borrar el programa. Elimina también sus datos.
