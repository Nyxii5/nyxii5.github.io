'use strict';
const DATA = 'https://raw.githubusercontent.com/Nyxii5/nyxii5.github.io/scarlet-data/latest.json';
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
    } else detail.append(element('p','Awaiting first weekly role check.'));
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
  filtered.sort((a,b)=>order==='low'?a.weekly_income-b.weekly_income:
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
  metric(short(median(promotions.map(m=>m[6]))),'Median on promotion','gold');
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
async function load() {
  byId('reload').disabled=true;
  byId('warning').textContent='';
  try {
    const response=await fetch(DATA,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    if(response.status===404&&!current) {
      byId('status').textContent='Waiting for the first daily report. No key is needed here. Check back after the first successful collection.';
      return;
    }
    if(!response.ok) throw Error();
    const data=await response.json();
    if(data.version!==1||!data.shops?.length||!Array.isArray(data.moves)||!Number.isFinite(Date.parse(data.date))) throw Error();
    current=data;
    overview(data); filterShops(); filterMoves();
    byId('report').hidden=false;
    byId('status').textContent='Snapshot '+data.date+' TCT · Star changes across '+data.coverage+' of the last 28 dates';
    if(Date.now()-Date.parse(data.date)>48*3600000) byId('warning').textContent='Last snapshot is over two days old.';
  } catch {
    if(!current) byId('status').textContent='Report unavailable.';
    byId('warning').textContent='Could not refresh the public data. Try again later.';
  } finally {byId('reload').disabled=false;}
}
for(let i=10;i>=0;i--) byId('stars').add(new Option(i+'★',String(i)));
for(const b of document.querySelectorAll('[data-view]')) b.onclick=()=>view(b.dataset.view);
byId('query').oninput=filterShops;
byId('stars').onchange=byId('sort').onchange=filterShops;
byId('kind').onchange=filterMoves;
byId('more').onclick=more;
byId('reload').onclick=load;
load();
