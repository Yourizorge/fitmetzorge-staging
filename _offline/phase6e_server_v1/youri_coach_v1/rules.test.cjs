'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');
const SLUGS=new Set(['push-ups','bodyweight-squat','plank']);
const ex=(slug='push-ups',o={})=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null,...o}); // a plank is held: seconds (testronde 3)
const plan=(days)=>({id:'p1',name:'Thuis',days});
const two=[{day:'mon',exercises:[ex()]},{day:'thu',exercises:[ex('bodyweight-squat')]}];

test('training: a good plan passes',()=>{const r=R.checkTraining(plan(two),SLUGS);assert.equal(r.ok,true);assert.equal(r.plan.days.length,2);});
test('training: hard limits',()=>{
 const bad=[
  [plan([{day:'mon',exercises:[ex('magic-move')]},two[1]]),'unknown_exercise'],
  [plan([{day:'mon',exercises:[ex('push-ups',{sets:7})]},two[1]]),'sets'],
  [plan([{day:'mon',exercises:[ex('push-ups',{reps:{min:8,max:31}})]},two[1]]),'reps'],
  [plan([{day:'mon',exercises:[ex('push-ups',{reps:{min:12,max:8}})]},two[1]]),'reps'],
  [plan([{day:'mon',exercises:[ex('push-ups',{rest:10})]},two[1]]),'rest'],
  [plan([{day:'mon',exercises:[ex('push-ups',{rest:301})]},two[1]]),'rest'],
  [plan([two[0]]),'days'],
  [plan(['mon','tue','wed','thu','fri','sat','sun'].map(day=>({day,exercises:[ex()]}))),'days'],
  [plan([{day:'mon',exercises:Array.from({length:11},()=>ex())},two[1]]),'exercises'],
  [{id:'p1',name:'x'},'shape']];
 for(const [p,why] of bad){const r=R.checkTraining(p,SLUGS);assert.equal(r.ok,false,why);assert.ok(r.problems.some(x=>x.startsWith(why)),why+' '+r.problems);}
});
test('training: a member may make a 1-day or 7-day plan themselves',()=>{
 assert.equal(R.checkTraining(plan([two[0]]),SLUGS,{own:true}).ok,true);
 assert.equal(R.checkTraining(plan(['mon','tue','wed','thu','fri','sat','sun'].map(day=>({day,exercises:[ex()]}))),SLUGS,{own:true}).ok,true);
});
const food=(kcal,itemName='Havermout')=>({id:'v1',name:'Afvallen',kcal,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:itemName,grams:60,kcal,protein:8,carbs:36,fat:4}]}]});
const woman={sex:'v',age:40,height:160,weight:50,excluded:[]},man={sex:'m',age:30,height:180,weight:80,excluded:[]};
test('nutrition: BMR (Mifflin-St Jeor) and floors',()=>{
 assert.equal(Math.round(R.bmr(woman)),1139);assert.equal(Math.round(R.bmr(man)),1780);
 assert.equal(R.floorKcal(woman),1400);assert.equal(R.floorKcal(man),1780);
 assert.equal(R.floorKcal({...man,sex:'x'}),Math.max(1550,Math.round(R.bmr({...man,sex:'x'}))));
 assert.deepEqual([R.hardFloorKcal(woman),R.hardFloorKcal(man),R.hardFloorKcal({})],[1200,1500,1500]);
});
test('nutrition: limits',()=>{
 assert.equal(R.checkNutrition(food(1400),woman).ok,true);assert.equal(R.checkNutrition(food(1400),woman).low,false);
 assert.ok(R.checkNutrition(food(1200),woman).problems.includes('kcal_floor'));
 assert.ok(R.checkNutrition(food(1600),man).problems.includes('kcal_floor'));assert.ok(R.checkNutrition(food(1400),man).problems.includes('kcal_hard_floor'));
 assert.ok(R.checkNutrition(food(1100),woman).problems.includes('kcal_hard_floor'));
 // man maintenance 1780*1.375=2448 -> more than 750 below is too much
 assert.ok(R.checkNutrition(food(1600),{...man,weight:110}).problems.some(p=>p==='kcal_floor'||p==='deficit'));
 assert.ok(R.checkNutrition(food(1800,'Gerookte vis'),{...woman,excluded:['vis']}).problems.includes('excluded:vis'));
 assert.ok(R.checkNutrition(food(1800),{...woman,age:17}).problems.includes('under_18'));
 assert.ok(R.checkNutrition(food(1800),{...woman,age:null}).problems.includes('body_unknown'));
 const sum=food(1800);sum.meals[0].items[0].kcal=900;
 assert.ok(R.checkNutrition(sum,woman).problems.includes('kcal_total'));
});
test('month and what is left',()=>{
 assert.equal(R.monthKey(Date.UTC(2026,11,31,23,30)),'2027-01'); // already 1 January in Amsterdam
 const doc={ai:{used:{month:'2026-12',training:3,nutrition:1}}};
 const t=Date.UTC(2026,11,19,12);
 assert.deepEqual(R.left(doc,t),{training:0,nutrition:2});
 assert.deepEqual(R.left(doc,Date.UTC(2027,0,5)),{training:3,nutrition:3});
 assert.deepEqual(R.COST,{chat:1,adjust:1,training:5,nutrition:5,tracker:1});
});

test('intake allergy codes become Dutch food words; unknown codes stay as they are',()=>{
 const w=R.allergyWords(['peanut','soy','quinoa']);
 assert.ok(w.includes('pinda')&&w.includes('soja')&&w.includes('quinoa'));
 assert.deepEqual(R.allergyWords(null),[]);
 const plan={id:'x',name:'x',kcal:1800,meals:[{name:'Lunch',moment:'12:00',items:[{name:'Pindakaas op brood',grams:100,kcal:1800,protein:10,carbs:10,fat:10}]}]};
 assert.ok(R.checkNutrition(plan,{sex:'v',age:40,height:160,weight:50,excluded:w}).problems.includes('excluded:pinda'));
});
test('excluded words: groups expand (noten → amandel), short words match whole words only (ei ≠ eiwit), meal names count',()=>{
 const meal=(name,item)=>({id:'x',name:'x',kcal:1800,meals:[{name,moment:'12:00',items:[{name:item,grams:100,kcal:1800,protein:10,carbs:10,fat:10}]}]});
 const p={sex:'v',age:40,height:160,weight:50};
 assert.ok(R.checkNutrition(meal('Lunch','Yoghurt met amandelen'),{...p,excluded:['noten']}).problems.includes('excluded:noten'));
 assert.ok(!(R.checkNutrition(meal('Lunch','Eiwitshake'),{...p,excluded:['ei']}).problems||[]).some(x=>x.startsWith('excluded')));
 assert.ok(R.checkNutrition(meal('Lunch','Gekookt ei'),{...p,excluded:['ei']}).problems.includes('excluded:ei'));
 assert.ok(R.checkNutrition(meal('Pindasaus-bowl','Rijst'),{...p,excluded:['pinda']}).problems.includes('excluded:pinda'));
});
test('review: compound words are caught (visfilet, kipfilet) and known exceptions are not (pindakaas for milk, kokosnoot)',()=>{
 const meal=item=>({id:'x',name:'x',kcal:1800,meals:[{name:'Lunch',moment:'12:00',items:[{name:item,grams:100,kcal:1800,protein:10,carbs:10,fat:10}]}]});
 const p={sex:'v',age:40,height:160,weight:50},bad=(item,w)=>(R.checkNutrition(meal(item),{...p,excluded:[w]}).problems||[]).includes('excluded:'+w);
 assert.ok(bad('Visfilet','vis'));assert.ok(bad('Vissticks','vis'));assert.ok(bad('Kipfilet','vlees'));
 assert.ok(!bad('Pindakaas','melk'));assert.ok(!bad('Kokosnoot','noten'));assert.ok(!bad('Eiwitshake','ei'));
});

test('nutrition: a firm cut below the standard floor only after the member accepted the warning, never below the hard floor',()=>{
 const low={low:true};
 const ok=R.checkNutrition(food(1250),woman,low);assert.equal(ok.ok,true);assert.equal(ok.low,true);
 assert.ok(R.checkNutrition(food(1150),woman,low).problems.includes('kcal_hard_floor'));
 const big={...man,weight:110};// maintenance about 2.9k
 assert.equal(R.checkNutrition(food(1600),big).ok,false);
 assert.ok(R.checkNutrition(food(1800),big,low).problems.includes('deficit')); // more than 1000 and 25% below
 assert.ok(R.checkNutrition(food(2000),big,low).problems.includes('deficit')); // more than 25% below
 assert.equal(R.checkNutrition(food(2150),big,low).ok,true);
 assert.equal(R.checkNutrition(food(1850),man,low).ok,true);assert.ok(R.checkNutrition(food(1450),man,low).problems.includes('kcal_hard_floor'));
 assert.equal(R.checkNutrition(food(2000),man,low).low,false); // above the standard floor no warning is needed
});
test('nutrition: a firm cut also stays within 25% below maintenance',()=>{
 const small={sex:'v',age:30,height:165,weight:60,excluded:[]};// maintenance about 1.84k: 25% = about 460
 const m=Math.round(R.bmr(small)*1.375);
 assert.ok(R.checkNutrition(food(Math.round(m*0.75)-30),small,{low:true}).problems.includes('deficit'));
 assert.equal(R.checkNutrition(food(Math.round(m*0.75)+10),small,{low:true}).ok,true);
});
test('nutrition: the lowest firm-cut kcal the checks accept is given exactly',()=>{
 for(const p of [{sex:'v',age:40,height:160,weight:50},{sex:'m',age:30,height:180,weight:110},{sex:null,age:35,height:170,weight:75}]){
  const min=R.firmCutMinKcal({...p,excluded:[]});
  assert.equal(R.checkNutrition(food(min),{...p,excluded:[]},{low:true}).ok,true,JSON.stringify(p));
  assert.equal(R.checkNutrition(food(min-15),{...p,excluded:[]},{low:true}).ok,false,JSON.stringify(p));
 }
 assert.equal(R.firmCutMinKcal({}),null);
});
// ---- Browsertest 2026-12-22 ("Marieke"): a new schema must follow the member's own choices (hard check) ----
test('fitsChoices: chosen weekdays and number of days, no jumps with a knee/hip/back complaint, no advanced variants for a beginner, chosen number of meals',()=>{
 const ex=slug=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null}); // a plank is held: seconds (testronde 3)
 const plan=days=>({name:'x',days:days.map(([day,slugs])=>({day,exercises:slugs.map(ex)}))});
 const prefs={training:{level:'Beginner',days:2,weekdays:['tue','thu']},nutrition:{meals:3}};
 assert.deepEqual(R.fitsChoices('training',plan([['tue',['push-ups']],['thu',['plank']]]),{prefs}),[]);
 assert.ok(R.fitsChoices('training',plan([['mon',['push-ups']],['wed',['plank']],['fri',['plank']]]),{prefs}).includes('weekdays'));
 assert.ok(R.fitsChoices('training',plan([['tue',['alternate-leg-diagonal-bound']],['thu',['plank']]]),{prefs,injury:{area:'knie'}}).includes('jump:alternate-leg-diagonal-bound'));
 assert.deepEqual(R.fitsChoices('training',plan([['tue',['star-jump']],['thu',['plank']]]),{prefs:{training:{level:'Gevorderd'}},injury:{area:'schouder'}}),[],'shoulder: jumps are fine');
 assert.ok(R.fitsChoices('training',plan([['tue',['decline-push-up']],['thu',['plank']]]),{prefs}).includes('advanced:decline-push-up'));
 assert.deepEqual(R.fitsChoices('training',plan([['tue',['decline-push-up']],['thu',['plank']]]),{prefs:{training:{level:'Gevorderd',weekdays:['tue','thu']}}}),[]);
 assert.ok(R.fitsChoices('training',plan([['tue',['push-ups']]]),{prefs:{training:{days:2}}}).includes('days'));
 const food=n=>({name:'e',kcal:1500,meals:Array.from({length:n},(_,i)=>({name:'m'+i,moment:'08:00',items:[]}))});
 assert.deepEqual(R.fitsChoices('nutrition',food(3),{prefs}),[]);assert.ok(R.fitsChoices('nutrition',food(4),{prefs}).includes('meals'));
 assert.deepEqual(R.fitsChoices('nutrition',food(4),{prefs:{nutrition:{meals:null}}}),[]);
 assert.ok(R.isJump('alternate-leg-diagonal-bound')&&R.isJump('rope-jumping')&&!R.isJump('tuck-crunch')&&!R.isJump('plank'));
});
// ---- Browsertest nepklanten 2026-12-22 (Kees 67 bloeddruk + betablokkers, Sophie net bevallen) ----
const exR=(slug,sets=3,rest=60)=>({slug,sets,reps:{min:10,max:12},rest,load:null});
const dayR=(day,...slugs)=>({day,exercises:slugs.map(s=>exR(s))});
test('nepklanten: high blood pressure / heart / beta-blockers: no dips, long holds, head-down or jumps',()=>{
 const plan={days:[dayR('mon','dip','plank','decline-push-up','star-jump','goblet-squat')]};
 const bad=R.fitsChoices('training',plan,{health:{bp:false,heart:false,diabetes:false,meds:true,pregnant:false}});
 for(const s of ['dip','plank','decline-push-up','star-jump'])assert.ok(bad.includes('strain:'+s),s+' '+bad);
 assert.ok(!bad.some(x=>x.endsWith('goblet-squat')));
 assert.deepEqual(R.fitsChoices('training',plan,{}),['stretch:x'].filter(()=>false),'no health answers: no strain rule');
});
test('nepklanten: pregnant or recently given birth: no sit-ups, crunches, planks or lying on the belly',()=>{
 const plan={days:[dayR('tue','3-4-sit-up','crunches','plank','superman','butt-lift-bridge','dead-bug')]};
 const bad=R.fitsChoices('training',plan,{health:{pregnant:true}});
 for(const s of ['3-4-sit-up','crunches','plank','superman'])assert.ok(bad.includes('postnatal:'+s),s);
 assert.ok(!bad.some(x=>/butt-lift-bridge|dead-bug/.test(x)));
 assert.ok(R.fitsChoices('training',plan,{postpartum:{weeks:10}}).includes('postnatal:crunches'));
});
test('nepklanten: 65+ or goal balance: balance work on every training day',()=>{
 const plan={days:[dayR('mon','goblet-squat','dumbbell-step-ups'),dayR('thu','goblet-squat','push-up')]};
 assert.deepEqual(R.fitsChoices('training',plan,{age:67}),['balance:thu']);
 assert.deepEqual(R.fitsChoices('training',plan,{age:40}),[]);
 assert.deepEqual(R.fitsChoices('training',plan,{prefs:{training:{goal:'Vallen voorkomen / balans'}}}),['balance:thu']);
});
test('nepklanten: stretches are no sets x reps in a new schema',()=>{
 assert.deepEqual(R.fitsChoices('training',{days:[dayR('mon','all-fours-quad-stretch','push-up')]},{}),['stretch:all-fours-quad-stretch']);
});
test('nepklanten: the number of exercises and sets fits the chosen time',()=>{
 const short={days:[{day:'mon',exercises:[exR('push-up',2,90),exR('squat',2,90),exR('plank',2,90)]}]};
 assert.deepEqual(R.fitsChoices('training',short,{minutes:45}),['too_short:mon']);
 const long={days:[{day:'mon',exercises:Array.from({length:8},(_,i)=>exR('ex'+i,4,90))}]};
 assert.deepEqual(R.fitsChoices('training',long,{minutes:30}),['too_long:mon']);
 assert.deepEqual(R.fitsChoices('training',{days:[{day:'mon',exercises:[1,2,3,4].map(i=>exR('ex'+i,3,60))}]},{minutes:30}),[]);
 assert.deepEqual(R.fitsChoices('training',short,{prefs:{training:{minutes:20}}}),[]);
});
test('nepklanten: protein target from kennis.txt (afvallen on goal weight, 65+ at least 1.2 g/kg, vegetarian +10%)',()=>{
 const kees={sex:'m',age:67,height:178,weight:86};
 assert.deepEqual(R.proteinTarget(kees,{goal:'Gezond en fit blijven'}),{min:103,max:138});
 assert.ok(R.proteinTarget(kees,{goal:'Afvallen'}).min>=1.6*80-1);
 assert.equal(R.proteinTarget({...kees,target:78},{goal:'Afvallen'}).min,Math.round(78*1.6));
 const sophie={sex:'v',age:34,height:168,weight:60};
 assert.ok(R.proteinTarget(sophie,{veg:true}).min>=79);
 assert.equal(R.proteinTarget({sex:'v'}),null);
 assert.ok(R.proteinTarget(kees).min>60,'60 g is too low for 86 kg');
});
test('nepklanten: a new nutrition schema with clearly too little protein is refused when a target is given',()=>{
 const plan={id:'p1',name:'x',kcal:2000,meals:[{name:'Dag',moment:'12:00',items:[{name:'Rijst',grams:300,kcal:1000,protein:30,carbs:200,fat:5},{name:'Pasta',grams:300,kcal:1000,protein:30,carbs:200,fat:5}]}]};
 const p={sex:'m',age:67,height:178,weight:86,excluded:[]};
 assert.ok(R.checkNutrition(plan,p,{protein:{min:103}}).problems.includes('protein_low'));
 assert.equal(R.checkNutrition(plan,p).ok,true,'without a target (adjustments, own schemas) no protein rule');
});
test('nepklanten: blockedBy uses the same food matcher (vegetarian: kip and zalm blocked, eiwit not by ei)',()=>{
 assert.equal(R.blockedBy('Kipfilet',['vlees','vis']),'vlees');assert.equal(R.blockedBy('Zalm',['vlees','vis']),'vis');
 assert.equal(R.blockedBy('Eiwitshake',['ei']),null);assert.equal(R.blockedBy('Linzen',['vlees','vis']),null);
});
