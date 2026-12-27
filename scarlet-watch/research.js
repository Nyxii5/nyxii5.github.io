'use strict';
const Research=(()=>{
  const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
  const sum=a=>a.reduce((s,x)=>s+x,0);
  function median(a){
    if(!a.length)return null;
    const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);
    return (b[i]+b[b.length-1-i])/2;
  }
  function stockModel(items){
    if(!Array.isArray(items)||items.some(i=>!valid(i.cost)||!valid(i.rrp)))return null;
    if(!items.some(i=>i.cost>0))return {rate:0,min:0,max:0,mode:'No listed cost'};
    if(items.some(i=>i.rrp===0&&i.cost>0))return null;
    const sell=items.filter(i=>i.rrp>0);
    const ratios=sell.map(i=>i.cost/i.rrp);
    return {rate:sum(sell.map(i=>i.cost))/sum(sell.map(i=>i.rrp)),min:Math.min(...ratios),
      max:Math.max(...ratios),mode:'Equal units'};
  }
  function estimate(gross,staff,model,p){
    const pay=staff*(p.wage+p.bonus/30);
    const base={gross,staff,pay,ads:p.ads,overhead:pay+p.ads+p.other};
    if(!model)return {...base,stock:null,net:null,low:null,high:null};
    const factor=gross*p.bought/p.price;
    const stock=factor*model.rate,before=gross-base.overhead;
    return {...base,stock,net:before-stock,low:before-factor*model.max,high:before-factor*model.min};
  }
  // Average only matching days within each ID, then give every qualifying company equal weight.
  function cohort(panel,filter){
    const start=panel.dates.length-filter.period,groups=new Map();
    for(const [id,c] of Object.entries(panel.companies)){
      const days=c.days.filter(([i,s,h,,,age])=>i>=start&&(filter.star===''||s===+filter.star)&&
        h>=filter.minStaff&&(!filter.age||age<=filter.age));
      if(days.length<filter.days)continue;
      if(!groups.has(String(c.type)))groups.set(String(c.type),[]);
      const mean=i=>sum(days.map(row=>row[i]))/days.length;
      groups.get(String(c.type)).push({id,name:c.name,staff:mean(2),gross:mean(3),n:days.length});
    }
    return groups;
  }
  function compare(group,model,p){
    if(!group.length)return null;
    const rows=group.map(c=>({...c,...estimate(c.gross,c.staff,model,p)}));
    const med=k=>rows.some(r=>r[k]==null)?null:median(rows.map(r=>r[k]));
    return {n:rows.length,rows,gross:med('gross'),staff:med('staff'),pay:med('pay'),stock:med('stock'),
      net:med('net'),low:med('low'),high:med('high')};
  }
  const cash=n=>n==null||!Number.isFinite(n)?'—':(n<0?'−':'')+'$'+Math.round(Math.abs(n)).toLocaleString('en-GB');
  const num=n=>valid(n)?n.toLocaleString('en-GB',{maximumFractionDigits:1}):'—';
  const colour=x=>x==null?'':x>=0?'good':'bad';
  const el=(tag,text,cls)=>{
    const e=document.createElement(tag);
    if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
  };
  const get=id=>document.getElementById(id);
  function table(cols,rows){
    const box=el('div',null,'scroll'),t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();
    for(const col of cols)head.append(el('th',col));
    for(const row of rows){
      const r=body.insertRow();
      for(const x of row){
        const cell=r.insertCell();
        if(x instanceof Node)cell.append(x);else cell.textContent=x??'—';
      }
    }
    box.append(t);return box;
  }
  function cards(list){
    const parent=el('div',null,'cards');
    for(const [label,val,cls] of list){
      const box=el('div');box.append(el('small',label),el('b',val??'—',cls));parent.append(box);
    }
    return parent;
  }
  async function market(file){
    if(!['latest.json','panel.json.gz','catalogue.json'].includes(file))throw Error();
    const root='Nyxii5/nyxii5.github.io/',path=file==='latest.json'?file:'days/market/'+file;
    const urls=['https://raw.githubusercontent.com/'+root+'scarlet-data/'+path,
      'https://api.github.com/repos/'+root+'contents/'+path+'?ref=scarlet-data'];
    for(const [i,url] of urls.entries()){
      try{
        const res=await fetch(url,{headers:i?{Accept:'application/vnd.github.raw+json'}:{},credentials:'omit',
          cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
        if(!res.ok)throw Error();
        let bytes=await res.arrayBuffer();
        if(new Uint8Array(bytes)[0]===31)
          bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        const obj=JSON.parse(new TextDecoder().decode(bytes));
        if(file==='latest.json'?!obj.shops?.length||!obj.date:file==='panel.json.gz'?obj.version!==1||!obj.companies||!obj.dates?.length:!obj.types)throw Error();
        return obj;
      }catch(e){if(i)throw e;}
    }
  }
  return {get,valid,median,stockModel,estimate,cohort,compare,cash,num,colour,el,table,cards,market};
})();
if(typeof module!=='undefined')module.exports=Research;
