# Fase 3C · Diseño del motor de decisiones financieras

26 de diciembre de 2026. **Solo diseño: la aplicación (1.9) no cambió.** Todos los montos, empresas y límites son ficticios.

**Etiquetas:** **[L]** página leída · **[E]** leído solo en el extracto del buscador; abrir antes de programar contra ello · **[C]** cálculo o criterio propio · **[NV]** no verificado.

Este documento se apoya en las fases 3, 3A y 3B y solo repite lo indispensable. Las cifras de los ejemplos se reproducen con `node docs/fase3c/ejemplos.mjs`, que usa el motor real de la 1.9.

---

## 1. Resumen

1. **El mayor valor no está en encontrar acciones.** Está en saber qué dinero puedes mover, cuánto puedes perder y contra qué comparas. Eso se construye ya, gratis, sin servidor ni proveedores.
2. **El orden correcto es al revés de lo intuitivo:** primero límites, luego comparación, luego registro de decisiones y al final el radar. Un radar sin límites solo produce tentaciones.
3. **El motor dice "no hacer nada" por omisión.** Una idea debe ganarle a dejar el dinero donde está, después de comisiones, impuestos y tipo de cambio.
4. **La app nunca dará una probabilidad de éxito.** Dará escenarios, el punto de empate y lo que tendrías que creer para que convenga.
5. **La IA lee, explica y contradice. No calcula, no califica y no decide montos.**
6. **Costo: $0 al mes para empezar.** El primer gasto con posible justificación es IA, de unos $14 a $41 MXN al mes.
7. **Hallazgo nuevo:** EODHD lista FIBRAs y acciones mexicanas, y su plan gratuito da 20 consultas diarias con un año de historia. Podría cubrir una lista corta mexicana sin costo. Falta probar que incluya México.

**Pantallas de ejemplo:** [`fase3c/pantallas.html`](fase3c/pantallas.html) · [imagen](fase3c/pantallas.png)

---

## 2. Lo que cuestiono de la propuesta

| Idea | Problema | Decisión |
|---|---|---|
| Dos reportes completos al día | Con precios de cierre, el de la mañana repetiría el de la noche. Y mirar más seguido empeora decisiones: en un experimento con operadores profesionales, quienes recibían precios con poca frecuencia invirtieron cerca de un tercio más en activos de riesgo y ganaron alrededor de la mitad más ([Larson, List y Metcalfe](https://www.nber.org/papers/w22605)) [E] | **Modificar.** Mañana = agenda. Noche = resultado. Ambos caben en una pantalla y pueden decir "nada relevante". Las decisiones se concentran en una **revisión semanal** |
| "Qué provocó los movimientos" | Casi nunca se puede demostrar | **Modificar.** Se separa con aritmética: precio, dólar, intereses, aportaciones. Las noticias aparecen como "coincidió con", nunca como causa |
| Intradía "excepcional" | Requiere datos en tiempo real, atención durante el día y tiene la peor evidencia (fase 3) | **Aplazar, no descartar** (preferencia del usuario). Queda como módulo experimental futuro, con cuenta virtual y apagado. Nunca usará cierres diarios para señales intradía |
| Aprender de resultados a 1 semana y 1 mes | Es casi azar puro. Una idea con ventaja **real** de 3% anual supera a su referencia 50.6% de las semanas y 54.0% de los años [C] | **Modificar.** Se registran todos los plazos, pero menos de 1 año se etiqueta "todavía es ruido" y no sirve para cambiar reglas |
| Aprender de mis preferencias | Si la app aprende lo que te gusta, acabará dándote la razón | **Limitar.** Las preferencias cambian orden y formato. Nunca la calificación, los riesgos ni la objeción |
| Precio razonable y rango de entrada | Los analistas profesionales aciertan poco: 38% de sus precios objetivo se cumplía al final de los 12 meses, con error medio de 45% ([Bradshaw et al.](https://ideas.repec.org/a/spr/reaccs/v18y2013i4d10.1007_s11142-012-9216-5.html)) [E] | **Modificar.** Mostrar **qué supone el precio actual** y un rango ligado a supuestos visibles y editables |
| Calificar ventajas competitivas y directivos | Un número daría falsa precisión | **Modificar.** Preguntas con evidencia citada: "a favor", "en contra" o "sin evidencia" |
| Las 17 secciones por oportunidad | En un iPhone nadie las lee | **Conservar en capas:** seis líneas primero, el resto al tocar |
| Cubrir todos los mercados | Cada uno necesita método y datos distintos | **Ordenar por valor** (sección 5) |
| Límites adaptados automáticamente | Un sistema que sube tu riesgo solo es peligroso | **Modificar.** El monto se recalcula con tu situación. Los límites solo cambian si tú los apruebas |

### Dónde está realmente el dinero

Con un patrimonio ficticio de $200,600 [C]:

| Palanca | Efecto anual |
|---|---|
| Ganar 2 puntos extra en 15% del dinero (ideas individuales) | **$602** |
| Ganar 2 puntos extra en todo el patrimonio | $4,012 |
| Ahorrar $1,000 más al mes | **$12,000** |

Además, el 4% de las empresas explica toda la ganancia neta de la bolsa de EE. UU. desde 1926; el resto, en conjunto, igualó a los bonos del gobierno a corto plazo ([Bessembinder](https://econpapers.repec.org/RePEc:eee:jfinec:v:129:y:2018:i:3:p:440-457)) [E]. Elegir unas cuantas acciones suele significar quedarse sin las pocas que importan. Por eso las ideas individuales deben ser un **complemento con tope**, no el centro.

---

## 3. Funciones: qué aporta valor

| Función | Valor | Decisión |
|---|---|---|
| Capas de dinero sin doble conteo | Muy alto | Construir ya |
| Límites aprobados y cálculo del monto | Muy alto | Construir ya |
| "¿Qué pasa si...?" y preguntas de retiro | Muy alto | Construir ya; la 1.9 tiene la mitad |
| Comparar contra no hacer nada | Muy alto | Construir ya |
| Diario de decisiones inalterable | Alto; no se puede recuperar el tiempo perdido | Construir ya |
| Efectivo, CETES y deuda mexicana | Alto y calculable | Ampliar el optimizador actual |
| Concentración y exposición por ETFs | Alto | Manual ahora; automático después |
| Ficha de oportunidad | Alto | Captura manual ahora |
| Radar de EE. UU. | Medio, no demostrado | Con Cloudflare |
| Crítica independiente con IA | Medio | Después del radar |
| Reportes | Medio | Breves |
| Noticias | Bajo a medio | Solo documentos oficiales y tus posiciones |
| Intradía, indicadores técnicos como señal | Nulo o negativo | Aplazado como módulo experimental |

---

## 4. Arquitectura

```mermaid
flowchart TB
  subgraph DEV["Tu iPhone o Mac · cifrado"]
    L[1 · Capas de dinero<br/>y rendimientos 3B]
    K[2 · Límites aprobados]
    M[3 · Calculadora de monto<br/>y escenarios]
    F[4 · Ficha de oportunidad]
    J[5 · Diario inalterable]
    Q[6 · Preguntas]
    L & K --> M --> F --> J
    Q --> M
  end
  subgraph CF["Cloudflare · solo datos públicos"]
    D[Precios, reportes, tasas]
    R[Radar con reglas fijas]
    V[Portafolio virtual]
    D --> R --> V
  end
  subgraph IA["IA · solo textos públicos"]
    A[Lector] --> X[Crítico independiente]
  end
  R -->|paquete completo| F
  R --> A
  X --> F
```

**Reglas de la arquitectura**

- El servidor habla del mercado; el dispositivo habla de tu dinero. El servidor nunca recibe saldos, posiciones ni preguntas personales.
- Las piezas 1 a 6 funcionan aunque el servidor, los proveedores y la IA estén apagados.
- Cada cálculo es una función pura con pruebas, como en la 3B. Mismos datos, mismo resultado.
- Cada resultado guarda versión de reglas, fecha de los datos y fuentes.
- Ningún componente puede operar. No habrá claves de casas de bolsa.

**De qué depende cada parte**

| Se puede construir hoy | Necesita Cloudflare | Necesita proveedor | Necesita tiempo real |
|---|---|---|---|
| Capas, límites, monto, escenarios, preguntas, diario, ficha manual, deuda mexicana, comparador de negocio | Radar nocturno, portafolio virtual automático, avisos, lectura de reportes de la SEC | Precios de EE. UU. (Massive), México y FIBRAs (EODHD), tasas y dólar (Banxico), IA | **Solo intradía.** Nada de lo recomendado lo requiere |

Si Cloudflare no cabe en el plan gratuito, lo afectado es la columna 2. El plan alterno es calcular al abrir la app, con menos empresas.

---

## 5. Mercados: qué se puede cubrir

| Orden | Mercado | Gratis hoy | Limitación principal |
|---|---|---|---|
| 1 | Cuentas, SOFIPOs, promociones | Manual | No hay fuente oficial automática de tasas |
| 1 | CETES, BONDES F, UDIBONOS, BONDDIA | Sí | Banxico pide token gratuito. Vender antes del plazo puede dar menos de lo pagado |
| 2 | ETFs | Precio sí; contenido, parcial | Composición con retraso; permiso de descarga por confirmar |
| 3 | Acciones de EE. UU. grandes y medianas | Sí | Cierre diario; 2 años de precios |
| 3 | REITs | Sí | Necesitan FFO, que se obtiene de los reportes |
| 4 | FIBRAs y acciones mexicanas | **Probable, lista corta** | EODHD gratis: 20 consultas al día, 1 año. Falta confirmar México. Sin fundamentales gratuitos: captura manual |
| 4 | Empresas pequeñas de EE. UU. | Parcial | Poca liquidez, datos incompletos y más quiebras. Fuera del radar inicial |
| 5 | Oro, plata | Sí, referencia | Proveedor pequeño; mejor medirlos con un ETF |
| 5 | Bitcoin y Ethereum | Probable | Leer términos de CoinGecko. Otras criptomonedas: excluir |
| 6 | Fondos de inversión | Manual | Leer comisión y prospecto; no hallé fuente automática |
| 6 | Deuda privada y fondeo colectivo | Manual | Sin precio de mercado, sin salida fácil y sin garantía del Gobierno Federal [E] |
| 6 | Plataformas nuevas | Solo lista de verificación | Primero se revisa a la institución, no el rendimiento |
| — | Negocio propio | A petición | Datos tuyos; no se pueden usar los de Massive para evaluarlo |
| Aplazado | Intradía (experimental) | No por ahora | Requiere tiempo real. Lo gratuito cubre solo una fracción pequeña del volumen |

**EODHD** [L]: lista [568 símbolos en México](https://eodhd.com/exchange/MX), entre ellos FIBRAs. Sus reglas de [uso personal](https://eodhd.com/help/personal-use) autorizan filtros, rankings, portafolio virtual e IA, y permiten [conservar los datos](https://eodhd.com/help/storage) al cancelar. La descarga del mercado completo solo existe en el plan de pago ($19.99 USD). Advierte que sus precios **no provienen directamente de las bolsas**: hay que comparar una muestra contra tu casa de bolsa.

---

## 6. Límites de riesgo

### 6.1 Por qué no hay valores preestablecidos

Aceptar riesgo no equivale a tolerarlo todo. La app no propone montos hasta que apruebes los límites, y cada uno se define viendo **pesos**, no solo porcentajes: "si esta idea sale muy mal, pierdes $9,000. ¿Seguirías tranquilo?".

| Límite | Pregunta que responde | Se mide |
|---|---|---|
| Pérdida por idea | ¿Cuánto puedo perder en una sola? | Pesos |
| Pérdida de todo el portafolio | ¿Qué caída aguantaría sin vender por miedo? | Pesos |
| Una empresa, contando ETFs | ¿Dependo demasiado de alguien? | % |
| Ideas individuales en conjunto | ¿Cuánto es complemento y cuánto es base? | % |
| Dólares | ¿Qué pasa si el peso se fortalece? | % |
| Una institución | ¿Rebaso el seguro? | Pesos (ya existe) |
| Sector y sin liquidez | ¿Todo cae junto? ¿Puedo salir? | % |
| Experimental | Aparte, empieza en $0 | Pesos |

**Reglas**

- Vigencia de 12 meses; después se confirman otra vez.
- Subir un límite tarda 7 días en aplicar. Bajarlo es inmediato. Así una emoción del momento no cambia el sistema.
- No se puede subir un límite desde la ficha de una oportunidad.
- Perfil dinámico: cambia el **monto que cabe** cuando cambian tu liquidez, gastos o concentración. No cambian los límites.
- Avisa si un límite contradice tu situación, por ejemplo una pérdida total mayor que tu capacidad de reponerla en un año.

### 6.2 Cálculo del monto

> **Monto = el menor de todos los topes.** Se muestra cuál mandó. Puede ser cero.

1. Efectivo sin otro propósito y que no necesitas antes del horizonte.
2. Pérdida por idea ÷ pérdida severa supuesta.
3. Margen que queda de la pérdida total, suponiendo que **todo cae a la vez**.
4. Tope por empresa − lo que ya tienes, directo y dentro de ETFs.
5. Topes de sector, dólares, ideas individuales y experimental.

**Pérdida severa supuesta** (no es un pronóstico):

| Instrumento | Supuesto | Razón |
|---|---|---|
| Una sola empresa, FIBRA o criptomoneda | 100% | Puede ir a cero. Evita estimar algo que no se sabe |
| ETF amplio de acciones | 50% | Cayó 49% con dividendos entre 2007 y 2009 ([DQYDJ](https://dqydj.com/sp-500-drawdown-history/)) [E] |
| SOFIPO o banco | Lo que exceda su seguro | Ya calculado en la 1.9 |
| CETES al vencimiento | 0% en pesos | Sigue existiendo la inflación |
| Oro, deuda larga, fondos | Peor caída de su historia disponible | Se calculará con datos; no lo estimo aquí |

Descarté fórmulas de "optimización de portafolio": necesitan rendimientos esperados que nadie conoce. Ninguno de 14 modelos superó de forma constante a repartir en partes iguales, y para 25 activos harían falta unos 3,000 meses de datos ([DeMiguel et al.](https://econpapers.repec.org/RePEc:oup:rfinst:v:22:y:2009:i:5:p:1915-1953)) [E]. Correlación: se muestra, pero no se usa para autorizar más dinero, porque en las crisis tiende a subir.

### 6.3 El detalle más delicado: "capital protegido"

En la 3B, el capital protegido es un **piso de valor**, no un montón de efectivo apartado. Si solo se pudieran invertir los rendimientos, casi no habría nada que invertir; si se invierte todo, el piso puede romperse.

Solución: el dinero protegido **sí** puede estar invertido, pero cada idea muestra cuánto podría quedar tu patrimonio por debajo del piso, y el límite de pérdida total controla ese riesgo. Requiere tu decisión (sección 15).

---

## 7. Dinero sin doble conteo

Tu lista mezcla tres preguntas distintas. Separarlas elimina el doble conteo.

| Eje | Pregunta | Valores | Regla |
|---|---|---|---|
| **Lugar** | ¿Dónde está? | Cuentas e inversiones | Suma = tu dinero |
| **Propósito** | ¿Para qué es? | Cotidiano · comprometido · emergencia · metas · invertido · disponible para oportunidades · reservado para disfrutar | **Un peso, un propósito.** Suma = tu dinero |
| **Origen** | ¿De dónde salió? | Capital · ganancia realizada · no realizada | Etiqueta del patrimonio. **Nunca se suma** |

- "Capital protegido" no es una categoría: es el piso del eje Origen.
- "Reinvertido" es historia, no un saldo adicional.
- El **negocio** va aparte, a costo y sin liquidez. No aumenta tu capacidad de inversión ni cubre emergencias.
- Las deudas se restan una vez, en "comprometido".

**Ejemplo comprobado con el motor 1.9** (los tres ejes de la misma persona ficticia):

| Propósito | Monto | | Origen del patrimonio | Monto |
|---|---|---|---|---|
| Cotidiano | $12,000 | | Capital aportado | $180,000 |
| Comprometido | $8,000 | | Ajuste por inflación | $8,424 |
| Emergencia | $45,000 | | Ganancia no realizada | $6,000 |
| Metas | $15,000 | | Rendimiento que puedes disfrutar | $6,176 |
| Invertido | $66,000 | | **Valor del patrimonio** | **$200,600** |
| Disponible para oportunidades | $134,600 | | | |
| **Total** | **$280,600** | | Negocio, aparte | $40,000 |

La app actual ya separa cotidiano, ahorro, patrimonio, negocio y deuda. **Falta** el fondo de emergencia como propósito propio y los compromisos futuros fuera del mes.

**Fondo de emergencia:** se calcula con tus gastos indispensables y los meses que tú elijas. Mientras esté incompleto, la app no sugiere montos para inversiones de riesgo.

---

## 8. Metodología

### 8.1 Qué tiene evidencia

| Indicador | Evidencia | Uso en la app |
|---|---|---|
| Costos, impuestos, diversificación | **Fuerte** y calculable | Siempre |
| Operar poco | **Fuerte**: quienes más operaban ganaron 11.4% anual contra 17.9% del mercado ([Barber y Odean](https://econpapers.repec.org/RePEc:bla:jfinan:v:55:y:2000:i:2:p:773-806)) [E] | Mostrar costo de cada movimiento |
| Rentabilidad bruta y calidad | Buena: predice casi tan bien como valor contable a precio ([Novy-Marx](https://www.nber.org/papers/w15940), [Asness et al.](https://research-api.cbs.dk/ws/portalfiles/portal/60211462/lasse_heje_pedersen_et_al_quality_minus_junk_publishersversion.pdf)) [E] | Radar |
| Emitir muchas acciones; utilidades sin efectivo | Buena y presente en todos los tamaños ([Fama y French](https://econpapers.repec.org/RePEc:bla:jfinan:v:63:y:2008:i:4:p:1653-1678)); la segunda es más débil en empresas grandes [E] | **Banderas de exclusión** |
| Valor (barata contra ganancias o flujo) | Moderada, con años malos largos | Radar |
| Tendencia de 6 a 12 meses | Moderada, con desplomes bruscos tras caídas del mercado ([Daniel y Moskowitz](https://www.nber.org/papers/w20439)) [E] | Radar, peso limitado |
| Compras de directivos con su dinero | Moderada; las ventas no informan ([Lakonishok y Lee](https://econpapers.repec.org/RePEc:oup:rfinst:v:14:y:2001:i:1:p:79-111)) [E] | Contexto |
| Valuación de todo el mercado | Útil a 10 años, disputada; no sirve para elegir el momento | Contexto |
| Ventajas competitivas, directivos | Razonable pero subjetiva | Preguntas con cita |
| Precio objetivo de analistas | Débil | No usar |
| RSI, MACD, soportes, figuras | Desaparece tras costos (fase 3) | Peso cero |
| Titulares y sentimiento en redes | Ruidoso y manipulable | No usar |
| Pronósticos de tasas, dólar o recesión | Sin utilidad práctica demostrada para esto [C] | Escenarios, no predicciones |

Cautela general: las ventajas publicadas se reducen después de conocerse ([McLean y Pontiff](https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32)) [E]. El radar es un filtro para estudiar, no una promesa.

### 8.2 Un método por instrumento

| Instrumento | Lo que decide | No aplica |
|---|---|---|
| **Cuenta, SOFIPO** | Tasa neta sobre el monto que sí la recibe, tope, vigencia, seguro, nivel de capitalización (NICAP) | Valuación |
| **CETES, BONDES F** | Tasa neta contra inflación, plazo contra fecha en que necesitas el dinero | Escenario "optimista" |
| **UDIBONOS y bonos largos** | Tasa real y cuánto pierde si suben las tasas y vendes antes | Tratarlos como efectivo |
| **ETF amplio** | Costo, qué contiene, traslape con lo que ya tienes, impuestos | Análisis por empresa |
| **Empresa no financiera** | Crecimiento, márgenes, flujo libre, ROIC, deuda, dilución, precio implícito | — |
| **Banco, aseguradora** | ROE, capital, morosidad, valor en libros | ROIC, EV/EBITDA, flujo libre |
| **FIBRA, REIT** | FFO/AFFO por certificado, ocupación, deuda contra valor, vencimientos, precio contra valor neto | P/E |
| **Empresa pequeña** | Lo anterior, más efectivo restante, dilución y volumen | Montos grandes |
| **Oro, plata** | Papel en el portafolio, costo, dólar | "Precio razonable": no genera flujo |
| **Bitcoin, Ethereum** | Tamaño máximo y custodia | Valuación por ganancias |
| **Fondo de inversión** | Comisión total, contenido, liquidez, comparación con un ETF equivalente | Rendimiento pasado como argumento |
| **Deuda privada** | Quién debe, garantía, morosidad, plazo sin salida | Comparar su tasa con CETES sin ajustar riesgo |
| **Plataforma nueva** | ¿Está "en operación" en SIPRES? ¿Coinciden sitio y teléfono? ¿Qué autoriza su registro? ¿Qué pasa si quiebra? | Cualquier rendimiento antes de aprobar esto |
| **Negocio** | Flujo adicional, meses para recuperar, venta mínima para no perder, efectivo que queda | Sumarlo como inversión líquida |

Un registro en SIPRES no basta: CONDUSEF ha alertado de defraudadores que suplantan a instituciones registradas ([El Imparcial](https://www.elimparcial.com/dinero/2026/01/16/condusef-alerta-sobre-suplantacion-de-esta-institucion-financiera-recomendaciones-clave-para-no-caer-en-la-trampa/)) [E].

### 8.3 Valuación honesta

Para empresas con flujo positivo se muestran tres respuestas, no un precio:

1. **Qué supone el precio** (cifras ficticias): "para ganar 10% anual, el flujo debe crecer 14% durante 10 años. Los últimos 5 creció 9%".
2. **Contra sí misma y similares**, con la limitación de solo dos años de precios gratuitos.
3. **Rango según supuestos editables.** Si el rango es tan ancho que no ayuda, la ficha lo dice: "no se puede estimar de forma útil".

El "rango de entrada" es el precio al que el escenario base supera a tu alternativa por el margen que elijas. No es una predicción de que llegará ahí.

### 8.4 Taxonomía de resultados

`Sin datos suficientes` · `Descartada` · `Vigilar` · `Vale la pena estudiarla` · `Cumple tus criterios` · `Mantener` · `Revisar tesis`

"Cumple tus criterios" exige todo: datos completos y recientes, tesis escrita por ti, objeción leída, escenario base mejor que la alternativa y monto mayor a cero. **Una caída de precio por sí sola nunca activa "vender".**

---

## 9. Ficha de oportunidad

**Nivel 1, seis líneas:** qué es · por qué aparece hoy · el mejor argumento en contra · cuánto podrías perder en pesos · comparación contra tu alternativa · monto dentro de tus límites.

**Nivel 2, al tocar:** a favor y en contra · escenarios · valuación · riesgos · qué invalida la tesis · criterios de salida · comisiones, impuestos y dólar · efecto en tu portafolio · fuentes.

Cada dato lleva su tipo:

| Marca | Significa | Requisito |
|---|---|---|
| **Hecho** | Verificable | Fuente, fecha y enlace |
| **Estimación** | Cálculo con supuestos | Fórmula y supuestos visibles |
| **Opinión** | Interpretación, tuya o de la IA | Autor |

Un dato vencido apaga el monto sugerido: precio con más de 3 días hábiles, estados financieros con más de 135 días o tasa con más de 30 [C].

### Ejemplo comprobado: "¿Qué pasa si invierto $30,000 en Empresa Ficticia?"

Patrimonio $200,600, con $66,000 en un ETF que ya contiene 3% de esa empresa. Límites ilustrativos.

| Tope | Permite |
|---|---|
| **Máximo en una empresa, contando ETFs (5%)** | **$8,050 ← manda** |
| Pérdida máxima por idea | $9,000 |
| Pérdida máxima de todo el portafolio | $17,000 |
| Máximo en dólares (45%) | $24,270 |
| Máximo en ideas individuales (15%) | $30,090 |
| Efectivo sin otro propósito | $134,600 |

> **Cabe hasta $8,000, no $30,000.** Con $30,000, esa empresa sería 15.9% de tu patrimonio, el dólar 47.9%, y la pérdida severa total $63,000 frente a tu máximo de $50,000.

Con $8,000 a tres años, comprada en el SIC, contra una cuenta al 7% que después de retención dejaría $1,615:

| Escenario (supuestos) | Resultado neto | Contra la cuenta |
|---|---|---|
| Pesimista: precio −50%, dólar −10% | −$4,421 (−55%) | −$6,036 |
| Base: precio +25%, dólar igual | +$1,748 (+22%) | **+$133** |
| Optimista: precio +70%, dólar +5% | +$5,578 (+70%) | +$3,963 |

Punto de empate: el precio debe subir **23.1%** en tres años solo para igualar la cuenta. En el escenario base, arriesgar $8,000 aporta $133. **Conclusión: no hacer nada.**

---

## 10. Respuestas a tus preguntas

Se resuelven con código, en el dispositivo y sin IA.

| Pregunta | Cómo responde (ejemplo ficticio) |
|---|---|
| ¿Puedo pagar una inscripción de $14,000 con mis rendimientos? | "**No completa.** Puedes disfrutar $6,176 sin tocar tu capital. Faltan $7,824: espera, usa ahorro personal o reduce tu capital protegido, sabiendo que es eso." |
| ¿Cuánto retiro y de dónde? | Primero efectivo ya reservado, luego la cuenta que menos rinde y sin plazo. Vender inversiones va al final, con comisión e impuesto |
| ¿Dejo mi dinero en la cuenta o busco otra opción? | "Cambiar $50,000 por 1 punto más te da $500 al año. CETES a 28 días: 6.35% bruto, cerca de 5.67% después de la retención de 2027, y 0.95% sobre la inflación actual." |
| ¿Qué impacto tendría invertir en mi negocio? | Efectivo que queda, meses de emergencia restantes, venta adicional necesaria para recuperar y rendimiento contra tu alternativa. Avisa que tu ingreso y tu inversión dependerían de lo mismo |

Tasas de la subasta del 22 de diciembre [E], inflación de la primera quincena de diciembre: 4.68% ([INEGI](https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/inpc/inpc_1q2026_12.pdf)) [E]. La retención es un pago provisional, no necesariamente tu impuesto final.

---

## 11. Portafolio virtual y aprendizaje

**Dos registros separados**

| | Radar | Tus decisiones |
|---|---|---|
| Dónde | Servidor, solo datos públicos | Bóveda cifrada |
| Guarda | Todo lo detectado, con reglas fijas | Aceptada, rechazada, ignorada, y tu razón |
| Pregunta | ¿El radar sirve? | ¿Mis decisiones mejoran o empeoran al radar? |

**Para que no pueda reescribir el pasado**

- Solo se agrega. Una corrección es un registro nuevo que señala al anterior.
- Cada registro incluye la huella del anterior; alterar uno rompe la cadena y la app lo muestra. Cada dispositivo lleva su cadena para no chocar al sincronizar.
- La copia cifrada en GitHub deja una fecha externa.
- Límite honesto: detecta cambios, no los impide a quien controle todo el sistema.

**Reglas de medición**

- Entrada al precio de **apertura siguiente**; nunca al precio que originó la señal.
- Con dividendos, comisiones, impuesto estimado y dólar, igual para la idea y sus referencias.
- Cortes: 1 semana, 1, 3 y 6 meses, 1, 2, 3 y 5 años.
- Referencias con el mismo dinero y fechas: ETF del S&P 500, CETES y **mantener tu distribución**. Una FIBRA o un oro se compara además con su propia categoría.
- Peor caída y pérdida máxima junto al rendimiento, siempre.
- Las empresas que dejan de cotizar se quedan en la muestra. Sin precio final se muestra el rango entre último precio y cero. Omitirlas sesga: en Nasdaq, la corrección estimada para salidas por mal desempeño es de −55% ([Shumway y Warther](https://econpapers.repec.org/RePEc:bla:jfinan:v:54:y:1999:i:6:p:2361-2379)) [E].
- Ideas parecidas en la misma semana cuentan casi como una sola.
- Se guardan días sin ideas y todas las versiones de reglas.

**Cómo aprende sin engañarse**

1. Detecta un patrón de error, por ejemplo "4 de 5 tesis falladas tenían deuda alta".
2. Escribe una propuesta: cambio, razón, tamaño de muestra y qué la refutaría.
3. La regla nueva corre **en paralelo**, sin reemplazar a la anterior.
4. Tú apruebas o rechazas. El historial anterior conserva su versión.

Probar 20 reglas da 64% de probabilidad de que al menos una parezca buena por azar [C]. Por eso se cuentan todas las pruebas. Distinguir habilidad de suerte puede tomar de 4 a 16 años (fase 3); al cumplir 12 meses solo se juzga si el sistema es **útil y no dañino**.

---

## 12. Reportes

| | Mañana | Noche | Semana |
|---|---|---|---|
| Pregunta | ¿Hay algo que atender hoy? | ¿Qué cambió en mi dinero? | ¿Debo decidir algo? |
| Contenido | Eventos del día, vencimientos, promociones por terminar, riesgos en lo que tienes | Resultado dividido en precio, dólar e intereses; portafolio virtual; agenda de mañana | Ideas nuevas, límites, tesis por revisar, una sola prioridad |
| Largo | 5 líneas | 6 líneas | 1 pantalla |
| Sin novedades | "Nada requiere tu atención" | "Sin cambios importantes" | "Lo mejor esta semana: no hacer nada" |

- **La búsqueda de oportunidades es diaria** y la revisión semanal es más profunda. Una oportunidad relevante se muestra el día que aparece; si no hay ninguna, no se fuerza una recomendación. Se agrupan para no llenar de avisos.
- Aviso inmediato solo si se rompe un límite, vence algo o cambia una tesis.
- Calendarios oficiales: [BLS](https://www.bls.gov/schedule/2027/) (ofrece un archivo de calendario) e [INEGI](https://www.inegi.org.mx/contenidos/saladeprensa/doc/cal_2027.pdf) (primer semestre de 2027) [E]. Los de la Reserva Federal y Banxico se capturan de sus sitios.
- "Resultado del día" usa cierre: aparece después de que se publiquen los precios. Una inversión mexicana y una de EE. UU. pueden tener fechas distintas y se indica.
- El aviso del iPhone es genérico; el contenido personal se arma al abrir la app.

---

## 13. Inteligencia artificial

### Lo que la evidencia dice

| Hallazgo | Consecuencia |
|---|---|
| En cálculos financieros da resultados distintos en cada intento: para el ROIC de una empresa, de 7.5% a 13.1% contra 9.5% real ([McKinsey](https://www.mckinsey.com/capabilities/strategy-and-corporate-finance/our-insights/the-trust-imperative-getting-ai-era-financial-metrics-right)) [E] | Los números los pone el código |
| Prefiere tecnológicas, empresas grandes e ir contra la corriente, y se aferra a su primera opinión ([Lee et al.](https://arxiv.org/abs/2507.20957)) [E] | No ordena ni elige ideas |
| Varios agentes debatiendo no superan de forma confiable a uno solo; **usar modelos distintos sí ayuda** ([Zhang et al.](https://arxiv.org/abs/2502.08788)) [E] | Dos papeles, no un comité |

### Diseño: un lector y un crítico

1. **Lector:** recibe texto oficial y cifras ya calculadas. Resume y cita.
2. **Crítico:** otro modelo, que **no ve la conclusión** del lector. Responde una lista fija: ¿qué dato falta?, ¿qué tendría que salir mal?, ¿a quién le conviene que creas esto?, ¿por qué el precio ya lo reflejaría?, ¿qué alternativa simple gana?
3. **Verificador, sin IA:** rechaza cifras que no estén en los datos y citas que no existan en el documento.
4. **No hay voto ni promedio.** Si no coinciden, se muestran ambas posturas.

Los textos externos se tratan como datos: la IA no tiene herramientas, ni acceso a la app, ni puede cambiar reglas.

### Conversar sobre tus finanzas

Aquí hay un conflicto real entre utilidad y privacidad.

| Nivel | Qué sale del dispositivo | Recomendación |
|---|---|---|
| **A · Preguntas con código** | Nada | **Empezar aquí**: cubre los ejemplos que diste |
| **B · IA con resumen** | Porcentajes y categorías, sin nombres ni montos exactos. Ves el texto antes de enviarlo | Opcional, apagado al inicio |
| **C · IA con todo** | Saldos y movimientos | No recomendado |

Para B, la clave viviría en tu bóveda y la app llamaría directo al proveedor, sin pasar por Cloudflare. Antes de activarlo hay que verificar la retención de datos del proveedor.

La IA paga su lugar solo si, en 20 fichas a ciegas, encuentra objeciones válidas que la lista fija no encontró. Si no, se apaga.

---

## 14. Costos mensuales en MXN

Tipo de cambio 19.96. Supuestos: 8 fichas con lector y crítico, 60 conversaciones de 5 turnos, y salida triplicada por razonamiento interno [C].

| Concepto | Gratis | Básico | Equilibrado | Amplio |
|---|---|---|---|---|
| App, capas, límites, diario | $0 | $0 | $0 | $0 |
| Cloudflare | $0* | $0* | $0* | $100 |
| Datos de EE. UU., tasas, dólar | $0 | $0 | $0 | $0 |
| México y FIBRAs | $0, lista corta | $0 | $0 | $399 |
| IA | $0** | $14 | $41 | $308 |
| **Total** | **$0** | **$14** | **$41** | **$807** |

\* Sujeto a la prueba real en curso. \*\* Modelos gratuitos de Cloudflare para fichas, sin chat con IA por ahora. Queda abierta la posibilidad de un asistente conversacional: requerirá tu autorización y nunca recibirá datos personales sin que veas antes qué se envía.

- La API pide una compra inicial de $5 USD, unos $100 MXN.
- **Proporción:** $807 al mes son $9,684 al año, 4.8% de un patrimonio de $200,600. Ninguna ventaja demostrada lo compensa. Regla propuesta: el costo anual del sistema no debe pasar de 0.25% del patrimonio.
- **Recomendación:** $0 hasta terminar el portafolio virtual; después evaluar "Equilibrado".

---

## 15. Limitaciones, riesgos y preguntas

### Limitaciones

- Precios de cierre; dos años de historia gratuita en EE. UU. y uno en México. No hay forma de probar una crisis completa.
- Tasas de cuentas y fundamentales mexicanos: captura manual.
- El radar puede no aportar nada. Está diseñado para descubrirlo.
- Los escenarios dependen de supuestos; no son pronósticos.

### Riesgos

| Riesgo | Protección |
|---|---|
| Que una ficha bien presentada parezca una garantía | Objeción y pérdida en pesos en el primer nivel |
| Operar más por tener más información | Revisión semanal, costo visible, espera para subir límites |
| Culpar al sistema o confiar ciegamente en él | Tú escribes la tesis y tu razón |
| Datos equivocados | Fecha, fuente, doble verificación y monto apagado si algo falta |
| Complejidad que nadie mantiene | Cada etapa funciona sola y se puede eliminar |

### Impuestos: por validar con un contador

| Caso | Tratamiento que usaría la estimación |
|---|---|
| Acciones y ETFs en el SIC | 10% sobre la ganancia (fase 3) |
| Compra directa en EE. UU. | **Incierto**: podría aplicar la tarifa progresiva. Mostrar ambos |
| Venta de FIBRAs en bolsa | Exenta para personas físicas residentes, según [reportes de emisoras](https://funo.mx/site_media/uploads/documentos/documento-IY04w-1778181642.pdf) [E] |
| Distribuciones de FIBRAs | Retención de 30% sobre el resultado fiscal, acreditable; no aplica a todo el depósito [E] |
| Intereses | Retención de 0.68% anual sobre el capital en 2027, contra 0.90% en 2026 ([IDC](https://idconline.mx/fiscal-contable/2026/10/27/isr-por-intereses-2027-cuando-si-te-convendra-declarar)) [E] |
| Criptomonedas | Venta de bienes con tarifa progresiva y una exención anual [E] |

### Preguntas para personalizar

**Bloquean el cálculo de montos:**

1. ¿Cuántos **pesos** podrías perder en una sola idea sin que afecte tu vida ni tu tranquilidad?
2. Si todo tu dinero invertido cayera a la vez, ¿qué pérdida total aguantarías sin vender?
3. ¿Cuántos meses de gastos indispensables quieres como emergencia? ¿Dónde estaría ese dinero?
4. ¿Tu capital protegido puede invertirse con riesgo, o debe quedarse en instrumentos sin pérdida nominal?

**Mejoran el resultado:**

5. ¿Qué parte quieres como base diversificada y cuál como máximo para ideas individuales?
6. ¿Qué gastos grandes esperas en los próximos 24 meses?
7. ¿Tienes un tope de exposición al dólar?
8. ¿Compras en el SIC, directo en EE. UU. o ambos?
9. ¿Hay sectores o productos que no quieras?
10. ¿Aceptas ideas nuevas una vez por semana en lugar de diario?

No respondas con cifras en ningún archivo público; se capturan dentro de la app cifrada.

---

## 16. Orden de implementación

| Etapa | Entrega | Depende de | Se da por buena si |
|---|---|---|---|
| **3C.1** Capas y límites | Emergencia, compromisos, propósitos, límites aprobados | Tus respuestas 1 a 4 | La suma de propósitos es exacta en 10,000 estados aleatorios; ningún saldo cambia |
| **3C.2** Decisiones | "¿Qué pasa si...?", monto, escenarios, punto de empate, preguntas | 3C.1 | Nunca rebasa un límite; sin límites o datos no da monto |
| **3C.3** Diario y ficha manual | Registro inalterable, fichas capturadas por ti | 3C.2 | Alterar un registro se detecta; sincroniza dos dispositivos |
| **3D** Datos | Cierres, dólar, tasas; prueba de EODHD para México | Prueba de Cloudflare y cuentas gratuitas | 10 días hábiles sin huecos; muestra comparada con tu casa de bolsa |
| **3E** Radar y portafolio virtual | EE. UU. y ETFs; luego FIBRAs | 3D | 20 empresas verificadas a mano; puede devolver cero ideas |
| **3F** Reportes | Semanal, noche, mañana, en ese orden | 3E | Los días sin novedad lo dicen |
| **3G** IA | Lector, crítico y verificador | 3E y prueba a ciegas | Cero cifras sin fuente en 20 fichas |
| **12 meses** | ¿Útil, neutral o dañino? | Diario | Continuar, cambiar o apagar |
| Experimental | Corto plazo virtual | Datos adecuados | Solo si lo pides entonces |

**3C.1 a 3C.3 no dependen de Cloudflare ni de proveedores.** El diario va pronto porque cada mes sin registro es evidencia perdida.

**Cambio respecto al plan de la 3A:** la "3C" era el optimizador mexicano. Su base ya está en la 1.9; lo que falta (CETES, UDIBONOS y plazos contra fechas) se integra en 3C.2.

---

## 17. Pendiente de verificar

- Resultado de la prueba real de Cloudflare.
- Que EODHD gratis incluya México, y la calidad de sus precios.
- Abrir completos los artículos marcados [E].
- Texto vigente de la ley para FIBRAs, criptomonedas, oro y compra directa en EE. UU.
- Límites por inversionista y morosidad del fondeo colectivo.
- Términos de Banxico, SEC y CoinGecko.
