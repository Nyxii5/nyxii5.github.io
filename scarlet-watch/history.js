'use strict';
// Keep all accounting in whole Torn dollars. A snapshot represents a calendar date,
// even when Torn's integer company age happens to repeat or skip a number.
const Archive = (() => {
  const day = 86400000;
  const iso = t => new Date(t).toISOString().slice(0,10);
  const teamKey = c => JSON.stringify(Object.entries(c).sort());
  function build(months, asOf) {
    const profiles = new Map(), reviews = [], changes = [], dates = [];
    for (const {names,dates:rows} of months) {
      for (const date of Object.keys(rows).sort()) {
        if (date > asOf || date <= dates.at(-1)) throw Error('Invalid archive order');
        const time = Date.parse(date);
        const monday = new Date(time).getUTCDay() === 1;
        dates.push(date);
        for (const [id,age,stars,staff,daily,weekly,roles] of rows[date]) {
          if (!profiles.has(id)) profiles.set(id,{id,points:[],checks:[],milestones:[],gaps:0});
          const shop = profiles.get(id), prev = shop.points.at(-1);
          if (prev && prev.time >= time) throw Error('Repeated company date');
          shop.name = names[id];
          const adjacent = prev && time-prev.time===day;
          if (prev && !adjacent) shop.gaps += (time-prev.time)/day-1;
          const p = {date,time,age,stars,staff,daily,weekly,total:(prev?.total||0)+daily,
            complete:(prev ? prev.complete : age===0) && !shop.gaps};
          if (adjacent && monday) reviews.push({id,before:prev,after:p});
          if (!prev || prev.stars!==stars || !adjacent)
            shop.milestones.push({from:adjacent?prev.stars:null,p});
          if (staff===10 && !shop.full) shop.full=p;
          if (roles) {
            const prior=shop.checks.at(-1);
            const check={...p,roles};
            if (prior && teamKey(prior.roles)!==teamKey(roles))
              changes.push({id,prior,check,index:shop.points.length});
            shop.checks.push(check);
          }
          shop.points.push(p);
          shop.last=p;
        }
      }
    }
    if (dates.at(-1)!==asOf) throw Error('Incomplete archive');
    for (const change of changes) {
      const {id,index,check,prior}=change, points=profiles.get(id).points;
      // Use the reported trailing week at the earlier check, then seven days
      // strictly after the new check. Never substitute zero for a missing follow-up.
      const end=points[index+7];
      if (end && end.time===check.time+7*day) change.after=end.weekly;
      change.pending=Date.parse(asOf)<check.time+7*day;
      change.overlap=profiles.get(id).checks.some(c=>c.time>check.time &&
        c.time<=check.time+7*day && teamKey(c.roles)!==teamKey(check.roles));
      change.before=prior.weekly;
    }
    return {profiles,dates,reviews:reviews.reverse(),changes:changes.reverse()};
  }
  function select(reviews,{stars,minAge,maxAge,minWeek,maxWeek,complete}) {
    return reviews.filter(({before:p})=>p.stars===stars && p.age>=minAge && p.age<=maxAge &&
      p.weekly>=minWeek && p.weekly<=maxWeek && (!complete || p.complete));
  }
  return {build,select,iso};
})();
if (typeof module!=='undefined') module.exports=Archive;
