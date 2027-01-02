'use strict';
// growth_v1 service (LOCAL durable app): server-timestamped training log, loyalty
// discount ("loyaliteitskorting") and invite-a-friend rewards. Rewards reach the
// member through billing_v1 (credit, period extension, referral grant).
// Spec: docs/superpowers/specs/2026-12-17-groei-trouwkorting-vrienden-design.md
const R=require('./rules.cjs'),S=require('./store.cjs');
const DAY=R.DAY,REFERRAL_MS=30*DAY,REFERRAL_DAYS=14,INVITER_PER_MONTH=2,NEWS_MS=14*DAY;
const INTAKE_DONE=new Set(['intake_saved','proposal_saved','confirmed','active']);
const MEMBER_OPS=['growth_read','growth_code_enter'],OWNER_OPS=['growth_owner_overview','growth_owner_revoke'];
const OPS=Object.freeze([...MEMBER_OPS,...OWNER_OPS]);
const isActor=x=>typeof x==='string'&&S.KEY.test(x)&&x!==S.OWNER_DOC;

function create({store,billing,phaseFor=()=>null,ownerActor,nameFor=()=>null,now=()=>Date.now(),randomBytes=require('node:crypto').randomBytes}){
 // Load, build mutations (or null), apply; retried on a revision conflict.
 async function change(key,build){
  for(let i=0;i<4;i++){
   const doc=await store.load(key),muts=await build(doc);
   if(!muts||!muts.length)return doc;
   try{await store.apply(key,doc.revision,muts);return await store.load(key);}catch(e){if(e.message!=='store_conflict')throw e;}
  }
  throw Error('store_conflict');
 }
 async function ensureCode(actor){
  const doc=await store.load(actor);if(doc.code)return doc.code;
  for(let i=0;i<10;i++){
   const code=R.newCode(randomBytes(6));
   try{await change(S.OWNER_DOC,o=>o.codes[code]?(o.codes[code]===actor?null:(()=>{throw Error('taken');})()):[{op:'code_index',code,actor}]);}
   catch(e){if(e.message==='taken'||e.message==='store_conflict')continue;throw e;}
   const after=await change(actor,d=>d.code?null:[{op:'code_put',code}]);
   return after.code;
  }
  throw Error('store_unavailable');
 }
 // Invite reward: AI monthly payer -> 50% credit, AI yearly -> 14 days longer, else 14 days Youri AI.
 async function referralForm(actor){
  const p=await billing.payingFor(actor);
  if(p?.store)return {form:'grant',cents:null,days:REFERRAL_DAYS};
  if(p&&p.plan==='ai'&&p.interval==='month')return {form:'credit',cents:Math.round(R.rewardFor({percent:50,plan:'ai',interval:'month'}).cents),days:null};
  if(p&&p.plan==='ai'&&p.interval==='year')return {form:'extend',cents:null,days:REFERRAL_DAYS};
  return {form:'grant',cents:null,days:REFERRAL_DAYS};
 }
 const rec=(id,kind,f,at,extra={})=>({id,kind,step:null,percent:null,form:f.form,cents:f.cents,days:f.days,status:'earned',at,used_at:null,friend:null,...extra});

 // Qualified = intake done and a training on a day inside the 30 days after the code,
 // so a late check (hourly tick, restart) never turns a qualified friend invalid.
 async function checkReferral(friend){
  const doc=await store.load(friend);
  if(doc.referral?.status==='valid')return inviterReward(friend,doc);
  if(doc.referral?.status!=='pending')return;
  const t=now(),lastDay=R.amsDay(doc.invited_at+REFERRAL_MS);
  const trained=doc.days.some(d=>d>=R.amsDay(doc.invited_at)&&d<=lastDay);
  if(!(INTAKE_DONE.has(phaseFor(friend))&&trained)){
   if(t-doc.invited_at>REFERRAL_MS)await change(friend,d=>d.referral?.status==='pending'?[{op:'referral_status',status:'invalid',at:t}]:null);
   return;
  }
  const ff=await referralForm(friend);
  const done=await change(friend,d=>d.referral?.status!=='pending'?null:[{op:'referral_status',status:'valid',at:t},
   ...(d.rewards.some(x=>x.id==='ref-f')?[]:[{op:'reward_put',record:rec('ref-f','referral_friend',ff,t)}])]);
  if(done.referral?.status==='valid')await inviterReward(friend,done);
 }
 // Separate write, so the hourly tick retries it until it is there (or the month is full).
 // The month of the friend's qualifying moment decides the 2-per-month limit.
 async function inviterReward(friend,doc){
  const inviter=doc.invited_by,at=doc.referral.at,month=R.amsDay(at).slice(0,7),id='ref-i-'+friend;
  if((await store.load(inviter)).rewards.some(x=>x.id===id))return;
  const fi=await referralForm(inviter);
  await change(inviter,d=>{
   if(d.rewards.some(x=>x.id===id))return null;
   if(d.rewards.filter(x=>x.kind==='referral_inviter'&&R.amsDay(x.at).slice(0,7)===month).length>=INVITER_PER_MONTH)return null;
   return [{op:'reward_put',record:rec(id,'referral_inviter',fi,at,{friend})}];
  });
 }

 // day: a workout filled in afterwards, at most 7 days back; anything else counts as today.
 async function record(actor,{sets,day:on=null}){
  if(!isActor(actor)||!Number.isSafeInteger(sets)||sets<3)return {ok:false,code:'not_counted'};
  const day=typeof on==='string'&&on<R.amsDay(now())&&on>=R.amsDay(now()-7*86400000)?on:R.amsDay(now());
  await change(actor,d=>d.days.includes(day)?null:[{op:'day_add',day}]);
  await checkReferral(actor);
  return {ok:true};
 }

 async function unrecord(actor,{day}){
  if(!isActor(actor)||typeof day!=='string')return {ok:false,code:'not_counted'};
  await change(actor,d=>d.days.includes(day)?[{op:'day_remove',day}]:null);
  return {ok:true};
 }

 async function loyaltyOf(actor,doc){
  const {firstPaid,spans,now:t}=await billing.spansFor(actor);
  const tm=R.trainingMonths(doc.days,spans,firstPaid,t),nx=R.next(tm.counted),p=await billing.payingFor(actor);
  return {counted:tm.counted,current:tm.current,next:nx?{...nx,left:nx.step-tm.counted,days:p?.store||billing.betalen==='winkels'?R.STORE_DAYS[nx.percent]:null}:null,paying:!!p,plan:p?.plan??null,interval:p?.interval??null};
 }

 async function read(actor){
  const code=await ensureCode(actor),doc=await store.load(actor),t=now();
  const rewards=doc.rewards.map(r=>({id:r.id,kind:r.kind,step:r.step,percent:r.percent,form:r.form,cents:r.cents,days:r.days,status:r.status,at:r.at,used_at:r.used_at}));
  return {ok:true,code,loyalty:await loyaltyOf(actor,doc),
   referral:{status:doc.referral?.status??null,canEnter:!doc.invited_by&&await billing.isNewAccount(actor)},
   rewards,news:rewards.filter(r=>r.status==='used'&&t-r.used_at<NEWS_MS)};
 }

 async function codeEnter(actor,raw){
  const code=String(raw??'').trim().toUpperCase();
  if(!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code))return {ok:false,code:'code_unknown'};
  const by=(await store.load(S.OWNER_DOC)).codes[code];
  if(!by)return {ok:false,code:'code_unknown'};
  if(by===actor)return {ok:false,code:'code_own'};
  const doc=await store.load(actor);
  if(doc.invited_by||!(await billing.isNewAccount(actor)))return {ok:false,code:'code_not_new'};
  const t=now();
  await change(actor,d=>d.invited_by?(()=>{throw Error('code_not_new');})():[{op:'invite_put',by,at:t},{op:'referral_status',status:'pending',at:t}]);
  await checkReferral(actor);
  return {ok:true};
 }

 async function overview(){
  const rows=[];
  for(const {key,doc} of await store.list())for(const r of doc.rewards)rows.push({actor:key,name:nameFor(key)||'Lid '+key.slice(-4),...r});
  return {ok:true,rewards:rows.sort((a,b)=>b.at-a.at)};
 }
 async function revoke(actor,id){
  if(!isActor(actor)||typeof id!=='string')return {ok:false,code:'request_invalid'};
  const doc=await store.load(actor),r=doc.rewards.find(x=>x.id===id);
  if(!r)return {ok:false,code:'not_found'};
  if(r.status!=='earned')return {ok:false,code:'reward_used'};
  try{await change(actor,d=>d.rewards.find(x=>x.id===id)?.status==='earned'?[{op:'reward_revoke',id,at:now()}]:(()=>{throw Error('reward_used');})());}
  catch(e){return {ok:false,code:e.message==='reward_used'?'reward_used':'store_unavailable'};}
  return {ok:true};
 }

 // Hourly: earn loyalty steps, expire/qualify invites, hand earned rewards to billing.
 async function tick(){
  for(const {key:actor} of await store.list()){
   try{
    let doc=await store.load(actor);
    const p=await billing.payingFor(actor);
    if(p){
     const l=await loyaltyOf(actor,doc),t=now();
     const add=R.steps(l.counted).filter(s=>!doc.rewards.some(r=>r.id==='loy-'+s.step));
     if(add.length)doc=await change(actor,d=>{
      const muts=add.filter(s=>!d.rewards.some(r=>r.id==='loy-'+s.step)).map(s=>{const f=R.rewardFor({percent:s.percent,plan:p.plan,interval:p.interval,store:p.store===true});
       return {op:'reward_put',record:rec('loy-'+s.step,'loyalty',{form:f.kind,cents:f.cents??null,days:f.days??null},t,{step:s.step,percent:s.percent})};});
      return muts.length?muts:null;});
    }
    if(doc.referral?.status==='pending'||doc.referral?.status==='valid')await checkReferral(actor);
    doc=await store.load(actor);
    for(const r of doc.rewards.filter(x=>x.status==='earned')){
     const out=await billing.reward(actor,{id:actor.slice(-12)+'-'+r.id,form:r.form,cents:r.cents,days:r.days,source:r.kind==='loyalty'?'loyalty':'referral'});
     if(out.ok)await change(actor,d=>d.rewards.find(x=>x.id===r.id)?.status==='earned'?[{op:'reward_used',id:r.id,at:now()}]:null);
    }
   }catch{} // one member never stops the others; next tick retries
  }
 }

 async function simShift(ms){
  for(const {key} of await store.list())await change(key,()=>[{op:'sim_shift',ms}]);
 }

 async function handle(actor,body){
  const op=body?.operation;
  try{
   if(op==='growth_read')return await read(actor);
   if(op==='growth_code_enter')return await codeEnter(actor,body.code);
   if(OWNER_OPS.includes(op)){
    if(actor!==ownerActor)return {ok:false,code:'owner_only'};
    if(op==='growth_owner_overview')return await overview();
    return await revoke(body.actor,body.id);
   }
   return {ok:false,code:'request_invalid'};
  }catch(e){return {ok:false,code:['code_not_new'].includes(e.message)?e.message:'store_unavailable'};}
 }
 // achieve_v1: training days, counted training months and rewards given (no side effects).
 async function summary(actor){
  const doc=await store.load(actor),l=await loyaltyOf(actor,doc);
  return {days:[...doc.days],monthsCounted:l.counted,rewardsUsed:doc.rewards.filter(r=>r.status==='used').map(r=>({id:r.id,form:r.form,percent:r.percent,cents:r.cents,days:r.days,used_at:r.used_at}))};
 }
 return Object.freeze({OPS,handle,record,unrecord,tick,simShift,checkReferral,summary});
}
module.exports=Object.freeze({create,OPS,REFERRAL_DAYS});
