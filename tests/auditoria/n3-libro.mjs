// Libro propio contra position(): miles de historias con splits, dólar y ventas parciales
const b=new URL('../../js/mercado/',import.meta.url).href;const {position,adjust}=await import(b+'rendimiento.js'),{instrument}=await import(b+'instrumentos.js');
const rng=n=>()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
const dia=n=>new Date(Date.parse('2025-01-01')+n*864e5).toISOString().slice(0,10);let mal=0,n=0;const ej=[];
for(let seed=1;seed<=4000;seed++){const r=rng(seed*31),us=r()<.5,ins=instrument({symbol:'VOO',market:us?'US':'SIC'}).ins,fix={};for(let i=0;i<500;i++)fix[dia(i)]=17+Math.sin(i/40)*2;const under={};for(let i=0;i<500;i++)under[dia(i)]=400+i;
 const splits=r()<.4?[{date:dia(100+Math.floor(r()*250)),from:1,to:[2,4,10][Math.floor(r()*3)]}]:[];const trades=[];let q=0,paid=0,got=0;const dates=[...Array(8)].map(()=>Math.floor(r()*400)).sort((a,b)=>a-b);let last=-1;
 for(const d of dates){const D=dia(d);for(const s of splits)if(s.date<=D&&(last<0||s.date>dia(last)))q*=s.to;last=d;const px=100+r()*900,f=us?fix[D]:1,fee=r()*5;
  if(q>1e-6&&r()<.4){const k=r()<.3?q:q*r();trades.push({type:'venta',date:D,qty:k,price:px,fee});q-=k;got+=k*px*f-fee*f;}else if(q>1e-6&&r()<.3){const g=r()*50;trades.push({type:'dividendo',date:D,gross:g,tax:g*.1,fee:0});got+=g*.9*f;}else{const k=1+r()*9;trades.push({type:'compra',date:D,qty:k,price:px,fee});q+=k;paid+=k*px*f+fee*f;}}
 const asOf=dia(450);for(const s of splits)if(s.date>dia(last))q*=s.to;const price=500,x=position(ins,trades,{splits,price,priceDate:asOf,asOf,fix,under:us?null:under});n++;
 if(!x.ok){mal++;ej.push(seed+' '+x.why);continue;}const v=q*price*(us?fix[asOf]:1),net=v+got-paid,tot=x.asset+x.fx+x.basis+x.divs-x.tax-x.fees;
 if(Math.abs(x.net-net)>.05||Math.abs(tot-x.net)>.06||Math.abs(x.qty-q)>1e-6){mal++;ej.push(`${seed} neto ${x.net} vs ${net} suma ${tot}`);}}
console.log(n,'historias;',mal,'diferencias',ej.slice(0,5));
