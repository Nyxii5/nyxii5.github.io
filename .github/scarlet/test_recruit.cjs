'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parse,filter,state,verify}=require('../../scarlet-watch/recruit.js');
const now=1800000000;
const header='id,name,level,rank,company,job,faction,fed,time_played,awards,signed_up';
const csv=['\uFEFF'+header,
  '1,"One, ""red""",5,Beginner,,,123,0,200,9,1799913600',
  '2,Two,10,Average,0,Unemployed,0,0,1000,21,1799136000',
  '3,Three,22,Average,,Army,0,0,99,99,1799913600',
  '4,Four,34,Average,189,,0,0,99,99,1799913600',
  '5,Five,88,Average,0,,0,1,99,99,1799913600',
  '6,Bad,1,Average,,'].join('\r\n');
const check=(job=null,t=now-100)=>({profile:{id:1,last_action:{timestamp:t},status:{state:'Okay'}},job});
test('handle quoted CSV and exclude company jobs, city jobs, fed and broken rows',()=>{
  const d=parse(csv,now);
  assert.deepEqual(d.people.map(p=>p.id),[1,2]);
  assert.equal(d.people[0].name,'One, "red"');
  assert.equal(d.skipped,1);
  assert.equal(d.people[1].age,10);
  assert.throws(()=>parse(csv.replace(',job,',',wrong,'),now));
});
test('a verification requires the correct ID, positive timestamp and explicit null job',()=>{
  const data=check();
  assert.equal(state(verify(data,1,now),now),'verified');
  for(const type of ['job','company'])assert.equal(state(verify(check({type}),1,now),now),'excluded');
  assert.throws(()=>verify(data,2,now));
  assert.throws(()=>verify({profile:data.profile},1,now));
  assert.throws(()=>verify(check(null,now+1),1,now));
});
test('rolling activity and check expiry are distinct',()=>{
  const p=verify(check(null,now-86400),1,now);
  assert.equal(state(p,now),'verified');assert.equal(state(p,now+1),'excluded');
  assert.equal(state(p,now+600),'pending');
  assert.equal(state(verify(check(null,now-86401),1,now),now),'excluded');
});
test('filters and sorting respect availability',()=>{
  const {people}=parse(csv,now),fields={query:'',sort:'level',state:'available'};
  const result=q=>filter(people,{...fields,...q},now).map(p=>p.id);
  assert.deepEqual(result({}),[2,1]);
  assert.deepEqual(result({faction:'no',low:6,awards:10}),[2]);
  assert.deepEqual(result({sort:'young'}),[1,2]);
  assert.deepEqual(result({query:'red',old:4}),[1]);
  assert.deepEqual(result({state:'verified'}),[]);
  Object.assign(people[0],verify(check({type:'job'}),1,now));
  assert.deepEqual(result({}),[2]);
  assert.deepEqual(result({state:'excluded'}),[1]);
});
