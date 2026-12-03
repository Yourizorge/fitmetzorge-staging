/* Exact local restore proposal binding. No transport or server authority. */
(function(root){'use strict';
const T=typeof module==='object'?require('../../training-rules-demo/model.js'):root.FMZ16Model;
const bindings=new WeakMap(),clone=structuredClone,int=Number.isSafeInteger;
// Exact structural equality, including property presence. The pure domain view
// can contain an undefined optional display ID before HTTP serialization; never
// silently erase that property or equate it with a missing/null value.
function same(a,b){
 if(Object.is(a,b))return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)){if(a.length!==b.length)return false;}
 else if(Object.prototype.toString.call(a)!=='[object Object]'||Object.prototype.toString.call(b)!=='[object Object]')return false;
 const left=Object.keys(a).sort(),right=Object.keys(b).sort();
 return left.length===right.length&&left.every((k,i)=>k===right[i]&&same(a[k],b[k]));
}
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),keys.slice().sort());
const requireBound=x=>{if(!x)throw Error('restore_review_unbound');};
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function context(view,version,epoch){
 const s=view?.state;
 requireBound(int(epoch)&&epoch>=0&&view?.role==='member'&&view.capabilities?.full_day21===false&&!view.capabilities.registration12&&
  typeof view.actor==='string'&&!!view.actor&&typeof view.workspace==='string'&&!!view.workspace&&int(view.version)&&view.version>=0&&s?.revision===view.version&&
  ['A','B'].includes(s.route)&&s.consent===true&&s.healthLatch===false&&hex(s.sourceHash)&&int(s.sourceRevision)&&int(s.sourceGeneration)&&Number.isFinite(s.clock)&&
  Array.isArray(s.history)&&Array.isArray(s.audit)&&Array.isArray(s.records)&&int(s.active?.version)&&int(version)&&version>0&&version!==s.active.version);
 requireBound([s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires,s.recovery?.sources?.expires].every(x=>Number.isFinite(x)&&x>s.clock));
 requireBound(s.history.every(p=>int(p?.version)&&p.version>0)&&new Set(s.history.map(p=>p.version)).size===s.history.length&&s.history.some(p=>p.version===s.active.version));
 const prior=s.history.find(p=>p.version===version);
 requireBound(prior&&prior.sourceGeneration===s.sourceGeneration&&prior.training&&prior.nutrition&&prior.cadence&&s.active.cadence);
 if(prior.sources)requireBound(same(prior.sources.pair,s.pair));
 if(s.route==='A')requireBound(same({training:prior.training,nutrition:prior.nutrition},{training:s.history[0].training,nutrition:s.history[0].nutrition}));
 else{
  // Existing browser-loaded frozen validator, also used by the training helper.
  requireBound(T&&['catalog','intake','validatePlan','selectRule','eligible'].every(k=>typeof T[k]==='function'));
  const f=s.pair.training.fixture;T.catalog(f.catalog,s.clock);T.intake(f.intake,f.catalog,s.clock);T.validatePlan(prior.training,f.intake,f.catalog);
 }
 if(!same(prior.cadence,s.active.cadence)){
  const q=s.recovery.rule;
  requireBound(q?.status==='active'&&Number.isFinite(q.at)&&q.at<=s.clock&&Number.isFinite(q.expires)&&q.expires>s.clock&&
   prior.cadence.option===q.option&&Array.isArray(s.recovery.agenda?.allowedTimes)&&s.recovery.agenda.allowedTimes.includes(prior.cadence.at));
 }
 return {s,prior};
}
function binding(view,version,epoch){
 try{
  const {s,prior}=context(view,version,epoch);
  const token=freeze({actor:view.actor,workspace:view.workspace,version:view.version,epoch,selectedVersion:version,source:s.sourceHash,sourceRevision:s.sourceRevision,sourceGeneration:s.sourceGeneration,
   active:clone(s.active),prior:clone(prior),route:s.route,replacesReview:!!s.review});
  bindings.set(token,{view:clone(view),version,epoch});return token;
 }catch{return null;}
}
function current(token,view,epoch){
 try{const b=bindings.get(token);requireBound(b);context(view,b.version,epoch);return epoch===b.epoch&&view.actor===b.view.actor&&view.workspace===b.view.workspace&&view.version===b.view.version&&same(view.capabilities,b.view.capabilities)&&same(view.state,b.view.state);}
 catch{return false;}
}
function input(token){const b=bindings.get(token);return b?{version:b.version}:null;}
function expectedReview(s,prior){return {target:clone(prior),base:s.active.version,source:s.sourceHash,sourceRevision:s.sourceRevision,kind:'restore',rule:{restores:prior.version},restores:prior.version,member:false,trainer:false};}
function changed(token){
 try{const b=bindings.get(token);requireBound(b);const {s,prior}=context(b.view,b.version,b.epoch),existing=s.review;
 // Do not replace the same already reviewed restore, including its confirmations.
 return !(existing?.kind==='restore'&&existing.restores===b.version&&existing.base===s.active.version&&existing.source===s.sourceHash&&existing.sourceRevision===s.sourceRevision&&same(existing.target,prior)&&same(existing.rule,{restores:b.version}));
 }catch{return null;}
}
function editorOptions(s,prior){
 if(s.route!=='B')return {training:[],nutrition:[],reason:'trainer_source_required'};
 const f=s.pair.training.fixture;
 return {training:prior.training.sessions.map(w=>w.exercises.map(e=>{const rule=T.selectRule(f.catalog,f.intake,e.role);return {rule:rule.id,version:f.catalog.version,choices:T.eligible(f.catalog,f.intake,rule).map(x=>({id:x.id,name:x.label||x.id}))};})),
  nutrition:prior.nutrition.meals.map(m=>m.items.map(i=>({id:i.food,version:i.foodVersion,bounds:i.bounds}))),reason:null};
}
function confirmed(token,view,epoch,data){
 try{
  const b=bindings.get(token);requireBound(b&&exact(data,['version'])&&data.version===b.version);
  const {s:o,prior}=context(b.view,b.version,b.epoch),s=view?.state;
  requireBound(epoch===b.epoch&&view?.actor===b.view.actor&&view.workspace===b.view.workspace&&view.role==='member'&&same(view.capabilities,b.view.capabilities)&&view.version===b.view.version+1&&s?.revision===o.revision+1&&s.consent===true);
  requireBound(same(s.review,expectedReview(o,prior))&&s.status==='pending'&&s.reason==='restore');
  requireBound(same(s.audit,[...o.audit,{revision:s.revision,action:'restore',role:'member',source:o.sourceHash,plan:o.active.version}]));
  // restore/offer does NOT invalidate(), advance source revisions, apply a plan,
  // clear records/comparison, or rewrite old history. Only this derived editor
  // projection may change alongside review, status, revision and audit.
  requireBound(same(s.editorOptions,editorOptions(o,prior)));
  const allowed=new Set(['review','status','reason','revision','audit','editorOptions']);
  for(const key of new Set([...Object.keys(o),...Object.keys(s)]))requireBound(allowed.has(key)||(Object.hasOwn(o,key)===Object.hasOwn(s,key)&&same(o[key],s[key])));
  return true;
 }catch{return false;}
}
const api=Object.freeze({binding,current,input,changed,confirmed});
if(typeof module==='object')module.exports=api;else root.FMZRestoreReview=api;
})(globalThis);
