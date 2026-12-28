// Investigación crítica: el mismo trabajo a favor y en contra, y contra qué habría que compararlo. EXPERIMENTAL: no dice qué comprar.
// No hay probabilidades ni calificación de confianza. Las tasas de falsas alarmas de las simulaciones miden al método en mundos inventados,
// no la posibilidad de acertar con una inversión, y por eso aquí no aparecen.
import { needed } from './clases.js';
import { discover } from './cartera.js';
const n1 = n => (Math.round(n * 10) / 10).toString().replace('-', '−'), pc = n => n1(n * 100) + '%';
export const AVISO = 'Experimental. El Radar todavía no demuestra que sus ideas rindan más que un ETF amplio. Solo se sigue con dinero virtual.';
export const ESTADO = { estudiar: 'Merece estudiarse', falta: 'Falta información para juzgarla', debil: 'Los argumentos en contra pesan más' };
// Reglas escritas, siempre las mismas. Cada una dice qué la haría cambiar
export function critica(sh, { cetes = null, tbill = null, tengo = null } = {}) {
  const favor = sh.pro.map(x => ({ ...x })), contra = sh.con.map(x => ({ ...x })), faltan = sh.missing.map(x => `Falta: ${x}.`), sc = sh.scen, alt = [], segura = tbill ?? cetes, need = needed(sh.m, sc, segura);
  if (sc?.ok) { (sc.adverse.total < 0 ? contra : favor).push({ t: `En el escenario adverso ${sc.adverse.total < 0 ? 'perderías' : 'ganarías'} ${pc(Math.abs(sc.adverse.total))} en ${sc.years} años.`, src: [], calc: true }); if (segura != null) { alt.push({ name: tbill != null ? 'Bonos cortos de EE. UU.' : 'CETES (en pesos)', annual: segura, dif: sc.base.annual - segura }); if (sc.base.annual <= segura) contra.push({ t: `Ni en el escenario base le gana a lo seguro: ${pc(sc.base.annual)} al año contra ${pc(segura)}.`, src: [], calc: true, severe: true }); } } else faltan.push(sc?.why || 'No hay escenarios.');
  if (need && sh.m.growth3 != null && need.growth > Math.max(sh.m.growth3, 0) + .02) contra.push({ t: `Para rendir igual que lo seguro tendría que crecer ${pc(need.growth)} al año; ha crecido ${pc(sh.m.growth3)}.`, src: [], calc: true });
  if (tengo?.via > 0) contra.push({ t: `Ya tienes ${pc(tengo.via)} de tu dinero en ella, contando tus ETFs.`, src: [], calc: true }); alt.push({ name: 'ETF amplio', annual: null, dif: null, t: 'Es la comparación más exigente: ya incluye a esta empresa y no depende de acertar.' }, { name: 'No hacer nada', annual: null, dif: null, t: 'No cuesta comisiones ni impuestos y conserva tu dinero disponible.' });
  // Si nadie encontró algo en contra no es buena señal: es investigación incompleta
  const preguntas = [...(contra.length ? [] : ['¿Qué diría alguien que la está vendiendo? No hay nada en contra: falta buscar.']), ...(sh.quality?.ok?.length ? [] : ['¿Qué dicen sus reportes sobre riesgos y competencia? Nadie los ha leído.']), ...(sh.moat && /Falta saber/.test(sh.moat) ? ['¿Por qué conserva su margen? ¿Qué impediría que un competidor se lo quite?'] : []), '¿Qué tendría que pasar para aceptar que la idea estaba equivocada?'];
  const grave = contra.some(c => c.severe), estado = sh.uncertainty.level === 'alta' || !sc?.ok || !contra.length ? 'falta' : grave || contra.length > favor.length ? 'debil' : 'estudiar';
  return { key: sh.key, name: sh.name, sector: sh.sector, estado, label: ESTADO[estado], favor, contra, faltan, alternativas: alt, preguntas, incertidumbre: sh.uncertainty, simulado: true, aviso: AVISO };
}
// Comparación semanal: solo lo que el Radar eligió con sus reglas. Aquí no se vuelve a ordenar por "potencial"
export function compara(v, sc, { held = [], funds = {} } = {}) {
  if (sc.stale) return { fecha: v.date, rows: [], nada: true, why: sc.stale, aviso: AVISO }; const l = Object.values(sc.strategies)[0], hoy = sc.strategies.compuesta || l, d = discover(hoy?.hoy || [], held, funds), rows = d.filter(i => i.sheet).map(i => ({ ...critica(i.sheet, { cetes: sc.cetes == null ? null : sc.cetes / 100, tbill: (x => (x == null ? null : x / 100))(v.macro('tbill', 21)?.value), tengo: i }), nueva: i.outside }));
  const o = { estudiar: 0, falta: 1, debil: 2 }; rows.sort((a, b) => o[a.estado] - o[b.estado] || a.contra.length - b.contra.length || (a.key < b.key ? -1 : 1)); const nada = !rows.some(r => r.estado === 'estudiar');
  return { fecha: v.date, rows, nada, revisadas: sc.total, why: nada ? 'Ninguna idea aguantó los argumentos en contra. Esta semana lo mejor es no agregar nada.' : null, aviso: AVISO };
}
