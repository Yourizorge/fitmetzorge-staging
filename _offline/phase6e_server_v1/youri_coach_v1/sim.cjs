'use strict';
// LOCAL TEST ONLY: a pretend Claude for the Youri AI-coach (FMZ_AI_PROVIDER=sim). No network,
// no key. It answers in the same message shape as client.beta.messages.create so the whole
// coach (tools, checks, credit, proposals, screens) can be tried without paying for Claude.
function create({catalog}){
 const pick=(muscle,n)=>catalog.filter(c=>c.primary===muscle&&c.equipment==='Body Only').slice(0,n).map(c=>c.slug);
 const ex=slug=>({slug,sets:3,reps:{min:8,max:12},rest:60,load:null});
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
  const q=String(last.content).toLowerCase();
  if(/voeding|eten|dieet|maaltijd|nutrition|meal/.test(q))return tool('voeding_voorstel',{name:'Gezond eten',explanation:'Vier rustige maaltijden met genoeg eiwit.',kcal:1800,meals:[
   {name:'Ontbijt',moment:'08:00',items:[{name:'Havermout met melk',grams:250,kcal:350,protein:14,carbs:50,fat:9},{name:'Banaan',grams:120,kcal:100,protein:1,carbs:23,fat:0}]},
   {name:'Lunch',moment:'12:30',items:[{name:'Volkorenbrood met kip',grams:200,kcal:450,protein:30,carbs:45,fat:12}]},
   {name:'Tussendoor',moment:'15:30',items:[{name:'Magere kwark',grams:250,kcal:150,protein:25,carbs:10,fat:1}]},
   {name:'Avondeten',moment:'18:30',items:[{name:'Rijst met groente en zalm',grams:450,kcal:750,protein:40,carbs:80,fat:25}]}]});
  if(/water|gedronken|\bml\b/.test(q))return tool('tracker_voorstel',{kind:'water',day:today,value:500});
  if(/schema|training|trainen|workout/.test(q)){
   const [a,b,c]=[pick('chest',2),pick('quadriceps',2),pick('core',1)];
   return tool('schema_voorstel',{pain_checked:true,name:'Thuis 3 dagen',explanation:'Drie korte trainingen voor je hele lichaam, rustig opbouwen.',
    days:[{day:'mon',exercises:[...a,...c].map(ex)},{day:'wed',exercises:[...b,...c].map(ex)},{day:'fri',exercises:[...a,...b].map(ex)}]});
  }
  return text('(Oefenmodus, geen echte Claude) Goede vraag! Rust tussen sets meestal 60 tot 90 seconden; bij zware oefeningen mag het 2 minuten zijn. Vraag gerust verder.');
 }
 return {beta:{messages:{create}}};
}
module.exports=Object.freeze({create});
