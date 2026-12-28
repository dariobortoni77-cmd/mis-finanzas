// Estados al azar: las secciones deben dar lo mismo entre sí, y no cambiar según el orden interno de los movimientos
// Los datos de 2027 ejercitan además los gastos fijos vencidos: sed "s/2026-0/2027-0/g; s/2025-10/2026-10/g" sobre este archivo
const b=new URL('../../js/',import.meta.url).href;const C=await import(b+'core.js'),I=await import(b+'insights.js'),L=await import(b+'capas.js'),P=await import(b+'../servicio/dispositivo/personal.js').catch(()=>null),Y=await import(b+'sync.js');
const rng=n=>()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
const F={},ej={};const falla=(k,s,x)=>{F[k]=(F[k]||0)+1;ej[k]||=`semilla ${s}: ${x}`;};const N=+process.argv[2]||600;let ops=0;
for(let seed=1;seed<=N;seed++){const r=rng(seed*7919),pick=l=>l[Math.floor(r()*l.length)],m=x=>Math.floor(r()*x*100)/100+0.01;
 const s=C.emptyState();s.setupDone=true;s.created='2025-10-01';s.accounts=[{id:'d',name:'Deb',type:'debito',block:'cotidiano'},{id:'e',name:'Efe',type:'efectivo',block:'cotidiano'},{id:'h',name:'Aho',type:'ahorro',block:'ahorro',rate:8},{id:'b',name:'Casa',type:'inversion',block:'patrimonio'},{id:'k',name:'T1',type:'credito',block:'cotidiano',cutDay:pick([1,10,28,31]),payDay:pick([5,20,30])},{id:'n',name:'Neg',type:'negocio',block:'negocio'}];
 for(const a of['d','e','h','b'])C.addTx(s,{kind:'ajuste',sub:'inicial',acc:a,amt:m(60000),date:'2025-10-01'});s.fx.USD={rate:18.37,date:'2026-02-01'};
 for(const f of['Renta','Luz','Gym'])s.recurring.push({id:f,name:f,kind:'gasto',cat:pick(['Hogar','Salud']),amt:m(5000),acc:pick(['d','k']),freq:pick(['monthly','weekly','biweekly']),day:pick([0,1,3,6]),active:r()<.9,start:'2025-10-01'});
 for(let i=0;i<120;i++){const date=C.addDays('2025-10-01',Math.floor(r()*150)),q=r();let t;
  if(q<.4)t={kind:'gasto',cat:pick(['Comida','Ropa','Hogar','Salud']),amt:m(900),acc:pick(['d','e','k','k','h']),date,desc:'x',...(r()<.1?{acc:'k',msi:pick([3,6,12])}:{}),...(r()<.1?{recur:pick(['Renta','Luz','Gym'])}:{})};
  else if(q<.5)t={kind:'ingreso',cat:pick(C.INCOME_CATS),amt:m(9000),acc:pick(['d','b']),date};else if(q<.57)t={kind:'reembolso',cat:pick(['Comida','Ropa']),amt:m(300),acc:pick(['d','k']),date};
  else if(q<.72){const a=pick(['d','h','b','e']),to=pick(['d','h','b','k','n'].filter(x=>x!==a));t={kind:'transfer',acc:a,to,amt:m(3000),date,sub:'general'};}
  else if(q<.82)t={kind:'compra',ticker:pick(['VOO','NVDA']),qty:1+Math.floor(r()*3),amt:m(3000),fee:m(5),acc:'b',date};else if(q<.88)t={kind:'venta',ticker:pick(['VOO','NVDA']),qty:1,amt:m(2000),acc:'b',date};
  else if(q<.92)t={kind:'dividendo',ticker:'VOO',amt:m(50),acc:'b',date};else t={kind:'rendimiento',amt:m(90),acc:pick(['h','b']),date};
  if(C.validateTx(s,t).length)continue;C.addTx(s,t);ops++;if(r()<.08)C.deleteTx(s,pick(s.tx).id);}
 s.prices.VOO={price:500,cur:'USD',date:'2026-02-01'};if(r()<.5)s.prices.NVDA={price:900,cur:'MXN',date:'2026-02-01'};s.budgets={Comida:2000,Ropa:900};
 for(const h of['2026-02-14','2026-02-28']){const eq=(k,a,z,tol=.011)=>{if(Math.abs(a-z)>tol)falla(k,seed,`${h} ${a} vs ${z}`);};
  const T=C.blockTotals(s,h),ly=L.layers(s,h),st=C.monthStats(s,h.slice(0,7),+h.slice(8)),av=C.available(s,h);
  eq('capas = patrimonio neto sin deuda',ly.money,C.r2(T.cotidiano+T.ahorro+T.patrimonio),.05);
  eq('suma de capas',ly.rows.reduce((a,x)=>a+x.amt,0),ly.money,.05);
  eq('categorías = gasto',Object.values(st.byCat).reduce((a,x)=>a+x,0),st.expense,.05);
  if(P){let suma=0;for(let d='2026-02-01';d<=h;d=C.addDays(d,1))suma+=P.delDia(s,d).total;eq('días del reporte = mes',suma,st.expense,.3);}
  eq('presupuesto = mes',I.budgetStatus(s,'2026-02',h).find(x=>x.cat==='Comida').spent,C.monthStats(s,'2026-02').byCat.Comida||0);
  const c=C.cardStatus(s,'k',h);if(c.debt>0&&c.msiPending<=c.debt)eq('tarjeta: deuda = partes',c.toPay+c.nextStatement+c.msiLater,c.debt,.05);
  const inv=C.patrimony(s,h);eq('patrimonio = aportado + rendimiento',inv.netContrib+inv.returns-inv.flows.retirosRend-inv.flows.gastosPagados,inv.value,.05);
  // reporte y pantalla: mismos pagos fijos hasta fin de mes
  if(P){const pg=P.pagos(s,h,40).filter(x=>!x.id.startsWith('k-')&&x.fecha>=h&&x.fecha<=C.monthEnd('2026-02')).reduce((a,x)=>a+x.monto,0);eq('pagos del reporte = fijos pendientes en Inicio',pg,av.pendExp);}
  const o=C.origin?null:null;
  const s2=structuredClone(s);s2.tx=[...s2.tx].sort(()=>r()-.5);const z=(s)=>JSON.stringify([C.balances(s,h),C.holdings(s,h),C.available(s,h).projected,C.cardStatus(s,'k',h).toPay,P?P.pagos(s,h,60):0,C.monthProjection(s,h)],(k,v)=>k==='history'||k==='sold'||k==='plans'?undefined:v);
  if(z(s)!==z(s2)){const A=JSON.parse(z(s)),B=JSON.parse(z(s2));A.forEach((x,i)=>{if(JSON.stringify(x)!==JSON.stringify(B[i]))falla('cambia con el orden: '+['saldos','posiciones','disponible','tarjeta','pagos','proyección'][i],seed,JSON.stringify(x).slice(0,220)+' ≠ '+JSON.stringify(B[i]).slice(0,220));});}
 }}
console.log(N,'estados,',ops,'movimientos');console.log(F);console.log(ej);
process.exitCode=Object.keys(F).length?1:0;
