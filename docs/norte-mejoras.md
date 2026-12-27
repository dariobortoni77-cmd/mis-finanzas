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
| Cierre de Estados Unidos disponible después de medianoche de Nueva York | **Sí, Massive gratis** [L]; antes responde 403 | El reporte de la mañana usa el último cierre confirmado. El nocturno no muestra precios |
| Necesitar una dirección pública | **No, era decisión nuestra** | Eliminada |
| Exportar el calendario en cada cambio | **No, era decisión nuestra** | Sobres que se actualizan solos |
| Máximo un aviso al día, compartido con reportes | **No, era decisión nuestra** | Límites separados y configurables |
| Que el servicio no pueda dar avisos personales | **No, era decisión nuestra** | Sobres por fecha o por condición pública |

## 3. Recordatorios de pago automáticos

Al abrir Norte o cambiar un pago, el dispositivo escribe los avisos de los siguientes 400 días, los cifra para tu iPhone y los deja en el buzón. Si pagas o cambias la fecha, los reemplaza sin que hagas nada.

- **Qué sabe el servicio:** el día y la hora de entrega. No conoce nombre, monto ni que se trata de un pago. Todos los sobres miden lo mismo.
- **Texto:** por defecto «Tienes un pago por revisar para mañana». Puedes elegir que muestre el nombre.
- **Si no abres Norte por mucho tiempo:** los primeros 45 días llegan todos los recordatorios; después, uno por pago hasta completar 400 días. Cada 30 días sin abrir llega un aviso para confirmar que tus pagos siguen igual. Simulado con 200 días sin abrir: llegaron todos, sin repetidos [M].
- **La Mac también los renueva:** al abrir Norte en cualquier dispositivo se actualizan los del iPhone [M].
- **Riesgo que no controlamos:** hay reportes de desarrolladores de que iOS puede apagar los avisos de una app que no se abre en semanas. Apple no lo confirma ni lo niega [L]. La prueba 9 del iPhone lo medirá [P]. Mientras tanto, conviene un respaldo: exportar una vez tus pagos fijos al calendario como eventos repetidos.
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

**Reporte de la mañana:** últimos cierres confirmados. Si el esperado no está, usa el anterior y dice cuál falta. **Reporte de la noche:** gastos del día y del mes, presupuesto, próximos pagos y novedades, sin precios; si hubo mercado, aclara que el cierre aún no está confirmado. Se calcula en tu dispositivo con las funciones de la app y funciona aunque el servicio no responda. La notificación solo dice que está listo.

## 6. Protecciones

**Integridad de los precios.** El servicio y tu bóveda comparten un secreto que nunca pasa por GitHub. El servicio firma un índice con la huella de cada archivo; Norte rechaza todo archivo cuya huella no coincida, los índices falsos y las copias viejas, conserva los últimos datos válidos y te lo dice. Lo mismo al revés: nadie sin el secreto puede cambiar preferencias, inventar avisos ni cancelarlos borrando archivos. Una vez al día el servicio repone lo alterado y te avisa [M]. Quien robe el permiso aún puede borrar datos o impedir que se actualicen: Norte lo indicará, pero hay que revocarlo.

| Riesgo | Protección |
|---|---|
| Extraños gastando la cuota | No hay dirección que llamar |
| Robo del permiso del buzón | Solo da acceso al buzón. No puede alterar precios ni avisos sin ser detectado. Máximo 4 dispositivos, 250 sobres y, por dispositivo y día, 3 avisos con fecha y 2 con condición. Revocar y crear otro |
| Archivo dañado o con datos de más | Se rechaza completo y Norte muestra el motivo |
| Suscripción falsa que haga llamar a otro sitio | Solo se permiten los servicios de avisos de Apple, Google y Mozilla |
| La app pide sin parar por un error | Máximo 150 solicitudes por hora por dispositivo |
| Proveedor caído o que pide pago | Descansos crecientes; nunca se cambia a un plan de pago |
| Consumo inesperado | Topes propios: primero se suspende la historia y al final todo hasta el día siguiente |
| El servicio se detiene | Norte lo indica al abrirse si lleva 48 horas sin señales |

Pendiente por naturaleza: el permiso de GitHub puede vencer y habrá que renovarlo.

## 7. Consumo completo [M, simulado con 11,500 empresas, iPhone y Mac]

| Recurso | Día normal, máximo | Día de carga | Gratis al día [L] |
|---|---|---|---|
| Lecturas | 72,447 | 225,940 | 5,000,000 |
| Escrituras | 270 | 1,783 | 100,000 |
| Ejecuciones | 43 | 127 | 100,000 |
| Duración (GB-s) | 5.5 | 16.3 | 13,000 |

- Cloudflare guarda 47.8 MB. GitHub: máximo 114 solicitudes por hora de 5,000.
- Primera descarga: 8.8 MB por dispositivo; después, unos 60 KB al día. Cada uno guarda 9.6 MB.
- El buzón empieza en 15.8 MB y crece unos 48 MB al año.
- Dos apps atascadas pidiendo cada 2 segundos: 300 solicitudes reales por hora entre ambas.
- Un año simulado (130 empresas, 37 días con fallas): 73 de 73 pagos avisados, ningún aviso repetido.

Son conteos en local. Cloudflare real puede medir distinto. No se midió el pico de memoria.

## 8. Revisión independiente

Otro agente, que no escribió el código, encontró 6 fallas altas, 8 medias y varias menores. Se corrigieron las 14 altas y medias, y las menores que afectaban avisos, consumo o seguridad. Hay 15 pruebas nuevas: todas fallan con el código anterior y pasan con el actual.

Las más importantes: un buzón dañado bloqueaba a los demás dispositivos; un error 404 de GitHub borraba recordatorios; varias alertas podían ocupar el lugar de un pago; una alerta menor podía tapar una grave; un aviso rechazado no se reintentaba.

Sigue abierto:
- **Emisoras mexicanas.** El servicio debe usar una lista general. Si se ponen solo las tuyas, sabría cuáles sigues.
- **Historial de GitHub.** Conserva los sobres viejos, cifrados, y sus fechas.
- Un pago o alerta grave puede llegar dos veces si el servicio se corta justo al enviarlo. Se prefirió repetir a perder.

## 9. Validar en menos tiempo

| Qué | Antes | Ahora |
|---|---|---|
| Pruebas del servicio | Una tras otra | En paralelo, menos de un minuto [M] |
| Un mes o un año de uso | Esperar | Segundos o un minuto, con reloj acelerado [M] |
| Fallas raras | Esperar a que ocurran | Provocadas en cada prueba [M] |
| Observación real | Siete noches fijas | Tres días con criterios de salida [E, propuesta] |

**Puede adelantarse durante N2, con tu autorización:** una respuesta real de cada proveedor. La prueba del iPhone sí necesita un programa temporal en Cloudflare: conviene después de recoger N2.
**Solo lo muestra el tiempo real:** publicación después de medianoche, consumo contado por Cloudflare y entrega de Apple.
**Criterios para los tres días:** ningún cierre perdido, ningún aviso repetido o perdido, menos de 5 % de la cuota y una recuperación tras un corte provocado. Si uno falla, se corrige y se reinician los tres días.
N2 no se acorta: sigue como está.

## 10. Pendiente

1. Probar en un iPhone real: preparado en `norte-prueba-iphone.md`; falta autorización.
2. Confirmar respuestas reales de Massive, EODHD (cobertura de México) y Banxico.
3. Resultado de N2.
4. Conectar el centro de avisos a la app. Lo hace Desarrollo cuando se autorice: pantallas, estado en la bóveda y lista de «Mi dinero» como fuente de mejoras.
5. Crear el buzón y sus permisos, y publicar el servicio. Requiere autorización.
