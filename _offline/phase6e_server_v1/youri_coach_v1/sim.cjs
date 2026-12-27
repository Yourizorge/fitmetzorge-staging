'use strict';
// LOCAL TEST ONLY: a pretend Claude for the Youri AI-coach (FMZ_AI_PROVIDER=sim). No network,
// no key. It answers in the same message shape as client.beta.messages.create so the whole
// coach (tools, checks, credit, proposals, screens) can be tried without paying for Claude.
// Browsertest nepklanten 2026-12-22 (Kees 67, Sophie net bevallen): the practice coach follows the same rules as the
// server (rules.cjs) so a proef member sees a realistic schema: kcal never below the floor, no foods they do not eat,
// enough protein, exercises that fit goal, place, age, health answers and the chosen time, and stretches never as reps.
// Testronde 3 (Ingrid 67, Mo 29 in English, Fleur after a birth): advice first and the schemas only after the yes,
// everything in the member's language, a split and barbell basics for advanced members, standing balance work,
// holds in seconds, "meestal vegetarisch" without meat or fish, and a change request really changes the schema.
const R=require('./rules.cjs');
let NAAM=null;try{NAAM=require('../oefeningen_v1/naam.js');}catch{}
const LANGS={Dutch:0,English:1,German:2};
// Food per 100 g: Dutch name (also used for the "does not eat" check), kcal, protein, carbs, fat, English and German name.
const F={havermout:['Havermout',370,13,60,7,'Oats','Haferflocken'],melk:['Halfvolle melk',46,3.5,4.7,1.5,'Semi-skimmed milk','Fettarme Milch'],sojadrink:['Sojadrink ongezoet',36,3.3,0.5,1.8,'Unsweetened soy drink','Ungesüßter Sojadrink'],
 banaan:['Banaan',90,1.1,21,0.3,'Banana','Banane'],brood:['Volkorenbrood',230,10,40,3,'Wholemeal bread','Vollkornbrot'],kip:['Kipfilet',110,23,0,2,'Chicken breast','Hähnchenbrust'],ei:['Gekookt ei',140,13,1,10,'Boiled egg','Gekochtes Ei'],
 tofu:['Tofu',125,13,2,7,'Tofu','Tofu'],hummus:['Hummus',300,8,14,24,'Hummus','Hummus'],komkommer:['Komkommer en tomaat',18,0.8,3,0.2,'Cucumber and tomato','Gurke und Tomate'],kwark:['Magere kwark',51,8.4,4,0.2,'Low-fat quark','Magerquark'],
 skyr:['Skyr naturel',62,11,4,0.2,'Plain skyr','Skyr natur'],sojaghurt:['Sojaghurt naturel',45,4,2,2.3,'Plain soy yogurt','Sojajoghurt natur'],appel:['Appel',52,0.3,14,0.2,'Apple','Apfel'],rijst:['Volkorenrijst (gekookt)',130,3,27,1,'Brown rice (cooked)','Vollkornreis (gekocht)'],
 aardappel:['Aardappelen (gekookt)',75,2,17,0.1,'Potatoes (boiled)','Kartoffeln (gekocht)'],zalm:['Zalmfilet',200,20,0,13,'Salmon fillet','Lachsfilet'],linzen:['Linzen (gekookt)',115,9,20,0.4,'Lentils (cooked)','Linsen (gekocht)'],kikkererwt:['Kikkererwten (gekookt)',130,8,20,2.5,'Chickpeas (cooked)','Kichererbsen (gekocht)'],
 groente:['Groente (gemengd)',25,2,4,0.3,'Mixed vegetables','Gemischtes Gemüse'],olie:['Olijfolie',884,0,0,100,'Olive oil','Olivenöl'],kaas:['Kaas 30+',290,30,0,17,'Cheese (30+)','Käse (30+)'],noten:['Ongezouten noten',620,20,10,55,'Unsalted nuts','Ungesalzene Nüsse'],cracker:['Volkoren crackers',390,12,65,7,'Wholegrain crackers','Vollkorncracker'],pindakaas:['Pindakaas',620,25,13,50,'Peanut butter','Erdnussbutter']};
const foodName=(k,L)=>L===1?F[k][5]:L===2?F[k][6]:F[k][0];
const PROTEIN=new Set(['kip','ei','tofu','zalm','linzen','kikkererwt','kwark','skyr','sojaghurt','kaas','melk','sojadrink']);
// Meal slots: every item lists alternatives; the first one the member eats is used.
const SLOTS=[{name:['Ontbijt','Breakfast','Frühstück'],moment:'08:00',items:[[['havermout'],60],[['melk','sojadrink'],250],[['banaan','appel'],100]]},
 {name:['Tussendoor','Snack','Zwischenmahlzeit'],moment:'10:30',items:[[['appel','banaan'],150],[['noten','pindakaas'],20]]},
 {name:['Lunch','Lunch','Mittagessen'],moment:'12:30',items:[[['brood','cracker'],105],[['kip','ei','tofu','hummus'],80],[['komkommer'],100]]},
 {name:['Tussendoor middag','Afternoon snack','Nachmittagssnack'],moment:'15:30',items:[[['kwark','skyr','sojaghurt'],250],[['banaan','appel'],100]]},
 {name:['Avondeten','Dinner','Abendessen'],moment:'18:30',items:[[['rijst','aardappel'],200],[['zalm','kip','linzen','tofu','kikkererwt'],125],[['groente'],250]]},
 {name:['Avondsnack','Evening snack','Abendsnack'],moment:'21:00',items:[[['cracker','brood'],30],[['kaas','hummus','pindakaas'],20]]}];
const ORDER={1:[4],2:[2,4],3:[0,2,4],4:[0,2,3,4],5:[0,2,3,4,5],6:[0,1,2,3,4,5]};
// The intake diet as blocked foods ("meestal vegetarisch" = no meat or fish, testronde 3).
const DIET={flexitarisch:['vlees','vis'],vegetarisch:['vlees','vis'],veganistisch:['vlees','vis','zuivel','ei','honing']};
function memberData(req){const s=req.system.map(x=>x.text).join('\n'),i=s.indexOf('Member data (JSON): ');if(i<0)return {};
 try{return JSON.parse(s.slice(i+20).split('\n')[0]);}catch{return {};}}
const langOf=req=>{const m=/Answer in (Dutch|English|German)\./.exec(req.system.map(x=>x.text).join(' '));return m?LANGS[m[1]]:0;};
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
function personOf(md){const p=md.person||{};return {sex:p.sex??null,age:num(p.age),height:num(p.height_cm),weight:num(p.weight_kg),target:num(p.target_weight_kg)};}
function kcalTarget(md,goal,p){
 const floor=num(md.kcal_floor)||R.floorKcal(p),hs=md.health_screening||{};
 if(!R.known(p))return Math.max(floor,2000);
 const keep=Math.round(R.bmr(p)*1.375),g=String(goal||'').toLowerCase(),mother=hs.pregnant===true||!!md.intake?.postpartum;
 let k=keep;
 if(/afval|lose|abnehm/.test(g)&&!mother)k=keep-(hs.diabetes===true?250:500);
 else if(/aankom|bulk|spier|gain|zunehm|muscle|muskel/.test(g))k=keep+300;
 return Math.round(Math.max(floor,k)/10)*10;
}
const NT={name:{veg:['Vegetarisch eten','Vegetarian eating','Vegetarisch essen'],all:['Gezond eten','Healthy eating','Gesund essen']},
 about:[(n,k,p,t,veg)=>n+' maaltijden, samen ongeveer '+k+' kcal en '+p+' g eiwit per dag'+(t?' (jouw eiwitdoel is '+t.min+'-'+t.max+' g)':'')+'. Gewone producten'+(veg?', zonder vlees en vis':'')+', niets wat je niet eet.',
  (n,k,p,t,veg)=>n+' meals, together about '+k+' kcal and '+p+' g protein a day'+(t?' (your protein target is '+t.min+'-'+t.max+' g)':'')+'. Everyday foods'+(veg?', no meat or fish':'')+', nothing you do not eat.',
  (n,k,p,t,veg)=>n+' Mahlzeiten, zusammen etwa '+k+' kcal und '+p+' g Eiweiß pro Tag'+(t?' (dein Eiweißziel ist '+t.min+'-'+t.max+' g)':'')+'. Alltägliche Lebensmittel'+(veg?', ohne Fleisch und Fisch':'')+', nichts, was du nicht isst.']};
// One day of meals that fits: kcal on target (never below the floor), protein at its target, nothing the member does not eat.
// extra: more foods to leave out (a change request "zonder kip en vis"); meals: the number of meals to keep.
function nutrition(md,L=0,{extra=[],meals=null}={}){
 const mp=md.member_prefs||{},p=personOf(md),goal=mp.nutrition?.goal||md.intake?.goal||null;
 const words=[...(md.excluded_foods||[]),...(DIET[md.intake?.food]||[]),...extra,...String(mp.nutrition?.dislikes||'').toLowerCase().split(/[,;\/\n]/).map(x=>x.trim()).filter(x=>x.length>=2)];
 const want=Number.isSafeInteger(meals)?meals:mp.nutrition?.meals,n=Number.isSafeInteger(want)&&want>=1&&want<=6?want:4;
 const veg=Object.hasOwn(DIET,md.intake?.food)||(words.includes('vlees')&&words.includes('vis'));
 const K=kcalTarget(md,goal,p),pt=R.proteinTarget(p,{goal,veg}),Pt=pt?Math.min(pt.max,Math.round(pt.min*1.1)):Math.round(K*0.2/4);
 const list=ORDER[n].map(i=>SLOTS[i]).map(s=>({name:s.name,moment:s.moment,items:s.items.map(([alts,g])=>{const k=alts.find(a=>!R.blockedBy(F[a][0],words));return k?{k,g}:null;}).filter(Boolean)})).filter(m=>m.items.length);
 const sum=(pick,i)=>list.reduce((s,m)=>s+m.items.filter(x=>pick(x.k)).reduce((t,x)=>t+F[x.k][i]*x.g/100,0),0);
 const Pk=sum(k=>PROTEIN.has(k),1),Pp=sum(k=>PROTEIN.has(k),2),Ok=sum(k=>!PROTEIN.has(k),1),Op=sum(k=>!PROTEIN.has(k),2);
 const det=Pk*Op-Ok*Pp;let a=det?(K*Op-Ok*Pt)/det:1;a=Math.min(3.5,Math.max(0.6,a));
 let b=Ok?(K-a*Pk)/Ok:1;b=Math.min(4,Math.max(0.3,b));
 // Testronde 4: enough fat (about 0.8 g/kg or 25% of the energy): olive oil with the warm meal, the rest a little less.
 const Pf=sum(k=>PROTEIN.has(k),4),Of=sum(k=>!PROTEIN.has(k),4),fmin=R.fatMin(p,K)??Math.round(K*0.25/9);let oil=0;
 for(let i=0;i<3;i++){const need=fmin-(a*Pf+b*Of+oil);if(need<=0)break;oil=Math.min(40,oil+Math.ceil(need/5)*5);b=Ok?Math.min(4,Math.max(0.3,(K-a*Pk-oil*8.84)/Ok)):b;}
 if(oil){const last=list.find(m=>m.moment==='18:30')||list.at(-1);last.items.push({k:'olie',g:oil,fixed:true});}
 const out=list.map(m=>({name:m.name[L],moment:m.moment,items:m.items.map(x=>{const f=F[x.k];let g=x.fixed?x.g:Math.round(x.g*(PROTEIN.has(x.k)?a:b)/5)*5;
  g=Math.max(10,Math.min(g,1500,...f.slice(2,5).map(v=>v>0?Math.floor(29000/v):1500)));
  const v=i=>Math.round(f[i]*g/100*10)/10;return {name:foodName(x.k,L),grams:g,kcal:Math.round(f[1]*g/100),protein:v(2),carbs:v(3),fat:v(4)};})}));
 const kcal=out.reduce((s,m)=>s+m.items.reduce((t,i)=>t+i.kcal,0),0),protein=R.proteinOf({meals:out});
 return {name:NT.name[veg?'veg':'all'][L],kcal,meals:out,explanation:NT.about[L](n,kcal,protein,pt,veg)};
}
// Exercise pools per place. Categories: squat, hinge, push, pull, press, core, balance (standing), and for split days
// push2, pull2, legs2, legs3, calf, arms, deadlift. ok() drops what does not fit the member (rules.cjs slugProblems).
const POOLS={gym:{squat:['leg-press','goblet-squat'],push:['leverage-chest-press','machine-bench-press','dumbbell-bench-press'],pull:['seated-cable-rows','wide-grip-lat-pulldown','machine-row'],
  hinge:['butt-lift-bridge','romanian-deadlift'],press:['leverage-shoulder-press','dumbbell-shoulder-press'],core:['dead-bug','plank'],balance:['standing-dumbbell-calf-raise','dumbbell-step-ups','balance-board'],
  push2:['dumbbell-bench-press','incline-push-up'],pull2:['machine-row','one-arm-dumbbell-row'],legs2:['leg-press','goblet-squat'],legs3:['lying-leg-curls'],calf:['standing-calf-raises'],arms:['dumbbell-bicep-curl','hammer-curls']},
 barbell:{squat:['barbell-squat'],push:['barbell-bench-press'],pull:['bent-over-barbell-row'],hinge:['romanian-deadlift','barbell-deadlift'],press:['standing-military-press'],core:['plank','dead-bug'],
  balance:['standing-calf-raises'],push2:['barbell-incline-bench-press','dumbbell-bench-press'],pull2:['pull-up','wide-grip-lat-pulldown'],legs2:['leg-press'],legs3:['lying-leg-curls'],calf:['standing-calf-raises'],
  arms:['barbell-curl','triceps-pushdown'],deadlift:['barbell-deadlift']},
 // Testronde 4: at home only what needs nothing (or dumbbells): no bar, bench, step or machine (rules.cjs gearProblems).
 dumbbell:{squat:['goblet-squat'],push:['push-up','wall-push-up'],pull:['one-arm-dumbbell-row','bent-over-two-dumbbell-row'],hinge:['stiff-legged-dumbbell-deadlift','butt-lift-bridge'],
  press:['dumbbell-shoulder-press'],core:['dead-bug','plank'],balance:['single-leg-balance','standing-dumbbell-calf-raise'],push2:['push-up','wall-push-up'],pull2:['bent-over-two-dumbbell-row'],
  legs2:['dumbbell-rear-lunge','bodyweight-walking-lunge'],legs3:['butt-lift-bridge'],calf:['standing-dumbbell-calf-raise'],arms:['dumbbell-bicep-curl']},
 none:{squat:['bodyweight-squat'],push:['push-up','wall-push-up'],pull:['towel-door-row'],hinge:['butt-lift-bridge'],press:[],core:['dead-bug','plank'],
  balance:['single-leg-balance'],push2:['push-up','wall-push-up'],pull2:['superman','towel-door-row'],legs2:['bodyweight-walking-lunge'],legs3:['butt-lift-bridge'],calf:['single-leg-balance'],arms:[]}};
const SPLITS={fb:[['squat','push','pull','hinge','core','press']],ul:[['push','pull','press','pull2','push2','arms','core'],['squat','hinge','legs2','legs3','calf','core']],
 ppl:[['push','press','push2','arms'],['deadlift','pull','pull2','arms'],['squat','hinge','legs2','legs3','calf','core']]};
const LOADS=[[/knie|knee/i,/squat|lunge|step-up|leg-press|leg-extension/],[/rug|back|r(ü|u)cken|wervel/i,/deadlift|bent-over|superman|good-morning/],
 [/schouder|shoulder|schulter/i,/press|push-up|dip|raise/],[/heup|hip|h(ü|u)fte/i,/lunge|step-up|squat/],[/enkel|ankle|voet|foot/i,/lunge|step-up|calf|balance-board/]];
const INTAKE_PLACE={sportschool:'gym',thuis_spullen:'dumbbell',thuis_niets:'home',buiten:'outside'};
const placeOf=t=>/sportschool|gym|fitness/i.test(t)?'gym':/dumbbell|spullen|kurzhantel|gewicht|gear/i.test(t)?'dumbbell':/buiten|outdoor|drau(ß|ss)en/i.test(t)?'outside':'home';
const TT={place:{gym:['in de sportschool','at the gym','im Fitnessstudio'],dumbbell:['thuis met dumbbells','at home with dumbbells','zu Hause mit Kurzhanteln'],
  home:['thuis, zonder spullen','at home, no equipment','zu Hause, ohne Geräte'],outside:['buiten, zonder spullen','outdoors, no equipment','draußen, ohne Geräte']},
 split:{fb:['Hele lichaam','Full body','Ganzkörper'],ul:['Boven- en onderlichaam','Upper and lower body','Ober- und Unterkörper'],ppl:['Push, pull, benen','Push, pull, legs','Push, Pull, Beine']},
 days:[n=>n===1?'1 dag':n+' dagen',n=>n===1?'1 day':n+' days',n=>n===1?'1 Tag':n+' Tage'],
 lead:{fb:[(n,p,m,calm)=>'Hele lichaam, '+n+' trainingen per week '+p+(calm?', rustig opbouwen':'')+m+'.',(n,p,m,calm)=>'Full body, '+n+' workouts a week '+p+(calm?', building up calmly':'')+m+'.',
   (n,p,m,calm)=>'Ganzkörper, '+n+' Trainings pro Woche '+p+(calm?', ruhig aufbauen':'')+m+'.'],
  ul:[(n,p,m)=>'Bovenlichaam en onderlichaam om en om, '+n+' trainingen per week '+p+m+': zo krijgt elke spiergroep zo\'n 48 uur rust.',(n,p,m)=>'Upper body and lower body in turn, '+n+' workouts a week '+p+m+': every muscle group gets about 48 hours of rest.',
   (n,p,m)=>'Ober- und Unterkörper im Wechsel, '+n+' Trainings pro Woche '+p+m+': so bekommt jede Muskelgruppe etwa 48 Stunden Pause.'],
  ppl:[(n,p,m)=>'Push, pull en benen, '+n+' trainingen per week '+p+m+': elke spiergroep krijgt genoeg rust.',(n,p,m)=>'Push, pull and legs, '+n+' workouts a week '+p+m+': every muscle group gets enough rest.',
   (n,p,m)=>'Push, Pull und Beine, '+n+' Trainings pro Woche '+p+m+': jede Muskelgruppe bekommt genug Pause.']},
 mins:[m=>', ongeveer '+m+' minuten per training',m=>', about '+m+' minutes per workout',m=>', etwa '+m+' Minuten pro Training'],
 basics:['Basisoefeningen met de stang (squat, bankdrukken, deadlift, roeien) in 6 tot 10 herhalingen; voeg elke week een beetje gewicht toe als het lukt.',
  'Basic barbell lifts (squat, bench press, deadlift, row) for 6 to 10 reps; add a little weight each week when you can.',
  'Grundübungen mit der Langhantel (Kniebeuge, Bankdrücken, Kreuzheben, Rudern) mit 6 bis 10 Wiederholungen; leg jede Woche etwas Gewicht drauf, wenn es geht.'],
 calm:[r=>'Ik heb rekening gehouden met je gezondheidsantwoorden: rustig opbouwen, doorademen (adem niet inhouden) en niet zwaarder dan een '+r+' op 10, dus je kunt nog '+(10-r)+' à '+(11-r)+' herhalingen extra.',
  r=>'I took your health answers into account: build up calmly, keep breathing (do not hold your breath) and not heavier than '+r+' out of 10, so you could still do '+(10-r)+' to '+(11-r)+' more reps.',
  r=>'Ich habe deine Gesundheitsantworten berücksichtigt: ruhig aufbauen, weiteratmen (Luft nicht anhalten) und nicht schwerer als '+r+' von 10, du könntest also noch '+(10-r)+' bis '+(11-r)+' Wiederholungen mehr.'],
 balance:['Elke training heeft een balansoefening, zodat je stevig blijft staan. Oefen daarnaast elke dag 2 keer 30 seconden op één been staan en in tandemstand (de ene voet voor de andere), met een hand bij het aanrecht.',
  'Every workout has a balance exercise, so you stay steady on your feet. Also practise standing on one leg and in tandem stance (one foot in front of the other) for 2 x 30 seconds every day, with a hand near the kitchen counter.',
  'Jedes Training hat eine Gleichgewichtsübung, damit du sicher stehst. Übe außerdem jeden Tag 2-mal 30 Sekunden auf einem Bein und im Tandemstand (ein Fuß vor dem anderen), mit einer Hand an der Küchenarbeitsplatte.'],
 timed:['Bij een oefening die je vasthoudt (zoals de plank of op één been staan) staan seconden, geen herhalingen.','For an exercise you hold (like the plank or standing on one leg) the numbers are seconds, not reps.',
  'Bei einer Halteübung (wie Plank oder Einbeinstand) sind die Zahlen Sekunden, keine Wiederholungen.'],
 mother:['Geen sit-ups of crunches: eerst je bekkenbodem en diepe buikspieren rustig opbouwen. Overleg met je verloskundige of huisarts voordat je zwaarder gaat trainen.',
  'No sit-ups or crunches: first build up your pelvic floor and deep abdominal muscles calmly. Check with your midwife or GP before you train harder.',
  'Keine Sit-ups oder Crunches: erst Beckenboden und tiefe Bauchmuskeln ruhig aufbauen. Sprich mit deiner Hebamme oder Hausärztin, bevor du schwerer trainierst.'],
 stretch:['Rek na afloop een paar minuten rustig; houd elke rekoefening 20-30 seconden vast.','Stretch calmly for a few minutes afterwards; hold each stretch for 20-30 seconds.','Dehne dich danach ein paar Minuten ruhig; halte jede Dehnung 20-30 Sekunden.'],
 cardioCalm:['2 keer per week 20-30 minuten wandelen of fietsen, in een tempo waarin je nog makkelijk kunt praten.','2 times a week 20-30 minutes of walking or cycling, at a pace where you can still talk easily.',
  '2-mal pro Woche 20-30 Minuten Gehen oder Radfahren, in einem Tempo, in dem du noch gut reden kannst.'],
 cardio:['2 keer per week 20-30 minuten fietsen, wandelen of crosstrainer, op een tempo waarin je nog net kunt praten.','2 times a week 20-30 minutes of cycling, walking or cross-trainer, at a pace where you can just about still talk.',
  '2-mal pro Woche 20-30 Minuten Radfahren, Gehen oder Crosstrainer, in einem Tempo, in dem du gerade noch reden kannst.']};
const BALANCE_FALLBACK=['single-leg-balance','standing-calf-raises','step-up-with-knee-raise','standing-dumbbell-calf-raise','dumbbell-step-ups','balance-board'];
const W=['mon','tue','wed','thu','fri','sat','sun'];
function training(md,catalog,injury,L=0){
 const mp=md.member_prefs||{},t=mp.training||{},ik=md.intake||{},slugs=new Set(catalog.map(c=>c.slug));
 const wd=Array.isArray(t.weekdays)&&t.weekdays.every(d=>W.includes(d))&&t.weekdays.length?t.weekdays
  :Number.isSafeInteger(t.days)&&t.days>=1&&t.days<=6?[['wed'],['mon','thu'],['mon','wed','fri'],['mon','tue','thu','fri'],['mon','tue','wed','fri','sat'],['mon','tue','wed','thu','fri','sat']][t.days-1]:['mon','wed','fri'];
 const p=personOf(md),goal=t.goal||ik.goal||null,minutes=Number.isSafeInteger(t.minutes)?t.minutes:Number.isSafeInteger(ik.minutes)?ik.minutes:null,level=t.level||ik.level||null;
 const where=INTAKE_PLACE[ik.place]||placeOf(t.place||''),hs=R.healthOf({health:md.health_screening,age:p.age,goal,postpartum:ik.postpartum});
 const calm=hs.calm,adv=R.advancedLevel(level)&&!calm,rpe=R.maxRpe({health:md.health_screening,age:p.age,postpartum:ik.postpartum})||7;
 const choices={prefs:{training:{...t,level}},injury:injury?{area:injury}:null,health:md.health_screening,age:p.age,goal,postpartum:ik.postpartum};
 const avoid=LOADS.filter(([a])=>injury&&a.test(injury)).map(([,x])=>x);
 const ok=s=>slugs.has(s)&&!R.isJump(s)&&!R.isAdvanced(s)&&!R.isStretch(s)&&!avoid.some(x=>x.test(s))&&!R.slugProblems(s,choices).length&&!R.gearProblems([s],{prefs:{training:t},place:ik.place}).length;
 const pool={...POOLS[adv&&where==='gym'?'barbell':where==='gym'?'gym':where==='dumbbell'?'dumbbell':'none']};
 // A floor push-up when it fits the member, else against the wall (65+ beginner or high blood pressure); never both.
 if(where!=='gym')for(const k of ['push','push2'])pool[k]=pool[k].filter(x=>x!==(ok('push-up')?'wall-push-up':'push-up'));
 if(hs.mother)pool.core=['pelvic-tilt-into-bridge','standing-pelvic-tilt','dead-bug'];
 // No full body on two days in a row: upper/lower (or push/pull/legs for advanced, 5-6 days) then; 4 days or more also split.
 const inRow=wd.some((d,i)=>i>0&&R.nextTo(wd[i-1],d))||(wd.length>2&&R.nextTo(wd.at(-1),wd[0]));
 const split=adv&&where==='gym'&&wd.length>=5?'ppl':inRow||wd.length>=4?'ul':'fb';
 const strong=/sterk|strong|st(ä|a)rk/i.test(goal||'');
 const reps=calm?{min:10,max:15}:adv?{min:6,max:10}:strong?{min:5,max:8}:{min:8,max:12},rest=calm||strong||adv?90:60;
 const base=minutes?minutes<=20?3:minutes<=30?4:minutes<=45?5:minutes<=60?6:7:4;
 const fits=(n,s)=>!minutes||(m=>m>=minutes*0.7&&m<=minutes*1.1)(R.sessionMinutes(Array.from({length:n},()=>({sets:s,rest}))));
 let n=base,sets=calm?2:adv?4:3;
 if(minutes){found:for(const nn of [base,base+1,base-1,base+2])for(const s of calm?[2,3,1]:adv?[4,3]:[3,2,4]){if(nn>=2&&fits(nn,s)){n=nn;sets=s;break found;}}}
 const per=SPLITS[split].length;
 const days=wd.map((day,i)=>{const list=[],cats=[...SPLITS[split][i%per]],turn=Math.floor(i/per);
  if(hs.balance)cats.splice(1,0,'balance');
  for(const c of cats){if(list.length>=n)break;const alts=(pool[c]||[]).filter(ok).filter(x=>!list.includes(x));if(!alts.length)continue;list.push(alts[turn%alts.length]);}
  if(!list.length)list.push(...catalog.map(c=>c.slug).filter(ok).slice(0,n));
  if(hs.balance&&!list.some(R.isBalance)){const b=BALANCE_FALLBACK.find(ok);if(b){if(list.length>=n)list.pop();list.push(b);}}
  // An exercise you hold is in seconds (testronde 3: "plank 4x8-12", "Balansbord 3x10-15").
  return {day,exercises:list.map(slug=>({slug,sets,reps:R.isTimed(slug)?{min:20,max:30}:reps,rest,load:null}))};});
 const place=TT.place[where][L],parts=[TT.lead[split][L](wd.length,place,minutes?TT.mins[L](minutes):'',calm||!level||/begin|anf/i.test(level))];
 if(adv&&where==='gym')parts.push(TT.basics[L]);
 if(calm)parts.push(TT.calm[L](rpe));
 if(hs.balance)parts.push(TT.balance[L]);
 if(days.some(d=>d.exercises.some(e=>R.isTimed(e.slug))))parts.push(TT.timed[L]);
 if(hs.mother)parts.push(TT.mother[L]);
 parts.push(TT.stretch[L]);
 return {pain_checked:true,name:TT.split[split][L]+', '+TT.days[L](wd.length)+' '+place.replace(/,.*$/,''),explanation:parts.join(' '),
  cardio:(hs.strain||calm?TT.cardioCalm:TT.cardio)[L],days};
}
// What the practice coach says (always in the member's language; never the word Claude to a member).
const ST={practice:['(Oefenmodus)','(Practice mode)','(Übungsmodus)'],
 ready:['Hier is mijn voorstel. Tik op "Ja, gebruiken" als het je goed lijkt.','Here is my proposal. Tap "Yes, use it" if it looks good to you.','Hier ist mein Vorschlag. Tippe auf "Ja, verwenden", wenn er dir gefällt.'],
 failed:['Het lukte me niet om een voorstel te maken dat binnen alle veiligheidsregels past. Vraag het gerust nog eens, of pas iets aan in je antwoorden.',
  'I could not make a proposal that fits all the safety rules. Feel free to ask again, or change something in your answers.',
  'Ich konnte keinen Vorschlag machen, der alle Sicherheitsregeln erfüllt. Frag gern noch einmal oder ändere etwas an deinen Antworten.'],
 weight:['Voor een voedingsschema heb ik je gewicht, lengte en leeftijd nodig. Vul ze in bij de vragen, dan reken ik je calorieën en eiwit goed uit.',
  'For a nutrition plan I need your weight, height and age. Fill them in with the questions, then I can work out your calories and protein.',
  'Für einen Ernährungsplan brauche ich dein Gewicht, deine Größe und dein Alter. Trag sie bei den Fragen ein, dann berechne ich Kalorien und Eiweiß.'],
 advice:['Mijn advies:','My advice:','Mein Rat:'],perDay:[(n,s,r)=>n+' oefeningen per training, '+s+' sets van '+r+'.',(n,s,r)=>n+' exercises per workout, '+s+' sets of '+r+'.',(n,s,r)=>n+' Übungen pro Training, '+s+' Sätze à '+r+'.'],
 cardio:['Cardio:','Cardio:','Cardio:'],
 food:[(k,p,n,veg)=>'Voor je voeding: ongeveer '+k+' kcal en '+p+' g eiwit per dag, verdeeld over '+n+' maaltijden met gewone producten'+(veg?', zonder vlees en vis':'')+'.',
  (k,p,n,veg)=>'For your nutrition: about '+k+' kcal and '+p+' g protein a day, spread over '+n+' meals with everyday foods'+(veg?', no meat or fish':'')+'.',
  (k,p,n,veg)=>'Für deine Ernährung: etwa '+k+' kcal und '+p+' g Eiweiß pro Tag, verteilt auf '+n+' Mahlzeiten mit alltäglichen Lebensmitteln'+(veg?', ohne Fleisch und Fisch':'')+'.'],
 ask:['Dit geeft je nu de meeste vooruitgang. Klinkt dat goed?','This will give you the most progress right now. Does that sound good?','Das bringt dir jetzt den meisten Fortschritt. Klingt das gut?'],
 plain:['Goede vraag! Rust tussen sets meestal 60 tot 90 seconden; bij zware oefeningen mag het 2 minuten zijn. Vraag gerust verder.',
  'Good question! Rest between sets is usually 60 to 90 seconds; with heavy exercises it may be 2 minutes. Feel free to ask more.',
  'Gute Frage! Die Pause zwischen den Sätzen ist meist 60 bis 90 Sekunden; bei schweren Übungen dürfen es 2 Minuten sein. Frag gern weiter.']};
// Review r4 (2026-12-22): "voeg een plank toe" / "doe er sit-ups bij" for the current training schema. The practice coach
// follows the same health rules as the server (rules.cjs adjustProblems): an exercise that does not fit gets a kind no
// with a safe alternative; one that fits becomes an adjustment (training_aanpassen) with the exercise on the first day.
const ADD=/\b(voeg|doe|zet|add|put|f(ü|u)ge?|mach)\b[^.?!\n]*\b(toe|bij|erbij|erin|to|in|hinzu|dazu|rein)\b|\b(erbij|toevoegen|hinzuf(ü|u)gen)\b/i;
const SAFE=['dead-bug','pelvic-tilt-into-bridge','standing-pelvic-tilt','butt-lift-bridge','standing-calf-raises','step-up-with-knee-raise','bodyweight-squat'];
const plainText=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const shown=(c,L)=>(NAAM&&NAAM.naam(c.slug,['nl','en','de'][L]))||c.name_en;
// The catalog exercise the member names (the longest name found as whole words: "sit-ups" -> sit-up), or null.
function named(raw,catalog){const t=' '+plainText(raw)+' ';let best=null,len=0;
 for(const c of catalog)for(const n of [c.slug,c.name_en,NAAM&&NAAM.naam(c.slug,'nl'),NAAM&&NAAM.naam(c.slug,'de')].filter(Boolean)){
  const p=plainText(n);if(p.length<4)continue;
  if((t.includes(' '+p+' ')||t.includes(' '+p+'s ')||t.includes(' '+p+'es '))&&p.length>len){best=c;len=p.length;}}
 return best;}
const AT={why:{strain:['je gezondheidsantwoorden (bloeddruk, hart of medicijnen)','your health answers (blood pressure, heart or medication)','deine Gesundheitsantworten (Blutdruck, Herz oder Medikamente)'],
  postnatal:['je zwangerschap of bevalling','your pregnancy or recent birth','deine Schwangerschaft oder Geburt'],
  gentle:['je leeftijd en ervaring','your age and experience','dein Alter und deine Erfahrung'],jump:['je klacht','your complaint','deine Beschwerde'],timed:['de regels','the rules','die Regeln']},
 no:[(x,why,alt)=>'Goed dat je meedenkt! '+x+' past nu niet bij '+why+', dus die zet ik er liever niet in.'+(alt?' Een veilig alternatief is '+alt+'. Zeg "voeg '+alt+' toe" als je die erbij wilt.':' Vraag Youri gerust wat wel kan.'),
  (x,why,alt)=>'Good thinking! '+x+' does not fit '+why+' right now, so I would rather not add it.'+(alt?' A safe alternative is '+alt+'. Say "add '+alt+'" if you want it.':' Feel free to ask Youri what does work.'),
  (x,why,alt)=>'Gut mitgedacht! '+x+' passt gerade nicht zu '+why+', deshalb nehme ich sie lieber nicht auf.'+(alt?' Eine sichere Alternative ist '+alt+'. Sag "füge '+alt+' hinzu", wenn du sie möchtest.':' Frag Youri gern, was geht.')],
 added:[x=>x+' staat erbij op je eerste trainingsdag.',x=>x+' is added to your first training day.',x=>x+' ist an deinem ersten Trainingstag dazugekommen.'],
 full:['Je eerste trainingsdag zit al vol (10 oefeningen). Vervang liever een oefening.','Your first training day is already full (10 exercises). Better swap an exercise.','Dein erster Trainingstag ist schon voll (10 Übungen). Tausch lieber eine Übung.']};
function addExercise(md,catalog,raw,injury,L){
 const cur=md.own_training,c=named(raw,catalog);if(!c||!Array.isArray(cur?.days)||!cur.days.length)return null;
 const p=personOf(md),ik=md.intake||{},t=md.member_prefs?.training||{};
 const choices={prefs:{training:t},injury:injury?{area:injury}:null,health:md.health_screening,age:p.age,goal:t.goal||ik.goal||null,postpartum:ik.postpartum||null,level:t.level||ik.level||null};
 const entry={slug:c.slug,sets:2,reps:R.isTimed(c.slug)?{min:20,max:30}:{min:10,max:12},rest:60,load:null};
 const plan={name:cur.name,days:cur.days.map((d,i)=>({day:d.day,exercises:[...(d.exercises||[]).map(e=>({slug:e.slug,sets:e.sets,reps:e.reps,rest:e.rest,load:e.load??null,...(e.sec?{sec:true}:{})})),...(i===0?[entry]:[])]})),...(cur.cardio?{cardio:cur.cardio}:{})};
 const bad=R.adjustProblems(plan,cur,choices);
 if(bad.length){const code=bad[0].split(':')[0],slugs=new Set(catalog.map(x=>x.slug));
  const alt=SAFE.find(s=>s!==c.slug&&slugs.has(s)&&!R.slugProblems(s,choices).length),altC=alt&&catalog.find(x=>x.slug===alt);
  return {text:AT.no[L](shown(c,L),(AT.why[code]||AT.why.timed)[L],altC?shown(altC,L).toLowerCase():null)};}
 if(plan.days[0].exercises.length>R.T.exercises)return {text:AT.full[L]};
 return {tool:['training_aanpassen',{...plan,explanation:AT.added[L](shown(c,L))}]};
}
const FORM_T=/^(mijn antwoorden voor een nieuw trainingsschema|my answers for a new training (schema|plan)|meine antworten für einen neuen trainingsplan)/i;
const FORM_N=/^(mijn antwoorden voor een nieuw voedingsschema|my answers for a new nutrition (schema|plan)|meine antworten für einen neuen ernährungsplan)/i;
const AGREE=/klinkt goed|sounds good|klingt gut/i;
const CHANGE=/\b(?:zonder|geen|without|no|ohne|keine?n?)\s+([^.?!\n]+)/i;
function create({catalog}){
 const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:900,output_tokens:120}});
 const use=(name,input)=>({type:'tool_use',id:'sim_'+Math.random().toString(36).slice(2),name,input});
 // The form answers are already saved by the app (ai_prefs), so the pretend Claude saves no preferences of its own.
 const tools=list=>({stop_reason:'tool_use',content:[{type:'text',text:''},...list.map(([n,i])=>use(n,i))],usage:{input_tokens:900,output_tokens:400}});
 async function create(req){
  const last=req.messages.at(-1),sys=req.system.map(s=>s.text).join(' '),today=/Today is (\d{4}-\d{2}-\d{2})/.exec(sys)?.[1]||'2026-12-19',L=langOf(req),pre=ST.practice[L]+' ';
  if(Array.isArray(last.content)){
   // Never show the check's codes to the member (browsertest 2026-12-22: "not valid: kcal_floor ..." in the chat).
   const bad=last.content.find(b=>b.is_error);
   return text(pre+(bad?ST.failed:ST.ready)[L]);
  }
  const raw=String(last.content),q=raw.toLowerCase(),head=raw.trim().split('\n')[0],md=memberData(req);
  const injury=/train around \(from the question form, with consent\): area: ([^;]+);/.exec(sys)?.[1]||null;
  const lines=req.messages.filter(m=>m.role==='user'&&typeof m.content==='string').flatMap(m=>m.content.split('\n').map(l=>l.trim()));
  // Advice first (Youri 2026-12-22): the form answers get advice and the question whether it sounds good, no schema yet.
  if(FORM_T.test(head)){const t=training(md,catalog,injury,L),d=t.days[0].exercises,r=d[0]?.reps;
   return text(pre+ST.advice[L]+' '+t.explanation.split(/(?<=\.) /)[0]+' '+ST.perDay[L](d.length,d[0]?.sets??3,r?r.min+'-'+r.max:'8-12')+' '+ST.cardio[L]+' '+t.cardio+' '+ST.ask[L]);}
  if(FORM_N.test(head)){
   if(!R.known(personOf(md))&&md.body_known===false)return text(pre+ST.weight[L]);
   const n=nutrition(md,L),veg=Object.hasOwn(DIET,md.intake?.food);
   return text(pre+ST.advice[L]+' '+ST.food[L](n.kcal,R.proteinOf(n),n.meals.length,veg)+' '+ST.ask[L]);}
  // "Klinkt goed, maak het maar": the schemas of the advice given before.
  if(AGREE.test(head)){const list=[];
   if(lines.some(l=>FORM_T.test(l)))list.push(['schema_voorstel',training(md,catalog,injury,L)]);
   if(lines.some(l=>FORM_N.test(l)))list.push(['voeding_voorstel',nutrition(md,L)]);
   if(list.length)return tools(list);}
  // Adding an exercise to the current training schema: only when it fits the member's health (review r4).
  if(md.own_training&&ADD.test(raw)&&!/nieuw|new|neu/.test(q)){const a=addExercise(md,catalog,raw,injury,L);
   if(a)return a.tool?tools([a.tool]):text(pre+a.text);}
  // A change of the current nutrition schema ("zonder kip en vis"): an adjustment that really leaves those foods out.
  const change=CHANGE.exec(raw);
  if(md.own_nutrition&&change&&!/nieuw|new|neu/.test(q)&&!/training|oefening|exercise|übung/.test(q)){
   const extra=R.foodWords(change[1]); // testronde 4: "no chicken and no fish", "ohne Hähnchen und Fisch"
   return tools([['voeding_aanpassen',nutrition(md,L,{extra,meals:md.own_nutrition.meals?.length||null})]]);}
  const wantsTraining=/trainingsschema|training (schema|plan)|trainingsplan/.test(head),wantsFood=/voedingsschema|nutrition (schema|plan)|ernährungsplan/.test(head);
  if(wantsFood||!wantsTraining&&/voeding|eten|dieet|maaltijd|nutrition|meal|ernährung|essen/.test(q)){
   if(!R.known(personOf(md))&&md.body_known===false)return text(pre+ST.weight[L]);
   return tools([['voeding_voorstel',nutrition(md,L)]]);}
  if(!wantsTraining&&/water|gedronken|\bml\b/.test(q))return tools([['tracker_voorstel',{kind:'water',day:today,value:500}]]);
  if(wantsTraining||/schema|training|trainen|workout|plan/.test(q))return tools([['schema_voorstel',training(md,catalog,injury,L)]]);
  return text(pre+ST.plain[L]);
 }
 return {beta:{messages:{create}}};
}
module.exports=Object.freeze({create,nutrition,training});
