import { ocultador, preferencia, escudo } from './ocultar.js';
import * as H from './choques.js';
import * as OB from './obligaciones.js';
import * as C from './core.js';
import { anotaEscritos } from './precios-escritos.js';
import * as F from './fijos.js';
import { parse, learn } from './parser.js';
import * as Sync from './sync.js';
import * as Inbox from './inbox.js';
import * as Importer from './importer.js';
import * as V from './vault.js';
import * as R from './rendimientos.js';
import { wealthUI } from './patrimonio-ui.js';
import { decisionsUI } from './decisiones-ui.js';
import { guideUI } from './guia-ui.js';
import { growthUI } from './crecimiento-ui.js';
import { productsUI } from './productos-ui.js';
import { registroUI } from './registro-ui.js';
import { fotosUI } from './fotos-respaldo-ui.js';
import { nombre } from './categorias.js';
import * as G from './riesgo.js';
import { avisosUI } from './avisos-ui.js';
import { fmt, spendingInsights, budgetStatus, canIBuy, answer } from './insights.js';

const { todayStr, monthOf, parseD, r2, uid, BLOCKS, ACC_TYPES, TRANSFER_SUBS, KIND_LABEL, INCOME_CATS } = C;

// ================= Almacenamiento =================
export const VERSION = '2.7';
// Datos SIN cifrar de versiones anteriores: solo se leen una vez para migrarlos
const KEY = 'mf-state-v1', SNAP = 'mf-snaps-v1', SKEY = 'mf-sync-v1';
// Bóveda: metadatos (llaves envueltas, sin datos) y bloques cifrados con AES-GCM
const VKEY = 'mf-vault-v1', VDATA = 'mf-vdata-v1', VSYNC = 'mf-vsync-v1', VSNAP = 'mf-vsnap-v1';
let S = null, prevJSON = null, VAULT = null, DEK = null, CFG = null, SNAPS = [];
let wq = Promise.resolve();
// Guarda cifrado. Las escrituras van en fila para que nunca se pisen en desorden.
function persist(key, name, value) {
  const dek = DEK; if (!dek) return wq;
  const j = value == null ? null : JSON.stringify(value);
  wq = wq.then(async () => {
    try { const box = j == null ? null : JSON.stringify(await V.encryptJSON(dek, j, name)); if (stale()) return; if (box == null) localStorage.removeItem(key); else localStorage.setItem(key, box); }
    catch (e) { toast('No se pudo guardar. Haz un respaldo desde Plan.'); }
  });
  return wq;
}
// El estado puede estar abierto en otra pestaña: antes de escribir se une con lo que haya guardado la otra,
// para que ninguna pise a la otra.
let lastRaw = null;
// Cada borrado cambia esta marca: las demás pestañas dejan de escribir y se recargan, para no regresar lo borrado
const VEPOCH = 'mf-epoca'; let epoch = null;
const stale = () => localStorage.getItem(VEPOCH) !== epoch;
function newEpoch() { try { localStorage.setItem(VEPOCH, uid()); } catch (e) { /* sin espacio */ } epoch = localStorage.getItem(VEPOCH); }
function persistState() {
  const dek = DEK; if (!dek) return wq;
  let j = JSON.stringify(S);
  wq = wq.then(async () => {
    try {
      if (S && DEK === dek) j = JSON.stringify(S);
      for (let i = 0; i < 20; i++) {
        j = (await absorb(dek, j)) || j;
        const seen = lastRaw, raw = JSON.stringify(await V.encryptJSON(dek, j, 'state'));
        if (stale()) return location.reload();
        if (localStorage.getItem(VDATA) !== seen) continue; // la otra pestaña guardó justo ahora
        await makeRoom(dek, () => localStorage.setItem(VDATA, raw));
        lastRaw = raw; return;
      }
      throw new Error('ocupado');
    } catch (e) { toast('No se pudo guardar. Haz un respaldo desde Plan.'); }
  });
  return wq;
}
// Si otra pestaña guardó algo distinto, lo une y devuelve el resultado; si no, null.
// seen: lo que avisó la otra pestaña; puede ser más nuevo que lo que esta alcanza a leer
async function absorb(dek, mine, seen = null) {
  const raw = localStorage.getItem(VDATA), text = seen || raw;
  if (stale() || !text || (!seen && raw === lastRaw)) { lastRaw = raw; return null; }
  let other = null; try { other = await V.decryptJSON(dek, JSON.parse(text), 'state'); } catch (e) { /* de otra bóveda: no se mezcla */ }
  lastRaw = raw;
  if (!other || stale()) return null;
  const open = S && DEK === dek; if (!open && !mine) return null;
  const next = Sync.merge(open ? S : JSON.parse(mine), other);
  if (open) adoptState(next);
  return Sync.same(next, other) ? null : JSON.stringify(open ? S : next);
}
// Sin espacio se quitan copias automáticas: primero las diarias más viejas, luego las especiales más viejas.
// La última copia especial (la que permite deshacer una restauración) se conserva al menos 7 días.
function dropSnap() {
  const old = SNAPS.slice().sort((a, b) => a.at - b.at), sp = old.filter(x => x.reason), last = sp.at(-1);
  const out = old.find(x => !x.reason) || sp.find(x => x !== last) || (last && last.at < Date.now() - 7 * 864e5 ? last : null);
  if (out) SNAPS = SNAPS.filter(x => x !== out);
  return !!out;
}
async function makeRoom(dek, write) {
  for (;;) {
    try { return write(); } catch (e) {
      if (DEK !== dek || !dropSnap()) throw e;
      const box = JSON.stringify(await V.encryptJSON(dek, JSON.stringify(SNAPS), 'snaps'));
      try { localStorage.setItem(VSNAP, box); } catch (x) { /* sigue sin caber: se quita otra */ }
    }
  }
}
// Devuelve si las copias quedaron guardadas de verdad
function persistSnaps() {
  const dek = DEK; let j = JSON.stringify(SNAPS), ok = false; if (!dek) return Promise.resolve(false);
  wq = wq.then(async () => {
    for (;;) {
      if (DEK === dek) j = JSON.stringify(SNAPS);
      const box = JSON.stringify(await V.encryptJSON(dek, j, 'snaps'));
      if (stale()) return;
      try { localStorage.setItem(VSNAP, box); ok = true; return; } catch (e) { if (DEK !== dek || !dropSnap()) return; }
    }
  }).catch(() => {});
  return wq.then(() => ok);
}
addEventListener('storage', e => {
  const dek = DEK; if (!dek) return;
  if (e.key === VEPOCH) return stale() && location.reload();
  if (e.key === VDATA && e.newValue) wq = wq.then(async () => { if (S && DEK === dek && await absorb(dek, null, e.newValue)) persistState(); }).catch(() => {});
});
const readVault = () => { try { return JSON.parse(localStorage.getItem(VKEY) || 'null'); } catch (e) { return null; } };
const saveVault = () => localStorage.setItem(VKEY, JSON.stringify(VAULT));
async function readBox(dek, key, name) { const raw = localStorage.getItem(key); return raw ? V.decryptJSON(dek, JSON.parse(raw), name) : null; }
const hasLegacy = () => [KEY, SKEY, SNAP].some(k => localStorage.getItem(k) != null);
function migrate(s) {
  const e = C.emptyState();
  const out = { ...e, ...s, settings: { ...e.settings, ...(s.settings || {}) }, catClass: { ...e.catClass, ...(s.catClass || {}) }, stamps: { ...(s.stamps || {}) }, wealth: { ...e.wealth, ...(s.wealth || {}) } };
  // El negocio va en su propio bloque: no es capital patrimonial ni dinero personal
  out.accounts = (out.accounts || []).map(a => a.type === 'negocio' && a.block !== 'negocio' ? { ...a, block: 'negocio' } : a);
  // Nombres internos genéricos (versiones anteriores usaban el nombre del negocio)
  // (se reconocen por su forma: <nombre>_aport/_prest/_dev y "<nombre> – sueldo/utilidades")
  const SUB = x => { const m = /^(\w+)_(aport|prest|dev)$/.exec(x || ''); return m && m[1] !== 'negocio' ? 'negocio_' + m[2] : null; };
  const CAT = x => { const m = /^(.+) – (sueldo|utilidades)$/.exec(x || ''); return m && m[1] !== 'Negocio' ? 'Negocio – ' + m[2] : null; };
  if ((out.tx || []).some(t => SUB(t.sub) || CAT(t.cat))) out.tx = out.tx.map(t => SUB(t.sub) || CAT(t.cat) ? { ...t, ...(SUB(t.sub) ? { sub: SUB(t.sub) } : {}), ...(CAT(t.cat) ? { cat: CAT(t.cat) } : {}) } : t);
  if ((out.recurring || []).some(r => CAT(r.cat))) out.recurring = out.recurring.map(r => CAT(r.cat) ? { ...r, cat: CAT(r.cat) } : r);
  // Saldo inicial de ahorro o inversión patrimonial sin capital indicado: el capital aportado es desconocido
  // (antes se contaba todo como capital). No cambia ningún saldo.
  const live = (out.tx || []).filter(t => !t.del);
  out.accounts = out.accounts.map(a => {
    if (a.block !== 'patrimonio' || !['ahorro', 'inversion'].includes(a.type) || a.capUnknown || a.capKnown) return a;
    const ini = live.filter(t => t.acc === a.id && t.kind === 'ajuste');
    return ini.some(t => t.sub === 'inicial') && !ini.some(t => t.sub === 'inicial_rend') ? { ...a, capUnknown: true } : a;
  });
  return out;
}
let saveT;
// Nombre al azar de este dispositivo: no dice cuál es ni de quién
function miDispositivo() { let d = localStorage.getItem('mf-dev-v1'); if (!d) { d = C.uid(); localStorage.setItem('mf-dev-v1', d); } return d; }
function save(fromSync = false) {
  if (!S || !DEK) return;
  // Datos que mueven tus límites (inflación, clasificación, seguros): cada cambio queda en el historial
  const noted = new Set(G.track(S).map(r => r.id)), eased = noted.size && !fromSync ? G.waiting(S).filter(w => w.until && noted.has(w.id)) : [];
  if (eased.length) setTimeout(() => toast(eased.every(w => w.key === 'protect') ? 'Ese cambio aplica en 7 días' : 'Ese cambio permite más riesgo: aplica en 7 días'), 400);
  // Lo que mostraba la hoja abierta, con lo que acabas de cambiar: es el punto de partida si vuelves a cambiarlo sin cerrarla
  const mostraba = alAbrir && !fromSync ? JSON.stringify(S) : null;
  if (!fromSync) { try { C.stampChanges(prevJSON ? JSON.parse(prevJSON) : null, S, alAbrir && JSON.parse(alAbrir)); } catch (e) { /* sin versión previa */ } anotaEscritos(prevJSON, S, miDispositivo()); S.savedAt = Date.now(); }
  if (mostraba) alAbrir = mostraba;
  prevJSON = JSON.stringify(S);
  persistState();
  clearTimeout(saveT); saveT = setTimeout(snapshot, 1500);
  if (!fromSync) scheduleSync();
}

// ================= Sincronización =================
// La configuración (incluida la llave de GitHub) vive cifrada en la bóveda
const syncCfg = () => CFG;
const setSyncCfg = c => { if (!DEK) return; CFG = c || null; persist(VSYNC, 'sync', CFG); };
let alAbrir = null; // cómo estaba todo al abrir la hoja, si después llegaron cambios de otro dispositivo
let syncT, running = null, again = false, renderAfterSheet = false, lastInbox = 0;
// Cambia el estado por el ya unido sin perder lo que tienes abierto. Devuelve si hubo cambios
function adoptState(next) {
  if (Sync.same(next, S)) return false;
  const reset = (next.resetAt || 0) > (S.resetAt || 0) && S.setupDone;
  if (reset) {
    snapshot('Antes de recibir un borrado o restauración de otro dispositivo').then(ok => { if (!ok) toast('No hubo espacio para guardar la copia de lo que tenías antes de la restauración.'); });
    const has = new Set((next.tx || []).map(t => t.id)), n = C.liveTx(S).filter(t => !has.has(t.id)).length;
    toast(n ? `Llegó una restauración de otro dispositivo. ${n} movimiento${n > 1 ? 's' : ''} de aquí no ${n > 1 ? 'están' : 'está'} en ella: sigue${n > 1 ? 'n' : ''} en Copias automáticas.` : 'Llegó una restauración de otro dispositivo.');
  }
  if (!$('#sheetWrap').hidden && !reset) alAbrir ||= prevJSON; else if (reset) alAbrir = null;
  const antes = H.lista(S).length; const n1 = migrate(next); if (S && S !== n1) { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, n1); } else S = n1; prevJSON = JSON.stringify(S); // mismo objeto: una hoja abierta no puede guardar en un estado viejo
  if (!reset && H.lista(S).length > antes) toast('Cambiaste lo mismo en dos dispositivos. Está en Sincronización.');
  if ($('#sheetWrap').hidden) render(); else renderAfterSheet = true;
  return true;
}
function scheduleSync(ms = 2500) { if (!syncCfg()) return; clearTimeout(syncT); syncT = setTimeout(syncNow, ms); }
// Registro desde Atajos: desactivado hasta decidir su diseño definitivo. La sincronización
// principal no lo necesita ni pide permisos de Issues.
const ATAJO_ON = false;
// Una sola sincronización a la vez. Si algo cambia a la mitad, al terminar se hace otra. Devuelve si quedó al día
function syncNow() {
  if (running) { again = true; return running; }
  running = (async () => { let ok; do { again = false; ok = await syncRun(); } while (again); return ok; })().finally(() => { running = null; });
  return running;
}
const sameRepo = (a, b) => !!a && !!b && ['owner', 'repo', 'token', 'key'].every(k => a[k] === b[k]);
async function syncRun() {
  const c = syncCfg(), dek = DEK;
  if (!c || !S || !navigator.onLine) return false;
  try {
    const store = new Sync.GitHubStore(c);
    let inbox = { files: [], comments: [] };
    if (ATAJO_ON) try { inbox = await pullInbox(store, c); } catch (e) { /* la bandeja no debe frenar la sincronización */ }
    const r = await Sync.syncOnce(store, S, c.key, c.salt);
    if (DEK !== dek || !sameRepo(CFG, c)) return false; // se bloqueó o se desconectó mientras sincronizaba: no se toca nada
    // Solo se borra de la bandeja lo que ya quedó guardado y sincronizado
    for (const f of inbox.files) await store.remove(f.path, f.sha).catch(() => {});
    for (const id of inbox.comments) await store.deleteComment(id).catch(() => {});
    // Se une con el estado de ESTE momento: lo registrado mientras se sincronizaba está en S y no en r.state
    if (adoptState(Sync.merge(S, r.state))) save(true);
    setSyncCfg({ ...CFG, last: Date.now(), err: null });
    return true;
  } catch (e) {
    if (DEK !== dek || !sameRepo(CFG, c)) return false;
    const err = e.code === 'red' || e.name === 'AbortError' ? 'Sin conexión con GitHub. Se reintenta solo.' : e.message;
    setSyncCfg({ ...CFG, err });
    if (e.code !== 'auth' && e.code !== 'pass') scheduleSync(60000);
    if (e.code === 'auth' || e.code === 'pass') toast(e.code === 'pass' ? 'La contraseña de sincronización ya no coincide.' : e.message);
    return false;
  }
}
// Frases que mandó el atajo de iPhone
const pad2 = n => String(n).padStart(2, '0');
const stampName = t => { const d = new Date(t); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`; };
async function pullInbox(store, c) {
  if (!S.setupDone) return { files: [], comments: [] };
  // Bandeja segura (comentarios del issue) y, por compatibilidad, la carpeta anterior
  const comments = c.inboxIssue ? (await store.inboxComments(c.inboxIssue)).slice(0, 30) : [];
  const files = (await store.list(Inbox.INBOX_DIR).catch(() => [])).filter(f => /\.txt$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 30);
  lastInbox = files.length + comments.length;
  if (!lastInbox) return { files: [], comments: [] };
  const items = comments.map(x => ({ name: `${stampName(x.at)}-c${x.id}`, text: x.text }));
  for (const f of files) { const r = await store.read(f.path); items.push({ name: f.name, text: r?.text || '' }); }
  const res = Inbox.ingest(S, items);
  if (res.added.length || res.review.length) {
    S.savedAt = Date.now(); save(true);
    if ($('#sheetWrap').hidden) render(); else renderAfterSheet = true;
    const n = res.added.length, m = res.review.length;
    const msg = [n ? `Registré ${n} movimiento${n > 1 ? 's' : ''} de tu atajo` : '', m ? `${m} por confirmar en Inicio` : ''].filter(Boolean).join(' · ');
    toast(msg, n ? () => { res.added.forEach(t => C.deleteTx(S, t.id)); rerender(); } : null);
  }
  return { files, comments: comments.map(x => x.id) };
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(syncT); syncNow(); } else scheduleSync(300); });
addEventListener('online', () => scheduleSync(500));
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };

// Dos dispositivos cambiaron el mismo dato sin conexión: se quedó el más reciente y aquí se puede recuperar el otro
function choquesSheet() {
  const l = H.lista(S); if (!l.length) return syncSheet();
  openSheet('Cambios cruzados', `<p class="lbl">Cambiaste lo mismo en dos dispositivos antes de que se sincronizaran. Aquí ves cuál se quedó y puedes usar el otro.</p>${l.map((c, i) => `<div class="kv"><span><b>${esc(c.titulo)}</b> · ${esc(c.que)}<br><span class="small">Se quedó: ${esc(c.quedo)}<br>El otro: ${esc(c.otro)}</span></span><span><button class="link" data-cv="${i}">Así está bien</button>${c.puede ? `<br><button class="link" data-cu="${i}">Usar el otro</button>` : ''}</span></div>`).join('')}`, sh => {
    $$('[data-cv]', sh).forEach(b => b.onclick = () => { H.visto(S, l[+b.dataset.cv].k); rerender(); choquesSheet(); });
    $$('[data-cu]', sh).forEach(b => b.onclick = () => { const ok = H.usaOtro(S, l[+b.dataset.cu].k); rerender(); choquesSheet(); toast(ok ? 'Listo' : 'Ese dato ya no existe'); });
  });
}
function syncSheet() {
  const c = syncCfg();
  if (c) return openSheet('Sincronización', `
    <p class="lbl">Tus datos se guardan cifrados en tu repositorio privado <b>${esc(c.owner)}/${esc(c.repo)}</b> y se mantienen al día entre tus dispositivos.</p>
    <div class="kv" style="margin-top:14px"><span>Estado</span><span>${c.err ? `<span class="neg">${esc(c.err)}</span>` : c.last ? 'Sincronizado ' + esc(ago(c.last)) : 'Pendiente'}</span></div>
    ${H.lista(S).length ? `<div class="kv"><span>Cambiaste lo mismo en dos dispositivos</span><button class="link" id="sch">Ver ${H.lista(S).length}</button></div>` : ''}
    <div class="btns" style="margin-top:16px"><button class="btn" id="sn">Sincronizar ahora</button><button class="btn sec2" id="sk">Cambiar llave de GitHub</button><button class="btn danger" id="sx">Desconectar este dispositivo</button></div>
    <p class="small" style="margin-top:10px">Desconectar no borra nada: tus datos se quedan aquí y en GitHub.</p>`, sh => {
    const sch = $('#sch', sh); if (sch) sch.onclick = choquesSheet;
    $('#sn', sh).onclick = async () => { $('#sn', sh).disabled = true; $('#sn', sh).textContent = 'Sincronizando…'; const ok = await syncNow(); closeSheet(); toast(ok ? 'Sincronizado' : navigator.onLine ? 'No se pudo sincronizar' : 'Sin internet. Se sincroniza al volver.'); rerenderQuiet(); };
    $('#sk', sh).onclick = () => tokenSheet(c);
    $('#sx', sh).onclick = () => { setSyncCfg(null); closeSheet(); rerenderQuiet(); toast('Este dispositivo ya no se sincroniza'); };
  });
  const owner = /\.github\.io$/.test(location.hostname) ? location.hostname.split('.')[0] : '';
  openSheet('Sincronizar dispositivos', `
    <p class="lbl" style="margin-bottom:14px">Usa la app en tu iPhone y en tu computadora con los mismos datos. Se guardan <b>cifrados</b> en un repositorio privado de tu GitHub: sin tu contraseña nadie puede leerlos.</p>
    <details class="more" ${S.setupDone ? 'open' : ''}><summary>Cómo obtener tu llave de GitHub (una sola vez)</summary>
      <ol class="small" style="padding-left:18px;line-height:1.6;margin:0 0 12px">
        <li>Ten un repositorio <b>privado</b> llamado <b>mis-finanzas-datos</b>.</li>
        <li>Abre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a>.</li>
        <li>Nombre: "Mis finanzas". Expiración: la más larga que permita.</li>
        <li>Repository access: <b>Only select repositories</b> → mis-finanzas-datos.</li>
        <li>Permissions → Repository permissions → <b>Contents: Read and write</b>.</li>
        <li>Toca <b>Generate token</b>, cópialo y pégalo abajo.</li>
      </ol></details>
    <div class="row2"><label class="field"><span>Usuario de GitHub</span><input id="so" value="${esc(owner)}" autocapitalize="none" autocorrect="off"></label><label class="field"><span>Repositorio</span><input id="sr" value="mis-finanzas-datos" autocapitalize="none" autocorrect="off"></label></div>
    <label class="field"><span>Llave de GitHub</span><input id="st" type="password" autocomplete="off" placeholder="github_pat_…"></label>
    <label class="field"><span>Contraseña de cifrado</span><input id="sp" type="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres"></label>
    <p class="small" style="margin:-6px 0 14px">Usa la misma en todos tus dispositivos. Si la olvidas no se puede recuperar; tus datos de este dispositivo seguirán aquí.</p>
    <p class="err" id="se"></p>
    <div class="btns"><button class="btn" id="sgo">Conectar</button></div>`, sh => {
    $('#sgo', sh).onclick = async () => {
      const cfg = { owner: $('#so', sh).value.trim(), repo: $('#sr', sh).value.trim(), token: $('#st', sh).value.trim() };
      const pass = $('#sp', sh).value;
      const err = m => { $('#se', sh).textContent = m; b.disabled = false; b.textContent = 'Conectar'; };
      const b = $('#sgo', sh);
      if (!cfg.owner || !cfg.repo || !cfg.token) return err('Completa usuario, repositorio y llave.');
      if (pass.length < 8) return err('La contraseña debe tener al menos 8 caracteres.');
      const tk = cfg.token.replace(/[\s\u200B-\u200D\uFEFF"'`]/g, '');
      if (!/^github_pat_/.test(tk)) return err(`La llave debe empezar con "github_pat_". La que pegaste empieza con "${tk.slice(0, 6)}…".`);
      if (tk.length < 80) return err(`La llave parece incompleta: tiene ${tk.length} caracteres y debería tener unos 93. Cópiala completa.`);
      b.disabled = true; b.textContent = 'Conectando…';
      try {
        const store = new Sync.GitHubStore(cfg);
        await store.check();
        const remote = await store.get();
        if (!remote && !S.setupDone) return err('Ese repositorio todavía no tiene datos. Conecta primero el dispositivo donde ya usas la app.');
        const salt = remote ? Sync.saltOf(remote.text) : Sync.newSalt();
        const key = await Sync.deriveKey(pass, salt);
        if (remote) await Sync.open(remote.text, key);
        setSyncCfg({ ...cfg, key, salt, last: null, err: null });
        const ok = await syncNow(), c2 = syncCfg();
        if (!ok) { setSyncCfg(null); return err(c2?.err || 'No se pudo conectar. Revisa tu internet.'); }
        closeSheet(); if (S.setupDone && location.hash !== '#plan') location.hash = 'inicio'; render();
        toast(remote ? 'Conectado: datos sincronizados' : 'Conectado: tus datos ya están respaldados');
      } catch (e) { err(e.code === 'pass' ? 'La contraseña no coincide con la que usaste en tu otro dispositivo.' : e.message || 'No se pudo conectar. Revisa tu internet.'); }
    };
  });
}
async function copyText(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    document.body.removeChild(ta);
  }
  if (btn) { const t = btn.textContent; btn.textContent = ok ? 'Copiado ✓' : 'No se pudo copiar'; setTimeout(() => { btn.textContent = t; }, 1600); }
}
function atajoSheet() {
  const c = syncCfg(); if (!c) return syncSheet();
  const st = new Sync.GitHubStore(c);
  const step = (n, html) => `<div class="step"><span>${n}</span><p>${html}</p></div>`;
  if (!c.inboxIssue) return openSheet('Registrar con Atajos', `
    <p class="lbl">Con un atajo dictas o escribes "gasté 350 en comida con débito" desde un widget o con Siri, sin abrir la app.</p>
    <p class="lbl" style="margin-top:10px">Primero activa la <b>bandeja segura</b>: un tablero privado en tu repositorio de datos donde el atajo deja cada frase. La app la registra y la borra al sincronizar, sin dejar copias en el historial.</p>
    <p class="small" style="margin-top:10px">Tu llave de la app necesita el permiso <b>Issues: Read and write</b> además de <b>Contents</b>. Si falta, edítala en GitHub (Settings → Developer settings → Fine-grained tokens) y agrégalo.</p>
    <p class="err" id="ae1"></p><div class="btns"><button class="btn" id="aon">Activar bandeja segura</button></div>`, sh => {
    $('#aon', sh).onclick = async () => {
      $('#aon', sh).disabled = true;
      try { const n = await st.createInbox(); setSyncCfg({ ...syncCfg(), inboxIssue: n }); closeSheet(); atajoSheet(); }
      catch (e) { $('#aon', sh).disabled = false; $('#ae1', sh).textContent = e.code === 'auth' ? 'Tu llave no tiene el permiso Issues: Read and write. Agrégalo en GitHub y vuelve a intentar.' : e.message; }
    };
  });
  const url = `https://api.github.com/repos/${st.owner}/${st.repo}/issues/${c.inboxIssue}/comments`;
  openSheet('Registrar con Atajos', `
    <p class="lbl">Arma una sola vez el atajo. Usa una <b>llave aparte</b> que solo puede dejar frases en la bandeja: no puede leer ni cambiar tus datos.</p>
    <div class="btns" style="margin:14px 0 6px"><button class="btn sec2" id="cpU">Copiar dirección</button></div>
    ${step(1, 'En GitHub crea una llave nueva: <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>. Nombre: <i>Atajo finanzas</i>. Vencimiento: 1 año. <b>Only select repositories</b> → tu repositorio de datos. En permisos elige solo <b>Issues: Read and write</b>. Cópiala: va directo al atajo, no la pegues aquí ni en ningún chat.')}
    ${step(2, 'En Atajos toca <b>+</b> y ponle de nombre <b>Registrar gasto</b>.')}
    ${step(3, 'Agrega <b>Solicitar entrada</b>. Pregunta: <i>¿Qué registras?</i>')}
    ${step(4, 'Agrega <b>Obtener contenido de URL</b> y pega la <b>dirección</b>. Método: <b>POST</b>.')}
    ${step(5, 'En <b>Encabezados</b> agrega: <b>Authorization</b> con <i>Bearer</i>, un espacio y la llave del atajo; y <b>Accept</b> con <i>application/vnd.github+json</i>.')}
    ${step(6, 'En <b>Cuerpo de la solicitud</b> elige <b>JSON</b> y agrega un campo de texto <b>body</b> con la variable <i>Entrada proporcionada</i>.')}
    ${step(7, 'Agrega <b>Mostrar notificación</b> con <i>Registrado ✓</i>.')}
    <p class="small" style="margin-top:12px">Widget: mantén presionada la pantalla de inicio → <b>Editar → Agregar widget → Atajos</b>. Con Siri: "Oye Siri, registrar gasto".</p>
    <p class="small" style="margin-top:8px">Cada frase espera en tu repositorio privado (sin cifrar) solo hasta la siguiente sincronización y después se borra. Si tenías el atajo anterior (que guardaba archivos), cámbialo por este: aquel deja copias en el historial.</p>
    <div class="btns" style="margin-top:14px"><button class="btn" id="chk">Revisar bandeja ahora</button></div>
    <p class="small" id="chkR" style="margin-top:8px;text-align:center"></p>`, sh => {
    $('#cpU', sh).onclick = e => copyText(url, e.currentTarget);
    $('#chk', sh).onclick = async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Revisando…'; lastInbox = 0;
      await syncNow();
      b.disabled = false; b.textContent = 'Revisar bandeja ahora';
      const er = syncCfg()?.err;
      $('#chkR', sh).innerHTML = er ? `<span class="neg">${esc(er)}</span>` : lastInbox ? `Llegaron ${lastInbox} frase${lastInbox > 1 ? 's' : ''}: ya están en tus movimientos o en Inicio, por confirmar.` : 'La bandeja está vacía.';
    };
  });
}
function tokenSheet(c) {
  openSheet('Nueva llave de GitHub', `<label class="field"><span>Llave de GitHub</span><input id="nt" type="password" autocomplete="off"></label><p class="err" id="ne"></p><div class="btns"><button class="btn" id="ns">Guardar</button></div>`, sh => {
    $('#ns', sh).onclick = async () => { const t = $('#nt', sh).value.trim(); if (!t) return; try { await new Sync.GitHubStore({ ...c, token: t }).check(); setSyncCfg({ ...c, token: t, err: null }); closeSheet(); syncNow(); toast('Llave actualizada'); } catch (e) { $('#ne', sh).textContent = e.message; } };
  });
}
function rerenderQuiet() { render(); }
// Copias automáticas diarias (últimos 5 días) dentro del dispositivo
// Copias automáticas: una diaria (5 días) y hasta 5 antes de operaciones delicadas.
// Viven aparte del estado principal; borrar los datos no las borra.
const snapList = () => SNAPS;
function snapshot(reason = '') {
  if (!S || !S.setupDone || !DEK) return Promise.resolve(false);
  try {
    let list = snapList().map(x => ({ at: x.at || Date.parse(x.date + 'T12:00:00'), reason: x.reason || '', ...x }));
    if (!reason) list = list.filter(x => x.reason || x.date !== todayStr());
    list.unshift({ at: Date.now(), date: todayStr(), reason, data: JSON.parse(JSON.stringify(S)) });
    const daily = list.filter(x => !x.reason).slice(0, 5), special = list.filter(x => x.reason).slice(0, 5);
    SNAPS = [...daily, ...special].sort((a, b) => b.at - a.at);
    return persistSnaps();
  } catch (e) { return Promise.resolve(false); }
}
// Reemplaza todos los datos (restaurar copia o respaldo, borrar). Marca un reinicio para
// que esta versión mande en todos los dispositivos sincronizados.
// Primero confirma que la copia de lo actual quedó guardada; si no cabe, no cambia nada (salvo borrado definitivo).
async function replaceState(next, reason, noCopy = false) {
  if (S.setupDone && !noCopy && !await snapshot(reason)) { toast('No cambié nada: no hay espacio para guardar antes una copia de tus datos. Crea un respaldo y borra copias viejas.'); return false; }
  if (!S || !DEK) return false;
  next = JSON.parse(JSON.stringify(next)); // la copia guardada no debe cambiar con lo que registres después
  const was = S.resetAt;
  S = Sync.keepHistory(migrate(next), S);
  S.resetAt = Math.max(C.now(), (was || 0) + 1); // aunque el reloj del otro dispositivo vaya adelantado
  if (!S.setupDone) R.setCfg(S, 'wiped', S.resetAt); // borrado total: tampoco vuelve el historial
  save();
}
function snapsSheet() {
  const list = snapList();
  openSheet('Copias automáticas', list.length ? `
    <p class="lbl">Se guardan solas en este dispositivo: una por día y otra antes de restaurar, borrar o recibir cambios grandes. Restaurar reemplaza tus datos actuales en todos tus dispositivos; antes se guarda otra copia.</p>
    <div class="list" style="margin-top:12px">${list.map((x, i) => `<button class="item" data-snap="${i}"><span class="tx"><b>${esc(new Date(x.at || Date.parse(x.date)).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</b><span>${esc(x.reason || 'Copia diaria')} · ${(x.data.tx || []).filter(t => !t.del).length} movimientos · ${(x.data.accounts || []).length} cuentas</span></span><span class="chev"></span></button>`).join('')}</div>`
    : '<p class="note">Todavía no hay copias. Se crean solas al usar la app.</p>', sh => {
    $$('[data-snap]', sh).forEach(b => b.onclick = () => {
      const x = list[+b.dataset.snap];
      openSheet('Restaurar copia', `<p>Tus datos actuales se reemplazarán por la copia del ${esc(new Date(x.at || Date.parse(x.date)).toLocaleString('es-MX'))}. Antes se guardará una copia de lo que tienes ahora.</p><div class="btns" style="margin-top:14px"><button class="btn" id="snok">Restaurar esta copia</button></div>`, s2 => {
        $('#snok', s2).onclick = async e => { e.currentTarget.disabled = true; if (!await replaceState(x.data, 'Antes de restaurar una copia')) return closeSheet(); closeSheet(); location.hash = 'inicio'; render(); toast('Copia restaurada'); };
      });
    });
  });
}

// ================= Utilidades de interfaz =================
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = (n, cls = '') => `<span class="m ${cls}">${esc(fmt(n))}</span>`;
const SM = n => `<span class="m ${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n > 0 ? '+' : ''}${esc(fmt(n))}</span>`;
const pctS = x => x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : '') + (x * 100).toFixed(1).replace('.0', '') + '%';
const dLong = s => { const t = parseD(s).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const dShort = s => parseD(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const monthName = ym => { const s = parseD(ym + '-01').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
const acc = id => S.accounts.find(a => a.id === id);
const accName = id => acc(id)?.name || 'Cuenta eliminada';
const expCats = () => [...C.EXPENSE_CATS.map(c => c[0]), ...S.customCats];
const num = v => { const n = parseFloat(String(v).replace(/[,$\s]/g, '')); return isFinite(n) ? n : null; };
const EYE = `<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;
const privBtn = () => `<button class="icon-btn" data-act="priv" aria-label="${oculto() ? 'Mostrar cantidades' : 'Ocultar cantidades'}">${oculto() ? EYE_OFF : EYE}</button>`;
const initials = s => (s || '?').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '·';

// Ocultar cantidades: lo tapa js/ocultar.js en un solo lugar, antes de que cada cambio se dibuje
const PRIV = preferencia(localStorage, () => S?.settings?.privacy), oculto = () => !!(DEK && S?.setupDone && PRIV.lee());
const OC = ocultador(document, { activo: oculto });
addEventListener('storage', e => { if (e.key === PRIV.llave && DEK && S) { const v = PRIV.lee(); if (!!S.settings.privacy !== v) { S.settings.privacy = v; prevJSON = JSON.stringify(S); } if (v) OC.todo(); if ($('#sheetWrap').hidden) render(); else renderAfterSheet = true; } });

let toastT, toastFn;
function toast(msg, undo, edit) {
  $('#toastMsg').textContent = msg; toastFn = undo; $('#toastEdit').hidden = !edit; $('#toastEdit').onclick = edit ? () => { toastFn = null; $('#toast').hidden = true; edit(); } : null;
  $('#toastBtn').hidden = !undo; $('#toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').hidden = true; toastFn = null; }, undo ? 6000 : 2500);
}
$('#toastBtn').onclick = () => { if (toastFn) { toastFn(); toastFn = null; } $('#toast').hidden = true; };

// Hojas de análisis: dicen cómo estás aunque se tapen los números. Con cantidades ocultas se abren solo si tú las muestras
const RES = 'Oculto. Muestra las cantidades para verlo.';
function analiza(title, html, mount, opts = {}) {
  if (!oculto()) return openSheet(title, html, mount, opts);
  openSheet('Oculto', `<p>${RES}</p><div class="btns"><button class="btn" id="ocv">Mostrar cantidades</button></div>`, sh => { $('#ocv', sh).onclick = () => { muestra(false); openSheet(title, html, mount, opts); }; }, { left: opts.left });
}
// Al ocultar tampoco queda a la vista el último aviso
function muestra(v) { PRIV.pon(v); S.settings.privacy = v; if (v) { $('#toast').hidden = true; $('#toastMsg').textContent = ''; } rerender(); }

let sheetClose = null;
function openSheet(title, html, mount, opts = {}) {
  const previo = alAbrir; if (previo) setTimeout(() => { if (alAbrir === previo) alAbrir = null; });
  const sh = $('#sheet');
  sh.innerHTML = `<div class="grab"></div><div class="sh"><button data-x>${opts.left || 'Cerrar'}</button><h2>${esc(title)}</h2><span style="width:56px"></span></div><div class="sb">${html}</div>`;
  $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
  $('[data-x]', sh).onclick = closeSheet;
  sheetClose = opts.onClose || null;
  mount && mount(sh);
}
function closeSheet() { $('#sheetWrap').hidden = true; document.body.style.overflow = ''; $('#sheet').innerHTML = ''; const f = sheetClose; sheetClose = null; f && f(); if (alAbrir) setTimeout(() => { if ($('#sheetWrap').hidden) alAbrir = null; }); if (renderAfterSheet) { renderAfterSheet = false; render(); } }
$('#scrim').onclick = closeSheet;
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheetWrap').hidden) closeSheet(); });

// ================= Navegación =================
const TABS = ['inicio', 'movimientos', 'inversiones', 'plan', 'asistente'];
let tab = 'inicio';
const ui = { movSub: 'lista', ym: monthOf(todayStr()), filter: {}, chat: [] };

function route() {
  const h = location.hash.slice(1);
  tab = TABS.includes(h) ? h : 'inicio';
  render();
}
addEventListener('hashchange', route);

function render() {
  if (!DEK || !S) return showGate();
  document.body.classList.toggle('priv', oculto());
  const setup = !S.setupDone;
  $('#tabs').hidden = setup; $('#fab').hidden = setup || tab === 'asistente';
  if (setup) return renderSetup();
  $$('#tabs a').forEach(a => a.dataset.t === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const v = $('#view');
  v.innerHTML = C.enUnDibujo(S, { inicio: vHome, movimientos: vMov, inversiones: vInv, plan: vPlan, asistente: vAsk }[tab]);
  bindCommon(v);
  (({ inicio: bHome, movimientos: bMov, inversiones: bInv, plan: bPlan, asistente: bAsk })[tab])(v);
}
function rerender() { save(); render(); }

function bindCommon(root) {
  $$('[data-act=priv]', root).forEach(b => b.onclick = () => { muestra(!oculto()); });
  $$('[data-go]', root).forEach(b => b.onclick = () => go(b.dataset.go));
  $$('[data-tx]', root).forEach(b => b.onclick = () => txSheet(S.tx.find(t => t.id === b.dataset.tx)));
}
function go(where, filter) {
  if (where === 'disp') return dispSheet();
  if (where === 'mov') { ui.movSub = 'lista'; if (filter) { ui.filter = filter; ui.ym = monthOf(todayStr()); } location.hash = 'movimientos'; render(); return; }
  if (where === 'analisis') { ui.movSub = 'analisis'; location.hash = 'movimientos'; render(); return; }
  location.hash = where === 'inv' ? 'inversiones' : where;
}
$('#fab').onclick = () => REG.rapido();
const FOT = fotosUI({ S: () => S, $, $$, esc, openSheet, closeSheet, rerender, toast, dek: () => DEK, hoy: todayStr, comparte: (...a) => shareFile(...a) });
const REG = registroUI({ S: () => S, $, $$, esc, M, num, openSheet, closeSheet, rerender, render, save, toast, fecha: dShort, sub: suggestSub, dek: () => DEK, completo: (p, o = {}) => txSheet(null, '', p, o), edita: id => txSheet(S.tx.find(t => t.id === id), '', null, { detalles: true }) });
const catOps = (l, sel) => l.map(c => `<option value="${esc(c)}" ${c === sel ? 'selected' : ''}>${esc(nombre(S, c))}</option>`).join('');

// ================= INICIO =================
function vHome() {
  const d = todayStr(), ym = monthOf(d), day = parseD(d).getDate();
  const av = C.available(S, d);
  const st = C.monthStats(S, ym), prev = C.monthStats(S, C.prevMonth(ym), day);
  const proj = C.monthProjection(S, d);
  const p = C.patrimony(S, d);
  const pStart = C.patrimonyAt(S, C.addDays(C.monthStart(ym), -1)), sinIni = pStart.value == null; // sin precio de entonces, el cambio de valor no se sabe
  const series = C.patrimonySeries(S, 12, d);
  const firstMonth = S.created && monthOf(S.created) === ym;
  const tot = C.blockTotals(S, d);
  const missing = S.accounts.filter(a => a.needsBal && !a.archived);
  const expDelta = prev.expense > 0 ? (st.expense - prev.expense) / prev.expense : null;
  const dChange = sinIni ? null : r2(p.value - pStart.value);
  const fm = C.patrimonyFlows(S, C.monthStart(ym), d);
  const contribM = r2(fm.original + fm.inicialRend + fm.aportaciones + fm.ingresosDirectos - fm.retirosCap);
  const startM = firstMonth ? r2(fm.original + fm.inicialRend) : 0;
  const retM = sinIni ? null : r2(dChange - contribM + fm.retirosRend + fm.gastosPagados - (r2((p.sinCompra || 0) - (C.patrimony(S, C.addDays(C.monthStart(ym), -1)).sinCompra || 0))));
  return `
  <div class="top"><small>${esc(dLong(d))}</small>${privBtn()}</div>
  <div class="home-grid"><div>
  <button class="hero" data-go="disp" aria-label="Ver cómo se calcula el disponible">
    <div class="lbl">Disponible para gastar<span class="chev"></span></div>
    <div class="big ${av.now < 0 ? 'neg' : ''}">${M(av.now)}</div>
    <div class="row">
      <div><span class="lbl">Esta semana</span><b>${M(av.week)}</b></div>
      <div><span class="lbl">${av.pendInc ? 'Si llega lo previsto' : 'Resto del mes'}</span><b>${M(av.projected)}</b></div>
    </div>
  </button>
  ${REG.linea()}
  ${missing.length ? `<p class="note warn">Falta el saldo de ${missing.map(a => esc(a.name)).join(', ')}. Agrégalo en Movimientos → Cuentas para que este número sea exacto.</p>` : ''}

  <div data-res="Recomendaciones y avisos ocultos.">${CX.inicio()}
  ${AX.inicio(CX.hoy())}</div>
  </div><div>
  <div class="sec"><h2>${esc(monthName(ym))} <button data-go="analisis">Análisis<span class="chev"></span></button></h2>
    <div class="stats">
      <div><span class="lbl">Ingresos</span><b>${M(st.income)}</b></div>
      <div><span class="lbl">Gastos</span><b>${M(st.expense)}</b></div>
      <div><span class="lbl">Te queda</span><b class="${st.net < 0 ? 'neg' : ''}">${M(st.net)}</b></div>
      <div><span class="lbl">Ahorro</span><b>${st.rate == null ? '—' : Math.round(st.rate * 100) + '%'}</b></div>
    </div>
    <p class="note" data-res>${firstMonth ? `Registros desde el ${esc(dShort(S.created))}: este mes está incompleto.` : expDelta == null ? '' : `Gastos ${Math.abs(expDelta) < 0.03 ? 'casi iguales a' : expDelta > 0 ? `${Math.round(expDelta * 100)}% arriba de` : `${Math.round(-expDelta * 100)}% abajo de`} lo que llevabas al día ${day} del mes pasado.`}
    ${proj.reliable && st.income ? ` Cierre estimado: gastos de ${M(proj.expense)}${proj.net < 0 ? `, <span class="neg">déficit de ${M(-proj.net)}</span>` : `, te quedarían ${M(proj.net)}`}.` : ''}</p>
  </div>

  <div class="sec"><h2>Capital patrimonial <button data-go="inv">Ver<span class="chev"></span></button></h2>
    <div class="mid">${M(p.value)}</div>
    <p class="note" style="margin-top:6px" data-res>${C.huecos(S).length ? `Este mes ${M(contribM)} por aportaciones. Hay operaciones de inversión que no cuadran: hasta corregirlas no se sabe cuánto fue rendimiento.` : sinIni ? `Este mes ${M(contribM)} por aportaciones y ${SM(R.confirmedBetween(S, C.monthStart(ym), d).total)} ya cobrados por rendimientos. Cuánto cambió su valor no se sabe: falta el precio de ${esc(pStart.sinPrecio.join(', '))} al cierre del mes pasado.` : dChange === 0 && !contribM ? 'Sin cambios este mes.' : `${firstMonth ? `Empezaste con ${M(startM)}. ` : ''}Este mes ${SM(r2(dChange - startM))}: ${M(r2(contribM - startM))} por aportaciones y ${SM(retM)} por rendimientos.`}${p.estimated ? ' Incluye precios sin actualizar.' : ''}</p>
    ${series.length > 1 ? `<div class="chart" id="pchart"></div>` : `<p class="small" style="margin-top:8px">La gráfica aparecerá conforme pasen los meses.</p>`}
  </div>

  <div class="sec"><h2>Todo tu dinero</h2>
    <div class="kv"><span>Dinero cotidiano</span>${M(tot.cotidiano)}</div>
    <div class="kv"><span>Ahorro personal</span>${M(tot.ahorro)}</div>
    <div class="kv"><span>Capital patrimonial</span>${M(tot.patrimonio)}</div>
    ${tot.deuda || oculto() ? `<div class="kv"><span>Tarjetas por pagar</span>${M(-tot.deuda)}</div>` : ''}
    <div class="kv total"><span>Patrimonio neto</span>${M(tot.neto)}</div>
    ${tot.negocio ? `<details class="more"><summary>Vista consolidada con ${esc(bizName())}</summary><div class="kv"><span>${esc(bizName())} (lo que aportaste, a costo)</span>${M(tot.negocio)}</div><div class="kv total"><span>Patrimonio con ${esc(bizName())}</span>${M(tot.netoConNegocio)}</div><p class="small">El negocio se muestra a costo, no a valor de mercado, y nunca cuenta como dinero disponible.</p></details>` : ''}
  </div>
  </div></div>`;
}
function bHome(v) {
  CX.bind(v);
  const pe = $('#rgPend', v); if (pe) pe.onclick = REG.bandeja; const tr = $('#rgTrae', v); if (tr) tr.onclick = REG.directo;
  AX.bind(v);
  const el = $('#pchart', v); if (el) drawChart(el, C.patrimonySeries(S, 12).map(x => ({ x: monthName(x.ym).slice(0, 3), y: x.value, c: x.contrib, falta: x.sinPrecio })));
}

function drawChart(el, pts) {
  const draw = () => {
    const w = el.clientWidth || 300, h = 120, pad = 6;
    const ys = pts.flatMap(p => [p.y, p.c]).filter(y => y != null), min = Math.min(...ys), max = Math.max(...ys), span = max - min || 1;
    const X = i => pad + i * (w - 2 * pad) / Math.max(1, pts.length - 1), Y = v => h - 18 - (v - min) / span * (h - 34);
    const line = k => pts.map((p, i) => (p[k] == null ? '' : (i && pts[i - 1][k] != null ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[k]).toFixed(1))).join(' '), hay = i => pts[i]?.y != null, huecos = pts.some(p => p.y == null); // un mes sin precio queda vacío: no se une con una línea
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-label="Evolución del capital patrimonial"><path d="${line('c')}" fill="none" stroke="#c7c7cc" stroke-width="1.5" stroke-dasharray="3 4"/><path d="${line('y')}" fill="none" stroke="#000" stroke-width="2" stroke-linejoin="round"/>${pts.map((p, i) => (hay(i) && !hay(i - 1) && !hay(i + 1) && i < pts.length - 1 ? `<path d="M${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}h.01" stroke="#000" stroke-width="5" stroke-linecap="round"/>` : '')).join('')}
      ${pts.map((p, i) => `<text x="${X(i)}" y="${h - 2}" font-size="11" fill="#8e8e93" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${esc(p.x)}</text>`).join('')}<circle r="4" fill="#000" cx="${X(pts.length - 1)}" cy="${Y(pts.at(-1).y)}"/></svg><div class="tip" hidden></div>
      <p class="small">Línea punteada: lo que aportaste. ${C.huecos(S).length ? 'La diferencia incluye operaciones que no cuadran: no toda es rendimiento.' : 'La diferencia es rendimiento.'}${huecos ? ` Los meses vacíos no tienen un precio guardado de entonces${esc((l => (l.length ? ` (${l.join(', ')})` : ''))([...new Set(pts.flatMap(p => p.falta || []))]))}. Tu cierre semanal guarda los precios de ese día.` : ''}</p>`;
    const svg = $('svg', el), tip = $('.tip', el), dot = $('circle', el);
    const show = e => { const r = svg.getBoundingClientRect(); const i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left - pad) / ((w - 2 * pad) / Math.max(1, pts.length - 1))))); if (hay(i)) { dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(pts[i].y)); } tip.hidden = false; tip.style.left = X(i) + 'px'; tip.innerHTML = `${esc(pts[i].x)} · <span class="m">${hay(i) ? esc(fmt(pts[i].y)) : 'sin precio guardado'}</span>`; };
    svg.onpointermove = show; svg.onpointerdown = show; svg.onpointerleave = () => tip.hidden = true;
  };
  draw();
  const ro = new ResizeObserver(() => draw()); ro.observe(el);
}

function dispSheet() {
  const av = C.available(S);
  openSheet('Disponible para gastar', `
    <p class="lbl">Lo que puedes gastar sin tocar tus pagos, lo que apartaste, tu ahorro ni tu capital patrimonial.</p>
    <div style="margin-top:14px">${av.lines.map(([l, v]) => `<div class="kv"><span>${esc(l)}</span>${M(v)}</div>`).join('')}
    <div class="kv total"><span>Disponible hoy</span>${M(av.now)}</div></div>
    <div style="margin-top:10px">${av.pendInc ? `<div class="kv"><span>Ingresos que faltan este mes</span>${SM(av.pendInc)}</div>` : ''}
    <div class="kv total"><span>${av.pendInc ? 'Resto del mes, solo si llegan' : 'Resto del mes'}</span>${M(av.projected)}</div>
    <div class="kv"><span>Recomendado esta semana</span>${M(av.week)}</div></div>
    ${av.pend.length ? `<div class="sec" style="margin-top:20px"><h2 style="font-size:17px">Pendientes</h2>${av.pend.map(p => `<div class="kv"><span>${esc(p.r.name)} · ${p.late ? 'venció el ' : ''}${esc(dShort(p.date))}</span>${p.r.kind === 'ingreso' ? SM(p.amt) : M(-p.amt)}</div>`).join('')}</div>` : ''}
    ${av.msiLater ? `<p class="small" style="margin-top:8px">No se restan hoy ${M(av.msiLater)} de mensualidades a meses sin intereses que se cobran después del próximo corte.</p>` : ''}
    <p class="edu">Las compras con tarjeta ya se cuentan como gasto al hacerlas, por eso la deuda se resta una sola vez. Pagar la tarjeta no cambia tu disponible. Tu capital patrimonial y tu negocio nunca se suman aquí. "Esta semana" reparte lo del resto del mes entre los días que faltan y nunca pasa de lo que ya tienes. Disponible hoy cubre este mes; para ahorrar o invertir se usa una cifra más prudente, que aparta 35 días sin contar ingresos que faltan.</p>
    ${S.settings.savingsTarget ? '' : '<p class="note">Aún no defines cuánto ahorrar al mes. Puedes hacerlo en Movimientos → Presupuesto.</p>'}`);
}

// ================= MOVIMIENTOS =================
function vMov() {
  const subs = [['lista', 'Movimientos'], ['analisis', 'Análisis'], ['presupuesto', 'Presupuesto'], ['cuentas', 'Cuentas']];
  const body = ({ lista: movList, analisis: movAnalysis, presupuesto: movBudget, cuentas: movAccounts })[ui.movSub]();
  return `<div class="top"><span></span>${privBtn()}</div><h1 class="title">Movimientos</h1>
  <div class="seg" role="tablist">${subs.map(([k, l]) => `<button data-sub="${k}" aria-pressed="${ui.movSub === k}">${l}</button>`).join('')}</div>${body}`;
}
function monthNav() {
  const cur = monthOf(todayStr());
  return `<div class="top" style="margin-bottom:8px"><button class="icon-btn" data-ym="-1" aria-label="Mes anterior"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b>${esc(monthName(ui.ym))}</b><button class="icon-btn" data-ym="1" aria-label="Mes siguiente" ${ui.ym >= cur ? 'disabled style="opacity:.3"' : ''}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
}
function filtered() {
  const f = ui.filter, from = C.monthStart(ui.ym), to = C.monthEnd(ui.ym);
  const q = (f.q || '').toLowerCase();
  return C.liveTx(S).filter(t => t.date >= from && t.date <= to)
    .filter(t => !f.kind || t.kind === f.kind || (f.kind === 'transfer' && ['transfer', 'compra', 'venta', 'ajuste', 'cambio', 'comision'].includes(t.kind)) || (f.kind === 'ingreso' && ['rendimiento', 'dividendo', 'reembolso'].includes(t.kind)))
    .filter(t => !f.cat || t.cat === f.cat)
    .filter(t => !f.max || t.amt < f.max)
    .filter(t => !f.weekend || [0, 5, 6].includes(parseD(t.date).getDay()))
    .filter(t => !f.disc || !C.esNec(S, t))
    .filter(t => !f.fromBlock || C.blockOf(S, t.acc) === f.fromBlock && (t.kind === 'gasto' || (t.kind === 'transfer' && C.blockOf(S, t.to) !== f.fromBlock)))
    .filter(t => !f.acc || t.acc === f.acc || t.to === f.acc)
    .filter(t => !q || [t.desc, t.cat, nombre(S, t.cat), t.merch, ...(t.tags || []), t.ticker, accName(t.acc)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
}
function txLine(t) {
  if (C.isUsdOp(t)) {
    const op = usdOpOf(t), [title, sub, amt] = op === 'compra' ? [`Compra · ${t.ticker}`, `${+(+t.qty).toFixed(8)} títulos`, '−' + U(t.usd + (t.feeUSD || 0))]
      : op === 'venta' ? [`Venta · ${t.ticker}`, `${+(+t.qty).toFixed(8)} títulos`, '+' + U(t.usd - (t.feeUSD || 0))]
      : op === 'dividendo' ? [`Dividendo · ${t.ticker}`, 'En dólares', '+' + U(t.usd - (t.feeUSD || 0))]
      : op === 'comision' ? ['Comisión', 'En dólares', '−' + U(t.usd)]
      : [USD_OPS[op], op === 'cambio_mxn2usd' || op === 'cambio_usd2mxn' ? `TC ${(t.amt / t.usd).toFixed(4)}` : `${accName(t.acc)} → ${accName(t.to)} · TC ${(t.amt / t.usd).toFixed(4)}`, `${U(t.usd)} · ${fmt(t.amt)}`];
    return `<button class="item" data-tx="${esc(t.id)}"><span class="ic">US$</span><span class="tx"><b>${esc(title)}</b><span>${esc(sub)} · ${esc(accName(op === 'deposito' ? t.to : t.acc))}</span></span><span class="amt">${amt}</span></button>`;
  }
  if (t.kind === 'posicion') return `<button class="item" data-tx="${esc(t.id)}"><span class="ic">${esc(String(t.ticker).slice(0, 4))}</span><span class="tx"><b>Posición inicial · ${esc(t.ticker)}</b><span>${+(+t.qty).toFixed(6)} títulos · ${esc(accName(t.acc))}${t.cost > 0 ? '' : ' · costo pendiente'}</span></span><span class="amt">${M(t.cost > 0 ? t.cost : t.valIni, 'mut')}</span></button>`;
  const out = ['gasto', 'compra'].includes(t.kind);
  const isT = t.kind === 'transfer';
  const amt = t.kind === 'ajuste' ? t.amt : out ? -t.amt - (t.fee || 0) : t.kind === 'venta' ? t.amt - (t.fee || 0) : t.amt;
  const cat = nombre(S, t.cat), title = t.merch && ['gasto', 'ingreso'].includes(t.kind) ? t.merch : t.desc && t.desc.length < 40 && !/^\s*(gast|pagu|compr|me |met|pas)/i.test(t.desc) ? t.desc : (t.kind === 'gasto' || t.kind === 'ingreso' || t.kind === 'reembolso' ? cat : isT ? TRANSFER_SUBS[t.sub || 'general'] : t.ticker ? `${KIND_LABEL[t.kind]} · ${t.ticker}` : KIND_LABEL[t.kind]);
  const sub = isT ? `${accName(t.acc)} → ${accName(t.to)}` : [t.kind === 'gasto' || t.kind === 'ingreso' ? (title === cat ? '' : cat) : KIND_LABEL[t.kind], accName(t.acc), t.msi > 1 ? `${t.msi} MSI` : '', t.grp && t.kind === 'gasto' ? 'dividido' : ''].filter(Boolean).join(' · ');
  return `<button class="item" data-tx="${esc(t.id)}"><span class="ic">${esc(initials(t.cat || t.ticker || KIND_LABEL[t.kind]))}</span><span class="tx"><b>${esc(title)}</b><span>${esc(sub)}</span></span><span class="amt">${isT ? M(t.amt, 'mut') : out ? M(amt) : SM(amt)}</span></button>`;
}
const upcoming = () => { const t = todayStr(), h = C.addDays(t, 14), m = C.misFijos(S, t, h), n = C.fijosNegocio(S, t, h); return [...m.late, ...n.late, ...m.pending, ...n.pending].sort((a, b) => a.date.localeCompare(b.date)); };
function movList() {
  const list = filtered(), f = ui.filter;
  const today = todayStr();
  const isCur = ui.ym === monthOf(today);
  const pend = isCur ? upcoming() : [], nLate = pend.filter(p => p.late).length, pendRow = (p, i) => `<div class="item"><span class="ic">${esc(initials(p.r.name))}</span><span class="tx"><b>${esc(p.r.name)}</b><span${p.late ? ' class="neg"' : ''}>${p.late ? 'Venció el ' + esc(dShort(p.date)) : esc(dLong(p.date)) + ' · estimado'}</span></span><span class="amt">${p.r.kind === 'ingreso' ? SM(p.amt) : M(-p.amt)}<small><button class="link" style="min-height:32px;padding:0" data-pend="${i}">${p.late ? 'Resolver' : 'Registrar'}</button></small></span></div>`;
  const groups = {};
  for (const t of list) (groups[t.date] ||= []).push(t);
  const active = Object.keys(f).filter(k => f[k]).length;
  const chips = [['', 'Todo'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['transfer', 'Transferencias']];
  return `${monthNav()}
  <div class="field"><input type="search" id="q" data-pub placeholder="Buscar" value="${esc(f.q || '')}" aria-label="Buscar movimientos"></div>
  <div class="chips" style="margin-bottom:6px">${chips.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${(f.kind || '') === k}">${l}</button>`).join('')}
  <select id="fcat" style="width:auto;min-height:36px;padding:6px 34px 6px 12px;border-radius:18px;font-size:15px" aria-label="Categoría"><option value="">Categoría</option>${catOps(expCats().concat(INCOME_CATS), f.cat)}</select></div>
  ${active > (f.kind ? 1 : 0) + (f.q ? 1 : 0) + (f.cat ? 1 : 0) ? `<p class="small">Filtro desde Análisis activo. <button class="link" id="clearF">Quitar filtros</button></p>` : ''}
  ${nLate ? `<div class="sec" style="margin-top:18px"><h2 style="font-size:17px">Vencidos sin registrar</h2><div class="list">${pend.slice(0, nLate).map(pendRow).join('')}</div></div>` : ''}
  ${pend.length > nLate ? `<div class="sec" style="margin-top:18px"><h2 style="font-size:17px">Próximos 14 días</h2><div class="list">${pend.map((p, i) => (p.late ? '' : pendRow(p, i))).join('')}</div></div>` : ''}
  ${list.length ? Object.entries(groups).map(([d, ts]) => `<div class="day">${esc(dLong(d))}</div><div class="list">${ts.map(txLine).join('')}</div>`).join('')
    : `<div class="empty"><b>${active ? 'Nada coincide' : 'Sin movimientos'}</b>${active ? 'Prueba con otra búsqueda o quita los filtros.' : 'Toca + para registrar tu primer movimiento.'}</div>`}
  <details class="more"><summary>Importar o exportar</summary>
    <div class="btns"><button class="btn sec2" id="capIn">Traer gastos de mi atajo</button><label class="btn sec2" style="display:grid;place-items:center">Importar estado de cuenta (CSV)<input type="file" id="csvIn" accept=".csv,text/csv" hidden></label>
    <button class="btn sec2" id="csvOut">Exportar movimientos (CSV)</button></div>
    <p class="small" style="margin-top:8px">El CSV debe tener columnas de fecha, descripción y monto (o cargo y abono). Los duplicados se omiten.</p>
  </details>`;
}
// El pago guarda para qué fecha es (due): registrarlo tarde no cubre el del mes siguiente
const payFixed = p => txSheet(null, null, { kind: p.r.kind, amt: p.amt, acc: p.r.acc, cat: p.r.cat, date: todayStr(), desc: p.r.name, recur: p.r.id, ...(p.r.kind === 'gasto' ? { due: p.date } : {}) });
function lateSheet(p) {
  openSheet(p.r.name, `<div class="kv"><span>Venció el</span><span>${esc(dLong(p.date))}</span></div><div class="kv"><span>Monto</span>${M(p.amt)}</div>
    <p class="small" style="margin-top:12px">${p.full ? `Ya registraste ${fmt(p.full - p.amt)} de ${fmt(p.full)}. Lo que falta se descuenta` : 'No encontramos este pago. Se descuenta'} de tu disponible hasta que lo resuelvas.</p>
    <div class="btns"><button class="btn" id="lp">Registrar pago</button><button class="btn sec2" id="ln">Ya lo registré o ya no aplica</button></div>`, sh => {
    $('#lp', sh).onclick = () => { closeSheet(); payFixed(p); };
    $('#ln', sh).onclick = () => { const undo = F.resuelve(S, p, p.full ? C.r2(p.full - p.amt) : 0); closeSheet(); rerender(); toast('Ya no se descuenta', () => { undo(S); rerender(); }); };
  });
}
// Pagaste menos de lo esperado: tú dices si falta la diferencia o si ese era el total
function restSheet(p, paid) {
  openSheet(p.r.name, `<div class="kv"><span>Monto esperado</span>${M(p.full)}</div><div class="kv"><span>Pago guardado</span>${M(paid)}</div><div class="kv"><span>Falta</span>${M(p.amt)}</div>
    <div class="btns"><button class="btn" id="rk">Ese fue el pago completo</button><button class="btn sec2" id="rf2">Aún falta la diferencia</button></div>`, sh => {
    $('#rk', sh).onclick = () => { const undo = F.resuelve(S, p, C.r2(p.full - p.amt)); closeSheet(); rerender(); toast('Pago completo', () => { undo(S); rerender(); }); };
    $('#rf2', sh).onclick = closeSheet;
  });
}
function bMov(v) {
  $$('[data-sub]', v).forEach(b => b.onclick = () => { ui.movSub = b.dataset.sub; render(); });
  $$('[data-ym]', v).forEach(b => b.onclick = () => { ui.ym = b.dataset.ym === '1' ? C.nextMonth(ui.ym) : C.prevMonth(ui.ym); render(); });
  if (ui.movSub === 'lista') {
    const q = $('#q', v);
    q.oninput = () => { ui.filter.q = q.value; const pos = q.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('.chip[data-k]', v).forEach(b => b.onclick = () => { ui.filter.kind = b.dataset.k; render(); });
    $('#fcat', v).onchange = e => { ui.filter.cat = e.target.value; render(); };
    const cl = $('#clearF', v); if (cl) cl.onclick = () => { ui.filter = {}; render(); };
    const pend = upcoming();
    $$('[data-pend]', v).forEach(b => b.onclick = () => { const p = pend[+b.dataset.pend]; p.late ? lateSheet(p) : payFixed(p); });
    $('#capIn', v).onclick = REG.trae; $('#csvIn', v).onchange = e => e.target.files[0] && importCSV(e.target.files[0]);
    $('#csvOut', v).onclick = exportCSV;
  }
  if (ui.movSub === 'analisis') {
    const ins = spendingInsights(S, ui.ym, ui.ym === monthOf(todayStr()) ? todayStr() : C.monthEnd(ui.ym));
    $$('[data-ins]', v).forEach(b => b.onclick = () => { ui.filter = ins[+b.dataset.ins].filter; ui.movSub = 'lista'; render(); });
    $$('[data-cat]', v).forEach(b => b.onclick = () => { ui.filter = { kind: 'gasto', cat: b.dataset.cat }; ui.movSub = 'lista'; render(); });
  }
  if (ui.movSub === 'presupuesto') bBudget(v);
  if (ui.movSub === 'cuentas') {
    $$('[data-acc]', v).forEach(b => b.onclick = () => accSheet(acc(b.dataset.acc)));
    $('#addAcc', v).onclick = () => accSheet(null);
  }
}

function movAnalysis() {
  const isCur = ui.ym === monthOf(todayStr());
  const date = isCur ? todayStr() : C.monthEnd(ui.ym);
  const st = C.monthStats(S, ui.ym);
  const prev = C.monthStats(S, C.prevMonth(ui.ym), isCur ? parseD(todayStr()).getDate() : null);
  const ins = spendingInsights(S, ui.ym, date);
  const cats = Object.entries(st.byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  const nec = st.need;
  const dis = st.expense - nec;
  return `${monthNav()}<div data-res="Análisis oculto. Muestra las cantidades para verlo.">
  ${!cats.length ? `<div class="empty"><b>Sin gastos en ${esc(monthName(ui.ym).toLowerCase())}</b>Cuando registres gastos, aquí verás en qué se va tu dinero.</div>` : `
  <div class="stats"><div><span class="lbl">Gastos</span><b>${M(st.expense)}</b></div><div><span class="lbl">vs. mes anterior${isCur ? ' (mismo día)' : ''}</span><b>${prev.expense ? pctS((st.expense - prev.expense) / prev.expense) : '—'}</b></div>
  <div><span class="lbl">Necesarios</span><b>${M(nec)}</b></div><div><span class="lbl">Discrecionales</span><b>${M(dis)}</b></div></div>
  <div class="sec"><h2>Conclusiones</h2>${ins.length ? ins.map((x, i) => `<button class="rec" data-ins="${i}"><b>${esc(x.title)}</b><p>${esc(x.body)}</p></button>`).join('') : `<div class="ok"><b>Sin focos rojos</b>No detecto fugas importantes con los datos de este mes.</div>`}</div>
  <div class="sec"><h2>Por categoría</h2><div class="bars">${cats.map(([c, v]) => `<button class="bar ${(S.catClass[c] || 'd') === 'n' ? 'soft' : ''}" data-cat="${esc(c)}"><div class="t"><span>${esc(nombre(S, c))}</span><span>${M(v)} · ${Math.round(v / st.expense * 100)}%</span></div><div class="tr"><div class="f" style="width:${(v / max * 100).toFixed(1)}%"></div></div></button>`).join('')}</div>
  <p class="small" style="margin-top:12px">Barras grises: gastos necesarios. Negras: discrecionales. Puedes cambiar la clase de cada categoría en Presupuesto.</p></div>`}</div>`;
}

function movBudget() {
  const ym = monthOf(todayStr());
  const rows = budgetStatus(S, ym);
  const st = C.monthStats(S, ym);
  const without = Object.keys(st.byCat).filter(c => !(S.budgets[c] > 0) && st.byCat[c] > 0);
  const recs = S.recurring.filter(r => r.active);
  return `
  <div class="sec" style="margin-top:0"><h2>Ahorro mensual</h2>
    <div class="field"><span>¿Cuánto quieres separar cada mes para ahorro o inversión?</span><input id="saveT" inputmode="decimal" placeholder="Aún no lo sé" value="${S.settings.savingsTarget ?? ''}"></div>
    <p class="small">${S.settings.savingsTarget ? `Se descuenta del disponible hasta que lo pases a tu ahorro o inversión. Este mes llevas ${M(st.saved + st.invested)}.` : 'Tras unas semanas de registros podré sugerirte una cantidad con base en tus hábitos. Por ahora es tu decisión.'}</p>
  </div>
  <div class="sec"><h2>Por categoría <button id="addB">Agregar</button></h2>
    ${rows.length ? `<div class="bars">${rows.map(r => `<div class="bar ${r.over ? 'over' : ''}"><div class="t"><span>${esc(nombre(S, r.cat))}</span><span>${M(r.spent)} de ${M(r.budget)}</span></div><div class="tr"><div class="f" style="width:${Math.min(100, r.spent / r.budget * 100).toFixed(1)}%"></div><div class="mk" style="left:${(parseD(todayStr()).getDate() / C.daysInMonth(ym) * 100).toFixed(1)}%"></div></div><div class="small" data-res>${r.over ? `Te pasaste ${esc(fmt(-r.left))}` : `Quedan ${esc(fmt(r.left))}`}${r.pace > 1.15 && !r.over ? ' · vas más rápido de lo previsto' : ''} <button class="link" style="min-height:28px;padding:0" data-edb="${esc(r.cat)}">Editar</button></div></div>`).join('')}</div><p class="small" style="margin-top:10px">La rayita marca dónde deberías ir según el día del mes.</p>`
      : `<p class="note" style="margin-top:0">Sin presupuestos. Te sugiero empezar con 2 o 3 categorías donde sientas que se te va el dinero${without.length ? `, por ejemplo ${without.slice(0, 2).map(esc).join(' o ')}` : ''}.</p>`}
  </div>
  <div class="sec"><h2>Gastos e ingresos fijos <button id="addR">Agregar</button></h2>
    <div class="list">${recs.length ? recs.map(r => `<button class="item" data-rec="${esc(r.id)}"><span class="ic">${esc(initials(r.name))}</span><span class="tx"><b>${esc(r.name)}</b><span>${esc(freqText(r))} · ${esc(accName(r.acc))}${C.esMio(S, r) ? '' : ' · del negocio'}</span></span><span class="amt">${r.kind === 'ingreso' ? SM(r.amt) : M(-r.amt)}</span></button>`).join('') : '<p class="note">Sin movimientos fijos.</p>'}</div>
    ${S.accounts.some(a => a.block === 'negocio' && !a.archived) ? '<button class="btn sec2" id="quien" style="margin-top:12px">Qué pago yo y qué paga el negocio</button>' : ''}
  </div>
  <details class="more"><summary>Clasificación de categorías</summary>
    <p class="small">Necesario: lo que tendrías que pagar de todos modos. Discrecional: lo que eliges gastar.</p>
    <div>${expCats().map(c => `<label class="toggle"><span>${esc(nombre(S, c))}</span><select data-cls="${esc(c)}" style="width:auto;min-height:36px"><option value="n" ${S.catClass[c] === 'n' ? 'selected' : ''}>Necesario</option><option value="d" ${S.catClass[c] !== 'n' ? 'selected' : ''}>Discrecional</option></select></label>`).join('')}</div>
    <button class="btn sec2" id="addCat" style="margin-top:12px">Agregar, renombrar u ordenar</button>
  </details>`;
}
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const freqText = r => r.freq === 'weekly' ? `Cada ${DAYS[r.day]}` : r.freq === 'biweekly' ? 'Días 15 y último' : `Cada mes, día ${r.day}`;
function bBudget(v) {
  $('#saveT', v).onchange = e => { const n = num(e.target.value); S.settings.savingsTarget = n > 0 ? n : null; rerender(); };
  $('#addB', v).onclick = () => budgetSheet();
  $$('[data-edb]', v).forEach(b => b.onclick = () => budgetSheet(b.dataset.edb));
  $('#addR', v).onclick = () => recurSheet(null); if ($('#quien', v)) $('#quien', v).onclick = quienSheet;
  $$('[data-rec]', v).forEach(b => b.onclick = () => recurSheet(S.recurring.find(r => r.id === b.dataset.rec)));
  $$('[data-cls]', v).forEach(s => s.onchange = () => { S.catClass[s.dataset.cls] = s.value; save(); });
  $('#addCat', v).onclick = () => REG.organiza();
}
function budgetSheet(cat) {
  const st = C.monthStats(S, monthOf(todayStr())), pv = C.monthStats(S, C.prevMonth(monthOf(todayStr())));
  openSheet(cat ? 'Editar presupuesto' : 'Nuevo presupuesto', `
    <label class="field"><span>Categoría</span><select id="bc" ${cat ? 'disabled' : ''}>${catOps(expCats(), cat)}</select></label>
    <label class="field"><span>Monto mensual</span><input id="ba" inputmode="decimal" class="amount-in" value="${cat ? S.budgets[cat] : ''}" placeholder="0"></label>
    <p class="small" id="bh"></p>
    <div class="btns"><button class="btn" id="bs">Guardar</button>${cat ? '<button class="btn danger" id="bd">Quitar presupuesto</button>' : ''}</div>`, sh => {
    const hint = () => { const c = $('#bc', sh).value; $('#bh', sh).innerHTML = `Este mes llevas ${M(st.byCat[c] || 0)} · el mes pasado: ${M(pv.byCat[c] || 0)}.`; };
    $('#bc', sh).onchange = hint; hint();
    $('#bs', sh).onclick = () => { const n = num($('#ba', sh).value); if (!(n > 0)) return $('#ba', sh).focus(); S.budgets[$('#bc', sh).value] = n; closeSheet(); rerender(); };
    const d = $('#bd', sh); if (d) d.onclick = () => { delete S.budgets[cat]; closeSheet(); rerender(); };
  });
}
function quienSheet() {
  const o = OB.obligaciones(S), lista = l => l.map(p => `<div class="kv"><span>${esc(p.name)}<br><span class="small">${p.vencido ? 'Vencido' : esc(dShort(p.date))}</span></span>${M(p.amt)}</div>`).join(''), sec = (t, x, vacio) => `<div class="sec"><h2>${t}</h2>${lista(x.list) || `<p class="note">${vacio}</p>`}${x.list.length ? `<div class="kv total"><span>Total</span>${M(x.total)}</div>` : ''}</div>`;
  openSheet('Quién paga qué', `<p class="lbl">Próximos ${o.dias} días. Lo del negocio no baja tu disponible.</p>${sec('Lo pagas tú', o.mias, 'Nada por pagar.')}${sec('Lo paga solo el negocio', o.negocio, 'Nada registrado.')}
    <div class="sec"><h2>Entre tú y el negocio este año</h2><div class="kv"><span>Pasaste de tu dinero al negocio</span>${M(o.entre.puse)}</div><div class="kv"><span>El negocio te pasó a ti</span>${M(o.entre.volvio)}</div></div>
    <p class="small">Una transferencia del negocio no cuenta como ingreso, porque puede ser una devolución. Si fue tu pago, registra un ingreso en tu cuenta y un gasto igual en la del negocio, sin la transferencia.</p>
    <p class="small">Un fijo es del negocio cuando su cuenta es del negocio. Una tarjeta, solo si lo marcas en la cuenta.</p>`);
}
function recurSheet(r) {
  const isNew = !r; r = r ? { ...r } : { kind: 'gasto', name: '', amt: '', acc: S.settings.defaultAcc || S.accounts[0]?.id, cat: 'Suscripciones', freq: 'monthly', day: parseD(todayStr()).getDate(), active: true };
  openSheet(isNew ? 'Nuevo fijo' : r.name, `
    <div class="seg"><button data-k="gasto" aria-pressed="${r.kind === 'gasto'}">Gasto</button><button data-k="ingreso" aria-pressed="${r.kind === 'ingreso'}">Ingreso</button></div>
    <label class="field"><span>Nombre</span><input id="rn" value="${esc(r.name)}" placeholder="Ej. Gimnasio, Spotify, Sueldo"></label>
    <label class="field"><span>Monto</span><input id="ra" inputmode="decimal" value="${r.amt}"></label>
    <div class="row2"><label class="field"><span>Frecuencia</span><select id="rf"><option value="monthly" ${r.freq === 'monthly' ? 'selected' : ''}>Mensual</option><option value="biweekly" ${r.freq === 'biweekly' ? 'selected' : ''}>Quincenal</option><option value="weekly" ${r.freq === 'weekly' ? 'selected' : ''}>Semanal</option></select></label>
    <label class="field"><span>Día</span><select id="rd"></select></label></div>
    <label class="field"><span>Categoría</span><select id="rc"></select></label>
    <label class="field"><span>Cuenta</span><select id="racc">${accOptions(r.acc)}</select></label>
    <p class="err" id="re"></p>
    <div class="btns"><button class="btn" id="rs">Guardar</button>${isNew ? '' : '<button class="btn danger" id="rx">Eliminar</button>'}</div>`, sh => {
    const days = () => { const f = $('#rf', sh).value; $('#rd', sh).disabled = f === 'biweekly'; $('#rd', sh).innerHTML = f === 'weekly' ? DAYS.map((d, i) => `<option value="${i}" ${+r.day === i ? 'selected' : ''}>${d}</option>`).join('') : f === 'biweekly' ? '<option>15 y último</option>' : Array.from({ length: 31 }, (_, i) => `<option ${+r.day === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join(''); };
    const cats = () => { $('#rc', sh).innerHTML = catOps(r.kind === 'ingreso' ? INCOME_CATS : expCats(), r.cat); };
    $$('.seg button', sh).forEach(b => b.onclick = () => { r.kind = b.dataset.k; $$('.seg button', sh).forEach(x => x.setAttribute('aria-pressed', x === b)); cats(); });
    $('#rf', sh).onchange = () => { r.freq = $('#rf', sh).value; days(); };
    days(); cats();
    $('#rs', sh).onclick = () => {
      const x = { ...r, name: $('#rn', sh).value.trim(), amt: num($('#ra', sh).value), freq: $('#rf', sh).value, day: $('#rf', sh).value === 'biweekly' ? 15 : +$('#rd', sh).value, cat: $('#rc', sh).value, acc: $('#racc', sh).value };
      if (!x.name || !(x.amt > 0)) return $('#re', sh).textContent = 'Escribe un nombre y un monto.';
      if (isNew) S.recurring.push({ ...x, id: uid(), start: todayStr() }); else F.cambia(S, r.id, x);
      closeSheet(); rerender(); toast('Guardado');
    };
    const del = $('#rx', sh); if (del) del.onclick = () => { S.recurring.find(y => y.id === r.id).active = false; closeSheet(); rerender(); toast('Eliminado'); };
  });
}

function movAccounts() {
  const vals = C.accountValues(S);
  const blocks = Object.keys(BLOCKS);
  const show = a => !a.archived;
  const line = a => { const v = vals[a.id]; const debt = a.type === 'credito'; return `<button class="item" data-acc="${esc(a.id)}"><span class="ic">${esc(initials(a.inst || a.name))}</span><span class="tx"><b>${esc(a.name)}${a.hidden ? ' <span class="pill">Oculta</span>' : ''}</b><span>${esc(ACC_TYPES[a.type])}${a.block === 'negocio' && debt ? (C.delNegocio(a) ? ' · la paga el negocio' : ' · la pagas tú') : ''}${a.needsBal ? ' · <span class="warn">falta saldo</span>' : ''}</span></span><span class="amt">${debt ? (v.value < 0 ? M(v.value, 'neg') + '<small>por pagar</small>' : M(v.value)) : M(v.value)}${v.estimated ? '<small>estimado</small>' : ''}</span></button>`; };
  const archived = S.accounts.filter(a => a.archived);
  return blocks.map(b => { const list = S.accounts.filter(a => a.block === b && show(a)); const tot = list.reduce((x, a) => x + vals[a.id].value, 0); return `<div class="sec" style="margin-top:${b === 'cotidiano' ? 0 : 32}px"><h2>${BLOCKS[b]}<span class="lbl m">${esc(fmt(tot))}</span></h2><div class="list">${list.map(line).join('') || '<p class="note">Sin cuentas.</p>'}</div></div>`; }).join('')
    + `<div class="btns" style="margin-top:20px"><button class="btn sec2" id="addAcc">Agregar cuenta</button></div>
    <p class="small" style="margin-top:12px">Las cuentas bancarias de tu negocio quedan fuera a propósito: aquí solo se registra lo que entra o sale entre tú y el negocio.</p>
    ${archived.length ? `<details class="more"><summary>Archivadas (${archived.length})</summary><div class="list">${archived.map(line).join('')}</div></details>` : ''}`;
}
// Estado de la tarjeta: corte, pago para no generar intereses y meses sin intereses
function cardBlock(a) {
  const c = C.cardStatus(S, a.id), g = C.pagoTarjeta(S, a.id);
  if (!c.known) return `<p class="note warn">Agrega el día de corte y el día límite de pago para calcular tu pago para no generar intereses. Deuda total registrada: ${M(c.debt)}.</p>`;
  return `<div class="sec" style="margin-top:4px" data-res="Estado de la tarjeta oculto."><h2 style="font-size:17px">Tu tarjeta</h2>
    <div class="kv"><span>Deuda total hoy</span>${M(c.debt)}</div>
    <div class="kv"><span>Saldo al corte (${esc(dShort(c.cut))})</span>${M(c.atCut)}</div>
    <div class="kv"><span>Pagos y reembolsos desde el corte</span>${M(c.paid)}</div>
    ${g.vencido ? `<div class="kv total"><span class="neg">Vencido desde el ${esc(dShort(g.vencido.since))}</span>${M(g.vencido.amt)}</div>` : ''}
    ${(g.partes.length || g.vencido ? g.partes : [{ payDate: c.payDate, amt: 0 }]).map(p => `<div class="kv total"><span>Falta para no generar intereses · vence ${esc(dShort(p.payDate))}</span>${M(p.amt)}</div>`).join('')}
    ${(a.ciclos || []).length ? `<p class="small">Fechas anteriores: corte ${a.ciclos.at(-1).cutDay}, pago ${a.ciclos.at(-1).payDay}, hasta el ${esc(dShort(a.ciclos.at(-1).hasta))}.</p>` : ''}
    <div class="kv"><span>Compras después del corte (próximo estado)</span>${M(c.periodCharges)}</div>
    <div class="kv"><span>Mensualidades MSI en el próximo corte</span>${M(c.msiNext)}</div>
    <div class="kv"><span>MSI de cortes posteriores</span>${M(c.msiLater)}</div>
    ${c.plans.map(p => `<div class="kv"><span class="small">${esc(p.desc)} · ${M(p.monthly)} × ${p.left} restantes</span><span></span></div>`).join('')}
    ${c.upcoming.length ? `<details class="more"><summary>Mensualidades futuras comprometidas (${M(c.msiPending)})</summary>${c.upcoming.map(u => `<div class="kv"><span>Corte ${esc(dShort(u.cut))} · pagas antes del ${esc(dShort(u.payDate))}</span>${M(u.amt)}</div>`).join('')}</details>` : ''}
    <button class="link" id="msiAdd">Agregar compras a meses que ya tenías</button>
    <p class="small">Cálculo con lo registrado y sin intereses. Compáralo con tu estado de cuenta.</p></div>`;
}
function msiPrevSheet(accId) {
  const a = S.accounts.find(x => x.id === accId);
  const list = a.msiPrev || [];
  openSheet('Meses sin intereses previos', `
    <p class="lbl">Compras a meses que ya traías antes de usar la app. Su total ya está dentro del saldo que capturaste; aquí solo indicas cuánto se cobra cada mes.</p>
    ${list.map((m, i) => `<div class="kv"><span>${esc(m.desc)} · ${M(m.monthly)} × ${m.left}</span><button class="link" data-mx="${i}">Quitar</button></div>`).join('')}
    <label class="field" style="margin-top:12px"><span>Descripción</span><input id="md" placeholder="Ej. Bicicleta"></label>
    <div class="row2"><label class="field"><span>Mensualidad</span><input id="mm" inputmode="decimal"></label><label class="field"><span>Mensualidades que faltan</span><input id="ml" inputmode="numeric"></label></div>
    <p class="err" id="me"></p><div class="btns"><button class="btn" id="ms">Agregar</button></div>`, sh => {
    $$('[data-mx]', sh).forEach(b => b.onclick = () => { const now = S.accounts.find(x => x.id === accId), l = now.msiPrev || [], k = l.findIndex(m => JSON.stringify(m) === JSON.stringify(list[+b.dataset.mx])); now.msiPrev = l.filter((_, i) => i !== k); closeSheet(); rerender(); });
    $('#ms', sh).onclick = () => {
      const m = { desc: $('#md', sh).value.trim() || 'Compra a meses', monthly: num($('#mm', sh).value), left: Math.round(num($('#ml', sh).value) || 0), since: todayStr() };
      if (!(m.monthly > 0) || !(m.left > 0)) return $('#me', sh).textContent = 'Escribe la mensualidad y cuántas faltan.';
      const now = S.accounts.find(x => x.id === accId); now.msiPrev = [...(now.msiPrev || []), m]; closeSheet(); rerender(); toast('Mensualidades agregadas');
    };
  });
}
function accOptions(sel, filter = () => true) {
  return S.accounts.filter(a => !a.archived && filter(a)).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
}
function accSheet(a) {
  const isNew = !a;
  a = a ? { ...a } : { name: '', inst: '', type: 'debito', block: 'cotidiano' };
  const bal = isNew ? 0 : C.balances(S)[a.id];
  const hasPos = !isNew && Object.values(C.holdings(S)).some(p => p.acc === a.id && p.qty > 0);
  openSheet(isNew ? 'Nueva cuenta' : a.name, `
    <label class="field"><span>Nombre</span><input id="an" value="${esc(a.name)}" placeholder="Ej. Ahorro viajes"></label>
    <div class="row2"><label class="field"><span>Institución</span><input id="ai" value="${esc(a.inst || '')}" placeholder="Banco o casa de bolsa"></label>
    <label class="field"><span>Tipo</span><select id="at">${Object.entries(ACC_TYPES).map(([k, l]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <label class="field"><span>Bloque de dinero</span><select id="ab">${Object.entries(BLOCKS).map(([k, l]) => `<option value="${k}" ${a.block === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field" id="apagw" hidden><span>¿Quién paga esta tarjeta?</span><select id="apaga"><option value="">Yo, con mi dinero</option><option value="negocio" ${a.paga === 'negocio' ? 'selected' : ''}>Solo el negocio</option></select><span class="small">Si la paga solo el negocio, su deuda y sus compras dejan de contar como tuyas, también en los meses anteriores.</span></label>
    <div id="acred" class="row2"><label class="field"><span>Día de corte</span><input id="acut" inputmode="numeric" value="${a.cutDay || ''}"></label><label class="field"><span>Día límite de pago</span><input id="apay" inputmode="numeric" value="${a.payDay || ''}"></label></div>
    ${!isNew && a.cutDay && a.payDay ? '<label class="field" id="aciclo" hidden><span>¿Por qué cambian las fechas?</span><select id="acic"><option value="">Elige una</option><option value="banco">Mi banco las cambió</option><option value="corrige">Las había escrito mal</option></select></label>' : ''}
    <label class="field" id="astmtw"><span>Pago para no generar intereses de tu último estado de cuenta (si aún no lo pagas)</span><input id="astmt" inputmode="decimal" value="${a.stmt && a.cutDay && a.stmt.cut === C.lastCut(a, todayStr()) ? a.stmt.amt : ''}" placeholder="Lo ves en la app de tu banco"></label>
    <div id="arate"><div class="row2"><label class="field"><span>Tasa anual (%)</span><input id="ar" inputmode="decimal" value="${a.rate || ''}" placeholder="La ves en la app de tu banco"></label>
      <label class="field"><span>Tasa vigente desde</span><input id="ard" type="date" value="${esc(a.rateDate || '')}"></label></div>
      <div class="row2"><label class="field"><span>Disponibilidad</span><select id="aliq"><option value="inmediata" ${a.liq !== 'congelada' ? 'selected' : ''}>Inmediata</option><option value="congelada" ${a.liq === 'congelada' ? 'selected' : ''}>Congelada (plazo)</option></select></label>
      <label class="field"><span>Vence (si tiene plazo)</span><input id="amat" type="date" value="${esc(a.maturity || '')}"></label></div>
      <label class="field"><span>Cómo calcula los rendimientos tu banco</span><select id="acalc"><option value="">No lo sé (no se estiman)</option>${Object.entries(C.CALC_METHODS).map(([k, l]) => `<option value="${k}" ${a.calc === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row2"><label class="field"><span>Límite de aportación (opcional)</span><input id="alim" inputmode="decimal" value="${a.limit || ''}" placeholder="Tasa aplica hasta este monto"></label>
      <label class="field"><span>Tasa sobre el excedente (%)</span><input id="aover" inputmode="decimal" value="${a.rateOver ?? ''}" placeholder="Si no la sabes, vacío"></label></div>
      <label class="field"><span>Condiciones promocionales (opcional)</span><input id="apromo" value="${esc(a.promo || '')}" placeholder="Ej. tasa promocional por 3 meses"></label>
      <label class="field"><span>Requisitos para conservar la tasa (opcional)</span><input id="areq" value="${esc(a.req || '')}" placeholder="Ej. una compra con tarjeta al mes"></label></div>
    ${!isNew && a.type === 'credito' ? cardBlock(a) : ''}
    ${isNew ? `<label class="field"><span id="ablbl">Saldo actual</span><input id="aopen" inputmode="decimal" placeholder="0"></label>
      <label class="field" id="acapw"><span>De ese saldo, capital que tú aportaste (opcional)</span><input id="acap" inputmode="decimal" placeholder="Si lo dejas vacío, todo cuenta como capital"></label>`
      : `${hasPos ? `<div class="kv"><span>Valor total (efectivo + posiciones)</span>${M(C.accountValues(S)[a.id].value)}</div><div class="kv"><span>Efectivo en pesos registrado</span>${M(bal)}</div><p class="small">Para comparar el total con lo que reporta tu casa de bolsa usa Inversiones → Conciliar cuentas.</p>` : `<div class="kv"><span>Saldo registrado</span>${M(bal)}</div>`}
      ${a.type === 'inversion' && !hasPos && bal > 0 && C.liveTx(S).some(t => t.acc === a.id && t.kind === 'ajuste' && t.sub === 'inicial') ? '<button class="btn sec2" id="asplit" style="margin-top:12px">Desglosar este saldo en posiciones y efectivo</button>' : ''}
      <label class="field" style="margin-top:14px"><span>${hasPos ? '¿Tu efectivo en pesos es distinto? Escríbelo para conciliar' : '¿El saldo real es distinto? Escríbelo para conciliar'}</span><input id="arec" inputmode="decimal" placeholder="${a.type === 'credito' ? 'Lo que debes hoy' : 'Saldo que ves en tu banco'}"></label>
      ${a.type !== 'credito' ? `<div class="row2"><label class="field"><span>La diferencia fue</span><select id="arm"><option value="ajuste">No sé / ajuste</option><option value="rendimiento">Rendimientos</option><option value="aportacion">Aportación</option><option value="retiro">Retiro</option></select></label>
        <label class="field" id="arow" hidden><span>Desde / hacia</span><select id="aro">${S.accounts.filter(x => x.id !== a.id && !x.archived && x.type !== 'credito').map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label></div>
        ${a.capUnknown ? `<label class="field"><span>¿Ya sabes cuánto capital aportaste al empezar? Escríbelo y lo demás contará como rendimiento previo</span><input id="acapk" inputmode="decimal"></label>` : ''}` : ''}`}
    ${isNew ? '' : `<label class="toggle"><span>Ocultar en listas</span><input type="checkbox" class="sw" id="ah" ${a.hidden ? 'checked' : ''}></label><label class="toggle"><span>Archivar</span><input type="checkbox" class="sw" id="aa" ${a.archived ? 'checked' : ''}></label>`}
    <p class="err" id="ae"></p>
    <div class="btns"><button class="btn" id="as">Guardar</button>${isNew ? '' : '<button class="btn sec2" id="ahist">Ver movimientos</button>'}</div>`, sh => {
    const msiB = $('#msiAdd', sh); if (msiB) msiB.onclick = () => msiPrevSheet(a.id);
    const spB = $('#asplit', sh); if (spB) spB.onclick = () => splitSheet(a.id);
    const arm = $('#arm', sh); if (arm) arm.onchange = () => { $('#arow', sh).hidden = !['aportacion', 'retiro'].includes(arm.value); };
    const upd = () => { const t = $('#at', sh).value; $('#acred', sh).hidden = t !== 'credito'; $('#apagw', sh).hidden = t !== 'credito' || $('#ab', sh).value !== 'negocio'; const sw = $('#astmtw', sh); if (sw) sw.hidden = t !== 'credito'; $('#arate', sh).hidden = t !== 'ahorro'; const cw = $('#acapw', sh); if (cw) cw.hidden = !(t === 'ahorro' || t === 'inversion'); const l = $('#ablbl', sh); if (l) l.textContent = t === 'credito' ? 'Saldo por pagar hoy' : t === 'negocio' ? 'Capital aportado hasta hoy' : 'Saldo actual'; };
    const cic = () => { const w = $('#aciclo', sh); if (w) w.hidden = $('#at', sh).value !== 'credito' || ((num($('#acut', sh).value) || null) === a.cutDay && (num($('#apay', sh).value) || null) === a.payDay); }; for (const k of ['#acut', '#apay']) if ($(k, sh)) $(k, sh).addEventListener('input', cic);
    $('#at', sh).onchange = () => { upd(); cic(); }; $('#ab', sh).onchange = upd; upd();
    $('#as', sh).onclick = () => {
      const x = { name: $('#an', sh).value.trim(), inst: $('#ai', sh).value.trim(), type: $('#at', sh).value, block: $('#ab', sh).value };
      if (!x.name) return $('#ae', sh).textContent = 'Escribe un nombre.';
      if (x.type === 'credito' && x.block === 'negocio' && $('#apaga', sh).value === 'negocio') x.paga = 'negocio'; else if (a.paga) x.paga = null;
      if (x.type === 'credito') { x.cutDay = num($('#acut', sh).value) || null; x.payDay = num($('#apay', sh).value) || null; const sv = num($('#astmt', sh)?.value); if (sv > 0 && x.cutDay) x.stmt = { amt: sv }; else if ($('#astmt', sh)?.value === '') delete x.stmt; }
      if (x.type === 'ahorro') {
        const r = num($('#ar', sh).value), rd = $('#ard', sh).value;
        const tmp = { rate: a.rate, rateDate: a.rateDate, rateHist: a.rateHist ? a.rateHist.map(h => ({ ...h })) : undefined };
        if (r !== (a.rate ?? null) || (rd && rd !== a.rateDate)) C.setRate(tmp, r, rd || todayStr());
        Object.assign(x, { rate: tmp.rate ?? null, rateDate: tmp.rateDate || null, rateHist: tmp.rateHist || [], calc: $('#acalc', sh).value || null, rateOver: num($('#aover', sh).value), liq: $('#aliq', sh).value, maturity: $('#amat', sh).value || null, limit: num($('#alim', sh).value) || null, promo: $('#apromo', sh).value.trim() || null, req: $('#areq', sh).value.trim() || null });
      }
      if (isNew) {
        if (x.stmt) x.stmt.cut = C.lastCut(x, todayStr()); const n = { ...x, id: uid() }; S.accounts.push(n);
        let o = num($('#aopen', sh).value);
        if (o) {
          if (x.type === 'credito') o = -Math.abs(o);
          const cap = num($('#acap', sh)?.value);
          if (cap != null && cap >= 0 && cap < o && x.type !== 'credito') {
            // El saldo trae rendimientos: solo el capital cuenta como aportación; nada es ingreso del mes
            n.capKnown = true;
            if (cap) C.addTx(S, { kind: 'ajuste', sub: 'inicial', acc: n.id, amt: cap, date: todayStr(), desc: 'Saldo inicial (capital)' });
            C.addTx(S, { kind: 'ajuste', sub: 'inicial_rend', acc: n.id, amt: r2(o - cap), date: todayStr(), desc: 'Rendimientos acumulados antes de usar la app' });
          } else {
            C.addTx(S, { kind: 'ajuste', sub: 'inicial', acc: n.id, amt: o, date: todayStr(), desc: 'Saldo inicial' });
            if ((x.type === 'ahorro' || x.type === 'inversion') && x.block === 'patrimonio') { if (cap != null && cap >= o) n.capKnown = true; else n.capUnknown = true; }
          }
        }
      } else {
        const t = S.accounts.find(y => y.id === a.id), pide = $('#aa', sh).checked;
        if (pide && !t.archived && t.type === 'credito' && C.balances(S)[t.id] < -.01) return $('#ae', sh).textContent = `Todavía debes ${fmt(-C.balances(S)[t.id])} en esta tarjeta. Registra el pago antes de archivarla.`;
        const cw = $('#aciclo', sh), motivo = cw && !cw.hidden ? $('#acic', sh).value : 'corrige'; if (!motivo) return $('#ae', sh).textContent = 'Indica por qué cambian las fechas.';
        if (t.type === 'credito' && x.type === 'credito') C.cambiaFechas(S, t.id, x.cutDay, x.payDay, todayStr(), motivo === 'corrige'); if (x.stmt) x.stmt.cut = C.lastCut(t, todayStr());
        Object.assign(t, x, { hidden: $('#ah', sh).checked, archived: $('#aa', sh).checked });
        const rv = $('#arec', sh).value.trim();
        if (rv !== '' && !t.needsBal && num(rv) != null && r2((t.type === 'credito' ? -Math.abs(num(rv)) : num(rv)) - C.balances(S)[t.id]) === 0) C.confirmBalance(S, t.id, t.type === 'credito' ? -Math.abs(num(rv)) : num(rv));
        else if (rv !== '') {
          let v = num(rv);
          if (v == null) return $('#ae', sh).textContent = 'Saldo no válido.';
          if (t.type === 'credito') v = -Math.abs(v);
          if (t.needsBal) { C.addTx(S, { kind: 'ajuste', sub: 'inicial', acc: t.id, amt: v - C.balances(S)[t.id], date: S.created, desc: 'Saldo inicial' }); delete t.needsBal; if (t.block === 'patrimonio' && ['ahorro', 'inversion'].includes(t.type)) t.capUnknown = true; }
          else {
            const mode = $('#arm', sh)?.value || 'ajuste', other = $('#aro', sh)?.value || null;
            const diff = r2(v - C.balances(S)[t.id]);
            if ((mode === 'rendimiento' || mode === 'aportacion') && diff < 0) return $('#ae', sh).textContent = 'El saldo real es menor: no puede ser rendimiento ni aportación. Elige retiro o ajuste.';
            if (mode === 'retiro' && diff > 0) return $('#ae', sh).textContent = 'El saldo real es mayor: no puede ser un retiro.';
            const sub = mode === 'aportacion' ? suggestSub(other, t.id) : mode === 'retiro' ? suggestSub(t.id, other) : null;
            const r = C.reconcile(S, t.id, v, todayStr(), mode, other, sub);
            C.confirmBalance(S, t.id, v);
            if (r) toast(`${r.kind === 'rendimiento' ? 'Rendimiento' : r.kind === 'transfer' ? (mode === 'retiro' ? 'Retiro' : 'Aportación') : 'Ajuste'} de ${fmt(r.amt)} registrado`);
          }
        }
        const ck = num($('#acapk', sh)?.value);
        if (ck != null && ck >= 0 && t.capUnknown) {
          // Capital conocido después: el saldo inicial se divide en capital + rendimientos previos
          const ini = C.liveTx(S).find(x => x.acc === t.id && x.kind === 'ajuste' && x.sub === 'inicial');
          if (ini && ck <= ini.amt) {
            const rest = r2(ini.amt - ck);
            C.updateTx(S, ini.id, { amt: ck, desc: 'Saldo inicial (capital)' });
            if (rest) C.addTx(S, { kind: 'ajuste', sub: 'inicial_rend', acc: t.id, amt: rest, date: ini.date, desc: 'Rendimientos acumulados antes de usar la app' });
            delete t.capUnknown; t.capKnown = true; toast('Capital registrado');
          } else if (ini) return $('#ae', sh).textContent = 'El capital no puede ser mayor al saldo inicial.';
        }
      }
      closeSheet(); rerender();
    };
    const h = $('#ahist', sh); if (h) h.onclick = () => { closeSheet(); ui.filter = { acc: a.id }; ui.movSub = 'lista'; render(); };
  });
}

// ================= Formulario de movimiento =================
function txSheet(t, preText = '', preset = null, opts = {}) {
  if (t?.kind === 'posicion' || preset?.kind === 'posicion') return posInitSheet(t);
  if ((t && C.isUsdOp(t)) || preset?.cur === 'USD') return usdSheet(t, preset);
  const isNew = !t, abierto = t ? JSON.parse(JSON.stringify(t)) : null;
  let f = t ? { ...t } : { kind: 'gasto', amt: null, acc: S.settings.defaultAcc || S.accounts.find(a => a.type === 'debito')?.id, cat: 'Comida', date: todayStr(), desc: '', ...(preset || {}) };
  let usedText = false, dupOk = false;
  openSheet(isNew ? 'Registrar' : KIND_LABEL[f.kind], `
    ${isNew ? `<label class="field"><input id="nl" placeholder="Ej. gasté 350 en comida con débito" autocomplete="off" enterkeyhint="done" value="${esc(preText || '')}" aria-label="Describe el movimiento"></label><p class="small" id="nlh" style="margin:-6px 0 12px">Escribe como hablas y reviso los campos por ti.</p>` : ''}
    <div id="tf"></div><div id="dt"></div>
    <p class="err" id="te"></p>
    <div class="btns"><button class="btn" id="ts">${isNew ? 'Guardar' : 'Guardar cambios'}</button>${isNew ? '' : '<button class="btn danger" id="td">Eliminar movimiento</button>'}</div>
    ${!isNew && t.hist?.length ? `<details class="more"><summary>Historial (${t.hist.length} cambio${t.hist.length > 1 ? 's' : ''})</summary>${t.hist.map(h => `<p class="small">${esc(new Date(h.at).toLocaleString('es-MX'))}: antes ${esc(fmt(h.before.amt))}, ${esc(h.before.cat || KIND_LABEL[h.before.kind])}, ${esc(h.before.date)}</p>`).join('')}</details>` : ''}`, sh => {
    const tf = $('#tf', sh), DT = REG.detalles($('#dt', sh), { f: () => f, lee: () => read(), dibuja: () => draw(), id: isNew ? null : t.id }); if (opts.detalles) DT.abre();
    const kinds = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['transfer', 'Transferencia']];
    const more = ['rendimiento', 'reembolso', 'compra', 'venta', 'dividendo', 'ajuste'];
    // Sin marca, la app lo deduce por la categoría y tu historial; solo se guarda si tú lo cambias
    const isOnce = () => f.once ?? (isNew || f.cat !== t.cat ? !f.recur && !C.STEADY_CATS.includes(f.cat) : C.extraIncome(S).has(t.id));
    const porDev = () => { const l = C.porDevolver(S, f.acc, f.date || todayStr(), isNew ? null : t.id), i = l.findIndex(x => x.t.id === f.de); const q = f.de && i < 0 && S.tx.find(x => x.id === f.de && !x.del && x.acc === f.acc); return [...(i >= 20 ? [l[i]] : q ? [{ t: q, queda: 0 }] : []), ...l.slice(0, 20)]; };
    const draw = () => {
      const k = f.kind, inv = k === 'compra' || k === 'venta' || k === 'dividendo';
      const cats = k === 'ingreso' ? INCOME_CATS : expCats();
      if ((k === 'gasto' || k === 'reembolso') && !expCats().includes(f.cat)) f.cat = 'Otros gastos';
      if (k === 'ingreso' && !INCOME_CATS.includes(f.cat)) f.cat = 'Otros ingresos';
      const autoSub = suggestSub(f.acc, f.to);
      tf.innerHTML = `
      <div class="seg">${kinds.map(([v, l]) => `<button data-kind="${v}" aria-pressed="${k === v}">${l}</button>`).join('')}
        <select id="kmore" style="flex:1 0 auto;width:auto;min-height:34px;padding:4px 30px 4px 10px;background-color:${more.includes(k) ? '#fff' : 'transparent'};font-size:14px" aria-label="Otro tipo"><option value="">Otro</option>${more.map(v => `<option value="${v}" ${k === v ? 'selected' : ''}>${KIND_LABEL[v]}</option>`).join('')}</select></div>
      ${inv ? `<div class="row2"><label class="field"><span>Ticker</span><input id="ftk" value="${esc(f.ticker || '')}" placeholder="Ticker" autocapitalize="characters"></label>${k !== 'dividendo' ? `<label class="field"><span>Títulos</span><input id="fq" inputmode="decimal" value="${f.qty ?? ''}"></label>` : ''}</div>` : ''}
      <label class="field"><span>${k === 'ajuste' ? 'Monto (negativo si baja el saldo)' : k === 'compra' ? 'Total pagado en pesos' : k === 'venta' ? 'Total recibido en pesos' : 'Monto'}</span><input id="fa" class="amount-in" inputmode="decimal" value="${f.amt ?? ''}" placeholder="$0"></label>
      ${k === 'compra' || k === 'venta' ? `<label class="field"><span>Comisión</span><input id="ffee" inputmode="decimal" value="${f.fee ?? ''}" placeholder="0"></label><p class="small" id="fpx" style="margin:-6px 0 12px"></p>` : ''}
      ${k === 'transfer' ? `<div class="row2"><label class="field"><span>Desde</span><select id="facc">${accOptions(f.acc)}</select></label><label class="field"><span>Hacia</span><select id="fto"><option value="">Elige</option>${accOptions(f.to)}</select></label></div>
        <label class="field"><span>Tipo de transferencia</span><select id="fsub">${Object.entries(TRANSFER_SUBS).map(([v, l]) => `<option value="${v}" ${(f.sub || autoSub) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><p class="small" id="fsubh" style="margin:-6px 0 12px"></p>`
      : `<label class="field"><span>${k === 'ingreso' || k === 'rendimiento' || k === 'reembolso' || k === 'dividendo' || k === 'venta' ? 'Cuenta donde entró' : 'Cuenta'}</span><select id="facc">${accOptions(f.acc, a => !inv || a.type === 'inversion')}</select></label>`}
      ${k === 'gasto' && acc(f.acc)?.type === 'credito' ? `<label class="field"><span>Meses sin intereses</span><select id="fmsi"><option value="">No, de contado</option>${[3, 6, 9, 12, 18, 24].map(n => `<option value="${n}" ${f.msi === n ? 'selected' : ''}>${n} meses</option>`).join('')}</select></label>` : ''}
      ${k === 'reembolso' && acc(f.acc)?.type === 'credito' ? (l => `<label class="field"><span>¿De qué compra?</span><select id="fde"><option value="">No sé o no está</option>${l.map(({ t: q, queda }) => `<option value="${esc(q.id)}" ${f.de === q.id ? 'selected' : ''}>${esc(q.desc || q.cat)} · ${fmt(queda)} · ${esc(dShort(q.date))}${q.msi > 1 ? ` · ${q.msi} meses` : ''}</option>`).join('')}</select></label><p class="small" style="margin:-6px 0 12px">Si fue a meses, elegirla cancela las mensualidades que faltan.</p>`)(porDev()) : ''}
      ${C.delNegocio(acc(f.acc)) && ['gasto', 'ingreso', 'reembolso'].includes(k) ? `<p class="small" style="margin:-6px 0 12px">Es de tu negocio: no cuenta como ${k === 'ingreso' ? 'ingreso tuyo. Lo que te pagas, regístralo en tu cuenta personal' : 'gasto tuyo'}.</p>` : ''}
      ${k === 'gasto' || k === 'ingreso' || k === 'reembolso' ? `<label class="field"><span>Categoría</span><select id="fcat">${catOps(cats, f.cat)}</select></label>` : ''}
      ${k === 'ingreso' ? `<label class="field"><span>¿Es un ingreso que se repite?</span><select id="fonce"><option value="no">Sí, como un sueldo</option><option value="si" ${isOnce() ? 'selected' : ''}>No: bono, regalo, venta…</option></select></label>` : ''}
      <div class="row2"><label class="field"><span>Fecha</span><input id="fd" type="date" value="${esc(f.date)}" max="${C.addDays(todayStr(), 366)}"></label><label class="field"><span>Nota</span><input id="fds" value="${esc(f.desc || '')}" placeholder="Opcional"></label></div>`;
      $$('[data-kind]', tf).forEach(b => b.onclick = () => { read(); DT.toma(); f.kind = b.dataset.kind; draw(); });
      $('#kmore', tf).onchange = e => { if (e.target.value) { read(); f.kind = e.target.value; draw(); } };
      const px = () => { const el = $('#fpx', tf); if (!el) return; const q = num($('#fq', tf)?.value), a = num($('#fa', tf).value); el.textContent = q > 0 && a > 0 ? `Precio por título: ${fmt(a / q)}` : ''; };
      ['#fq', '#fa'].forEach(s => { const el = $(s, tf); if (el) el.addEventListener('input', px); }); px();
      const sh2 = () => { const el = $('#fsubh', tf); if (!el) return; const s = $('#fsub', tf).value; const w = s === 'retiro_rend' ? W3.distributable() : null; el.innerHTML = w ? (w.available == null ? esc(w.missing[0]) : `Puedes retirar hasta ${M(r2(w.available + w.reserved.left - w.reserveShort))} sin tocar el dinero que proteges.`) : s === 'pago_tarjeta' ? 'No es un gasto nuevo: tus compras ya se registraron.' : ''; };
      const fde = $('#fde', tf); if (fde) fde.onchange = () => { read(); const x = porDev().find(x => x.t.id === f.de); if (x) { f.cat = x.t.cat; if (!(f.amt > 0)) f.amt = x.queda; } draw(); };
      const fa = $('#facc', tf); if (fa && ['gasto', 'ingreso', 'reembolso'].includes(f.kind)) fa.addEventListener('change', () => { read(); draw(); });
      ['#facc', '#fto'].forEach(s => { const el = $(s, tf); if (el && f.kind === 'transfer') el.addEventListener('change', () => { const sub = suggestSub($('#facc', tf).value, $('#fto', tf).value); $('#fsub', tf).value = sub; sh2(); }); });
      const fo = $('#fonce', tf); if (fo) { fo.onchange = () => { f.once = fo.value === 'si'; }; $('#fcat', tf).addEventListener('change', () => { if (f.once == null) { read(); fo.value = isOnce() ? 'si' : 'no'; } }); }
      const fs = $('#fsub', tf); if (fs) { fs.onchange = sh2; sh2(); }
      DT.pinta();
    };
    const read = () => {
      const v = id => $(id, tf)?.value;
      f.amt = num(v('#fa')); f.acc = v('#facc') || f.acc; f.date = v('#fd') || f.date; f.desc = (v('#fds') ?? f.desc ?? '').trim();
      if ($('#fcat', tf)) f.cat = v('#fcat');
      if ($('#fmsi', tf)) { const m = +v('#fmsi'); if (m > 1) f.msi = m; else delete f.msi; } else delete f.msi;
      if ($('#fde', tf)) { if (v('#fde')) f.de = v('#fde'); else delete f.de; } else if (f.de && (isNew || t.kind === 'reembolso' || f.kind === 'reembolso') && !(f.kind === 'reembolso' && acc(f.acc)?.type === 'credito')) delete f.de;
      if (f.kind === 'transfer') { f.to = v('#fto'); f.sub = v('#fsub'); } else { delete f.to; delete f.sub; }
      if ($('#ftk', tf)) f.ticker = (v('#ftk') || '').trim().toUpperCase();
      if ($('#fq', tf)) f.qty = num(v('#fq'));
      if ($('#ffee', tf)) f.fee = num(v('#ffee')) || 0;
    };
    draw();
    const nl = $('#nl', sh);
    if (nl) {
      const apply = () => { const txt = nl.value.trim(); if (!txt) return; const p = parse(S, txt, opts.base); usedText = true; const keepDesc = f.desc; f = { ...f, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) }; if (!p.desc) f.desc = keepDesc; draw(); $('#nlh', sh).textContent = p.confidence === 'baja' ? 'No estoy seguro de la categoría: revísala.' : 'Revisa y guarda.'; };
      nl.addEventListener('input', apply);
      nl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); if (f.amt > 0) $('#ts', sh).click(); else $('#fa', tf)?.focus(); } });
      if (preText) apply();
      setTimeout(() => nl.focus(), 60);
    }
    $('#ts', sh).onclick = () => {
      read(); DT.toma();
      const x = { ...f };
      if (x.kind !== 'compra' && x.kind !== 'venta') { delete x.fee; if (x.kind !== 'dividendo') { delete x.ticker; delete x.qty; } }
      if (x.kind === 'compra' || x.kind === 'venta') { if (x.qty > 0 && x.amt > 0) x.price = r2(x.amt / x.qty); }
      if (!['gasto', 'ingreso', 'reembolso'].includes(x.kind)) delete x.cat;
      if (x.kind !== 'ingreso') delete x.once;
      if (x.kind !== 'gasto') for (const k of ['tipo', 'ess', 'via']) if (k in x) x[k] = undefined;
      if (x.kind !== 'gasto' || !x.recur) delete x.due;
      if (x.kind === 'transfer' && !x.sub) x.sub = suggestSub(x.acc, x.to);
      const errs = C.validateTx(S, x);
      if (errs.length) return $('#te', sh).textContent = errs[0];
      if (isNew && !opts.guarda && !dupOk && C.isDuplicate(S, x)) { dupOk = true; $('#te', sh).textContent = 'Ya hay un movimiento igual ese día. Toca Guardar otra vez si no es duplicado.'; return; }
      if (isNew && x.kind === 'transfer' && x.sub === 'retiro_rend') {
        const c = W3.withdrawInfo(x);
        if (c.touches > 0 && !dupOk) { dupOk = true; $('#te', sh).textContent = (c.undetermined ? 'Aún no se sabe cuánto es rendimiento: podría ser capital.' : `${fmt(c.touches)} de ese monto saldrían del dinero que proteges.`) + ' Toca Guardar otra vez para confirmar.'; return; }
        if (c.over > 0 && !dupOk) { dupOk = true; $('#te', sh).textContent = `${fmt(c.over)} de ese monto ya están apartados para emergencias, compromisos u oportunidades. Toca Guardar otra vez para confirmar.`; return; }
        if (c.fromReserve > 0) x.fromReserve = c.fromReserve;
      }
      if (isNew) {
        // Un pago que deja un resto nuevo: se pregunta si ese era el total
        const rest = () => { if (!x.recur || x.kind !== 'gasto') return []; const m = C.matchRecurring(S, todayStr(), C.addDays(todayStr(), 31)); return [...m.late, ...m.pending].filter(p => p.r.id === x.recur && p.full); }, had = new Set(rest().map(p => p.date + p.amt));
        const hecho = opts.guarda?.(x); if (hecho?.errs?.length) return $('#te', sh).textContent = hecho.errs[0]; const saved = hecho ? hecho.tx : C.addTx(S, x);
        if (usedText && (x.kind === 'gasto') && x.desc) learn(S, x.desc, x.cat, x.acc);
        opts.onSaved?.(saved);
        closeSheet(); rerender();
        const p = rest().find(p => !had.has(p.date + p.amt)); if (p) restSheet(p, x.amt);
        else toast(`${KIND_LABEL[x.kind]} de ${fmt(x.amt)} guardado`, () => { opts.onUndo ? opts.onUndo() : C.deleteTx(S, saved.id); rerender(); });
      } else {
        // Lo que no tocaste no se regresa: si otro dispositivo lo cambió con esta hoja abierta, queda lo suyo
        const ya = S.tx.find(q => q.id === t.id), g = v => JSON.stringify(v === '' || v == null ? null : v); if (ya) { for (const k of new Set([...Object.keys(ya), ...Object.keys(abierto)])) if (!['id', 'hist', 'ts', 'upd', 'del', 'price'].includes(k) && g(x[k]) === g(abierto[k]) && g(ya[k]) !== g(abierto[k])) x[k] = ya[k]; if (['compra', 'venta'].includes(x.kind) && x.qty > 0 && x.amt > 0) x.price = r2(x.amt / x.qty); const e2 = C.validateTx(S, x); if (e2.length) return $('#te', sh).textContent = `Otro dispositivo cambió este movimiento. ${e2[0]}`; }
        for (const k of Object.keys(abierto)) if (!(k in x) && !['id', 'hist', 'ts', 'upd', 'del'].includes(k)) x[k] = undefined;
        const ok = C.updateTx(S, t.id, x); if (ok?.del) C.restoreTx(S, t.id); // otro dispositivo lo borró mientras lo editabas: manda tu edición
        closeSheet(); rerender(); toast(ok ? 'Cambios guardados' : 'Ese movimiento ya no existe: otro dispositivo restauró una copia. Regístralo de nuevo.');
      }
    };
    const del = $('#td', sh);
    if (del) del.onclick = () => { const no = C.alBorrar(S, t.id); if (no.length) return $('#te', sh).textContent = no[0]; C.deleteTx(S, t.id); closeSheet(); rerender(); toast('Movimiento eliminado', () => { C.restoreTx(S, t.id); rerender(); }); };
  });
}
function suggestSub(from, to) {
  const a = acc(from), b = acc(to);
  if (!a || !b) return 'general';
  if (b.type === 'credito') return 'pago_tarjeta';
  if (a.type === 'efectivo') return 'deposito_efectivo';
  if (b.type === 'negocio') return 'negocio_aport';
  if (a.type === 'negocio') return 'negocio_dev';
  if (a.block !== 'ahorro' && b.block === 'ahorro') return 'ahorro';
  if (a.block !== 'patrimonio' && b.block === 'patrimonio') return 'inversion';
  if (a.block === 'patrimonio' && b.block !== 'patrimonio') return 'retiro_capital';
  return 'general';
}

// ================= Importar / exportar =================
function csvRows(text) {
  const rows = []; let row = [], cur = '', q = false;
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function parseAnyDate(s) {
  s = s.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${C.pad(m[2])}-${C.pad(m[3])}`;
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${C.pad(m[2])}-${C.pad(m[1])}`; }
  const mm = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };
  m = s.toLowerCase().match(/^(\d{1,2})\s*[/\- ]?\s*([a-z]{3})[a-z]*\.?\s*[/\- ]?\s*(\d{2,4})/); if (m && mm[m[2]]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${C.pad(mm[m[2]])}-${C.pad(m[1])}`; }
  return null;
}
function importCSV(file) {
  const rd = new FileReader();
  rd.onload = async () => {
    // Antes de comparar, trae lo que registraste en tu otro dispositivo: así no se importa dos veces
    if (syncCfg() && navigator.onLine) { toast('Trayendo lo de tu otro dispositivo…'); if (!await Promise.race([syncNow().catch(() => false), new Promise(k => setTimeout(() => k(false), 15000))])) toast('No pude sincronizar antes. Si algo queda doble, Norte te preguntará.'); }
    const rows = csvRows(String(rd.result));
    if (rows.length < 2) return toast('El archivo está vacío.');
    const h = rows[0].map(x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim());
    const find = re => h.findIndex(x => re.test(x));
    const iD = find(/fecha|date/), iDesc = find(/desc|concepto|detalle|movimiento|referencia/), iAmt = find(/^monto|importe|amount|cantidad/), iCar = find(/cargo|retiro|debito/), iAbo = find(/abono|deposito|credito/);
    if (iD < 0 || (iAmt < 0 && iCar < 0)) return toast('No encontré columnas de fecha y monto.');
    const parsed = rows.slice(1).map(r => {
      const date = parseAnyDate(r[iD] || ''); const desc = (r[iDesc] || '').trim();
      let v = iAmt >= 0 ? num(r[iAmt]) : (num(r[iAbo]) || 0) - (num(r[iCar]) || 0);
      return date && v ? { date, desc, v } : null;
    }).filter(Boolean);
    const debits = S.accounts.filter(x => !x.archived && (x.type === 'debito' || x.type === 'efectivo'));
    openSheet('Importar movimientos', `
      <p class="lbl">${parsed.length} movimientos encontrados en el archivo.</p>
      <label class="field" style="margin-top:14px"><span>¿De qué cuenta es?</span><select id="ia">${accOptions(S.settings.defaultAcc)}</select></label>
      <label class="field" id="ipfw"><span>Los pagos a esta tarjeta los haces desde</span><select id="ipf"><option value="">Preguntarme cada uno</option>${debits.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>
      <label class="toggle"><span>Los cargos aparecen como positivos</span><input type="checkbox" class="sw" id="ipos"></label>
      <p class="small" style="margin:10px 0">Los pagos de tarjeta y traspasos no se cuentan como ingreso ni gasto. Lo que no sea claro (por ejemplo, un depósito que puede ser una transferencia tuya) queda en Inicio, por confirmar. Lo que ya registraste no se duplica.</p>
      <p class="small" id="iprev"></p><div id="imat"></div>
      <div class="btns"><button class="btn" id="ig">Importar</button></div>`, sh => {
      const other = new Set(), opts = () => ({ a: $('#ia', sh).value, inv: $('#ipos', sh).checked, payFrom: $('#ipf', sh).value || null });
      const plan = () => { const o = opts(); return Importer.planImport(S, o.a, parsed.map(p => ({ ...p, v: o.inv ? -p.v : p.v })), { payFrom: o.payFrom, other }); };
      const preview = () => {
        $('#ipfw', sh).hidden = acc($('#ia', sh).value)?.type !== 'credito';
        const p = plan(); $('#iprev', sh).textContent = `Se registrarán ${p.add.length}, quedarán ${p.review.length} por revisar y se omitirán ${p.dups} ya registrados.${p.cambios.map(x => ` ${x.desc} (${M(Math.abs(x.v))}, ${dShort(x.date)}) estaba unido a tu compra en ${x.tuyo}: se registra aparte, porque ya llegó el cargo de ${x.tuyo}.`).join('')}`;
        // Lo que se parece a algo registrado sin ser idéntico: se enseña con qué se emparejó, y puedes decir que es otro
        $('#imat', sh).innerHTML = p.matched.length || other.size ? `<details${other.size ? ' open' : ''}><summary>${p.matched.length} se parecen a algo que ya registraste. Revísalos</summary>${[...p.matched, ...[...other].map(i => ({ row: i, date: parsed[i].date, desc: parsed[i].desc, v: parsed[i].v, new: true }))].sort((a, b) => a.row - b.row).map(m => `<label class="toggle"><span>${esc(m.desc || 'Sin descripción')} · ${M(Math.abs(m.v))}<br><small class="small">${dShort(m.date)}${m.new ? ' · se registrará como otro' : ` · es ${esc(m.with.desc || 'el tuyo')} del ${dShort(m.with.date)}`}</small></span><input type="checkbox" class="sw" data-same="${m.row}" aria-label="Ya lo tenía" ${m.new ? '' : 'checked'}></label>`).join('')}</details>` : '';
        $$('[data-same]', sh).forEach(b => b.onchange = () => { b.checked ? other.delete(+b.dataset.same) : other.add(+b.dataset.same); preview(); });
      };
      ['#ia', '#ipos', '#ipf'].forEach(q => $(q, sh).onchange = () => { other.clear(); preview(); }); preview();
      $('#ig', sh).onclick = () => {
        const p = plan();
        const ids = Importer.applyImport(S, p);
        closeSheet(); rerender();
        toast(`${ids.length} importados${p.review.length ? `, ${p.review.length} por revisar` : ''}${p.dups ? `, ${p.dups} ya registrados` : ''}`, ids.length || p.review.length ? () => { Importer.undoImport(S, p, ids); rerender(); } : null);
      };
    });
  };
  rd.readAsText(file);
}
async function shareFile(name, type, content) {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
function exportCSV() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Fecha', 'Tipo', 'Subtipo', 'Monto', 'Comisión', 'Cuenta', 'Cuenta destino', 'Bloque', 'Categoría', 'Ticker', 'Títulos', 'Nota'];
  const rows = C.liveTx(S).sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, KIND_LABEL[t.kind], t.sub ? (TRANSFER_SUBS[t.sub] || t.sub) : '', t.amt, t.fee || '', accName(t.acc), t.to ? accName(t.to) : '', BLOCKS[C.blockOf(S, t.acc)] || '', t.cat || '', t.ticker || '', t.qty || '', t.desc || '']);
  shareFile(`movimientos-${todayStr()}.csv`, 'text/csv', '\ufeff' + [head, ...rows].map(r => r.map(q).join(',')).join('\n'));
}
addEventListener('claude:export', e => e.detail?.setRows?.('#view', C.liveTx(S).map(t => ({ Fecha: t.date, Tipo: KIND_LABEL[t.kind], Monto: t.amt, Cuenta: accName(t.acc), Categoría: t.cat || '', Nota: t.desc || '' }))));

// ================= INVERSIONES =================
function vInv() {
  const d = todayStr();
  const p = C.patrimony(S, d);
  const h = Object.values(C.holdings(S)).filter(x => x.qty > 0 || x.realized || x.dividends);
  const vals = C.accountValues(S, d);
  const pAcc = S.accounts.filter(a => a.block === 'patrimonio' && !a.archived);
  const ex = C.exposure(S);
  const savAcc = S.accounts.filter(a => a.type === 'ahorro' && !a.archived);
  const fuel = S.accounts.find(a => a.type === 'negocio');
  const ff = fuel ? C.liveTx(S).filter(t => t.kind === 'transfer' && (t.to === fuel.id || t.acc === fuel.id)) : [];
  const fsum = k => r2(ff.filter(t => t.sub === k).reduce((x, t) => x + t.amt, 0));
  const infl = S.settings.infl;
  const twin = x => h.some(y => y !== x && y.ticker === x.ticker); // la misma inversión en otra casa
  const totalPos = h.reduce((x, y) => x + (y.qty ? (y.value ?? y.cost) : 0), 0);
  const retPct = p.netContrib > 0 ? p.returns / p.netContrib : null;
  const bd = C.patrimonyBreakdown(S, d);
  const splitAcc = S.accounts.find(a => a.type === 'inversion' && !a.archived && (C.balances(S)[a.id] || 0) > 0 && !h.some(x => x.acc === a.id && x.qty > 0) && C.liveTx(S).some(t => t.acc === a.id && t.kind === 'ajuste' && t.sub === 'inicial'));
  return `<div class="top"><span></span>${privBtn()}</div><h1 class="title">Inversiones</h1>
  <div class="lbl">Capital patrimonial</div><div class="big">${M(p.value)}</div>
  <div data-res="Rendimientos y conclusiones ocultos.">${W3.panel()}</div>
  <div class="btns" style="margin-top:14px"><button class="btn sec2" data-dx="simular">Simular una decisión</button></div>
  ${C.huecos(S).length ? `<div class="sec" id="sinCuadrar"><h2>Operaciones que no cuadran</h2><p class="note warn">${p.sinCompra ? `Tu patrimonio incluye ${M(p.sinCompra)} de operaciones que no cuadran. No se cuentan como ganancia. ` : ''}Puede faltar una compra o un depósito, tener otra fecha, estar en otra casa de bolsa o repetirse la venta. Ábrela y corrígela: la app no cambia nada sola.</p><div class="list">${C.huecos(S).map(x => S.tx.find(t => t.id === x.id)).filter((t, i, l) => t && l.indexOf(t) === i).map(txLine).join('')}</div>${C.huecos(S).filter(x => x.tipo === 'repetida').map(x => `<button class="link" data-dos="${esc(x.id)}">Las dos ${x.kind === 'cambio' ? 'conversiones de dólares' : `ventas de ${esc(x.ticker)}`} del ${esc(dShort(x.date))} son distintas</button>`).join('')}</div>` : ''}
  ${p.histUnknown && !p.sinCompra ? `<p class="note warn" style="margin-top:10px">Rendimiento histórico desconocido: falta el capital que aportaste a ${esc(S.accounts.filter(a => a.capUnknown && a.block === 'patrimonio').map(a => a.name).join(', ') || 'alguna cuenta')}${Object.values(C.holdings(S)).some(x => x.costPending && x.qty) ? ' o el costo de alguna posición' : ''}. Lo puedes agregar después en la cuenta o la posición.</p>` : ''}
  <details class="more"><summary>Cómo se compone</summary>
    <div class="kv"><span>Saldo al empezar a usar la app</span>${M(bd.start)}</div>
    <div class="kv"><span>· Capital aportado conocido</span>${M(bd.capKnown)}</div>
    <div class="kv"><span>· Rendimientos anteriores conocidos</span>${SM(bd.histKnown)}</div>
    ${bd.capUnknown.length ? `<div class="kv"><span>· Capital y rendimientos anteriores desconocidos</span><span class="mut">${esc(bd.capUnknown.join(', '))}</span></div>` : ''}
    <div class="kv"><span>Aportaciones nuevas (neto de retiros de capital)</span>${M(bd.newContrib)}</div>
    <div class="kv total"><span>Generado desde que usas la app</span>${SM(bd.generated)}</div>
    ${p.histUnknown ? '' : `<div class="kv"><span>Rendimiento total sobre lo aportado</span><span>${SM(p.returns)} ${pctS(retPct)}</span></div>`}
    <div class="kv"><span>· Intereses</span>${SM(bd.interest)}</div>
    <div class="kv"><span>· Dividendos</span>${SM(bd.dividends)}</div>
    <div class="kv"><span>· Cambio de precio de tus inversiones</span>${SM(bd.assetEffect)}</div>
    <div class="kv"><span>· Efecto del tipo de cambio</span>${SM(bd.fxEffect)}</div>
    <div class="kv"><span>Ganancias ya cobradas en ventas (costo promedio)</span>${SM(p.realized)}</div>
    <div class="kv"><span>Rendimientos retirados o gastados</span>${M(-bd.retired)}</div>
    <div class="kv"><span>Rendimientos reinvertidos</span>${SM(bd.reinvested)}</div>
    <p class="edu">Cuánto de esto puedes usar sin tocar tu capital está en "Disponible para disfrutar".</p>
  </details>

  <div class="btns" style="margin-top:12px">${splitAcc ? `<button class="btn" id="split" data-a="${esc(splitAcc.id)}">Desglosar saldo de ${esc(splitAcc.name)}</button>` : ''}<button class="btn sec2" id="recon">Conciliar cuentas</button></div>
  <div class="sec"><h2>Dónde está</h2><div class="bars">${pAcc.map(a => { const v = vals[a.id].value; return `<div class="bar"><div class="t"><span>${esc(a.name)} <span class="small">· ${esc(liq(a))}</span></span><span>${M(v)} · ${p.value ? Math.round(v / p.value * 100) : 0}%</span></div><div class="tr"><div class="f" style="width:${p.value ? Math.max(0, v / p.value * 100).toFixed(1) : 0}%"></div></div></div>`; }).join('')}</div></div>

  ${savAcc.length ? `<div class="sec"><h2>Ahorro con rendimiento</h2>${savAcc.map(a => { const b = C.balances(S)[a.id]; const y = C.savingsYield(b, a.rate, a.limit, a.rateOver); const real = y && infl ? ((1 + y.yearly / b) / (1 + infl.pct / 100) - 1) * 100 : null; return `<button class="item wrap" data-caj="${esc(a.id)}" style="align-items:flex-start"><span class="tx"><b>${esc(a.name)} <span class="small">${esc(BLOCKS[a.block])}</span></b><span>${a.rate ? `Tasa ${a.rate}% anual · vigente desde ${esc(dShort(a.rateDate || todayStr()))}` : 'Sin tasa registrada · toca para agregarla'}</span><span>${esc([a.liq === 'congelada' ? `Congelada${a.maturity ? ' hasta ' + dShort(a.maturity) : ''}` : 'Disponible al momento', a.limit ? `límite ${fmt(a.limit)}` : '', a.promo || '', a.req ? 'Requisito: ' + a.req : ''].filter(Boolean).join(' · '))}</span>${y ? `<span>Te genera ~${esc(fmt(y.daily))} al día · ~${esc(fmt(y.monthly))} al mes${real != null ? ` · rendimiento real ${real.toFixed(1)}%` : ''}</span>` : ''}${(() => { const e = C.savingsEstimate(S, a.id); if (!e) return ''; return `<span>Confirmado ${esc(fmt(e.confirmed.amt))} el ${esc(dShort(e.confirmed.date))}${e.confirmed.auto ? ' (saldo inicial)' : ''}</span>${e.method ? `<span>Estimado pendiente de confirmar: +${esc(fmt(e.pending))}${e.partial ? ' (parcial)' : ''} · proyectado ${esc(fmt(e.projected))}</span>` : '<span>Sin estimación: indica cómo calcula tu banco los rendimientos</span>'}<span>Rendimientos registrados: ${esc(fmt(e.realTotal))}${e.method ? ` · acumulados con estimado: ${esc(fmt(e.accumulated))}` : ''}</span>`; })()}</span><span class="amt">${M(b)}</span></button>`; }).join('')}
    <p class="small" style="margin-top:10px">Estimaciones antes de impuestos con la tasa que registraste. Verifica la tasa, los límites y la protección de tus depósitos en la app de tu banco: pueden cambiar.</p>
    <button class="btn sec2" id="cajc" style="margin-top:10px">Comparar instrumentos</button>
    <button class="link" id="infl">${infl ? `Inflación anual usada: ${infl.pct}% (${esc(dShort(infl.date))}) · cambiar` : 'Agregar inflación anual para ver tu rendimiento real'}</button></div>` : ''}

  <div class="sec"><h2>Portafolio <button id="prices">Actualizar precios</button></h2>
    ${h.length ? `<div class="list">${h.map(x => `<button class="item" data-pos="${esc(x.key)}"><span class="ic">${esc(x.ticker.slice(0, 4))}</span><span class="tx"><b>${esc(S.assets[x.ticker]?.name || x.ticker)}</b><span>${twin(x) ? esc(accName(x.acc)) + ' · ' : ''}${x.qty ? `${(x.ticker === 'USD' || S.assets[x.ticker]?.cls === 'efectivo') ? 'Efectivo · ' + U(x.qty) : `${+x.qty.toFixed(8)} títulos`} · ${totalPos ? Math.round((x.value ?? x.cost) / totalPos * 100) : 0}% del portafolio` : 'Posición cerrada'}</span>${x.usd.value != null && !(x.ticker === 'USD' || S.assets[x.ticker]?.cls === 'efectivo') ? `<span>${U(x.usd.value)}${x.usd.pnl != null ? ` · ${SU(x.usd.pnl)} ${pctS(x.usd.pnlPct)} en dólares` : ' · costo en USD pendiente'}</span>` : ''}</span><span class="amt">${x.qty ? (x.value != null ? M(x.value) : M(x.cost) + '<small>sin precio</small>') : SM(x.realized)}${x.qty && x.unrealized != null ? `<small class="${x.unrealized >= 0 ? 'pos' : 'neg'}"><span class="m">${esc(fmt(x.unrealized))}</span> · ${pctS(x.pct)}</small>` : ''}</span></button>`).join('')}</div>
    <p class="small" style="margin-top:8px">${h.some(x => x.qty && x.priceDate) ? `Precios manuales. Último: ${esc(dShort(h.filter(x => x.priceDate).map(x => x.priceDate).sort().at(-1)))}.` : 'Agrega precios para ver ganancias y pérdidas.'} Aún no hay precios automáticos.</p>`
      : `<div class="empty"><b>Sin posiciones</b>Agrega las inversiones que ya tienes. Para compras nuevas usa "Registrar compra o venta".</div>`}
    <div class="btns"><button class="btn sec2" id="posIni">Agregar posición que ya tengo</button><button class="btn sec2" id="buy">Registrar compra o venta</button><button class="btn sec2" id="usdop">Operación en dólares</button></div>
  </div>

  ${Object.keys(ex.direct).length ? `<div class="sec"><h2>Exposición real <button id="etfw">Configurar ETFs</button></h2>
    <div class="bars">${Object.entries(ex.real).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([tk, v]) => `<div class="bar"><div class="t"><span>${esc(tk)}${ex.direct[tk] && ex.real[tk] !== ex.direct[tk] ? ' <span class="small">directo + vía ETF</span>' : ''}</span><span>${Math.round(v / ex.total * 100)}%</span></div><div class="tr"><div class="f" style="width:${(v / ex.total * 100).toFixed(1)}%"></div></div></div>`).join('')}</div>
    <p class="edu">${Object.keys(S.etfWeights).length ? 'Incluye lo que tienes de cada empresa a través de tus ETFs, con los pesos que registraste.' : 'Si registras qué porcentaje de tu ETF es, por ejemplo, NVIDIA, verás tu exposición total a esa empresa. El dato lo publica el emisor del ETF.'}</p></div>` : ''}

  ${fuel ? `<div class="sec"><h2>${esc(bizName())}</h2>
    <div class="kv"><span>Aportaciones de capital</span>${M(fsum('negocio_aport'))}</div>
    <div class="kv"><span>Préstamos</span>${M(fsum('negocio_prest'))}</div>
    <div class="kv"><span>Devoluciones recibidas</span>${M(fsum('negocio_dev'))}</div>
    <div class="kv total"><span>Tu capital en el negocio (a costo)</span>${M(C.balances(S)[fuel.id])}</div>
    <p class="small">Solo lo que se mueve entre tú y el negocio. Sueldos y utilidades del negocio cuentan como ingresos personales.</p></div>` : ''}`;
}
const liq = a => a.type === 'ahorro' ? 'disponible al momento' : a.type === 'inversion' ? 'venta en 1 a 3 días' : a.type === 'negocio' ? 'poco líquido' : 'líquido';
function bInv(v) {
  W3.bind(v); DX.bind(v);
  $$('[data-caj]', v).forEach(b => b.onclick = () => rateSheet(acc(b.dataset.caj)));
  const pr = $('#prices', v); if (pr) pr.onclick = priceSheet;
  $('#usdop', v).onclick = () => usdSheet(null);
  $('#buy', v).onclick = () => txSheet(null, null, { kind: 'compra', acc: S.accounts.find(a => a.type === 'inversion')?.id });
  $('#posIni', v).onclick = () => posInitSheet(null);
  $$('[data-pos]', v).forEach(b => b.onclick = () => posSheet(b.dataset.pos));
  const ew = $('#etfw', v); if (ew) ew.onclick = etfSheet;
  const sp = $('#split', v); if (sp) sp.onclick = () => splitSheet(sp.dataset.a);
  $$('[data-dos]', v).forEach(b => b.onclick = () => { const id = b.dataset.dos; C.updateTx(S, id, { otra: true }); rerender(); toast('Quedan como dos operaciones', () => { C.updateTx(S, id, { otra: null }); rerender(); }); });
  $('#recon', v).onclick = reconSheet;
  const cc = $('#cajc', v); if (cc) cc.onclick = () => W3.compareSheet();
  const inf = $('#infl', v); if (inf) inf.onclick = () => openSheet('Inflación anual', `<label class="field"><span>Inflación anual en México (%)</span><input id="ip" inputmode="decimal" value="${S.settings.infl?.pct ?? ''}"></label><p class="small">Usa la cifra más reciente que publica el INEGI (INPC anual). La app no la descarga sola todavía. Una cifra nueva cuenta desde hoy; lo que ya creció con la anterior se conserva.</p><p class="err" id="ie"></p><div class="btns"><button class="btn" id="is">Guardar</button></div>`, sh => { $('#is', sh).onclick = () => { const n = num($('#ip', sh).value); const e = R.setInflation(S, n); if (e) return $('#ie', sh).textContent = e; closeSheet(); rerender(); }; });
}
function rateSheet(a) {
  const hist = C.rateHistory(a);
  openSheet(a.name, `<div class="row2"><label class="field"><span>Tasa anual (%)</span><input id="rr" inputmode="decimal" value="${a.rate ?? ''}"></label><label class="field"><span>Vigente desde</span><input id="rrd" type="date" value="${todayStr()}"></label></div>
  <p class="small">La encuentras en la app de tu banco. Si cambia la tasa, escribe la nueva y la fecha en que entró en vigor: la estimación usa cada tasa en sus días.</p>
  ${hist.length > 1 ? `<p class="small">Historial: ${hist.map(h => `${h.rate}% desde ${esc(dShort(h.from))}`).join(' · ')}</p>` : ''}
  <div class="btns"><button class="btn" id="rs">Guardar</button><button class="btn sec2" id="rint">Registrar intereses recibidos</button><button class="btn sec2" id="rcfg">Más ajustes de la cuenta</button></div>`, sh => {
    $('#rs', sh).onclick = () => { const t = S.accounts.find(x => x.id === a.id), r = num($('#rr', sh).value), d = $('#rrd', sh).value || todayStr(); if (r !== (t.rate ?? null) || d !== todayStr()) C.setRate(t, r, d); closeSheet(); rerender(); };
    $('#rcfg', sh).onclick = () => { closeSheet(); accSheet(acc(a.id)); };
    $('#rint', sh).onclick = () => { closeSheet(); txSheet(null, null, { kind: 'rendimiento', acc: a.id, desc: 'Intereses' }); };
  });
}
const once = l => [...new Map(l.map(x => [x.ticker, x])).values()]; // un renglón por inversión
function priceSheet() {
  const h = once(Object.values(C.holdings(S)).filter(x => x.qty > 0)).filter(x => x.ticker !== 'USD' && S.assets[x.ticker]?.cls !== 'efectivo');
  const needFx = h.some(x => (S.prices[x.ticker]?.cur || S.assets[x.ticker]?.cur || 'MXN') === 'USD');
  openSheet('Actualizar precios', `
    <p class="small" style="margin-bottom:14px">Copia el precio por título que ves en tu casa de bolsa. En el SIC los precios suelen aparecer en pesos.</p>
    ${h.map(x => `<div class="row2"><label class="field"><span>${esc(x.ticker)}</span><input data-p="${esc(x.ticker)}" inputmode="decimal" value="${S.prices[x.ticker]?.price ?? ''}" placeholder="Precio por título"></label><label class="field"><span>Moneda</span><select data-c="${esc(x.ticker)}"><option ${(S.prices[x.ticker]?.cur || S.assets[x.ticker]?.cur || 'MXN') === 'MXN' ? 'selected' : ''}>MXN</option><option ${(S.prices[x.ticker]?.cur || S.assets[x.ticker]?.cur) === 'USD' ? 'selected' : ''}>USD</option></select></label></div>`).join('')}
    <label class="field" ${needFx ? '' : 'hidden'} id="fxw"><span>Tipo de cambio USD/MXN</span><input id="fx" inputmode="decimal" value="${S.fx.USD?.rate ?? ''}"></label>
    <div class="btns"><button class="btn" id="ps">Guardar precios de hoy</button></div>`, sh => {
    $$('[data-c]', sh).forEach(s => s.onchange = () => $('#fxw', sh).hidden = !$$('[data-c]', sh).some(x => x.value === 'USD'));
    $('#ps', sh).onclick = () => {
      $$('[data-p]', sh).forEach(i => { const n = num(i.value), tk = i.dataset.p, cur = $(`[data-c="${tk}"]`, sh).value; if (n > 0) S.prices[tk] = { price: n, cur, date: todayStr() }; (S.assets[tk] ||= {}).cur = cur; });
      const fx = num($('#fx', sh).value); if (fx > 0) S.fx.USD = { rate: fx, date: todayStr() };
      closeSheet(); rerender(); toast('Precios actualizados');
    };
  });
}
// Inversión que ya tenías antes de usar la app: no descuenta efectivo de ninguna cuenta
// Hojas que arman el movimiento completo: antes es lo que armaban al abrirse. Lo que no tocaste queda como esté ahora; lo que quitaste se borra
function respeta(id, x, antes) {
  const ya = S.tx.find(q => q.id === id), g = v => JSON.stringify(v === '' || v == null ? null : v); if (!ya) return x;
  if (x.kind === antes.kind && ya.kind === antes.kind) for (const k of new Set([...Object.keys(x), ...Object.keys(antes)])) if (k !== 'id' && g(x[k]) === g(antes[k]) && k in ya) x[k] = ya[k];
  for (const k of Object.keys(antes)) if (!(k in x)) x[k] = undefined; return x;
}
function posInitSheet(t) {
  const isNew = !t;
  const invs = S.accounts.filter(a => a.type === 'inversion' && !a.archived);
  if (!invs.length) return toast('Primero agrega tu cuenta de casa de bolsa (Movimientos → Cuentas).');
  const tk0 = t?.ticker || '', info = S.assets[tk0] || {}, pr = S.prices[tk0] || {};
  const qty = t?.qty ?? '', avg = t?.cur === 'USD' ? (t.costUSD > 0 && t.qty ? +(t.costUSD / t.qty).toFixed(4) : '') : t?.cost > 0 && t.qty ? r2(t.cost / t.qty) : '';
  openSheet(isNew ? 'Posición que ya tengo' : `Posición inicial · ${tk0}`, `
    <p class="lbl">No descuenta dinero de tus cuentas: solo registra lo que ya tenías. El efectivo sin invertir se captura como saldo de la cuenta.</p>
    <div class="row2" style="margin-top:12px"><label class="field"><span>Ticker</span><input id="it" value="${esc(tk0)}" autocapitalize="characters" placeholder="Ticker"></label><label class="field"><span>Nombre</span><input id="in" value="${esc(info.name || '')}" placeholder="Vanguard S&P 500"></label></div>
    <div class="row2"><label class="field"><span>Mercado</span><select id="im">${['SIC', 'BMV', 'EE.UU.', 'Otro'].map(m => `<option ${(info.market || 'SIC') === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label class="field"><span>Tipo</span><select id="ic"><option value="etf" ${info.cls === 'etf' ? 'selected' : ''}>ETF</option><option value="accion" ${info.cls !== 'etf' ? 'selected' : ''}>Acción</option></select></label></div>
    <div class="row2"><label class="field"><span>Títulos (acepta fracciones)</span><input id="iq" inputmode="decimal" value="${qty}"></label><label class="field"><span>Cuenta</span><select id="ia">${invs.map(a => `<option value="${esc(a.id)}" ${t?.acc === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label></div>
    <div class="row2"><label class="field"><span id="iavgl">Costo promedio por título (MXN)</span><input id="iavg" inputmode="decimal" value="${avg}" placeholder="Si no lo sabes, déjalo vacío"></label><label class="field"><span>Fecha de compra</span><input id="iad" type="date" value="${esc(t?.acqDate || '')}"></label></div>
    <div class="row2"><label class="field"><span>Precio actual por título</span><input id="ip" inputmode="decimal" value="${pr.price ?? ''}"></label><label class="field"><span>Moneda del precio</span><select id="icur"><option ${(pr.cur || info.cur || 'MXN') === 'MXN' ? 'selected' : ''}>MXN</option><option ${(pr.cur || info.cur) === 'USD' ? 'selected' : ''}>USD</option></select></label></div>
    <div class="row2" id="ifxw"><label class="field"><span>Tipo de cambio USD/MXN de hoy</span><input id="ifx" inputmode="decimal" value="${S.fx.USD?.rate ?? ''}"></label>
    <label class="field"><span>Tipo de cambio de compra (opcional)</span><input id="ifxb" inputmode="decimal" value="${t?.fxBuy ?? ''}" placeholder="Si no lo sabes, vacío"></label></div>
    <p class="small">Si no sabes el costo, tu rendimiento histórico quedará "pendiente de determinar" y podrás agregarlo después.</p>
    <p class="err" id="ie"></p>
    <div class="btns"><button class="btn" id="is">${isNew ? 'Agregar posición' : 'Guardar cambios'}</button>${isNew ? '' : '<button class="btn danger" id="idel">Eliminar posición inicial</button>'}</div>`, sh => {
    const fxw = () => { const u = $('#icur', sh).value === 'USD'; $('#ifxw', sh).hidden = !u; $('#iavgl', sh).textContent = `Costo promedio por título (${u ? 'USD' : 'MXN'})`; };
    $('#icur', sh).onchange = fxw; fxw();
    const arma = () => {
      const tk = $('#it', sh).value.trim().toUpperCase(), q = num($('#iq', sh).value), av = num($('#iavg', sh).value), price = num($('#ip', sh).value), cur = $('#icur', sh).value, fx = num($('#ifx', sh).value);
      const rate = cur === 'USD' ? fx : 1;
      if (cur === 'USD' && price > 0 && !(fx > 0)) return { err: 'Escribe el tipo de cambio para valuar en pesos.' };
      const x = { kind: 'posicion', ticker: tk, qty: q, acc: $('#ia', sh).value, date: t?.date || todayStr(), desc: 'Posición inicial', amt: 0 };
      if (cur === 'USD') {
        // En dólares: el costo se guarda en USD; en pesos solo si conoces el tipo de cambio de compra
        const fb = num($('#ifxb', sh).value);
        x.cur = 'USD';
        if (av > 0) x.costUSD = r2(q * av);
        if (av > 0 && fb > 0) { x.cost = r2(q * av * fb); x.fxBuy = fb; }
        if (price > 0) { x.valIniUSD = r2(q * price); x.fxIni = fx; }
        else if (t?.valIniUSD) { x.valIniUSD = t.valIniUSD; x.fxIni = t.fxIni; }
      } else if (av > 0) x.cost = r2(q * av);
      if (price > 0) x.valIni = r2(q * price * rate); else if (t?.valIni) x.valIni = t.valIni;
      const ad = $('#iad', sh).value; if (ad) x.acqDate = ad; return { x, tk, price, cur, fx };
    }, campos = ['it', 'iq', 'ia', 'iavg', 'iad', 'ifxb'], lee = () => Object.fromEntries(campos.map(k => [k, $('#' + k, sh).value])), pon = o => { for (const k of campos) $('#' + k, sh).value = o[k]; }, abrio = lee();
    const deTx = y => ({ it: y.ticker || '', iq: String(y.qty ?? ''), ia: y.acc, iavg: String(y.cur === 'USD' ? (y.costUSD > 0 && y.qty ? +(y.costUSD / y.qty).toFixed(4) : '') : y.cost > 0 && y.qty ? r2(y.cost / y.qty) : ''), iad: y.acqDate || '', ifxb: String(y.fxBuy ?? '') });
    $('#is', sh).onclick = () => {
      // Lo que no tocaste se toma como está ahora, no como estaba al abrir: el costo total sale de títulos por promedio y los dos deben ser del mismo momento
      const ya = !isNew && S.tx.find(q => q.id === t.id && !q.del); let antes = null; if (ya) { const v = lee(), hoy = deTx(ya); pon(hoy); antes = arma().x; pon(Object.fromEntries(campos.map(k => [k, v[k] === abrio[k] ? hoy[k] : v[k]]))); }
      const { err, x, tk, price, cur, fx } = arma(); if (err) return $('#ie', sh).textContent = err; if (antes) respeta(t.id, x, antes);
      const errs = C.validateTx(S, x); if (errs.length) return $('#ie', sh).textContent = errs[0];
      if (!(x.cost > 0) && !(x.valIni > 0)) return $('#ie', sh).textContent = 'Escribe el costo promedio o el precio actual.';
      S.assets[tk] = { ...(S.assets[tk] || {}), name: $('#in', sh).value.trim() || tk, cls: $('#ic', sh).value, market: $('#im', sh).value, cur };
      if (price > 0) S.prices[tk] = { price, cur, date: todayStr() };
      if (cur === 'USD' && fx > 0) S.fx.USD = { rate: fx, date: todayStr() };
      if (isNew) C.addTx(S, x); else C.updateTx(S, t.id, x);
      closeSheet(); rerender(); toast(isNew ? 'Posición agregada' : 'Posición actualizada');
    };
    const d = $('#idel', sh); if (d) d.onclick = () => { const no = C.alBorrar(S, t.id); if (no.length) return $('#ie', sh).textContent = no[0]; C.deleteTx(S, t.id); closeSheet(); rerender(); toast('Posición eliminada', () => { C.restoreTx(S, t.id); rerender(); }); };
  });
}
function posSheet(key) {
  const h = C.holdings(S), x = h[key], tk = x.ticker, many = Object.values(h).some(y => y !== x && y.ticker === tk);
  const info = S.assets[tk] || {};
  openSheet(tk, `
    <label class="field"><span>Nombre</span><input id="pn" value="${esc(info.name || '')}" placeholder="Ej. NVIDIA, Vanguard S&P 500 ETF"></label>
    <label class="field"><span>Tipo</span><select id="pc"><option value="accion" ${info.cls !== 'etf' ? 'selected' : ''}>Acción</option><option value="etf" ${info.cls === 'etf' ? 'selected' : ''}>ETF</option></select></label>
    ${many ? `<div class="kv"><span>Casa de bolsa</span><span>${esc(accName(x.acc))}</span></div>` : ''}
    <div class="kv"><span>Títulos</span><span>${+x.qty.toFixed(8)}</span></div>
    <div class="kv"><span>Costo total</span>${x.costPending ? '<span class="mut">pendiente de determinar</span>' : M(x.cost)}</div>
    <div class="kv"><span>Precio promedio</span>${x.costPending ? '—' : M(x.avg)}</div>
    <div class="kv"><span>Precio actual</span>${x.price != null ? `<span class="m">${esc(fmt(x.price))} ${esc(x.cur)}</span>` : '<span class="mut">sin precio</span>'}</div>
    <div class="kv"><span>Valor actual</span>${x.value != null ? M(x.value) : '—'}</div>
    ${x.usd.value != null ? `<h3 style="margin:14px 0 6px">En dólares</h3>
    <div class="kv"><span>Costo promedio</span>${x.usd.avg != null ? U(x.usd.avg) : '<span class="mut">pendiente</span>'}</div>
    <div class="kv"><span>Precio actual</span>${U(x.usd.price)}</div>
    <div class="kv"><span>Valor de mercado</span>${U(x.usd.value)}</div>
    <div class="kv"><span>Ganancia o pérdida del activo</span>${x.usd.pnl != null ? SU(x.usd.pnl) + ' ' + pctS(x.usd.pnlPct) : '<span class="mut">registra el costo en USD</span>'}</div>
    <div class="kv"><span>Tipo de cambio usado</span>${x.usd.fx ? `<span class="m">${esc(x.usd.fx)}</span>` : '<span class="mut">falta</span>'}</div>
    <h3 style="margin:14px 0 6px">Desde que la registraste (en pesos)</h3>
    <div class="kv"><span>Por el precio del activo</span>${x.usd.sinceAsset != null ? SM(x.usd.sinceAsset) : '—'}</div>
    <div class="kv"><span>Por el tipo de cambio</span>${x.usd.sinceFx != null ? SM(x.usd.sinceFx) : '—'}</div>
    <div class="kv"><span>Efecto cambiario histórico</span>${x.usd.histFx != null ? SM(x.usd.histFx) : '<span class="mut">desconocido: falta el tipo de cambio de compra</span>'}</div>` : ''}
    <div class="kv"><span>Ganancia en papel, en pesos (aún no vendes)</span>${x.costPending ? '<span class="mut">pendiente: falta el costo en pesos</span>' : x.unrealized != null ? SM(x.unrealized) + ' ' + pctS(x.pct) : '—'}</div>
    <div class="kv"><span>Ganancia ya cobrada</span>${SM(x.realized)}</div>
    <div class="kv"><span>Dividendos</span>${SM(x.dividends)}</div>
    <div class="kv"><span>Comisiones</span>${M(x.fees)}</div>
    <div class="sec" style="margin-top:20px"><h2 style="font-size:17px">Historial</h2><div class="list">${x.history.slice().reverse().map(txLine).join('')}</div></div>
    <div class="btns"><button class="btn" id="psave">Guardar</button><button class="btn sec2" id="pbuy">Comprar más</button>${x.qty ? '<button class="btn sec2" id="psell">Vender</button>' : ''}</div>`, sh => {
    $$('[data-tx]', sh).forEach(b => b.onclick = () => { closeSheet(); txSheet(S.tx.find(t => t.id === b.dataset.tx)); });
    $('#psave', sh).onclick = () => { S.assets[tk] = { ...info, name: $('#pn', sh).value.trim(), cls: $('#pc', sh).value }; closeSheet(); rerender(); };
    const usdPos = x.usd.any && tk !== 'USD';
    $('#pbuy', sh).onclick = () => { closeSheet(); txSheet(null, null, { kind: 'compra', ticker: tk, acc: x.acc, ...(usdPos ? { cur: 'USD' } : {}) }); };
    const ini = x.history.find(h => h.kind === 'posicion');
    if (ini && x.costPending) { const b = document.createElement('button'); b.className = 'btn sec2'; b.textContent = 'Registrar costo de adquisición'; b.onclick = () => { closeSheet(); posInitSheet(ini); }; $('.btns', sh).appendChild(b); }
    const s = $('#psell', sh); if (s) s.onclick = () => { closeSheet(); txSheet(null, null, { kind: 'venta', ticker: tk, acc: x.acc, qty: x.qty, ...(usdPos ? { cur: 'USD' } : {}) }); };
  });
}
function etfSheet() {
  const h = once(Object.values(C.holdings(S)).filter(x => x.qty > 0));
  const etfs = h.filter(x => S.assets[x.ticker]?.cls === 'etf');
  const stocks = h.filter(x => S.assets[x.ticker]?.cls !== 'etf');
  openSheet('Pesos dentro de tus ETFs', etfs.length && stocks.length ? `
    <p class="small" style="margin-bottom:14px">Escribe qué porcentaje del ETF ocupa cada empresa que también tienes por separado. Lo encuentras en la página del emisor del ETF (lo publica el emisor del ETF).</p>
    ${etfs.map(e => stocks.map(st => `<label class="field"><span>% de ${esc(st.ticker)} dentro de ${esc(e.ticker)}</span><input data-w="${esc(e.ticker)}|${esc(st.ticker)}" inputmode="decimal" value="${S.etfWeights[e.ticker]?.[st.ticker]?.pct ?? ''}"></label>`).join('')).join('')}
    <div class="btns"><button class="btn" id="ws">Guardar</button></div>` : `<p class="note">Marca primero cuáles de tus posiciones son ETF (toca la posición y cambia el tipo).</p>`, sh => {
    const b = $('#ws', sh); if (b) b.onclick = () => { $$('[data-w]', sh).forEach(i => { const [e, t] = i.dataset.w.split('|'); const n = num(i.value); (S.etfWeights[e] ||= {})[t] = n ? { pct: n, date: todayStr() } : undefined; if (!n) delete S.etfWeights[e][t]; }); closeSheet(); rerender(); };
  });
}

const U = n => `<span class="m">US$${esc((+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</span>`;
const SU = n => `<span class="m ${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n > 0 ? '+' : n < 0 ? '−' : ''}US$${esc(Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</span>`;
// ================= OPERACIONES EN DÓLARES =================
// Un solo registro mueve el efectivo en USD, los títulos y el costo promedio. No es gasto ni ingreso personal.
const USD_OPS = { compra: 'Compra', venta: 'Venta', dividendo: 'Dividendo', comision: 'Comisión', cambio_mxn2usd: 'Cambiar pesos a dólares', cambio_usd2mxn: 'Cambiar dólares a pesos', deposito: 'Depositar desde otra cuenta', retiro: 'Retirar a otra cuenta' };
const usdOpOf = t => t.kind === 'cambio' ? 'cambio_' + t.dir : t.kind === 'transfer' ? (t.usdAt === 'to' ? 'deposito' : 'retiro') : t.kind;
function usdSheet(t, preset = null) {
  const isNew = !t;
  const inv = S.accounts.filter(a => a.type === 'inversion' && !a.archived);
  let f = t ? { ...t } : { kind: 'compra', cur: 'USD', acc: inv[0]?.id, date: todayStr(), ...(preset || {}) };
  let op = usdOpOf(f);
  const other = S.accounts.filter(a => a.type !== 'inversion' && a.type !== 'credito' && !a.archived);
  openSheet(isNew ? 'Operación en dólares' : 'Editar operación en dólares', `<div id="uf"></div><p class="err" id="ue" aria-live="polite"></p>
    <div class="btns"><button class="btn" id="us">Guardar</button>${!isNew ? '<button class="btn danger" id="ud">Eliminar</button>' : ''}</div>`, sh => {
    const uf = $('#uf', sh);
    const draw = () => {
      const invAcc = op === 'deposito' ? f.to : f.acc, cash = C.usdCash(S, invAcc) + (!isNew && t && ['compra', 'comision', 'retiro', 'cambio_usd2mxn'].includes(usdOpOf(t)) ? (t.usd + (t.feeUSD || 0)) : 0);
      const trade = op === 'compra' || op === 'venta', fxOp = op.startsWith('cambio') || op === 'deposito' || op === 'retiro';
      uf.innerHTML = `<label class="field"><span>Operación</span><select id="uop">${Object.entries(USD_OPS).map(([k, l]) => `<option value="${k}" ${k === op ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${op === 'deposito' ? `<div class="row2"><label class="field"><span>Desde (pesos)</span><select id="uacc">${other.map(a => `<option value="${esc(a.id)}" ${a.id === f.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label class="field"><span>Hacia (casa de bolsa)</span><select id="uto">${inv.map(a => `<option value="${esc(a.id)}" ${a.id === f.to ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label></div>`
      : `<label class="field"><span>Casa de bolsa</span><select id="uacc">${inv.map(a => `<option value="${esc(a.id)}" ${a.id === f.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
         ${op === 'retiro' ? `<label class="field"><span>Hacia (pesos)</span><select id="uto">${other.map(a => `<option value="${esc(a.id)}" ${a.id === f.to ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}`}
      ${trade || op === 'dividendo' ? `<div class="row2"><label class="field"><span>Ticker</span><input id="utk" value="${esc(f.ticker || '')}" autocapitalize="characters"></label>${trade ? `<label class="field"><span>Títulos (con decimales)</span><input id="uq" inputmode="decimal" value="${f.qty ?? ''}"></label>` : ''}</div>` : ''}
      <label class="field"><span>${op === 'compra' ? 'Monto invertido en USD (sin comisión)' : op === 'venta' ? 'Monto de la venta en USD (antes de comisión)' : op === 'dividendo' ? 'Dividendo bruto en USD' : op === 'comision' ? 'Comisión en USD' : 'Dólares'}</span><input id="uu" inputmode="decimal" value="${f.usd ?? ''}" placeholder="US$0"></label>
      ${trade || op === 'dividendo' ? `<label class="field"><span>${op === 'dividendo' ? 'Retención de impuestos en USD' : 'Comisión en USD'}</span><input id="uf2" inputmode="decimal" value="${f.feeUSD ?? ''}" placeholder="0"></label>` : ''}
      ${fxOp ? `<label class="field"><span>Pesos ${op === 'cambio_mxn2usd' || op === 'deposito' ? 'que salieron' : 'que recibiste'}</span><input id="um" inputmode="decimal" value="${f.amt ?? ''}" placeholder="$0"></label>` : ''}
      ${op === 'venta' || op === 'dividendo' || op === 'comision' ? `<label class="field"><span>Tipo de cambio de ese día (opcional)</span><input id="ufx" inputmode="decimal" value="${f.fx ?? ''}" placeholder="Si no lo sabes, déjalo vacío"></label>` : ''}
      <div class="row2"><label class="field"><span>Fecha</span><input id="ud8" type="date" value="${esc(f.date)}" max="${todayStr()}"></label><label class="field"><span>Nota</span><input id="uds" value="${esc(f.desc || '')}" placeholder="Opcional"></label></div>
      <p class="small" id="uprev"></p>`;
      $('#uop', uf).onchange = e => { read(); op = e.target.value; if (op === 'deposito') { f.to = inv[0]?.id; f.acc = other[0]?.id; } else if (op === 'retiro') { f.acc = inv[0]?.id; f.to = other[0]?.id; } else if (!inv.some(a => a.id === f.acc)) f.acc = inv[0]?.id; draw(); };
      const prev = () => {
        read(); const x = build(), el = $('#uprev', uf); if (!el) return;
        const parts = [`Efectivo en dólares disponible: ${U(cash)}`];
        if (trade && x.qty > 0 && x.usd > 0) parts.push(`Precio por título: ${U(x.usd / x.qty)}`);
        if (op === 'compra' && x.usd > 0) parts.push(`Quedarían ${U(cash - x.usd - (x.feeUSD || 0))}`);
        if (fxOp && x.usd > 0 && x.amt > 0) parts.push(`Tipo de cambio efectivo: ${(x.amt / x.usd).toFixed(4)}`);
        if (op === 'venta' && x.ticker) { const p = C.heldAt(C.holdings(S), x.ticker, f.acc); if (p?.usd?.avg != null && x.qty > 0 && x.usd > 0) parts.push(`Resultado contra tu costo promedio: ${SU(r2(x.usd - (x.feeUSD || 0) - p.usd.avg * x.qty))} (solo esto es ganancia o pérdida)`); }
        el.innerHTML = parts.join(' · ');
      };
      uf.addEventListener('input', prev); prev();
    };
    const read = () => {
      const v = id => $(id, uf)?.value;
      if ($('#uacc', uf)) f.acc = v('#uacc'); if ($('#uto', uf)) f.to = v('#uto');
      f.ticker = $('#utk', uf) ? (v('#utk') || '').trim().toUpperCase() : f.ticker;
      f.qty = $('#uq', uf) ? num(v('#uq')) : f.qty; f.usd = num(v('#uu')); f.feeUSD = $('#uf2', uf) ? num(v('#uf2')) || 0 : 0;
      f.amt = $('#um', uf) ? num(v('#um')) : f.amt; f.fx = $('#ufx', uf) ? num(v('#ufx')) : null;
      f.date = v('#ud8') || f.date; f.desc = (v('#uds') ?? '').trim();
    };
    const build = () => {
      const base = { id: t?.id, date: f.date, desc: f.desc, usd: f.usd };
      if (op === 'compra' || op === 'venta') return { ...base, kind: op, cur: 'USD', acc: f.acc, ticker: f.ticker, qty: f.qty, feeUSD: f.feeUSD, ...(op === 'venta' && f.fx > 0 ? { fx: f.fx } : {}) };
      if (op === 'dividendo') return { ...base, kind: op, cur: 'USD', acc: f.acc, ticker: f.ticker, feeUSD: f.feeUSD, ...(f.fx > 0 ? { fx: f.fx } : {}) };
      if (op === 'comision') return { ...base, kind: op, cur: 'USD', acc: f.acc, ...(f.fx > 0 ? { fx: f.fx } : {}) };
      if (op.startsWith('cambio')) return { ...base, kind: 'cambio', acc: f.acc, dir: op.slice(7), amt: f.amt };
      return { ...base, kind: 'transfer', acc: f.acc, to: f.to, usdAt: op === 'deposito' ? 'to' : 'from', amt: f.amt, sub: suggestSub(f.acc, f.to) };
    };
    draw(); read(); const antes = isNew ? null : build();
    $('#us', sh).onclick = () => {
      read(); const x = build(); if (!x.id) delete x.id; if (antes) respeta(t.id, x, antes); if (isNew && !x.desc) delete x.desc;
      const errs = C.validateTx(S, x);
      if (errs.length) return $('#ue', sh).textContent = errs[0];
      if (isNew) { const saved = C.addTx(S, x); closeSheet(); rerender(); toast(`${USD_OPS[op]} de US$${(+x.usd).toFixed(2)} guardada`, () => { C.deleteTx(S, saved.id); rerender(); }); }
      else { C.updateTx(S, t.id, x); closeSheet(); rerender(); toast('Cambios guardados'); }
    };
    const del = $('#ud', sh);
    if (del) del.onclick = () => { const no = C.alBorrar(S, t.id); if (no.length) return $('#ue', sh).textContent = no[0]; C.deleteTx(S, t.id); closeSheet(); rerender(); toast('Operación eliminada', () => { C.restoreTx(S, t.id); rerender(); }); };
  });
}

// Desglose del saldo global de una casa de bolsa en posiciones y efectivo (no crea dinero ni rendimientos)
function splitSheet(accId) {
  const a = acc(accId);
  const row = i => `<div class="card" data-row="${i}" style="margin:10px 0;padding:12px">
    <div class="row2"><label class="field"><span>Ticker</span><input data-k="ticker" autocapitalize="characters" placeholder="VOO"></label>
    <label class="field"><span>Tipo</span><select data-k="cls"><option value="etf">ETF</option><option value="accion">Acción</option></select></label></div>
    <div class="row2"><label class="field"><span>Mercado</span><select data-k="market">${['EE.UU.', 'SIC', 'BMV', 'Otro'].map(m => `<option>${m}</option>`).join('')}</select></label>
    <label class="field"><span>Títulos (hasta 8 decimales)</span><input data-k="qty" inputmode="decimal" placeholder="0.12345"></label></div>
    <div class="row2"><label class="field"><span>Costo promedio (USD)</span><input data-k="avgUSD" inputmode="decimal" placeholder="Si no lo sabes, vacío"></label>
    <label class="field"><span>Precio actual (USD)</span><input data-k="priceUSD" inputmode="decimal"></label></div>
    <label class="field"><span>Tipo de cambio de compra (opcional)</span><input data-k="fxBuy" inputmode="decimal" placeholder="Si no lo sabes, déjalo vacío"></label></div>`;
  let n = 2;
  openSheet(`Desglosar ${a.name}`, `
    <p class="lbl">Copia los datos de tu casa de bolsa de hoy. El saldo inicial se reemplaza por estos componentes: no se registra ningún ingreso, aportación ni rendimiento, y tus otras cuentas no cambian.</p>
    <div class="row2" style="margin-top:12px"><label class="field"><span>Tipo de cambio USD/MXN de hoy</span><input id="sfx" inputmode="decimal" value="${S.fx.USD?.rate ?? ''}"></label>
    <label class="field"><span>Efectivo en dólares</span><input id="susd" inputmode="decimal" placeholder="0"></label></div>
    <label class="field"><span>Efectivo en pesos / Smart Cash (MXN)</span><input id="smxn" inputmode="decimal" placeholder="0"></label>
    <div id="srows">${row(0)}${row(1)}</div>
    <button class="link" id="sadd">+ Agregar otra posición</button>
    <label class="field" style="margin-top:12px"><span>Valor total que reporta tu casa de bolsa (MXN, opcional)</span><input id="srep" inputmode="decimal" placeholder="Para conciliar"></label>
    <div id="sprev" class="note" style="margin-top:12px"></div>
    <p class="err" id="se"></p>
    <div class="btns"><button class="btn" id="sok">Desglosar saldo</button></div>`, sh => {
    const read = () => ({
      fx: num($('#sfx', sh).value), usdCash: num($('#susd', sh).value) || 0, mxnCash: num($('#smxn', sh).value) ?? 0,
      rows: $$('[data-row]', sh).map(r => Object.fromEntries($$('[data-k]', r).map(i => [i.dataset.k, ['ticker', 'cls', 'market'].includes(i.dataset.k) ? i.value.trim() : num(i.value)]))).filter(r => r.ticker)
    });
    const prev = () => {
      const c = read(), r = C.splitBalance(S, accId, { ...c, dryRun: true }), rep = num($('#srep', sh).value);
      $('#sprev', sh).innerHTML = r.errs ? `<span class="small">${esc(r.errs[0])}</span>` : `<div class="kv"><span>Saldo registrado hoy</span>${M(r.before)}</div><div class="kv"><span>Valor de los componentes</span>${M(r.total)}</div><div class="kv"><span>Diferencia contra lo registrado</span>${SM(r.diff)}</div>${rep != null ? `<div class="kv"><span>Diferencia contra tu casa de bolsa</span>${SM(r2(rep - r.total))}</div>` : ''}<p class="small">La diferencia contra lo registrado viene de que el saldo inicial era aproximado. No se registra como rendimiento.</p>`;
    };
    sh.addEventListener('input', () => { if ($('#sfx', sh)) prev(); }); prev();
    $('#sadd', sh).onclick = () => { $('#srows', sh).insertAdjacentHTML('beforeend', row(n++)); };
    $('#sok', sh).onclick = () => {
      const c = read(), dry = C.splitBalance(S, accId, { ...c, dryRun: true });
      if (dry.errs) return $('#se', sh).textContent = dry.errs[0];
      snapshot(`Antes de desglosar ${a.name}`);
      C.splitBalance(S, accId, c);
      const rep = num($('#srep', sh).value); if (rep != null) acc(accId).reported = { amt: rep, date: todayStr() };
      closeSheet(); rerender(); toast('Saldo desglosado. Si algo no cuadra, restaura la copia automática.');
    };
  });
}
// Conciliación: saldo calculado vs. el que reporta la institución. Solo compara; nunca corrige sola.
function reconSheet() {
  const rows = C.reconRows(S);
  openSheet('Conciliar cuentas', `
    <p class="small" style="margin-bottom:12px">Escribe lo que reporta cada institución. La app solo compara: para registrar una diferencia, abre la cuenta y elige qué fue.</p>
    ${rows.map(r => `<div class="card" style="margin:10px 0;padding:12px"><b>${esc(r.acc.name)}</b>
      <div class="kv"><span>Calculado por la app${r.estimated ? ' (faltan precios)' : ''}</span>${M(r.calc)}</div>
      <label class="field"><span>Reportado por la institución${r.date ? ` · ${esc(dShort(r.date))}` : ''}</span><input data-rep="${esc(r.acc.id)}" inputmode="decimal" value="${r.reported == null ? '' : r.acc.type === 'credito' ? Math.abs(r.reported) : r.reported}"></label>
      ${r.diff ? `<div class="kv"><span>Diferencia</span>${SM(r.diff)}</div><p class="small">Posible explicación: ${esc(r.hint)}</p><button class="link" data-fix="${esc(r.acc.id)}">Abrir la cuenta para registrar la diferencia</button>` : r.reported != null ? '<p class="small pos">Cuadra.</p>' : ''}</div>`).join('')}
    <div class="btns"><button class="btn" id="rsave">Guardar saldos reportados</button></div>`, sh => {
    const store = () => $$('[data-rep]', sh).forEach(i => { const t = acc(i.dataset.rep), v = num(i.value); if (v == null) { if (i.value.trim() === '') delete t.reported; return; } if (!t.reported || t.reported.amt !== v) t.reported = { amt: t.type === 'credito' ? -Math.abs(v) : v, date: todayStr() }; });
    const confirmAll = () => C.reconRows(S).forEach(r => { if (r.reported != null && r.diff === 0 && r.acc.type !== 'inversion') C.confirmBalance(S, r.acc.id, r.reported); });
    $('#rsave', sh).onclick = () => { store(); confirmAll(); save(); closeSheet(); reconSheet(); };
    $$('[data-fix]', sh).forEach(b => b.onclick = () => { store(); save(); closeSheet(); accSheet(acc(b.dataset.fix)); });
  });
}
// ================= MOTOR DE RENDIMIENTOS =================
const W3 = wealthUI({ S: () => S, $, $$, esc, M, SM, num, openSheet: analiza, closeSheet, rerender, save, toast, txSheet, accSheet, acc, mark: (id, back) => DX.markSheet(id, back), mine: () => PX.mineSheet() });
const DX = decisionsUI({ S: () => S, $, $$, esc, M, SM, num, openSheet: analiza, closeSheet, rerender, save, toast, acc, goPractice: () => GX.toleranceSheet() });
// Adónde lleva cada aviso: siempre a una pantalla que ya existe
function abreAviso(ir) {
  if (ir?.paso) return CX.detalle(ir.paso); if (ir?.rec) { const r = ir.rec; if (r.quick) return txSheet(null, r.quick); if (r.filter) return go('mov', r.filter); return r.to ? go(r.to) : undefined; }
  ({ bandeja: REG.bandeja, choques: choquesSheet, dobles: AX.dobles, cierre: () => CX.open('cierre'), atajo: REG.trae, calendario: AX.calendario })[ir]?.();
}
const AX = avisosUI({ S: () => S, $, $$, esc, M, openSheet: analiza, closeSheet, rerender, save, toast, fecha: dShort, abre: abreAviso, comparte: shareFile, paso: () => CX.hoy() });
const CX = growthUI({ S: () => S, $, $$, esc, M, SM, num, openSheet: analiza, closeSheet, rerender, save, toast, fecha: dShort, abre: corrige, dev: miDispositivo });
// Lleva al lugar donde se corrige un dato
function corrige(f = {}) {
  const a = f.acc && acc(f.acc); if (a && ['saldo', 'conciliar', 'tasa', 'tarjeta'].includes(f.type)) return accSheet(a);
  if (f.type === 'fijos') { const p = C.overdueRecurring(S, todayStr())[0]; return p ? lateSheet(p) : dispSheet(); }
  if (f.type === 'capas') return DX.layersSheet(); if (f.type === 'tasa') return PX.mineSheet(); if (f.type === 'condiciones') return PX.cardsSheet(); if (['precio', 'dolar'].includes(f.type)) return priceSheet(); if (['isr', 'udi', 'inflacion'].includes(f.type)) return W3.paramSheet();
  if (f.type === 'ajuste' && a) return accSheet(a); if (f.type === 'revisar') { location.hash = 'inicio'; return render(); } if (['inversion', 'dividendo'].includes(f.type)) return go('inv'); if (['fondo', 'indispensable'].includes(f.type)) return DX.wizard(0); go('mov');
}
const GX = guideUI({ S: () => S, $, $$, esc, M, SM, num, openSheet: analiza, closeSheet, rerender, save, toast, goLimits: () => DX.wizard(0) });
const PX = productsUI({ S: () => S, $, $$, esc, M, SM, num, openSheet: analiza, closeSheet, rerender, save, toast, acc, accSheet, compareSheet: () => W3.compareSheet(), ratesSheet: () => W3.paramSheet(), cats: expCats });

// ================= PLAN =================
function vPlan() {
  const tot = C.blockTotals(S);
  const goals = S.goals.filter(g => !g.del);
  const assigned = goals.reduce((x, g) => x + (g.saved || 0), 0);
  const free = r2(tot.ahorro - assigned);
  return `<div class="top"><span></span>${privBtn()}</div><h1 class="title">Plan</h1>
  <div class="sec" style="margin-top:0"><h2>¿Me lo puedo comprar?</h2>
    <div class="row2" style="grid-template-columns:minmax(0,1fr) auto"><input id="buyP" inputmode="decimal" placeholder="Precio, ej. 4500" aria-label="Precio"><button class="btn" id="buyGo" style="width:auto">Evaluar</button></div>
    <div id="buyR" data-res=""></div></div>

  <div class="sec"><h2>Metas <button id="addG">Nueva</button></h2>
    <p class="lbl" style="margin-bottom:10px">Ahorro personal: ${M(tot.ahorro)} · sin asignar: ${M(free)}</p>
    ${goals.length ? `<div class="bars">${goals.map(g => { const st = goalStatus(g); return `<button class="bar" data-goal="${esc(g.id)}" style="padding:6px 0"><div class="t"><span><b>${esc(g.name)}</b></span><span>${M(g.saved || 0)} de ${M(g.cost)}</span></div><div class="tr"><div class="f" style="width:${Math.min(100, (g.saved || 0) / g.cost * 100).toFixed(1)}%"></div><div class="mk" style="left:${(st.expected * 100).toFixed(1)}%"></div></div><div class="small" data-res>${esc(st.text)}</div></button>`; }).join('')}</div>`
      : `<p class="note" style="margin-top:0">Crea metas como un viaje, un equipo o un fondo de emergencia. Te digo cuánto separar al mes y si vas a tiempo.</p>`}
  </div>

  <div data-res="Tu plan, tus límites y las recomendaciones están ocultos. Muestra las cantidades para verlos.">${CX.section()}

  ${GX.section()}

  ${DX.section()}

  ${W3.planSection()}

  ${PX.section()}</div>

  <div class="sec"><h2>Patrimonio neto</h2><p class="small">Todo lo tuyo menos tus deudas. El capital patrimonial es la parte que tienes para crecer.</p>
    <div class="kv"><span>Dinero cotidiano</span>${M(tot.cotidiano)}</div>
    <div class="kv"><span>Ahorro personal</span>${M(tot.ahorro)}</div>
    <div class="kv"><span>Capital patrimonial</span>${M(tot.patrimonio)}</div>
    <div class="kv"><span>Deudas de tarjetas</span>${M(-tot.deuda)}</div>
    <div class="kv total"><span>Total</span>${M(tot.neto)}</div>
    ${tot.negocio ? `<details class="more"><summary>Vista consolidada con ${esc(bizName())}</summary><div class="kv"><span>${esc(bizName())} (lo que aportaste, a costo)</span>${M(tot.negocio)}</div><div class="kv total"><span>Total con ${esc(bizName())}</span>${M(tot.netoConNegocio)}</div></details>` : ''}
  </div>

  <div class="sec"><h2>Tus datos</h2>
    <button class="item" id="secB"><span class="tx"><b>Seguridad y bloqueo</b><span>${V.hasWrap(VAULT, 'prf') ? 'Face ID' : V.hasWrap(VAULT, 'pin') ? 'PIN' : 'Contraseña'} · se bloquea ${lockLabel(VAULT?.lockAfter)}</span></span><span class="chev"></span></button>
    ${(() => { const c = syncCfg(); return `<button class="item" id="syncB"><span class="tx"><b>Sincronización entre dispositivos</b><span>${c ? (c.err ? '<span class="neg">' + esc(c.err) + '</span>' : c.last ? 'Activa · ' + esc(ago(c.last)) : 'Activa') : 'Desactivada · usa la app también en tu compu'}</span></span><span class="chev"></span></button>`; })()}
    ${ATAJO_ON && syncCfg() ? `<button class="item" id="atajoB"><span class="tx"><b>Registro rápido desde Atajos</b><span>Registra sin abrir la app: widget, Siri o botón de acción</span></span><span class="chev"></span></button>` : ''}
    <p class="lbl" style="margin:14px 0 12px">${syncCfg() ? 'Además de la sincronización, puedes guardar un respaldo en un archivo.' : 'Sin sincronización, tus datos viven solo en este dispositivo. Haz un respaldo de vez en cuando y guárdalo en iCloud Drive.'}</p>
    <div class="btns"><button class="btn" id="bk">Crear respaldo</button><label class="btn sec2" style="display:grid;place-items:center">Restaurar respaldo<input type="file" id="rs" accept=".json,application/json" hidden></label>
    ${FOT.boton()}<button class="btn sec2" id="csv2">Exportar movimientos (CSV)</button></div>
    <p class="small" style="margin-top:10px">${S.settings.lastBackup ? `Último respaldo: ${esc(dShort(S.settings.lastBackup))}.` : 'Aún no haces ningún respaldo.'}</p>
    <details class="more"><summary>Más opciones</summary>
      <label class="field"><span>Tu edad (para las proyecciones)</span><input id="age" inputmode="numeric" value="${S.settings.age ?? ''}"></label>
      <label class="field"><span>Cuenta con la que pagas normalmente</span><select id="defA">${accOptions(S.settings.defaultAcc)}</select></label>
      <label class="field"><span>Monto para considerar "gasto hormiga"</span><input id="small" inputmode="decimal" value="${S.settings.smallTicket || 200}"></label>
      <button class="btn sec2" id="snaps">Copias automáticas (${snapList().length})</button>
      <button class="btn danger" id="wipe">Borrar todos mis datos</button>
    </details>
    <p class="small" style="margin-top:18px;text-align:center">Versión ${VERSION}</p>
  </div>`;
}
function goalStatus(g) {
  const today = todayStr(), saved = g.saved || 0, left = r2(g.cost - saved);
  const total = Math.max(1, C.diffDays(g.created || today, g.date)), gone = Math.max(0, C.diffDays(g.created || today, today));
  const expected = Math.min(1, gone / total);
  const monthsLeft = Math.max(0, C.diffDays(today, g.date) / 30.4);
  if (left <= 0) return { expected, text: 'Meta cubierta' };
  if (monthsLeft < 0.1) return { expected, text: `La fecha ya pasó: faltan ${fmt(left)}` };
  const monthly = left / Math.max(1, monthsLeft);
  const behind = saved / g.cost < expected - 0.05;
  return { expected, text: `Faltan ${fmt(left)} · separa ${fmt(Math.ceil(monthly))} al mes hasta ${dShort(g.date)}${behind ? ' · vas atrasado' : ''}` };
}
function bPlan(v) {
  W3.bind(v); DX.bind(v); GX.bind(v); PX.bind(v); CX.bind(v);
  const go2 = () => {
    const n = num($('#buyP', v).value); if (!(n > 0)) return $('#buyP', v).focus();
    const r = canIBuy(S, n);
    $('#buyR', v).innerHTML = `<div class="rec" style="border-top:0"><b><i class="dot ${r.state === 'comodo' ? '' : r.state === 'ajustar' ? 'aviso' : 'alerta'}"></i>${esc(r.title)}</b>${r.lines.map(l => `<p>${esc(l)}</p>`).join('')}<button class="link" id="buyM">Comparar formas de pago y lo que dejarías de ganar</button></div>`; $('#buyM', v).onclick = () => CX.open('permitir', n);
  };
  $('#buyGo', v).onclick = go2; $('#buyP', v).onkeydown = e => e.key === 'Enter' && go2();
  $('#addG', v).onclick = () => goalSheet(null);
  $$('[data-goal]', v).forEach(b => b.onclick = () => goalSheet(S.goals.find(g => g.id === b.dataset.goal)));
  $('#bk', v).onclick = backupSheet; FOT.liga(v);
  $('#rs', v).onchange = pickBackup;
  $('#snaps', v).onclick = snapsSheet;
  $('#secB', v).onclick = secSheet;
  $('#csv2', v).onclick = exportCSV;
  $('#syncB', v).onclick = syncSheet;
  const ab = $('#atajoB', v); if (ab) ab.onclick = atajoSheet;
  $('#age', v).onchange = e => { S.settings.age = num(e.target.value) || null; rerender(); };
  $('#defA', v).onchange = e => { S.settings.defaultAcc = e.target.value; save(); };
  $('#small', v).onchange = e => { S.settings.smallTicket = num(e.target.value) || 200; save(); };
  $('#wipe', v).onclick = () => {
    const sync = !!syncCfg();
    openSheet('Borrar todo', `<p>Se borrarán tus cuentas, movimientos y metas${sync ? '' : ' de este dispositivo'}. Antes se guarda una copia automática en este dispositivo (Plan → Más opciones → Copias automáticas).</p>
      ${sync ? `<p class="note warn" style="margin-top:10px">Tienes la sincronización activa. Elige si borras en todos tus dispositivos (también la copia cifrada en GitHub) o solo en este, que además se desconectará.</p>
      <label class="toggle"><span>Borrar también en mis otros dispositivos</span><input type="checkbox" class="sw" id="wall" checked></label>` : ''}
      <label class="toggle"><span>Borrado definitivo: eliminar también las copias automáticas de este dispositivo</span><input type="checkbox" class="sw" id="wdef"></label>
      <p class="small">Sin esta opción el borrado es recuperable desde Copias automáticas. Con ella no se puede deshacer desde la app${sync ? ' (en GitHub quedan versiones anteriores cifradas en el historial)' : ''}. Te conviene crear antes un respaldo.</p>
      <p style="margin-top:12px">Escribe <b>BORRAR</b> para confirmar.</p><label class="field" style="margin-top:8px"><input id="wc" autocomplete="off"></label><div class="btns"><button class="btn danger" id="wk">Borrar definitivamente</button></div>`, sh => {
      $('#wk', sh).onclick = async () => {
        if ($('#wc', sh).value.trim().toUpperCase() !== 'BORRAR') return;
        const def = $('#wdef', sh).checked; if (def) REG.borraFotos(); const solo = sync && !$('#wall', sh).checked; $('#wk', sh).disabled = true;
        if (S.setupDone && !def && !await snapshot('Antes de borrar')) { closeSheet(); return toast('No borré nada: no hay espacio para guardar antes una copia. Elige el borrado definitivo o crea un respaldo.'); }
        if (!S || !DEK) return;
        await wq; newEpoch();
        if (solo) { setSyncCfg(null); S = C.emptyState(); save(); }
        else await replaceState(C.emptyState(), '', true);
        if (def) { SNAPS = []; persist(VSNAP, 'snaps', null); }
        closeSheet(); location.hash = ''; render();
      };
    });
  };
}
function goalSheet(g) {
  const isNew = !g;
  const tot = C.blockTotals(S);
  const free = r2(tot.ahorro - S.goals.filter(y => !y.del).reduce((x, y) => x + (y.saved || 0), 0));
  g = g ? { ...g } : { name: '', cost: '', date: C.addDays(todayStr(), 180), saved: 0 };
  openSheet(isNew ? 'Nueva meta' : g.name, `
    <label class="field"><span>Meta</span><input id="gn" value="${esc(g.name)}" placeholder="Ej. Viaje"></label>
    <div class="row2"><label class="field"><span>Costo estimado</span><input id="gc" inputmode="decimal" value="${g.cost}"></label><label class="field"><span>Fecha</span><input id="gd" type="date" value="${esc(g.date)}"></label></div>
    ${isNew ? '' : `<div class="kv"><span>Apartado</span>${M(g.saved || 0)}</div>
    <label class="field" style="margin-top:14px"><span>Apartar de tu ahorro personal (sin asignar: ${esc(fmt(free))})</span><input id="ga" inputmode="decimal" placeholder="Monto, negativo para liberar"></label>`}
    <p class="small">Apartar no mueve dinero: etiqueta parte de tu ahorro personal para esta meta. Para ahorrar más, transfiere de tu cuenta a tu cuenta de ahorro.</p>
    <p class="err" id="ge"></p>
    <div class="btns"><button class="btn" id="gs">Guardar</button>${isNew ? '' : '<button class="btn danger" id="gx">Eliminar meta</button>'}</div>`, sh => {
    $('#gs', sh).onclick = () => {
      const x = { name: $('#gn', sh).value.trim(), cost: num($('#gc', sh).value), date: $('#gd', sh).value };
      if (!x.name || !(x.cost > 0) || !x.date) return $('#ge', sh).textContent = 'Completa nombre, costo y fecha.';
      if (isNew) S.goals.push({ ...x, id: uid(), saved: 0, created: todayStr(), upd: Date.now() });
      else {
        const t = S.goals.find(y => y.id === g.id); Object.assign(t, x, { upd: Date.now() });
        const a = num($('#ga', sh).value);
        if (a) { if (a > free + 0.01) return $('#ge', sh).textContent = `Solo tienes ${fmt(free)} sin asignar.`; t.saved = Math.max(0, r2((t.saved || 0) + a)); }
      }
      closeSheet(); rerender();
    };
    const d = $('#gx', sh); if (d) d.onclick = () => { const t = S.goals.find(y => y.id === g.id); t.del = true; t.upd = Date.now(); closeSheet(); rerender(); };
  });
}

// ================= ASISTENTE =================
function vAsk() {
  const sugg = ['¿Cómo voy este mes?', '¿Cuánto puedo gastar este fin de semana?', '¿En qué se me está yendo el dinero?', '¿Me puedo comprar unos tenis de 4,500?', '¿Cómo van mis inversiones?'];
  return `<h1 class="title" style="margin-top:16px">Asistente</h1>
  <p class="lbl" style="margin-bottom:16px">Responde con tus números reales y registra movimientos. Funciona sin IA: no gasta nada.</p>
  <div class="chat" id="chat">${ui.chat.map(m => m.me ? `<div class="msg me">${esc(m.text)}</div>` : `<div class="msg bot"${m.ve ? '' : ' data-res="Respuesta oculta. Muestra las cantidades para leerla."'}>${m.html}</div>`).join('') || `<div class="chips" style="flex-wrap:wrap">${sugg.map(s => `<button class="chip" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}</div>
  <form class="composer" id="cf"><input id="ci" placeholder="Pregunta o escribe un gasto" autocomplete="off" enterkeyhint="send" aria-label="Mensaje"><button aria-label="Enviar"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>`;
}
function bAsk(v) {
  const send = text => {
    if (!text.trim()) return;
    ui.chat.push({ me: true, text });
    const a = answer(S, text);
    if (a) ui.chat.push({ html: `<b>${esc(a.title)}</b>${a.lines.length ? `<ul>${a.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}` });
    else {
      const p = parse(S, text);
      if (p.amt > 0 && !/\?/.test(text)) {
        const id = uid(); ui.pending ||= {}; ui.pending[id] = { text, p };
        ui.chat.push({ ve: true, html: `<b>¿Registro esto?</b>${esc(KIND_LABEL[p.kind])} de ${esc(fmt(p.amt))}${p.cat ? ' · ' + esc(p.cat) : ''}${p.acc ? ' · ' + esc(accName(p.acc)) : ''}${p.to ? ' → ' + esc(accName(p.to)) : ''}<div class="chips" style="margin-top:10px"><button class="chip" data-ok="${id}">Registrar</button><button class="chip" data-ed="${id}">Revisar</button></div>` });
      } else ui.chat.push({ ve: true, html: `<b>Esa pregunta necesita el asistente con IA</b>Por ahora puedo decirte cómo vas este mes, cuánto puedes gastar, en qué se te va el dinero, si te alcanza para una compra (con el precio) y cómo va tu capital. También registro movimientos como "gasté 350 en comida".` });
    }
    ui.chat = ui.chat.slice(-40);
    render(); setTimeout(() => { scrollTo(0, document.body.scrollHeight); $('#ci')?.focus(); }, 30);
  };
  $('#cf', v).onsubmit = e => { e.preventDefault(); const i = $('#ci', v); send(i.value); };
  $$('[data-s]', v).forEach(b => b.onclick = () => send(b.dataset.s));
  $$('[data-ok]', v).forEach(b => b.onclick = () => {
    const { p, text } = ui.pending[b.dataset.ok]; const x = { ...p }; delete x.confidence;
    if (x.kind === 'transfer' && !x.sub) x.sub = suggestSub(x.acc, x.to);
    const errs = C.validateTx(S, x);
    if (errs.length) return txSheet(null, text);
    const t = C.addTx(S, x); if (x.kind === 'gasto') learn(S, text, x.cat, x.acc);
    ui.chat.push({ ve: true, html: `Listo, registrado. Te quedan ${esc(fmt(C.available(S).now))} disponibles.` });
    delete ui.pending[b.dataset.ok]; rerender(); toast('Guardado', () => { C.deleteTx(S, t.id); rerender(); });
  });
  $$('[data-ed]', v).forEach(b => b.onclick = () => txSheet(null, ui.pending[b.dataset.ed].text));
}

// ================= CONFIGURACIÓN INICIAL =================
const W = {
  step: 0,
  accs: [
    { key: 'deb', name: 'Cuenta de débito', inst: '', type: 'debito', block: 'cotidiano', on: true, bal: '', hint: 'Tu cuenta principal para el día a día.' },
    { key: 'tdc', name: 'Tarjeta de crédito', inst: '', type: 'credito', block: 'cotidiano', on: true, bal: '', cutDay: '', payDay: '', hint: 'Escribe lo que debes hoy (compras sin pagar).' },
    { key: 'caj', name: 'Ahorro con rendimiento', inst: '', type: 'ahorro', block: 'patrimonio', on: true, bal: '', cap: '', rate: '', hint: 'Capital patrimonial con rendimiento diario. La tasa la ves en la app de tu banco.' },
    { key: 'inv', name: 'Casa de bolsa', inst: '', type: 'inversion', block: 'patrimonio', on: true, bal: '', hint: 'Solo el efectivo sin invertir. Tus acciones van en el paso 3.' },
    { key: 'aho', name: 'Ahorro personal', inst: '', type: 'ahorro', block: 'ahorro', on: false, bal: '', hint: 'Para metas, viajes y compras grandes.' },
    { key: 'efe', name: 'Efectivo', inst: '', type: 'efectivo', block: 'cotidiano', on: true, bal: '', hint: '' },
    { key: 'ban', name: 'Otra cuenta bancaria', inst: '', type: 'debito', block: 'cotidiano', on: false, bal: '', hint: 'Opcional.' },
    { key: 'fuel', name: 'Negocio propio', inst: '', type: 'negocio', block: 'negocio', on: false, bal: '', hint: 'Lo que has aportado o prestado a tu negocio (opcional). Queda aparte de tu capital.' }
  ],
  inc: { sal: '', salFreq: 'monthly', salDay: '', mom: '', momDay: '', acc: 'deb' },
  pos: [{ tk: '', name: '', cls: 'etf', qty: '', avg: '', price: '' }],
  fixed: [{ name: 'Gimnasio', cat: 'Gimnasio', amt: '', day: '', on: true }, { name: 'Celular', cat: 'Celular', amt: '', day: '', on: false }],
  defAcc: 'tdc', target: ''
};
function renderSetup() {
  const v = $('#view');
  const steps = [stWelcome, stAccounts, stIncome, stPositions, stFixed, stFinish];
  v.innerHTML = `<div class="setup">${steps[W.step]()}</div>`;
  bindSetup(v);
  scrollTo(0, 0);
}
const stepHead = (n, t, lead) => `<div class="stepn">Paso ${n} de 5</div><h1 class="title">${t}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}`;
const nav = (next = 'Continuar', skip = true) => `<div class="stickybar"><button class="btn" data-next>${next}</button>${W.step > 0 ? `<div class="row2"><button class="btn sec2" data-back>Atrás</button>${skip ? '<button class="btn sec2" data-skip>Completar después</button>' : '<span></span>'}</div>` : ''}</div>`;
function stWelcome() {
  return `<h1 class="title" style="font-size:40px;margin-top:24px">Tus finanzas,<br>claras.</h1>
  <p class="lead">Vamos a configurar lo básico en unos minutos. Lo que no sepas ahora lo puedes completar después.</p>
  <p class="lead" style="margin-bottom:6px">Tu dinero se organiza en tres bloques:</p>
  <div class="blocks"><div><b>Dinero cotidiano</b><span class="lbl">Tus ingresos del día a día. Es lo que usas para vivir.</span></div>
  <div><b>Ahorro personal</b><span class="lbl">Lo que apartas para metas e imprevistos.</span></div>
  <div><b>Capital patrimonial</b><span class="lbl">Tus inversiones y ahorro de largo plazo. Existe para generar más dinero y nunca cuenta para tus gastos.</span></div></div>
  <p class="small">No pido contraseñas bancarias ni me conecto a tus bancos.</p>
  ${nav('Empezar')}
  <button class="btn sec2" id="haveSync" style="margin-top:-4px">Ya uso la app en otro dispositivo</button>
  <label class="btn sec2" style="display:grid;place-items:center;margin-top:8px">Abrir un respaldo<input type="file" id="rs" accept=".json,application/json" hidden></label>
  ${snapList().length ? `<button class="btn sec2" id="welSnaps" style="margin-top:8px">Recuperar una copia automática (${snapList().length})</button>` : ''}`;
}
function stAccounts() {
  return stepHead(1, 'Tus cuentas', 'Escribe el saldo exacto que ves hoy en cada app. Si no lo tienes a la mano, déjalo vacío.') +
    W.accs.map((a, i) => `<div class="acc-set"><div class="hd"><div><b>${esc(a.name)}</b><span>${esc(BLOCKS[a.block])}${a.hint ? ' · ' + esc(a.hint) : ''}</span></div><input type="checkbox" class="sw" data-on="${i}" ${a.on ? 'checked' : ''} aria-label="Usar ${esc(a.name)}"></div>
    <div ${a.on ? '' : 'hidden'}>
      <input data-nm="${i}" value="${esc(a.name)}" placeholder="Nombre de la cuenta" aria-label="Nombre de ${esc(a.name)}" style="margin-bottom:10px">
      <input data-bal="${i}" inputmode="decimal" placeholder="${a.type === 'credito' ? 'Saldo por pagar' : a.type === 'negocio' ? 'Capital aportado' : 'Saldo'}" value="${esc(a.bal)}" aria-label="Saldo de ${esc(a.name)}">
      ${a.type === 'credito' ? `<div class="row2" style="margin-top:10px"><input data-cut="${i}" inputmode="numeric" placeholder="Día de corte" value="${esc(a.cutDay)}"><input data-pay="${i}" inputmode="numeric" placeholder="Día límite de pago" value="${esc(a.payDay)}"></div>` : ''}
      ${a.key === 'caj' ? `<input data-cap="${i}" inputmode="decimal" placeholder="De ese saldo, capital que aportaste (si lo sabes)" value="${esc(a.cap)}" style="margin-top:10px"><input data-rate="${i}" inputmode="decimal" placeholder="Tasa anual %" value="${esc(a.rate)}" style="margin-top:10px">` : ''}
    </div></div>`).join('') +
    `<p class="small" style="margin-top:12px">Las cuentas bancarias de tu negocio no se agregan: el negocio lleva sus finanzas aparte.</p>` + nav('Continuar', false);
}
function stIncome() {
  const i = W.inc;
  return stepHead(2, 'Tus ingresos', 'Con las fechas reales calculo cuánto te falta recibir cada mes, incluso los meses con cinco depósitos.') + `
  <div class="acc-set"><div class="hd"><div><b>Sueldo de prácticas</b></div></div>
    <div class="row2"><label class="field"><span>Monto</span><input id="sal" inputmode="decimal" value="${esc(i.sal)}"></label><label class="field"><span>Frecuencia</span><select id="salF"><option value="monthly" ${i.salFreq === 'monthly' ? 'selected' : ''}>Mensual</option><option value="biweekly" ${i.salFreq === 'biweekly' ? 'selected' : ''}>Quincenal</option></select></label></div>
    <label class="field" id="salDW"><span>¿Qué día te llega?</span><input id="salD" inputmode="numeric" placeholder="Ej. 30" value="${esc(i.salDay)}"></label>
    <p class="small" id="salH"></p></div>
  <div class="acc-set"><div class="hd"><div><b>Apoyo familiar</b></div></div>
    <div class="row2"><label class="field"><span>Cada semana</span><input id="mom" inputmode="decimal" value="${esc(i.mom)}"></label><label class="field"><span>¿Qué día?</span><select id="momD"><option value="">Elige</option>${DAYS.map((d, k) => `<option value="${k}" ${String(i.momDay) === String(k) ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div></div>
  <label class="field"><span>Cuenta donde los recibes</span><select id="incA">${W.accs.filter(a => a.on && a.type === 'debito').map(a => `<option value="${a.key}" ${i.acc === a.key ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
  ${nav()}`;
}
function stPositions() {
  return stepHead(3, 'Tus inversiones', 'Copia lo que ves en tu casa de bolsa por cada posición. En el SIC los precios suelen aparecer en pesos.') +
    W.pos.map((p, i) => `<div class="acc-set"><div class="row2"><label class="field"><span>Ticker</span><input data-ptk="${i}" value="${esc(p.tk)}" autocapitalize="characters"></label><label class="field"><span>Títulos</span><input data-pq="${i}" inputmode="decimal" value="${esc(p.qty)}"></label></div>
    <div class="row2"><label class="field"><span>Costo promedio por título (si lo sabes)</span><input data-pa="${i}" inputmode="decimal" value="${esc(p.avg)}" placeholder="MXN"></label><label class="field"><span>Precio actual</span><input data-pp="${i}" inputmode="decimal" value="${esc(p.price)}" placeholder="MXN"></label></div></div>`).join('') +
    `<button class="link" id="addPos">Agregar otra posición</button>
    <p class="small">Estas posiciones no descuentan dinero de tu casa de bolsa: el efectivo sin invertir se captura aparte en el paso 1. Si no sabes el costo promedio, déjalo vacío: tu rendimiento histórico quedará pendiente y podrás agregarlo después en Inversiones.</p>` + nav();
}
function stFixed() {
  return stepHead(4, 'Gastos fijos', 'Lo que pagas cada mes sin falta. Así el disponible ya los descuenta antes de que lleguen.') +
    W.fixed.map((f, i) => `<div class="acc-set"><div class="hd"><div><b>${i > 1 ? `<input data-fn="${i}" value="${esc(f.name)}" placeholder="Nombre" style="min-height:40px">` : esc(f.name)}</b>${f.cat === 'Celular' ? '<span>¿Lo pagas tú?</span>' : ''}</div><input type="checkbox" class="sw" data-fon="${i}" ${f.on ? 'checked' : ''} aria-label="Activar ${esc(f.name)}"></div>
    <div class="row2" ${f.on ? '' : 'hidden'}><input data-fa="${i}" inputmode="decimal" placeholder="Monto al mes" value="${esc(f.amt)}"><input data-fd="${i}" inputmode="numeric" placeholder="Día de cobro" value="${esc(f.day)}"></div></div>`).join('') +
    `<button class="link" id="addFix">Agregar suscripción u otro gasto fijo</button>` + nav();
}
function stFinish() {
  return stepHead(5, 'Últimos detalles') + `
  <label class="field"><span>¿Con qué pagas normalmente?</span><select id="defA">${W.accs.filter(a => a.on && ['debito', 'credito', 'efectivo'].includes(a.type)).map(a => `<option value="${a.key}" ${W.defAcc === a.key ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
  <label class="field"><span>¿Cuánto quieres ahorrar o invertir al mes?</span><input id="tgt" inputmode="decimal" placeholder="Aún no lo sé" value="${esc(W.target)}"></label>
  <p class="small">Si no lo sabes, déjalo vacío. Después de unas semanas de registros te sugeriré una cantidad. Las primeras recomendaciones serán provisionales.</p>
  ${nav('Listo, empezar', false)}`;
}
function readSetup(v) {
  $$('[data-bal]', v).forEach(i => W.accs[i.dataset.bal].bal = i.value);
  $$('[data-cut]', v).forEach(i => W.accs[i.dataset.cut].cutDay = i.value);
  $$('[data-pay]', v).forEach(i => W.accs[i.dataset.pay].payDay = i.value);
  $$('[data-rate]', v).forEach(i => W.accs[i.dataset.rate].rate = i.value);
  $$('[data-nm]', v).forEach(i => { if (i.value.trim()) W.accs[i.dataset.nm].name = i.value.trim().slice(0, 40); });
  $$('[data-cap]', v).forEach(i => W.accs[i.dataset.cap].cap = i.value);
  if ($('#sal', v)) Object.assign(W.inc, { sal: $('#sal', v).value, salFreq: $('#salF', v).value, salDay: $('#salD', v).value, mom: $('#mom', v).value, momDay: $('#momD', v).value, acc: $('#incA', v)?.value || W.inc.acc });
  $$('[data-ptk]', v).forEach(i => { const k = +i.dataset.ptk; Object.assign(W.pos[k], { tk: i.value.trim().toUpperCase(), qty: $(`[data-pq="${k}"]`, v).value, avg: $(`[data-pa="${k}"]`, v).value, price: $(`[data-pp="${k}"]`, v).value }); });
  $$('[data-fa]', v).forEach(i => { const k = +i.dataset.fa; Object.assign(W.fixed[k], { amt: i.value, day: $(`[data-fd="${k}"]`, v).value }); const n = $(`[data-fn="${k}"]`, v); if (n) W.fixed[k].name = n.value; });
  if ($('#defA', v)) W.defAcc = $('#defA', v).value;
  if ($('#tgt', v)) W.target = $('#tgt', v).value;
}
function bindSetup(v) {
  $$('[data-on]', v).forEach(c => c.onchange = () => { readSetup(v); W.accs[c.dataset.on].on = c.checked; renderSetup(); });
  $$('[data-fon]', v).forEach(c => c.onchange = () => { readSetup(v); W.fixed[c.dataset.fon].on = c.checked; renderSetup(); });
  const hs = $('#haveSync', v); if (hs) hs.onclick = syncSheet;
  const rs = $('#rs', v); if (rs) rs.onchange = pickBackup;
  const ws = $('#welSnaps', v); if (ws) ws.onclick = snapsSheet;
  const ap = $('#addPos', v); if (ap) ap.onclick = () => { readSetup(v); W.pos.push({ tk: '', cls: 'accion', qty: '', avg: '', price: '' }); renderSetup(); };
  const af = $('#addFix', v); if (af) af.onclick = () => { readSetup(v); W.fixed.push({ name: '', cat: 'Suscripciones', amt: '', day: '', on: true }); renderSetup(); };
  const sf = $('#salF', v); if (sf) { const u = () => { $('#salDW', v).hidden = sf.value === 'biweekly'; $('#salH', v).textContent = sf.value === 'biweekly' ? 'Se espera el día 15 y el último de cada mes.' : ''; }; sf.onchange = u; u(); }
  const nx = $('[data-next]', v); if (nx) nx.onclick = () => { readSetup(v); if (W.step === 5) return finishSetup(); W.step++; renderSetup(); };
  const bk = $('[data-back]', v); if (bk) bk.onclick = () => { readSetup(v); W.step--; renderSetup(); };
  const sk = $('[data-skip]', v); if (sk) sk.onclick = () => { readSetup(v); if (W.step === 2) Object.assign(W.inc, { salDay: '', momDay: '', _skip: true }); if (W.step === 3) W.pos.forEach(p => p.qty = ''); if (W.step === 4) W.fixed.forEach(f => f.on = false); W.step++; renderSetup(); };
}
function finishSetup() {
  const s = C.emptyState(); const d = todayStr();
  s.created = d;
  const ids = {};
  for (const a of W.accs.filter(a => a.on)) {
    const id = uid(); ids[a.key] = id;
    const x = { id, name: a.name, inst: a.inst, type: a.type, block: a.block };
    if (a.hidden) x.hidden = true;
    if (a.type === 'credito') { x.cutDay = num(a.cutDay); x.payDay = num(a.payDay); }
    if (a.key === 'caj' && num(a.rate)) { x.rate = num(a.rate); x.rateDate = d; }
    s.accounts.push(x);
    let b = num(a.bal);
    const hasPos = a.key === 'inv' && W.pos.some(p => num(p.qty) > 0);
    if (b == null && !hasPos) { if (a.type !== 'negocio') x.needsBal = true; continue; }
    b = b || 0;
    if (a.type === 'credito') b = -Math.abs(b);
    const cap = a.key === 'caj' ? num(a.cap) : null;
    if (cap != null && cap >= 0 && cap < b) {
      x.capKnown = true;
      // Saldo de la cuenta de ahorro = capital aportado + rendimientos acumulados (ninguno es ingreso del mes)
      if (cap) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: id, amt: cap, date: d, desc: 'Saldo inicial (capital)' });
      C.addTx(s, { kind: 'ajuste', sub: 'inicial_rend', acc: id, amt: r2(b - cap), date: d, desc: 'Rendimientos acumulados antes de usar la app' });
    } else {
      if (b) C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: id, amt: b, date: d, desc: a.key === 'inv' ? 'Efectivo disponible inicial' : 'Saldo inicial' });
      if ((a.key === 'caj' || a.key === 'inv') && b && x.block === 'patrimonio') x.capUnknown = true;
    }
  }
  if (ids.inv) for (const p of W.pos) {
    const q = num(p.qty), avg = num(p.avg), price = num(p.price);
    if (!(q > 0) || !p.tk || !(avg > 0 || price > 0)) continue;
    const x = { kind: 'posicion', ticker: p.tk, qty: q, amt: 0, acc: ids.inv, date: d, desc: 'Posición inicial' };
    if (avg > 0) x.cost = r2(q * avg);
    if (price > 0) x.valIni = r2(q * price);
    C.addTx(s, x);
    s.assets[p.tk] = { name: p.name || p.tk, cls: p.cls || 'accion', cur: 'MXN', market: 'SIC' };
    if (price > 0) s.prices[p.tk] = { price, cur: 'MXN', date: d };
  }
  const incAcc = ids[W.inc.acc] || ids.deb;
  if (num(W.inc.sal) > 0 && (W.inc.salFreq === 'biweekly' || num(W.inc.salDay))) s.recurring.push({ id: uid(), name: 'Sueldo', kind: 'ingreso', cat: 'Sueldo', amt: W.inc.salFreq === 'biweekly' ? r2(num(W.inc.sal) / 2) : num(W.inc.sal), acc: incAcc, freq: W.inc.salFreq, day: num(W.inc.salDay) || 15, active: true, start: d });
  if (num(W.inc.mom) > 0 && W.inc.momDay !== '') s.recurring.push({ id: uid(), name: 'Apoyo familiar', kind: 'ingreso', cat: 'Apoyo familiar', amt: num(W.inc.mom), acc: incAcc, freq: 'weekly', day: +W.inc.momDay, active: true, start: d });
  for (const f of W.fixed.filter(f => f.on && num(f.amt) > 0 && f.name)) s.recurring.push({ id: uid(), name: f.name, kind: 'gasto', cat: f.cat, amt: num(f.amt), acc: ids[W.defAcc] || ids.tdc || ids.deb, freq: 'monthly', day: num(f.day) || 1, active: true, start: d });
  s.settings.defaultAcc = ids[W.defAcc] || ids.deb;
  s.settings.savingsTarget = num(W.target) > 0 ? num(W.target) : null;
  s.setupDone = true;
  s.resetAt = S?.resetAt || 0; // conserva la marca de un borrado previo para que la nueva configuración no se pierda al sincronizar
  if (S?.wealth?.cfg?.wiped) s.wealth.cfg.wiped = S.wealth.cfg.wiped;
  S = s; save();
  try { navigator.storage?.persist?.(); } catch (e) { /* opcional */ }
  location.hash = 'inicio'; render();
  toast('Todo listo');
}

// ================= Bloqueo y cifrado =================
const LOCK_OPTS = [[0, 'al salir de la app'], [1, 'tras 1 minuto'], [5, 'tras 5 minutos'], [15, 'tras 15 minutos'], [60, 'tras 1 hora']];
const bizName = () => S?.accounts.find(a => a.type === 'negocio' && !a.archived)?.name || 'tu negocio';
const lockLabel = m => (LOCK_OPTS.find(o => o[0] === m) || LOCK_OPTS[1])[1];
const gateShell = html => { closeSheet(); $('#tabs').hidden = true; $('#fab').hidden = true; document.body.classList.remove('priv'); $('#view').innerHTML = `<div class="gate">${html}</div>`; return $('#view'); };
function showGate() { VAULT = readVault(); return VAULT ? showLock() : showProtect(); }

// Primera vez (o datos de una versión anterior): crear contraseña y cifrar
function showProtect() {
  const legacy = hasLegacy();
  const v = gateShell(`<h1 class="title" style="font-size:34px;margin-top:24px">Protege tus datos</h1>
    <p class="lead">${legacy ? 'Vamos a cifrar la información que ya tienes en este dispositivo. Antes de borrar la versión sin cifrar comprobaré que se pueda leer.' : 'Crea una contraseña para cifrar tu información en este dispositivo.'} Después podrás abrir la app con Face ID.</p>
    <label class="field"><span>Contraseña (mínimo 10 caracteres)</span><input id="gp" type="password" autocomplete="new-password"></label>
    <label class="field"><span>Repítela</span><input id="gp2" type="password" autocomplete="new-password"></label>
    <p class="note warn">Si olvidas la contraseña y no tienes Face ID, ni respaldo, ni sincronización, tus datos de este dispositivo no se pueden recuperar. Nadie, ni yo, puede abrirlos sin ella. Guárdala en tu gestor de contraseñas.</p>
    <p class="err" id="ge"></p>
    <div class="btns"><button class="btn" id="gok">Cifrar y continuar</button></div>`);
  $('#gok', v).onclick = async () => {
    const pw = $('#gp', v).value, pw2 = $('#gp2', v).value, er = $('#ge', v);
    if (pw.length < 10) return er.textContent = 'Usa al menos 10 caracteres.';
    if (pw !== pw2) return er.textContent = 'Las contraseñas no coinciden.';
    $('#gok', v).disabled = true; $('#gok', v).textContent = 'Cifrando…';
    try { await migrateToVault(pw); } catch (e) { $('#gok', v).disabled = false; $('#gok', v).textContent = 'Cifrar y continuar'; return er.textContent = 'No se pudo cifrar: ' + e.message + ' Tus datos siguen intactos.'; }
    toast(legacy ? 'Listo: tus datos están cifrados' : 'Contraseña creada');
    if (window.PublicKeyCredential) setTimeout(() => secSheet(true), 400);
  };
}
// Migración segura: cifra, vuelve a leer y compara; solo entonces borra lo que estaba sin cifrar
async function migrateToVault(pw) {
  const raw = { state: localStorage.getItem(KEY), sync: localStorage.getItem(SKEY), snaps: localStorage.getItem(SNAP) };
  const state = raw.state ? migrate(JSON.parse(raw.state)) : C.emptyState();
  const cfg = raw.sync ? JSON.parse(raw.sync) : null;
  const snaps = raw.snaps ? JSON.parse(raw.snaps) : [];
  const { vault, dek } = await V.createVault(pw);
  const boxes = [[VDATA, 'state', state], [VSYNC, 'sync', cfg], [VSNAP, 'snaps', snaps]];
  try {
    for (const [k, n, val] of boxes) localStorage.setItem(k, JSON.stringify(await V.encryptJSON(dek, JSON.stringify(val), n)));
    localStorage.setItem(VKEY, JSON.stringify(vault));
    // Verificación desde cero: leer la bóveda guardada, desbloquear con la contraseña y comparar
    const dek2 = await V.unlockWithSecret(JSON.parse(localStorage.getItem(VKEY)), pw);
    for (const [k, n, val] of boxes) if (JSON.stringify(await readBox(dek2, k, n)) !== JSON.stringify(val)) throw new Error('La verificación no coincidió.');
  } catch (e) { [VKEY, VDATA, VSYNC, VSNAP].forEach(k => localStorage.removeItem(k)); throw e; }
  [KEY, SKEY, SNAP].forEach(k => localStorage.removeItem(k));
  VAULT = vault;
  await openVault(dek);
}
async function openVault(dek) {
  await wq; // que termine de guardarse lo último antes de volver a leer
  lastRaw = localStorage.getItem(VDATA); epoch = localStorage.getItem(VEPOCH);
  const st = await readBox(dek, VDATA, 'state');
  CFG = await readBox(dek, VSYNC, 'sync');
  SNAPS = (await readBox(dek, VSNAP, 'snaps')) || [];
  DEK = dek;
  S = migrate(st || C.emptyState()); prevJSON = JSON.stringify(S);
  // Primer uso de una versión nueva: se guarda una copia tal como estaban los datos, antes de tocar nada
  if (S.setupDone && localStorage.getItem('mf-version') !== VERSION) { snapshot('Antes de usar la versión ' + VERSION); localStorage.setItem('mf-version', VERSION); }
  if (S.setupDone) G.track(S, true); // la inflación que ya tenías queda como punto de partida del historial
  lastAct = Date.now(); hiddenAt = 0;
  route(); scheduleSync(200);
}
function lock(autoFace = false) {
  if (!DEK) return;
  clearTimeout(syncT); clearTimeout(saveT);
  // Las escrituras pendientes terminan solas: ya llevan su llave
  DEK = null; S = null; CFG = null; SNAPS = []; prevJSON = null;
  showLock(autoFace); // Face ID solo se ofrece solo al volver a la app, no por inactividad
}

// Pantalla de bloqueo: Face ID si está configurado, contraseña siempre disponible
function showLock(auto = true) {
  const prf = V.hasWrap(VAULT, 'prf'), pin = V.hasWrap(VAULT, 'pin');
  const v = gateShell(`<h1 class="title" style="font-size:34px;margin-top:40px">Mis finanzas</h1>
    <p class="lead">Tus datos están cifrados en este dispositivo.</p>
    ${prf ? '<div class="btns"><button class="btn" id="lf">Desbloquear con Face ID</button></div>' : ''}
    ${pin ? `<label class="field"><span>PIN</span><input id="lpin" type="password" inputmode="numeric" autocomplete="off"></label>` : ''}
    <details class="more" ${prf || pin ? '' : 'open'}><summary>Usar contraseña</summary>
      <label class="field"><span>Contraseña</span><input id="lp" type="password" autocomplete="current-password"></label>
      <div class="btns"><button class="btn ${prf || pin ? 'sec2' : ''}" id="lok">Desbloquear</button></div></details>
    <p class="err" id="le"></p>
    <details class="more"><summary>¿Olvidaste tu contraseña?</summary>
      <p class="small">Sin la contraseña o Face ID no se pueden leer los datos de este dispositivo. Opciones: restaurar un respaldo cifrado (necesitas su contraseña) o, si usas sincronización, empezar de cero aquí y conectarte de nuevo con tu contraseña de sincronización: tus datos regresan desde GitHub.</p>
      <div class="btns"><button class="btn danger" id="lreset">Empezar de cero en este dispositivo</button></div></details>`);
  const er = $('#le', v);
  const go = async (fn, btn) => { if (btn) btn.disabled = true; er.textContent = ''; try { await openVault(await fn()); } catch (e) { er.textContent = e.code === 'bad' || e.name === 'NotAllowedError' ? (e.name === 'NotAllowedError' ? 'Face ID se canceló o no está disponible. Usa tu contraseña.' : e.message) : 'No se pudo desbloquear: ' + e.message; if (btn) btn.disabled = false; } };
  const lok = $('#lok', v);
  lok.onclick = () => go(() => V.unlockWithSecret(VAULT, $('#lp', v).value, 'pass'), lok);
  $('#lp', v).onkeydown = e => { if (e.key === 'Enter') lok.click(); };
  const lp = $('#lpin', v);
  if (lp) lp.onkeydown = e => { if (e.key !== 'Enter') return; go(async () => {
    try { const d = await V.unlockWithSecret(VAULT, lp.value, 'pin'); VAULT.pinFails = 0; saveVault(); return d; }
    catch (x) { VAULT.pinFails = (VAULT.pinFails || 0) + 1; if (VAULT.pinFails >= 5) { V.removeWrap(VAULT, 'pin'); VAULT.pinFails = 0; saveVault(); setTimeout(() => showLock(false), 50); throw new V.BadSecret('Demasiados intentos: el PIN se desactivó. Usa tu contraseña.'); } saveVault(); throw new V.BadSecret(`PIN incorrecto (${5 - VAULT.pinFails} intentos restantes).`); }
  }); };
  const lf = $('#lf', v);
  if (lf) { lf.onclick = () => go(faceUnlock, lf); if (auto) setTimeout(() => lf.click(), 250); }
  $('#lreset', v).onclick = () => openSheet('Empezar de cero', `<p>Se borrarán los datos cifrados de <b>este dispositivo</b>. No se borra nada en GitHub ni en tus respaldos. Escribe <b>BORRAR</b> para confirmar.</p><label class="field" style="margin-top:12px"><input id="rc" autocomplete="off"></label><div class="btns"><button class="btn danger" id="rk">Borrar este dispositivo</button></div>`, sh => {
    $('#rk', sh).onclick = () => { if ($('#rc', sh).value.trim().toUpperCase() !== 'BORRAR') return; newEpoch(); [VKEY, VDATA, VSYNC, VSNAP].forEach(k => localStorage.removeItem(k)); VAULT = null; closeSheet(); showProtect(); };
  });
}

// ---- Face ID (passkey con extensión PRF) ----
const prfOf = a => { const r = a?.getClientExtensionResults?.()?.prf?.results?.first; return r ? new Uint8Array(r) : null; };
async function prfGet(credId, prfSalt) {
  const a = await navigator.credentials.get({ publicKey: { challenge: V.rand(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: V.unb64(credId) }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: V.unb64(prfSalt) } } } } });
  const sec = prfOf(a);
  if (!sec) throw Object.assign(new Error('Este dispositivo no entregó la llave de Face ID.'), { code: 'unsupported' });
  return sec;
}
async function faceUnlock() { const w = VAULT.wraps.find(x => x.type === 'prf'); return V.unlockWithPrf(VAULT, await prfGet(w.credId, w.prfSalt)); }
async function enableFaceId() {
  if (!window.PublicKeyCredential || !navigator.credentials?.create) throw Object.assign(new Error('Este navegador no permite passkeys.'), { code: 'unsupported' });
  const prfSalt = V.rand(32);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Mis finanzas', id: location.hostname }, user: { id: V.rand(16), name: 'Mis finanzas', displayName: 'Mis finanzas' },
    challenge: V.rand(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, timeout: 60000,
    extensions: { prf: { eval: { first: prfSalt } } } } });
  const ext = cred.getClientExtensionResults?.() || {};
  if (!ext.prf || ext.prf.enabled === false) throw Object.assign(new Error('Tu dispositivo creó la passkey pero no permite usarla para descifrar (falta soporte PRF).'), { code: 'unsupported' });
  const credId = V.b64(cred.rawId);
  const sec = prfOf(cred) || await prfGet(credId, V.b64(prfSalt));
  await V.addPrfWrap(VAULT, DEK, sec, credId, V.b64(prfSalt));
  saveVault();
}

function secSheet(first = false) {
  const prf = V.hasWrap(VAULT, 'prf'), pin = V.hasWrap(VAULT, 'pin');
  openSheet('Seguridad y bloqueo', `
    ${first ? '<p class="lbl">Tus datos ya están cifrados. Activa Face ID para no escribir la contraseña cada vez.</p>' : ''}
    <div class="kv"><span>Cifrado en este dispositivo</span><b>AES-256 activo</b></div>
    <div class="sec" style="margin-top:10px"><h2 style="font-size:17px">Face ID</h2>
      <p class="small">${prf ? 'Activo. La contraseña sigue funcionando si Face ID falla.' : 'Usa una passkey de tu iPhone. Requiere iOS 18 o posterior. Si tu equipo no lo permite, te lo diré y puedes usar un PIN.'}</p>
      <div class="btns"><button class="btn ${prf ? 'sec2' : ''}" id="sfid">${prf ? 'Desactivar Face ID' : 'Activar Face ID'}</button></div><p class="small" id="sfr"></p></div>
    <label class="field"><span>Bloquear automáticamente</span><select id="slk">${LOCK_OPTS.map(([m, l]) => `<option value="${m}" ${VAULT.lockAfter === m ? 'selected' : ''}>${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}</select></label>
    <div class="btns"><button class="btn" id="snow">Bloquear ahora</button></div>
    <details class="more"><summary>PIN (alternativa si no hay Face ID)</summary>
      <p class="small">Un PIN es más cómodo pero más débil: alguien que copie los datos cifrados de tu dispositivo podría adivinarlo con tiempo. Úsalo solo si Face ID no funciona en tu equipo. Tras 5 intentos fallidos se desactiva.</p>
      ${pin ? '<div class="btns"><button class="btn sec2" id="spinx">Quitar PIN</button></div>' : `<label class="field"><span>PIN nuevo (6 dígitos o más)</span><input id="spin" type="password" inputmode="numeric" autocomplete="off"></label><div class="btns"><button class="btn sec2" id="spinok">Guardar PIN</button></div>`}</details>
    <details class="more"><summary>Cambiar contraseña</summary>
      <label class="field"><span>Contraseña actual</span><input id="sp0" type="password" autocomplete="current-password"></label>
      <label class="field"><span>Nueva (mínimo 10)</span><input id="sp1" type="password" autocomplete="new-password"></label>
      <label class="field"><span>Repítela</span><input id="sp2" type="password" autocomplete="new-password"></label>
      <div class="btns"><button class="btn sec2" id="spok">Cambiar contraseña</button></div></details>
    <details class="more"><summary>Quitar el cifrado (solo para regresar a la versión anterior)</summary>
      <p class="small">Vuelve a guardar tus datos sin cifrar en este dispositivo, para poder usar la versión 1.6. No lo hagas si no vas a regresar de versión.</p>
      <label class="field"><span>Contraseña</span><input id="sx0" type="password" autocomplete="current-password"></label>
      <div class="btns"><button class="btn danger" id="sxok">Quitar el cifrado</button></div></details>
    <p class="err" id="se2"></p>`, sh => {
    const er = $('#se2', sh), done = m => { closeSheet(); toast(m); rerenderQuiet(); };
    $('#sfid', sh).onclick = async () => {
      if (prf) { V.removeWrap(VAULT, 'prf'); saveVault(); return done('Face ID desactivado'); }
      $('#sfid', sh).disabled = true; $('#sfr', sh).textContent = 'Sigue las instrucciones de tu iPhone…';
      try { await enableFaceId(); done('Face ID activado'); }
      catch (e) { $('#sfid', sh).disabled = false; $('#sfr', sh).innerHTML = `<span class="neg">${esc(e.name === 'NotAllowedError' ? 'Se canceló o no se permitió.' : e.message)}</span>${e.code === 'unsupported' ? ' Puedes usar un PIN (abajo) o la contraseña.' : ''}`; }
    };
    $('#slk', sh).onchange = e => { VAULT.lockAfter = +e.target.value; saveVault(); toast('Se bloqueará ' + lockLabel(VAULT.lockAfter)); };
    $('#snow', sh).onclick = () => lock(false);
    const pok = $('#spinok', sh); if (pok) pok.onclick = async () => { const p = $('#spin', sh).value; if (!/^\d{6,}$/.test(p)) return er.textContent = 'El PIN debe tener 6 dígitos o más.'; await V.addPasswordWrap(VAULT, DEK, p, 'pin'); VAULT.pinFails = 0; saveVault(); done('PIN guardado'); };
    const px = $('#spinx', sh); if (px) px.onclick = () => { V.removeWrap(VAULT, 'pin'); saveVault(); done('PIN quitado'); };
    $('#spok', sh).onclick = async () => {
      const a = $('#sp0', sh).value, b = $('#sp1', sh).value;
      if (b.length < 10) return er.textContent = 'La nueva contraseña debe tener al menos 10 caracteres.';
      if (b !== $('#sp2', sh).value) return er.textContent = 'Las contraseñas nuevas no coinciden.';
      try { await V.unlockWithSecret(VAULT, a); } catch (e) { return er.textContent = e.message; }
      await V.addPasswordWrap(VAULT, DEK, b, 'pass'); saveVault(); done('Contraseña cambiada');
    };
    $('#sxok', sh).onclick = async () => {
      try { await V.unlockWithSecret(VAULT, $('#sx0', sh).value); } catch (e) { return er.textContent = e.message; }
      await wq;
      const plain = [[KEY, S], [SKEY, CFG], [SNAP, SNAPS]];
      for (const [k, val] of plain) val == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(val));
      if (plain.some(([k, val]) => val != null && localStorage.getItem(k) !== JSON.stringify(val))) { plain.forEach(([k]) => localStorage.removeItem(k)); return er.textContent = 'No se pudo verificar la copia sin cifrar. No cambié nada.'; }
      newEpoch(); [VKEY, VDATA, VSYNC, VSNAP].forEach(k => localStorage.removeItem(k));
      DEK = null; S = null; VAULT = null; closeSheet();
      gateShell('<h1 class="title" style="font-size:30px;margin-top:40px">Cifrado quitado</h1><p class="lead">Tus datos quedaron sin cifrar en este dispositivo. Si abres esta versión otra vez, te pedirá crear una contraseña.</p>');
    };
  });
}

// ---- Respaldos cifrados ----
function backupSheet() {
  openSheet('Crear respaldo cifrado', `
    <p class="lbl">El archivo queda cifrado (AES-256) con la contraseña que elijas. Puede ser la misma de la app.</p>
    <label class="field"><span>Contraseña del respaldo (mínimo 10)</span><input id="bp" type="password" autocomplete="new-password"></label>
    <label class="field"><span>Repítela</span><input id="bp2" type="password" autocomplete="new-password"></label>
    <p class="note warn">Sin esta contraseña el respaldo no se puede abrir. Nadie puede recuperarla.</p>${FOT.nota()}
    <p class="err" id="be"></p><div class="btns"><button class="btn" id="bok">Crear respaldo</button></div>`, sh => {
    $('#bok', sh).onclick = async () => {
      const a = $('#bp', sh).value;
      if (a.length < 10) return $('#be', sh).textContent = 'Usa al menos 10 caracteres.';
      if (a !== $('#bp2', sh).value) return $('#be', sh).textContent = 'Las contraseñas no coinciden.';
      $('#bok', sh).disabled = true;
      const same = JSON.stringify(S), txt = await V.makeBackup(S, a);
      // Comprobación antes de entregarlo: el archivo se puede abrir con esa contraseña
      const back = await V.readBackup(txt, a).catch(() => null);
      if (!back || JSON.stringify(back) !== same) { $('#bok', sh).disabled = false; return $('#be', sh).textContent = 'No se pudo verificar el respaldo. Intenta de nuevo.'; }
      closeSheet();
      if (!await shareFile(`respaldo-finanzas-${todayStr()}.cifrado.json`, 'application/json', txt)) return toast('No guardaste el respaldo.');
      S.settings.lastBackup = todayStr(); rerender();
    };
  });
}
function pickBackup(e) { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const rd = new FileReader(); rd.onload = () => restoreFlow(String(rd.result || '')); rd.onerror = () => toast('No se pudo leer el archivo.'); rd.readAsText(f); }
// Restaurar: valida todo ANTES de tocar tus datos; si algo falla, no se cambia nada
function restoreFlow(text) {
  let info;
  try { info = V.inspectBackup(text); } catch (e) { return toast(e.message); }
  const confirmReplace = d => openSheet('Restaurar respaldo', `<p>El respaldo tiene ${d.tx.filter(t => !t.del).length} movimientos y ${d.accounts.length} cuentas. Reemplazará lo que hay ahora${syncCfg() ? ' en todos tus dispositivos' : ''}. Antes se guarda una copia automática de lo actual.</p>${info.kind === 'legacy' ? '<p class="note warn" style="margin-top:10px">Este respaldo es de una versión anterior y está sin cifrar. Después de restaurarlo, crea uno cifrado y borra el archivo viejo.</p>' : ''}<div class="btns"><button class="btn" id="ok">Restaurar</button></div>`, sh => {
    $('#ok', sh).onclick = async e => { e.currentTarget.disabled = true; if (!await replaceState(d, 'Antes de restaurar un respaldo')) return closeSheet(); closeSheet(); render(); toast('Respaldo restaurado. Si te equivocaste, ve a Copias automáticas.'); };
  });
  if (info.kind === 'legacy') return confirmReplace(info.data);
  openSheet('Abrir respaldo cifrado', `<label class="field"><span>Contraseña del respaldo</span><input id="rp" type="password" autocomplete="current-password"></label><p class="err" id="re"></p><div class="btns"><button class="btn" id="rok">Abrir</button></div>`, sh => {
    $('#rok', sh).onclick = async () => {
      $('#rok', sh).disabled = true;
      try { const d = await V.readBackup(text, $('#rp', sh).value); confirmReplace(d); }
      catch (e) { $('#rok', sh).disabled = false; $('#re', sh).textContent = e.message; }
    };
  });
}

// ---- Bloqueo automático ----
escudo(document, { tactil: () => matchMedia('(pointer:coarse)').matches });
let lastAct = Date.now(), hiddenAt = 0;
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else {
    if (DEK && hiddenAt && Date.now() - hiddenAt >= (VAULT?.lockAfter ?? 1) * 60000) lock(true);
    hiddenAt = 0; lastAct = Date.now();
  }
});
setInterval(() => { if (DEK && (VAULT?.lockAfter ?? 1) > 0 && Date.now() - lastAct >= VAULT.lockAfter * 60000) lock(); }, 10000);

// ================= Arranque =================
// Nunca dentro de un marco de otro sitio
if (window.top !== window.self) { document.body.innerHTML = ''; throw new Error('framed'); }
showGate();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
