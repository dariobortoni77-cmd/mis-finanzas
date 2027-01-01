// Días en que se espera un precio. Solo son expectativas: si el proveedor trae otra cosa, manda lo que llegó. Un cierre extraordinario no está aquí y se descubre porque nadie trae ese día.
const iso = (a, m, d) => new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10), sem = d => new Date(d + 'T00:00:00Z').getUTCDay();
export const suma = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const nesimo = (a, m, dia, n) => { const p = sem(iso(a, m, 1)); return iso(a, m, 1 + ((dia - p + 7) % 7) + (n - 1) * 7); }, ultimo = (a, m, dia) => { const f = iso(a, m + 1, 0); return suma(f, -((sem(f) - dia + 7) % 7)); };
export function pascua(a) { const g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30, i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11)), j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j, m = 3 + Math.floor((l + 40) / 44); return iso(a, m, l + 28 - 31 * Math.floor(m / 4)); }
const observa = d => (sem(d) === 6 ? suma(d, -1) : sem(d) === 0 ? suma(d, 1) : d);
const EU = a => new Set([...(sem(iso(a, 1, 1)) === 6 ? [] : [observa(iso(a, 1, 1))]), nesimo(a, 1, 1, 3), nesimo(a, 2, 1, 3), suma(pascua(a), -2), ultimo(a, 5, 1), observa(iso(a, 6, 19)), observa(iso(a, 7, 4)), nesimo(a, 9, 1, 1), nesimo(a, 11, 4, 4), observa(iso(a, 12, 25))]);
const MX = a => new Set([iso(a, 1, 1), nesimo(a, 2, 1, 1), nesimo(a, 3, 1, 3), suma(pascua(a), -3), suma(pascua(a), -2), iso(a, 5, 1), iso(a, 9, 16), iso(a, 11, 2), nesimo(a, 11, 1, 3), iso(a, 12, 12), iso(a, 12, 25)]);
const M = new Map(), de = (k, f, a) => { const q = k + a; if (!M.has(q)) M.set(q, f(a)); return M.get(q); };
export const FESTIVOS = { EU: a => de('EU', EU, a), MX: a => de('MX', MX, a) };
export const habil = d => sem(d) !== 0 && sem(d) !== 6;
export const abre = (mercado, d) => habil(d) && !FESTIVOS[mercado](+d.slice(0, 4)).has(d);
// El último día que ya terminó en Nueva York, con margen para que el proveedor publique. Así el cambio de horario de Estados Unidos no importa
const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function terminado(ms, margen = 5) { const p = Object.fromEntries(NY.formatToParts(new Date(ms)).map(x => [x.type, x.value])), hoy = `${p.year}-${p.month}-${p.day}`; return suma(hoy, +p.hour >= margen ? -1 : -2); }
export const rango = (a, b) => { const o = []; for (let d = a; d <= b; d = suma(d, 1)) o.push(d); return o; };
