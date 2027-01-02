'use strict';
// member_v1 service (LOCAL durable app): the member's own trackers (water, steps,
// soreness, weight and measurements, goals) and the chat between a PT client and Youri.
// Every member op reads/writes only the caller's own document (key = actor).
// Spec: docs/superpowers/specs/2026-12-18-nieuwe-ledenapp-design.md
const S=require('./store.cjs'),G=require('./gezondheid_toestemming.cjs'),Cat=require('./catalogus.cjs'),Habit=require('./gewoonte.js'),Doelen=require('./doelen.js'),Wens=require('./wensen.js'),Recepten=require('./recepten.js');
const OPS=Object.freeze(['member_read','member_water','member_steps','member_sore','member_sleep','member_feel','member_body','member_body_remove','member_goals',
 'member_history','member_chat_read','member_chat_send','member_chat_seen','member_set','member_set_remove','member_workout_done','member_meal','member_food_add','member_food_remove','member_product_save','member_intake_save','member_food_search','member_food_barcode',
 'member_habit_set','member_habit_tick','member_habit_clear', // gewoonte van de week (2026-12-22)
 'member_catchup','member_losse_dagen','member_shop_add','member_shop_tick','member_shop_clear','member_health_sync',
 'member_health_consent']); // R7: own consent for the health answers (AVG art. 9) // gemiste training inhalen of overslaan (wensen 2026-12-22)
const OWNER_OPS=Object.freeze(['member_chat_list','member_chat_thread','member_chat_reply']);
const DAY=86400000,BACK=400,SHOW=120,CHAT=200;
const exact=(x,keys)=>Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const isActor=x=>typeof x==='string'&&S.KEY.test(x);
const refused=code=>({ok:false,code});
const bad=()=>{throw Error('request_invalid');};

// koppeling: FMZ_GEZONDHEID_KOPPELING (default off): without it member_health_sync is refused ('koppeling_uit').
function create({store,isClient=async()=>false,isMember=()=>true,ownerActor,nameFor=()=>null,notify=async()=>{},now=()=>Date.now(),onWorkoutDone=null,onWorkoutUndone=null,canScan=async()=>true,onHabitFull=async()=>{},onChat=null,koppeling=false,nameReady=null}){
 const dayOf=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
 const today=()=>dayOf(now());
 // Today, tomorrow (time zones) and up to 400 days back.
 const okDay=d=>S.isDay(d)&&d<=dayOf(now()+DAY)&&d>=dayOf(now()-BACK*DAY);
 // Diary (sets, meals, finished workouts): only today and the 7 days before.
 const logDay=d=>S.isDay(d)&&d<=dayOf(now())&&d>=dayOf(now()-7*DAY);
 // One writer per member at a time (the store also checks revisions).
 const queues=new Map();
 const serial=(key,fn)=>{const p=(queues.get(key)||Promise.resolve()).then(fn,fn);const tail=p.catch(()=>{});queues.set(key,tail);
  tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});return p;};
 const change=(key,build)=>serial(key,async()=>{const doc=await store.load(key);const muts=build(doc);if(muts.length)await store.apply(key,doc.revision,muts);return store.load(key);});
 const recent=map=>Object.fromEntries(Object.entries(map).filter(([d])=>d>=dayOf(now()-SHOW*DAY)));
 const unreadFrom=(doc,from)=>doc.messages.filter(m=>m.from===from&&!m.seen).length;
 const text=x=>{if(typeof x!=='string')bad();const t=x.trim();if(!t||x.length>S.LIMITS.text)bad();return t;};
 const msgId=(doc,at)=>'m'+at.toString(36)+'-'+(doc.revision+1).toString(36);

 async function read(actor){
  const d=await store.load(actor),client=await isClient(actor);
  if(nameReady)try{await nameReady(actor);}catch{} // a new account: its name, not "Lid 1a2b" (testklanten 2026-12-22)
  return {ok:true,today:today(),water:recent(d.water),steps:recent(d.steps),sore:recent(d.sore),sleep:recent(d.sleep||{}),feel:recent(d.feel||{}),body:d.body.filter(b=>b.day>=dayOf(now()-BACK*DAY)),
   goals:d.goals,client,unread:unreadFrom(d,'youri'),name:nameFor(actor)||null,log:recent(d.log||{}),products:d.products||[],
   plans:d.plans?{training:d.plans.training||null,nutrition:d.plans.nutrition||null}:null,shop:Recepten.view(d),bron:{steps:recent(d.bron?.steps||{}),sleep:recent(d.bron?.sleep||{})},
   progress:d.progress?S.samenvoegen(d.progress):{lifts:{},prs:[],count:0}, // old-slug records merged (oefeningen_v1/dubbel.js)
   intake:d.intake||null,ritme:d.ritme||null,habit:Habit.view(d,today()),habitSuggest:Habit.suggest(d,today()),
   // Wensen 2026-12-22: today's catch-up choice, and only yes/no for "no jumps" (the injury text itself stays with Youri AI).
   losseDagen:d.losseDagen===true,
   catchup:d.catchup?.day===today()?{workout:d.catchup.workout,choice:d.catchup.choice}:null,
   lowImpact:Wens.lowImpact({injury:d.ai?.consent?d.ai.injury:null,health:G.health(d),sore:d.sore,today:today()}),
   // R7: the member's own consent for the health answers, and whether to ask it now (existing members, imported PT clients).
   healthConsent:G.given(d),askHealth:G.ask(d,client),
   // Testronde 3: the safe effort limit (RPE, out of 10) for this member, null = no limit: heart 6; blood pressure,
   // medication, 65+ or after a birth 7. Same rule as Youri AI (youri_coach_v1/rules.cjs maxRpe).
   // R7: without consent for the health answers: unknown, so the careful 7.
   maxRpe:require('../youri_coach_v1/rules.cjs').maxRpe({health:G.health(d),age:d.profile?.age??null,postpartum:G.postpartum(d)}),
   // The bar after logging food may only say "make your next meal lighter" when this is true (2026-12-28).
   eatLess:require('./eetmelding.js').mayLess({health:G.health(d),postpartum:G.postpartum(d),goal:d.intake?.goal,foodGoal:d.ai?.prefs?.nutrition?.goal,profile:d.profile,body:d.body})};
 }
 // 7 of 7 days of the habit week: the badge (achieve_v1 'habit-7'); never blocks the save.
 async function habitFull(actor,doc){if(doc&&Habit.full(doc,today()))try{await onHabitFull(actor);}catch{}}
 async function chatRead(actor){const d=await store.load(actor);return {ok:true,client:await isClient(actor),messages:d.messages.slice(-CHAT)};}
 async function member(actor,b){
  const op=b.operation,{operation:_o,...input}=b;
  const need=keys=>{if(!exact(input,keys))bad();};
  switch(op){
   case 'member_read':need([]);return read(actor);
   case 'member_water':need(['day','ml']);if(!okDay(input.day))bad();await habitFull(actor,await change(actor,()=>[{op:'water',day:input.day,ml:input.ml}]));return read(actor);
   case 'member_steps':need(['day','steps']);if(!okDay(input.day))bad();await habitFull(actor,await change(actor,()=>[{op:'steps',day:input.day,steps:input.steps}]));return read(actor);
   // Gewoonte van de week (member_v1/gewoonte.js): set (by the member or Youri AI's suggestion), tick today or yesterday, stop.
   case 'member_habit_set':need(['kind','target','by']);if(!Habit.check({op:'habit_put',record:{kind:input.kind,target:input.target,start:today(),by:input.by}}))bad();
    await change(actor,()=>[{op:'habit_put',record:{kind:input.kind,target:input.target,start:today(),by:input.by}}]);return read(actor);
   case 'member_habit_tick':need(['day','done']);if(input.day!==today()&&input.day!==dayOf(now()-DAY)||typeof input.done!=='boolean')bad();
    await habitFull(actor,await change(actor,d=>{if(!d.habit)bad();return [{op:'habit_tick',day:input.day,done:input.done}];}));return read(actor);
   case 'member_habit_clear':need([]);await change(actor,d=>d.habit?[{op:'habit_clear'}]:[]);return read(actor);
   case 'member_losse_dagen':need(['on']);if(typeof input.on!=='boolean')bad();await change(actor,()=>[{op:'losse_dagen',on:input.on}]);return read(actor);
   case 'member_catchup':need(['workout','choice']);if(!Wens.CHOICES.includes(input.choice))bad();
    await change(actor,()=>[{op:'catchup',day:today(),workout:input.workout,choice:input.choice}]);return read(actor);
   case 'member_sleep':need(['day','minutes']);if(!okDay(input.day))bad();await change(actor,()=>[{op:'sleep',day:input.day,minutes:input.minutes}]);return read(actor);
   case 'member_feel':need(['day','value']);if(!okDay(input.day))bad();await change(actor,()=>[{op:'feel',day:input.day,value:input.value}]);return read(actor);
   case 'member_sore':need(['day','value']);if(!okDay(input.day))bad();await change(actor,()=>[{op:'sore',day:input.day,value:input.value}]);return read(actor);
   case 'member_body':need(['day','weight','waist','chest','hips']);if(!okDay(input.day))bad();
    await change(actor,()=>[{op:'body_put',record:{day:input.day,weight:input.weight,waist:input.waist,chest:input.chest,hips:input.hips}}]);return read(actor);
   case 'member_body_remove':need(['day']);if(!okDay(input.day))bad();await change(actor,()=>[{op:'body_remove',day:input.day}]);return read(actor);
   case 'member_set':{const ex='exercise' in input;need(['day','key','load','reps','rpe',...(ex?['exercise']:[])]);if(!logDay(input.day))bad();
    // With the exercise the set also counts for records (PR's); saving the same set again is undone first, so it counts once.
    const counts=ex&&Number.isSafeInteger(input.reps)&&input.reps>=1;
    const same=p=>p.day===input.day&&p.key===input.key;
    const old=((await store.load(actor)).progress?.prs||[]).find(same)||null;
    const doc=await change(actor,()=>[{op:'set_put',day:input.day,key:input.key,load:input.load,reps:input.reps,rpe:input.rpe,...(ex?{exercise:input.exercise}:{})},{op:'lift_undo',day:input.day,key:input.key},
     ...(counts?[{op:'lift',day:input.day,key:input.key,exercise:input.exercise,load:input.load,reps:input.reps}]:[])]);
    const pr=(doc.progress?.prs||[]).find(same)||null;
    // Only a new record (or a set changed into a bigger one) is celebrated; the same set saved again is not.
    return {...await read(actor),pr:pr&&!(old&&old.load===pr.load&&old.reps===pr.reps)?pr:null};}
   case 'member_set_remove':need(['day','key']);if(!logDay(input.day))bad();
    // The last set of a loose workout (member_v1/los.js) gone: that day is not finished any more.
    let weg=false;
    await change(actor,doc=>{const los='los:'+input.day,e=doc.log?.[input.day],left=Object.keys(e?.sets||{}).some(k=>k!==input.key&&k.startsWith(los+':'));
     return [{op:'set_remove',day:input.day,key:input.key},{op:'lift_undo',day:input.day,key:input.key},...(String(input.key).startsWith(los+':')&&!left&&(e?.done||[]).includes(los)?(weg=e.done.length===1,[{op:'workout_undo',day:input.day,workout:los}]):[])];});
    if(weg&&onWorkoutUndone){try{await onWorkoutUndone(actor,{day:input.day});}catch{}}
    return read(actor);
   case 'member_workout_done':{need(['day','workout']);if(!logDay(input.day))bad();
    const los=String(input.workout).startsWith('los:'),losSets=los?Object.keys((await store.load(actor)).log?.[input.day]?.sets||{}).filter(k=>k.startsWith(input.workout+':')).length:0;
    if(los&&(input.workout!=='los:'+input.day||!losSets))bad();
    await change(actor,()=>[{op:'workout_done',day:input.day,workout:input.workout}]);
    // A workout finished today goes into the training log (week streak, achievements), like finish_workout did.
    // A loose workout filled in afterwards (at most 7 days) counts on the day it was done.
    if(onWorkoutDone&&los){try{await onWorkoutDone(actor,{sets:losSets,finished:true,day:input.day});}catch{}}
    else if(onWorkoutDone&&input.day===dayOf(now())){
     // An own schema changed this week has a new id: its sets of this weekday under the old id count too (2026-12-22).
     const d=await store.load(actor),prefix=input.workout+':',keys=new Set(),own=/^own:.+:(mon|tue|wed|thu|fri|sat|sun)$/.exec(input.workout);
     const ours=key=>key.startsWith(prefix)||!!own&&new RegExp('^own:[^:]+:'+own[1]+':\\d+:\\d+$').test(key);
     for(const [k,e] of Object.entries(d.log||{}))if(k>=dayOf(now()-6*DAY))for(const key of Object.keys(e.sets||{}))if(ours(key))keys.add(key);
     // The home workout (15 minuten thuis, member_v1/wensen.js) has no set rows: it counts with its fixed number of sets.
     try{await onWorkoutDone(actor,{sets:input.workout===Wens.HOME_ID?Math.max(keys.size,Wens.HOME_SETS):keys.size,finished:true});}catch{}
    }
    return read(actor);}
   // Trainingshistorie: elke dag met sets of een afgeronde training (het dagboek bewaart maximaal 120 dagen).
   case 'member_history':{need([]);const d=await store.load(actor),days=[];
    for(const [day,e] of Object.entries(d.log||{})){
     const sets=Object.entries(e.sets||{}),done=(e.done||[]).length>0;if(!sets.length&&!done)continue;
     const by=new Map();for(const [,s] of sets.sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true})))if(s.exercise){if(!by.has(s.exercise))by.set(s.exercise,[]);by.get(s.exercise).push({load:s.load,reps:s.reps});}
     days.push({day,done,sets:sets.length,exercises:[...by].map(([exercise,list])=>({exercise,sets:list}))});}
    return {ok:true,days:days.sort((a,b)=>b.day.localeCompare(a.day))};}
   case 'member_meal':need(['day','key','state','grams']);if(!logDay(input.day))bad();
    await change(actor,()=>[{op:'meal_put',day:input.day,key:input.key,state:input.state,grams:input.grams}]);return read(actor);
   case 'member_food_add':{const F=['day','id','name','grams','kcal','protein','carbs','fat'];if(!exact(input,F)&&!exact(input,[...F,'meal']))bad();if(!logDay(input.day))bad();
    await change(actor,()=>[{op:'food_add',day:input.day,record:{id:input.id,name:input.name,grams:input.grams,kcal:input.kcal,protein:input.protein,carbs:input.carbs,fat:input.fat,...(input.meal!==undefined?{meal:input.meal}:{})}}]);return read(actor);}
   case 'member_food_remove':need(['day','id']);if(!logDay(input.day))bad();await change(actor,()=>[{op:'food_remove',day:input.day,id:input.id}]);return read(actor);
   case 'member_product_save':need(['barcode','name','kcal','protein','carbs','fat']);
    if(!(await canScan(actor)))return refused('scan_locked');
    await change(actor,()=>[{op:'product_put',record:{barcode:input.barcode,name:input.name,kcal:input.kcal,protein:input.protein,carbs:input.carbs,fat:input.fat}}]);return read(actor);
   // weekdays (Youri 2026-12-22): which days they train; older apps send none.
   // health (review 2026-12-22): the short health check, optional (older apps send none).
   // ritme (Youri 2026-12-27): bedtime, wake-up time, how they sleep and what the day looks like; kept apart, older apps send none.
   case 'member_intake_save':{const ritme=input.ritme;delete input.ritme;if(ritme!==undefined&&!Doelen.ritmeOk(ritme))bad();
    const K=['goal','level','days','place','minutes','food','meals','wish'];
    if(![K,[...K,'weekdays'],[...K,'health'],[...K,'weekdays','health'],[...K,'health','postpartum'],[...K,'weekdays','health','postpartum']].some(k=>exact(input,k)))need(K);
    if(typeof input.wish!=='string')bad();
    // R7 (AVG art. 9): the health answers are only kept with the member's own consent; without it they are left out (skipping is allowed).
    S.check({op:'intake_put',record:{...input,at:now()}}); // the answers are checked as before, also when they are left out
    await change(actor,d=>{const {health,postpartum,...rest}=input;return [{op:'intake_put',record:{...(G.given(d)?input:rest),at:now()}},...(ritme?[{op:'ritme_put',record:{...ritme,at:now()}}]:[])];});return read(actor);}
   // R7: give (true) or withdraw / say no (false) the consent for the health answers; false wipes the stored answers at once.
   case 'member_health_consent':need(['consent']);if(typeof input.consent!=='boolean')bad();
    await change(actor,()=>[{op:'health_consent',consent:input.consent,version:G.VERSION,at:now()}]);return read(actor);
   // Product catalog (Open Food Facts): search for everyone, barcode with the scanner rights (Youri 2026-12-22).
   case 'member_food_search':need(['q']);if(typeof input.q!=='string'||input.q.length>80)bad();return {ok:true,items:Cat.shared().search(input.q)};
   case 'member_food_barcode':need(['code']);if(typeof input.code!=='string'||!/^\d{8,14}$/.test(input.code))bad();
    if(!(await canScan(actor)))return refused('scan_locked');{const item=Cat.shared().barcode(input.code),known=item?null:Cat.shared().known(input.code);return {ok:true,item,...(known?{known}:{})};}
   // Boodschappenlijst: the ingredients of a recipe for 1-8 portions, added up per ingredient; tick; clear the ticked ones or all.
   case 'member_shop_add':{need(['recipe','portions']);const r=Recepten.byId(input.recipe);if(!r||!Number.isSafeInteger(input.portions)||input.portions<1||input.portions>8)bad();
    await change(actor,()=>[{op:'shop_add',recipe:r.id,items:Recepten.itemsFor(r,input.portions)}]);return read(actor);}
   case 'member_shop_tick':need(['key','done']);await change(actor,()=>[{op:'shop_tick',key:input.key,done:input.done}]);return read(actor);
   case 'member_shop_clear':need(['which']);await change(actor,()=>[{op:'shop_clear',which:input.which}]);return read(actor);
   // Day values from a link (Apple Gezondheid, Health Connect): only with FMZ_GEZONDHEID_KOPPELING on. Days the member typed
   // themselves stay as they are (store health_put); at most the last 14 days, never in the future.
   case 'member_health_sync':{need(['source','days']);if(!koppeling)return refused('koppeling_uit');
    if(!['apple','google'].includes(input.source)||!Array.isArray(input.days)||!input.days.length||input.days.length>14)bad();
    const muts=[];
    for(const x of input.days){const ks=Object.keys(x||{});if(!x||typeof x!=='object'||!ks.includes('day')||ks.length<2||!ks.every(k=>['day','steps','sleep'].includes(k)))bad();
     if(!S.isDay(x.day)||x.day>today()||x.day<dayOf(now()-14*DAY))bad();
     if('steps' in x)muts.push({op:'health_put',kind:'steps',day:x.day,value:x.steps,source:input.source});
     if('sleep' in x)muts.push({op:'health_put',kind:'sleep',day:x.day,value:x.sleep,source:input.source});}
    let kept=0;
    await change(actor,d=>{kept=muts.filter(m=>{const map=m.kind==='steps'?d.steps:d.sleep||{};return Object.hasOwn(map,m.day)&&!d.bron?.[m.kind]?.[m.day];}).length;return muts;});
    return {...await read(actor),synced:muts.length-kept,kept};}
   // Older apps send water and steps only; that is the member's own choice too. An open step for the goals is closed.
   case 'member_goals':{const old=!('sleep' in input);need(old?['water','steps']:['water','steps','sleep','bed']);if(!Doelen.doelenOk(input))bad();
    await change(actor,d=>[...(d.ai?.proposals||[]).filter(p=>p.kind==='goals'&&['open','waiting'].includes(p.status)).map(p=>({op:'ai_proposal_status',id:p.id,from:p.status,to:'expired'})),
     {op:'goals',water:input.water,steps:input.steps,sleep:(old?d.goals?.sleep:input.sleep)??null,bed:(old?d.goals?.bed:input.bed)??null,by:'zelf',at:now()}]);return read(actor);}
   case 'member_chat_read':need([]);return chatRead(actor);
   case 'member_chat_seen':need([]);await change(actor,d=>unreadFrom(d,'youri')?[{op:'msg_seen',from:'youri'}]:[]);return chatRead(actor);
   case 'member_chat_send':{need(['text']);const t=text(input.text);
    if(!await isClient(actor))return refused('no_relation');
    let sent=null;await change(actor,d=>{const at=now();sent=msgId(d,at);return [{op:'msg_put',record:{id:sent,from:'lid',text:t,at,seen:false}}];});
    // PT-assistent: Youri gets a concept answer (youri_coach_v1/assistent.cjs); never waited on, never fails the send.
    if(onChat&&sent)Promise.resolve().then(()=>onChat(actor,sent)).catch(()=>{});
    return chatRead(actor);}
  }
  return bad();
 }
 async function threads(){
  const rows=[];
  for(const {key,doc} of await store.list()){
   if(!doc.messages.length)continue;
   const last=doc.messages[doc.messages.length-1];
   rows.push({member:key,name:nameFor(key)||'Lid',unread:unreadFrom(doc,'lid'),last:{from:last.from,text:last.text.slice(0,140),at:last.at}});
  }
  rows.sort((a,b)=>b.last.at-a.last.at);
  return rows;
 }
 async function unreadThreads(){return (await threads()).filter(t=>t.unread>0).length;}
 async function owner(b){
  const op=b.operation,{operation:_o,...input}=b;
  if(op==='member_chat_list'){if(!exact(input,[]))bad();const rows=await threads();return {ok:true,threads:rows,unread:rows.filter(t=>t.unread>0).length};}
  if(!isActor(input.member))bad();
  if(op==='member_chat_thread'){if(!exact(input,['member']))bad();
   const d=await change(input.member,doc=>unreadFrom(doc,'lid')?[{op:'msg_seen',from:'lid'}]:[]);
   return {ok:true,member:input.member,name:nameFor(input.member)||'Lid',client:await isClient(input.member),messages:d.messages.slice(-CHAT)};}
  if(!exact(input,['member','text']))bad();
  const t=text(input.text);
  if(!await isClient(input.member))return refused('no_relation');
  let id=null;
  const d=await change(input.member,doc=>{const at=now();id=msgId(doc,at);return [{op:'msg_put',record:{id,from:'youri',text:t,at,seen:false}}];});
  try{await notify(input.member,{key:'chat-'+id,title:'Bericht van Youri',body:t.slice(0,400)});}catch{}
  return {ok:true,member:input.member,name:nameFor(input.member)||'Lid',client:true,messages:d.messages.slice(-CHAT)};
 }
 async function handle(actor,body){
  const op=body?.operation;
  try{
   if(OWNER_OPS.includes(op))return actor===ownerActor?await owner(body):refused('owner_only');
   if(!OPS.includes(op))return refused('request_invalid');
   if(!isActor(actor)||(actor!==ownerActor&&isMember(actor)===false))return refused('members_only'); // the owner trains too: own document
   return await member(actor,body);
  }catch(e){return refused(['request_invalid','mutation_invalid'].includes(e.message)?'request_invalid':'store_unavailable');}
 }
 return Object.freeze({OPS:Object.freeze([...OPS,...OWNER_OPS]),handle,unreadThreads,store});
}
module.exports=Object.freeze({create,OPS,OWNER_OPS});
