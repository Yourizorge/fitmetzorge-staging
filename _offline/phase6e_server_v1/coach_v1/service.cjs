'use strict';
// coach_v1 service (LOCAL durable app): the owner's console data — business dashboard,
// PT clients with a consent-gated dossier, app members — plus the member's consent.
// Spec: docs/superpowers/specs/2026-12-17-eigenaar-menu-design.md
// Isolation: a trainer only loads its own document; member data comes through
// memberView, which the Python store checks again (relation + consent).
const crypto=require('node:crypto');
const R=require('./rules.cjs'),Spar=require('./spar.cjs'),S=require('./store.cjs'),A=require('../achieve_v1/rules.cjs'),G=require('./agenda.cjs');
const OWNER_OPS=['coach_dashboard','coach_pt_list','coach_dossier','coach_note_add','coach_note_edit','coach_note_delete','coach_snooze','coach_members',
 'coach_plan_read','coach_plan_save','coach_plan_publish','coach_spar_read','coach_spar_send','coach_photo_list','coach_photo_get','coach_photo_review',
 'agenda_types','agenda_people','agenda_list','agenda_create','agenda_update','agenda_cancel','agenda_attendance'];
// Member operations never return drafts, sparring or private notes (tested).
const MEMBER_OPS=['coach_consent_read','coach_consent_set','coach_plan_mine','coach_photo_put','coach_photo_mine','coach_photo_mine_get','agenda_mine'];
const OPS=Object.freeze([...OWNER_OPS,...MEMBER_OPS]);
const KNOWN=new Set(['not_found','request_invalid','no_relation','no_consent','store_capacity','store_conflict','plan_invalid','photo_invalid']);
const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const fail=code=>{throw Error(code);};
const rid=p=>p+crypto.randomBytes(8).toString('hex');
const TODAY_TEXT='Geen afspraken vandaag';
const WEEKDAYS=['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
const dayLabel=d=>`${WEEKDAYS[new Date(d+'T12:00:00Z').getUTCDay()]} ${Number(d.slice(8,10))} ${MONTHS[Number(d.slice(5,7))-1]}`;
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
  // New progress photos waiting for Youri's review (consented clients only).
  const photoTasks=await Promise.all(Object.entries(doc.relations).filter(([,r])=>consented(r)).map(async ([member])=>{
   const l=await store.photoList({trainer:ownerActor,member,who:'trainer'}).catch(()=>null),n=l?.ok?l.photos.filter(p=>p.status==='nieuw').length:0;
   return n?[{key:'photo-'+member+'-'+l.photos[0].id,kind:'photo',text:(n===1?'Nieuwe foto van ':`${n} nieuwe foto's van `)+name(member),target:{page:'pt',member,tab:'fotos'}}]:[];}));
  tasks.push(...photoTasks.flat());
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
  // 9C: today's appointments and past ones (last 14 days) that still need attendance.
  const today=day(t),recent=await apptRows(G.addDays(today,-14),today).catch(()=>[]);
  const open=recent.filter(a=>a.status==='planned'&&a.attendance===null&&G.startMs(a.date,a.time)+a.duration*60000<=t);
  if(open.length)tasks.push({key:'attendance-'+open.map(a=>a.id).join('.').slice(-100),kind:'attendance',
   text:open.length===1?`Aanwezigheid invullen: ${open[0].type} met ${name(open[0].member)}`:`Aanwezigheid invullen voor ${open.length} afspraken`,target:{page:'agenda'}});
  const todays=recent.filter(a=>a.date===today&&(a.status==='planned')).map(a=>({id:a.id,member:a.member,name:name(a.member),time:a.time,end:G.endTime(a),type:a.type,
   location:a.location,attendance:a.attendance,color:G.colorOf(a.type)}));
  return {ok:true,tasks:tasks.filter(x=>!(doc.snoozed[x.key]>t)),attention,counts,
   money:m?{month:m.month,prev:m.prev,open:m.open,late:m.late,vat:m.vat}:null,today:{rows:todays,text:todays.length?null:TODAY_TEXT}};
 }
 async function ptList(){
  const {doc,pts}=await load(),t=now(),soon=await apptRows(day(t),G.addDays(day(t),62)).catch(()=>[]);
  const next=m=>{const a=soon.find(x=>x.member===m&&x.status==='planned'&&G.startMs(x.date,x.time)>t);return a?{date:a.date,time:a.time,type:a.type}:null;};
  const clients=await Promise.all(Object.entries(doc.relations).filter(([,r])=>r.active).map(async ([member,r])=>{
   const {f,items}=await attentionOf(member,r,pts),month=f.today.slice(0,7);
   return {member,name:name(member),status:!r.consent?'wait':items.length?'attention':'active',attention:r.consent?items.map(i=>i.text):[],
    last_training:f.lastDay,streak:f.streak.current,month_trainings:f.g.days.filter(d=>d.slice(0,7)===month).length,since:r.since,next:next(member)};}));
  const rank={attention:0,wait:1,active:2};
  return {ok:true,clients:clients.sort((a,b)=>rank[a.status]-rank[b.status]||a.name.localeCompare(b.name))};
 }
 async function dossier(member){
  if(!S.KEY.test(member||''))fail('request_invalid');
  const {doc,pts}=await load(),r=doc.relations[member];if(!r)fail('not_found');
  const base={ok:true,member,name:name(member),active:r.active,consent:r.consent,since:r.since,
   notes:[...r.notes].sort((a,b)=>b.at-a.at),events:r.events,agenda:await dossierAgenda(member).catch(()=>null)};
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

 // ---- 9B: coach plan (draft private until published) ----
 const planOf=r=>r.plan||{draft:null,published:null,history:[]};
 async function relOf(member,{active=true}={}){
  if(!S.KEY.test(member||''))fail('request_invalid');
  const {doc}=await load(),r=doc.relations[member];if(!r||(active&&!r.active))fail('no_relation');return r;
 }
 async function planRead(member){const p=planOf(await relOf(member,{active:false}));
  return {ok:true,draft:p.draft,published:p.published,history:p.history.map(h=>({version:h.version,at:h.at}))};}
 async function planSave(member,plan){if(!R.planOk(plan))fail('plan_invalid');await relOf(member);
  await change(()=>[{op:'plan_draft',member,plan,at:now()}]);return planRead(member);}
 async function planPublish(member){const r=await relOf(member);if(!planOf(r).draft)fail('not_found');
  const doc=await change(()=>[{op:'plan_publish',member,at:now()}]),v=doc.relations[member].plan.published.version;
  try{await achieve.notice(member,{key:'coach-plan-'+v,title:'Nieuw schema van Youri',body:'Je vindt het bij Van je coach.'});}catch{}
  return planRead(member);}
 async function planMine(member){const {doc}=await load(),r=doc.relations[member];
  return {ok:true,active:!!r?.active,plan:r?.active&&r.plan?.published?r.plan.published:null};}
 // ---- 9B: private sparring with Youri AI (fixed rules; trainer-only) ----
 async function sparRead(member){const r=await relOf(member,{active:false});return {ok:true,consent:!!(r.active&&r.consent),messages:r.spar||[]};}
 async function sparSend(member,text){
  if(typeof text!=='string'||!text.trim()||text.length>2000)fail('request_invalid');
  const r=await relOf(member),d=await dossier(member),p=planOf(r);
  const ans=Spar.reply(text,{name:name(member).split('@')[0],consent:consented(r),dossier:consented(r)?d:null,plan:p.draft?.plan||p.published?.plan||null});
  const t=now();
  await change(()=>[{op:'spar_add',member,msg:{id:rid('s'),at:t,role:'trainer',text,draft:null}},{op:'spar_add',member,msg:{id:rid('s'),at:t+1,role:'youri',text:ans.text,draft:ans.draft}}]);
  return sparRead(member);
 }
 // ---- 9B: progress photos ----
 const store9=x=>{if(!x||x.ok!==true)fail(x?.code||'store_unavailable');return x;};
 async function photoPut(member,b){
  const r=(await load()).doc.relations[member];if(!r||!r.active)fail('no_relation');if(!r.consent)fail('no_consent');
  const note=typeof b.note==='string'?b.note.slice(0,200):'';
  store9(await store.photoPut({trainer:ownerActor,member,id:rid('ph'),at:now(),mime:b.mime,data:b.data,note}));return {ok:true};
 }
 const photoList=async(member,who)=>{if(!S.KEY.test(member||''))fail('request_invalid');return {ok:true,photos:store9(await store.photoList({trainer:ownerActor,member,who})).photos};};
 const photoGet=async(member,id,who)=>{if(!S.KEY.test(member||'')||typeof id!=='string')fail('request_invalid');
  const g=store9(await store.photoGet({trainer:ownerActor,member,id,who}));return {ok:true,mime:g.mime,data:g.data};};
 async function photoReview(member,id,comment){
  if(!S.KEY.test(member||'')||typeof id!=='string'||typeof comment!=='string'||comment.length>1000)fail('request_invalid');
  store9(await store.photoReview({trainer:ownerActor,member,id,comment,at:now()}));
  if(comment.trim())try{await achieve.notice(member,{key:'coach-photo-'+id,title:'Youri heeft je foto bekeken',body:'Lees zijn reactie bij Van je coach.'});}catch{}
  return {ok:true};
 }

 // ---- 9C: agenda ----
 const st=x=>{if(!x||x.ok!==true)fail(x?.code||'store_unavailable');return x;};
 const apptRows=async(from,to,member)=>st(await store.apptList({trainer:ownerActor,from,to,...(member?{member}:{})})).rows;
 const withName=a=>({...a,name:name(a.member),end:G.endTime(a),color:G.colorOf(a.type)});
 async function people(){
  const [ov,{doc}]=await Promise.all([overview(),load()]),seen=new Map();
  for(const row of ov.members||[])seen.set(row.actor,{member:row.actor,name:name(row.actor),pt:false});
  for(const [m,r] of Object.entries(doc.relations))if(r.active)seen.set(m,{member:m,name:name(m),pt:true});
  return [...seen.values()].sort((a,b)=>Number(b.pt)-Number(a.pt)||a.name.localeCompare(b.name));
 }
 async function agendaList(b){
  if(!G.validDate(b.from)||!G.validDate(b.to)||b.from>b.to||(Date.parse(b.to)-Date.parse(b.from))/S.DAY>G.LIMITS.range_days)fail('request_invalid');
  if(b.member!==undefined&&b.member!==null&&!S.KEY.test(b.member))fail('request_invalid');
  const [rows,{doc}]=await Promise.all([apptRows(b.from,b.to,b.member||undefined),load()]);
  return {ok:true,rows:rows.map(a=>({...withName(a),pt:doc.relations[a.member]?.active===true}))};
 }
 const notify=async(member,key,title,body)=>{try{await achieve.notice(member,{key,title,body,category:'afspraak'});}catch{}};
 const REPEAT_TEXT={weekly:'elke week',biweekly:'elke 2 weken',monthly:'elke maand'};
 async function agendaCreate(b){
  const a={};for(const f of G.FIELDS)a[f]=b[f];
  if(!G.apptOk(a)||!G.REPEATS.includes(b.repeat??''))fail('request_invalid');
  if(!(await people()).some(p=>p.member===a.member))fail('not_found');
  const dates=G.series(a.date,b.repeat||''),series=dates.length>1?rid('se'):null,t=now();
  const rows=dates.map(date=>({id:rid('ap'),...a,date,series,at:t}));
  st(await store.apptPut({trainer:ownerActor,today:day(t),rows}));
  const same=(await apptRows(a.date,a.date)).filter(x=>x.id!==rows[0].id);
  await notify(a.member,'agenda-new-'+rows[0].id,'Nieuwe afspraak met Youri',
   `${a.type} op ${dayLabel(a.date)} om ${a.time}${series?`, daarna ${REPEAT_TEXT[b.repeat]} (12 keer)`:''}.`);
  return {ok:true,created:rows.length,id:rows[0].id,overlaps:G.overlaps({...a,id:rows[0].id},same).length};
 }
 const EDITABLE=['date','time','duration','type','location','note','private_note','reminder'];
 async function agendaUpdate(b){
  const extra=Object.keys(b).filter(k=>!['operation','id','revision',...EDITABLE].includes(k));
  if(extra.length||typeof b.id!=='string'||!Number.isInteger(b.revision))fail('request_invalid');
  const set={};for(const k of EDITABLE)if(b[k]!==undefined)set[k]=b[k];
  const old=st(await store.apptGet({trainer:ownerActor,id:b.id})).row;
  const u=st(await store.apptUpdate({trainer:ownerActor,id:b.id,revision:b.revision,set,at:now()})).row;
  if(u.status==='planned'&&(u.date!==old.date||u.time!==old.time))
   await notify(u.member,`agenda-move-${u.id}-${u.revision}`,'Afspraak verzet',`${u.type}: nu op ${dayLabel(u.date)} om ${u.time}.`);
  return {ok:true,row:withName(u)};
 }
 async function agendaCancel(b){
  if(typeof b.id!=='string'||!Number.isInteger(b.revision)||typeof (b.following??false)!=='boolean')fail('request_invalid');
  const row=st(await store.apptGet({trainer:ownerActor,id:b.id})).row;
  if(row.revision!==b.revision)fail('store_conflict');
  let targets=[row];
  if(b.following&&row.series){targets=[];
   for(let i=0;i<4;i++){const from=G.addDays(row.date,i*120+(i?1:0)),to=G.addDays(row.date,(i+1)*120);
    targets.push(...(await apptRows(from,to,row.member)).filter(x=>x.series===row.series&&x.status==='planned'));}}
  else if(row.status!=='planned')targets=[];
  const t=now();let n=0,stop=null;
  // One row at a time: if another change gets in between, stop there, but still tell the member what was cancelled.
  for(const x of targets){const r=await store.apptUpdate({trainer:ownerActor,id:x.id,revision:x.id===row.id?b.revision:x.revision,set:{status:'cancelled'},at:t});
   if(!r||r.ok!==true){stop=r?.code||'store_unavailable';break;}n++;}
  if(n===1)await notify(row.member,'agenda-cancel-'+row.id,'Afspraak geannuleerd',`${row.type} op ${dayLabel(row.date)} om ${row.time} gaat niet door.`);
  if(n>1)await notify(row.member,'agenda-cancel-'+row.id,'Afspraken geannuleerd',`${n} afspraken (${row.type}) vanaf ${dayLabel(row.date)} gaan niet door.`);
  if(stop)fail(stop);
  return {ok:true,cancelled:n};
 }
 async function agendaAttendance(b){
  if(typeof b.id!=='string'||!Number.isInteger(b.revision)||!G.ATTENDANCE.includes(b.attendance))fail('request_invalid');
  const row=st(await store.apptGet({trainer:ownerActor,id:b.id})).row;
  if(row.status!=='planned'||G.startMs(row.date,row.time)>now())fail('request_invalid'); // only for sessions that took place (or should have)
  return {ok:true,row:withName(st(await store.apptUpdate({trainer:ownerActor,id:b.id,revision:b.revision,set:{attendance:b.attendance},at:now()})).row)};
 }
 async function agendaMine(member){
  const today=day(now()),rows=await apptRows(G.addDays(today,-14),G.addDays(today,56),member);
  const t=now();return {ok:true,today:day(t),time:G.clockOf(t),rows:rows.map(a=>({...G.memberView(a),color:G.colorOf(a.type)}))};
 }
 async function dossierAgenda(member){
  const t=now(),today=day(t),month=today.slice(0,7),rows=await apptRows(month+'-01',G.addDays(today,62),member);
  const inMonth=rows.filter(a=>a.date.slice(0,7)===month),count=f=>inMonth.filter(f).length;
  return {upcoming:rows.filter(a=>a.status==='planned'&&G.startMs(a.date,a.time)>t).slice(0,5).map(withName),
   past:inMonth.filter(a=>G.startMs(a.date,a.time)<=t).reverse().slice(0,10).map(withName),
   month:{attended:count(a=>a.attendance==='attended'),no_show:count(a=>a.attendance==='no_show'),excused:count(a=>a.attendance==='excused'),
    cancelled:count(a=>a.status==='cancelled'),planned:count(a=>a.status==='planned'&&!a.attendance)}};
 }
 // Reminders: the notice key holds date+time, so a moved appointment reminds again; the same key never twice.
 async function agendaTick(){
  if(ownerActor!==billing.OWNER_ACTOR)return;
  const t=now(),today=day(t);
  // Created inside its own reminder window: the 'Nieuwe afspraak' notice is the reminder.
  for(const a of await apptRows(today,G.addDays(today,2)))if(G.due(a,t)&&a.created_at<G.startMs(a.date,a.time)-a.reminder*60000)
   await notify(a.member,`agenda-remind-${a.id}-${a.date}-${a.time}`,'Herinnering: '+a.type,`${dayLabel(a.date)} om ${a.time}${a.location?' · '+a.location:''}.`);
 }

 async function tick(){if(ownerActor===billing.OWNER_ACTOR){await sync({notify:true});await agendaTick().catch(()=>{});}}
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
    if(op==='coach_plan_read')return await planRead(body.member);
    if(op==='coach_plan_save')return await planSave(body.member,body.plan);
    if(op==='coach_plan_publish')return await planPublish(body.member);
    if(op==='coach_spar_read')return await sparRead(body.member);
    if(op==='coach_spar_send')return await sparSend(body.member,body.text);
    if(op==='coach_photo_list')return await photoList(body.member,'trainer');
    if(op==='coach_photo_get')return await photoGet(body.member,body.id,'trainer');
    if(op==='coach_photo_review')return await photoReview(body.member,body.id,body.comment);
    if(op==='agenda_types'){const t=now();return {ok:true,types:G.TYPES,today:day(t),time:G.clockOf(t)};}
    if(op==='agenda_people')return {ok:true,people:await people()};
    if(op==='agenda_list')return await agendaList(body);
    if(op==='agenda_create')return await agendaCreate(body);
    if(op==='agenda_update')return await agendaUpdate(body);
    if(op==='agenda_cancel')return await agendaCancel(body);
    if(op==='agenda_attendance')return await agendaAttendance(body);
    return await members();
   }
   if(actor===ownerActor||actor===billing.OWNER_ACTOR||!S.KEY.test(actor||''))return {ok:false,code:'members_only'};
   if(op==='coach_consent_read')return await consentRead(actor);
   if(op==='coach_plan_mine')return await planMine(actor);
   if(op==='coach_photo_put')return await photoPut(actor,body);
   if(op==='coach_photo_mine')return await photoList(actor,'member');
   if(op==='coach_photo_mine_get')return await photoGet(actor,body.id,'member');
   if(op==='agenda_mine')return await agendaMine(actor);
   return await consentSet(actor,body.on);
  }catch(e){if(!KNOWN.has(e.message)&&e.message!=='store_unavailable'&&typeof process==='object'&&process.env.FMZ_QUIET!=='1')console.error('coach_v1',op,e.message); // local diagnostics: never member data
   return {ok:false,code:KNOWN.has(e.message)?e.message:'store_unavailable'};}
 }
 return Object.freeze({OPS,handle,tick,agendaTick,simShift,store});
}
module.exports=Object.freeze({create,OPS});
