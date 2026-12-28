// Vigila páginas y documentos oficiales. Avisa que algo cambió y enseña qué; nunca cambia una tasa ni una condición por su cuenta.
// Solo páginas públicas y en una lista cerrada: no recibe, ni puede inferir, qué cuentas tienes. APAGADO: ninguna fuente está conectada.
// uso: 'libre' | 'permitido' | 'por revisar' | 'no'. Una fuente que no esté revisada no se consulta.
export const FUENTES = [
  { id: 'banxico-sie', nombre: 'Banxico, series', url: 'https://www.banxico.org.mx/SieAPIRest/service/v1', que: 'tasas, inflación, UDI y dólar', uso: 'por revisar' }, { id: 'banxico-tarjetas', nombre: 'Banxico, comparativo de tarjetas', url: 'https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp', que: 'anualidad y CAT', uso: 'por revisar' },
  { id: 'condusef-tarjetas', nombre: 'CONDUSEF, tarjetas', url: 'https://tarjetas.condusef.gob.mx/index.php', que: 'comparador de tarjetas', uso: 'por revisar' }, { id: 'cnbv-alertas', nombre: 'CNBV, alertas tempranas', url: 'https://www.cnbv.gob.mx/PRENSA/Paginas/Alertas-Tempranas.aspx', que: 'capitalización de bancos y SOFIPOs', uso: 'por revisar' }];
export const nuevo = () => ({ v: 1, texto: null, desde: 0, visto: 0, pend: null, fallas: 0, hasta: 0, tipo: null });
const MAX = 2e6, DIA = 864e5, MES = '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)';
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ' };
export const limpia = h => String(h).replace(/<(script|style|noscript|svg|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?(p|div|li|tr|h\d|br|table|section|article|ul|ol)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, n) => (+n < 0x110000 ? String.fromCodePoint(+n) : ' ')).replace(/&(\w+);/g, (m, k) => ENT[k] ?? ' ').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
// Frases con una cifra que importa: porcentaje, pesos, plazo o vigencia. El reloj de la página y los contadores de visitas no cuentan
const DATO = new RegExp(`\\d+(?:[.,]\\d+)?\\s?%|\\$\\s?\\d[\\d,.]*|\\b\\d+\\s(?:días|meses|años|UDIS?)\\b|\\b\\d{1,2} de ${MES}(?: de \\d{4})?`, 'gi'), RUIDO = /visitas|visitante|hora de consulta|fecha de consulta|última actualización|derechos reservados|©|sesión/i;
export const datos = lineas => [...new Set(lineas.filter(l => !RUIDO.test(l) && l.match(DATO)).map(l => l.slice(0, 240)))].slice(0, 300);
const base = l => l.replace(DATO, '#').toLowerCase();
export function diferencias(a, b) {
  const A = new Set(a), B = new Set(b), sale = a.filter(l => !B.has(l)), entra = b.filter(l => !A.has(l)), l = []; for (const n of entra) { const i = sale.findIndex(v => base(v) === base(n)); if (i >= 0) l.push({ antes: sale.splice(i, 1)[0], ahora: n }); else l.push({ antes: null, ahora: n }); } return [...l, ...sale.map(v => ({ antes: v, ahora: null }))];
}
// r: { status, tipo, texto, largo, espera, url } de la consulta, o { error }. Devuelve { estado, cambios? } y guarda en e
export function revisa(e, r, ahora, { minimo = 3 } = {}) {
  if (ahora < e.visto) return { estado: 'reloj' }; const mal = (tipo, h) => { e.fallas++; e.tipo = tipo; e.hasta = ahora + Math.max((r.espera || 0) * 1e3, h * 36e5 * Math.min(2 ** (e.fallas - 1), 16)); return { estado: tipo }; };
  if (r.error || r.status >= 500) return mal('caida', 6); if (r.status === 429) return mal('pausa', 24); if ([401, 402, 403, 451].includes(r.status)) return mal('no permite', 24 * 7); if ([404, 410].includes(r.status) || (r.status >= 300 && r.status < 400)) return mal('se movio', 24); if (r.status !== 200) return mal('caida', 6);
  if (typeof r.texto !== 'string' || r.texto.length > MAX || (r.largo > 0 && r.texto.length < r.largo * .98)) return mal('incompleta', 6); if (r.tipo && !/html|text|json/i.test(r.tipo)) return mal('formato', 24);
  const d = datos(limpia(r.texto)), antes = e.texto; if (d.length < minimo || (antes && d.length < antes.length * .4)) return mal('formato', 24); // casi todo desapareció: rediseño o página de error, no una baja de tasas
  e.fallas = 0; e.tipo = null; e.hasta = 0; e.visto = ahora; if (!antes) { Object.assign(e, { texto: d, desde: ahora }); return { estado: 'primera' }; }
  const c = diferencias(antes, d); if (!c.length) { e.pend = null; return { estado: 'igual' }; } const h = JSON.stringify(d);
  // Un cambio se cree cuando se lee igual dos veces, con medio día de diferencia
  if (e.pend?.h !== h) { e.pend = { h, t: ahora }; return { estado: 'por confirmar' }; } if (ahora - e.pend.t < DIA / 2) return { estado: 'por confirmar' };
  Object.assign(e, { texto: d, desde: ahora, pend: null }); return { estado: 'cambio', cambios: c.slice(0, 20), mas: Math.max(0, c.length - 20) };
}
export const puede = (f, e, ahora) => (['libre', 'permitido'].includes(f.uso) && f.url.startsWith('https://') ? ahora >= e.hasta : false);
// Lo que se cuenta en Norte. Una falla corta no se avisa; una larga sí, una vez
export function hecho(f, e, r, ahora) {
  if (r.estado === 'cambio') return { clave: 'doc:' + f.id, tema: 'tasas', grav: 2, nivel: 0, dato: { nombre: f.nombre, url: f.url, cambios: r.cambios }, hasta: ahora + 7 * DIA };
  return e.fallas && ahora - (e.visto || ahora) > 21 * DIA ? { clave: 'doc-falla:' + f.id, tema: 'sistema', grav: 1, nivel: 0, dato: { nombre: f.nombre, tipo: e.tipo, visto: e.visto }, hasta: ahora + 7 * DIA } : null;
}
