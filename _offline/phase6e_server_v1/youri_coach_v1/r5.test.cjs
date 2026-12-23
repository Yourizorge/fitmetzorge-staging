'use strict';
// Testronde 4 (2026-12-22): uitsluitingen in het Engels en Duits, nooit "klaar" of afschrijven zonder echte wijziging.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./claude_chat.cjs'),Sim=require('./sim.cjs'),R=require('./rules.cjs'),S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const catalog=require('../oefeningen_v1/catalog.json');
const NOW=Date.UTC(2026,11,22,12),A='16000000-0000-4000-8000-000000000051',OWNER='16000000-0000-4000-8000-0000000000ff';
const names=plan=>plan.meals.flatMap(m=>m.items.map(i=>i.name)).join(' | ');
const MD=(extra={})=>({person:{sex:'m',age:29,height_cm:182,weight_kg:88},member_prefs:{nutrition:{meals:4}},excluded_foods:[],...extra});

test('1: food words from a sentence in Dutch, English and German',()=>{
 assert.deepEqual(R.foodWords('without chicken and fish'),['chicken','fish']);
 assert.deepEqual(R.foodWords('no chicken and no fish'),['chicken','fish']);
 assert.deepEqual(R.foodWords('ohne Hähnchen und Fisch'),['hähnchen','fisch']);
 assert.deepEqual(R.foodWords('zonder kip en geen vis'),['kip','vis']);
 assert.deepEqual(R.foodWords('Kip, tonijn'),['kip','tonijn']);
});
test('1: English and German words block the Dutch food names too (and the other way around)',()=>{
 assert.equal(R.blockedBy('Kipfilet',['chicken']),'chicken');
 assert.equal(R.blockedBy('Zalmfilet',['fish']),'fish');
 assert.equal(R.blockedBy('Hähnchenbrust',['kip']),'kip');
 assert.equal(R.blockedBy('Chicken breast',['without chicken and fish'])!==null,true);
 const plan={id:'n1',name:'x',kcal:200,meals:[{name:'Lunch',moment:'12:30',items:[{name:'Kipfilet',grams:100,kcal:110,protein:23,carbs:0,fat:2},{name:'Brood',grams:39,kcal:90,protein:4,carbs:16,fat:1}]}]};
 assert.equal(R.checkNutrition(plan,{sex:'m',age:29,height:182,weight:88,excluded:['no chicken']}).problems.some(p=>p.startsWith('excluded')),true);
});
test('1: practice coach leaves out English and German exclusions in a new plan',()=>{
 for(const [L,ex,bad] of [[1,['without chicken and fish'],/Chicken|Salmon/],[2,['ohne Hähnchen und Fisch'],/Hähnchen|Lachs/],[0,['chicken','fish'],/Kip|Zalm/]]){
  const n=Sim.nutrition(MD({excluded_foods:ex}),L);assert.doesNotMatch(names(n),bad,names(n));}
});
test('1: practice coach: an English change "no chicken and no fish" really leaves them out',async()=>{
 const base=Sim.nutrition(MD(),1);assert.match(names(base),/Chicken|Salmon/);
 const co=C.create({client:Sim.create({catalog}),model:'sim',catalog});
 for(const ask of ['Can you make my nutrition without chicken and fish?','no chicken and no fish please','Bitte ohne Hähnchen und Fisch']){
  const out=await co.talk({history:[{from:'lid',text:ask}],summary:JSON.stringify(MD({own_nutrition:base})),language:'en',limits:{training:3,nutrition:3},
   person:{sex:'m',age:29,height:182,weight:88,excluded:[]},current:{training:null,nutrition:base},now:NOW,prefs:{training:null,nutrition:{meals:4}}});
  const q=out.proposals[0];assert.equal(q?.kind,'adjust_nutrition',ask+' '+JSON.stringify(out).slice(0,300));
  assert.doesNotMatch(names(q.data.plan),/Chicken|Salmon|Hähnchen|Lachs/,ask);
 }
});
test('1: an adjustment that still holds what the member asked to leave out is sent back',()=>{
 const base=Sim.nutrition(MD(),1);
 const co=C.create({client:{beta:{messages:{create:async()=>({stop_reason:'end_turn',content:[]})}}},model:'m',catalog});
 const changed=structuredClone(base);changed.meals[0].items[0].grams+=5;changed.meals[0].items[0].kcal+=18;changed.kcal+=18;
 const r=co.propose('voeding_aanpassen',{...changed,explanation:'x'},{current:{nutrition:base},person:{sex:'m',age:29,height:182,weight:88,excluded:[]},
  prefs:{training:null,nutrition:null},limits:{nutrition:3},now:NOW,ask:'no chicken and no fish'});
 assert.equal(r.ok,false);assert.match(r.message,/still has|chicken/i);
});
test('1: a turn in which the adjustment changed nothing costs no AI action and says nothing is ready',async()=>{
 const base=Sim.nutrition(MD(),1);
 const script=[{stop_reason:'tool_use',content:[{type:'tool_use',id:'a',name:'voeding_aanpassen',input:{...structuredClone(base),explanation:'Your adjusted nutrition is ready'}}],usage:{}},
  {stop_reason:'end_turn',content:[{type:'text',text:'Sorry, that did not work.'}],usage:{}}];
 const co=C.create({client:{beta:{messages:{create:async()=>script.shift()}}},model:'m',catalog});
 const store=S.memory(),spent=[];
 const svc=Svc.create({store,coach:co,mode:'sim',slugs:new Set(catalog.map(c=>c.slug)),ownerActor:OWNER,now:()=>NOW,
  check:async()=>({ok:true}),spend:async(x,op)=>{spent.push(op);return {ok:true,cost:1,left:20};},personFor:async()=>({})});
 const op=(operation,input={})=>svc.handle(A,{operation,input});
 assert.equal((await op('coach_consent',{consent:true,photos:false})).ok,true);
 assert.equal((await op('coach_profile',{sex:'m',age:29,height:182,excluded:[]})).ok,true);
 const d=await store.load(A);await store.apply(A,d.revision,[{op:'body_put',record:{day:'2026-12-22',weight:88,waist:null,chest:null,hips:null}},{op:'plan_put',kind:'nutrition',plan:{id:'n1',name:base.name,kcal:base.kcal,meals:base.meals},source:'ai',at:NOW}]);
 const v=await op('coach_send',{text:'no chicken and no fish',language:'en'});
 assert.equal(v.ok,true,JSON.stringify(v).slice(0,300));
 assert.deepEqual(spent,[]);assert.equal(v.proposals.filter(p=>p.status==='open').length,0);
 assert.doesNotMatch(v.chat.at(-1).text,/ready/i);
});

// ---- 3: thuis zonder materiaal ----
const HOME_LABELS=['Thuis zonder materiaal','Home without equipment','Zuhause ohne Geräte','Buiten, zonder materiaal','Outdoors, no equipment'];
test('3: at home or outside without equipment: no bar, bench, step, machine or board',()=>{
 for(const place of ['thuis_niets','buiten'])for(const s of ['inverted-row','incline-push-up','standing-calf-raises','balance-board','step-up-with-knee-raise','dip','pull-up','dumbbell-bench-press','leg-press'])
  assert.ok(R.gearProblems([s],{place}).includes('gear:'+s),place+' '+s);
 for(const label of HOME_LABELS)assert.deepEqual(R.gearProblems(['inverted-row'],{prefs:{training:{place:label}}}),['gear:inverted-row'],label);
 for(const s of ['wall-push-up','towel-door-row','single-leg-balance','bodyweight-squat','butt-lift-bridge','dead-bug','superman','push-up'])assert.deepEqual(R.gearProblems([s],{place:'thuis_niets'}),[],s);
 assert.deepEqual(R.gearProblems(['dumbbell-rear-lunge','push-up'],{place:'thuis_spullen'}),[]);
 assert.ok(R.gearProblems(['leg-press'],{place:'thuis_spullen'}).includes('gear:leg-press'));
 assert.deepEqual(R.gearProblems(['leg-press','inverted-row'],{place:'sportschool'}),[]);
 // and the server check of a new schema uses it
 const plan={days:[{day:'tue',exercises:[{slug:'inverted-row',sets:2,reps:{min:10,max:12},rest:60,load:null}]}]};
 assert.ok(R.fitsChoices('training',plan,{place:'thuis_niets'}).includes('gear:inverted-row'));
});
test('3: every practice home schema (all ages, health answers, goals, days) only uses what fits and keeps its balance promise',()=>{
 const H0={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
 const healths=[H0,{...H0,bp:true,meds:true},{...H0,heart:true}];
 const days=[['tue','fri'],['mon','wed','fri'],['mon','tue','thu','fri'],['mon','tue','wed','thu','fri']];
 let n=0;
 for(const place of ['thuis_niets','buiten','thuis_spullen'])for(const age of [30,67,80])for(const health of healths)for(const goal of ['balans','fitter','spieren','afvallen'])
  for(const level of ['beginner','gevorderd'])for(const wd of days)for(const L of [0,1]){
   const md={person:{sex:'v',age,height_cm:165,weight_kg:70},intake:{place,goal,level},health_screening:health,member_prefs:{training:{weekdays:wd,minutes:30,goal,level}}};
   const t=Sim.training(md,catalog,null,L),ch={prefs:{training:{weekdays:wd,minutes:30,goal,level}},health,age,goal,level,place};
   const bad=R.fitsChoices('training',t,ch).filter(x=>!/^(too_long|too_short)/.test(x));
   assert.deepEqual(bad,[],JSON.stringify({place,age,health,goal,level,wd,days:t.days.map(d=>d.exercises.map(e=>e.slug))}));
   if(/Elke training heeft een balansoefening|Every workout has a balance exercise/.test(t.explanation))for(const d of t.days)assert.ok(d.exercises.some(e=>R.isBalance(e.slug)),'balance promised: '+d.day+' '+t.explanation+JSON.stringify({place,age,goal,health,wd,ex:d.exercises.map(e=>e.slug)}));
   n++;}
 assert.ok(n>1000);
});
test('3: Kees/Ingrid 67, home without equipment, blood pressure: wall push-up, towel row and a clear balance exercise every training',()=>{
 const md={person:{sex:'v',age:67,height_cm:165,weight_kg:70},intake:{place:'thuis_niets',goal:'balans',level:'beginner'},health_screening:{bp:true,meds:true},member_prefs:{training:{weekdays:['tue','fri'],minutes:30,goal:'balans',level:'beginner'}}};
 const t=Sim.training(md,catalog,null,0),all=t.days.flatMap(d=>d.exercises.map(e=>e.slug));
 assert.ok(!all.includes('inverted-row')&&!all.some(s=>s.startsWith('incline-push-up')),all.join());
 assert.ok(all.includes('wall-push-up'),all.join());assert.ok(all.includes('towel-door-row'),all.join());
 for(const d of t.days)assert.ok(d.exercises.some(e=>e.slug==='single-leg-balance'),d.day+': '+d.exercises.map(e=>e.slug).join());
});
test('1: words after the food are no food ("zonder kip en vis maken", "no fish in my lunch please")',()=>{
 assert.deepEqual(R.foodWords('kip en vis maken'),['kip','vis']);
 assert.deepEqual(R.foodWords('no fish in my lunch please'),['fish']);
 assert.equal(R.blockedBy('Komkommer en tomaat',['zonder kip en vis maken']),null,'"en" never blocks a food');
});

// ---- 6: vet ----
test('6: fat target: at least about 0.8 g/kg or 25% of the energy (the lower of the two)',()=>{
 assert.equal(R.fatMin({sex:'v',age:67,height:165,weight:70},1727),48);
 assert.equal(R.fatMin({sex:'m',age:29,height:182,weight:88},2800),70);
 assert.equal(R.fatMin({},1800),null);
});
test('6: the practice coach gives enough fat (Ingrid 67: 29 g at 1727 kcal was too low), for every diet',()=>{
 for(const [food,ex] of [['alles',[]],['flexitarisch',['vlees','vis']],['veganistisch',[]],['alles',['noten','pinda']]])for(const age of [30,67])for(const w of [55,70,95]){
  const md={person:{sex:'v',age,height_cm:165,weight_kg:w},intake:{food,goal:'balans'},excluded_foods:ex,member_prefs:{nutrition:{meals:4}}};
  const n=Sim.nutrition(md,0),fat=n.meals.flatMap(m=>m.items).reduce((s,i)=>s+i.fat,0),p={sex:'v',age,height:165,weight:w};
  assert.ok(fat>=R.fatMin(p,n.kcal)*0.95,food+' '+age+' '+w+': '+Math.round(fat)+' g fat < '+R.fatMin(p,n.kcal));
  const k=n.meals.flatMap(m=>m.items).reduce((s,i)=>s+i.kcal,0);assert.ok(Math.abs(k-n.kcal)<=5);
  assert.equal(R.checkNutrition({id:'n1',name:n.name,kcal:n.kcal,meals:n.meals},{...p,excluded:ex},{fat:true}).problems?.includes('fat_low')||false,false);
 }
});
test('6: a new nutrition schema with too little fat is sent back',()=>{
 const plan={id:'n1',name:'x',kcal:1700,meals:[{name:'Lunch',moment:'12:30',items:[{name:'Rijst',grams:1300,kcal:1700,protein:40,carbs:290,fat:10}]}]};
 assert.ok(R.checkNutrition(plan,{sex:'v',age:67,height:165,weight:70,excluded:[]},{fat:true}).problems.includes('fat_low'));
 assert.ok(!(R.checkNutrition(plan,{sex:'v',age:67,height:165,weight:70,excluded:[]}).problems||[]).includes('fat_low'),'only for new schemas');
});
