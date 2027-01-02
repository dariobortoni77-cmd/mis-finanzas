// Interpreta frases en español de México y propone un movimiento.
// Funciona con reglas (sin IA). Aprende de las correcciones del usuario.
import { todayStr, addDays, parseD, ymd, holdings, heldAt, heldAll, nameHits, likeFixed, cardStatus } from './core.js';

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// palabra clave -> categoría de gasto
const CAT_WORDS = [
  [/gasolina|gas\b|pemex|oxxo gas|bp\b|shell/, 'Gasolina'],
  [/uber|didi|taxi|metro|camion|estacionamiento|caseta|peaje|transporte/, 'Transporte'],
  [/gym|gimnasio|smart ?fit|sport ?city|membresia/, 'Gimnasio'],
  [/restaurante|cena|cenar|sushi|tacos|pizza|hamburguesa|starbucks|cafe|brunch|desayuno fuera/, 'Restaurantes'],
  [/comida|comi|almuerzo|super|supermercado|walmart|soriana|heb|costco|oxxo|despensa|lunch/, 'Comida'],
  [/antro|bar\b|bares|cerveza|chelas|peda|fiesta|salida|copas|cover|boliche/, 'Salidas y bares'],
  [/tenis|ropa|playera|pantalon|zapatos|sudadera|zara|nike|adidas|h&m/, 'Ropa'],
  [/pelo|corte|barber|barberia|peluqueria|cuidado personal|crema|perfume|shampoo/, 'Cuidado personal'],
  [/proteina|suplemento|creatina|gel|electrolitos|whey/, 'Suplementos'],
  [/inscripcion|triatlon|maraton|carrera|competencia|torneo/, 'Competencias'],
  [/bici|bicicleta|casco|wetsuit|neopreno|tenis de correr|reloj garmin|garmin|equipo/, 'Equipo deportivo'],
  [/natacion|alberca|entrenador|coach|entrenamiento|clase/, 'Entrenamiento'],
  [/vuelo|avion|hotel|airbnb|viaje|hospedaje/, 'Viajes'],
  [/netflix|spotify|apple|icloud|chatgpt|claude|youtube|disney|hbo|max\b|prime|suscripcion|strava|trainingpeaks/, 'Suscripciones'],
  [/celular|telcel|at&t|att\b|recarga|plan de datos/, 'Celular'],
  [/cine|concierto|boletos|juego|videojuego|steam|playstation|xbox|entretenimiento/, 'Entretenimiento'],
  [/doctor|medico|farmacia|medicina|consulta|dentista|salud/, 'Salud'],
  [/curso|libro|colegiatura|escuela|universidad|educacion/, 'Educación'],
  [/regalo|cumpleanos/, 'Regalos'],
  [/amazon|mercado libre|compre|compra/, 'Compras personales']
];

// Busca una cuenta por palabras en la frase
const GENERIC_ACC_WORDS = new Set(['cuenta', 'tarjeta', 'de', 'del', 'la', 'el', 'los', 'las', 'mi', 'mis', 'tu', 'con', 'sin', 'para', 'por', 'una', 'uno', 'otra', 'otro', 'credito', 'debito', 'ahorro', 'efectivo', 'personal', 'inversion', 'casa', 'bolsa', 'banco', 'bancaria', 'propio']);
export function findAccount(s, text, prefer) {
  const accs = s.accounts.filter(a => !a.archived);
  const has = w => text.includes(w);
  const byType = (type, inst) => accs.find(a => a.type === type && (!inst || norm(a.inst || a.name).includes(inst)));
  // Primero, por el nombre o institución que tú le diste a la cuenta (lo más específico gana)
  const words = a => norm(a.name + ' ' + (a.inst || '')).split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !GENERIC_ACC_WORDS.has(w));
  const scored = accs.map(a => ({ a, n: words(a).filter(w => new RegExp(`\\b${w}\\b`).test(text)).length + (prefer && a.block === prefer ? 0.5 : 0) })).filter(x => x.n >= 1).sort((x, y) => y.n - x.n);
  if (scored.length) return scored[0].a;
  if (/efectivo|cash/.test(text)) return byType('efectivo');
  if (/credito|tarjeta de credito|tdc/.test(text)) return byType('credito');
  if (/debito|tarjeta de debito/.test(text)) return byType('debito');
  if (/ahorro/.test(text)) return accs.find(a => a.block === 'ahorro');
  return null;
}

function parseAmount(text) {
  const m = text.match(/\$?\s*(\d{1,3}(?:[,\s]\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(k|mil)?/);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/[,\s]/g, '') + (m[2] ? '.' + m[2] : ''));
  if (m[3]) n *= 1000;
  return n;
}

function parseDate(text, base) {
  const t = base || todayStr();
  if (/antier|antes de ayer/.test(text)) return addDays(t, -2);
  if (/\bayer\b/.test(text)) return addDays(t, -1);
  const days = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const m = text.match(/\bel (domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/);
  if (m) { const d = parseD(t); const target = days.indexOf(m[1]); let back = (d.getDay() - target + 7) % 7 || 7; d.setDate(d.getDate() - back); return ymd(d); }
  const dm = text.match(/\b(?:el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) { const y = dm[3] ? (dm[3].length === 2 ? 2000 + +dm[3] : +dm[3]) : parseD(t).getFullYear(); const d = new Date(y, +dm[2] - 1, +dm[1]); if (!isNaN(d)) return ymd(d); }
  return t;
}

const TICKER_WORDS = { nvidia: 'NVDA', nvda: 'NVDA', voo: 'VOO', 'sp500': 'VOO', 's&p': 'VOO', apple: 'AAPL', microsoft: 'MSFT', amazon: 'AMZN', google: 'GOOGL', tesla: 'TSLA', meta: 'META' };

// base: fecha (AAAA-MM-DD) desde la que se interpretan "hoy", "ayer", etc.
function bizRegex(s) {
  const w = s.accounts.filter(a => a.type === 'negocio').flatMap(a => norm(a.name).split(/[^a-z0-9]+/)).filter(x => x.length >= 3 && x !== 'negocio');
  return new RegExp(['negocio', ...w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))].join('|'));
}
export function parse(s, raw, base) {
  const text = norm(raw);
  const amt = parseAmount(text);
  const date = parseDate(text, base);
  const out = { date, desc: raw.trim().slice(0, 80), confidence: 'media' };
  const accs = s.accounts.filter(a => !a.archived);
  const debit = accs.find(a => a.type === 'debito' && a.block === 'cotidiano') || accs.find(a => a.type === 'debito');
  const credit = accs.find(a => a.type === 'credito');
  const fuel = accs.find(a => a.type === 'negocio');
  const recur = kind => cat => s.recurring.find(r => r.kind === kind && r.cat === cat && r.active);

  // --- Negocio propio ---
  const bizRe = bizRegex(s);
  if (bizRe.test(text)) {
    if (/sueldo|me pago|nomina/.test(text)) return { ...out, kind: 'ingreso', cat: 'Negocio – sueldo', amt, acc: debit?.id };
    if (/utilidad|dividendo|reparto|ganancias/.test(text)) return { ...out, kind: 'ingreso', cat: 'Negocio – utilidades', amt, acc: debit?.id };
    if (/devolvio|devolucion|regreso|me pago el prestamo/.test(text)) return { ...out, kind: 'transfer', sub: 'negocio_dev', amt, acc: fuel?.id, to: debit?.id };
    if (/reembols/.test(text)) return { ...out, kind: 'transfer', sub: 'negocio_dev', amt, acc: fuel?.id, to: debit?.id, desc: 'Reembolso del negocio' };
    if (/prest/.test(text)) return { ...out, kind: 'transfer', sub: 'negocio_prest', amt, acc: findAccount(s, text.replace(new RegExp(bizRe.source, 'g'), ''))?.id || debit?.id, to: fuel?.id };
    return { ...out, kind: 'transfer', sub: 'negocio_aport', amt, acc: findAccount(s, text.replace(new RegExp(bizRe.source, 'g'), ''))?.id || debit?.id, to: fuel?.id };
  }

  // --- Ingresos ---
  if (/mama|mami|papa|papi|familia|apoyo|domingo de/.test(text) && /deposit|mando|dio|paso|transfiri|llego|recibi|apoyo/.test(text)) {
    const r = recur('ingreso')('Apoyo familiar');
    return { ...out, kind: 'ingreso', cat: 'Apoyo familiar', amt: amt ?? r?.amt, acc: r?.acc || debit?.id, recur: r?.id, confidence: 'alta' };
  }
  if (/sueldo|nomina|quincena|me pagaron|me pago la empresa|practicas/.test(text) && !/pague/.test(text)) {
    const r = recur('ingreso')('Sueldo');
    return { ...out, kind: 'ingreso', cat: 'Sueldo', amt: amt ?? r?.amt, acc: r?.acc || debit?.id, recur: r?.id, confidence: 'alta' };
  }

  // --- Rendimientos / intereses ---
  if (/retir|saque/.test(text) && /rendimiento|interes|ganancia/.test(text)) {
    const from = findAccount(s, text, 'patrimonio') || accs.find(a => a.block === 'patrimonio' && a.type === 'ahorro');
    return { ...out, kind: 'transfer', sub: 'retiro_rend', amt, acc: from?.id, to: debit?.id };
  }
  if (/rendimiento|interes|intereses/.test(text)) {
    const a = findAccount(s, text, 'patrimonio') || accs.find(a => a.block === 'patrimonio' && a.type === 'ahorro');
    return { ...out, kind: 'rendimiento', amt, acc: a?.id };
  }
  if (/dividendo/.test(text)) {
    const tk = Object.entries(TICKER_WORDS).find(([w]) => text.includes(w))?.[1];
    const a = accs.find(a => a.type === 'inversion');
    return { ...out, kind: 'dividendo', amt, acc: a?.id, ticker: tk };
  }

  // --- Reembolsos ---
  if (/reembolso|me devolvieron|devolucion/.test(text)) {
    const cat = CAT_WORDS.find(([re]) => re.test(text))?.[1] || 'Compras personales';
    return { ...out, kind: 'reembolso', amt, cat, acc: findAccount(s, text)?.id || debit?.id };
  }

  // --- Pago de tarjeta ---
  if (/pague (mi |la )?tarjeta|pago (de )?(la )?tarjeta|pague (el )?credito/.test(text)) {
    const cs = credit ? cardStatus(s, credit.id) : null;
    const debt = cs ? (cs.known && cs.toPay > 0 ? cs.toPay : Math.max(0, cs.debt)) : 0;
    return { ...out, kind: 'transfer', sub: 'pago_tarjeta', amt: amt ?? (debt || null), acc: debit?.id, to: credit?.id, confidence: 'alta' };
  }

  // --- Depósito de efectivo ---
  if (/deposite (el )?efectivo|deposite cash|meti efectivo al banco/.test(text)) {
    const cash = accs.find(a => a.type === 'efectivo');
    return { ...out, kind: 'transfer', sub: 'deposito_efectivo', amt, acc: cash?.id, to: debit?.id };
  }

  // --- Compra / venta de inversiones ---
  const tkWord = Object.entries(TICKER_WORDS).find(([w]) => new RegExp('\\b' + w.replace(/[&.]/g, '\\$&') + '\\b').test(text));
  const tkUpper = raw.match(/\b([A-Z]{2,5})\b/);
  const accWords = new Set(s.accounts.flatMap(a => norm(a.name + ' ' + (a.inst || '')).split(/[^a-z0-9]+/)));
  const ticker = tkWord?.[1] || (tkUpper && !/^(MXN|USD|ETF|SIC|BMV)$/.test(tkUpper[1]) && !accWords.has(tkUpper[1].toLowerCase()) ? tkUpper[1] : null);
  if (ticker && /compre|compra|invert|meti/.test(text)) {
    const a = accs.find(a => a.type === 'inversion');
    const qtyM = text.match(/(\d+(?:\.\d+)?)\s*(acciones|titulos|acc)/);
    return { ...out, kind: 'compra', ticker, amt: qtyM ? null : amt, qty: qtyM ? +qtyM[1] : null, acc: a?.id };
  }
  if (ticker && /\b(vendi(?!ng\b|eron\b)\w*|vendo|ventas?)\b/.test(text)) {
    // La casa que mencionas; si no, donde más títulos tienes
    const said = findAccount(s, text), all = holdings(s), most = heldAll(all, ticker), h = said?.type === 'inversion' ? heldAt(all, ticker, said.id) : most;
    const a = said?.type === 'inversion' ? said : h ? accs.find(a => a.id === h.acc) : accs.find(a => a.type === 'inversion');
    const qtyM = text.match(/(\d+(?:\.\d+)?)\s*(acciones|titulos|acc)/);
    return { ...out, kind: 'venta', ticker, amt: qtyM ? null : amt, qty: qtyM ? +qtyM[1] : (h?.rows?.[0] || h)?.qty || null, acc: a?.id || h?.acc };
  }

  // --- Transferencias entre cuentas propias ---
  const mv = text.match(/(meti|pase|transferi|movi|mande|aparte|guarde|deposite)\b(.*?)\b(a|al|en)\b (.*)$/);
  if (mv) {
    const dest = findAccount(s, mv[4]);
    const orig = findAccount(s, mv[2]) || (dest?.id !== debit?.id ? debit : null);
    if (dest) {
      const b1 = orig?.block, b2 = dest.block;
      let sub = 'general';
      if (b2 === 'ahorro' && b1 !== 'ahorro') sub = 'ahorro';
      else if (b2 === 'patrimonio' && b1 !== 'patrimonio') sub = 'inversion';
      else if (b1 === 'patrimonio' && b2 !== 'patrimonio') sub = 'retiro_capital';
      return { ...out, kind: 'transfer', sub, amt, acc: orig?.id, to: dest.id };
    }
  }

  // --- Gasto (por defecto) ---
  const learned = Object.entries(s.learn || {}).find(([w]) => w.length > 2 && text.includes(w));
  const cat = learned?.[1].cat || CAT_WORDS.find(([re]) => re.test(text))?.[1] || 'Otros gastos';
  // "Agua de 30 en el gimnasio" no es la mensualidad del gimnasio
  const hits = r => nameHits(r.name, text).hits, far = r => (amt == null ? 0 : Math.abs(r.amt - amt));
  const r = s.recurring.filter(r => r.kind === 'gasto' && r.active && !r.del && hits(r) && (amt == null || likeFixed(amt, r.amt))).sort((a, b) => hits(b) - hits(a) || far(a) - far(b))[0];
  const acc = findAccount(s, text)?.id || learned?.[1].acc || r?.acc || s.settings.defaultAcc || credit?.id || debit?.id;
  return { ...out, kind: 'gasto', amt: amt ?? r?.amt, cat: r?.cat || cat, acc, recur: r?.id, confidence: learned || CAT_WORDS.some(([re]) => re.test(text)) ? 'alta' : 'baja' };
}

// Memoriza la palabra principal de la descripción con la categoría y cuenta elegidas
export function learn(s, desc, cat, acc) {
  const stop = new Set(['gaste', 'pague', 'compre', 'en', 'de', 'con', 'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'mi', 'mis', 'por', 'para', 'al', 'a', 'y', 'pesos', 'tarjeta', 'credito', 'debito', 'efectivo', 'ayer', 'hoy', 'antier']);
  const words = norm(desc).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter(w => w.length > 2 && !stop.has(w) && !/^\d+$/.test(w) && w !== 'mil');
  if (!words.length || !cat) return;
  s.learn ||= {};
  s.learn[words[0]] = { cat, acc };
}
