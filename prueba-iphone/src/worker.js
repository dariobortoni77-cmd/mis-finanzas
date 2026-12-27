// Envoltura para Cloudflare. NO está publicada: requiere autorización. Se borra completa al terminar.
// Solo responde a quien tenga la dirección secreta (32 letras). Cualquier otra visita recibe 404 sin gastar almacenamiento.
import { DurableObject } from 'cloudflare:workers'; import { Prueba, MAX_BYTES } from './prueba.js';
import html from 'texto:html'; import app from 'texto:app'; import sw from 'texto:sw'; import icono from '../../icons/icon-192.png'; // los une construye.mjs
const SEG = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const da = (b, tipo, s = 200) => new Response(b, { status: s, headers: { ...SEG, 'Content-Type': tipo } }), json = (x, s = 200) => da(JSON.stringify(x), 'application/json', s), js = 'text/javascript; charset=utf-8';
export class Avisos extends DurableObject {
  constructor(ctx, env) { super(ctx, env); const s = ctx.storage; this.p = new Prueba({ db: { q: (q, ...b) => s.sql.exec(q, ...b).toArray(), tx: f => s.transactionSync(f) }, reloj: () => Date.now(), fetch: (...a) => fetch(...a) }); }
  async pide(que, x) { const r = await this.p.atiende(que, x), n = this.p.proximo(); if (n) await this.ctx.storage.setAlarm(Math.max(n, Date.now() + 200)); else await this.ctx.storage.deleteAlarm(); return r; }
  async alarm() { await this.ctx.storage.setAlarm(Date.now() + 6e4); const n = await this.p.entrega(); if (n) await this.ctx.storage.setAlarm(Math.max(n, Date.now() + 200)); else await this.ctx.storage.deleteAlarm(); }
}
export default { async fetch(r, env) {
  const u = new URL(r.url), base = `/${env.CLAVE}/`; if (!/^[a-z0-9]{32}$/.test(env.CLAVE || '') || !u.pathname.startsWith(base)) return da('', 'text/plain', 404); const f = u.pathname.slice(base.length);
  if (r.method === 'GET') { if (f === '') return da(html, 'text/html; charset=utf-8'); if (f === 'app.js') return da(app, js); if (f === 'sw.js') return da(sw, js); if (f === 'icons/icon-192.png') return da(icono, 'image/png'); if (f === 'manifest.webmanifest') return da(JSON.stringify({ name: 'Prueba de avisos', short_name: 'Prueba avisos', lang: 'es-MX', id: base, start_url: base, scope: base, display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff', icons: [{ src: base + 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] }), 'application/manifest+json'); }
  const m = f.match(/^api\/(estado|alta|programa|respuesta|fin)$/); if (!m || (r.method === 'GET') !== (m[1] === 'estado') || !['GET', 'POST'].includes(r.method)) return da('', 'text/plain', 404); let x = null;
  if (r.method === 'POST') { if (r.headers.get('Origin') !== u.origin || +(r.headers.get('Content-Length') || 1e9) > MAX_BYTES) return json({ error: 'No permitido.' }, 403); try { x = await r.json(); } catch { return json({ error: 'Formato no reconocido.' }, 400); } }
  const [s, c] = await env.AVISOS.get(env.AVISOS.idFromName('unica')).pide(m[1], x); return json(c, s);
} };
