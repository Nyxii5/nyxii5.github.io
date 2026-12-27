'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {build,mount}=require('../../scarlet-watch/chat.js'),R=require('../../scarlet-watch/research.js');
const now=new Date('2026-12-27T12:34:56Z'),date='2026-12-27';
const book={date,types:{8:{name:'Candle Shop',items:[{name:'Wax',cost:1,rrp:4}]}}};
const latest={date,coverage:2,moves:[],shops:[{id:42,rating:7,days_old:123,employees_hired:10,daily_income:900,weekly_income:7000}]};
const panel={dates:['2026-12-26',date],missing:[],companies:{42:{name:'Two|lines\nshop',type:8,days:[[0,7,10,100,1,0],[1,7,10,900,4,1]]}}};
const options={panel,book,latest,now,watch:new Set([42])};
test('one TCT file with bounded detail, clean labels, daily totals and date checks',()=>{
 const r=build(options);
 assert.equal(r.filename,'SCARLET_WATCH_2026-12-27-12-34-56_TCT.txt');
 assert.match(r.text,/W\|42\|Two lines shop\|2026-12-27\|1\|7\|10\|900\|7000\|-\|1000\|2\|yes/);
 assert.doesNotMatch(r.text,/Date,stars/);
 assert.match(build({...options,detailed:true}).text,/2026-12-26,7,10,100,1,0/);
 assert.throws(()=>build({...options,latest:{...latest,date:'2026-12-26'}}),/Snapshot mismatch/);
});
test('custom product and labour costs match the selected profit view',()=>{
 const scenario={filter:{period:2,star:'7',minStaff:10,days:2},p:{wage:10,bonus:30,ads:50,other:0,price:100,bought:100},
   weights:{8:[2]},models:{8:{rate:.25,min:.25,max:.25}}};
 assert.match(build({...options,scenario}).text,/Candle Shop\|1,0,900\|1,500,125,215/);
});
test('private summaries allowlist totals, no API responses, staff or news, and no duplicate capture',()=>{
 const point={name:'Test Employer',time:1798374896,date,funds:8000,apiKey:'SECRET',estimate:{net:42,employees:['PRIVATE-STAFF']},news:['PRIVATE-NEWS']};
 const own={point,id:42,history:[point,{...point,date:'2026-12-26'}],key:'SECRET'};
 const r=build({...options,own,detailed:true});
 assert.match(r.filename,/PRIVATE/);assert.match(r.text,/funds 8000/);
 assert.doesNotMatch(r.text,/SECRET|PRIVATE-STAFF|PRIVATE-NEWS/);
 assert.equal(r.text.split('2026-12-26,-,-,-,42').length,2);
 assert.doesNotMatch(build(options).text,/Test Employer|funds 8000/);
});
test('button makes one local UTF-8 download, and clearing cancels a pending private export',async()=>{
 class Element{
   constructor(){this.children=[];}
   append(...x){this.children.push(...x);}
   replaceChildren(...x){this.children=x;}
   setAttribute(){}
   click(){downloads.push(this.download);}
 }
 const downloads=[],host=new Element(),before=R.market;
 global.document={createElement:()=>new Element(),createTextNode:s=>s,getElementById:()=>host};
 global.window={addEventListener(){}};
 try{
   let resolve,delay=false;
   R.market=()=>new Promise(r=>resolve=r);
   const reset=mount('company',priv=>({...options,latest:delay?null:latest,
     own:priv?{id:42,point:{time:1798374896,name:'Sensitive'},history:[]}:undefined}));
   const btn=host.children[0].children[0],check=host.children[1].children[3].children[0];
   assert.equal(check.checked,false);await btn.onclick();assert.equal(downloads.length,1);assert.doesNotMatch(downloads[0],/PRIVATE/);
   delay=true;check.checked=true;const pending=btn.onclick();reset();resolve(latest);await pending;
   assert.equal(check.checked,false);assert.equal(downloads.length,1);
   delay=false;check.checked=true;await btn.onclick();assert.match(downloads.at(-1),/PRIVATE/);reset();
 }finally{R.market=before;delete global.window;delete global.document;}
});
