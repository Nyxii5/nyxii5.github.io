'use strict';
const Recruit=(()=>{
  const empty=v=>['','0','none','null'].includes(v.trim().toLowerCase());
  const int=v=>/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;
  // Iterate CSV records, including double quotes, escaped quotes and embedded newlines.
  function* records(text){
    let cell='',row=[],quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){
        if(quoted&&text[i+1]==='"'){cell+='"';i++;}
        else quoted=!quoted;
      }else if(!quoted&&c===','){row.push(cell);cell='';}
      else if(!quoted&&(c==='\n'||c==='\r')){
        if(cell||row.length)yield [...row,cell];
        cell='';row=[];
      }else cell+=c;
    }
    if(quoted)throw Error('Incomplete CSV received. Please reload.');
    if(cell||row.length)yield [...row,cell];
  }
  function parse(text,now){
    const csv=records(text.replace(/^\uFEFF/,''));
    const header=csv.next().value||[],idx=Object.fromEntries(header.map((k,i)=>[k.trim(),i]));
    if(!['id','name','level','rank','signed_up','company','job','faction','fed','awards','time_played'].every(k=>Object.hasOwn(idx,k)))
      throw Error('Torn returned an unexpected snapshot format. No players loaded.');
    const people=new Map();
    let total=0,skipped=0;
    for(const row of csv){
      total++;
      if(row.length!==header.length){skipped++;continue;}
      if(!empty(row[idx.company])||(!empty(row[idx.job])&&row[idx.job].trim().toLowerCase()!=='unemployed')||
         !['0','false',''].includes(row[idx.fed].trim().toLowerCase()))continue;
      const id=int(row[idx.id]),level=int(row[idx.level]),joined=int(row[idx.signed_up]);
      if(!id||!level||!joined||joined>now||!row[idx.name]){skipped++;continue;}
      people.set(id,{id,name:row[idx.name],rank:row[idx.rank],level,
        age:Math.floor((now-joined)/86400),faction:empty(row[idx.faction])?0:int(row[idx.faction]),
        awards:int(row[idx.awards]),time:int(row[idx.time_played])});
    }
    if(!total||skipped===total)throw Error('No readable records. Check the snapshot format.');
    return {people:[...people.values()],total,skipped};
  }
  function verify(data,id,now){
    const p=data.profile,t=p?.last_action?.timestamp;
    if(p?.id!==id||!Object.hasOwn(data,'job')||!Number.isSafeInteger(t)||t<=0||t>now)
      throw Error('Could not verify the profile, job and last action. Try again later.');
    const reason=data.job!==null?'Now employed':now-t>86400?'Inactive for over 24h':
      /federal|fallen/i.test(p.status?.state||'')?'Unavailable':'';
    return {checked:now,last:t,reason};
  }
  function state(p,now){
    if(!p.checked||now-p.checked>=600||p.checked>now)return 'pending';
    return p.reason||now-p.last>86400?'excluded':'verified';
  }
  function filter(people,f,now){
    const q=f.query.trim().toLowerCase();
    return people.filter(p=>
      (p.name.toLowerCase().includes(q)||String(p.id).includes(q))&&
      (!f.low||p.level>=+f.low)&&(!f.high||p.level<=+f.high)&&
      (!f.young||p.age>=+f.young)&&(!f.old||p.age<=+f.old)&&
      (!f.awards||(p.awards!=null&&p.awards>=+f.awards))&&
      (!f.faction||(f.faction==='yes'?p.faction>0:p.faction===0))&&
      (f.state==='available'?state(p,now)!=='excluded':state(p,now)===f.state)
    ).sort((a,b)=>{
      if(f.sort==='name')return a.name.localeCompare(b.name);
      if(f.sort==='low')return a.level-b.level||a.id-b.id;
      if(f.sort==='young')return a.age-b.age||a.id-b.id;
      return (b[f.sort]??-1)-(a[f.sort]??-1)||a.id-b.id;
    });
  }
  return {parse,verify,state,filter};
})();
if(typeof module!=='undefined')module.exports=Recruit;

if(typeof document!=='undefined')(()=>{
  const $=id=>document.getElementById(id),now=()=>Math.floor(Date.now()/1000);
  const form=[...$('filters').querySelectorAll('input,select')];
  const num=x=>x==null?'—':x.toLocaleString('en-GB');
  const date=x=>new Date(x*1000).toISOString().slice(0,16).replace('T',' ')+' TCT';
  let key='',people=[],shown=30,filtered=[],busy=false,task,nextAt=0,loaded=0;
  const tag=(name,text,cls)=>{
    const e=document.createElement(name);e.textContent=text;if(cls)e.className=cls;return e;
  };
  function card(p,time){
    const row=tag('article','','player'),left=tag('div',''),right=tag('div','');
    const link=tag('a',p.name+' ['+p.id+'] ↗');
    link.href='https://www.torn.com/profiles.php?XID='+p.id;
    link.rel='noopener noreferrer';link.target='_blank';
    left.append(link,tag('small','Level '+p.level+' · '+p.rank+' · '+num(p.age)+' days old'),
      tag('small',p.faction===0?'No faction':p.faction?'Faction #'+p.faction:'Faction unknown'));
    const state=Recruit.state(p,time);
    const label=state==='verified'?'Verified · no job':state==='excluded'?p.reason||'Inactive for over 24h':p.checked?'Check expired':'Snapshot only';
    right.append(tag('b',label,state==='verified'?'verified':state==='excluded'?'checked':''),
      tag('small',num(p.awards)+' awards · '+(p.time==null?'Unknown time':num(Math.floor(p.time/3600))+' h played')));
    if(p.checked)right.append(tag('small','Last action '+date(p.last)+' · Checked '+date(p.checked)));
    const b=tag('button',p.checked?'Recheck':'Check');
    b.disabled=busy||!key;b.setAttribute('aria-label',b.textContent+' '+p.name);
    b.onclick=()=>checks([p]);row.append(left,right,b);return row;
  }
  function render(){
    const time=now();
    const fields=Object.fromEntries(form.map(e=>[e.id,e.value]));
    filtered=Recruit.filter(people,fields,time);
    const count=filtered.filter(p=>Recruit.state(p,time)==='verified').length;
    $('count').textContent=num(filtered.length)+' matches · '+count+' verified';
    $('people').replaceChildren(...filtered.slice(0,shown).map(p=>card(p,time)));
    $('more').hidden=shown>=filtered.length;
    const n=Math.min(10,filtered.filter(p=>Recruit.state(p,time)==='pending').length);
    $('batch').textContent=n?'Check next '+n:'No pending checks';
    $('batch').disabled=!n||busy||!key;
    $('stop').hidden=!busy;
    $('fetch').disabled=busy;
    $('key').disabled=busy;
    $('reset').disabled=busy;
    form.forEach(el=>el.disabled=busy);
  }
  function stop(){
    task?.abort();task=null;busy=false;
  }
  function reset(){
    form.forEach(e=>e.value=e.tagName==='SELECT'?e.options[0].value:'');
    shown=30;
  }
  function clear(){
    stop();key='';$('key').value='';loaded=0;people=[];filtered=[];
    $('workspace').hidden=true;
    $('message').textContent='No key loaded.';$('progress').textContent='';
    $('fetch').textContent='Load candidates';
    reset();render();
  }
  async function call(id,signal){
    const wait=nextAt-Date.now();
    if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
    if(signal.aborted)throw Error('Stopped');
    nextAt=Date.now()+4100;
    const url=new URL('https://api.torn.com/v2/user'+(id?'':'/snapshot'));
    if(id){url.searchParams.set('id',id);url.searchParams.set('selections','profile,job');}
    url.searchParams.set('comment','ScarletRecruit');
    const response=await fetch(url,{headers:{Authorization:'ApiKey '+key},credentials:'omit',
      cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
    if(signal.aborted)throw Error('Stopped');
    const raw=await response.text();
    if(signal.aborted)throw Error('Stopped');
    let body=null;
    if(raw.trimStart().startsWith('{'))body=JSON.parse(raw);
    const code=body?.error?.code;
    if(!response.ok||body?.error){
      if([1,2,8,10,13,16,18].includes(code)||[401,403].includes(response.status)){
        key='';$('fetch').textContent='Load candidates';
        $('message').textContent='Key cleared. Enter an active Public key to resume.';
      }
      if([5,14].includes(code)||response.status===429){
        nextAt=Date.now()+60000;
        throw Error('Torn rate limit reached. Checks stopped. Try later.');
      }
      throw Error('Torn declined the request ('+(Number.isInteger(code)?'API '+code:'HTTP '+response.status)+').');
    }
    if(id&&!body)throw Error('No profile returned.');
    return id?body:raw;
  }
  const readable=err=>err.name==='Error'?err.message:'Could not load Torn data. Check connectivity and try again.';
  async function load(){
    if(busy)return;
    const candidate=$('key').value.trim()||key;
    if(!/^[A-Za-z0-9]{16}$/.test(candidate)){
      $('message').textContent='Enter a 16-character Torn Public key.';return;
    }
    clear();key=candidate;
    const controller=task=new AbortController();
    busy=true;render();
    $('message').textContent='Reading the latest daily snapshot from Torn…';
    try{
      const raw=await call(null,controller.signal);
      if(controller.signal.aborted)return;
      const data=Recruit.parse(raw,now());people=data.people;loaded=now();
      $('message').textContent=num(people.length)+' potential matches from '+num(data.total)+' active players. Loaded '+date(loaded)+
        '. This is a daily snapshot, not a live activity feed.'+(data.skipped?' Skipped '+num(data.skipped)+' incomplete records.':'');
      $('workspace').hidden=false;$('fetch').textContent='Reload snapshot';
    }catch(err){
      if(!controller.signal.aborted){key='';$('message').textContent=readable(err)+' Key cleared.';}
    }finally{
      if(controller===task){stop();render();}
    }
  }
  async function checks(list){
    if(busy||!list.length||!key)return;
    const controller=task=new AbortController();
    busy=true;render();
    let done=0,valid=0;
    try{
      for(const p of list){
        $('progress').textContent='Checking '+(done+1)+' of '+list.length+'…';
        const data=await call(p.id,controller.signal);
        if(controller.signal.aborted)return;
        Object.assign(p,Recruit.verify(data,p.id,now()));
        if(!p.reason)valid++;
        done++;render();
      }
      $('progress').textContent=done+' checked · '+valid+' verified · '+(done-valid)+' excluded.';
    }catch(err){
      if(!controller.signal.aborted)$('progress').textContent=readable(err)+' Stopped after '+done+' checks.';
    }finally{
      if(controller===task){stop();render();}
    }
  }
  $('fetch').onclick=load;
  $('clear').onclick=clear;
  $('reset').onclick=()=>{reset();render();};
  $('more').onclick=()=>{shown+=30;render();};
  $('stop').onclick=()=>{stop();$('progress').textContent='Checks stopped.';render();};
  $('batch').onclick=()=>checks(filtered.filter(p=>Recruit.state(p,now())==='pending').slice(0,10));
  form.forEach(e=>e.oninput=()=>{shown=30;render();});
  window.addEventListener('pagehide',clear);
  function expire(){
    if(!loaded)return;
    if(now()-loaded>=86400){clear();$('message').textContent='Session expired. Load a new snapshot.';return;}
    if(!busy&&people.some(p=>p.checked))render();
  }
  setInterval(expire,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)expire();});
})();
