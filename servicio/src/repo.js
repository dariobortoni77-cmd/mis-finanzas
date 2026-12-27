// Depósito: un repositorio privado de GitHub, dedicado y sin datos financieros. Servicio y dispositivos solo hacen llamadas de salida,
// así que Norte no necesita ninguna dirección pública que alguien pueda atacar. Lo usan ambos lados.
export class FallaRepo extends Error { constructor(tipo, espera = 0) { super(tipo); this.tipo = tipo; this.espera = espera; } }
const enc = new TextEncoder(); export const aBytes = x => (x instanceof Uint8Array ? x : enc.encode(typeof x === 'string' ? x : JSON.stringify(x)));
const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const flujo = async (b, F) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(F)).arrayBuffer());
export const comprime = x => flujo(aBytes(x), new CompressionStream('gzip')), expande = async b => JSON.parse(new TextDecoder().decode(await flujo(b, new DecompressionStream('gzip'))));
export async function huella(b) { const c = enc.encode(`blob ${b.length}\0`), j = new Uint8Array(c.length + b.length); j.set(c); j.set(b, c.length); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', j))].map(x => x.toString(16).padStart(2, '0')).join(''); } // la misma que calcula GitHub: permite saber si algo cambió sin preguntar

export class Repo {
  constructor({ fetch, repo, token, max = 2e6, cuenta = () => {} }) { Object.assign(this, { f: fetch, token, max, cuenta, url: `https://api.github.com/repos/${repo}/contents/` }); }
  async pide(m, ruta, { acepta = 'application/vnd.github.raw+json', etag, cuerpo } = {}) {
    this.cuenta(m, ruta); let r; try { r = await this.f((this.url + ruta).replace(/\/$/, ''), { method: m, redirect: 'manual', signal: AbortSignal.timeout(25000), headers: { Accept: acepta, Authorization: 'Bearer ' + this.token, 'User-Agent': 'norte', 'X-GitHub-Api-Version': '2022-11-28', ...(etag ? { 'If-None-Match': etag } : {}) }, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) }); } catch { throw new FallaRepo('sin respuesta'); }
    const s = r.status; if ([200, 201, 304, 404, 409, 422].includes(s)) return r; await r.body?.cancel(); const re = (+r.headers.get('retry-after') || 0) * 1000, cero = r.headers.get('x-ratelimit-remaining') === '0';
    if (s === 429 || (s === 403 && (re || cero))) throw new FallaRepo('límite de GitHub', re || 36e5); throw new FallaRepo(s === 401 || s === 403 ? 'clave' : 'error de GitHub', s === 401 || s === 403 ? 36e5 : 0);
  }
  async lee(ruta, etag) { const r = await this.pide('GET', ruta, { etag }); if (![200, 304, 404].includes(r.status)) { await r.body?.cancel(); throw new FallaRepo('error de GitHub'); } if (r.status !== 200) { await r.body?.cancel(); return { s: r.status }; } const b = new Uint8Array(await r.arrayBuffer()); if (b.length > this.max) throw new FallaRepo('archivo demasiado grande'); return { s: 200, b, etag: r.headers.get('etag') }; }
  async lista(dir, etag) { const r = await this.pide('GET', dir, { etag, acepta: 'application/vnd.github+json' }); if (![200, 304, 404].includes(r.status)) { await r.body?.cancel(); throw new FallaRepo('error de GitHub'); } if (r.status !== 200) { await r.body?.cancel(); return { s: r.status, l: [] }; } const j = await r.json(); return { s: 200, etag: r.headers.get('etag'), l: Array.isArray(j) ? j.map(x => ({ nombre: x.name, sha: x.sha, n: x.size })) : [] }; }
  // Escribe solo si cambió. Si otro escribió antes, o murió justo después de enviar, consulta la versión actual y decide.
  async sube(ruta, contenido, sabida = null) {
    const b = aBytes(contenido), quiero = await huella(b); if (sabida === quiero) return quiero;
    for (let i = 0, sha = sabida; i < 3; i++) { const r = await this.pide('PUT', ruta, { acepta: 'application/vnd.github+json', cuerpo: { message: 'Norte', content: b64(b), ...(sha ? { sha } : {}) } }); await r.body?.cancel(); if (r.status === 200 || r.status === 201) return quiero; if (r.status === 404) throw new FallaRepo('clave', 36e5);
      const v = await this.pide('GET', ruta, { acepta: 'application/vnd.github.object+json' }); if (v.status === 200) { sha = (await v.json()).sha; if (sha === quiero) return quiero; } else { await v.body?.cancel(); sha = null; } }
    throw new FallaRepo('conflicto');
  }
  async borra(ruta) { for (let i = 0; i < 3; i++) { const v = await this.pide('GET', ruta, { acepta: 'application/vnd.github.object+json' }); if (v.status === 404) { await v.body?.cancel(); return; } const r = await this.pide('DELETE', ruta, { acepta: 'application/vnd.github+json', cuerpo: { message: 'Norte', sha: (await v.json()).sha } }); await r.body?.cancel(); if (r.status === 200) return; } throw new FallaRepo('conflicto'); }
}
