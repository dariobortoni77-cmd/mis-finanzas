// Proveedor SIMULADO dentro de Cloudflare. Sin dirección pública: solo responde a los otros Workers de la prueba.
import a from './a.json.bin'; import agz from './a.json.gz.bin'; import bgz from './b.json.gz.bin'; import inc from './incompleta.json.gz.bin';
const gz = x => new Response(x, { headers: { 'Content-Encoding': 'gzip', 'Content-Type': 'application/json' }, encodeBody: 'manual' });
export default { fetch(req) {
  switch (new URL(req.url).pathname) {
    case '/a.gz': return gz(agz);                                  // ~1.3 MB, comprimido como lo manda un proveedor real
    case '/b.gz': return gz(bgz);                                  // ~1.9 MB
    case '/a': return new Response(a);                             // sin comprimir
    case '/danada': return new Response(a.slice(0, 9e5));
    case '/incompleta': return gz(inc);
    case '/festivo': return new Response('{"resultsCount":0,"status":"OK"}');
    case '/500': return new Response('x', { status: 500 });
    default: return new Response('{}');
  }
} };
