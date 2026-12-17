'use strict';
// Youri AI notification planner (step "motivatie- en herinneringsmeldingen").
// Pure and deterministic: no clock reads, storage, transport or network. The
// caller passes `now`, the member's explicit IANA zone (the existing reminder
// preference), the server-side entitlement gate, opt-in settings, facts derived
// from the member's own schedule/registrations/check-ins/badges, and the stored
// ledger. Every function returns store mutations; nothing is written here.
//
// Owner decisions (16 Dec 2026): in-app + PWA push only (no e-mail); max 3 Youri AI
// notifications per member per local day across all categories; quiet hours
// 22:00-07:00 local; no zone -> nothing scheduled; per-category opt-out, max one
// per category per local day, everything off by default; DST gaps/ambiguity are
// never silently shifted; missed notifications are not caught up.
const P=require('../reminder_policy.cjs'),C=require('./notify_copy.cjs');
const A=require('../parallel_access_v1/adapter.cjs');
const {createHash}=require('node:crypto');

const CATEGORIES=Object.freeze(['training','checkin','mijlpaal','motivatie']); // also the cap priority order
const DAILY_CAP=3;
const QUIET=Object.freeze({start:'22:00',end:'07:00'});
const SLOTS=Object.freeze({motivatie:'08:30',training:'17:00',checkin:'20:00'});
const TRAINING_LEAD_MINUTES=60,MILESTONE_STEP_MINUTES=15,OFFER_TRAINING_FROM='12:00';
const GRACE_MS=2*3600000,DAY=86400000;
const STATUSES=Object.freeze(['planned','delivered','seen','cancelled','missed','skipped']);
const COUNTED=new Set(['planned','delivered','seen']);
const WEEKDAYS=['sun','mon','tue','wed','thu','fri','sat'];
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
function canonical(x){return JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])));}
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
const HHMM=/^([01]\d|2[0-3]):[0-5]\d$/;
const toMin=t=>{if(typeof t!=='string'||!HHMM.test(t))fail('time_invalid');return Number(t.slice(0,2))*60+Number(t.slice(3));};
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function isQuiet(time,quiet=QUIET){
 if(quiet===null)return false;
 const m=toMin(time),s=toMin(quiet.start),e=toMin(quiet.end);
 return s>e?(m>=s||m<e):(m>=s&&m<e); // 22:00-07:00 crosses midnight
}
const addDays=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekday=date=>WEEKDAYS[new Date(date+'T00:00:00Z').getUTCDay()];
const local=(now,zone)=>P.projectUtc(now,zone);

function defaults(){return {version:0,enabled:{training:false,checkin:false,mijlpaal:false,motivatie:false},push:false};}
function validateSettings(x){
 if(!exact(x,['version','enabled','push'])||!Number.isSafeInteger(x.version)||x.version<0||!exact(x.enabled,CATEGORIES)||!CATEGORIES.every(k=>typeof x.enabled[k]==='boolean')||typeof x.push!=='boolean')fail('settings_invalid');
 return {version:x.version,enabled:{...x.enabled},push:x.push};
}

// Personal notifications: only a verified, current 'ai' tier (trial / AI Coach /
// personal coaching) via the existing read-only access projection. Unknown is
// never access. Unlike "weinig tijd" this is not limited to Route B: PT clients
// (Route A) with personal coaching also receive motivation/reminders.
function gate({view,envelope=null,expected=null,now}){
 const out=(status,reason)=>Object.freeze({status,reason});
 if(!view||view.role!=='member')return out('locked','not_member');
 if(view.capabilities?.registration12===true)return out('locked','unsupported_workspace');
 const access=A.project({envelope,expected,now,preferences:null});
 if(access.status!=='PROJECTED_SYNTHETIC')return out('locked','entitlement_unknown');
 if(access.tier!=='ai')return out('locked','entitlement_not_ai');
 if(view.state?.consent!==true)return out('blocked','consent');
 // Health latch (Decision 0033/D1): no motivating or training nudges at all.
 if(view.state.healthLatch===true)return out('blocked','safety');
 return out('available','entitlement_ai');
}

// Facts from the member's own data. Missing data stays "unknown" and is never
// read as "did not train" / "skipped": no message says or implies that.
// `day` (YYYY-MM-DD) is the member's app day: the same server/domain clock that
// /api/today and day coaching use. The member's data (plan weekday, appointment,
// check-in rows, registrations) is dated in that day; only the delivery schedule
// (`date`, ledger keys, times) follows the wall clock `now`. In production both
// clocks are the same; without `day` the wall-clock day is used.
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function facts({view,workouts=[],badges=[],zone,now,day=null}){
 if(zone===null)return null;
 const today=local(now,zone).date,member=typeof day==='string'&&DATE.test(day)?day:today,s=view?.state||{};
 let training=null;
 const next=s.recovery?.agenda?.nextTraining;
 if(next&&typeof next.date==='string'&&typeof next.at==='string'){
  try{
   // Same convention as reminder_adapter: the dated appointment is a UTC instant,
   // projected (never reinterpreted) into the member zone.
   const r=P.resolveLocal({date:next.date,time:next.at,zone:'UTC'});
   if(r.status==='unique'){const l=local(r.candidates[0],zone);if(l.date===member)training={source:'dated_appointment',time:l.time,ref:String(next.id)};}
  }catch{/* unusable appointment: treated as unknown */}
 }
 if(!training&&Array.isArray(s.active?.training?.sessions)){
  const i=s.active.training.sessions.findIndex(x=>x?.day===weekday(member));
  if(i>=0)training={source:'weekly_plan',time:null,ref:'session:'+i};
 }
 let completed=null; // only explicit, dated evidence counts
 for(const w of workouts){
  for(const c of w?.state?.session12?.closures||[])if(Number.isSafeInteger(c?.at)&&local(c.at,zone).date===member)completed=true;
  // A registered Youri AI day (OB-10) with at least one completed set, dated in the app day.
  for(const r of Array.isArray(w?.state?.youri_days)?w.state.youri_days:[])
   if(r?.date===member&&(r.exercises||[]).some(x=>(x?.sets||[]).some(set=>set?.completed===true)))completed=true;
 }
 const dayStart=Date.parse(member+'T00:00:00Z');
 const rows=(Array.isArray(s.recovery?.rows)?s.recovery.rows:[]).filter(r=>r?.day===dayStart);
 const checkin=rows.length===0?'unknown':rows.some(r=>r.value!==null)?'done':'open';
 const milestones=(Array.isArray(badges)?badges:[]).filter(b=>b?.earned===true&&Number.isSafeInteger(b.earnedAt)&&b.earnedAt<=now&&local(b.earnedAt,zone).date===today)
  .map(b=>({id:String(b.id),category:b.category,threshold:b.threshold,earnedAt:b.earnedAt})).sort((a,b)=>a.earnedAt-b.earnedAt||(a.id<b.id?-1:1));
 return {date:today,day:member,weekday:weekday(member),training,completed,checkin,milestones};
}

const key=(scope,date,category)=>hash({kind:'youri_notification',scope,date,category});
function candidate(category,{facts:f,nowLocal,ledger,language}){
 if(category==='training'){
  if(!f.training)return {none:'no_training_today'};
  if(f.completed===true)return {none:'already_done'};
  if(f.training.time===null)return {time:SLOTS.training,message:C.message('training_day',language),ref:f.training.ref};
  const m=toMin(f.training.time)-TRAINING_LEAD_MINUTES; // wall-clock lead
  if(m<0)return {none:'before_local_day'};
  return {time:fmt(m),message:C.message('training_time',language,{time:f.training.time}),ref:f.training.ref};
 }
 if(category==='checkin'){
  if(f.checkin==='done')return {none:'already_done'};
  return {time:SLOTS.checkin,message:C.message('checkin',language),ref:'checkin:'+f.date};
 }
 if(category==='mijlpaal'){
  const announced=new Set(ledger.filter(r=>r.category==='mijlpaal').map(r=>r.message?.ref));
  const b=f.milestones.find(x=>!announced.has(x.id));
  if(!b)return {none:'no_new_milestone'};
  // Next quarter hour after "now" (deterministic), never earlier than quiet-end.
  const n=toMin(nowLocal.time),m=Math.max(Math.ceil((n+1)/MILESTONE_STEP_MINUTES)*MILESTONE_STEP_MINUTES,toMin(QUIET.end));
  if(m>=1440)return {none:'day_over'};
  return {time:fmt(m),message:C.milestoneMessage(b,language),ref:b.id};
 }
 if(category==='motivatie')return {time:SLOTS.motivatie,message:C.message(f.training?'motivatie_training':'motivatie_rest',language),ref:'motivatie:'+f.date};
 fail('category_invalid');
}
const entry=(status,at,reason)=>({status,at,reason});
const statusChange=(record,status,reason,now,channels)=>({op:'notification_status',key:record.key,status,reason,at:now,...(channels?{channels}:{})});

// Cancel planned (not yet delivered) items whose basis disappeared.
function reconcile({now,zone,gate:g,settings,facts:f,ledger}){
 const s=validateSettings(settings),mutations=[];
 for(const r of ledger){
  if(r.status!=='planned')continue;
  let reason=null;
  if(g?.status!=='available')reason=g?.reason||'entitlement_unknown';
  else if(zone===null||r.zone!==zone)reason='zone_changed';
  else if(!s.enabled[r.category])reason='category_disabled';
  else if(f&&r.local_date===f.date&&(r.category==='training'&&f.completed===true||r.category==='checkin'&&f.checkin==='done'))reason='already_done';
  if(reason)mutations.push(statusChange(r,'cancelled',reason,now));
 }
 return mutations;
}

// extra: notifications other app parts (achieve_v1) already placed today; they share the cap.
function plan({scope,now,zone,language,gate:g,settings,facts:f,ledger,quiet=QUIET,extra=0}){
 const s=validateSettings(settings);
 if(g?.status!=='available')return {status:'blocked',reason:g?.reason||'entitlement_unknown',mutations:[],decisions:[]};
 if(zone===null)return {status:'blocked',reason:'zone_missing',mutations:[],decisions:[]};
 const nowLocal=local(now,zone);if(!f||f.date!==nowLocal.date)fail('facts_stale');
 const date=nowLocal.date,byKey=new Map(ledger.map(r=>[r.key,r])),mutations=[],decisions=[];
 let counted=ledger.filter(r=>r.local_date===date&&COUNTED.has(r.status)).length+(Number.isSafeInteger(extra)&&extra>0?extra:0);
 for(const category of CATEGORIES){
  if(!s.enabled[category]){decisions.push({category,outcome:'off'});continue;}
  const k=key(scope,date,category),old=byKey.get(k);
  if(old){
   // Re-enabling a category on the same day may restore its own future item.
   if(old.status==='cancelled'&&old.reason==='category_disabled'&&old.zone===zone&&old.scheduled_at>now&&counted<DAILY_CAP){mutations.push(statusChange(old,'planned','re_enabled',now));counted++;}
   decisions.push({category,outcome:'existing',status:old.status});continue;
  }
  const c=candidate(category,{facts:f,nowLocal,ledger,language});
  if(c.none){decisions.push({category,outcome:'none',reason:c.none});continue;}
  let status='planned',reason='planned',at=null;
  if(isQuiet(c.time,quiet)){status='skipped';reason='quiet_hours';}
  else{
   const r=P.resolveLocal({date,time:c.time,zone});
   if(r.status==='nonexistent'){status='skipped';reason='dst_nonexistent_local_time';}
   else if(r.status==='ambiguous'){status='skipped';reason='dst_ambiguous_local_time';}
   else if(r.status!=='unique'){status='skipped';reason='timezone_resolution_unsupported';}
   else{at=r.candidates[0];
    if(at<=now){status='skipped';reason='time_passed';}
    else if(counted>=DAILY_CAP){status='skipped';reason='daily_cap';}
    else counted++;}
  }
  const record={key:k,category,local_date:date,local_time:c.time,zone,scheduled_at:at,status,reason,channels:[],
   message:{...c.message,ref:c.ref},history:[entry(status,now,reason)]};
  mutations.push({op:'notification_put',record});decisions.push({category,outcome:status,reason});
 }
 return {status:'planned',date,mutations,decisions};
}

// Lazy delivery step. In production this runs from a server cron (see design doc).
function deliver({now,zone,settings,pushReady,ledger,quiet=QUIET}){
 const s=validateSettings(settings),mutations=[];if(zone===null)return mutations;
 const l=local(now,zone);
 for(const r of ledger){
  if(r.status!=='planned'||r.scheduled_at>now)continue;
  if(l.date!==r.local_date||now>=r.scheduled_at+GRACE_MS){mutations.push(statusChange(r,'missed','not_caught_up',now));continue;}
  if(isQuiet(l.time,quiet))continue; // wait; becomes missed after the grace window
  const push=s.push&&pushReady===true;
  mutations.push(statusChange(r,'delivered',push?'in_app_and_push_queued':'in_app',now,push?['in_app','push']:['in_app']));
  if(push)mutations.push({op:'outbox_put',record:{key:hash({kind:'youri_push',notification:r.key}),notification_key:r.key,status:'queued',
   payload:{title:r.message.title,body:r.message.body,tag:'youri-'+r.category,url:'/',lang:r.message.lang},history:[entry('queued',now,'delivery')]}});
 }
 return mutations;
}

// Proactive in-app help: may appear more often than notifications, never push,
// at most ONE visible at a time, each with "Niet nu" (dismissed for that day).
function helpOffer({now,zone,gate:g,facts:f,dismissals,language,route}){
 if(g?.status!=='available'||zone===null||!f)return null;
 const l=local(now,zone),gone=new Set(dismissals.filter(d=>d.kind==='offer').map(d=>d.id)),out=[];
 if(f.training&&f.completed!==true&&toMin(l.time)>=toMin(OFFER_TRAINING_FROM))out.push({type:'training',action:route==='B'?'little_time':'training',message:C.message('offer_training',language)});
 if(f.checkin==='open')out.push({type:'checkin',action:'recovery',message:C.message('offer_checkin',language)});
 for(const o of out){const id='offer:'+f.date+':'+o.type;if(!gone.has(id))return {id,date:f.date,...o};}
 return null;
}

// Free (non-AI) tip: non-personal, Vandaag only, max one per local day, dismissable;
// after 3 dismissals one week of rest; never push. Without an explicit zone the UTC
// calendar day is used for this in-app cap only (nothing is scheduled).
function freeTip({now,zone,dismissals,language}){
 const date=zone?local(now,zone).date:new Date(now).toISOString().slice(0,10);
 const tips=dismissals.filter(d=>d.kind==='tip').sort((a,b)=>a.local_date<b.local_date?-1:a.local_date>b.local_date?1:a.at-b.at);
 let count=0,restUntil=null;
 for(const d of tips){if(restUntil&&d.local_date<restUntil)continue;count++;if(count===3){restUntil=addDays(d.local_date,8);count=0;}}
 if(restUntil&&date<restUntil)return {visible:false,reason:'resting',until:restUntil,date};
 const id='tip:'+date;
 if(tips.some(d=>d.id===id))return {visible:false,reason:'dismissed_today',date};
 const t=C.tip(Math.floor(Date.parse(date+'T00:00:00Z')/DAY),language);
 return {visible:true,id,date,day_basis:zone?'member_zone':'utc_no_zone',tip:t,dismissals_before_rest:3-count,push:false,
  trial:{label_key:'trial',functional:false,grants_access:false}};
}
module.exports=Object.freeze({CATEGORIES,DAILY_CAP,QUIET,SLOTS,GRACE_MS,STATUSES,TRAINING_LEAD_MINUTES,
 defaults,validateSettings,gate,facts,plan,reconcile,deliver,helpOffer,freeTip,isQuiet,addDays,key,hash,local});
