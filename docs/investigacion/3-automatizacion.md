# Automatización del catálogo: decisión, borrador y alternativa que ya funciona

27 de diciembre de 2026. Marcas: [M] medido, [L] leído en la fuente, [X] extracto en un buscador, [B] tercero, [E] estimación, [NV] no verificado. Continúa los documentos 1 y 2.

## ¿Vale la pena pedir la API del comparador de Banxico?
**Hoy no como pieza principal. Sí como consulta sin compromiso: primero preguntar, luego decidir si firmar.**

| Punto | Qué encontré |
|---|---|
| Qué daría | Costos oficiales más recientes que el comparativo semestral, nombre y valor del punto, meses sin intereses y descuentos [L] |
| Qué no daría | Porcentaje por categoría, topes ni exclusiones como datos separados. Tampoco cuentas de ahorro ni SOFIPOs [L] |
| Efecto en Norte | Mejora la mitad de costos. **La recomendación seguiría necesitando el folleto del banco** |
| Costo | No encontré ninguno publicado |
| Trámite | Solicitud firmada con e.firma y, si aprueban, contrato [L] |
| Uso personal | Se admite "análisis o investigación" sin modelo de negocio [L]. No sé si aprueban a una persona para uso propio [NV] |
| Trabajo continuo | Consultar en horario hábil, cuidar claves, avisar cambios de uso [L] |
| Vigencia del programa | Su último aviso es de 2019 [L]. No sé si siguen aprobando [NV] |

### Compatibilidad con Cloudflare gratuito
**Probablemente no, tal como está escrita la regla.** Banxico cancela el acceso si una consulta llega desde una dirección distinta a la autorizada [L]. En los foros de Cloudflare se indica que las direcciones de salida de Workers no se publican ni son fijas, y que una propia requiere el plan Enterprise [B].

Queda una duda útil: la solicitud acepta **una URL** cuando el acceso es "desde una aplicación o sitio" [L]. No explica cómo la comprueban. Por eso el borrador lo pregunta antes de comprometerte a nada.

## Borrador 1: pregunta previa
Recomiendo mandar solo esto primero. No lleva e.firma ni datos fiscales. Destinatario que publica Banxico: `soporte_api@banxico.org.mx` para dudas técnicas. **No se ha enviado.**

> **Asunto:** Consulta sobre requisitos de acceso a la API del CUP
>
> Buen día:
>
> Soy una persona física y evalúo solicitar acceso a la API del comparador de créditos para análisis personal, sin fines comerciales y sin ofrecer un servicio al público. Antes de presentar la solicitud quisiera confirmar:
>
> 1. ¿El programa de acceso sigue vigente y recibe solicitudes de personas físicas para análisis propio?
> 2. Mi aplicación corre en un servicio en la nube sin dirección IP fija. ¿Basta con registrar la URL? ¿Cómo se valida el origen?
> 3. ¿El acceso tiene algún costo, vigencia o renovación?
> 4. ¿Cuánto tarda, en promedio, la resolución?
>
> Gracias.
>
> [Nombre]
> [Teléfono de contacto]

## Borrador 2: solicitud formal
Solo si la respuesta anterior es favorable. Se firma con e.firma y se envía a `api_cup@banxico.org.mx`. Los corchetes los llenas tú, fuera del chat. **No se ha enviado.**

> **Solicitud de acceso a la API del CUP**
>
> **Nombre del servicio:** No aplica. El uso es para fines de análisis y no para ofrecer un servicio al público.
>
> **Descripción del uso:** Análisis personal para comparar el costo total de tarjetas de crédito y entender cuál conviene según hábitos de gasto propios. La información se usará así:
> - se consultará primero el servicio de estatus y se descargarán solo las tablas y catálogos que hayan cambiado;
> - se guardará una copia local, de modo que las comparaciones no generen consultas al Banco de México;
> - las consultas serán secuenciales, dentro del horario y la cuota establecidos;
> - se mostrará el CAT, la tasa de interés y las comisiones junto a cualquier otro dato, citando como fuente al Banco de México y la fecha de obtención;
> - los identificadores se guardarán cifrados y no se compartirán.
>
> No se redistribuirá la información ni se enviarán datos personales a través de la API.
>
> **Contribución al objetivo de política pública:** facilitar que un usuario de servicios financieros compare costos y tome decisiones informadas sobre su crédito.
>
> **Modelo de negocio:** No aplica. No hay fines comerciales, publicidad ni acuerdos con instituciones financieras.
>
> **Contacto:** Una misma persona cumple los roles de responsable del uso de la API y responsable del uso de la información.
> Nombre completo: [ ]
> Teléfono: [ ]
> Correo electrónico: [ ]
>
> **URL o dirección IP de acceso:** [definir según la respuesta a la consulta previa]
>
> [Firma electrónica avanzada]

**Antes de firmar:** si algún día otra persona usa la app, el uso deja de ser personal y hay que avisar a Banxico. Aplicarían más reglas, como mostrar todos los productos y ordenarlos por CAT.

## La alternativa que no depende de nadie: el vigilante
Ya funciona en la rama `automatizacion-catalogo` (`tools/vigilante.mjs`). **No está programado ni conectado.**

1. **Pregunta** a cada documento oficial si cambió. Si el servidor dice que no, termina.
2. Si no puede decirlo, compara el archivo y luego su texto, sin menús ni marcas de tiempo.
3. **Solo si cambió, trabaja.** El comparativo de Banxico se lee completo sin IA y se comprueba contra el propio PDF. De otros documentos prepara un paquete listo para interpretarse.
4. **Comprueba sin IA** cada dato: la cita debe existir en el documento y el número debe estar en la cita. Lo que no cumple se quita. No puede saber si una cita verdadera se interpretó mal; por eso apruebas tú.
5. Deja una propuesta con las diferencias. **No modifica el catálogo.**

Si una fuente falla, lo anota y conserva el dato con su fecha. Nunca cuenta una caída como "sin cambios".

### Medido con los seis documentos reales de Banxico
| | Primera vuelta | Segunda vuelta |
|---|---|---|
| Descargado | 1.5 MB | **0 bytes** |
| Resultado | 142 tarjetas, idénticas a las de N1 | 6 de 6 sin cambio |
| Tiempo | 12 s, casi todo pausa de cortesía | 11 s |

### Cuándo habrá datos nuevos
La edición de junio de 2026 se subió el **17 de septiembre de 2026** [M]: 79 días después de la fecha de sus datos. Con el límite de 90 días, **el comparativo solo está vigente unos 11 días por semestre**. Por eso N1 lo trata como consulta histórica: sirve para descubrir tarjetas y tener una referencia, y la anualidad se confirma con el banco. Esto corrige mi estimación anterior: si se repite el patrón, la edición de diciembre saldría hacia marzo de 2027 [E].

## Quién interpreta los folletos
| Opción | Qué harías tú | Costo adicional | Falta |
|---|---|---|---|
| **A. Tarea mensual de Claude** (recomendada) | Aprobar los cambios | $0; usa tu plan actual y cuenta en sus límites | Tu autorización para programarla |
| B. Paquete que copias a Claude | Copiar, pegar y aprobar | $0 | Nada |
| C. API de IA en Cloudflare | Aprobar | De menos de $1 a unos $10 MXN al mes [E] | N2, una clave y tu autorización |

**A** es la que mejor cumple "que Norte haga el trabajo": Claude corre el vigilante, lee lo que cambió, llena la plantilla, pasa la comprobación y deja la propuesta en una rama. Si nada cambió, no hace nada más.

**Lo que tú haces:** la primera vez, elegir tus tarjetas y confirmar las condiciones propuestas. Después, aprobar cuando algo cambie. Qué tarjetas tienes se queda en tu dispositivo: la lista vigilada es general y pública.

## Antes de ampliar la lista
- Hoy solo vigila Banxico. Cada banco entra después de leer su aviso legal y su `robots.txt`. BBVA no lo prohíbe expresamente, pero tampoco lo autoriza; Banco Plata e INVEX lo restringen.
- Si un banco no lo permite, abres tú el folleto y compartes el PDF. El resto del proceso es igual.
- Empezaría con cinco emisores y mediría un mes: cambios reales, falsos avisos y minutos tuyos.

## Pruebas
`tests/vigilante.test.mjs`: 7 pruebas con un servidor local. Cubren cambio real, cambio solo cosmético, caída, bloqueo, página vacía, datos inventados y compatibilidad con la carga de N1.

**Límites:** si Banxico cambia el diseño del PDF, el lector se detiene y avisa en vez de adivinar. No se ha probado con folletos reales de bancos.

## Fuentes
- [Comparador de Banxico, API para desarrolladores](https://comparador.banxico.org.mx/)
- [Comparativo de tarjetas de Banxico](https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp)
- [Foro de Cloudflare: una sola dirección de salida](https://community.cloudflare.com/t/calling-an-external-rest-api-from-a-single-ip/893702)
- [Foro de Cloudflare: direcciones de salida de Workers](https://community.cloudflare.com/t/what-are-cf-worker-egress-ip-ranges/911150)
