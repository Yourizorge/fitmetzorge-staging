'use strict';
// Youri AI: duwtjes tussendoor + eerste 90 dagen (spec 2026-12-22 online coach, punt 3 en 4).
// No AI: fixed texts in Youri's voice. plan(doc,now) is pure: member document + time -> at most one notice.
// runner() runs it for every member on the hourly tick and places the notice in the bell
// (achieve_v1, category 'duwtjes'); what was sent is kept with the member store op nudge_sent {kind,at}.
// Rules: Youri AI consent, max 1 per day, not 22:00-07:00 Amsterdam, each kind max once a week
// ('stil' once per 14 days, a 90-day moment once ever), the member can switch them off, push only {lang}.
// Only for the Youri AI package (also its trial): PT clients have Youri himself as coach (eligible()).
const E=require('../member_v1/eerste90.js'),O=require('../member_v1/schema_open.js');
const DAY=864e5,WEEK=['mon','tue','wed','thu','fri','sat','sun'],LANGS=['nl','en','de'];
const ORDER=Object.freeze(['schema','w1','w2','w4','w12','stil','gemist','record','eiwit']); // priority
const REST=Object.freeze({schema:3,stil:14,gemist:7,record:7,eiwit:7}); // days between two of a kind
const T={
 gemist:{title:['Even een duwtje','A small nudge','Ein kleiner Schubs'],
  body:['Twee trainingen gemist? Geen probleem, het leven loopt soms anders. Doe vandaag 20 minuten, dat telt ook.',
   'Missed two workouts? No problem, life gets busy. Do 20 minutes today, that counts too.',
   'Zwei Trainings verpasst? Kein Problem, das Leben kommt manchmal dazwischen. Mach heute 20 Minuten, das zählt auch.']},
 record:{title:['Nieuw record: {exercise}','New record: {exercise}','Neuer Rekord: {exercise}'],
  body:['Sterk gedaan! Bij {exercise} heb je je beste prestatie ooit neergezet. Hier train je voor.',
   'Strong work! You set your best ever on {exercise}. This is what you train for.',
   'Stark gemacht! Bei {exercise} hast du deine beste Leistung überhaupt geschafft. Dafür trainierst du.']},
 eiwit:{title:['Tip: wat meer eiwit','Tip: a bit more protein','Tipp: etwas mehr Eiweiß'],
  body:['De laatste dagen kwam je wat eiwit tekort op je voedingsschema. Tip: neem bij elke maaltijd iets eiwitrijks, zoals kwark, eieren, kip of bonen.',
   'The last few days you were a bit short on protein for your food plan. Tip: add something rich in protein to every meal, like quark, eggs, chicken or beans.',
   'In den letzten Tagen hattest du etwas zu wenig Eiweiß für deinen Ernährungsplan. Tipp: nimm zu jeder Mahlzeit etwas Eiweißreiches, wie Quark, Eier, Hähnchen oder Bohnen.']},
 stil:{title:['Hoe gaat het?','How are you doing?','Wie geht es dir?'],
  body:['Hoe gaat het? Ik heb je een tijdje niet gezien. Zullen we klein opnieuw beginnen? Eén korte training of een wandeling is al een mooie start.',
   'How are you doing? I have not seen you for a while. Shall we start again, small? One short workout or a walk is a great start.',
   'Wie geht es dir? Ich habe dich eine Weile nicht gesehen. Wollen wir klein neu anfangen? Ein kurzes Training oder ein Spaziergang ist schon ein guter Start.']}
};
const li=lang=>Math.max(0,LANGS.indexOf(lang));
const fill=(s,vars)=>s.replace(/\{(\w+)\}/g,(_,k)=>vars?.[k]??'');
function text(kind,lang='nl',vars={}){
 if(E.KINDS.includes(kind))return E.text(kind,lang);
 const i=li(lang);return {title:fill(T[kind].title[i],vars).slice(0,120),body:fill(T[kind].body[i],vars).slice(0,400)};
}

const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function ams(ms){const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));return {day:`${p.year}-${p.month}-${p.day}`,hhmm:`${p.hour}:${p.minute}`};}
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekday=d=>WEEK[(new Date(d+'T00:00:00Z').getUTCDay()+6)%7];
const trained=e=>!!e&&((e.done||[]).length>0||Object.keys(e.sets||{}).length>0);

// Training days: the days of the current schema (an adjustment may have moved a day, review 2026-12-22);
// the weekdays the member once chose (ai.prefs.training.weekdays) only when there is no schema with days.
function trainingDays(doc){
 const days=(doc.plans?.training?.days||[]).map(d=>d?.day).filter(d=>WEEK.includes(d));
 if(days.length)return [...new Set(days)];
 const w=doc.ai?.prefs?.training?.weekdays;
 return Array.isArray(w)?w.filter(d=>WEEK.includes(d)):[];
}
// The last two planned days before today (from the schema start) both passed without any training since.
function missedTwo(doc,today,from){
 const days=new Set(trainingDays(doc));if(!days.size)return false;
 // Loose training days (Youri 2026-12-30): no weekday to miss, so only a whole week without training counts.
 if(doc.losseDagen===true&&doc.plans?.training){
  if(days.size<2||from>addDays(today,-7))return false;
  for(let n=0;n<7;n++)if(trained(doc.log?.[addDays(today,-n)]))return false;
  return true;
 }
 const planned=[];
 for(let d=addDays(today,-1);d>=from&&d>=addDays(today,-14)&&planned.length<2;d=addDays(d,-1))if(days.has(weekday(d)))planned.push(d);
 if(planned.length<2)return false;
 for(let d=planned[1];d<=today;d=addDays(d,1))if(trained(doc.log?.[d]))return false;
 return true;
}
// Protein eaten on a day (g): plan items eaten (own food schema) + extra food. null = nothing logged.
function proteinOn(doc,np,d){
 const e=doc.log?.[d];if(!e)return null;
 const meals=Object.entries(e.meals||{}),extra=e.extra||[];
 if(!meals.length&&!extra.length)return null;
 let g=0;
 for(const [key,m] of meals){if(m.state!=='eaten')continue;
  const [own,id,i,j]=key.split(':'),it=own==='own'&&id===np.id?np.meals[Number(i)]?.items?.[Number(j)]:null;
  if(it&&it.grams>0)g+=it.protein*m.grams/it.grams;}
 for(const x of extra)g+=x.protein*x.grams/100;
 return g;
}
// 3 full days in a row (before today) logged and clearly too little: under 70% of the food schema's protein.
function proteinLow(doc,today){
 const np=doc.plans?.nutrition;if(!np?.meals?.length)return false;
 const goal=np.meals.reduce((a,m)=>a+m.items.reduce((b,it)=>b+it.protein,0),0);if(!(goal>0))return false;
 for(let n=1;n<=3;n++){const g=proteinOn(doc,np,addDays(today,-n));if(g===null||g>=0.7*goal)return false;}
 return true;
}
// Last day with anything: training, food, water, steps, soreness or a measurement.
function lastActive(doc){
 const days=[];
 for(const [d,e] of Object.entries(doc.log||{}))if(trained(e)||Object.keys(e.meals||{}).length||(e.extra||[]).length)days.push(d);
 for(const k of ['water','steps'])for(const [d,v] of Object.entries(doc[k]||{}))if(v>0)days.push(d);
 days.push(...Object.keys(doc.sore||{}),...(doc.body||[]).map(b=>b.day));
 return days.sort().at(-1)||null;
}
const readable=slug=>{const s=String(slug).replace(/[-_]+/g,' ').trim();return s.charAt(0).toUpperCase()+s.slice(1);};

// Pure: the member document and the time -> [] or [{kind,key,title,body}].
function plan(doc,now,{lang='nl',nameFor=()=>null}={}){
 const start=E.startOf({consent:doc?.ai?.consent,plans:doc?.plans});
 if(start===null)return [];
 const {day:today,hhmm}=ams(now);
 if(hhmm>='22:00'||hhmm<'07:00')return [];
 const sent=Array.isArray(doc.nudges)?doc.nudges:[];
 if(sent.some(x=>ams(x.at).day===today))return [];
 const recent=(kind,days)=>sent.some(x=>x.kind===kind&&now-x.at<days*DAY);
 const startDay=ams(start).day,cand=new Map();
 // Intake done, but no schema yet (Youri 2026-12-27): after 3 hours, at most 3 times; never for a schema the member had and stopped.
 const open=now-Number(doc.intake?.at)>=3*36e5&&sent.filter(x=>x.kind==='schema').length<3?O.stand({intake:doc.intake,plans:doc.plans,proposals:doc.ai.proposals,chat:doc.ai.chat,
  skip:(doc.plans?.history||[]).map(p=>p.kind)}):null;
 if(open)cand.set('schema',O.tekst(open,li(lang)));
 const m=E.moment(start,now);
 // Week 4 is the 4-week evaluation: not again when it was already done in this window.
 if(m&&!sent.some(x=>x.kind===m.kind)&&!(m.kind==='w4'&&Number(doc.ai?.checked)>=start+21*DAY))cand.set(m.kind,{});
 const last=[lastActive(doc),startDay].filter(Boolean).sort().at(-1);
 const quiet=last<=addDays(today,-7);
 if(quiet)cand.set('stil',{});
 const since=doc.plans?.training?.since?ams(doc.plans.training.since).day:startDay;
 if(!quiet&&missedTwo(doc,today,since<startDay?since:startDay))cand.set('gemist',{});
 const pr=(doc.progress?.prs||[]).filter(p=>p.day>=addDays(today,-1)).at(-1);
 if(pr)cand.set('record',{exercise:nameFor(pr.exercise,lang)||readable(pr.exercise)});
 if(proteinLow(doc,today))cand.set('eiwit',{});
 for(const kind of ORDER){
  if(!cand.has(kind))continue;
  if(REST[kind]&&recent(kind,REST[kind]))continue;
  return [{kind,key:'duw-'+kind+'-'+today,...(kind==='schema'?cand.get(kind):text(kind,lang,cand.get(kind)))}];
 }
 return [];
}

// Hourly: every member with consent, the Youri AI package and duwtjes on. notice(actor,{key,title,body,category})
// places it in the bell and returns the achieve document; only a placed notice is remembered.
function runner({store,notice,eligible,settingOn,now,langFor=()=>'nl',nameFor=()=>null,push=async()=>{}}){
 async function runFor(actor,doc){
  if(!doc?.ai?.consent)return null;
  if(!await eligible(actor).catch(()=>false))return null;
  if(!await settingOn(actor).catch(()=>false))return null;
  const t=now(),lang=LANGS.includes(langFor(actor))?langFor(actor):'nl';
  const [n]=plan(doc,t,{lang,nameFor});if(!n)return null;
  const a=await notice(actor,{key:n.key,title:n.title,body:n.body,category:'duwtjes'});
  if(!(a?.notifications||[]).some(x=>x.category==='duwtjes'&&String(x.key).endsWith('-'+n.key)))return null;
  for(let i=0;i<4;i++){const d=await store.load(actor);
   try{await store.apply(actor,d.revision,[{op:'nudge_sent',kind:n.kind,at:t}]);break;}catch(e){if(e.message!=='store_conflict')throw e;}}
  await push(actor,{lang}).catch(()=>{}); // never health data in a push
  return n;
 }
 async function tick(){
  const out=[];
  for(const {key,doc} of await store.list()){try{const n=await runFor(key,doc);if(n)out.push({actor:key,kind:n.kind});}catch{}}
  return out;
 }
 return Object.freeze({tick,runFor});
}
module.exports=Object.freeze({plan,runner,text,trainingDays,proteinLow,lastActive,ORDER});
