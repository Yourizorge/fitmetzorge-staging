'use strict';
// Pure synthetic in-app policy. No clock reads, storage, transport or authority.
const {createHash}=require('node:crypto');
const access=require('./access_policy.cjs');
const KINDS=Object.freeze(['training','nutrition','checkin']);
const MINUTE=60000,DAY=86400000,MIN=Date.UTC(2000,0,1),MAX=Date.UTC(2101,0,1);
const fail=code=>{throw Error(code);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|');
const text=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>0;
const stamp=x=>Number.isSafeInteger(x)&&x>=MIN&&x<MAX;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const copy=structuredClone;
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function canonical(x){return JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])));}
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
function zone(value){
 if(typeof value!=='string'||value.length>100||!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value))fail('zone_invalid');
 try{return new Intl.DateTimeFormat('en',{timeZone:value}).resolvedOptions().timeZone;}catch{fail('zone_invalid');}
}
function validatePreferences(value){
 if(!exact(value,['zone','enabled'])||!exact(value.enabled,KINDS)||!KINDS.every(k=>typeof value.enabled[k]==='boolean'))fail('preferences_invalid');
 return freeze({zone:value.zone===null?null:zone(value.zone),enabled:copy(value.enabled)});
}
function scope(value){if(!exact(value,['synthetic_only','actor','workspace'])||value.synthetic_only!==true||!text(value.actor)||!text(value.workspace))fail('scope_invalid');return value;}
function localParts(instant,tz){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant);
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
}
function projectUtc(instant,requested){if(!stamp(instant))fail('clock_invalid');const tz=zone(requested);return freeze({...localParts(instant,tz),zone:tz,utc:instant});}
function localInput(date,time){
 if(typeof date!=='string'||!/^(20\d\d|2100)-\d\d-\d\d$/.test(date)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))fail('local_time_invalid');
 const n=Date.parse(date+'T'+time+':00.000Z');if(!stamp(n)||new Date(n).toISOString().slice(0,16)!==date+'T'+time)fail('local_time_invalid');return n;
}
function resolveLocal({date,time,zone:requested}){
 const tz=zone(requested),base=localInput(date,time),candidates=[];
 // Bounded minute-resolution enumeration, not a heuristic offset correction.
 // Modern 2000-2100 IANA dates only; +/-26h covers UTC offsets/date-line shifts.
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:tz,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(let n=base-26*60*MINUTE;n<=base+26*60*MINUTE;n+=MINUTE){
  if(!stamp(n))continue;const p=Object.fromEntries(formatter.formatToParts(n).map(x=>[x.type,x.value]));
  if(`${p.year}-${p.month}-${p.day}`===date&&`${p.hour}:${p.minute}`===time&&p.second==='00')candidates.push(n);
 }
 return freeze({status:candidates.length===1?'unique':candidates.length===2?'ambiguous':candidates.length===0?'nonexistent':'unsupported',zone:tz,date,time,candidates});
}
function reference(r){
 if(!exact(r,['id','version','sha256','issuedAt','expiresAt'])||!text(r.id)||!version(r.version)||!hex(r.sha256)||!stamp(r.issuedAt)||!stamp(r.expiresAt)||r.expiresAt<=r.issuedAt)fail('reference_invalid');
}
function source(value,owner){
 if(!exact(value,['scope','id','version','kind','zone','date','time','allowedTimes','reference','deadlineAt'])||canonical(scope(value.scope))!==canonical(owner)||!text(value.id)||!version(value.version)||!KINDS.includes(value.kind))fail('source_invalid');
 zone(value.zone);localInput(value.date,value.time);reference(value.reference);
 if(!Array.isArray(value.allowedTimes)||!value.allowedTimes.length||value.allowedTimes.length>48||new Set(value.allowedTimes).size!==value.allowedTimes.length||!value.allowedTimes.every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||!value.allowedTimes.includes(value.time))fail('time_not_allowed');
 if(!stamp(value.deadlineAt)||value.deadlineAt>value.reference.expiresAt||value.deadlineAt<=value.reference.issuedAt)fail('deadline_invalid');
}
function schedule({preferences,scope:owner,source:input,now,choiceUtc=null}){
 const p=validatePreferences(preferences);scope(owner);if(!stamp(now))fail('clock_invalid');source(input,owner);
 const blocked=reason=>freeze({status:'blocked',reason,automatic_actions_allowed:false});
 if(p.zone===null)return blocked('zone_missing');
 if(!p.enabled[input.kind])return blocked('category_disabled');
 if(zone(input.zone)!==p.zone)return blocked('source_zone_mismatch');
 if(now<input.reference.issuedAt)return blocked('source_not_yet_valid');
 if(now>=input.reference.expiresAt)return blocked('source_expired');
 if(now>=input.deadlineAt)return blocked('deadline_reached');
 const resolved=resolveLocal(input);
 if(resolved.status==='nonexistent')return freeze({status:'choice_required',reason:'nonexistent_local_time',candidates:[],automatic_actions_allowed:false});
 if(resolved.status==='unsupported')return blocked('timezone_resolution_unsupported');
 if(choiceUtc!==null&&(!stamp(choiceUtc)||!resolved.candidates.includes(choiceUtc)))return blocked('utc_choice_invalid');
 if(resolved.status==='ambiguous'&&choiceUtc===null)return freeze({status:'choice_required',reason:'ambiguous_local_time',candidates:resolved.candidates,automatic_actions_allowed:false});
 const at=choiceUtc??resolved.candidates[0];
 if(at<input.reference.issuedAt||at>=input.reference.expiresAt||at>=input.deadlineAt)return blocked('occurrence_outside_source');
 const event={scope:copy(owner),id:input.id,version:input.version,kind:input.kind,zone:p.zone,date:input.date,time:input.time,scheduledAt:at,deadlineAt:input.deadlineAt,reference:copy(input.reference)};
 return freeze({status:'scheduled',event:{...event,key:hash(event)},automatic_actions_allowed:false});
}
function ledger(value,owner,now){
 if(!Array.isArray(value)||value.length>1000)fail('ledger_invalid');const keys=new Set();
 for(const r of value){
  if(!exact(r,['key','scope','kind','id','version','zone','localDate','shownAt','reference'])||canonical(scope(r.scope))!==canonical(owner)||!hex(r.key)||keys.has(r.key)||!KINDS.includes(r.kind)||!text(r.id)||!version(r.version)||!stamp(r.shownAt)||r.shownAt>now)fail('ledger_invalid');
  reference(r.reference);if(zone(r.zone)!==r.zone||localParts(r.shownAt,r.zone).date!==r.localDate)fail('ledger_invalid');keys.add(r.key);
 }
}
function evaluate({preferences,scope:owner,sources,ledger:shown,now,choices={}}){
 const p=validatePreferences(preferences);scope(owner);if(!stamp(now))fail('clock_invalid');ledger(shown,owner,now);
 if(!Array.isArray(sources)||sources.length>24||new Set(sources.map(s=>s?.id)).size!==sources.length||!obj(choices)||Object.keys(choices).some(id=>!sources.some(s=>s?.id===id))||Object.values(choices).some(x=>!stamp(x)))fail('sources_invalid');
 const refs=new Map();for(const s of sources){source(s,owner);const key=s.reference.id,encoded=canonical(s.reference);if(refs.has(key)&&refs.get(key)!==encoded)fail('source_conflict');refs.set(key,encoded);}
 const results=sources.map(s=>({id:s.id,...schedule({preferences:p,scope:owner,source:s,now,choiceUtc:choices[s.id]??null})})),eligible=[],outcomes=[];
 const date=p.zone===null?null:localParts(now,p.zone).date;
 for(const r of results){
  if(r.status!=='scheduled'){outcomes.push({id:r.id,status:r.status,reason:r.reason,...(r.candidates?{candidates:r.candidates}:{})});continue;}
  const e=r.event;let reason;
  if(now<e.scheduledAt)reason='not_due';
  else if(e.date!==date)reason='missed_local_day';
  else if(shown.some(x=>x.key===e.key))reason='already_shown';
  else if(shown.some(x=>x.kind===e.kind&&localParts(x.shownAt,p.zone).date===date))reason='daily_cap';
  if(reason)outcomes.push({id:r.id,status:'suppressed',reason});else eligible.push(e);
 }
 eligible.sort((a,b)=>a.scheduledAt-b.scheduledAt||(a.id<b.id?-1:a.id>b.id?1:0));
 const candidates=[],used=new Set();for(const e of eligible){if(used.has(e.kind))outcomes.push({id:e.id,status:'suppressed',reason:'daily_cap_candidate'});else{used.add(e.kind);candidates.push(e);}}
 return freeze({status:'evaluated',candidates,outcomes,automatic_actions_allowed:false,storage_written:false});
}
function recordShown(input,key){
 if(!hex(key))fail('candidate_invalid');const result=evaluate(input),e=result.candidates.find(x=>x.key===key);if(!e)fail('candidate_unavailable');
 if(input.ledger.length>=1000)fail('ledger_capacity');
 const entry={key:e.key,scope:copy(e.scope),kind:e.kind,id:e.id,version:e.version,zone:e.zone,localDate:localParts(input.now,e.zone).date,shownAt:input.now,reference:copy(e.reference)};
 return freeze({ledger:[...copy(input.ledger),entry],entry,storage_written:false,automatic_actions_allowed:false});
}
function finalTrialDay({preferences,entitlementSource,now}){
 const p=validatePreferences(preferences);if(!stamp(now))fail('clock_invalid');
 access.view(entitlementSource,now); // Reuse the frozen-duration/read-only entitlement policy.
 const grant=entitlementSource.grants.find(g=>g.kind==='trial');
 const no=reason=>freeze({visible:false,reason,automatic_actions_allowed:false});
 if(p.zone===null)return no('zone_missing');
 if(!grant||grant.revoked)return no('trial_unavailable');
 if(!stamp(grant.start)||!stamp(grant.end)||now<grant.start||now>=grant.end)return no('trial_not_active');
 // End is exclusive. A midnight end belongs to the preceding final active day.
 const date=localParts(grant.end-1,p.zone).date;
 if(localParts(now,p.zone).date!==date)return no('not_final_local_day');
 return freeze({visible:true,kind:'trial_final_day',key:`${grant.id}:final_day`,source_version:entitlementSource.version,zone:p.zone,date,endsAt:grant.end,automatic_actions_allowed:false});
}
module.exports=Object.freeze({KINDS,validatePreferences,projectUtc,resolveLocal,schedule,evaluate,recordShown,finalTrialDay});
