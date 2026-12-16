'use strict';
// Youri AI slice 1: "Weinig tijd vandaag".
// Pure, deterministic shortening of ONE planned session to an available number
// of minutes. No LLM, no provider, no I/O, no clock. The result is only a
// PROPOSAL; applying it is a separate explicit member decision elsewhere.
//
// Hard invariants (checked by checkNoIncrease before any result is returned):
//  - never more sets than planned, never other reps, load, RIR or RPE;
//  - rest only shortened down to the approved rule minimum (rest_min), never
//    below it, and never when rest_min is unknown (null);
//  - exercises are only kept or dropped, never added or substituted;
//  - warm-up/preparation overhead from the plan is never cut;
//  - the proposed duration is never longer than the available minutes.
const crypto=require('node:crypto');

const LANGS=['nl','en','de'];
const MINUTES_MIN=10,MINUTES_MAX=120;
const MINUTE_OPTIONS=Object.freeze([10,15,20,30,45]);
const ALWAYS_AVAILABLE=new Set(['none','bodyweight']);

const fail=code=>{throw new Error(code);};
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const str=x=>typeof x==='string'&&x.length>0&&x.length<=128;
function canonical(x){
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
const hash=x=>crypto.createHash('sha256').update(canonical(x)).digest('hex');
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}

// Same formula as training-rules-demo/model.js seconds(): setup + work + rest
// between sets. Kept identical so a plan's stored seconds can be re-verified.
const exerciseSeconds=e=>e.timing.setup_seconds+e.sets*e.reps*e.timing.rep_seconds+(e.sets-1)*e.rest;
const totalSeconds=(w,rows)=>w.overhead_seconds+rows.reduce((n,e)=>n+exerciseSeconds(e),0);

function labels(x){
 if(typeof x==='string'&&str(x))return [x,x,x];
 if(Array.isArray(x)&&x.length===3&&x.every(str))return [...x];
 fail('workout_label');
}
function validateWorkout(w){
 if(!w||typeof w!=='object'||Array.isArray(w))fail('workout');
 if(!str(w.id))fail('workout_id');
 labels(w.title);
 if(!int(w.overhead_seconds,0,3600))fail('workout_overhead');
 if(w.goal!==null&&!str(w.goal))fail('workout_goal');
 if(!Array.isArray(w.exercises)||w.exercises.length<1||w.exercises.length>30)fail('workout_exercises');
 const ids=new Set();
 for(const e of w.exercises){
  if(!e||typeof e!=='object'||!str(e.id)||ids.has(e.id))fail('exercise_id');ids.add(e.id);
  labels(e.label);
  if(!['main','support'].includes(e.role)||!['compound','accessory'].includes(e.type))fail('exercise_role');
  if(typeof e.priority!=='boolean'||typeof e.favorite!=='boolean')fail('exercise_flags');
  if(!Array.isArray(e.goals)||!e.goals.every(str))fail('exercise_goals');
  if(e.equipment!==null&&!str(e.equipment))fail('exercise_equipment');
  if(!int(e.sets,1,20)||!int(e.reps,1,100)||!int(e.rest,0,900))fail('exercise_dose');
  if(e.rest_min!==null&&(!int(e.rest_min,0,900)||e.rest_min>e.rest))fail('exercise_rest_min');
  if(!e.timing||!int(e.timing.rep_seconds,1,30)||!int(e.timing.setup_seconds,0,900))fail('exercise_timing');
  if(e.load!==null&&(!e.load||!Number.isFinite(e.load.value)||!str(e.load.unit)))fail('exercise_load');
  if(e.rir!==null&&!int(e.rir,0,10))fail('exercise_rir');
  if(e.rpe!==null&&!(Number.isFinite(e.rpe)&&e.rpe>=1&&e.rpe<=10))fail('exercise_rpe');
 }
}
function validateOptions(o){
 if(!o||typeof o!=='object'||Array.isArray(o))fail('options');
 const keys=Object.keys(o).sort().join('|');
 if(keys!=='equipment|minutes')fail('options');
 if(!int(o.minutes,MINUTES_MIN,MINUTES_MAX))fail('minutes');
 if(o.equipment!==null&&(!Array.isArray(o.equipment)||o.equipment.length>20||!o.equipment.every(str)||new Set(o.equipment).size!==o.equipment.length))fail('equipment');
}

// Deterministic importance: trainer priority, main role, compound, goal fit,
// member favourite, then original plan order. Lower tuple = more important.
function rank(w){
 return w.exercises.map((e,index)=>({e,index,goal:w.goal!==null&&e.goals.includes(w.goal)}))
  .sort((a,b)=>{
   const ka=[a.e.priority?0:1,a.e.role==='main'?0:1,a.e.type==='compound'?0:1,a.goal?0:1,a.e.favorite?0:1,a.index];
   const kb=[b.e.priority?0:1,b.e.role==='main'?0:1,b.e.type==='compound'?0:1,b.goal?0:1,b.e.favorite?0:1,b.index];
   for(let i=0;i<ka.length;i++)if(ka[i]!==kb[i])return ka[i]-kb[i];
   return 0;
  });
}
function why(item){
 const r=[];
 if(item.e.priority)r.push('trainer_priority');
 if(item.e.role==='main'&&item.e.type==='compound')r.push('main_compound');
 else if(item.e.role==='main')r.push('main');
 if(item.goal)r.push('goal_relevant');
 if(item.e.favorite)r.push('favorite');
 if(!r.length)r.push('support');
 return r;
}

const WORDS={
 reason:{
  trainer_priority:['door je trainer als prioriteit gemarkeerd','marked as a priority by your trainer','von deinem Trainer als Priorität markiert'],
  main_compound:['basisoefening voor meerdere spiergroepen','compound exercise for several muscle groups','Grundübung für mehrere Muskelgruppen'],
  main:['hoofdoefening in je schema','main exercise in your plan','Hauptübung in deinem Plan'],
  goal_relevant:['past bij je doel','fits your goal','passt zu deinem Ziel'],
  favorite:['jouw favoriet','your favourite','dein Favorit'],
  support:['aanvullende oefening','supporting exercise','ergänzende Übung']
 },
 unchanged:['Ongewijzigd. Waarom belangrijk: {why}.','Unchanged. Why it matters: {why}.','Unverändert. Warum wichtig: {why}.'],
 fewer_sets:['Sets {from} → {to}; herhalingen, gewicht en inspanning blijven gelijk.','Sets {from} → {to}; reps, load and effort stay the same.','Sätze {from} → {to}; Wiederholungen, Gewicht und Anstrengung bleiben gleich.'],
 shorter_rest:['Rust {from} → {to} sec, niet korter dan je schema toestaat.','Rest {from} → {to} s, not shorter than your plan allows.','Pause {from} → {to} s, nicht kürzer als dein Plan erlaubt.'],
 kept_because:['Waarom deze blijft: {why}.','Why this stays: {why}.','Warum diese bleibt: {why}.'],
 dropped_time:['Valt vandaag af om binnen {minutes} minuten te blijven; minder belangrijk dan de oefeningen die blijven.','Skipped today to stay within {minutes} minutes; less important than the exercises that stay.','Entfällt heute, um in {minutes} Minuten zu bleiben; weniger wichtig als die verbleibenden Übungen.'],
 dropped_equipment:['Valt vandaag af: geen {equipment} beschikbaar. Er wordt niets vervangen.','Skipped today: no {equipment} available. Nothing is substituted.','Entfällt heute: nicht verfügbar ({equipment}). Es wird nichts ersetzt.'],
 summary:['Voorstel van Youri AI: {kept} van {total} oefeningen in ongeveer {proposed} minuten (gepland: {planned} min). Niets wordt zwaarder dan je plan. Er verandert pas iets als jij bevestigt.','Youri AI proposal: {kept} of {total} exercises in about {proposed} minutes (planned: {planned} min). Nothing gets harder than your plan. Nothing changes until you confirm.','Vorschlag von Youri AI: {kept} von {total} Übungen in etwa {proposed} Minuten (geplant: {planned} Min). Nichts wird schwerer als dein Plan. Erst nach deiner Bestätigung ändert sich etwas.'],
 fits:['Je geplande training (ongeveer {planned} min) past al binnen {minutes} minuten. Er is geen aanpassing nodig.','Your planned workout (about {planned} min) already fits in {minutes} minutes. No change needed.','Dein geplantes Training (etwa {planned} Min) passt bereits in {minutes} Minuten. Keine Anpassung nötig.'],
 too_short:['In {minutes} minuten past zelfs de belangrijkste oefening niet veilig met opwarmen erbij (minimaal ongeveer {needed} min). Kies meer minuten; Youri AI verzint geen kortere variant.','Even the most important exercise does not fit safely in {minutes} minutes including warm-up (at least about {needed} min). Choose more minutes; Youri AI does not invent a shorter variant.','In {minutes} Minuten passt selbst die wichtigste Übung mit Aufwärmen nicht sicher (mindestens etwa {needed} Min). Wähle mehr Minuten; Youri AI erfindet keine kürzere Variante.'],
 nothing_available:['Met de gekozen spullen kan geen enkele geplande oefening. Youri AI vervangt in deze versie geen oefeningen.','None of the planned exercises is possible with the chosen equipment. Youri AI does not substitute exercises in this version.','Mit der gewählten Ausrüstung ist keine geplante Übung möglich. Youri AI ersetzt in dieser Version keine Übungen.'],
 warmup:['Opwarmen en klaarzetten blijven ongeveer {minutes} min, zoals gepland.','Warm-up and setup stay about {minutes} min, as planned.','Aufwärmen und Vorbereitung bleiben etwa {minutes} Min, wie geplant.'],
 equipment:{
  dumbbell:['dumbbells','dumbbells','Kurzhanteln'],band:['elastiek','resistance band','Widerstandsband'],mat:['mat','mat','Matte'],
  barbell:['halterstang','barbell','Langhantel'],kettlebell:['kettlebell','kettlebell','Kettlebell'],machine:['machine','machine','Gerät'],bench:['bank','bench','Bank']
 }
};
const fill=(template,values)=>template.replace(/\{(\w+)\}/g,(_,k)=>String(values[k]));
const equipmentName=(id,l)=>(WORDS.equipment[id]||[id,id,id])[l];
const joinWhy=(codes,l)=>codes.map(c=>WORDS.reason[c][l]).join('; ');
const minutesOf=sec=>Math.ceil(sec/60);

function available(e,equipment){
 if(equipment===null||e.equipment===null||ALWAYS_AVAILABLE.has(e.equipment))return true;
 return equipment.includes(e.equipment);
}

// Reduction ladder, one step at a time, stop as soon as the session fits:
//  1. fewer sets on supporting exercises (least important first, down to 1)
//  2. drop supporting exercises (least important first)
//  3. shorten rest of main exercises to the approved rule minimum
//  4. fewer sets on main exercises, evenly (most sets first), down to 2
//  5. drop main exercises (least important first; the most important stays)
//  6. last resort: the remaining exercise(s) down to 1 set
// Rationale: fewer exercises with at least 2 working sets each, instead of
// many exercises with a single set (owner question Q-LT1 in the design doc).
function reduce(w,rows,budget){
 const fits=()=>totalSeconds(w,rows)<=budget;
 const byLeastImportant=pred=>[...rows].reverse().find(pred);
 const mostSets=(pred)=>{let best=null;for(const r of [...rows].reverse())if(pred(r)&&(!best||r.sets>best.sets))best=r;return best;};
 const steps=[
  ()=>{const r=byLeastImportant(x=>x.role!=='main'&&x.sets>1);if(!r)return false;r.sets--;return true;},
  ()=>{const r=byLeastImportant(x=>x.role!=='main');if(!r)return false;rows.splice(rows.indexOf(r),1);return true;},
  ()=>{const r=byLeastImportant(x=>x.role==='main'&&x.rest_min!==null&&x.rest>x.rest_min&&x.sets>1);if(!r)return false;r.rest=r.rest_min;return true;},
  ()=>{const r=mostSets(x=>x.role==='main'&&x.sets>2);if(!r)return false;r.sets--;return true;},
  ()=>{if(rows.length<=1)return false;rows.pop();return true;},
  ()=>{const r=mostSets(x=>x.sets>1);if(!r)return false;r.sets--;return true;}
 ];
 for(const step of steps){while(!fits()&&step());if(fits())return true;}
 return fits();
}

function checkNoIncrease(workout,result){
 const planned=new Map(workout.exercises.map(e=>[e.id,e]));
 const seen=new Set();
 for(const x of result.exercises){
  const p=planned.get(x.id);
  if(!p||seen.has(x.id))fail('invariant_unknown_exercise');seen.add(x.id);
  if(x.sets>p.sets||x.sets<1)fail('invariant_sets');
  if(x.reps!==p.reps)fail('invariant_reps');
  if(canonical(x.load)!==canonical(p.load))fail('invariant_load');
  if(x.rir!==p.rir||x.rpe!==p.rpe)fail('invariant_effort');
  if(x.rest>p.rest)fail('invariant_rest_up');
  if(x.rest<p.rest&&(p.rest_min===null||x.rest<p.rest_min))fail('invariant_rest_floor');
 }
 for(const d of result.dropped)if(!planned.has(d.id)||seen.has(d.id))fail('invariant_dropped');
 if(result.exercises.length+result.dropped.length!==workout.exercises.length)fail('invariant_accounting');
 if(result.status==='proposal'&&result.proposed_seconds>result.minutes*60)fail('invariant_budget');
 return true;
}

function shorten(workout,options,language='nl'){
 validateWorkout(workout);validateOptions(options);
 const l=LANGS.indexOf(language);if(l<0)fail('language');
 const budget=options.minutes*60,planned=totalSeconds(workout,workout.exercises);
 const ranked=rank(workout);
 const missing=ranked.filter(x=>!available(x.e,options.equipment));
 const usable=ranked.filter(x=>available(x.e,options.equipment));
 const base={workout:workout.id,minutes:options.minutes,equipment:options.equipment===null?null:[...options.equipment],
  planned_seconds:planned,planned_minutes:minutesOf(planned),input_hash:hash({workout,options}),
  deterministic:true,provider:'none',automatic_apply:false,requires_member_confirmation:true,
  warmup:fill(WORDS.warmup[l],{minutes:minutesOf(workout.overhead_seconds)})};
 const droppedFor=(items,code,extra={})=>items.map(x=>({id:x.e.id,label:labels(x.e.label)[l],reason:code,
  explanation:code==='equipment'?fill(WORDS.dropped_equipment[l],{equipment:equipmentName(x.e.equipment,l)}):fill(WORDS.dropped_time[l],{minutes:options.minutes,...extra})}));
 if(!usable.length){
  const r={...base,status:'no_exercise',proposed_seconds:0,exercises:[],dropped:droppedFor(missing,'equipment'),summary:WORDS.nothing_available[l]};
  checkNoIncrease(workout,r);return freeze(r);
 }
 if(!missing.length&&planned<=budget){
  const r={...base,status:'fits',proposed_seconds:planned,
   exercises:workout.exercises.map(e=>({id:e.id,label:labels(e.label)[l],sets:e.sets,sets_planned:e.sets,reps:e.reps,rest:e.rest,rest_planned:e.rest,load:e.load,rir:e.rir,rpe:e.rpe,changed:false,reasons:[],explanation:''})),
   dropped:[],summary:fill(WORDS.fits[l],{planned:minutesOf(planned),minutes:options.minutes})};
  checkNoIncrease(workout,r);return freeze(r);
 }
 const rows=usable.map(x=>({...structuredClone(x.e),_rank:x}));
 const ok=reduce(workout,rows,budget);
 if(!ok){
  const top=rows[0],needed=workout.overhead_seconds+exerciseSeconds({...top,sets:1});
  const r={...base,status:'too_short',proposed_seconds:0,exercises:[],
   dropped:[...droppedFor(usable,'time'),...droppedFor(missing,'equipment')],
   needed_minutes:minutesOf(needed),summary:fill(WORDS.too_short[l],{minutes:options.minutes,needed:minutesOf(needed)})};
  checkNoIncrease(workout,r);return freeze(r);
 }
 const keptIds=new Set(rows.map(r=>r.id));
 const exercises=rows.map(r=>{
  const p=r._rank.e,codes=why(r._rank),parts=[];
  const setsChanged=r.sets!==p.sets,restChanged=r.rest!==p.rest;
  if(setsChanged)parts.push(fill(WORDS.fewer_sets[l],{from:p.sets,to:r.sets}));
  if(restChanged)parts.push(fill(WORDS.shorter_rest[l],{from:p.rest,to:r.rest}));
  parts.push(setsChanged||restChanged?fill(WORDS.kept_because[l],{why:joinWhy(codes,l)}):fill(WORDS.unchanged[l],{why:joinWhy(codes,l)}));
  return {id:r.id,label:labels(p.label)[l],sets:r.sets,sets_planned:p.sets,reps:r.reps,rest:r.rest,rest_planned:p.rest,
   load:structuredClone(r.load),rir:r.rir,rpe:r.rpe,changed:setsChanged||restChanged,reasons:codes,explanation:parts.join(' ')};
 });
 const proposed=totalSeconds(workout,rows);
 const r={...base,status:'proposal',proposed_seconds:proposed,proposed_minutes:minutesOf(proposed),exercises,
  dropped:[...droppedFor(usable.filter(x=>!keptIds.has(x.e.id)),'time'),...droppedFor(missing,'equipment')],
  summary:fill(WORDS.summary[l],{kept:exercises.length,total:workout.exercises.length,proposed:minutesOf(proposed),planned:minutesOf(planned)})};
 checkNoIncrease(workout,r);
 return freeze(r);
}

// Adapter: one session of the existing Route B accepted plan (domain.cjs
// state.active.training) to the normalized workout. Labels, equipment and
// goals come from the bound catalog; rest_min and timing from the exercise's
// own rule. A stored seconds mismatch means the source is not trusted.
function fromRouteBSession(state,sessionIndex){
 if(!state||state.route!=='B')fail('route');
 const training=state.active?.training,session=training?.sessions?.[sessionIndex];
 if(!int(sessionIndex)||!session)fail('session');
 const catalog=state.pair?.training?.fixture?.catalog,intake=state.pair?.training?.fixture?.intake;
 if(!catalog||catalog.id!==training.catalogId||catalog.version!==training.catalogVersion||!intake)fail('catalog_binding');
 const exercises=session.exercises.map((x,i)=>{
  const def=catalog.exercises.find(e=>e.id===x.exercise),rule=catalog.rules.find(r=>r.id===x.rule&&r.version===x.ruleVersion);
  if(!def||!rule)fail('catalog_binding');
  const e={id:x.exercise+'#'+i,label:def.label,role:x.role,type:x.type,priority:false,
   favorite:Array.isArray(intake.favorites)&&intake.favorites.includes(x.exercise),goals:[...def.goals],
   equipment:def.equipment,sets:x.sets,reps:x.reps,rest:x.rest,rest_min:rule.rest?.min??null,
   timing:{rep_seconds:rule.timing.rep_seconds,setup_seconds:rule.timing.setup_seconds},
   load:x.load===null?null:{value:x.load,unit:x.requestedUnit},rir:x.rir,rpe:x.rpe};
  if(exerciseSeconds(e)!==x.seconds)fail('time_binding');
  if(e.rest_min!==null&&e.rest_min>e.rest)e.rest_min=e.rest;
  return e;
 });
 const days={mon:['maandag','Monday','Montag'],tue:['dinsdag','Tuesday','Dienstag'],wed:['woensdag','Wednesday','Mittwoch'],thu:['donderdag','Thursday','Donnerstag'],fri:['vrijdag','Friday','Freitag'],sat:['zaterdag','Saturday','Samstag'],sun:['zondag','Sunday','Sonntag']}[session.day]||[session.day,session.day,session.day];
 const w={id:'plan-v'+state.active.version+'-session-'+sessionIndex,title:[`Training ${days[0]}`,`${days[1]} workout`,`Training ${days[2]}`],
  goal:str(intake.goal)?intake.goal:null,overhead_seconds:catalog.overhead_seconds,exercises};
 if(totalSeconds(w,exercises)!==session.seconds)fail('time_binding');
 validateWorkout(w);
 return w;
}

module.exports=Object.freeze({shorten,fromRouteBSession,checkNoIncrease,validateWorkout,exerciseSeconds,totalSeconds,rank,hash,canonical,MINUTE_OPTIONS,WORDS});
