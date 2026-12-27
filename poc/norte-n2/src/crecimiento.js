// Base de crecimiento: un tamaño por noche. Si uno falla, no intenta el siguiente.
import { Base as B, programa } from './base.js'; import { HIST } from './mercado.js';
export { Fuente } from './base.js';
const NIVEL = { 2: 3000, 3: 6000, 4: 11500 };
export class Base extends B {
  plan(n) { const N = NIVEL[n]; if (!N || this.q("SELECT count(*) c FROM noches WHERE etapa = 'fallida'")[0].c) return null; return { N, min: 0, salto: n * 1e4, ventana: HIST, hasta: HIST }; }
}
export default programa;
