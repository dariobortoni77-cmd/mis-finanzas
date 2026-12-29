# Guía: conectar los proveedores gratuitos después de N2

29 de diciembre de 2026. **Nada está conectado.** Reúne `proveedores-condiciones.md` (condiciones y fuentes), `norte-conectar-proveedores.md` (orden técnico) y `automatizacion-futura.md`. Si algo se contradice, manda esta guía.

## Cuentas que necesitas crear

| Cuenta | ¿Hace falta? | Qué te piden | Qué te dan | Para qué |
|---|---|---|---|---|
| [Banxico](https://www.banxico.org.mx/SieAPIRest/service/v1/token) | **Sí, la primera** | Pedir un token gratuito en su página | Token de lectura | Dólar FIX, CETES, tasa objetivo, inflación |
| [Massive](https://massive.com/pricing), plan gratuito | Sí | Registro con correo | Clave de lectura | Cierre de VOO y NVIDIA en Estados Unidos, dividendos y splits |
| SEC | No se crea cuenta | – | – | Estados financieros de Estados Unidos |
| [EODHD](https://eodhd.com) | Después, solo si quieres el precio del SIC en pesos | Registro con correo | Clave de lectura, 20 consultas al día | VOO.MX y NVDA.MX |
| INEGI | No: solo si Banxico falla con la inflación | Token gratuito | Token | Inflación |
| GitHub | Ya la tienes | – | Repositorio privado nuevo y dos permisos solo para él | Mover los datos |
| Cloudflare | Ya la tienes | – | Permiso temporal, se revoca el mismo día | Ejecutar el servicio |

**No necesitas:** tarjeta, dominio, plan de pago, clave general de GitHub, ni cuentas en BMV, Nu, Banorte o GBM para esto.

Si una página pide tarjeta o periodo de prueba, detente: no es el plan que buscamos. No escribas claves en el chat, en notas compartidas ni en el repositorio.

## Limitaciones

| Tema | Limitación |
|---|---|
| Frescura | Cierre del día anterior. No hay precios en vivo gratis |
| Historia | Massive 2 años, EODHD 1 año |
| Borrado | Al terminar con Massive hay que borrar sus precios en 30 días (90 los respaldos automáticos) |
| Uso | Massive y EODHD: solo personal; no mostrar ni compartir los precios |
| SIC | Sin EODHD, es una estimación: precio de Estados Unidos por dólar FIX |
| Nu, Banorte, GBM | Sin conexión para clientes encontrada: archivo o saldo escrito por ti |
| Impuesto retenido de dividendos | Solo en tu estado de cuenta |

## Orden, cuando N2 termine y tú lo autorices

1. Revisar el resultado de N2 (5 de enero) y la prueba de avisos del iPhone.
2. Crear Banxico y Massive. Una sola consulta con cada uno para confirmar formato y horario.
3. Agregar a Norte el borrado por proveedor. **Debe estar antes de guardar el primer precio de Massive.**
4. Crear el repositorio privado y los dos permisos.
5. Publicar el servicio sin dirección pública y revocar el permiso de Cloudflare ese día.
6. Tres días con Banxico y Estados Unidos, sin avisos, comparando contra otra fuente.
7. Una semana con avisos. Después, y solo si lo quieres, EODHD.

Tu tiempo: unos 30 minutos en total **[E]**. Costo: $0.

## Qué se puede completar sin esperar a Cloudflare

Comprobado el 28 de diciembre con la candidata 2.3 (e0d3dae): las 14 pruebas de las piezas del dispositivo pasan sobre ella.

| Parte | ¿Necesita Cloudflare? | Estado |
|---|---|---|
| Reporte al abrir Norte: qué vence, qué pagar, qué revisar | No | Hecho y probado con datos ficticios. Falta ponerlo en la app |
| Centro de avisos dentro de Norte, sincronizado | No | Igual |
| Fechas de pago al Calendario del iPhone, que avisa con Norte cerrada | No | Igual. Hay que volver a exportar si cambia una fecha |
| Recordatorio a una hora fija para abrir Norte, con Atajos | No | Diseño; se arma en tu iPhone |
| Captura de gastos con Atajos | No | Hecho en Norte; falta tu prueba |
| Agenda de trabajos y vigilancia de documentos oficiales | No para decidir; sí algo que la despierte | Hecho y apagado. Las fuentes siguen "por revisar" |
| Dólar, CETES e inflación leídos directamente por Norte desde Banxico | **Quizá no** | Medido: responde a un navegador sin clave. Con una clave inventada lo bloqueó, así que falta probar con tu token |
| Precios de Estados Unidos desde el navegador | Sin comprobar | Massive no se probó. EODHD bloqueó la lectura desde el navegador con una clave inventada |
| SEC desde el navegador | Necesita un intermediario | [No permite lectura directa](https://www.sec.gov/edgar/sec-api-documentation) (buscador) |
| Avisos inmediatos con Norte cerrada | **Sí**, Cloudflare u otro servidor | Espera a N2 |

**Alternativa si N2 no convence:** las tareas programadas de GitHub (Actions). [2,000 minutos gratis al mes](https://docs.github.com/en/billing/concepts/product-billing/github-actions) en repositorios privados (buscador). Guardaría las claves en GitHub y es menos puntual; serviría para precios una vez al día, no para avisos a una hora exacta. No está construida.

**Recomendación:** después de la 2.3, conectar primero el reporte al abrir y el calendario. No dependen de nadie, no cuestan y cubren los vencimientos. Los precios y avisos inmediatos esperan a N2.
