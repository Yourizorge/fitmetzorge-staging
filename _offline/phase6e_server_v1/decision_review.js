'use strict';
(function(root,factory){const api=factory(typeof module==='object'?require('../../training-rules-demo/model.js'):root.FMZ16Model);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZDecisionReview=api;})(globalThis,T=>{
 const bindings=new WeakMap(),actions=['confirm','approve','reject','block'],int=Number.isSafeInteger;
 const same=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(x=>Object.hasOwn(b,x)&&same(a[x],b[x]));};
 const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),[...k].sort()),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const need=x=>{if(!x)throw Error('decision_unbound');},uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
 const copy=structuredClone;
 function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
 function context(v,action,epoch){
  need(actions.includes(action)&&int(epoch)&&epoch>=0&&typeof v?.actor==='string'&&v.actor&&typeof v.workspace==='string'&&v.workspace&&int(v.version)&&v.version>=0&&v.capabilities?.full_day21===false&&v.capabilities.registration12===false);
  const s=v.state,p=s?.review,trainer=action==='approve'||action==='block';
  need(v.role===(trainer?'trainer':'member')&&s?.revision===v.version&&['A','B'].includes(s.route)&&(!trainer||s.route==='A')&&int(s.active?.version)&&s.active.version>0&&p&&p.base===s.active.version&&typeof p.member==='boolean'&&typeof p.trainer==='boolean'&&p.target?.training&&p.target?.cadence);
  need(action!=='confirm'||!p.member);need(action!=='approve'||p.member&&!p.trainer);
  if(trainer){
   need(exact(s,['revision','route','active','review','status','reason'])&&exact(s.active,['version','training'])&&exact(p,['kind','base','member','trainer','target'])&&exact(p.target,['training','cadence'])&&Array.isArray(v.notices)&&v.notices.length===0&&v.reminders===null);
  }else{
   need(s.synthetic_only===true&&s.server_candidate===true&&s.consent===true&&s.healthLatch===false&&hex(s.sourceHash)&&p.source===s.sourceHash&&p.sourceRevision===s.sourceRevision&&p.target.nutrition&&Array.isArray(s.history)&&Array.isArray(s.audit)&&Array.isArray(s.notices)&&Array.isArray(v.notices));
   need([s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires,s.recovery?.sources?.expires].every(x=>Number.isFinite(x)&&x>s.clock));
  }
  return s;
 }
 function binding(v,action,epoch){
  try{const s=context(v,action,epoch),b=freeze({actor:v.actor,workspace:v.workspace,role:v.role,version:v.version,epoch,action,route:s.route,planVersion:s.active.version});
   bindings.set(b,{view:copy(v),payload:null});return b;}catch{return null;}
 }
 function current(b,v,epoch){try{need(bindings.has(b));context(v,b.action,epoch);return epoch===b.epoch&&same(v,bindings.get(b).view);}catch{return false;}}
 function request(b,p){
  try{const x=bindings.get(b);need(x&&exact(p,['workspace','version','request_id','request'])&&p.workspace===b.workspace&&p.version===b.version&&uuid(p.request_id)&&exact(p.request,['action','data'])&&p.request.action===b.action&&exact(p.request.data,[]));
   if(x.payload)return same(x.payload,p);x.payload=copy(p);return true;}catch{return false;}
 }
 function options(s){
  if(s.route!=='B')return {training:[],nutrition:[],reason:'trainer_source_required'};
  try{const f=s.pair.training.fixture;T.catalog(f.catalog,s.clock);T.intake(f.intake,f.catalog,s.clock);const p=s.review?.target||s.active;
   return {training:p.training.sessions.map(w=>w.exercises.map(e=>{const r=T.selectRule(f.catalog,f.intake,e.role);return {rule:r.id,version:f.catalog.version,choices:T.eligible(f.catalog,f.intake,r).map(x=>({id:x.id,name:x.label||x.id}))};})),nutrition:p.nutrition.meals.map(m=>m.items.map(i=>({id:i.food,version:i.foodVersion,bounds:i.bounds}))),reason:null};
  }catch(e){return {training:[],nutrition:[],reason:e.message};}
 }
 async function key(p){
  // Match outbox.py after the original domain JSON is parsed there. Preserve
  // valid decimal weights/effort; do not round them or convert RIR/RPE.
  const encode=x=>{
   if(typeof x==='number'){
    need(Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER);let s=JSON.stringify(x);
    if(x!==0&&Math.abs(x)<0.0001&&(s.includes('.')||s.includes('e')))s=x.toExponential();
    return s.replace(/e([+-])(\d)$/,(_,sign,digit)=>'e'+sign+'0'+digit);
   }
   if(Array.isArray(x))return '['+x.map(encode).join(',')+']';
   if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+encode(x[k])).join(',')+'}';
   need(x===null||typeof x==='boolean'||typeof x==='string');return JSON.stringify(x);
  };
  const bytes=new TextEncoder().encode(encode({source:p.source,kind:p.kind,target:p.target,base:p.base}).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')));
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function notices(before,after,s,action,payload){
  need(Array.isArray(before)&&Array.isArray(after)&&new Set(before.map(n=>n.id)).size===before.length&&new Set(after.map(n=>n.id)).size===after.length);
  const active=new Map(s.notices.filter(n=>n.status==='current').map(n=>[n.id,{source:s.sourceHash,kind:'records_changed'}]));
  if(s.review)active.set(await key(s.review),{source:s.review.source,kind:'proposal_pending'});
  const rejecting=['reject','block'].includes(action);let batch;
  for(const old of before){
   const next=after.find(n=>n.id===old.id);need(next&&Array.isArray(old.history)&&Array.isArray(next.history));
   const logical=old.status==='expired'&&['pending','seen'].includes(old.history.at(-1)?.status)?old.history.at(-1).status:old.status;
   const pending=['pending','seen'].includes(logical);
   if(!pending){need(same(old,next));continue;}
   if(same(old,next)){need(!rejecting&&(active.has(old.id)||old.status==='expired'));continue;}
   need(next.history.length===old.history.length+1&&same(next.history.slice(0,-1),old.history));
   const e=next.history.at(-1);need(exact(e,['status','at','request_id'])&&e.request_id===payload.request_id&&typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))&&Number.isFinite(Date.parse(old.expires_at)));
   const status=Date.parse(e.at)>=Date.parse(old.expires_at)?'expired':rejecting?'declined':!active.has(old.id)?'superseded':logical;
   need(status!==logical&&e.status===status&&next.status===status&&same(next,{...copy(old),status,history:[...copy(old.history),copy(e)]}));
   if(batch!==undefined)need(batch===e.at);batch=e.at;
  }
  for(const next of after.filter(n=>!before.some(o=>o.id===n.id))){
   const meta=active.get(next.id);need(!rejecting&&meta&&exact(next,['id','source','kind','status','expires_at','history'])&&next.source===meta.source&&next.kind===meta.kind&&next.status==='pending'&&Array.isArray(next.history)&&next.history.length===1);
   const e=next.history[0];need(exact(e,['status','at','request_id'])&&e.status==='pending'&&e.request_id===payload.request_id&&Number.isFinite(Date.parse(e.at))&&Date.parse(next.expires_at)>Date.parse(e.at));
   if(batch!==undefined)need(batch===e.at);batch=e.at;
  }
 }
 async function confirmed(b,v,epoch){
  try{
   const x=bindings.get(b);need(x&&x.payload&&epoch===b.epoch);const snapshot=copy(v),expected=copy(x.view),s=expected.state,trainer=b.role==='trainer',rejecting=['reject','block'].includes(b.action);
   context(x.view,b.action,b.epoch);expected.version++;s.revision++;
   if(rejecting){s.review=null;s.status='rejected';s.reason=trainer?'no_review':b.action;}
   else{s.review[b.action==='confirm'?'member':'trainer']=true;s.status=b.action==='approve'?'approved':s.route==='A'?'trainer_pending':'confirmed';}
   if(!trainer){
    s.audit.push({revision:s.revision,action:b.action,role:'member',source:s.sourceHash,plan:s.active.version});
    s.editorOptions=options(s);await notices(x.view.notices,snapshot.notices,s,b.action,x.payload);expected.notices=copy(snapshot.notices);
   }
   need(same(snapshot,expected)&&same(v,snapshot));return true;
  }catch{return false;}
 }
 function scope(before,after,b){
  try{
   need(bindings.has(b)&&Array.isArray(before)&&Array.isArray(after)&&before.length===after.length&&before.length>0);
   need(new Set(before.map(v=>v.workspace)).size===before.length&&new Set(after.map(v=>v.workspace)).size===after.length);
   need(before.some(v=>same(v,bindings.get(b).view)));
   for(const old of before){const next=after.find(v=>v.workspace===old.workspace);need(next&&old.actor===b.actor&&next.actor===old.actor&&next.role===old.role);
    if(old.workspace!==b.workspace)need(same(old,next));
   }return true;
  }catch{return false;}
 }
 return {actions,binding,current,request,confirmed,scope,noticeKey:key};
});
