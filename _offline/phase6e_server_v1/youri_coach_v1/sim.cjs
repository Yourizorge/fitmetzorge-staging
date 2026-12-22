'use strict';
// LOCAL TEST ONLY: a pretend Claude for the Youri AI-coach (FMZ_AI_PROVIDER=sim). No network,
// no key. It answers in the same message shape as client.beta.messages.create so the whole
// coach (tools, checks, credit, proposals, screens) can be tried without paying for Claude.
const R=require('./rules.cjs');
// Browsertest 2026-12-22: the pretend Claude also follows the member's choices (weekdays, meals) and picks no jumps
// or advanced variants, so practice mode shows what a member would really get.
const MEALS=[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout met melk',grams:250,kcal:350,protein:14,carbs:50,fat:9},{name:'Banaan',grams:120,kcal:100,protein:1,carbs:23,fat:0}]},
 {name:'Lunch',moment:'12:30',items:[{name:'Volkorenbrood met kip',grams:200,kcal:450,protein:30,carbs:45,fat:12}]},
 {name:'Tussendoor',moment:'15:30',items:[{name:'Magere kwark',grams:250,kcal:150,protein:25,carbs:10,fat:1}]},
 {name:'Avondeten',moment:'18:30',items:[{name:'Rijst met groente en zalm',grams:450,kcal:750,protein:40,carbs:80,fat:25}]},
 {name:'Avondsnack',moment:'21:00',items:[{name:'Volkoren crackers met kaas',grams:60,kcal:200,protein:10,carbs:20,fat:8}]},
 {name:'Tussendoor middag',moment:'10:30',items:[{name:'Appel en handje noten',grams:180,kcal:250,protein:6,carbs:25,fat:14}]}];
function memberData(req){const s=req.system.map(x=>x.text).join('\n'),i=s.indexOf('Member data (JSON): ');if(i<0)return {};
 try{return JSON.parse(s.slice(i+20).split('\n')[0]);}catch{return {};}}
function create({catalog}){
 const pick=(muscle,n)=>catalog.filter(c=>c.primary===muscle&&c.equipment==='Body Only'&&!R.isJump(c.slug)&&!R.isAdvanced(c.slug)).slice(0,n).map(c=>c.slug);
 // Youri 2026-12-22: a yes in the intake health check is no stop; the pretend Claude then makes a calmer schema too.
 const ex=(slug,calm)=>calm?{slug,sets:2,reps:{min:10,max:15},rest:90,load:null}:{slug,sets:3,reps:{min:8,max:12},rest:60,load:null};
 const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:900,output_tokens:120}});
 const use=(name,input)=>({type:'tool_use',id:'sim_'+Math.random().toString(36).slice(2),name,input});
 // A new schema needs saved preferences first; the pretend Claude saves "does not know" for everything.
 const tool=(name,input)=>({stop_reason:'tool_use',content:[{type:'text',text:''},
  ...(name==='schema_voorstel'?[use('voorkeuren_opslaan',{kind:'training'})]:name==='voeding_voorstel'?[use('voorkeuren_opslaan',{kind:'nutrition'})]:[]),use(name,input)],usage:{input_tokens:900,output_tokens:400}});
 async function create(req){
  const last=req.messages.at(-1),today=/Today is (\d{4}-\d{2}-\d{2})/.exec(req.system.map(s=>s.text).join(' '))?.[1]||'2026-12-19';
  if(Array.isArray(last.content)){
   const bad=last.content.find(b=>b.is_error);
   return text(bad?'(Oefenmodus) Dat voorstel paste niet binnen de regels: '+bad.content:'(Oefenmodus) Hier is mijn voorstel. Tik op "Ja, gebruiken" als het je goed lijkt.');
  }
  const q=String(last.content).toLowerCase(),md=memberData(req),mp=md.member_prefs||{};
  if(/voeding|eten|dieet|maaltijd|nutrition|meal/.test(q)){
   const n=Number.isSafeInteger(mp.nutrition?.meals)&&mp.nutrition.meals>=1&&mp.nutrition.meals<=6?mp.nutrition.meals:4;
   const meals=[0,1,3,2,4,5].slice(0,n).map(i=>MEALS[i]).sort((a,b)=>a.moment.localeCompare(b.moment)),kcal=meals.reduce((a,m)=>a+m.items.reduce((b,i)=>b+i.kcal,0),0);
   return tool('voeding_voorstel',{name:'Gezond eten',explanation:n+' rustige maaltijden met genoeg eiwit.',kcal,meals});}
  if(/water|gedronken|\bml\b/.test(q))return tool('tracker_voorstel',{kind:'water',day:today,value:500});
  if(/schema|training|trainen|workout/.test(q)){
   const [a,b,c]=[pick('chest',2),pick('quadriceps',2),pick('core',1)],W=['mon','tue','wed','thu','fri','sat','sun'];
   const wd=Array.isArray(mp.training?.weekdays)&&mp.training.weekdays.every(d=>W.includes(d))&&mp.training.weekdays.length?mp.training.weekdays
    :Number.isSafeInteger(mp.training?.days)&&mp.training.days>=1&&mp.training.days<=6?[['wed'],['mon','thu'],['mon','wed','fri'],['mon','tue','thu','fri'],['mon','tue','wed','fri','sat'],['mon','tue','wed','thu','fri','sat']][mp.training.days-1]:['mon','wed','fri'];
   const sets=[[...a,...c],[...b,...c],[...a,...b]],hs=md.health_screening,calm=!!hs&&typeof hs==='object'&&Object.values(hs).some(v=>v===true);
   return tool('schema_voorstel',{pain_checked:true,name:'Thuis '+wd.length+' dagen',explanation:wd.length+' korte trainingen voor je hele lichaam, rustig opbouwen.'+(calm?' Ik heb rekening gehouden met je gezondheidsantwoorden: lichte gewichten, doorademen en niet zwaarder dan RPE 7.':''),
    days:wd.map((day,i)=>({day,exercises:sets[i%3].map(x=>ex(x,calm))}))});
  }
  return text('(Oefenmodus, geen echte Claude) Goede vraag! Rust tussen sets meestal 60 tot 90 seconden; bij zware oefeningen mag het 2 minuten zijn. Vraag gerust verder.');
 }
 return {beta:{messages:{create}}};
}
module.exports=Object.freeze({create});
