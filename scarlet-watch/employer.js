'use strict';
const Employer=(()=>{
 const {valid,stockModel}=typeof module!=='undefined'?require('./research.js'):Research;
 const total=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0);
 const isDirector=job=>job?.position?.toLowerCase()==='director';
 const jp=(data,id)=>data.jobpoints?.companies?.find(c=>c.company?.id===id)?.points??null;
 function wageBill(profile,employees){
   if(!Array.isArray(employees))return null;
   const hired=employees.filter(e=>e.id!==profile.director?.id&&e.position?.name!=='Director');
   if(hired.length!==profile.employees?.hired||!hired.every(e=>valid(e.wage)))return null;
   return total(hired,e=>e.wage);
 }
 function chartCost(day,stock){
   if(!day||!Array.isArray(day.stock)||!Array.isArray(stock)||!valid(day.income))return null;
   const costs=new Map(stock.map(x=>[x.id,x.cost]));
   if(!day.stock.every(row=>valid(row.income)&&valid(row.amount)&&valid(costs.get(row.id)))||
     total(day.stock,x=>x.income)!==day.income)return null;
   return total(day.stock,row=>row.amount*costs.get(row.id));
 }
 function costBasis(data,catalog){
   const {profile:p,stock}=data,gross=p.income?.daily;
   if(!valid(gross))return null;
   if(stock?.length&&stock.every(x=>valid(x.sold_amount)&&valid(x.cost)&&valid(x.sold_worth))&&
      total(stock,x=>x.sold_worth)===gross)
     return {value:total(stock,x=>x.sold_amount*x.cost),source:'Sold quantities × unit cost. Stock sales reconcile to daily revenue.'};
   const latest=data.incomechart?.chart?.reduce((a,b)=>!a||a.timestamp<b.timestamp?b:a,null);
   if(latest&&latest.income===gross&&Math.abs(latest.timestamp-data.time)<86400){
     const value=chartCost(latest,stock);
     if(value!=null)return {value,source:'Latest chart quantities × current costs. Item sales reconcile to daily revenue.'};
   }
   if(stock?.length&&stock.every(x=>valid(x.cost)&&valid(x.price))&&stock.some(x=>x.price>0)){
     const model=stockModel(stock.filter(x=>x.price>0).map(x=>({cost:x.cost,rrp:x.price})));
     if(model)return {value:gross*model.rate,source:'Equal units at current positive selling prices. Sold quantities unavailable or unreconciled.'};
   }
   const model=stockModel(catalog?.items);
   return model?{value:gross*model.rate,source:'Catalogue estimate. Equal units at RRP, using public stock costs.'}:null;
 }
 function calculate(data,catalog,inputs){
   const p=data.profile,n=p.employees?.hired,gross=p.income?.daily;
   if(!valid(gross)||!valid(n))return null;
   const payroll=wageBill(p,data.employees),ad=p.advertisement_budget;
   const pay=payroll??inputs.wage*n,ads=valid(ad)?ad:inputs.ads,bonus=inputs.bonus*n/30;
   const basis=costBasis(data,catalog);
   const stock=inputs.rate!=null?gross*inputs.rate/100:basis?basis.value*inputs.bought/100:null;
   return {gross,pay,ads,bonus,other:inputs.other,stock,
     net:stock==null?null:gross-stock-pay-ads-bonus-inputs.other,
     knownWages:payroll!=null,knownAds:valid(ad),
     source:inputs.rate!=null?'Manual stock override.':basis?.source??'Stock unknown. Enter a stock cost percentage for an estimate.'};
 }
 function point(data,estimate,inputs){
   const p=data.profile;
   return {date:new Date(data.time*1000).toISOString().slice(0,10),time:data.time,name:p.name,role:data.job?.position,
     rating:p.rating,jp:jp(data,p.type?.id),staff:p.employees?.hired,customers:p.customers?.daily,
     income:p.income?.daily,funds:p.funds,trains:p.trains,environment:p.environment,efficiency:p.efficiency,
     popularity:p.popularity,advertisement_budget:p.advertisement_budget,estimate,inputs};
 }
 function merge(rows,item){
   return [...rows.filter(x=>x.date!==item.date),item].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,365);
 }
 // A separate AES-GCM key and opaque storage slot for each API key and company ID.
 async function vault(secret,id,store){
   const enc=new TextEncoder(),subtle=crypto.subtle;
   const material=await subtle.importKey('raw',enc.encode(secret),'HKDF',false,['deriveKey','deriveBits']);
   const params=purpose=>({name:'HKDF',hash:'SHA-256',salt:enc.encode('ScarletWatch-v1-'+id),info:enc.encode(purpose)});
   const key=await subtle.deriveKey(params('totals'),material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const slot='scarlet.totals.'+Array.from(new Uint8Array(await subtle.deriveBits(params('slot'),material,128)),n=>n.toString(16).padStart(2,'0')).join('');
   const decode=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
   const encode=buf=>{
     const a=new Uint8Array(buf);let s='';
     for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));
     return btoa(s);
   };
   return {
     async read(){
       const raw=store.getItem(slot);if(!raw)return [];
       const obj=JSON.parse(raw);
       const text=await subtle.decrypt({name:'AES-GCM',iv:decode(obj.iv)},key,decode(obj.data));
       return JSON.parse(new TextDecoder().decode(text));
     },
     async write(rows,allowed){
       const iv=crypto.getRandomValues(new Uint8Array(12));
       const data=await subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(rows)));
       if(allowed())store.setItem(slot,JSON.stringify({iv:encode(iv),data:encode(data)}));
     },
     erase(){store.removeItem(slot);}
   };
 }
 return {isDirector,jp,wageBill,chartCost,costBasis,calculate,point,merge,vault};
})();
if(typeof module!=='undefined')module.exports=Employer;
