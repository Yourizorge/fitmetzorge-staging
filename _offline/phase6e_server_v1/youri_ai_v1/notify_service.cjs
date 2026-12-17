'use strict';
// Youri AI notifications: server-side operation handler for /api/extensions.
// The browser never chooses actor, entitlement, zone, time or message text: the
// view comes from the server session, the clock from the server, the zone from the
// member's existing reminder preference, and the texts from notify_copy.cjs.
//
// Planning/delivery is lazy (runs on each operation) because this local candidate
// has no background worker. Real delivery needs a server cron + push sender; see
// docs/YOURI_AI_PERSONAL_TRAINER_DESIGN_20261216.md, chapter 7.
const N=require('./notify_planner.cjs'),S=require('./notify_store.cjs'),C=require('./notify_copy.cjs');
const OPS=Object.freeze(['youri_notify_read','youri_notify_settings','youri_notify_seen','youri_offer_dismiss','youri_tip_dismiss',
 'youri_push_subscribe','youri_push_unsubscribe','youri_push_simulate']);
const LANG=['nl','en','de'];
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const b64url=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{16,200}$/.test(x);
const AVATAR='/youri-ai-avatar.webp';

// The member's app day: the same server/domain clock (view.state.clock) that
// /api/today and Youri day coaching use. The schedule itself uses `clock`.
const appDay=(v,zone)=>Number.isSafeInteger(v?.state?.clock)?N.local(v.state.clock,zone).date:null;
function create({model,entitlementFor,badgesFor=()=>[],store=S.memory(),clock=()=>Date.now(),memberDay=appDay,push={mode:'local_simulation',vapidPublicKey:null},extraCount=()=>0}){
 if(typeof entitlementFor!=='function')fail('entitlement_source');
 function context(account,body){
  if(!model.accounts.includes(account))fail('login_required');
  if(!exact(body,['workspace','version','operation','input'])||!OPS.includes(body.operation))fail('fixture_request');
  const views=model.views(account),v=views.find(x=>x.workspace===body.workspace);
  if(!v||v.version!==body.version)fail('version_conflict');
  if(v.role!=='member'||v.capabilities?.registration12===true)fail('fixture_scope');
  const e=entitlementFor(account,v);
  // Entitlement fixtures and the member's day facts are bound to the domain clock
  // (same as slice 1 and day coaching); the notification schedule uses the server wall clock.
  const g=N.gate({view:v,envelope:e?.envelope??null,expected:e?.expected??null,now:Number.isSafeInteger(v.state?.clock)?v.state.clock:NaN});
  const zone=typeof v.reminders?.preferences?.zone==='string'?v.reminders.preferences.zone:null;
  const language=LANG.includes(v.state?.preferences?.language)?v.state.preferences.language:'nl';
  let badges=[];if(g.status==='available'){try{badges=badgesFor(account,v)||[];}catch{badges=[];}}
  const now=clock();if(!Number.isSafeInteger(now))fail('clock_invalid');
  const workouts=views.filter(x=>x.capabilities?.journey12===true);
  return {account,v,actor:v.actor,scope:{actor:v.actor},gate:g,zone,language,now,
   facts:zone&&g.status==='available'?N.facts({view:v,workouts,badges,zone,now,day:memberDay(v,zone,now)}):null};
 }
 const settingsOf=state=>state.settings?N.validateSettings(state.settings):N.defaults();
 const pushReady=state=>state.subscriptions.length>0;

 // Operation-specific mutations, validated against the loaded state.
 function operation(ctx,state,op,input){
  const g=ctx.gate,settings=settingsOf(state),available=g.status==='available';
  const tip=()=>g.status==='locked'&&['entitlement_unknown','entitlement_not_ai'].includes(g.reason)?N.freeTip({now:ctx.now,zone:ctx.zone,dismissals:state.dismissals,language:ctx.language}):null;
  if(op==='youri_notify_read'){if(!exact(input,[]))fail('fixture_request');return [];}
  if(op==='youri_notify_settings'){
   if(!exact(input,['enabled','push','expectedVersion'])||!Number.isSafeInteger(input.expectedVersion))fail('fixture_request');
   const next=N.validateSettings({version:settings.version+1,enabled:input.enabled,push:input.push});
   if(input.expectedVersion!==settings.version)fail('version_conflict');
   const turningOn=Object.values(next.enabled).some(Boolean)||next.push;
   if(turningOn&&!available)fail('youri_locked'); // switching everything off is always allowed
   return [{op:'settings',settings:next}];
  }
  if(op==='youri_notify_seen'){
   if(!exact(input,['key'])||!available)fail(available?'fixture_request':'youri_locked');
   const r=state.notifications.find(x=>x.key===input.key);
   if(!r||r.status!=='delivered')return []; // idempotent: already seen / not delivered
   return [{op:'notification_status',key:r.key,status:'seen',reason:'member_seen',at:ctx.now}];
  }
  if(op==='youri_offer_dismiss'){
   if(!exact(input,['id'])||!available)fail(available?'fixture_request':'youri_locked');
   const o=N.helpOffer({now:ctx.now,zone:ctx.zone,gate:g,facts:ctx.facts,dismissals:state.dismissals,language:ctx.language,route:ctx.v.state.route});
   if(state.dismissals.some(d=>d.id===input.id))return [];
   if(!o||o.id!==input.id)fail('offer_unavailable');
   return [{op:'dismissal_put',record:{id:o.id,kind:'offer',local_date:o.date,at:ctx.now}}];
  }
  if(op==='youri_tip_dismiss'){
   if(!exact(input,['id']))fail('fixture_request');
   if(state.dismissals.some(d=>d.id===input.id))return [];
   const t=tip();if(!t||t.visible!==true||t.id!==input.id)fail('tip_unavailable');
   return [{op:'dismissal_put',record:{id:t.id,kind:'tip',local_date:t.date,at:ctx.now}}];
  }
  if(op==='youri_push_subscribe'){
   if(!exact(input,['kind','subscription'])||!available)fail(available?'fixture_request':'youri_locked');
   let subscription=null;
   if(input.kind==='local_simulated'){if(input.subscription!==null)fail('fixture_request');}
   else if(input.kind==='web_push'){
    if(typeof push.vapidPublicKey!=='string')fail('push_not_configured');
    const x=input.subscription;
    if(!exact(x,['endpoint','keys'])||typeof x.endpoint!=='string'||x.endpoint.length>1000||!exact(x.keys,['p256dh','auth'])||!b64url(x.keys.p256dh)||!b64url(x.keys.auth))fail('fixture_request');
    let url;try{url=new URL(x.endpoint);}catch{fail('fixture_request');}
    if(url.protocol!=='https:')fail('fixture_request');
    subscription={endpoint:x.endpoint,keys:{p256dh:x.keys.p256dh,auth:x.keys.auth}};
   }else fail('fixture_request');
   const sid=N.hash({kind:'youri_push_subscription',actor:ctx.actor,type:input.kind,endpoint:subscription?.endpoint??'local-simulated-device'});
   return [{op:'subscription_put',record:{id:sid,kind:input.kind,subscription,at:ctx.now}}];
  }
  if(op==='youri_push_unsubscribe'){
   if(!exact(input,['id'])||typeof input.id!=='string')fail('fixture_request');
   return state.subscriptions.some(x=>x.id===input.id)?[{op:'subscription_delete',id:input.id}]:[];
  }
  if(op==='youri_push_simulate'){
   if(!exact(input,['test'])||typeof input.test!=='boolean'||!available)fail(available?'fixture_request':'youri_locked');
   // Local simulation only: queued outbox rows are marked simulated and their
   // payloads go back to THIS page, which hands them to its own service worker.
   return state.outbox.filter(r=>r.status==='queued').map(r=>({op:'outbox_status',key:r.key,status:'simulated_local',reason:'local_simulation_no_external_send',at:ctx.now}));
  }
  fail('fixture_request');
 }

 // Reconcile -> plan -> deliver on a working copy; all mutations go in one apply.
 function pipeline(ctx,state){
  let work=state;const all=[];
  const step=ms=>{if(ms.length){work=S.apply(work,ms);all.push(...ms);}};
  const settings=()=>settingsOf(work);
  step(N.reconcile({now:ctx.now,zone:ctx.zone,gate:ctx.gate,settings:settings(),facts:ctx.facts,ledger:work.notifications}));
  if(ctx.gate.status==='available'&&ctx.zone){
   // Shared cap with achieve_v1 (sync: the achieve side answers from its cache).
   let extra=0;try{extra=extraCount(ctx.actor,N.local(ctx.now,ctx.zone).date)||0;}catch{extra=0;}
   step(N.plan({scope:ctx.scope,now:ctx.now,zone:ctx.zone,language:ctx.language,gate:ctx.gate,settings:settings(),facts:ctx.facts,ledger:work.notifications,extra}).mutations);
   step(N.deliver({now:ctx.now,zone:ctx.zone,settings:settings(),pushReady:pushReady(work),ledger:work.notifications}));
  }
  // Queued push rows whose basis disappeared are cancelled, never sent later.
  if(ctx.gate.status!=='available'||!settings().push||!pushReady(work))
   step(work.outbox.filter(r=>r.status==='queued').map(r=>({op:'outbox_status',key:r.key,status:'cancelled',reason:'push_basis_removed',at:ctx.now})));
  return {state:work,mutations:all};
 }

 function response(ctx,state,extra={}){
  const g=ctx.gate,available=g.status==='available',settings=settingsOf(state);
  const localTime=r=>r.scheduled_at===null?r.local_time:N.local(r.scheduled_at,r.zone).time;
  const item=r=>({key:r.key,category:r.category,date:r.local_date,time:localTime(r),zone:r.zone,status:r.status,reason:r.reason,channels:[...r.channels],title:r.message.title,body:r.message.body});
  const today=available&&ctx.facts?state.notifications.filter(r=>r.local_date===ctx.facts.date).sort((a,b)=>(a.local_time<b.local_time?-1:1)).map(item):[];
  const weekAgo=ctx.now-7*86400000;
  const messages=available?state.notifications.filter(r=>['delivered','seen'].includes(r.status)&&(r.scheduled_at??0)>=weekAgo).sort((a,b)=>b.scheduled_at-a.scheduled_at).slice(0,20).map(item):[];
  const tip=g.status==='locked'&&['entitlement_unknown','entitlement_not_ai'].includes(g.reason)?N.freeTip({now:ctx.now,zone:ctx.zone,dismissals:state.dismissals,language:ctx.language}):null;
  return {synthetic_only:true,avatar:AVATAR,gate:{status:g.status,reason:g.reason},language:ctx.language,zone:ctx.zone,
   settings:available?settings:N.defaults(),categories:[...N.CATEGORIES],cap:N.DAILY_CAP,quiet:{...N.QUIET},
   today:{date:ctx.facts?.date??null,day:ctx.facts?.day??null,weekday:ctx.facts?.weekday??null,items:today},messages,
   offer:N.helpOffer({now:ctx.now,zone:ctx.zone,gate:g,facts:ctx.facts,dismissals:state.dismissals,language:ctx.language,route:ctx.v.state.route}),
   tip:tip&&tip.visible?tip:tip?{visible:false,reason:tip.reason,until:tip.until??null}:null,
   push:{mode:push.mode,vapid_public_key:available?push.vapidPublicKey:null,external_sending:false,
    subscriptions:available?state.subscriptions.map(x=>({id:x.id,kind:x.kind})):[],
    queued:available?state.outbox.filter(r=>r.status==='queued').length:0},
   storage:store.kind,email:false,automatic_actions_allowed:false,...extra};
 }

 function compute(ctx,state,op,input){
  if(op==='youri_push_simulate'){
   // Deliver what is due first, then hand every queued payload to the page.
   const {state:due,mutations:before}=pipeline(ctx,state);
   const own=operation(ctx,due,op,input),after=own.length?S.apply(due,own):due;
   const ids=new Set(own.map(m=>m.key));
   const payloads=due.outbox.filter(r=>ids.has(r.key)).map(r=>({...r.payload}));
   if(input.test){const m=C.message('test_push',ctx.language);payloads.push({title:m.title,body:m.body,lang:m.lang,tag:'youri-test',url:'/'});}
   return {mutations:[...before,...own],after,extra:{simulation:{payloads,sent_externally:false}}};
  }
  const own=operation(ctx,state,op,input);
  const {state:after,mutations}=pipeline(ctx,own.length?S.apply(state,own):state);
  return {mutations:[...own,...mutations],after,extra:{}};
 }
 function handle(account,body){
  const ctx=context(account,body),op=body.operation,input=body.input;
  const loaded=store.load(ctx.actor);
  if(loaded&&typeof loaded.then==='function'){
   return (async()=>{
    for(let attempt=0;;attempt++){
     const state=attempt===0?await loaded:await store.load(ctx.actor);
     const {mutations,after,extra}=compute(ctx,state,op,input);
     try{if(mutations.length)await store.apply(ctx.actor,state.revision,mutations);}
     catch(e){if(e?.message==='store_conflict'&&attempt<2)continue;throw e;}
     return response(ctx,after,extra);
    }
   })();
  }
  const {mutations,after,extra}=compute(ctx,loaded,op,input);
  if(mutations.length)store.apply(ctx.actor,loaded.revision,mutations);
  return response(ctx,after,extra);
 }
 // achieve_v1: how many Youri AI notifications this member has on a local day.
 async function countFor(actor,day){const st=await store.load(actor);
  return (st?.notifications||[]).filter(r=>r.local_date===day&&['planned','delivered','seen'].includes(r.status)).length;}
 return Object.freeze({handle,OPS,store,countFor});
}
// Preview: lazily one memory-backed service per candidate model (like sidecar.cjs).
const instances=new WeakMap();
function forModel(model,options){if(!instances.has(model))instances.set(model,create({model,...options}));return instances.get(model);}

// Push configuration for this process. Default: local simulation only, no VAPID.
// With FMZ_YOURI_TEST_VAPID=1 a throw-away P-256 test key pair is generated in
// memory at start; only the public key is kept (needed by pushManager.subscribe).
// The private key is discarded immediately: nothing here can send real pushes.
function pushConfig(env=process.env){
 if(env.FMZ_YOURI_TEST_VAPID!=='1')return Object.freeze({mode:'local_simulation',vapidPublicKey:null});
 const {publicKey}=require('node:crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=publicKey.export({format:'jwk'}),raw=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]);
 return Object.freeze({mode:'local_test_vapid_no_sender',vapidPublicKey:raw.toString('base64url')});
}
module.exports=Object.freeze({create,forModel,pushConfig,appDay,OPS});
