'use strict';
// LOCAL TEST ONLY: a pretend Claude for the Youri AI-coach (FMZ_AI_PROVIDER=sim). No network,
// no key. It answers in the same message shape as client.beta.messages.create so the whole
// coach (tools, checks, credit, proposals, screens) can be tried without paying for Claude.
// Browsertest nepklanten 2026-12-22 (Kees 67, Sophie net bevallen): the practice coach follows the same rules as the
// server (rules.cjs) so a proef member sees a realistic schema: kcal never below the floor, no foods they do not eat,
// enough protein, exercises that fit goal, place, age, health answers and the chosen time, and stretches never as reps.
const R=require('./rules.cjs');
// Food per 100 g: name, kcal, protein, carbs, fat (approximate, from kennis.txt / NEVO).
const F={havermout:['Havermout',370,13,60,7],melk:['Halfvolle melk',46,3.5,4.7,1.5],sojadrink:['Sojadrink ongezoet',36,3.3,0.5,1.8],
 banaan:['Banaan',90,1.1,21,0.3],brood:['Volkorenbrood',230,10,40,3],kip:['Kipfilet',110,23,0,2],ei:['Gekookt ei',140,13,1,10],
 tofu:['Tofu',125,13,2,7],hummus:['Hummus',300,8,14,24],komkommer:['Komkommer en tomaat',18,0.8,3,0.2],kwark:['Magere kwark',51,8.4,4,0.2],
 skyr:['Skyr naturel',62,11,4,0.2],sojaghurt:['Sojaghurt naturel',45,4,2,2.3],appel:['Appel',52,0.3,14,0.2],rijst:['Volkorenrijst (gekookt)',130,3,27,1],
 aardappel:['Aardappelen (gekookt)',75,2,17,0.1],zalm:['Zalmfilet',200,20,0,13],linzen:['Linzen (gekookt)',115,9,20,0.4],kikkererwt:['Kikkererwten (gekookt)',130,8,20,2.5],
 groente:['Groente (gemengd)',25,2,4,0.3],kaas:['Kaas 30+',290,30,0,17],noten:['Ongezouten noten',620,20,10,55],cracker:['Volkoren crackers',390,12,65,7],pindakaas:['Pindakaas',620,25,13,50]};
const PROTEIN=new Set(['kip','ei','tofu','zalm','linzen','kikkererwt','kwark','skyr','sojaghurt','kaas','melk','sojadrink']);
// Meal slots: every item lists alternatives; the first one the member eats is used.
const SLOTS=[{name:'Ontbijt',moment:'08:00',items:[[['havermout'],60],[['melk','sojadrink'],250],[['banaan','appel'],100]]},
 {name:'Tussendoor',moment:'10:30',items:[[['appel','banaan'],150],[['noten','pindakaas'],20]]},
 {name:'Lunch',moment:'12:30',items:[[['brood','cracker'],105],[['kip','ei','tofu','hummus'],80],[['komkommer'],100]]},
 {name:'Tussendoor middag',moment:'15:30',items:[[['kwark','skyr','sojaghurt'],250],[['banaan','appel'],100]]},
 {name:'Avondeten',moment:'18:30',items:[[['rijst','aardappel'],200],[['zalm','kip','linzen','tofu','kikkererwt'],125],[['groente'],250]]},
 {name:'Avondsnack',moment:'21:00',items:[[['cracker','brood'],30],[['kaas','hummus','pindakaas'],20]]}];
const ORDER={1:[4],2:[2,4],3:[0,2,4],4:[0,2,3,4],5:[0,2,3,4,5],6:[0,1,2,3,4,5]};
function memberData(req){const s=req.system.map(x=>x.text).join('\n'),i=s.indexOf('Member data (JSON): ');if(i<0)return {};
 try{return JSON.parse(s.slice(i+20).split('\n')[0]);}catch{return {};}}
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
function personOf(md){const p=md.person||{};return {sex:p.sex??null,age:num(p.age),height:num(p.height_cm),weight:num(p.weight_kg),target:num(p.target_weight_kg)};}
function kcalTarget(md,goal,p){
 const floor=num(md.kcal_floor)||R.floorKcal(p),hs=md.health_screening||{};
 if(!R.known(p))return Math.max(floor,2000);
 const keep=Math.round(R.bmr(p)*1.375),g=String(goal||'').toLowerCase(),mother=hs.pregnant===true||!!md.intake?.postpartum;
 let k=keep;
 if(/afval|lose|abnehm/.test(g)&&!mother)k=keep-(hs.diabetes===true?250:500);
 else if(/aankom|bulk|spier|gain|zunehm/.test(g))k=keep+300;
 return Math.round(Math.max(floor,k)/10)*10;
}
// One day of meals that fits: kcal on target (never below the floor), protein at its target, nothing the member does not eat.
function nutrition(md){
 const mp=md.member_prefs||{},p=personOf(md),goal=mp.nutrition?.goal||md.intake?.goal||null;
 const words=[...(md.excluded_foods||[]),...String(mp.nutrition?.dislikes||'').toLowerCase().split(/[,;\/\n]/).map(x=>x.trim()).filter(x=>x.length>=2)];
 const n=Number.isSafeInteger(mp.nutrition?.meals)&&mp.nutrition.meals>=1&&mp.nutrition.meals<=6?mp.nutrition.meals:4;
 const veg=['vegetarisch','veganistisch'].includes(md.intake?.food)||(words.includes('vlees')&&words.includes('vis'));
 const K=kcalTarget(md,goal,p),pt=R.proteinTarget(p,{goal,veg}),Pt=pt?Math.min(pt.max,Math.round(pt.min*1.1)):Math.round(K*0.2/4);
 const meals=ORDER[n].map(i=>SLOTS[i]).map(s=>({name:s.name,moment:s.moment,items:s.items.map(([alts,g])=>{const k=alts.find(a=>!R.blockedBy(F[a][0],words));return k?{k,g}:null;}).filter(Boolean)})).filter(m=>m.items.length);
 const sum=(pick,i)=>meals.reduce((s,m)=>s+m.items.filter(x=>pick(x.k)).reduce((t,x)=>t+F[x.k][i]*x.g/100,0),0);
 const Pk=sum(k=>PROTEIN.has(k),1),Pp=sum(k=>PROTEIN.has(k),2),Ok=sum(k=>!PROTEIN.has(k),1),Op=sum(k=>!PROTEIN.has(k),2);
 const det=Pk*Op-Ok*Pp;let a=det?(K*Op-Ok*Pt)/det:1;a=Math.min(3.5,Math.max(0.6,a));
 let b=Ok?(K-a*Pk)/Ok:1;b=Math.min(4,Math.max(0.3,b));
 const out=meals.map(m=>({name:m.name,moment:m.moment,items:m.items.map(x=>{const f=F[x.k];let g=Math.round(x.g*(PROTEIN.has(x.k)?a:b)/5)*5;
  g=Math.max(10,Math.min(g,1500,...f.slice(2).map(v=>v>0?Math.floor(29000/v):1500)));
  const v=i=>Math.round(f[i]*g/100*10)/10;return {name:f[0],grams:g,kcal:Math.round(f[1]*g/100),protein:v(2),carbs:v(3),fat:v(4)};})}));
 const kcal=out.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.kcal,0),0),protein=R.proteinOf({meals:out});
 return {name:veg?'Vegetarisch eten':'Gezond eten',kcal,meals:out,
  explanation:n+' maaltijden, samen ongeveer '+kcal+' kcal en '+protein+' g eiwit per dag'+(pt?' (jouw eiwitdoel is '+pt.min+'-'+pt.max+' g)':'')+'. Gewone producten, niets wat je niet eet.'};
}
// Exercise pools per place; each training day is full body, alternating A/B, so the day name fits what is in it.
const POOLS={gym:{squat:['leg-press','goblet-squat'],push:['leverage-chest-press','cable-chest-press','push-ups'],pull:['seated-cable-rows','wide-grip-lat-pulldown','machine-row'],
  hinge:['butt-lift-bridge','glute-bridge'],press:['leverage-shoulder-press','dumbbell-shoulder-press'],core:['dead-bug','plank'],balance:['dumbbell-step-ups','standing-dumbbell-calf-raise','balance-board']},
 dumbbell:{squat:['goblet-squat','dumbbell-rear-lunge'],push:['incline-push-up','push-up','push-ups'],pull:['one-arm-dumbbell-row','bent-over-two-dumbbell-row'],
  hinge:['butt-lift-bridge','single-leg-glute-bridge'],press:['dumbbell-shoulder-press'],core:['dead-bug','plank'],balance:['dumbbell-step-ups','standing-dumbbell-calf-raise']},
 none:{squat:['bodyweight-squat','bodyweight-walking-lunge'],push:['incline-push-up','push-up','push-ups'],pull:['inverted-row','superman'],
  hinge:['butt-lift-bridge','single-leg-glute-bridge'],press:['incline-push-up-close-grip'],core:['dead-bug','plank'],balance:['step-up-with-knee-raise','single-leg-glute-bridge']}};
const LOADS=[[/knie|knee/i,/squat|lunge|step-up|leg-press|leg-extension/],[/rug|back|r(ü|u)cken|wervel/i,/deadlift|bent-over|superman|good-morning/],
 [/schouder|shoulder|schulter/i,/press|push-up|dip|raise/],[/heup|hip|h(ü|u)fte/i,/lunge|step-up|squat/],[/enkel|ankle|voet|foot/i,/lunge|step-up|calf|balance-board/]];
const placeOf=t=>/sportschool|gym|fitness/i.test(t)?'gym':/dumbbell|spullen|kurzhantel|gewicht|gear/i.test(t)?'dumbbell':'none';
const placeName={gym:'in de sportschool',dumbbell:'thuis met dumbbells',none:'thuis of buiten, zonder spullen'};
const INTAKE_PLACE={sportschool:'Sportschool',thuis_spullen:'Thuis met dumbbells',thuis_niets:'Thuis zonder materiaal',buiten:'Buiten, zonder materiaal'};
function training(md,catalog,injury){
 const mp=md.member_prefs||{},t=mp.training||{},W=['mon','tue','wed','thu','fri','sat','sun'],slugs=new Set(catalog.map(c=>c.slug));
 const wd=Array.isArray(t.weekdays)&&t.weekdays.every(d=>W.includes(d))&&t.weekdays.length?t.weekdays
  :Number.isSafeInteger(t.days)&&t.days>=1&&t.days<=6?[['wed'],['mon','thu'],['mon','wed','fri'],['mon','tue','thu','fri'],['mon','tue','wed','fri','sat'],['mon','tue','wed','thu','fri','sat']][t.days-1]:['mon','wed','fri'];
 const p=personOf(md),goal=t.goal||md.intake?.goal||null,minutes=Number.isSafeInteger(t.minutes)?t.minutes:Number.isSafeInteger(md.intake?.minutes)?md.intake.minutes:null;
 const where=placeOf(t.place||INTAKE_PLACE[md.intake?.place]||''),hs=R.healthOf({health:md.health_screening,age:p.age,goal,postpartum:md.intake?.postpartum});
 const avoid=LOADS.filter(([a])=>injury&&a.test(injury)).map(([,x])=>x);
 const ok=s=>slugs.has(s)&&!R.isJump(s)&&!R.isAdvanced(s)&&!R.isStretch(s)&&!avoid.some(x=>x.test(s))
  &&!R.fitsChoices('training',{days:[{day:'mon',exercises:[{slug:s,sets:1,reps:{min:1,max:1},rest:60,load:null}]}]},{health:md.health_screening,postpartum:md.intake?.postpartum}).length;
 const pool={...POOLS[where]},cats=['squat','push','pull','hinge','core','press'];
 if(hs.mother)pool.core=['pelvic-tilt-into-bridge','standing-pelvic-tilt','dead-bug'];
 if(hs.balance)cats.splice(3,0,'balance');
 const strong=/sterk|strong|st(ä|a)rk/i.test(goal||''),calm=hs.calm;
 const reps=calm?{min:10,max:15}:strong?{min:5,max:8}:{min:8,max:12},rest=calm?90:strong?120:60;
 const base=minutes?minutes<=20?3:minutes<=30?4:minutes<=45?5:minutes<=60?6:7:4;
 const fits=(n,s)=>!minutes||(m=>m>=minutes*0.7&&m<=minutes*1.25+2)(R.sessionMinutes(Array.from({length:n},()=>({sets:s,rest}))));
 let n=base,sets=calm?2:3;
 if(minutes){found:for(const nn of [base,base+1,base-1,base+2])for(const s of calm?[2,3,1]:[3,2,4]){if(nn>=2&&fits(nn,s)){n=nn;sets=s;break found;}}}
 const days=wd.map((day,i)=>{const list=[];
  for(const c of cats){if(list.length>=n)break;const alts=(pool[c]||[]).filter(ok);if(!alts.length)continue;const s=alts[i%alts.length];if(!list.includes(s))list.push(s);}
  if(!list.length)list.push(...catalog.map(c=>c.slug).filter(ok).slice(0,n));
  if(hs.balance&&!list.some(R.isBalance)){const b=[...BALANCE_FALLBACK].find(ok);if(b){if(list.length>=n)list.pop();list.push(b);}}
  return {day,exercises:list.map(slug=>({slug,sets,reps,rest,load:null}))};});
 const parts=['Hele lichaam, '+wd.length+' korte trainingen per week '+placeName[where]+', rustig opbouwen'+(minutes?', ongeveer '+minutes+' minuten per training':'')+'.'];
 if(calm)parts.push('Ik heb rekening gehouden met je gezondheidsantwoorden: rustig opbouwen, doorademen (adem niet inhouden) en niet zwaarder dan een 7 op 10, dus je kunt nog 2 à 3 herhalingen extra.');
 if(hs.balance)parts.push('Elke training heeft een balansoefening, zodat je stevig blijft staan.');
 if(hs.mother)parts.push('Geen sit-ups of crunches: eerst je bekkenbodem en diepe buikspieren rustig opbouwen. Overleg met je verloskundige of huisarts voordat je zwaarder gaat trainen.');
 parts.push('Rek na afloop een paar minuten rustig; houd elke rekoefening 20-30 seconden vast.');
 return {pain_checked:true,name:'Hele lichaam, '+wd.length+(wd.length===1?' dag ':' dagen ')+placeName[where].replace(/,.*$/,''),explanation:parts.join(' '),
  cardio:hs.strain||calm?'2 keer per week 20-30 minuten wandelen of fietsen, in een tempo waarin je nog makkelijk kunt praten.':'2 keer per week 20-30 minuten fietsen, wandelen of crosstrainer, op een tempo waarin je nog net kunt praten.',days};
}
const BALANCE_FALLBACK=['single-leg-glute-bridge','step-up-with-knee-raise','standing-dumbbell-calf-raise','dumbbell-step-ups','balance-board'];
function create({catalog}){
 const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:900,output_tokens:120}});
 const use=(name,input)=>({type:'tool_use',id:'sim_'+Math.random().toString(36).slice(2),name,input});
 // A new schema needs saved preferences first; the pretend Claude saves "does not know" for everything.
 const tool=(name,input)=>({stop_reason:'tool_use',content:[{type:'text',text:''},
  ...(name==='schema_voorstel'?[use('voorkeuren_opslaan',{kind:'training'})]:name==='voeding_voorstel'?[use('voorkeuren_opslaan',{kind:'nutrition'})]:[]),use(name,input)],usage:{input_tokens:900,output_tokens:400}});
 async function create(req){
  const last=req.messages.at(-1),sys=req.system.map(s=>s.text).join(' '),today=/Today is (\d{4}-\d{2}-\d{2})/.exec(sys)?.[1]||'2026-12-19';
  if(Array.isArray(last.content)){
   // Never show the check's codes to the member (browsertest 2026-12-22: "not valid: kcal_floor ..." in the chat).
   const bad=last.content.find(b=>b.is_error);
   return text(bad?'(Oefenmodus) Het lukte me niet om een voorstel te maken dat binnen alle veiligheidsregels past. Vraag het gerust nog eens, of pas iets aan in je antwoorden.':'(Oefenmodus) Hier is mijn voorstel. Tik op "Ja, gebruiken" als het je goed lijkt.');
  }
  const raw=String(last.content),q=raw.toLowerCase(),head=q.split('\n')[0],md=memberData(req);
  const injury=/train around \(from the question form, with consent\): area: ([^;]+);/.exec(sys)?.[1]||null;
  const wantsTraining=/trainingsschema|training schema|trainingsplan/.test(head),wantsFood=/voedingsschema|nutrition schema|ernährungsplan/.test(head);
  if(wantsFood||!wantsTraining&&/voeding|eten|dieet|maaltijd|nutrition|meal/.test(q)){
   if(!R.known(personOf(md))&&md.body_known===false)return text('(Oefenmodus) Voor een voedingsschema heb ik je gewicht, lengte en leeftijd nodig. Vul ze in bij de vragen, dan reken ik je calorieën en eiwit goed uit.');
   return tool('voeding_voorstel',nutrition(md));}
  if(!wantsTraining&&/water|gedronken|\bml\b/.test(q))return tool('tracker_voorstel',{kind:'water',day:today,value:500});
  if(wantsTraining||/schema|training|trainen|workout/.test(q))return tool('schema_voorstel',training(md,catalog,injury));
  return text('(Oefenmodus, geen echte Claude) Goede vraag! Rust tussen sets meestal 60 tot 90 seconden; bij zware oefeningen mag het 2 minuten zijn. Vraag gerust verder.');
 }
 return {beta:{messages:{create}}};
}
module.exports=Object.freeze({create,nutrition,training});
