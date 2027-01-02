// Lo que se ofrece en los menús: tus cuentas y tus categorías.
import { INCOME_CATS } from '../core.js';
import { claves, nombre } from '../categorias.js';
const QUE = { normal: a => a.type !== 'inversion', inversion: a => a.type === 'inversion', credito: a => a.type === 'credito' };
export const cuentas = (s, que = null) => s.accounts.filter(a => !a.del && !a.archived && (!que || QUE[que](a))).map(a => ({ id: a.id, nombre: a.name, tipo: a.type }));
export const hayCuentas = s => s.accounts.some(a => !a.del && !a.archived), cuenta = (s, id) => s.accounts.find(a => a.id === id && !a.del) || null;
export const categorias = (s, tipo = 'gasto') => (tipo === 'ingreso' ? INCOME_CATS.map(k => ({ cat: k, nombre: k })) : claves(s).map(k => ({ cat: k, nombre: nombre(s, k) })));
