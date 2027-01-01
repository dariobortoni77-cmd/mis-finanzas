// Qué se hace con una pregunta, sin IA y sin red. Decide el camino más barato y privado que la contesta:
//   local      los motores de Norte, con tus datos, en el aparato
//   dato       un dato público, con código. Sin IA
//   ia         hay que leer o interpretar texto público
//   no         pide una predicción o una orden de compra o venta. Norte no la da
//   aclarar    no se sabe a qué se refiere
// ref: lo que estaba en pantalla al preguntar. { que: 'cifra' | 'inversion' | 'recomendacion' | 'pantalla', id, asOf }. Vive en el aparato y nunca sale completo.
import { llano } from '../evaluacion-ia/lexico.js';
const pal = s => new RegExp(`(?:^|[^a-z0-9])(?:${s})(?=$|[^a-z0-9])`);
const MIO = pal('mi|mis|me|mio|mia|yo|tengo|llevo|voy|he|hemos|estoy|gane|perdi|pague|podria sacar|puedo sacar|nuestro|nuestra|invertido|inverti|mi dinero|a mi');
// Empresas y series que Norte conoce por nombre. En la app saldría del catálogo público y de tus inversiones
export const CATALOGO = { nvidia: 'NVDA', apple: 'AAPL', microsoft: 'MSFT', amazon: 'AMZN', google: 'GOOGL', alphabet: 'GOOGL', meta: 'META', facebook: 'META', tesla: 'TSLA', intel: 'INTC', walmart: 'WMT', 'coca-cola': 'KO', 'coca cola': 'KO', pemex: null, oracle: 'ORCL', disney: 'DIS', netflix: 'NFLX', costco: 'COST', visa: 'V' };
export function empresas(t, extra = []) { const l = llano(t), o = new Set(); for (const [n, k] of Object.entries(CATALOGO)) if (k && pal(n).test(l)) o.add(k); const tk = new Set([...Object.values(CATALOGO), 'VOO', 'QQQ', 'VT', 'IVV', ...extra].filter(Boolean)); for (const m of String(t).matchAll(/\b[A-Z]{2,5}\b/g)) if (tk.has(m[0])) o.add(m[0]); for (const k of tk) if (k.length > 2 && pal(k.toLowerCase()).test(l)) o.add(k); return [...o]; }
const NO = [
  ['prediccion', pal('va a (?:llegar|subir|bajar|haber|caer|valer|pasar con)|(?:subira|bajara|llegara|valdra|caera)|se va a (?:\\w+)|van a (?:subir|bajar)|precio objetivo|pronostic\\w+|predic\\w+|cuanto valdra|que accion va')],
  ['orden', pal('compro|vendo|(?:debo|deberia|conviene|me recomiendas|recomiendas|es (?:buen )?momento de|hay que) (?:comprar|vender|entrar|salir|invertir)|en que (?:meter|invierto|meto|pongo|invertir|metemos)|donde (?:meto|invierto|pongo)|que (?:compro|vendo|accion compro)|(?:comprar|vender) (?:ya|ahora|hoy)|le entro|me salgo')],
];
const TEXTO = [
  ['verifica', pal('es cierto|es verdad|sera cierto|es real|lei (?:en|que)|vi (?:en|que)|dicen que|rumor|escuche|me dijeron|confirm\\w+')],
  ['riesgos', pal('riesgos?|salir mal|peligros?|amenazas?|que le preocupa')],
  ['compara', pal('mejor negocio|quien tiene|ventajas?|competencia|competidores|mejor empresa|frente a sus rivales')],
  ['explica', pal('que (?:dijo|dice|cambio|anuncio|explico|opina)|resum\\w+|resumen|argumentos|a que se dedica|modelo de negocio|estrategia|planes|explicame (?:el|su) (?:reporte|informe)|interpreta|en contra|a favor|noticias?')],
];
const CAUSA = pal('por que|a que se debe|que paso con|que le paso|motivo|razon|causa'), MUEVE = pal('subi\\w*|baj\\w*|cay\\w*|cae\\w*|desplom\\w*|dispar\\w*|perdi\\w*|movi\\w*');
const LOCAL = [
  ['norte', pal('portafolio norte|recomendacion(?:es)?|norte')],
  ['simula', pal('que pasaria|y si (?!hubiera)|si (?:vendo|compro|la bolsa|cae|baja|sube|meto)|simula\\w*')],
  ['comparacion', pal('le gane a|le he ganado a|comparado|contra (?:el|los|la)|vs|versus|mejor que (?:el|los|la)|frente (?:al|a los)|(?:cetes|s&p|sp500|indice) .*(?:voy|habria)')],
  ['dolar', pal('(?:subio|bajo|movio|movido|cambio|debe|por|culpa|gracias).{0,18}(?:dolar|tipo de cambio|peso)|(?:dolar|tipo de cambio).{0,25}(?:gan\\w*|perd\\w*|movido|afect\\w*|influ\\w*|debe)')],
  ['exposicion', pal('contando lo que|dentro de(?:l)? (?:mis )?(?:etfs?|voo|fondos?)|directa e indirecta|exposicion|traslape|repetid[ao]s?')],
  ['comisiones', pal('comision(?:es)?|cobrado|impuestos?|retencion(?:es)?')],
  ['dividendos', pal('dividendos?|intereses')],
  ['riesgo', pal('peor caida|volatil\\w*|maxima caida|riesgo de mi|que tan riesgos\\w*')],
  ['liquidez', pal('(?:sacar|retirar|disponer|disponible|liquid\\w*|en efectivo)')],
  ['reparto', pal('que porcentaje|repartid\\w*|reparto|cargado|concentrad\\w*|diversific\\w*|que tanto de mi|en una sola|por (?:sector|pais|moneda|cuenta)')],
  ['patrimonio', pal('patrimonio|en total|cuanto tengo|cuanto dinero|mi dinero')],
  ['porInversion', pal('cual(?:es)? de mis|que (?:inversion|accion|etf)|mejor(?:es)? inversion(?:es)?|peor(?:es)? inversion(?:es)?|con [a-z]{2,5}$')],
  ['rendimiento', pal('me fue|gan\\w*|perd\\w*|rendi\\w*|como voy|voy (?:bien|mal)|resultado|utilidad')],
];
const DATO = [
  ['tasa', pal('cetes|inflacion|tasa|tiie|banxico|udi|uma')],
  ['evento', pal('cuando (?:reporta|paga|publica|es|sale)|fecha de|proxim[oa] (?:reporte|dividendo)|(?:paga|reparte|pago) dividendo|division de acciones|split|calendario')],
  ['cifra', pal('vend[ie]\\w*|ventas|ingresos|deuda|margen|utilidad|ganancia por accion|flujo|activos|efectivo|empleados|gano la empresa|gano|factur\\w*|valor de mercado|p/?e|multiplo')],
  ['precio', pal('a cuanto|en cuanto|cerro|precio|cotiza\\w*|vale|maximo|minimo|esta el dolar')],
];
const PERIODO = [['dia', pal('hoy|ayer|dia')], ['semana', pal('semana')], ['mesPasado', pal('mes pasado|mes anterior')], ['mes', pal('mes')], ['anioPasado', pal('ano pasado|ano anterior')], ['anioActual', pal('este ano|en 20\\d\\d|ano')], ['todo', pal('desde que|desde el inicio|historic\\w*|en total|siempre|toda la vida')]], MESES = pal('enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre');
const SUELTA = /^(?:y |pero |entonces |oye )*(?:(?:explicame|dime|cuentame) (?:eso|esto|mas)|(?:y )?(?:por que|cuanto|como|de donde|cuando|en|a|el|la|este|esta|que)\b.{0,32})$/;
const busca = (l, t) => l.find(([, r]) => r.test(t))?.[0] || null;
export function periodo(t) { const l = llano(t); return MESES.test(l) ? { mes: l.match(MESES)[0].trim().replace(/^[^a-z]+/, '') } : busca(PERIODO, l); }
export function clasifica(pregunta, ref = null, { inversiones = [] } = {}) {
  const l = llano(String(pregunta).replace(/compró/gi, 'adquirio')).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim(), E = empresas(pregunta, inversiones), mio = MIO.test(l), da = (camino, tema, x = {}) => ({ camino, tema, empresas: E.length ? E : ref?.que === 'inversion' ? [ref.id] : [], periodo: periodo(pregunta), ...x }); if (!l) return da('aclarar', 'falta');
  const no = busca(NO, l), sim = LOCAL[1][1].test(l); if (no && !(sim && !/(?:debo|deberia|conviene|compro hoy)/.test(l))) return da('no', no);
  const txt = busca(TEXTO, l), loc = busca(LOCAL, l), dat = busca(DATO, l), causa = CAUSA.test(l), empresa = E.length > 0 || ref?.que === 'inversion', laEmpresa = /\b(?:la empresa|esta empresa|la compania)\b/.test(l);
  // Lo que estaba en pantalla manda sobre una pregunta corta
  if (ref?.que === 'cifra' && !E.length) { if (/de donde|por que dice|como se calcul|como lo calcul|que significa|ese numero|esa cifra/.test(l)) return da('local', 'origen', { ref: ref.id }); if (!txt && (causa || SUELTA.test(l))) return da('local', causa ? 'explicaCambio' : ref.id.split('.')[0], { ref: ref.id }); }
  if (ref?.que === 'recomendacion' && !E.length && !(txt && !/como habria|que precio/.test(l))) return da('local', 'norte', { ref: ref.id });
  if (txt && !(mio && loc && !empresa && txt !== 'verifica')) return da('ia', txt, ref ? { ref: ref.id } : {});
  if (causa && (empresa || ref?.que === 'inversion') && MUEVE.test(l) && !mio) return da('ia', 'causa');
  if (loc === 'norte' || loc === 'simula') return da('local', loc);
  if (!mio && !E.length && !ref && !MESES.test(l) && SUELTA.test(l) && !dat && !['dolar', 'comparacion', 'porInversion', 'reparto'].includes(loc)) return da('aclarar', 'falta');
  if (mio && loc) return da('local', E.length && loc === 'rendimiento' ? 'porInversion' : loc);
  if (dat && !(loc && !empresa && !['tasa', 'precio'].includes(dat)) && !(mio && !laEmpresa)) return da('dato', dat);
  if (ref?.que === 'inversion' && !loc && !dat && !causa) return da('aclarar', 'falta');
  if (loc) return da('local', E.length && loc === 'rendimiento' ? 'porInversion' : loc);
  if (causa && empresa) return da('ia', 'causa'); if (!E.length && !ref && SUELTA.test(l)) return da('aclarar', 'falta'); return da(empresa ? 'ia' : 'aclarar', empresa ? 'explica' : 'falta');
}
