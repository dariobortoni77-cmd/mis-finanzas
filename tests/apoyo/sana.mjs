// Persona inventada, con todo en regla, para probar un problema a la vez
import * as C from '../../js/core.js'; import * as R from '../../js/rendimientos.js'; import * as B from '../../js/reparto.js'; import * as G from '../../js/riesgo.js'; import * as CAP from '../../js/capas.js'; import { reloj } from './anio.mjs';
export const hoy = () => C.todayStr(), ago = n => C.addDays(hoy(), -n);
// persona sana: d (gastos), a (ahorro 9%), opcional k tarjeta; 6 meses de historia
export function sana({dia='2026-12-29',caja=6000,ahorro=30000,tarjeta=false,fondo=0,comidaK=false,meses=1}={}){
  reloj(dia); const s=C.emptyState(); s.setupDone=true; s.created=ago(400); s.catClass.Comida='n'; s.catClass.Vivienda='n';
  s.accounts.push({id:'d',name:'Diario',inst:'Banco Uno',type:'debito',block:'cotidiano',guarantee:'ipab'},{id:'a',name:'Ahorro',inst:'Banco Uno',type:'ahorro',block:'ahorro',rate:9,rateDate:ago(5),verified:ago(1),guarantee:'ipab',tax:'retencion',capKnown:true});
  if(tarjeta)s.accounts.push({id:'k',name:'Tarjeta',type:'credito',block:'cotidiano',cutDay:5,payDay:25,...(tarjeta===true?{}:tarjeta)});
  let m=C.monthOf(dia);for(let i=0;i<6;i++){m=C.prevMonth(m);C.addTx(s,{kind:'ingreso',cat:'Sueldo',acc:'d',amt:10000,date:m+'-01'});C.addTx(s,{kind:'gasto',cat:'Comida',acc:'d',amt:4000,date:m+'-12'});C.addTx(s,{kind:'gasto',cat:'Restaurantes',acc:'d',amt:1000,date:m+'-20'});}
  C.addTx(s,{kind:'ajuste',sub:'inicial',acc:'a',amt:ahorro,date:ago(100)});
  C.addTx(s,{kind:'gasto',cat:'Comida',acc:'d',amt:50,date:ago(1)});
  C.addTx(s,{kind:'ajuste',sub:'inicial',acc:'d',amt:C.r2(caja-C.balances(s).d),date:ago(250)});
  R.setInflation(s,4);s.settings.infl.date=dia;R.setCfg(s,'isr',.5,dia);R.setCfg(s,'udi',8.6,dia);R.setCfg(s,'payFull',true,dia);
  B.setPrefs(s,{order:['emergencias','metas','crecimiento','oportunidades','disfrutar'],pace:12});
  G.approve(s,{lossIdea:1000,lossTotal:1000,riskCapital:1000,essential:4000,emergencyMonths:meses,liquidMin:0,neededSoon:0,horizon:5},{ack:true});
  if(fondo)CAP.savePlan(s,{kind:'emergencia',acc:'a',amt:fondo});
  return s;}
export const rep=s=>{for(const x of s.accounts)if(x.type!=='inversion')x.reported={amt:C.balances(s)[x.id]||0,date:hoy(),at:Date.now()+1e6,ok:true};return s;};
export const fijo=(s,id,name,kind,amt,day,cat,acc='d',x={})=>s.recurring.push({id,name,kind,amt,cat,acc,active:true,freq:'monthly',day,start:ago(200),created:ago(200),upd:1,...x});
