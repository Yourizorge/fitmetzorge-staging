'use strict';
// cijfers_v1 service (fase 11): the owner page "Cijfers" and the anonymous usage counter.
// Reads billing and Geld only. Privacy (spec 2026-12-18): usage per feature per week without who;
// counts of 1-4 never leave the server (R.masked); cancel reasons only from R.REASONS.
const crypto=require('node:crypto');
const R=require('./rules.cjs'),S=require('./store.cjs');
const K=S.OWNER_KEY,OPS=Object.freeze(['cijfers_read','cijfers_limit_set','cijfers_ai_alert','cijfers_db_alert']);
const hmac=(secret,actor)=>crypto.createHmac('sha256',Buffer.from(secret,'hex')).update(actor).digest('hex').slice(0,32);
const seenOf=w=>Object.fromEntries(Object.entries(w.seen).map(([k,v])=>[k,v.length]));

// aiTotal(): billing's total of this month (micro euro) and the cap FMZ_AI_MAX_EUR_TOTAL (capMicro) — the same numbers
// Instellingen and Abonnementen show (testronde 3: one source for the AI costs).
function create({store,billing,geld,now,ownerActor,members=()=>[],isMember=()=>true,dbSize=async()=>null,dbLimitMb=500,aiTotal=async()=>null}){
 // How full the database is (bytes from PostgreSQL); never fails the caller.
 async function db(){let b=null;try{b=await dbSize();}catch{b=null;}return R.dbLevel(b,dbLimitMb);}
 let queue=Promise.resolve(); // one write at a time in this process (fewer store conflicts)
 const serial=fn=>{const p=queue.then(fn,fn);queue=p.catch(()=>{});return p;};
 async function retry(build){
  for(let i=0;i<3;i++){const doc=await store.load(K),muts=build(doc);if(!muts)return;
   try{await store.apply(K,doc.revision,muts);return;}catch(e){if(e.message!=='store_conflict')throw e;}}
 }
 // Count one use (fire and forget by the caller). Not a feature, the owner or a non-member: nothing.
 function track(actor,op){
  const feature=op==='open'?'open':R.featureOf(op);
  if(!feature||actor===ownerActor||!S.KEY.test(actor||'')||isMember(actor)!==true)return Promise.resolve(); // unknown = not counted
  return serial(()=>retry(doc=>{
   const week=R.weekOf(R.amsDay(now())),prevWeek=S.addWeeks(week,-1),same=doc.week?.id===week;
   if(doc.week&&week<doc.week.id)return null; // clock moved back: skip
   const secret=same?doc.week.secret:crypto.randomBytes(32).toString('hex'),code=hmac(secret,actor);
   if(same&&doc.week.active.includes(code)&&(feature==='open'||doc.week.seen[feature]?.includes(code)))return null;
   const prevSecret=doc.week?.id===prevWeek?doc.week.secret:doc.prev?.id===prevWeek?doc.prev.secret:null;
   return [{op:'use_mark',week,secret,feature,code,prev_code:prevSecret?hmac(prevSecret,actor):null}];
  })).catch(()=>{});
 }
 function reason(key){
  if(!R.isReason(key))return Promise.resolve();
  return serial(()=>retry(()=>[{op:'reason_add',month:R.monthOf(now()),reason:key}])).catch(()=>{});
 }
 function usage(doc,total){
  const week=R.weekOf(R.amsDay(now())),prevWeek=S.addWeeks(week,-1);
  const live=w=>({active:w.active.length,f:seenOf(w)});
  const cur=doc.week?.id===week?live(doc.week):null;
  const prev=doc.week?.id===prevWeek?live(doc.week):doc.weeks.find(w=>w.week===prevWeek)||null;
  const head=x=>!x||!x.active?{active:{n:0},few:false}:x.active<R.MIN_GROUP?{few:true}:{active:{n:x.active},few:false};
  const show=x=>x&&x.active>=R.MIN_GROUP;
  const rows=show(cur)||show(prev)?R.FEATURES.map(f=>({key:f.key,label:f.label,cur:show(cur)?R.masked(cur.f[f.key]||0):null,prev:show(prev)?R.masked(prev.f[f.key]||0):null})):[];
  const v=x=>!x?-1:x.few?2.5:x.n;rows.sort((a,b)=>v(b.cur)-v(a.cur)||v(b.prev)-v(a.prev));
  const union=doc.week?.id===week?(doc.prev?.id===prevWeek?doc.prev.active.length:0)+doc.week.fresh
   :doc.week?.id===prevWeek?doc.week.active.length:!doc.week&&doc.prev?.id===prevWeek?doc.prev.active.length:0;
  // total is shown, so a union of 1-4 would be readable as total - quiet: hide quiet then (review I1).
  const quiet=union>0&&union<R.MIN_GROUP?{hidden:true}:R.masked(Math.max(0,total-union));
  return {current:head(cur),previous:head(prev),rows,quiet,total};
 }
 async function revenue(months){
  const years=[...new Set(months.map(m=>Number(m.slice(0,4))))],entries=[];
  for(const y of years){const d=await geld.store.load('y'+y);entries.push(...d.entries);}
  return R.revenue(entries,months);
 }
 // Close finished weeks and drop old codes even when nobody visits (review M4).
 function tick(){
  return serial(()=>retry(doc=>{const week=R.weekOf(R.amsDay(now())),prevWeek=S.addWeeks(week,-1);
   return doc.week&&doc.week.id<week||!doc.week&&doc.prev&&doc.prev.id!==prevWeek?[{op:'roll',week}]:null;})).catch(()=>{});
 }
 // AI costs with this month's forecast and how it compares to Youri's limit at Anthropic.
 // The AI cap in the app (FMZ_AI_MAX_EUR_TOTAL) in cents, or null. Without an Anthropic limit it is the line to watch.
 async function capCents(){try{const t=await aiTotal();return Number.isSafeInteger(t?.capMicro)&&t.capMicro>0?Math.round(t.capMicro/10000):null;}catch{return null;}}
 function withLimit(a,doc,cap=null){
  const limit=doc.anthropic_limit??null,watch=limit??cap,src=limit?'anthropic':watch?'cap':null;
  const base={...a,cap,limitSource:src};
  if(!a.measured)return watch?{...base,limit:{level:'ok',limit:watch}}:base;
  const forecast=R.aiForecast(a,R.amsDay(now()));
  return {...base,forecast,limit:R.aiLimit(forecast,watch)||(watch?{level:'ok',limit:watch}:null)};
 }
 // Light check for the owner dashboard: only billing's AI usage, no revenue.
 async function alert(){
  const doc=await store.load(K);if(!doc.anthropic_limit)return {ok:true,alert:null};
  const t=now(),all=await billing.store.list();
  const a=withLimit(R.aiCosts(all,R.monthsBack(R.monthOf(t),2),null),doc);
  return {ok:true,alert:a.limit&&a.limit.level!=='ok'?{...a.limit,forecast:a.forecast?.cents??null,sofar:a.forecast?.sofar??null}:null};
 }
 async function setLimit(b){
  const c=b?.cents;if(!(c===null||Number.isSafeInteger(c)&&c>=0&&c<=1000000))return {ok:false,code:'request_invalid'};
  await serial(()=>retry(()=>[{op:'limit_set',cents:c||null}]));return {ok:true,limit:c||null};
 }
 async function read(){
  await tick();
  const t=now(),month=R.monthOf(t);
  const docs=await billing.store.list(),list=docs.filter(x=>x.actor!==ownerActor);
  const actors=members().filter(a=>a!==ownerActor);
  const m=R.memberStats(list,t,R.monthsBack(month,6),actors);
  let rev=null,fixed=null;
  try{const months=await revenue(R.monthsBack(month,12));rev={months};
   const subs=list.flatMap(x=>x.state.subscriptions),clients=(await geld.store.load('settings')).clients;
   const pt=new Set(list.filter(x=>R.isPt(x.state,t)).map(x=>x.actor));fixed=R.fixedMonthly(subs,clients,pt);}catch{rev=null;fixed=null;}
  const doc=await store.load(K);
  const all={};for(const r of Object.values(doc.reasons))for(const [k,n] of Object.entries(r))all[k]=(all[k]||0)+n;
  const rtotal=Object.values(all).reduce((a,b)=>a+b,0);
  const rows=rtotal>=R.MIN_GROUP?R.REASONS.map(r=>({key:r.key,label:r.label,n:R.masked(all[r.key]||0)})).sort((a,b)=>(b.n.n??2.5)-(a.n.n??2.5)):null;
  // No exact total next to a hidden row: total minus the shown rows would reveal it (review I2).
  const rshown=rtotal<R.MIN_GROUP?R.masked(rtotal):rows.some(r=>r.n.few)?null:{n:rtotal};
  const dbNow=await db();
  return {ok:true,db:dbNow,month,revenue:rev,fixed,members:{...m,pct:R.pct(m.trials.paid,m.trials.done)},usage:usage(doc,m.total),
   ai:withLimit(R.aiCosts(docs,R.monthsBack(month,6),rev?.months),doc,await capCents()),reasons:{total:rshown,rows,min:R.MIN_GROUP},pctFrom:R.PCT_FROM};
 }
 async function handle(actor,b){
  if(!OPS.includes(b?.operation))return {ok:false,code:'request_invalid'};
  if(actor!==ownerActor)return {ok:false,code:'owner_only'};
  try{return b.operation==='cijfers_limit_set'?await setLimit(b):b.operation==='cijfers_ai_alert'?await alert()
   :b.operation==='cijfers_db_alert'?await dbAlert():await read();}
  catch{return {ok:false,code:'store_unavailable'};}
 }
 async function dbAlert(){const d=await db();return {ok:true,alert:d&&d.level!=='ok'?d:null};}
 return Object.freeze({OPS,handle,track,reason,tick});
}
module.exports=Object.freeze({create,OPS});
