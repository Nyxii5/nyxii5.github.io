'use strict';
(()=>{
 const {get:$,el,num,cash,colour,cards,table,valid,market}=Research;
 const E=Employer;
 const time=stamp=>valid(stamp)&&stamp>0?new Date(stamp*1000).toISOString().slice(0,16).replace('T',' ')+' TCT':'—';
 const pct=v=>valid(v)?num(v)+'%':'—';
 const status=s=>$('status').textContent=s;
 let key='',session=null,data,storage,history=[],catalogue,panel,busy=false,nextAt=0,lastAuto='',publicData,writing=false;
 const fields=[...$('assumptions').querySelectorAll('input')];
 const resetExport=ChatReport.mount('company',include=>{
   if(!data||busy)throw Error('loading');
   const out={panel,book:catalogue};
   if(include){
     const m=estimate();if(!m)throw Error('inputs');
     out.own={id:data.profile.id,point:E.point(data,m.estimate,m.inputs),history};
   }
   return out;
 });
 function clearData(){
   resetExport();
   data=null;storage=null;history=[];writing=false;
   $('workspace').hidden=true;
   for(const id of ['access','raw','summary','history','saved','public','model','result','name','role','team','news','income','apps','inventory'])$(id).replaceChildren();
 }
 function lock(value){
   busy=value;$('load').disabled=$('key').disabled=value;$('stop').hidden=!value;
   $('load').textContent=key?'Refresh my company':'Load my company';
 }
 function clear(){
   session?.abort();session=null;key='';$('key').value='';$('auto').checked=$('save').checked=false;
   clearData();lock(false);fields.forEach(x=>x.value=x.defaultValue);
   status('Session cleared.');
 }
 function stop(message){
   session?.abort();session=null;key='';$('auto').checked=false;clearData();lock(false);status(message);
 }
 const problem=message=>Object.assign(new Error(),{safe:message});
 async function request(path,signal){
   const wait=nextAt-Date.now();
   if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
   signal.throwIfAborted();
   const url=new URL('https://api.torn.com/v2/'+path);
   url.searchParams.set('comment','ScarletCompany');
   nextAt=Date.now()+4100;
   const res=await fetch(url,{headers:{Authorization:'ApiKey '+key},credentials:'omit',cache:'no-store',
     referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
   const obj=await res.json().catch(()=>null);
   signal.throwIfAborted();
   const code=obj?.error?.code;
   if([5,8,14].includes(code)||res.status===429){
     nextAt=Date.now()+60000;throw problem('Torn rate limit or block. Session stopped. Wait before retrying.');
   }
   if([1,2,10,13,18].includes(code)||res.status===401)throw problem('Key unavailable or invalid. Check your Torn API settings.');
   if(res.status>=500||[9,12,15,17,24].includes(code))throw problem('Torn is temporarily unavailable. Try again later.');
   if(obj?.error||!res.ok||!obj)return {error:Number.isInteger(code)?'Torn error '+code:'HTTP '+res.status};
   return {obj};
 }
 function raw(label,value){
   const box=el('details');box.append(el('summary',label));
   box.ontoggle=()=>{
     if(box.open&&box.childElementCount===1)box.append(el('pre',JSON.stringify(value,null,2)));
   };
   return box;
 }
 const stats=s=>s?[s.manual_labor,s.intelligence,s.endurance].map(num).join(' / '):'—';
 function show(){
   const p=data.profile,j=data.job;
   $('role').textContent=[p.type?.name,j?.position,j&&num(j.days_in_company)+' days in company'].filter(Boolean).join(' · ');
   $('name').textContent=p.name+' #'+p.id+' · '+p.rating+'★';
   $('summary').replaceChildren(cards([
     ['Daily sales',cash(p.income?.daily)],['Weekly sales',cash(p.income?.weekly)],['Staff',num(p.employees?.hired)+' / '+num(p.employees?.capacity)],
     ['Daily customers',num(p.customers?.daily)],['Weekly customers',num(p.customers?.weekly)],['Company age',num(p.days_old)+' days'],
     ['Popularity',pct(p.popularity)],['Efficiency',pct(p.efficiency)],['Environment',pct(p.environment)],['Trains',num(p.trains)],
     ['Funds',cash(p.funds)],['Advertising',cash(p.advertisement_budget)],['Value',cash(p.value)],['Your industry JP',num(E.jp(data,p.type?.id))]
   ]),el('p','Director · '+(p.director?.name??'—')+' · Applications '+(p.applications_allowed?'open':'closed')),
     el('p','Staff room · '+(p.upgrades?.staff_room??'—')+' · Storage · '+(p.upgrades?.storage??'—')+' · Capacity '+num(p.upgrades?.storage_capacity)),
     el('p','Your working stats (MAN / INT / END) · '+stats(data.workstats)),
     el('small','A dash means Torn did not supply this field. See the access report for details.'));
   $('access').replaceChildren(table(['Selection','Result'],Object.entries(data.report)));
   $('raw').replaceChildren(...Object.entries(data).filter(([k])=>k!=='report'&&k!=='time').map(([k,v])=>raw(k,v)));
   const empty=(id,k)=>$(id).replaceChildren(el('p',data.report[k]==='Loaded'?'No entries returned.':data.report[k]||'Unavailable.'));
   const employees=data.employees;
   if(employees?.length){
     const rows=employees.map(x=>[x.name,x.position?.name,x.effectiveness?.total??'—',stats(x.stats),
       cash(x.wage),num(x.days_in_company),x.effectiveness?.addiction,x.effectiveness?.inactivity,
       x.status?.state,time(x.last_action?.timestamp),x.value]);
     $('team').replaceChildren(table(['Name','Role','Effectiveness','MAN / INT / END','Wage','Days','Addiction','Inactivity','Status','Last active','Value'],rows),
       el('small','Open employees under returned fields for every effectiveness component and join date where available.'));
   }else empty('team','employees');
   if(data.stock?.length){
     $('inventory').replaceChildren(table(['Product','On hand','Ordered','Sold','Cost','RRP','Price','Sales','Replacement'],data.stock.map(x=>
       [x.name,num(x.in_stock),num(x.on_order),num(x.sold_amount),cash(x.cost),cash(x.rrp),cash(x.price),cash(x.sold_worth),
         valid(x.cost)&&valid(x.sold_amount)?cash(x.cost*x.sold_amount):'—'])),
       el('p','Stock values are shown as returned. Replacement assumes every sold unit is repurchased.'));
   }else empty('inventory','stock');
   const chart=data.incomechart;
   if(chart?.chart?.length){
     const days=[...chart.chart].sort((a,b)=>b.timestamp-a.timestamp);
     $('income').replaceChildren(el('p',num(days.length)+' days · '+cash(chart.totals?.income)+' gross · Current costs applied to historical quantities.'),
       table(['Date','Gross','Replacement','After stock'],days.map(x=>{
         const c=E.chartCost(x,data.stock);return [time(x.timestamp).slice(0,10),cash(x.income),cash(c),cash(c==null?null:x.income-c)];
       })));
   }else empty('income','incomechart');
   if(data.news?.length){
     $('news').replaceChildren(el('p','Latest '+num(data.news.length)+' entries returned across news categories.'),
       ...data.news.map(x=>el('p',time(x.timestamp)+' · '+String(x.text).replace(/<[^>]*>/g,''))));
   }else empty('news','news');
   if(data.applications?.length){
     $('apps').replaceChildren(...data.applications.map(x=>raw((x.player?.name??'Applicant')+' · '+x.status+' · expires '+time(x.expires_at),x)));
   }else empty('apps','applications');
   const c=panel?.companies?.[p.id];
   if(c&&c.type===p.type?.id){
     $('public').replaceChildren(el('p',num(c.days.length)+' observed dates · '+cash(c.days.reduce((s,x)=>s+x[3],0))+' total gross · Public snapshots can predate your employment.'),
       table(['Date','Rating','Staff','Sales','Customers','Age'],[...c.days].reverse().map(([i,s,h,g,n,a])=>[panel.dates[i],s+'★',num(h),cash(g),num(n),num(a)])));
   }else $('public').textContent=panel?'No matching public observations in this window.':'Could not load public history. Private results are still available.';
   drawHistory();estimate();
   $('workspace').hidden=false;
 }
 function drawHistory(){
   $('history').replaceChildren(history.length?table(['Date','Stars','Net est.','Gross','Stock est.','Payroll','Ads','Staff','JP','Efficiency','Funds','Trains'],
     history.map(x=>[x.date,x.rating+'★',cash(x.estimate?.net),cash(x.income),cash(x.estimate?.stock),cash(x.estimate?.pay),cash(x.estimate?.ads),num(x.staff),num(x.jp),pct(x.efficiency),cash(x.funds),num(x.trains)])):
     el('p','No private snapshots saved for this company and key.'));
   if(history.length)$('history').append(raw('Saved totals and assumptions',history));
   $('erase').disabled=!storage||writing;
   $('record').disabled=!storage||writing||fields.some(x=>!x.validity.valid);
 }
 function estimate(){
   if(!data)return;
   const p=data.profile;
   $('wage').disabled=E.wageBill(p,data.employees)!=null;
   $('ads').disabled=valid(p.advertisement_budget);
   $('bought').disabled=$('rate').value!=='';
   const bad=fields.some(x=>!x.validity.valid);
   $('record').disabled=bad||!storage||writing;
   $('result').replaceChildren();
   if(bad){$('model').textContent='Check the highlighted values.';return;}
   const inputs=Object.fromEntries(fields.map(x=>[x.id,x.value===''?null:Number(x.value)]));
   const e=E.calculate(data,catalogue?.types?.[p.type?.id],inputs);
   if(!e){$('model').textContent='No daily sales or staff count returned.';return {inputs,estimate:null};}
   $('model').replaceChildren(el('p',e.source,'accent'),el('p',(e.knownWages?'API wages':'Assumed wages')+' · '+(e.knownAds?'API advertising':'Assumed advertising')+' · Bonuses and other expenses are assumptions.'));
   $('result').replaceChildren(cards([['Estimated net / day',cash(e.net),colour(e.net)],['Daily sales',cash(e.gross)],['Stock estimate',cash(e.stock)],['Wages',cash(e.pay)],['Bonus provision',cash(e.bonus)],['Ads + other',cash(e.ads+e.other)]]));
   return {inputs,estimate:e};
 }
 async function save(){
   if(!storage||writing||!data)return;
   const m=estimate();if(!m)return;
   const active=session,allowed=()=>active===session&&!active.signal.aborted;
   const item=E.point(data,m.estimate,m.inputs);
   writing=true;drawHistory();
   try{
     const rows=E.merge(await storage.read(),item);
     if(!allowed())return;
     await storage.write(rows,allowed);
     if(allowed()){history=rows;$('saved').textContent='Saved '+item.date+' on this device.';}
   }catch{if(allowed())$('saved').textContent='Unable to save. Check browser storage permissions or space.';}
   finally{if(allowed()){writing=false;drawHistory();}}
 }
 async function connect(){
   if(busy||writing)return;
   const entered=$('key').value.trim();$('key').value='';
   const next=entered||key;
   if(!/^[a-zA-Z0-9]{16}$/.test(next)){stop('Enter a 16-character Torn key.');return;}
   const previous=data?.profile?.id;
   if(entered&&entered!==key)fields.forEach(x=>x.value=x.defaultValue);
   key=next;session?.abort();clearData();lock(true);
   const active=session=new AbortController(),signal=active.signal;
   const out={report:{}};
   // Same public URLs for every visitor. No private data goes to GitHub.
   if(!publicData||publicData.date!==today())publicData={date:today(),ready:Promise.all([
     market('catalogue.json').catch(()=>null),market('panel.json.gz').catch(()=>null)])};
   async function read(path,k){
     status('Reading '+k+' from Torn…');
     const {obj,error}=await request(path,signal);
     signal.throwIfAborted();
     if(!obj||!Object.hasOwn(obj,k)){
       out.report[k]=error||'No data';return false;
     }
     out.report[k]='Loaded';out[k]=obj[k];return true;
   }
   try{
     const hasJob=await read('user/job','job');
     if(hasJob&&out.job?.type!=='company')throw problem('No player-run employer found. Refresh after joining a company.');
     if(!await read('company/profile','profile')||!out.profile?.id)
       throw problem('Company profile unavailable. Check your employment and key permissions. '+out.report.profile);
     if(hasJob&&out.job.id!==out.profile.id)throw problem('Employment changed during the refresh. Reload to confirm your new company.');
     if(previous&&previous!==out.profile.id){
       fields.forEach(x=>x.value=x.defaultValue);
       $('save').checked=false;
     }
     await read('company/employees','employees');
     const extended=valid(out.profile.advertisement_budget)||out.employees?.some(x=>x.stats);
     const director=E.isDirector(out.job)||out.employees?.some(e=>valid(e.wage));
     await read('user/jobpoints','jobpoints');
     await read('user/workstats','workstats');
     await read('company/stock','stock');
     await read('company/news?cat=all&limit=100&striptags=true','news');
     await read('company/applications','applications');
     if(director||!hasJob)await read('company/incomechart?cat=full','incomechart');
     else out.report.incomechart='Director only';
     status('Confirming current employer…');
     const end=await request('company/profile',signal);
     if(end.obj?.profile?.id!==out.profile.id)throw problem('Could not confirm the same employer. Refresh to try again.');
     out.profile=end.obj.profile;out.time=Math.floor(Date.now()/1000);
     const [prices,historyData]=await publicData.ready;
     signal.throwIfAborted();
     catalogue=prices;panel=historyData;
     if(!panel||!catalogue)publicData=null;
     let local=null,rows=[],warning='';
     try{local=await E.vault(key,out.profile.id,localStorage);rows=await local.read();}
     catch{warning='Browser storage unavailable or encrypted history unreadable.';}
     signal.throwIfAborted();
     data=out;storage=local;history=rows;
     show();$('saved').textContent=warning;
     status('Updated '+time(out.time)+' · '+(extended?'Extended fields returned.':'Basic company fields returned.')+' See access report for unavailable sections.');
     if(afterClose())lastAuto=today();
     if($('save').checked&&storage&&!warning)await save();
   }catch(err){
     if(!signal.aborted)stop((err.safe||'Could not finish the refresh. Check connectivity and retry.')+' Key cleared.');
   }finally{if(active===session)lock(false);}
 }
 const today=()=>new Date().toISOString().slice(0,10);
 const afterClose=()=>new Date().toISOString().slice(11,16)>='18:30';
 function scheduled(){
   if(key&&data&&!busy&&!writing&&!document.hidden&&$('auto').checked&&afterClose()&&lastAuto!==today()){
     lastAuto=today();connect();
   }
 }
 $('load').onclick=connect;$('stop').onclick=()=>stop('Stopped. Key cleared.');$('clear').onclick=clear;
 $('record').onclick=save;$('assumptions').oninput=estimate;
 $('erase').onclick=()=>{
   if(storage&&!writing&&confirm('Erase all saved totals for this employer and key from this browser?')){
     try{storage.erase();history=[];$('save').checked=false;drawHistory();$('saved').textContent='Saved totals erased.';}
     catch{$('saved').textContent='Could not erase history. Check browser storage permissions.';}
   }
 };
 window.addEventListener('pagehide',clear);
 document.addEventListener('visibilitychange',scheduled);setInterval(scheduled,60000);
})();
