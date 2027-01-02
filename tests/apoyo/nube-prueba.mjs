// Una nube ficticia que responde como la API de contenidos de GitHub, en memoria. Nunca sale a internet. Sirve en Node y en el navegador.
const huella = t => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < t.length; i++) { a = Math.imul(a ^ t.charCodeAt(i), 16777619) >>> 0; b = (Math.imul(b, 33) + t.charCodeAt(i)) >>> 0; } return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0') + t.length.toString(16); };
export function nube({ token = 'llave-de-prueba', archivos = new Map(), privado = true } = {}) {
  const n = { archivos, apagada: false, lenta: 0, llena: false, pedidos: [], antesDePoner: null }, di = (status, x) => new Response(x === undefined ? null : JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  n.red = async (url, o = {}) => {
    const u = new URL(url), m = o.method || 'GET'; n.pedidos.push(`${m} ${u.pathname}`); if (n.lenta) await new Promise(r => setTimeout(r, n.lenta)); if (n.apagada) throw new TypeError('sin red'); if (o.headers?.Authorization !== `Bearer ${token}`) return di(401, { message: 'Bad credentials' });
    const p = u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/?/, ''); if (!p) return di(200, { private: privado }); if (!p.startsWith('contents')) return di(404, {}); const f = p.slice(9), a = archivos.get(f);
    if (m === 'GET') { if (!f) return di(200, [...archivos].map(([k, v]) => ({ type: 'file', name: k, path: k, sha: v.sha }))); return a ? di(200, { sha: a.sha, encoding: 'base64', content: a.content }) : di(404, {}); }
    if (m === 'PUT') { const b = JSON.parse(o.body); const h = n.antesDePoner; if (h) { n.antesDePoner = null; await h(); } const y = archivos.get(f); if (y ? y.sha !== b.sha : b.sha) return di(409, { message: 'conflict' }); if (n.llena) return di(500, {}); const sha = huella(b.content); archivos.set(f, { sha, content: b.content }); return di(200, { content: { sha } }); }
    return di(405, {});
  }; return n;
}
