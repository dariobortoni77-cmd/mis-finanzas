# Norte: mejoras al servicio, los avisos y la privacidad

Continúa `norte-infraestructura.md`. Todo corre en local con datos ficticios. Nada está publicado; no se usaron claves ni se tocó N2.
**[M]** medido en local · **[L]** leído en documentación · **[E]** estimado · **[P]** por probar.

## 1. Lo que cambió de fondo

**Norte ya no necesita una dirección pública.** El servicio y tus dispositivos solo hacen llamadas de salida a un repositorio privado nuevo, usado como buzón. Es el mismo mecanismo que Norte ya usa para sincronizar.

```
Proveedores → servicio (Cloudflare) → buzón privado (GitHub) ⇄ iPhone y Mac
                      └→ Apple → notificación en el iPhone
```

El buzón contiene precios públicos, preferencias de avisos y sobres cifrados. No contiene saldos, inversiones ni nombres de pagos. Debe ser un repositorio distinto al de tus finanzas, con permisos solo para él.

## 2. Límites reales y decisiones nuestras

| Tema | ¿Límite real? | Qué hicimos |
|---|---|---|
| Un aviso con la app cerrada debe llegar desde un servidor | **Sí, iOS** [L]. No permite a una app web programar avisos ni despertar periódicamente | El servidor entrega un sobre que no puede abrir |
| iOS 16.4, icono en inicio y permiso con un toque | **Sí, iOS** [L] | Sin alternativa |
| Todo aviso recibido debe mostrarse | **Sí, iOS** [L] | No se usan avisos silenciosos para despertar la app |
| Un iPhone apagado puede conservar solo un aviso por app | **Sí, Apple** [L]; documentado para apps, no confirmado en web [P] | Un reporte espera 3 horas después de una alerta |
| 100,000 solicitudes, 100,000 escrituras y 5 millones de lecturas al día | **Sí, Cloudflare gratis** [L] | Topes propios muy inferiores |
| Cierre de Estados Unidos disponible después de medianoche de Nueva York | **Sí, Massive gratis** [L]; antes responde 403 | El reporte de la mañana usa el cierre de ayer. El nocturno queda apagado |
| Necesitar una dirección pública | **No, era decisión nuestra** | Eliminada |
| Exportar el calendario en cada cambio | **No, era decisión nuestra** | Sobres que se actualizan solos |
| Máximo un aviso al día, compartido con reportes | **No, era decisión nuestra** | Límites separados y configurables |
| Que el servicio no pueda dar avisos personales | **No, era decisión nuestra** | Sobres por fecha o por condición pública |

## 3. Recordatorios de pago automáticos

Al abrir Norte o cambiar un pago, el dispositivo escribe los avisos de los siguientes 45 días, los cifra para tu iPhone y los deja en el buzón. Si pagas o cambias la fecha, los reemplaza sin que hagas nada.

- **Qué sabe el servicio:** el día y la hora de entrega. No conoce nombre, monto ni que se trata de un pago. Todos los sobres miden lo mismo.
- **Texto:** por defecto «Tienes un pago por revisar para mañana». Puedes elegir que muestre el nombre.
- **Si no abres Norte en 45 días:** llega un aviso para que la abras.
- **Límite:** un cambio cuenta desde que el servicio lo lee, hasta 30 minutos después. Si pagas y no lo registras, el aviso llega igual.

| Alternativa | Qué revela | Esfuerzo tuyo | Recomendación |
|---|---|---|---|
| **Sobres cifrados** | Solo fechas | Ninguno | **Principal** |
| Atajos → Recordatorios | Nada | Un toque por cambio y crear el atajo una vez | Si no quieres revelar ni las fechas [P] |
| Archivo de calendario | Nada al servicio | Exportar y borrar a mano | Respaldo |
| Calendario suscrito | Fechas, y exige una dirección pública | Ninguno | No: actualización y alarmas poco confiables según reportes |

**Atajo, si lo prefieres:** en Atajos, crear «Norte recordatorios»: recibir texto → borrar los pendientes de la lista «Norte» → dividir por renglones → separar cada renglón por «|» → agregar recordatorio con esa fecha.

## 4. Alertas personalizadas

| Opción | Qué revela | Decisión |
|---|---|---|
| Al abrir Norte, con la bóveda abierta | Nada | **Implementada**: aparece en el centro de avisos |
| Sobre con condición pública: «si el mercado baja 3 %, entrega este sobre» | Un número redondo | **Implementada** |
| Guardar tus emisoras sin protección completa para revisarlas en segundo plano | Emisoras a quien tenga tu iPhone | No: debilita la bóveda y obliga a un aviso diario |
| Mezclar tus emisoras con otras falsas | Parte de tu cartera | No: se puede deducir con el tiempo |
| Cálculo sobre datos cifrados | Nada | No: demasiado complejo y pesado |

**Lo que no se puede con esta privacidad:** avisarte, con Norte cerrada, que una emisora tuya en particular cayó.

## 5. Centro de avisos y preferencias

- Pendientes, pospuestos e historial. Leer no es resolver: un pago sigue pendiente hasta registrarlo, y entonces desaparece solo.
- Algo descartado no regresa, salvo que empeore.
- Vive en la bóveda cifrada. Dos dispositivos se combinan sin perder acciones.
- Configurable: temas, frecuencia, horario, días, límites, hora y días de cada reporte, y pausa total.
- Reportes, alertas y recordatorios personales tienen límites separados. **Un reporte no puede impedir una alerta.** Si coinciden, la alerta sale primero.

## 6. Protecciones

| Riesgo | Protección |
|---|---|
| Extraños gastando la cuota | No hay dirección que llamar |
| Robo del permiso del buzón | Solo da acceso al buzón. Máximo 4 dispositivos, 60 sobres y 3 avisos personales diarios por dispositivo. Podría alterar precios o avisos: revocar y crear otro |
| Archivo dañado o con datos de más | Se rechaza completo y Norte muestra el motivo |
| Suscripción falsa que haga llamar a otro sitio | Solo se permiten los servicios de avisos de Apple, Google y Mozilla |
| La app pide sin parar por un error | Máximo 150 solicitudes por hora por dispositivo |
| Proveedor caído o que pide pago | Descansos crecientes; nunca se cambia a un plan de pago |
| Consumo inesperado | Topes propios: primero se suspende la historia y al final todo hasta el día siguiente |
| El servicio se detiene | Norte lo indica al abrirse si lleva 48 horas sin señales |

Pendiente por naturaleza: el permiso de GitHub puede vencer y habrá que renovarlo.
