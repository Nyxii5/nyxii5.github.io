'use strict';
// Numeric IDs from Torn's company directory. Retain unfamiliar types by ID.
const Industries=(()=>{
  const names=['','Hair Salon','Law Firm','Flower Shop','Car Dealership','Clothing Store',
    'Gun Shop','Game Shop','Candle Shop','Toy Shop','Adult Novelties','Cyber Cafe','Grocery Store',
    'Theater','Sweet Shop','Cruise Line','Television Network',null,'Zoo','Firework Stand',
    'Property Broker','Furniture Store','Gas Station','Music Store','Nightclub','Pub','Gents Strip Club',
    'Restaurant','Oil Rig','Fitness Center','Mechanic Shop','Amusement Park','Lingerie Store',
    'Meat Warehouse','Farm','Software Corporation','Ladies Strip Club','Private Security Firm',
    'Mining Corporation','Detective Agency','Logistics Management'];
  const title=id=>names[Number(id)]||(/^\d+$/.test(id)?'Type '+id:id);
  const fmt=v=>v>=1e9?'$'+(v/1e9).toFixed(2)+'b':short(v);
  let index,companies,request=0;
  function refreshTable(){
    if(!index)return;
    const date=byId('marketDate').value,id=byId('industry').value,sort=byId('marketSort').value;
    const all=index.dates[date];
    const total=Object.values(all).reduce((n,x)=>n+x.companies,0);
    const days=Object.keys(index.dates).sort();
    byId('industrySummary').textContent=number(total)+' companies · '+Object.keys(all).length+' types · '+
      days.length+' snapshots from '+days[0]+' to '+days.at(-1)+(index.missing.length?' · Missing '+index.missing.join(', '):'');
    const list=id?days.filter(d=>d<=date&&index.dates[d][id]).reverse().map(d=>[d,index.dates[d][id]]):
      Object.entries(all).sort((a,b)=>b[1][sort]-a[1][sort]).map(([key,stats])=>[title(key),stats]);
    byId('marketTable').replaceChildren(table([id?'Date':'Industry','Companies','10★','Staff','Daily sales','7-day sales','Customers / day'],
      list.map(([key,s])=>[key,number(s.companies),number(s.ten_star),number(s.staff),fmt(s.daily_income),fmt(s.weekly_income),number(s.daily_customers)])));
    draw();
  }
  function clear(){
    request++;
    companies=null;
    byId('directoryStatus').textContent='';
    byId('directory').replaceChildren();
    byId('loadDirectory').disabled=false;
    byId('loadDirectory').hidden=false;
  }
  function draw(){
    if(!companies)return;
    const id=byId('industry').value,stars=byId('companyStars').value,q=byId('companySearch').value.trim().toLowerCase();
    const field=({staff:'employees_hired',ten_star:'rating',companies:'weekly_income'})[byId('marketSort').value]||byId('marketSort').value;
    const rows=companies.filter(c=>(!id||String(c.type)===id)&&(!stars||c.rating===Number(stars))&&
      (c.name.toLowerCase().includes(q)||String(c.id).includes(q))).sort((a,b)=>b[field]-a[field]||a.id-b.id);
    byId('directoryStatus').textContent=number(rows.length)+' matches · '+byId('marketDate').value;
    page(byId('directory'),rows,c=>{
      const box=element('div',null,'historyRow');
      box.append(element('b',c.name+' #'+c.id),element('p',title(c.type)+' · '+c.rating+'★ · '+number(c.days_old)+' days · '+
        c.employees_hired+'/'+c.employees_capacity+' staff'),element('p',money(c.daily_income)+' today · '+money(c.weekly_income)+' this week · '+
        number(c.weekly_customers)+' weekly customers','gold'));
      return box;
    });
  }
  async function directory(){
    if(!index)return;
    const date=byId('marketDate').value,seq=++request;
    byId('loadDirectory').disabled=true;
    byId('directoryStatus').textContent='Loading '+date+'…';
    try{
      const data=await download('days/market/'+date+'.json.gz',null,obj=>Object.values(obj));
      if(seq!==request)return;
      if(data.length!==Object.values(index.dates[date]).reduce((n,s)=>n+s.companies,0))throw Error();
      companies=data;draw();byId('loadDirectory').hidden=true;
    }catch{
      if(seq===request){
        byId('loadDirectory').disabled=false;
        byId('directoryStatus').textContent='Could not load that date. Please retry.';
      }
    }
  }
  async function open(){
    if(index?.date===current.date)return;
    clear();
    byId('loadDirectory').disabled=true;
    try{
      const data=await download('days/market/index.json',null,d=>{
        if(d.version!==1||!d.dates[d.date]||!Object.keys(d.dates).every(k=>/^\d{4}-\d\d-\d\d$/.test(k)))throw Error();
        return d;
      });
      index=data;
      const dates=Object.keys(data.dates).sort().reverse();
      byId('marketDate').replaceChildren(...dates.map(d=>new Option(d,d)));
      const keys=[...new Set(Object.values(data.dates).flatMap(d=>Object.keys(d)))];
      byId('industry').replaceChildren(new Option('All industries',''),...keys.sort((a,b)=>title(a).localeCompare(title(b))).map(id=>new Option(title(id),id)));
      refreshTable();byId('loadDirectory').disabled=false;
    }catch{byId('industrySummary').textContent='Company archive unavailable. Try Refresh shortly.';}
  }
  function init(){
    for(let i=10;i>=0;i--)byId('companyStars').add(new Option(i+'★',String(i)));
    byId('marketDate').onchange=()=>{clear();refreshTable();};
    byId('industry').onchange=byId('marketSort').onchange=refreshTable;
    byId('companySearch').oninput=byId('companyStars').onchange=draw;
    byId('loadDirectory').onclick=directory;
  }
  return {init,open};
})();
