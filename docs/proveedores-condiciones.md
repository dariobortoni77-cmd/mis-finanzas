# Proveedores: condiciones, cobertura y mínimo necesario

29 de diciembre de 2026. **Nada está conectado.** Cómo leer la columna "Base": **buscador** = texto de la página oficial visto a través del buscador, sin abrirla, porque este entorno no permite entrar a esos sitios; **falta** = no se encontró. Ninguna condición se da por aprobada hasta abrir la página.

## Mínimo para una primera versión

| Necesitas | Proveedor | Costo | Clave |
|---|---|---|---|
| VOO y NVIDIA en Estados Unidos, dividendos y splits | Massive, plan gratuito | $0 | Sí |
| Dólar FIX, CETES, tasa objetivo e inflación | Banxico | $0 | Sí |
| Estados financieros de Estados Unidos | SEC | $0 | No |

Con esos tres basta. Todo lo demás se escribe a mano o espera:
- **SIC**: se estima con el precio de Estados Unidos por el dólar FIX y se marca "Estimado". El precio real se copia de tu casa de bolsa.
- **Nu, Banorte y GBM**: archivo o saldo escrito por ti. No hace falta conexión.
- **EODHD**: solo si confirmas que te sirve un precio aproximado del SIC. Una cuenta más, 20 consultas al día.
- **INEGI**: no hace falta si Banxico entrega la inflación. Es el respaldo.

## Condiciones

| Proveedor | Cuota gratuita | Historia | Guardar y usar | Base |
|---|---|---|---|---|
| [Massive](https://massive.com/pricing) | 5 consultas por minuto; cierre del día anterior, después de medianoche del Este | 2 años, ventana que avanza | [Solo uso personal](https://massive.com/legal/individuals-terms-of-service). Se puede guardar mientras dure el plan. **Al terminar hay que borrar todo en 30 días** (90 los respaldos automáticos). No se puede mostrar a otras personas | buscador, términos del 3 nov 2026 |
| [EODHD](https://eodhd.com/financial-apis/api-limits) | 20 al día | 1 año | [Uso personal](https://eodhd.com/help/personal-use), sin mostrar a otros. [Se puede conservar](https://eodhd.com/help/storage) lo descargado después de cancelar | buscador |
| [Banxico](https://www.banxico.org.mx/SieAPIRest/service/v1/doc/limiteConsultas) | Historia: 200 en 5 minutos y 10,000 al día. Dato más reciente: 80 por minuto y 40,000 al día. 20 series por consulta | Según la serie | Recomienda guardar para no repetir consultas. Condiciones para reproducir: no encontradas | buscador |
| [INEGI](https://www.inegi.org.mx/servicios/api_indicadores.html) | Pide clave; cuota no encontrada | Según el indicador | [Libre](https://inegi.org.mx/contenidos/inegi/doc/terminos_info.pdf), citando la fuente y avisando si se transformó | buscador |
| [SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) | 10 por segundo, sin clave | Todo lo presentado en formato XBRL | [Libre](https://www.sec.gov/about/webmaster-frequently-asked-questions). Pide identificar el programa con nombre y correo: **usar uno genérico, no el tuyo** | buscador |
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
| NVIDIA en el SIC | EODHD tiene [NVDA.MX](https://eodhd.com/financial-summary/NVDA.MX) en pesos |
| **VOO en el SIC** | **Sin confirmar.** No apareció en las páginas de EODHD. Se sabrá con una consulta gratuita cuando autorices una clave |
| Dividendos y splits | Massive (2 años) y EODHD (1 año) los incluyen gratis. Impuesto retenido y neto en pesos: solo tu estado de cuenta |
| Historia | Gratis: 2 años. Más atrás, escrita a mano o de paga (EODHD desde 19.99 USD al mes) |
| Dólar | Banxico, serie SF43718 (FIX) |
| Tasas | Banxico: SF43936 (CETES 28 días, en sus ejemplos) y SF61745 (tasa objetivo) |
| Inflación | Banxico o INEGI. El identificador de la serie se debe confirmar abriendo el catálogo |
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

## Sitios por habilitar

Para abrir las páginas y convertir "buscador" en "leído": `massive.com`, `eodhd.com`, `www.banxico.org.mx`, `www.inegi.org.mx`, `inegi.org.mx`, `www.bmv.com.mx`, `gbm.com`, `global.gbm.com`, `nu.com.mx`, `blog.nu.com.mx`, `cdn.nu.com.mx`, `www.banorte.com`, `developers.banorte.com`, `www.cnbv.gob.mx`, `portafolioinfo.cnbv.gob.mx`, `www.condusef.gob.mx`, `www.sec.gov`, `datos.gob.mx`, `www.dof.gob.mx`. Solo lectura de páginas públicas: no conecta ningún servicio ni usa claves.
