'use strict';
// Youri AI slice 1 sidecar for the loopback candidate (process memory only).
// Proposal pattern mirrors the existing review flow: a proposal is bound to
// actor, workspace, domain version and source hash; the member must make an
// explicit decision (confirm/decline) with an idempotent request id; a changed
// version makes the proposal stale. A confirmed proposal is a ONE-DAY session
// choice. It never edits the accepted plan, records, history or approvals.
const L=require('./little_time.cjs'),G=require('./entitlement.cjs'),F=require('./fixtures.cjs'),P=require('./provider.cjs');
const exact=(x,n)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...n].sort().join('|');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const LANG=['nl','en','de'];
const AVATAR='/youri-ai-avatar.webp';
const OPS=Object.freeze(['youri_little_time_read','youri_little_time_propose','youri_little_time_decide']);

// The loopback candidate is synchronous and offline: it always serves the
// deterministic texts (P.deterministicExplanation). P.explain() is the async
// seam for a future server-side provider and is not called here.
function create(model,{entitlementFor=F.entitlementFor}={}){
 const provider=P.deterministic;
 const proposals=new Map(),receipts=new Map();
 function bind(account,body){
  if(!model.accounts.includes(account))throw Error('login_required');
  if(!exact(body,['workspace','version','operation','input']))throw Error('fixture_request');
  const v=model.views(account).find(x=>x.workspace===body.workspace);
  if(!v||v.version!==body.version)throw Error('version_conflict');
  const e=entitlementFor(account,v);
  const gate=G.gate({view:v,envelope:e?.envelope??null,expected:e?.expected??null,now:Number.isSafeInteger(v.state?.clock)?v.state.clock:NaN});
  return {v,gate};
 }
 function sessions(v){
  const out=[];
  if(v.state?.route==='B')(v.state.active?.training?.sessions||[]).forEach((_,i)=>{
   try{const w=L.fromRouteBSession(v.state,i);out.push({key:'plan:'+i,source:'plan',workout:w});}catch{/* untrusted source: not offered */}
  });
  out.push({key:'demo',source:'synthetic_demo',workout:F.DEMO_WORKOUT});
  return out;
 }
 const equipmentOf=w=>[...new Set(w.exercises.map(e=>e.equipment).filter(x=>x!==null))].sort();
 function publicProposal(p){return p?structuredClone({id:p.id,status:p.status,session:p.session,source:p.source,title:p.title,
  minutes:p.options.minutes,equipment:p.options.equipment,result:p.result,explanation:p.explanation,
  plan_changed:false,applies_to:'today_only',version:p.version}):null;}
 function current(v){
  const p=proposals.get(v.actor);
  if(!p||p.workspace!==v.workspace)return null;
  if(p.status==='pending'&&p.version!==v.version)p.status='stale';
  return p;
 }
 function read(account,body){
  if(!OPS.includes(body?.operation))throw Error('fixture_scope');
  const {v,gate}=bind(account,body),lang=LANG[['nl','en','de'].indexOf(v.state?.preferences?.language)]||'nl';
  const base={synthetic_only:true,avatar:AVATAR,gate,provider:{kind:provider.kind,external_ai:false},automatic_apply:false};
  if(body.operation==='youri_little_time_read'){
   if(!exact(body.input,[]))throw Error('fixture_request');
   if(gate.status!=='available')return {...base,sessions:[],minute_options:[],proposal:null};
   return {...base,minute_options:[...L.MINUTE_OPTIONS],
    sessions:sessions(v).map(s=>({key:s.key,source:s.source,title:s.workout.title,planned_minutes:Math.ceil(L.totalSeconds(s.workout,s.workout.exercises)/60),exercises:s.workout.exercises.length,equipment:equipmentOf(s.workout)})),
    proposal:publicProposal(current(v))};
  }
  if(gate.status!=='available')throw Error('youri_locked');
  if(body.operation==='youri_little_time_propose'){
   if(!exact(body.input,['session','minutes','equipment','language'])||!LANG.includes(body.input.language))throw Error('fixture_request');
   const s=sessions(v).find(x=>x.key===body.input.session);if(!s)throw Error('fixture_request');
   const options={minutes:body.input.minutes,equipment:body.input.equipment};
   const result=L.shorten(s.workout,options,body.input.language);
   const explanation=result.status==='proposal'?P.deterministicExplanation(result):null;
   const id=L.hash({actor:v.actor,workspace:v.workspace,version:v.version,session:s.key,options,input:result.input_hash,language:body.input.language});
   const old=proposals.get(v.actor);
   if(old&&old.status==='pending'&&old.id!==id)old.status='superseded';
   const p=old&&old.id===id&&old.status==='pending'?old:{id,actor:v.actor,workspace:v.workspace,version:v.version,session:s.key,source:s.source,
    title:s.workout.title,options,result,explanation,status:result.status==='proposal'?'pending':'informational',decisions:[]};
   proposals.set(v.actor,p);
   return {...base,proposal:publicProposal(p)};
  }
  // youri_little_time_decide
  if(!exact(body.input,['proposal','decision','requestId'])||!['confirm','decline'].includes(body.input.decision)||!uuid(body.input.requestId)||typeof body.input.proposal!=='string')throw Error('fixture_request');
  const key=v.actor+':'+body.input.requestId,raw=JSON.stringify(body.input),prior=receipts.get(key);
  if(prior){if(prior!==raw)throw Error('duplicate_conflict');return {...base,proposal:publicProposal(proposals.get(v.actor)),idempotent:true};}
  const p=current(v);
  if(!p||p.id!==body.input.proposal)throw Error('fixture_request');
  if(p.status==='stale')throw Error('version_conflict');
  if(p.status!=='pending')throw Error('fixture_request');
  p.status=body.input.decision==='confirm'?'confirmed':'declined';
  p.decisions.push({decision:body.input.decision,request_id:body.input.requestId,version:v.version});
  receipts.set(key,raw);
  return {...base,proposal:publicProposal(p),idempotent:false};
 }
 return {read,OPS};
}
const instances=new WeakMap();
// Lazily one sidecar per candidate model, so the existing server needs no new state.
function forModel(model){if(!instances.has(model))instances.set(model,create(model));return instances.get(model);}
module.exports=Object.freeze({create,forModel,OPS,AVATAR});
