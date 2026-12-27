'use strict';
const DATA = 'https://raw.githubusercontent.com/Nyxii5/nyxii5.github.io/scarlet-data/';
const byId = id => document.getElementById(id);
const number = n => n.toLocaleString('en-GB');
const money = n => n == null ? '—' : '$' + number(n);
const short = n => n == null ? '—' : n >= 1e6 ? '$' + (n/1e6).toFixed(2) + 'm' :
  n >= 1e3 ? '$' + (n/1e3).toFixed(1) + 'k' : money(n);
function median(array) {
  if (!array.length) return null;
  const a = [...array].sort((a,b) => a-b), i = Math.floor(a.length/2);
  return (a[i] + a[a.length-1-i])/2;
}
function element(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
const cross = m => (m[3]===6 && m[4]===7) || (m[3]===7 && m[4]===6);
const planned = c => c.Chandler===3 && c.Salesperson===5 && c.Trainer===1 &&
  c['Quality Controller']===1 && Object.keys(c).length===4;
let current, filtered = [], shown = 0;
function view(id) {
  const market=id==='industries';
  byId('metrics').hidden=market;
  byId('archiveStatus').hidden=market;
  byId('status').hidden=market;
  document.querySelector('.hero h1').textContent=market?'Company market':'Candle Shop market';
  if(market)Industries.open();
  if(location.hash!=='#'+id) history.replaceState(null,'','#'+id);
  for (const tab of document.querySelectorAll('[data-view]')) {
    const selected = tab.dataset.view === id;
    tab.setAttribute('aria-pressed', String(selected));
    byId(tab.dataset.view).hidden = !selected;
  }
}
function metric(value, label, cls) {
  const cell = element('div', null, 'metric');
  cell.append(element('b', value, cls),element('small',label));
  byId('metrics').append(cell);
}
function renderMoves(target, moves) {
  const holder = byId(target);
  holder.replaceChildren();
  if (!moves.length) holder.append(element('p','No matching moves in the available snapshot pairs.'));
  for (const [date,id,name,from,to,before,after,age] of moves) {
    const line = element('div',null,'row'), a = element('div'), b = element('div');
    a.append(element('b',name),element('small',date+' · '+number(age)+' days old'));
    b.append(element('b',from+'★ → '+to+'★',from<to?'good':'bad'),element('small',short(before)+' → '+short(after)));
    line.append(a,b);
    holder.append(line);
  }
}
function filterMoves() {
  const kind = byId('kind').value;
  renderMoves('changes',current.moves.filter(m => kind==='both' ? cross(m) : kind==='all' ||
    (kind==='up' ? m[4]>m[3] : m[4]<m[3])));
}
function detailsFor(shop) {
  const item=element('details'), heading=element('summary'), name=element('span',shop.name,'shopname');
  const value=element('b',short(shop.weekly_income));
  value.append(element('small','per week'));
  name.append(element('small','#'+shop.id+' · '+number(shop.days_old)+' days'));
  heading.append(element('b',shop.rating+'★','gold'),name,value);
  const h=ledger?.profiles.get(shop.id);
  if(h){
    name.append(element('small',short(h.last.total)+(h.last.complete?' since day zero':' observed · partial'),'gold'));
    name.append(element('small',h.last.staff+' staff · '+signed(growth(h))+' vs last week'));
  }
  item.append(heading);
  item.addEventListener('toggle', () => {
    if (!item.open || item.children.length > 1) return;
    const detail=element('div',null,'detail'), stats=element('div',null,'stats');
    const avg=shop.weekly_customers ? '$'+(shop.weekly_income/shop.weekly_customers).toFixed(2) : '—';
    for (const [k,v] of [
      ['Weekly income',money(shop.weekly_income)],['Weekly customers',number(shop.weekly_customers)],
      ['Daily income',money(shop.daily_income)],['Daily customers',number(shop.daily_customers)],
      ['Per visit · week',avg],['Staff',shop.employees_hired+' / '+shop.employees_capacity],
      ['Applications',shop.applications_allowed==null?'Unknown':shop.applications_allowed?'Open':'Closed'],
      ['7 days ago',money(shop.trail[20])]]) {
      const cell=element('div');
      cell.append(element('small',k),element('span',v));
      stats.append(cell);
    }
    detail.append(stats,element('p','Weekly income · last 28 dates'));
    const spark=element('div',null,'spark'), max=Math.max(1,...shop.trail);
    shop.trail.forEach((v,i) => {
      const tick=element('i',null,v==null?'missing':'');
      tick.style.height=(100*(v||0)/max)+'%';
      tick.title=new Date(Date.parse(current.date)-(27-i)*86400000).toISOString().slice(0,10)+' · '+money(v);
      spark.append(tick);
    });
    detail.append(spark,element('small','Oldest to newest · grey marks missing dates'));
    const roster=shop.roster;
    if (roster) {
      const team=Object.entries(roster.counts).map(([k,v])=>v+' × '+k).join(' · ');
      detail.append(element('p','Roles observed '+roster.date),element('div',team||'No staff listed'));
    } else detail.append(element('p','Awaiting first role check.'));
    detail.prepend(h?historyPanel(h):watchButton(shop.id));
    item.append(detail);
  });
  return item;
}
function more() {
  const end=Math.min(filtered.length,shown+40);
  while(shown<end) byId('list').append(detailsFor(filtered[shown++]));
  byId('count').textContent=number(shown)+' of '+number(filtered.length)+' matching shops · Tap a shop for details';
  byId('more').hidden=shown>=filtered.length;
}
function filterShops() {
  const q=byId('query').value.trim().toLowerCase(), rating=byId('stars').value, order=byId('sort').value;
  filtered=current.shops.filter(s=>(rating===''||s.rating===Number(rating))&&
    (s.name.toLowerCase().includes(q)||String(s.id).includes(q)));
  filtered.sort((a,b)=>order==='total'&&ledger?ledger.profiles.get(b.id).last.total-ledger.profiles.get(a.id).last.total:
    order==='low'?a.weekly_income-b.weekly_income:
    order==='days_old'?a.days_old-b.days_old:b[order]-a[order]);
  shown=0;
  byId('list').replaceChildren();
  more();
}
function overview(data) {
  const promotions=data.moves.filter(m=>m[3]===6&&m[4]===7);
  byId('metrics').replaceChildren();
  metric(number(data.shops.length),'Candle Shops');
  metric(number(promotions.length),'6★ → 7★ moves','good');
  metric(number(data.moves.filter(m=>m[3]===7&&m[4]===6).length),'7★ → 6★ moves','bad');
  metric(short(median(promotions.map(m=>m[5]))),'Median before 6★ → 7★','gold');
  const bars = byId('bars'), labels=element('div',null,'bar labels');
  labels.append(...['★','Weekly sales','Median','Shops'].map(s=>element('span',s)));
  bars.replaceChildren(labels);
  const groups=Array.from({length:11},(_,i)=>data.shops.filter(s=>s.rating===i));
  const middle=groups.map(group=>median(group.map(s=>s.weekly_income)));
  const max=Math.max(1,...middle);
  for(let i=10;i>=0;i--) {
    if(!groups[i].length) continue;
    const bar=element('button',null,'bar '+(i===10?'top':i===6||i===7?'focus':''));
    const track=element('span',null,'track'),fill=element('i');
    fill.style.width=(100*middle[i]/max)+'%';
    track.append(fill);
    bar.append(element('span',i+'★'),track,element('span',short(middle[i])),element('span',number(groups[i].length)));
    bar.onclick=()=>{
      byId('stars').value=String(i); byId('query').value=''; byId('sort').value='weekly_income';
      filterShops(); view('shops'); byId('shops').scrollIntoView();
    };
    bars.append(bar);
  }
  byId('gap').textContent=middle[7]==null||middle[6]==null?'Waiting for both 6★ and 7★ observations.':
    'The 7★ median is '+money(Math.abs(middle[7]-middle[6]))+(middle[7]>=middle[6]?' above':' below')+' the 6★ median.';
  const fresh=s=>s.roster && Date.parse(data.date)-Date.parse(s.roster.date)<=7*86400000;
  const top=groups[10].filter(fresh);
  byId('lineup').textContent=top.length?top.filter(s=>planned(s.roster.counts)).length+' of '+top.length+
    ' checked 10★ shops match':'Awaiting 10★ role checks';
  byId('checks').textContent=number(data.shops.filter(fresh).length)+' shops have role totals from the past seven days.';
  renderMoves('highlights',data.moves.filter(cross).slice(0,5));
}
let ledger, listings = new Map();
const storageKey='scarlet-watch:ids:v1';
const examples=[132122,132048,132022,131444,130553,129953,129002,127657];
let watched=new Set();
try {
  watched=new Set(JSON.parse(localStorage.getItem(storageKey)||'[]').filter(Number.isSafeInteger));
} catch { byId('storage').textContent='Local storage unavailable. This list lasts for this tab only.'; }
function syncList(){
  try { localStorage.setItem(storageKey,JSON.stringify([...watched])); }
  catch {byId('storage').textContent='Could not save locally. Changes last for this tab only.';}
  for(const b of document.querySelectorAll('.save')) labelButton(b);
  drawSaved();
}
function labelButton(b){
  const on=watched.has(Number(b.dataset.id));
  b.textContent=on?'Remove from watchlist':'+ Watch';
  b.setAttribute('aria-pressed',String(on));
}
function watchButton(id){
  const b=element('button',null,'save');
  b.dataset.id=id;
  labelButton(b);
  b.onclick=()=>{if(watched.has(id)) watched.delete(id); else watched.add(id); syncList();};
  return b;
}
function page(holder,items,render,n=30){
  holder.replaceChildren();
  let pos=0;
  const next=element('button','Show more','more');
  function show(){
    const end=Math.min(pos+n,items.length);
    next.remove();
    while(pos<end) holder.append(render(items[pos++]));
    if(pos<items.length) holder.append(next);
  }
  next.onclick=show;
  show();
}
function table(headers,rows){
  const box=element('div',null,'scroll'),t=element('table',null,'gridtable');
  for(const [i,row] of [headers,...rows].entries()){
    const tr=element('tr');
    for(const val of row) tr.append(element(i?'td':'th',val));
    t.append(tr);
  }
  box.append(t);
  return box;
}
const rolesText=c=>Object.entries(c).sort().map(([r,n])=>n+' × '+r).join(' · ')||'No staff recorded';
const signed=x=>x==null?'—':(x>0?'+':x<0?'−':'')+short(Math.abs(x));
function growth(h){
  const past=h.points.at(-8);
  return past && h.last.time-past.time===7*86400000 ? h.last.weekly-past.weekly : null;
}
function historyPanel(h){
  const box=element('div',null,'archive'),first=h.points[0],end=h.last;
  const line=element('div',null,'line');
  line.append(element('b',money(end.total),'amount'),watchButton(h.id));
  box.append(element('small',end.complete?'Cumulative sales · day zero, no gaps':'Cumulative sales · partial history'),line,
    element('p',first.date+' – '+end.date+' · '+number(h.points.length)+' snapshots · Started at age '+first.age+
      'd · '+h.gaps+' missing dates within this span.'),
    element('p','Weekly sales change '+signed(growth(h))+' · '+(h.full?'First seen with 10 staff at age '+h.full.age+'d':'No full team observed')));
  if(end.date!==current.date) box.append(element('p','Missing from the latest snapshot. All figures end on '+end.date+'.','bad'));
  if(h.points.length>1){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 500 84');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('class','chart');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Cumulative observed revenue by date, ending at '+money(end.total));
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',h.points.map((p,i)=>{
      const move=!i||p.time-h.points[i-1].time!==86400000;
      return (move?'M':'L')+(4+492*(p.time-first.time)/(end.time-first.time))+','+(79-74*p.total/Math.max(end.total,1));
    }).join(' '));
    path.setAttribute('stroke','#f3c58c');path.setAttribute('stroke-width','2.5');
    path.setAttribute('vector-effect','non-scaling-stroke');path.setAttribute('fill','none');
    svg.append(path);box.append(svg,element('small','Observed daily sales added over time · gaps break the line'));
  }
  box.append(element('h3','Star milestones'),table(['Date','Age','Stars','Total to date'],
    h.milestones.map(({p,from})=>[p.date,p.age+'d',from==null?p.stars+'★':from+' → '+p.stars+'★',money(p.total)])),
    element('small','A single rating marks the first observation or a return after missing dates.'));
  if(h.checks.length){
    box.append(element('h3','Role history'));
    for(const c of [...h.checks].reverse()) box.append(element('p',c.date+' · '+short(c.weekly)+' / week'),element('div',rolesText(c.roles)));
  }
  const toggle=element('button','Show daily ledger','more'),holder=element('div');
  toggle.setAttribute('aria-expanded','false');
  holder.hidden=true;
  toggle.onclick=()=>{
    holder.hidden=!holder.hidden;
    toggle.setAttribute('aria-expanded',String(!holder.hidden));
    toggle.textContent=holder.hidden?'Show daily ledger':'Hide daily ledger';
    if(!holder.hidden && !holder.children.length){
      const order=element('button','Newest first'),rows=element('div');
      let oldest=true;
      function renderLedger(){
        const series=oldest?h.points:[...h.points].reverse();
        rows.replaceChildren(table(['Date','Age','★','Staff','Daily','Cumulative','7 days'],series.map(p=>
          [p.date,p.age,p.stars,p.staff,money(p.daily),money(p.total),money(p.weekly)])));
        order.textContent=oldest?'Show newest first':'Show oldest first';
      }
      order.onclick=()=>{oldest=!oldest;renderLedger();};
      renderLedger();holder.append(order,rows);
    }
  };
  box.append(toggle,holder);
  return box;
}
function profileItem(h){
  const shop=listings.get(h.id);
  if(shop) return detailsFor(shop);
  const d=element('details'),summary=element('summary'),name=element('span',h.name,'shopname');
  name.append(element('small','#'+h.id+' · Last seen '+h.last.date));
  summary.append(element('b',h.last.stars+'★','gold'),name,element('b',short(h.last.total)+' total'));
  d.append(summary);
  d.ontoggle=()=>{if(d.open&&d.children.length===1)d.append(historyPanel(h));};
  return d;
}
function drawSaved(){
  const holder=byId('saved');
  holder.replaceChildren();
  if(!watched.size) holder.append(element('p','No saved shops yet. Use + Watch inside any shop.'));
  for(const id of watched){
    const h=ledger?.profiles.get(id);
    if(h) holder.append(profileItem(h));
    else if(listings.has(id)) holder.append(detailsFor(listings.get(id)));
    else holder.append(element('p','#'+id+' · No record available'),watchButton(id));
  }
}
const matches=(h,q)=>h.name.toLowerCase().includes(q)||String(h.id).includes(q);
function drawYoung(){
  if(!ledger)return;
  const age=byId('age').value,origin=byId('origin').value,rank=byId('rank').value,mode=byId('live').value;
  const q=byId('yquery').value.trim().toLowerCase();
  const rows=[...ledger.profiles.values()].filter(h=>
    (mode==='both'||(mode==='now')===listings.has(h.id)) && (age==='all'||h.last.age<=Number(age)) &&
    (origin==='all'||(origin==='zero'?h.points[0].age===0:h.last.complete))&&matches(h,q));
  const score=h=>rank==='gain'?(growth(h)??-Infinity):rank==='age'?-h.last.age:h.last[rank];
  rows.sort((a,b)=>score(b)-score(a)||b.last.weekly-a.last.weekly);
  byId('ysummary').textContent=rows.length+' shops · '+rows.filter(h=>h.last.complete).length+
    ' with unbroken day-zero records · Age at last observation';
  page(byId('youngList'),rows,profileItem);
}
function outcome(r){
  return r.after.stars>r.before.stars?'up':r.after.stars===r.before.stars?'same':'down';
}
function drawReviews(){
  if(!ledger)return;
  const read=(id,fallback)=>byId(id).value===''?fallback:Number(byId(id).value);
  const chosen=Archive.select(ledger.reviews,{stars:read('tier',6),minAge:read('amin',0),
    maxAge:read('amax',Infinity),minWeek:read('wmin',0)*1e6,maxWeek:read('wmax',Infinity)*1e6,
    complete:byId('reliable').value==='yes'});
  const count=chosen.length,up=chosen.filter(r=>outcome(r)==='up').length,box=byId('compare');
  box.replaceChildren(element('h2',count?up+' / '+count+' promoted · '+(100*up/count).toFixed(1)+'%':'No matching Sunday reviews','gold'));
  const rows=[];
  for(const [code,label] of [['up','Promoted'],['same','Stayed'],['down','Demoted']]){
    const set=chosen.filter(r=>outcome(r)===code).map(r=>r.before),full=set.filter(p=>p.complete);
    rows.push([label,set.length,short(median(set.map(p=>p.weekly))),short(median(full.map(p=>p.total))),full.length]);
  }
  box.append(element('p',new Set(chosen.map(r=>r.id)).size+' distinct shops · '+new Set(chosen.map(r=>r.before.date)).size+' Sundays'),
    table(['Result','Reviews','Weekly','Day-zero total','Eligible'],rows),
    element('p','Sales are Sunday medians. Only unbroken day-zero records count towards the cumulative median. Eligible shows their number. These are observations, not fixed thresholds.'));
  const filter=byId('result').value;
  const subset=chosen.filter(r=>filter==='all'||outcome(r)===filter);
  page(byId('pairs'),subset,({id,before:p,after:a})=>{
    const div=element('div',null,'historyRow'),h=ledger.profiles.get(id);
    div.append(element('b',p.date+' · '+p.stars+'★ → '+a.stars+'★ · Age '+p.age+'d',a.stars>p.stars?'good':a.stars<p.stars?'bad':'gold'),
      element('p',money(p.weekly)+' weekly · '+money(p.total)+(p.complete?' since day zero':' observed (partial)')+' · '+p.staff+' staff'),
      profileItem(h));
    return div;
  });
  if(!subset.length)byId('pairs').append(element('p','No results for this selection.'));
}
function drawStaff(){
  if(!ledger)return;
  const mode=byId('staffMode').value,q=byId('staffQuery').value.trim().toLowerCase();
  const checked=[...ledger.profiles.values()].filter(h=>h.checks.length&&matches(h,q));
  const changes=ledger.changes.filter(c=>matches(ledger.profiles.get(c.id),q));
  const ready=changes.filter(c=>c.after!=null);
  const holder=byId('staffList');
  byId('staffSummary').textContent=checked.length+' shops checked · '+checked.filter(h=>h.checks.length>1).length+
    ' checked again · '+changes.length+' changes · '+ready.length+' with follow-up';
  if(mode==='all')return page(holder,checked.sort((a,b)=>b.checks.length-a.checks.length||b.last.weekly-a.last.weekly),profileItem);
  const items=mode==='ready'?ready:changes;
  page(holder,items,c=>{
    const div=element('div',null,'historyRow');
    div.append(element('b',c.prior.date+' → '+c.check.date,'gold'),element('p',rolesText(c.prior.roles)),
      element('p','→ '+rolesText(c.check.roles)),element('p','Before '+money(c.before)+' · After '+
      (c.after!=null?money(c.after)+' ('+signed(c.after-c.before)+')':c.pending?'pending until '+Archive.iso(c.check.time+7*86400000):'missing observations')));
    if(c.overlap) div.append(element('p','Another lineup was seen during the follow-up week.','bad'));
    div.append(profileItem(ledger.profiles.get(c.id)));return div;
  });
  if(!items.length) holder.append(element('p','No matching changes yet. Choose All checked shops for dated role counts. Two separate checks are needed to spot a change.'));
}
async function download(path,rev,parse){
  const base='https://api.github.com/repos/Nyxii5/nyxii5.github.io/contents/';
  const urls=[DATA+path+(rev?'?v='+rev:''),base+path+'?ref=scarlet-data'];
  for(const [i,url] of urls.entries()){
    try{
      const r=await fetch(url,{cache:rev&&!i?'default':'no-store',credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.timeout(25000),headers:i?{Accept:'application/vnd.github.raw+json'}:{}});
      if(!r.ok)throw Error('HTTP '+r.status);
      let bytes=await r.arrayBuffer();
      // GitHub can return a raw gzip file or an already decoded response.
      if(new Uint8Array(bytes)[0]===31)
        bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if(rev){
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const tag=Array.from(new Uint8Array(digest).slice(0,8),n=>n.toString(16).padStart(2,'0')).join('');
        if(tag!==rev)throw Error('Archive revision mismatch');
      }
      return parse(JSON.parse(new TextDecoder().decode(bytes)));
    }catch(error){if(i)throw error;}
  }
}
// Older latest.json publications have no monthly index. Reconstruct only their
// declared 28-day window, including counts on the date actually checked.
async function legacyHistory(data){
  const names={},dates={},work=[];
  for(let i=0;i<28;i++) work.push(Archive.iso(Date.parse(data.date)-i*86400000));
  const checked=new Map();
  for(const s of data.shops){
    if(s.roster)checked.set(s.roster.date+'/'+s.id,s.roster.counts);
  }
  let completed=0;
  async function worker(){
    while(work.length){
      const date=work.pop();
      try{
        const rows=date===data.date?data.shops:
          await download('days/'+date+'.json.gz',null,obj=>Object.values(obj));
        dates[date]=rows.map(s=>{
          const record=[s.id,s.days_old,s.rating,s.employees_hired,s.daily_income,s.weekly_income];
          const roles=checked.get(date+'/'+s.id);
          if(roles)record.push(roles);
          return record;
        });
        for(const s of rows)if(!names[s.id]||names[s.id].date<date)names[s.id]={name:s.name,date};
      }catch{
        delete dates[date];
      }
      byId('archiveStatus').textContent='Reading original daily files · '+(++completed)+' / 28';
    }
  }
  await Promise.all(Array.from({length:4},worker));
  if(Object.keys(dates).length!==data.coverage)throw Error('Incomplete daily files');
  for(const id of Object.keys(names))names[id]=names[id].name;
  return Archive.build([{names,dates}],data.date);
}
async function readHistory(data){
  if(!data.archive?.length)return legacyHistory(data);
  const months=await Promise.all(data.archive.map(({month,rev,count})=>{
    if(!/^\d{4}-\d\d$/.test(month)||!/^\w{16}$/.test(rev))throw Error('Invalid month');
    return download('days/months/'+month+'.json.gz',rev,part=>{
      if(Object.keys(part.dates).length!==count)throw Error('Incomplete month');
      return part;
    });
  }));
  const result=Archive.build(months,data.date);
  if(data.shops.some(s=>result.profiles.get(s.id)?.last.date!==data.date))throw Error('Inconsistent snapshot');
  return result;
}
async function load(){
  byId('reload').disabled=true;
  byId('warning').textContent='';
  const info=byId('archiveStatus');
  try{
    const data=await download('latest.json',null,d=>{
      if(d.version!==1||!d.shops?.length||!Array.isArray(d.moves)||!Number.isFinite(Date.parse(d.date)))throw Error('Invalid report');
      return d;
    });
    info.textContent='Checking the full archive…';
    if(!current) byId('status').textContent='Snapshot '+data.date+' TCT · Preparing histories';
    let next;
    try{
      next=await readHistory(data);
      info.textContent=next.dates[0]+' to '+data.date+' · '+number(next.dates.length)+' dates · '+
        number(next.profiles.size)+' shops tracked · '+[...next.profiles.values()].filter(h=>h.points[0].age===0).length+' seen at day zero'+(data.archive?.length?'':' · Original 28-day window');
    }catch(error){
      if(ledger){info.textContent='Archive refresh failed. Keeping the last complete report. Try Refresh again shortly.';return;}
      info.textContent='Historical views unavailable. '+error.message+'. Try Refresh again shortly.';
    }
    current=data;ledger=next;
    listings=new Map(data.shops.map(s=>[s.id,s]));
    overview(data);filterShops();filterMoves();drawYoung();drawReviews();drawStaff();drawSaved();
    byId('report').hidden=false;
    const section=location.hash.slice(1);
    if([...document.querySelectorAll('[data-view]')].some(b=>b.dataset.view===section)) view(section);
    byId('status').textContent='Snapshot '+data.date+' TCT · Overview and star changes cover '+data.coverage+' of the last 28 dates';
    if(Date.now()-Date.parse(data.date)>48*3600000)byId('warning').textContent='Last snapshot is over two days old.';
  }catch(error){
    if(!current)byId('status').textContent='Report unavailable.';
    byId('warning').textContent='Could not refresh the public data. '+error.message+'. Try again later.';
  }finally{byId('reload').disabled=false;}
}
for(let i=10;i>=0;i--)byId('tier').add(new Option(i+'★',String(i)));
byId('tier').value='6';
function preset(young){
  for(const id of ['amin','amax','wmin','wmax'])byId(id).value='';
  byId('tier').value='6';byId('reliable').value='all';byId('result').value='all';
  if(young){byId('amax').value='179';byId('wmin').value='6.5';}
  drawReviews();
}
function youngPreset(all){
  byId('age').value=all?'all':'90';byId('origin').value=all?'zero':'all';
  byId('live').value=all?'both':'now';byId('rank').value='weekly';byId('yquery').value='';
  drawYoung();
}
byId('cohort').onclick=()=>youngPreset(true);
byId('recent').onclick=()=>youngPreset(false);
byId('early').onclick=()=>preset(true);
byId('reset').onclick=()=>preset(false);
for(const id of ['age','origin','rank','live','yquery'])byId(id).oninput=drawYoung;
for(const id of ['amin','amax','wmin','wmax','tier','reliable','result'])byId(id).oninput=drawReviews;
for(const id of ['staffMode','staffQuery'])byId(id).oninput=drawStaff;
byId('browse').onclick=()=>{byId('query').value='';byId('stars').value='';filterShops();view('shops');byId('query').focus();};
byId('examples').onclick=()=>{examples.forEach(id=>watched.add(id));syncList();};
for(let i=10;i>=0;i--) byId('stars').add(new Option(i+'★',String(i)));
for(const b of document.querySelectorAll('[data-view]')) b.onclick=()=>view(b.dataset.view);
byId('query').oninput=filterShops;
byId('stars').onchange=byId('sort').onchange=filterShops;
byId('kind').onchange=filterMoves;
byId('more').onclick=more;
Industries.init();
ChatReport.mount('overview',()=>({latest:current,ledger,watch:new Set(watched)}));
byId('reload').onclick=load;
load();
