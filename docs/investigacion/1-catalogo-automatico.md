# Trabajo 1 · Que Norte investigue el catálogo por ti

Investigación del 27 de diciembre de 2026. Solo documentación: no cambia la app ni la candidata N1.

**Marcas:** [M] medido o leído en el código · [L] leído en la fuente oficial · [X] extracto de la página oficial visto en un buscador, sin abrirla completa · [B] prensa o tercero · [E] estimación propia · [NV] no verificado.
Conversión: 19.94 MXN por dólar (24 dic 2026, Frankfurter [M]).

## Conclusión
1. **Sí existe una API oficial y es el mejor hallazgo:** la del Catálogo Único de Productos (CUP) de Banxico. Trae tarjetas de todos los bancos con costos, requisitos, puntos, meses sin intereses, descuentos y preventas [L]. Una persona física puede pedir acceso, con firma electrónica del SAT. **No está garantizado** que lo aprueben.
2. **No cubre todo.** En su documentación no aparecen porcentajes por categoría, topes ni exclusiones como campos propios, y no incluye cuentas de ahorro ni SOFIPOs. Eso sigue en folletos y contratos.
3. **Tu trabajo puede bajar a aprobar cambios.** Un vigilante revisa fuentes oficiales, detecta qué cambió, una IA propone los datos con cita textual y fecha, unas reglas fijas los validan y tú ves "antes → después". N1 ya tiene la última parte: importar con enlace y fecha, comparar, conservar lo personal y deshacer.
4. **Recomendación:** la alternativa gratuita ($0) desde ahora y, si lo autorizas, pedir la API del CUP en paralelo. Vigilar solo lo que te importa: tus tarjetas y cuentas más unas 10 candidatas. No vigilar 142 tarjetas.

## Fuentes, una por una
| Fuente | Qué aporta | Formato | Frecuencia | Automatizable | Estado |
|---|---|---|---|---|---|
| Banxico, comparativo de tarjetas | Anualidad y CAT de 142 registros | 6 PDF | Semestral | Sí; N1 ya trae el extractor `tools/banxico.py` | [M] |
| **Banxico, API del CUP** | Tarjetas: límite, tasas, CAT, comisiones, requisitos, programa y valor de puntos, meses sin intereses, descuentos y preventas | API JSON con bitácora de cambios | Avisa la fecha de cada actualización | **Sí, con autorización y contrato** | [L] |
| Banxico, Comparador | Lo mismo para consulta; también cuentas de débito | Página y PDF | Lo que reportan los bancos | Consulta manual y PDF compartido. Su aviso autoriza reproducir y usar la información citando fuente, dirección y fecha | [L] |
| Banxico SIE | CETES, inflación, UDI, FIX, tasa objetivo | API con token gratuito | Diaria a quincenal | Sí | [L] |
| CNBV, Portafolio de Información | Capitalización (NICAP) y morosidad por SOFIPO | Tablero con exportación CSV | Mensual, con meses de rezago | Descarga manual, descrita por un tercero. No pude abrirla: su certificado de seguridad está incompleto y no me salto esa protección | [X][B] |
| CONDUSEF, tarjetas y Buró de Entidades | Comisiones, requisitos, beneficios, quejas | Página web | [NV] | Sin API pública encontrada. Las API de REDECO y REUNE son para instituciones, no para consulta | [X] |
| CONDUSEF, comparativos | Pagarés a un año de unas 8 instituciones frente a CETES; datos de su simulador del 10 de julio de 2026 | PDF | Parece mensual [E] | Posible, pero **no a ciegas:** el PDF trae valores superpuestos en el renglón de CETES | [M] |
| IPAB | Bancos cubiertos y límite de 400,000 UDI | Página | Rara vez cambia | Revisión semestral | [X] |
| Bancos, SOFIPOs y emisores | Recompensas, topes, tasas, vigencias | HTML y PDF | Sin aviso | Depende de cada aviso legal | [NV] por institución |
| API de finanzas abiertas (art. 76 Ley Fintech) | En la norma: productos, sucursales y cajeros | API | – | **No para una persona:** exige registro como solicitante. Los datos de clientes siguen sin reglas | [B] |

### Qué está permitido
- **Banxico:** permite reproducir y usar la información citando fuente, dirección y fecha [L]. INEGI también permite extraer, adaptar y publicar con crédito [L].
- **Bancos y emisores:** no hay una regla común. El aviso de Banco Plata prohíbe la "captación no autorizada" del sitio, e INVEX restringe explotar su contenido [X]. BBVA reserva la propiedad intelectual de su portal; no encontré una mención expresa a robots en su aviso, y su `robots.txt` no bloquea todo el sitio [L]. Eso no equivale a un permiso. No leí los de Banamex, Nu, Santander, Banorte ni HSBC.
- **Regla propuesta:** una institución entra al vigilante solo después de leer su aviso legal y su `robots.txt`. Una visita al mes por documento, sin iniciar sesión, sin saltar bloqueos y guardando solo el dato, un extracto corto y el enlace. Si lo prohíbe o no queda claro, se usa la ruta asistida: tú abres la página y compartes el PDF o la captura.
- **Nunca** se entra a tu banca en línea ni se piden contraseñas.

## La API del CUP en detalle
| Tema | Lo que dice Banxico [L] |
|---|---|
| Quién | Entidades o "la persona interesada", si es persona física |
| Cómo | Solicitud firmada con e.firma del SAT, por correo a la dirección que publica Banxico. Explica uso, responsable, contacto y desde qué URL o IP se conectará. Al aprobarse se firma un contrato |
| Para qué | Servicios al público, o análisis e investigación sin fines comerciales |
| Límites | 300 consultas al día, de lunes a viernes de 5 a.m. a 7 p.m., una tras otra |
| Guardar | **Obligatorio** guardar copia local y descargar solo lo que cambió |
| Citar | Fuente y fecha de obtención |
| Costo | No encontré ninguno publicado |

**Dudas antes de pedirla**
1. Exige conectarse siempre desde la URL o IP autorizada. Cloudflare y GitHub no dan una IP propia y fija en sus opciones gratuitas [NV]. Hay que preguntarlo; si se conecta desde otro lugar, cancelan el acceso.
2. "Análisis" encaja con tu uso personal. Si la app se ofreciera a otras personas aplicarían más obligaciones, como mostrar todos los productos.
3. Su último aviso es de 2019. No sé si siguen aprobando solicitudes ni cuánto tardan.
4. Calidad de los puntos: hay nombre, moneda, valor, forma de uso y comentarios. Las categorías y topes, si aparecen, estarían en el comentario de texto.

**Tu e.firma nunca se comparte conmigo.** Si autorizas, yo preparo el texto y tú lo revisas, firmas y envías.

## Tus propios documentos: el atajo más útil
Desde octubre de 2024 las tarjetas para personas físicas usan un **estado de cuenta estandarizado** por norma [X]. Eso hace viable leer con una sola plantilla:
- tasa de interés, CAT, límite, saldo, pago para no generar intereses, compras a meses, comisiones y anualidad cobrada;
- avisos sobre cambios al contrato, que el formato contempla [X].

No trae el programa de recompensas completo, pero sí lo que ninguna página pública puede darte: **tus** condiciones.

| Documento | Lectura | Privacidad |
|---|---|---|
| PDF con texto | En el teléfono, sin IA | No sale del dispositivo |
| Captura de pantalla | "Copiar texto" del iPhone; luego reglas o IA | Local si no se usa IA |
| Folleto público | IA con cita textual | Sin datos personales |
| Estado de cuenta con IA | Solo si la lectura local falla, después de tapar nombre, cuenta, domicilio y RFC | Requiere tu permiso cada vez |

La precisión con estados reales es [NV]. Habría que medirla con ejemplos ficticios de varios bancos.

## Diseño propuesto
1. **Vigilar.** El CUP como base si dan acceso; si no, el comparativo semestral. Encima, una lista de documentos oficiales con dirección, tipo y última huella.
2. **Detectar.** Primero la fecha que da el servidor; después la huella del texto limpio, sin menús ni fechas. Si no cambió, termina ahí sin costo.
3. **Proponer.** La IA llena la plantilla que N1 ya acepta. Cada dato lleva cita literal, página y fecha. Lo que no aparece queda vacío.
4. **Validar sin IA.** La cita existe en el documento, el número está en la cita, la unidad coincide, el rango es razonable y la vigencia no terminó. Un cambio grande exige segunda fuente.
5. **Aprobar.** Ves solo lo que cambió y a qué decisión afecta: "La recompensa de X bajó de 3% a 2%. Tu recomendación no cambia." Nada se guarda solo.
6. **Caducar.** Si una fuente deja de responder, el dato se marca vencido. No se renueva la fecha.

La IA no calcula ni recomienda; solo transcribe. Las instrucciones escondidas en una página se tratan como texto.

**Qué tendrías que hacer:** la primera vez, elegir tus tarjetas y confirmar sus condiciones. Después, aprobar cambios cuando existan y compartir un estado de cuenta si quieres actualizar lo tuyo.

## Tres alternativas
| | Ideal | Simplificada | Gratuita (recomendada para empezar) |
|---|---|---|---|
| Base de tarjetas | API del CUP | API del CUP | Comparativo semestral; PDF del Comparador cuando lo compartas |
| Vigilancia | Diaria en Cloudflare | Semanal en Cloudflare | Mensual con GitHub Actions |
| Interpretación | API de IA automática, dos lecturas independientes | API de IA solo cuando algo cambia | Reglas para Banxico; en lo demás copias el paquete ya preparado a tu Claude y pegas la respuesta |
| Cobertura | Tarjetas, cuentas y promociones de muchos emisores | Lo tuyo más unas 20 opciones | Lo tuyo más unas 10 |
| Tu intervención | Aprobar | Aprobar | Un copiar y pegar por cambio, y aprobar |
| Costo de IA al mes | Unos $35 a $45 MXN [E] | De menos de $1 a unos $10 MXN [E] | $0 |
| Clave | De IA, solo en Cloudflare | De IA, solo en Cloudflare | Ninguna |
| Riesgo | Más sitios que se rompen y más permisos por revisar | Medio | Bajo |

**Cómo salió el costo [E]:** 40 documentos al mes, 5,000 tokens de entrada y 1,000 de salida cada uno. Con Claude Haiku 5.5 ($0.10 y $0.50 USD por millón) son $0.04 USD; con Opus 5.6 ($4 y $20) son $1.60 USD, unos $32 MXN. Cuarenta búsquedas web agregan $0.40 USD, unos $8 MXN. Precios de la documentación del 10 de diciembre de 2026; confirmar antes de activar. Los tokens por documento son una suposición, y leer PDF como imagen consume más.

**GitHub Actions** es gratuito en repositorios públicos con equipos estándar, pero GitHub apaga las tareas programadas tras 60 días sin actividad [X]. Tres condiciones:
- publicar únicamente datos generales de productos, nunca cuáles tienes ni tus gastos;
- la lista vigilada tampoco debe revelar tus tarjetas: sería una lista general;
- la tarea propone en una rama; no publica. Requiere tu autorización, porque agrega un permiso de escritura automático.

## Revisión de N1
### Vigencia de las 142 tarjetas
- Son **142 registros y 95 nombres distintos**: una misma tarjeta aparece en varios segmentos [M]. La anualidad no varía entre segmentos del mismo nombre; el CAT puede variar.
- Datos al **30 de junio de 2026**: hoy tienen 180 días. N1 usa esa fecha y su límite es de 90 días, así que **las 142 se marcan como vencidas desde que se cargan** [M]. Es honesto, pero el aviso pierde utilidad: con una fuente semestral estaría encendido casi siempre.
- Los datos de diciembre de 2025 se comentaban en prensa en abril de 2026 [B]. Si se repite, los de diciembre de 2026 llegarían hacia la primavera de 2027 [E].
- La fuente deja fuera tarjetas con participación muy pequeña. No es todo el mercado.

**Mejoras para después, sin tocar N1 ahora:**
1. Límite propio para Banxico, atado a la siguiente publicación.
2. **Una fecha por dato, no por tarjeta.** Hoy hay una sola: capturar recompensas nuevas también "rejuvenece" una anualidad vieja.
3. Guardar la cita y la huella junto al enlace.
4. Mostrar 95 tarjetas y elegir el segmento, en vez de 142 renglones.

### El hallazgo documentado
Cuando dos bloques de dinero llenan juntos el tope de una misma cuenta, la ganancia combinada puede salir alta. En el caso ficticio revisado: $22,923.94 mostrados contra $22,000 reales, alrededor de 4%. **Afecta el monto, no los límites de seguro.** Podría importar si la ganancia quedara muy cerca de tu mínimo para cambiar.
Solución propuesta: sumar primero el saldo de todos los bloques por cuenta, calcular el rendimiento una vez y repartirlo en proporción. Es un cambio pequeño con prueba propia. **No bloquea tu revisión.** Recomiendo corregirlo antes de publicar o publicar con el límite a la vista; tú decides.

### Otras limitaciones, por importancia
| Limitación | Efecto | Qué la resuelve |
|---|---|---|
| Topes por fecha de corte y redondeo de puntos | Diferencias pequeñas, mayores cerca del tope | Fecha de corte y regla de redondeo del folleto |
| Gasto para evitar anualidad cuenta todas las compras | Puede dar por cumplida una condición que no lo está | Exclusiones por tarjeta |
| Una categoría va a una sola tarjeta | No propone repartir para aprovechar dos topes | Decisión de diseño: más ganancia contra más complicación |
| Más de tres tarjetas, sin probar todas las combinaciones | Puede no hallar la mejor | Aceptable; ya se avisa |
| Aprobación, línea y efecto en Buró | No se puede prometer | Solo el emisor lo sabe |

### Qué falta para recomendar de verdad un cambio
**Del producto, con fuente y fecha**
1. Recompensa normal y por categoría, y a qué giros corresponde cada una.
2. Topes, período, exclusiones y si las compras a meses acumulan.
3. Valor real del punto según el canje, mínimo y caducidad.
4. Si la anualidad lleva IVA y qué la elimina.
5. Vigencia de la promoción y condiciones después.
6. Requisitos y tasa de interés.

**Tuyo, solo en tus dispositivos**
1. Condiciones reales de tu tarjeta actual. **Es lo primero: sin ellas no hay contra qué comparar.**
2. Doce meses de gasto por categoría, o al menos meses representativos.
3. Si pagas siempre el total. Con intereses, ninguna recompensa compensa.
4. Qué beneficios usarías de todas formas.
5. La ganancia mínima anual que justifica el trámite.

**La API del CUP cubriría** los puntos 4 y 6 y parte del 1 y 3. Categorías, topes, exclusiones y vigencias seguirían saliendo del folleto.

Con el catálogo actual N1 puede comparar **costos**, no decir "cámbiate". Cuando falta algo responde "Falta información para comparar con justicia", y es la respuesta correcta.

## Orden sugerido
0. Decidir si se solicita la API del CUP. Es lo único que depende de terceros y conviene empezar pronto.
1. Lector del estado de cuenta estandarizado, con ejemplos ficticios.
2. Fecha y cita por dato.
3. Vigilante gratuito con Banxico y cinco emisores cuyo aviso legal lo permita.
4. Medir un mes: cambios detectados, falsos avisos y minutos tuyos.
5. Solo entonces decidir si vale pagar IA.
