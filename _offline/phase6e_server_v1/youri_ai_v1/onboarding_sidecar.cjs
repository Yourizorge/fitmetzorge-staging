'use strict';
// Youri AI onboarding sidecar (claude/youri-intake). STATELESS: it reads the
// member's own server-selected view and returns deterministic proposals. It never
// writes. Saving goes through the EXISTING domain actions (`intake`, `build`,
// `confirm`, `apply`) via /api/action, so the durable app persists answers,
// proposal and activated plan in PostgreSQL through the original Store.
//
// Access: the intake and the standard catalog plan are for every member. The
// Youri coaching texts and the "Samen met Youri" adjustments need a verified
// synthetic AI entitlement (existing gate). Unknown is locked, never granted.
const O=require('./onboarding.cjs'),G=require('./entitlement.cjs'),F=require('./fixtures.cjs');
const A=require('../parallel_access_v1/adapter.cjs');
const exact=(x,n)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...n].sort().join('|');
const LANG=['nl','en','de'];
const OPS=Object.freeze(['youri_onboarding_read','youri_onboarding_propose','youri_onboarding_adjust']);
// Explicit synthetic "fresh sign-up" accounts. The candidate seeds every workspace
// with a starter plan, so a new account cannot be inferred from state alone; a
// real sign-up would set this marker when the account is created (owner question).
const ONBOARDING_ACCOUNTS=Object.freeze(['member3','member4']);

function access(view,e){
 const now=Number.isSafeInteger(view?.state?.clock)?view.state.clock:NaN;
 const gate=G.gate({view,envelope:e?.envelope??null,expected:e?.expected??null,now});
 const projected=A.project({envelope:e?.envelope??null,expected:e?.expected??null,now,preferences:null});
 const tier=projected.status==='PROJECTED_SYNTHETIC'?projected.tier:null;
 // Free/Pro see the trial offer; unknown sees the locked explanation, no offer.
 return {ai:gate.status==='available',tier,reason:gate.reason,gate_status:gate.status,
  offer:gate.status!=='available'&&(tier==='free'||tier==='pro')?{kind:'trial_30_days',creates_trial:false,payment:false}:null,
  trial:gate.trial||null};
}

// isNewAccount: the front decides which accounts are fresh sign-ups (online: every real member).
function create(model,{entitlementFor=F.entitlementFor,accountName=account=>account,isNewAccount=null}={}){
 function bind(account,body){
  if(!model.accounts.includes(account))throw Error('login_required');
  if(!exact(body,['workspace','version','operation','input']))throw Error('fixture_request');
  const v=model.views(account).find(x=>x.workspace===body.workspace);
  if(!v||v.version!==body.version)throw Error('version_conflict');
  const name=accountName(account);
  return {v,name,eligible:isNewAccount?isNewAccount(account)===true:ONBOARDING_ACCOUNTS.includes(name)};
 }
 function read(account,body){
  if(!OPS.includes(body?.operation))throw Error('fixture_scope');
  const {v,name,eligible}=bind(account,body);
  const acc=access(v,name?entitlementFor(name,v):null);
  const base={synthetic_only:true,avatar:'/youri-ai-avatar.webp',automatic_apply:false,external_ai:false,access:acc};
  const phase=eligible?O.phase(v):'not_new_account';
  if(body.operation==='youri_onboarding_read'){
   if(!exact(body.input,[]))throw Error('fixture_request');
   let options=null;try{if(eligible&&['intake','intake_saved'].includes(phase))options=O.options(v.state);}catch{options=null;}
   const review=v.state?.review;
   return {...base,eligible,phase,options,answers:O.blankAnswers(),
    review:review?{kind:review.kind,member:review.member===true,plan_hash:review.target?.training?require('../domain.cjs').hash(review.target.training):null}:null};
  }
  if(!eligible||!['intake','intake_saved','proposal_saved'].includes(phase))throw Error('fixture_scope');
  if(body.operation==='youri_onboarding_propose'){
   if(!exact(body.input,['answers','language'])||!LANG.includes(body.input.language))throw Error('fixture_request');
   const proposal=O.propose(v.state,body.input.answers,body.input.language,{ai:acc.ai});
   const chips=acc.ai&&proposal.status==='proposal'?O.chips(v.state,body.input.answers,body.input.language):[];
   return {...base,proposal,chips};
  }
  // youri_onboarding_adjust: AI entitlement only, enforced here (not only in the UI).
  if(!exact(body.input,['answers','chip','language'])||!LANG.includes(body.input.language))throw Error('fixture_request');
  if(!acc.ai)throw Error('youri_locked');
  const result=O.adjust(v.state,body.input.answers,body.input.chip,body.input.language,{ai:true});
  const chips=result.proposal.status==='proposal'?O.chips(v.state,result.answers,body.input.language):[];
  return {...base,...result,chips};
 }
 return {read,OPS};
}
const instances=new WeakMap();
function forModel(model){if(!instances.has(model))instances.set(model,create(model));return instances.get(model);}
module.exports=Object.freeze({create,forModel,OPS,ONBOARDING_ACCOUNTS,access});
