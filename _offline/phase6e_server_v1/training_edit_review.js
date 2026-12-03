/* Local review/readback binding only. No transport, persistence or authorization. */
(function(root){'use strict';
const T=typeof module==='object'?require('../../training-rules-demo/model.js'):root.FMZ16Model;
const cryptoAPI=typeof module==='object'?require('node:crypto').webcrypto:root.crypto;
const clone=structuredClone,bindings=new WeakMap(),int=Number.isSafeInteger;
const canonical=x=>JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?
 x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])));
const same=(a,b)=>canonical(a)===canonical(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),keys.slice().sort());
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function bound(ok){if(!ok)throw Error('training_review_unbound');}
function context(view,epoch){
 const s=view?.state;
 bound(T&&['catalog','intake','validatePlan','selectRule','eligible','historical','seconds'].every(k=>typeof T[k]==='function'));
 bound(int(epoch)&&epoch>=0&&view?.role==='member'&&view.capabilities?.full_day21===false&&!view.capabilities.registration12&&
  typeof view.actor==='string'&&view.actor.length>0&&typeof view.workspace==='string'&&view.workspace.length>0&&
  int(view.version)&&view.version>=0&&s?.revision===view.version&&s.route==='B'&&s.consent===true&&s.healthLatch===false&&
  hex(s.sourceHash)&&int(s.sourceRevision)&&int(s.sourceGeneration)&&Number.isFinite(s.clock)&&
  Array.isArray(s.history)&&Array.isArray(s.records)&&Array.isArray(s.audit)&&Array.isArray(s.notices));
 const c=s.pair.training.fixture.catalog,i=s.pair.training.fixture.intake,p=s.review?.target||s.active;
 bound([s.pair.link.expires,s.pair.training.expires,s.pair.nutrition.expires,s.recovery.sources.expires]
  .every(x=>Number.isFinite(x)&&x>s.clock));
 T.catalog(c,s.clock);T.intake(i,c,s.clock);T.validatePlan(p.training,i,c);
 if(s.review)bound(s.review.base===s.active.version&&s.review.source===s.sourceHash&&s.review.sourceRevision===s.sourceRevision);
 return {s,c,i,p};
}
function binding(view,selection,epoch){
 try{
  const {s,c,i,p}=context(view,epoch);
  bound(exact(selection,selection?.domain==='training_session'?['domain','session']:['domain','session','index']));
  bound(['training_session','training_exercise'].includes(selection.domain)&&int(selection.session)&&selection.session>=0);
  const session=p.training.sessions[selection.session];bound(session);
  const detail={selection:clone(selection),epoch,actor:view.actor,workspace:view.workspace,version:view.version,
   source:s.sourceHash,sourceRevision:s.sourceRevision,sourceGeneration:s.sourceGeneration,
   catalog:{id:c.id,version:c.version},day:session.day,days:clone(i.days),seconds:session.seconds,budget:p.training.budget};
  if(selection.domain==='training_exercise'){
   bound(int(selection.index)&&selection.index>=0);
   const row=session.exercises[selection.index];bound(row);
   const rule=T.selectRule(c,i,row.role),choices=T.eligible(c,i,rule);
   detail.row=clone(row);detail.choices=clone(choices);detail.rule=clone(rule);
   detail.effort={rir:i.rir,rpe:i.rpe};
  }
  const token=freeze(detail);
  bindings.set(token,{view:clone(view),selection:clone(selection),epoch});return token;
 }catch{return null;}
}
function current(token,view,epoch){
 try{const b=bindings.get(token);bound(b);context(view,epoch);
  return epoch===b.epoch&&view.actor===b.view.actor&&view.workspace===b.view.workspace&&
   view.version===b.view.version&&same(view.capabilities,b.view.capabilities)&&same(view.state,b.view.state);
 }catch{return false;}
}
function number(value,nullable){
 if(nullable&&(value===null||typeof value==='string'&&value.trim()===''))return null;
 bound((typeof value==='string'&&value.trim()!=='')||typeof value==='number');
 const n=Number(value);bound(int(n));return n;
}
function target(b,data){
 const {c,i,p}=context(b.view,b.epoch),sel=b.selection;
 bound(exact(data,['domain','value'])&&data.domain===sel.domain&&data.value?.session===sel.session);
 const result=clone(p),session=result.training.sessions[sel.session],d=data.value;
 if(data.domain==='training_session'){
  bound(exact(d,['session','day'])&&typeof d.day==='string');session.day=d.day;
 }else{
  bound(exact(d,['session','index','exercise','sets','reps','rest','rir','rpe'])&&d.index===sel.index);
  const row=session.exercises[sel.index],rule=T.selectRule(c,i,row.role),option=T.eligible(c,i,rule).find(x=>x.id===d.exercise);
  bound(option);
  // Same assignments as domain.cjs edit; all bounds, history and derived row
  // timing come from the frozen model, not a second training policy.
  Object.assign(row,{exercise:d.exercise,type:option.type,sets:d.sets,reps:d.reps,rest:d.rest,
   rir:d.rir,rpe:d.rpe,history:T.historical(i,d.exercise)});
  row.seconds=T.seconds(row,rule);
  session.seconds=c.overhead_seconds+session.exercises.reduce((n,e)=>n+e.seconds,0);
 }
 T.validatePlan(result.training,i,c);return result;
}
function input(token,raw){
 try{
  const b=bindings.get(token);bound(b);const s=b.selection;let value;
  if(s.domain==='training_session'){
   bound(exact(raw,['day']));value={session:s.session,day:raw.day};
  }else{
   bound(exact(raw,['exercise','sets','reps','rest','rir','rpe']));
   value={session:s.session,index:s.index,exercise:raw.exercise,sets:number(raw.sets,false),
    reps:number(raw.reps,false),rest:number(raw.rest,false),rir:number(raw.rir,true),rpe:number(raw.rpe,true)};
  }
  const data={domain:s.domain,value};target(b,data);return data;
 }catch{return null;}
}
function changed(token,data){
 try{const b=bindings.get(token);bound(b);return !same(target(b,data),(b.view.state.review?.target||b.view.state.active));}
 catch{return null;}
}
async function hash(value){
 bound(cryptoAPI?.subtle&&typeof TextEncoder==='function');
 const bytes=await cryptoAPI.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
async function confirmed(token,view,epoch,data){
 try{
  // Copy before awaiting: callers still recheck their live session epoch before
  // updating UI. This function validates this snapshot, not future UI state.
  const b=bindings.get(token);bound(b);view=clone(view);data=clone(data);
  const {s}=context(view,epoch),o=b.view.state,expected=target(b,data);
  bound(epoch===b.epoch&&view.actor===b.view.actor&&view.workspace===b.view.workspace&&
   same(view.capabilities,b.view.capabilities)&&view.version===b.view.version+1&&
   s.revision===o.revision+1&&s.sourceRevision===o.sourceRevision+1&&s.sourceGeneration===o.sourceGeneration);
  // domain.view adds the per-record source field. Validate and remove only that
  // derived field to reproduce the actual invalidate() source tuple.
  const records=[];
  for(const record of o.records){
   const {source,...stored}=record;
   bound(source===await hash({planned:stored.planned,planVersion:stored.planVersion,unit:stored.unit}));
   records.push(stored);
  }
  const source=await hash({pair:o.pair,recovery:o.recovery,records,health:o.healthLatch});
  bound(s.sourceHash===source);
  const c=o.pair.training.fixture.catalog,n=o.pair.nutrition.fixture.catalog;
  const review={target:expected,base:o.active.version,source,sourceRevision:s.sourceRevision,kind:data.domain,
   rule:{training:c.id,trainingVersion:c.version,nutrition:n.id,nutritionVersion:n.version},
   restores:null,member:false,trainer:false};
  bound(same(s.review,review)&&s.proposal===null&&s.member===false&&s.trainer===false&&s.comparison===null&&
   same(s.facts,[])&&s.status==='pending'&&s.reason===data.domain);
  bound(same(s.notices,o.notices.map(n=>n.status==='current'?{...n,status:'superseded'}:n)));
  bound(same(s.audit,[...o.audit,{revision:s.revision,action:'edit',role:'member',source,plan:o.active.version}]));
  const allowed=new Set(['revision','audit','sourceRevision','sourceHash','review','proposal','member','trainer',
   'comparison','facts','notices','status','reason','progress','unresolvedComparisons','editorOptions','comparisonExample']);
  for(const key of new Set([...Object.keys(o),...Object.keys(s)]))
   bound(allowed.has(key)||(Object.hasOwn(o,key)===Object.hasOwn(s,key)&&same(o[key],s[key])));
  return true;
 }catch{return false;}
}
const api=Object.freeze({binding,current,input,changed,confirmed});
if(typeof module==='object')module.exports=api;else root.FMZTrainingEditReview=api;
})(globalThis);
