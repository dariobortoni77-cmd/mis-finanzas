# Trabajo 2 · Proveedores de datos para N3

Investigación del 27 de diciembre de 2026. Sin cuentas, sin claves y sin posiciones reales. Mismas marcas que el Trabajo 1: [M] medido, [L] leído en la fuente, [X] extracto de la página oficial en un buscador, [B] tercero, [E] estimación, [NV] no verificado.

## Conclusión
- **$0 al mes alcanza para empezar:** Massive gratis para Estados Unidos, Banxico para CETES, inflación, UDI y dólar, y EODHD gratis como prueba para México.
- **La duda legal de Massive y EODHD queda resuelta para uso personal.** Ambos permiten guardar, analizar y usar herramientas propias. Massive exige borrar al terminar y prohíbe entrenar modelos.
- **EODHD no debe tratarse todavía como precio oficial de México.** Encontré dos señales de alerta, abajo.
- **Nada justifica pagar hoy.** El plan de EODHD cuesta $19.99 USD, unos $399 MXN al mes: cuatro veces tu máximo.

## Matriz
| Instrumento | Principal | Respaldo | Retraso | Historia gratis | Estado |
|---|---|---|---|---|---|
| Acciones y ETF de EE. UU. | Massive Basic | EODHD gratis | Cierre, desde las 8:15 p.m. del este | 2 años de precios | [L] |
| Dividendos y splits de EE. UU. | Massive | EODHD | Diario | Documentados desde 2000 y 1978, en todos los planes; alcance real en el gratuito [NV] | [L] |
| SIC en pesos | Precio de EE. UU. × FIX, marcado "estimado" | EODHD `.MX`, a prueba | Cierre | 2 años | [E] |
| Acciones mexicanas y FIBRAs | EODHD gratis, a prueba | Precio que muestra tu casa de bolsa, capturado | 2 a 3 h tras el cierre | 1 año | [L]/[NV] |
| Distribuciones de FIBRAs | Aviso de la emisora en la BMV | Captura | Por evento | – | [X] |
| CETES, BONOS y UDIBONOS | Banxico SIE | cetesdirecto, solo consulta manual | Subasta semanal | Completa | [L] |
| Inflación y UDI | Banxico SIE | INEGI, con token | Quincenal; UDI diaria | Completa | [L] |
| Dólar | FIX de Banxico | Frankfurter, sin clave | Día hábil | Completa | [M] |
| Fundamentales de EE. UU. | SEC EDGAR | – | Al publicarse | Completa | [L] |
| Oro | gold-api.com | – | Casi inmediato | Solo precio actual, sin garantía | [M] |
| Cripto | CoinGecko | – | – | – | Términos sin leer; el sitio bloquea la consulta automática |
| Fondos de inversión mexicanos | Ninguno gratuito y permitido encontrado | Captura del estado de cuenta | Mensual | – | [NV] |

## GBM: tres mundos distintos
| | Trading MX, mercado local | Trading MX, SIC | Trading USA |
|---|---|---|---|
| Qué es | Acciones, FIBRAs y ETF en BMV y BIVA | Valores extranjeros listados en México | Compra directa en EE. UU., ejecutada por DriveWealth [X] |
| Moneda | Pesos | Pesos | Dólares |
| Cobertura | Emisoras locales | Las listadas en el SIC | "Más de 4,000" en un artículo antiguo de GBM [X]; terceros dicen de 2,500 a 8,000 [B] |
| Fracciones | [NV] | [NV] | Sí [X] |
| Comisión | 0.25% + IVA, baja por volumen [B] | Igual [B] | 0.25% por operación [X]; otro artículo de GBM dice 0% para fracciones: **contradicción por aclarar** |
| Horario | 7:30 a 14:00 en horario de verano de EE. UU. [X] | Igual | 7:00 a 14:00, según la misma ayuda [X] |
| Dividendos de EE. UU. | – | 30% de retención, o 10% con W-8BEN vigente; GBM agrega 10% en México [X] | 1042-S de DriveWealth; GBM no emite CFDI [X] |
| Precio que debe usar Norte | Bolsa mexicana en pesos | Bolsa mexicana en pesos, no el de Nueva York | EE. UU. en dólares, y FIX solo para mostrar pesos |

- **Exportar:** hay estados de cuenta mensuales en PDF, después de los primeros cinco días hábiles [X]. **No encontré CSV, Excel ni API pública de GBM** para clientes.
- **Consecuencia:** cantidad y costo entran con el PDF o a mano; los precios, por proveedor. Nunca con tu contraseña.
- La BMV declara gravadas al 10% las acciones extranjeras "sin retención", y GBM describe una retención del 10% [X]. Norte no debe calcular impuestos hasta aclararlo con el estado de cuenta o un contador.
- El tipo de cambio que aplica GBM es [NV].

## Casos de prueba: VOO y NVIDIA
Son solo ejemplos públicos.

| Prueba | VOO | NVDA |
|---|---|---|
| Existe en EE. UU. | Sí [M] | Sí [M] |
| Se cotiza en México en pesos | Sí, `VOO:BMV` [B] | Sí, `NVDA:BMV` [B] |
| EODHD la lista en México | `VOO.MX` [M] | `NVDA.MX` [M] |
| Página pública de EODHD, 24 dic: EE. UU. | 680.7503 USD [M] | 142.2679 USD [M] |
| Misma página: México | 13,557.0353 MXN [M] | 2,820.0333 MXN [M] |
| Dólar implícito | 19.91 | 19.82 |
| Diferencia contra 19.9364 | −0.11% | −0.57% |
| Precio de terceros en la BMV | 13,353.01 el 22 dic [B] | 2,813.87 el 21 dic [B] |
| Disponible en Trading USA de GBM | Probable, [NV] | Probable, [NV] |

**Qué enseñan**
- **Moneda:** el mismo VOO vale 680 en una cuenta y 13,557 en otra. La clave del instrumento debe ser *símbolo + mercado + moneda*, nunca solo "VOO".
- **Estimar el SIC con el dólar funciona para seguimiento, no para operar.** Estas diferencias son de un solo día y contra un dólar de referencia. Con poco volumen el último precio puede ser viejo.
- **Split:** NVIDIA dividió 10 a 1 y cotizó ajustada desde el 10 de junio de 2024 [B]. Quien tenía 5 títulos pasó a 50. Si Norte ajusta el precio y no la cantidad, mostraría una pérdida falsa de 90%.
- **Límite de la prueba gratuita:** los 2 años de Massive y el año de EODHD ya no alcanzan junio de 2024. El evento se puede consultar aparte, pero el salto de precio no se puede reproducir gratis. Sirve un caso ficticio.

## Ajustes de precio: no son iguales
| | Massive | EODHD |
|---|---|---|
| Precio normal | Ajustado por splits, de fábrica; se puede pedir sin ajustar [L] | Apertura, máximo, mínimo y cierre sin ajustar [L] |
| Dividendos | No ajusta: vienen aparte [L] | `adjusted_close` ajusta splits y dividendos [L] |
| Cambios al pasado | Al haber splits | Recalcula toda la serie; no guarda versiones [L] |

**Regla para Norte:** guardar el precio sin ajustar, los splits y los dividendos por separado, con fecha y proveedor. El valor de hoy usa precio sin ajustar; el rendimiento usa los eventos. **Nunca mezclar series de dos proveedores.**

## Alertas de EODHD en México
Tiene 567 claves en su lista mexicana, todas en pesos: 360 acciones, 201 ETF y al menos 13 fideicomisos inmobiliarios o similares [M]. La cobertura es buena; la calidad está en duda:
1. **Origen.** Su página de fuentes nombra contratos directos con EE. UU., Europa, Australia y Canadá, no México, y dice que otros datos vienen de CFD y creadores de mercado [L]. Los precios mexicanos traen cuatro decimales. **Es una señal, no una prueba,** de que podrían no ser cierres oficiales.
2. **Distribuciones.** Para FUNO11 muestra 1.82% de rendimiento [M]. Las cuatro distribuciones publicadas suman $2.6098 (0.67 + 0.62 + 0.6398 + 0.68) [X], que sobre $36.58 dan **7.1%**. El dato de EODHD equivale a contar un solo pago. FIBRA Prologis aparece con 0.27%, también sospechoso.

**No usarlo para ingresos por FIBRAs** hasta comparar pago por pago. TERRA13 y un ETF de CETES no abrieron con las claves que probé; puede ser la clave o la cobertura.

## Condiciones legales
| Proveedor | Guardar | Analizar | IA | Nube propia | Al terminar | Veredicto |
|---|---|---|---|---|---|---|
| **Massive** personal | Sí | Sí | Sí, si procesa solo para ti; **no entrenar ni ajustar modelos** | Sí, el proveedor de nube solo puede procesar por tu cuenta | Borrar en 30 días; respaldos automáticos hasta 90. Conservas resultados que no permitan reconstruir los datos | **Apto** [L] |
| **EODHD** personal | Sí, incluidos respaldos cifrados | Sí | Sí, con tu propia cuenta | Sí, con acceso solo tuyo | Puedes conservar | **Apto en lo legal; calidad por probar** [L] |
| Banxico | Sí, citando la fuente | Sí | Sin restricción encontrada | Sí | – | **Apto** [L] |
| SEC EDGAR | Sí | Sí | Sin restricción encontrada | Sí, identificándose | – | Apto [L] |
| Frankfurter | [NV] | Sí | [NV] | Sí | – | Solo respaldo |
| Tiingo gratis | **No, ni en respaldos** | Solo en memoria | Muy limitada | – | – | Descartado [L] |
| Twelve Data | Limitado | Uso interno | – | – | Borrar en 30 días | Descartado [L] |
| Finnhub | Sí | Sí | – | – | Borrar todo | Solo si falla Massive [L] |
| Alpaca | Personal | Personal | Con reglas | – | – | Exige cuenta de bróker; innecesario |
| BMV, sitio web | **No** | – | – | – | – | Su aviso prohíbe copiar y redistribuir; la licencia de un servicio de índices costaba 5,040 USD al año en 2023 [X] |
| DataBursatil | – | No para decidir inversiones | – | – | – | Descartado [L] |

**Tres matices**
- "Personal" significa **solo tú**. Si otra persona ve los precios, incluso en familia, la licencia de EODHD ya no cubre. Tampoco sirve para inversiones de un negocio.
- Los precios **no pueden vivir en el repositorio público**, ni en capturas o pruebas. Solo cifrados y con acceso tuyo.
- Ya no considero necesario pedir confirmación escrita a Massive. EODHD aclara que no emite cartas para uso personal. Leí los textos; no es asesoría legal y pueden cambiar.

## Límites gratuitos
| | Límite | Uso previsto |
|---|---|---|
| Massive | 5 por minuto | 1 llamada diaria trae todo EE. UU., más 1 o 2 para eventos |
| EODHD | 20 al día y 500 de bienvenida; pedir la bolsa completa cuesta 100 | 10 a 15 claves mexicanas al día |
| Banxico | Muy por encima de lo necesario | 1 o 2 diarias |

EODHD alcanza para unas 15 emisoras mexicanas. Con más, se alternan días y se muestra la fecha de cada precio.

## Costos
| Opción | MXN al mes | Opinión |
|---|---|---|
| **Todo gratis** | **$0** | Recomendada |
| EODHD un solo mes, para bajar historia completa | Unos $399 una vez; equivale a $33 al mes repartido en un año | Sus reglas permiten conservarla al cancelar. Solo si la prueba de calidad sale bien y necesitas más de un año de México |
| EODHD continuo | Unos $399 | No: rebasa tu máximo |

## Cuando llegue el momento: crear las cuentas
No lo hagas todavía. Cuando autorices N3, tú haces cada registro y ninguna clave pasa por el chat ni por GitHub.

**Antes:** usa un correo secundario, una contraseña distinta para cada sitio y no agregues tarjeta.

1. **Banxico:** abre la página de la API del SIE en banxico.org.mx, entra a la sección de token, completa la verificación y guarda el token en tus contraseñas. No pide cuenta.
2. **Massive:** en massive.com elige *Create account*, plan **Stocks Basic**, uso individual y no profesional. Confirma "$0". La clave aparece en el panel, en *API Keys*.
3. **EODHD:** en eodhd.com elige *Sign up*, plan **Free**, uso personal. Sin tarjeta. La clave aparece en tu panel.
4. **Guardar las claves:** solo en los secretos cifrados de Cloudflare, con los pasos que salgan de N2. Yo confirmo que existen sin ver su valor.
5. **Si una se filtra:** se regenera en el panel del proveedor y se cambia en Cloudflare.

Los nombres exactos de los botones pueden variar: no abrí los formularios de registro. SEC no necesita cuenta, pero pide un contacto en cada consulta; ese correo lo eliges tú.

## Prueba antes de aceptar N3
Durante 10 días de mercado, con instrumentos de ejemplo:
1. VOO y NVDA en EE. UU.: Massive contra EODHD. Diferencia máxima de un centavo en el cierre sin ajustar.
2. VOO, NVDA, FUNO11 y una acción local en México: EODHD contra el cierre que muestre tu casa de bolsa, anotado a mano. **Si no coincide al centavo, se etiqueta "aproximado".**
3. Un año de distribuciones de FUNO11 contra los avisos de la BMV.
4. Split ficticio de 10 a 1: el valor total no cambia.
5. Días inhábiles distintos entre México y EE. UU.
6. Sin internet: último dato con su fecha.

## Incertidumbres abiertas
- Si el cierre mexicano de EODHD es oficial.
- Si el plan gratuito de Massive entrega todos los eventos históricos o solo dos años.
- Comisión vigente, tipo de cambio, fracciones y cobertura exacta de GBM.
- Condiciones de INEGI, CoinGecko y Frankfurter para guardar y usar con IA.
- Fuente gratuita y permitida para fondos de inversión mexicanos.
