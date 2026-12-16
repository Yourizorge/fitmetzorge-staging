'use strict';
// Storage contract for Youri AI notifications, opt-in settings, help-offer/tip
// dismissals, push subscriptions and the separate push delivery outbox.
//
// Two drivers share exactly this mutation contract:
// - memory(): process memory, used by the in-memory preview (synchronous).
// - remote(call): the durable local app. `call` is injected by the host (the
//   durable front sends JSON lines over the backend's private stdin/stdout pipe to
//   youri_ai_v1/notify_store.py, which writes PostgreSQL in one transaction).
// No network module is required here.
const STATUSES=require('./notify_planner.cjs').STATUSES;
const CATEGORIES=require('./notify_planner.cjs').CATEGORIES;
const OUTBOX=Object.freeze(['queued','simulated_local','cancelled']);
const LIMITS=Object.freeze({notifications:2000,dismissals:1000,subscriptions:5,outbox:2000});
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const empty=()=>({revision:0,settings:null,notifications:[],dismissals:[],subscriptions:[],outbox:[]});

function check(m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 switch(m.op){
  case 'settings':if(!exact(m,['op','settings']))fail('mutation_invalid');require('./notify_planner.cjs').validateSettings(m.settings);return;
  case 'notification_put':{const r=m.record;
   if(!exact(m,['op','record'])||!exact(r,['key','category','local_date','local_time','zone','scheduled_at','status','reason','channels','message','history'])||!hex(r.key)||!CATEGORIES.includes(r.category)||!date(r.local_date)||typeof r.local_time!=='string'||typeof r.zone!=='string'||!(r.scheduled_at===null||ms(r.scheduled_at))||!STATUSES.includes(r.status)||!id(r.reason)||!Array.isArray(r.channels)||!exact(r.message,['lang','title','body','template','ref'])||!Array.isArray(r.history)||r.history.length!==1)fail('mutation_invalid');return;}
  case 'notification_status':if(!(exact(m,['op','key','status','reason','at'])||exact(m,['op','key','status','reason','at','channels']))||!hex(m.key)||!STATUSES.includes(m.status)||!id(m.reason)||!ms(m.at)||m.channels!==undefined&&!(Array.isArray(m.channels)&&m.channels.every(c=>['in_app','push'].includes(c))))fail('mutation_invalid');return;
  case 'dismissal_put':{const r=m.record;if(!exact(m,['op','record'])||!exact(r,['id','kind','local_date','at'])||!id(r.id)||!['tip','offer'].includes(r.kind)||!date(r.local_date)||!ms(r.at))fail('mutation_invalid');return;}
  case 'subscription_put':{const r=m.record;if(!exact(m,['op','record'])||!exact(r,['id','kind','subscription','at'])||!hex(r.id)||!['web_push','local_simulated'].includes(r.kind)||!ms(r.at))fail('mutation_invalid');return;}
  case 'subscription_delete':if(!exact(m,['op','id'])||!hex(m.id))fail('mutation_invalid');return;
  case 'outbox_put':{const r=m.record;if(!exact(m,['op','record'])||!exact(r,['key','notification_key','status','payload','history'])||!hex(r.key)||!(r.notification_key===null||hex(r.notification_key))||!OUTBOX.includes(r.status)||!r.payload||typeof r.payload!=='object')fail('mutation_invalid');return;}
  case 'outbox_status':if(!exact(m,['op','key','status','reason','at'])||!hex(m.key)||!OUTBOX.includes(m.status)||!id(m.reason)||!ms(m.at))fail('mutation_invalid');return;
  default:fail('mutation_invalid');
 }
}

// Pure: returns a new state. Throws 'store_conflict' on duplicate keys.
function apply(state,mutations){
 const s=structuredClone(state);
 for(const m of mutations){
  check(m);
  if(m.op==='settings')s.settings=structuredClone(m.settings);
  else if(m.op==='notification_put'){if(s.notifications.some(r=>r.key===m.record.key))fail('store_conflict');if(s.notifications.length>=LIMITS.notifications)fail('store_capacity');s.notifications.push(structuredClone(m.record));}
  else if(m.op==='notification_status'){const r=s.notifications.find(x=>x.key===m.key);if(!r)fail('store_conflict');r.status=m.status;r.reason=m.reason;if(m.channels)r.channels=[...m.channels];r.history.push({status:m.status,at:m.at,reason:m.reason});}
  else if(m.op==='dismissal_put'){if(!s.dismissals.some(d=>d.id===m.record.id)){if(s.dismissals.length>=LIMITS.dismissals)fail('store_capacity');s.dismissals.push(structuredClone(m.record));}}
  else if(m.op==='subscription_put'){s.subscriptions=s.subscriptions.filter(x=>x.id!==m.record.id);if(s.subscriptions.length>=LIMITS.subscriptions)fail('store_capacity');s.subscriptions.push(structuredClone(m.record));}
  else if(m.op==='subscription_delete')s.subscriptions=s.subscriptions.filter(x=>x.id!==m.id);
  else if(m.op==='outbox_put'){if(s.outbox.some(r=>r.key===m.record.key))fail('store_conflict');if(s.outbox.length>=LIMITS.outbox)fail('store_capacity');s.outbox.push(structuredClone(m.record));}
  else if(m.op==='outbox_status'){const r=s.outbox.find(x=>x.key===m.key);if(!r)fail('store_conflict');r.status=m.status;r.history.push({status:m.status,at:m.at,reason:m.reason});}
 }
 if(mutations.length)s.revision=state.revision+1;
 return s;
}

function memory(){
 const states=new Map();
 return Object.freeze({kind:'process_memory',
  load(actor){return structuredClone(states.get(actor)||empty());},
  apply(actor,revision,mutations){
   const current=states.get(actor)||empty();
   if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,mutations);states.set(actor,next);return next.revision;
  }});
}

// call({op:'load'|'apply',actor,revision?,mutations?}) -> Promise<{ok,state?,revision?,code?}>
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 return Object.freeze({kind:'postgresql',
  async load(actor){const r=await call({op:'load',actor});if(!r||r.ok!==true)fail(r?.code||'store_unavailable');return r.state;},
  async apply(actor,revision,mutations){
   mutations.forEach(check);
   const r=await call({op:'apply',actor,revision,mutations});
   if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r.revision;
  }});
}
module.exports=Object.freeze({memory,remote,apply,check,empty,LIMITS,OUTBOX});
