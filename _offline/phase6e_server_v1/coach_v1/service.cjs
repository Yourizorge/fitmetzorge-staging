'use strict';
// coach_v1 service (LOCAL durable app): the owner's console data — business dashboard,
// PT clients with a consent-gated dossier, app members — plus the member's consent.
// Spec: docs/superpowers/specs/2026-12-17-eigenaar-menu-design.md
// Isolation: a trainer only loads its own document; member data comes through
// memberView, which the Python store checks again (relation + consent).
const crypto=require('node:crypto');
const R=require('./rules.cjs'),S=require('./store.cjs'),A=require('../achieve_v1/rules.cjs');
const OWNER_OPS=['coach_dashboard','coach_pt_list','coach_dossier','coach_note_add','coach_note_edit','coach_note_delete','coach_snooze','coach_members'];
const MEMBER_OPS=['coach_consent_read','coach_consent_set'];
const OPS=Object.freeze([...OWNER_OPS,...MEMBER_OPS]);
const KNOWN=new Set(['not_found','request_invalid','no_relation','store_capacity']);
const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const fail=code=>{throw Error(code);};
const rid=p=>p+crypto.randomBytes(8).toString('hex');
const TODAY_TEXT='Geen agenda in deze versie — komt in 9C';
const NOTICE={title:'Youri is je trainer',body:'Wil je je gegevens met hem delen? Dat kan bij Instellingen.'};
const longDate=d=>`${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;
const planLabel=row=>row.grants?.some(g=>g.kind==='personal_coaching')?'Personal Coaching':({ai:'Youri AI',pro:'Pro'})[row.tier]||'Free';

function create({store,billing,growth,achieve,geld,memberView,ownerActor,nameFor=()=>null,now}){
 const name=a=>nameFor(a)||'Lid '+a.slice(-4);
 const day=ms=>A.amsDay(ms);
 async function change(build){
  for(let i=0;i<4;i++){
   const doc=await store.load(ownerActor),muts=await build(doc);
   if(!muts||!muts.length)return doc;
   try{await store.apply(ownerActor,doc.revision,muts);return await store.load(ownerActor);}catch(e){if(e.message!=='store_conflict')throw e;}
  }
  fail('store_conflict');
 }
 // Relations follow billing's live Personal Coaching (trainer = the owner in this app).
 async function sync({notify=false}={}){
  const pts=await billing.ptActors().catch(()=>[]),t=now();
  const doc=await change(d=>{
   const muts=[],live=new Set(pts.map(p=>p.actor));
   for(const p of pts){const r=d.relations[p.actor];if(!r||!r.active)muts.push({op:'relation_sync',member:p.actor,active:true,at:Math.min(p.since,t)});}
   for(const [m,r] of Object.entries(d.relations))if(r.active&&!live.has(m))muts.push({op:'relation_sync',member:m,active:false,at:t});
   return muts;
  });
  if(notify)for(const p of pts){const r=doc.relations[p.actor];
   if(r&&r.active&&!r.consent)try{await achieve.notice(p.actor,{key:'coach-consent-'+r.since,...NOTICE});}catch{}}
  return {doc,pts};
 }
 const load=async()=>ownerActor===billing.OWNER_ACTOR?sync():{doc:await store.load(ownerActor),pts:[]};
 async function facts(member){
  const [g,a]=await Promise.all([growth.summary(member).catch(()=>({days:[],monthsCounted:0,rewardsUsed:[]})),achieve.store.load(member).catch(()=>null)]);
  const today=day(now());
  const streak=A.streak({days:g.days,pauses:a?.pauses||[],health:a?.health||[],today});
  return {g,a,today,streak:{current:streak.current,best:streak.best},lastDay:g.days.at(-1)??null};
 }
 const consented=r=>r&&r.active&&r.consent;
 async function viewOf(member,r){
  if(!consented(r))return null; // checked here first; Python checks again
  try{const v=await memberView(ownerActor,member);return v&&v.ok?v.view:null;}catch{return null;}
 }
 async function attentionOf(member,r,pts){
  const f=await facts(member),v=await viewOf(member,r),end=pts.find(p=>p.actor===member)?.end??null;
  return {f,v,items:R.attention({health:v?.health===true,lastDay:f.lastDay,today:f.today,streak:f.streak,endsDay:end?day(end):null})};
 }

 async function overview(){
  // The business overview is the app owner's; any other trainer gets nothing from it.
  if(ownerActor!==billing.OWNER_ACTOR)return {members:[],ptRequests:[]};
  try{return await billing.handle(billing.OWNER_ACTOR,{operation:'owner_overview'});}catch{return {members:[],ptRequests:[]};}
 }
 async function money(){
  if(!geld||ownerActor!==billing.OWNER_ACTOR)return null;
  const t=day(now()),y=Number(t.slice(0,4)),n=Number(t.slice(5,7));
  const read=async period=>{const r=await geld.handle(ownerActor,{operation:'geld_read',input:{period,side:'all'}});if(!r||r.ok===false)fail('geld');return r;};
  try{
   const cur=await read({kind:'month',year:y,n}),prev=await read(n===1?{kind:'month',year:y-1,n:12}:{kind:'month',year:y,n:n-1});
   return {month:cur.summary.in,prev:prev.summary.in,...R.moneyDue(cur.invoices),vat:cur.notice||null,drafts:cur.drafts.length};
  }catch{return null;}
 }
 async function dashboard(){
  const {doc,pts}=await load(),t=now(),month=day(t).slice(0,7),ov=await overview(),m=await money();
  const tasks=[];
  for(const r of ov.ptRequests||[])tasks.push({key:'pt_request-'+r.id,kind:'pt_request',text:'PT-aanvraag beoordelen: '+name(r.actor),target:{page:'abonnementen'}});
  for(const row of ov.members||[])if(row.flags?.includes('past_due'))tasks.push({key:'past_due-'+row.actor,kind:'past_due',text:'Betaling mislukt: '+name(row.actor),target:{page:'abonnementen'}});
  if(m?.vat)tasks.push({key:'vat-'+m.vat.period.year+'-'+m.vat.period.kind+(m.vat.period.n??''),kind:'vat',
   text:`Btw ${m.vat.period.kind==='quarter'?'Q'+m.vat.period.n+' ':''}${m.vat.period.year} indienen vóór ${longDate(m.vat.deadline)}`,target:{page:'geld'}});
  if(m?.drafts)tasks.push({key:'drafts',kind:'drafts',text:m.drafts===1?'1 concept-factuur versturen':`${m.drafts} concept-facturen versturen`,target:{page:'geld'}});
  for(const [member,r] of Object.entries(doc.relations)){if(!r.active)continue;
   const last=Math.max(r.since||0,...r.notes.map(n=>n.edited_at||n.at),...r.events.filter(e=>e.kind==='note').map(e=>e.at));
   if(R.daysBetween(day(last),day(t))>=R.CHECKIN_DAYS)tasks.push({key:'checkin-'+member,kind:'checkin',text:'Check-in met '+name(member),target:{page:'pt',member}});}
  for(const [member,r] of Object.entries(doc.relations))if(r.active&&!r.consent)
   tasks.push({key:'consent_wait-'+member,kind:'consent_wait',text:'Wacht op toestemming: '+name(member),target:{page:'pt',member}});
  // Per-member reads run side by side (each is a store round trip).
  const attention=(await Promise.all(Object.entries(doc.relations).filter(([,r])=>consented(r))
   .map(async ([member,r])=>(await attentionOf(member,r,pts)).items.map(it=>({member,name:name(member),reason:it.reason,text:it.text}))))).flat();
  const rows=ov.members||[],inMonth=ms=>Number.isSafeInteger(ms)&&day(ms).slice(0,7)===month;
  const ptSince=new Map(pts.map(p=>[p.actor,p.since]));
  const counts={total:rows.length,free:rows.filter(x=>x.tier==='free').length,pro:rows.filter(x=>x.tier==='pro').length,ai:rows.filter(x=>x.tier==='ai').length,
   pt:pts.length,trial:rows.filter(x=>x.trial).length,
   new_month:rows.filter(x=>inMonth(x.subscription?.firstPaidAt)||inMonth(x.trial?x.trial.end-30*S.DAY:null)||inMonth(ptSince.get(x.actor))).length,
   cancelled_month:rows.filter(x=>x.subscription?.cancelAtPeriodEnd).length};
  return {ok:true,tasks:tasks.filter(x=>!(doc.snoozed[x.key]>t)),attention,counts,
   money:m?{month:m.month,prev:m.prev,open:m.open,late:m.late,vat:m.vat}:null,today:{text:TODAY_TEXT}};
 }
 async function ptList(){
  const {doc,pts}=await load();
  const clients=await Promise.all(Object.entries(doc.relations).filter(([,r])=>r.active).map(async ([member,r])=>{
   const {f,items}=await attentionOf(member,r,pts),month=f.today.slice(0,7);
   return {member,name:name(member),status:!r.consent?'wait':items.length?'attention':'active',attention:r.consent?items.map(i=>i.text):[],
    last_training:f.lastDay,streak:f.streak.current,month_trainings:f.g.days.filter(d=>d.slice(0,7)===month).length,since:r.since};}));
  const rank={attention:0,wait:1,active:2};
  return {ok:true,clients:clients.sort((a,b)=>rank[a.status]-rank[b.status]||a.name.localeCompare(b.name))};
 }
 async function dossier(member){
  if(!S.KEY.test(member||''))fail('request_invalid');
  const {doc,pts}=await load(),r=doc.relations[member];if(!r)fail('not_found');
  const base={ok:true,member,name:name(member),active:r.active,consent:r.consent,since:r.since,
   notes:[...r.notes].sort((a,b)=>b.at-a.at),events:r.events};
  if(!consented(r))return base;
  const {f,v,items}=await attentionOf(member,r,pts);
  if(!v)return {...base,unavailable:true};
  const weeks=[];let w=A.weekOf(f.today);
  for(let i=0;i<8;i++){const wk=A.addWeeks(w,-i),next=A.addWeeks(wk,1);weeks.unshift({week:wk,trainings:f.g.days.filter(d=>d>=wk&&d<next).length});}
  return {...base,
   overview:{attention:items.map(i=>i.text),streak:f.streak,weeks,last_note:base.notes[0]||null},
   training:{workouts:v.workouts,days:f.g.days.slice(-60),plan_version:v.plan_version,review:v.review},
   nutrition:v.nutrition||null,
   progress:{health:v.health,recovery:v.recovery,sleep:v.sleep||[],scores:v.scores||[],achievements:(f.a?.achievements||[]).map(x=>({id:x.id,title:A.TITLES[x.id],at:x.at}))}};
 }
 async function members(){
  const [ov,{pts}]=await Promise.all([overview(),load()]);
  const ptSince=new Map(pts.map(p=>[p.actor,p.since]));
  const out=await Promise.all((ov.members||[]).map(async row=>{const f=await facts(row.actor);
   return {member:row.actor,name:name(row.actor),plan:planLabel(row),
    since:ptSince.get(row.actor)??row.subscription?.firstPaidAt??null,trial_end:row.trial?.end??null,
    cancel_at:row.subscription?.cancelAtPeriodEnd?row.subscription.accessUntil:null,last_active:f.lastDay,
    streak:f.streak.current,achievements:f.a?.achievements?.length||0,rewards:f.g.rewardsUsed.length};}));
  return {ok:true,members:out.sort((a,b)=>a.name.localeCompare(b.name))};
 }
 async function note(kind,b){
  if(!S.KEY.test(b.member||''))fail('request_invalid');
  await load();const t=now();
  if(kind==='add'){if(!R.noteOk(b.text))fail('request_invalid');const id=rid('n');
   await change(()=>[{op:'note_put',member:b.member,note:{id,at:t,edited_at:null,text:b.text}}]);return {ok:true,id};}
  if(typeof b.id!=='string')fail('request_invalid');
  if(kind==='edit'){if(!R.noteOk(b.text))fail('request_invalid');await change(()=>[{op:'note_edit',member:b.member,id:b.id,text:b.text,at:t}]);}
  else await change(()=>[{op:'note_delete',member:b.member,id:b.id}]);
  return {ok:true};
 }
 async function snooze(key){
  if(typeof key!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(key))fail('request_invalid');
  await change(()=>[{op:'snooze',key,until:now()+R.SNOOZE_MS}]);return {ok:true};
 }
 // Member side: the relation lives in the owner's (trainer's) document.
 async function consentRead(member){
  const {doc}=await load(),r=doc.relations[member];
  return {ok:true,trainer:'Youri',active:!!r?.active,consent:!!(r?.active&&r.consent)};
 }
 async function consentSet(member,on){
  if(typeof on!=='boolean')fail('request_invalid');
  const {doc}=await load(),r=doc.relations[member];if(!r||!r.active)fail('no_relation');
  await change(()=>[{op:'consent',member,on,at:now()}]);return consentRead(member);
 }

 async function tick(){if(ownerActor===billing.OWNER_ACTOR)await sync({notify:true});}
 async function simShift(ms){
  for(const {key} of await store.list())for(let i=0;;i++){ // retry like change(): a tick may write meanwhile
   try{await store.apply(key,(await store.load(key)).revision,[{op:'sim_shift',ms}]);break;}catch(e){if(e.message!=='store_conflict'||i>=3)throw e;}}
 }

 async function handle(actor,body){
  const op=body?.operation;
  try{
   if(!OPS.includes(op))return {ok:false,code:'request_invalid'};
   if(OWNER_OPS.includes(op)){
    if(actor!==ownerActor)return {ok:false,code:'owner_only'};
    if(op==='coach_dashboard')return await dashboard();
    if(op==='coach_pt_list')return await ptList();
    if(op==='coach_dossier')return await dossier(body.member);
    if(op==='coach_note_add')return await note('add',body);
    if(op==='coach_note_edit')return await note('edit',body);
    if(op==='coach_note_delete')return await note('delete',body);
    if(op==='coach_snooze')return await snooze(body.key);
    return await members();
   }
   if(actor===ownerActor||actor===billing.OWNER_ACTOR||!S.KEY.test(actor||''))return {ok:false,code:'members_only'};
   if(op==='coach_consent_read')return await consentRead(actor);
   return await consentSet(actor,body.on);
  }catch(e){if(!KNOWN.has(e.message)&&e.message!=='store_unavailable'&&typeof process==='object'&&process.env.FMZ_QUIET!=='1')console.error('coach_v1',op,e.message); // local diagnostics: never member data
   return {ok:false,code:KNOWN.has(e.message)?e.message:'store_unavailable'};}
 }
 return Object.freeze({OPS,handle,tick,simShift,store});
}
module.exports=Object.freeze({create,OPS});
