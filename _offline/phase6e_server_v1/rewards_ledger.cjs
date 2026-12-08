'use strict';
// Pure synthetic in-memory reducer; no authenticated producer or persistence.
const RULES=Object.freeze({meals:Object.freeze([1,10,50]),own_workouts:Object.freeze([1,5]),workouts:Object.freeze([1,10,25]),checkins:Object.freeze([1,7,30])});
const CATEGORIES=Object.freeze(Object.keys(RULES)),trusted=new WeakSet();
const MIN=Date.UTC(2000,0,1),MAX=Date.UTC(2101,0,1),DAY=86400000,CAPACITY=10000;
const fail=code=>{throw Error(code);};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=MIN&&x<MAX;
const exact=(x,names)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Reflect.ownKeys(x).length===names.length&&names.every(k=>{
  const d=Object.getOwnPropertyDescriptor(x,k);return d&&d.enumerable&&Object.hasOwn(d,'value');
});
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function seal(s){freeze(s);trusted.add(s);return s;}
function zone(value){
  if(typeof value!=='string'||value.length>100||!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value))fail('zone_invalid');
  try{return new Intl.DateTimeFormat('en',{timeZone:value}).resolvedOptions().timeZone;}catch{fail('zone_invalid');}
}
function checked(s,now){
  if(!s||!trusted.has(s))fail('state_unbound');
  if(!stamp(now))fail('clock_invalid');
  if(s.lastNow!==null&&now<s.lastNow)fail('clock_backwards');
}
function own(s,actor){if(actor!==s.actor)fail('actor_mismatch');}
// Even a counted no-op has observed an accepted clock. Return that watermark
// to the caller without appending sources, openings or earned history.
function advanceClock(s,now){return s.lastNow===now?s:seal({...s,lastNow:now});}
function initial(input){
  if(!exact(input,['actor','zone'])||!id(input.actor))fail('initial_invalid');
  return seal({format:'synthetic-rewards-v1',synthetic_only:true,actor:input.actor,
    zone:input.zone===null?null:zone(input.zone),lastNow:null,sources:[],sourceHistory:[],openings:[],earned:[]});
}
function chooseZone(s,input,now){
  checked(s,now);if(!exact(input,['actor','zone']))fail('zone_input_invalid');own(s,input.actor);
  const selected=zone(input.zone);
  if(s.zone!==null){if(s.zone!==selected)fail('zone_immutable');return advanceClock(s,now);}
  const next=structuredClone(s);next.zone=selected;next.lastNow=now;return seal(next);
}
function room(s){if(s.sourceHistory.length+s.openings.length>=CAPACITY)fail('ledger_capacity');}
function record(s,event,now){
  checked(s,now);
  if(!exact(event,['actor','category','id','revision','valid','at'])||!CATEGORIES.includes(event.category)||!id(event.id)||
    !Number.isSafeInteger(event.revision)||event.revision<1||typeof event.valid!=='boolean'||!stamp(event.at))fail('event_invalid');
  own(s,event.actor);if(event.at>now)fail('source_future');
  const index=s.sources.findIndex(x=>x.category===event.category&&x.id===event.id),prior=s.sources[index];
  if(prior){
    if(event.revision<prior.revision)fail('source_stale');
    if(event.revision===prior.revision){
      if(event.valid!==prior.valid||event.at!==prior.at)fail('source_conflict');return advanceClock(s,now);
    }
    if(event.at<prior.at)fail('source_time_backwards');
  }else if(!event.valid)fail('unknown_deleted_source');
  room(s);const next=structuredClone(s),row={category:event.category,id:event.id,revision:event.revision,valid:event.valid,at:event.at};
  if(prior)next.sources[index]=row;else next.sources.push(row);
  next.sourceHistory.push({...row,observedAt:now});next.lastNow=now;
  const active=next.sources.filter(x=>x.category===event.category&&x.valid);
  for(const threshold of RULES[event.category]){
    const badgeId=event.category+':'+threshold;
    if(active.length>=threshold&&!next.earned.some(x=>x.id===badgeId))next.earned.push({id:badgeId,category:event.category,threshold,earnedAt:now,
      sources:active.map(x=>({id:x.id,revision:x.revision}))});
  }
  return seal(next);
}
function dateAt(now,tz){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
function ordinal(date){const [y,m,d]=date.split('-').map(Number);return Date.UTC(y,m-1,d)/DAY;}
function open(s,input,now){
  checked(s,now);if(!exact(input,['actor','requestId'])||!id(input.requestId))fail('open_invalid');own(s,input.actor);
  if(s.zone===null)return advanceClock(s,now);
  if(s.openings.some(x=>x.requestId===input.requestId))return advanceClock(s,now);
  room(s);const next=structuredClone(s);
  next.openings.push({requestId:input.requestId,at:now,date:dateAt(now,s.zone)});next.lastNow=now;return seal(next);
}
function view(s,now){
  checked(s,now);
  const counts=Object.fromEntries(CATEGORIES.map(c=>[c,s.sources.filter(x=>x.category===c&&x.valid).length]));
  const earnedHistory=s.earned.map(b=>({...structuredClone(b),sourceChanged:b.sources.some(w=>{
    const actual=s.sources.find(x=>x.category===b.category&&x.id===w.id);return !actual||!actual.valid||actual.revision!==w.revision;
  })}));
  const badges=CATEGORIES.flatMap(category=>RULES[category].map(threshold=>{
    const badgeId=category+':'+threshold,earned=earnedHistory.find(b=>b.id===badgeId);
    return {id:badgeId,category,threshold,currentProgress:counts[category],earned:!!earned,
      status:!earned?'locked':earned.sourceChanged?'earned_source_changed':'earned',earnedAt:earned?.earnedAt??null,
      sourceChanged:earned?.sourceChanged??false,currentlySatisfied:counts[category]>=threshold};
  }));
  let streak={status:'zone_missing',current:null,best:null,days:[],history:[]};
  if(s.zone!==null){
    const days=[];for(const opening of s.openings)if(!days.some(d=>d.date===opening.date))days.push({...opening});
    const history=[];
    for(const day of days){const last=history.at(-1);if(last&&ordinal(day.date)-ordinal(last.end)===1){last.end=day.date;last.length++;}
      else history.push({start:day.date,end:day.date,length:1});}
    const last=history.at(-1),gap=last?ordinal(dateAt(now,s.zone))-ordinal(last.end):null;
    const current=last&&gap<=1?last.length:0;
    streak={status:!last?'not_started':current?'active':'broken',current,best:Math.max(0,...history.map(x=>x.length)),days,history};
  }
  return freeze({synthetic_only:true,actor:s.actor,zone:s.zone,evaluated_at:now,counts,badges,earnedHistory,streak,external_actions_allowed:false});
}
module.exports=Object.freeze({initial,chooseZone,record,open,view,CATEGORIES,RULES});
