const b=new URL('../../js/lab/',import.meta.url).href;const {world}=await import(b+'mundo.js'),{index,shift,days}=await import(b+'datos.js'),G=await import(b+'vigilancia.js'),Re=await import(b+'registro.js');
const gap=+process.argv[2],W=world({n:48,seed:+process.argv[3]||4242,from:'2021-01-04',to:'2025-12-31',crash:null}),D=W.dates.filter(d=>d>'2022-02-01'),ix=index(W);let hoy=D[0];Re.setClock(()=>hoy);
const corre=()=>{const lab=Re.create(D[0]),st=G.start(D[0],W.members.slice(0,8).map(m=>({key:m.key,name:m.name,since:D[0]})));const vistos=new Map();let ev=0,imp=0,rep=0,max=0,t=performance.now(),dias=0,peor=0;
 for(let i=1;i<D.length;i+=gap){hoy=D[i];const u=performance.now(),r=G.runDay(ix,lab,st,D[i]);peor=Math.max(peor,performance.now()-u);dias++;const l=r.day?.events||[];max=Math.max(max,l.length);for(const e of l){ev++;if(e.level==='importante')imp++;const k=e.key+'|'+e.kind+'|'+e.at+'|'+e.t;if(vistos.has(k))rep++;vistos.set(k,1);}}
 return {lab,st,ev,imp,rep,max,dias,ms:(performance.now()-t)/dias|0,peor:peor|0,kinds:vistos};};
const x=corre();const j=JSON.stringify(x.lab).length;console.log(`cada ${gap} ruedas: ${x.dias} aperturas en ${(days(D[0],D.at(-1))/365).toFixed(1)} años; avisos ${x.ev} (importantes ${x.imp}), repetidos ${x.rep}, máx. juntos ${x.max}; ${x.ms} ms por día, peor ${x.peor}; registro ${(j/1e6).toFixed(2)} MB; íntegro ${Re.verify(x.lab).ok}; cola ${x.st.queue.length}; oficial ${Re.official(x.lab)}`);
// repetir el mismo día no agrega nada
const n=x.lab.log.length;G.runDay(ix,x.lab,x.st,hoy);console.log(' repetir el mismo día agrega',x.lab.log.length-n);
// reloj del teléfono hacia atrás
try{const r=G.runDay(ix,x.lab,x.st,shift(hoy,-10));console.log(' reloj 10 días atrás: agrega',x.lab.log.length-n,'lastDay',x.st.lastDay,'lastWeek',x.st.lastWeek,'hoy',hoy);}catch(e){console.log(' reloj atrás: ERROR',e.message);}
