// Saca los textos de un PDF con su posición. lib es pdf.js (Apache 2.0, gratuito), que se cargaría solo al abrir un PDF.
// Todavía no está incluido en Norte: pesa unos 1.7 MB y agregarlo es una decisión aparte. El archivo se lee en este dispositivo.
export async function textos(lib, bytes, password = '') {
  let doc; const task = lib.getDocument({ data: bytes.slice(), password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try { doc = await task.promise; } catch (e) { if (e?.name === 'PasswordException') throw Object.assign(new Error(password ? 'La contraseña del PDF no es correcta.' : 'El PDF tiene contraseña.'), { code: 'clave' }); throw new Error('El PDF está dañado o no es válido.'); }
  try {
    if (doc.numPages > 60) throw new Error('El PDF tiene demasiadas páginas.');
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) { const p = await doc.getPage(n), h = p.getViewport({ scale: 1 }).height, c = await p.getTextContent(); for (const i of c.items) if (i.str?.trim()) out.push({ page: n, x: i.transform[4], y: h - i.transform[5], w: i.width, text: i.str }); p.cleanup(); }
    return out;
  } finally { await task.destroy(); }
}
