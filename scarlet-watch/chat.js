'use strict';
// Render only named fields. Never serialize a page, storage object, request or raw API response.
const ChatReport=(()=>{
 const R=typeof module==='undefined'?Research:require('./research.js');
 const base={wage:50000,bonus:300000,ads:200000,other:0,price:100,bought:100};
 const standard={period:30,days:7,minStaff:10,age:0};
 const safe=s=>String(s).replace(/[|\x00-\x1f\x7f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,100);
 const fmt=x=>x==null||!Number.isFinite(x)?'-':Math.round(x);
 const sum=(a,f)=>a.reduce((s,v)=>s+f(v),0);
 const med=(a,f)=>fmt(R.median(a.map(f)));
 const roleOrder=['Chandler','Salesperson','Trainer','Quality Controller','Cleaner','Bookkeeper','Unassigned'];
 function roles(counts){
   if(!counts)return '-';
   const other=Object.entries(counts).filter(([k])=>!roleOrder.includes(k));
   return roleOrder.slice(0,4).map(k=>counts[k]||0).join('/')+
     [...roleOrder.slice(4).map(k=>[k,counts[k]]),...other].filter(([,n])=>n).map(([k,n])=>' +'+fmt(n)+' '+safe(k)).join('');
 }
 function benchmarks(add,panel,book,scenario){
   const totals={};
   for(const c of Object.values(panel.companies)){
     const [i,s,,gross]=c.days.at(-1);
     if(i!==panel.dates.length-1)continue;
     const total=totals[c.type]??={n:0,ten:0,gross:0};
     total.n++;total.gross+=gross;total.ten+=Number(s===10);
   }
   const p=scenario?.p||base;
   const filters=scenario?[scenario.filter]:['7','10'].map(star=>({...standard,star}));
   const groups=filters.map(f=>R.cohort(panel,f));
   const f=filters[0];
   add('=== INDUSTRIES | public sales, modelled daily operating net ===');
   add('Prices '+book.date+' | last '+f.period+' days | min '+f.days+' qualifying days per ID | staff >= '+f.minStaff+' | max age '+(f.age||'any')+' days');
   add('Wage/person/day '+p.wage+' | bonus/person/30d '+p.bonus+' | ads/day '+p.ads+' | other/day '+p.other+' | price % RRP '+p.price+' | bought % '+p.bought);
   add('Stock = gross x sum(unit weights x cost) / sum(unit weights x RRP) x bought% / price%. Equal units unless shown. No listed cost counts as zero.');
   add('Net = sales less replacement stock, pay, bonus provision, ads and other. Medians of company means on qualifying days. Not actual profit. Small samples below 10.');
   add('Type | latest firms,10-star count,total daily gross | '+filters.map(v=>(v.star===''?'all':v.star)+' stars: n,gross,stock,net').join(' | '));
   for(const [id,t] of Object.entries(book.types)){
     const b=totals[id],model=scenario?.models[id]??R.stockModel(t.items);
     const columns=groups.map(g=>{
       const r=R.compare(g.get(id)||[],model,p);
       return r?[r.n,fmt(r.gross),fmt(r.stock),fmt(r.net)].join(','):'0,-,-,-';
     });
     add([safe(t.name),b?[b.n,b.ten,b.gross].join(','):'0,0,0',...columns].join('|'));
     if(scenario?.weights[id]||['8','10','23','32'].includes(id)||scenario?.selected===id)
       add('  item cost/RRP x units | '+t.items.map((v,i)=>safe(v.name)+' '+v.cost+'/'+v.rrp+'x'+(scenario?.weights[id]?.[i]??1)).join(', '));
   }
 }
 function candles(add,panel,latest,watch,detailed,ledger){
   const shops=latest.shops;
   add('=== CANDLE SHOPS | latest stars, count, median daily, median trailing 7d ===');
   for(let s=0;s<=10;s++){
     const rows=shops.filter(x=>x.rating===s);
     if(rows.length)add([s,rows.length,med(rows,x=>x.daily_income),med(rows,x=>x.weekly_income)].join('|'));
   }
   const moves=latest.moves.filter(x=>x[3]===6&&x[4]===7);
   add('Star changes over '+latest.coverage+' available dates in last 28 days | 6->7 '+moves.length+
     ' | 7->6 '+latest.moves.filter(x=>x[3]===7&&x[4]===6).length+' | 9->10 '+latest.moves.filter(x=>x[3]===9&&x[4]===10).length+
     ' | median pre-7 weekly gross '+med(moves,x=>x[5]));
   add('Youngest 6->7 moves (up to 5) | date|ID|name|age at promotion|prior weekly gross');
   for(const x of [...moves].sort((a,b)=>a[7]-b[7]).slice(0,5))add([x[0],x[1],safe(x[2]),x[7],x[5]].join('|'));
   const teams=new Map();
   for(const c of shops){
     if(c.rating!==10||!c.roster)continue;
     const age=(Date.parse(latest.date)-Date.parse(c.roster.date))/86400000;
     if(!(age>=0&&age<=7))continue;
     const t=roles(c.roster.counts);
     if(!teams.has(t))teams.set(t,[]);
     teams.get(t).push(c.weekly_income);
   }
   add('Roles = Chandler/Salesperson/Trainer/Quality Controller + others. Observed check dates only.');
   add('Most frequent 10-star teams checked within 7 days | roles|count|median weekly gross');
   for(const [t,values] of [...teams].sort((a,b)=>b[1].length-a[1].length).slice(0,8))
     add([t,values.length,fmt(R.median(values))].join('|'));
   const byID=new Map(shops.map(s=>[s.id,s])),end=panel.dates.length-1;
   const young=shops.filter(x=>x.days_old<=90&&x.employees_hired>=8);
   const leaders=[...young].sort((a,b)=>b.weekly_income-a.weekly_income).slice(0,8);
   const sinceZero=Object.values(panel.companies).filter(c=>c.type===8&&c.days[0][5]===0);
   add('Seen from age zero within window '+sinceZero.length+' | still listed '+sinceZero.filter(c=>c.days.at(-1)[0]===end).length+
     ' | current age <=90 and 8+ staff '+young.length);
   const ids=new Set([...watch,...leaders.map(x=>x.id)]);
   add('WATCH + top 8 young by weekly gross | W=watchlist Y=leader. Sales totals include observed days only.');
   add('Label|ID|name|last date|age|stars|staff|daily|weekly|7d change in weekly|observed gross|dates|complete from age 0|role check|roles');
   for(const id of ids){
     const c=panel.companies[id],s=byID.get(id),h=ledger?.profiles.get(id);
     const tag=(watch.has(id)?'W':'')+(leaders.includes(s)?'Y':'');
     if(!c||c.type!==8){add(tag+'|'+id+'|no Candle Shop record in window');continue;}
     const [i,stars,staff,daily,,age]=c.days.at(-1);
     const complete=c.days[0][5]===0&&i-c.days[0][0]+1===c.days.length;
     const trail=s?.trail;
     const prior=trail?.at(-8);
     const check=s?.roster;
     add([tag,id,safe(c.name),panel.dates[i],age,stars,staff,daily,s?.weekly_income??'-',prior==null?'-':s.weekly_income-prior,
       sum(c.days,x=>x[3]),c.days.length,complete?'yes':'partial',check?.date??'-',roles(check?.counts)].join('|'));
     if(watch.has(id)&&h){
       add('  Archive '+h.points[0].date+' to '+h.last.date+' | '+h.points.length+' dates | total '+h.last.total+' | '+
         (h.last.complete?'complete from age 0':'partial')+' | latest star milestones '+h.milestones.slice(-10).map(m=>m.p.date+'='+m.p.stars).join(' '));
       if(h.checks.length)add('  Recent role checks '+h.checks.slice(-5).map(x=>x.date+'='+roles(x.roles)).join(' '));
     }
     if(detailed&&watch.has(id))dailyRows(add,panel,c);
   }
 }
 function dailyRows(add,panel,c){
   add('  Date,stars,staff,gross,customers,age');
   for(const [i,...v] of c.days)add('  '+[panel.dates[i],...v].join(','));
 }
 function employer(add,own,panel,detailed){
   // Only allow numeric totals and known labels. Never read employee, applicant or news payloads.
   const {point:p,id,history}=own,e=p.estimate||{},input=p.inputs||{};
   add('=== PRIVATE | MY COMPANY | plaintext, review before sharing ===');
   add('Company '+safe(p.name)+' #'+fmt(id)+' | captured '+new Date(p.time*1000).toISOString()+' | industry JP '+fmt(p.jp));
   add('Stars '+fmt(p.rating)+' | staff '+fmt(p.staff)+' | sales '+fmt(p.income)+' | customers '+fmt(p.customers)+' | funds '+fmt(p.funds)+
     ' | efficiency '+fmt(p.efficiency)+' | environment '+fmt(p.environment)+' | popularity '+fmt(p.popularity)+' | trains '+fmt(p.trains));
   add('Stock estimate '+fmt(e.stock)+' | bought % '+fmt(input.bought)+' | manual cost % '+(Number.isFinite(input.rate)?input.rate:'-')+' | '+safe(e.source||'unavailable'));
   add('Total pay '+fmt(e.pay)+(e.knownWages?' (API)':' (assumed)')+' | ads '+fmt(e.ads)+(e.knownAds?' (API)':' (assumed)')+
     ' | bonus provision '+fmt(e.bonus)+' | other '+fmt(e.other)+' | estimated net '+fmt(e.net));
   const saved=history.filter(x=>x.date!==p.date).slice(0,detailed?30:7);
   if(saved.length){
     add('Previous saved totals | date,stars,staff,gross,estimated net,efficiency,environment,trains');
     for(const x of saved)add([safe(x.date),...[x.rating,x.staff,x.income,x.estimate?.net,x.efficiency,x.environment,x.trains].map(fmt)].join(','));
   }
   const c=panel.companies[id];
   if(c){
     add('Employer public window | '+c.days.length+' dates | observed gross '+sum(c.days,x=>x[3])+' | may predate employment');
     if(detailed)dailyRows(add,panel,c);
   }
 }
 function build({panel,book,latest,scenario,watch=new Set(),ledger,own,detailed=false,now=new Date()}){
   if(latest.date!==panel.dates.at(-1)||!latest.shops.length||!book.types[8])throw Error('Snapshot mismatch');
   const lines=[],add=s=>lines.push(s);
   add('SCARLET WATCH 1.0 | '+(own?'INCLUDES PRIVATE TOTALS':'PUBLIC DATA')+' | TCT (UTC) | Torn dollars | missing = -');
   add('Generated '+now.toISOString()+' | market '+panel.dates[0]+' to '+latest.date+' | missing dates '+(panel.missing.join(', ')||'none'));
   add('Source Nyxii5/nyxii5.github.io @ scarlet-data | '+Object.keys(book.types).length+' types | '+Object.keys(panel.companies).length+' observed firms | '+latest.shops.length+' current Candle Shops');
   add('Purpose: Scarlet Flame launch from scratch, competitive wages and loyalty bonuses, target 7 then 10 stars.');
   if(own)employer(add,own,panel,detailed);
   candles(add,panel,latest,watch,detailed,ledger);
   benchmarks(add,panel,book,scenario);
   add('=== END SCARLET WATCH ===');
   const stamp=now.toISOString().slice(0,19).replace(/[T:]/g,'-');
   return {filename:'SCARLET_WATCH_'+(own?'PRIVATE_':'')+stamp+'_TCT.txt',text:lines.join('\n')+'\n'};
 }
 function mount(page,read){
   const host=R.get('chatExport'),button=R.el('button','Export chat .txt'),info=R.el('small'),extra=R.el('details');
   const line=R.el('div',null,'chatLine'),status=R.el('small');
   status.setAttribute('role','status');button.type='button';
   info.textContent=page==='profit'?'All industries with your current cost settings, plus Candle Shop research.':
     'All industries at 7★ and 10★ with default costs, plus Candle Shop research.';
   line.append(button,info);
   extra.append(R.el('summary','Export options'));
   function option(label,on=false){
     const box=R.el('input'),wrap=R.el('label');
     box.type='checkbox';box.checked=on;box.autocomplete='off';
     wrap.append(box,document.createTextNode(label));extra.append(wrap);return box;
   }
   const includeWatch=option('Include my watched shops and their public results',true);
   const detail=option('Add daily rows for watched shops and any included employer (up to 30 days)');
   const priv=page==='company'?option('Include private employer totals in plain text'):null;
   if(priv)extra.append(R.el('small','Includes employer name and ID, JP, funds, performance, aggregate costs and up to 7 previous saved totals (30 with daily rows). Review before sharing.'));
   extra.append(R.el('small','No API keys, employee records, applications, news or recruitment data. Download only. Nothing is uploaded.'));
   host.append(line,extra,status);
   let revision=0,objectURL=null,timer;
   function release(){
     if(objectURL)URL.revokeObjectURL(objectURL);
     objectURL=null;clearTimeout(timer);status.replaceChildren();
   }
   function reset(){
     revision++;release();button.disabled=false;
     if(priv)priv.checked=false;
     button.textContent='Export chat .txt';
   }
   window.addEventListener('pagehide',reset);
   extra.onchange=()=>{
     revision++;release();button.disabled=false;
     button.textContent=priv?.checked?'Export private .txt':'Export chat .txt';
   };
   button.onclick=async()=>{
     const stamp=++revision;
     release();button.disabled=true;
     status.textContent='Preparing one text file…';
     try{
       const options=read(!!priv?.checked);
       options.detailed=detail.checked;
       if(!includeWatch.checked)options.watch=new Set();
       if(!options.watch){
         try{options.watch=new Set(JSON.parse(localStorage.getItem('scarlet-watch:ids:v1')||'[]').filter(Number.isSafeInteger));}
         catch{options.watch=new Set();}
       }
       const [panel,book,latest]=await Promise.all([options.panel||R.market('panel.json.gz'),
         options.book||R.market('catalogue.json'),options.latest||R.market('latest.json')]);
       if(stamp!==revision)return;
       const result=build({...options,panel,book,latest});
       const blob=new Blob([result.text],{type:'text/plain;charset=utf-8'});
       objectURL=URL.createObjectURL(blob);
       const link=R.el('a','Download again');link.download=result.filename;link.href=objectURL;
       status.replaceChildren(document.createTextNode((options.own?'Private · ':'')+(blob.size/1024).toFixed(1)+' KB · '+latest.date+' TCT · '),link);
       link.click();
       timer=setTimeout(release,60000);
     }catch(e){
       if(stamp===revision)status.textContent=e.message==='inputs'?'Check the cost inputs and product mix before exporting.':
         e.message==='loading'?'Wait for the data to load and try again.':
         e.message==='Snapshot mismatch'?'The archive is updating. Refresh the page and try again.':
         'Could not prepare the export. Check your connection and retry.';
     }finally{if(stamp===revision)button.disabled=false;}
   };
   return reset;
 }
 return {build,mount};
})();
if(typeof module!=='undefined')module.exports=ChatReport;
