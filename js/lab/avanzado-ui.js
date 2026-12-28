// Pestaña "Avanzado" del laboratorio: enseña agenda, crítica, opciones, noticias e ideas con una persona inventada. Solo para probar; no comparte nada con la app.
import * as C from '../core.js';
import * as R from '../rendimientos.js';
import * as G from '../riesgo.js';
import * as A from './ritmos.js';
import { create } from './registro.js';
import * as S from './seguimiento.js';
import * as I from './impacto.js';
import * as K from './cartera.js';
import { ESTADO, AVISO } from './critica.js';
const $ = n => (n == null ? 'No se sabe' : (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-MX'));
export function ejemplo(hoy) {
  const s = C.emptyState(), ago = d => C.addDays(hoy, -d); s.setupDone = true; s.created = ago(300); R.setInflation(s, 4); R.setCfg(s, 'udi', 8.6); s.accounts.push({ id: 'p', name: 'Cuenta de ejemplo', type: 'ahorro', block: 'patrimonio', rate: 8, tax: 'exento', guarantee: 'ipab' }, { id: 'b', name: 'Bolsa de ejemplo', type: 'inversion', block: 'patrimonio' });
  C.addTx(s, { kind: 'ajuste', sub: 'inicial', acc: 'p', amt: 80000, date: ago(200) }); C.addTx(s, { kind: 'posicion', ticker: 'CHIPA', qty: 100, cost: 12000, valIni: 12000, amt: 0, acc: 'b', date: ago(200) }); s.prices.CHIPA = { price: 180, cur: 'MXN', date: hoy }; s.fx.USD = { rate: 18, date: hoy }; G.setMeta(s, 'CHIPA', { kind: 'accion', sector: 'Tecnología', usd: true });
  G.approve(s, { lossIdea: 30000, lossTotal: 40000, riskCapital: 40000, essential: 5000, emergencyMonths: 3, liquidMin: 0, neededSoon: 0, horizon: 8, maxCompany: 25 }, { ack: true }); return s;
}
export function calcula(ix, members, now) {
  const hoy = C.todayStr(), s = ejemplo(hoy), antes = C.addDays(now, -7), ag = A.dia(ix, create(antes), Object.assign(A.nuevo(antes), { follow: members.slice(0, 40).map(m => ({ key: m.key, name: m.name })) }), now, { perfil: { temas: ['resistencia', 'digital', 'comercio'], protege: ['comercio'], horasLibres: 20, dinero: 'bajo' } }), f = (tipo, t, x) => ({ id: t, tipo, t, fuente: 'Boletín de ejemplo', fecha: hoy, ...x });
  const op = S.opciones(s, { ticker: 'CHIPA', mas: 3000, from: 'p', to: 'p', taxPct: 10, feePct: .25, esc: { pes: -40, base: 25, opt: 60 }, tesis: S.abre(K.thesis(hoy, 'Ejemplo: crece y genera efectivo.', [{ k: 'ventas', limit: 0, ok: true }])) }), no = I.relevantes(s, [f('dolar', 'El dólar bajó de $18.50 a $18.00', { de: 18.5, a: 18 }), f('tasa', 'Baja medio punto la tasa de referencia', { puntos: -.5 }), f('empresa', 'Cae una empresa que no tienes', { ticker: 'OTRA', pct: -30 })]); return { ag, op, no };
}
export function pestana(ix, members, now, esc, memo) {
  const { ag, op, no } = memo('avanzado', () => calcula(ix, members, now)), sec = (t, h) => `<section class="sec"><h2>${t}</h2>${h}</section>`, arg = (b, t) => `<div class="arg">${esc(b)}<small>${esc(t)}</small></div>`, c = ag.critica;
  return `<p class="lbl" style="margin-top:16px">${esc(AVISO)}</p>${sec('Qué revisó hoy', ag.hizo.map(k => arg(A.RITMO[k], { day: ag.day ? `${ag.day.checked} revisadas, ${ag.day.events.filter(e => e.level === 'importante').length} avisos importantes` : '', research: `${ag.research.length} investigaciones`, week: c?.why || `${c?.rows.length || 0} ideas comparadas`, ideas: `${ag.ideas?.ideas.length || 0} ideas nuevas` }[k])).join(''))}
  ${sec('A favor y en contra', (c?.rows || []).slice(0, 3).map(r => `<details class="more"><summary>${esc(r.name)}: ${esc(ESTADO[r.estado])}</summary><p class="small">A favor</p>${r.favor.map(x => arg(x.t, '')).join('') || '<p class="lbl">Nada comprobado.</p>'}<p class="small">En contra</p>${r.contra.map(x => arg(x.t, '')).join('') || '<p class="lbl">Falta buscar.</p>'}<p class="small">Por responder</p>${r.preguntas.map(x => arg(x, '')).join('')}</details>`).join('') || `<p class="lbl">${esc(c?.why || 'Sin ideas esta semana.')}</p>`)}
  ${sec('Una inversión que ya tienes', op.opciones.map(o => arg(`${o.name}${o.amt ? ` ${$(o.amt)}` : ''}`, [o.impuesto != null ? `Impuesto estimado ${$(o.impuesto)}, comisión ${$(o.comision)}.` : '', ...o.errs, ...o.rompe.map(x => `Rompería: ${x}.`), ...o.filas.filter(x => x.name === 'Base').map(x => (x.vsNothing == null ? `En tu caso base ganarías ${$(x.gain)}.` : `En tu caso base, ${$(x.vsNothing)} contra no hacerlo.`))].filter(Boolean).join(' '))).join('') + op.avisos.map(x => `<p class="lbl">${esc(x)}</p>`).join(''))}
  ${sec('Noticias que sí te afectan', no.mostrar.map(x => arg(`${x.t}: ${$(x.amt)}${x.cuando === 'al año' ? ' al año' : ''}`, x.why)).join('') + `<p class="lbl">${no.sinEfecto} sin efecto en tu dinero.</p>`)}
  ${sec('Ideas de ingreso del mes', (ag.ideas?.ideas || []).map(i => arg(i.name, `${i.prueba} Riesgo: ${i.riesgo}`)).join('') + `<p class="lbl">${esc(ag.ideas?.aviso || '')}</p>`)}`;
}
