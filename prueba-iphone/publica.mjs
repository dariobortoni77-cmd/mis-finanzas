// Publica y elimina la prueba de avisos en Cloudflare, plan gratuito. Requiere autorización de la persona usuaria. La clave la pone el entorno.
// node prueba-iphone/publica.mjs revisar | publicar | enlace | eliminar     (con NODE_USE_ENV_PROXY=1 delante)
// Solo toca el programa NOMBRE. Nunca imprime el número de cuenta. Si Cloudflare pide pago o cambio de plan, se detiene.
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY && !process.env.CF_API) { console.error('falta NODE_USE_ENV_PROXY=1: la clave la pone el proxy'); process.exit(2); }
import { randomInt } from 'node:crypto'; import { construye } from './construye.mjs';
const NOMBRE = 'norte-prueba-avisos', N2 = 'prueba-n2-', VENCE = Date.parse('2027-01-09T05:59:00Z'), API = process.env.CF_API ?? 'https://api.cloudflare.com/client/v4', H = { Authorization: 'Bearer ' + 'x'.repeat(40) }, PAUSA = +(process.env.PAUSA ?? 4000), ahora = () => +(process.env.AHORA ?? Date.now()), espera = ms => new Promise(r => setTimeout(r, ms)), azar = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[randomInt(36)]).join('');
let cta; const tapa = s => String(s).replaceAll(cta ?? '\0', '…').slice(0, 300);
async function pide(metodo, ruta, cuerpo, { falta } = {}) {
  for (let i = 0; ; i++) {
    const f = cuerpo instanceof FormData, r = await fetch(API + ruta, { method: metodo, headers: f || !cuerpo ? H : { ...H, 'Content-Type': 'application/json' }, body: f ? cuerpo : cuerpo && JSON.stringify(cuerpo) }).catch(e => e); // GET y DELETE se pueden repetir sin efecto
    if (r instanceof Error) { if (metodo !== 'PUT' && metodo !== 'POST' && i < 5) { await espera(PAUSA); continue; } throw Error(tapa(`${metodo} ${ruta}: sin conexión`)); }
    const j = await r.json().catch(() => ({})); if (r.ok && j.success !== false) return j.result ?? j; if (falta && r.status === 404) return null; const m = JSON.stringify(j.errors ?? j);
    if (r.status === 402 || /payment|billing|upgrade|paid plan|credit card/i.test(m)) throw Error('PAGO: Cloudflare pide pago o cambio de plan. No se continúa. ' + tapa(m)); if (r.status === 401 || r.status === 403) throw Error('CLAVE: Cloudflare no aceptó la clave (vencida, revocada o sin permiso).');
    if (['GET', 'DELETE'].includes(metodo) && i < 5 && [409, 429, 500, 502, 503].includes(r.status)) { await espera(PAUSA * 2 ** i); continue; } throw Error(tapa(`${metodo} ${ruta}: ${r.status} ${m}`));
  }
}
const cuentas = await pide('GET', '/accounts'); if (cuentas.length !== 1) throw Error('cuentas visibles: ' + cuentas.length); cta = cuentas[0].id; const W = `/accounts/${cta}/workers`;
const lista = async () => { const w = (await pide('GET', W + '/scripts')).map(x => x.id), b = (await pide('GET', W + '/durable_objects/namespaces?per_page=1000')).filter(x => x.script); return { existe: w.includes(NOMBRE), bases: b.filter(x => x.script === NOMBRE).length, n2: [...w.filter(x => x.startsWith(N2)), ...b.filter(x => x.script.startsWith(N2)).map(x => 'datos de ' + x.script)], ajenos: w.filter(x => x !== NOMBRE && !x.startsWith(N2)).length }; };
const enlace = async () => { const s = await pide('GET', W + '/subdomain', null, { falta: true }), c = (await pide('GET', `${W}/scripts/${NOMBRE}/settings`)).bindings.find(b => b.name === 'CLAVE')?.text; if (!s?.subdomain || !/^[a-z0-9]{32}$/.test(c || '')) throw Error('No se pudo armar el enlace.'); return `https://${NOMBRE}.${s.subdomain}.workers.dev/${c}/`; };
const orden = process.argv[2], l = await lista();
if (orden === 'revisar') console.log(l);
else if (orden === 'enlace') console.log(await enlace());
else if (orden === 'publicar') {
  if (l.n2.length) throw Error('N2 no ha terminado: quedan ' + l.n2.join(', ') + '. No se publicó nada.'); if (l.existe) throw Error('La prueba ya está publicada. Usa «enlace» o «eliminar».'); if (VENCE - ahora() < 36e5 * 40) throw Error('El permiso vence pronto: no alcanza el tiempo para la prueba y su eliminación. No se publicó nada.');
  const codigo = await construye(), f = new FormData(); f.append('metadata', JSON.stringify({ main_module: 'w.js', compatibility_date: '2026-12-01', bindings: [{ type: 'plain_text', name: 'CLAVE', text: azar(32) }, { type: 'durable_object_namespace', name: 'AVISOS', class_name: 'Avisos' }], migrations: { new_tag: 'v1', new_sqlite_classes: ['Avisos'] }, observability: { enabled: false } })); f.append('w.js', new Blob([codigo], { type: 'application/javascript+module' }), 'w.js');
  // Dirección gratuita de la cuenta: solo se crea si no existe. No lleva ningún dato personal
  if (!(await pide('GET', W + '/subdomain', null, { falta: true }))?.subdomain) await pide('PUT', W + '/subdomain', { subdomain: 'n' + azar(14) });
  try { await pide('PUT', `${W}/scripts/${NOMBRE}`, f); await pide('POST', `${W}/scripts/${NOMBRE}/subdomain`, { enabled: true, previews_enabled: false }); console.log(await enlace()); } catch (e) { if ((await lista()).existe) { await pide('DELETE', `${W}/scripts/${NOMBRE}?force=true`); console.error('Publicación incompleta: se eliminó.'); } throw e; }
} else if (orden === 'eliminar') { if (l.existe) await pide('DELETE', `${W}/scripts/${NOMBRE}?force=true`, null, { falta: true }); let q = await lista(); for (let i = 0; i < 8 && (q.existe || q.bases); i++) { await espera(PAUSA * 2); q = await lista(); } if (q.existe || q.bases) throw Error('Sigue visible después de eliminar. Repetir más tarde.'); console.log('ELIMINADO', { programa: q.existe, bases: q.bases, ajenos: q.ajenos }); }
else throw Error('orden desconocida');
