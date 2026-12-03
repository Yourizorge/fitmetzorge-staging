'use strict';
// Domain-state adapter only. s.person is a synthetic alias, NOT an Auth UUID.
// Returns new reminder namespace; caller explicitly assigns inside its transaction.
const P=require('./reminder_policy.cjs'),{createHash}=require('node:crypto');
const clone=structuredClone,fail=c=>{throw Error(c);},int=Number.isSafeInteger;
const canonical=x=>JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])));
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|');
const ident=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,80}$/.test(x);
const defaults=()=>({zone:null,enabled:{training:false,nutrition:false,checkin:false}});
function context(s){
 if(!s||s.synthetic_only!==true||s.server_candidate!==true||!ident(s.person)||!ident(s.link?.id)||!['A','B'].includes(s.route)||!int(s.clock)||typeof s.consent!=='boolean')fail('reminder_state');
 return {synthetic_only:true,actor:s.person,workspace:s.link.id+':'+s.route};
}
function init(s){context(s);return {version:1,person:s.person,link:s.link.id,route:s.route,preferences:defaults(),ledger:[]};}
function namespace(s){
 const scope=context(s),r=s.reminders;
 if(!Object.hasOwn(s,'reminders'))return init(s); // Read-only default, no legacy-shape write.
 if(!exact(r,['version','person','link','route','preferences','ledger'])||!int(r.version)||r.version<1||r.person!==s.person||r.link!==s.link.id||r.route!==s.route)fail('reminder_namespace');
 P.evaluate({preferences:r.preferences,scope,sources:[],ledger:r.ledger,now:s.clock});return r;
}
function preferences(s,data){
 const r=namespace(s);if(!s.consent)fail('consent');const p=P.validatePreferences(data);
 return {...clone(r),preferences:clone(p),version:r.version+(canonical(r.preferences)===canonical(p)?0:1)};
}
function sourceInput(s){
 const scope=context(s),r=namespace(s),p=P.validatePreferences(r.preferences),sources=[],choices={},origins=[],missing=[];
 if(p.zone===null)return {scope,preferences:p,sources,choices,origins,missing:[{kind:'all',reason:'zone_missing'}]};
 const agenda=s.recovery?.agenda,rs=s.recovery?.sources;
 const issued=Math.max(rs?.issued,s.pair?.link?.at,s.pair?.training?.at,s.pair?.nutrition?.at);
 const expires=Math.min(rs?.expires,s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires);
 if(!agenda||!int(agenda.version)||agenda.version<1||!int(s.active?.version)||!int(issued)||!int(expires)||expires<=issued||agenda.plan!==s.recovery?.plan?.id||agenda.planVersion!==s.recovery?.plan?.version)fail('reminder_agenda');
 for(const [kind,appointment] of [['training',agenda.nextTraining],['checkin',agenda.checkin]]){
  if(!appointment){missing.push({kind,reason:'dated_occurrence_missing'});continue;}
  const at=kind==='checkin'?s.active.cadence?.at:appointment.at;
  if(kind==='checkin'&&![appointment.at,...(agenda.allowedTimes||[])].includes(at))fail('reminder_time_source');
  const original=P.resolveLocal({date:appointment.date,time:at,zone:'UTC'});
  if(original.status!=='unique'||!ident(appointment.id))fail('reminder_utc_source');
  const originalUtc=original.candidates[0],local=P.projectUtc(originalUtc,p.zone);
  // Never reinterpret the source UTC time as a wall-clock choice in the new zone.
  const ref={id:appointment.id,version:agenda.version,sha256:hash({id:appointment.id,agenda,source:rs,planVersion:s.active.version,cadence:s.active.cadence,originalUtc}),issuedAt:issued,expiresAt:expires};
  sources.push({scope:clone(scope),id:appointment.id,version:s.active.version,kind,zone:p.zone,date:local.date,time:local.time,allowedTimes:[local.time],reference:ref,deadlineAt:expires});
  choices[appointment.id]=originalUtc;origins.push({id:appointment.id,kind,originalUtc,originalZone:'UTC',sourceDate:appointment.date,sourceTime:at,displayZone:p.zone,displayDate:local.date,displayTime:local.time,planVersion:s.active.version,agendaVersion:agenda.version});
 }
 // A meal moment/day-of-week is not an explicit dated meal appointment.
 missing.push({kind:'nutrition',reason:'dated_nutrition_occurrence_missing'});
 return {scope,preferences:p,sources,choices,origins,missing};
}
function view(s,{entitlementSource=null}={}){
 const r=namespace(s),input=sourceInput(s);
 const evaluated=s.consent?P.evaluate({...input,ledger:r.ledger,now:s.clock}):{status:'blocked',reason:'consent',candidates:[],outcomes:[],storage_written:false,automatic_actions_allowed:false};
 const trial=!s.consent?{visible:false,reason:'consent'}:entitlementSource===null?{visible:false,reason:'entitlement_source_missing'}:P.finalTrialDay({preferences:r.preferences,entitlementSource,now:s.clock});
 const ledger=r.ledger.map(x=>({key:x.key,kind:x.kind,id:x.id,version:x.version,zone:x.zone,localDate:x.localDate,shownAt:x.shownAt,reference:{id:x.reference.id,version:x.reference.version,sha256:x.reference.sha256}}));
 return {preferences:clone(r.preferences),version:r.version,...evaluated,origins:input.origins,missing:input.missing,trial,ledger,identity_authority:'synthetic_domain_alias_only',backend_status:'INTEGRATION_PENDING'};
}
function shown(s,data){
 const r=namespace(s);if(!s.consent)fail('consent');if(!exact(data,['key']))fail('reminder_payload');
 const input=sourceInput(s),result=P.recordShown({...input,ledger:r.ledger,now:s.clock},data.key);
 return {...clone(r),version:r.version+1,ledger:clone(result.ledger)};
}
module.exports=Object.freeze({init,preferences,view,shown,sourceInput});
