# Fase 3A · Validación de infraestructura e inteligencia financiera

26 de diciembre de 2026. La aplicación (versión 1.8) no fue modificada. Todos los ejemplos con montos son ficticios.

**Etiquetas:** **[Leído]** documento oficial abierto completo o en la sección citada · **[Medido]** prueba real en mi equipo con el simulador oficial de Cloudflare · **[Estimado]** cálculo a partir de mediciones · **[Pendiente]** sin confirmar.

Tipo de cambio usado: 19.96 MXN/USD.

---

## 0. Respuestas cortas

1. **Massive sí sirve para nuestro uso personal**, según sus términos vigentes para individuos. La restricción sobre "investment strategy" que encontraron existe hoy en sus términos **para empresas**, no en los de individuos.
2. **La arquitectura funciona en el simulador**: 26 comprobaciones con 1,500 empresas y 21 con 4,000 (sin las de la SEC), cero fallas en la versión final.
3. **Queda una sola duda técnica importante:** si Cloudflare real respeta los 10 milisegundos de CPU. Estimo entre 5 y 6. Solo se resuelve con una cuenta gratuita.
4. **No hace falta migrar la app** para probar ni para usar cotizaciones. Conviene hacerlo más adelante, antes de activar notificaciones.
5. **Lo más útil puede empezar ya y no necesita proveedores ni cuentas:** administración de rendimientos y optimizador de capital mexicano.

### Correcciones a mi informe anterior

| Dije | Lo correcto |
|---|---|
| Massive entrega el cierre después de medianoche | Desde las **8:15 PM de Nueva York** del mismo día [Leído]. Permite un reporte nocturno con el cierre de hoy |
| Tiingo servía para historia larga | Su plan gratuito **prohíbe guardar datos y resultados**. Descartado |
| El radar leería ~378,000 filas | Mi primera consulta leía unas 8 veces más que sus datos. La rediseñé: **396,067** filas [Medido] |
| Migrar primero de dominio | No es necesario para empezar |
| Comparar contra un índice propio de pesos iguales | Massive prohíbe crear índices o referencias con sus datos. Se usará un ETF del S&P 500 |

---

## 1. Proveedores validados

### 1.1 Massive, plan gratuito para individuos

Leí completos los [términos de datos](https://massive.com/legal/market-data-terms-of-service) (3-nov-2026) y revisé las secciones de licencia, conducta y servicios de terceros de los [términos para individuos](https://massive.com/legal/individuals-terms-of-service) (24-nov-2026).

**Sobre la sección 5.** Busqué "non-display" en ambos: no aparece. La sección 5 vigente no menciona estrategias de inversión. La frase sobre crear una "investment strategy" sin licencia aparece en los [términos para empresas](https://massive.com/legal/businesses-terms-of-service). Es posible que ustedes vieran esos, o una versión anterior: los actuales tienen menos de dos meses. No pude comprobar cuál.

La base del permiso es la sección 1, que incluye "your own research, analysis and investment activities, using any software, tools or methods you choose".

| Uso | ¿Permitido? | Base |
|---|---|---|
| Consultar precios personales | **Sí, expreso** | §1 |
| Visualizar cotizaciones | **Sí**, solo para ti | §1, §5(c) |
| Guardar históricos en privado | **Sí, expreso**: "download, store and use" | §1. Al terminar la licencia, borrar en 30 días (§8) |
| Procesar automáticamente | **Sí**: cualquier software y aplicaciones personales | §1; individuos §2 |
| Calcular indicadores | **Sí** | §1 |
| Filtrar miles de empresas | **Sí**, respetando 5 solicitudes por minuto | §1; individuos §6.1(o) |
| Radar de oportunidades | **Sí**, privado. Cubierto como investigación propia; no se nombra | §1 |
| Análisis derivados | **Sí**, y puedes conservarlos si no permiten reconstruir los precios | §5(c), §8 |
| Usar IA | **Sí**, si procesa solo en tu nombre. **No** entrenar modelos ni dejar que el proveedor use los datos | §5(g); individuos §7 |
| Simulaciones históricas | **Sí** como investigación; no se nombra. Solo hay 2 años | §1 |
| Compartir, publicar, crear índices | **No** | §5(c), §5(d) |
| Evaluar tu negocio con estos datos | **No**: uso no empresarial | §1 |

Consecuencias de diseño:

- Los datos viven en una base privada; nunca en un repositorio ni página pública.
- El análisis de negocios usará otras fuentes.
- A la IA solo se le enviarán indicadores calculados, y solo a servicios que no entrenen con ellos.
- Guardaremos copia fechada de los términos. Massive puede cambiarlos.
- **Recomendado antes de depender de él:** pedir confirmación escrita a su soporte. Texto sugerido, sin datos personales:

> I use the free Stocks Basic plan as an individual, non-professional user. May I store daily bars in my own private database, compute indicators, automatically screen US stocks and run paper-trading simulations, for my own use only, with no redistribution?

Esto es mi lectura de los contratos, no asesoría legal.

### 1.2 Decisión por proveedor

| Proveedor | Qué dicen sus términos | Decisión |
|---|---|---|
| **Massive Basic** | Ver arriba | **Aprobado**: precios, radar, simulación |
| **EODHD** | El más claro: su [guía de uso personal](https://eodhd.com/help/personal-use) autoriza por nombre filtros, rankings, simulaciones y portafolio virtual. Gratis: 20 consultas/día y 1 año. IA: no la menciona en lo que leí | **Aprobado como plan B de pago**: $19.99 USD |
| **Finnhub** | Uso personal; borrar al terminar; prohíbe compartir incluso resultados derivados. No dice nada sobre IA ni almacenamiento | **Ambiguo**: solo calendario, sin IA, si hace falta |
| **Alpaca** | Permite uso personal, pero exige declarar cada uso automatizado y limita la IA que retenga datos | **En reserva** |
| **Twelve Data** | El uso automatizado depende del plan; su página lo destaca en el de $999 USD | **Descartado** |
| **Tiingo gratis** | Prohíbe guardar datos y resultados | **Descartado** |
| **FMP** | Prohíbe formar una base propia; permite IA personal | **Descartado** |
| **Alpha Vantage** | Uso personal; 25 consultas/día | **Descartado** por capacidad |
| **DataBursatil** | Sus propios términos dicen que los datos son educativos y no para decisiones de inversión | **Descartado** |
| **gold-api.com** | Permite uso libre, incluso comercial; sin garantía de exactitud | **Aprobado con cautela**, solo referencia de oro y plata |
| **SEC EDGAR** | La API respondió bien. Su sitio web rechazó mis lecturas y no insistí | **Aprobado técnicamente**; releer su política de acceso en un navegador |
| **Banxico** | El servicio responde; la página de términos remite a un dominio que no pude abrir | **Aprobado con pendiente**: leer aviso legal al pedir el token |
| **CoinGecko** | Su página bloquea lecturas automáticas | **Pendiente**: no usar hasta leerla |

### 1.3 Un proveedor por finalidad

| Finalidad | Fuente |
|---|---|
| Precios, radar y simulación | Massive |
| Estados financieros | SEC |
| Tipo de cambio, CETES, UDIS, tasa objetivo | Banxico |
| Texto para IA | Documentos de la SEC e indicadores propios |
| Tasas de cajitas y bancos | Captura manual con enlace y fecha |

El código tendrá una sola entrada de precios. Cambiar de proveedor implicará tocar una pieza, no el sistema.

---

## 2. Prueba de concepto

Código en `poc/fase3a/`, sin relación con la aplicación.

**Qué es real y qué no**

| Elemento | Condición |
|---|---|
| Motor de ejecución (workerd) y base D1 | Reales, versión local oficial |
| Cálculos, fallas y tiempos | Medidos en mi equipo |
| Precios de acciones | **Sintéticos**, con el mismo formato del proveedor: 11,500 símbolos inventados |
| Datos contables | **Reales y públicos** de la SEC, 2025 |
| Límites de Cloudflare | Leídos de su documentación, **no aplicados** por el simulador |

### 2.1 Resultados medidos

| Medición | 1,500 empresas | 4,000 empresas |
|---|---|---|
| Historia cargada | 504 sesiones | 256 sesiones |
| Cargar el cierre del día en la base | 43 ms | 77 ms |
| Radar: medias, momentum, volatilidad, ranking | 117 ms | 306 ms |
| Filas leídas por día (carga + radar) | 415,071 | 1,087,706 |
| Filas escritas por día | 3,028 | 8,053 |
| Tamaño de la base | 39.7 MB | 53.3 MB |
| Paquete para el iPhone, comprimido | 11.5 KB | 29 KB |

Con datos reales de la SEC: 26,410 datos contables guardados y un filtro de calidad sobre 5,081 empresas en 8 ms. Dejó 207. Es una prueba de velocidad, no una lista recomendada.

### 2.2 CPU del Worker: la duda principal

El límite gratuito es [10 ms por ejecución](https://developers.cloudflare.com/workers/platform/limits/) y la espera por la base no cuenta [Leído].

| Trabajo del Worker, sin la base | CPU [Medido, descontando la base de comparación] |
|---|---|
| Recibir y entregar el archivo diario (1.3 MB) | **4 a 6 ms** |
| Interpretarlo en el Worker, alternativa descartada | 5 a 7 ms |
| Cifrar y firmar un aviso push | menos de 1 ms |

Cabe, pero **sin holgura cómoda**: el equipo de Cloudflare puede ser más lento que el mío y el archivo real puede pesar más. No doy este punto por aprobado hasta medirlo allá. Si no cabe: plan de $5 USD, o calcular en el propio iPhone.

### 2.3 Consumo contra el plan gratuito

| Recurso | Uso diario, 1,500 empresas | Límite | Uso |
|---|---|---|---|
| Filas leídas | ~0.42 millones | 5 millones | 8% |
| Filas escritas | ~3,030 | 100,000 | 3% |
| Almacenamiento, 2 años | 40 MB | 500 MB por base | 8% |
| Solicitudes al Worker | menos de 100 [Estimado] | 100,000 | menos de 1% |
| Solicitudes a proveedores | menos de 10 [Estimado] | 5 por minuto (Massive) | bajo |
| Tareas programadas | 3 a 4 | 5 por cuenta | justo |

**Margen de crecimiento:** 4,000 empresas usarían 22% de las lecturas y 8% de las escrituras diarias. Dos años ocuparían unos 105 MB [Estimado].

**Dos cuellos de botella puntuales:**

- La carga inicial de 2 años son 760,000 escrituras: **8 días o más** en el plan gratuito, repartida.
- Los datos contables suman ~5,000 filas por concepto: conviene distribuirlos entre varios días cada trimestre.

### 2.4 Robustez comprobada

- Proveedor caído, acceso rechazado, respuesta cortada o incompleta: no se guarda nada y queda registrado.
- Fallo pasajero: reintenta y se recupera. Día festivo: no es error. Repetir una carga: no duplica.
- Precio absurdo: queda apartado y no se usa.
- Mercado sin oportunidades: devuelve **cero candidatas**.
- Sin llave no hay acceso, y el servicio no ofrece a la app ninguna vía para enviar datos.
- SQL y un cálculo independiente en JavaScript coinciden.

### 2.5 Tareas programadas y avisos

- La tarea programada corrió en el simulador y eligió la sesión correcta. Una sola hora, 01:30 UTC (**7:30 PM en Ciudad de México**), sirve todo el año.
- El aviso se cifró correctamente: una librería independiente lo descifró y la firma es válida.
- **No probado:** la entrega a un iPhone real. Requiere una página publicada y tu permiso en el teléfono.

### 2.6 Lo que falta para medir en Cloudflare real

Nada se publicó. Si lo autorizas:

1. Entra a `dash.cloudflare.com/sign-up` y crea una cuenta con correo y contraseña. Elige el plan **Free**.
2. Activa la verificación en dos pasos.
3. Si en algún momento pide tarjeta, **detente y avísame**.
4. Me confirmas "cuenta lista". Yo te pediré un permiso limitado mediante un formulario seguro, nunca en el chat.
5. Subo una versión sin rutas de prueba, con datos sintéticos y una dirección temporal; mido varios días y la borro si no la quieres.

No hace falta crear todavía la cuenta de Massive ni el token de Banxico.

---

## 3. Migración: comparación

| Criterio | A: GitHub Pages + Cloudflare aparte | B: todo en Cloudflare |
|---|---|---|
| Seguridad | Buena. Riesgo si publicas otro proyecto en tu GitHub Pages: comparten almacenamiento | **Mejor**: origen propio |
| Privacidad | Igual: el servicio nunca recibe tu cartera | Igual |
| Costo | $0 | $0 |
| Mantenimiento | Dos lugares | Uno, tras mudarse |
| Aislamiento del dominio | Compartido con tus otros proyectos | **Propio** |
| Face ID | **Sin cambios** | Hay que registrarlo de nuevo: está ligado a la dirección |
| Sincronización actual | **Sin cambios** | Funciona igual; hay que volver a conectarla en cada dispositivo |
| Notificaciones | Posibles | Posibles. Mudarse después obliga a reactivarlas |
| Recuperación de datos | **Sin riesgo** | Bajo riesgo, con respaldo verificado antes |
| Facilidad de actualización | Como hoy | Similar |
| Dependencia | **Repartida**: si Cloudflare falla, la app sigue | Concentrada |

**¿Necesitamos migrar para empezar? No.** El sistema financiero se prueba solo. Para conectarlo bastará autorizar **una** dirección nueva en la política de seguridad de la app.

**Recomendación:** opción A ahora. Reconsiderar B justo antes de activar notificaciones, o antes si publicas otro proyecto en tu GitHub Pages.

---

## 4. Arquitectura recomendada

```mermaid
flowchart LR
  M[Massive] & S[SEC] & B[Banxico] --> W[Worker programado]
  W --> D[(D1: solo datos públicos)]
  D --> R[Radar y portafolio virtual en SQL]
  R --> P[Paquete completo, con llave]
  P --> A[App actual en GitHub Pages]
  V[(Bóveda cifrada)] <--> A
  A --> C[En tu iPhone: rendimientos, optimizador,<br/>riesgo, cantidades y reportes]
```

- El servidor propone **sobre el mercado**. El iPhone decide **sobre tu dinero**: cantidades, riesgo y efecto en tu patrimonio se calculan ahí.
- La app siempre descarga el paquete completo, así el servidor no sabe qué acciones tienes.
- Rendimientos y optimizador no dependen del servidor.

---

## 5. Costos

| Opción | USD al mes | MXN al mes | Qué aporta |
|---|---|---|---|
| **Base recomendada** | 0 | 0 | Todo lo de este documento, con IA gratuita |
| IA de mayor calidad | ~0.66 | ~13 | Mejor lectura de documentos. Compra inicial de $5 USD |
| Workers de pago | 5 | ~100 | Solo si los 10 ms no alcanzan |
| EODHD | 19.99 | ~399 | Más de 30 años de historia y licencia muy explícita |
| Massive Starter | 29 | ~579 | 5 años y 15 min de retraso |

Ningún pago se justifica hoy. El primero que evaluaría es Workers, y solo si falla la medición real.

---

## 6. Nuevas funciones: diseño

### 6.1 Administración de rendimientos (prioridad 1)

**Regla central:** estas categorías son **etiquetas sobre el mismo dinero**. Nunca se suman al patrimonio.

| Concepto | Definición | ¿Ya existe en la app? |
|---|---|---|
| Capital original | Lo que había al empezar | Sí |
| Capital adicional | Aportaciones posteriores | Sí |
| Ganancia realizada / no realizada | Ventas contra costo / valor contra costo | Sí |
| Rendimiento histórico | Intereses, dividendos y ganancias, solo desde datos conocidos | Parcial |
| Reinvertido | Rendimiento que decidiste dejar trabajando | Nuevo |
| Disponible para distribuir | Resultado del cálculo siguiente | Nuevo; hoy hay un "retirable" más simple |
| Reservado para disfrutar | Apartado por ti, aún no gastado | Nuevo |
| Retirado | Rendimiento que ya salió | Sí |
| Capital protegido | Monto que decidiste no tocar | Nuevo |

**Cálculo mensual, sin porcentajes arbitrarios**

1. Valor actual − capital aportado, **ajustado por inflación con UDIS desde cada fecha**.
2. Menos pérdidas pendientes de recuperar, impuestos estimados y comisiones de venta.
3. Menos lo ya reservado y el capital protegido adicional.
4. El resultado se topa con **efectivo líquido y ganancias realizadas**. Lo no realizado se muestra aparte: vender para gastarlo es otra decisión.
5. Si hay capital desconocido, no calcula el histórico. Solo usa lo ganado desde la fecha conocida.

*Ejemplo ficticio:* aportaste $100,000 y hoy vale $112,000. Inflación: $4,000. Impuestos y comisiones: $900. Ganancia no realizada: $5,000. **Disponible: $2,100**, no $12,000.

**Cuánto reinvertir y cuánto disfrutar.** El sistema no fija un porcentaje; muestra un rango:

- **Mínimo a reinvertir:** lo necesario para que tus metas sigan en fecha.
- **Máximo a disfrutar:** el resto. Puede ser cero, y lo dirá.
- **Efecto de cada opción:** "disfrutar $1,500 retrasa tu meta 9 días". Tú eliges y queda registrado.

### 6.2 Optimizador de capital mexicano (prioridad 1)

Compara alternativas por el **dinero que realmente recibes**, no por la tasa anunciada:

> ganancia neta = tasa sobre el monto que sí la recibe − retención − costo de no tener el dinero disponible; después, comparar contra inflación.

| Dato por alternativa | Ejemplo |
|---|---|
| Tasa, fecha y enlace oficial | Vence a los 30 días si no se confirma |
| Tope y tasa del excedente | 15% hasta $25,000; luego 0% |
| Requisitos y vigencia de la promoción | Gasto mínimo, nómina, fecha final |
| Liquidez y plazo | Inmediata, 28 días |
| Protección | Banco (IPAB), SOFIPO (PROSOFIPO, mucho menor), gobierno |

- Reparte un monto entre opciones respetando topes, liquidez mínima y protección. La app ya tiene una base para esto.
- Avisa si un cambio mejora tan poco que no vale el esfuerzo.
- Cetesdirecto declara montos desde $100 y sin comisiones [Leído](https://www.cetesdirecto.com/sites/portal/inicio).
- Las tasas de cajitas se capturan a mano: no hallé una fuente oficial automática.

### 6.3 Propuestas de inversión

Cada propuesta contiene: estado, razones con fuente, condición para actuar, qué la invalida, cantidad a evaluar, riesgo y efecto en tu patrimonio. Nunca hay botón de operar.

| Estado | Condición |
|---|---|
| Investigar | Pasa el radar |
| Considerar comprar | Además: tesis escrita, valuación razonable, y cabe en tus límites |
| Mantener | La tesis sigue vigente. **Estado por omisión** |
| Considerar reducir o vender | Tesis invalidada, concentración excesiva o alternativa claramente mejor. No basta una caída de precio |

**Cantidad a evaluar:** el menor de tres topes: efectivo que no necesitas pronto, límite de concentración (contando lo que ya tienes dentro de ETFs) y pérdida máxima tolerable. **Tú defines esos límites**; sin ellos no propone montos.

| Horizonte | Tratamiento |
|---|---|
| Largo plazo | Prioridad |
| Mediano y swing | Complemento, con límite separado. El cierre diario basta |
| Intradía | Solo simulación. El plan gratuito incluye barras por minuto, disponibles esa noche: permite estudiar el pasado, no operar en vivo |

### 6.4 Portafolio virtual autónomo

Decide solo con reglas fijas y entra al precio de **apertura siguiente**, con comisiones y tipo de cambio. Largo plazo, swing e intradía llevan cuentas separadas. Se compara con un ETF del S&P 500 y con CETES. Registra también lo rechazado y los días sin operaciones.

### 6.5 Reportes

| | Mañana | Noche |
|---|---|---|
| Hora sugerida | 7:00 AM | 8:00 PM |
| Contenido | Máximo 3 oportunidades, eventos, seguimiento y una prioridad | Resultado del día, ahorro, efecto cambiario, patrimonio, gastos y un acontecimiento |

- Cada sección se activa o desactiva. **Si no hay nada relevante, lo dice en una línea.**
- El reporte personal se arma en el iPhone al abrirlo; el aviso solo dice "Tu reporte está listo".
- El efecto cambiario usa el FIX, publicado hacia mediodía.
- Rendimientos de ahorro: estimados hasta que confirmes el saldo.

### 6.6 Negocios

Solo a petición tuya. Sin avisos ni recomendaciones automáticas.

---

## 7. Plan actualizado

| Etapa | Entrega | Necesita de ti |
|---|---|---|
| **3A.1** Medición real | CPU, tareas y límites en Cloudflare con datos sintéticos | Cuenta gratuita y autorización |
| **3B** Rendimientos | Categorías, cálculo mensual y rango | Autorizar versión 1.9; capital protegido |
| **3C** Optimizador mexicano | Comparador neto con topes y protección | Tasas y condiciones actuales |
| **3D** Cotizaciones | Cierre y FIX automáticos; app en su dirección actual | Cuentas de Massive y Banxico |
| **3E** Radar, propuestas y portafolio virtual | Desde el primer día del radar | Tus límites de riesgo |
| **3F** Reportes, avisos y posible migración | Mañana y noche | Decidir migración |
| **3G** IA | Resumen y objeción con fuentes | Nada si es gratuita |
| **Después** | Intradía simulado, negocios a petición | — |

3A.1 puede avanzar en paralelo con 3B y 3C, porque no dependen entre sí.

---

## 8. Qué podemos empezar ya

**Sin cuentas, sin costo y sin proveedores:**

1. Motor de rendimientos con pruebas, en una rama aparte y con datos ficticios.
2. Optimizador mexicano con captura manual.

Ambos solo se publicarían como versión 1.9 cuando lo autorices.

**Con una cuenta gratuita de Cloudflare:** la medición real de CPU, única duda que puede cambiar la arquitectura.

---

## 9. Pendientes honestos

- CPU en Cloudflare real y tamaño del archivo real de Massive.
- Si Massive o Cloudflare piden tarjeta al registrarse.
- Entrega de un aviso a un iPhone real.
- Términos de Banxico, SEC y CoinGecko en navegador.
- Tratamiento fiscal de acciones compradas directamente en EE. UU.: consultar a un contador.
- El radar de la prueba demuestra que el sistema funciona, **no que gane dinero**.
