'use strict';
// Storage contract for member_v1 (LOCAL durable app): one JSON document per member
// (key = actor uuid) with the member's own trackers (water, steps, soreness, body
// measurements, goals) and the chat with Youri. The mutation contract and its pure
// apply() live HERE only; member_v1/member_store.py stores whole documents with an
// optimistic revision check (private stdin pipe, tag {"member":1}).
// Spec: docs/superpowers/specs/2026-12-18-nieuwe-ledenapp-design.md
const Doelen=require('./doelen.js'); // dagdoelen en slaapritme (2026-12-27)
const Habit=require('./gewoonte.js'); // Gewoonte van de week: habit_put / habit_tick / habit_clear (2026-12-22)
const Recepten=require('./recepten.js'); // boodschappenlijst: shop_add / shop_tick / shop_clear (2026-12-22)
const G=require('./gezondheid_toestemming.cjs'); // health consent: withdrawing also strips the health lines from the chats (review r7)
const Dubbel=require('../oefeningen_v1/dubbel.js'); // exercises in the library twice: records under the old slug count with the visible one (testronde 5)
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LIMITS=Object.freeze({prs:300,lifts:200,days:400,body:400,messages:1000,text:1000,sets:300,meals:100,logDays:120,extra:60,products:200,name:80});
const RANGE=Object.freeze({water:[0,10000],steps:[0,100000],sore:[0,10],weight:[20,400],cm:[20,300],goalWater:[250,10000],goalSteps:[500,100000],load:[0,1000],reps:[0,1000],rpe:[1,10],grams:[0,5000],kcal:[0,900],macro:[0,100]});
const MEAL_STATES=Object.freeze(['eaten','not_eaten','missing']);
// Steps and sleep per day have a source (spec 2026-12-22-gezondheid-koppeling.md): 'zelf' (typed by the member) or a link
// ('apple', 'google', 'opdracht'). doc.bron {steps:{day:source},sleep:{day:source}} holds only link values: a day without
// an entry is 'zelf' (also every older value), and a link never overwrites it (health_put skips that day).
const SOURCES=Object.freeze(['zelf','apple','google','opdracht']),LINKS=Object.freeze(SOURCES.slice(1));
const SENDERS=Object.freeze(['lid','youri']);
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const int=(x,[a,b])=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const num=(x,[a,b])=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b&&Math.round(x*10)===x*10;
const opt=(x,r)=>x===null||num(x,r);
// Lifted weight: up to three decimals, so every gym's plates and stacks fit (31,25 and 31,125) (Youri 2026-12-28).
const kilo=x=>typeof x==='number'&&Number.isFinite(x)&&x>=RANGE.load[0]&&x<=RANGE.load[1]&&Math.abs(x*1000-Math.round(x*1000))<1e-6;
const optKilo=x=>x===null||kilo(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const BODY=['day','weight','waist','chest','hips'],MSG=['id','from','text','at','seen'];
const FOOD=['id','name','grams','kcal','protein','carbs','fat'],PRODUCT=['barcode','name','kcal','protein','carbs','fat'];
// Testklanten 2026-12-22: food the member adds can go with a meal of the day (optional, older entries have none).
const FOOD_MEALS=Object.freeze(['ontbijt','lunch','avond','tussendoor']);
const name=x=>typeof x==='string'&&x.trim().length>0&&x.length<=LIMITS.name;
const per100=r=>int(r.kcal,RANGE.kcal)&&['protein','carbs','fat'].every(k=>num(r[k],RANGE.macro));
const barcode=x=>typeof x==='string'&&/^\d{8,14}$/.test(x);
// Welkom-intake (Youri 2026-12-22): what the member wants, asked before the tour. Pain and injuries only go to
// Youri AI's schema form, with the member's consent. Review 2026-12-22: a short health check (yes/no: high blood
// pressure, heart, diabetes, medication for heart rate or blood pressure, pregnant or just given birth) is kept here,
// in the member's own document; Youri AI gets it only with AI consent, Youri (PT) only through the member's own message.
// Browsertest nepklanten 2026-12-22: goal "balans" (vallen voorkomen), 15 minutes, "flexitarisch" (meestal vegetarisch), and after a
// birth (optional postpartum): zwanger or bevallen, how many weeks ago, abdominal separation (diastase) and pelvic floor complaints.
const INTAKE=Object.freeze({goal:['afvallen','spieren','sterker','fitter','gezond','balans'],level:['beginner','beetje','gevorderd'],place:['sportschool','thuis_spullen','thuis_niets','buiten'],
 food:['alles','flexitarisch','vegetarisch','veganistisch'],minutes:[15,20,30,45,60,75,90]});
const yesNoUnknown=x=>x===null||typeof x==='boolean';
const postpartumOk=p=>exact(p,['state','weeks','diastase','pelvic'])&&['zwanger','bevallen'].includes(p.state)&&(p.weeks===null||int(p.weeks,[0,104]))&&yesNoUnknown(p.diastase)&&yesNoUnknown(p.pelvic);
const INTAKE_KEYS=['goal','level','days','place','minutes','food','meals','wish','at'];
// Training days (Youri 2026-12-22): which weekdays, in week order, one per training day. Optional: older records have none.
const weekdaysOk=(w,days)=>Array.isArray(w)&&w.length>=1&&w.length===days&&w.every((x,i)=>WEEK.includes(x)&&(i===0||WEEK.indexOf(w[i-1])<WEEK.indexOf(x)));
const HEALTH_KEYS=['bp','heart','diabetes','meds','pregnant'];
const healthOk=h=>exact(h,HEALTH_KEYS)&&HEALTH_KEYS.every(k=>typeof h[k]==='boolean');
const intakeOk=r=>{if(!r||typeof r!=='object')return false;const {health,postpartum,...rest}=r;if(Object.hasOwn(r,'health')&&!healthOk(health))return false;
 if(Object.hasOwn(r,'postpartum')&&!(postpartumOk(postpartum)&&health?.pregnant===true))return false;return intakeBase(rest);};
const intakeBase=r=>(exact(r,INTAKE_KEYS)||exact(r,[...INTAKE_KEYS,'weekdays'])&&weekdaysOk(r.weekdays,r.days))&&INTAKE.goal.includes(r.goal)&&INTAKE.level.includes(r.level)&&int(r.days,[1,7])&&INTAKE.place.includes(r.place)
 &&INTAKE.minutes.includes(r.minutes)&&INTAKE.food.includes(r.food)&&int(r.meals,[1,8])&&typeof r.wish==='string'&&r.wish.length<=300&&ms(r.at);

// log: the member's own daily diary {day:{sets:{recordId:{load,reps,rpe}},done:[workoutId],meals:{itemId:{state,grams}}}}.
// The local server keeps plan records read-only (full_day21 off), and a plan row has one slot, not one per day.
// AVG log (owner document): who was deleted, when, by whom, and which steps still have to be done (never names or e-mail).
const PRIVACY_LOG=300,PRIVACY_BY=Object.freeze(['lid','eigenaar','automatisch']),PRIVACY_STEPS=Object.freeze(['stripe','database','login','fotos','app','meldingen']);
const privacyLogOk=r=>exact(r,['at','actor','by','missing'])&&ms(r.at)&&KEY.test(r.actor)&&PRIVACY_BY.includes(r.by)&&Array.isArray(r.missing)&&r.missing.length<=PRIVACY_STEPS.length&&r.missing.every(x=>PRIVACY_STEPS.includes(x));
function empty(){return {revision:0,water:{},steps:{},sore:{},body:[],goals:{water:2000,steps:8000},messages:[],log:{},
 ai:{consent:null,chat:[],proposals:[],used:{month:null,training:0,nutrition:0}},plans:{training:null,nutrition:null,history:[]},profile:{sex:null,age:null,height:null,excluded:[]}};}
// Youri AI-coach (spec 2026-12-19-ai-coach-design.md): shape checks only; the safety rules
// (catalogue, sets, kcal floor) live in youri_coach_v1/rules.cjs.
const AI=Object.freeze({chat:200,text:4000,proposals:20,history:10,days:7,exercises:12,meals:8,items:15,planBytes:20000});
const PROPOSAL_KINDS=Object.freeze(['training','nutrition','adjust_training','adjust_nutrition','tracker','goals']); // goals: small step of the daily goals (monthly review)
const PROPOSAL_STATES=Object.freeze(['open','done','declined','expired','waiting']);
const PLAN_SOURCES=Object.freeze(['zelf','ai','trainer']);
const WEEK=Object.freeze(['mon','tue','wed','thu','fri','sat','sun']);
const small=x=>{try{return JSON.stringify(x).length<=AI.planBytes;}catch{return false;}};
const text=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const nonneg=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
// about (why it was made this way) and cardio (what, how often, how long): optional text (Youri 2026-12-22).
const withText=(p,base,opt)=>!!p&&typeof p==='object'&&base.every(k=>Object.hasOwn(p,k))&&Object.keys(p).every(k=>base.includes(k)||opt.includes(k)&&typeof p[k]==='string'&&p[k].length<=900);
// sec:true on an exercise: its reps are seconds in this schema (Youri 2026-12-27, core on time for his PT clients).
function trainingPlan(p){
 return withText(p,['id','name','days'],['about','cardio'])&&id(p.id)&&name(p.name)&&Array.isArray(p.days)&&p.days.length>=1&&p.days.length<=AI.days
  &&p.days.every(d=>exact(d,['day','exercises'])&&WEEK.includes(d.day)&&Array.isArray(d.exercises)&&d.exercises.length>=1&&d.exercises.length<=AI.exercises
   &&d.exercises.every(e=>(exact(e,['slug','sets','reps','rest','load'])||exact(e,['slug','sets','reps','rest','load','sec'])&&e.sec===true)&&typeof e.slug==='string'&&/^[a-z0-9-]{1,80}$/.test(e.slug)
    &&Number.isSafeInteger(e.sets)&&exact(e.reps,['min','max'])&&Number.isSafeInteger(e.reps.min)&&Number.isSafeInteger(e.reps.max)
    &&Number.isSafeInteger(e.rest)&&(e.load===null||nonneg(e.load,1000))))&&new Set(p.days.map(d=>d.day)).size===p.days.length&&small(p);
}
function nutritionPlan(p){
 return withText(p,['id','name','kcal','meals'],['about'])&&id(p.id)&&name(p.name)&&Number.isSafeInteger(p.kcal)&&Array.isArray(p.meals)&&p.meals.length>=1&&p.meals.length<=AI.meals
  &&p.meals.every(m=>exact(m,['name','moment','items'])&&name(m.name)&&typeof m.moment==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(m.moment)
   &&Array.isArray(m.items)&&m.items.length>=1&&m.items.length<=AI.items
   &&m.items.every(i=>exact(i,['name','grams','kcal','protein','carbs','fat'])&&name(i.name)&&nonneg(i.grams,2000)&&nonneg(i.kcal,3000)
    &&['protein','carbs','fat'].every(k=>nonneg(i[k],300))))&&small(p);
}
const planOf=(kind,p)=>kind==='training'?trainingPlan(p):kind==='nutrition'?nutritionPlan(p):false;
const month=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
// Weekupdate van Youri AI (2026-12-22): the last update (numbers, Youri AI's text, what it cost Youri this month); week = its Monday.
const UPDATE_KINDS=Object.freeze(['week','month','restart']);
// ISO week key 'YYYY-Www' (the week of a day: the year of its Thursday). Also read by other modules (bijsturen, duwtjes).
const ISO_WEEK=/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
function isoWeek(d){const t=new Date(d+'T00:00:00Z'),th=new Date(t.getTime()+(3-(t.getUTCDay()+6)%7)*864e5),y=th.getUTCFullYear();
 return y+'-W'+String(1+Math.floor((th-Date.UTC(y,0,1))/864e5/7)).padStart(2,'0');}
const weekMonday=w=>{const y=+w.slice(0,4),j4=Date.UTC(y,0,4);return j4-((new Date(j4).getUTCDay()+6)%7)*864e5+(+w.slice(6)-1)*7*864e5;};
// Check-in answers (wekelijkse check-in): 1-5 scales and a note; weight and waist go into body_put. Kept 26 weeks.
const CHECKIN=['week','energy','sleep','stress','hunger','training','adherence','note'],CHECKIN_WEEKS=26;
const checkinOk=r=>exact(r,CHECKIN)&&ISO_WEEK.test(r.week)&&CHECKIN.slice(1,7).every(k=>int(r[k],[1,5]))&&typeof r.note==='string'&&r.note.length<=400;
const updateOk=r=>exact(r,['week','kind','at','stats','text','cost'])&&ISO_WEEK.test(r.week)&&UPDATE_KINDS.includes(r.kind)&&ms(r.at)
 &&!!r.stats&&typeof r.stats==='object'&&!Array.isArray(r.stats)&&JSON.stringify(r.stats).length<=3000&&(r.text===null||text(r.text,2000))
 &&exact(r.cost,['month','micro'])&&month(r.cost.month)&&Number.isSafeInteger(r.cost.micro)&&r.cost.micro>=0&&r.cost.micro<=1e9;
// Duwtjes (spec 2026-12-22 online coach, 3 en 4): what Youri AI already sent (no texts, no health data).
const NUDGE_KINDS=Object.freeze(['schema','gemist','record','eiwit','stil','w1','w2','w4','w12']),NUDGE_MAX=40;
// PT-assistent (spec 2026-12-22-pt-assistent-design.md): concepts the AI made for Youri about his PT client.
// Only the owner ever reads them (youri_coach_v1/assistent.cjs); no member operation returns doc.assistent.
// summary: for Youri (nl); message: the draft to the client (msg 'none' = no draft text); adjust: bijsturen proposals (aan 'youri').
const DRAFT=Object.freeze({kinds:['checkin','week','month','chat','stil'],msg:['open','sent','discarded','closed'],adjust:['open','accepted','discarded','closed'],max:30,
 keys:['id','key','kind','at','week','lang','summary','message','msg','adjust'],adjustKeys:['soort','kind','data','state']});
const draftOk=r=>exact(r,DRAFT.keys)&&id(r.id)&&typeof r.key==='string'&&/^[a-z]{2,8}:[A-Za-z0-9_.:-]{1,64}$/.test(r.key)&&DRAFT.kinds.includes(r.kind)&&ms(r.at)
 &&(r.week===null||ISO_WEEK.test(r.week))&&['nl','en','de'].includes(r.lang)&&(r.summary===null||text(r.summary,900))
 &&(r.message===null?r.msg==='none':text(r.message,LIMITS.text)&&r.msg==='open')
 &&Array.isArray(r.adjust)&&r.adjust.length<=2&&r.adjust.every(a=>exact(a,DRAFT.adjustKeys)&&['progressie','licht','terug','kcal'].includes(a.soort)
  &&['adjust_training','adjust_nutrition'].includes(a.kind)&&!!a.data&&typeof a.data==='object'&&!Array.isArray(a.data)&&small(a.data)&&a.state==='open');
// Herinneringen (wens-meldingen 2026-12-22, youri_coach_v1/meldingen.cjs): the member's own switches per kind and the
// training-day time; sent = what was already sent (kind + key, no texts, no health data).
const MELDING=Object.freeze({kinds:['eten','training','afspraak'],sentMax:60,from:'08:00',to:'12:00'});
const clock=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const meldingPrefsOk=p=>exact(p,['eten','training','afspraak','tijd'])&&['eten','training','afspraak'].every(k=>typeof p[k]==='boolean')
 &&clock(p.tijd)&&p.tijd>=MELDING.from&&p.tijd<=MELDING.to;
// Afspraak verzetten (coach_v1/verzet.cjs): the PT client's request to move one appointment; only Youri decides.
const VERZET=Object.freeze({states:['open','accepted','rejected','withdrawn'],max:30,options:3,note:500,reason:300,
 keys:['id','appt','date','time','type','options','note','at','status','reason','chosen','decided']});
const safeDay=x=>{try{return day(x);}catch{return false;}}; // an impossible date (2026-13-01) is refused, not thrown
const slotOk=o=>exact(o,['date','time'])&&safeDay(o.date)&&clock(o.time);
const verzetOk=r=>exact(r,VERZET.keys)&&id(r.id)&&typeof r.appt==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(r.appt)&&safeDay(r.date)&&clock(r.time)
 &&typeof r.type==='string'&&r.type.length>=1&&r.type.length<=40&&Array.isArray(r.options)&&r.options.length>=1&&r.options.length<=VERZET.options&&r.options.every(slotOk)
 &&new Set(r.options.map(o=>o.date+' '+o.time)).size===r.options.length&&typeof r.note==='string'&&r.note.length<=VERZET.note&&ms(r.at)
 &&r.status==='open'&&r.reason===null&&r.chosen===null&&r.decided===null;

// Eigenaar-meldingen (owner_v1/eigenaar_meldingen.cjs): only in the OWNER's own document; no e-mail addresses, first names only.
// Push devices (testklanten 2026-12-22): the phones a member (or the owner, in his own document) turned push on for, kept
// here so a server restart does not switch push off. Only endpoint + keys (pwa_v1/push_hook.cjs), at most 5.
const PUSH_MAX=5,B64U=/^[A-Za-z0-9_-]+={0,2}$/;
// R11 security (2026-12-24, scan F1): only an address on a known Web Push service (pwa_v1/push_hook.cjs endpointOk).
const {endpointOk:pushEndpointOk}=require('../pwa_v1/push_hook.cjs');
// iPhone-app (2026-12-26): 'apns:<token>' with empty keys (pwa_v1/apns.cjs).
const {tokenOf:apnsToken}=require('../pwa_v1/apns.cjs');
const pushDeviceOk=d=>exact(d,['endpoint','keys'])&&apnsToken(d.endpoint)?exact(d.keys,['p256dh','auth'])&&d.keys.p256dh===''&&d.keys.auth==='':exact(d,['endpoint','keys'])&&typeof d.endpoint==='string'&&d.endpoint.length<=1000&&pushEndpointOk(d.endpoint)
 &&exact(d.keys,['p256dh','auth'])&&typeof d.keys.p256dh==='string'&&B64U.test(d.keys.p256dh)&&d.keys.p256dh.length<=100&&typeof d.keys.auth==='string'&&B64U.test(d.keys.auth)&&d.keys.auth.length<=32;
const EIGENAAR=Object.freeze({modes:['uit','direct','dag'],keys:['prefs','seen','since','day','pending','steps','log','digest'],seen:5000,list:50});
const evOk=e=>exact(e,['kind','name','at'])&&['account','proef','betaald'].includes(e.kind)&&typeof e.name==='string'&&e.name.length<=40&&!e.name.includes('@')&&ms(e.at);
const eigenaarOk=r=>exact(r,EIGENAAR.keys)&&exact(r.prefs,['mode','tijd','push'])&&EIGENAAR.modes.includes(r.prefs.mode)&&clock(r.prefs.tijd)&&typeof r.prefs.push==='boolean'
 &&Array.isArray(r.seen)&&r.seen.length<=EIGENAAR.seen&&r.seen.every(x=>KEY.test(x))&&(r.since===null||ms(r.since))
 &&exact(r.day,['day','account','proef','betaald'])&&(r.day.day===null||day(r.day.day))&&['account','proef','betaald'].every(k=>int(r.day[k],[0,1e6]))
 &&Array.isArray(r.pending)&&r.pending.length<=EIGENAAR.list&&r.pending.every(evOk)&&Array.isArray(r.log)&&r.log.length<=EIGENAAR.list&&r.log.every(evOk)
 &&exact(r.steps,['month','done'])&&(r.steps.month===null||month(r.steps.month))&&Array.isArray(r.steps.done)&&r.steps.done.every(x=>[50,80,100].includes(x))
 &&(r.digest===null||day(r.digest));

function check(m){
 const r=m?.record;
 const ok=!!m&&typeof m==='object'&&(()=>{switch(m.op){
  case 'water':return exact(m,['op','day','ml'])&&day(m.day)&&int(m.ml,RANGE.water);
  case 'steps':return exact(m,['op','day','steps'])&&day(m.day)&&int(m.steps,RANGE.steps);
  case 'sore':return exact(m,['op','day','value'])&&day(m.day)&&int(m.value,RANGE.sore);
  // Sleep (minutes) and how you feel (1-10) per day, in the member's own document (browsertest 2026-12-22: the classic path did not save).
  case 'sleep':return exact(m,['op','day','minutes'])&&day(m.day)&&int(m.minutes,[0,1440]);
  case 'feel':return exact(m,['op','day','value'])&&day(m.day)&&int(m.value,[1,10]);
  case 'body_put':return exact(m,['op','record'])&&exact(r,BODY)&&day(r.day)&&opt(r.weight,RANGE.weight)&&['waist','chest','hips'].every(k=>opt(r[k],RANGE.cm))
   &&['weight','waist','chest','hips'].some(k=>r[k]!==null);
  case 'body_remove':return exact(m,['op','day'])&&day(m.day);
  // Water and steps (older apps), or all daily goals with who set them and when (member_v1/doelen.js).
  case 'goals':{if(!int(m.water,RANGE.goalWater)||!int(m.steps,RANGE.goalSteps))return false;if(exact(m,['op','water','steps']))return true;
   if(!exact(m,['op','water','steps','sleep','bed','by','at']))return false;const {op,by,at,...g}=m;return Doelen.doelenOk(g)&&Doelen.BY.includes(by)&&ms(at);}
  case 'ritme_put':{if(!r||typeof r!=='object')return false;const {at,...x}=r;return exact(m,['op','record'])&&Doelen.ritmeOk(x)&&ms(at);}
  case 'msg_put':return exact(m,['op','record'])&&exact(r,MSG)&&id(r.id)&&SENDERS.includes(r.from)&&typeof r.text==='string'
   &&r.text.trim().length>0&&r.text.length<=LIMITS.text&&ms(r.at)&&r.seen===false;
  case 'msg_seen':return exact(m,['op','from'])&&SENDERS.includes(m.from);
  case 'lift':return exact(m,['op','day','key','exercise','load','reps'])&&day(m.day)&&id(m.key)&&id(m.exercise)&&optKilo(m.load)&&int(m.reps,[1,RANGE.reps[1]]);
  case 'lift_undo':return exact(m,['op','day','key'])&&day(m.day)&&id(m.key);
  // exercise (optional, 2026-12-22): which exercise the set was, for "vorige keer" and to keep the week's log when the schema changes.
  case 'set_put':return (exact(m,['op','day','key','load','reps','rpe'])||exact(m,['op','day','key','load','reps','rpe','exercise'])&&id(m.exercise))&&day(m.day)&&id(m.key)&&optKilo(m.load)&&(m.reps===null||int(m.reps,RANGE.reps))
   &&(m.load!==null||m.reps!==null)&&(m.rpe===null||typeof m.rpe==='number'&&m.rpe>=1&&m.rpe<=10&&Number.isInteger(m.rpe*2));
  case 'set_remove':return exact(m,['op','day','key'])&&day(m.day)&&id(m.key);
  case 'workout_undo':
  case 'workout_done':return exact(m,['op','day','workout'])&&day(m.day)&&id(m.workout);
  case 'meal_put':return exact(m,['op','day','key','state','grams'])&&day(m.day)&&id(m.key)&&MEAL_STATES.includes(m.state)
   &&(m.state==='eaten'?int(m.grams,RANGE.grams)&&m.grams>0:m.state==='not_eaten'?m.grams===0:m.grams===null);
  case 'food_add':return exact(m,['op','day','record'])&&day(m.day)&&(exact(r,FOOD)||exact(r,[...FOOD,'meal'])&&FOOD_MEALS.includes(r.meal))&&id(r.id)&&name(r.name)&&int(r.grams,RANGE.grams)&&r.grams>0&&per100(r);
  case 'food_remove':return exact(m,['op','day','id'])&&day(m.day)&&id(m.id);
  case 'product_put':return exact(m,['op','record'])&&exact(r,PRODUCT)&&barcode(r.barcode)&&name(r.name)&&per100(r);
  case 'ai_consent':return exact(m,['op','consent'])&&(m.consent===null||exact(m.consent,['version','at','photos'])&&typeof m.consent.version==='string'
   &&/^\d{4}-\d{2}-\d{2}$/.test(m.consent.version)&&ms(m.consent.at)&&typeof m.consent.photos==='boolean');
  case 'ai_msg':return exact(m,['op','record'])&&exact(r,['id','from','text','at'])&&id(r.id)&&['lid','ai'].includes(r.from)&&text(r.text,AI.text)&&ms(r.at);
  case 'ai_clear':return exact(m,['op']);
  // "Meld dit antwoord" (youri_coach_v1/melden.cjs)
  case 'ai_meld_put':return exact(m,['op','record'])&&exact(r,['id','at','bron','reden','tekst','note','status'])&&id(r.id)&&ms(r.at)&&['chat','voorstel','weekupdate','fotocheck','maaltijd'].includes(r.bron)
   &&['gevaarlijk','fout','ongepast','anders'].includes(r.reden)&&text(r.tekst,2000)&&typeof r.note==='string'&&r.note.length<=500&&r.status==='open';
  case 'ai_meld_klaar':return exact(m,['op','id'])&&id(m.id);
  case 'ai_checked':return exact(m,['op','at'])&&Number.isSafeInteger(m.at)&&m.at>0;
  case 'ai_advised':return exact(m,['op','kind','at'])&&['training','nutrition'].includes(m.kind)&&Number.isSafeInteger(m.at)&&m.at>0;
  case 'ai_injury':return exact(m,['op','injury'])&&(m.injury===null||exact(m.injury,['area','seen','advice'])&&typeof m.injury.area==='string'&&m.injury.area.length>=1&&m.injury.area.length<=60
   &&typeof m.injury.seen==='boolean'&&(m.injury.advice===null||typeof m.injury.advice==='string'&&m.injury.advice.length<=400));
  // training prefs may also hold minutes (time per training, 10-180 or null; browsertest nepklanten 2026-12-22)
  case 'ai_prefs':{if(!exact(m,['op','kind','prefs'])||!Object.hasOwn(PREFS,m.kind)||!m.prefs||typeof m.prefs!=='object')return false;
   const {minutes,...p}=m.prefs;if(Object.hasOwn(m.prefs,'minutes')&&(m.kind!=='training'||!(minutes===null||int(minutes,[10,180]))))return false;
   return (exact(p,PREFS[m.kind])||m.kind==='training'&&exact(p,[...PREFS.training,'weekdays'])&&weekdaysOk(p.weekdays,p.days))
    &&Object.entries(p).every(([k,v])=>v===null||k==='weekdays'||(k==='days'?int(v,[1,7]):k==='meals'?int(v,[1,8]):typeof v==='string'&&v.length<=200));}
  case 'ai_prune':return exact(m,['op','before'])&&ms(m.before);
  // Automatisch bijsturen (youri_coach_v1/bijsturen.cjs): when Youri AI last proposed each kind of adjustment.
  case 'ai_bijsturen':return exact(m,['op','soort','at'])&&['progressie','licht','terug','kcal'].includes(m.soort)&&ms(m.at);
  case 'ai_proposal':return exact(m,['op','record'])&&exact(r,['id','kind','data','at','status'])&&id(r.id)&&PROPOSAL_KINDS.includes(r.kind)
   &&r.status==='open'&&ms(r.at)&&r.data!==null&&typeof r.data==='object'&&small(r.data);
  case 'ai_proposal_status':return exact(m,['op','id','from','to'])&&id(m.id)&&PROPOSAL_STATES.includes(m.from)&&PROPOSAL_STATES.includes(m.to);
  case 'plan_put':return (exact(m,['op','kind','plan','source'])||exact(m,['op','kind','plan','source','at'])&&Number.isSafeInteger(m.at)&&m.at>0)&&PLAN_SOURCES.includes(m.source)&&planOf(m.kind,m.plan);
  case 'plan_count':return exact(m,['op','kind','month'])&&['training','nutrition'].includes(m.kind)&&month(m.month);
  case 'profile_sex':return exact(m,['op','sex'])&&['m','v','x'].includes(m.sex);
  case 'profile_put':return exact(m,['op','record'])&&(exact(r,['sex','age','height','excluded'])||exact(r,['sex','age','height','excluded','target'])&&(r.target===null||typeof r.target==='number'&&Number.isFinite(r.target)&&r.target>=30&&r.target<=300))&&(r.sex===null||['m','v','x'].includes(r.sex))
   &&(r.age===null||int(r.age,[18,120]))&&(r.height===null||int(r.height,[100,250]))&&Array.isArray(r.excluded)&&r.excluded.length<=20
   &&r.excluded.every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=40);
  case 'plan_clear':return exact(m,['op','kind'])&&['training','nutrition'].includes(m.kind);
  case 'intake_put':return exact(m,['op','record'])&&intakeOk(m.record);
  // R7 (AVG art. 9): the member's own consent for the health answers, with text version and time; false = said no / withdrawn.
  case 'health_consent':return exact(m,['op','consent','version','at'])&&typeof m.consent==='boolean'&&typeof m.version==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(m.version)&&ms(m.at);
  case 'ai_update':return exact(m,['op','record'])&&updateOk(m.record); // weekupdate van Youri AI (youri_coach_v1/weekupdate.cjs)
  case 'checkin_invite':return exact(m,['op','record'])&&exact(r,['week','kind','end'])&&ISO_WEEK.test(r.week)&&['week','month'].includes(r.kind)&&day(r.end)&&new Date(r.end+'T00:00:00Z').getUTCDay()===0;
  case 'checkin_put':return exact(m,['op','record'])&&checkinOk(r);
  case 'checkin_clear':return exact(m,['op']); // Youri AI consent withdrawn by a member who is not a PT client (review 2026-12-22)
  case 'nudge_sent':return exact(m,['op','kind','at'])&&NUDGE_KINDS.includes(m.kind)&&ms(m.at);
  case 'habit_put':case 'habit_tick':case 'habit_clear':return Habit.check(m); // gewoonte van de week
  // Gemiste training (wensen 2026-12-22): today's choice for yesterday's missed workout; the schema itself never changes.
  case 'catchup':return exact(m,['op','day','workout','choice'])&&day(m.day)&&id(m.workout)&&['inhalen','overslaan'].includes(m.choice);
  // Vaste trainingsdagen uit (Youri 2026-12-30): the workouts of the schema are not tied to a weekday; schema and log stay as they are.
  case 'losse_dagen':return exact(m,['op','on'])&&typeof m.on==='boolean';
  case 'shop_add':case 'shop_tick':case 'shop_clear':return Recepten.check(m); // boodschappenlijst (member_v1/recepten.js)
  case 'health_put':return exact(m,['op','kind','day','value','source'])&&['steps','sleep'].includes(m.kind)&&day(m.day)&&int(m.value,m.kind==='steps'?RANGE.steps:[0,1440])&&LINKS.includes(m.source);
  case 'pt_draft_put':return exact(m,['op','record'])&&draftOk(r); // PT-assistent
  case 'pt_draft_state':return exact(m,['op','id','part','index','from','to'])&&id(m.id)&&(m.part==='msg'?m.index===null&&DRAFT.msg.includes(m.from)&&DRAFT.msg.includes(m.to)
   :m.part==='adjust'&&int(m.index,[0,1])&&DRAFT.adjust.includes(m.from)&&DRAFT.adjust.includes(m.to));
  // Youri's own AI cost this month for this member (weekupdate + PT-assistent): added up, never wiped (also not on consent withdrawal).
  case 'youri_cost':return exact(m,['op','month','micro'])&&month(m.month)&&Number.isSafeInteger(m.micro)&&m.micro>=0&&m.micro<=1e8;
  case 'eigenaar_state':return exact(m,['op','record'])&&eigenaarOk(r);
  case 'push_devices':return exact(m,['op','list'])&&Array.isArray(m.list)&&m.list.length<=PUSH_MAX&&m.list.every(pushDeviceOk)&&new Set(m.list.map(d=>d.endpoint)).size===m.list.length;
  case 'melding_prefs':return exact(m,['op','prefs'])&&meldingPrefsOk(m.prefs);
  case 'melding_sent':return exact(m,['op','kind','key','at'])&&MELDING.kinds.includes(m.kind)&&typeof m.key==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(m.key)&&ms(m.at);
  case 'verzet_put':return exact(m,['op','record'])&&verzetOk(r);
  case 'verzet_state':return exact(m,['op','id','to','reason','chosen','at'])&&id(m.id)&&['accepted','rejected','withdrawn'].includes(m.to)&&ms(m.at)
   &&(m.to==='accepted'?int(m.chosen,[0,VERZET.options-1])&&m.reason===null:m.chosen===null&&(m.to==='withdrawn'?m.reason===null:typeof m.reason==='string'&&m.reason.trim().length>0&&m.reason.length<=VERZET.reason));
  // AVG (R7 wissen, 2026-12-23): privacy_wipe empties the whole document (account deleted); privacy_seen/privacy_warned keep
  // the last app day and the 14-day notice for the automatic clean-up; privacy_log is the owner's own list of executed requests.
  case 'privacy_wipe':return exact(m,['op']);
  // R8 klein: privacy_seen may carry the member's app language (nl/en/de) for the clean-up e-mail.
  case 'privacy_seen':return (exact(m,['op','day'])||exact(m,['op','day','lang'])&&['nl','en','de'].includes(m.lang))&&day(m.day);
  case 'privacy_warned':return exact(m,['op','day'])&&day(m.day);
  case 'privacy_log':return exact(m,['op','record'])&&privacyLogOk(r);
  default:return false;
 }})();
 if(!ok)fail('mutation_invalid');
}
// The member typed this day's value: it is 'zelf' again (no link source), so a link keeps away from it.
function own(s,kind,d){const b=s.bron?.[kind];if(b){delete b[d];for(const k of Object.keys(b))if(!Object.hasOwn(kind==='steps'?s.steps:s.sleep||{},k))delete b[k];}}
// Keep the newest LIMITS.days days of a {day:value} map.
function setDay(map,d,v,keep=LIMITS.days){map[d]=v;const keys=Object.keys(map).sort();for(const k of keys.slice(0,Math.max(0,keys.length-keep)))delete map[k];}

// What a member told Youri AI before a new schema (no health data): see spec 2026-12-20.
const PREFS=Object.freeze({training:['goal','level','days','place','likes','dislikes'],nutrition:['goal','likes','dislikes','meals']});
const coach=s=>{if(!s.ai)s.ai=empty().ai;return s.ai;};
const plans=s=>{if(!s.plans)s.plans=empty().plans;return s.plans;};
const assistent=s=>{if(!s.assistent)s.assistent={drafts:[]};return s.assistent;};
// A concept waits for Youri while its message or one of its adjustments is still open.
const waiting=x=>x.msg==='open'||x.adjust.some(a=>a.state==='open');
function entry(s,d){if(!s.log)s.log={};if(!s.log[d])setDay(s.log,d,{sets:{},done:[],meals:{}},LIMITS.logDays);return s.log[d];}
// progress: records (PR's) that stay when a schema changes or the diary gets old.
// lifts {exercise:{first,best,top:{load,reps,day},from:{day,key},base:{key:{load,reps}}}}, prs [{exercise,day,key,load,reps,prev}], count.
// Testklanten 2026-12-22: the whole first training of an exercise is its start (warm-up sets are no records); a record is a
// higher estimated 1RM (Epley: kg x (1 + reps/30), so 90x12 and 100x5 compare fairly) or a heavier weight than ever;
// without weight: more reps than ever. Several record sets of one exercise on one day count as one record (count, badges).
// Records shown to the member (badges, Youri AI): one start record per exercise plus the records after it (testronde 4).
const recordTotal=pg=>Math.max(0,pg?.count||0)+Object.keys(pg?.lifts||{}).length;
const progress=s=>{if(!s.progress)s.progress={lifts:{},prs:[],count:0};return s.progress;};
const score=x=>x.load?[1,x.load*(1+x.reps/30)]:[0,x.reps];
const above=(a,b)=>{const x=score(a),y=score(b);return x[0]!==y[0]?x[0]>y[0]:x[1]>y[1]+1e-9;};
const heavier=(a,b)=>(a.load||0)>(b.load||0)||(a.load||0)===(b.load||0)&&!!a.load&&a.reps>b.reps;
const pick=(list,win)=>list.reduce((a,b)=>win(b,a)?b:a);
const topOf=l=>l.top||pick([l.first,l.best],heavier);
// Start, best and heaviest again from the start sets (first day) or from the start plus the records left.
function rebase(l){const list=Object.values(l.base).map(x=>({load:x.load,reps:x.reps,day:l.first.day}));l.first=l.best=pick(list,above);l.top=pick(list,heavier);}
function rebuild(l,prs){const list=[l.first,...prs.map(p=>({load:p.load,reps:p.reps,day:p.day}))];l.best=pick(list,above);l.top=pick(list,heavier);}
const baseOf=l=>l.base||(l.base=l.from?{[l.from.key]:{load:l.first.load,reps:l.first.reps}}:{});
// Records of an exercise that is in the library twice (oefeningen_v1/dubbel.js) go under the visible slug: an older
// document with both keys is merged (earliest start, best and heaviest of both). Pure: returns a new progress.
function samenvoegen(pg0){
 if(!pg0||!pg0.lifts||!Object.keys(pg0.lifts).some(Dubbel.verborgen)&&!(pg0.prs||[]).some(p=>Dubbel.verborgen(p.exercise)))return pg0;
 const pg=structuredClone(pg0);pg.prs=(pg.prs||[]).map(p=>Dubbel.verborgen(p.exercise)?{...p,exercise:Dubbel.canon(p.exercise)}:p);
 for(const old of Object.keys(pg.lifts).filter(Dubbel.verborgen)){
  const to=Dubbel.canon(old),a=pg.lifts[old],b=pg.lifts[to];delete pg.lifts[old];
  if(!b){pg.lifts[to]=a;continue;}
  const [first,other]=(a.first?.day||'')<=(b.first?.day||'')?[a,b]:[b,a];
  const all=[first.best,other.first,other.best].filter(Boolean);
  pg.lifts[to]={...first,best:pick(all,above),top:pick([topOf(first),topOf(other)].filter(Boolean),heavier)};
 }
 return pg;
}
// An earlier day filled in later (los.js, at most 7 days): the sets of this exercise from that day on are judged again in
// the order of the days, so a later set never counts as the record before it. The diary holds all those sets.
const inLog=(s,ex,from)=>Object.keys(s.log||{}).filter(d=>d>=from).sort().flatMap(d=>Object.entries(s.log[d].sets||{}).filter(([,v])=>v.exercise===ex&&v.reps>=1)
 .sort(([a],[b])=>a<b?-1:1).map(([key,v])=>({op:'lift',day:d,key,exercise:ex,load:v.load,reps:v.reps})));
const later=(s,ex,day)=>inLog(s,ex,day).some(x=>x.day>day);
function opnieuw(s,ex,from){
 const pg=progress(s),cur=pg.lifts[ex],days=l=>new Set(l.map(p=>p.day)).size,mine=pg.prs.filter(p=>p.exercise===ex);
 const keep=cur&&cur.first.day<from?mine.filter(p=>p.day<from):[];
 pg.prs=pg.prs.filter(p=>p.exercise!==ex||keep.includes(p));pg.count=Math.max(0,pg.count-(days(mine)-days(keep)));
 if(cur){if(cur.first.day<from)rebuild(cur,keep);else delete pg.lifts[ex];}
 for(const x of inLog(s,ex,from))lift(s,x);
 pg.prs.sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0);
}
function lift(s,m){
 const pg=progress(s),cur=pg.lifts[m.exercise],now={load:m.load,reps:m.reps,day:m.day};
 if(!cur){if(Object.keys(pg.lifts).length>=LIMITS.lifts)return;pg.lifts[m.exercise]={first:now,best:now,top:now,from:{day:m.day,key:m.key},base:{[m.key]:{load:m.load,reps:m.reps}}};return;}
 if(cur.first.day===m.day&&!pg.prs.some(p=>p.exercise===m.exercise)){const base=baseOf(cur);if(base[m.key]||Object.keys(base).length<30){base[m.key]={load:m.load,reps:m.reps};rebase(cur);}return;}
 const top=topOf(cur),up=above(now,cur.best),hv=!!m.load&&(m.load>(top.load||0));
 if(!up&&!hv){cur.top=heavier(now,top)?now:top;return;}
 const sameDay=pg.prs.some(p=>p.exercise===m.exercise&&p.day===m.day),was=up?cur.best:top;
 pg.prs.push({exercise:m.exercise,day:m.day,key:m.key,load:m.load,reps:m.reps,prev:{load:was.load,reps:was.reps,day:was.day}});
 if(pg.prs.length>LIMITS.prs)pg.prs.splice(0,pg.prs.length-LIMITS.prs);
 if(!sameDay)pg.count++;
 if(up)cur.best=now;cur.top=heavier(now,top)?now:top;
}
function liftUndo(s,m){
 const pg=progress(s),ex=pg.prs.find(p=>p.day===m.day&&p.key===m.key)?.exercise||Object.keys(pg.lifts).find(x=>pg.lifts[x].first?.day===m.day&&baseOf(pg.lifts[x])[m.key]);
 liftWeg(s,m);if(ex&&later(s,ex,m.day))opnieuw(s,ex,m.day);
}
function liftWeg(s,m){
 const pg=progress(s),i=pg.prs.findIndex(p=>p.day===m.day&&p.key===m.key);
 if(i>=0){const p=pg.prs[i];pg.prs.splice(i,1);
  if(!pg.prs.some(x=>x.exercise===p.exercise&&x.day===p.day))pg.count=Math.max(0,pg.count-1);
  const cur=pg.lifts[p.exercise];if(cur)rebuild(cur,pg.prs.filter(x=>x.exercise===p.exercise));return;}
 for(const [ex,l] of Object.entries(pg.lifts)){
  if(l.first?.day!==m.day||pg.prs.some(p=>p.exercise===ex))continue;
  const base=baseOf(l);if(!base[m.key])continue;delete base[m.key];
  if(!Object.keys(base).length)delete pg.lifts[ex];else rebase(l);}
}
function apply(doc,key,mutations){
 if(!KEY.test(key))fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(doc);
 if(s.progress)s.progress=samenvoegen(s.progress);
 for(let m of mutations){
  check(m);
  if((m.op==='lift'||m.op==='set_put')&&m.exercise&&Dubbel.verborgen(m.exercise))m={...m,exercise:Dubbel.canon(m.exercise)};
  switch(m.op){
   case 'water':setDay(s.water,m.day,m.ml);break;
   case 'steps':setDay(s.steps,m.day,m.steps);own(s,'steps',m.day);break;
   case 'sore':setDay(s.sore,m.day,m.value);break;
   case 'sleep':setDay(s.sleep||=({}),m.day,m.minutes);own(s,'sleep',m.day);break;
   case 'health_put':{const map=m.kind==='steps'?s.steps:(s.sleep||=({}));
    if(Object.hasOwn(map,m.day)&&!s.bron?.[m.kind]?.[m.day])break; // typed by the member: a link never overwrites it
    setDay(map,m.day,m.value);s.bron||={};const b=s.bron[m.kind]||={};b[m.day]=m.source;for(const k of Object.keys(b))if(!Object.hasOwn(map,k))delete b[k];break;}
   case 'feel':setDay(s.feel||=({}),m.day,m.value);break;
   case 'body_put':s.body=s.body.filter(b=>b.day!==m.record.day);s.body.push({...m.record});s.body.sort((a,b)=>a.day<b.day?-1:1);
    if(s.body.length>LIMITS.body)s.body.splice(0,s.body.length-LIMITS.body);break;
   case 'body_remove':s.body=s.body.filter(b=>b.day!==m.day);break;
   case 'goals':{const {op,...g}=m;s.goals={...s.goals,...g};break;}
   case 'ritme_put':s.ritme={...m.record};break;
   case 'msg_put':if(s.messages.some(x=>x.id===m.record.id))fail('store_conflict');
    if(s.messages.length>=LIMITS.messages)s.messages.shift();s.messages.push({...m.record});break;
   case 'msg_seen':for(const x of s.messages)if(x.from===m.from)x.seen=true;break;
   case 'lift':if(later(s,m.exercise,m.day))opnieuw(s,m.exercise,m.day);else lift(s,m);break;
   case 'lift_undo':liftUndo(s,m);break;
   case 'set_put':{const e=entry(s,m.day);if(!e.sets[m.key]&&Object.keys(e.sets).length>=LIMITS.sets)fail('store_capacity');e.sets[m.key]={load:m.load,reps:m.reps,rpe:m.rpe,...(m.exercise?{exercise:m.exercise}:{})};break;}
   case 'set_remove':delete entry(s,m.day).sets[m.key];break;
   case 'food_add':{const e=entry(s,m.day);e.extra||=[];if(e.extra.some(x=>x.id===m.record.id))fail('store_conflict');if(e.extra.length>=LIMITS.extra)fail('store_capacity');e.extra.push({...m.record,name:m.record.name.trim()});break;}
   case 'food_remove':{const e=entry(s,m.day);e.extra=(e.extra||[]).filter(x=>x.id!==m.id);break;}
   case 'product_put':{s.products||=[];const i=s.products.findIndex(p=>p.barcode===m.record.barcode),p={...m.record,name:m.record.name.trim()};if(i>=0)s.products[i]=p;else{if(s.products.length>=LIMITS.products)fail('store_capacity');s.products.push(p);}break;}
   case 'workout_undo':{const e=entry(s,m.day);e.done=e.done.filter(w=>w!==m.workout);break;}
   case 'workout_done':{const e=entry(s,m.day);if(!e.done.includes(m.workout)){if(e.done.length>=LIMITS.sets)fail('store_capacity');e.done.push(m.workout);}break;}
   case 'meal_put':{const e=entry(s,m.day);if(m.state==='missing')delete e.meals[m.key];else{if(!e.meals[m.key]&&Object.keys(e.meals).length>=LIMITS.meals)fail('store_capacity');e.meals[m.key]={state:m.state,grams:m.grams};}break;}
   case 'ai_consent':{coach(s).consent=m.consent?{...m.consent}:null;if(!m.consent){s.ai.prefs={training:null,nutrition:null};delete s.ai.injury;delete s.ai.advised;delete s.nudges;}if(!m.consent)for(const p of s.ai.proposals)if(p.status==='open'||p.status==='waiting')p.status='expired';break;}
   case 'ai_meld_put':{const l=s.ai_meldingen||=[];if(l.some(x=>x.id===m.record.id))fail('store_conflict');l.push({...m.record});
    // Alleen afgehandelde meldingen ruimen we op; een open melding verdwijnt nooit ongezien.
    while(l.length>40){const i=l.findIndex(x=>x.status==='klaar');if(i<0)fail('store_capacity');l.splice(i,1);}break;}
   case 'ai_meld_klaar':{const x=(s.ai_meldingen||[]).find(y=>y.id===m.id);if(!x)fail('store_conflict');x.status='klaar';break;}
   case 'ai_msg':{const a=coach(s);if(a.chat.some(x=>x.id===m.record.id))fail('store_conflict');a.chat.push({...m.record});if(a.chat.length>AI.chat)a.chat.splice(0,a.chat.length-AI.chat);break;}
   case 'ai_checked':coach(s).checked=m.at;break; // last evaluation with Youri AI
   case 'ai_clear':coach(s).chat=[];coach(s).prefs={training:null,nutrition:null};delete s.ai.injury;delete s.ai.advised;break;
   // The injury of the last training form (health data, with consent): used when the schema is made after the advice.
   case 'ai_advised':{const a=coach(s);a.advised={...(a.advised||{}),[m.kind]:m.at};break;}
   case 'ai_injury':if(m.injury)coach(s).injury={...m.injury};else delete coach(s).injury;break;
   case 'ai_prefs':{const a=coach(s);a.prefs||={training:null,nutrition:null};a.prefs[m.kind]={...m.prefs,...(m.prefs.weekdays?{weekdays:[...m.prefs.weekdays]}:{})};break;}
   case 'ai_prune':{const a=coach(s);a.chat=a.chat.filter(x=>x.at>=m.before);break;}
   case 'ai_bijsturen':{const a=coach(s);a.bijsturen={...(a.bijsturen||{}),[m.soort]:m.at};break;}
   case 'ai_proposal':{const a=coach(s);if(a.proposals.some(x=>x.id===m.record.id))fail('store_conflict');a.proposals.push(structuredClone(m.record));
    if(a.proposals.length>AI.proposals)a.proposals.splice(0,a.proposals.length-AI.proposals);break;}
   case 'ai_proposal_status':{const p=coach(s).proposals.find(x=>x.id===m.id);if(!p||p.status!==m.from)fail('store_conflict');p.status=m.to;break;}
   case 'plan_put':{const pl=plans(s),old=pl[m.kind];if(old){pl.history.unshift({kind:m.kind,...old});if(pl.history.length>AI.history)pl.history.length=AI.history;}
    pl[m.kind]={...structuredClone(m.plan),source:m.source,...(m.at?{since:m.at}:{})};break;}
   case 'plan_count':{const a=coach(s);if(a.used.month!==m.month)a.used={month:m.month,training:0,nutrition:0};a.used[m.kind]+=1;break;}
   case 'nudge_sent':s.nudges||=[];s.nudges.push({kind:m.kind,at:m.at});if(s.nudges.length>NUDGE_MAX)s.nudges.splice(0,s.nudges.length-NUDGE_MAX);break;
   case 'intake_put':s.intake={...m.record,wish:m.record.wish.trim(),...(m.record.weekdays?{weekdays:[...m.record.weekdays]}:{}),...(m.record.health?{health:{...m.record.health}}:{}),...(m.record.postpartum?{postpartum:{...m.record.postpartum}}:{})};break;
   // Withdrawn or said no: the stored health answers (and the after-birth details) are wiped at once.
   // Also the health lines of the intake message in the Youri AI chat and in the chat with Youri (PT) go (review r7).
   case 'health_consent':s.gezondheid={consent:m.consent,version:m.version,at:m.at};if(!m.consent&&s.intake){delete s.intake.health;delete s.intake.postpartum;}
    if(!m.consent){if(Array.isArray(s.ai?.chat))s.ai.chat=G.chatWithoutHealth(s.ai.chat);if(Array.isArray(s.messages))s.messages=G.chatWithoutHealth(s.messages);}break;
   case 'ai_update':coach(s).update=structuredClone(m.record);s.ai.updated=m.record.week;break; // weekupdate (week key stays after consent is withdrawn)
   case 'checkin_invite':coach(s).invite={...m.record};break; // the open check-in (youri_coach_v1/weekupdate.cjs)
   case 'checkin_clear':delete s.checkins;if(s.ai)delete s.ai.invite;break;
   case 'checkin_put':{s.checkins||=[];if(s.checkins.some(c=>c.week===m.record.week))fail('store_conflict');s.checkins.push({...m.record});s.checkins.sort((a,b)=>a.week<b.week?-1:1);
    const newest=weekMonday(s.checkins.at(-1).week);s.checkins=s.checkins.filter(c=>newest-weekMonday(c.week)<CHECKIN_WEEKS*7*864e5);break;}
   case 'profile_sex':s.profile={...(s.profile||{}),sex:m.sex};break;
   case 'profile_put':{const t=m.record.target!==undefined?m.record.target:s.profile?.target??null; // streefgewicht stays until changed
    s.profile={sex:m.record.sex,age:m.record.age,height:m.record.height,excluded:m.record.excluded.map(x=>x.trim()),...(t!==null?{target:Math.round(t*10)/10}:{})};break;}
   case 'plan_clear':{const pl=plans(s),old=pl[m.kind];if(old){pl.history.unshift({kind:m.kind,...old});if(pl.history.length>AI.history)pl.history.length=AI.history;}pl[m.kind]=null;break;}
   case 'habit_put':case 'habit_tick':case 'habit_clear':Habit.apply(s,m);break; // gewoonte van de week
   case 'losse_dagen':if(m.on)s.losseDagen=true;else delete s.losseDagen;break;
   case 'catchup':s.catchup={day:m.day,workout:m.workout,choice:m.choice};break; // gemiste training: only the latest choice
   case 'shop_add':case 'shop_tick':case 'shop_clear':Recepten.apply(s,m);break; // boodschappenlijst
   case 'pt_draft_put':{const a=assistent(s);if(!s.ai?.consent||a.drafts.some(x=>x.id===m.record.id||x.key===m.record.key))fail('store_conflict');
    a.drafts.push(structuredClone(m.record));
    while(a.drafts.length>DRAFT.max){const i=a.drafts.findIndex(x=>!waiting(x));a.drafts.splice(i>=0?i:0,1);} // oldest handled one first
    break;}
   case 'pt_draft_state':{const x=assistent(s).drafts.find(y=>y.id===m.id),cur=!x?null:m.part==='msg'?x:x.adjust[m.index];
    if(!cur||(m.part==='msg'?cur.msg:cur.state)!==m.from)fail('store_conflict');
    if(m.part==='msg')cur.msg=m.to;else cur.state=m.to;break;}
   case 'youri_cost':s.youriCost=s.youriCost?.month===m.month?{month:m.month,micro:Math.min(1e9,s.youriCost.micro+m.micro)}:{month:m.month,micro:m.micro};break;
   case 'eigenaar_state':s.eigenaar=structuredClone(m.record);break;
   case 'push_devices':if(m.list.length)s.push=structuredClone(m.list);else delete s.push;break;
   case 'melding_prefs':s.meldingen={...(s.meldingen||{}),prefs:{...m.prefs}};break;
   case 'privacy_wipe':for(const k of Object.keys(s))delete s[k];Object.assign(s,empty());break;
   case 'privacy_seen':{const lang=m.lang||s.privacy?.lang;s.privacy={seen:m.day,warned:null,...(lang?{lang}:{})};break;} // a new app day clears an earlier clean-up notice
   case 'privacy_warned':s.privacy={seen:s.privacy?.seen??null,warned:m.day,...(s.privacy?.lang?{lang:s.privacy.lang}:{})};break;
   case 'privacy_log':{const l=s.privacyLog||=[];l.push({...m.record,missing:[...m.record.missing]});if(l.length>PRIVACY_LOG)l.splice(0,l.length-PRIVACY_LOG);break;}
   case 'melding_sent':{s.meldingen||={};const l=s.meldingen.sent||=[];if(l.some(x=>x.key===m.key))fail('store_conflict');
    l.push({kind:m.kind,key:m.key,at:m.at});if(l.length>MELDING.sentMax)l.splice(0,l.length-MELDING.sentMax);break;}
   case 'verzet_put':{const r=m.record,l=s.verzet||=[];if(l.some(x=>x.id===r.id||x.appt===r.appt&&x.status==='open'))fail('store_conflict');
    if(l.length>=VERZET.max){const i=l.findIndex(x=>x.status!=='open');if(i<0)fail('store_capacity');l.splice(i,1);}
    l.push({...r,options:r.options.map(o=>({...o}))});break;}
   case 'verzet_state':{const x=(s.verzet||[]).find(y=>y.id===m.id);if(!x||x.status!=='open')fail('store_conflict');
    x.status=m.to;x.reason=m.reason===null?null:m.reason.trim();x.chosen=m.chosen;x.decided=m.at;break;}
  }
 }
 if(s.assistent&&!s.ai?.consent)s.assistent.drafts=[]; // PT-assistent: concepts only while there is AI consent
 if(s.ai&&!s.ai.consent)delete s.ai.update; // weekupdate: kept only while there is Youri AI consent (the check-in invite holds no health data: PT clients use it too)
 s.revision=doc.revision+1;
 return s;
}

function memory(){
 const docs=new Map();
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty());},
  async apply(key,revision,mutations){const current=docs.get(key)||empty();if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async list(){return [...docs.entries()].map(([key,doc])=>({key,doc:structuredClone(doc)}));}
 });
}
// call(request) -> Promise<reply>; requests as in member_v1/member_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(),...r.doc}:empty();};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async list(){return need(await call({op:'list'})).docs.map(d=>({key:d.key,doc:{...empty(),...d.doc}}));}
 });
}
module.exports=Object.freeze({kilo,PRIVACY_STEPS,recordTotal,samenvoegen,SOURCES,LINKS,FOOD_MEALS,PUSH_MAX,pushDeviceOk,EIGENAAR,MELDING,VERZET,DRAFT,waiting,NUDGE_KINDS,NUDGE_MAX,isoWeek,ISO_WEEK,CHECKIN,INTAKE,KEY,LIMITS,AI,WEEK,planOf,RANGE,SENDERS,MEAL_STATES,empty,check,apply,memory,remote,isDay:day});
