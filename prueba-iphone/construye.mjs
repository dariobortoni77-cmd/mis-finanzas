// Junta la prueba en un solo programa. Solo escribe en estado/ (ignorado por git). No publica nada.
import { createRequire } from 'node:module'; import fs from 'node:fs'; const aqui = new URL('.', import.meta.url).pathname, { build } = createRequire(aqui + '../servicio/package.json')('esbuild');
export async function construye() {
  const app = (await build({ entryPoints: [aqui + 'pagina/app.js'], bundle: true, format: 'esm', write: false, minify: true })).outputFiles[0].text, textos = { 'texto:app': app, 'texto:html': fs.readFileSync(aqui + 'pagina/index.html', 'utf8'), 'texto:sw': fs.readFileSync(aqui + '../servicio/dispositivo/avisos-sw.js', 'utf8') };
  const plugin = { name: 'textos', setup(b) { b.onResolve({ filter: /^texto:/ }, a => ({ path: a.path, namespace: 't' })); b.onLoad({ filter: /.*/, namespace: 't' }, a => ({ contents: textos[a.path], loader: 'text' })); } };
  return (await build({ entryPoints: [aqui + 'src/worker.js'], bundle: true, format: 'esm', write: false, minify: true, external: ['cloudflare:workers'], loader: { '.png': 'binary' }, plugins: [plugin] })).outputFiles[0].text;
}
if (process.argv[1] === new URL(import.meta.url).pathname) { fs.mkdirSync(aqui + 'estado', { recursive: true }); const s = await construye(); fs.writeFileSync(aqui + 'estado/prueba.js', s); console.log('programa:', Math.round(s.length / 1024), 'KB'); }
