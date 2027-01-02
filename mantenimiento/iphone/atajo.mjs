// Modelo de los atajos del iPhone, con cortes en cualquier paso. NO es un iPhone: las reglas salen de la documentación de Apple o son supuestos marcados.
// Lo que sí es real es la recepción: usa js/captura.js de Norte (BASE=<carpeta con js/>).
export const azar = k => {
  let s = k | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
export const iso = ms => new Date(ms - 6 * 36e5).toISOString().slice(0, 19) + '-06:00'; // hora local con su desfase

// Cómo entrega el atajo lo que juntó:
//   vacia      copia y vacía la lista en el mismo paso (lo que suele hacer un atajo casero)
//   recibo     quita solo el lote que Norte dijo haber guardado
//   conserva   como recibo, y además guarda 35 días lo ya recibido
export function iphone(r, modo, { corte = 0 } = {}) {
  const d = { lista: [], lote: [], portapapeles: '', sinAnotar: 0 }, cae = () => r() < corte;
  return {
    d,
    // El id se crea ANTES de preguntar o guardar. Si el paso se repite con el mismo id, Norte lo reconoce
    anota(t, x, { doble = false } = {}) {
      if (cae()) { d.sinAnotar++; return null; }
      const id = `${t}-${String(Math.floor(r() * 1e6)).padStart(6, '0')}`, l = JSON.stringify({ v: 1, id, fecha: iso(t), ...x });
      d.lista.push({ id, t, l }); if (doble) d.lista.push({ id, t, l });
      return id;
    },
    entrega(ahora) {
      if (modo !== 'vacia' && d.portapapeles === 'norte-recibido') {
        const ok = new Set(d.lote);
        d.lista = d.lista.filter(x => !ok.has(x.id) || (modo === 'conserva' && ahora - x.t < 35 * 864e5)); d.lote = [];
      }
      if (cae()) return false;
      d.portapapeles = d.lista.map(x => x.l).join('\n'); d.lote = d.lista.map(x => x.id);
      if (modo === 'vacia') d.lista = [];
      return !cae();
    },
  };
}
