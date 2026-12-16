'use strict';
// Youri AI day coaching sidecar (owner decisions OB-5 .. OB-10).
//
// One card, four day situations, all PROPOSALS the member confirms (OB-1):
//   short       "weinig tijd": little_time.shorten with supersets + approved substitutes
//   light       low recovery check-in (score <= 3): lighter version, never heavier
//   substitute  other equipment: only from the fixed substitution list
//   missed      missed session: move this week / motivation only / next free day,
//               plus a ~20% restart week after 2+ weeks without training
//               (confirmed together with the chosen option; see missedConfirmation)
// A confirmed short/light/substitute day can be REGISTERED (OB-10) through the
// existing workout12 registration path (action youri_day_register). PT clients
// (Route A) confirm one-day changes themselves and their trainer gets a short
// note (OB-9); permanent schedule changes stay with the trainer.
//
// Proposals, confirmed moves and trainer notes live in process memory (like the
// slice-1 sidecar). Only the registration is durable (see registration.cjs).
const L=require('./little_time.cjs'),D=require('./day_rules.cjs'),G=require('./entitlement.cjs'),F=require('./fixtures.cjs');
const X=require('./exercise_library.cjs'),R=require('./registration.cjs');
const OPS=Object.freeze(['youri_day_read','youri_day_propose','youri_day_decide','youri_day_register','youri_trainer_notes','youri_trainer_note_seen']);
const LANG=['nl','en','de'];
const AVATAR='/youri-ai-avatar.webp';
const DAY_MS=86400000;
const WEEKS_OPTIONS=Object.freeze([0,1,2,3]);
const exact=(x,n)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...n].sort().join('|');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const fail=code=>{throw new Error(code);};
const pick=(x,l)=>Array.isArray(x)?x[l]:String(x);

// Route A (PT) plan adapter: the trainer's sets/reps/load are copied as they
// are. There is no rule-bound timing (Decision 0047 W1), so a Route A plan is
// never shortened by minutes; light and substitute need no timing.
function fromRouteAPlan(state){
 if(state?.route!=='A')fail('route');
 const t=state.active?.training;
 if(!t||!Array.isArray(t.exercises)||!t.exercises.length)fail('session');
 const exercises=t.exercises.map(x=>{
  const sets=x.sets,s0=sets?.[0];
  if(!s0||!x.labels)fail('session');
  for(const s of sets)if(s.reps?.min!==s.reps?.max||s.reps.min!==s0.reps.min||L.canonical(s.load)!==L.canonical(s0.load)||s.rir!==s0.rir||s.rpe!==s0.rpe)fail('route_a_uniform');
  const lib=X.info(x.exercise_id);
  return {id:x.exercise_id,label:[x.labels.nl,x.labels.en,x.labels.de],role:'main',
   type:lib&&['push','pull','squat','hinge'].includes(lib.pattern)?'compound':'accessory',
   equipment:lib?lib.equipment:null,sets:sets.length,reps:s0.reps.min,rest:null,
   load:s0.load&&s0.load.value!==null?{value:s0.load.value,unit:s0.load.unit}:null,rir:s0.rir,rpe:s0.rpe};
 });
 const w={id:'route-a-'+t.workout_id+'-v'+state.active.version,title:['Training van je trainer','Your trainer\'s workout','Training deines Trainers'],exercises};
 D.validateDayWorkout(w);return w;
}

const NOTE={
 short:['{name} doet vandaag een {minutes}-minutenversie van {title}.','{name} is doing a {minutes}-minute version of {title} today.','{name} macht heute eine {minutes}-Minuten-Version von {title}.'],
 light:['{name} doet vandaag een lichtere versie van {title}.','{name} is doing a lighter version of {title} today.','{name} macht heute eine leichtere Version von {title}.'],
 substitute:['{name} doet vandaag {title} met vervangende oefeningen (andere spullen).','{name} is doing {title} today with substitute exercises (other equipment).','{name} macht heute {title} mit Ersatzübungen (andere Ausrüstung).'],
 registered:['{name} deed vandaag een aangepaste versie van {title} en heeft die geregistreerd.','{name} did an adapted version of {title} today and registered it.','{name} hat heute eine angepasste Version von {title} gemacht und registriert.'],
 tail:[' Aangepast door Youri AI voor één dag; het schema is niet gewijzigd.',' Adapted by Youri AI for one day; the schedule is unchanged.',' Von Youri AI für einen Tag angepasst; der Plan ist unverändert.'],
 client:['Je klant','Your client','Dein Kunde']
};
const fill=(t,v)=>t.replace(/\{(\w+)\}/g,(_,k)=>String(v[k]));

function create(model,{entitlementFor=F.entitlementFor,clientName=F.clientName,execute=null}={}){
 const proposals=new Map(),receipts=new Map(),moves=new Map(),notes=[];
 const run=execute||((account,payload)=>model.execute(account,payload));
 function primary(account,body,role='member'){
  if(!model.accounts.includes(account))fail('login_required');
  if(!exact(body,['workspace','version','operation','input']))fail('fixture_request');
  const v=model.views(account).find(x=>x.workspace===body.workspace);
  if(!v||v.version!==body.version)fail('version_conflict');
  if(v.role!==role)fail(role==='member'?'not_member':'fixture_scope');
  return v;
 }
 function gateFor(account,v){
  const e=entitlementFor(account,v);
  return G.gate({view:v,envelope:e?.envelope??null,expected:e?.expected??null,now:Number.isSafeInteger(v.state?.clock)?v.state.clock:NaN,allowRouteA:true});
 }
 const workoutView=(account,v)=>model.views(account).find(x=>x.actor===v.actor&&x.capabilities?.journey12===true)||null;
 function sessions(v){
  const out=[];
  if(v.state?.route==='B')(v.state.active?.training?.sessions||[]).forEach((s,i)=>{
   try{out.push({key:'plan:'+i,source:'plan',workout:L.fromRouteBSession(v.state,i),day:s.day,timed:true});}catch{/* untrusted source: not offered */}
  });
  if(v.state?.route==='A'){try{out.push({key:'plan:A',source:'plan',workout:fromRouteAPlan(v.state),day:null,timed:false});}catch{/* not offered */}}
  out.push({key:'demo',source:'synthetic_demo',workout:F.DEMO_WORKOUT,day:null,timed:true});
  return out;
 }
 function week(v){
  const today=D.localDay(v.state.clock),t=D.DAYS.indexOf(today.weekday);
  const dates=Object.fromEntries(D.DAYS.map((d,i)=>[D.localDay(v.state.clock+(i-t)*DAY_MS).date,d]));
  return {today,t,dates,start:D.localDay(v.state.clock-t*DAY_MS).date};
 }
 const registrations=(account,v)=>{const w=workoutView(account,v);return Array.isArray(w?.state?.youri_days)?w.state.youri_days:[];};
 function weekContext(account,v,list){
  const wk=week(v),regs=registrations(account,v);
  const done=[...new Set(regs.map(r=>wk.dates[r.date]).filter(Boolean))];
  const moved=(moves.get(v.actor)||[]).filter(m=>m.week===wk.start&&m.workspace===v.workspace);
  const planned=list.filter(s=>s.source==='plan'&&s.day);
  const candidates=planned.filter(s=>D.DAYS.indexOf(s.day)<wk.t&&!done.includes(s.day)&&!moved.some(m=>m.session===s.key));
  return {wk,done,moved,planned,candidates};
 }
 const equipmentOf=w=>[...new Set(w.exercises.map(e=>e.equipment).filter(x=>x!==null))].sort();
 function publicProposal(p){return p?structuredClone({id:p.id,kind:p.kind,status:p.status,session:p.session,source:p.source,title:p.title,
  input:p.input,result:p.result,choice:p.choice,registered:p.registered,plan_changed:false,
  applies_to:p.kind==='missed'?'this_week_only':'today_only',route:p.route,trainer_note:Boolean(p.note),version:p.version,
  // OB-7: a shown restart block is part of what "Ja" confirms; the text after
  // confirming names the chosen option and the restart (plan itself unchanged).
  restart_included:p.kind==='missed'?Boolean(p.result.restart):null,confirmation:p.confirmation??null}):null;}
 function current(v){
  const p=proposals.get(v.actor);
  if(!p||p.workspace!==v.workspace)return null;
  if(p.status==='pending'&&p.version!==v.version)p.status='stale';
  return p;
 }
 const base=gate=>({synthetic_only:true,avatar:AVATAR,gate,provider:{kind:'deterministic',external_ai:false},automatic_apply:false});
 function latestRecovery(v){
  const rows=(v.state?.recovery?.rows||[]).filter(r=>r.metric==='recovery'&&Number.isSafeInteger(r.value)&&r.value>=1&&r.value<=10);
  const r=rows.sort((a,b)=>a.day-b.day).at(-1);return r?{value:r.value,day:D.localDay(r.day).date}:null;
 }

 function read(account,body,ctx={}){
  if(!OPS.includes(body?.operation))fail('fixture_scope');
  if(body.operation==='youri_trainer_notes'||body.operation==='youri_trainer_note_seen')return trainer(account,body);
  const v=primary(account,body),gate=gateFor(account,v);
  if(body.operation==='youri_day_read'){
   if(!exact(body.input,[]))fail('fixture_request');
   if(gate.status!=='available')return {...base(gate),sessions:[],proposal:null,registrations:[]};
   const list=sessions(v),c=weekContext(account,v,list);
   const regs=registrations(account,v);
   return {...base(gate),today:c.wk.today,minute_options:[...L.MINUTE_OPTIONS],
    sessions:list.map(s=>({key:s.key,source:s.source,title:s.workout.title,day:s.day,can_short:s.timed,
     planned_minutes:s.timed?Math.ceil(L.totalSeconds(s.workout,s.workout.exercises)/60):null,exercises:s.workout.exercises.length,
     equipment:equipmentOf(s.workout)})),
    equipment_options:[...new Set(list.flatMap(s=>equipmentOf(s.workout)))].sort(),
    checkin:{recovery:latestRecovery(v),low_threshold:D.LOW_SCORE},
    missed:{route:v.state.route,candidates:c.candidates.map(s=>({key:s.key,title:s.workout.title,day:s.day})),weeks_options:[...WEEKS_OPTIONS],moved:c.moved.map(m=>({session:m.session,day:m.day}))},
    substitution_list:X.STATUS,motivation_status:D.MOTIVATION_STATUS,
    proposal:publicProposal(current(v)),registrations:regs.slice(-10).reverse()};
  }
  if(gate.status!=='available')fail('youri_locked');
  if(body.operation==='youri_day_propose')return propose(account,v,gate,body.input);
  if(body.operation==='youri_day_decide')return decide(account,v,gate,body.input);
  return register(account,v,gate,body.input,ctx);
 }

 function propose(account,v,gate,input){
  const kind=input?.kind,keys={short:['kind','session','language','minutes','equipment','supersets','substitutions'],light:['kind','session','language','scores','complaint'],
   substitute:['kind','session','language','equipment'],missed:['kind','session','language','weeks_without_training']}[kind];
  if(!keys||!exact(input,keys)||!LANG.includes(input.language))fail('fixture_request');
  const l=LANG.indexOf(input.language),list=sessions(v),s=list.find(x=>x.key===input.session);
  if(!s)fail('fixture_request');
  let result;
  if(kind==='short'){
   if(!s.timed)fail('route_a_no_timing');
   if(typeof input.supersets!=='boolean'||typeof input.substitutions!=='boolean')fail('fixture_request');
   const r=L.shorten(s.workout,{minutes:input.minutes,equipment:input.equipment,supersets:input.supersets,substitutions:input.substitutions},input.language);
   result={...structuredClone(r),kind:'short',title:pick(s.workout.title,l)};
  }else if(kind==='light')result=structuredClone(D.lighter(s.workout,{scores:input.scores,complaint:input.complaint},input.language));
  else if(kind==='substitute')result=structuredClone(D.substitute(s.workout,{equipment:input.equipment},input.language));
  else{
   if(!Number.isSafeInteger(input.weeks_without_training)||!WEEKS_OPTIONS.includes(input.weeks_without_training))fail('fixture_request');
   const c=weekContext(account,v,list);
   // Already moved this week (confirmed earlier): a clear informational answer
   // that says where it went, instead of a bare request error.
   const movedTo=v.state.route==='B'?c.moved.find(m=>m.session===s.key):null;
   if(movedTo)result=structuredClone(D.alreadyMoved({session:{key:s.key,title:s.workout.title},day:s.day,movedTo:movedTo.day},input.language));
   else{
    if(v.state.route==='B'&&!c.candidates.some(x=>x.key===s.key))fail('not_missed');
    if(v.state.route!=='B'&&s.source!=='plan')fail('fixture_request');
    const weekList=c.planned.map(x=>({key:x.key,day:x.day,heavy:D.heavy(x.workout)}));
    result=structuredClone(D.missed({session:{key:s.key,title:s.workout.title},week:weekList,today:c.wk.today.weekday,done:c.done,moved:c.moved.map(m=>m.day),
     weeksWithout:input.weeks_without_training,route:v.state.route},input.language));
    result.restart=input.weeks_without_training>=D.RESTART_WEEKS?structuredClone(D.restart(list.filter(x=>x.source==='plan').map(x=>x.workout),input.language)):null;
   }
  }
  const id=L.hash({actor:v.actor,workspace:v.workspace,version:v.version,kind,input,result:result.input_hash??L.hash(result)});
  const old=proposals.get(v.actor);
  if(old&&old.status==='pending'&&old.id!==id)old.status='superseded';
  const p=old&&old.id===id&&old.status==='pending'?old:{id,kind,actor:v.actor,workspace:v.workspace,version:v.version,session:s.key,source:s.source,
   title:s.workout.title,day:D.localDay(v.state.clock),input:structuredClone(input),result,choice:null,registered:null,route:v.state.route,note:null,
   status:result.status==='proposal'?'pending':'informational',decisions:[],account};
  proposals.set(v.actor,p);
  return {...base(gate),proposal:publicProposal(p)};
 }

 function decide(account,v,gate,input){
  if(!exact(input,['proposal','decision','requestId','choice'])||!['confirm','decline'].includes(input.decision)||!uuid(input.requestId)||typeof input.proposal!=='string')fail('fixture_request');
  const key=v.actor+':'+input.requestId,raw=JSON.stringify(input),prior=receipts.get(key);
  if(prior){if(prior!==raw)fail('duplicate_conflict');return {...base(gate),proposal:publicProposal(proposals.get(v.actor)),idempotent:true};}
  const p=current(v);
  if(!p||p.id!==input.proposal)fail('fixture_request');
  if(p.status==='stale')fail('version_conflict');
  if(p.status!=='pending')fail('fixture_request');
  let choice=null;
  if(input.decision==='confirm'&&p.kind==='missed'){
   const c=input.choice;
   if(!exact(c,['option','day'])||!Object.hasOwn(p.result.options,c.option))fail('fixture_request');
   const o=p.result.options[c.option];
   if(c.option==='motivate'&&c.day!==null||c.option==='move_week'&&!o.days.includes(c.day)||c.option==='next_free'&&c.day!==o.day)fail('fixture_request');
   choice={option:c.option,day:c.day,next_week:c.option==='next_free'?o.next_week:false};
  }else if(input.choice!==null)fail('fixture_request');
  p.status=input.decision==='confirm'?'confirmed':'declined';p.choice=choice;
  p.decisions.push({decision:input.decision,request_id:input.requestId,version:v.version});
  receipts.set(key,raw);
  if(p.status==='confirmed'){
   if(p.kind==='missed')p.confirmation=D.missedConfirmation(p.result,choice,p.input.language);
   // A confirmed move is a note for THIS week only; the accepted plan is not edited.
   if(choice&&choice.option!=='motivate'&&!choice.next_week){
    const list=(moves.get(v.actor)||[]).filter(m=>m.session!==p.session||m.week!==week(v).start);
    list.push({session:p.session,day:choice.day,week:week(v).start,workspace:v.workspace});moves.set(v.actor,list);
   }
   // OB-9: PT client confirmed a one-day change -> short note for the trainer.
   if(p.route==='A'&&['short','light','substitute'].includes(p.kind))p.note=addNote(account,v,p);
  }
  return {...base(gate),proposal:publicProposal(p),idempotent:false};
 }

 function addNote(account,v,p){
  const name=clientName(account);
  const text=[0,1,2].map(l=>fill(NOTE[p.kind][l],{name:name||NOTE.client[l],minutes:p.input.minutes,title:pick(p.title,l)})+NOTE.tail[l]);
  const note={id:L.hash({proposal:p.id,kind:'youri_day_change'}),kind:'youri_day_change',workspace:v.workspace,member:v.actor,
   proposal:p.id,day:p.day.date,text,status:'pending',history:[{status:'pending',at:v.state.clock}]};
  notes.push(note);return note.id;
 }

 function register(account,v,gate,input,ctx){
  if(!exact(input,['proposal','requestId','sets'])||!uuid(input.requestId)||typeof input.proposal!=='string'||!Array.isArray(input.sets))fail('fixture_request');
  const key=v.actor+':register:'+input.requestId,raw=JSON.stringify(input),prior=receipts.get(key);
  if(prior){if(prior.raw!==raw)fail('duplicate_conflict');return {...base(gate),proposal:publicProposal(proposals.get(v.actor)),registration:prior.registration,idempotent:true};}
  const p=current(v);
  if(!p||p.id!==input.proposal||p.status!=='confirmed'||!R.KINDS.includes(p.kind)||p.result.status!=='proposal')fail('fixture_request');
  if(p.registered)fail('youri_already_registered');
  // Only the adapted exercises and sets of the confirmed proposal, each exactly once.
  const wanted=new Map(p.result.exercises.map(x=>[x.id,x]));
  const bySet=new Map();
  for(const s of input.sets){
   if(!exact(s,['exercise','index','reps','load','rir','rpe','completed'])||!wanted.has(s.exercise))fail('youri_set');
   const k=s.exercise+':'+s.index;if(bySet.has(k)||!Number.isSafeInteger(s.index)||s.index<1||s.index>wanted.get(s.exercise).sets)fail('youri_set');
   bySet.set(k,s);
  }
  const l=LANG.indexOf(p.input.language);
  const exercises=p.result.exercises.map(x=>({id:x.id,label:x.label,substitute:x.substitute?{id:x.substitute.id,label:x.substitute.label}:null,
   sets:Array.from({length:x.sets},(_,i)=>{const s=bySet.get(x.id+':'+(i+1));if(!s)fail('youri_set');
    const unit=x.load?.unit||'kg';
    return {index:i+1,reps:s.reps,load:s.load===null?null:{value:s.load,unit},rir:s.rir,rpe:s.rpe,completed:s.completed};})}));
  if(bySet.size!==exercises.reduce((n,x)=>n+x.sets.length,0))fail('youri_set');
  const entry={id:p.id,marker:R.MARKER,kind:p.kind,date:p.day.date,weekday:p.day.weekday,language:LANG[l],
   session:{key:p.session,source:p.source,title:pick(p.title,l)},plan_version:Number.isSafeInteger(v.state.active?.version)?v.state.active.version:null,plan_unchanged:true,exercises};
  R.validateEntry(entry);
  const w=workoutView(account,v);if(!w)fail('registration_unavailable');
  const payload={workspace:w.workspace,request_id:input.requestId,version:w.version,request:{action:'youri_day_register',data:{entry}}};
  const finish=result=>{
   p.registered={request_id:input.requestId,version:result.version,date:entry.date};
   if(p.note){const n=notes.find(x=>x.id===p.note);if(n){n.text=[0,1,2].map(i=>fill(NOTE.registered[i],{name:clientName(p.account)||NOTE.client[i],title:pick(p.title,i)})+NOTE.tail[i]);}}
   const registration={entry,workspace:w.workspace,version:result.version,idempotent:result.idempotent===true};
   receipts.set(key,{raw,registration});
   return {...base(gate),proposal:publicProposal(p),registration,idempotent:false};
  };
  const out=(ctx.execute||(x=>run(account,x)))(payload);
  return out&&typeof out.then==='function'?out.then(finish):finish(out);
 }

 function trainer(account,body){
  const v=primary(account,body,'trainer');
  const list=notes.filter(n=>n.workspace===v.workspace);
  if(body.operation==='youri_trainer_notes'){
   if(!exact(body.input,[]))fail('fixture_request');
   return {synthetic_only:true,avatar:AVATAR,notes:list.map(n=>({id:n.id,kind:n.kind,day:n.day,text:[...n.text],status:n.status})).reverse(),
    scope:'one_day_changes_only',private_chat:false,health_details:false};
  }
  if(!exact(body.input,['id'])||typeof body.input.id!=='string')fail('fixture_request');
  const n=list.find(x=>x.id===body.input.id);if(!n)fail('fixture_request');
  if(n.status!=='seen'){n.status='seen';n.history.push({status:'seen',at:v.state.clock});}
  return {synthetic_only:true,id:n.id,status:n.status};
 }
 return {read,OPS};
}
const instances=new WeakMap();
function forModel(model){if(!instances.has(model))instances.set(model,create(model));return instances.get(model);}
module.exports=Object.freeze({create,forModel,fromRouteAPlan,OPS,AVATAR});
