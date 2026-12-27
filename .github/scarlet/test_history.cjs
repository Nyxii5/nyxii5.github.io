'use strict';
// Run from a main checkout with node --test .github/scarlet/test_history.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const {build,select,iso}=require('../../scarlet-watch/history.js');
const sunday='2026-11-29';
const date=i=>iso(Date.parse(sunday)+86400000*i);
const row=(age,stars,daily=10,weekly=92,role)=>[9,age,stars,10,daily,weekly,role];
const month=(dates,name='A')=>({dates,names:{9:name}});

test('sum daily gross exactly once per date, across renames and months',()=>{
  const data=build([month({[date(0)]:[row(0,0)],[date(1)]:[row(0,1)]}),
    month({[date(2)]:[row(2,1,16)]},'B')],date(2));
  const p=data.profiles.get(9);
  assert.equal(p.name,'B');
  assert.equal(p.last.total,36);
  assert.equal(p.last.complete,true);
  assert.equal(p.milestones[1].p.total,20);
  assert.equal(p.full.age,0);
  assert.throws(()=>build([month({[sunday]:[row(0,1),row(0,1)]})],sunday));
});
test('missing dates and late first sightings stay partial',()=>{
  const data=build([month({[date(0)]:[row(0,1)],[date(2)]:[row(2,2)]})],date(2));
  const p=data.profiles.get(9);
  assert.equal(p.gaps,1);
  assert.equal(p.last.complete,false);
  assert.equal(p.last.total,20);
  assert.equal(p.milestones[1].from,null);
  assert.equal(data.reviews.length,0);
  assert.equal(build([month({[date(0)]:[row(6,1)]})],date(0)).profiles.get(9).last.complete,false);
});
test('reviews include stays, use Sunday values and exclude missing pairs',()=>{
  const data=build([month({[sunday]:[row(0,6,10,110)],[date(1)]:[row(1,7,10,999)],
    [date(7)]:[row(7,6,10,110)],[date(8)]:[row(8,6,10,999)],[date(15)]:[row(15,7)]})],date(15));
  const filters={minAge:0,maxAge:7,minWeek:110,maxWeek:110,stars:6};
  assert.equal(select(data.reviews,filters).length,2);
  const only=select(data.reviews,{...filters,complete:true});
  assert.equal(only.length,1);
  assert.equal(only[0].before.total,10);
  assert.equal(only[0].after.stars,7);
});
test('role order is irrelevant, follow-ups need seven more consecutive days',()=>{
  const dates={};
  for(let i=0;i<=11;i++) dates[date(i)]=[row(i,6,10,100+i)];
  dates[date(0)][0][6]={Trainer:1,Chandler:2};
  dates[date(1)][0][6]={Chandler:2,Trainer:1};
  dates[date(3)][0][6]={Chandler:3};
  const data=build([month(dates)],date(11));
  assert.equal(data.changes.length,1);
  assert.equal(data.changes[0].before,101);
  assert.equal(data.changes[0].after,110);
  assert.equal(data.changes[0].overlap,false);
  dates[date(5)][0][6]={Chandler:4};
  delete dates[date(6)];
  const [newest,older]=build([month(dates)],date(11)).changes;
  assert.equal(older.overlap,true);
  assert.equal(older.after,undefined);
  assert.equal(newest.pending,true);
});
