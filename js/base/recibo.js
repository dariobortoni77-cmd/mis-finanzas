// Cuándo recibió Norte cada dato. Lo anota la puerta con su propio reloj, al llegar la respuesta. Lo que diga el proveedor o su conector sobre eso no se usa.
// La marca vive fuera de la fila y solo en memoria: una fila escrita a mano, copiada o cambiada no la tiene, y sin ella no consta cuándo se supo. Lo que se guarde tendrá que volver a pasar por aquí o llevar su propio registro.
const M = new WeakMap(), foto = f => [f.id, f.fecha, f.valor, f.unidad, f.origen, f.concepto ?? null, f.publicado ?? null, f.disponible ?? null].join('|');
export const sella = (f, recibido) => { M.set(f, { recibido, foto: foto(f) }); return f; };
export const recibo = f => { const m = f && typeof f === 'object' ? M.get(f) : null; return m && m.foto === foto(f) ? m.recibido : null; };
