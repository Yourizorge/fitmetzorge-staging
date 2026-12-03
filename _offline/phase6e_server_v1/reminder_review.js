/* Structural response confirmation only; scheduling and authorization remain server-side. */
(function(root){'use strict';
const Projection=typeof module==='object'?require('./reminder_projection.js'):root.FMZReminderProjection;
const same=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(x=>Object.hasOwn(b,x)&&same(a[x],b[x]));};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),k.slice().sort());
const valid=v=>v?.role==='member'&&typeof v.actor==='string'&&typeof v.workspace==='string'&&Number.isSafeInteger(v.version)&&v.state?.revision===v.version&&v.state.consent===true&&v.capabilities?.full_day21===false&&!v.capabilities.registration12&&v.reminders?.identity_authority==='synthetic_domain_alias_only'&&v.reminders.backend_status==='INTEGRATION_PENDING';
function expectedNamespace(v,action,data){
 const s=v.state,r=v.reminders,old=Object.hasOwn(s,'reminders')?s.reminders:{version:1,person:s.person,link:s.link.id,route:s.route,preferences:{zone:null,enabled:{training:false,nutrition:false,checkin:false}},ledger:[]};
 if(!same(old.preferences,r.preferences)||old.version!==r.version)throw Error('projection');
 if(action==='reminder_preferences'){
  if(!exact(data,['zone','enabled'])||!exact(data.enabled,['training','nutrition','checkin'])||!Object.values(data.enabled).every(x=>typeof x==='boolean'))throw Error('input');
  // Echo the exact accepted zone; do not normalize an invalid/different reply.
  const canonical={...structuredClone(data),zone:data.zone===null?null:new Intl.DateTimeFormat('en',{timeZone:data.zone}).resolvedOptions().timeZone};
  return {...structuredClone(old),version:old.version+(same(old.preferences,canonical)?0:1),preferences:canonical};
 }
 if(action!=='reminder_seen'||!exact(data,['key']))throw Error('action');
 const e=r.candidates?.filter(x=>x.key===data.key);if(e?.length!==1)throw Error('candidate');
 const x=e[0];return {...structuredClone(old),version:old.version+1,ledger:[...structuredClone(old.ledger),{key:x.key,scope:structuredClone(x.scope),kind:x.kind,id:x.id,version:x.version,zone:x.zone,localDate:x.date,shownAt:s.clock,reference:structuredClone(x.reference)}]};
}
function current(b,v,epoch){return !!b&&b.epoch===epoch&&valid(v)&&same(b.view,v);}
async function confirmed(b,v,epoch,data,action='reminder_preferences'){
 try{
  const o=b.view,s=v?.state;
  if(b.epoch!==epoch||!valid(o)||!valid(v)||v.actor!==o.actor||v.workspace!==o.workspace||!same(v.capabilities,o.capabilities)||!same(data,b.data))return false;
  if(!await Projection.valid(v))return false;
  const ns=expectedNamespace(o,action,data),changed=!same(o.state.reminders||{version:1,person:o.state.person,link:o.state.link.id,route:o.state.route,preferences:{zone:null,enabled:{training:false,nutrition:false,checkin:false}},ledger:[]},ns);
  if(!changed)return same(o,v);
  if(v.version!==o.version+1||s.revision!==o.state.revision+1||!same(s.reminders,ns)||!same(v.reminders.preferences,ns.preferences)||v.reminders.version!==ns.version)return false;
  const ledger=ns.ledger.map(x=>({key:x.key,kind:x.kind,id:x.id,version:x.version,zone:x.zone,localDate:x.localDate,shownAt:x.shownAt,reference:{id:x.reference.id,version:x.reference.version,sha256:x.reference.sha256}}));
  if(!same(v.reminders.ledger,ledger))return false;
  if(!same(s.audit,[...o.state.audit,{revision:s.revision,action,role:'member',source:o.state.sourceHash,plan:o.state.active.version}]))return false;
  for(const k of new Set([...Object.keys(o.state),...Object.keys(s)]))if(!['revision','audit','reminders'].includes(k)&&(Object.hasOwn(o.state,k)!==Object.hasOwn(s,k)||!same(o.state[k],s[k])))return false;
  // Other server projections and permissions must remain unchanged.
  for(const k of new Set([...Object.keys(o),...Object.keys(v)]))if(!['version','state','reminders'].includes(k)&&(Object.hasOwn(o,k)!==Object.hasOwn(v,k)||!same(o[k],v[k])))return false;
  return true;
 }catch{return false;}
}
const api=Object.freeze({current,confirmed});if(typeof module==='object')module.exports=api;else root.FMZReminderReview=api;
})(globalThis);
