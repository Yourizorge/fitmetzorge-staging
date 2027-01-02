'use strict';
// Youri AI-coach operations (LOCAL durable app). Free chat with Claude in Youri's voice,
// proposals the member confirms, own schemas, monthly limits and the AI credit.
// The data lives in the member_v1 document (member_v1/store.cjs). Youri never reads the chat:
// the owner operations only show proposals that wait for his yes (PT clients).
// Spec: docs/superpowers/specs/2026-12-19-ai-coach-design.md
const S=require('../member_v1/store.cjs'),G=require('../member_v1/gezondheid_toestemming.cjs'),R=require('./rules.cjs'),V=require('./veilig.cjs');
const OPS=Object.freeze(['coach_read','coach_consent','coach_send','coach_clear','coach_answer','coach_own_save','coach_own_stop','coach_profile','coach_allergies']);
const OWNER_OPS=Object.freeze(['owner_coach_waiting','owner_coach_decide','owner_coach_plans','owner_coach_plan_save','owner_coach_goals_save','owner_coach_spar']);
const ALLERGY_GROUP=Object.freeze({peanut:'pinda',nuts:'noten',milk:'melk',lactose:'lactose',gluten:'gluten',egg:'ei',fish:'vis',shellfish:'schaaldieren',soy:'soja',sesame:'sesam'});
const KEEP_DAYS=30,SPAR_LIMITS=Object.freeze({training:9,nutrition:9});
const D=require('../member_v1/doelen.js'); // dagdoelen (Youri 2026-12-27)
const CONSENT_VERSION='2026-12-27',SHOW_CHAT=100,ASK_MAX=2000; // R7: the consent text names the health answers (separate consent); 2026-12-27: also sleep and the day rhythm
// The logged sleep and the rhythm go to Claude only with a consent whose text names sleep.
const sleepOk=D.slaapMag,CONSENT_OLD='2026-12-23';
// An older open step for the daily goals is no longer right once the goals change.
const oudeStap=d=>(d.ai?.proposals||[]).filter(p=>p.kind==='goals'&&['open','waiting'].includes(p.status)).map(p=>({op:'ai_proposal_status',id:p.id,from:p.status,to:'expired'}));
const W={
 down:['Youri AI kan nu even niet antwoorden. Probeer het zo nog eens; er is niets van je tegoed gebruikt.','Youri AI cannot answer right now. Please try again in a moment; no credit was used.','Youri AI kann gerade nicht antworten. Versuch es gleich noch einmal; es wurde kein Guthaben verbraucht.'],
 placed:{training:['Gebruikt: {name}. Je trainingsschema staat nu bij Training. Je vorige schema blijft bewaard bij Mijn schema\'s. Wil je later iets veranderen? Vraag het me gewoon.','Used: {name}. Your training plan is now under Training. Your previous plan stays under My plans. Want to change something later? Just ask me.','Verwendet: {name}. Dein Trainingsplan steht jetzt unter Training. Dein vorheriger Plan bleibt unter Meine Pläne. Später etwas ändern? Frag mich einfach.'],
  nutrition:['Gebruikt: {name}. Je voedingsschema staat nu bij Voeding. Je vorige schema blijft bewaard bij Mijn schema\'s. Wil je later iets veranderen? Vraag het me gewoon.','Used: {name}. Your nutrition plan is now under Nutrition. Your previous plan stays under My plans. Want to change something later? Just ask me.','Verwendet: {name}. Dein Ernährungsplan steht jetzt unter Ernährung. Dein vorheriger Plan bleibt unter Meine Pläne. Später etwas ändern? Frag mich einfach.'],
  waiting:['Verstuurd naar Youri: {name}. Zodra hij het goedkeurt, staat het meteen op de juiste plek in de app.','Sent to Youri: {name}. As soon as he approves it, it goes straight to the right place in the app.','An Youri gesendet: {name}. Sobald er zustimmt, steht es direkt an der richtigen Stelle in der App.']},
 unfit:['Dat schema paste niet bij je keuzes (dagen, maaltijden, niveau of je klacht), dus ik laat het niet zien. Vraag het gerust opnieuw; er is geen schema van je tegoed afgegaan.',
  'That plan did not match your choices (days, meals, level or your complaint), so I am not showing it. Feel free to ask again; no plan was taken from your credit.',
  'Dieser Plan passte nicht zu deinen Angaben (Tage, Mahlzeiten, Niveau oder Beschwerden), darum zeige ich ihn nicht. Frag gern noch einmal; es wurde kein Plan von deinem Guthaben abgezogen.'],
 // Browsertest nepklanten 2026-12-22: a check code ("not valid: kcal_floor ...") never reaches the member.
 failed:['Het lukte me niet om een voorstel te maken dat binnen alle veiligheidsregels past. Vraag het gerust nog eens, of pas iets aan (bijvoorbeeld je doel of het aantal maaltijden). Er is geen schema van je tegoed afgegaan.',
  'I could not make a proposal that fits all the safety rules. Feel free to ask again, or change something (for example your goal or the number of meals). No plan was taken from your credit.',
  'Ich konnte keinen Vorschlag machen, der alle Sicherheitsregeln erfüllt. Frag gern noch einmal oder ändere etwas (zum Beispiel dein Ziel oder die Zahl der Mahlzeiten). Es wurde kein Plan von deinem Guthaben abgezogen.'],
 ready:['Je voorstel staat hieronder klaar. Bekijk het en tik op "Ja, gebruiken" als het goed is. Je kunt het daarna altijd nog laten aanpassen.','Your proposal is ready below. Have a look and tap "Yes, use it" if it is good. You can always have it adjusted later.','Dein Vorschlag steht unten bereit. Sieh ihn dir an und tippe auf "Ja, verwenden", wenn er passt. Du kannst ihn danach jederzeit anpassen lassen.'],
 low:['Voor een nieuw schema is je AI-tegoed niet genoeg. Bij Profiel → Abonnement zie je wanneer je nieuw tegoed krijgt.','Your AI credit is not enough for a new plan. Profile → Subscription shows when you get new credit.','Dein KI-Guthaben reicht nicht für einen neuen Plan. Unter Profil → Abo siehst du, wann du neues Guthaben bekommst.'],
 waiting:['Youri AI heeft een nieuw {kind} voorgesteld voor {name}. Het wacht op jouw goedkeuring.','',''],
 // Youri changed the schema of his PT client himself (owner_coach_plan_save): a bell notice from Youri, not a Youri AI chat line.
 saved:{title:{goals:['Youri heeft je dagdoelen aangepast','Youri updated your daily goals','Youri hat deine Tagesziele angepasst'],training:['Youri heeft je trainingsschema aangepast','Youri updated your training plan','Youri hat deinen Trainingsplan angepasst'],
   nutrition:['Youri heeft je voedingsschema aangepast','Youri updated your nutrition plan','Youri hat deinen Ernährungsplan angepasst']},
  body:{training:['Je ziet het nieuwe schema bij Training.','You will find the new plan under Training.','Du findest den neuen Plan unter Training.'],
   goals:['Je ziet je nieuwe dagdoelen bij Training en Herstel.','You will find your new daily goals under Training and Recovery.','Du findest deine neuen Tagesziele unter Training und Erholung.'],
   nutrition:['Je ziet het nieuwe schema bij Voeding.','You will find the new plan under Nutrition.','Du findest den neuen Plan unter Ernährung.']}}
};
const li=l=>Math.max(0,['nl','en','de'].indexOf(l));
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=(code,extra)=>({ok:false,code,...extra});
// Review r7: the app is 18+ (member_v1/store.cjs profile_put: 18-120). An age of 12-17 stored before that rule gives a clear
// code instead of a generic error; the app says it plainly (member_v1/coach.js failText).
const underage=age=>Number.isSafeInteger(age)&&age<18;
const dayOf=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
// Text with a check code from the rules (claude_chat tool errors) is not for a member's eyes.
const TECH=/not valid:|kcal_(hard_)?floor|excluded:|unknown_exercise|protein_low|fat_low|does not follow the member|unsafe adjustment|standard floor|\b(strain|postnatal|stretch|balance|too_long|too_short|gentle|timed|jump|full_body_in_a_row|gear):[a-z]|barbell_basics|changes nothing/i;
const memberText=(t,lang)=>TECH.test(String(t||''))?W.failed[li(lang)]:t;
// The member's own intake answers for Youri AI (browsertest nepklanten 2026-12-22: goal, place, minutes, diet, note, after a birth).
// R7 (AVG art. 9): the after-birth details only with the member's own consent for the health answers.
const intakeFor=d=>{const i=d?.intake;return i&&typeof i==='object'?Object.fromEntries(Object.entries({goal:i.goal,level:i.level,place:i.place,minutes:i.minutes,days:i.days,weekdays:i.weekdays,food:i.food,meals:i.meals,
 wish:String(i.wish||'').trim()||null,postpartum:G.postpartum(d)||undefined}).filter(([,v])=>v!==undefined)):null;};
// The health answers for Claude: only with that consent; without it 'not shared' (the rules then use the careful standard).
const screeningFor=d=>{const h=G.health(d);return h===G.UNKNOWN?'not shared':h;};
// The intake diet as blocked foods, also for members whose intake was saved before the diet went into the profile (testronde 3).
const DIET=Object.freeze({flexitarisch:['vlees','vis'],vegetarisch:['vlees','vis'],veganistisch:['vlees','vis','zuivel','ei','honing']});
const VEG=/vegetari|vegan|flexitar/i; // testronde 3: "meestal vegetarisch" = no meat or fish in the schema

// isPt (review 2026-12-22): a PT client = coach relation OR Personal Coaching grant (also with a Youri AI subscription).
// Youri coaches them himself: Youri AI does not answer them in the chat and every AI change of their schema waits for him.
// shares: the client shares their data with Youri (coach relation consent); without it Youri sees no app data.
function create({store,coach=null,mode='off',check,spend,slugs,ownerActor,isClient=async()=>false,isPt=null,shares=async()=>true,personFor=async()=>({}),
 summaryExtra=async()=>({}),notifyOwner=async()=>{},notice=async()=>{},langFor=()=>'nl',onUsage=async()=>{},now=()=>Date.now()}){
 // true / false; throws when it cannot be checked (callers refuse then, never "not PT").
 const ptOf=a=>(isPt||isClient)(a).then(x=>x===true);
 const queues=new Map();
 const serial=(key,fn)=>{const p=(queues.get(key)||Promise.resolve()).then(fn,fn);const tail=p.catch(()=>{});queues.set(key,tail);
  tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});return p;};
 // build(doc) -> mutations; retried once when another part of the app wrote the document meanwhile.
 const change=(key,build)=>serial(key,async()=>{
  for(let i=0;;i++){const doc=await store.load(key);const muts=build(doc);if(!muts.length)return doc;
   try{await store.apply(key,doc.revision,muts);return store.load(key);}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}});
 const idOf=(p,at)=>p+at.toString(36)+'-'+Math.random().toString(36).slice(2,7);
 const visible=d=>d.ai.proposals.filter(p=>p.status==='open'||p.status==='waiting');
 async function person(actor,doc){
  const base=await personFor(actor,doc).catch(()=>({}))||{},pr=doc.profile||{};
  const weight=[...(doc.body||[])].reverse().find(b=>b.weight!==null)?.weight??base.weight??null;
  return {sex:pr.sex||null,age:pr.age??base.age??null,height:pr.height??base.height??null,weight,target:pr.target??null,
   excluded:[...new Set([...(pr.excluded||[]),...(Array.isArray(base.excluded)?base.excluded:[]),...(DIET[doc.intake?.food]||[])].map(x=>String(x).trim().toLowerCase()).filter(Boolean))].slice(0,40)};
 }
 // What the app itself works out for this member (member_v1/doelen.js); Claude never chooses these numbers.
 const doelIn=(d,p)=>({ritme:d.ritme||null,weight:p.weight??null,age:p.age??null,health:G.health(d),pp:G.postpartum(d),steps:d.steps,goals:d.goals,today:dayOf(now())});
 const doelenVoor=(d,p)=>D.bereken(doelIn(d,p));
 async function available(actor){
  if(mode==='off'||!coach)return {available:false,credit:{ok:false,code:'ai_off'}};
  if(await ptOf(actor).catch(()=>true))return {available:false,pt:true,credit:{ok:false,code:'pt_client'}};
  const c=await check(actor,'coach_chat').catch(()=>({ok:false,code:'store_unavailable'}));
  return {available:c.ok||c.code==='ai_credit_empty',credit:c.ok?{ok:true}:{ok:false,code:c.code}};
 }
 async function view(actor,doc){
  let d=doc||await store.load(actor);const a=await available(actor);
  // Chats are kept 30 days (spec): older messages go when the member opens Youri AI.
  const before=now()-KEEP_DAYS*864e5;
  if(d.ai.chat.some(m=>m.at<before))d=await change(actor,()=>[{op:'ai_prune',before}]);
  return {ok:true,pt:false,...a,consent:d.ai.consent,chat:d.ai.chat.slice(-SHOW_CHAT),proposals:visible(d),plans:{training:d.plans.training,nutrition:d.plans.nutrition},check:checkDue(d,now()),
   left:R.left(d,now()),profile:d.profile,
   // The highest effort for this member (0-10), for the RPE text and choice in Training (testronde 3, Fleur after a birth): null = no limit.
   maxRpe:R.maxRpe({health:G.health(d),age:d.profile?.age??null,postpartum:G.postpartum(d)}),prefs:d.ai.prefs||{training:null,nutrition:null},month:R.monthKey(now())};
 }
 async function summary(actor,d,p){
  const since=dayOf(now()-7*864e5),recent=map=>Object.fromEntries(Object.entries(map||{}).filter(([k])=>k>=since));
  // The whole current schema (also rest, load, kcal and macros), so an adjustment keeps what the member did not ask to change.
  const plan=x=>x&&(x.days?{name:x.name,source:x.source,...(x.cardio?{cardio:x.cardio}:{}),days:x.days.map(dd=>({day:dd.day,exercises:dd.exercises.map(e=>({slug:e.slug,sets:e.sets,reps:e.reps,rest:e.rest,load:e.load,...(e.sec?{sec:true}:{})}))}))}
   :{name:x.name,source:x.source,kcal:x.kcal,meals:x.meals.map(m=>({name:m.name,moment:m.moment,items:(m.items||[]).map(i=>({name:i.name,grams:i.grams,kcal:i.kcal,protein:i.protein,carbs:i.carbs,fat:i.fat}))}))});
  const known=R.known(p);
  // What the member logged themselves (diary), so Youri AI knows what they actually do.
  // Own schemas (current and older) use keys own:<plan>:<day>[:<exercise>:<set>]; turn them into names.
  const DAYS={mon:'maandag',tue:'dinsdag',wed:'woensdag',thu:'donderdag',fri:'vrijdag',sat:'zaterdag',sun:'zondag'};
  const ownPlans=[d.plans?.training,...(d.plans?.history||[]).filter(h=>h.kind==='training')].filter(x=>x?.id&&x.days);
  const own=key=>{const m=/^own:(.+):(mon|tue|wed|thu|fri|sat|sun)(?::(\d+):(\d+))?$/.exec(key);if(!m)return null;
   const pl=ownPlans.find(x=>x.id===m[1]);if(!pl)return null;
   return {workout:pl.name+', '+DAYS[m[2]],exercise:m[3]===undefined?null:pl.days.find(x=>x.day===m[2])?.exercises?.[+m[3]]?.slug||null,set:+m[4]};};
  const setsOf=sets=>{const by=new Map();
   for(const [key,v] of Object.entries(sets||{}).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}))){
    const o=own(key),name=o?.exercise||v.exercise||'oefening';
    if(!by.has(name))by.set(name,[]);by.get(name).push(v.load!=null?v.load+' kg x '+v.reps:v.reps+' reps');}
   return [...by].slice(0,15).map(([n,l])=>n+': '+l.join(', '));};
  // Progress over the whole time (records stay when a schema changes), so Youri AI can motivate with real numbers.
  const progressOf=()=>{const pg=d.progress||{lifts:{},prs:[],count:0},st=x=>x.load!=null?x.load+' kg x '+x.reps:x.reps+' reps';
   const lastAi=[...(d.ai?.chat||[])].reverse().find(m=>m.from==='ai'),from=lastAi?dayOf(lastAi.at):'';
   const body=(d.body||[]).filter(b=>b.weight!==null||b.waist!==null),b0=body[0],b1=body.at(-1);
   const trend=k=>{const a=body.find(b=>b[k]!==null),z=[...body].reverse().find(b=>b[k]!==null);return a&&z&&a!==z?a[k]+' -> '+z[k]:null;};
   return {records_total:S.recordTotal(pg),
    lifts:Object.entries(pg.lifts).map(([ex,l])=>({exercise:ex,start:st(l.first)+' ('+l.first.day+')',best:st(l.best)+' ('+l.best.day+')',records:pg.prs.filter(p=>p.exercise===ex).length}))
     .sort((a,b)=>b.records-a.records).slice(0,25),
    new_records_since_last_answer:pg.prs.filter(p=>p.day>=from).slice(-10).map(p=>({exercise:p.exercise,day:p.day,now:st(p),before:st(p.prev)})),
    body_since_start:b0&&b1&&b0!==b1?Object.fromEntries(Object.entries({from:b0.day,to:b1.day,weight_kg:trend('weight'),waist_cm:trend('waist')}).filter(([,v])=>v!==null)):null};};
  // Counted here so Youri AI does not have to add up numbers itself.
  const weekTotals=()=>{const w=Object.entries(recent(d.water)),st=Object.entries(recent(d.steps)),g=d.goals||{};
   return {workouts_done:Object.entries(d.log||{}).filter(([k])=>k>=since).reduce((a,[,e])=>a+((e.done||[]).filter(w=>!/^los:/.test(w)).length||((e.done||[]).length?1:0)),0),
    water_days_logged:w.length,water_avg_ml:w.length?Math.round(w.reduce((a,[,v])=>a+v,0)/w.length):null,
    water_days_at_goal:w.filter(([,v])=>v>=(g.water||2000)).map(([k])=>k).sort(),steps_days_at_goal:st.filter(([,v])=>v>=(g.steps||8000)).map(([k])=>k).sort()};};
  const diary=Object.fromEntries(Object.entries(d.log||{}).filter(([k])=>k>=since).sort().map(([k,e])=>[k,{workouts_done:[...(e.done||[])].slice(0,10).map(w=>own(w)?.workout||(/^los:/.test(w)?'losse training':'een training')),
   sets:setsOf(e.sets),meals:Object.fromEntries(Object.entries(e.meals||{}).slice(0,12).map(([mk,mv])=>[mk,mv.state+(mv.grams?' '+mv.grams+' g':'')])),
   extra_food:(e.extra||[]).slice(0,20).map(f=>f.name+' '+f.grams+' g '+Math.round(f.kcal*f.grams/100)+' kcal')}]));
  const rhythm=()=>d.ritme&&sleepOk(d)?{rhythm:{to_bed:d.ritme.bed,wakes_up:d.ritme.up,hours_in_bed:Math.round(D.duur(d.ritme)/6)/10,sleep_quality:{goed:'good',matig:'moderate',slecht:'bad'}[d.ritme.sleep],
   day:{zittend:'mostly sitting',staand:'on their feet a lot',zwaar:'heavy physical work'}[d.ritme.day],start_calm:D.slechtSlapen(d.ritme)}}:{};
  const goalsOf=()=>{const o=g=>({water_ml:g.water,steps:g.steps,...(sleepOk(d)&&g.sleep?{sleep_minutes:g.sleep,...(g.bed?{bedtime:g.bed}:{})}:{})});return {now:o(d.goals||{water:2000,steps:8000}),with_new_training_schema:o(doelenVoor(d,p))};};
  const veg=VEG.test(String(d.intake?.food||''))||['vlees','vis'].every(w=>(p.excluded||[]).includes(w));
  const protein=R.proteinTarget(p,{goal:d.ai.prefs?.nutrition?.goal??d.intake?.goal??null,veg});
  return JSON.stringify({health_screening:screeningFor(d),max_rpe:R.maxRpe({health:G.health(d),age:p.age??null,postpartum:G.postpartum(d)}),intake:intakeFor(d),protein_target_g:protein,schemas_left:R.left(d,now()),pt_client:await isClient(actor).catch(()=>false),
   person:{sex:p.sex,age:p.age,height_cm:p.height,weight_kg:p.weight,target_weight_kg:p.target??null},excluded_foods:p.excluded,member_prefs:d.ai.prefs||{training:null,nutrition:null},kcal_floor:R.floorKcal(p),kcal_hard_floor:R.hardFloorKcal(p),kcal_firm_cut_min:R.firmCutMinKcal(p),sex_known:['m','v'].includes(p.sex),open_proposals:visible(d).map(q=>({kind:q.kind,name:q.data?.plan?.name??null,status:q.status})),body_known:known,
   trackers_last_7_days:{water_ml:recent(d.water),steps:recent(d.steps),soreness_0_10:recent(d.sore),...(sleepOk(d)?{sleep_minutes:recent(d.sleep)}:{})},...rhythm(),daily_goals:goalsOf(),diary_last_7_days:diary,week_totals:weekTotals(),progress:progressOf(),
   body:(d.body||[]).slice(-3),own_training:plan(d.plans.training),...(d.losseDagen&&d.plans.training?{training_days_flexible:'the member picks the day for each workout; the weekdays in own_training and in the diary workout names are only slots, do not name them, a workout on another day is never missed'}:{}),own_nutrition:plan(d.plans.nutrition),...await summaryExtra(actor,d).catch(()=>({}))});
 }
 // Spend the credit for one turn: 5 per new schema, else 1. A schema that cannot be paid is dropped.
 async function pay(actor,proposals){
  const kept=[];let paid=false,short=false,gift=false;
  for(const p of proposals){
   if(p.kind!=='training'&&p.kind!=='nutrition'){kept.push(p);continue;}
   const s=await spend(actor,'coach_'+p.kind).catch(()=>({ok:false}));
   if(s.ok){kept.push(p);paid=true;gift=gift||s.gift===true;}else short=true;
  }
  if(!paid){
   const s=await spend(actor,kept.some(p=>p.kind.startsWith('adjust_'))?'coach_adjust':'coach_chat').catch(()=>({ok:false}));
   if(!s.ok)return {kept:[],short:true,paid:false};
   gift=s.gift===true;
  }
  return {kept,short,paid:true,gift};
 }
 // The question form in the chat (before a new schema): checked answers, or null when it does not fit.
 function formOf(f){
  const str=(v,max=200)=>v===null?null:typeof v==='string'&&v.length<=max?(v.trim()||null):undefined;
  const int=(v,lo,hi)=>v===null?null:Number.isSafeInteger(v)&&v>=lo&&v<=hi?v:undefined;
  if(!f||typeof f!=='object'||!['training','nutrition'].includes(f.kind)||!exact(f,['kind','answers']))return null;
  if(f.kind==='training'){
   // The day and the sleep rhythm (Youri 2026-12-27): optional, older apps send none.
   if(!f.answers||typeof f.answers!=='object')return null;
   const {ritme,...a}=f.answers;if(Object.hasOwn(f.answers,'ritme')&&!D.ritmeOk(ritme))return null;
   const TK=['pain','injury','goal','level','days','place','minutes','likes','dislikes'];
   if(!(exact(a,TK)||exact(a,[...TK,'weekdays']))||typeof a.pain!=='boolean')return null;
   const r={goal:str(a.goal),level:str(a.level),days:int(a.days,1,7),place:str(a.place),likes:str(a.likes),dislikes:str(a.dislikes)};
   if(Object.values(r).includes(undefined)||int(a.minutes,10,180)===undefined)return null;
   r.minutes=int(a.minutes,10,180); // the chosen time per training: the schema has to fit it (browsertest nepklanten 2026-12-22)
   // Training days (Youri 2026-12-22): which weekdays, in week order, one per training day (older apps send none).
   if(Object.hasOwn(a,'weekdays')){const W=['mon','tue','wed','thu','fri','sat','sun'],w=a.weekdays;
    if(!Array.isArray(w)||!w.length||w.length!==r.days||!w.every((x,i)=>W.includes(x)&&(i===0||W.indexOf(w[i-1])<W.indexOf(x))))return null;
    r.weekdays=[...w];}
   // Pain or an injury: only with the member's explicit consent; severe pain goes to the GP, otherwise the schema is built around it.
   let injury=null;
   if(a.pain){const j=a.injury;
    if(!exact(j,['area','severe','seen','advice','consent'])||j.consent!==true||typeof j.severe!=='boolean'||typeof j.seen!=='boolean')return null;
    const area=str(j.area,60),advice=str(j.advice,400);
    if(!area||advice===undefined)return null;
    if(j.severe)return {kind:'training',pain:true,severe:true};
    injury={area,seen:j.seen,advice};}
   else if(a.injury!==null)return null;
   return {kind:'training',pain:a.pain,severe:false,injury,prefs:r,ritme:ritme||null};
  }
  const a=f.answers;
  // weight (kg, optional): needed for calories and protein (Youri 2026-12-22); saved as today's weight.
  const K8=['goal','meals','allergies','likes','dislikes','sex','age','height'];
  // target (streefgewicht, optional, Youri 2026-12-22): the nutrition schema is aimed at it.
  if(![K8,[...K8,'weight'],[...K8,'target'],[...K8,'weight','target']].some(k=>exact(a,k)))return null;
  const weight=a.weight===undefined||a.weight===null?null:typeof a.weight==='number'&&Number.isFinite(a.weight)&&a.weight>=30&&a.weight<=300?Math.round(a.weight*10)/10:undefined;
  if(weight===undefined)return null;
  const target=a.target===undefined||a.target===null?null:typeof a.target==='number'&&Number.isFinite(a.target)&&a.target>=30&&a.target<=300?Math.round(a.target*10)/10:undefined;
  if(target===undefined)return null;
  const r={goal:str(a.goal),likes:str(a.likes),dislikes:str(a.dislikes),meals:int(a.meals,1,8)};
  const body={sex:a.sex===null||['m','v'].includes(a.sex)?a.sex:undefined,age:int(a.age,18,120),height:int(a.height,100,250)},allergies=str(a.allergies,300);
  if([...Object.values(r),...Object.values(body),allergies].includes(undefined))return null;
  const words=String(allergies||'').toLowerCase().split(/[,;\n]/).map(x=>x.trim().slice(0,40)).filter(Boolean);
  return {kind:'nutrition',pain:false,prefs:r,body,words,weight,target,hasTarget:Object.hasOwn(a,'target')};
 }
 // Evaluation (Youri 2026-12-22): 4 weeks after a Youri AI schema (or the last evaluation) Youri AI asks how it goes.
 const EVAL_MS=28*864e5;
 function checkDue(d,t){return ['training','nutrition'].some(k=>{const p=d.plans?.[k];return !!p&&p.source==='ai'&&Number.isFinite(p.since)&&t-Math.max(p.since,d.ai?.checked||0)>=EVAL_MS;});}
 // A new schema only shortly after the question form (with its pain check): 24 hours (review 2026-12-22).
 const ADVISED_MS=24*3600e3;
 const advisedNow=(d,t)=>Object.fromEntries(['training','nutrition'].map(k=>[k,Number.isFinite(d.ai?.advised?.[k])&&t-d.ai.advised[k]<ADVISED_MS]));
 async function send(actor,input){
  const withForm=exact(input,['text','language','form']),isCheck=exact(input,['text','language','check'])&&input.check===true;
  if(!(withForm||isCheck||exact(input,['text','language']))||typeof input.text!=='string')return refused('request_invalid');
  const form=withForm?formOf(input.form):null;
  if(withForm&&!form)return refused('request_invalid');
  if(form?.severe)return refused('pain_refer'); // severe pain: no schema, Youri or the GP first
  const text=input.text.trim(),lang=['nl','en','de'].includes(input.language)?input.language:'nl';
  if(!text||input.text.length>ASK_MAX)return refused('request_invalid');
  if(mode==='off'||!coach)return refused('ai_off');
  let d=await store.load(actor);
  if(!d.ai.consent)return refused('consent_required');
  if(form?.kind==='nutrition'&&underage(form.body.age??d.profile?.age??null))return refused('age_under_18'); // nothing stored, no Claude call
  // PT client: Youri is the coach. The chat is the chat with Youri; his assistant prepares a concept (assistent.cjs).
  let isPtNow;try{isPtNow=await ptOf(actor);}catch{return refused('store_unavailable');}
  if(isPtNow)return refused('pt_client');
  const c=await check(actor,'coach_chat').catch(()=>({ok:false,code:'store_unavailable'}));
  if(!c.ok)return refused(c.code);
  const at=now();
  d=await change(actor,doc=>{const pr=doc.profile||{};
   return [{op:'ai_msg',record:{id:idOf('m',at),from:'lid',text,at}},
    ...(form?[{op:'ai_prefs',kind:form.kind,prefs:form.prefs}]:[]),...(form?.ritme?[{op:'ritme_put',record:{...form.ritme,at}}]:[]),
    ...(form?.kind==='training'?[{op:'ai_injury',injury:form.injury||null}]:[]),
    ...(form?[{op:'ai_advised',kind:form.kind,at}]:[]),
    ...(form?.kind==='nutrition'?[{op:'profile_put',record:{sex:form.body.sex??pr.sex??null,age:form.body.age??pr.age??null,height:form.body.height??pr.height??null,
     excluded:[...new Set([...form.words,...(pr.excluded||[])])].slice(0,20),...(form.hasTarget?{target:form.target}:{})}}]:[]),
    ...(form?.weight?[(()=>{const day=new Date(at).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'}),same=(doc.body||[]).find(b=>b.day===day)||{};
     return {op:'body_put',record:{day,weight:form.weight,waist:same.waist??null,chest:same.chest??null,hips:same.hips??null}};})()]:[])];});
  const p=await person(actor,d);
  // Fixed safety route (browsertest 2026-12-22): a pain or injury question always gets the pain rule first, free, also when Claude is down.
  const pain=!form&&V.painIn(text);
  if(pain)d=await change(actor,()=>[{op:'ai_msg',record:{id:idOf('m',at+1),from:'ai',text:V.PAIN[li(lang)],at:at+1}}]);
  // Review r7: without a current health consent the health lines of old intake messages stay out of the history.
  const out=await coach.talk({pain,history:G.chatFor(d,d.ai.chat).map(m=>({from:m.from,text:m.text})),summary:await summary(actor,d,p),language:lang,
   limits:R.left(d,at),person:p,current:{training:d.plans.training,nutrition:d.plans.nutrition},now:at,prefs:d.ai.prefs||null,health:G.health(d),form:form?form.kind:null,injury:form?(form.injury||null):(d.ai.injury||null),evaluation:isCheck,advised:advisedNow(d,at),intake:intakeFor(d)}).catch(()=>({ok:false,reason:'claude_unavailable'}));
  if(!out.ok){
   console.log('[youri-ai] no answer:',String(out.reason||'unknown').slice(0,40)); // only the reason, never member data
   if(pain)return view(actor,d); // the safety text is there; no "try again" on top of it
   d=await change(actor,()=>[{op:'ai_msg',record:{id:idOf('m',at+1),from:'ai',text:W.down[li(lang)],at:at+1}}]);
   return view(actor,d);
  }
  if(!(await store.load(actor)).ai.consent)return view(actor,await store.load(actor)); // withdrawn meanwhile: nothing kept, nothing charged
  // What the member told Youri AI before a schema is kept for next time; saving it costs nothing extra.
  if(isCheck)await change(actor,()=>[{op:'ai_checked',at}]).catch(()=>{}); // only an answered evaluation counts as done
  if(Array.isArray(out.prefs)&&out.prefs.length)await change(actor,()=>out.prefs.map(x=>({op:'ai_prefs',kind:x.kind,prefs:x.prefs}))).catch(()=>{});
  // Hard check (browsertest 2026-12-22): a NEW schema follows the member's choices (weekdays, meals, level, complaint).
  const known=(await store.load(actor)).ai,prefsNow={training:known.prefs?.training||d.ai.prefs?.training||null,nutrition:known.prefs?.nutrition||d.ai.prefs?.nutrition||null};
  const ik=d.intake||{},choices={prefs:prefsNow,injury:form?.injury||d.ai.injury||null,health:G.health(d),age:p.age??null,goal:prefsNow.training?.goal??ik.goal??null,
   minutes:Number.isSafeInteger(prefsNow.training?.minutes)?prefsNow.training.minutes:Number.isSafeInteger(ik.minutes)?ik.minutes:null,postpartum:G.postpartum(d),level:ik.level??null,place:ik.place??null};
  // Review r4 (2026-12-22): an adjustment of the training schema is checked against the health rules too (only the weekday/minutes checks are left out).
  const fits=q=>q.kind==='adjust_training'?!R.adjustProblems(q.data?.plan,d.plans.training,choices).length
   :!['training','nutrition'].includes(q.kind)||!R.fitsChoices(q.kind,q.data?.plan,choices).length;
  const unfit=(out.proposals||[]).some(q=>!fits(q));
  if(unfit)out.proposals=out.proposals.filter(fits);
  // Testronde 4: an adjustment that changed nothing (or kept what the member asked to leave out) costs nothing.
  const bill=out.unchanged&&!out.proposals.length?{kept:[],short:false,paid:true,gift:false}:await pay(actor,out.proposals);
  onUsage(actor,out.usage).catch(()=>{}); // tokens cost money even when the schema could not be paid
  if(!bill.paid){
   d=await change(actor,()=>[{op:'ai_msg',record:{id:idOf('m',at+1),from:'ai',text:W.low[li(lang)],at:at+1}}]);
   return view(actor,d);
  }
  const answer=(unfit?W.unfit[li(lang)]:memberText((out.text||'').trim(),lang))+(bill.short?'\n\n'+W.low[li(lang)]:'');
  // A new proposal replaces an older open one of the same kind (browsertest 2026-12-22: Sophie ended up with two training schemas).
  const kinds=new Set(bill.kept.map(q=>q.kind)),stale=doc=>doc.ai.proposals.filter(q=>q.status==='open'&&kinds.has(q.kind)).map(q=>({op:'ai_proposal_status',id:q.id,from:'open',to:'expired'}));
  d=await change(actor,doc=>[...stale(doc),{op:'ai_msg',record:{id:idOf('m',at+2),from:'ai',text:answer.slice(0,4000)||(bill.kept.length?W.ready:W.down)[li(lang)],at:at+1}},
   ...bill.kept.map((q,i)=>({op:'ai_proposal',record:{id:idOf('p',at+i),kind:q.kind,data:q.kind==='training'?{...q.data,doelen:doelenVoor(doc,p)}:q.data,at:at+1,status:'open'}}))]);
  const v={...await view(actor,d),...(['training','nutrition'].includes(out.form)?{form:out.form}:{})};
  return bill.gift?{...v,gift:true}:v; // Youri's gift started on this answer: the app shows the pop-up
 }
 // The mutations that carry out a proposal (yes), checked again against today's state.
 async function carryOut(actor,d,p,{byOwner=false}={}){
  const month=R.monthKey(now()),to=byOwner?'waiting':'open';
  if(p.kind==='tracker'){
   const {kind,day,value}=p.data;
   if(kind==='water')return [{op:'water',day,ml:Math.min(10000,(d.water[day]||0)+value)},{op:'ai_proposal_status',id:p.id,from:to,to:'done'}];
   if(kind==='steps')return [{op:'steps',day,steps:value},{op:'ai_proposal_status',id:p.id,from:to,to:'done'}];
   const same=(d.body||[]).find(b=>b.day===day)||{waist:null,chest:null,hips:null};
   return [{op:'body_put',record:{day,weight:value,waist:same.waist,chest:same.chest,hips:same.hips}},{op:'ai_proposal_status',id:p.id,from:to,to:'done'}];
  }
  let nu=null;const zet=q=>{const g=D.veilig(q,nu),zelf=D.eigen(d.goals)&&g.water===d.goals.water&&g.steps===d.goals.steps;return [...oudeStap(d).filter(m=>m.id!==p.id),{op:'goals',water:g.water,steps:g.steps,sleep:g.sleep??d.goals?.sleep??null,bed:g.bed??d.goals?.bed??null,by:zelf?'zelf':byOwner?'youri':'youri_ai',at:now()}];};
  if(p.data?.doelen)nu=doelIn(d,await person(actor,d));
  if(p.kind==='goals'){
   if(d.goals?.at>p.at)return [{op:'ai_proposal_status',id:p.id,from:to,to:'expired'}]; // newer goals win
   if(!D.doelenOk(p.data?.doelen))return refused('plan_invalid');
   if(!byOwner){let isPtNow;try{isPtNow=await ptOf(actor);}catch{return refused('store_unavailable');}if(isPtNow)return [{op:'ai_proposal_status',id:p.id,from:'open',to:'waiting'}];}
   return [...zet(p.data.doelen),{op:'ai_proposal_status',id:p.id,from:to,to:'done'}];
  }
  const kind=p.kind.replace('adjust_',''),fresh=!p.kind.startsWith('adjust_');
  // An adjustment keeps the number of days of the current schema, which may be self-made or from Youri (1-7 days).
  // A firm cut the member accepted after the risk warning (claude_chat: low_kcal_ok -> warning 'low_kcal') keeps its lower floor.
  const ok=kind==='training'?R.checkTraining(p.data.plan,slugs,{own:!fresh}):R.checkNutrition(p.data.plan,await person(actor,d),{low:p.data?.warning==='low_kcal'});
  if(!ok.ok)return refused('plan_invalid',{problems:ok.problems});
  // Review r4 (2026-12-22): the yes on an AI adjustment checks the health rules again against today's answers and schema.
  // Not for Youri's own decision (byOwner) or an adjustment he accepted himself (van 'youri'): he is the trainer.
  if(kind==='training'&&!fresh&&!byOwner&&p.data?.van!=='youri'){
   const prefs=d.ai?.prefs||{},ik=d.intake||{},age=(await person(actor,d)).age??null;
   const bad=R.adjustProblems(p.data.plan,d.plans.training,{prefs,injury:d.ai?.injury||null,health:G.health(d),age,goal:prefs.training?.goal??ik.goal??null,postpartum:G.postpartum(d),level:ik.level??null});
   if(bad.length)return refused('plan_invalid',{problems:bad});}
  if(fresh&&R.left(d,now())[kind]<1)return refused('limit_reached');
  // PT client: every AI schema change (new or adjustment) waits for Youri; one he accepted himself (van 'youri') not.
  if(!byOwner&&p.data?.van!=='youri'){let isPtNow;try{isPtNow=await ptOf(actor);}catch{return refused('store_unavailable');}
   if(isPtNow)return [{op:'ai_proposal_status',id:p.id,from:'open',to:'waiting'}];}
  // An adjustment Youri accepted for his PT client (PT-assistent, data.van 'youri') or approved (byOwner) is his schema: source 'trainer'.
  // The daily goals go on together with a new training schema, unless the member chose their own since the proposal.
  const doelen=kind==='training'&&fresh&&D.doelenOk(p.data?.doelen)&&!(d.goals?.at>p.at)?zet(p.data.doelen):[];
  return [...doelen,{op:'plan_put',kind,plan:ok.plan,source:p.data?.van==='youri'||byOwner?'trainer':'ai',at:now()},...(fresh?[{op:'plan_count',kind,month}]:[]),{op:'ai_proposal_status',id:p.id,from:to,to:'done'}];
 }
 async function answer(actor,input){
  const withLang=exact(input,['id','yes','language']);
  if(!(withLang||exact(input,['id','yes']))||typeof input.id!=='string'||typeof input.yes!=='boolean')return refused('request_invalid');
  const lang=withLang&&['nl','en','de'].includes(input.language)?input.language:'nl';
  let result=null,waited=false,hadPrev=false;
  let d=await serial(actor,async()=>{
   const doc=await store.load(actor),p=doc.ai.proposals.find(x=>x.id===input.id);
   if(p)hadPrev=!!doc.plans?.[p.kind.includes('training')?'training':'nutrition'];
   if(!p){result=refused('not_found');return doc;}
   if(p.status!=='open'){result=refused('already_answered');return doc;}
   const muts=input.yes?await carryOut(actor,doc,p):[{op:'ai_proposal_status',id:p.id,from:'open',to:'declined'}];
   if(!Array.isArray(muts)){result=muts;return doc;}
   waited=muts.length===1&&muts[0].to==='waiting';
   await store.apply(actor,doc.revision,muts);return store.load(actor);
  });
  if(result)return result;
  let p=d.ai.proposals.find(x=>x.id===input.id),placed;
  // Say in the chat where the schema now is (or that it waits for Youri), so the member can find it.
  if(input.yes&&p&&!['tracker','goals'].includes(p.kind)&&(p.status==='done'||p.status==='waiting')){
   placed=p.kind.includes('training')?'training':'nutrition';
   // "Your previous plan stays" only when there was one (browsertest 2026-12-22).
   const msg=(p.status==='waiting'?W.placed.waiting:W.placed[placed])[li(lang)].replace('{name}',String(p.data?.plan?.name||'').slice(0,80))
    .replace(hadPrev?'':/ (Je vorige schema blijft bewaard bij Mijn schema's|Your previous plan stays under My plans|Dein vorheriger Plan bleibt unter Meine Pläne)\./,'');
   const at=now();
   d=await change(actor,()=>[{op:'ai_msg',record:{id:idOf('m',at),from:'ai',text:msg,at}}]).catch(()=>d);
   p=d.ai.proposals.find(x=>x.id===input.id);
  }
  if(waited){
   const kind=p.kind==='goals'?'dagdoel':(p.kind.startsWith('adjust_')?'aanpassing van het ':'')+(p.kind.includes('training')?'trainingsschema':'voedingsschema');
   notifyOwner(actor,W.waiting[0].replace('{kind}',kind).replace('{name}','een PT-klant')).catch(()=>{});
  }
  const v=await view(actor,d);
  return placed?{...v,placed}:v;
 }
 async function ownerWaiting(){
  const items=[];
  for(const {key,doc} of await store.list()){
   for(const p of doc.ai?.proposals||[])if(p.status==='waiting')items.push({member:key,id:p.id,kind:p.kind,at:p.at,plan:p.data.plan||null,doelen:p.data.doelen||null,explanation:p.data.explanation});
  }
  return {ok:true,items:items.sort((a,b)=>a.at-b.at)};
 }
 async function ownerDecide(input){
  if(!exact(input,['member','id','yes'])||!S.KEY.test(String(input.member))||typeof input.yes!=='boolean')return refused('request_invalid');
  let result=null;
  await serial(input.member,async()=>{
   const doc=await store.load(input.member),p=doc.ai.consent?doc.ai.proposals.find(x=>x.id===input.id&&x.status==='waiting'):null;
   if(!p){result=refused('not_found');return;}
   const muts=input.yes?await carryOut(input.member,doc,p,{byOwner:true}):[{op:'ai_proposal_status',id:p.id,from:'waiting',to:'declined'}];
   if(!Array.isArray(muts)){result=muts;return;}
   await store.apply(input.member,doc.revision,muts);
  });
  return result||ownerWaiting();
 }
 // Youri and his PT clients: he can always read and change the schema in the client's app, also one the
 // client accepted, and spar privately with Youri AI about it. Nothing of the sparring is stored.
 async function client(member){if(!S.KEY.test(String(member)))return refused('request_invalid');return await isClient(member).catch(()=>false)?null:refused('not_client');}
 // Review 2026-12-22: without the client's data sharing ("Youri mag je gegevens zien") Youri sees no app data, also not via Youri AI.
 const sharing=member=>shares(member).then(x=>x===true,()=>false);
 async function ownerPlans(input){
  if(!exact(input,['member']))return refused('request_invalid');const no=await client(input.member);if(no)return no;
  if(!await sharing(input.member))return refused('no_sharing');
  const d=await store.load(input.member);
  return {ok:true,member:input.member,plans:{training:d.plans.training,nutrition:d.plans.nutrition},profile:d.profile,consent:!!d.ai.consent,
   goals:d.goals,ritme:d.ritme||null,goalsAdvice:advies(d,await person(input.member,d))};
 }
 // Advice for Youri about the daily goals of his client: the first goals, or a small monthly step. Nothing changes by itself.
 function advies(d,p){
  const last=(d.checkins||[]).at(-1)||null,i=doelIn(d,p);
  if(d.goals?.at){const s=D.stap({...i,water:d.water,sleep:d.sleep,checkin:last,injury:!!d.ai?.injury||V.painIn(last?.note||''),now:now()});return s?{doelen:s.doelen,text:s.texts.nl}:null;}
  return {doelen:D.bereken(i),text:null};
 }
 async function ownerGoalsSave(input){
  if(!exact(input,['member','goals'])||!D.doelenOk(input.goals))return refused('request_invalid');
  const no=await client(input.member);if(no)return no;
  if(!await sharing(input.member))return refused('no_sharing');
  const at=now(),g=input.goals;
  await change(input.member,d=>[...oudeStap(d),{op:'goals',water:g.water,steps:g.steps,sleep:g.sleep??null,bed:g.bed??null,by:'youri',at}]);
  const i=li(langFor(input.member));
  await notice(input.member,{key:'youri-doelen-'+at.toString(36),title:W.saved.title.goals[i],body:W.saved.body.goals[i]}).catch(()=>{});
  return ownerPlans({member:input.member});
 }
 async function ownerPlanSave(input){
  if(!exact(input,['member','kind','plan'])||!['training','nutrition'].includes(input.kind))return refused('request_invalid');
  const no=await client(input.member);if(no)return no;
  if(!await sharing(input.member))return refused('no_sharing');
  const plan={...(input.plan||{}),id:idOf('yo-',now())};
  const d0=await store.load(input.member);
  const ok=input.kind==='training'?R.checkTraining(plan,slugs,{own:true}):R.checkNutrition(plan,await person(input.member,d0));
  if(!ok.ok)return refused('plan_invalid',{problems:ok.problems});
  const at=now();
  const stale=(d0.ai.proposals||[]).filter(q=>['open','waiting'].includes(q.status)&&q.kind.replace('adjust_','')===input.kind).map(q=>({op:'ai_proposal_status',id:q.id,from:q.status,to:'expired'}));
  await change(input.member,()=>[...stale,{op:'plan_put',kind:input.kind,plan:ok.plan,source:'trainer',at:now()}]);
  const i=li(langFor(input.member));
  await notice(input.member,{key:'youri-plan-'+input.kind+'-'+at.toString(36),title:W.saved.title[input.kind][i],body:W.saved.body[input.kind][i]}).catch(()=>{});
  return ownerPlans({member:input.member});
 }
 async function ownerSpar(input){
  if(!exact(input,['member','text','history'])||typeof input.text!=='string'||!input.text.trim()||input.text.length>ASK_MAX||!Array.isArray(input.history)||input.history.length>30
   ||!input.history.every(m=>m&&['youri','ai'].includes(m.from)&&typeof m.text==='string'&&m.text.length<=3000))return refused('request_invalid');
  if(mode==='off'||!coach)return refused('ai_off');
  const no=await client(input.member);if(no)return no;
  // Client data goes to Claude only with the client's own Youri AI consent AND their data sharing with Youri.
  const shared=await sharing(input.member);
  const d=await store.load(input.member),ok=!!d.ai.consent&&shared,p=ok?await person(input.member,d):{};
  const history=[...input.history.map(m=>({from:m.from==='youri'?'lid':'ai',text:m.text})),{from:'lid',text:input.text.trim()}];
  // Client data goes to Claude only with the client's own Youri AI consent; otherwise only what Youri types.
  const sum=ok?await summary(input.member,d,p):JSON.stringify({note:'The client has not given consent to share app data with Youri (AI). Use only what Youri tells you.'});
  const out=await coach.talk({history,summary:sum,language:'nl',limits:{...SPAR_LIMITS},person:p,
   current:ok?{training:d.plans.training,nutrition:d.plans.nutrition}:null,now:now(),audience:'trainer',health:ok?G.health(d):null}).catch(()=>({ok:false}));
  if(!out.ok)return refused('claude_unavailable');
  onUsage(ownerActor,out.usage).catch(()=>{});
  return {ok:true,sharing:shared,consent:!!d.ai.consent,text:(out.text||'').slice(0,4000),proposals:(out.proposals||[]).filter(q=>q.kind!=='tracker')};
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  try{
   if(OWNER_OPS.includes(op)){if(actor!==ownerActor)return refused('owner_only');return op==='owner_coach_waiting'?await ownerWaiting():op==='owner_coach_decide'?await ownerDecide(input):op==='owner_coach_plans'?await ownerPlans(input):op==='owner_coach_plan_save'?await ownerPlanSave(input):op==='owner_coach_goals_save'?await ownerGoalsSave(input):await ownerSpar(input);}
   if(!OPS.includes(op)||!S.KEY.test(String(actor)))return refused('request_invalid');
   switch(op){
    case 'coach_read':return await view(actor);
    case 'coach_consent':{
     const seen=input.version;delete input.version; // the version of the text the app showed
     if(seen!==undefined&&![CONSENT_OLD,CONSENT_VERSION].includes(seen))return refused('request_invalid');
     if(!exact(input,['consent','photos'])||typeof input.consent!=='boolean'||typeof input.photos!=='boolean')return refused('request_invalid');
     // Withdrawing also wipes the chat: what was said about health stays only while there is consent.
     // Review 2026-12-22: also the check-ins and the open check-in, except for a PT client (they belong to the
     // coaching with Youri, shared under the PT relation) or when we cannot tell (never delete Youri's data by mistake).
     const keepCheckins=input.consent||await isClient(actor).then(x=>x===true,()=>true);
     const d=await change(actor,d0=>[{op:'ai_consent',consent:input.consent?{version:seen||d0.ai?.consent?.version||CONSENT_OLD,at:now(),photos:input.photos}:null},...(input.consent?[]:[{op:'ai_clear'}]),...(keepCheckins?[]:[{op:'checkin_clear'}])]);
     return await view(actor,d);}
    case 'coach_send':return await send(actor,input);
    case 'coach_clear':return await view(actor,await change(actor,()=>[{op:'ai_clear'}]));
    case 'coach_answer':return await answer(actor,input);
    case 'coach_own_save':{
     if(!exact(input,['kind','plan'])||!['training','nutrition'].includes(input.kind))return refused('request_invalid');
     const plan={...(input.plan||{}),id:idOf('own-',now())};
     const ok=input.kind==='training'?R.checkTraining(plan,slugs,{own:true}):S.planOf('nutrition',plan)?{ok:true,plan}:{ok:false,problems:['shape']};
     if(!ok.ok)return refused('plan_invalid',{problems:ok.problems});
     return await view(actor,await change(actor,()=>[{op:'plan_put',kind:input.kind,plan:ok.plan,source:'zelf',at:now()}]));}
    case 'coach_own_stop':{
     if(!exact(input,['kind'])||!['training','nutrition'].includes(input.kind))return refused('request_invalid');
     return await view(actor,await change(actor,()=>[{op:'plan_clear',kind:input.kind}]));}
    case 'coach_allergies':{
     const code=x=>typeof x==='string'&&/^[a-z_]{1,20}$/.test(x);
     if(!exact(input,['codes','other'])||!Array.isArray(input.codes)||input.codes.length>15||!input.codes.every(code)||typeof input.other!=='string'||input.other.length>300)return refused('request_invalid');
     if(!input.codes.every(c=>Object.hasOwn(ALLERGY_GROUP,c)))return refused('request_invalid');
     const d=await store.load(actor),pr=d.profile||{};
     if(underage(pr.age))return refused('age_under_18');
     // One group word per allergy (the rules expand it), so nothing gets cut off; a new answer replaces the old allergy words.
     const groups=new Set(Object.values(ALLERGY_GROUP)),keep=(pr.excluded||[]).filter(w=>!groups.has(w));
     const mine=[...input.codes.map(c=>ALLERGY_GROUP[c]),...input.other.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)];
     const words=[...new Set([...mine,...keep].map(x=>x.slice(0,40)))].slice(0,20);
     return await view(actor,await change(actor,()=>[{op:'profile_put',record:{sex:pr.sex??null,age:pr.age??null,height:pr.height??null,excluded:words}}]));}
    case 'coach_profile':{
     if(!exact(input,['sex','age','height','excluded']))return refused('request_invalid');
     if(underage(input.age))return refused('age_under_18');
     return await view(actor,await change(actor,()=>[{op:'profile_put',record:{sex:input.sex,age:input.age,height:input.height,excluded:input.excluded}}]));}
   }
  }catch(e){return refused(['mutation_invalid','request_invalid'].includes(e.message)?'request_invalid':e.message==='store_conflict'?'store_conflict':'store_unavailable');}
  return refused('request_invalid');
 }
 return Object.freeze({OPS,OWNER_OPS,handle});
}
module.exports=Object.freeze({create,OPS,OWNER_OPS,CONSENT_VERSION});
