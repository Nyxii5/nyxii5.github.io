'use strict';
(()=>{
 const {get:$,num,cash,colour,el,cards,table,market,stockModel,cohort,compare}=Research;
 let panel,book,groups,results,weights={},selected='8';
 for(let i=10;i>=0;i--)$('star').add(new Option(i+'★',String(i)));
 $('star').value='7';
 const numField=id=>Number($(id).value);
 const inputs=[...document.querySelectorAll('#expenses input,#filters input')];
 inputs.forEach(x=>x.required=x.id!=='age');
 function productInputs(){
   const items=book.types[selected].items;
   const units=weights[selected]??items.map(()=>1);
   $('products').replaceChildren(table(['Product','Cost','RRP','Relative units'],items.map((item,i)=>{
     const box=el('input');box.type='number';box.min=0;box.max=1000000;box.step='any';box.required=true;
     box.setAttribute('aria-label',item.name+' units');box.value=units[i];
     box.oninput=()=>{
       const fields=[...$('products').querySelectorAll('input')];
       weights[selected]=fields.map(x=>x.validity.valid?Number(x.value):NaN);render();
     };
     return [item.name,cash(item.cost),cash(item.rrp),box];
   })));
 }
 function model(id,items){
   const m=stockModel(items),w=weights[id];
   if(!m||!w)return m;
   const cost=k=>items.reduce((s,item,i)=>s+item[k]*w[i],0);
   return cost('rrp')>0?{...m,rate:cost('cost')/cost('rrp'),mode:'Custom mix'}:null;
 }
 function focus(id){
   selected=id;$('industry').value=id;productInputs();render();
 }
 const costs=()=>Object.fromEntries([...$('expenses').querySelectorAll('input')].map(x=>[x.id,+x.value]));
 const criteria=()=>({period:numField('period'),star:$('star').value,age:numField('age'),minStaff:numField('minStaff'),days:numField('days')});
 ChatReport.mount('profit',()=>{
   if(!panel||!book)throw Error('loading');
   if(inputs.some(x=>!x.validity.valid)||results.some(r=>!r.m))throw Error('inputs');
   return {panel,book,scenario:{p:costs(),filter:criteria(),selected,weights:structuredClone(weights),
     models:Object.fromEntries(results.map(r=>[r.id,r.m]))}};
 });
 function render(){
   if(!panel)return;
   const fail=inputs.find(x=>!x.validity.valid);
   $('warning').textContent=fail?'Check the highlighted inputs before comparing results.':'';
   if(fail){$('detail').replaceChildren();$('list').replaceChildren();return;}
   const p=costs();
   results=Object.entries(book.types).map(([id,b])=>{
     const m=model(id,b.items),group=groups.get(id)||[];
     return {id,name:b.name,m,n:0,...compare(group,m,p)};
   });
   const sort=$('sort').value;
   results.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):(b[sort]??-Infinity)-(a[sort]??-Infinity)||a.name.localeCompare(b.name));
   $('list').replaceChildren(table(['Industry','Est. net','Companies','Gross','Stock','Pay + bonus','Staff'],results.map(r=>{
     const link=el('button',r.name+(weights[r.id]?' *':''),'link');
     link.onclick=()=>{focus(r.id);$('focus').scrollIntoView({block:'start'});};
     return [link,el('b',cash(r.net),colour(r.net)),r.n+(r.n&&r.n<10?' · small':''),cash(r.gross),cash(r.stock),cash(r.pay),num(r.staff)];
   })),el('small','* Custom mix. Small samples have fewer than ten companies.'));
   const r=results.find(x=>x.id===selected),detail=$('detail');
   detail.replaceChildren(el('p',r.name+' · '+num(r.n)+' companies'+(r.n<10?' · small sample':'')+' · Startup '+cash(book.types[selected].startup),'accent'));
   if(!r.m)detail.append(el('p','Check the stock mix. Enter positive units for at least one priced product.','bad'));
   if(!r.n){detail.append(el('p','No matches. Try fewer staff or a wider age or rating range.'));return;}
   detail.append(cards([['Estimated net / day',cash(r.net),colour(r.net)],['Daily sales',cash(r.gross)],['Replacement stock',cash(r.stock)],['Pay + bonuses',cash(r.pay)]]));
   if(!r.m)return;
   detail.append(el('p',r.m.mode+' · Modelled stock cost '+num(100*r.m.rate*p.bought/p.price)+'% of sales · Ads and other costs '+cash(p.ads+p.other)+' per day.'),
     el('p','Net across extreme product mixes: '+cash(r.low)+' to '+cash(r.high)+' per day. This range only varies the product mix.'),
     el('p',num(r.rows.filter(x=>x.net>=0).length)+' of '+num(r.n)+' companies cover these assumed costs.','accent'));
 }
 function selectGroup(){
   if(!panel)return;
   $('days').max=$('period').value;
   if(numField('days')>numField('period'))$('days').value=$('period').value;
   groups=cohort(panel,criteria());
   render();
 }
 $('industry').onchange=()=>focus($('industry').value);
 $('filters').oninput=selectGroup;$('expenses').oninput=render;
 $('equal').onclick=()=>{delete weights[selected];focus(selected);};
 $('reset').onclick=()=>{
   inputs.forEach(x=>x.value=x.defaultValue);
   $('star').value='7';$('period').value='30';$('sort').value='name';weights={};
   if(panel){selectGroup();focus('8');}
 };
 Promise.all([market('panel.json.gz'),market('catalogue.json')]).then(([data,prices])=>{
   panel=data;book=prices;
   const types=Object.entries(book.types).sort((a,b)=>a[1].name.localeCompare(b[1].name));
   $('industry').replaceChildren(...types.map(([id,b])=>new Option(b.name,id)));
   $('status').textContent=types.length+' types · '+panel.dates[0]+' to '+panel.dates.at(-1)+' TCT · Prices '+book.date+
     (panel.missing.length?' · Missing '+panel.missing.join(', '):'');
   $('focus').hidden=false;selectGroup();focus('8');
 }).catch(()=>{$('status').textContent='Could not load the public archive or catalogue. Reload to retry.';});
})();
