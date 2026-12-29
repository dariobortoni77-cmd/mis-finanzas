# Proveedores: condiciones, cobertura y mínimo necesario

29 de diciembre de 2026. **Nada está conectado.** Cómo leer la columna "Base": **leído** = página oficial abierta el 28 o 29 de diciembre; **buscador** = texto de la página oficial visto a través del buscador, sin abrirla; **falta** = no se encontró. Lo que diga "buscador" no se da por confirmado.

## Mínimo para una primera versión

| Necesitas | Proveedor | Costo | Clave |
|---|---|---|---|
| VOO y NVIDIA en Estados Unidos, dividendos y splits | Massive, plan gratuito | $0 | Sí |
| Dólar FIX, CETES, tasa objetivo e inflación | Banxico | $0 | Sí |
| Estados financieros de Estados Unidos | SEC | $0 | No |

Con esos tres basta. Todo lo demás se escribe a mano o espera:
- **SIC**: se estima con el precio de Estados Unidos por el dólar FIX y se marca "Estimado". El precio real se copia de tu casa de bolsa.
- **Nu, Banorte y GBM**: archivo o saldo escrito por ti. No hace falta conexión.
- **EODHD**: segundo paso. Da VOO y NVIDIA del SIC en pesos y permite conservar los datos. Una cuenta más, 20 consultas al día: alcanza para dos emisoras.
- **INEGI**: no hace falta si Banxico entrega la inflación. Es el respaldo.

## Condiciones

| Proveedor | Cuota gratuita | Historia | Guardar y usar | Base |
|---|---|---|---|---|
| [Massive](https://massive.com/pricing) | 5 consultas por minuto; cierre del día anterior, después de medianoche del Este | 2 años, ventana que avanza | [Solo uso personal](https://massive.com/legal/market-data-terms-of-service). Se puede descargar y guardar mientras dure el plan, también el gratuito; al bajar de plan se conserva lo que el nuevo incluye. **Al terminar hay que borrar todo en 30 días** (90 los respaldos automáticos) y pedir lo mismo a quien lo guarde por ti. Tus propios análisis se conservan. No se comparte con nadie | condiciones: leído (3 nov 2026). Cuota e historia: buscador |
| [EODHD](https://eodhd.com/financial-apis/api-limits) | 20 al día | 1 año | [Uso personal](https://eodhd.com/help/personal-use), sin mostrar a otros. [Se puede conservar](https://eodhd.com/help/storage) lo descargado después de cancelar, también en respaldos cifrados | leído; 1 año de historia: buscador |
| [Banxico](https://www.banxico.org.mx/SieAPIRest/service/v1/doc/limiteConsultas) | Historia: 200 en 5 minutos y 10,000 al día. Dato más reciente: 80 por minuto y 40,000 al día. 20 series por consulta | Según la serie | [Autoriza reproducir y utilizar](https://www.banxico.org.mx/footer-es/salvedad-politicas-uso-banco-.html), citando la fuente y su dirección de internet | leído |
| [INEGI](https://www.inegi.org.mx/inegi/terminos.html) | Pide clave; cuota no encontrada | Según el indicador | Libre, citando la fuente y avisando si se transformó | condiciones: leído; servicio: buscador |
| [SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) | 10 por segundo, sin clave | Todo lo presentado en formato XBRL | [Libre](https://www.sec.gov/about/webmaster-frequently-asked-questions). Pide identificar el programa con nombre y correo: **usar uno genérico, no el tuyo** | buscador; el sitio rechazó la lectura automática sin identificarse |
| [BMV](https://bmv.com.mx) | Ninguna para precios. Cierre del SIC: [1,900 USD al año](https://www.bmv.com.mx/work/models/Grupo_BMV/Resource/1192/10/images/LISTA%20DE%20PRECIOS%20BASES%20DE%20DATOS%202026.pdf) uso interno | – | Su aviso prohíbe redistribuir o alimentar bases de datos sin permiso escrito. **No leer su página con un programa** | buscador |
| [GBM](https://gbm.com) | No se encontró conexión para clientes | – | Estados de cuenta por medios electrónicos. [Guía de septiembre de 2026](https://global.gbm.com/wp-content/uploads/2026/10/29143736/Guia-de-Servicios-GBM-V0926.pdf) para comisiones | buscador |
| [Nu](https://blog.nu.com.mx) | No se encontró conexión para clientes | – | Tasas publicadas en su página; copiarlas a mano con fecha | buscador |
| [Banorte](https://developers.banorte.com/) | Portal para empresas y programadores; producción requiere aprobación | – | No se encontró una conexión para que una persona baje sus movimientos | buscador |
| [CNBV](https://portafolioinfo.cnbv.gob.mx) | Archivos públicos, por ejemplo la solidez mensual de las SOFIPOs | Mensual | Condiciones no encontradas | buscador / falta |
| [CONDUSEF](https://www.condusef.gob.mx/?idc=1011&idcat=1&p=contenido) | Consulta pública de instituciones; su API es para las instituciones, no para ti | – | [Pública y gratuita](https://dof.gob.mx/nota_detalle.php?codigo=5668453&fecha=14%2F10%2F2022) por norma. Condiciones para automatizar: no encontradas | buscador |

## Lo que pediste comprobar

| Tema | Estado |
|---|---|
| VOO y NVIDIA en Estados Unidos | Cubierto por Massive y EODHD |
| NVIDIA en el SIC | Sí, en EODHD: [NVDA.MX](https://eodhd.com/financial-summary/NVDA.MX), cierre 2,801.81 del 28 de diciembre (leído) |
| VOO en el SIC | Sí, en EODHD: [VOO.MX](https://eodhd.com/financial-summary/VOO.MX), cierre 13,545.96 del 28 de diciembre (leído). Falta comprobar con una consulta real que el plan gratuito lo entregue y qué tan seguido se opera |
| Dividendos y splits | Massive (2 años) y EODHD (1 año) los incluyen gratis. Impuesto retenido y neto en pesos: solo tu estado de cuenta |
| Historia | Gratis: 2 años. Más atrás, escrita a mano o de paga (EODHD desde 19.99 USD al mes) |
| Dólar | Banxico, serie SF43718 (FIX) |
| Tasas | Banxico: CETES SF43936, SF43939, SF43942 y SF43945; tasa objetivo SF61745 (leído en su catálogo). Coinciden con las que ya usa Norte |
| Inflación | Banxico, serie SP30578 (leído en su cuadro de precios). SP1 no se confirmó. INEGI es el respaldo |
| Estados financieros | Estados Unidos: SEC. VOO es un fondo: no tiene estados como empresa, sino informes del fondo. México: en documentos de la BMV; condiciones sin confirmar |

## Alternativas gratuitas

| Si falla | Alternativa |
|---|---|
| Massive | EODHD para pocas emisoras (20 al día), o precio escrito a mano |
| Precio del SIC | Estimación con dólar FIX, o el de tu casa de bolsa |
| Banxico | FIX en el Diario Oficial; inflación en INEGI |
| Historia de más de 2 años | Tus propias compras guardan el precio que pagaste; guardar cada cierre desde hoy forma la historia (con Massive, solo mientras dure el plan) |
| Conexión con bancos | Saldo escrito y archivo que tú descargas |

## Lo que cambia en Norte antes de conectar

1. **Massive obliga a borrar.** Cada precio debe saber de quién vino, y hace falta un botón para borrar todo lo de un proveedor en 30 días, también en el servicio y en GitHub. El historial de GitHub y los respaldos en archivo conservan copias: por eso los cierres de Massive **no deben ir en los datos sincronizados**, solo en el almacén de mercado, que se puede vaciar.
2. **Uso personal.** Ningún precio de Massive o EODHD puede aparecer en una página pública ni compartirse, tampoco en capturas publicadas.
3. **SEC** recibe un nombre genérico de programa, sin tus datos.

## Sitios

Autorizados y leídos: massive.com, eodhd.com, www.banxico.org.mx, www.inegi.org.mx (condiciones).

No se pudieron leer aunque están permitidos: SEC y Banorte rechazan lecturas automáticas; CNBV presenta un certificado que no se pudo comprobar; CONDUSEF no respondió; BMV y GBM no devolvieron condiciones útiles; Nu manda a `nubank.com.mx`, que no está habilitado. No se intentó saltar ninguno de esos bloqueos. No afectan al mínimo, salvo la SEC, que habrá que comprobar al construir su conexión.
