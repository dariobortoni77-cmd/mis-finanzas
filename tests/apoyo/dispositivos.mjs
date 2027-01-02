// Dos o más dispositivos ficticios que guardan y sincronizan igual que la app (stampChanges al guardar, merge al unir, alinea después)
import * as C from '../../js/core.js';
import { merge, same } from '../../js/sync.js';
import { alinea } from '../../js/situacion/cortes.js';
export const cp = x => JSON.parse(JSON.stringify(x));
export class Dispositivo {
  constructor(dev, s) { this.dev = dev; this.s = cp(s); this.prev = cp(this.s); }
  guarda() { C.stampChanges(this.prev, this.s); this.s.savedAt = C.now(); this.prev = cp(this.s); return this; }
}
export function sincroniza(...d) {
  for (const x of d) x.guarda();
  for (let i = 0; i < 12; i++) {
    let m = d[0].s; for (const x of d.slice(1)) m = merge(cp(m), cp(x.s)); let quieto = true;
    for (const x of d) { const y = merge(cp(x.s), cp(m)), antes = cp(y); x.s = y; x.prev = cp(y); alinea(x.s); if (!same(antes, x.s)) { x.guarda(); quieto = false; } }
    if (quieto && d.every(x => same(x.s, d[0].s))) return i + 1;
  }
  throw new Error('No terminan iguales');
}
export const azar = n => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 2 ** 32; };
