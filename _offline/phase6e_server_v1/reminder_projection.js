(function(root){'use strict';
// Independent read-only adapter projection verification. Never creates/executes a policy action.
const K=['training','nutrition','checkin'],DAY=86400000,MIN=Date.UTC(2000,0,1),MAX=Date.UTC(2101,0,1);
const int=Number.isSafeInteger,obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|');
const same=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));};
const requireValue=x=>{if(!x)throw Error('projection_invalid');};
const ident=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,80}$/.test(x);
const text=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const stamp=x=>int(x)&&x>=MIN&&x<MAX,version=x=>int(x)&&x>0,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const canonical=x=>JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])));
async function sha(x){const bytes=new TextEncoder().encode(canonical(x)),result=await root.crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('');}
function zone(z){requireValue(typeof z==='string'&&z.length<=100&&/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(z));return new Intl.DateTimeFormat('en',{timeZone:z}).resolvedOptions().timeZone;}
function local(n,z){
 requireValue(stamp(n));
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:z,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(n).map(p=>[p.type,p.value]));
 return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
function utc(date,time){
 requireValue(typeof date==='string'&&/^(20\d\d|2100)-\d\d-\d\d$/.test(date)&&typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time));
 const n=Date.parse(date+'T'+time+':00.000Z');requireValue(stamp(n)&&new Date(n).toISOString().slice(0,16)===date+'T'+time);return n;
}
function prefs(p){
 requireValue(exact(p,['zone','enabled'])&&exact(p.enabled,K)&&K.every(k=>typeof p.enabled[k]==='boolean'));
 return {zone:p.zone===null?null:zone(p.zone),enabled:p.enabled};
}
function reference(r){requireValue(exact(r,['id','version','sha256','issuedAt','expiresAt'])&&text(r.id)&&version(r.version)&&hex(r.sha256)&&stamp(r.issuedAt)&&stamp(r.expiresAt)&&r.expiresAt>r.issuedAt);}
function ledger(rows,scope,clock){
 requireValue(Array.isArray(rows)&&rows.length<=1000);const keys=new Set();
 for(const x of rows){
  requireValue(exact(x,['key','scope','kind','id','version','zone','localDate','shownAt','reference'])&&same(x.scope,scope)&&hex(x.key)&&!keys.has(x.key)&&K.includes(x.kind)&&text(x.id)&&version(x.version)&&stamp(x.shownAt)&&x.shownAt<=clock);
  reference(x.reference);requireValue(zone(x.zone)===x.zone&&local(x.shownAt,x.zone).date===x.localDate);keys.add(x.key);
 }
}
function trial(s,p){
 if(!s.consent)return {visible:false,reason:'consent'};
 if(!Object.hasOwn(s,'accessSource')||s.accessSource===null)return {visible:false,reason:'entitlement_source_missing'};
 const a=s.accessSource;
 requireValue(a&&a.synthetic_only===true&&a.verified===true&&a.id&&version(a.version)&&Array.isArray(a.grants));
 const ids=new Set();let trials=0;
 for(const g of a.grants){
  requireValue(g&&g.id&&!ids.has(g.id)&&['free','pro','ai'].includes(g.tier)&&int(g.start)&&int(g.end)&&g.end>g.start&&typeof g.revoked==='boolean');
  if(g.kind==='trial'){trials++;requireValue(g.tier==='ai'&&g.end-g.start===30*DAY);}ids.add(g.id);
 }requireValue(trials<=1);
 const no=reason=>({visible:false,reason,automatic_actions_allowed:false}),g=a.grants.find(g=>g.kind==='trial');
 if(p.zone===null)return no('zone_missing');
 if(!g||g.revoked)return no('trial_unavailable');
 if(!stamp(g.start)||!stamp(g.end)||s.clock<g.start||s.clock>=g.end)return no('trial_not_active');
 const date=local(g.end-1,p.zone).date;if(local(s.clock,p.zone).date!==date)return no('not_final_local_day');
 return {visible:true,kind:'trial_final_day',key:g.id+':final_day',source_version:a.version,zone:p.zone,date,endsAt:g.end,automatic_actions_allowed:false};
}
async function expected(s){
 requireValue(s&&s.synthetic_only===true&&s.server_candidate===true&&ident(s.person)&&ident(s.link?.id)&&['A','B'].includes(s.route)&&stamp(s.clock)&&typeof s.consent==='boolean');
 const scope={synthetic_only:true,actor:s.person,workspace:s.link.id+':'+s.route};
 const ns=Object.hasOwn(s,'reminders')?s.reminders:{version:1,person:s.person,link:s.link.id,route:s.route,preferences:{zone:null,enabled:{training:false,nutrition:false,checkin:false}},ledger:[]};
 requireValue(exact(ns,['version','person','link','route','preferences','ledger'])&&version(ns.version)&&ns.person===s.person&&ns.link===s.link.id&&ns.route===s.route);
 const p=prefs(ns.preferences);ledger(ns.ledger,scope,s.clock);
 const origins=[],missing=[],sources=[];
 if(p.zone===null)missing.push({kind:'all',reason:'zone_missing'});
 else{
  const a=s.recovery?.agenda,rs=s.recovery?.sources,issued=Math.max(rs?.issued,s.pair?.link?.at,s.pair?.training?.at,s.pair?.nutrition?.at),expires=Math.min(rs?.expires,s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires);
  requireValue(a&&version(a.version)&&version(s.active?.version)&&stamp(issued)&&stamp(expires)&&expires>issued&&a.plan===s.recovery?.plan?.id&&a.planVersion===s.recovery?.plan?.version);
  for(const [kind,appointment]of [['training',a.nextTraining],['checkin',a.checkin]]){
   if(!appointment){missing.push({kind,reason:'dated_occurrence_missing'});continue;}
   const at=kind==='checkin'?s.active.cadence?.at:appointment.at;
   if(kind==='checkin')requireValue([appointment.at,...(a.allowedTimes||[])].includes(at));
   requireValue(ident(appointment.id));const originalUtc=utc(appointment.date,at),loc=local(originalUtc,p.zone);
   // Adapter always supplies this original UTC as its explicit choice. Forward
   // projection proves that occurrence without enumerating alternative DST times.
   const ref={id:appointment.id,version:a.version,sha256:await sha({id:appointment.id,agenda:a,source:rs,planVersion:s.active.version,cadence:s.active.cadence,originalUtc}),issuedAt:issued,expiresAt:expires};
   sources.push({id:appointment.id,kind,originalUtc,date:loc.date,time:loc.time,reference:ref,deadlineAt:expires});
   origins.push({id:appointment.id,kind,originalUtc,originalZone:'UTC',sourceDate:appointment.date,sourceTime:at,displayZone:p.zone,displayDate:loc.date,displayTime:loc.time,planVersion:s.active.version,agendaVersion:a.version});
  }
  requireValue(new Set(sources.map(x=>x.id)).size===sources.length);
  missing.push({kind:'nutrition',reason:'dated_nutrition_occurrence_missing'});
 }
 let evaluated;
 if(!s.consent)evaluated={status:'blocked',reason:'consent',candidates:[],outcomes:[],storage_written:false,automatic_actions_allowed:false};
 else{
  const outcomes=[],eligible=[],date=p.zone===null?null:local(s.clock,p.zone).date;
  for(const x of sources){
   let reason;
   if(!p.enabled[x.kind])reason='category_disabled';
   else if(s.clock<x.reference.issuedAt)reason='source_not_yet_valid';
   else if(s.clock>=x.reference.expiresAt)reason='source_expired';
   else if(s.clock>=x.deadlineAt)reason='deadline_reached';
   else if(x.originalUtc<x.reference.issuedAt||x.originalUtc>=x.reference.expiresAt||x.originalUtc>=x.deadlineAt)reason='occurrence_outside_source';
   if(reason){outcomes.push({id:x.id,status:'blocked',reason});continue;}
   const event={scope:structuredClone(scope),id:x.id,version:s.active.version,kind:x.kind,zone:p.zone,date:x.date,time:x.time,scheduledAt:x.originalUtc,deadlineAt:x.deadlineAt,reference:x.reference};
   const e={...event,key:await sha(event)};
   if(s.clock<e.scheduledAt)reason='not_due';
   else if(e.date!==date)reason='missed_local_day';
   else if(ns.ledger.some(r=>r.key===e.key))reason='already_shown';
   else if(ns.ledger.some(r=>r.kind===e.kind&&local(r.shownAt,p.zone).date===date))reason='daily_cap';
   if(reason)outcomes.push({id:x.id,status:'suppressed',reason});else eligible.push(e);
  }
  eligible.sort((a,b)=>a.scheduledAt-b.scheduledAt||(a.id<b.id?-1:a.id>b.id?1:0));
  const candidates=[],used=new Set();
  for(const e of eligible){if(used.has(e.kind))outcomes.push({id:e.id,status:'suppressed',reason:'daily_cap_candidate'});else{used.add(e.kind);candidates.push(e);}}
  evaluated={status:'evaluated',candidates,outcomes,automatic_actions_allowed:false,storage_written:false};
 }
 return {preferences:structuredClone(ns.preferences),version:ns.version,...evaluated,origins,missing,trial:trial(s,p),ledger:ns.ledger.map(x=>({key:x.key,kind:x.kind,id:x.id,version:x.version,zone:x.zone,localDate:x.localDate,shownAt:x.shownAt,reference:{id:x.reference.id,version:x.reference.version,sha256:x.reference.sha256}})),identity_authority:'synthetic_domain_alias_only',backend_status:'INTEGRATION_PENDING'};
}
async function valid(view){
 try{
  requireValue(view&&typeof view.actor==='string'&&view.actor.length>0&&typeof view.workspace==='string'&&view.workspace.length>0&&view.role==='member'&&int(view.version)&&view.version>=0&&view.state?.revision===view.version);
  const original=structuredClone(view),projection=await expected(original.state);
  // Caller must still recheck its live epoch/view after awaiting this boolean.
  return same(view,original)&&same(original.reminders,projection);
 }catch{return false;}
}
const api=Object.freeze({valid});if(typeof module==='object')module.exports=api;else root.FMZReminderProjection=api;
})(globalThis);

