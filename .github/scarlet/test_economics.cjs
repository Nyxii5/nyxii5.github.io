'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../../scarlet-watch/research.js'),E=require('../../scarlet-watch/employer.js');
const inputs={price:100,bought:100,wage:50,bonus:300,ads:200,other:0,rate:null};
const items=[{cost:2,rrp:4},{cost:10,rrp:76}];
const data={profile:{id:5,name:'Shop',type:{id:8},employees:{hired:1},director:{id:2},income:{daily:1000}},
  time:1800000000,job:{position:'Trainer'},employees:[{id:1,name:'Test Person',stats:{intelligence:100}}]};
test('purchased stock and the product mix range, including free and unknown catalogues',()=>{
 const m=R.stockModel(items);
 assert.equal(m.rate,.15);
 const r=R.estimate(1000,10,m,inputs);
 assert.equal(r.stock,150);assert.equal(r.net,50);
 assert.equal(r.low,-300);assert.ok(r.high>r.net);
 assert.equal(R.estimate(1000,10,m,{...inputs,price:50,bought:25}).stock,75);
 assert.equal(R.stockModel([{cost:0,rrp:100}]).rate,0);
 assert.equal(R.estimate(1000,10,null,inputs).net,null);
 assert.equal(R.stockModel([{cost:1,rrp:0}]),null);
});
test('daily data filtered before per-company medians, no zero filling or overlapping weeks',()=>{
 const panel={dates:['a','b','c'],companies:{
   1:{type:8,days:[[0,6,10,600],[1,7,10,900],[2,7,10,1100]]},
   2:{type:8,days:[[1,7,10,2000]]},3:{type:8,days:[[1,7,1,0]]}}};
 const f={period:3,star:'7',minStaff:10,days:1};
 const g=R.cohort(panel,f).get('8');
 assert.equal(g.length,2);assert.equal(R.compare(g,R.stockModel(items),inputs).gross,1500);
 assert.equal(R.cohort(panel,{...f,days:2}).get('8').length,1);
 assert.equal(R.cohort(panel,{...f,period:1}).get('8')[0].gross,1100);
});
test('employee fallback and incomplete payroll never pass as measured zero',()=>{
 const r=E.calculate(data,{items},inputs);
 assert.equal(r.knownWages,false);assert.equal(r.pay,50);assert.equal(r.net,590);
 assert.equal(E.wageBill(data.profile,[]),null);
 assert.equal(E.calculate(data,null,inputs).net,null);
 assert.equal(E.calculate(data,null,{...inputs,rate:0}).net,740);
});
test('directors use complete payroll, actual advertising and reconciled units before assumptions',()=>{
 const p={...data,profile:{...data.profile,advertisement_budget:0},
   employees:[{id:1,wage:120},{id:2,wage:9999}],stock:[{id:8,cost:40,price:110,sold_amount:10,sold_worth:1000}]};
 const r=E.calculate(p,null,inputs);
 assert.equal(r.stock,400);assert.equal(r.pay,120);assert.equal(r.net,470);assert.equal(r.knownAds,true);
 p.stock[0].sold_worth=101;assert.ok(E.costBasis(p,null).source.includes('Equal units'));
 const day={income:1000,stock:[{id:8,amount:5,income:1000}],timestamp:data.time-45};
 assert.equal(E.chartCost(day,[]),null);
 p.incomechart={chart:[day]};assert.equal(E.costBasis(p,null).value,200);
 day.income=999;assert.equal(E.chartCost(day,p.stock),null);
});
test('keep one daily observation, excluding employee records and private messages',()=>{
 const p=E.point({...data,news:[{text:'secret'}]},null,inputs);
 assert.doesNotMatch(JSON.stringify(p),/secret|Test Person|intelligence/);
 assert.equal(E.merge([p],p).length,1);
});
test('encrypted history isolated by both company and API key',async()=>{
 const db=new Map(),store={setItem:(k,v)=>db.set(k,v),getItem:k=>db.get(k),removeItem:k=>db.delete(k)};
 const a=await E.vault('keyA',5,store),b=await E.vault('keyA',6,store),c=await E.vault('keyB',5,store);
 const point=E.point(data,null,inputs);
 await a.write([point],()=>true);
 assert.doesNotMatch(JSON.stringify([...db]),/Shop|Trainer|keyA/);
 assert.deepEqual(await b.read(),[]);assert.deepEqual(await c.read(),[]);
 assert.equal((await a.read())[0].name,'Shop');a.erase();assert.deepEqual(await a.read(),[]);
});
