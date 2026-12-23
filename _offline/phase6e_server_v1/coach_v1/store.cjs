'use strict';
// Storage contract for coach_v1 (LOCAL durable app): one JSON document per TRAINER
// (key = trainer uuid) with that trainer's relations, consent, private notes, history
// and dashboard snoozes. A trainer only ever loads its own document (isolation).
// The PostgreSQL driver (coach_v1/coach_store.py, pipe tag {"coach":1}) stores whole
// documents and also answers the consent-checked member_view.
const R=require('./rules.cjs');
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY=86400000;
const LIMITS=Object.freeze({relations:200,notes:200,events:500,snoozes:200,spar:100,history:10,inbox:500});
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const EVENTS=['pt_start','pt_end','consent_on','consent_off','note','payment','achievement'];

function empty(){return {revision:0,relations:{},snoozed:{}};}
const relation=()=>({active:false,since:null,consent:false,consent_at:null,notes:[],events:[],plan:noPlan(),spar:[]});
const noPlan=()=>({draft:null,published:null,history:[]});
// Documents from 9A have no plan/spar yet.
const upgrade=r=>{if(!r.plan)r.plan=noPlan();if(!r.spar)r.spar=[];return r;};

function check(m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const ok=(()=>{switch(m.op){
  case 'relation_sync':return exact(m,['op','member','active','at'])&&KEY.test(m.member)&&typeof m.active==='boolean'&&ms(m.at);
  case 'consent':return exact(m,['op','member','on','at'])&&KEY.test(m.member)&&typeof m.on==='boolean'&&ms(m.at);
  case 'note_put':return exact(m,['op','member','note'])&&KEY.test(m.member)&&exact(m.note,['id','at','edited_at','text'])&&id(m.note.id)&&ms(m.note.at)&&m.note.edited_at===null&&R.noteOk(m.note.text);
  case 'note_edit':return exact(m,['op','member','id','text','at'])&&KEY.test(m.member)&&id(m.id)&&R.noteOk(m.text)&&ms(m.at);
  case 'note_delete':return exact(m,['op','member','id'])&&KEY.test(m.member)&&id(m.id);
  case 'event_add':return exact(m,['op','member','event'])&&KEY.test(m.member)&&exact(m.event,['at','kind','text'])&&ms(m.event.at)&&EVENTS.includes(m.event.kind)&&typeof m.event.text==='string'&&m.event.text.length<=200;
  case 'plan_draft':return exact(m,['op','member','plan','at'])&&KEY.test(m.member)&&R.planOk(m.plan)&&ms(m.at);
  case 'plan_publish':return exact(m,['op','member','at'])&&KEY.test(m.member)&&ms(m.at);
  case 'spar_add':return exact(m,['op','member','msg'])&&KEY.test(m.member)&&exact(m.msg,['id','at','role','text','draft'])&&id(m.msg.id)&&ms(m.msg.at)
   &&['trainer','youri'].includes(m.msg.role)&&typeof m.msg.text==='string'&&m.msg.text.trim().length>0&&m.msg.text.length<=2000&&(m.msg.draft===null||R.planOk(m.msg.draft));
  case 'snooze':return exact(m,['op','key','until'])&&id(m.key)&&ms(m.until);
  case 'unsnooze':return exact(m,['op','key'])&&id(m.key);
  case 'inbox_done':return exact(m,['op','key','at'])&&id(m.key)&&ms(m.at);
  case 'sim_shift':return exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0;
  case 'relation_forget':return exact(m,['op','member'])&&KEY.test(m.member); // AVG: account deleted (privacy_v1)
  default:return false;
 }})();
 if(!ok)fail('mutation_invalid');
}
const push=(list,x,max)=>{if(list.length>=max)list.shift();list.push(x);};
const event=(r,at,kind,text='')=>push(r.events,{at,kind,text},LIMITS.events);

// Pure: returns the next document.
function apply(doc,key,mutations){
 if(!KEY.test(key))fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(doc);
 const rel=member=>upgrade(s.relations[member]||fail('not_found'));
 for(const m of mutations){
  check(m);
  switch(m.op){
   case 'relation_sync':{
    let r=s.relations[m.member];
    if(!r){if(Object.keys(s.relations).length>=LIMITS.relations)fail('store_capacity');if(!m.active)break;r=s.relations[m.member]=relation();}
    if(r.active!==m.active){r.active=m.active;if(m.active){r.since=m.at;event(r,m.at,'pt_start');}else{event(r,m.at,'pt_end');
     // Consent belongs to this PT period: a restart asks again.
     if(r.consent){r.consent=false;r.consent_at=null;event(r,m.at,'consent_off');}}}
    break;}
   case 'consent':{const r=rel(m.member);if(r.consent!==m.on){r.consent=m.on;r.consent_at=m.on?m.at:null;event(r,m.at,m.on?'consent_on':'consent_off');}break;}
   case 'note_put':{const r=rel(m.member);if(r.notes.some(n=>n.id===m.note.id))fail('store_conflict');if(r.notes.length>=LIMITS.notes)fail('store_capacity');r.notes.push({...m.note});break;}
   case 'note_edit':{const n=rel(m.member).notes.find(x=>x.id===m.id)||fail('not_found');n.text=m.text;n.edited_at=m.at;break;}
   case 'note_delete':{const r=rel(m.member);if(!r.notes.some(n=>n.id===m.id))fail('not_found');r.notes=r.notes.filter(n=>n.id!==m.id);break;}
   case 'event_add':event(rel(m.member),m.event.at,m.event.kind,m.event.text);break;
   case 'plan_draft':rel(m.member).plan.draft={plan:structuredClone(m.plan),at:m.at};break;
   case 'plan_publish':{const p=rel(m.member).plan;if(!p.draft)fail('not_found');
    if(p.published)push(p.history,p.published,LIMITS.history);
    p.published={version:(p.published?.version||0)+1,at:m.at,plan:p.draft.plan};p.draft=null;break;}
   // Only the newest proposal keeps its plan copy: older ones were built on an older plan, and copies fill the document.
   case 'spar_add':{const r=rel(m.member);if(m.msg.draft)for(const x of r.spar)x.draft=null;push(r.spar,structuredClone(m.msg),LIMITS.spar);break;}
   case 'snooze':{const now=m.until-R.SNOOZE_MS; // expired snoozes are dropped first
    for(const [k,u] of Object.entries(s.snoozed))if(u<=now)delete s.snoozed[k];
    if(!s.snoozed[m.key]&&Object.keys(s.snoozed).length>=LIMITS.snoozes)fail('store_capacity');s.snoozed[m.key]=m.until;break;}
   case 'unsnooze':delete s.snoozed[m.key];break;
   // AVG: the member's whole dossier (notes, plan, events, sparring) goes; snoozes and done marks that name the member too.
   case 'relation_forget':delete s.relations[m.member];for(const k of Object.keys(s.snoozed||{}))if(k.includes(m.member))delete s.snoozed[k];
    if(s.inbox_done)for(const k of Object.keys(s.inbox_done))if(k.includes(m.member))delete s.inbox_done[k];break;
   // Fase 10: handled inbox items (approved or not needed); a mark older than 120 days is dropped first.
   case 'inbox_done':{const done=s.inbox_done||(s.inbox_done={});
    for(const [k,at] of Object.entries(done))if(at<=m.at-120*DAY)delete done[k];
    // Full: the oldest mark makes room (an old mark at worst brings an old item back; failing would lock the inbox).
    if(!(m.key in done)&&Object.keys(done).length>=LIMITS.inbox){const old=Object.entries(done).sort((a,b)=>a[1]-b[1])[0][0];delete done[old];}
    done[m.key]=m.at;break;}
   case 'sim_shift':
    for(const k of Object.keys(s.snoozed))s.snoozed[k]-=m.ms;
    for(const k of Object.keys(s.inbox_done||{}))s.inbox_done[k]-=m.ms;
    for(const r of Object.values(s.relations)){
     if(r.since!==null)r.since-=m.ms;if(r.consent_at!==null)r.consent_at-=m.ms;
     for(const e of r.events)e.at-=m.ms;
     for(const n of r.notes){n.at-=m.ms;if(n.edited_at!==null)n.edited_at-=m.ms;}
     upgrade(r);for(const x of r.spar)x.at-=m.ms;
     for(const x of [r.plan.draft,r.plan.published,...r.plan.history])if(x)x.at-=m.ms;
    }
    break;
  }
 }
 s.revision=doc.revision+1;
 return s;
}

// 9B progress photos: small images (shrunk in the browser), checked again in Python.
const PHOTO_MAX=90*1024,PHOTOS_PER_MEMBER=60;
const MAGIC={'image/jpeg':b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,'image/png':b=>b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),
 'image/webp':b=>b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP'};
function photoCheck(x){
 if(!x||!KEY.test(x.trainer||'')||!KEY.test(x.member||'')||!id(x.id)||!ms(x.at)||typeof x.note!=='string'||x.note.length>200)return false;
 if(!MAGIC[x.mime]||typeof x.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(x.data)||x.data.length%4)return false;
 const b=Buffer.from(x.data,'base64');return b.length>0&&b.length<=PHOTO_MAX&&MAGIC[x.mime](b);
}
// Trainer access needs an active relation with consent; a member may always see their own photos.
function photoGate(doc,member,who){
 if(who==='member')return null;
 const r=doc?.relations?.[member];
 if(!r||r.active!==true)return 'no_relation';if(r.consent!==true)return 'no_consent';return null;
}
const photoMeta=p=>({id:p.id,at:p.at,mime:p.mime,note:p.note,status:p.status,comment:p.comment,reviewed_at:p.reviewed_at});

// 9C appointments: rows in their own table (not in the trainer document), checked again in Python.
const G=require('./agenda.cjs');
const APPT_SET=['date','time','duration','type','location','note','private_note','reminder','status','attendance'];
const fieldOk={date:G.validDate,time:G.validTime,duration:v=>Number.isInteger(v)&&v>=15&&v<=240&&v%5===0,
 type:v=>typeof v==='string'&&v.trim().length>0&&v.length<=40,location:v=>typeof v==='string'&&v.length<=80,note:v=>typeof v==='string'&&v.length<=500,
 private_note:v=>typeof v==='string'&&v.length<=1000,reminder:v=>G.REMINDERS.includes(v),status:v=>v==='planned'||v==='cancelled',attendance:v=>G.ATTENDANCE.includes(v)};
const ROW_KEYS=['id','member','date','time','duration','type','location','note','private_note','reminder','series','at'];
function apptRowOk(r){if(!r||typeof r!=='object')return false;const k=Object.keys(r);
 return k.length===ROW_KEYS.length&&ROW_KEYS.every(x=>k.includes(x))&&id(r.id)&&KEY.test(r.member)&&(r.series===null||id(r.series))&&ms(r.at)
  &&['date','time','duration','type','location','note','private_note','reminder'].every(f=>fieldOk[f](r[f]));}
function apptSetOk(set){if(!set||typeof set!=='object'||Array.isArray(set))return false;const k=Object.keys(set);
 return k.length>0&&k.every(f=>APPT_SET.includes(f)&&fieldOk[f](set[f]));}
const APPT_RANGE_DAYS=120;
function rangeOk(x){if(!G.validDate(x.from)||!G.validDate(x.to)||x.from>x.to)return false;
 return (Date.parse(x.to)-Date.parse(x.from))/DAY<=APPT_RANGE_DAYS&&(x.member===undefined||KEY.test(x.member));}
const apptRow=(trainer,r)=>({id:r.id,trainer,member:r.member,date:r.date,time:r.time,duration:r.duration,type:r.type,location:r.location,note:r.note,
 private_note:r.private_note,reminder:r.reminder,status:'planned',attendance:null,series:r.series,revision:1,created_at:r.at,updated_at:r.at});
const bad={ok:false,code:'request_invalid'};

function memory(){
 const docs=new Map(),photos=[],appts=[];
 const gate=(x,who)=>photoGate(docs.get(x.trainer)||empty(),x.member,who);
 const mine=x=>photos.filter(p=>p.trainer===x.trainer&&p.member===x.member);
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty());},
  async apply(key,revision,mutations){
   const current=docs.get(key)||empty();if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async list(){return [...docs.entries()].map(([key,doc])=>({key,doc:structuredClone(doc)}));},
  async photoPut(x){if(!photoCheck(x))return {ok:false,code:'photo_invalid'};const g=gate(x,'trainer');if(g)return {ok:false,code:g};
   if(mine(x).length>=PHOTOS_PER_MEMBER)return {ok:false,code:'store_capacity'};if(photos.some(p=>p.id===x.id))return {ok:false,code:'store_conflict'};
   photos.push({trainer:x.trainer,member:x.member,id:x.id,at:x.at,mime:x.mime,data:x.data,note:x.note,status:'nieuw',comment:'',reviewed_at:null});return {ok:true};},
  async photoList(x){const g=gate(x,x.who);if(g)return {ok:false,code:g};return {ok:true,photos:mine(x).sort((a,b)=>b.at-a.at).map(photoMeta)};},
  async photoGet(x){const g=gate(x,x.who);if(g)return {ok:false,code:g};const p=mine(x).find(q=>q.id===x.id);return p?{ok:true,mime:p.mime,data:p.data}:{ok:false,code:'not_found'};},
  async photoReview(x){const g=gate(x,'trainer');if(g)return {ok:false,code:g};if(typeof x.comment!=='string'||x.comment.length>1000||!ms(x.at))return {ok:false,code:'request_invalid'};
   const p=mine(x).find(q=>q.id===x.id);if(!p)return {ok:false,code:'not_found'};p.status='bekeken';p.comment=x.comment;p.reviewed_at=x.at;return {ok:true};},
  async apptPut(x){if(!KEY.test(x?.trainer||'')||!Array.isArray(x.rows)||!x.rows.length||x.rows.length>12||!x.rows.every(apptRowOk)||(x.today!==undefined&&!G.validDate(x.today)))return bad;
   if(x.rows.some(r=>appts.some(a=>a.id===r.id))||new Set(x.rows.map(r=>r.id)).size!==x.rows.length)return {ok:false,code:'store_conflict'};
   for(const m of new Set(x.rows.map(r=>r.member)))
    if(appts.filter(a=>a.trainer===x.trainer&&a.member===m&&a.status==='planned'&&(!x.today||a.date>=x.today)).length+x.rows.filter(r=>r.member===m).length>G.LIMITS.planned_per_member)return {ok:false,code:'store_capacity'};
   for(const r of x.rows)appts.push(apptRow(x.trainer,r));return {ok:true};},
  async apptList(x){if(!KEY.test(x?.trainer||'')||!rangeOk(x))return bad;
   return {ok:true,rows:appts.filter(a=>a.trainer===x.trainer&&a.date>=x.from&&a.date<=x.to&&(!x.member||a.member===x.member))
    .sort((a,b)=>(a.date+a.time+a.id).localeCompare(b.date+b.time+b.id)).map(a=>structuredClone(a))};},
  async apptGet(x){const a=appts.find(q=>q.trainer===x?.trainer&&q.id===x.id);return a?{ok:true,row:structuredClone(a)}:{ok:false,code:'not_found'};},
  async apptUpdate(x){if(!KEY.test(x?.trainer||'')||!Number.isInteger(x.revision)||!ms(x.at)||!apptSetOk(x.set))return bad;
   const a=appts.find(q=>q.trainer===x.trainer&&q.id===x.id);if(!a)return {ok:false,code:'not_found'};if(a.revision!==x.revision)return {ok:false,code:'store_conflict'};
   Object.assign(a,x.set,{revision:a.revision+1,updated_at:x.at});return {ok:true,row:structuredClone(a)};}
 });
}
// call(request) -> Promise<reply>; requests as in coach_v1/coach_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const ans=r=>{if(!r)fail('store_unavailable');const {coach:_c,id:_i,...rest}=r;return rest;};
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(),...r.doc}:empty();};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){
   const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async list(){return need(await call({op:'list'})).docs.map(d=>({key:d.key,doc:{...empty(),...d.doc}}));},
  // Consent-checked projection of a member's own app data (checked again in Python).
  async memberView(trainer,member){const r=await call({op:'member_view',trainer,member});
   if(!r)fail('store_unavailable');return r.ok?{ok:true,view:r.view}:{ok:false,code:r.code};},
  // Photos: checked here, stored and gated again in Python (photo_* pipe ops).
  // 'id' is the pipe's correlation field, so the photo id travels as 'photo'.
  async photoPut(x){if(!photoCheck(x))return {ok:false,code:'photo_invalid'};const {id,...rest}=x;return ans(await call({op:'photo_put',...rest,photo:id}));},
  async photoList(x){return ans(await call({op:'photo_list',trainer:x.trainer,member:x.member,who:x.who}));},
  async photoGet(x){return ans(await call({op:'photo_get',trainer:x.trainer,member:x.member,photo:x.id,who:x.who}));},
  async photoReview(x){return ans(await call({op:'photo_review',trainer:x.trainer,member:x.member,photo:x.id,comment:x.comment,at:x.at}));},
  // Appointments: checked here, stored and checked again in Python (appt_* pipe ops; the row id travels as 'appt').
  async apptPut(x){if(!KEY.test(x?.trainer||'')||!Array.isArray(x.rows)||!x.rows.length||x.rows.length>12||!x.rows.every(apptRowOk)||(x.today!==undefined&&!G.validDate(x.today)))return bad;
   return ans(await call({op:'appt_put',trainer:x.trainer,rows:x.rows,today:x.today??null}));},
  async apptList(x){if(!KEY.test(x?.trainer||'')||!rangeOk(x))return bad;return ans(await call({op:'appt_list',trainer:x.trainer,from:x.from,to:x.to,member:x.member??null}));},
  async apptGet(x){return ans(await call({op:'appt_get',trainer:x.trainer,appt:x.id}));},
  async apptUpdate(x){if(!KEY.test(x?.trainer||'')||!Number.isInteger(x.revision)||!ms(x.at)||!apptSetOk(x.set))return bad;
   return ans(await call({op:'appt_update',trainer:x.trainer,appt:x.id,revision:x.revision,set:x.set,at:x.at}));}
 });
}
module.exports=Object.freeze({PHOTO_MAX,PHOTOS_PER_MEMBER,photoCheck,KEY,DAY,LIMITS,EVENTS,empty,check,apply,memory,remote});
