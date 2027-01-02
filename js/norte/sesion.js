// La sesión de Norte, sin pantalla: abre, protege, guarda, junta pestañas y sincroniza. Ninguna vista toca el almacenamiento.
// Reutiliza la bóveda (vault.js), la unión y el ciclo de subida (sync.js) y los modos (panel/modo.js). Aquí no hay cuentas ni cálculos.
// Regla: una acción termina cuando lo guardado quedó guardado. Si falla, la memoria vuelve a lo último guardado y se lanza un error.
import * as C from '../core.js';
import * as V from '../vault.js';
import * as Y from '../sync.js';
import { alinea } from '../situacion/cortes.js';
import * as M from '../panel/modo.js';
import { copiaDe } from '../diario.js';
import { hash } from '../dobles.js';
import * as F from '../comprobantes.js';
// Lo guardado en el dispositivo se comprime antes de cifrar: Safari da unos 5 MB y cinco años de uso no cabrían. La app publicada no cambia
const CHICO = { z: true };
const copia = copiaDe, LLENO = 'No se pudo guardar y no cambió nada. Revisa el espacio de este dispositivo.', ROTO = 'No se guardó: lo que había en este dispositivo no se puede leer.';
const igual = (a, b) => Y.same({ ...a, savedAt: 0 }, { ...b, savedAt: 0 });
export class Cerrada extends Error { constructor() { super('Norte está bloqueado.'); this.code = 'cerrada'; } }

// donde: almacenamiento del dispositivo. demo: el de la demostración. avisa(que): 'estado' | 'modo' | 'nube' | 'cerrada', para que la vista se redibuje
export function crea({ prefijo = 'norte-prueba/', donde, demo, ejemplo, avisa = () => {}, red = null }) {
  const caja = M.caja(prefijo, donde), demoCaja = M.caja(M.DEMO, demo), abre = M.sesiones({ real: caja, demo, ejemplo, nuevo: C.emptyState });
  const recordado = () => (caja.lee('oculto') || caja.ilegible('oculto') ? 'oculto' : 'normal'); // ante la duda, oculto
  let ses, base, visto, mia = null, dek = null, nube = null, modo = demoCaja.lee('activo') ? 'demo' : recordado();
  const S = () => ses.estado, hayBoveda = () => caja.crudo('boveda') != null, protegido = () => !ses.demo && hayBoveda(), cerrada = () => protegido() && !dek;
  function toma(esDemo) { ses = esDemo ? abre.demo() : abre.normal(); base = copia(ses.estado); visto = esDemo ? null : caja.crudo('estado'); }
  // Siempre el mismo objeto: un formulario abierto sigue escribiendo en el estado vivo
  function reemplaza(n) { const s = S(); for (const k of Object.keys(s)) if (!(k in n)) delete s[k]; Object.assign(s, n); if (ses.demo) s.demo = true; }
  const junta = otro => { reemplaza(Y.merge(copia(S()), otro)); alinea(S()); S().savedAt = C.now(); };

  // ---------- Copias de antes de restaurar ----------
  // Restaurar quita movimientos. Los que ya estaban guardados y no quedan en ningún otro lado se conservan en una copia, que nunca pisa a otra: las borras tú
  const ordena = x => (Array.isArray(x) ? x.map(ordena) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, ordena(x[k])])) : x), sello = s => { const { savedAt, resetAt, log, ...x } = s; return hash(JSON.stringify(ordena({ ...x, wealth: { ...x.wealth, journal: null } }))); };
  const copias = () => { const l = (caja.lee('previas') || []).filter(x => caja.crudo(x.k) != null); return caja.crudo('previa') != null && !l.some(x => x.k === 'previa') ? [{ k: 'previa', at: 0 }, ...l] : l; };
  const ponCopia = b => { const l = copias(), nom = i => (i === 1 ? 'previa' : `previa-${i}`); let i = 1; while (caja.crudo(nom(i)) != null) i++; const k = nom(i); caja.pon(k, b); try { caja.pon('previas', [...l, { k, at: Date.now() }]); } catch (e) { caja.borra(k); throw e; } return k; };
  const quitaCopia = k => { const l = copias().filter(x => x.k !== k); caja.borra(k); if (l.length) caja.pon('previas', l); else caja.borra('previas'); };
  const leeCopia = async k => { const p = caja.lee(k); return p && protegido() ? V.decryptJSON(dek, p, 'previa') : p; };
  // Todo lo que escribes tú, con su contenido: no basta con contar movimientos, también se pierde un monto corregido, una cuenta o un presupuesto
  const LISTAS = ['tx', 'accounts', 'recurring', 'goals', 'review'], RIQUEZA = ['refs', 'reserves', 'products', 'plans', 'limits', 'cards', 'insts'], SIN = /^(choque:|wiped$|inicio:(paso|terminado|respuestas)$)/;
  function retrato(s) {
    const m = new Map(), pon = (k, x) => { const { upd, ts, at, ...v } = x; m.set(k, x.del ? null : JSON.stringify(ordena(v))); }; for (const k of LISTAS) for (const x of s[k] || []) pon(`${k}|${x.id}`, x); for (const k of RIQUEZA) for (const x of s.wealth?.[k] || []) pon(`${k}|${x.id}`, x);
    for (const [k, v] of Object.entries(s.budgets || {})) m.set(`budgets|${k}`, String(v)); for (const k of s.customCats || []) m.set(`cat|${JSON.stringify(k)}`, '1'); for (const [k, x] of Object.entries(s.wealth?.cfg || {})) if (!SIN.test(k) && x.v != null) m.set(`cfg|${k}`, JSON.stringify(ordena(x.v))); return m;
  }
  // Lo que tenía «de» y la restauración de «gana» quita o cambia. Un borrado total lo pediste tú: no deja copia
  const perdidos = (de, gana) => { if ((gana.resetAt || 0) <= (de.resetAt || 0) || (gana.wealth?.cfg?.wiped?.v || 0) >= gana.resetAt) return []; const q = retrato(Y.merge(copia(de), gana)); return [...retrato(de)].filter(([k, v]) => v != null && q.get(k) !== null && q.get(k) !== v); };
  const cubre = (c, l) => { if (!c?.tx) return false; const q = retrato(c); return l.every(([k, v]) => q.get(k) === v); }, SINCOPIA = 'Se restauró un respaldo en otro lado, pero aquí no hay espacio para conservar tu copia de antes. No se aplicó.';
  const anotaCopia = (b, n) => { try { ponCopia(b); caja.pon('pref-restaurado', { n, at: Date.now() }); } catch (e) { throw Object.assign(new Error(SINCOPIA), { code: 'copia' }); } };
  function cuidaClaro(de, gana) { const l = perdidos(de, gana); if (l.length && !copias().some(x => cubre(caja.lee(x.k), l))) anotaCopia(copia(de), l.length); }
  async function cuida(de, gana) {
    if (ses.demo) return; if (!protegido()) return cuidaClaro(de, gana); const l = perdidos(de, gana), k = dek; if (!l.length) return;
    for (const x of copias()) if (cubre(await leeCopia(x.k).catch(() => null), l)) return; if (!k || dek !== k) throw new Cerrada(); const b = await V.encryptJSON(k, de, 'previa', CHICO); if (dek !== k) throw new Cerrada(); anotaCopia(b, l.length);
  }
  const une = async otro => { await cuida(S(), otro); await cuida(otro, S()); junta(otro); };
  // Otra pestaña pudo guardar y todavía no avisar. Se lee lo guardado antes de decidir qué se pierde
  async function alDia() { const t = caja.crudo('estado'); if (ses.demo || t == null || t === visto) return false; let o; try { o = protegido() ? await descifra(t) : JSON.parse(t); if (!M.aceptaReal(o)) throw new Error('inválido'); } catch (e) { throw new Error(ROTO); } await une(o); base = copia(S()); visto = t; return true; }

  // Una cosa a la vez: una acción tuya, lo que llega de otra pestaña o lo que trae la nube
  let fila = Promise.resolve(); const turno = f => { const r = fila.then(f); fila = r.catch(() => {}); return r; };
  const descifra = async (t, k = dek) => { const s = await V.decryptJSON(k, JSON.parse(t), 'state'); if (!M.aceptaReal(s)) throw new Error('inválido'); return s; };

  const danado = () => !ses.demo && (protegido() ? caja.ilegible('estado') : ses.danado());
  function guardaClaro() { // sin contraseña o en la demostración: se escribe en el momento
    const s = S(); C.stampChanges(base, s); s.savedAt = C.now(); const otro = ses.lee('estado');
    if (otro && !ses.danado() && !!otro.demo === ses.demo && otro.savedAt !== base.savedAt && otro.savedAt > 0) { if (!ses.demo) { cuidaClaro(s, otro); cuidaClaro(otro, s); } junta(otro); }
    ses.guarda(); base = copia(s); if (!ses.demo) visto = caja.crudo('estado');
  }
  async function guardaCifrado() {
    if (!dek) throw new Cerrada(); const k = dek, s = S(); C.stampChanges(base, s); s.savedAt = C.now();
    for (let i = 0; i < 20; i++) {
      const hay = caja.crudo('estado'); if (hay !== visto && hay != null) { let otro; try { otro = await descifra(hay); } catch (e) { throw Object.assign(new Error(ROTO), { roto: true }); } await une(otro); }
      const txt = JSON.stringify(S()), b = await V.encryptJSON(k, txt, 'state', CHICO); if (dek !== k) throw new Cerrada(); if (caja.crudo('estado') !== hay) continue;
      caja.pon('estado', b); visto = caja.crudo('estado'); base = JSON.parse(txt); return;
    } throw new Error('ocupado');
  }
  const falla = e => { if (e.code === 'cerrada') throw e; reemplaza(copia(base)); throw new Error(e.code === 'copia' ? e.message : e.roto || danado() ? ROTO : LLENO); };
  function guarda() { if (protegido()) return guardaCifrado().then(() => { programa(); return true; }, falla); try { guardaClaro(); } catch (e) { falla(e); } programa(); return true; }

  // ---------- Otras pestañas ----------
  // Si a lo que llega le faltaba algo de aquí (guardaron a la vez), se vuelve a guardar completo
  async function llega(k, nuevo) {
    if (k === prefijo + 'oculto' || k === null) { if (!ses.demo && recordado() !== modo) { modo = recordado(); avisa('modo'); } }
    if (k === prefijo + 'boveda') { mia = null; dek = null; nube = null; if (!ses.demo) cierra(); return; } if (ses.demo || k !== prefijo + 'estado' || nuevo == null || cerrada()) return;
    return turno(async () => {
      let n = null; try { n = protegido() ? await descifra(nuevo) : JSON.parse(nuevo); } catch (e) { /* ilegible: no se adopta */ } if (!n || !M.aceptaReal(n)) return avisa('estado');
      if (igual(n, S())) { S().savedAt = n.savedAt; base = copia(S()); visto = caja.crudo('estado'); return; }
      try { await une(n); } catch (e) { avisa('estado', e.message); return; } if (igual(n, S())) { S().savedAt = n.savedAt; visto = nuevo; base = copia(S()); } else { const s = copia(S()); base = s; try { await guarda(); } catch (e) { avisa('estado', e.message); return; } } avisa('estado');
    });
  }

  // ---------- Contraseña ----------
  // Cifra, vuelve a leer y compara; solo entonces deja de existir lo que estaba sin cifrar
  const protege = async clave => {
    if (ses.demo || hayBoveda() || ses.danado()) throw new Error('Ahora no se puede poner una contraseña.'); if (String(clave).length < 10) throw new Error('Usa al menos 10 caracteres.');
    const { vault, dek: k } = await V.createVault(clave), antes = caja.crudo('estado'), txt = JSON.stringify(S()), b = JSON.stringify(await V.encryptJSON(k, txt, 'state', CHICO)), prueba = await V.unlockWithSecret(JSON.parse(JSON.stringify(vault)), clave), viejas = []; for (const x of copias()) viejas.push([x.k, caja.crudo(x.k), await V.encryptJSON(k, caja.lee(x.k), 'previa', CHICO)]); // las copias de antes también dejan de ser legibles
    if (JSON.stringify(await V.decryptJSON(prueba, JSON.parse(b), 'state')) !== txt || caja.crudo('estado') !== antes) throw new Error('La comprobación no coincidió. Nada cambió.');
    try { caja.pon('boveda', vault); caja.pon('estado', JSON.parse(b)); for (const [q, , box] of viejas) caja.pon(q, box); } catch (e) { caja.borra('boveda'); for (const [q, era] of viejas) donde.setItem(prefijo + q, era); if (antes != null) donde.setItem(prefijo + 'estado', antes); throw new Error(LLENO); }
    dek = k; visto = caja.crudo('estado'); base = copia(S());
  };
  async function desbloquea(clave) {
    const v = caja.lee('boveda'); if (!v) throw new Error('No se pudo leer la protección de este dispositivo.'); const k = await V.unlockWithSecret(v, clave), suyo = ses, sello = caja.crudo('boveda');
    // La llave y los datos entran juntos. Si la llave entrara antes, algo que esperaba turno guardaría un estado vacío encima del tuyo
    for (let i = 0; i < 20; i++) {
      const t = caja.crudo('estado'), c = caja.lee('nube'); let s = null;
      if (t != null) try { s = await descifra(t, k); } catch (e) { throw new Error('La contraseña es correcta, pero lo guardado no se puede leer. No lo cambié.'); }
      const n = c ? await V.decryptJSON(k, c, 'sync').catch(() => null) : null; if (ses !== suyo || caja.crudo('boveda') !== sello) throw new Cerrada(); if (caja.crudo('estado') !== t) continue; // otra pestaña guardó: se lee lo nuevo
      reemplaza(s || C.emptyState()); visto = t; base = copia(S()); dek = k; nube = n; programa(300); return;
    } throw new Error('Norte está ocupado en otra pestaña. Intenta otra vez.');
  }
  function cierra() { if (!hayBoveda()) return false; clearTimeout(reloj); dek = null; nube = null; mia = null; if (!ses.demo) { reemplaza(C.emptyState()); base = copia(S()); avisa('cerrada'); } return true; }

  // ---------- Sincronización: el mecanismo de siempre (sync.js). red: por dónde salen los pedidos; en pruebas, una nube ficticia ----------
  let reloj, corriendo = null, otra = false; const puedeNube = () => ses.permite('sincronizar') && protegido() && !!dek;
  const anota = async x => { nube = { ...nube, ...x }; caja.pon('nube', await V.encryptJSON(dek, nube, 'sync')); };
  function programa(ms = 2500) { if (!nube || ses.demo) return; clearTimeout(reloj); reloj = setTimeout(() => sincroniza().catch(() => {}), ms); reloj.unref?.(); }
  async function conecta({ owner, repo, token, clave }) {
    if (!red) throw new Error('La sincronización no está disponible en esta prueba.'); if (!puedeNube()) throw new Error(ses.demo ? 'La demostración no se sincroniza.' : 'Primero protege Norte con una contraseña.'); if (String(clave || '').length < 10) throw new Error('La contraseña de sincronización necesita al menos 10 caracteres.');
    const st = new Y.GitHubStore({ owner, repo, token }, red); await st.check(); const r = await st.get(), salt = r ? Y.saltOf(r.text) : Y.newSalt(), key = await Y.deriveKey(clave, salt); if (r) await Y.open(r.text, key).catch(() => { throw Object.assign(new Error('La contraseña de sincronización no coincide.'), { code: 'pass' }); });
    await anota({ owner, repo, token, key, salt, last: null, err: null }); sincroniza().catch(() => {}); // no se espera: quien conecta ocupa el turno, y sincronizar lo necesita
  }
  function sincroniza() { if (corriendo) { otra = true; return corriendo; } corriendo = (async () => { let ok; do { otra = false; ok = await una(); } while (otra); return ok; })().finally(() => { corriendo = null; }); return corriendo; }
  async function una() {
    if (!nube || !puedeNube()) return false; const k = dek, c = nube, sigue = () => dek === k && nube && nube.key === c.key && nube.repo === c.repo && !ses.demo;
    try {
      // Sube solo lo que ya quedó guardado aquí: si un guardado falla y se te dice que no cambió nada, tampoco puede estar en la nube
      const r = await Y.syncOnce(new Y.GitHubStore(c, red), copia(base), c.key, c.salt); if (!sigue()) return false;
      if (!M.aceptaReal(r.state)) throw new Error('Lo que hay en la nube no es válido. No se usó.');
      // Se une con el estado de ESTE momento: lo registrado mientras tanto está en S() y no en r.state
      await turno(async () => { if (!sigue()) return; if (await alDia()) { otra = true; avisa('estado'); } if (!sigue() || igual(Y.merge(copia(S()), r.state), S())) return; await une(r.state); const hora = S().savedAt; base = copia(S()); await guardaCifrado(); S().savedAt = hora; if (!igual(S(), r.state)) otra = true; avisa('estado'); });
      if (sigue()) await anota({ last: Date.now(), err: null }); avisa('nube'); return true;
    } catch (e) { if (!sigue()) return false; await anota({ err: e.code === 'red' || e.name === 'AbortError' ? 'Sin conexión. Se reintenta solo.' : e.message }).catch(() => {}); if (!['auth', 'pass'].includes(e.code)) programa(60000); avisa('nube'); return false; }
  }
  const desconecta = () => { nube = null; clearTimeout(reloj); caja.borra('nube'); };

  // ---------- Respaldos ----------
  const respalda = clave => { ses.exige('respaldar'); if (String(clave).length < 8) throw new Error('Usa una contraseña de al menos 8 caracteres.'); return V.makeBackup(S(), clave); };
  // Antes de reemplazar queda una copia de lo que había; las dos cosas entran o no entra ninguna
  async function restaura(texto, clave) {
    ses.exige('restaurar'); const n = await V.readBackup(texto, clave); if (!M.aceptaReal(n)) throw new Error('Ese archivo es de la demostración y no entra en tus datos.');
    await cambiaPor(n); return { tx: C.liveTx(S()).length, cuentas: S().accounts.length };
  }
  // Si no tocaste nada desde la última restauración, lo que hay ahora es ese mismo archivo: no hace falta otra copia
  async function cambiaPor(n, esArchivo = true) {
    await alDia(); const l = copias(); let k = null;
    if (!l.length || l.at(-1).sello !== sello(S())) { const b = protegido() ? await V.encryptJSON(dek, S(), 'previa', CHICO) : copia(S()); try { k = ponCopia(b); } catch (e) { throw new Error(l.length ? 'No hay espacio para conservar lo que tienes ahora. Borra una copia anterior e intenta otra vez.' : LLENO); } }
    const era = S().resetAt || 0, x = Y.keepHistory(copia(n), copia(S())); x.resetAt = Math.max(C.now(), era + 1); reemplaza(x); alinea(S());
    try { await guarda(); } catch (e) { if (k) quitaCopia(k); throw e; } try { const q = copias(); if (q.length) { if (esArchivo) q.at(-1).sello = sello(S()); else delete q.at(-1).sello; /* al volver a una copia, esa copia se quita: lo de ahora ya no está en ningún archivo */ caja.pon('previas', q); } } catch (e) { /* sin esta marca solo se guardaría una copia de más */ }
  }
  async function vuelvePrevia(k = copias().at(-1)?.k) { const p = k && copias().some(x => x.k === k) ? await leeCopia(k) : null; if (!p || !M.aceptaReal(p)) throw new Error('No hay una copia anterior.'); await cambiaPor(p, false); quitaCopia(k); }

  // ---------- Fotos ----------
  // Cifradas con la misma llave y solo en este dispositivo. Aparte de las de la app: cada sesión usa su propio almacén
  F.opciones.db = prefijo.replace(/\/$/, '') + '-fotos';
  const fotos = { puede: () => !ses.demo && protegido() && !!dek, async guarda(id, bytes) { if (!fotos.puede()) throw new Error(ses.demo ? 'La demostración no guarda fotos.' : 'Para guardar fotos, primero protege Norte con una contraseña.'); try { await F.pon(dek, id, bytes); } catch (e) { throw new Error(LLENO); } }, lee: id => (fotos.puede() ? F.lee(dek, id) : Promise.resolve(null)), borra: id => F.borra(id) };

  toma(modo === 'demo'); if (cerrada()) reemplaza(C.emptyState());
  return {
    S, guarda, reemplaza, turno, llega, danado, cerrada, protegido, protege, desbloquea, cierra, conecta, desconecta, sincroniza, respalda, restaura, vuelvePrevia, fotos,
    get demo() { return ses.demo; }, get modo() { return modo; }, get nube() { return nube && { repo: nube.repo, last: nube.last, err: nube.err }; }, hayPrevia: () => copias().length > 0, copias: () => (ses.demo ? [] : copias().map(({ k, at }) => ({ k, at }))), borraCopia: k => { if (!ses.demo && copias().some(x => x.k === k)) quitaCopia(k); },
    permite: q => ses.permite(q), exige: q => ses.exige(q), crudo: () => caja.crudo('estado'), aparta: () => { caja.aparta('estado'); if (hayBoveda()) { for (const x of copias()) caja.aparta(x.k); caja.borra('previas'); caja.aparta('boveda'); } dek = null; toma(false); },
    dev: () => { if (ses.demo) return 'demo'; let d = caja.lee('dispositivo'); if (!d) caja.pon('dispositivo', d = C.uid()); return d; }, pref: (k, v) => (v === undefined ? ses.lee('pref-' + k) : ses.pon('pref-' + k, v)),
    // Cambiar de modo abre otra sesión; nada se copia entre ellas. Devuelve si se pudo recordar
    cambiaModo(m) { if (!M.MODOS[m]) return true; if (ses.demo && m !== 'demo') ses.termina(); let bien = true; try { if (m === 'demo') demoCaja.pon('activo', true); else caja.pon('oculto', m === 'oculto'); } catch (e) { bien = false; } const era = ses.demo; modo = m; if (era === (m === 'demo')) return bien;
      // Tus datos abiertos esperan en memoria mientras ves la demostración, sin mezclarse: al volver no se pide otra vez la contraseña
      if (!era) { mia = dek ? { ses, base, visto } : null; toma(true); return bien; } const w = mia; mia = null; if (w && dek) { ses = w.ses; base = w.base; visto = w.visto; const t = caja.crudo('estado'); if (t !== visto) llega(prefijo + 'estado', t); programa(300); } else { toma(false); if (cerrada()) reemplaza(C.emptyState()); } return bien; },
    recordado,
    // Un solo cálculo por dibujo, aunque varias partes de la pantalla pidan lo mismo
    dibuja: f => C.enUnDibujo(S(), f)
  };
}
