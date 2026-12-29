# Procedimiento: conectar los proveedores gratuitos después de N2

29 de diciembre de 2026. **Nada está conectado y no se creó ninguna cuenta.** Es la lista de pasos. Las razones, fuentes y condiciones están en [guia-proveedores.md](guia-proveedores.md) y [proveedores-condiciones.md](proveedores-condiciones.md). Tiempos estimados.

## Puerta de entrada
No se empieza hasta que las cuatro estén en "sí":
- [ ] N2 terminó, su resultado se revisó y tú autorizaste seguir.
- [ ] La 2.3 está publicada y estable, con respaldo del día.
- [ ] Norte puede borrar todo lo de un proveedor. Massive lo exige en 30 días.
- [ ] Las condiciones y cuotas se leyeron otra vez ese día. Las de Massive, en su propia página: hoy la cuota solo se vio en el buscador.

## Orden más eficiente
Primero Banxico: es oficial, permite guardar los datos y prueba todo el camino sin riesgo de condiciones.

| Etapa | Qué | Tu tiempo | Consultas | Sigue si… |
|---|---|---|---|---|
| 1 | Token de Banxico | 5 min | 1 | Llegan las ocho series que Norte ya sabe leer, con fecha |
| 2 | Clave de Massive, plan gratuito, **sin tarjeta** | 5 min | 3 | Entrega el cierre de VOO y NVIDIA |
| 3 | Repositorio privado nuevo y dos permisos solo para él | 10 min | 0 | Cada permiso ve solo ese repositorio |
| 4 | Publicar el servicio sin dirección pública y revocar ese día el permiso de Cloudflare | 5 min | – | Diagnóstico en orden |
| 5 | Tres días en silencio, comparando | 5 min | normales | Cero diferencias sin explicar |
| 6 | Conectar Norte | 5 min | – | Los dos dispositivos muestran lo mismo |
| 7 | EODHD, solo si quieres el SIC en pesos | 5 min | 2 | Entrega VOO.MX y NVDA.MX con el plan gratuito |

SEC no pide cuenta: se conecta con el Radar, después. INEGI solo si Banxico falla con la inflación.

Las claves se escriben en el formulario seguro o directo en Cloudflare. Nunca en el chat, en Notas ni en el repositorio.

## Una sola consulta por comprobación
| Proveedor | Consulta | Qué confirma |
|---|---|---|
| Banxico | FIX, UDI, CETES (28, 91, 182 y 364), inflación e INPC juntos, últimos 40 días. Falta agregar al programa la tasa objetivo (SF61745) y confirmar el INPC (SP1) | Cobertura, formato y retraso |
| Massive | Un día completo del mercado | VOO y NVIDIA en una sola consulta; hora de publicación |
| Massive | Un año de VOO | Historia real y días faltantes |
| Massive | Dividendos y splits de VOO y NVIDIA | Que el plan gratuito los incluya |
| EODHD | Un mes de VOO.MX y de NVDA.MX | Cobertura y días sin operación |

La respuesta se guarda sin la clave y se convierte en prueba permanente. Con eso, los cambios de formato se detectan sin gastar más consultas.

## Calidad: cuándo un dato entra
| Comprobación | Regla | Si no se cumple |
|---|---|---|
| Fecha | Es del último día hábil del mercado | Se muestra con su fecha y "atrasado" |
| Valor | Mayor que cero y con la moneda esperada | No entra |
| Salto | Cambio de más de 20% en un día sin split | Espera una segunda fuente |
| Split | Precio y títulos cambian juntos | No se recalcula hasta confirmarlo |
| Segunda fuente | Diferencia de hasta 0.5% en Estados Unidos; FIX idéntico al Diario Oficial | Se detiene la etapa |
| SIC | Hasta 3% contra Estados Unidos por FIX | Se marca "poca operación" |
| Días faltantes | Ninguno que no sea feriado | Se pide otra vez una sola vez |
| Origen | Cada dato guarda proveedor y hora | No entra |

**Ya existe y está probado:** fecha y origen de cada dato, correcciones anotadas, saltos con forma de split y la diferencia de 3% del SIC. **Falta construir:** el salto de 20% y la segunda fuente de 0.5%; son propuestas y se ajustan con los tres días en silencio. **Un dato dudoso nunca cambia tus saldos ni genera una recomendación.**

## Límites
| Proveedor | Límite | Uso esperado al día [estimado] |
|---|---|---|
| Banxico | 200 cada 5 min, 10,000 al día | 1 a 2 |
| Massive | 5 por minuto | 1 a 3 |
| EODHD | 20 al día | 2 |
| SEC | 10 por segundo | 0 hasta conectar el Radar |

El programa ya cuenta sus consultas por minuto y por día y no pasa del límite. Si algo falla, espera cada vez más antes de reintentar, hasta una vez al día. Falta que un rechazo de clave te lo diga con claridad.

## Detenerse de inmediato si
- Una página pide tarjeta, prueba con vencimiento o datos fiscales.
- Las condiciones cambiaron o prohíben guardar o automatizar.
- La clave aparece en un registro, en una dirección o en el repositorio.
- Dos fuentes no coinciden y nadie sabe por qué.

## Regresar
Desconectar en Norte, revocar claves y permisos, borrar los precios de ese proveedor y eliminar el servicio. **Tus finanzas no dependen de esto**: Norte vuelve a pedir el precio a mano, como hoy.

## Qué puedo dejar listo sin claves
Las consultas exactas, el lector de cada respuesta, la mayoría de las reglas de calidad y el simulador ya existen y están apagados. Falta contrastarlos con una respuesta real de cada proveedor.
